import { useCallback, useEffect, useRef, useState } from 'react';
import * as Tone from 'tone';
import { BEATS } from '../music/constants';
import { buildChains, slideSpan } from '../music/phrasing';
import { DEFAULT_INSTRUMENT, INSTRUMENTS } from './instruments';
import { createVoicePool } from './voicePool';

const LOOP_LENGTH = '4m';                     // 16 beats of 4/4
const beatSeconds = () => Tone.Time('4n').toSeconds();
const hz = (pitch) => Tone.Frequency(pitch, 'midi').toFrequency();

/**
 * Drives Tone.Transport with a single Tone.Loop that re-schedules the whole
 * 16-beat sequence at every pass. Because each pass is scheduled from scratch,
 * "regenerate every loop" is just a call to generate() inside the callback.
 *
 * Live values (sequence, flags) are read through a ref so the audio callback
 * never goes stale and never needs rebuilding mid-playback.
 */
export function useSequencer({
  sequence, drone = [], kick = [], bpm, loopEnabled, autoRegenerate,
  instrumentId = DEFAULT_INSTRUMENT, generate, onRegenerate,
}) {
  const [isPlaying, setIsPlaying] = useState(false);

  const masterRef = useRef(null);
  const poolRef = useRef(null);
  const dronePoolRef = useRef(null);
  const kickPoolRef = useRef(null);
  const loopRef = useRef(null);
  const passRef = useRef(0);
  const stopRef = useRef(null);

  const live = useRef({});
  live.current = { sequence, drone, kick, loopEnabled, autoRegenerate, generate, onRegenerate };

  // the accompaniment pools, and the output they share, live for the app's lifetime
  useEffect(() => {
    // Three layers stacked on one output sum past full scale when a kick lands
    // on a melody onset over the drone — which, four to the bar, is often.
    // The limiter catches those peaks instead of letting the card clip them.
    const master = new Tone.Limiter(-1).toDestination();
    masterRef.current = master;

    // The drone gets its own voices. Keeping it off the melody pool means a note
    // held for the whole loop can't starve the melody, and its long release tail
    // bridges the seam between passes.
    //
    // The waveform has to be rich: Sa at octave 1 is 32.7 Hz, below what most
    // speakers reproduce at all, so a sine there is silence. Sawtooth harmonics
    // (65, 98, 131 Hz…) land in the audible band and the ear reads the missing
    // fundamental from them. Detuning a few of them beats slowly, like a tanpura.
    // It's also mixed hotter than the melody, not quieter — equal-loudness runs
    // steeply against you this far down.
    const droneGain = new Tone.Gain(0.1).toDestination();
    const dronePool = createVoicePool({
      size: 4,
      destination: droneGain,
      synth: {
        oscillator: { type: 'fatsawtooth', count: 3, spread: 18 },
        envelope: { attack: 0.5, decay: 0.4, sustain: 0.9, release: 1.5 },
      },
    });
    dronePoolRef.current = dronePool;

    // A pool of one: each hit chokes the last, so repeated kicks stay tight
    // instead of piling tails on top of each other. MembraneSynth sweeps its
    // pitch down from KICK_PITCH * octaves, and that sweep is what carries the
    // beat on speakers too small to move any air at 65 Hz.
    const kickGain = new Tone.Gain(0.5).connect(master);
    const kickPool = createVoicePool({
      size: 1,
      destination: kickGain,
      Voice: Tone.MembraneSynth,
      synth: {
        pitchDecay: 0.035,
        octaves: 8,
        oscillator: { type: 'sine' },
        envelope: { attack: 0.001, attackCurve: 'exponential', decay: 0.3, sustain: 0.01, release: 0.4 },
      },
    });
    kickPoolRef.current = kickPool;

    return () => {
      dronePool.dispose(); droneGain.dispose();
      kickPool.dispose(); kickGain.dispose();
      master.dispose();
      masterRef.current = null;
    };
  }, []);

  // The melody pool is rebuilt whenever the instrument changes: a preset picks
  // the synth class as well as its options, and neither is settable in place.
  // This effect runs after the one above on mount, so `master` is there.
  useEffect(() => {
    const { Voice, synth, gain, effects } = INSTRUMENTS[instrumentId] ?? INSTRUMENTS[DEFAULT_INSTRUMENT];

    // pool → the preset's effects → gain → master, wired in series. The gain
    // trims last so a preset's distortion still sees a full-scale signal.
    const chain = [...effects(), new Tone.Gain(gain)];
    for (let i = 0; i < chain.length - 1; i++) chain[i].connect(chain[i + 1]);
    chain[chain.length - 1].connect(masterRef.current);

    const pool = createVoicePool({ destination: chain[0], Voice, synth });
    poolRef.current = pool;

    return () => {
      // Switching mid-pass leaves attacks already scheduled on these voices;
      // releaseAll cancels them, so nothing is left pointing at a disposed node.
      pool.releaseAll();
      pool.dispose();
      poolRef.current = null;
      for (const node of chain) node.dispose();
    };
  }, [instrumentId]);

  useEffect(() => { Tone.getTransport().bpm.value = bpm; }, [bpm]);

  const stop = useCallback(() => {
    const transport = Tone.getTransport();
    transport.stop();
    transport.cancel(0);
    loopRef.current?.dispose();
    loopRef.current = null;
    poolRef.current?.releaseAll();
    dronePoolRef.current?.releaseAll();
    kickPoolRef.current?.releaseAll();
    setIsPlaying(false);
  }, []);
  stopRef.current = stop;

  const start = useCallback(async () => {
    await Tone.start();                       // needs a user gesture

    const transport = Tone.getTransport();
    transport.stop();
    transport.cancel(0);
    transport.position = 0;
    loopRef.current?.dispose();
    poolRef.current?.releaseAll();
    dronePoolRef.current?.releaseAll();
    kickPoolRef.current?.releaseAll();
    passRef.current = 0;

    loopRef.current = new Tone.Loop((time) => {
      const { sequence, drone, kick, loopEnabled, autoRegenerate, generate, onRegenerate } = live.current;

      if (passRef.current > 0 && !loopEnabled) {           // one pass only
        Tone.getDraw().schedule(() => stopRef.current(), time);
        return;
      }
      passRef.current += 1;

      const seq = autoRegenerate ? generate() : sequence;
      if (autoRegenerate) {
        // flip the displayed notes exactly when this pass becomes audible
        Tone.getDraw().schedule(() => onRegenerate(seq), time);
      }

      const beat = beatSeconds();
      const at = (beats) => time + beats * beat;

      // One voice per legato chain: attack once, bend through the slides, release at the end.
      // A note without a slide is a chain of one, i.e. a plain attack/release.
      for (const chain of buildChains(seq)) {
        const first = chain[0];
        const last = chain[chain.length - 1];
        const startAt = at(first.start);
        const endAt = at(last.start + last.dur * 0.95);

        const voice = poolRef.current.acquire(startAt, endAt);
        voice.triggerAttack(hz(first.pitch), startAt, first.vel);

        for (let i = 0; i < chain.length - 1; i++) {
          const note = chain[i], target = chain[i + 1];
          const span = slideSpan(note);
          // hold the pitch, then bend so it lands exactly on the target's onset.
          // exponential in Hz is linear in cents, which is what the ear expects.
          voice.frequency.setValueAtTime(hz(note.pitch), at(note.start + note.dur - span));
          voice.frequency.exponentialRampToValueAtTime(hz(target.pitch), at(target.start));
        }

        voice.triggerRelease(Math.max(endAt, startAt + 0.05));
      }

      // The drone layer, scheduled straight through: no chains, no slides. Each
      // note runs its full length so consecutive passes butt together, and the
      // pool hands the next pass a different voice so the tails overlap.
      for (const note of drone) {
        const startAt = at(note.start);
        const endAt = at(note.start + note.dur);
        const voice = dronePoolRef.current.acquire(startAt, endAt);
        voice.triggerAttack(hz(note.pitch), startAt, note.vel);
        voice.triggerRelease(endAt);
      }

      // The kick, one hit per entry. Attack and release go in together — a drum
      // has no sustain to hold, so there's nothing to schedule in between.
      for (const note of kick) {
        const startAt = at(note.start);
        const voice = kickPoolRef.current.acquire(startAt, at(note.start + note.dur));
        voice.triggerAttackRelease(hz(note.pitch), note.dur * beat, startAt, note.vel);
      }
    }, LOOP_LENGTH).start(0);

    transport.start();
    setIsPlaying(true);
  }, []);

  const toggle = useCallback(() => (isPlaying ? stop() : start()), [isPlaying, start, stop]);

  useEffect(() => stop, [stop]);              // stop on unmount

  // read straight off the transport clock — no React re-render per frame
  const getPositionBeats = useCallback(() => {
    if (!isPlaying) return null;
    return (Tone.getTransport().seconds / beatSeconds()) % BEATS;
  }, [isPlaying]);

  return { isPlaying, start, stop, toggle, getPositionBeats };
}

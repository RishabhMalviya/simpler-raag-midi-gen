import { useCallback, useEffect, useRef, useState } from 'react';
import * as Tone from 'tone';
import { BEATS } from '../music/constants';
import { buildChains, slideSpan } from '../music/phrasing';
import { DEFAULT_INSTRUMENT, INSTRUMENTS, TABLA, TANPURA } from './instruments';
import { createVoicePool } from './voicePool';

const LOOP_LENGTH = '4m';                     // 16 beats of 4/4
const beatSeconds = () => Tone.Time('4n').toSeconds();
const hz = (pitch) => Tone.Frequency(pitch, 'midi').toFrequency();

/**
 * Wires a preset's nodes up in series and hands back the pool feeding them plus
 * everything that has to be disposed with it, head first.
 */
function buildLayer({ Voice, synth, size, gain, effects }, destination) {
  const chain = [...effects(), new Tone.Gain(gain)];
  for (let i = 0; i < chain.length - 1; i++) chain[i].connect(chain[i + 1]);
  chain[chain.length - 1].connect(destination);

  const pool = createVoicePool({ size, destination: chain[0], Voice, synth });
  return {
    pool,
    dispose() {
      pool.releaseAll();
      pool.dispose();
      for (const node of chain) node.dispose();
    },
  };
}

/**
 * Drives Tone.Transport with a single Tone.Loop that re-schedules the whole
 * 16-beat sequence at every pass. Because each pass is scheduled from scratch,
 * "regenerate every loop" is just a call to generate() inside the callback.
 *
 * Three layers are scheduled per pass: the melody (chained into legato runs so
 * meends bend rather than re-attack), the tanpura (plucks that ring past the end
 * of the pass), and the tabla (two drums, struck together on the compound bols).
 *
 * Live values (sequence, flags) are read through a ref so the audio callback
 * never goes stale and never needs rebuilding mid-playback.
 */
export function useSequencer({
  sequence, tanpura = [], tabla = [], bpm, loopEnabled, autoRegenerate,
  instrumentId = DEFAULT_INSTRUMENT, generate, onRegenerate,
}) {
  const [isPlaying, setIsPlaying] = useState(false);

  const masterRef = useRef(null);
  const poolRef = useRef(null);
  const tanpuraRef = useRef(null);
  const drumsRef = useRef({});
  const loopRef = useRef(null);
  const passRef = useRef(0);
  const stopRef = useRef(null);

  const live = useRef({});
  live.current = { sequence, tanpura, tabla, loopEnabled, autoRegenerate, generate, onRegenerate };

  // the accompaniment pools, and the output they share, live for the app's lifetime
  useEffect(() => {
    // Three layers stacked on one output sum past full scale when a stroke lands
    // on a melody onset over the tanpura — which, on a theka, is often. The
    // limiter catches those peaks instead of letting the card clip them.
    const master = new Tone.Limiter(-1).toDestination();
    masterRef.current = master;

    // The tanpura gets its own voices. Keeping it off the melody pool means its
    // very long tails can't starve the melody, and the plucks left ringing at the
    // end of a pass bridge the seam into the next one.
    const tanpuraLayer = buildLayer(TANPURA, master);
    tanpuraRef.current = tanpuraLayer;

    // Both drums into one room, so they sound like one instrument in one place.
    const room = TABLA.room().connect(master);
    const baya = buildLayer(TABLA.baya, room);
    const dayan = buildLayer(TABLA.dayan, room);
    drumsRef.current = { baya, dayan };

    return () => {
      tanpuraLayer.dispose();
      baya.dispose();
      dayan.dispose();
      room.dispose();
      master.dispose();
      masterRef.current = null;
      tanpuraRef.current = null;
      drumsRef.current = {};
    };
  }, []);

  // The melody pool is rebuilt whenever the instrument changes: a preset picks
  // the synth class as well as its options, and neither is settable in place.
  // This effect runs after the one above on mount, so `master` is there.
  useEffect(() => {
    const preset = INSTRUMENTS[instrumentId] ?? INSTRUMENTS[DEFAULT_INSTRUMENT];
    const layer = buildLayer(preset, masterRef.current);
    poolRef.current = layer.pool;

    return () => {
      // Switching mid-pass leaves attacks already scheduled on these voices;
      // dispose releases them first, so nothing is left pointing at a dead node.
      layer.dispose();
      poolRef.current = null;
    };
  }, [instrumentId]);

  useEffect(() => { Tone.getTransport().bpm.value = bpm; }, [bpm]);

  // Silences every layer at once. Only touches refs, so it never goes stale.
  const releaseAll = useCallback(() => {
    poolRef.current?.releaseAll();
    tanpuraRef.current?.pool.releaseAll();
    drumsRef.current.baya?.pool.releaseAll();
    drumsRef.current.dayan?.pool.releaseAll();
  }, []);

  const stop = useCallback(() => {
    const transport = Tone.getTransport();
    transport.stop();
    transport.cancel(0);
    loopRef.current?.dispose();
    loopRef.current = null;
    releaseAll();
    setIsPlaying(false);
  }, [releaseAll]);
  stopRef.current = stop;

  const start = useCallback(async () => {
    await Tone.start();                       // needs a user gesture

    const transport = Tone.getTransport();
    transport.stop();
    transport.cancel(0);
    transport.position = 0;
    loopRef.current?.dispose();
    releaseAll();
    passRef.current = 0;

    loopRef.current = new Tone.Loop((time) => {
      const { sequence, tanpura, tabla, loopEnabled, autoRegenerate, generate, onRegenerate } = live.current;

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

      // The tanpura, scheduled straight through: no chains, no slides. Plucks run
      // their full length even when that overruns the pass, so the wash carries
      // across the loop point; the pool hands the next pass different voices.
      for (const note of tanpura) {
        const startAt = at(note.start);
        const endAt = at(note.start + note.dur);
        const voice = tanpuraRef.current.pool.acquire(startAt, endAt);
        voice.triggerAttack(hz(note.pitch), startAt, note.vel);
        voice.triggerRelease(endAt);
      }

      // The theka. Attack and release go in together — a drum has no sustain to
      // hold, so the note's length is only how long the head is left ringing
      // before the hand comes back down on it.
      for (const note of tabla) {
        const drum = drumsRef.current[note.drum];
        if (!drum) continue;
        const startAt = at(note.start);
        const voice = drum.pool.acquire(startAt, at(note.start + note.dur));
        voice.triggerAttackRelease(hz(note.pitch), note.dur * beat, startAt, note.vel);

        // The bayan's palm slide. MembraneSynth owns the first `pitchDecay`
        // seconds of the frequency signal for its own downward thump, so the
        // slide picks the pitch up where that leaves off and drags it upward.
        if (note.bend) {
          const from = startAt + TABLA.baya.synth.pitchDecay;
          voice.frequency.setValueAtTime(hz(note.pitch), from);
          voice.frequency.exponentialRampToValueAtTime(hz(note.pitch + note.bend), from + TABLA.baya.bendSeconds);
        }
      }
    }, LOOP_LENGTH).start(0);

    transport.start();
    setIsPlaying(true);
  }, [releaseAll]);

  const toggle = useCallback(() => (isPlaying ? stop() : start()), [isPlaying, start, stop]);

  useEffect(() => stop, [stop]);              // stop on unmount

  // read straight off the transport clock — no React re-render per frame
  const getPositionBeats = useCallback(() => {
    if (!isPlaying) return null;
    return (Tone.getTransport().seconds / beatSeconds()) % BEATS;
  }, [isPlaying]);

  return { isPlaying, start, stop, toggle, getPositionBeats };
}

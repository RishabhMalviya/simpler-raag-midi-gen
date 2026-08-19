import * as Tone from 'tone';

// Reuse has to wait out the release: Tone.Synth schedules oscillator.stop() at
// release-end, and a restart before then would cancel it.
const tailOf = (options) => Number(options?.envelope?.release ?? 1) + 0.05;

/**
 * A fixed pool of monophonic Tone.Synths, allocated by hand.
 *
 * Tone.PolySynth would be less code, but it owns its voices: there's no handle
 * on the one playing a given note, so its `frequency` can't be automated
 * mid-note. Slides need that handle, so we do the voice allocation ourselves.
 *
 * `Voice` is any monophonic Tone instrument — Synth for pitched parts,
 * MembraneSynth for the kick. A pool of one is a legitimate size: it chokes
 * itself on every hit, which is exactly what a kick drum should do.
 */
export function createVoicePool({ size = 16, destination, synth: synthOptions, Voice = Tone.Synth }) {
  const voices = Array.from({ length: size }, () => ({
    synth: new Voice(synthOptions).connect(destination),
    freeAt: -Infinity,
  }));
  const tail = tailOf(synthOptions);

  return {
    /** A voice free to sound over [start, end] (in seconds). Steals the longest-idle one under load. */
    acquire(start, end) {
      let best = voices[0];
      for (const voice of voices) if (voice.freeAt < best.freeAt) best = voice;
      best.freeAt = end + tail;
      // a stolen voice may still have pitch automation queued past `start`
      best.synth.frequency.cancelScheduledValues(start);
      return best.synth;
    },

    /**
     * Silence everything now. Instruments aren't synced to the transport, so a
     * pass that's already been scheduled keeps sounding unless its queued
     * envelope and pitch automation is cancelled here.
     */
    releaseAll() {
      const now = Tone.now();
      for (const voice of voices) {
        voice.synth.envelope.cancel(now);              // drop attacks queued later in the pass
        voice.synth.frequency.cancelScheduledValues(now);
        voice.synth.triggerRelease(now);               // fades out, then stops the oscillator
        voice.freeAt = -Infinity;
      }
    },

    dispose() {
      for (const voice of voices) voice.synth.dispose();
    },
  };
}

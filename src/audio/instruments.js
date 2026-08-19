import * as Tone from 'tone';

/**
 * Timbres for the melody voice.
 *
 * Each preset is a monophonic Tone instrument plus a series effect chain. The
 * instrument has to expose `frequency` and `envelope` — the voice pool bends
 * the one to play meend and cancels the other to stop mid-pass — which rules
 * out PluckSynth and friends, but MonoSynth and FMSynth both qualify.
 *
 * `effects()` builds fresh nodes per call: an effect node can only sit in one
 * chain, so a preset can't hand out shared instances.
 */
export const INSTRUMENTS = {
  sitar: {
    label: 'Sitar',
    Voice: Tone.FMSynth,
    // Plucked and metallic. Harmonicity just off a whole number puts the
    // modulator's partials between the harmonics, which is what stops FM from
    // sounding like an organ; the modulation envelope decays far faster than
    // the carrier, so the bright spike lives only in the attack, as a plectrum
    // stroke does. Low sustain lets each note ring down instead of holding.
    gain: 0.3,
    synth: {
      harmonicity: 3.01,
      modulationIndex: 13,
      oscillator: { type: 'triangle' },
      envelope: { attack: 0.004, decay: 1.4, sustain: 0.12, release: 0.9 },
      modulation: { type: 'square' },
      modulationEnvelope: { attack: 0.002, decay: 0.25, sustain: 0.03, release: 0.2 },
    },
    effects: () => [
      // The jawari — a sitar's wide, sloped bridge — smears energy into a buzz
      // a couple of octaves up. A peak there plus gentle waveshaping is a cheap
      // stand-in for it; the long reverb stands in for the sympathetic strings.
      new Tone.Filter({ type: 'peaking', frequency: 2600, Q: 1.2, gain: 9 }),
      new Tone.Distortion({ distortion: 0.3, wet: 0.35 }),
      new Tone.Reverb({ decay: 3.2, wet: 0.28 }),
    ],
  },

  bansuri: {
    label: 'Bansuri (flute)',
    Voice: Tone.FMSynth,
    // Same FM machinery as the sitar, turned almost all the way down. A low
    // modulation index leaves a nearly pure carrier — which is what a flute is —
    // and the non-integer harmonicity means the partials the modulator does add
    // don't line up with the harmonic series, so the ear hears them as breath
    // rather than pitch. The modulation envelope collapses in ~120ms, putting
    // that breath in the attack only: the chiff of air hitting the edge.
    //
    // Mixed hotter than the other presets, and it still won't clip: a near-sine
    // carries far less energy than the violin's sawtooth at the same peak, so
    // matching them by ear means a much higher number here.
    gain: 0.62,
    synth: {
      harmonicity: 2.5,
      modulationIndex: 2.2,
      oscillator: { type: 'sine' },
      envelope: { attack: 0.06, decay: 0.2, sustain: 0.9, release: 0.35 },
      modulation: { type: 'triangle' },
      modulationEnvelope: { attack: 0.02, decay: 0.12, sustain: 0.06, release: 0.2 },
    },
    effects: () => [
      // Bamboo, not glass: roll off the top so what's left reads as a wooden
      // tube. The vibrato is slower and shallower than the violin's — a breath
      // vibrato comes from the diaphragm, not a rocking hand.
      new Tone.Filter({ type: 'lowpass', frequency: 3200, rolloff: -12, Q: 0.6 }),
      new Tone.Vibrato({ frequency: 4.6, depth: 0.08 }),
      new Tone.Reverb({ decay: 2.8, wet: 0.32 }),
    ],
  },

  violin: {
    label: 'Violin',
    Voice: Tone.MonoSynth,
    // Bowed, so: no click. The amplitude envelope takes ~90ms to speak and then
    // holds, and the filter opens over the same span — a bow gets brighter as
    // it bites, and that sweep is most of what says "string" rather than "saw".
    gain: 0.32,
    synth: {
      oscillator: { type: 'sawtooth' },
      envelope: { attack: 0.09, decay: 0.25, sustain: 0.8, release: 0.4 },
      filter: { type: 'lowpass', rolloff: -12, Q: 1.4 },
      filterEnvelope: {
        attack: 0.12, decay: 0.5, sustain: 0.55, release: 0.5,
        baseFrequency: 300, octaves: 3.4, exponent: 1.6,
      },
    },
    effects: () => [
      // Vibrato sits after the synth, so it rides on top of the meend ramps
      // rather than fighting them for the frequency signal.
      new Tone.Vibrato({ frequency: 5.2, depth: 0.14 }),
      new Tone.Reverb({ decay: 2.4, wet: 0.3 }),
    ],
  },

  synth: {
    label: 'Synth',
    Voice: Tone.Synth,
    gain: 0.35,
    synth: {
      oscillator: { type: 'triangle' },
      envelope: { attack: 0.01, decay: 0.25, sustain: 0.45, release: 0.35 },
    },
    effects: () => [],
  },
};

export const DEFAULT_INSTRUMENT = 'sitar';

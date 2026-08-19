// Sequence + piano-roll geometry. Everything downstream reads these.
export const BEATS = 16;   // sequence length in beats (4 bars of 4/4)
export const STEP = 0.25;  // editing/grid resolution in beats (16th notes)
export const LOW = 48;     // lowest pitch drawn (C3)
export const HIGH = 84;    // highest pitch drawn (C6)
export const ROWS = HIGH - LOW + 1;

export const TONIC = 60;        // Sa (C4) — melody, tanpura and tabla are all built from this
// The tanpura's lowest string. Its other strings sit an octave up, which puts the
// pair of middle Sa (C3) an octave under the melody: close enough to be heard as
// the same Sa, far enough not to crowd it.
export const DRONE_OCTAVE = 2;

export const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const isBlackKey = (pitch) => [1, 3, 6, 8, 10].includes(((pitch % 12) + 12) % 12);
export const pitchName = (pitch) => NOTE_NAMES[pitch % 12] + (Math.floor(pitch / 12) - 1);

// Scale = semitone offsets from the tonic (Sa). Add raags here as you go.
//
// `meends` is the list of slides the raag allows, each written as the semitone
// offsets it passes through: two offsets is a straight bend, three leans on the
// middle one. Offsets outside 0..11 name a neighbouring octave — -1 is the Ni
// below Sa, 12 the Sa above — and a pattern matches at any octave, so [4, 6]
// covers Ga->Ma wherever it falls. A raag with no list doesn't constrain its
// meends: the generator may bend between any two notes close enough to reach.
export const SCALES = {
  bilawal:   { label: 'Bilawal (major)',       intervals: [0, 2, 4, 5, 7, 9, 11] },
  yaman: {
    label: 'Yaman',
    intervals: [0, 2, 4, 6, 7, 9, 11],
    meends: [
      [-1, 2, 4],   // Ni (below Sa) -> Re -> Ga
      [4, 6],       // Ga -> Ma
      [7, 2],       // Pa -> Re
      [7, 6, 2],    // Pa -> Ma -> Re
      [12, 11, 9],  // Sa (above) -> Ni -> Dha
      [7, 6, 4],    // Pa -> Ma -> Ga
    ],
  },
  bhairav:   { label: 'Bhairav',               intervals: [0, 1, 4, 5, 7, 8, 11] },
  kafi:      { label: 'Kafi',                  intervals: [0, 2, 3, 5, 7, 9, 10] },
  bhairavi:  { label: 'Bhairavi',              intervals: [0, 1, 3, 5, 7, 8, 10] },
  bhupali:   { label: 'Bhupali (pentatonic)',  intervals: [0, 2, 4, 7, 9] },
  chromatic: { label: 'Chromatic',             intervals: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] },
};

export const DEFAULT_SCALE = 'yaman';

/** The meends a raag allows, or undefined if it leaves them unconstrained. */
export const meendsOf = (scaleId) => (SCALES[scaleId] ?? SCALES[DEFAULT_SCALE]).meends;

// Every pitch inside [low, high] that belongs to the scale, ascending.
export function pitchesInScale(scaleId, tonic, low, high) {
  const { intervals } = SCALES[scaleId] ?? SCALES[DEFAULT_SCALE];
  const pitches = [];
  for (let p = low; p <= high; p++) {
    if (intervals.includes((((p - tonic) % 12) + 12) % 12)) pitches.push(p);
  }
  return pitches;
}

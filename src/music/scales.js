// Scale = semitone offsets from the tonic (Sa). Add raags here as you go.
export const SCALES = {
  bilawal:   { label: 'Bilawal (major)',       intervals: [0, 2, 4, 5, 7, 9, 11] },
  yaman:     { label: 'Yaman',                 intervals: [0, 2, 4, 6, 7, 9, 11] },
  bhairav:   { label: 'Bhairav',               intervals: [0, 1, 4, 5, 7, 8, 11] },
  kafi:      { label: 'Kafi',                  intervals: [0, 2, 3, 5, 7, 9, 10] },
  bhairavi:  { label: 'Bhairavi',              intervals: [0, 1, 3, 5, 7, 8, 10] },
  bhupali:   { label: 'Bhupali (pentatonic)',  intervals: [0, 2, 4, 7, 9] },
  chromatic: { label: 'Chromatic',             intervals: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] },
};

export const DEFAULT_SCALE = 'yaman';

// Every pitch inside [low, high] that belongs to the scale, ascending.
export function pitchesInScale(scaleId, tonic, low, high) {
  const { intervals } = SCALES[scaleId] ?? SCALES[DEFAULT_SCALE];
  const pitches = [];
  for (let p = low; p <= high; p++) {
    if (intervals.includes((((p - tonic) % 12) + 12) % 12)) pitches.push(p);
  }
  return pitches;
}

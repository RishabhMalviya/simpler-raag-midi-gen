// Raag definitions. A raag is more than its notes: it has a direction (which
// notes appear going up and which coming down), notes it leans on, notes it
// rests on, a phrase everyone recognises it by, and the slides it permits.
// Everything the generator knows about Hindustani grammar it reads from here.
//
// Degrees are semitone offsets from the tonic (Sa). Offsets outside 0..11 name a
// neighbouring octave — -1 is the Ni below Sa, 12 the Sa above — and phrases are
// transposed by whole octaves onto wherever the melody currently sits, so [7, 6, 4]
// describes Pa->Ma->Ga in every register at once.
//
// | field           | what it does                                                     |
// | --------------- | ---------------------------------------------------------------- |
// | `intervals`     | the raag's notes; the only required field                        |
// | `aaroh`/`avaroh`| notes used ascending / descending, if the raag omits some one way |
// | `vadi`/`samvadi`| the notes it dwells on most, and second-most                      |
// | `nyas`          | notes a phrase can come to rest on                                |
// | `pakad`         | the catch-phrases that identify it, quoted verbatim now and then  |
// | `meends`        | the slides it allows, each as the degrees it passes through       |
//
// Only `intervals` is required. A raag with no grammar is treated as a plain
// scale: it walks both directions the same way, rests on Sa and Pa, and may bend
// between any two notes close enough to reach.
export const SCALES = {
  bilawal: {
    label: 'Bilawal (major)',
    intervals: [0, 2, 4, 5, 7, 9, 11],
    vadi: 9, samvadi: 4,          // Dha, Ga
    nyas: [0, 4, 7, 9],
    pakad: [
      [4, 2, 4, 7],               // Ga Re Ga Pa
      [9, 11, 12, 11, 9, 7],      // Dha Ni Sa' Ni Dha Pa
    ],
  },

  yaman: {
    label: 'Yaman',
    intervals: [0, 2, 4, 6, 7, 9, 11],
    // The ascent leaves Sa out: Yaman climbs from the Ni below straight into Re,
    // which is why the raag announces itself with "Ni Re Ga" and not "Sa Re Ga".
    aaroh: [2, 4, 6, 7, 9, 11],
    vadi: 4, samvadi: 11,         // Ga, Ni
    nyas: [0, 4, 7, 11],
    pakad: [
      [-1, 2, 4, 2],              // Ni Re Ga Re
      [6, 9, 11, 9, 7],           // Ma Dha Ni Dha Pa
      [7, 6, 4, 2, 0],            // Pa Ma Ga Re Sa
    ],
    meends: [
      [-1, 2, 4],   // Ni (below Sa) -> Re -> Ga
      [4, 6],       // Ga -> Ma
      [7, 2],       // Pa -> Re
      [7, 6, 2],    // Pa -> Ma -> Re
      [12, 11, 9],  // Sa (above) -> Ni -> Dha
      [7, 6, 4],    // Pa -> Ma -> Ga
    ],
  },

  bhairav: {
    label: 'Bhairav',
    intervals: [0, 1, 4, 5, 7, 8, 11],
    vadi: 8, samvadi: 1,          // komal Dha, komal Re — the pair the raag turns on
    nyas: [0, 5, 7, 8],
    pakad: [
      [0, 4, 5, 8, 8, 7],         // Sa Ga Ma dha dha Pa
      [4, 5, 1, 0],               // Ga Ma re Sa
    ],
    meends: [
      [8, 7],       // dha -> Pa, the raag's most-heard lean
      [8, 7, 5],    // dha -> Pa -> Ma
      [5, 4],       // Ma -> Ga
      [4, 1],       // Ga -> re
      [4, 5, 1],    // Ga -> Ma -> re (the classic curved descent onto re)
      [1, 0],       // re -> Sa
      [11, 12],     // Ni -> Sa'
    ],
  },

  kafi: {
    label: 'Kafi',
    intervals: [0, 2, 3, 5, 7, 9, 10],
    vadi: 7, samvadi: 0,          // Pa, Sa
    nyas: [0, 3, 5, 7],
    pakad: [
      [0, 2, 3, 5, 7],            // Sa Re ga Ma Pa
      [9, 10, 9, 7, 5, 3],        // Dha ni Dha Pa Ma ga
    ],
  },

  bhairavi: {
    label: 'Bhairavi',
    intervals: [0, 1, 3, 5, 7, 8, 10],
    vadi: 5, samvadi: 0,          // Ma, Sa
    nyas: [0, 3, 5, 8],
    pakad: [
      [3, 5, 8, 7],               // ga Ma dha Pa
      [5, 3, 1, 0],               // Ma ga re Sa
    ],
    meends: [
      [3, 5],       // ga -> Ma
      [8, 7],       // dha -> Pa
      [10, 8, 7],   // ni -> dha -> Pa
      [7, 5, 3],    // Pa -> Ma -> ga
      [5, 3],       // Ma -> ga
      [3, 1, 0],    // ga -> re -> Sa
      [12, 10, 8],  // Sa' -> ni -> dha
    ],
  },

  bhupali: {
    label: 'Bhupali (pentatonic)',
    intervals: [0, 2, 4, 7, 9],
    vadi: 4, samvadi: 9,          // Ga, Dha
    nyas: [0, 4, 7, 9],
    pakad: [
      [0, 2, 4, 7, 4],            // Sa Re Ga Pa Ga
      [4, 2, 0, -3],              // Ga Re Sa Dha (below)
    ],
    meends: [
      [4, 2],       // Ga -> Re
      [4, 2, 0],    // Ga -> Re -> Sa
      [9, 7],       // Dha -> Pa
      [9, 7, 4],    // Dha -> Pa -> Ga
      [12, 9, 7],   // Sa' -> Dha -> Pa
      [0, 4],       // Sa -> Ga, the leap Bhupali is full of
      [7, 4],       // Pa -> Ga
    ],
  },

  chromatic: { label: 'Chromatic', intervals: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] },
};

export const DEFAULT_SCALE = 'yaman';

const raagOf = (scaleId) => SCALES[scaleId] ?? SCALES[DEFAULT_SCALE];

/** The meends a raag allows, or undefined if it leaves them unconstrained. */
export const meendsOf = (scaleId) => raagOf(scaleId).meends;

/**
 * The raag's grammar, with a plain scale's defaults filled in for anything it
 * doesn't specify: it moves the same way in both directions, dwells on Sa and Pa,
 * rests on either, and quotes no phrases.
 */
export function grammarOf(scaleId) {
  const raag = raagOf(scaleId);
  const has = (degree) => raag.intervals.includes(degree);
  const vadi = raag.vadi ?? (has(7) ? 7 : 5);
  return {
    intervals: raag.intervals,
    aaroh: raag.aaroh ?? raag.intervals,
    avaroh: raag.avaroh ?? raag.intervals,
    vadi,
    samvadi: raag.samvadi ?? 0,
    nyas: raag.nyas ?? [0, vadi],
    pakad: raag.pakad ?? [],
    meends: raag.meends,
  };
}

/**
 * The tanpura's companion string. It's tuned to Pa, a fourth below the Sa the
 * other strings sound; a raag without Pa uses Ma instead, and one with neither
 * falls back to the Ni below Sa.
 */
export function droneCompanion(scaleId) {
  const { intervals } = raagOf(scaleId);
  if (intervals.includes(7)) return 7;
  if (intervals.includes(5)) return 5;
  return -1;
}

// Every pitch inside [low, high] that belongs to the scale, ascending.
export function pitchesInScale(scaleId, tonic, low, high) {
  const { intervals } = raagOf(scaleId);
  const pitches = [];
  for (let p = low; p <= high; p++) {
    if (intervals.includes((((p - tonic) % 12) + 12) % 12)) pitches.push(p);
  }
  return pitches;
}

/**
 * The two ladders a phrase climbs and descends — the pitches available going up
 * and the pitches available coming down, which are not the same set in a raag
 * that omits a note one way.
 */
export function laddersInRange(scaleId, tonic, low, high) {
  const { aaroh, avaroh } = grammarOf(scaleId);
  const inSet = (set) => {
    const pitches = [];
    for (let p = low; p <= high; p++) {
      if (set.includes((((p - tonic) % 12) + 12) % 12)) pitches.push(p);
    }
    return pitches;
  };
  return { up: inSet(aaroh), down: inSet(avaroh) };
}

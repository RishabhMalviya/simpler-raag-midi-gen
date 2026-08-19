// Tala: the rhythmic cycle, played as a tabla theka rather than a kick drum.
//
// A theka is not a backbeat. It's the cycle spoken out loud in bols — syllables
// that each name a stroke on one of the two drums — and its shape is what tells
// you where in the cycle you are: the accented first matra (sam) you land on, and
// the khali ("empty") stretch where the bass drum drops out and the ear notices
// the hole. Beats are all the same length; the pattern of bols is what varies.

import { BEATS, TONIC } from './constants.js';
import { makeNote } from './generate.js';

// The strokes, as the two drums play them. `dur` is what separates an open,
// ringing stroke from a damped one: the drum is choked on note-off, so a short
// note *is* a muffled slap and a long one *is* a stroke left to sing.
//
// `at` places the stroke against Sa. The dayan (the small, pitched drum) is tuned
// to the tonic — a tabla is retuned for every piece — and the bayan (the bass) is
// two octaves under it, low enough to be felt rather than heard as a pitch.
// `bend` is the bayan's signature: the heel of the palm slides into the head
// after the strike and drags the pitch up a tone.
const STROKES = {
  na:  { drum: 'dayan', at: -12, dur: 0.45, vel: 0.8 },   // open rim, rings at the tuned pitch
  tin: { drum: 'dayan', at: -12, dur: 0.7,  vel: 0.75 },  // struck nearer the centre: a clearer, longer ring
  ta:  { drum: 'dayan', at: -12, dur: 0.35, vel: 0.85 },  // a firmer na, shorter
  te:  { drum: 'dayan', at: -12, dur: 0.08, vel: 0.5 },   // flat hand: no ring at all
  ge:  { drum: 'baya',  at: -24, dur: 0.5,  vel: 0.85, bend: 2 },  // open bass, modulated by the palm
  ke:  { drum: 'baya',  at: -24, dur: 0.07, vel: 0.55 },  // damped slap
};

// The compound bols: dha and dhin are both drums struck together, which is why
// they carry the weight, and why losing the bayan in the khali is so audible.
const BOLS = {
  dha:  ['ge', 'na'],
  dhin: ['ge', 'tin'],
  tin:  ['tin'],
  ta:   ['ta'],
  na:   ['na'],
  ge:   ['ge'],
  ke:   ['ke'],
  te:   ['te'],
};

/**
 * Teentaal: 16 matras in four vibhags of four — the most common cycle in
 * Hindustani music, and exactly the length of this sequencer's loop, so one
 * pass of the roll is one turn of the cycle.
 *
 * `claps` are the matras counted with a clap; `khali` is the one counted with a
 * wave of the empty hand. From matra 10 the bols lose their bayan and the cycle
 * goes hollow until dhin brings it back at 14.
 */
export const TEENTAAL = {
  label: 'Teentaal (16)',
  claps: [0, 4, 12],
  khali: [8],
  bols: [
    'dha', 'dhin', 'dhin', 'dha',
    'dha', 'dhin', 'dhin', 'dha',
    'dha', 'tin',  'tin',  'ta',
    'ta',  'dhin', 'dhin', 'dha',
  ],
};

/**
 * Keherwa: 8 matras, the light cycle behind thumri, bhajan and film songs. Half
 * the loop, so it comes round twice. Spoken "dha ge na ti / na ka dhi na" — the
 * damped ti and ka are the te and ke strokes.
 */
export const KEHERWA = {
  label: 'Keherwa (8)',
  claps: [0],
  khali: [4],
  bols: ['dha', 'ge', 'na', 'te', 'na', 'ke', 'dhin', 'na'],
};

export const TALAS = { teentaal: TEENTAAL, keherwa: KEHERWA };
export const DEFAULT_TALA = 'teentaal';

const SAM_ACCENT = 1.15;    // matra 1 is the one everything else is measured from
const CLAP_ACCENT = 1.05;
const HUMANISE = 0.12;      // a hand is not a sequencer

/**
 * The theka, as notes carrying the drum and stroke each one is played on.
 *
 * Two hits landing on the same matra (dha is bayan and dayan together) are two
 * notes with the same onset — the sequencer sends them to different drums, so
 * they never collide on a voice.
 */
export function talaSequence({
  tala = TEENTAAL,
  tonic = TONIC,
  beats = BEATS,
  vel = 0.9,
} = {}) {
  const notes = [];
  for (let beat = 0; beat < beats; beat++) {
    const matra = beat % tala.bols.length;
    const accent = matra === 0 ? SAM_ACCENT : tala.claps.includes(matra) ? CLAP_ACCENT : 1;

    for (const name of BOLS[tala.bols[matra]] ?? []) {
      const stroke = STROKES[name];
      if (!stroke) continue;
      const level = vel * stroke.vel * accent * (1 - HUMANISE / 2 + Math.random() * HUMANISE);
      notes.push({
        ...makeNote(tonic + stroke.at, beat, Math.min(stroke.dur, beats - beat), Math.min(level, 1)),
        drum: stroke.drum,
        stroke: name,
        bend: stroke.bend ?? 0,
      });
    }
  }
  return notes;
}

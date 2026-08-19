import { BEATS, DRONE_OCTAVE, HIGH, LOW, TONIC } from './constants.js';
import { meendsOf, pitchesInScale } from './scales.js';

let nextId = 0;
export const makeNote = (pitch, start, dur, vel = 0.85, slide = 0) => ({
  id: `n${nextId++}`, pitch, start, dur, vel, slide,
});

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const DURATIONS = [0.5, 0.5, 1, 1, 1, 1.5, 2];  // in beats
const MOVES = [-3, -2, -1, -1, 0, 1, 1, 2, 3];  // steps along the scale

const SLIDE_FRACTIONS = [0.35, 0.5, 0.65];      // of the source note spent gliding
const MAX_SLIDE_BEATS = 1.5;
const MAX_SLIDE_SEMITONES = 7;                  // meend stays within a few notes
const MIN_SLIDE_SOURCE = 0.5;                   // too short a note has nothing to bend

// A meend can lean on a scale degree on the way: glide to it, hold it, glide on.
// The fractions are of the whole gesture — 50% gliding in, 20% holding, and the
// remaining 30% gliding out to the target.
const WAYPOINT_CHANCE = 0.5;      // of the slides that have a degree to lean on
const WAYPOINT_AT = 0.5;          // the gesture is this far along when it arrives
const WAYPOINT_HOLD = 0.2;        // ...and lingers there this much of it
const MIN_WAYPOINT_BEATS = 0.15;  // shorter than this the linger is inaudible

const DRONE_VEL = 0.85;
const DRONE_STRINGS = 2;      // Sa at DRONE_OCTAVE, plus the Sa above it
const DRONE_FALLOFF = 0.55;   // each string above the lowest is quieter

/** The tonic's pitch class placed in `octave`, MIDI-style: C1 = 24, C4 = 60. */
export const dronePitch = (tonic = TONIC, octave = DRONE_OCTAVE) =>
  12 * (octave + 1) + (((tonic % 12) + 12) % 12);

const KICK_PITCH = 36;    // C2. Not C1: the membrane's body has to survive a laptop speaker
const KICK_VEL = 0.9;
const KICK_DUR = 0.25;   // beats — the membrane's own decay outlasts this anyway

/**
 * The kick layer: one hit on every beat, four to the bar. Fixed accompaniment
 * like the drone, so it rides under whatever the melody is doing.
 */
export const kickSequence = ({ beats = BEATS, vel = KICK_VEL } = {}) =>
  Array.from({ length: Math.ceil(beats) }, (_, beat) =>
    makeNote(KICK_PITCH, beat, KICK_DUR, vel));

/**
 * The drone layer: one Sa held under the whole loop, octaves below the melody.
 * It's fixed accompaniment rather than part of the editable sequence, so
 * clearing or hand-editing notes never silences it, and it never gets pulled
 * into a legato chain.
 *
 * Like a tanpura it's more than one string: the lowest Sa carries the weight but
 * is near the floor of what speakers reproduce, so the Sa an octave up rides
 * quietly on top and keeps the drone present on small speakers. `strings: 1`
 * gives the bare bottom octave.
 */
export const droneSequence = ({
  tonic = TONIC,
  beats = BEATS,
  vel = DRONE_VEL,
  strings = DRONE_STRINGS,
} = {}) =>
  Array.from({ length: strings }, (_, i) =>
    makeNote(dronePitch(tonic) + 12 * i, 0, beats, vel * DRONE_FALLOFF ** i));

/** A meend needs room: a held note, a neighbouring target, and no rest in between. */
export const canSlide = (note, next) =>
  !!next
  && Math.abs(next.start - (note.start + note.dur)) < 1e-6
  && note.pitch !== next.pitch
  && Math.abs(next.pitch - note.pitch) <= MAX_SLIDE_SEMITONES
  && note.dur >= MIN_SLIDE_SOURCE;

export const defaultSlide = (note) => Math.min(note.dur * 0.5, MAX_SLIDE_BEATS);

/** Scale degrees strictly between two pitches — what a meend can lean on. */
export const waypointsBetween = (from, to, pool) =>
  pool.filter((p) => p > Math.min(from, to) && p < Math.max(from, to));

// The waypoint owns everything after the first glide: its hold, then its glide out.
const waypointDur = (span) => span * (1 - WAYPOINT_AT);
const waypointFits = (span) => waypointDur(span) >= MIN_WAYPOINT_BEATS;

/**
 * The shapes a raag permits for a slide from `note` into `next`, as the waypoint
 * each one leans on — `null` for a straight bend. Empty means this raag has no
 * meend joining these two notes, so they shouldn't be joined at all.
 *
 * A pattern is matched by transposing it onto the pair: the source has to land
 * on its first offset and the target on its last, at the same whole number of
 * octaves, so [7, 6, 2] describes Pa->Ma->Re in every register at once.
 */
export function allowedShapes(note, next, tonic, meends, span) {
  const from = note.pitch - tonic;
  const to = next.pitch - tonic;
  const shapes = [];
  for (const pattern of meends) {
    const octaves = from - pattern[0];
    if (octaves % 12 !== 0) continue;
    if (to !== pattern[pattern.length - 1] + octaves) continue;
    if (pattern.length < 3) shapes.push(null);
    else if (waypointFits(span)) shapes.push(tonic + pattern[1] + octaves);
  }
  return shapes;
}

/** The shapes available when a raag doesn't constrain its meends: bend anywhere. */
function freeShapes(note, next, pool, span) {
  const candidates = waypointFits(span) ? waypointsBetween(note.pitch, next.pitch, pool) : [];
  return candidates.length && Math.random() < WAYPOINT_CHANCE ? candidates : [null];
}

/**
 * Lays one slide out in time, returning the notes that replace `note`: the note
 * alone bending straight into its target, or the note plus `waypoint` carved out
 * of its tail.
 *
 * The waypoint's time always comes from the source, never the target, so `next`
 * keeps its onset and inserting one can't disturb the rhythm downstream. And it
 * is an ordinary note: `buildChains` ties it into the same legato chain, so the
 * engine attacks once and bends through it, and the roll draws it, with no
 * special case in either.
 */
export function shapeMeend(note, span, waypoint) {
  if (waypoint == null) return [{ ...note, slide: span }];

  const wpDur = waypointDur(span);
  const dur = note.dur - wpDur;          // the waypoint takes over the source's tail
  return [
    { ...note, dur, slide: span * WAYPOINT_AT },
    makeNote(waypoint, note.start + dur, wpDur, note.vel, span * (1 - WAYPOINT_AT - WAYPOINT_HOLD)),
  ];
}

/**
 * Joins some neighbouring notes with slides. Which joins are available is the
 * raag's business: a raag that lists its meends gets only those, and a pair it
 * has no meend for is left unjoined rather than bent some other way.
 */
function addSlides(notes, chance, { pool, tonic, meends }) {
  if (chance <= 0) return notes;
  const out = [];
  for (let i = 0; i < notes.length; i++) {
    const note = notes[i];
    const next = notes[i + 1];
    if (!canSlide(note, next) || Math.random() >= chance) {
      out.push(note);
      continue;
    }
    const span = Math.min(note.dur * pick(SLIDE_FRACTIONS), MAX_SLIDE_BEATS);
    const shapes = meends
      ? allowedShapes(note, next, tonic, meends, span)
      : freeShapes(note, next, pool, span);
    out.push(...(shapes.length ? shapeMeend(note, span, pick(shapes)) : [note]));
  }
  return out;
}

/**
 * A random monophonic phrase: a weighted random walk over the scale degrees
 * with mixed note lengths and the odd rest, then a pass that joins some
 * neighbouring notes with slides. Swap this out for something smarter
 * (aaroh/avaroh rules, pakad motifs, a model) without touching the UI.
 */
export function generateSequence({
  scaleId,
  tonic = TONIC,
  beats = BEATS,
  low = LOW,
  high = HIGH,
  restChance = 0.15,
  slideChance = 0.35,
} = {}) {
  const pool = pitchesInScale(scaleId, tonic, low, high);
  const notes = [];
  let index = Math.floor(pool.length / 2);  // start near the middle of the range
  let t = 0;
  while (t < beats) {
    if (Math.random() < restChance) {
      t += Math.min(pick(DURATIONS), 1);      // rests never run longer than a beat
      continue;
    }
    const dur = Math.min(pick(DURATIONS), beats - t);
    index = clamp(index + pick(MOVES), 0, pool.length - 1);
    notes.push(makeNote(pool[index], t, dur, 0.6 + Math.random() * 0.4));
    t += dur;
  }
  return addSlides(notes, slideChance, { pool, tonic, meends: meendsOf(scaleId) });
}

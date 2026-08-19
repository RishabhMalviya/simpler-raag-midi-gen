import { BEATS, DRONE_OCTAVE, HIGH, LOW, TONIC } from './constants.js';
import { droneCompanion, grammarOf, laddersInRange, meendsOf, pitchesInScale } from './scales.js';

let nextId = 0;
export const makeNote = (pitch, start, dur, vel = 0.85, slide = 0) => ({
  id: `n${nextId++}`, pitch, start, dur, vel, slide,
});

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const shuffled = (arr) => {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const EPS = 1e-9;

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

// ── The accompaniment ───────────────────────────────────────────────────────

const TANPURA_VEL = 0.85;
const TANPURA_CYCLE = 4;        // beats for one sweep across the strings
const TANPURA_RING = 2.2;       // ...and how many cycles a plucked string rings for
const TANPURA_SPREAD = 0.12;    // how unevenly the plucking hand lands, in beats

/** The tonic's pitch class placed in `octave`, MIDI-style: C1 = 24, C4 = 60. */
export const dronePitch = (tonic = TONIC, octave = DRONE_OCTAVE) =>
  12 * (octave + 1) + (((tonic % 12) + 12) % 12);

/**
 * The tanpura: four strings plucked in a slow rolling cycle, not a held chord.
 *
 * That cycle is the whole point. A tanpura is never struck together — the hand
 * works down the strings one at a time, each ringing long past the next, so the
 * drone is a continuously renewed wash rather than a sustained pad. The strings
 * are tuned Pa · Sa · Sa · Sa: three at Sa (two in the middle octave, one an
 * octave below carrying the weight) and a companion string a fourth under them,
 * on Pa — or Ma, in a raag that has no Pa, which is why this needs the raag.
 *
 * Every string sounds for `TANPURA_RING` cycles, so the plucks overlap several
 * deep and the last ones of a pass ring on into the next.
 */
export function tanpuraSequence({
  scaleId,
  tonic = TONIC,
  beats = BEATS,
  vel = TANPURA_VEL,
  cycle = TANPURA_CYCLE,
} = {}) {
  const sa = dronePitch(tonic);
  // plucked low to high in pitch order? no — in string order: the companion
  // first, then the two middle Sa, then the heavy low Sa the hand ends on.
  const strings = [
    { pitch: sa + droneCompanion(scaleId), vel: 0.55 },
    { pitch: sa + 12, vel: 0.7 },
    { pitch: sa + 12, vel: 0.6 },
    { pitch: sa, vel: 1 },
  ];
  const gap = cycle / strings.length;
  const notes = [];
  for (let start = 0; start < beats - EPS; start += cycle) {
    strings.forEach((string, i) => {
      const at = start + i * gap + (Math.random() - 0.5) * TANPURA_SPREAD;
      if (at >= beats - EPS) return;
      notes.push(makeNote(
        string.pitch,
        Math.max(at, 0),
        cycle * TANPURA_RING,
        vel * string.vel * (0.92 + Math.random() * 0.08),
      ));
    });
  }
  return notes;
}

// ── Meend ───────────────────────────────────────────────────────────────────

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
 *
 * Kan swars are left alone. A grace note is already glued to what follows it,
 * and it is an ornament rather than a meend, so the raag's meend list has no
 * say over it either way.
 */
function addSlides(notes, chance, { pool, tonic, meends }) {
  if (chance <= 0) return notes;
  const out = [];
  for (let i = 0; i < notes.length; i++) {
    const note = notes[i];
    const next = notes[i + 1];
    const spoken = note.kan || note.slide > 0 || next?.kan;
    if (spoken || !canSlide(note, next) || Math.random() >= chance) {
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

// ── Melody ──────────────────────────────────────────────────────────────────

// Where the melody lives. A raag is unfolded a phrase at a time around the
// middle octave — down to the Pa below Sa, up to the Sa above — so the register
// is deliberately much narrower than the piano roll it is drawn on.
const REGISTER_BELOW = 5;
const REGISTER_ABOVE = 12;

const STEPS = [1, 1, 1, 1, 1, 2, 2, 3];   // degrees crossed at a time: mostly stepwise
const TURN_CHANCE = 0.3;                  // ...and the line doubles back this often
const PHRASE_NOTES = [3, 4, 4, 5, 5, 6];
const BODY_DURATIONS = [0.5, 0.5, 0.5, 1, 1, 1, 1.5];
const NYAS_DURATIONS = [1.5, 2, 2, 3];    // a resting note is held, that's what makes it one
const MIN_BODY = 0.5;
const BREATHS = [0, 0, 0.5, 0.5, 1];      // beats of silence between phrases
const CADENCE_BEATS = 4;                  // the last stretch is spent coming home to Sa
const MIN_PHRASE = 2;                     // ...and a phrase shorter than this isn't worth starting
const PAKAD_CHANCE = 0.35;
const NYAS_REACH = 7;                     // a phrase settles on a nearby resting note
const PULL_LOW = -2;                      // below this the line is drawn back up...
const PULL_HIGH = 9;                      // ...and above this, back down
const PULL = 0.6;                         // how insistently — the middle octave is home

// Kan swar: a grace note flicked off just before the note it belongs to, and
// tied straight into it. It's written as a very short note that spends nearly
// all of itself gliding, which is what the ear hears as a "touch" of the
// neighbouring swar rather than a note of its own.
const KAN_CHANCE = 0.3;
const KAN_DUR = 0.25;
const KAN_GLIDE = 0.9;        // of the grace spent gliding — the rest is the touch
const KAN_FROM_ABOVE = 0.65;  // graces lean down onto their note more often than up
const KAN_MIN_HOST = 0.75;    // a note shorter than this has no room to be graced

const nearestIndex = (ladder, pitch) => {
  let best = 0;
  for (let i = 1; i < ladder.length; i++) {
    if (Math.abs(ladder[i] - pitch) < Math.abs(ladder[best] - pitch)) best = i;
  }
  return best;
};

const nearest = (ladder, pitch) => ladder[nearestIndex(ladder, pitch)];

/** The pitches a phrase is allowed to come to rest on. */
const nyasPitches = (grammar, tonic, pool) =>
  pool.filter((p) => grammar.nyas.includes((((p - tonic) % 12) + 12) % 12));

/** A resting note within reach of where the phrase has got to. */
function pickNyas(candidates, from) {
  const usable = candidates.filter((p) => p !== from);
  if (!usable.length) return null;
  const near = usable.filter((p) => Math.abs(p - from) <= NYAS_REACH);
  return pick(near.length ? near : usable);
}

/** The neighbouring swar a grace note comes off, or null if there isn't one. */
function kanNeighbour(pool, pitch) {
  const i = pool.indexOf(pitch);
  if (i < 0) return null;
  const above = pool[i + 1];
  const below = pool[i - 1];
  const wanted = Math.random() < KAN_FROM_ABOVE ? above : below;
  const grace = wanted ?? above ?? below;
  return grace != null && Math.abs(grace - pitch) <= MAX_SLIDE_SEMITONES ? grace : null;
}

/**
 * Emits one note of the line, sometimes preceded by a kan swar carved out of its
 * own front — the grace never steals time from what came before, so it can't
 * push the phrase off the beat.
 */
function emit(notes, pitch, start, dur, vel, { pool, ornamentChance }) {
  if (dur >= KAN_MIN_HOST && Math.random() < ornamentChance) {
    const grace = kanNeighbour(pool, pitch);
    if (grace != null) {
      notes.push({ ...makeNote(grace, start, KAN_DUR, vel * 0.7, KAN_DUR * KAN_GLIDE), kan: true });
      notes.push(makeNote(pitch, start + KAN_DUR, dur - KAN_DUR, vel));
      return;
    }
  }
  notes.push(makeNote(pitch, start, dur, vel));
}

const bodyVel = () => 0.6 + Math.random() * 0.3;

/**
 * Quotes a pakad — the phrase a raag is recognised by — starting from wherever
 * the melody has got to, transposed to the nearest octave that fits the register.
 * Returns null if no motif fits the room left, so the caller can walk instead.
 */
function quotePakad(ctx, { from, start, budget, fill, endOn }) {
  const { grammar, tonic, pitchSet } = ctx;
  const motifs = grammar.pakad.filter((m) => endOn == null || ((m[m.length - 1] - endOn) % 12 === 0));
  if (!motifs.length) return null;

  // try the motifs in turn, and each one in the octave nearest the line and the
  // ones either side of it, until one is both inside the register and short
  // enough for the room left
  for (const motif of shuffled(motifs)) {
    const octaves = Math.round((from - (tonic + motif[0])) / 12) * 12;
    for (const shift of [octaves, octaves - 12, octaves + 12]) {
      const pitches = motif.map((degree) => tonic + degree + shift);
      if (!pitches.every((p) => pitchSet.has(p))) continue;

      const durs = pitches.map((_, i) => (i === pitches.length - 1 ? pick(NYAS_DURATIONS) : pick(BODY_DURATIONS)));
      if (durs.reduce((a, b) => a + b, 0) > budget) continue;

      const notes = [];
      let t = start;
      pitches.forEach((pitch, i) => {
        const last = i === pitches.length - 1;
        const dur = last && fill ? start + budget - t : durs[i];   // the last note holds to sam
        emit(notes, pitch, t, dur, last ? 0.9 : bodyVel(), ctx);
        t += dur;
      });
      return { notes, end: t, pitch: pitches[pitches.length - 1] };
    }
  }
  return null;
}

/**
 * One phrase: a run of notes moving mostly stepwise along the ladder for the
 * direction it's travelling in — a raag that drops a note on the way up doesn't
 * offer it here — coming to rest on a nyas note held long enough to sound like
 * an arrival. `fill` stretches that last note to use the budget exactly, which
 * is how the final phrase lands on sam.
 */
function walkPhrase(ctx, { from, dir, start, budget, fill, resolveTo }) {
  const { ladders, nyas } = ctx;
  const target = resolveTo ?? pickNyas(nyas, from) ?? nearest(ladders.down, from);
  const nyasDur = Math.min(pick(NYAS_DURATIONS), budget);

  const notes = [];
  let t = start;
  let pitch = from;
  let bodyBudget = budget - nyasDur;
  let steps = pick(PHRASE_NOTES) - 1;

  while (steps-- > 0 && bodyBudget >= MIN_BODY) {
    if (Math.random() < TURN_CHANCE) dir = -dir;
    // gravity: a raag is developed in the middle octave and only reaches into the
    // ones either side, so a line that has drifted out gets pulled back.
    const drift = pitch - ctx.tonic;
    if (drift < PULL_LOW && Math.random() < PULL) dir = 1;
    else if (drift > PULL_HIGH && Math.random() < PULL) dir = -1;
    if (steps === 0) dir = Math.sign(target - pitch) || dir;   // approach the landing

    const ladder = dir > 0 ? ladders.up : ladders.down;
    const here = nearestIndex(ladder, pitch);
    let next = clamp(here + dir * pick(STEPS), 0, ladder.length - 1);
    if (ladder[next] === pitch) {                              // ran into the ceiling
      dir = -dir;
      next = clamp(here + dir * pick(STEPS), 0, ladder.length - 1);
    }
    if (ladder[next] === pitch) continue;

    pitch = ladder[next];
    const dur = Math.min(pick(BODY_DURATIONS), bodyBudget);
    emit(notes, pitch, t, dur, bodyVel(), ctx);
    t += dur;
    bodyBudget -= dur;
  }

  // land, on something other than the note we're already on: a phrase that ends
  // where it started never sounded like it went anywhere. Sitting on the note
  // already, the same swar an octave off is the next best arrival.
  let landing = target;
  if (landing === pitch) {
    const octaveOff = nyas.filter((p) => p !== pitch && (target - p) % 12 === 0);
    landing = octaveOff.length ? nearest(octaveOff, pitch) : (pickNyas(nyas, pitch) ?? nearest(ladders.down, pitch));
  }
  const dur = fill ? start + budget - t : Math.min(nyasDur, start + budget - t);
  if (landing !== pitch && dur >= MIN_BODY / 2) {
    emit(notes, landing, t, dur, 0.9, ctx);
    t += dur;
    pitch = landing;
  } else if (notes.length && fill) {
    notes[notes.length - 1].dur = start + budget - notes[notes.length - 1].start;  // hold to sam
    t = start + budget;
  }
  return { notes, end: t, pitch, dir };
}

/**
 * A phrase-by-phrase improvisation over the raag: quote its pakad, walk its
 * ladders, rest on its nyas notes, breathe, and come home to Sa on the last
 * beats so the loop lands back on sam. Slides are added on top of the finished
 * line, and only where the raag allows them.
 */
export function generateSequence({
  scaleId,
  tonic = TONIC,
  beats = BEATS,
  low = LOW,
  high = HIGH,
  restChance = 0.4,
  slideChance = 0.35,
  // Kan swars are slides too, so the meend control governs them — up to a
  // ceiling, past which every long note is graced and the line turns to syrup.
  ornamentChance = Math.min(slideChance, KAN_CHANCE),
} = {}) {
  const lo = Math.max(low, tonic - REGISTER_BELOW);
  const hi = Math.min(high, tonic + REGISTER_ABOVE);
  const pool = pitchesInScale(scaleId, tonic, lo, hi);
  if (!pool.length) return [];

  const grammar = grammarOf(scaleId);
  const ctx = {
    grammar,
    tonic,
    pool,
    pitchSet: new Set(pool),
    ladders: laddersInRange(scaleId, tonic, lo, hi),
    nyas: nyasPitches(grammar, tonic, pool),
    ornamentChance,
  };
  if (!ctx.ladders.up.length || !ctx.ladders.down.length) return [];

  const notes = [];
  let t = 0;
  let pitch = nearest(ctx.ladders.down, tonic);
  let dir = 1;

  while (t < beats - EPS) {
    // Whatever is left over goes to the cadence, and an earlier phrase is held
    // back from eating into it — so the line always has room to come home, and
    // only the phrase that ends on sam ever reaches the end of the cycle.
    const left = beats - t;
    const home = left <= CADENCE_BEATS + MIN_PHRASE + EPS;
    const budget = home ? left : left - CADENCE_BEATS;
    const resolveTo = home ? nearest(ctx.nyas.filter((p) => (p - tonic) % 12 === 0), pitch) : null;
    const plan = { from: pitch, dir, start: t, budget, fill: home, resolveTo, endOn: home ? 0 : null };

    const phrase = (Math.random() < PAKAD_CHANCE ? quotePakad(ctx, plan) : null)
      ?? walkPhrase(ctx, plan);

    if (phrase.end <= t) break;      // a register too cramped to phrase in at all
    notes.push(...phrase.notes);
    t = phrase.end;
    pitch = phrase.pitch;
    dir = phrase.dir ?? -dir;                            // a quoted phrase turns the line round
    if (!home) t += Math.min(Math.random() < restChance ? pick(BREATHS) : 0, beats - t);
  }

  return addSlides(notes, slideChance, { pool, tonic, meends: meendsOf(scaleId) });
}

// Meend (note slides). A note with `slide > 0` glides into the note that starts
// where it ends: the last `slide` beats of the note bend from its pitch to the
// target's, and the target is never re-attacked — one continuous gesture.
//
// Audio and the piano roll both read the layout from here so they can't disagree.

const TOL = 1e-6;

// How much of a note is actually spent gliding — always leaves some note to hold.
export const slideSpan = (note) => Math.min(Math.max(note.slide ?? 0, 0), note.dur * 0.9);

// The note a slide runs into: one starting exactly where this note ends.
function slideTarget(notes, note) {
  if (slideSpan(note) <= 0) return null;
  const end = note.start + note.dur;
  let best = null;
  for (const other of notes) {
    if (other === note || other.pitch === note.pitch) continue;
    if (Math.abs(other.start - end) > TOL) continue;
    const closer = !best || Math.abs(other.pitch - note.pitch) < Math.abs(best.pitch - note.pitch);
    if (closer) best = other;
  }
  return best;
}

/**
 * Groups notes into legato chains — runs of notes joined by slides. A note with
 * no slide is a chain of one, so callers can treat every note the same way.
 * Chains can't cycle: a target always starts later than its source.
 */
export function buildChains(notes) {
  const ordered = [...notes].sort((a, b) => a.start - b.start || a.pitch - b.pitch);
  const next = new Map();      // note -> the note it slides into
  const tied = new Set();      // notes that are somebody's slide target

  for (const note of ordered) {
    const target = slideTarget(ordered, note);
    if (!target || tied.has(target)) continue;   // at most one slide in, one out
    next.set(note, target);
    tied.add(target);
  }

  const chains = [];
  for (const note of ordered) {
    if (tied.has(note)) continue;                // picked up by its predecessor
    const chain = [note];
    for (let cur = note; next.has(cur); ) {
      cur = next.get(cur);
      chain.push(cur);
    }
    chains.push(chain);
  }
  return chains;
}

/**
 * Draw plan: `bodies` are the held (flat-pitch) part of each note, `slides` are
 * the bends between them. `tied` marks a body that isn't re-attacked.
 */
export function phraseLayout(notes) {
  const bodies = [];
  const slides = [];
  for (const chain of buildChains(notes)) {
    chain.forEach((note, i) => {
      const target = chain[i + 1];
      const span = target ? slideSpan(note) : 0;
      bodies.push({ note, start: note.start, dur: note.dur - span, tied: i > 0 });
      if (target) {
        slides.push({
          startBeat: note.start + note.dur - span,
          endBeat: target.start,
          fromPitch: note.pitch,
          toPitch: target.pitch,
          vel: note.vel,
        });
      }
    });
  }
  return { bodies, slides };
}

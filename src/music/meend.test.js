// Meend generation: the shape of a slide, which slides a raag allows, and the
// invariants a generated sequence has to hold to be playable. Run with `npm test`.
//
// These modules are pure — no React, no Tone, no DOM — so the node test runner
// imports them directly, with no build step and no test framework.

import assert from 'node:assert/strict';
import test from 'node:test';
import { BEATS, HIGH, LOW, TONIC } from './constants.js';
import { allowedShapes, generateSequence, makeNote, shapeMeend, waypointsBetween } from './generate.js';
import { buildChains, phraseLayout, slideSpan } from './phrasing.js';
import { SCALES, meendsOf, pitchesInScale } from './scales.js';

const EPS = 1e-9;
const close = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-6, `${msg}: ${a} vs ${b}`);

/**
 * The generator is driven by Math.random, so the sequence-level tests sample it
 * many times over. Seeding makes that sampling reproducible: a failure comes
 * back on every run rather than once in a hundred.
 */
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function withSeed(seed, fn) {
  const real = Math.random;
  Math.random = seeded(seed);
  try { return fn(); } finally { Math.random = real; }
}

// Yaman, on Sa = C4: Sa 60, Re 62, Ga 64, Ma(tivra) 66, Pa 67, Dha 69, Ni 71.
const YAMAN = pitchesInScale('yaman', TONIC, LOW, HIGH);
const YAMAN_MEENDS = meendsOf('yaman');
const [SA, RE, GA, MA, PA, DHA, NI] = [60, 62, 64, 66, 67, 69, 71];
const at = (pitch, start = 4, dur = 2) => makeNote(pitch, start, dur, 0.9);

test('waypointsBetween returns the degrees strictly inside the interval', () => {
  assert.deepEqual(waypointsBetween(PA, RE, YAMAN), [GA, MA]);
  assert.deepEqual(waypointsBetween(RE, PA, YAMAN), [GA, MA]);   // direction-agnostic
  assert.deepEqual(waypointsBetween(PA, MA, YAMAN), []);         // adjacent degrees
  assert.deepEqual(waypointsBetween(PA, PA, YAMAN), []);
});

test('a waypoint is carved from the source, so the target never moves', () => {
  for (const span of [0.3, 0.7, 1, 1.5]) {
    const note = at(PA);
    const [src, wp] = shapeMeend(note, span, MA);
    assert.equal(src.start, note.start, 'source onset moved');
    close(src.start + src.dur, wp.start, 'gap inside the gesture');
    close(wp.start + wp.dur, note.start + note.dur, 'gesture overran the source');
    assert.equal(wp.pitch, MA);
  }
});

test('a waypoint splits the gesture 50% glide / 20% hold / 30% glide', () => {
  for (const span of [0.3, 0.7, 1, 1.5]) {
    const [src, wp] = shapeMeend(at(PA), span, MA);
    const glideIn = src.slide, hold = wp.dur - wp.slide, glideOut = wp.slide;
    close(glideIn + hold + glideOut, span, 'gesture is not the full span');
    close(glideIn / span, 0.5, 'glide in');
    close(hold / span, 0.2, 'hold');
    close(glideOut / span, 0.3, 'glide out');
  }
});

test('a gesture never needs the slideSpan clamp', () => {
  // slideSpan caps a slide at dur * 0.9. Hitting it would mean the shaper had
  // written a slide longer than its note, and the audio would silently differ.
  for (const span of [0.3, 0.7, 1, 1.5])
    for (const n of shapeMeend(at(PA), span, MA)) close(slideSpan(n), n.slide, 'slide was clamped');
});

test('Yaman allows exactly the six listed meends', () => {
  const shapes = (from, to, span = 1) => allowedShapes(at(from), at(to, 6), TONIC, YAMAN_MEENDS, span);

  assert.deepEqual(shapes(NI - 12, GA), [RE]);       // Ni (below Sa) -> Re -> Ga
  assert.deepEqual(shapes(GA, MA), [null]);          // Ga -> Ma, a straight bend
  assert.deepEqual(shapes(PA, RE), [null, MA]);      // Pa -> Re, straight or via Ma
  assert.deepEqual(shapes(SA + 12, DHA), [NI]);      // Sa (above) -> Ni -> Dha
  assert.deepEqual(shapes(PA, GA), [MA]);            // Pa -> Ma -> Ga
});

test('a meend matches in every register, and nowhere else', () => {
  const shapes = (from, to, span = 1) => allowedShapes(at(from), at(to, 6), TONIC, YAMAN_MEENDS, span);

  for (const octave of [-12, 0, 12]) {
    assert.deepEqual(shapes(PA + octave, RE + octave), [null, MA + octave], `Pa->Re at ${octave}`);
    assert.deepEqual(shapes(GA + octave, MA + octave), [null], `Ga->Ma at ${octave}`);
  }
  // the same interval starting elsewhere is a different meend, and not listed
  assert.deepEqual(shapes(RE, SA), []);              // Re -> Sa is also -2 semitones
  assert.deepEqual(shapes(MA, GA), []);
  assert.deepEqual(shapes(GA, PA), []);              // Ga -> Ma is listed; Ga -> Pa isn't
  assert.deepEqual(shapes(RE, GA), []);              // only reachable as part of Ni -> Ga
  assert.deepEqual(shapes(PA, RE, 0.2), [null]);     // no room for Ma: the straight bend survives
  assert.deepEqual(shapes(PA, GA, 0.2), []);         // no room, and no straight Pa -> Ga to fall back on
});

test('Pa -> Ma -> Re plays as one attack bending through Ma', () => {
  const seq = [...shapeMeend(at(PA), 1, MA), at(RE, 6, 1)];
  assert.deepEqual(buildChains(seq).map((c) => c.map((n) => n.pitch)), [[PA, MA, RE]]);

  const { bodies, slides } = phraseLayout(seq);
  assert.equal(bodies.filter((b) => !b.tied).length, 1, 'the meend is re-attacked');
  assert.deepEqual(slides.map((s) => [s.fromPitch, s.toPitch]), [[PA, MA], [MA, RE]]);
  assert.ok(slides[1].startBeat > slides[0].endBeat, 'no linger between the glides');
});

/** The pattern a run of pitches spells, transposed to wherever it sits, or null. */
const spelled = (pitches, meends) => meends.find((pattern) =>
  pattern.length === pitches.length
  && pattern.every((offset, i) => offset - pattern[0] === pitches[i] - pitches[0])
  && (pitches[0] - TONIC - pattern[0]) % 12 === 0) ?? null;

/**
 * Splits a legato chain back into the meends that built it. A three-note meend
 * is tried before a two-note one because a waypoint always arrives with its
 * target; for Yaman's list no chain is ambiguous between the two.
 */
function decompose(chain, meends) {
  const pitches = chain.map((n) => n.pitch);
  const found = [];
  for (let i = 0; i < pitches.length - 1; ) {
    const three = spelled(pitches.slice(i, i + 3), meends);
    const two = spelled(pitches.slice(i, i + 2), meends);
    if (three) { found.push(three); i += 2; }
    else if (two) { found.push(two); i += 1; }
    else return null;
  }
  return found;
}

/**
 * A kan swar is glued to the note it graces, so it heads the chain without being
 * part of any meend that follows. Strip it before reading the chain as meends.
 */
const withoutKan = (chain) => (chain[0].kan ? chain.slice(1) : chain);

test('a generated Yaman sequence contains only the listed meends', () => {
  const seen = new Set();
  let slides = 0;
  withSeed(20240818, () => {
    for (let run = 0; run < 1500; run++) {
      const seq = generateSequence({ scaleId: 'yaman', slideChance: 1 });
      for (const raw of buildChains(seq)) {
        const chain = withoutKan(raw);
        if (chain.length === 1) continue;
        slides++;
        const meends = decompose(chain, YAMAN_MEENDS);
        assert.ok(meends, `run ${run}: chain ${chain.map((n) => n.pitch)} is not a listed meend`);
        for (const m of meends) seen.add(m.join(','));
      }
    }
  });
  assert.ok(slides > 100, `expected Yaman to still produce meends, got ${slides}`);
  assert.equal(seen.size, YAMAN_MEENDS.length, `only saw ${[...seen].join(' | ')}`);
});

test('a raag that lists no meends still bends freely', () => {
  withSeed(3, () => {
    const chains = [];
    for (let run = 0; run < 200; run++)
      chains.push(...buildChains(generateSequence({ scaleId: 'bilawal', slideChance: 1 })).map(withoutKan));
    assert.equal(meendsOf('bilawal'), undefined);
    assert.ok(chains.some((c) => c.length >= 2), 'no slides at all');
    assert.ok(chains.some((c) => c.length >= 3), 'no waypoints at all');
  });
});

test('generated sequences stay playable', () => {
  const scales = Object.keys(SCALES);
  withSeed(7, () => {
    for (let run = 0; run < 700; run++) {
      const scaleId = scales[run % scales.length];
      const pool = pitchesInScale(scaleId, TONIC, LOW, HIGH);
      const seq = generateSequence({ scaleId, slideChance: 1 });
      const sorted = [...seq].sort((a, b) => a.start - b.start);
      const where = (n) => `${scaleId} run ${run} @${n.start}`;

      sorted.forEach((n, i) => {
        assert.ok(n.dur > 0, `${where(n)}: non-positive duration`);
        assert.ok(n.start >= -EPS && n.start + n.dur <= BEATS + EPS, `${where(n)}: outside the loop`);
        assert.ok(pool.includes(n.pitch), `${where(n)}: pitch ${n.pitch} is off the scale`);
        close(slideSpan(n), n.slide, `${where(n)}: slide clamped`);
        if (i) assert.ok(sorted[i - 1].start + sorted[i - 1].dur <= n.start + EPS, `${where(n)}: overlap`);
      });

      // Every chain is one continuous voice: consecutive notes must abut exactly,
      // or the engine would bend into a note that has not started yet.
      for (const chain of buildChains(seq))
        for (let i = 0; i < chain.length - 1; i++)
          close(chain[i].start + chain[i].dur, chain[i + 1].start, `${where(chain[i])}: chain gap`);
    }
  });
});

test('slideChance 0 leaves the walk untouched', () => {
  withSeed(99, () => {
    for (let run = 0; run < 200; run++) {
      const seq = generateSequence({ scaleId: 'yaman', slideChance: 0 });
      assert.ok(seq.every((n) => n.slide === 0), 'a slide survived slideChance 0');
      assert.ok(seq.every((n) => !n.kan), 'a kan swar survived slideChance 0');
      assert.ok(buildChains(seq).every((c) => c.length === 1), 'a chain formed without slides');
    }
  });
});

test('a kan swar is a grace tied into the note it decorates', () => {
  withSeed(11, () => {
    let graces = 0;
    for (let run = 0; run < 300; run++) {
      const seq = generateSequence({ scaleId: 'yaman', slideChance: 1 });
      const byStart = [...seq].sort((a, b) => a.start - b.start);
      byStart.forEach((n, i) => {
        if (!n.kan) return;
        graces++;
        const host = byStart[i + 1];
        assert.ok(n.dur <= 0.25 + EPS, `kan @${n.start} is too long to be a grace: ${n.dur}`);
        assert.ok(host, `kan @${n.start} graces nothing`);
        close(n.start + n.dur, host.start, `kan @${n.start} is detached from its note`);
        assert.ok(n.slide > 0, `kan @${n.start} does not glide into its note`);
        assert.ok(YAMAN.includes(n.pitch), `kan @${n.start} is off the raag`);
      });
    }
    assert.ok(graces > 100, `expected kan swars to show up, got ${graces}`);
  });
});

test('every phrase comes home to Sa on the last beat', () => {
  const scales = Object.keys(SCALES);
  withSeed(4242, () => {
    for (let run = 0; run < 700; run++) {
      const scaleId = scales[run % scales.length];
      const seq = generateSequence({ scaleId, slideChance: run % 2 });
      const last = seq.reduce((a, b) => (b.start > a.start ? b : a));
      close(last.start + last.dur, BEATS, `${scaleId} run ${run}: the cycle does not fill`);
      assert.equal((last.pitch - TONIC) % 12, 0, `${scaleId} run ${run}: landed on ${last.pitch}, not Sa`);
    }
  });
});

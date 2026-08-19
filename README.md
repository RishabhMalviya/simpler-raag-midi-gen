# Raag MIDI Generator

A 16-beat piano roll with playback, looping, and a raag-aware melody generator, over a
tanpura and a tabla theka. React + Vite, audio via [Tone.js](https://tonejs.github.io/).

```bash
npm install
npm run dev      # http://localhost:5173
```

## What it does

- **Piano roll** — 16 beats, one turn of Teentaal, C3–C6, bar/beat/16th grid, playhead driven
  by `Tone.Transport`. Click an empty cell to add a note, click a note to delete it,
  shift-click a note to slide it into the one that follows.
- **Generate** — improvises a phrase in the selected raag, displays it, and loops it.
  **Regenerate every loop** produces a fresh one at each loop boundary.
- **Meend (slides)** — a note can bend into the next one instead of stopping: the pitch is
  held, then glides so it lands on the next note's onset, which is never re-attacked. A raag
  that lists its meends gets only those. The **Meend** slider sets how often they're used,
  and how often a kan swar decorates a note.
- **Tanpura** — four strings plucked in a rolling cycle underneath everything, tuned to the
  raag. Fixed accompaniment, so it survives Generate, Clear and hand edits.
- **Tabla** — the theka of the chosen tala on two drums, likewise fixed.
- **Loop** — on by default. With it off, playback stops after one pass.

## How the melody is built

`generateSequence()` improvises rather than shuffling: it builds one phrase at a time, and
each phrase is grammar first, notes second.

- **Aaroh and avaroh** — ascending and descending are different ladders, so a raag that drops
  a note on the way up doesn't offer it there. Yaman climbs Ni→Re, never Sa→Re.
- **Nyas** — every phrase lands on a resting note and holds it, which is what makes it a
  phrase rather than a run. Between phrases the line breathes.
- **Pakad** — the motif a raag is recognised by, quoted verbatim now and then, transposed to
  whatever octave the line is in.
- **Sam** — the last phrase is reserved for coming home: it resolves to Sa and fills the cycle
  exactly, so the loop point lands where the tabla's sam does.
- **Kan swar** — a grace note flicked off just before the note it belongs to and tied straight
  into it, written as a very short note that spends nearly all of itself gliding.
- **Register** — the line orbits the middle octave and is pulled back when it drifts, rather
  than sweeping the whole roll.

## Layout

| Path | Role |
| --- | --- |
| `src/music/constants.js` | Sequence length, grid resolution, pitch range, tonic |
| `src/music/scales.js` | Raag definitions — notes, direction, nyas, pakad, meends |
| `src/music/generate.js` | The improviser, the meend pass, and the tanpura cycle |
| `src/music/tala.js` | Talas, their thekas, and the bols each stroke is played with |
| `src/music/phrasing.js` | Slides — groups notes into legato chains, and the draw plan |
| `src/audio/instruments.js` | Timbres: the melody presets, the tanpura, the two tabla drums |
| `src/audio/voicePool.js` | Hand-allocated Tone voices (what makes slides possible) |
| `src/audio/useSequencer.js` | Tone.js transport, voices, scheduling |
| `src/components/PianoRoll.jsx` | Canvas view + playhead (knows nothing about audio) |
| `src/components/Controls.jsx` | Toolbar |
| `src/App.jsx` | State + wiring |

A note is `{ id, pitch, start, dur, vel, slide }` — `start`/`dur` in beats, `pitch` as a MIDI
number. `slide` is how many beats of the note are spent gliding into the note that starts where
it ends (`0` = no slide); `src/music/phrasing.js` is the only place that interprets it. A
generated note may also carry `kan: true`, marking it a grace note rather than a swar in its
own right. Tabla notes add `drum` (`baya` or `dayan`), the `stroke` name, and `bend`, the
semitones the bayan's pitch is dragged up after the strike.

## Extending

- **New raags** — add to `SCALES` in `src/music/scales.js`. Only `intervals` is required; add
  `aaroh`/`avaroh`, `vadi`/`samvadi`, `nyas`, `pakad` and `meends` and the generator picks each
  one up. Without them a raag is treated as a plain scale.
- **New talas** — add to `TALAS` in `src/music/tala.js` as a list of bols, one per matra, plus
  which matras are clapped and which are khali. A tala that divides 16 comes round a whole
  number of times per loop; one that doesn't will be cut off mid-cycle.
- **New bols or strokes** — `STROKES` in the same file. A stroke is a drum, a pitch relative to
  Sa, and a length: the drum is choked on note-off, so a short note *is* a damped slap and a
  long one *is* a stroke left to ring.
- **Better melodies** — `generateSequence()` is the only thing that invents notes. Anything
  returning `{ pitch, start, dur, vel }[]` drops straight in; add `slide` to a note to make it
  bend into the next one.
- **Different sound** — presets live in `src/audio/instruments.js`, and the mount effect of
  `useSequencer.js` wires each one up as `pool → effects → gain → master`. Note that
  `Tone.PolySynth` can't replace the pool: it owns its voices, so there's no handle to automate
  the pitch of a sounding note. Any monophonic instrument with a `frequency` signal
  (`Tone.MonoSynth`, `Tone.FMSynth`, `Tone.MembraneSynth`; a `Tone.Sampler` won't do it) can go
  into a pool.
- **Slide feel** — shape is fixed in `useSequencer.js`: one exponential ramp in Hz, i.e. linear
  in cents. For a more vocal meend, replace that ramp with `setValueCurveAtTime` over a curve
  that eases in and out, or overshoots slightly before settling.
- **Longer sequences** — change `BEATS` in `constants.js` and `LOOP_LENGTH` in
  `useSequencer.js` (Tone bars notation: `'4m'` = 16 beats).

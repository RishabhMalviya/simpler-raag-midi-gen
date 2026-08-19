# Raag MIDI Generator

A 16-beat piano roll with playback, looping, and a random-melody generator.
React + Vite, audio via [Tone.js](https://tonejs.github.io/).

```bash
npm install
npm run dev      # http://localhost:5173
```

## What it does

- **Piano roll** — 16 beats (4 bars of 4/4), C3–C6, bar/beat/16th grid, playhead driven by
  `Tone.Transport`. Click an empty cell to add a note, click a note to delete it,
  shift-click a note to slide it into the one that follows.
- **Slides (meend)** — a note can bend into the next one instead of stopping: the pitch is
  held, then glides so it lands on the next note's onset, which is never re-attacked. The
  **Meend** slider sets how often the generator uses them.
- **Loop** — on by default. With it off, playback stops after one pass.
- **Generate** — makes a random phrase in the selected scale, displays it, and loops it.
  **Regenerate every loop** produces a fresh phrase at each loop boundary.

## Layout

| Path | Role |
| --- | --- |
| `src/music/constants.js` | Sequence length, grid resolution, pitch range |
| `src/music/scales.js` | Scale / raag definitions — add new ones here |
| `src/music/generate.js` | Random sequence generation (swap for smarter logic) |
| `src/music/phrasing.js` | Slides — groups notes into legato chains, and the draw plan |
| `src/audio/voicePool.js` | Hand-allocated Tone.Synth voices (what makes slides possible) |
| `src/audio/useSequencer.js` | Tone.js transport, voices, scheduling |
| `src/components/PianoRoll.jsx` | Canvas view + playhead (knows nothing about audio) |
| `src/components/Controls.jsx` | Toolbar |
| `src/App.jsx` | State + wiring |

A note is `{ id, pitch, start, dur, vel, slide }` — `start`/`dur` in beats, `pitch` as a MIDI
number. `slide` is how many beats of the note are spent gliding into the note that starts where
it ends (`0` = no slide); `src/music/phrasing.js` is the only place that interprets it.

## Extending

- **New raags** — add to `SCALES` in `src/music/scales.js`; the dropdown reads it directly.
- **Better melodies** — `generateSequence()` in `src/music/generate.js` is the only thing that
  invents notes. Anything returning `{ pitch, start, dur, vel }[]` drops straight in; add
  `slide` to a note to make it bend into the next one.
- **Different sound** — the voice options and output chain live in the mount effect of
  `useSequencer.js`; add effects between the pool and `Gain`. Note that `Tone.PolySynth` can't
  replace the pool: it owns its voices, so there's no handle to automate the pitch of a
  sounding note. Any monophonic instrument with a `frequency` signal (`Tone.MonoSynth`,
  `Tone.FMSynth`, a `Tone.Sampler` won't do it) can be swapped into `voicePool.js`.
- **Slide feel** — shape is fixed in `useSequencer.js`: one exponential ramp in Hz, i.e. linear
  in cents. For a vocal meend, replace that ramp with `setValueCurveAtTime` over a curve that
  eases in and out, or overshoots slightly before settling.
- **Longer sequences** — change `BEATS` in `constants.js` and `LOOP_LENGTH` in
  `useSequencer.js` (Tone bars notation: `'4m'` = 16 beats).

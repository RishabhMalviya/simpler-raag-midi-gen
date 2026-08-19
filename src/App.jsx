import { useCallback, useMemo, useState } from 'react';
import Controls from './components/Controls';
import PianoRoll from './components/PianoRoll';
import { useSequencer } from './audio/useSequencer';
import { DEFAULT_INSTRUMENT } from './audio/instruments';
import { BEATS, STEP, pitchName } from './music/constants';
import { canSlide, defaultSlide, droneSequence, generateSequence, kickSequence, makeNote } from './music/generate';
import { DEFAULT_SCALE } from './music/scales';

export default function App() {
  const [scaleId, setScaleId] = useState(DEFAULT_SCALE);
  const [sequence, setSequence] = useState(() => generateSequence({ scaleId: DEFAULT_SCALE }));
  const [bpm, setBpm] = useState(100);
  const [loopEnabled, setLoopEnabled] = useState(true);
  const [autoRegenerate, setAutoRegenerate] = useState(false);
  const [slideChance, setSlideChance] = useState(0.35);
  const [instrumentId, setInstrumentId] = useState(DEFAULT_INSTRUMENT);

  // Fixed accompaniment, not part of the editable sequence: the low Sa and the
  // kick keep sounding through Generate, Clear and hand edits alike.
  const drone = useMemo(() => droneSequence(), []);
  const kick = useMemo(() => kickSequence(), []);

  // the sequencer calls this at each loop boundary when auto-regenerate is on
  const generate = useCallback(
    () => generateSequence({ scaleId, slideChance }),
    [scaleId, slideChance],
  );

  const { isPlaying, start, stop, toggle, getPositionBeats } = useSequencer({
    sequence, drone, kick, bpm, loopEnabled, autoRegenerate, instrumentId,
    generate,
    onRegenerate: setSequence,
  });

  const handleGenerate = useCallback(() => {
    setSequence(generate());
    if (isPlaying) stop();
    start();                       // generator mode: make it, show it, loop it
  }, [generate, isPlaying, start, stop]);

  // click empty grid to add a 1-beat note, click a note to remove it,
  // shift-click a note to slide it into whatever follows
  const handleGridClick = useCallback((pitch, beat, { slide } = {}) => {
    setSequence((prev) => {
      const hit = prev.find((n) => n.pitch === pitch && beat >= n.start && beat < n.start + n.dur);
      if (hit && slide) {
        const next = prev
          .filter((n) => n.start > hit.start)
          .sort((a, b) => a.start - b.start)[0];
        if (!canSlide(hit, next)) return prev;
        return prev.map((n) => (n === hit ? { ...n, slide: n.slide ? 0 : defaultSlide(n) } : n));
      }
      if (hit) return prev.filter((n) => n !== hit);
      const start = Math.floor(beat / STEP) * STEP;
      return [...prev, makeNote(pitch, start, Math.min(1, BEATS - start))];
    });
  }, []);

  const stats = useMemo(() => {
    const parts = [`${sequence.length} notes`, `${BEATS} beats`];
    if (drone.length) parts.push(`drone on ${pitchName(drone[0].pitch)}`);
    if (kick.length) parts.push('kick on every beat');
    return parts.join(' · ');
  }, [sequence, drone, kick]);

  return (
    <div className="app">
      <h1>Raag MIDI Generator <span>{stats}</span></h1>

      <Controls
        isPlaying={isPlaying}
        onTogglePlay={toggle}
        loopEnabled={loopEnabled}
        onLoopChange={setLoopEnabled}
        autoRegenerate={autoRegenerate}
        onAutoRegenerateChange={setAutoRegenerate}
        onGenerate={handleGenerate}
        slideChance={slideChance}
        onSlideChanceChange={setSlideChance}
        onClear={() => setSequence([])}
        scaleId={scaleId}
        onScaleChange={setScaleId}
        instrumentId={instrumentId}
        onInstrumentChange={setInstrumentId}
        bpm={bpm}
        onBpmChange={setBpm}
      />

      <div className="roll-wrap">
        <PianoRoll
          notes={sequence}
          getPositionBeats={getPositionBeats}
          onGridClick={handleGridClick}
        />
      </div>

      <p className="hint">
        Click an empty cell to add a note, click a note to delete it,
        shift-click a note to slide it into the next one.
        A low Sa drones under the whole loop and a kick lands on every beat;
        both are fixed layers, so neither is on the roll.
        Audio is a pool of Tone.js synths driven by Tone.Transport.
      </p>
    </div>
  );
}

import { useCallback, useMemo, useState } from 'react';
import Controls from './components/Controls';
import PianoRoll from './components/PianoRoll';
import { useSequencer } from './audio/useSequencer';
import { DEFAULT_INSTRUMENT } from './audio/instruments';
import { BEATS, STEP, pitchName } from './music/constants';
import { canSlide, defaultSlide, generateSequence, makeNote, tanpuraSequence } from './music/generate';
import { DEFAULT_SCALE } from './music/scales';
import { DEFAULT_TALA, TALAS, talaSequence } from './music/tala';

export default function App() {
  const [scaleId, setScaleId] = useState(DEFAULT_SCALE);
  const [sequence, setSequence] = useState(() => generateSequence({ scaleId: DEFAULT_SCALE }));
  const [bpm, setBpm] = useState(100);
  const [loopEnabled, setLoopEnabled] = useState(true);
  const [autoRegenerate, setAutoRegenerate] = useState(false);
  const [slideChance, setSlideChance] = useState(0.35);
  const [instrumentId, setInstrumentId] = useState(DEFAULT_INSTRUMENT);
  const [talaId, setTalaId] = useState(DEFAULT_TALA);

  // Fixed accompaniment, not part of the editable sequence: the tanpura and the
  // theka keep going through Generate, Clear and hand edits alike. The tanpura
  // is rebuilt when the raag changes — its companion string is tuned to a note
  // of the raag — and the theka when the tala does.
  const tanpura = useMemo(() => tanpuraSequence({ scaleId }), [scaleId]);
  const tabla = useMemo(() => talaSequence({ tala: TALAS[talaId] }), [talaId]);

  // the sequencer calls this at each loop boundary when auto-regenerate is on
  const generate = useCallback(
    () => generateSequence({ scaleId, slideChance }),
    [scaleId, slideChance],
  );

  const { isPlaying, start, stop, toggle, getPositionBeats } = useSequencer({
    sequence, tanpura, tabla, bpm, loopEnabled, autoRegenerate, instrumentId,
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
    const parts = [`${sequence.length} notes`, `${BEATS} matras`];
    if (tanpura.length) parts.push(`tanpura on ${pitchName(tanpura[tanpura.length - 1].pitch)}`);
    if (tabla.length) parts.push(TALAS[talaId].label);
    return parts.join(' · ');
  }, [sequence, tanpura, tabla, talaId]);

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
        talaId={talaId}
        onTalaChange={setTalaId}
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
        A tanpura cycles under the whole loop and the tabla plays the theka of the
        chosen tala; both are fixed layers, so neither is on the roll.
        Audio is a pool of Tone.js synths driven by Tone.Transport.
      </p>
    </div>
  );
}

import { INSTRUMENTS } from '../audio/instruments';
import { SCALES } from '../music/scales';

export default function Controls({
  isPlaying, onTogglePlay,
  loopEnabled, onLoopChange,
  autoRegenerate, onAutoRegenerateChange,
  onGenerate, onClear,
  slideChance, onSlideChanceChange,
  scaleId, onScaleChange,
  instrumentId, onInstrumentChange,
  bpm, onBpmChange,
}) {
  return (
    <div className="controls">
      <button className="btn primary" onClick={onTogglePlay}>
        {isPlaying ? '■ Stop' : '▶ Play'}
      </button>

      <label>
        <input type="checkbox" checked={loopEnabled} onChange={(e) => onLoopChange(e.target.checked)} />
        Loop
      </label>

      <div className="sep" />

      <button className="btn gen" onClick={onGenerate}>✦ Generate</button>

      <label>
        <input
          type="checkbox"
          checked={autoRegenerate}
          onChange={(e) => onAutoRegenerateChange(e.target.checked)}
        />
        Regenerate every loop
      </label>

      <label>
        Meend
        <input
          type="range" min={0} max={100} value={Math.round(slideChance * 100)}
          onChange={(e) => onSlideChanceChange(Number(e.target.value) / 100)}
        />
        <span className="value">{Math.round(slideChance * 100)}% slides</span>
      </label>

      <label>
        Scale
        <select value={scaleId} onChange={(e) => onScaleChange(e.target.value)}>
          {Object.entries(SCALES).map(([id, { label }]) => (
            <option key={id} value={id}>{label}</option>
          ))}
        </select>
      </label>

      <label>
        Instrument
        <select value={instrumentId} onChange={(e) => onInstrumentChange(e.target.value)}>
          {Object.entries(INSTRUMENTS).map(([id, { label }]) => (
            <option key={id} value={id}>{label}</option>
          ))}
        </select>
      </label>

      <div className="sep" />

      <label>
        Tempo
        <input
          type="range" min={50} max={200} value={bpm}
          onChange={(e) => onBpmChange(Number(e.target.value))}
        />
        <span className="value">{bpm} BPM</span>
      </label>

      <button className="btn" onClick={onClear}>Clear</button>
    </div>
  );
}

import { useEffect, useRef } from 'react';
import { BEATS, HIGH, LOW, ROWS, STEP, isBlackKey, pitchName } from '../music/constants';
import { phraseLayout } from '../music/phrasing';

const KEY_WIDTH = 44;   // piano-key gutter on the left

const COLORS = {
  rowWhite: '#20242f',
  rowBlack: '#1a1d26',
  gridBar: '#4a5268',
  gridBeat: '#333a4b',
  gridStep: '#282d3a',
  gridOctave: '#3a4257',
  gridRow: '#262b36',
  note: '#56d0a0',
  noteEdge: '#8bf0c6',
  slide: '#7ee0ff',
  gutter: '#0f1218',
  keyWhite: '#d8dce6',
  keyBlack: '#20242e',
  keyLabel: '#7e869b',
  playhead: '#ff6b6b',
};

/**
 * Pure view: draws `notes` on a canvas and animates the playhead from
 * `getPositionBeats()`. Latest props are kept in a ref so the rAF loop is
 * started once and never torn down by re-renders.
 *
 * Slides are drawn straight because the audio bends exponentially in Hz, which
 * is a straight line in semitones — the picture matches what you hear.
 */
export default function PianoRoll({ notes, getPositionBeats, onGridClick }) {
  const canvasRef = useRef(null);
  const propsRef = useRef({});
  propsRef.current = { notes, getPositionBeats };

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    let width = 0, height = 0, frame = 0;

    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const rowH = () => height / ROWS;
    const colW = () => (width - KEY_WIDTH) / BEATS;
    const yOf = (pitch) => (HIGH - pitch) * rowH();
    const xOf = (beat) => KEY_WIDTH + beat * colW();

    const roundRect = (x, y, w, h, r) => {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    };

    const draw = () => {
      const { notes: seq, getPositionBeats: getPos } = propsRef.current;
      const rh = rowH(), cw = colW();
      ctx.clearRect(0, 0, width, height);

      for (let p = LOW; p <= HIGH; p++) {                     // row backgrounds
        ctx.fillStyle = isBlackKey(p) ? COLORS.rowBlack : COLORS.rowWhite;
        ctx.fillRect(KEY_WIDTH, yOf(p), width - KEY_WIDTH, rh + 0.5);
      }

      ctx.lineWidth = 1;
      for (let b = 0; b <= BEATS + 1e-6; b += STEP) {          // bar / beat / 16th lines
        ctx.strokeStyle = b % 4 === 0 ? COLORS.gridBar : b % 1 === 0 ? COLORS.gridBeat : COLORS.gridStep;
        const x = xOf(b) + 0.5;
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke();
      }
      for (let p = LOW; p <= HIGH; p++) {                     // row separators
        ctx.strokeStyle = p % 12 === 0 ? COLORS.gridOctave : COLORS.gridRow;
        const y = yOf(p) + rh + 0.5;
        ctx.beginPath(); ctx.moveTo(KEY_WIDTH, y); ctx.lineTo(width, y); ctx.stroke();
      }

      const { bodies, slides } = phraseLayout(seq);

      ctx.lineCap = 'round';                                  // slides (meend)
      for (const s of slides) {
        ctx.strokeStyle = COLORS.slide;
        ctx.globalAlpha = 0.3 + 0.3 * s.vel;
        ctx.lineWidth = Math.max(2, rh * 0.55);
        ctx.beginPath();
        ctx.moveTo(xOf(s.startBeat), yOf(s.fromPitch) + rh / 2);
        ctx.lineTo(xOf(s.endBeat), yOf(s.toPitch) + rh / 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.lineCap = 'butt';
      ctx.lineWidth = 1;

      for (const b of bodies) {                               // held part of each note
        const x = xOf(b.start), y = yOf(b.note.pitch);
        const w = Math.max(3, b.dur * cw - 2), h = Math.max(3, rh - 1.5);
        const r = Math.min(3, h / 2);
        ctx.globalAlpha = 0.55 + 0.45 * b.note.vel;
        ctx.fillStyle = COLORS.note;
        roundRect(x + 1, y + 0.75, w, h, r); ctx.fill();
        ctx.globalAlpha = b.tied ? 0.45 : 1;                  // tied = not re-attacked
        ctx.strokeStyle = b.tied ? COLORS.slide : COLORS.noteEdge;
        roundRect(x + 1, y + 0.75, w, h, r); ctx.stroke();
        ctx.globalAlpha = 1;
      }

      ctx.fillStyle = COLORS.gutter;                          // keyboard gutter
      ctx.fillRect(0, 0, KEY_WIDTH, height);
      for (let p = LOW; p <= HIGH; p++) {
        const y = yOf(p);
        ctx.fillStyle = isBlackKey(p) ? COLORS.keyBlack : COLORS.keyWhite;
        ctx.fillRect(0, y, KEY_WIDTH - 5, rh - 0.5);
        if (p % 12 === 0) {
          ctx.fillStyle = COLORS.keyLabel;
          ctx.font = '9px system-ui, sans-serif';
          ctx.fillText(pitchName(p), KEY_WIDTH - 22, y + rh - 1);
        }
      }

      const pos = getPos();                                   // playhead
      if (pos !== null && pos >= 0 && pos <= BEATS) {
        ctx.strokeStyle = COLORS.playhead;
        ctx.lineWidth = 2;
        const x = xOf(pos);
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke();
      }

      frame = requestAnimationFrame(draw);
    };

    resize();
    draw();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    return () => { cancelAnimationFrame(frame); observer.disconnect(); };
  }, []);

  const handleClick = (event) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    if (x < KEY_WIDTH) return;                                // clicked the keyboard
    const beat = (x - KEY_WIDTH) / ((rect.width - KEY_WIDTH) / BEATS);
    const pitch = HIGH - Math.floor(y / (rect.height / ROWS));
    onGridClick(pitch, beat, { slide: event.shiftKey });
  };

  return <canvas ref={canvasRef} className="roll" onMouseDown={handleClick} />;
}

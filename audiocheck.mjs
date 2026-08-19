import * as Tone from 'tone';
import { TABLA, TANPURA, INSTRUMENTS } from './src/audio/instruments.js';
import { createVoicePool } from './src/audio/voicePool.js';
import { generateSequence, tanpuraSequence } from './src/music/generate.js';
import { talaSequence, TALAS } from './src/music/tala.js';
import { buildChains, slideSpan } from './src/music/phrasing.js';
const hz = (p) => Tone.Frequency(p, 'midi').toFrequency();
const beat = 60 / 100;
const log = [];
function buildLayer({ Voice, synth, size, gain, effects }, destination) {
  const chain = [...effects(), new Tone.Gain(gain)];
  for (let i = 0; i < chain.length - 1; i++) chain[i].connect(chain[i + 1]);
  chain[chain.length - 1].connect(destination);
  return createVoicePool({ size, destination: chain[0], Voice, synth });
}
async function render(which) {
  const seq = generateSequence({ scaleId: 'yaman', slideChance: 0.6 });
  const tanpura = tanpuraSequence({ scaleId: 'yaman' });
  const tabla = talaSequence({ tala: TALAS.teentaal });
  const buf = await Tone.Offline(() => {
    const master = new Tone.Limiter(-1).toDestination();
    const at = (b) => 0.05 + b * beat;
    if (which === 'all' || which === 'melody') {
      const mel = buildLayer(INSTRUMENTS.sitar, master);
      for (const chain of buildChains(seq)) {
        const first = chain[0], last = chain[chain.length - 1];
        const startAt = at(first.start), endAt = at(last.start + last.dur * 0.95);
        const v = mel.acquire(startAt, endAt);
        v.triggerAttack(hz(first.pitch), startAt, first.vel);
        for (let i = 0; i < chain.length - 1; i++) {
          const n = chain[i], t = chain[i + 1], span = slideSpan(n);
          v.frequency.setValueAtTime(hz(n.pitch), at(n.start + n.dur - span));
          v.frequency.exponentialRampToValueAtTime(hz(t.pitch), at(t.start));
        }
        v.triggerRelease(Math.max(endAt, startAt + 0.05));
      }
    }
    if (which === 'all' || which === 'tanpura') {
      const tan = buildLayer(TANPURA, master);
      for (const n of tanpura) {
        const v = tan.acquire(at(n.start), at(n.start + n.dur));
        v.triggerAttack(hz(n.pitch), at(n.start), n.vel);
        v.triggerRelease(at(n.start + n.dur));
      }
    }
    if (which === 'all' || which === 'tabla') {
      const room = TABLA.room().connect(master);
      const drums = { baya: buildLayer(TABLA.baya, room), dayan: buildLayer(TABLA.dayan, room) };
      for (const n of tabla) {
        const startAt = at(n.start);
        const v = drums[n.drum].acquire(startAt, at(n.start + n.dur));
        v.triggerAttackRelease(hz(n.pitch), n.dur * beat, startAt, n.vel);
        if (n.bend) {
          const from = startAt + TABLA.baya.synth.pitchDecay;
          v.frequency.setValueAtTime(hz(n.pitch), from);
          v.frequency.exponentialRampToValueAtTime(hz(n.pitch + n.bend), from + TABLA.baya.bendSeconds);
        }
      }
    }
  }, 17 * beat, 1, 44100);
  const d = buf.getChannelData(0);
  let peak = 0, sum = 0;
  for (let i = 0; i < d.length; i++) { peak = Math.max(peak, Math.abs(d[i])); sum += d[i] * d[i]; }
  return { peak, rms: Math.sqrt(sum / d.length) };
}
const db = (x) => (20 * Math.log10(x || 1e-9)).toFixed(1);
try {
  for (const which of ['melody', 'tanpura', 'tabla', 'all']) {
    let peak = 0, rms = 0;
    for (let i = 0; i < 5; i++) { const r = await render(which); peak = Math.max(peak, r.peak); rms += r.rms / 5; }
    log.push(`${which.padEnd(8)} peak ${db(peak)} dB   mean rms ${db(rms)} dB`);
  }
} catch (e) { log.push('ERROR ' + e.message); }
document.getElementById('out').textContent = log.join('\n');
fetch('http://localhost:8099/', { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain' }, body: log.join('\n') });

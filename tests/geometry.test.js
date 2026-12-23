import test from 'node:test';
import assert from 'node:assert/strict';
import { inflate, expMap, segment, toLab, autoSeed } from '../js/geometry.js';

const W = 260, H = 260, R = 80;
const strip = ang => { // fascia di raggio R inclinata di ang
  const m = new Uint8Array(W * H), c = Math.cos(ang), s = Math.sin(ang);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (Math.abs((x - 130) * c + (y - 130) * s) < R) m[y * W + x] = 1;
  return m;
};

test('una fascia diventa un cilindro del raggio giusto', () => {
  const h = inflate(strip(0), W, H);
  for (const dx of [0, 30, 60, 70]) {
    const e = Math.sqrt(R * R - dx * dx), g = h[130 * W + 130 + dx];
    assert.ok(Math.abs(g - e) / e < .04, `x=${dx}: atteso ${e}, trovato ${g}`);
  }
});

test('le distanze sul cilindro sono quelle reali (errore < 2%)', () => {
  const m = strip(0), h = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) h[y * W + x] = Math.sqrt(Math.max(0, R * R - (x - 130) ** 2));
  const uv = expMap(h, m, W, H, 130, 130, 400);
  for (const [dx, dy] of [[40, 0], [65, 0], [74, 0], [40, 60], [65, 80], [-60, -50], [0, 90]]) {
    const i = ((130 + dy) * W + 130 + dx) * 2, arc = R * Math.asin(dx / R), d = Math.hypot(arc, dy);
    assert.ok(Math.hypot(uv[i] - arc, uv[i + 1] - dy) / d < .02, `${dx},${dy}: atteso ${arc.toFixed(1)},${dy} trovato ${uv[i].toFixed(1)},${uv[i + 1].toFixed(1)}`);
  }
});

test('centro spostato di lato: la misura non cambia', () => {
  const m = strip(0), h = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) h[y * W + x] = Math.sqrt(Math.max(0, R * R - (x - 130) ** 2));
  const uv = expMap(h, m, W, H, 180, 130, 400), i = (130 * W + 80) * 2, arc = 2 * R * Math.asin(50 / R);
  assert.ok(Math.abs(-uv[i] - arc) / arc < .02, `atteso ${arc}, trovato ${-uv[i]}`);
});

test('su una superficie piatta la mappa e\' l\'identita\'', () => {
  const uv = expMap(new Float32Array(W * H), new Uint8Array(W * H).fill(1), W, H, 100.4, 90.3, 100), i = (120 * W + 150) * 2;
  assert.ok(Math.abs(uv[i] - 49.6) < .01 && Math.abs(uv[i + 1] - 29.7) < .01);
});

test('la mappa non esce dalla pelle', () => {
  const m = strip(.4), uv = expMap(inflate(m, W, H), m, W, H, 130, 130, 200);
  for (let i = 0; i < m.length; i++) if (!m[i]) assert.ok(Number.isNaN(uv[i * 2]));
});

test('segmentazione: separa pelle ombreggiata dallo sfondo', () => {
  const m = strip(.3), px = new Uint8Array(W * H * 4);
  for (let i = 0; i < m.length; i++) {
    const s = .65 + .35 * ((i % W) / W), c = m[i] ? [205 * s, 155 * s, 128 * s] : [70, 95, 98];
    px.set([...c, 255], i * 4);
  }
  const lab = toLab(px, W * H), g = segment(lab, W, H, ...autoSeed(lab, W, H));
  let inter = 0, uni = 0; for (let i = 0; i < m.length; i++) { inter += m[i] & g[i]; uni += m[i] | g[i]; }
  assert.ok(inter / uni > .95, `IoU ${inter / uni}`);
});

test('bacchetta: un tocco aggiunge la pelle mancante e non lo sfondo; un tocco la toglie', async () => {
  const { wand, evenChroma } = await import('../js/geometry.js'); const m = strip(0), px = new Uint8Array(W * H * 4);
  for (let i = 0; i < m.length; i++) { const s = .7 + .3 * ((i % W) / W); px.set([...(m[i] ? [205 * s, 155 * s, 128 * s] : [70, 95, 98]), 255], i * 4); }
  const ev = evenChroma(toLab(px, W * H), W, H), part = m.map((v, i) => v && i < W * 100 ? 1 : 0), g = wand(ev, part, W, H, 130, 200, 40, true);
  let bad = 0; for (let i = 0; i < m.length; i++) bad += g[i] !== m[i]; assert.ok(bad / m.length < .03, `errati ${bad}`);
  const z = wand(ev, m, W, H, 130, 130, 40, false); assert.ok(z.reduce((a, b) => a + b, 0) < m.reduce((a, b) => a + b, 0) * .06);
});

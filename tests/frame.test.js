import test from 'node:test';
import assert from 'node:assert/strict';
import { ring, paths } from '../js/frame.js';
import { tattooMap } from '../js/geometry.js';

const w = 200, h = 160;
test('riquadro: su pelle piana e\' un rettangolo esatto', () => {
  const r = ring(i => [(i % w - 100) / 10, (((i / w) | 0) - 80) / 10], w, h, 8, 4, [100, 80]), N = r.length / 4;
  for (const [k, x, y] of [[0, 60, 60], [N, 140, 60], [2 * N, 140, 100], [3 * N, 60, 100], [N / 2, 100, 60]]) assert.ok(Math.hypot(r[k][0] - x, r[k][1] - y) < 1.2, `${k}: ${r[k]}`);
  assert.ok(r.every(p => p[2] === 1));
});
test('riquadro: dove la pelle finisce prosegue diritto e resta chiuso', () => {
  const r = ring(i => i % w < 85 ? null : [(i % w - 100) / 10, (((i / w) | 0) - 80) / 10], w, h, 8, 4, [100, 80]), N = r.length / 4;
  assert.ok(Math.hypot(r[0][0] - 60, r[0][1] - 60) < 3 && Math.hypot(r[3 * N][0] - 60, r[3 * N][1] - 100) < 3); assert.equal(r[0][2], 0); assert.equal(r[N][2], 1);
  const step = r.map((p, i) => Math.hypot(p[0] - r[(i + 1) % r.length][0], p[1] - r[(i + 1) % r.length][1])); assert.ok(Math.max(...step) < 6, 'nessuno scatto');
  const [on, off] = paths(r); assert.ok(on && off);
});
test('riquadro: un lembo strappato non sposta gli angoli', () => {
  const r = ring(i => { const x = i % w, y = (i / w) | 0; return x < 75 && y > 120 ? [-3.8 + (x - 60) / 40, 1 + (y - 120) / 40] : x < 80 ? null : [(x - 100) / 10, (y - 80) / 10]; }, w, h, 8, 4, [100, 80]), N = r.length / 4;
  assert.ok(Math.hypot(r[3 * N][0] - 60, r[3 * N][1] - 100) < 8, String(r[3 * N]));
});
test('mappa: vicino a un gradino di profondita\' il disegno resta un pezzo solo', () => {
  const H = new Float32Array(w * h), M = new Uint8Array(w * h).fill(1); for (let i = 0; i < w * h; i++) { const x = i % w, y = (i / w) | 0; H[i] = x < 60 ? -(60 - x) * (2 + Math.sin(y / 4)) * 1.5 : 0; }
  const B = { w: 90, h: 40, rot: 0 }, uv = tattooMap(H, M, w, h, 90, 80, 200, 30, B), at = Uint8Array.from({ length: w * h }, (_, i) => Math.abs(uv[i * 2]) < 45 && Math.abs(uv[i * 2 + 1]) < 20 ? 1 : 0);
  let n = 0; const big = []; for (let i = 0; i < at.length; i++) if (at[i] === 1) { let c = 0; const st = [i]; at[i] = 2; while (st.length) { const q = st.pop(); c++; for (const j of [q - 1, q + 1, q - w, q + w, q - w - 1, q - w + 1, q + w - 1, q + w + 1]) if (at[j] === 1) { at[j] = 2; st.push(j); } } n++; big.push(c); }
  assert.ok(big.filter(c => c > 3).length === 1, `pezzi: ${big}`);
});
test('mappa: dove il polso rientra la pelle buona non resta senza disegno', () => {
  const W = 260, K = 200, M = new Uint8Array(W * K), H = new Float32Array(W * K); for (let y = 0; y < K; y++) for (let x = 0; x < W; x++) { const R = 70 - 26 * Math.exp(-(((x - 130) / 35) ** 2)), t = (y - 100) / R; if (Math.abs(t) < .96) { M[y * W + x] = 1; H[y * W + x] = R * Math.sqrt(1 - t * t); } }
  const all = tattooMap(H, M, W, K, 175, 100, 300, 60), uv = tattooMap(H, M, W, K, 175, 100, 300, 60, { w: 190, h: 110, rot: 0 }); let n = 0, gone = 0;
  for (let i = 0; i < W * K; i++) if (Math.abs(all[i * 2]) < 95 && Math.abs(all[i * 2 + 1]) < 55) { n++; if (uv[i * 2] !== uv[i * 2]) gone++; }
  assert.ok(n > 1e4 && gone < .01 * n, `senza disegno: ${gone} su ${n}`);
});

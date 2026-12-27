import test from 'node:test';
import assert from 'node:assert/strict';
import * as B from '../js/body.js';
import { readInk } from '../js/ink.js';

// scena 60 x 80 alla risoluzione della rete: braccio al centro, tatuaggio nero visto come stoffa, maglia nera sotto
const w = 60, h = 80, n = w * h;
function scene({ hole = false, print = false } = {}) {
  const d = new Float32Array(5 * n).fill(-6), L = new Float32Array(n).fill(95), A = new Float32Array(n), Bb = new Float32Array(n), set = (i, k, ink) => { for (let c = 0; c < 4; c++) d[c * n + i] = c === k ? 4 : -4; d[4 * n + i] = ink ? 4 : -4; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x, arm = x >= 10 && x < 50, tat = arm && y >= 20 && y < 45, mid = hole && x >= 22 && x < 34 && y >= 27 && y < 37, shirt = arm && y >= 60, p = print && x >= 24 && x < 36 && y >= 65 && y < 74;
    if (!arm) set(i, 0); else if (shirt) set(i, 1, p); else if (tat) set(i, 1, !mid); else set(i, 3); L[i] = !arm ? 95 : tat || shirt ? 15 : 68; A[i] = arm && !tat && !shirt ? 12 : 0; Bb[i] = arm && !tat && !shirt ? 16 : 0; }
  const o = { fin: { d, w, h }, seg: { d: new Float32Array(16 * n), w, h } }; B.solidInk(o, { L, A, B: Bb }, w, h); return { o, m: B.skinMaps(o, w, h), at: (x, y) => y * w + x };
}
test('il nero pieno di un tatuaggio e\' pelle, la maglia no', () => { const { m, at } = scene(); assert.ok(m.skin[at(30, 30)] > .8); assert.ok(m.skin[at(12, 22)] > .8); assert.ok(m.skin[at(30, 70)] < .2); assert.ok(m.bg[at(3, 30)] > .8); });
test('una macchia nera chiusa nel tatuaggio ne fa parte', () => { const { m, at } = scene({ hole: true }); assert.ok(m.skin[at(28, 32)] > .8); assert.ok(m.ink[at(28, 32)] > .8); });
test('una stampa sulla maglia resta fuori', () => { const { m, at } = scene({ print: true }); assert.ok(m.skin[at(30, 70)] < .2); assert.ok(m.skin[at(20, 63)] < .2); });
test('dove il tatuaggio e\' segnato a mano basta un\'ombra leggera', () => {
  const W = 120, H = 90, N = W * H, px = new Uint8ClampedArray(N * 4), mask = new Uint8Array(N).fill(1), prob = new Float32Array(N), sure = new Uint8Array(N); for (let i = 0; i < N; i++) { const on = i % W > 40 && i % W < 70 && i / W > 30 && i / W < 60, v = on ? .93 : 1; px.set([205 * v, 160 * v, 135 * v, 255], i * 4); if (on) { prob[i] = 1; sure[i] = 1; } }
  const c = a => a.ink.reduce((s, v) => s + v, 0), o = { px, mask, prob, w: W, h: H, nrm: null }; assert.ok(c(readInk({ ...o, sure })) > 700); assert.ok(c(readInk(o)) < c(readInk({ ...o, sure })));
});

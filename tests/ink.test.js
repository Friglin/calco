import test from 'node:test';
import assert from 'node:assert/strict';
import * as I from '../js/ink.js';
import { stencil } from '../js/studio.js';
const W = 160, H = 120, n = W * H, S = [.5, .28, .18], srgb = v => 255 * (v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055);
/** Pelle illuminata di lato con un quadrato di inchiostro; T: luce che passa. */
function scene(T) {
  const px = new Uint8ClampedArray(n * 4), mask = new Uint8Array(n).fill(1), prob = new Float32Array(n), bare = [];
  for (let i = 0; i < n; i++) { const x = i % W, y = (i / W) | 0, on = x > 50 && x < 110 && y > 30 && y < 90, l = .9 - .5 * x / W; prob[i] = on ? 1 : 0; bare.push(S.map(s => s * l)); for (let c = 0; c < 3; c++) px[i * 4 + c] = srgb(S[c] * l * (on ? T[c] : 1)); px[i * 4 + 3] = 255; } return { px, mask, prob, w: W, h: H, bare };
}
test('la pelle sotto un tatuaggio si ricostruisce anche con luce che cambia', () => {
  const s = scene([.1, .1, .1]), r = I.readInk(s); for (const i of [60 * W + 80, 40 * W + 60, 80 * W + 100]) { for (let c = 0; c < 3; c++) assert.ok(Math.abs(r.ref[c][i] / s.bare[i][c] - 1) < .06, 'pelle'); assert.ok(Math.abs(r.k[i] - .9) < .05, 'carico'); } assert.equal(r.ink[60 * W + 20], 0);
});
test('area in cm2, livelli e colore', () => {
  const gm = new Uint8Array(n).fill(1), run = T => { const s = scene(T), r = I.readInk(s); return I.measure(I.toGrid(r, W, H, W, H, new Float32Array(n), gm, 10), r, W, H, new Uint8Array(n)); };
  const m = run([.1, .13, .17]); assert.ok(Math.abs(m.ink - 59 * 59 / 100) < 1.5, 'area ' + m.ink); assert.equal(m.list.length, 1); assert.equal(m.col[0].k, 'nero'); assert.ok(m.lev[3] > .9 * m.ink);
  assert.equal(run([.75, .1, .1]).col[0].k, 'rosso'); assert.equal(run([.1, .25, .75]).col[0].k, 'blu'); assert.equal(run([.15, .6, .25]).col[0].k, 'verde'); assert.equal(run([.85, .75, .1]).col[0].k, 'giallo');
});
test('nero sopra copre, un disegno chiaro no, il laser aiuta', () => {
  const gm = new Uint8Array(n).fill(1), r = I.readInk(scene([.25, .25, .25])), g = I.toGrid(r, W, H, W, H, new Float32Array(n), gm, 10), full = v => [0, 1, 2].map(() => new Float32Array(n).fill(v));
  assert.ok(I.leftover(g, null).left > .99); assert.ok(I.leftover(g, full(.05)).left < .02); const a = I.leftover(g, full(.6)).left, b = I.leftover(g, full(.6), .7).left; assert.ok(a > .5 && b < a); assert.equal(I.laserNeed(g, full(.05)), 0);
});
test('da immagine a stencil: solo linee segue i contorni, solo neri tiene i pieni', () => {
  const mk = () => { const p = new Uint8ClampedArray(n * 4); for (let i = 0; i < n; i++) { const x = i % W, y = (i / W) | 0, v = x > 50 && x < 110 && y > 30 && y < 90 ? 150 : 250; p.set([v, v, v, 255], i * 4); } return p; }, a = (p, x, y) => p[(y * W + x) * 4 + 3];
  const l = stencil(mk(), W, H, { mode: 'lines', det: .5, thick: 0 }); assert.ok(Math.max(a(l, 51, 60), a(l, 52, 60), a(l, 50, 60)) > 120); assert.ok(a(l, 80, 60) < 30); assert.ok(a(l, 20, 20) < 10);
  const k = stencil(mk(), W, H, { mode: 'black', det: 1, thick: 0 }); assert.ok(a(k, 80, 60) > 220 && a(k, 20, 20) < 10);
});

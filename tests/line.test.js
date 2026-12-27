import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../js/line.js';
/** Quota di pixel grigi, ne' bianchi ne' neri, lontani dai bordi. */
const greyShare = (d, w, h) => { let g = 0, n = 0; for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) { const i = y * w + x, v = d[i]; if (v < .1) continue; n++; if (v < .75 && [i - 2, i + 2, i - 2 * w, i + 2 * w].every(j => Math.abs(d[j] - v) < .2)) g++; } return n ? g / n : 0; };
const W = 300, H = 200, blank = () => new Uint8Array(W * H), rect = (m, x0, y0, x1, y1) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) m[y * W + x] = 1; return m; }, sum = a => a.reduce((x, y) => x + y, 0);
test('distanza esatta', () => { const m = blank(); m[50 * W + 60] = 1; const d = L.dist2(m, W, H); assert.equal(d[50 * W + 60], 0); assert.equal(d[53 * W + 64], 25); assert.equal(d[0], 60 * 60 + 50 * 50); });
test('il secchiello riempie, chiude le aperture piccole e si ferma se il contorno e\' aperto', () => {
  const box = hole => { const m = rect(blank(), 50, 40, 250, 160); for (let y = 45; y < 155; y++) for (let x = 55; x < 245; x++) m[y * W + x] = 0; for (let x = 150 - hole / 2; x < 150 + hole / 2; x++) for (let y = 40; y < 45; y++) m[y * W + x] = 0; return Float32Array.from(m); };
  for (const h of [0, 8]) { const o = L.flood(box(h), W, H, 100, 100); assert.ok(o, 'apertura ' + h); assert.ok(sum(o) > 190 * 110 * .99 && sum(o) < 190 * 110 * 1.09, 'area ' + sum(o)); for (const [x, y] of [[56, 46], [243, 153], [150, 100]]) assert.ok(o[y * W + x] > .9); assert.equal(o[20 * W + 150], 0); }
  assert.equal(L.flood(box(60), W, H, 100, 100), null); assert.equal(L.flood(box(0), W, H, 52, 42), null); assert.equal(L.flood(box(0), W, H, 5, 5), null);
});
test('puntinato: la quantita\' di nero segue l\'ombra, senza grigi larghi', () => { for (const v of [.15, .3, .5]) { const o = L.dotwork(new Float32Array(W * H).fill(v), W, H, 2), c = sum(o) / o.length; assert.ok(Math.abs(c - v) < .06, v + ' -> ' + c.toFixed(3)); assert.ok(greyShare(o, W, H) < .05); } assert.equal(sum(L.dotwork(new Float32Array(W * H), W, H, 2)), 0); assert.ok(greyShare(new Float32Array(W * H).fill(.4), W, H) > .9); });
test('puntinato: una sfumatura cresce senza scalini', () => { const w = 860, h = 300, g = new Float32Array(w * h); for (let i = 0; i < g.length; i++) g[i] = (i % w) / w * .8; for (const r of [1.2, 1.5, 2.2]) { const o = L.dotwork(g, w, h, r), c = Array.from({ length: 10 }, (_, k) => { let t = 0; for (let y = 0; y < h; y++) for (let x = k * 86; x < k * 86 + 86; x++) t += o[y * w + x]; return t / 86 / h; }); for (let k = 2; k < 10; k++) assert.ok(c[k] - c[k - 1] > .02 && c[k] - c[k - 1] < .15, r + ': ' + c.map(v => v.toFixed(2))); } });

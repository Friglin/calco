// La stampa e' a misura se la pelle srotolata ridà le distanze vere: qui il corpo e' un cilindro di raggio noto.
import test from 'node:test';
import assert from 'node:assert/strict';
import { tattooMap } from '../js/geometry.js';
import * as I from '../js/ink.js';
import { sheets, printerFix } from '../js/print.js';
const w = 200, h = 160, R = 70, per = 8, H = new Float32Array(w * h), M = new Uint8Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const d = x - 99.5; if (Math.abs(d) < R - 2) { M[y * w + x] = 1; H[y * w + x] = Math.sqrt(R * R - d * d); } }
const uv = tattooMap(H, M, w, h, 99.5, 79.5, 400, 30).map(v => v / per);
test('due segni a 10 cm sulla pelle curva tornano a 10 cm sul foglio', () => {
  const s = 5 * per / R, xs = [-1, 1].map(k => 99.5 + k * R * Math.sin(s)), q = 20, un = I.unroll(uv, w, h, { x0: -7, y0: -4, x1: 7, y1: 4 }, q); assert.deepEqual([un.w, un.h], [280, 160]);
  const row = 80, col = xs.map(x => { let b = 1e9, k = 0; for (let i = 0; i < un.w; i++) { const d = Math.abs(un.at[(row * un.w + i) * 2] * w - .5 - x); if (d < b) { b = d; k = i; } } return k; }); assert.ok(Math.abs((col[1] - col[0]) / q - 10) < .2, 'cm ' + (col[1] - col[0]) / q); assert.ok(Math.abs((xs[1] - xs[0]) / per - 10) > .4, 'in linea d\'aria sarebbe diverso');
});
test('fuori dalla pelle il foglio resta vuoto, dentro non ha buchi', () => { const un = I.unroll(uv, w, h, { x0: -5, y0: -4, x1: 5, y1: 4 }, 30); let bad = 0; for (let i = 0; i < un.w * un.h; i++) if (un.at[i * 2] !== un.at[i * 2]) bad++; assert.equal(bad, 0); const far = I.unroll(uv, w, h, { x0: 30, y0: 0, x1: 32, y1: 2 }, 10); assert.ok(far.at.every(v => v !== v)); });
test('spostando il centro si ritrova il giro della mappa', () => { const a = .4, B = uv.map((v, i) => i & 1 ? Math.sin(a) * uv[i - 1] + Math.cos(a) * v : Math.cos(a) * v - Math.sin(a) * uv[i + 1]); assert.ok(Math.abs(I.turn(uv, B, 5) - a) < 1e-3); });
test('la stampante che rimpicciolisce si corregge, un numero assurdo no', () => { assert.ok(Math.abs(printerFix(4.9) * 4.9 - 5) < 1e-9); assert.equal(printerFix(3), 1); assert.equal(typeof sheets, 'function'); });

// I conti a parte (worker) devono dare gli stessi numeri di quelli fatti nella pagina.
import test from 'node:test'; import assert from 'node:assert/strict';
import { run } from '../js/calc-ops.js'; import * as A from '../js/scan.js'; import * as G from '../js/geometry.js'; import { fade, rim } from '../js/area.js';

const w = 60, h = 80, gw = 30, gh = 40, mask = Uint8Array.from({ length: w * h }, (_, i) => Math.abs(i % w - 30 - 6 * Math.sin((i / w | 0) / 12)) < 14 ? 1 : 0);
test('pelle corretta a mano: celle dal worker uguali a quelle della pagina', () => {
  const q = run('cells', { mask, net: null, D: null, w, h, gw, gh, zones: { fam: null, face: null } }), p = A.cells({ mask, w, h }, gw, gh);
  assert.equal(q.kinds, null); assert.deepEqual(q.soft, G.blur(mask, w, h, 1, 2)); for (const k of ['gm', 'parts', 'thick', 'r', 'pad', 'base', 'net3d']) assert.deepEqual(q.cells[k], p[k], k);
});
test('la sfumatura calcolata solo attorno al disegno e\' quella di tutta la foto', () => {
  const W = 90, H = 110, skin = Uint8Array.from({ length: W * H }, (_, i) => i % W > 12 && i % W < 70 ? 1 : 0), step = (a, b, v) => { v = Math.min(1, Math.max(0, (v - a) / (b - a))); return v * v * (3 - 2 * v); };
  for (const [X, Y, r] of [[40, 50, 5], [20, 8, 4], [66, 104, 7]]) {
    const on = Uint8Array.from(skin, (v, i) => v && Math.abs(i % W - X) < 13 && Math.abs((i / W | 0) - Y) < 11 ? 1 : 0), cut = rim(on, skin, W, H), open = new Float32Array(W * H); for (const i of cut) open[i] = .7;
    const one = v => Float32Array.from(v), a = G.blur(one(on), W, H, 3, 2), b = G.blur(one(skin), W, H, 3, 2), C = G.blur(one(on), W, H, r, 2), D = G.blur(one(skin), W, H, r, 2), c = new Float32Array(W * H), o = new Float32Array(W * H); for (const i of cut) { c[i] = 1; o[i] = open[i]; }
    const p = G.blur(c, W, H, r, 2), q = G.blur(o, W, H, r, 2), all = new Float32Array(W * H).fill(1); for (let i = 0; i < all.length; i++) { if (b[i] > 1e-4) all[i] = step(.32, .68, a[i] / b[i]); } for (let i = 0; i < all.length; i++) if (p[i] > 1e-5 && D[i] > 1e-4) { const k = Math.min(1, q[i] / p[i]); all[i] *= 1 - k + k * step(.5, .97, C[i] / D[i]); }
    assert.deepEqual(fade(on, skin, W, H, r, open, cut), all);
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { capsule, cover, Trail } from '../js/dab.js';
const W = 200, H = 120, blank = v => new Uint8Array(W * H).fill(v), sum = a => a.reduce((x, y) => x + y, 0);
test('il tratto e\' tondo e pieno: area giusta, senza buchi', () => {
  const m = blank(1), c = cover(m, W, H); capsule(c, m, W, H, [40.3, 60.2], [150.7, 48.9], 9.4, 0); const len = Math.hypot(110.4, 11.3), area = Math.PI * 9.4 ** 2 + 2 * 9.4 * len;
  assert.ok(Math.abs(W * H - sum(m) - area) < area * .01);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const t = Math.min(1, Math.max(0, ((x + .5 - 40.3) * 110.4 - (y + .5 - 60.2) * 11.3) / len ** 2)), d = Math.hypot(x + .5 - 40.3 - t * 110.4, y + .5 - 60.2 + t * 11.3); if (d < 8.9) assert.equal(m[y * W + x], 0); if (d > 9.9) assert.equal(m[y * W + x], 1); }
});
test('ripassare con lo stesso tratto non cambia niente, e quello opposto lo riporta indietro', () => {
  const m = blank(1), c = cover(m, W, H), go = on => capsule(c, m, W, H, [50, 50], [90, 70], 7, on); go(0); const a = m.slice(), b = c.slice(); go(0); assert.deepEqual(m, a); assert.deepEqual(c, b); go(1); assert.equal(sum(m), W * H);
});
test('fuori dalla foto non succede niente', () => { const m = blank(1), c = cover(m, W, H); assert.equal(capsule(c, m, W, H, [-50, -50], [-40, -40], 5, 0), null); assert.equal(sum(m), W * H); });
test('"Segui i bordi" prende solo i punti che somigliano', () => { const m = blank(1), c = cover(m, W, H); capsule(c, m, W, H, [100, 60], [100, 60], 10, 0, i => i % W < 100); for (let i = 0; i < m.length; i++) if (i % W >= 100) assert.equal(m[i], 1); assert.ok(sum(m) < W * H - 140); });
test('la curva parte e finisce dove la mano, e non fa spigoli', () => {
  const L = [], t = new Trail([0, 0], (a, b) => L.push([a, b])); for (const p of [[40, 0], [40, 40], [80, 40]]) t.to(p); t.end();
  assert.deepEqual(L[0], [[0, 0], [0, 0]]); assert.deepEqual(L.at(-1)[1], [80, 40]); for (let i = 1; i < L.length; i++) assert.deepEqual(L[i][0], L[i - 1][1]);
  for (let i = 2; i < L.length; i++) { const [p, q] = [L[i - 1], L[i]].map(([a, b]) => Math.atan2(b[1] - a[1], b[0] - a[0])); assert.ok(Math.abs(q - p) < .45, `piega ${q - p}`); }
});

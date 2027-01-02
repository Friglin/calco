import test from 'node:test'; import assert from 'node:assert/strict'; import { spanOf, unite, denser } from '../js/render.js';
const flat = (w, h, cx, cy) => { const uv = new Float32Array(w * h * 2); for (let i = 0; i < w * h; i++) { uv[i * 2] = i % w - cx; uv[i * 2 + 1] = ((i / w) | 0) - cy; } return uv; };
test('il riquadro contiene il disegno, girato o no', () => {
  const l = { grid: [100, 80], uv: flat(100, 80, 50, 40), w: 6, h: 2, rot: 0 }, a = spanOf(l, 5), b = spanOf({ ...l, rot: Math.PI / 2 }, 5);
  assert.ok(a[0] <= 35 && a[2] >= 65 && a[1] <= 35 && a[3] >= 45 && a[2] - a[0] < 42); assert.ok(b[2] - b[0] < b[3] - b[1]); assert.ok(b[1] <= 25 && b[3] >= 55);
});
test('fuori dalla pelle nessun riquadro', () => { const l = { grid: [20, 20], uv: new Float32Array(800).fill(NaN), w: 6, h: 2, rot: 0 }; assert.equal(spanOf(l, 5), null); });
test('i riquadri che si toccano si uniscono, gli altri no', () => { assert.deepEqual(unite([[0, 0, 10, 10], [30, 30, 40, 40], [8, 8, 31, 31]]), [[0, 0, 40, 40]]); assert.equal(unite([[0, 0, 10, 10], [10, 0, 20, 10]]).length, 2); });
test('fitto quanto serve, senza passare i pixel concessi', () => { assert.equal(denser(100, 100, 3, 6e6, 8192), 4); const k = denser(1000, 1000, 8, 4e6, 8192); assert.equal(k, 2); assert.equal(denser(3000, 3000, 8, 4e6, 8192), 1); });

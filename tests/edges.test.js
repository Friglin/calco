import test from 'node:test'; import assert from 'node:assert/strict'; import { contour, areaEdge, labelEdges } from '../js/edges.js';
const area = l => Math.abs(l.reduce((s, p, i) => { const q = l[(i + 1) % l.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2);
test('il bordo di un cerchio e\' una sola curva chiusa, liscia e della misura giusta', () => {
  const w = 60, h = 50, m = new Uint8Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) m[y * w + x] = Math.hypot(x - 30, y - 25) < 15 ? 1 : 0;
  const c = areaEdge(m, w, h); assert.equal(c.length, 1); assert.ok(Math.abs(area(c[0]) - Math.PI * 225) < 25); const r = c[0].map(p => Math.hypot(p[0] - 30.5, p[1] - 25.5)); assert.ok(Math.max(...r) - Math.min(...r) < .7, 'niente scalini');
});
test('un\'area che tocca il bordo della foto resta chiusa; un buco e\' una seconda curva', () => {
  const w = 40, h = 40, m = new Uint8Array(w * h).fill(1); for (let y = 14; y < 26; y++) for (let x = 14; x < 26; x++) m[y * w + x] = 0; const c = areaEdge(m, w, h, 1); assert.equal(c.length, 2); assert.ok(Math.max(...c.map(area)) > 1590);
  assert.equal(contour(new Float32Array(100).fill(-1), 10, 10).length, 0);
});
test('due zone vicine condividono la stessa linea e coprono tutto', () => {
  const w = 40, h = 30, k = new Uint8Array(w * h), s = new Uint8Array(w * h).fill(1); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) k[y * w + x] = x < 20 ? 2 : 5; const E = labelEdges(k, s, w, h); assert.deepEqual([...E.keys()].sort(), [2, 5]);
  const inner = l => l.flat().filter(p => p[0] > 10 && p[0] < 30 && p[1] > 1 && p[1] < 29).map(p => p[0]); for (const x of [...inner(E.get(2)), ...inner(E.get(5))]) assert.ok(Math.abs(x - 20) < .02);
});

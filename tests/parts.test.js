import test from 'node:test';
import assert from 'node:assert/strict';
import { stopAt } from '../js/parts.js';
const T = Array.from({ length: 12 }, (_, i) => [i * 64, i * 64 + 60]), W = 400, max = 12 * 64 - 4 - W;
test('freccia avanti: la prima casella tagliata diventa la prima intera', () => { const a = stopAt(T, 0, W, 1, max); assert.equal(a, 290); assert.equal(stopAt(T, max, W, 1, max), max); });
test('freccia indietro: torna fino all\'inizio senza saltare caselle', () => { let a = max, n = 0; while (a > 0 && n++ < 10) { const b = stopAt(T, a, W, -1, max); assert.ok(b < a); assert.ok(a - b < W); a = b; } assert.equal(a, 0); });
test('ogni casella si vede intera premendo solo avanti', () => { const seen = new Set(); let a = 0; for (let n = 0; n < 10; n++) { T.forEach(([x, y], i) => { if (x >= a + (a > 0 ? 24 : 0) && y <= a + W - (a < max ? 24 : 0)) seen.add(i); }); a = stopAt(T, a, W, 1, max); } assert.equal(seen.size, T.length); });

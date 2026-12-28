import test from 'node:test';
import assert from 'node:assert/strict';
import { noiseTable } from '../js/sky.js';

test('sfondo: le caselle vicine hanno gli stessi angoli, anche dove la tabella si ripete', () => {
  const N = 256, t = noiseTable(N), c = (x, y, k) => t[((y % N) * N + x % N) * 4 + k]; let bad = 0;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { if (c(x, y, 1) !== c(x + 1, y, 0) || c(x, y, 3) !== c(x + 1, y, 2)) bad++; if (c(x, y, 2) !== c(x, y + 1, 0) || c(x, y, 3) !== c(x, y + 1, 1)) bad++; }
  assert.equal(bad, 0);
});
test('sfondo: i valori sono sparsi su tutta la scala', () => {
  const t = noiseTable(), v = t.filter((_, i) => i % 4 === 0), m = v.reduce((a, b) => a + b, 0) / v.length;
  assert.ok(m > 110 && m < 145, 'media ' + m); assert.ok(new Set(v).size > 250);
});

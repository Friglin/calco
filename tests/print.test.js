import { test } from 'node:test';
import assert from 'node:assert/strict';
import { layout, density } from '../js/print.js';
test('un disegno piccolo sta su un foglio, uno largo si gira', () => { assert.deepEqual([layout(90, 120).n, layout(90, 120).turn], [1, false]); assert.deepEqual([layout(250, 100).n, layout(250, 100).turn], [1, true]); });
test('i fogli coprono sempre tutto il disegno con la sovrapposizione', () => { for (let w = 5; w <= 800; w += 37) for (let h = 5; h <= 800; h += 41) { const l = layout(w, h), [a, b] = l.turn ? [h, w] : [w, h]; assert.ok(l.cols * (l.room[0] - 10) + 10 >= a && l.rows * (l.room[1] - 10) + 10 >= b, w + 'x' + h); assert.ok((l.cols === 1 || (l.cols - 1) * (l.room[0] - 10) + 10 < a) && (l.rows === 1 || (l.rows - 1) * (l.room[1] - 10) + 10 < b), 'foglio di troppo ' + w + 'x' + h); } });
test('la memoria dei fogli resta contenuta', () => { assert.equal(density(1), 10); for (let n = 1; n <= 16; n++) assert.ok(n * 210 * 297 * density(n) ** 2 * 4 < 105e6, n + ' fogli'); });

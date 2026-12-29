import test from 'node:test';
import assert from 'node:assert/strict';
import { placeTags } from '../js/tags.js';

const box = { l: 0, t: 0, r: 400, b: 600 }, tag = (x, y, share = .1, w = 90, h = 26) => ({ x, y, w, h, share });
const covered = (tags, P) => { let n = 0; P.forEach((a, i) => P.forEach((b, j) => { if (j > i && a && b && Math.abs(a[0] - b[0]) < (tags[i].w + tags[j].w) / 2 && Math.abs(a[1] - b[1]) < (tags[i].h + tags[j].h) / 2) n++; })); return n; };

test('un nome solo resta sul suo punto', () => assert.deepEqual(placeTags([tag(200, 300)], box), [[200, 300]]));
test('dodici zone nello stesso punto: nessun nome ne copre un altro e nessuno finisce lontano', () => {
  const T = Array.from({ length: 12 }, (_, i) => tag(200 + i, 300 - i)), P = placeTags(T, box); assert.equal(covered(T, P), 0); for (const [x, y] of P) assert.ok(Math.hypot(x - 200, y - 300) < 130, `${x},${y}`);
});
test('in fondo alla finestra si va verso l\'alto, non fuori', () => {
  const T = Array.from({ length: 6 }, () => tag(200, 595)), P = placeTags(T, box); assert.equal(covered(T, P), 0); for (const [x, y] of P) assert.ok(y <= 587 && y >= 13 && x >= 45 && x <= 355);
});
test('la zona grande tiene il suo posto e si sposta la piccola', () => { const P = placeTags([tag(200, 300, .05), tag(205, 302, .6)], box); assert.deepEqual(P[1], [205, 302]); assert.notDeepEqual(P[0], [200, 300]); });
test('una zona fuori dalla finestra non ha nome', () => assert.deepEqual(placeTags([tag(-20, 300), tag(200, 700), tag(100, 100)], box), [null, null, [100, 100]]));
test('se non c\'e\' posto il nome resta dentro la finestra', () => { const T = Array.from({ length: 5 }, () => tag(50, 20)), P = placeTags(T, { l: 0, t: 0, r: 100, b: 40 }); for (const [x, y] of P) assert.ok(x >= 45 && x <= 55 && y >= 13 && y <= 27); });

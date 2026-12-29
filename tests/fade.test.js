import test from 'node:test';
import assert from 'node:assert/strict';
import { rim, fade } from '../js/area.js';

const w = 80, h = 60, skin = Uint8Array.from({ length: w * h }, (_, i) => (i / w | 0) >= 10 ? 1 : 0), on = Uint8Array.from({ length: w * h }, (_, i) => skin[i] && i % w < 40 + ((i / w | 0) % 6 < 3 ? 1 : -1) ? 1 : 0), at = (f, x, y) => f[y * w + x]; // confine a gradini attorno a x = 40

test('il confine di un disegno e\' liscio e fuori dall\'area non passa inchiostro', () => {
  const f = fade(on, skin, w, h); for (let y = 20; y < 50; y++) { assert.ok(at(f, 34, y) > .98); assert.ok(at(f, 46, y) < .02); }
  const row = x => { const v = []; for (let y = 24; y < 42; y++) v.push(at(f, x, y)); return Math.max(...v) - Math.min(...v); }; assert.ok(row(40) < .75, 'i gradini sono attenuati'); assert.ok(at(f, 20, 10) > .98, 'il profilo del corpo resta pieno');
});

test('dove la pelle continua il disegno sfuma verso il confine, dove c\'e\' un bordo resta pieno', () => {
  const cut = rim(on, skin, w, h), open = new Float32Array(w * h); assert.ok(cut.length > 40); const hard = fade(on, skin, w, h, 5, open, cut); for (const i of cut) open[i] = 1; const soft = fade(on, skin, w, h, 5, open, cut);
  assert.ok(at(hard, 34, 30) > .95); assert.ok(at(soft, 37, 30) < .4); assert.ok(at(soft, 34, 30) < at(soft, 31, 30)); assert.ok(at(soft, 20, 30) > .99); assert.ok(at(soft, 46, 30) < .01);
});

test('se tutta la pelle e\' area del disegno non c\'e\' niente da sfumare', () => { assert.equal(rim(skin, skin, w, h), null); assert.ok(fade(skin, skin, w, h).every(v => v > .99)); });

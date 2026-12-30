import test from 'node:test'; import assert from 'node:assert/strict';
import { snap } from '../js/rim.js'; import { toLab } from '../js/geometry.js';
// una mano finta: palmo e tre dita color pelle su un muro grigio. La rete vede un blocco unico, piu' largo di 4 punti.
const w = 200, h = 200, SKIN = [205, 150, 120], WALL = [120, 125, 130], hand = (x, y) => y > 90 && y < 170 && x > 60 && x < 140 || y > 40 && y <= 90 && [[60, 80], [90, 110], [120, 140]].some(([a, b]) => x > a && x < b);
const photo = (at, back = WALL) => { const px = new Uint8ClampedArray(w * h * 4); for (let i = 0; i < w * h; i++) { const c = at(i % w, i / w | 0) || back; px.set([c[0] + (i * 7919 % 7) - 3, c[1] + (i * 104729 % 7) - 3, c[2] + (i * 1299709 % 7) - 3, 255], i * 4); } return toLab(px, w * h); };
const block = (x, y) => y > 36 && y < 174 && x > 56 && x < 144, map = f => Float32Array.from({ length: w * h }, (_, i) => f(i % w, i / w | 0)), none = () => new Float32Array(w * h);
const wrong = (m, f) => { let n = 0; for (let i = 0; i < w * h; i++) if (!!m[i] !== !!f(i % w, i / w | 0)) n++; return n; };
test('il contorno torna sul bordo vero e gli spazi fra le dita si aprono', () => {
  const lab = photo((x, y) => hand(x, y) && SKIN), m = Uint8Array.from(map((x, y) => block(x, y) ? 1 : 0)), ai = { skin: map((x, y) => block(x, y) ? .95 : .05), ink: none(), face: none() }, r = snap(m, ai, lab, w, h);
  assert.ok(wrong(m, hand) > 2500); assert.ok(wrong(r, hand) < 120, String(wrong(r, hand))); assert.equal(r[70 * w + 85], 0); assert.equal(r[70 * w + 100], 1);
});
test('un tatuaggio scuro sul bordo e dentro il braccio resta pelle', () => {
  const arm = (x, y) => x > 60 && x < 140, ink = (x, y) => arm(x, y) && x < 85 && y > 80 && y < 120, lab = photo((x, y) => ink(x, y) ? [35, 35, 40] : arm(x, y) ? SKIN : null, [40, 40, 45]), m = Uint8Array.from(map((x, y) => arm(x, y) ? 1 : 0)), r = snap(m, { skin: map((x, y) => arm(x, y) ? .97 : .03), ink: map((x, y) => ink(x, y) ? .9 : 0), face: none() }, lab, w, h);
  assert.ok(wrong(r, arm) < 60, String(wrong(r, arm)));
});
test('sfondo dello stesso colore della pelle: resta quello che dice la rete', () => {
  const arm = (x, y) => x > 60 && x < 140, r = snap(Uint8Array.from(map((x, y) => arm(x, y) ? 1 : 0)), { skin: map((x, y) => arm(x, y) ? .95 : .05), ink: null }, photo(() => SKIN), w, h);
  assert.ok(wrong(r, arm) < 450, String(wrong(r, arm)));
});
test('maschera vuota o piena: non cambia', () => { const lab = photo(() => SKIN), ai = { skin: none(), ink: none() }; assert.equal(snap(new Uint8Array(w * h), ai, lab, w, h).some(v => v), false); assert.equal(snap(new Uint8Array(w * h).fill(1), { skin: none().fill(1), ink: none() }, lab, w, h).every(v => v === 1), true); });

// js/pose.js: scheletro finto su una figura di cui si conosce la risposta
import test from 'node:test';
import assert from 'node:assert/strict';
import { frameOf, skeleton } from '../js/pose.js';

const w = 160, h = 200, n = w * h, all = new Uint8Array(n).fill(1), BR = 1, AV = 2, MA = 3, PE = 5;
// di fronte: spalle a 50 e 110, braccio destro giu', avambraccio sinistro piegato davanti al petto con la mano al centro
const P = { 0: [80, 30], 1: [86, 24], 2: [74, 24], 5: [110, 60], 6: [50, 60], 7: [122, 110], 8: [38, 110], 9: [85, 85], 10: [34, 155], 11: [98, 150], 12: [62, 150] };
const pose = (s = .9) => Array.from({ length: 17 }, (_, i) => P[i] ? [P[i][0] / w, P[i][1] / h, s] : [0, 0, 0]);
const maps = k => Array.from({ length: 13 }, (_, c) => new Float32Array(n).fill(c === k ? .8 : c === MA ? .15 : .01)), best = (Q, x, y) => { let k = 0; for (let c = 1; c < 13; c++) if (Q[c][y * w + x] > Q[k][y * w + x]) k = c; return k; };
// rilievo: l'avambraccio sporge dal petto
const relief = () => { const H = new Float32Array(n); for (let i = 0; i < n; i++) { const x = i % w, y = i / w | 0, t = Math.min(1, Math.max(0, ((x - 122) * -37 + (y - 110) * -25) / (37 * 37 + 25 * 25))); H[i] = .2 * Math.exp(-((Math.hypot(x - 122 + 37 * t, y - 110 + 25 * t) / 9) ** 2)); } return H; };

test('scheletro: un avambraccio in rilievo davanti al petto diventa avambraccio, il petto resta petto', () => {
  const Q = maps(PE), F = frameOf(pose(), w, h, all); assert.ok(F); skeleton(Q, F, all, relief(), w, h);
  assert.equal(best(Q, 103, 97), AV); assert.equal(best(Q, 80, 125), PE); assert.equal(best(Q, 74, 78), MA); // la mano continua oltre il polso
});
test('scheletro: un braccio che non si vede (dietro il corpo, senza rilievo) non cambia niente', () => {
  const Q = maps(PE); skeleton(Q, frameOf(pose(), w, h, all), all, new Float32Array(n), w, h); assert.equal(best(Q, 103, 97), PE);
});
test('scheletro: il confine fra braccio e avambraccio sta al gomito', () => {
  const Q = maps(BR); skeleton(Q, frameOf(pose(), w, h, all), all, null, w, h); assert.equal(best(Q, 43, 88), BR); assert.equal(best(Q, 36, 135), AV);
});
test('scheletro: senza spalle sicure, o senza scheletro, decide la rete', () => { assert.equal(frameOf(null, w, h, all), null); assert.equal(frameOf(pose(.2), w, h, all), null); });

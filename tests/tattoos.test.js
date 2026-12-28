import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readTattoos, trust } from '../js/ink.js';

/** Pelle uniforme con macchie rotonde: [x, y, raggio, luce che resta, certezza della rete]. */
function scene(spots) {
  const w = 240, h = 180, n = w * h, px = new Uint8ClampedArray(n * 4), prob = new Float32Array(n), mask = new Uint8Array(n).fill(1);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; let k = 1; for (const [X, Y, r, l, p] of spots) if (Math.hypot(x - X, y - Y) < r) { k = l; prob[i] = p; } [205, 160, 135].forEach((v, c) => { px[i * 4 + c] = v * k; }); px[i * 4 + 3] = 255; }
  const gw = 120, gh = 90, m = gw * gh; return [{ px, mask, prob, w, h, nrm: null }, { gw, gh, vol: new Float32Array(m), gm: new Uint8Array(m).fill(1), perCm: 5, kind: new Uint8Array(m).fill(7) }];
}
test('sicuri, dubbi e scartati si separano dalla certezza della rete', () => {
  const [o, d] = scene([[60, 60, 18, .25, .99], [170, 60, 16, .3, .86], [120, 145, 14, .3, .5]]), q = readTattoos(o, d);
  assert.equal(q.m.list.length, 1); assert.ok(Math.abs(q.m.list[0].x - 30) < 2); assert.equal(q.maybe.length, 1); assert.ok(Math.abs(q.maybe[0].x - 85) < 2);
  const vera = Math.PI * 1.8 ** 2; assert.ok(Math.abs(q.m.ink / vera - 1) < .15, 'area ' + q.m.ink + ' vera ' + vera); // i dubbi non entrano nelle misure
});
test('la risposta alla domanda vale: si\' aggiunge, no toglie', () => {
  const [o, d] = scene([[60, 60, 18, .25, .99], [170, 60, 16, .3, .86]]), a = readTattoos(o, d), paint = new Int8Array(d.gw * d.gh); for (const i of a.maybe[0].cells) paint[i] = 1;
  const si = readTattoos({ ...o, paint }, d); assert.equal(si.m.list.length, 2); assert.equal(si.maybe.length, 0); const no = readTattoos({ ...o, paint: paint.map(v => -v) }, d); assert.equal(no.m.list.length, 1); assert.equal(no.maybe.length, 0);
});
test('pelle senza tatuaggi: niente elenco e niente domande', () => { const q = readTattoos(...scene([[120, 90, 20, .6, .4]])); assert.equal(q.m.list.length + q.maybe.length, 0); assert.equal(q.m.ink, 0); });
test('le ombre lontane dal punto sicuro non contano', () => { const w = 200, h = 100, p = new Float32Array(w * h).fill(.3); p[50 * w + 20] = .99; const t = trust(p, w, h); assert.ok(t[50 * w + 22] > 0); assert.equal(t[50 * w + 150], 0); });

/** Come un'ombra: un punto molto sicuro in una macchia che nel complesso convince poco. */
const ombra = (o, x, y) => { for (let i = 0; i < o.prob.length; i++) if (Math.hypot(i % o.w - x, (i / o.w | 0) - y) < 3) o.prob[i] = .97; return o; };
test('una macchia sola e poco convincente si chiede, non si afferma', () => {
  const [o, d] = scene([[60, 60, 18, .3, .7]]); ombra(o, 60, 60); const q = readTattoos(o, d); assert.equal(q.m.list.length, 0); assert.equal(q.maybe.length, 1); assert.equal(q.m.ink, 0);
  const paint = new Int8Array(d.gw * d.gh); for (const i of q.maybe[0].cells) paint[i] = 1; const si = readTattoos({ ...o, paint }, d); assert.equal(si.m.list.length, 1); assert.equal(si.maybe.length, 0);
});
test('accanto a un tatuaggio certo i pezzi piu\' deboli restano suoi, senza domande', () => { const [o, d] = scene([[60, 60, 18, .3, .7], [170, 60, 16, .25, .99]]); ombra(o, 60, 60); const q = readTattoos(o, d); assert.equal(q.m.list.length, 2); assert.equal(q.maybe.length, 0); });

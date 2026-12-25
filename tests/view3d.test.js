import { test } from 'node:test';
import assert from 'node:assert/strict';
import { body, camera } from '../js/view3d.js';

/** Cilindro verticale di raggio R al centro di una griglia w x h. */
function cylinder(w, h, R) { const n = w * h, gm = new Uint8Array(n), vol = new Float32Array(n), parts = new Int32Array(n); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const d = x - w / 2; if (Math.abs(d) < R) { const i = y * w + x; gm[i] = parts[i] = 1; vol[i] = Math.sqrt(R * R - d * d); } } return { gm, vol, parts, pad: null, D: null }; }

test('il corpo si chiude dietro: spessore vicino al diametro e mai incrociato', () => {
  const w = 80, h = 60, R = 24, b = body(cylinder(w, h, R), w, h), i = 30 * w + 40;
  assert.ok(Math.abs(b.H[i] - b.back[i] - 2 * R) < R * .45, 'spessore ' + (b.H[i] - b.back[i]));
  for (let k = 0; k < w * h; k++) if (b.on[k]) assert.ok(b.H[k] > b.back[k]);
  assert.ok(Number.isFinite(b.side.reduce((a, v) => a + v, 0)));
});
test('le normali seguono il cilindro', () => { const w = 80, h = 60, R = 24, b = body(cylinder(w, h, R), w, h); for (const d of [-12, 0, 12]) { const i = 30 * w + 40 + d; assert.ok(Math.abs(b.side[i * 4] - d / R) < .12, d + ': ' + b.side[i * 4]); assert.ok(Math.abs(b.side[i * 4 + 1]) < .03); } });
test('inerzia: breve dopo un gesto veloce, nessuna dopo una pausa', () => {
  const run = pause => { const c = camera(() => {}); c.grab(); for (let k = 0; k < 6; k++) c.turn(.04, 0, 1000 + k * 8); const a = c.c.ry; c.drop(1040 + pause); let t = 1056 + pause, n = 0; while (c.step(t) && n++ < 500) t += 16; assert.ok(n < 200); return c.c.ry - a; };
  assert.equal(run(200), 0); const d = run(4); assert.ok(d > .1 && d < .8, 'scivola ' + d);
});
test('senza animazioni le viste cambiano subito', () => { const c = camera(() => {}, () => true); c.enter({ z: 2 }); assert.equal(c.c.pop, 1); c.view('destra'); assert.ok(c.c.ry < -1); assert.equal(c.busy, false); let done = false; c.leave({ z: 1 }, () => (done = true)); assert.ok(done); });
test('lo zoom tiene fermo il punto sotto il cursore', () => { const c = camera(() => {}); c.c.x = .2; c.zoom(2, .5, 0); assert.ok(Math.abs(c.c.x - (.5 + (.2 - .5) * 2)) < 1e-9); });

test('uscita dalla vista 3D: un tocco a meta\' strada la conclude invece di annullarla', () => {
  let out = 0; const c = camera(() => {}); c.enter({}); for (let t = 0; t < 60; t++) c.step(t * 16); c.leave({ z: 1 }, () => out++); c.step(5000); assert.ok(c.leaving); c.grab(); assert.equal(out, 1); assert.ok(!c.leaving && c.c.pop === 0 && c.c.ry === 0);
  c.enter({}); for (let t = 0; t < 60; t++) c.step(6000 + t * 16); c.leave({}, () => out++); c.view(); assert.ok(!c.leaving); for (let t = 0; t < 60; t++) c.step(9000 + t * 16); assert.equal(out, 1); assert.equal(c.c.pop, 1);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { mesh, solve, find, depth, turnAt, carry, keep, tidyPup } from '../js/puppet.js';
const paint = (w, h, f) => { const a = new Uint8Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (f(x, y)) a[y * w + x] = 255; return a; }, pin = (r, p = r, a = null, z = 0) => ({ r, p, a, z }), near = (a, b, t) => Math.hypot(a[0] - b[0], a[1] - b[1]) <= t;
const area = (m, P) => { let s = 0; for (let i = 0; i < m.t.length; i += 3) { const [a, b, c] = [0, 1, 2].map(k => [P[2 * m.t[i + k]], P[2 * m.t[i + k] + 1]]); s += (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]); } return Math.abs(s / 2); };
const bar = () => mesh(paint(400, 60, () => 1), 400, 60);
test('la rete copre tutto il disegno, segue la sagoma e riempie i vuoti chiusi', () => {
  for (const [w, h] of [[300, 200], [80, 400], [401, 37]]) for (const dens of ['low', 'mid', 'high']) { const f = (x, y) => (x - w / 2) ** 2 / (w / 2) ** 2 + (y - h / 2) ** 2 / (h / 2) ** 2 < 1, m = mesh(paint(w, h, f), w, h, { dens }); for (let y = 0; y < h; y += 3) for (let x = 0; x < w; x += 3) if (f(x, y)) assert.ok(find(m, m.v, x + .5, y + .5), `${w}x${h} ${dens} ${x},${y}`); }
  const ring = mesh(paint(300, 300, (x, y) => Math.abs(Math.hypot(x - 150, y - 150) - 130) < 4), 300, 300); assert.ok(find(ring, ring.v, 150, 150)); assert.equal(find(ring, ring.v, 2, 2), null); assert.equal(mesh(new Uint8Array(100), 10, 10), null);
  const two = f => mesh(paint(300, 100, x => x < 100 || x > 140), 300, 100, { grow: f }); assert.equal(find(two(0), two(0).v, 120, 50), null); assert.ok(find(two(30), two(30).v, 120, 50));
});
test('puntine ferme: niente si muove; una sola puntina sposta tutto', () => {
  const m = bar(), still = solve(m, [pin([30, 30]), pin([370, 30])]); assert.ok(still.every((v, i) => Math.abs(v - m.v[i]) < 1e-3)); const one = solve(m, [pin([30, 30], [80, 10])]); assert.ok(one.every((v, i) => Math.abs(v - m.v[i] - (i % 2 ? -20 : 50)) < .2));
});
test('le puntine arrivano dove si trascinano e il resto si piega senza gonfiarsi', () => {
  const m = bar(), L = [pin([20, 30]), pin([200, 30]), pin([380, 30], [320, 160])], P = solve(m, L); for (const q of L) assert.ok(near(carry(m, P, ...q.r), q.p, .6), carry(m, P, ...q.r).join()); const k = area(m, P) / area(m, m.v); assert.ok(k > .93 && k < 1.07, String(k)); assert.ok(turnAt(m, P, [380, 30]) > 20);
  const F = solve(m, L, 'rigid', 2000); let far = 0; for (let i = 0; i < P.length; i += 2) far = Math.max(far, Math.hypot(P[i] - F[i], P[i + 1] - F[i + 1])); assert.ok(far < 9, 'lontano dalla forma finale: ' + far);
});
test('rotazione fissa, mezzo giro e modo che allunga', () => {
  const m = bar(), P = solve(m, [pin([200, 30], [200, 30], 90)]); assert.ok(near(carry(m, P, 380, 30), [200, 210], 2), carry(m, P, 380, 30).join()); assert.ok(Math.abs(turnAt(m, P, [200, 30]) - 90) < 1); const H = solve(m, [pin([200, 30], [200, 30], 180)]); assert.ok(near(carry(m, H, 380, 30), [20, 30], 2));
  const pull = [pin([20, 30]), pin([380, 30], [560, 30])]; assert.ok(area(m, solve(m, pull, 'stretch')) > area(m, solve(m, pull, 'rigid')) * 1.15);
});
test('un pezzo staccato segue quello vicino, e la profondita\' mette davanti la puntina alta', () => {
  const m = mesh(paint(300, 100, x => x < 100 || x > 140), 300, 100), P = solve(m, [pin([50, 50], [50, 90])]); assert.ok(near(carry(m, P, 250, 50), [250, 90], .5)); const Q = solve(m, [pin([50, 50], [50, 90]), pin([250, 50])]); assert.ok(near(carry(m, Q, 250, 50), [250, 50], .5));
  const t = depth(m, [pin([50, 50]), pin([250, 50], [250, 50], null, 1)]); assert.equal(t.length, m.t.length); assert.ok(m.v[2 * t[0]] > 130); assert.ok(m.v[2 * t.at(-1)] < 130);
});
test('la forma salvata si rilegge uguale e quella rotta si scarta', () => {
  const m = bar(), L = [pin([20, 30], [40, 60], 12, 2)], k = keep({ how: 'normal', dens: 'mid', grow: 4 }, m, L, solve(m, L)); assert.deepEqual(tidyPup(JSON.parse(JSON.stringify(k))), k); for (const bad of [null, {}, { ...k, t: [0, 1, 99999] }, { ...k, p: [1, 2] }, { ...k, pins: [] }, { ...k, v: k.v.map(() => NaN) }]) assert.equal(tidyPup(bad), null);
});
test('una rete fitta si risolve in fretta', () => { const m = mesh(paint(900, 900, () => 1), 900, 900, { dens: 'high' }), L = [pin([50, 50]), pin([850, 50]), pin([450, 850], [700, 700])]; solve(m, L); const t = performance.now(); solve(m, L.map((p, i) => i === 2 ? pin(p.r, [690, 710]) : p)); const ms = performance.now() - t; assert.ok(ms < 150, ms + ' ms'); console.log(m.v.length / 2, 'punti', ms | 0, 'ms'); });

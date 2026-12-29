import { test } from 'node:test';
import assert from 'node:assert/strict';
import { axisOf, copies, rays, moved, tidyAxis, stickTurn, SYM } from '../js/symmetry.js';
const D = { w: 200, h: 100 }, near = (a, b, m) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 1e-6, `${m || ''} ${a} ${b}`)), C = axisOf(D);

test('al centro la simmetria verticale e i mandala restano quelli di sempre', () => {
  near(copies('m', C)(30, 40)[1], [170, 40, Math.PI, -1]);
  const L = copies('4', C)(110, 50); near(L.map(p => p[0]), [110, 100, 90, 100]); near(L.map(p => p[1]), [50, 60, 50, 40]);
  assert.equal(copies('1', C)(3, 4).length, 1); for (const [k] of SYM) near(copies(k, C)(3, 4)[0].slice(0, 2), [3, 4], k);
});
test('orizzontale e doppio asse', () => {
  near(copies('h', C)(30, 40)[1].slice(0, 2), [30, 60]);
  const L = copies('d', C)(30, 40).map(p => p.slice(0, 2)); near(L[1], [170, 40]); near(L[2], [30, 60]); near(L[3], [170, 60]);
});
test('asse spostato e girato: i punti sull\'asse restano fermi, gli altri tornano dopo due specchi', () => {
  const ax = { x: 40, y: 30, a: .5 }, f = copies('m', ax), on = [40 + Math.sin(.5) * 25, 30 - Math.cos(.5) * 25]; near(f(...on)[1].slice(0, 2), on); const p = f(70, 90)[1]; near(f(p[0], p[1])[1].slice(0, 2), [70, 90]);
  near([Math.cos(rays('m', .5)[0]), Math.sin(rays('m', .5)[0])], [Math.sin(.5), -Math.cos(.5)]);
  // una punta diritta (angolo b) si specchia sull'asse: la direzione della copia e' quella della retta specchiata
  const b = .3, q = f(40 + Math.cos(b), 30 + Math.sin(b))[1], dir = b * q[3] + q[2]; near([Math.cos(dir), Math.sin(dir)], [q[0] - 40, q[1] - 30]);
});
test('ridimensionando, girando o specchiando il foglio l\'asse lo segue', () => {
  const v = { x: 40, y: 30, a: .5 }, same = (m, p) => { const w = moved(v, m), t = (x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]], a = copies('m', v)(...p)[1], b = copies('m', w)(...t(...p))[1]; near(b.slice(0, 2), t(a[0], a[1])); };
  same([2, 0, 0, 2, 0, 0], [10, 80]); same([0, 1, -1, 0, 100, 0], [10, 80]); same([-1, 0, 0, 1, 200, 0], [10, 80]); assert.equal(moved(null, [1, 0, 0, 1, 0, 0]), null);
});
test('assi letti da file e aggancio degli angoli', () => {
  assert.equal(tidyAxis({ x: 1, y: NaN, a: 0 }), null); assert.equal(tidyAxis({ x: 1e6, y: 0, a: 0 }), null); assert.deepEqual(tidyAxis({ x: 1, y: 2, a: 0, z: 9 }), { x: 1, y: 2, a: 0 });
  near([stickTurn(.02)], [0]); near([stickTurn(.2)], [.2]); near([stickTurn(.2, true)], [Math.PI / 12]); near([stickTurn(.02, false, false)], [.02]);
});

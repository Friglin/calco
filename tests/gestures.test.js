import test from 'node:test'; import assert from 'node:assert/strict';
import { digits, alone, eyes, sameEyes, setEyes, tipDrag } from '../js/gestures.js';
test('numeri: una cifra vale le decine, due vicine il valore esatto', () => {
  let m = digits(null, 4, 'op', 0); assert.equal(m.v, 40); m = digits(m, 5, 'op', 400); assert.equal(m.v, 45); m = digits(m, 7, 'op', 600); assert.equal(m.v, 70, 'la terza ricomincia');
  assert.equal(digits(null, 0, 'op', 0).v, 100); assert.equal(digits(digits(null, 0, 'op', 0), 0, 'op', 100).v, 0); assert.equal(digits(digits(null, 0, 'op', 0), 5, 'op', 100).v, 5);
  assert.equal(digits(digits(null, 2, 'op', 0), 3, 'op', 1500).v, 30, 'troppo tardi'); assert.equal(digits(digits(null, 2, 'op', 0), 3, 'flow', 100).v, 30, 'altro comando');
});
test('un livello da solo e ritorno, anche dentro un gruppo spento', () => {
  const D = { paper: true, groups: { 1: { on: false, name: 'a' }, 2: { on: true } }, layers: [{ id: 1, on: true, gid: 0 }, { id: 2, on: false, gid: 1 }, { id: 3, on: true, gid: 1 }, { id: 4, on: true, gid: 2 }] }, was = eyes(D), s = alone(D, { l: 2 });
  assert.ok(!sameEyes(D, s)); setEyes(D, s); assert.deepEqual(D.layers.map(l => l.on), [false, true, false, false]); assert.equal(D.groups[1].on, true); assert.equal(D.groups[1].name, 'a'); assert.equal(D.paper, false); assert.ok(sameEyes(D, alone(D, { l: 2 })));
  D.layers.push({ id: 9, on: true, gid: 0 }); setEyes(D, was); assert.deepEqual(D.layers.map(l => l.on), [true, false, true, true, true]); assert.equal(D.groups[1].on, false); assert.ok(D.paper);
  setEyes(D, alone(D, { g: 1 })); assert.deepEqual(D.layers.map(l => l.on), [false, false, true, false, false], 'nel gruppo restano gli occhi che c\'erano'); assert.equal(D.groups[1].on, true);
  setEyes(D, alone(D, {})); assert.ok(D.paper && D.layers.every(l => !l.on));
});
test('punta trascinata: proporzionale, dentro i limiti', () => {
  assert.deepEqual(tipDrag(40, 50, 0, 0), { size: 40, hard: 50 }); assert.ok(tipDrag(40, 50, 60, 0).size > 70); assert.ok(tipDrag(4, 50, 10, 0).size < 5); assert.deepEqual(tipDrag(40, 50, 9e3, 9e3), { size: 600, hard: 100 }); assert.deepEqual(tipDrag(40, 50, -9e3, -9e3), { size: 1, hard: 0 });
});

import test from 'node:test'; import assert from 'node:assert/strict';
import { lean, settle, reach } from '../js/drawer.js';
test('finestra laterale: di lato si apre, in verticale la pagina scorre', () => { assert.equal(lean(4, 3), ''); assert.equal(lean(30, 8), 'x'); assert.equal(lean(-30, 8), 'x'); assert.equal(lean(12, 30), 'y'); assert.equal(lean(20, 20), 'y'); });
test('finestra laterale: decide la velocita\', poi quanto e\' fuori', () => { assert.equal(settle(.2, .8), true); assert.equal(settle(.8, -.8), false); assert.equal(settle(.4, 0, false), true); assert.equal(settle(.2, .1, false), false); assert.equal(settle(.6, 0, true), false); assert.equal(settle(.8, 0, true), true); });
test('finestra laterale: segue il dito e non esce dai limiti', () => { assert.equal(reach(false, 150, 300), .5); assert.equal(reach(true, -150, 300), .5); assert.equal(reach(false, 900, 300), 1); assert.equal(reach(false, -50, 300), 0); assert.equal(reach(true, 40, 300), 1); });

import test from 'node:test';
import assert from 'node:assert/strict';
import { FX, tidyFx, reach, scaleFx, lit } from '../js/fx.js';
test('effetti salvati male si riparano o si scartano', () => { const f = tidyFx({ shadow: { op: 900, dist: 'x', color: 'red', on: true }, boh: { on: true }, stroke: { size: 9, pos: 'zzz' }, glow: null }); assert.deepEqual(Object.keys(f), ['shadow', 'stroke']); assert.deepEqual([f.shadow.op, f.shadow.dist, f.shadow.color, f.stroke.size, f.stroke.pos], [100, FX.shadow[1].dist, '#000000', 9, 'out']); assert.equal(tidyFx(null), null); assert.equal(tidyFx({}), null); });
test('gli effetti spenti non occupano spazio', () => { const f = tidyFx({ shadow: { on: false }, stroke: { on: true, size: 20 } }); assert.equal(reach(f), 22); assert.ok(lit(f)); assert.equal(reach(tidyFx({ glow: { on: false } })), 0); });
test('ingrandendo il foglio crescono anche loro', () => { const f = scaleFx(tidyFx({ shadow: { dist: 10, size: 20, op: 50 } }), 2); assert.deepEqual([f.shadow.dist, f.shadow.size, f.shadow.op], [20, 40, 50]); });

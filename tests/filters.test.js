import test from 'node:test';
import assert from 'node:assert/strict';
import { KIND, tidyFlt, turnFlt, carryFlt, live } from '../js/filters.js';
import { actIcon } from '../js/icons.js';
const one = (k, p, o) => ({ L: [{ k, p, ...o }] });
test('un filtro salvato torna uguale, uno sconosciuto si scarta, i valori fuori misura rientrano', () => {
  const f = tidyFlt({ L: [{ k: 'f.gauss', p: { r: 7.5 }, on: false, op: .4, mode: 'multiply' }, { k: 'boh', p: {} }, { k: 'f.noise', p: { a: 999, m: 0 } }, null], hid: true }); assert.equal(f.L.length, 2); assert.deepEqual(f.L[0], { k: 'f.gauss', p: { r: 7.5 }, on: false, op: .4, mode: 'multiply' }); assert.deepEqual(f.L[1].p, { a: 100, m: 0 }); assert.equal(f.hid, true);
  assert.equal(tidyFlt(null), null); assert.deepEqual(tidyFlt({ L: [] }), { L: [] }); assert.equal(tidyFlt(one('f.gauss', { r: 2 }, { mode: 'strano' }), new Set(['multiply'])).L[0].mode, 'source-over'); assert.deepEqual(tidyFlt(JSON.parse(JSON.stringify(f))), f);
});
test('curve e livelli rovinati tornano a posto', () => {
  const c = tidyFlt(one('a.cur', { ch: { rgb: [[0, 0], [100, 400], ['x', 1]], r: 'no' } })).L[0].p.ch; assert.deepEqual(c.rgb, [[0, 0], [100, 255]]); assert.deepEqual(c.r, [[0, 0], [255, 255]]); const l = tidyFlt(one('a.lev', { ch: { rgb: { b: 20, g: 0 } } })).L[0].p.ch; assert.equal(l.rgb.b, 20); assert.equal(l.rgb.g, .1);
});
test('ogni filtro parte con valori che la lettura accetta', () => { for (const k in KIND) { const p = KIND[k].start(); assert.deepEqual(tidyFlt(one(k, p)).L[0].p, p, k); assert.ok(KIND[k].name); } });
test('il foglio raddoppia: raggio e misure pure, il resto no', () => {
  const f = { L: [{ k: 'f.gauss', p: { r: 5 }, on: true, op: 1 }, { k: 's.lines', p: { det: .5, thick: 2, u: 1.2 }, on: true, op: 1 }, { k: 'f.median', p: { r: 3 }, on: true, op: 1 }] }, g = turnFlt(f, [2, 0, 0, 2, 0, 0]);
  assert.equal(g.L[0].p.r, 10); assert.deepEqual(g.L[1].p, { det: .5, thick: 2, u: 2.4 }); assert.equal(g.L[2].p.r, 4); assert.equal(f.L[0].p.r, 5); assert.equal(turnFlt(f, [0, 1, -1, 0, 9, 0]).L, f.L); assert.equal(turnFlt(null, [1, 0, 0, 1, 0, 0]), null);
});
test('la maschera segue il livello senza cambiare quella di prima', () => { const f = { L: [], mask: { c: 1, m: [1, 0, 0, 1, 5, 5] } }, g = carryFlt(f, [1, 0, 0, 1, 10, -5]); assert.deepEqual(g.mask.m, [1, 0, 0, 1, 15, 0]); assert.deepEqual(f.mask.m, [1, 0, 0, 1, 5, 5]); });
test('spenti, nascosti o a zero non contano', () => { const q = { k: 'f.gauss', p: { r: 1 }, on: true, op: 1 }; assert.ok(live({ L: [q] })); for (const f of [null, { L: [] }, { L: [q], hid: true }, { L: [{ ...q, on: false }] }, { L: [{ ...q, op: 0 }] }]) assert.ok(!live(f)); });
test('la cronologia ha un\'icona per i filtri', () => { for (const n of ['Modifica filtro', 'Elimina filtri', 'Ordina filtri', 'Rasterizza filtri', 'Converti per filtri avanzati', 'Copia filtro']) assert.equal(actIcon(n), 'fx', n); assert.equal(actIcon('Nascondi filtro'), 'eye'); assert.equal(actIcon('Maschera dei filtri'), 'mask'); });

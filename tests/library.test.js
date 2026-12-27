import test from 'node:test'; import assert from 'node:assert/strict'; import { originOf, inView, clientsOf } from '../js/library.js'; import { tidyFolders, tidyStencil } from '../js/store.js';
const L = [{ id: 'a', at: 1, src: 'file', dir: 'd1' }, { id: 'b', at: 3, src: 'ai' }, { id: 'c', at: 2, doc: { layers: [{ name: 'Carta' }, { name: 'Disegno' }] } }, { id: 'd', at: 4, doc: { layers: [{ name: 'Disegno' }] } }], ids = l => l.map(s => s.id).join('');
test('gli stencil si dividono per provenienza, anche quelli salvati prima', () => { assert.equal(originOf(L[2]), 'hand'); assert.equal(originOf(L[3]), 'ai'); assert.equal(ids(inView(L, 'all')), 'dbca'); assert.equal(ids(inView(L, 'ai')), 'db'); assert.equal(ids(inView(L, 'file')), 'a'); });
test('una cartella mostra solo i suoi stencil; se non esiste piu\' e\' vuota', () => { assert.equal(ids(inView(L, 'dir:d1', [{ id: 'd1', name: 'X' }])), 'a'); assert.equal(inView(L, 'dir:d1', []).length, 0); assert.equal(inView(L, 'boh').length, 0); });
test('i clienti raccolgono i disegni dei loro progetti, senza gli esempi', () => {
  const P = [{ id: 'p1', updated: 1, client: { first: 'Anna', last: 'Blu' }, arts: [{ id: 1, name: 'Rosa' }, { id: 2, sample: 0 }] }, { id: 'p2', updated: 2, client: { first: 'anna', last: 'blù' }, arts: [{ id: 1 }] }, { id: 'p3', updated: 3, client: { first: 'Zeno', last: '' }, arts: [{ id: 4 }] }, { id: 'p4', updated: 4, trial: true, arts: [{ id: 1 }] }];
  const c = clientsOf(P); assert.equal(c.length, 2); assert.deepEqual(c[0].arts.map(a => a.key), ['p2/art/1', 'p1/art/1']); assert.equal(clientsOf(P, 'Zeno')[0].name, 'Zeno');
});
test('cartelle e provenienza passano dal backup, il resto si scarta', () => {
  assert.deepEqual(tidyFolders([{ id: 'dabc1', name: 'Old school', x: 1 }, { id: '../x', name: 'no' }, { id: 'd2', name: '' }, null]), [{ id: 'dabc1', name: 'Old school' }]); assert.deepEqual(tidyFolders('x'), []);
  const s = tidyStencil({ id: 'pabc1', name: 'A', at: 1, blob: new Blob(['x'], { type: 'image/png' }), src: 'file', dir: 'dabc1' }); if (s) { assert.equal(s.src, 'file'); assert.equal(s.dir, 'dabc1'); }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { openStore, write, get, blob, all, remove, exportFile, importFile, pack, unpack, tidyProject } from '../js/store.js';
const PARTS = ['avambraccio', 'schiena'];
const sample = id => ({ id, title: 'Leone', desc: 'nero', notes: '', state: 'Approvato', date: '2027-01-15', zones: ['schiena'], found: 'Schiena', client: { first: 'Ada', last: 'Prova', phone: '', mail: '' }, created: 1, updated: 2, arts: [{ id: 1, cut: .08, name: 'leone.png' }], work: { age: 1, sel: 0, layers: [{ art: 1, x: .5, y: .5, w: 20, h: 20, rot: 0, flip: false, opacity: .9 }], params: { part: 'schiena', depth: .4, rel: 1, ai: .8, cm: null } }, versions: [], thumb: null });
const img = n => new Blob([new Uint8Array([n, 200, 255])], { type: 'image/png' });

test('un progetto esportato e reimportato torna uguale, foto e maschere comprese', async () => {
  assert.equal(await openStore(), false); // in Node non c'e' IndexedDB: archivio in memoria
  await write(sample('pabc'), { 'pabc/photo': img(7), 'pabc/art/1': img(9), 'pabc/scan': { w: 8, h: 1, mask: new Uint8Array([129]), kind: new Uint8Array([4, 5]), D: new Float32Array([.25, -3]) } });
  const f = await exportFile(['pabc']), before = await get('pabc'); assert.deepEqual(await importFile(f, PARTS), { added: 0, same: 1, bad: 0, last: null });
  await remove('pabc'); assert.equal((await all()).length, 0); assert.equal(await blob('pabc/photo'), undefined); assert.equal((await importFile(f, PARTS)).added, 1);
  assert.deepEqual(await get('pabc'), before); assert.deepEqual([...new Uint8Array(await (await blob('pabc/photo')).arrayBuffer())], [7, 200, 255]); const s = await blob('pabc/scan'); assert.deepEqual([...s.D], [.25, -3]); assert.deepEqual([...s.mask], [129]);
});
test('importare non sovrascrive un progetto modificato: crea una copia', async () => {
  const f = await exportFile(['pabc']), p = await get('pabc'); p.updated = 99; p.desc = 'cambiato'; await write(p); assert.equal((await importFile(f, PARTS)).added, 1); assert.equal((await get('pabc')).desc, 'cambiato'); assert.equal((await all()).length, 2);
});
test('un file estraneo o con campi strani non entra', async () => {
  await assert.rejects(importFile(new Blob(['{"a":1}']), PARTS)); await assert.rejects(importFile(new Blob(['ciao']), PARTS)); assert.throws(() => unpack({ $: 'Blob', type: 'text/html', d: '' }));
  const t = tidyProject({ ...sample('x'), title: { a: 1 }, zones: ['naso'], work: { layers: [{ art: 5, x: 0, y: 0, w: 1, h: 1, rot: 0 }, { art: 1, x: 'a' }] } }, PARTS); assert.equal(t.title, ''); assert.equal(t.zones, null); assert.equal(t.work.layers.length, 0); assert.deepEqual(unpack(await pack({ a: [1, 'b', null] })), { a: [1, 'b', null] });
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { openStore, write, get, blob, all, remove, exportFile, importFile, pack, unpack, tidyProject, put, list } from '../js/store.js';
const PARTS = ['avambraccio', 'schiena'];
const sample = id => ({ id, title: 'Leone', desc: 'nero', notes: '', state: 'Approvato', date: '2027-01-15', zones: ['schiena'], found: 'Schiena', client: { first: 'Ada', last: 'Prova', phone: '', mail: '' }, created: 1, updated: 2, arts: [{ id: 1, cut: .08, name: 'leone.png' }], work: { age: 1, sel: 0, layers: [{ art: 1, x: .5, y: .5, w: 20, h: 20, rot: 0, flip: false, opacity: .9 }], params: { part: 'schiena', depth: .4, rel: 1, ai: .8, cm: null } }, versions: [], thumb: null });
const img = n => new Blob([new Uint8Array([n, 200, 255])], { type: 'image/png' });

test('un progetto esportato e reimportato torna uguale, foto e maschere comprese', async () => {
  assert.equal(await openStore(), false); // in Node non c'e' IndexedDB: archivio in memoria
  await write(sample('pabc'), { 'pabc/photo': img(7), 'pabc/art/1': img(9), 'pabc/scan': { w: 8, h: 1, mask: new Uint8Array([129]), kind: new Uint8Array([4, 5]), D: new Float32Array([.25, -3]), paint: new Int8Array([1, -1]) } });
  const f = await exportFile(['pabc']), before = await get('pabc'); assert.deepEqual(await importFile(f, PARTS), { added: 0, same: 1, bad: 0, stencils: 0, chats: 0, last: null });
  await remove('pabc'); assert.equal((await all()).length, 0); assert.equal(await blob('pabc/photo'), undefined); assert.equal((await importFile(f, PARTS)).added, 1);
  assert.deepEqual(await get('pabc'), before); assert.deepEqual([...new Uint8Array(await (await blob('pabc/photo')).arrayBuffer())], [7, 200, 255]); const s = await blob('pabc/scan'); assert.deepEqual([...s.D], [.25, -3]); assert.deepEqual([...s.mask], [129]); assert.deepEqual([...s.paint], [1, -1]);
});
test('importare non sovrascrive un progetto modificato: crea una copia', async () => {
  const f = await exportFile(['pabc']), p = await get('pabc'); p.updated = 99; p.desc = 'cambiato'; await write(p); assert.equal((await importFile(f, PARTS)).added, 1); assert.equal((await get('pabc')).desc, 'cambiato'); assert.equal((await all()).length, 2);
});
test('un file estraneo o con campi strani non entra', async () => {
  await assert.rejects(importFile(new Blob(['{"a":1}']), PARTS)); await assert.rejects(importFile(new Blob(['ciao']), PARTS)); assert.throws(() => unpack({ $: 'Blob', type: 'text/html', d: '' }));
  const t = tidyProject({ ...sample('x'), title: { a: 1 }, zones: ['naso'], work: { layers: [{ art: 5, x: 0, y: 0, w: 1, h: 1, rot: 0 }, { art: 1, x: 'a' }] } }, PARTS); assert.equal(t.title, ''); assert.equal(t.zones, null); assert.equal(t.work.layers.length, 0); assert.deepEqual(unpack(await pack({ a: [1, 'b', null] })), { a: [1, 'b', null] });
});
test('il backup porta con se\' gli stencil salvati e scarta quelli rovinati', async () => {
  const lay = { blob: img(3), name: 'Rosa', x: 700, y: 9e9, s: 2, r: 1, flip: true, op: 7, on: true, free: false, svg: '<svg/>', fx: { mode: 'boh', det: 3, thick: 1 } }; await put('stencil/s1', { id: 's1', name: 'Rosa', at: 5, blob: img(4), doc: { sel: 0, layers: [lay] } }); await put('stencil/s2', { id: 's2', name: 'Vuoto', at: 6 });
  const f = await exportFile([], true); await put('stencil/s1', null); await put('stencil/s2', null); assert.equal((await list('stencil/')).length, 0); assert.equal((await importFile(f, PARTS)).stencils, 1); assert.equal((await importFile(f, PARTS)).stencils, 0);
  const [s] = await list('stencil/'), l = s.doc.layers[0]; assert.equal(s.name, 'Rosa'); assert.deepEqual([...new Uint8Array(await s.blob.arrayBuffer())], [4, 200, 255]); assert.deepEqual([l.x, l.y, l.op, l.flip, l.svg, l.fx.mode, l.fx.det], [700, 6000, 1, true, null, 'orig', 1]);
});
test('il backup porta anche le chat, senza doppioni', async () => {
  const { puts } = await import('../js/store.js'), c = { id: 'cprova', title: 'Rosa', at: 5, cur: 'b', msgs: [{ id: 'a', who: 'me', at: 1, text: 'una rosa', pics: [], base: null, o: { styles: [1], ratio: 'auto', size: '2K', rules: true } }, { id: 'b', who: 'ai', at: 2, to: 'a', text: '', img: img(3) }] };
  await puts({ 'chat/cprova': c, 'chats/cprova': { id: 'cprova', title: 'Rosa', at: 5, find: 'una rosa' } }); const f = await exportFile([], true); assert.equal((await importFile(f, PARTS)).chats, 0);
  await puts({ 'chat/cprova': null, 'chats/cprova': null }); assert.equal((await importFile(f, PARTS)).chats, 1); const d = await blob('chat/cprova'); assert.equal(d.msgs.length, 2); assert.equal(d.cur, 'b'); assert.equal(new Uint8Array(await d.msgs[1].img.arrayBuffer())[0], 3); assert.equal((await blob('chats/cprova')).find, 'una rosa');
});
test('il backup di uno stencil tiene gruppi, effetti, maschere, «Fondi se» e deformazioni', async () => {
  const { tidyDoc, tidyWarp } = await import('../js/store.js'), W = { b: { x0: 0, y0: 0, x1: 10, y1: 10 }, q: [[0, 0], [10, 0], [10, 12], [0, 10]] };
  const o = tidyDoc({ v: 2, w: 100, h: 100, groups: { 1: { name: 'Fuori', op: .5, mode: 'multiply' }, 2: { name: 'Dentro', up: 1, open: false }, x: { name: 'no' } }, layers: [{ veil: true, gid: 1, mask: img(1), mdens: .4, msoft: 12, mfree: true }, { name: 'a', gid: 2, blob: img(2), src: img(2), m: [1, 0, 0, 1, 0, 0], fx: { stroke: { size: 7 }, hid: true }, bif: { b: [0, 0, 90, 120] }, warp: W }, { veil: true, gid: 1 }] });
  assert.deepEqual(Object.keys(o.groups), ['1', '2']); assert.deepEqual([o.groups[1].mode, o.groups[1].op, o.groups[2].up, o.groups[2].open], ['multiply', .5, 1, false]); assert.equal(o.layers.length, 2); const [v, a] = o.layers; assert.deepEqual([v.veil, v.gid, v.mdens, v.msoft, v.mfree], [true, 1, .4, 12, true]); assert.deepEqual([a.gid, a.fx.stroke.size, a.fx.hid, a.bif.b, a.warp], [2, 7, true, [0, 0, 90, 120], W]);
  assert.equal(tidyWarp({ b: W.b, q: [[0, 0]] }), null); assert.equal(tidyWarp({ b: W.b, net: { u: [0, 1], v: [0, 1], p: [[0, 0]] } }), null); assert.ok(tidyWarp({ b: W.b, net: { u: [0, 1], v: [0, 1], p: Array(16).fill([1, 2]) } }));
});
test('il backup tiene luci, ombre e zona di un tatuaggio', () => { const S = sample('x'), l = S.work.layers[0], go = o => tidyProject({ ...S, work: { ...S.work, layers: [{ ...l, ...o }] } }, PARTS).work.layers[0]; const t = go({ lit: .4, dim: 3, area: 'busto' }); assert.deepEqual([t.lit, t.dim, t.area], [.4, 1, 'busto']); assert.ok(!('lit' in go({ lit: 'x', dim: -1 })) && !('dim' in go({ dim: -1 }))); });

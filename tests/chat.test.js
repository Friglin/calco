import test from 'node:test'; import assert from 'node:assert/strict';
import { CRAFT, titleOf, byDay, wording, version, addVersion, dropVersion, upgrade } from '../js/chat.js'; import { tidyChat } from '../js/store.js';
const o = { styles: [] }, png = new Blob(['x'], { type: 'image/png' }), me = (id, text, more = {}) => ({ id, who: 'me', text, pics: [], base: null, o, ...more }), ai = (id, to, more = {}) => ({ id, who: 'ai', to, text: '', ...more });

test('titolo dalla prima frase', () => { assert.equal(titleOf('  Una   rosa\ncon pugnale '), 'Una rosa con pugnale'); assert.equal(titleOf(''), 'Nuova chat'); assert.ok(titleOf('parola '.repeat(30)).length <= 48); });
test('cronologia per giorno, anche a cavallo della mezzanotte', () => {
  const now = new Date(2026, 11, 27, 0, 20).getTime(), at = (d, h) => new Date(2026, 11, d, h).getTime(), g = byDay([{ id: 1, at: at(26, 23) }, { id: 2, at: now }, { id: 3, at: at(21, 9) }, { id: 4, at: at(2, 9) }, { id: 5, at: new Date(2026, 8, 3).getTime() }], now);
  assert.deepEqual(g.map(([t, l]) => [t, l.map(c => c.id)]), [['Oggi', [2]], ['Ieri', [1]], ['Ultimi 7 giorni', [3]], ['Ultimi 30 giorni', [4]], ['Settembre 2026', [5]]]);
});
test('dietro le quinte Gemini riceve il mestiere dello stencil, diverso per idea, foto e modifica', () => {
  const q = me('a', 'una rosa'), t = wording({ msgs: [q] }, q); assert.ok(t.startsWith(CRAFT)); assert.match(t, /inventa il disegno/); assert.match(t, /Messaggio: una rosa$/);
  const f = me('b', 'fanne uno stencil', { pics: [{ blob: png }] }); assert.match(wording({ msgs: [f] }, f), /restando fedele/); const r = ai('r', 'a', { img: png }), e = me('c', 'più foglie', { base: 'r' }); assert.match(wording({ msgs: [q, r, e] }, e), /cambia solo quello/); assert.doesNotMatch(wording({ msgs: [q, r, e] }, e), /inventa il disegno/); });
test('lo stile c\'e\' solo se scelto', () => { const q = me('a', 'una rosa', { o: { styles: [2] } }), t = wording({ msgs: [q] }, q); assert.match(t, /Stile scelto dall'utente: blackwork/); assert.doesNotMatch(t, /Allegati|Conversazione/); });
test('modifica con riferimenti: ordine delle immagini, cronologia senza il messaggio in corso', () => {
  const a = me('a', 'una rosa'), b = ai('b', 'a', { img: png, text: 'Ecco la rosa.' }), c = me('c', 'aggiungi foglie', { base: 'b', pics: [{ blob: png }, { blob: png }] }), t = wording({ msgs: [a, b, c] }, c);
  assert.match(t, /l'immagine 1 è il disegno di cui si sta parlando, le immagini da 2 a 3 sono riferimenti/); assert.match(t, /- Utente: una rosa\n- Tu: Ecco la rosa. \[hai disegnato\]/); assert.equal(t.match(/aggiungi foglie/g).length, 1); assert.doesNotMatch(t, /Stile/);
});
test('un riferimento solo, senza disegno di partenza', () => { const q = me('a', 'fanne uno stencil', { pics: [{ blob: png }] }); assert.match(wording({ msgs: [q] }, q), /l'immagine 1 è un riferimento/); });
test('le risposte non riuscite non entrano nella conversazione', () => { const a = me('a', 'x'), e = ai('e', 'a', { err: 'Errore' }), b = me('b', 'y'); assert.doesNotMatch(wording({ msgs: [a, e, b] }, b), /Tu:|Errore/); });
test('chat letta da un file: solo cio\' che serve', () => {
  assert.equal(tidyChat({ id: '../x', msgs: [me('a', 'x')] }), null); assert.equal(tidyChat({ id: 'c1', msgs: [] }), null);
  const c = tidyChat({ id: 'c1', title: 5, cur: 'b', extra: 1, msgs: [{ ...me('a', 'x'), pics: [{ blob: 'no' }, { blob: png, name: 'foto' }], o: { styles: [0, 99, 'x'], ratio: 'boh', rules: false } }, ai('b', 'a', { img: png, cm: -3, svg: '<svg onload=1>' }), ai('v', 'a'), { id: 'z<', who: 'ai', text: 'x' }, { id: 'q', who: 'root', text: 'x' }] });
  assert.equal(c.title, 'Chat'); assert.equal(c.cur, 'b'); assert.deepEqual(c.msgs.map(m => m.id), ['a', 'b']); assert.equal(c.msgs[0].pics.length, 1); assert.deepEqual(c.msgs[0].o, { styles: [0], ratio: 'auto', size: '2K' }); assert.equal(c.msgs[1].cm, null); assert.ok(!('svg' in c.msgs[1]) && !('extra' in c));
});
test('ritocco letto da un file: livelli controllati e originale', () => {
  const doc = { v: 2, w: 100, h: 80, px: 10, sized: true, name: 'Rosa', act: 7, path: [{ closed: true, p: [{ x: 1, y: 2, i: null, o: [3, 4] }, { x: 'no', y: 1 }] }], layers: [{ name: 'Uno', blob: png, x: 5, y: 6, op: 9, mode: 'multiply', lock: 'boh', mask: png, mx: 1, my: 2 }, { name: 'vuoto' }, { name: 'Curve', adj: { k: 'cur', p: { ch: { rgb: [[0, 0], [255, 255]] } } } }] };
  const c = tidyChat({ id: 'c1', msgs: [me('a', 'x'), ai('b', 'a', { img: png, doc, orig: { img: png, cm: 12 } }), ai('d', 'a', { img: png, doc: { v: 1 }, orig: { img: 'no' } })] }), d = c.msgs[1].doc;
  assert.equal(d.layers.length, 2); assert.equal(d.act, 1); assert.equal(d.layers[0].op, 1); assert.equal(d.layers[0].lock, ''); assert.equal(d.layers[0].mode, 'multiply'); assert.equal(d.path[0].p.length, 1); assert.deepEqual(d.layers[1].adj.p.ch.rgb, [[0, 0], [255, 255]]); assert.equal(c.msgs[1].vers[0].cm, 12); assert.equal(c.msgs[1].v, 1); assert.equal(c.msgs[1].vers[1], null); assert.ok(!('doc' in c.msgs[2]) && !('vers' in c.msgs[2]));
});
test('versioni: ogni ritocco in fila, scambio, eliminazione', () => {
  const m = { img: 'o', cm: 12, svg: '<svg/>' }; addVersion(m, { img: 'a', doc: 1, cm: 10 }); assert.deepEqual([m.img, m.v, m.vers.length, m.svg], ['a', 1, 2, undefined]);
  assert.ok(version(m, 0)); assert.deepEqual([m.img, m.cm, m.svg, m.doc], ['o', 12, '<svg/>', undefined]); assert.equal(m.vers[0], null); assert.equal(m.vers[1].img, 'a'); assert.ok(!version(m, 0) && !version(m, 9));
  addVersion(m, { img: 'b' }); assert.deepEqual([m.img, m.v, m.vers.map(q => q && q.img)], ['b', 2, ['o', 'a', null]]); dropVersion(m); assert.deepEqual([m.img, m.v, m.vers.length], ['a', 1, 2]); dropVersion(m); assert.deepEqual([m.img, m.cm, m.vers, m.v], ['o', 12, undefined, undefined]); dropVersion(m); assert.equal(m.img, 'o');
});
test('versioni: le chat di prima, con il solo originale da parte', () => { const m = upgrade({ img: 'r', doc: 1, orig: { img: 'o', cm: 5 } }); assert.deepEqual([m.v, m.vers, m.orig], [1, [{ img: 'o', cm: 5 }, null], undefined]); version(m, 0); assert.equal(m.img, 'o'); assert.equal(m.vers[1].doc, 1); });
test('versioni lette da un file: i posti rovinati si saltano', () => { const c = tidyChat({ id: 'c1', msgs: [me('a', 'x'), ai('b', 'a', { img: png, v: 2, vers: [{ img: png, cm: 9 }, { img: 'no' }, null, { img: png }] }), ai('d', 'a', { img: png, v: 7, vers: [{ img: png }] })] }); assert.equal(c.msgs[1].v, 1); assert.deepEqual(c.msgs[1].vers.map(q => !!q), [true, false, true]); assert.ok(!('vers' in c.msgs[2])); });
test('versioni: ognuna ricorda il suo stencil salvato', () => { const m = { img: 'o', sid: 's1' }; addVersion(m, { img: 'a' }); assert.equal(m.sid, undefined); m.sid = 's2'; version(m, 0); assert.equal(m.sid, 's1'); version(m, 1); assert.equal(m.sid, 's2'); dropVersion(m); assert.equal(m.sid, 's1'); });
test('lo stencil salvato passa dal backup, un id strano no', () => { const c = tidyChat({ id: 'cab', msgs: [ai('a', null, { img: png, sid: 'sab1', src: 'edit' }), ai('b', null, { img: png, sid: '../x', src: 'boh' })] }); assert.deepEqual([c.msgs[0].sid, c.msgs[0].src, c.msgs[1].sid, c.msgs[1].src], ['sab1', 'edit', undefined, undefined]); });

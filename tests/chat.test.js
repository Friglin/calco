import test from 'node:test'; import assert from 'node:assert/strict';
import { titleOf, byDay, wording } from '../js/chat.js'; import { tidyChat } from '../js/store.js';
const o = { styles: [0], rules: true }, png = new Blob(['x'], { type: 'image/png' }), me = (id, text, more = {}) => ({ id, who: 'me', text, pics: [], base: null, o, ...more }), ai = (id, to, more = {}) => ({ id, who: 'ai', to, text: '', ...more });

test('titolo dalla prima frase', () => { assert.equal(titleOf('  Una   rosa\ncon pugnale '), 'Una rosa con pugnale'); assert.equal(titleOf(''), 'Nuova chat'); assert.ok(titleOf('parola '.repeat(30)).length <= 48); });
test('cronologia per giorno, anche a cavallo della mezzanotte', () => {
  const now = new Date(2026, 11, 27, 0, 20).getTime(), at = (d, h) => new Date(2026, 11, d, h).getTime(), g = byDay([{ id: 1, at: at(26, 23) }, { id: 2, at: now }, { id: 3, at: at(21, 9) }, { id: 4, at: at(2, 9) }, { id: 5, at: new Date(2026, 8, 3).getTime() }], now);
  assert.deepEqual(g.map(([t, l]) => [t, l.map(c => c.id)]), [['Oggi', [2]], ['Ieri', [1]], ['Ultimi 7 giorni', [3]], ['Ultimi 30 giorni', [4]], ['Settembre 2026', [5]]]);
});
test('regole spente: parte solo il testo', () => { const q = me('a', 'una rosa', { o: { styles: [0], rules: false } }); assert.equal(wording({ msgs: [q] }, q), 'una rosa'); });
test('prima richiesta: stile e regole, nessun allegato inventato', () => { const q = me('a', 'una rosa'), t = wording({ msgs: [q] }, q); assert.match(t, /linea fine/); assert.match(t, /Messaggio: una rosa$/); assert.doesNotMatch(t, /Allegati|Conversazione/); });
test('modifica con riferimenti: ordine delle immagini, stile mantenuto, cronologia senza il messaggio in corso', () => {
  const a = me('a', 'una rosa'), b = ai('b', 'a', { img: png, text: 'Ecco la rosa.' }), c = me('c', 'aggiungi foglie', { base: 'b', pics: [{ blob: png }, { blob: png }] }), t = wording({ msgs: [a, b, c] }, c);
  assert.match(t, /l'immagine 1 è il disegno attuale, le immagini da 2 a 3 sono riferimenti/); assert.match(t, /mantieni quello del disegno attuale/); assert.match(t, /- Utente: una rosa\n- Tu: Ecco la rosa. \[hai disegnato\]/); assert.equal(t.match(/aggiungi foglie/g).length, 1);
  c.o = { styles: [2], rules: true }; assert.match(wording({ msgs: [a, b, c] }, c), /blackwork/);
});
test('un riferimento solo, senza disegno di partenza', () => { const q = me('a', 'fanne uno stencil', { pics: [{ blob: png }] }); assert.match(wording({ msgs: [q] }, q), /l'immagine 1 è un riferimento/); });
test('le risposte non riuscite non entrano nella conversazione', () => { const a = me('a', 'x'), e = ai('e', 'a', { err: 'Errore' }), b = me('b', 'y'); assert.doesNotMatch(wording({ msgs: [a, e, b] }, b), /Tu:|Errore/); });
test('chat letta da un file: solo cio\' che serve', () => {
  assert.equal(tidyChat({ id: '../x', msgs: [me('a', 'x')] }), null); assert.equal(tidyChat({ id: 'c1', msgs: [] }), null);
  const c = tidyChat({ id: 'c1', title: 5, cur: 'b', extra: 1, msgs: [{ ...me('a', 'x'), pics: [{ blob: 'no' }, { blob: png, name: 'foto' }], o: { styles: [0, 99, 'x'], ratio: 'boh', rules: false } }, ai('b', 'a', { img: png, cm: -3, svg: '<svg onload=1>' }), ai('v', 'a'), { id: 'z<', who: 'ai', text: 'x' }, { id: 'q', who: 'root', text: 'x' }] });
  assert.equal(c.title, 'Chat'); assert.equal(c.cur, 'b'); assert.deepEqual(c.msgs.map(m => m.id), ['a', 'b']); assert.equal(c.msgs[0].pics.length, 1); assert.deepEqual(c.msgs[0].o, { styles: [0], ratio: 'auto', size: '2K', rules: false }); assert.equal(c.msgs[1].cm, null); assert.ok(!('svg' in c.msgs[1]) && !('extra' in c));
});

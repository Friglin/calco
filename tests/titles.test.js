import test from 'node:test'; import assert from 'node:assert/strict';
import { titleOf, wants, ask, neat } from '../js/titles.js';
const me = text => ({ who: 'me', text }), ai = (o = {}) => ({ who: 'ai', text: '', img: {}, ...o });
test('titolo: dopo la prima risposta e di nuovo dal terzo messaggio', () => {
  const c = { title: titleOf('togli quella linea'), msgs: [me('togli quella linea')] }; assert.equal(wants(c), false, 'prima della risposta'); c.msgs.push(ai({ err: 'no', img: null })); assert.equal(wants(c), false, 'risposta non riuscita'); c.msgs.push(ai()); assert.equal(wants(c), true);
  Object.assign(c, { title: 'Occhio', auto: 'Occhio', tt: 1 }); assert.equal(wants(c), false); c.msgs.push(me('a'), ai()); assert.equal(wants(c), false); c.msgs.push(me('b'), ai()); assert.equal(wants(c), true); c.tt = 3; assert.equal(wants(c), false);
});
test('titolo: quello scelto dall\'utente non si tocca', () => { assert.equal(wants({ title: 'Marco, braccio', msgs: [me('una rosa'), ai()] }), false); assert.equal(wants({ title: 'Marco', auto: 'Rosa', tt: 1, msgs: [me('a'), ai(), me('b'), ai(), me('c'), ai()] }), false); });
test('titolo: pulizia della risposta', () => { assert.equal(neat('"Scritta No Love con occhio."\n'), 'Scritta No Love con occhio'); assert.equal(neat('**Titolo: rondine con rosa**'), 'Rondine con rosa'); assert.equal(neat(''), ''); assert.equal(neat('x'.repeat(90)), ''); });
test('titolo: la richiesta porta le battute, senza errori', () => { const t = ask({ msgs: [me('una  rosa'), ai({ err: 'guasto', text: 'guasto' }), ai({ text: 'Ecco' })] }); assert.match(t, /Utente: una rosa\nAI: Ecco$/); assert.ok(!t.includes('guasto')); });

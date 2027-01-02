import test from 'node:test'; import assert from 'node:assert/strict'; import { label, pairs } from '../js/figure.js';
test('destra e sinistra della stessa parte stanno insieme, come si vedono sulla foto', () => {
  const L = pairs([{ part: 'petto', side: '', x: 50 }, { part: 'braccio', side: 's', x: 80 }, { part: 'braccio', side: 'd', x: 20 }, { part: 'mano', side: 's', x: 90 }]);
  assert.deepEqual(L.map(q => q.map(z => z.part + z.side).join()), ['petto', 'bracciod,braccios', 'manos']);
});
test('i nomi sotto le figure: interi dove si puo\'', () => { assert.equal(label('avambraccio', 'Avambraccio'), 'Avambraccio'); assert.equal(label('fianco', 'Fianco e costole'), 'Fianco'); assert.equal(label('testa', 'Viso e testa'), 'Viso'); });

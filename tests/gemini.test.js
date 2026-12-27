import test from 'node:test'; import assert from 'node:assert/strict';
const box = new Map(); globalThis.localStorage = { getItem: k => box.has(k) ? box.get(k) : null, setItem: (k, v) => box.set(k, String(v)), removeItem: k => box.delete(k) };
const G = await import('../js/gemini.js'); const O = { ratio: '1:1', size: '2K' }, live = () => new AbortController().signal;
const answer = (status, body) => ({ ok: status < 400, status, json: async () => body }), image = { candidates: [{ finishReason: 'STOP', content: { parts: [{ text: 'penso', thought: true }, { inlineData: { mimeType: 'image/png', data: btoa('uno') }, thought: true }, { inlineData: { mimeType: 'image/jpeg', data: btoa('due') } }] } }] };
const serve = (...list) => { const seen = []; globalThis.fetch = async (url, o) => { seen.push({ url, o }); const r = list.shift(); if (r instanceof Error) throw r; return r; }; return seen; };

test('formato piu\' vicino', () => { assert.equal(G.nearest(1000, 1000), '1:1'); assert.equal(G.nearest(400, 1600), '9:16'); assert.equal(G.nearest(900, 600), '3:2'); assert.equal(G.nearest(620, 1000), '2:3'); });
test('richiesta: immagini prima del testo, misura e formato', () => { const r = G.request('ciao', [{ type: 'image/png', data: 'AAA' }], { ratio: '2:3', size: '1K' }); assert.deepEqual(r.contents[0].parts, [{ inlineData: { mimeType: 'image/png', data: 'AAA' } }, { text: 'ciao' }]); assert.deepEqual(r.generationConfig.imageConfig, { aspectRatio: '2:3', imageSize: '1K' }); });
test('disegno: scarta le prove, conta la spesa, chiave solo nell\'intestazione', async () => {
  G.setKey('segreta'); const seen = serve(answer(200, image)), { blob } = await G.draw('x', [], O, live()); assert.equal(await blob.text(), 'due'); assert.equal(blob.type, 'image/jpeg');
  assert.equal(seen[0].o.headers['x-goog-api-key'], 'segreta'); assert.ok(!seen[0].url.includes('segreta') && !seen[0].o.body.includes('segreta')); assert.equal(G.spent().n, 1); assert.ok(Math.abs(G.spent().usd - .0504) < 1e-9);
});
test('errori veri di Google', () => {
  const free = { error: { code: 429, message: 'You exceeded your current quota, please check your plan and billing details. * Quota exceeded for metric: generativelanguage.googleapis.com/generate_content_free_tier_requests, limit: 0' } };
  assert.equal(G.explain(429, free).fix, 'bill'); assert.match(G.explain(429, { error: { message: 'You exceeded your current quota, please check your plan and billing details.' } }).message, /limite di richieste/); assert.equal(G.explain(429, { error: { message: 'Your prepay credit balance is depleted.' } }).fix, 'bill');
  assert.equal(G.explain(400, { error: { message: 'API key not valid. Please pass a valid API key.', details: [{ reason: 'API_KEY_INVALID' }] } }).fix, 'key'); assert.equal(G.explain(403, {}).fix, 'key'); assert.ok(G.explain(503, null).retry); assert.ok(G.explain(404, null).gone); assert.ok(G.explain(400, { error: {} }).plain);
});
test('rifiuti, risposte a parole e risposte vuote', () => {
  assert.throws(() => G.reply({ promptFeedback: { blockReason: 'PROHIBITED_CONTENT' } }), /regole/); assert.throws(() => G.reply({ candidates: [{ finishReason: 'IMAGE_SAFETY' }] }), /regole/);
  assert.deepEqual(G.reply({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: 'penso', thought: true }, { text: 'Che stile vuoi?' }] } }] }), { text: 'Che stile vuoi?' }); assert.throws(() => G.reply({}), /non ha restituito/);
});
test('non riprova se Google ha gia\' risposto, riprova una volta se non risponde', async () => {
  let seen = serve(answer(429, { error: { message: 'x' } })); await assert.rejects(G.draw('x', [], O, live())); assert.equal(seen.length, 1);
  seen = serve(answer(503, {}), answer(503, {}), answer(200, image)); await assert.rejects(G.draw('x', [], O, live()), /non risponde/); assert.equal(seen.length, 2);
  const c = new AbortController(); seen = serve(answer(503, {}), answer(200, image)); const p = G.draw('x', [], O, c.signal); setTimeout(() => c.abort(), 60); await assert.rejects(p); assert.equal(seen.length, 1);
});
test('modello ritirato: passa alla riserva, col suo prezzo', async () => { const seen = serve(answer(404, {}), answer(200, image)); await G.draw('x', [], O, live()); assert.match(seen[1].url, new RegExp(G.MODELS[1].id)); assert.equal(G.price('2K'), .101); });
test('chiave rimossa; browser che non conserva dati', () => { G.setKey(''); assert.equal(G.key(), ''); const s = globalThis.localStorage; globalThis.localStorage = { getItem() { throw 1; }, setItem() { throw 1; }, removeItem() { throw 1; } }; assert.equal(G.setKey('k'), false); assert.equal(G.key(), 'k'); assert.equal(G.spent().n, 0); globalThis.localStorage = s; });
test('risposta solo a parole: niente immagine e niente spesa', async () => { G.setKey('k'); const n = G.spent().n; serve(answer(200, { candidates: [{ content: { parts: [{ text: 'Meglio 12 cm.' }] } }] })); assert.deepEqual(await G.draw('x', [], O, live()), { text: 'Meglio 12 cm.' }); assert.equal(G.spent().n, n); });

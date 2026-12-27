import test from 'node:test'; import assert from 'node:assert/strict';
globalThis.window = { claude: {} }; const { how, initInstall } = await import('../js/install.js'); const S = 'AppleWebKit/605.1.15 (KHTML, like Gecko)';
test('istruzioni giuste per ogni browser', () => {
  assert.match(how(`Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) ${S} Version/18.0 Safari/605.1.15`, 0).join(), /Dock/); assert.match(how(`Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) ${S} Version/18.0 Safari/605.1.15`, 5).join(), /schermata Home/);
  assert.match(how('Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/140.0 Safari/537.36 Edg/140.0', 0).join(), /questo sito come app/); assert.match(how('Mozilla/5.0 (Macintosh) AppleWebKit/537.36 Chrome/140.0 Safari/537.36', 0).join(), /pagina come app/); assert.match(how('Mozilla/5.0 (Windows NT 10.0; rv:140.0) Gecko/20100101 Firefox/140.0', 0).join(), /Chrome o Edge/);
});
test('su claude.ai resta spento', () => assert.deepEqual(initInstall({})(), []));

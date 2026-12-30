import test from 'node:test'; import assert from 'node:assert/strict'; import { device, cover, short, trail, fit, grid } from '../js/segnala.js';
test('segnalazione: dispositivo in parole', () => {
  assert.equal(device('Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 Version/19.0 Mobile/15E148 Safari/604.1'), 'iPhone, Safari');
  assert.equal(device('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/19.0 Safari/605.1.15', 5), 'iPad, Safari'); assert.equal(device('Mozilla/5.0 (Windows NT 10.0) Chrome/140.0 Safari/537.36 Edg/140.0'), 'Windows, Edge'); assert.equal(device(''), 'altro sistema, altro browser');
});
test('segnalazione: nomi e recapiti coperti', () => { assert.equal(cover('Nicolò Rossi, 333 12'), '•••••• •••••, ••• ••'); assert.equal(cover('a@b.it'), '•••.••'); assert.ok(short('12,5') && short('') && !short('333 1234567') && !short('Rossi')); });
test('segnalazione: ultimi passi, senza ripetizioni', () => { const t = trail(3); for (const q of ['a', 'b', 'b', '', 'c', 'd']) t.add(q); assert.deepEqual(t.list(), ['b ×2', 'c', 'd']); });
test('segnalazione: immagine mai ingrandita, foto a pochi quadretti', () => { assert.deepEqual(fit(390, 664, 1200), [390, 664]); assert.deepEqual(fit(2560, 1440, 1280), [1280, 720]); assert.deepEqual(grid(300, 600), [15, 30]); assert.deepEqual(grid(1, 9000), [1, 30]); });

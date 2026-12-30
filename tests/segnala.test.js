import test from 'node:test'; import assert from 'node:assert/strict'; import { device, report } from '../js/segnala.js';
test('segnalazione: dispositivo in parole', () => {
  assert.equal(device('Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 Version/19.0 Mobile/15E148 Safari/604.1'), 'iPhone, Safari');
  assert.equal(device('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/19.0 Safari/605.1.15', 5), 'iPad, Safari'); assert.equal(device('Mozilla/5.0 (Windows NT 10.0) Chrome/140.0 Safari/537.36 Edg/140.0'), 'Windows, Edge'); assert.equal(device(''), 'altro sistema, altro browser');
});
test('segnalazione: una riga sola, con versione e urgenza', () => {
  const m = report({ text: ' La pelle\n\nnon si vede ', how: 'alta', ver: 'abc del 2027-01-09', dev: 'Windows, Chrome', w: 1440, h: 900, app: true });
  assert.equal(m, 'La pelle / non si vede [Mi ferma · Calco abc del 2027-01-09 · Windows, Chrome · 1440×900 · installato]'); assert.ok(report({ text: 'a'.repeat(5000), how: '?', ver: '', dev: '', w: 1, h: 1 }).length < 1600);
});

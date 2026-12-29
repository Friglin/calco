import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { heavy, moto, look, calm } from '../js/motion.js';

test('le animazioni sono complete, si possono solo spegnere', () => { assert.equal(moto(), 'full'); assert.equal(calm.matches, false); look.moto = 'off'; assert.equal(moto(), 'off'); assert.equal(calm.matches, true); look.moto = 'less'; assert.equal(moto(), 'full'); look.moto = ''; });
test('nessun file torna a ridurle da solo', () => { for (const f of ['css/style.css', 'css/editor.css', 'js/motion.js', 'js/sky.js', 'js/settings.js']) assert.doesNotMatch(readFileSync(new URL('../' + f, import.meta.url), 'utf8'), /prefers-reduced-motion|data-motion=less|'less'/, f); });
test('si alleggerisce solo se i fotogrammi sono lenti davvero', () => {
  const r = (n, x) => Array(n).fill(x); assert.equal(heavy(r(20, 16.7)), false); assert.equal(heavy(r(12, 34)), true);
  assert.equal(heavy([300, ...r(15, 17)]), false); // un calcolo lungo all'inizio
  assert.equal(heavy([10, 250, 200, 16, 17, 16, 17, 16]), false); assert.equal(heavy([40, 40]), false);
});

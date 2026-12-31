import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { BAR, LAND, TABP, WIDE, nudge } from '../js/device.js';
const css = readFileSync(new URL('../css/style.css', import.meta.url), 'utf8');
test('dispositivi: le frasi del programma sono le stesse del foglio di stile', () => { for (const q of [BAR, LAND, TABP, WIDE, `${BAR},${LAND}`, `${TABP},${LAND},${WIDE}`, `${BAR},${LAND},${WIDE}`]) assert.ok(css.includes(`@media ${q}{`), q); });
test('foto: chi sta gia\' in mezzo alla parte libera non si muove', () => { assert.deepEqual(nudge({ l: 0, t: 0, r: 300, b: 400 }, { l: 0, t: 0, r: 300, b: 400 }, [150, 200]), [0, 0]); });
test('foto: il punto coperto sale quanto serve, senza staccare il bordo della foto', () => { const box = { l: 0, t: 64, r: 390, b: 584 }, free = { l: 0, t: 64, r: 390, b: 384 }; assert.deepEqual(nudge(box, free, [195, 344]), [0, -120]); assert.deepEqual(nudge(box, free, [195, 560]), [0, -200]); assert.deepEqual(nudge(box, free, [195, 80]), [0, 0]); });
test('foto: di lato va verso la parte libera, mai oltre il suo bordo', () => { const box = { l: 200, t: 0, r: 440, b: 330 }; assert.deepEqual(nudge(box, { l: 66, t: 0, r: 330, b: 330 }, [320, 165]), [-110, 0]); assert.deepEqual(nudge(box, { l: 380, t: 0, r: 660, b: 330 }, [320, 165]), [180, 0]); });

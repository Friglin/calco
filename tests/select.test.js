import test from 'node:test'; import assert from 'node:assert/strict'; import { place, step, seek } from '../js/select.js';
const r = (left, top, w = 180, h = 44) => ({ left, top, right: left + w, bottom: top + h, width: w });
test('la lista si apre sotto, o sopra se sotto non ci sta, e resta nello schermo', () => {
  const a = place(r(100, 100), 200, 150, 1280, 800); assert.deepEqual([a.up, a.left, a.top], [false, 100, 150]);
  const b = place(r(100, 740), 200, 150, 1280, 800); assert.ok(b.up); assert.equal(b.top + 150, 734);
  const c = place(r(300, 300), 260, 2000, 390, 700); assert.equal(c.left, 390 - 260 - 8); assert.ok(c.top >= 8 && c.top + c.max <= 700 - 8);
});
test('le frecce saltano le voci spente e si fermano agli estremi', () => { const off = [true, false, true, false]; assert.equal(step(off, 1, 1), 3); assert.equal(step(off, 3, 1), 3); assert.equal(step(off, 1, -1), 1); assert.equal(step(off, -1, 1), 1); assert.equal(step(off, 4, -1), 3); });
test('scrivendo si arriva alla voce, anche con gli accenti', () => { const n = ['Normale', 'Moltiplica', 'Più scuro', 'Luminosità', 'Luce'], off = n.map(() => false); assert.equal(seek(n, off, 0, 'l'), 3); assert.equal(seek(n, off, 3, 'l'), 4); assert.equal(seek(n, off, 3, 'luc'), 4); assert.equal(seek(n, off, 0, 'piu'), 2); assert.equal(seek(n, off, 0, 'z'), -1); });

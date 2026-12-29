import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deflateSync, crc32 } from 'node:zlib';
import { plan, sized, weigh } from '../js/export.js';
const chunk = (t, d) => { const b = Buffer.alloc(12 + d.length); b.writeUInt32BE(d.length); b.write(t, 4); d.copy(b, 8); b.writeUInt32BE(crc32(b.subarray(4, 8 + d.length)), 8 + d.length); return b; };
const png = (...x) => new Uint8Array(Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', Buffer.from([0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0])), ...x, chunk('IDAT', deflateSync(Buffer.alloc(5))), chunk('IEND', Buffer.alloc(0))]));
test('un PNG porta la misura vera, una volta sola, e gli altri pezzi restano interi', () => {
  const a = png(), o = sized(a, 10000), v = new DataView(o.buffer), names = []; for (let i = 8; i < o.length;) { const n = v.getUint32(i), t = Buffer.from(o.subarray(i + 4, i + 8)).toString(); names.push(t); assert.equal(v.getUint32(i + 8 + n), crc32(o.subarray(i + 4, i + 8 + n)), t); if (t === 'pHYs') { assert.equal(v.getUint32(i + 8), 10000); assert.equal(v.getUint32(i + 12), 10000); assert.equal(o[i + 16], 1); } i += 12 + n; }
  assert.deepEqual(names, ['IHDR', 'pHYs', 'IDAT', 'IEND']); assert.equal(sized(o, 5000), o); assert.equal(sized(a, 0), a);
});
test('un JPG porta i punti per centimetro; un file strano resta com\'e\'', () => {
  const j = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 0xff, 0xd9]), o = sized(j, 30000); assert.deepEqual([...o.subarray(13, 18)], [2, 1, 44, 1, 44]); assert.equal(o.length, j.length); const k = Uint8Array.from([1, 2, 3]); assert.equal(sized(k, 100), k);
});
test('misure del file: scala e margine non cambiano i centimetri del disegno', () => {
  assert.deepEqual(plan(1000, 500, 100, {}), { w: 1000, h: 500, k: 1, cut: false, cm: [10, 5], ppm: 10000, white: false }); const p = plan(1000, 500, 100, { scale: 200, pad: 50 }); assert.deepEqual([p.w, p.h, p.cm[0], p.ppm], [2200, 1200, 11, 20000]);
  const big = plan(5000, 5000, 0, { scale: 400 }); assert.ok(big.cut && big.w * big.h <= 36.1e6 && big.cm === null && big.ppm === 0); assert.ok(plan(4000, 2, 0, { scale: 10 }).h >= 1); assert.equal(plan(1, 1, 0, { kind: 'jpeg' }).white, true);
});
test('peso leggibile', () => { assert.deepEqual([999, 1000, 840400, 999600, 1240000].map(weigh), ['999 byte', '1 KB', '840 KB', '1 MB', '1,2 MB']); });

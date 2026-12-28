import test from 'node:test';
import assert from 'node:assert/strict';
import { areas, areaAt, nearest, seams, snap } from '../js/area.js';
import { KINDS, sweep, tattooMap } from '../js/geometry.js';

const w = 100, h = 100, K = k => KINDS.indexOf(k);
function draw(boxes) { const kind = new Uint8Array(w * h), mask = new Uint8Array(w * h); for (const [k, x0, y0, x1, y1] of boxes) for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { kind[y * w + x] = K(k); mask[y * w + x] = 1; } return { kind, mask }; }
const left = Float32Array.from({ length: w * h }, (_, i) => i % w > 50 ? 1 : 0), names = A => A.list.map(e => e.name).sort(), at = (A, d, x, y) => areaAt(A, A.at[y * w + x], d.kind[y * w + x]);
const torso = [['petto', 25, 20, 75, 45], ['addome', 25, 45, 75, 80], ['collo', 42, 8, 58, 20], ['braccio', 10, 20, 25, 50], ['avambraccio', 10, 50, 25, 80], ['spalla', 75, 18, 90, 30], ['braccio', 75, 30, 90, 55], ['avambraccio', 75, 55, 90, 85]];

test('torso con le braccia attaccate: ogni area tiene il suo centro, e il disegno puo\' continuare sulla spalla', () => {
  const d = draw(torso), A = areas(d.kind, d.mask, w, h, left);
  assert.deepEqual(names(A), ['Braccio destro', 'Braccio sinistro', 'Collo', 'Petto e addome', 'Spalla sinistra']);
  const b = at(A, d, 50, 60), s = A.at[24 * w + 82]; assert.equal(b.name, 'Petto e addome'); assert.ok(b.zones.has(s)); assert.ok(!b.home.has(s)); assert.ok(!b.home.has(A.at[12 * w + 50]), 'il centro non va sul collo'); assert.equal(at(A, d, 82, 24).name, 'Spalla sinistra');
  for (const [x, y] of [[15, 30], [15, 70], [80, 40], [80, 70]]) assert.ok(!b.zones.has(A.at[y * w + x]), `braccio dentro il busto in ${x},${y}`);
});

test('una macchia letta male dentro la pancia non buca il tatuaggio', () => {
  const d = draw([...torso, ['mano', 45, 60, 52, 66]]), A = areas(d.kind, d.mask, w, h, left), b = at(A, d, 50, 50); assert.ok(b.zones.has(A.at[62 * w + 48]));
});

test('un arto letto meta\' braccio e meta\' coscia resta intero solo se la pelle continua', () => {
  const d = draw([['avambraccio', 30, 10, 60, 50], ['coscia', 30, 50, 60, 95]]); assert.equal(areas(d.kind, d.mask, w, h, null, () => true).list.length, 1); assert.equal(areas(d.kind, d.mask, w, h, null, () => false).list.length, 2);
});

test('avambraccio destro e sinistro che si toccano restano due aree', () => {
  const d = draw([['avambraccio', 10, 10, 50, 90], ['avambraccio', 51, 10, 90, 90], ['mano', 10, 90, 90, 98]]), A = areas(d.kind, d.mask, w, h, left); assert.ok(names(A).some(n => /destro/.test(n)) && names(A).some(n => /sinistro/.test(n)));
});

test('una foto con la sola spalla ha comunque un\'area', () => { const d = draw([['spalla', 20, 20, 80, 80]]); assert.deepEqual(names(areas(d.kind, d.mask, w, h)), ['Spalla']); });

test('il centro trascinato fuori torna al bordo dell\'area', () => { const d = draw([['petto', 20, 20, 60, 80]]), i = nearest(d.mask, w, h, 90, 50); assert.equal(i % w, 59); assert.equal((i / w) | 0, 50); });

test('nessun punto del disegno compare due volte, anche se la pelle fa il giro da un arto al busto', () => {
  // due rampe ripide affiancate, unite in alto: la strada dal basso a sinistra puo' arrivare in basso a destra passando sopra
  const W = 160, H = 160, m = new Uint8Array(W * H).fill(1), z = new Float32Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) z[y * W + x] = 60 * Math.exp(-(((x - 95) / 14) ** 2)) * Math.min(1, y / 90) + 35 * Math.exp(-(((x - 45) / 20) ** 2 + ((y - 90) / 25) ** 2));
  for (const [cx, cy] of [[70, 100], [110, 110], [60, 60], [95, 120]]) { const uv = tattooMap(z, m, W, H, cx, cy, 1e4, 40), seen = new Map(); let two = 0, all = 0; for (let i = 0; i < W * H; i++) { if (uv[i * 2] !== uv[i * 2] || Math.hypot(uv[i * 2], uv[i * 2 + 1]) > 90) continue; all++; const k = Math.round(uv[i * 2] / 3) + ',' + Math.round(uv[i * 2 + 1] / 3), o = seen.get(k); if (o === undefined) seen.set(k, i); else if (Math.hypot(i % W - o % W, ((i / W) | 0) - ((o / W) | 0)) > 24) two++; } assert.ok(all > 1500, `mappa troppo piccola: ${all}`); assert.ok(two < .01 * all, `${two} copie su ${all} da ${cx},${cy}`); }
});

test('un ritratto tatuato sul braccio, letto come viso, resta braccio; un viso vero sopra il collo no', () => {
  const d = draw([['braccio', 30, 5, 60, 40], ['testa', 30, 40, 60, 60], ['avambraccio', 30, 60, 60, 95]]), A = areas(d.kind, d.mask, w, h, null, () => true); assert.deepEqual(names(A), ['Braccio']); assert.equal(A.list[0].zones.size, 3);
  const v = draw([...torso, ['testa', 35, 0, 65, 8]]); assert.ok(names(areas(v.kind, v.mask, w, h, left, () => true)).includes('Viso e collo'));
});

test('il bordo si riconosce dal colore, anche sulla pelle molto tatuata', () => {
  const at = new Int32Array(w * h).map((_, i) => i % w < 50 ? 1 : 2), one = v => ({ L: Float32Array.from({ length: w * h }, (_, i) => v(i % w, (i / w) | 0)), A: new Float32Array(w * h), B: new Float32Array(w * h) });
  assert.equal(seams(at, null, one(() => 60), w, h, w, h)(1, 2), true); assert.equal(seams(at, null, one(x => x < 50 ? 60 : 30), w, h, w, h)(1, 2), false);
  assert.equal(seams(at, null, one((x, y) => 60 - 40 * (((x / 5) | 0) + ((y / 5) | 0) & 1)), w, h, w, h)(2, 1), true);
});

test('il confine sbagliato si aggancia al bordo della foto, e dove non c\'e\' un bordo resta dov\'era', () => {
  const m = new Uint8Array(w * h).fill(1), on = Uint8Array.from(m, (_, i) => i % w < 44 ? 1 : 0), one = v => ({ L: Float32Array.from({ length: w * h }, (_, i) => v(i % w)), A: new Float32Array(w * h), B: new Float32Array(w * h) }), edge = o => { let s = 0; for (let y = 10; y < 90; y++) { let x = 0; while (x < w && o[y * w + x]) x++; s += x; } return s / 80; };
  const a = edge(snap(on, m, w, h, 9, one(x => x < 50 ? 60 : 35), w, h)); assert.ok(Math.abs(a - 50) <= 1.5, `atteso 50, trovato ${a}`);
  const b = edge(snap(on, m, w, h, 9, one(() => 60), w, h)); assert.ok(Math.abs(b - 44) <= 1, `atteso 44, trovato ${b}`);
  const H = Float32Array.from({ length: w * h }, (_, i) => i % w < 40 ? 0 : 30), c = edge(snap(on, m, w, h, 9, one(() => 60), w, h, H)); assert.ok(Math.abs(c - 40) <= 1.5, `atteso 40, trovato ${c}`);
});

test('spalla che copre tutto il braccio fino all\'avambraccio: e\' braccio, il busto non ci passa', () => {
  const d = draw([['petto', 25, 20, 75, 45], ['addome', 25, 45, 75, 80], ['braccio', 10, 20, 25, 50], ['avambraccio', 10, 50, 25, 80], ['spalla', 75, 18, 90, 55], ['avambraccio', 75, 55, 90, 85]]), A = areas(d.kind, d.mask, w, h, left), b = at(A, d, 50, 60);
  assert.deepEqual(names(A), ['Braccio destro', 'Braccio sinistro', 'Petto e addome']); assert.ok(!b.zones.has(A.at[30 * w + 82])); assert.equal(at(A, d, 82, 30).name, 'Braccio sinistro');
});

test('briciole di addome rimaste sulla coscia dopo una correzione: il disegno non ci si aggancia', () => {
  const d = draw([['addome', 20, 10, 80, 50], ['coscia', 20, 54, 48, 98], ['coscia', 52, 54, 80, 98]]); d.kind[80 * w + 34] = K('addome'); // una cella sola, in mezzo alla coscia
  const A = areas(d.kind, d.mask, w, h, left, () => true), b = at(A, d, 50, 30), leg = A.at[70 * w + 30]; assert.ok(!b.home.has(A.at[80 * w + 34]), 'non e\' un posto valido'); assert.ok(!b.zones.has(leg), 'e non fa da ponte verso la coscia');
  const k = sweep(d.kind, d.mask, w, h); assert.equal(k[80 * w + 34], K('coscia')); assert.equal(k[30 * w + 50], K('addome')); assert.equal(sweep(k, d.mask, w, h), k, 'niente da fare: stesso elenco');
});

test('anca e coscia: il disegno continua da solo, ma non se i confini li ha corretti la persona', () => {
  const d = draw([['addome', 20, 10, 80, 50], ['coscia', 20, 50, 48, 98]]), leg = A => A.at[70 * w + 30], z = s => { const A = areas(d.kind, d.mask, w, h, left, () => true, s); return at(A, d, 50, 30).zones.has(leg(A)); }; assert.equal(z(false), true); assert.equal(z(true), false);
});

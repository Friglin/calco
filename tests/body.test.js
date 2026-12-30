// js/body.js con uscite di rete finte, di cui si conosce la risposta
import test from 'node:test';
import assert from 'node:assert/strict';
import { kindsOf, netScale, volumeOf, pack, closeups, graft, pieces, graftInk } from '../js/body.js';
import { KINDS } from '../js/geometry.js';

const w = 160, h = 120, n = w * h, a = 80, b = 60, NET = ['testa', 'braccio', 'avambraccio', 'mano', 'schiena', 'petto', 'addome', 'coscia', 'polpaccio', 'piede', 'collo', 'spalla', 'fianco'];
/** class(x, y) -> nome della parte o null; geo(x, y) -> [nx, ny, nz, altezza]; coordinate della griglia. */
function net(part, geo = () => [0, 0, 1, 0], scale = 3, left = () => 0) {
  const seg = new Float32Array(16 * a * b).fill(-3), g = new Float32Array(4 * a * b), tok = new Float32Array(3 * 20 * 15);
  for (let y = 0; y < b; y++) for (let x = 0; x < a; x++) { const i = y * a + x, k = part(x * 2 + 1, y * 2 + 1); seg[(k ? 3 + NET.indexOf(k) : 0) * a * b + i] = 3; geo(x * 2 + .5, y * 2 + .5).forEach((v, c) => { g[c * a * b + i] = v; }); }
  for (let i = 0; i < 300; i++) { tok[i] = Math.log(scale / Math.sqrt(n)); tok[300 + i] = left(i % 20 * 8 + 4); }
  return { seg: { d: seg, w: a, h: b }, geo: { d: g, w: a, h: b }, tok: { d: tok, w: 20, h: 15 } };
}
const all = new Uint8Array(n).fill(1);

test('zone: ogni parte al suo posto e un pezzetto estraneo passa a chi lo circonda', () => {
  const o = net((x, y) => Math.hypot(x - 40, y - 60) < 6 ? 'piede' : x < 80 ? 'schiena' : x < 120 ? 'spalla' : 'braccio', undefined, 3, x => x < 80 ? -4 : 4), r = kindsOf(o, all, w, h), at = (x, y) => KINDS[r.kind[y * w + x]];
  assert.deepEqual([at(10, 60), at(40, 60), at(100, 60), at(140, 60)], ['schiena', 'schiena', 'spalla', 'braccio']); assert.ok(r.sure > .9); assert.ok(r.left[60 * w + 10] < .1 && r.left[60 * w + 150] > .9);
});
test('una mano piccola ma sicura resta', () => { const r = kindsOf(net((x, y) => x > 130 && y > 90 ? 'mano' : 'addome'), all, w, h); assert.equal(KINDS[r.kind[110 * w + 150]], 'mano'); });
test('una coscia avvolta dalla pancia e\' pancia, ma non se sporge in avanti', () => {
  const in_ = (x, y) => Math.abs(x - 40) < 24 && Math.abs(y - 60) < 30, at = r => KINDS[r.kind[60 * w + 40]], part = (x, y) => in_(x, y) ? 'coscia' : 'addome';
  assert.equal(at(kindsOf(net(part), all, w, h)), 'addome'); assert.equal(at(kindsOf(net(part, (x, y) => [0, 0, 1, in_(x, y) ? .2 : 0]), all, w, h)), 'coscia');
});
test('un braccio appoggiato al corpo resta braccio, anche se la pelle continua liscia', () => {
  const f = k => KINDS[kindsOf(net(x => x < 50 ? 'braccio' : k), all, w, h).kind[60 * w + 20]]; assert.equal(f('addome'), 'braccio'); assert.equal(f('petto'), 'braccio'); assert.equal(f('spalla'), 'braccio');
});
test('la piega fra braccio e busto sposta il confine dove la rete e\' incerta', () => {
  const o = net(x => x < 40 ? 'braccio' : x < 70 ? 'dubbio' : 'addome'), a = o.seg.w, m = a * o.seg.h, arm = 4, belly = 9; // fra 40 e 70 la rete dice poco piu' braccio che addome
  for (let i = 0; i < m; i++) { const x = (i % a + .5) / a * w; if (x < 40 || x >= 70) continue; for (let c = 0; c < 16; c++) o.seg.d[c * m + i] = -9; o.seg.d[arm * m + i] = .3; o.seg.d[belly * m + i] = 0; }
  const at = q => KINDS[q.kind[60 * w + 55]]; assert.equal(at(kindsOf(o, all, w, h)), 'braccio');
  o.edge = { w, h, d: Uint8Array.from(all, (_, i) => Math.abs(i % w - 40) < 2 ? 255 : 32) }; const k = kindsOf(o, all, w, h); assert.equal(at(k), 'addome'); assert.equal(KINDS[k.kind[60 * w + 20]], 'braccio');
});
test('il salvataggio compatto da\' le stesse zone', () => { const o = net((x, y) => y < 50 ? 'collo' : 'petto'), k = kindsOf(o, all, w, h).kind, p = kindsOf(pack(o), all, w, h).kind; assert.deepEqual([...k], [...p]); });
test('scala: celle per centimetro come le dice la rete', () => assert.ok(Math.abs(netScale(net(() => 'schiena', undefined, 4.2), all, w, h) - 4.2) < .01));
test('volume: dalle normali di un cilindro si ritrova il cilindro, anche con l\'altezza sbagliata', () => {
  const R = 70, z = x => Math.sqrt(R * R - (x - 80) ** 2), o = net(() => 'coscia', x => { const s = (x - 80) / R; return Math.abs(s) < .97 ? [s, 0, Math.sqrt(1 - s * s), .8 * z(x) / Math.sqrt(n)] : [0, 0, 1, 0]; }), m = all.map((_, i) => Math.abs(i % w - 80) < 55 ? 1 : 0), H = volumeOf(o, m, Int32Array.from(m), w, h);
  for (const x of [30, 50, 110, 130]) assert.ok(Math.abs((H[60 * w + 80] - H[60 * w + x]) - (z(80) - z(x))) < 2.5, `${x}: ${H[60 * w + 80] - H[60 * w + x]} invece di ${z(80) - z(x)}`);
});

test('braccio o gamba: il dubbio si misura e la risposta sposta tutto sulla famiglia scelta', () => {
  const o = net(x => x < 80 ? 'braccio' : 'avambraccio'), N = a * b, C = k => 3 + NET.indexOf(k); assert.ok(kindsOf(o, all, w, h).doubt < .05);
  for (let i = 0; i < N; i++) { const up = i % a < 40; o.seg.d[C(up ? 'coscia' : 'polpaccio') * N + i] = 3.3; } // la gamba vince di poco
  const q = kindsOf(o, all, w, h), of = r => [r.kind[60 * w + 20], r.kind[60 * w + 140]].map(k => KINDS[k]); assert.ok(q.doubt > .3); assert.deepEqual(of(q), ['coscia', 'polpaccio']);
  assert.deepEqual(of(kindsOf(o, all, w, h, 'braccio')), ['braccio', 'avambraccio']); assert.deepEqual(of(kindsOf(o, all, w, h, 'gamba')), ['coscia', 'polpaccio']);
});

test('un braccio aperto e sottile letto come schiena diventa braccio, un busto stretto no', () => {
  const m = new Uint8Array(n); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if ((x >= 10 && x < 70) || (x < 155 && y >= 20 && y < 34)) m[y * w + x] = 1;
  const o = net(() => 'schiena'), N = a * b, C = k => (3 + NET.indexOf(k)) * N; let r = kindsOf(o, m, w, h); assert.equal(KINDS[r.kind[27 * w + 120]], 'schiena'); // nessun dubbio della rete: resta com'e'
  for (let i = 0; i < N; i++) if (i % a > 36) o.seg.d[C('polpaccio') + i] = 2.6; r = kindsOf(o, m, w, h); assert.match(KINDS[r.kind[27 * w + 120]], /braccio/); assert.equal(KINDS[r.kind[60 * w + 40]], 'schiena');
});

test('verso del corpo: se e\' sicuro, la schiena vista di fronte diventa addome e viceversa; se e\' incerto non tocca nulla', () => {
  const run = (part, f) => { const o = net(part); o.tok.d.fill(f, 600, 900); const r = kindsOf(o, all, w, h); return [20, 140].map(x => KINDS[r.kind[60 * w + x]]); };
  const half = x => x < 80 ? 'schiena' : 'addome'; assert.deepEqual(run(half, 6), ['addome', 'addome']); assert.deepEqual(run(half, -6), ['schiena', 'schiena']); assert.deepEqual(run(half, 1), ['schiena', 'addome']);
  assert.deepEqual(run(x => x < 80 ? 'braccio' : 'fianco', -6), ['braccio', 'fianco']);
});

test('verso incerto: lo segnala, e la risposta vale; se la rete e\' sicura o il busto e\' poco non chiede', () => {
  const run = (part, f, face) => { const o = net(part); o.tok.d.fill(f, 600, 900); const r = kindsOf(o, all, w, h, null, face); return [r.turn, KINDS[r.kind[60 * w + 20]], KINDS[r.kind[60 * w + 140]]]; };
  const half = x => x < 80 ? 'schiena' : 'addome'; assert.equal(run(half, 1)[0], true); assert.equal(run(half, 6)[0], false); assert.equal(run(() => 'braccio', 0)[0], false);
  assert.deepEqual(run(half, 1, 'davanti').slice(1), ['addome', 'addome']); assert.deepEqual(run(half, 1, 'dietro').slice(1), ['schiena', 'schiena']); assert.deepEqual(run(half, 6, 'dietro').slice(1), ['addome', 'addome']);
});

test('davanti o di spalle: decide il pezzo nuovo anche contro la vecchia risposta, un busto solo non resta a pezze', () => {
  const run = (back, f = 6) => { const o = net(x => x < 80 ? 'schiena' : 'addome'); o.tok.d.fill(f, 600, 900); o.back = { w: 12, h: 9, d: new Float32Array(108).fill(back) }; return [o, pack(o)].map(q => { const r = kindsOf(q, all, w, h); return [r.turn, ...new Set(r.kind)].map(v => typeof v === 'number' ? KINDS[v] : v); }); };
  for (const r of run(5)) assert.deepEqual(r, [false, 'schiena']); for (const r of run(-5, -6)) { assert.equal(r[0], false); assert.ok(!r.includes('schiena')); } for (const r of run(.8, 0)) assert.deepEqual(r, [true, 'schiena']);
  for (const r of run(2.5)) assert.ok(r[0] === false && !r.includes('schiena')); // la vecchia e' sicura (davanti) e la nuova la smentisce appena: resta davanti
});

test('secondo sguardo: sceglie mani e piedi piccoli, non quelli che riempiono la foto', () => {
  const K = f => Uint8Array.from({ length: n }, (_, i) => KINDS.indexOf(f(i % w, i / w | 0))), small = closeups(K((x, y) => x > 120 && y > 80 ? 'mano' : 'addome'), all, w, h);
  assert.equal(small.length, 1); const q = small[0]; assert.ok(q.x > .5 && q.x < .75 && q.y > .3 && q.y < .67 && q.x + q.w > .99, JSON.stringify([q.x, q.y, q.w, q.h]));
  assert.equal(closeups(K(() => 'piede'), all, w, h).length, 0); assert.equal(closeups(K(() => 'schiena'), all, w, h).length, 0);
});
test('innesto: la forma del riquadro finisce al posto giusto e fuori non cambia nulla', () => {
  const o = net(() => 'mano'), on = Uint8Array.from({ length: n }, (_, i) => i % w >= 100 && (i / w | 0) >= 60 ? 1 : 0), q = { x: .5, y: .5, w: .5, h: .5, on }, cw = 40, ch = 30, d = new Float32Array(4 * cw * ch);
  for (let i = 0; i < cw * ch; i++) { const u = .5 + .5 * (i % cw + .5) / cw; d[i] = u; d[2 * cw * ch + i] = Math.sqrt(1 - u * u); }
  const g = graft(o.geo, { w: cw, h: ch, d }, q, w, h).d, at = (x, y) => g[y * a + x]; assert.ok(Math.abs(at(70, 50) - 70.5 / 80) < .02, at(70, 50)); assert.equal(at(20, 20), 0); assert.equal(at(45, 50), 0); assert.equal(o.geo.d[50 * a + 70], 0);
});
test('pezzi di pelle: quelli piccoli si rileggono, quello che riempie la foto no', () => {
  const m = Uint8Array.from({ length: n }, (_, i) => { const x = i % w, y = i / w | 0; return x > 20 && x < 35 && y > 10 && y < 60 ? 1 : 0; }), P = pieces(m, w, h); assert.equal(P.length, 1); const q = P[0]; assert.ok(q.x < 21 / w && q.x + q.w > 35 / w && q.y <= 11 / h && q.y + q.h > 60 / h && q.w * q.h < .45, JSON.stringify(q)); assert.equal(pieces(all, w, h).length, 0);
});
test('inchiostro da vicino: si aggiunge al posto giusto, non toglie e ignora quello fuori dalla pelle', () => {
  for (const [cw, ch] of [[40, 30], [9, 7]]) { const k = cw * ch, d = new Float32Array(5 * k); for (let i = 0; i < k; i++) { const u = (i % cw + .5) / cw, v = ((i / cw | 0) + .5) / ch; d[(v < .5 ? 3 : 0) * k + i] = 5; d[4 * k + i] = u > .5 ? 6 : -6; }
    const ink = { w: 64, h: 48, d: new Uint8Array(64 * 48) }; ink.d[0] = 200; ink.d[24 * 64 + 34] = 180; const o = graftInk(ink, { fin: { d, w: cw, h: ch } }, { x: .5, y: .5, w: .25, h: .25 }), at = (x, y) => o.d[y * 64 + x];
    assert.equal(at(0, 0), 200); assert.equal(at(34, 24), 180); assert.ok(at(45, 26) > 240, at(45, 26)); assert.ok(at(45, 34) < 10); assert.ok(at(33, 26) < 10); assert.equal(at(52, 26), 0); assert.equal(ink.d[26 * 64 + 45], 0); }
});
test('sguardo da vicino: persona lontana riquadri stretti, foto gia\' piena nessuno', async () => {
  const { looks } = await import('../js/body.js'), make = f => { const w = 60, h = 80, d = new Float32Array(5 * w * h).fill(-5); for (let i = 0; i < w * h; i++) d[(f(i % w, i / w | 0) ? 3 : 0) * w * h + i] = 5; return { fin: { w, h, d } }; };
  const far = looks(make((x, y) => x >= 25 && x < 35 && y >= 20 && y < 60), 600, 800); assert.ok(far.length >= 3); for (const q of far) assert.ok(q.x >= 0 && q.y >= 0 && q.x + q.w <= 1.0001 && q.y + q.h <= 1.0001); assert.ok(far[0].w < .35 && far[0].x < .42 && far[0].x + far[0].w > .58);
  assert.equal(looks(make(() => true), 600, 800).length, 0); assert.equal(looks(make(() => false), 600, 800).length, 0);
});
test('sguardo da vicino: quello che si vede nel riquadro entra, fuori non cambia nulla', async () => {
  const { graftSeg } = await import('../js/body.js'), map = (w, h, c) => { const d = new Float32Array(16 * w * h); for (let i = 0; i < w * h; i++) d[c * w * h + i] = 8; return { w, h, d }; }, top = (s, i) => { let k = 0; for (let c = 1; c < 16; c++) if (s.d[c * s.w * s.h + i] > s.d[k * s.w * s.h + i]) k = c; return k; };
  const s = graftSeg(map(40, 40, 8), [{ q: { x: .25, y: .25, w: .5, h: .5 }, seg: map(30, 30, 6) }]); assert.equal(top(s, 20 * 40 + 20), 6); assert.equal(top(s, 2 * 40 + 2), 8); assert.equal(top(s, 20 * 40 + 2), 8);
});

test('fianco: lo decide il suo pezzo di rete, solo dentro il busto e solo se arriva al contorno', () => {
  const m = all.map((_, i) => i % w >= 20 ? 1 : 0), o = net(x => x < 120 ? 'addome' : 'braccio'), at = (r, x, y) => KINDS[r.kind[y * w + x]], base = kindsOf(o, m, w, h);
  const side = f => ({ w: a, h: b, d: Float32Array.from({ length: a * b }, (_, i) => f((i % a) * 2 + 1, (i / a | 0) * 2 + 1) ? 3 : -5) });
  o.side = side((x, y) => x < 40 || Math.hypot(x - 80, y - 60) < 14 || x > 140); const r = kindsOf(o, m, w, h);
  assert.deepEqual([at(r, 28, 60), at(r, 80, 60), at(r, 60, 20), at(r, 150, 60)], ['fianco', 'addome', 'addome', 'braccio']); r.kind.forEach((k, i) => { if (KINDS[base.kind[i]] === 'braccio') assert.equal(KINDS[k], 'braccio'); });
  const p = kindsOf(pack(o), m, w, h); assert.deepEqual([...p.kind], [...r.kind]);
});
test('riconoscere o no il fianco non sposta la parte principale ne\' i centimetri', async () => {
  const { mainPart, scaleOf } = await import('../js/scan.js'), K = k => KINDS.indexOf(k), o = net(() => 'addome'), gm = all, one = { gm, net: o, kind: new Uint8Array(n).map((_, i) => K(i % w < 90 ? 'addome' : 'mano')) }, two = { ...one, kind: one.kind.map((k, i) => i % w < 40 ? K('fianco') : k) };
  for (let i = 0; i < 300; i++) o.tok.d[i] += (i % 20) / 40; assert.equal(mainPart(one, w, h), 'addome'); assert.equal(mainPart(two, w, h), 'addome'); assert.equal(scaleOf(two, w, h, { part: 'addome' }, 900), scaleOf(one, w, h, { part: 'addome' }, 900));
});
test('un altro sguardo sul busto di chi e\' piccolo nella foto, non su chi la riempie gia\'', async () => {
  const { busts } = await import('../js/body.js'), make = f => { const w = 60, h = 80, d = new Float32Array(16 * w * h); for (let i = 0; i < w * h; i++) d[(f(i % w, i / w | 0) ? 7 : 0) * w * h + i] = 9; return { seg: { w, h, d } }; };
  const one = (x, y) => x >= 10 && x < 20 && y >= 20 && y < 32, two = (x, y) => one(x, y) || (x >= 40 && x < 49 && y >= 50 && y < 60), Q = busts(make(two), 600, 800); assert.equal(Q.length, 2);
  for (const q of Q) assert.ok(q.x >= 0 && q.y >= 0 && q.x + q.w <= 1.0001 && q.y + q.h <= 1.0001); assert.ok(Q[0].x < 10 / 60 && Q[0].x + Q[0].w > 20 / 60 && Q[0].y < 20 / 80 && Q[0].y + Q[0].h > 32 / 80); // tutto il busto, con un po' di contorno
  assert.equal(busts(make((x, y) => one(x, y) && y !== 25), 600, 800).length, 1); // una spallina non lo spezza
  assert.equal(busts(make(() => true), 600, 800).length, 0); assert.equal(busts(make(() => false), 600, 800).length, 0); assert.equal(busts(make(one), 600, 800, [{ x: .1, y: .2, w: .35, h: .3 }]).length, 0); // gia' visto da vicino
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { fitSize, inflate, expMap, segment, toLab, autoSeed } from '../js/geometry.js';
import * as G from '../js/geometry.js';

const W = 260, H = 260, R = 80;
const strip = ang => { // fascia di raggio R inclinata di ang
  const m = new Uint8Array(W * H), c = Math.cos(ang), s = Math.sin(ang);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (Math.abs((x - 130) * c + (y - 130) * s) < R) m[y * W + x] = 1;
  return m;
};

test('la pelle tolta a mano fra braccio e fianco resta tolta, i puntini della bacchetta no', async () => {
  const { tidyMask } = await import('../js/geometry.js'), w = 300, h = 300, m = new Uint8Array(w * h).fill(1); for (let y = 100; y < 160; y++) for (let x = 140; x < 144; x++) m[y * w + x] = 0; m[50 * w + 50] = 0; m[51 * w + 50] = 0;
  for (let y = 200; y < 260; y++) for (let x = 0; x < w; x++) m[y * w + x] = 0; m[230 * w + 100] = 1; const o = tidyMask(m, w, h);
  assert.equal(o[130 * w + 142], 0); assert.equal(o[50 * w + 50], 1); assert.equal(o[230 * w + 100], 0); assert.equal(o[230 * w + 200], 0); assert.equal(o[20 * w + 20], 1); });

test('una fascia diventa un cilindro del raggio giusto', () => {
  const h = inflate(strip(0), W, H);
  for (const dx of [0, 30, 60, 70]) {
    const e = Math.sqrt(R * R - dx * dx), g = h[130 * W + 130 + dx];
    assert.ok(Math.abs(g - e) / e < .04, `x=${dx}: atteso ${e}, trovato ${g}`);
  }
});

test('le distanze sul cilindro sono quelle reali (errore < 2%)', () => {
  const m = strip(0), h = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) h[y * W + x] = Math.sqrt(Math.max(0, R * R - (x - 130) ** 2));
  const uv = expMap(h, m, W, H, 130, 130, 400);
  for (const [dx, dy] of [[40, 0], [65, 0], [74, 0], [40, 60], [65, 80], [-60, -50], [0, 90]]) {
    const i = ((130 + dy) * W + 130 + dx) * 2, arc = R * Math.asin(dx / R), d = Math.hypot(arc, dy);
    assert.ok(Math.hypot(uv[i] - arc, uv[i + 1] - dy) / d < .02, `${dx},${dy}: atteso ${arc.toFixed(1)},${dy} trovato ${uv[i].toFixed(1)},${uv[i + 1].toFixed(1)}`);
  }
});

test('centro spostato di lato: la misura non cambia', () => {
  const m = strip(0), h = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) h[y * W + x] = Math.sqrt(Math.max(0, R * R - (x - 130) ** 2));
  const uv = expMap(h, m, W, H, 180, 130, 400), i = (130 * W + 80) * 2, arc = 2 * R * Math.asin(50 / R);
  assert.ok(Math.abs(-uv[i] - arc) / arc < .02, `atteso ${arc}, trovato ${-uv[i]}`);
});

test('su una superficie piatta la mappa e\' l\'identita\'', () => {
  const uv = expMap(new Float32Array(W * H), new Uint8Array(W * H).fill(1), W, H, 100.4, 90.3, 100), i = (120 * W + 150) * 2;
  assert.ok(Math.abs(uv[i] - 49.6) < .01 && Math.abs(uv[i + 1] - 29.7) < .01);
});

test('la mappa non esce dalla pelle', () => {
  const m = strip(.4), uv = expMap(inflate(m, W, H), m, W, H, 130, 130, 200);
  for (let i = 0; i < m.length; i++) if (!m[i]) assert.ok(Number.isNaN(uv[i * 2]));
});

test('segmentazione: separa pelle ombreggiata dallo sfondo', () => {
  const m = strip(.3), px = new Uint8Array(W * H * 4);
  for (let i = 0; i < m.length; i++) {
    const s = .65 + .35 * ((i % W) / W), c = m[i] ? [205 * s, 155 * s, 128 * s] : [70, 95, 98];
    px.set([...c, 255], i * 4);
  }
  const lab = toLab(px, W * H), g = segment(lab, W, H, ...autoSeed(lab, W, H));
  let inter = 0, uni = 0; for (let i = 0; i < m.length; i++) { inter += m[i] & g[i]; uni += m[i] | g[i]; }
  assert.ok(inter / uni > .95, `IoU ${inter / uni}`);
});

test('bacchetta: un tocco aggiunge la pelle mancante e non lo sfondo; un tocco la toglie', async () => {
  const { wand, evenChroma } = await import('../js/geometry.js'); const m = strip(0), px = new Uint8Array(W * H * 4);
  for (let i = 0; i < m.length; i++) { const s = .7 + .3 * ((i % W) / W); px.set([...(m[i] ? [205 * s, 155 * s, 128 * s] : [70, 95, 98]), 255], i * 4); }
  const ev = evenChroma(toLab(px, W * H), W, H), part = m.map((v, i) => v && i < W * 100 ? 1 : 0), g = wand(ev, part, W, H, 130, 200, 40, true);
  let bad = 0; for (let i = 0; i < m.length; i++) bad += g[i] !== m[i]; assert.ok(bad / m.length < .03, `errati ${bad}`);
  const z = wand(ev, m, W, H, 130, 130, 40, false); assert.ok(z.reduce((a, b) => a + b, 0) < m.reduce((a, b) => a + b, 0) * .06);
});

test('parti sovrapposte: un braccio davanti al busto resta separato, il busto da solo no', async () => {
  const { splitParts } = await import('../js/geometry.js'), m = new Uint8Array(W * H).fill(1), D = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) D[y * W + x] = Math.abs(y - 130) < 30 ? 3 + .3 * Math.sqrt(1 - ((y - 130) / 30) ** 2) : 1 + .5 * Math.sqrt(1 - ((x - 130) / 131) ** 2);
  const l = splitParts(m, D, W, H), at = (x, y) => l[y * W + x]; assert.notEqual(at(130, 130), at(130, 40)); assert.notEqual(at(130, 130), at(130, 220)); assert.equal(at(20, 130), at(240, 130));
  const one = splitParts(m, D.map((v, i) => 1 + .5 * Math.sqrt(1 - ((i % W - 130) / 131) ** 2)), W, H); assert.ok(one.every(v => v === 1));
});

test('tatuaggio trascinato sul fianco della schiena: non ruota e scorre insieme al centro', async () => {
  const { tattooMap } = await import('../js/geometry.js'), w = 384, h = 330, m = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const hw = y < 60 ? 150 : 150 - Math.min(1, (y - 60) / 170) * 75; if (Math.abs(x - 192) < hw || (y > 45 && y < 125)) m[y * w + x] = 1; }
  const H = inflate(m, w, h).map(v => v * .4); let was = null;
  for (let ax = 192; ax >= 82; ax -= 5) {
    const uv = tattooMap(H, m, w, h, ax, 150, 200, 55); let s = 0, c = 0;
    for (let y = 110; y < 210; y += 5) for (let x = 150; x < 230; x += 5) { const i = (y * w + x) * 2; if (uv[i] !== uv[i]) continue; s += uv[i + 3] - uv[i + 1] - uv[i + 2 * w] + uv[i]; c += uv[i + 2] - uv[i] + uv[i + 2 * w + 1] - uv[i + 1]; }
    const a = Math.atan2(s, c) * 180 / Math.PI; assert.ok(Math.abs(a) < 4, `centro ${ax}: ruota di ${a.toFixed(1)} gradi`); if (was !== null) assert.ok(Math.abs(a - was) < 1.5, `scatto a ${ax}`); was = a;
  }
});

test('schiena con braccia aperte: lo spessore distingue braccio e busto', async () => {
  const { thickness } = await import('../js/geometry.js'), w = 500, h = 200, m = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (Math.abs(x - 250) < 45 || Math.abs(y - 60) < 13) m[y * w + x] = 1;
  const t = thickness(m, w, h), at = (a, x, y) => a[y * w + x];
  assert.ok(Math.abs(at(t, 60, 60) - 13) < 2 && Math.abs(at(t, 250, 150) - 45) < 3, `${at(t, 60, 60)} ${at(t, 250, 150)}`);
});

test('sotto un vestito il corpo continua: niente curva finta all\'elastico', async () => {
  const { covered, thickness } = await import('../js/geometry.js'), w = 200, h = 160, m = new Float32Array(w * h), D = new Float32Array(w * h).fill(0);
  // tronco largo 120 celle che attraversa la foto; pelle scoperta solo fra le righe 50 e 110, sopra e sotto c'e' stoffa
  for (let y = 0; y < h; y++) for (let x = 40; x < 160; x++) { const X = (x - 99.5) / 60; D[y * w + x] = 3 + 1.5 * Math.sqrt(1 - X * X); if (y >= 50 && y < 110) m[y * w + x] = 1; }
  const r = thickness(m, w, h).reduce((a, b) => Math.max(a, b), 0), pad = covered(m, D, w, h, r); assert.ok(pad[114 * w + 100] && pad[45 * w + 100], 'stoffa sopra e sotto'); assert.ok(!pad[80 * w + 37] && !pad[80 * w + 163], 'i fianchi sono profilo vero');
  const a = inflate(m, w, h), b = inflate(m, w, h, null, null, pad), at = (H, y) => H[y * w + 100]; assert.ok(at(a, 109) < .35 * at(a, 80)); assert.ok(at(b, 109) > .97 * at(b, 80), `${at(b, 109)} / ${at(b, 80)}`); assert.ok(Math.abs(at(b, 80) - 60) < 3, String(at(b, 80)));
});
test('bordo della pelle: via lo sfondo grigio attaccato, resta il tatuaggio nero sul bordo', async () => {
  const { trimEdge } = await import('../js/geometry.js'), w = 200, h = 200, n = w * h, L = new Float32Array(n).fill(95), A = new Float32Array(n), B = new Float32Array(n), mask = new Uint8Array(n);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x, body = x >= 50 && x < 150, ink = body && x < 66 && y > 120 && y < 150; if (body) { mask[i] = 1; L[i] = ink ? 15 : 65; A[i] = ink ? 0 : 12; B[i] = ink ? 0 : 18; } else if (x >= 150 && x < 162 && y > 40 && y < 60) mask[i] = 1; }
  const o = trimEdge(mask, { L, A, B }, [65, 12, 18], w, h); assert.equal(o[50 * w + 155], 0); assert.equal(o[135 * w + 58], 1); assert.equal(o[50 * w + 148], 1);
});
test('i limiti di misura non deformano il disegno', () => { for (const [w, h] of [[62, 92], [.2, .3], [10, 15], [300, 2], [5, 400]]) { const [a, b] = fitSize(w, h); assert.ok(Math.abs(a / b - w / h) < 1e-9 && Math.max(a, b) <= 80 + 1e-9); } assert.deepEqual(fitSize(10, 15), [10, 15]); });
test('mezza risoluzione allineata: il disegno non si sposta passando alla griglia intera', () => {
  const w = 120, h = 160, H = new Float32Array(w * h), P = new Int32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const d = (x - 60) / 40; if (Math.abs(d) < 1) { P[y * w + x] = 1; H[y * w + x] = Math.sqrt(1 - d * d) * 30; } }
  const lo = G.half(H, P, w, h), [W, K] = lo.grid, m = lo.m.map(v => v ? 1 : 0), uv = G.tattooMap(lo.v, m, W, K, 30.25, 40, 40, 8).map(v => v * 2), f = G.finer(uv, W, K, w, h, i => P[i] === 1); let worst = 0, n = 0;
  for (let v = .3; v < .7; v += .01) for (let u = .3; u < .7; u += .01) { const a = G.sampleUV(uv, W, K, u * W - .5, v * K - .5), b = G.sampleUV(f, w, h, u * w - .5, v * h - .5); if (a && b) { n++; worst = Math.max(worst, Math.hypot(a[0] - b[0], a[1] - b[1])); } }
  assert.ok(n > 1000 && worst < .25, String(worst)); assert.equal(f[0], NaN); });

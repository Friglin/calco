import test from 'node:test';
import assert from 'node:assert/strict';
import { inflate, expMap, segment, toLab, autoSeed } from '../js/geometry.js';

const W = 260, H = 260, R = 80;
const strip = ang => { // fascia di raggio R inclinata di ang
  const m = new Uint8Array(W * H), c = Math.cos(ang), s = Math.sin(ang);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (Math.abs((x - 130) * c + (y - 130) * s) < R) m[y * W + x] = 1;
  return m;
};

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

test('profondita\' AI: si avvicina alla forma vera piu\' del solo contorno', async () => {
  const { shapeFromDepth } = await import('../js/geometry.js'), m = strip(0), h0 = inflate(m, W, H).map(v => v * .45), z = new Float32Array(W * H); // schiena: scapole e solco della spina
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const s = (x - 130) / R; if (Math.abs(s) < 1) z[y * W + x] = R * (.4 * Math.sqrt(1 - s ** 4) - .09 * Math.exp(-((s / .13) ** 2)) + .07 * Math.exp(-(((Math.abs(s) - .5) / .2) ** 2)) * Math.exp(-(((y - 100) / 50) ** 2))); }
  const { H: f } = shapeFromDepth(h0, z.map(v => .02 * v + 5), Int32Array.from(m), W, H, 1);
  const err = q => { let a = 0, c = 0, o = 0; for (let y = 30; y < 230; y++) for (let x = 75; x < 185; x++) { o += q[y * W + x] - z[y * W + x]; c++; } o /= c; for (let y = 30; y < 230; y++) for (let x = 75; x < 185; x++) a += (q[y * W + x] - z[y * W + x] - o) ** 2; return Math.sqrt(a / c); };
  assert.ok(err(f) < err(h0) * .6, `contorno ${err(h0).toFixed(2)}, con AI ${err(f).toFixed(2)}`);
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

test('parti del corpo: la rete sporca viene ripulita, spalle e collo dedotti dalla forma', async () => {
  const { bodyParts, thickness, zones, frontView, KINDS } = await import('../js/geometry.js'), w = 500, h = 200, m = new Uint8Array(w * h), P = [...Array(8)].map(() => new Float32Array(w * h).fill(.05));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x, d = Math.abs(x - 250); if (y < 40 ? d < 16 : d < 45 || Math.abs(y - 60) < 13) m[i] = 1; const k = y < 40 || d < 45 ? 4 : d < 120 ? 1 : d < 200 ? 2 : 3; P[k][i] = .9; if (Math.hypot(x - 260, y - 150) < 8) P[6][i] = .99; }
  const { kind, sure } = bodyParts(P, m, thickness(m, w, h), w, h), at = (x, y) => KINDS[kind[y * w + x]];
  assert.deepEqual([at(10, 60), at(90, 60), at(150, 60), at(205, 60), at(250, 120), at(260, 150), at(250, 10), at(490, 60)], ['mano', 'avambraccio', 'braccio', 'spalla', 'schiena', 'schiena', 'collo', 'mano']);
  assert.ok(sure > .9, String(sure)); const z = zones(kind, m, w, h).list; assert.equal(z.length, 10, z.map(q => KINDS[q.k] + q.area).join()); assert.equal(KINDS[frontView(kind, m, w, h)[190 * w + 250]], 'addome');
});

test('il solco della spina resta poco profondo, la curva della schiena non cambia', async () => {
  const { softenDetail } = await import('../js/geometry.js'), w = 160, h = 120, c = 3, m = new Uint8Array(w * h).fill(1), f = g => Float32Array.from(m, (_, i) => { const x = (i % w) - 80; return 40 * Math.sqrt(1 - (x / 100) ** 2) - g * Math.exp(-((x / 2) ** 2)); });
  const a = softenDetail(f(6), m, w, h, c), b = f(0), r = 60 * w; assert.ok((b[r + 80] - a[r + 80]) / c < .7, `solco di 2 cm ridotto a ${(b[r + 80] - a[r + 80]) / c} cm`); assert.ok(Math.abs(a[r + 50] - b[r + 50]) < 1.2);
});

test('sotto un vestito il corpo continua: niente curva finta all\'elastico, larghezza giusta anche con poca pelle scoperta', async () => {
  const { covered, thickness, bodyWidth } = await import('../js/geometry.js'), w = 200, h = 160, m = new Float32Array(w * h), D = new Float32Array(w * h).fill(0);
  // tronco largo 120 celle che attraversa la foto; pelle scoperta solo fra le righe 50 e 110, sopra e sotto c'e' stoffa
  for (let y = 0; y < h; y++) for (let x = 40; x < 160; x++) { const X = (x - 99.5) / 60; D[y * w + x] = 3 + 1.5 * Math.sqrt(1 - X * X); if (y >= 50 && y < 110) m[y * w + x] = 1; }
  const r = thickness(m, w, h).reduce((a, b) => Math.max(a, b), 0), pad = covered(m, D, w, h, r); assert.ok(pad[114 * w + 100] && pad[45 * w + 100], 'stoffa sopra e sotto'); assert.ok(!pad[80 * w + 37] && !pad[80 * w + 163], 'i fianchi sono profilo vero');
  const a = inflate(m, w, h), b = inflate(m, w, h, null, null, pad), at = (H, y) => H[y * w + 100]; assert.ok(at(a, 109) < .35 * at(a, 80)); assert.ok(at(b, 109) > .97 * at(b, 80), `${at(b, 109)} / ${at(b, 80)}`); assert.ok(Math.abs(at(b, 80) - 60) < 3, String(at(b, 80)));
  assert.ok(2 * r < 70); assert.ok(Math.abs(bodyWidth(m, m, pad, w, h) - 120) < 6, String(bodyWidth(m, m, pad, w, h)));
});
test('una pancia senza viso non diventa testa, e il busto senza spalle e\' addome', async () => {
  const { bodyParts, thickness, frontView, KINDS } = await import('../js/geometry.js'), w = 160, h = 160, n = w * h, m = new Float32Array(n), P = [...Array(8)].map(() => new Float32Array(n).fill(.1));
  for (let y = 0; y < 130; y++) for (let x = 25; x < 135; x++) { const i = y * w + x; m[i] = 1; P[4][i] = .95; P[0][i] = y < 66 ? .97 : .9; }
  const t = thickness(m, w, h), names = k => [...new Set([...k].filter((v, i) => m[i]).map(v => KINDS[v]))].join(); const r = bodyParts(P, m, t, w, h, new Float32Array(n)); assert.equal(names(r.kind), 'schiena'); assert.equal(names(frontView(r.kind, m, w, h)), 'addome');
  const face = new Float32Array(n); for (let y = 10; y < 60; y++) for (let x = 60; x < 100; x++) face[y * w + x] = 1; assert.match(names(bodyParts(P, m, t, w, h, face).kind), /testa/);
});
test('una mano davanti alla pancia resta mano e non trasforma la pancia in avambraccio', async () => {
  const { bodyParts, thickness, frontView, KINDS } = await import('../js/geometry.js'), w = 160, h = 160, n = w * h, m = new Float32Array(n), parts = new Int32Array(n), P = [...Array(8)].map(() => new Float32Array(n).fill(.1));
  for (let y = 0; y < 130; y++) for (let x = 25; x < 135; x++) { const i = y * w + x, hand = x > 80 && x < 105 && y < 45, side = x < 45 && y > 95; m[i] = 1; parts[i] = hand ? 2 : side ? 3 : 1; P[4][i] = .95; P[2][i] = .5; if (hand || side) { P[3][i] = .92; P[2][i] = .8; } if (side) P[3][i] = .97; }
  for (let y = 100; y < 135; y++) for (let x = 8; x < 25; x++) { const i = y * w + x; m[i] = 1; parts[i] = 3; P[3][i] = .97; P[2][i] = .7; P[4][i] = .5; }
  const r = bodyParts(P, m, thickness(m, w, h), w, h, new Float32Array(n), parts), k = frontView(r.kind, m, w, h), at = (x, y) => KINDS[k[y * w + x]]; assert.deepEqual([at(90, 20), at(15, 115), at(35, 110), at(80, 90), at(50, 20)], ['mano', 'mano', 'mano', 'addome', 'addome']);
});

test('collo e viso: orecchio nel viso, collo intero fra mandibola e spalle, scala dal collo', async () => {
  const { bodyParts, thickness, KINDS } = await import('../js/geometry.js'), w = 200, h = 140, n = w * h, mask = new Uint8Array(n), face = new Float32Array(n), P = [...Array(8)].map(() => new Float32Array(n)), K = k => KINDS.indexOf(k);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x, d = Math.abs(x - 100), head = y < 50 && d < 38, ear = y > 14 && y < 34 && d >= 38 && d < 48, neck = y >= 50 && y < 90 && d < 28, bust = y >= 90 && d < 28 + (y - 90) * 6; if (!(head || ear || neck || bust)) continue; mask[i] = 1; face[i] = head || ear ? 1 : 0; P[ear && x > 100 ? K('mano') : y < 68 ? K('testa') : K('schiena')][i] = 1; }
  const r = bodyParts(P, mask, thickness(mask, w, h), w, h, face), at = (x, y) => KINDS[r.kind[y * w + x]];
  assert.equal(at(143, 24), 'testa'); assert.equal(at(57, 24), 'testa'); assert.equal(at(100, 30), 'testa'); for (const [x, y] of [[100, 56], [76, 60], [124, 60], [100, 84], [76, 82]]) assert.equal(at(x, y), 'collo', `${x},${y}`);
  assert.equal(at(100, 130), 'schiena'); assert.equal(at(8, 128), 'spalla'); assert.equal(at(192, 128), 'spalla'); assert.ok(Math.abs(r.neck - 55) < 4, `collo ${r.neck}`);
});

test('scala della profondita\': un cilindro di raggio noto si ritrova dall\'AI senza unita\'', async () => {
  const { depthScale } = await import('../js/geometry.js'), w = 120, h = 160, n = w * h, mask = new Uint8Array(n), D = new Float32Array(n), R = 40;
  for (let i = 0; i < n; i++) { const d = i % w - 60; if (Math.abs(d) < R) { mask[i] = 1; D[i] = 3 + Math.sqrt(R * R - d * d) / 25; } } const s = depthScale(mask, new Uint8Array(n), D, new Float32Array(n).fill(1), Int32Array.from(mask), w, h); assert.ok(Math.abs(s.all / 25 - 1) < .08, `scala ${s.all}`);
});

test('bordo della pelle: via lo sfondo grigio attaccato, resta il tatuaggio nero sul bordo', async () => {
  const { trimEdge } = await import('../js/geometry.js'), w = 200, h = 200, n = w * h, L = new Float32Array(n).fill(95), A = new Float32Array(n), B = new Float32Array(n), mask = new Uint8Array(n);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x, body = x >= 50 && x < 150, ink = body && x < 66 && y > 120 && y < 150; if (body) { mask[i] = 1; L[i] = ink ? 15 : 65; A[i] = ink ? 0 : 12; B[i] = ink ? 0 : 18; } else if (x >= 150 && x < 162 && y > 40 && y < 60) mask[i] = 1; }
  const o = trimEdge(mask, { L, A, B }, [65, 12, 18], w, h); assert.equal(o[50 * w + 155], 0); assert.equal(o[135 * w + 58], 1); assert.equal(o[50 * w + 148], 1);
});

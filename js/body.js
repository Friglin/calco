// Modulo del corpo: uscite della rete (vedi tools/bench) -> pelle, zone, lato, scala, volume. Funzioni pure.
import * as G from './geometry.js';
import { frameOf, skeleton } from './pose.js';

// classi della rete: 0 sfondo, 1 vestito, 2 capelli, 3.. parti nell'ordine qui sotto, tradotto negli indici di KINDS
const ORDER = ['testa', 'braccio', 'avambraccio', 'mano', 'schiena', 'petto', 'addome', 'coscia', 'polpaccio', 'piede', 'collo', 'spalla', 'fianco'].map(k => G.KINDS.indexOf(k));
/** softmax per pixel su k mappe w x h messe in fila. */
function soft(a, k, n) { const o = new Float32Array(k * n); for (let i = 0; i < n; i++) { let m = -1e9, s = 0; for (let c = 0; c < k; c++) m = Math.max(m, a[c * n + i]); for (let c = 0; c < k; c++) s += o[c * n + i] = Math.exp(a[c * n + i] - m); for (let c = 0; c < k; c++) o[c * n + i] /= s; } return o; }
const map = (a, c, w, h) => a.subarray(c * w * h, c * w * h + w * h);

/** Probabilita' alla risoluzione della foto, nel formato che fuse() si aspetta. o.fin: { d, w, h } con 4 classi. */
/**
 * Nero pieno e campiture fitte: la rete delle superfici li scambia per stoffa, quella dei tatuaggi li vede. Qui si mettono d'accordo, sulle uscite grezze (o.fin):
 * dove c'e' tatuaggio e' pelle, e le macchie dello stesso scuro chiuse dentro il tatuaggio ne fanno parte. Una stampa su un vestito e' circondata da stoffa e resta fuori.
 * lab: colori della foto, w x h. Si chiama una volta sola, prima di skinMaps e pack.
 */
export function solidInk(o, lab, w, h) {
  const f = o.fin, a = f.w, b = f.h, n = a * b; if (f.d.length < 5 * n || o.solid) return o; o.solid = true;
  const p = soft(f.d, 4, n), q = Float32Array.from(map(f.d, 4, a, b), v => 1 / (1 + Math.exp(-v))), [L, A, B] = [lab.L, lab.A, lab.B].map(v => G.resample(v, w, h, a, b)), on = new Uint8Array(n), side = i => { const x = i % a; return [x ? i - 1 : -1, x < a - 1 ? i + 1 : -1, i - a, i < n - a ? i + a : -1]; };
  const stuff = i => p[i] < .5 && p[2 * n + i] < .4, skin = i => p[3 * n + i] > .5, one = new Uint8Array(n);
  // 1. tatuaggio visto come stoffa
  const add = Uint8Array.from(q, (v, i) => v > .5 && stuff(i) && !skin(i) ? 1 : 0), Z = G.zones(one, add, a, b), T = Z.list.map(() => [0, 0]); for (let i = 0; i < n; i++) if (add[i]) for (const j of side(i)) if (j >= 0 && !add[j]) { const t = T[Z.at[i] - 1]; if (skin(j)) t[0]++; else if (stuff(j)) t[1]++; }
  for (let i = 0; i < n; i++) if (q[i] > .5 && stuff(i) && (skin(i) || T[Z.at[i] - 1][0] > T[Z.at[i] - 1][1])) on[i] = 1;
  // 2. lo stesso scuro, chiuso dentro il tatuaggio
  const S = [], ink = []; for (let i = 0; i < n; i++) if (on[i]) ink.push(i); else if (skin(i) && q[i] < .1) S.push(L[i]); if (ink.length < n * .002) return o; const mid = (v, t) => v.sort((x, y) => x - y)[v.length * t | 0], bare = S.length > 50 ? mid(S, .5) : 75, dark = ink.filter(i => L[i] < bare - 18); if (dark.length < 20) return done();
  const l = mid(dark.map(i => L[i]), .5), ca = mid(dark.map(i => A[i]), .5), cb = mid(dark.map(i => B[i]), .5);
  for (let t = 0; t < 2; t++) { const c = new Uint8Array(n); for (let i = 0; i < n; i++) if (!on[i] && stuff(i) && L[i] < Math.min(l + 8, bare - 15) && Math.hypot(A[i] - ca, B[i] - cb) < 12) c[i] = 1; const { at, list } = G.zones(one, c, a, b), E = list.map(() => [0, 0]);
    for (let i = 0; i < n; i++) if (c[i]) for (const j of side(i)) if (j < 0 || !c[j]) { const e = E[at[i] - 1]; e[1]++; if (j >= 0 && on[j]) e[0]++; } let more = 0; for (let i = 0; i < n; i++) if (c[i]) { const z = at[i] - 1; if (E[z][0] > .55 * E[z][1] && list[z].area < ink.length) { on[i] = 1; q[i] = Math.max(q[i], .9); more++; } } if (!more) break; }
  return done();
  function done() { for (let i = 0; i < n; i++) if (on[i]) { f.d[3 * n + i] = Math.max(f.d[3 * n + i], f.d[n + i] + 3); f.d[4 * n + i] = Math.max(f.d[4 * n + i], Math.log(q[i] / Math.max(1e-6, 1 - q[i]))); } return o; }
}

export function skinMaps(o, w, h) {
  const { d, w: a, h: b } = o.fin, p = soft(d, 4, a * b), s = soft(o.seg.d, 16, o.seg.w * o.seg.h), up = c => G.bilinear(map(p, c, a, b), a, b, w, h);
  return { bg: up(0), hair: up(2), skin: up(3), cloth: up(1), face: G.bilinear(map(s, 3, o.seg.w, o.seg.h), o.seg.w, o.seg.h, w, h), ink: d.length >= 5 * a * b ? G.bilinear(Float32Array.from(map(d, 4, a, b), v => 1 / (1 + Math.exp(-v))), a, b, w, h) : null };
}

/** Quello che serve per rifare zone, volume e scala senza ripassare la rete: poco piu' di mezzo MB, si salva nel progetto. */
export const pack = o => ({ seg: { ...o.seg, d: Uint8Array.from(soft(o.seg.d, 16, o.seg.w * o.seg.h), v => Math.round(v * 255)) }, geo: o.geo, tok: o.tok, ...(o.pose ? { pose: o.pose } : {}), ...(o.back ? { back: o.back } : {}), ...(o.side ? { side: { ...o.side, d: Int8Array.from(o.side.d, v => Math.max(-127, Math.min(127, Math.round(v * 16)))) } } : {}), ...(o.fin && o.fin.d.length >= 5 * o.fin.w * o.fin.h ? { ink: { w: o.fin.w, h: o.fin.h, d: Uint8Array.from(map(o.fin.d, 4, o.fin.w, o.fin.h), v => Math.round(255 / (1 + Math.exp(-v)))) } } : {}) });
const probs = seg => seg.d instanceof Uint8Array ? Float32Array.from(seg.d, v => v / 255) : soft(seg.d, 16, seg.w * seg.h);
export const headMap = (o, w, h) => G.bilinear(map(probs(o.seg), 3, o.seg.w, o.seg.h), o.seg.w, o.seg.h, w, h);

/** Quanto la rete e' sicura che una cella sia sfondo. */
export const backMap = (o, w, h) => G.bilinear(map(probs(o.seg), 0, o.seg.w, o.seg.h), o.seg.w, o.seg.h, w, h);

const TRUNK = new Set(['schiena', 'petto', 'addome', 'fianco', 'spalla'].map(k => ORDER.indexOf(G.KINDS.indexOf(k)))), LEG = new Set(['coscia', 'polpaccio', 'piede'].map(k => ORDER.indexOf(G.KINDS.indexOf(k)))), BELLY = ORDER.indexOf(G.KINDS.indexOf('addome')), SHIN = new Set(['polpaccio', 'piede'].map(k => ORDER.indexOf(G.KINDS.indexOf(k)))), FOOT = ORDER.indexOf(G.KINDS.indexOf('piede'));
/** Per ogni pezzo di gamba, quota del contorno che continua liscia nel busto. H: rilievo sulla griglia; kind in ordine della rete. */
export function wrapped(kind, mask, H, w, h, D = 3) {
  const { at, list } = G.zones(kind, mask, w, h), S = Math.sqrt(w * h) / (2 * D + 1), out = new Map(), c = (t, m) => Math.min(m - 1, Math.max(0, t)); for (const z of list) if (LEG.has(z.k)) out.set(z.id, { id: z.id, k: z.k, at, per: 0, on: 0, near: new Set(), by: new Map() });
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x, e = out.get(at[i]); if (!e) continue; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Y = y + dy, inn = X >= 0 && Y >= 0 && X < w && Y < h, j = Y * w + X; if (inn && at[j] === at[i]) continue; e.per++; if (!inn || !at[j] || !TRUNK.has(kind[j])) continue;
    e.near.add(at[j]); e.by.set(kind[j], (e.by.get(kind[j]) || 0) + 1); if (Math.abs(H[c(y - dy * D, h) * w + c(x - dx * D, w)] - H[c(Y + dy * D, h) * w + c(X + dx * D, w)]) * S < 1) { e.on++; } } }
  return [...out.values()].map(e => ({ ...e, big: [...e.near].some(id => TRUNK.has(list[id - 1].k) && list[id - 1].area > list[e.id - 1].area), quota: e.on / Math.max(1, e.per) }));
}

/** Quanto e' netto il segno (piega, ombra, contorno) in ogni cella: 0-255, confrontato con la grana della pelle di quella foto. lab: colori w x h; gm: pelle sulla griglia gw x gh. */
export function creases(lab, w, h, gm, gw, gh) {
  const r = Math.max(1, Math.round(Math.max(w, h) / 700)), [L, A, B] = [lab.L, lab.A, lab.B].map(v => G.blur(v, w, h, r, 2)), s = 2 * r, top = new Float32Array(gw * gh), at = (v, x, y) => v[Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let e = 0; for (const [v, k] of [[L, 1], [A, 1.5], [B, 1]]) e += k * k * ((at(v, x + s, y) - at(v, x - s, y)) ** 2 + (at(v, x, y + s) - at(v, x, y - s)) ** 2); const j = Math.min(gh - 1, y * gh / h | 0) * gw + Math.min(gw - 1, x * gw / w | 0); if (e > top[j]) top[j] = e; }
  const V = []; for (let i = 0; i < top.length; i++) { top[i] = Math.sqrt(top[i]); if (gm[i]) V.push(top[i]); } V.sort((a, b) => a - b); const mid = Math.max(.8, V[V.length >> 1] || 1); return { w: gw, h: gh, d: Uint8Array.from(top, v => Math.min(255, 32 * v / mid)) }; // 32 = la grana normale
}
/** Braccio o busto: dove la rete e' incerta decide la foto. Dai punti sicuri le due famiglie si allargano sulla pelle liscia e si fermano alle pieghe. Cambia Q (probabilita' per zona) senza toccare i rapporti dentro ogni famiglia. */
const HAND = ORDER.indexOf(G.KINDS.indexOf('mano')), SIDE = ORDER.indexOf(G.KINDS.indexOf('fianco')), ARMS = ['braccio', 'avambraccio'].map(k => ORDER.indexOf(G.KINDS.indexOf(k))), BODY = ['schiena', 'petto', 'addome', 'fianco'].map(k => ORDER.indexOf(G.KINDS.indexOf(k)));
function follow(Q, edge, mask, w, h, pull = 12) {
  const n = w * h, E = edge.w === w && edge.h === h ? edge.d : G.bilinear(Float32Array.from(edge.d), edge.w, edge.h, w, h), on = new Uint8Array(n), p = new Float32Array(n), c = new Float32Array(n), ease = new Float32Array(n);
  for (let i = 0; i < n; i++) { if (!mask[i]) continue; let a = 0, b = 0, t = 1e-6; for (let k = 0; k < 13; k++) t += Q[k][i]; for (const k of ARMS) a += Q[k][i]; for (const k of BODY) b += Q[k][i]; if ((a + b) / t < .3 || Q[HAND][i] / t > .25) continue; // una mano appoggiata sul busto resta mano
    on[i] = 1; p[i] = a / (a + b); c[i] = .004 + Math.abs(2 * p[i] - 1) ** 6; const e = E[i] / 32; ease[i] = Math.exp(-Math.max(0, e - 1) * .9); }
  // le celle da rifare a ogni giro, divise a scacchiera, con vicini e legami gia' pronti (0: nessun vicino)
  const u = Float32Array.from(p), sets = [0, 1].map(o => { const L = []; for (let i = 0; i < n; i++) if (on[i] && ((i % w + (i / w | 0)) & 1) === o) L.push(i); const N = new Int32Array(L.length * 4), K = new Float64Array(L.length * 4), B = new Float64Array(L.length); L.forEach((i, q) => { const x = i % w; B[q] = c[i] * p[i]; [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i < n - w ? i + w : -1].forEach((j, k) => { if (j >= 0 && on[j]) { N[q * 4 + k] = j; K[q * 4 + k] = pull * Math.min(ease[i], ease[j]); } else N[q * 4 + k] = -1; }); }); return { L: Int32Array.from(L), N, K, B }; });
  for (let t = 0; t < 160; t++) for (const { L, N, K, B } of sets) for (let q = 0, m = 0; q < L.length; q++, m += 4) { const i = L[q]; let s = B[q], k = c[i]; for (let e = m; e < m + 4; e++) { const j = N[e]; if (j >= 0) { const g = K[e]; s += g * u[j]; k += g; } } u[i] += 1.7 * (s / k - u[i]); }
  for (let i = 0; i < n; i++) if (on[i]) { const v = Math.min(1, Math.max(0, u[i])), a = v / Math.max(p[i], .02), b = (1 - v) / Math.max(1 - p[i], .02); for (const k of ARMS) Q[k][i] *= a; for (const k of BODY) Q[k][i] *= b; }
}
const FAMS = { braccio: ['braccio', 'avambraccio', 'mano'], gamba: ['coscia', 'polpaccio', 'piede'] }, CF = Object.fromEntries(Object.entries(FAMS).map(([k, v]) => [k, v.map(q => ORDER.indexOf(G.KINDS.indexOf(q)))]));
/** Oltre questa quota di pelle contesa fra braccio e gamba conviene avvisare che i nomi vanno controllati: su 272 foto vere prende 11 errori su 12 e disturba una volta su cento nelle foto normali. */
export const ASK = .12;
/** Davanti o di spalle: lo dice a parte la rete, una persona alla volta (o.back, un conto semplice sugli strati profondi, + = di spalle; tre decimi della vecchia risposta di o.tok). La schiena vista di fronte passa a petto e addome, e viceversa, anche quando la rete e' poco sicura: meglio un verso solo che un busto a pezze. Se la vecchia risposta e' sicura (oltre FACE), per smentirla serve piu' di SHY. Ritorna true se sono incerte tutte e due per la persona principale e si vede soprattutto il busto (conviene avvisare). Senza o.back, nelle letture vecchie, si decide solo oltre FACE. face: 'davanti' o 'dietro', la risposta data nei progetti salvati prima, vale solo per chi e' incerto. Cambia P. */
const FACE = 3.5, SHY = 1, [BACK, CHEST] = ['schiena', 'petto'].map(k => ORDER.indexOf(G.KINDS.indexOf(k)));
function facing(o, P, mask, w, h, face) {
  const n = w * h, old = G.bilinear(map(o.tok.d, 2, o.tok.w, o.tok.h), o.tok.w, o.tok.h, w, h), K = o.back && G.bilinear(Float32Array.from(o.back.d), o.back.w, o.back.h, w, h), least = K ? 0 : FACE, { at, list } = G.zones(new Uint8Array(n), mask, w, h), S = new Float32Array(list.length + 1), N = new Float32Array(list.length + 1), T = new Float32Array(list.length + 1), C = new Float32Array(list.length + 1), B = new Float32Array(list.length + 1);
  for (let i = 0; i < n; i++) if (mask[i]) { const t = P[BACK][i] + P[CHEST][i] + P[BELLY][i]; S[at[i]] += old[i] * t; if (K) N[at[i]] += K[i] * t; T[at[i]] += t; C[at[i]] += P[CHEST][i]; B[at[i]] += P[BELLY][i]; }
  let top = 0, all = 0; for (let i = 0; i < n; i++) all += mask[i]; T.forEach((v, i) => { if (v > T[top]) top = i; });
  const shy = S.map(() => 1), f = S.map((s, i) => { if (T[i] <= 20) return 0; const v = s / T[i], was = Math.abs(v) > FACE, x = K ? .3 * v - N[i] / T[i] : v; shy[i] = +!(was || K && Math.abs(x) > SHY); return was && Math.abs(x) <= SHY ? v : x; });
  const unsure = T[top] > Math.max(20, .2 * all) && !!shy[top]; if (face) f.forEach((v, i) => { if (T[i] > 20 && shy[i]) f[i] = face === 'davanti' ? 2 * FACE : -2 * FACE; }); if (!f.some(v => Math.abs(v) > least)) return unsure;
  const r = Math.max(2, Math.round(Math.max(w, h) / 12)), [c, b] = [CHEST, BELLY].map(k => G.blur(P[k].map((v, i) => mask[i] ? v : 0), w, h, r, 2)); // dove la rete vedeva solo schiena decidono i dintorni, poi tutta la persona
  for (let i = 0; i < n; i++) { if (!mask[i]) continue; const v = f[at[i]];
    if (v > least) { const z = .03 / (C[at[i]] + B[at[i]] + 1e-6), x = P[CHEST][i] + .05 * c[i] + z * C[at[i]] + 1e-6, y = P[BELLY][i] + .05 * b[i] + z * B[at[i]] + 1e-6, q = x / (x + y); P[CHEST][i] += P[BACK][i] * q; P[BELLY][i] += P[BACK][i] * (1 - q); P[BACK][i] = 0; }
    else if (v < -least) { P[BACK][i] += P[CHEST][i] + P[BELLY][i]; P[CHEST][i] = P[BELLY][i] = 0; } }
  return unsure;
}
/** Fianco: dentro il busto lo decide un pezzo della rete fatto apposta (o.side, addestrato su foto vere segnate a mano), perche' le zone colorano petto, pancia e schiena fino al contorno. Si chiama per ultimo e non esce dal busto: braccia, spalle, gambe e collo restano come sono. Cambia kind. */
const FLANK = -.75;
function flanks(kind, side, mask, w, h) {
  const n = w * h, k = side.d instanceof Int8Array ? 1 / 16 : 1, F = G.bilinear(Float32Array.from(side.d, v => v * k), side.w, side.h, w, h), on = new Uint8Array(n); let size = 0;
  for (let i = 0; i < n; i++) if (mask[i]) { size++; if (BODY.includes(kind[i])) on[i] = 1; }
  // un fianco arriva al contorno del busto (sfondo, vestito, braccio): una macchia nel mezzo, di solito dentro un tatuaggio visto da vicino, non lo e'
  const add = F.map((v, i) => on[i] && kind[i] !== SIDE && v > FLANK ? 1 : 0), { at, list } = G.zones(new Uint8Array(n), add, w, h), rim = new Float64Array(list.length + 1), out = new Float64Array(list.length + 1);
  for (let i = 0; i < n; i++) if (at[i]) { const x = i % w; let e = 0, o = 0; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i < n - w ? i + w : -1]) if (j < 0) e = 1; else if (at[j] !== at[i]) { e = 1; if (!on[j] || kind[j] === SIDE) o = 1; } rim[at[i]] += e; out[at[i]] += o; }
  for (let i = 0; i < n; i++) if (at[i] && out[at[i]] > .15 * rim[at[i]]) kind[i] = SIDE;
  const o = G.sweep(kind, on, w, h, .004 * size / Math.max(1, on.reduce((a, v) => a + v, 0))); for (let i = 0; i < n; i++) if (on[i]) kind[i] = o[i]; // niente briciole
}
/** Zone sulla griglia: { kind, sure, left, doubt, turn } con turn = non si capisce se e' davanti o dietro, left > .5 = lato sinistro della persona e doubt = quota contesa fra braccio e gamba. fam: 'braccio' o 'gamba' se si sa gia' quale dei due e'. */
export function kindsOf(o, mask, w, h, fam = null, face = null) {
  const { w: a, h: b } = o.seg, s = probs(o.seg), hush = fam === 'braccio' ? CF.gamba : fam === 'gamba' ? CF.braccio : [], mate = hush === CF.gamba ? CF.braccio : CF.gamba, P = ORDER.map((_, c) => G.bilinear(map(s, c + 3, a, b), a, b, w, h)), n = w * h, kind = new Uint8Array(n), r = Math.max(1, Math.round(Math.max(w, h) / 130)); let all = 0, good = 0;
  let doubt = 0; { let both = 0, one = 0; for (let i = 0; i < n; i++) if (mask[i]) { const [x, y] = [CF.braccio, CF.gamba].map(l => l.reduce((t, c) => t + P[c][i], 0)); both += Math.min(x, y); one += x + y; } doubt = one > .15 * mask.reduce((t, v) => t + v, 0) ? both / one : 0; }
  hush.forEach((c, j) => { const A = P[c], B = P[mate[j]]; for (let i = 0; i < n; i++) { B[i] += A[i]; A[i] = 0; } }); // la probabilita' passa alla parte corrispondente: coscia e braccio, polpaccio e avambraccio, piede e mano
  const turn = facing(o, P, mask, w, h, face);
  // solo fra celle di pelle: lo sfondo non deve pesare sul bordo
  const den = G.blur(mask, w, h, r, 2), Q = P.map(p => { const f = G.blur(p.map((v, i) => mask[i] ? v + 1e-4 : 0), w, h, r, 2); return f; });
  const g = o.geo && o.geo.w * o.geo.h, H = g && G.bilinear(o.geo.d.subarray(3 * g, 4 * g), o.geo.w, o.geo.h, w, h), F = o.pose && frameOf(o.pose, w, h, mask); if (F) skeleton(Q, F, mask, H, w, h); // braccia davanti al corpo e gomito: li decide lo scheletro, dove e' sicuro
  if (o.edge) follow(Q, o.edge, mask, w, h);
  if (!o.side) for (let i = 0; i < n; i++) if (mask[i]) { const a = Q[BACK][i], b = Q[CHEST][i] + Q[BELLY][i], m = Math.min(a, b); if (m < .25 * (a + b)) continue; Q[SIDE][i] += 2 * m; Q[BACK][i] -= m; Q[CHEST][i] *= 1 - m / b; Q[BELLY][i] *= 1 - m / b; } // davanti e dietro si contendono lo stesso punto: si sta guardando il fianco
  for (let i = 0; i < n; i++) { let k = 0, t = 0; for (let c = 0; c < 13; c++) { const v = Q[c][i]; t += v; if (v > Q[k][i]) k = c; } kind[i] = k; if (mask[i]) { all++; good += Q[k][i] / Math.max(t, 1e-6); } }
  // pezzetti isolati: passano alla zona che li circonda, scelta con le probabilita' di tutto il pezzo
  for (let t = 0; t < 60; t++) { const { at, list } = G.zones(kind, mask, w, h); let moved = 0; const big = {}; for (const z of list) big[z.k] = Math.max(big[z.k] || 0, z.area);
    for (const z of list.sort((x, y) => x.area - y.area)) { if (!z.near.size || z.area > .012 * all || (z.area > .003 * all && z.area === big[z.k] && open(z, at) && conf(z, at) > .8)) continue; let best = 0, k = z.k; const by = {}; for (const [q, l] of z.near) { const Z = list.find(v => v.id === q); if (Z.area > z.area) by[Z.k] = (by[Z.k] || 0) + l; } for (const q in by) if (by[q] > best) { best = by[q]; k = +q; } if (k !== z.k) { for (let i = 0; i < n; i++) if (at[i] === z.id) kind[i] = k; moved++; break; } }
    if (!moved) break; }
  function open(z, at) { for (let i = 0; i < n; i++) if (at[i] === z.id) { const x = i % w; if (!x || x === w - 1 || i < w || i >= n - w || !mask[i - 1] || !mask[i + 1] || !mask[i - w] || !mask[i + w]) return true; } return false; } // arriva al profilo: una mano vera, non una macchia in mezzo
  function conf(z, at) { let s = 0, m = 0; for (let i = 0; i < n; i++) if (at[i] === z.id) { m++; s += Q[z.k][i] / Math.max(den[i], 1e-3); } return s / m; }
  // una gamba si stacca dal busto o ne esce: se la pelle del busto la avvolge senza salti di profondita' (o un polpaccio continua liscio nella schiena), e' busto. Per braccia e mani non vale: appoggiate al corpo sono lisce lo stesso
  for (let t = 0; H && t < 20; t++) { const e = wrapped(kind, mask, H, w, h).filter(e => SHIN.has(e.k) && e.quota > .1 && e.big ? true : e.quota > .36 && !(e.k === FOOT && conf(e, e.at) > .8)).sort((x, y) => y.quota - x.quota)[0]; if (!e) break;
    const s = [...e.by.keys()].map(k => { let v = 0; for (let i = 0; i < n; i++) if (e.at[i] === e.id) v += Q[k][i]; return [v + 1e-3 * e.by.get(k), k]; }).sort((x, y) => y[0] - x[0])[0][1]; for (let i = 0; i < n; i++) if (e.at[i] === e.id) kind[i] = s; }
  if (fam !== 'gamba') openArms(); // un braccio aperto preso per busto: striscia molto piu' sottile del busto e lunga, attaccata da un capo solo, dove la rete stessa vede anche un arto
  if (o.side) flanks(kind, o.side, mask, w, h);
  function openArms() {
    const th = G.thickness(mask, w, h), thin = new Uint8Array(n); let R = 0; for (let i = 0; i < n; i++) if (mask[i] && TRUNK.has(kind[i]) && th[i] > R) R = th[i]; for (let i = 0; i < n; i++) if (mask[i] && TRUNK.has(kind[i]) && th[i] < .42 * R) thin[i] = 1;
    const { at, list } = G.zones(new Uint8Array(n), thin, w, h); for (const z of list) { if (z.area < .015 * all) continue; let t = 0, limb = 0, join = 0;
      for (let i = 0; i < n; i++) if (at[i] === z.id) { t += th[i]; for (const c of [...CF.braccio, ...CF.gamba]) limb += Q[c][i] / Math.max(den[i], 1e-3); const x = i % w; for (const j of [x ? i - 1 : i, x < w - 1 ? i + 1 : i, i >= w ? i - w : i, i < n - w ? i + w : i]) if (mask[j] && TRUNK.has(kind[j]) && !thin[j]) join++; }
      t /= z.area; if (z.area / (2 * t) < 4 * t || limb / z.area < .25 || join > 3.2 * t) continue;
      const sum = c => { let v = 0; for (let i = 0; i < n; i++) if (at[i] === z.id) v += Q[c][i]; return v; }, k = sum(CF.braccio[1]) > sum(CF.braccio[0]) ? CF.braccio[1] : CF.braccio[0]; for (let i = 0; i < n; i++) if (at[i] === z.id) kind[i] = k; }
  }
  const left = G.bilinear(map(o.tok.d, 1, o.tok.w, o.tok.h), o.tok.w, o.tok.h, w, h).map(v => 1 / (1 + Math.exp(-v)));
  return { kind: kind.map(k => ORDER[k]), sure: good / Math.max(all, 1), left, doubt, turn };
}

const TIPS = new Set(['mano', 'piede'].map(k => G.KINDS.indexOf(k)));
/** Mani e piedi piccoli nella foto, da rileggere ingranditi: [{ x, y, w, h, on }], riquadro in frazioni della foto e celle della zona. Su corpi 3D il secondo sguardo toglie circa un quinto dell'errore di curvatura. */
export function closeups(kind, mask, w, h, most = 3) {
  const { at, list } = G.zones(kind, mask, w, h); return list.filter(z => TIPS.has(z.k) && z.area > .0015 * w * h).sort((a, b) => b.area - a.area).map(z => {
    let l = w, r = 0, t = h, b = 0; const on = new Uint8Array(w * h); for (let i = 0; i < on.length; i++) if (at[i] === z.id) { on[i] = 1; const x = i % w, y = i / w | 0; if (x < l) l = x; if (x > r) r = x; if (y < t) t = y; if (y > b) b = y; }
    const s = Math.max(r - l, b - t, .05 * w) * .9, cx = (l + r + 1) / 2, cy = (t + b + 1) / 2, x0 = Math.max(0, cx - s), x1 = Math.min(w, cx + s), y0 = Math.max(0, cy - s), y1 = Math.min(h, cy + s); return { x: x0 / w, y: y0 / h, w: (x1 - x0) / w, h: (y1 - y0) / h, on };
  }).filter(q => q.w * q.h < .5 && q.w / q.h < 4 && q.h / q.w < 4).slice(0, most); // se riempie gia' la foto non c'e' nulla da ingrandire
}
/** Innesta le normali lette nel riquadro q al posto di quelle della foto intera, sfumando sul bordo della zona. Ritorna la nuova mappa geo. */
export function graft(geo, near, q, w, h) {
  const { w: a, h: b } = geo, n = a * b, d = Float32Array.from(geo.d), m = G.blur(q.on, w, h, Math.max(1, Math.round(w / 130)), 2), on = G.bilinear(m, w, h, a, b), N = near.w * near.h;
  for (let i = 0; i < n; i++) { if (on[i] < .02) continue; const u = ((i % a + .5) / a - q.x) / q.w, v = (((i / a | 0) + .5) / b - q.y) / q.h; if (u < 0 || v < 0 || u > 1 || v > 1) continue;
    const x = Math.min(near.w - 1, Math.max(0, u * near.w - .5)), y = Math.min(near.h - 1, Math.max(0, v * near.h - .5)), x0 = x | 0, y0 = y | 0, x1 = Math.min(near.w - 1, x0 + 1), y1 = Math.min(near.h - 1, y0 + 1), f = x - x0, g = y - y0, get = (p, k) => { const V = (X, Y) => p[k + Y * near.w + X]; return (V(x0, y0) * (1 - f) + V(x1, y0) * f) * (1 - g) + (V(x0, y1) * (1 - f) + V(x1, y1) * f) * g; };
    const A = [0, 1, 2].map(c => geo.d[c * n + i]), B = [0, 1, 2].map(c => get(near.d, c * N)), la = Math.hypot(...A) || 1, lb = Math.hypot(...B) || 1, t = Math.min(1, on[i]); for (let c = 0; c < 3; c++) d[c * n + i] = A[c] / la * (1 - t) + B[c] / lb * t; }
  return { ...geo, d };
}

/** Pezzi di pelle piccoli nella foto (persona lontana), da rileggere ingranditi per trovare i tatuaggi piccoli: [{ x, y, w, h }] in frazioni della foto. */
export function pieces(mask, w, h, most = 4) {
  const { at, list } = G.zones(new Uint8Array(w * h), mask, w, h), box = new Map(list.map(z => [z.id, [w, h, 0, 0]])); for (let i = 0; i < at.length; i++) { const b = box.get(at[i]); if (!b) continue; const x = i % w, y = i / w | 0; if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (x >= b[2]) b[2] = x + 1; if (y >= b[3]) b[3] = y + 1; }
  return list.filter(z => z.area > .0008 * w * h).sort((a, b) => b.area - a.area).map(z => {
    const [l, t, r, b] = box.get(z.id), a = (r - l) * 1.35, c = (b - t) * 1.35, W = Math.max(a, c * .6) / 2, H = Math.max(c, a * .6) / 2, cx = (l + r) / 2, cy = (t + b) / 2, x0 = Math.max(0, cx - W), x1 = Math.min(w, cx + W), y0 = Math.max(0, cy - H), y1 = Math.min(h, cy + H); return { x: x0 / w, y: y0 / h, w: (x1 - x0) / w, h: (y1 - y0) / h };
  }).filter(q => q.w * q.h < .45 && Math.min(q.w * w, q.h * h) > 8).slice(0, most);
}
/** Aggiunge alla mappa dell'inchiostro quello visto da vicino nel riquadro q (o: uscite della rete sul ritaglio). Ritorna la nuova mappa. */
export function graftInk(ink, o, q) {
  const { w, h } = ink, { d, w: a, h: b } = o.fin, n = a * b, S = new Float32Array(w * h), N = new Uint32Array(w * h), out = Uint8Array.from(ink.d);
  const fw = Math.max(1, Math.ceil(q.w * w / a * 2)), fh = Math.max(1, Math.ceil(q.h * h / b * 2)); // se il ritaglio ha meno punti della mappa ogni punto ne copre piu' d'uno
  for (let j = 0; j < b * fh; j++) for (let i = 0; i < a * fw; i++) { const k = (j / fh | 0) * a + (i / fw | 0), x = Math.min(w - 1, (q.x + q.w * (i + .5) / (a * fw)) * w | 0), y = Math.min(h - 1, (q.y + q.h * (j + .5) / (b * fh)) * h | 0), t = y * w + x; N[t]++; if (d[3 * n + k] >= d[k] && d[3 * n + k] >= d[n + k] && d[3 * n + k] >= d[2 * n + k]) S[t] += 1 / (1 + Math.exp(-d[4 * n + k])); }
  for (let i = 0; i < out.length; i++) if (N[i]) out[i] = Math.max(out[i], Math.round(255 * S[i] / N[i])); return { ...ink, d: out };
}

/**
 * Dove riguardare da vicino: la rete legge una foto rimpicciolita, e su una persona a figura intera mani sul petto, avambracci, spalle e collo si perdono.
 * Prima il riquadro di tutta la pelle, poi, se e' lungo, due o tre finestre sovrapposte. [{ x, y, w, h }] in frazioni della foto; W, H: misure della foto.
 */
export function looks(o, W, H) {
  const { w, h, d } = o.fin, p = soft(d, 4, w * h).subarray(3 * w * h, 4 * w * h), X = [], Y = []; for (let i = 0; i < w * h; i++) if (p[i] > .5) { X.push(i % w); Y.push(i / w | 0); } if (X.length < .0015 * w * h) return [];
  const at = (v, t) => v[Math.round((v.length - 1) * t)], num = (a, b) => a - b; X.sort(num); Y.sort(num); let l = at(X, .003) / w * W, r = (at(X, .997) + 1) / w * W, t = at(Y, .003) / h * H, b = (at(Y, .997) + 1) / h * H; const m = .06 * Math.max(r - l, b - t);
  l = Math.max(0, l - m); r = Math.min(W, r + m); t = Math.max(0, t - m); b = Math.min(H, b + m); const a = r - l, c = b - t, out = [], add = (x, y, u, v) => { if (Math.min(u, v) > 40) out.push({ x: x / W, y: y / H, w: u / W, h: v / H }); };
  if (a * c < .8 * W * H) add(l, t, a, c); const lo = Math.min(a, c), L = Math.max(a, c); if (a * c > .45 * W * H || L < 1.35 * lo) return out; // le finestre servono solo alle persone lontane: da vicino tolgono contesto e basta
  const q = Math.max(1.1 * lo, L / 2.2), n = Math.min(3, Math.max(2, Math.ceil((L - .2 * q) / (.8 * q)))); for (let i = 0; i < n; i++) { const e = (L - q) * i / (n - 1); if (c >= a) add(l, t + e, a, q); else add(l + e, t, q, c); } return out;
}
/** Un altro sguardo sul busto di chi e' piccolo nella foto (piu' persone, figura intera): spalle, collo e schiena da vicino si distinguono molto meglio. seen: i riquadri gia' scelti da looks. Stesso formato di looks. */
export function busts(o, W, H, seen = [], most = 2) {
  const { w, h } = o.seg, n = w * h, P = soft(o.seg.d, 16, n), on = new Uint8Array(n); for (let i = 0; i < n; i++) { let t = 0; for (const c of [7, 8, 9, 13, 14, 15]) t += P[c * n + i]; on[i] = +(t > .5); }
  const near = G.blur(Float32Array.from(on), w, h, Math.max(1, Math.round(Math.max(w, h) / 90)), 2).map(v => +(v > .12)), { at, list } = G.zones(new Uint8Array(n), Uint8Array.from(near), w, h), box = new Map(list.map(z => [z.id, [w, h, 0, 0, 0]])); // le spalline e il costume non spezzano il busto
  for (let i = 0; i < n; i++) if (on[i]) { const b = box.get(at[i]); if (!b) continue; const x = i % w, y = i / w | 0; b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x + 1); b[3] = Math.max(b[3], y + 1); b[4]++; }
  return [...box.values()].filter(b => b[4] > .004 * n).sort((a, b) => b[4] - a[4]).slice(0, most).map(([l, t, r, b]) => {
    const u = (r - l) / w * W, v = (b - t) / h * H, d = Math.max(u, v), cx = (l + r) / 2 / w * W, cy = (t + b) / 2 / h * H, X = Math.max(.7 * u, .55 * d), x0 = Math.max(0, cx - X), x1 = Math.min(W, cx + X), y0 = Math.max(0, cy - Math.max(.8 * v, .55 * d)), y1 = Math.min(H, cy + Math.max(.8 * v, .55 * d)); return { x: x0 / W, y: y0 / H, w: (x1 - x0) / W, h: (y1 - y0) / H };
  }).filter(q => Math.min(q.w * W, q.h * H) > 40 && q.w * q.h < .5 * Math.min(1, ...seen.filter(s => s.x <= q.x + .02 && s.y <= q.y + .02 && s.x + s.w >= q.x + q.w - .02 && s.y + s.h >= q.y + q.h - .02).map(s => s.w * s.h)));
}
/** Unisce alle zone della foto intera quelle lette nei riquadri: near = [{ q, seg }], keep = quanto contano i riquadri. Verso i bordi di un riquadro, dove manca il contesto, conta di meno. Ritorna la nuova mappa. */
export function graftSeg(seg, near, keep = .6) {
  const { w, h } = seg, n = w * h, P = soft(seg.d, 16, n), A = new Float32Array(n), C = new Float32Array(16 * n);
  for (const { q, seg: s } of near) { const N = s.w * s.h, S = soft(s.d, 16, N), x1 = Math.min(w, Math.ceil((q.x + q.w) * w)), y1 = Math.min(h, Math.ceil((q.y + q.h) * h));
    for (let y = Math.max(0, Math.floor(q.y * h)); y < y1; y++) for (let x = Math.max(0, Math.floor(q.x * w)); x < x1; x++) {
      const u = ((x + .5) / w - q.x) / q.w, v = ((y + .5) / h - q.y) / q.h; if (u <= 0 || v <= 0 || u >= 1 || v >= 1) continue;
      const edge = Math.min(q.x > .005 ? u : 1, q.x + q.w < .995 ? 1 - u : 1, q.y > .005 ? v : 1, q.y + q.h < .995 ? 1 - v : 1), t = Math.min(1, edge / .12) + 1e-3, X = Math.min(s.w - 1.001, Math.max(0, u * s.w - .5)), Y = Math.min(s.h - 1.001, Math.max(0, v * s.h - .5)), a = X | 0, b = Y | 0, f = X - a, g = Y - b, i = y * w + x; A[i] += t;
      for (let c = 0; c < 16; c++) { const j = c * N + b * s.w + a; C[c * n + i] += t * ((S[j] * (1 - f) + S[j + 1] * f) * (1 - g) + (S[j + s.w] * (1 - f) + S[j + s.w + 1] * f) * g); } } }
  const d = new Float32Array(16 * n); for (let i = 0; i < n; i++) { const a = A[i] ? keep * Math.min(1, A[i]) : 0; for (let c = 0; c < 16; c++) d[c * n + i] = Math.log(Math.max(1e-6, (1 - a) * P[c * n + i] + (a ? a * C[c * n + i] / A[i] : 0))); } // di nuovo in forma grezza, come esce dalla rete
  return { w, h, d };
}
/** Celle per centimetro stimate dalla rete, media sulla pelle scelta (where: 0/1 per cella). */
export function netScale(o, where, w, h) {
  const m = G.bilinear(map(o.tok.d, 0, o.tok.w, o.tok.h), o.tok.w, o.tok.h, w, h), v = []; for (let i = 0; i < w * h; i++) if (where[i]) v.push(m[i]); if (!v.length) return 0; v.sort((a, b) => a - b); return Math.exp(v[v.length >> 1]) * Math.sqrt(w * h);
}

/**
 * Volume in celle: la rete da' l'altezza (forma generale) e le normali (curvatura locale); si cerca la superficie che rispetta
 * le normali senza allontanarsi dall'altezza. Fra parti staccate (lab diverso) non c'e' legame.
 */
export function volumeOf(o, mask, lab, w, h, keep = .001, iters = 90, deep = 3) {
  const { d, w: a, h: b } = o.geo, n = w * h, S = Math.sqrt(n), up = c => G.bilinear(map(d, c, a, b), a, b, w, h), nx = up(0), ny = up(1), nz = up(2), H0 = up(3).map(v => v * S), gx = new Float32Array(n), gy = new Float32Array(n);
  for (let i = 0; i < n; i++) { const l = Math.hypot(nx[i], ny[i], nz[i]) || 1, z = Math.max(.12, nz[i] / l); gx[i] = -nx[i] / l / z; gy[i] = -ny[i] / l / z; }
  const H = Float32Array.from(H0);
  if (deep && Math.min(w, h) > 48) { // prima a meta' risoluzione: la forma generale arriva subito, qui restano i dettagli
    const W2 = Math.round(w / 2), h2 = Math.round(h / 2), m2 = new Uint8Array(W2 * h2), l2 = new lab.constructor(W2 * h2), at = (x, y) => Math.min(h - 1, (y + .5) * h / h2 | 0) * w + Math.min(w - 1, (x + .5) * w / W2 | 0);
    for (let y = 0; y < h2; y++) for (let x = 0; x < W2; x++) { const i = at(x, y); m2[y * W2 + x] = mask[i]; l2[y * W2 + x] = lab[i]; }
    const c = volumeOf(o, m2, l2, W2, h2, keep * 4, iters, deep - 1), S2 = Math.sqrt(W2 * h2), h0 = G.bilinear(map(d, 3, a, b), a, b, W2, h2), z = c.map((v, i) => m2[i] ? v - h0[i] * S2 : 0), q = G.bilinear(z, W2, h2, w, h), k = G.bilinear(Float32Array.from(m2), W2, h2, w, h), r = S / S2;
    for (let i = 0; i < n; i++) if (mask[i] && k[i] > .05) H[i] += q[i] / k[i] * r;
  }
  const on = (i, j) => mask[i] && mask[j] && lab[i] === lab[j] && Math.abs(H0[i] - H0[j]) < .03 * S, L = new Uint8Array(n), D = new Uint8Array(n);
  for (let i = 0; i < n; i++) { if (i % w < w - 1 && on(i, i + 1)) L[i] = 1; if (i < n - w && on(i, i + w)) D[i] = 1; }
  const ax = new Float64Array(n), ay = new Float64Array(n), base = new Float64Array(n); for (let i = 0; i < n; i++) { base[i] = keep * H0[i]; if (L[i]) ax[i] = (gx[i] + gx[i + 1]) / 2; if (D[i]) ay[i] = (gy[i] + gy[i + w]) / 2; } // salti fra vicini, gli stessi a ogni giro
  const sets = [[], []]; for (let i = 0; i < n; i++) if (mask[i]) sets[(i % w + (i / w | 0)) & 1].push(i); const lists = sets.map(s => { const at = Int32Array.from(s), f = new Uint8Array(s.length); s.forEach((i, q) => { f[q] = (i % w && L[i - 1] ? 1 : 0) | (L[i] ? 2 : 0) | (i >= w && D[i - w] ? 4 : 0) | (D[i] ? 8 : 0); }); return { at, f }; });
  for (let t = 0; t < iters; t++) for (const { at, f } of lists) for (let q = 0; q < at.length; q++) { const i = at[q], b = f[q]; let s = base[i], k = keep;
    if (b & 1) { s += H[i - 1] + ax[i - 1]; k++; } if (b & 2) { s += H[i + 1] - ax[i]; k++; } if (b & 4) { s += H[i - w] + ay[i - w]; k++; } if (b & 8) { s += H[i + w] - ay[i]; k++; } H[i] += 1.5 * (s / k - H[i]); }
  return H;
}

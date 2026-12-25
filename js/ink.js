// Cover-up: quanto inchiostro c'e' gia' sulla pelle e quanto se ne vedrebbe sotto un disegno nuovo. Funzioni pure, senza interfaccia.
// Modello: pelle nuda = quella che si vede intorno (luce compresa); l'inchiostro filtra la luce, quindi due inchiostri uno sull'altro si moltiplicano.
import * as G from './geometry.js';

const LIN = Float32Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; });
const lum = (r, g, b) => .2126 * r + .7152 * g + .0722 * b;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Riempie i buchi (peso 0) partendo dai valori vicini, a piramide: vicino al bordo segue il bordo, lontano la media. */
export function fill(v, k, w, h) {
  if (w < 3 || h < 3) { let s = 0, t = 0; for (let i = 0; i < v.length; i++) { s += v[i] * k[i]; t += k[i]; } return v.map((q, i) => k[i] > 0 ? q : t ? s / t : 0); }
  const W = Math.ceil(w / 2), H = Math.ceil(h / 2), a = new Float32Array(W * H), b = new Float32Array(W * H);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x, j = (y >> 1) * W + (x >> 1); a[j] += v[i] * k[i]; b[j] += k[i]; }
  for (let i = 0; i < a.length; i++) { if (b[i] > 0) a[i] /= b[i]; b[i] = Math.min(1, b[i]); } const up = G.bilinear(fill(a, b, W, H), W, H, w, h); return v.map((q, i) => q * k[i] + up[i] * (1 - k[i]));
}
/** Minimi quadrati pesati: X righe di m termini, ritorna i coefficienti. */
function fitLine(X, y, k, m) {
  const A = Array.from({ length: m }, () => new Float64Array(m + 1)); for (let i = 0; i < y.length; i++) { if (!(k[i] > 0)) continue; for (let a = 0; a < m; a++) { const q = X[i * m + a] * k[i]; for (let b = 0; b < m; b++) A[a][b] += q * X[i * m + b]; A[a][m] += q * y[i]; } }
  let t = 0; for (let a = 0; a < m; a++) t += A[a][a]; for (let a = 0; a < m; a++) A[a][a] += t * 3e-4 + 1e-9;
  for (let a = 0; a < m; a++) { let p = a; for (let b = a + 1; b < m; b++) if (Math.abs(A[b][a]) > Math.abs(A[p][a])) p = b; [A[a], A[p]] = [A[p], A[a]]; for (let b = 0; b < m; b++) if (b !== a) { const q = A[b][a] / A[a][a]; for (let c = a; c <= m; c++) A[b][c] -= q * A[a][c]; } } return A.map((r, i) => r[m] / r[i]);
}

/**
 * Pelle com'e' senza tatuaggio. px: RGBA; mask: pelle 0/1; prob: probabilita' di inchiostro 0..1; nrm: normali [x, y, z] o null, tutte w x h.
 * Luce e tono si ricavano dalla pelle libera: prima la tendenza generale (inclinazione della superficie), poi le variazioni vicine.
 */
export function bareSkin(px, mask, prob, w, h, nrm) {
  const s = Math.max(1, Math.round(Math.max(w, h) / 300)), W = Math.ceil(w / s), H = Math.ceil(h / s), n = W * H, k = new Float32Array(n), c = [0, 1, 2].map(() => new Float32Array(n)), m = nrm ? 6 : 3, X = new Float32Array(n * m), nk = new Float32Array(n);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x, j = ((y / s) | 0) * W + ((x / s) | 0); if (nrm) for (let q = 0; q < 3; q++) X[j * m + 3 + q] += nrm[q][i]; nk[j]++; if (!mask[i] || prob[i] > .2) continue; for (let q = 0; q < 3; q++) c[q][j] += LIN[px[i * 4 + q]]; k[j]++; }
  const full = s * s; for (let j = 0; j < n; j++) { X[j * m] = 1; X[j * m + 1] = (j % W) / W - .5; X[j * m + 2] = ((j / W) | 0) / H - .5; if (nrm) for (let q = 3; q < 6; q++) X[j * m + q] /= nk[j]; if (k[j]) for (let q = 0; q < 3; q++) c[q][j] = Math.log(Math.max(1e-4, c[q][j] / k[j])); k[j] = k[j] > full * .6 ? k[j] / full : 0; }
  // lontano dal profilo e dall'inchiostro: li' il colore e' gia' misto
  const near = G.blur(k.map(v => v ? 1 : 0), W, H, 1, 1); let kk = k.map((v, i) => near[i] > .99 ? v : 0); if (kk.filter(v => v).length < 40) kk = k; if (kk.filter(v => v).length < 12) return null;
  const out = c.map(v => { let q = kk, f; for (let t = 0; t < 3; t++) { f = fitLine(X, v, q, m); const e = v.map((a, i) => { let p = 0; for (let b = 0; b < m; b++) p += f[b] * X[i * m + b]; return a - p; }), z = [...e].filter((_, i) => q[i]).map(Math.abs).sort((a, b) => a - b), lim = 2.2 * (z[z.length * .7 | 0] || .1) + .02; q = kk.map((a, i) => a && e[i] < lim && e[i] > -lim ? a : 0); } // via peli, nei, ombre dure e riflessi
    const base = new Float32Array(n), rest = new Float32Array(n); for (let i = 0; i < n; i++) { let p = 0; for (let b = 0; b < m; b++) p += f[b] * X[i * m + b]; base[i] = p; rest[i] = kk[i] ? Math.max(-.7, Math.min(.7, v[i] - p)) : 0; } const r = G.blur(fill(rest, kk.map(a => a ? 1 : 0), W, H), W, H, 1, 2); return G.bilinear(base.map((a, i) => Math.exp(a + r[i])), W, H, w, h); });
  return out;
}

export const COLORS = { nero: ['Nero e grigio', '#23252e'], blu: ['Blu', '#3f6fd8'], verde: ['Verde', '#3f9d63'], rosso: ['Rosso', '#d3423f'], giallo: ['Giallo e arancio', '#e8a93a'], viola: ['Viola', '#8c54c9'] };
const CK = Object.keys(COLORS);
/**
 * Colore del pigmento da quanta luce lascia passare per canale. Sotto pelle anche il nero rimanda un po' di luce neutra (GREY, misurata su foto vere):
 * si vede grigio, piu' freddo della pelle. Prima si toglie la pelle che traspare, poi quel grigio: resta il colore proprio dell'inchiostro.
 */
const SKIN = [.5, .28, .18], GREY = .055;
export function pigment(r, g, b) {
  const T = [r, g, b], m = r <= g && r <= b ? 0 : g <= b ? 1 : 2, d = Math.min(1, (1 - T[m]) / (1 - GREY / SKIN[m])); if (d < .2) return 0; const [R, V, B] = T.map((t, c) => Math.max(0, (t - 1 + d) / d - GREY / SKIN[c]));
  const M = Math.max(R, V, B); if (M < .17 + .1 * (1 - d)) return 0; if (R === M) return B > .5 * R && B > 1.2 * V ? 5 : V < .42 * R ? 3 : 4; if (B === M) return R > .45 * B && V < .8 * R ? 5 : 1; return B > .85 * V ? 1 : 2;
}
/** Media della luce tra i pixel vicini di solo inchiostro: il JPEG sporca il colore dei tratti sottili. */
export function smoothT(T, ink, w, h) { const r = Math.max(1, Math.round(Math.max(w, h) / 260)), k = G.blur(Float32Array.from(ink), w, h, r, 1); return T.map(t => { const b = G.blur(t.map((v, i) => v * ink[i]), w, h, r, 1); return t.map((v, i) => ink[i] ? b[i] / Math.max(1e-6, k[i]) : 1); }); }
export const LEVELS = [['Leggero', .12], ['Medio', .4], ['Scuro', .65], ['Pieno', .82]];

/** Tiene le probabilita' basse solo vicino a un punto in cui la rete e' sicura (t): ombre e nei lontani dal tatuaggio non contano. Raggio: lato lungo / k. */
export function trust(prob, w, h, t = .5, k = 70) { const near = G.blur(Float32Array.from(prob, v => v > t ? 1 : 0), w, h, Math.max(2, Math.round(Math.max(w, h) / k)), 1); return prob.map((v, i) => near[i] > 1e-4 ? v : 0); }

/**
 * Lettura dell'inchiostro. o: { px, mask, prob, w, h, nrm }. Ritorna { ref: pelle nuda (3 canali lineari), T: luce che passa (3 canali, 1 = pelle nuda), k: carico 0..1, ink: 0/1 }.
 * prob arriva dalla rete ed e' grossolana: i bordi fini li decide il colore.
 */
export function readInk({ px, mask, prob, w, h, nrm, cut = .12, hi = .45, lo = .14 }) {
  const ref = bareSkin(px, mask, prob, w, h, nrm), n = w * h; if (!ref) return null; const near = trust(prob, w, h); const T = [0, 1, 2].map(() => new Float32Array(n).fill(1)), k = new Float32Array(n), ink = new Uint8Array(n), p = G.blur(prob, w, h, Math.max(1, Math.round(w / 400)), 1);
  for (let i = 0; i < n; i++) { if (!mask[i] || p[i] < cut || !near[i]) continue; let c = [0, 1, 2].map(q => LIN[px[i * 4 + q]]); const a = 1 - lum(...c) / Math.max(1e-4, lum(ref[0][i], ref[1][i], ref[2][i])), v = Math.max(a, .8 * (1 - Math.min(...c.map((q, j) => q / Math.max(1e-4, ref[j][i]))))); if (v < hi + (.30 - hi) * smooth(.12, .4, p[i]) - (.30 - lo) * smooth(.3, .8, p[i])) continue; ink[i] = 1; k[i] = Math.min(1, Math.max(0, v)); for (let q = 0; q < 3; q++) T[q][i] = Math.min(1, Math.max(.01, c[q] / Math.max(1e-4, ref[q][i]))); }
  return { ref, T, k, ink };
}
/** Senza la rete: scuro e meno rosso della pelle intorno. Regge solo tatuaggi non troppo grandi. */
export function guessInk(px, mask, w, h) {
  const lab = G.toLab(px, w * h), on = []; for (let i = 0; i < w * h; i += 7) if (mask[i]) on.push(i); const pc = (a, q) => { const v = on.map(i => a[i]).sort((x, y) => x - y); return v[v.length * q | 0] || 0; }, L = pc(lab.L, .7), C = pc(lab.B, .6), o = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) if (mask[i]) o[i] = smooth(.25, .6, (L - lab.L[i]) / Math.max(L, 1)) * smooth(-.1, .5, 1 - lab.B[i] / Math.max(C, 1));
  // l'ombra lungo il profilo somiglia a inchiostro: restano solo le macchie che arrivano anche verso l'interno
  const r = Math.max(2, Math.round(Math.sqrt(on.length * 7) * .035)), inn = G.blur(mask, w, h, r, 1), seen = new Uint8Array(w * h); for (let s = 0; s < w * h; s++) { if (seen[s] || !(o[s] > .15)) continue; const q = [s]; let deep = 0; seen[s] = 1; for (let t = 0; t < q.length; t++) { const i = q[t], x = i % w; if (inn[i] > .97) deep++; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < w * h && !seen[j] && o[j] > .15) { seen[j] = 1; q.push(j); } } if (deep < q.length * .3) for (const i of q) o[i] = 0; } return o;
}

/** Porta la lettura sulla griglia del volume: medie per cella e area vera della pelle inclinata, in cm2. */
export function toGrid(r, w, h, gw, gh, vol, gm, perCm, rel = null) { // rel: scala locale rispetto a perCm (le parti vicine all'obiettivo sembrano piu' grandi)
  const n = gw * gh, down = a => G.resample(a, w, h, gw, gh), cov = down(Float32Array.from(r.ink)), area = new Float32Array(n), lt = r.T.map(t => down(t.map(Math.log)).map(Math.exp));
  for (let i = 0; i < n; i++) if (gm[i]) { const x = i % gw, a = x && gm[i - 1] ? i - 1 : i, b = x < gw - 1 && gm[i + 1] ? i + 1 : i, c = i >= gw && gm[i - gw] ? i - gw : i, d = i < n - gw && gm[i + gw] ? i + gw : i, gx = b > a ? (vol[b] - vol[a]) / (b - a) : 0, gy = d > c ? (vol[d] - vol[c]) / ((d - c) / gw) : 0; area[i] = Math.min(3, Math.hypot(1, gx, gy)) / (perCm * (rel ? Math.min(2, Math.max(.5, rel[i])) : 1)) ** 2; }
  return { gw, gh, cov, area, gm, T: lt, ref: r.ref.map(down), k: down(r.k), perCm };
}
/** Numeri e singoli tatuaggi. kind: zona del corpo per cella. */
export function measure(g, r, w, h, kind) {
  const { gw, gh, cov, area, gm, perCm } = g, n = gw * gh; let skin = 0, ink = 0, load = 0; const lev = LEVELS.map(() => 0), col = CK.map(() => 0), cell = new Uint8Array(n), T = smoothT(r.T, r.ink, w, h);
  for (let i = 0; i < n; i++) if (gm[i]) { skin += area[i]; ink += cov[i] * area[i]; load += g.k[i] * area[i]; cell[i] = cov[i] > .15 ? 1 : 0; }
  const sx = gw / w, sy = gh / h; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (!r.ink[i]) continue; const a = area[Math.min(gh - 1, y * sy | 0) * gw + Math.min(gw - 1, x * sx | 0)] * sx * sy; let l = 0; while (l < 3 && r.k[i] >= LEVELS[l + 1][1]) l++; lev[l] += a; col[pigment(T[0][i], T[1][i], T[2][i])] += a; }
  // tratti vicini (meno di 1 cm) sono lo stesso tatuaggio
  const R = Math.max(1, Math.round(perCm * .5)), fat = G.blur(cell, gw, gh, R, 1).map(v => v > .5 / (2 * R + 1) ** 2 ? 1 : 0), at = new Int32Array(n), list = []; for (let s = 0; s < n; s++) { if (!fat[s] || !gm[s] || at[s]) continue; const id = list.length + 1, st = [s], z = { id, ink: 0, load: 0, x0: gw, x1: 0, y0: gh, y1: 0, sx: 0, sy: 0, kinds: {}, cells: 0 }; at[s] = id;
    while (st.length) { const i = st.pop(), x = i % gw, y = (i / gw) | 0; if (cell[i]) { const a = cov[i] * area[i]; z.cells++; z.ink += a; z.load += g.k[i] * area[i]; z.sx += x * a; z.sy += y * a; z.x0 = Math.min(z.x0, x); z.x1 = Math.max(z.x1, x); z.y0 = Math.min(z.y0, y); z.y1 = Math.max(z.y1, y); z.kinds[kind[i]] = (z.kinds[kind[i]] || 0) + a; } for (const [j, ok] of [[i - 1, x], [i + 1, x < gw - 1], [i - gw, y], [i + gw, y < gh - 1]]) if (ok && fat[j] && gm[j] && !at[j]) { at[j] = id; st.push(j); } } list.push(z); }
  const big = list.filter(z => z.ink > Math.max(.3, ink * .01)).sort((a, b) => b.ink - a.ink).map(z => ({ ...z, x: z.sx / z.ink, y: z.sy / z.ink, w: (z.x1 - z.x0 + 1) / perCm, h: (z.y1 - z.y0 + 1) / perCm, load: z.load / z.ink, kinds: Object.entries(z.kinds).filter(([, a]) => a > .08 * z.ink).sort((a, b) => b[1] - a[1]).map(([k]) => +k) }));
  return { skin, ink, load: ink ? load / ink : 0, lev, col: CK.map((k, i) => ({ k, a: col[i] })).filter(q => q.a > .06 * ink).sort((a, b) => b.a - a.a), list: big, at };
}

/** Quanto dev'essere sicura la rete, nel punto migliore, perche' una macchia conti come tatuaggio (SURE) o venga proposta come dubbio (MAYBE). Misurate su foto vere e sintetiche. */
export const SURE = .93, MAYBE = .78;
/**
 * Tatuaggi gia' presenti. o: come readInk, piu' paint (correzioni per cella: 1 e' tatuaggio, -1 no); d: { gw, gh, vol, gm, perCm, rel, kind }.
 * Ritorna null, o { r, g, m, maybe }: m contiene solo i tatuaggi sicuri; maybe quelli da chiedere, che non entrano nelle misure finche' non si confermano.
 */
export function readTattoos({ px, mask, prob, w, h, nrm, paint }, { gw, gh, vol, gm, perCm, rel = null, kind }) {
  const cell = new Int32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) cell[y * w + x] = Math.min(gh - 1, y * gh / h | 0) * gw + Math.min(gw - 1, x * gw / w | 0);
  if (paint) prob = prob.map((v, i) => { const q = paint[cell[i]]; return q > 0 ? 1 : q < 0 ? 0 : v; }); const r = readInk({ px, mask, prob, w, h, nrm }); if (!r) return null;
  let g = toGrid(r, w, h, gw, gh, vol, gm, perCm, rel), m = measure(g, r, w, h, kind); let ids = 0; for (const v of m.at) if (v > ids) ids = v; const top = new Float32Array(ids + 1); for (let i = 0; i < w * h; i++) if (r.ink[i]) { const id = m.at[cell[i]]; if (prob[i] > top[id]) top[id] = prob[i]; }
  const list = m.list.map(z => ({ ...z, sure: top[z.id], cells: [...m.at.keys()].filter(i => m.at[i] === z.id && g.cov[i] > .1) })), maybe = list.filter(z => z.sure < SURE && z.sure >= MAYBE && z.ink >= .4).slice(0, 3), keep = new Set(list.filter(z => z.sure >= SURE).map(z => z.id));
  let cut = 0; for (let i = 0; i < w * h; i++) if (r.ink[i] && !keep.has(m.at[cell[i]])) { r.ink[i] = 0; r.k[i] = 0; for (const t of r.T) t[i] = 1; cut++; } if (cut) { g = toGrid(r, w, h, gw, gh, vol, gm, perCm, rel); m = measure(g, r, w, h, kind); }
  return { r, g, m, maybe };
}

const F = t => t > .008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
const labOf = (r, g, b) => { const x = F((.4124 * r + .3576 * g + .1805 * b) / .9505), y = F(lum(r, g, b)), z = F((.0193 * r + .1192 * g + .9505 * b) / 1.089); return [116 * y - 16, 500 * (x - y), 200 * (y - z)]; };
/** Quanto si nota la differenza fra due colori: sotto 5 no, sopra 16 si' (distanza Lab, su linee larghe qualche millimetro). */
const seen = (a, b) => smooth(5, 16, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]));
// La pelle sopra il pigmento rimanda comunque un po' di luce neutra: per questo nero pieno sopra un vecchio grigio sembra tutto uguale.
const VEIL = .08, shown = (a, t) => a * t + VEIL * (1 - t), pure = (a, t) => Math.min(1, Math.max(.01, (a * t - VEIL) / Math.max(.05, a - VEIL)));
/**
 * Quanto del vecchio tatuaggio si vede ancora. N: luce che passa dal disegno nuovo, 3 canali per cella, o null; laser: quota di pigmento tolta 0..1.
 * Ritorna { left: 0..1, map: visibilita' per cella, out: quota rimasta fuori dal disegno }.
 */
export function leftover(g, N, laser = 0) {
  const n = g.gw * g.gh, map = new Float32Array(n); let was = 0, now = 0, out = 0; const m = [.5, .5, .5];
  for (let i = 0; i < n; i++) { if (!(g.cov[i] > .02) || !g.gm[i]) continue; const R = g.ref.map(q => q[i]), s = .5 / Math.max(.05, lum(...R)), a = R.map((v, c) => v * s), o = a.map((v, c) => pure(v, g.T[c][i])), v0 = seen(labOf(...a), labOf(...a.map((v, c) => shown(v, o[c])))) * g.area[i]; was += v0; const t = N ? N.map(q => q[i]) : [1, 1, 1], b = a.map((v, c) => shown(v, t[c])), e = a.map((v, c) => shown(v, t[c] * o[c] ** (1 - laser))), v = seen(labOf(...b), labOf(...e)); map[i] = v; now += v * g.area[i]; if (lum(...t) > .9) out += v * g.area[i]; }
  return { left: was ? now / was : 0, map, out: was ? out / was : 0 };
}
/** Quanto schiarire prima perche' resti visibile meno di `goal`; null se non basta nemmeno il 90%. */
export function laserNeed(g, N, goal = .05) { for (let f = 0; f <= .9; f += .05) if (leftover(g, N, f).left <= goal) return Math.round(f * 100) / 100; return null; }

/** Disegno in piccolo: luce che passa per punto. px: RGBA non premoltiplicato. Il nero lascia passare il 4%. */
export function filterOf(px, w, h) { const T = [0, 1, 2].map(() => new Float32Array(w * h)); for (let i = 0; i < w * h; i++) { const a = px[i * 4 + 3] / 255; for (let c = 0; c < 3; c++) T[c][i] = 1 - a * .94 * (1 - Math.max(.04, LIN[px[i * 4 + c]])); } return { T, w, h }; }
const pick = (a, w, h, x, y) => { x = Math.max(0, Math.min(w - 1.001, x)); y = Math.max(0, Math.min(h - 1.001, y)); const X = x | 0, Y = y | 0, f = x - X, e = y - Y, i = Y * w + X; return (a[i] * (1 - f) + a[i + 1] * f) * (1 - e) + (a[i + w] * (1 - f) + a[i + w + 1] * f) * e; };
/** Aggiunge un tatuaggio nuovo a N. uv: distanze in celle dal centro del disegno (come tattooMap), per cella; l: { w, h (cm), rot, flip, opacity }. */
export function stampInk(N, f, uv, l, perCm) {
  const c = Math.cos(l.rot), s = Math.sin(l.rot), op = l.opacity ?? 1; for (let i = 0; i < N[0].length; i++) { const U = uv[i * 2] / perCm, V = uv[i * 2 + 1] / perCm; if (U !== U) continue; const x = ((c * U + s * V) * (l.flip ? -1 : 1)) / l.w + .5, y = (-s * U + c * V) / l.h + .5; if (x < 0 || y < 0 || x > 1 || y > 1) continue; for (let q = 0; q < 3; q++) N[q][i] *= 1 - op * (1 - pick(f.T[q], f.w, f.h, x * f.w - .5, y * f.h - .5)); } return N;
}
/**
 * Cerca posizione, grandezza e rotazione del disegno che nascondono meglio il vecchio. uv: mappa in celle centrata sul vecchio tatuaggio; on: celle da coprire.
 * Ritorna { dx, dy (cm), w, h, rot, left }. A parita' di copertura vince il disegno piu' piccolo.
 */
export function bestPlace(g, f, uv, ratio, flip, max = 60) {
  const P = [], pc = g.perCm; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, tot = 0; for (let i = 0; i < g.cov.length; i++) if (g.cov[i] > .1 && g.gm[i] && uv[i * 2] === uv[i * 2]) { const x = uv[i * 2] / pc, y = uv[i * 2 + 1] / pc, L = pure(.5, lum(g.T[0][i], g.T[1][i], g.T[2][i])); P.push([x, y, L, g.area[i]]); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } if (P.length < 4) return null;
  const st = Math.max(1, P.length / 1600), Q = []; for (let i = 0; i < P.length; i += st) { Q.push(P[i | 0]); tot += P[i | 0][3]; } const Y = f.T[0].map((v, i) => lum(v, f.T[1][i], f.T[2][i])), size = Math.max(x1 - x0, y1 - y0, 1);
  const cost = q => { const c = Math.cos(q.rot), s = Math.sin(q.rot); let e = 0; for (const [x, y, L, a] of Q) { const X = x - q.dx, V = y - q.dy, u = ((c * X + s * V) * (flip ? -1 : 1)) / q.w + .5, v = (-s * X + c * V) / (q.w * ratio) + .5, t = u < 0 || v < 0 || u > 1 || v > 1 ? 1 : pick(Y, f.w, f.h, u * f.w - .5, v * f.h - .5); e += smooth(5, 16, 116 * (Math.cbrt(shown(.5, t)) - Math.cbrt(shown(.5, t * L)))) * a; } q.left = e / tot; q.cost = q.left + .04 * q.w * q.w * ratio / (size * size); return q; };
  let top = []; const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, one = Math.max(1, 1 / ratio); max = Math.min(max, size * one * 1.8); // oltre, non e' piu' un cover-up: e' un altro tatuaggio
  for (const k of [.9, 1.15, 1.45, 1.8]) for (let r = 0; r < 8; r++) for (const a of [-.25, 0, .25]) for (const b of [-.25, 0, .25]) { const w = Math.min(max, size * k * one); top.push(cost({ w, rot: (r > 4 ? r - 8 : r) * Math.PI / 4, dx: cx + a * w, dy: cy + b * w * ratio })); } top.sort((a, b) => a.cost - b.cost); top = top.slice(0, 6);
  top = top.map(q => { let d = .12; while (d > .012) { let hit = null; for (const e of [{ dx: q.dx + d * q.w }, { dx: q.dx - d * q.w }, { dy: q.dy + d * q.w }, { dy: q.dy - d * q.w }, { w: Math.min(max, q.w * (1 + d)) }, { w: q.w / (1 + d) }, { rot: q.rot + d * 2 }, { rot: q.rot - d * 2 }]) { const t = cost({ ...q, ...e }); if (t.cost < (hit || q).cost - 1e-5) hit = t; } if (hit) q = hit; else d /= 1.8; } return q; }).sort((a, b) => a.cost - b.cost); return { ...top[0], h: top[0].w * ratio };
}
/** Foto con il vecchio tatuaggio schiarito della quota f. src: RGBA W x H, cambiato sul posto; ref e prob a risoluzione w x h. */
export function lighten(src, W, H, r, w, h, f) {
  const up = a => G.bilinear(a, w, h, W, H), ref = r.ref.map(up), on = up(G.blur(r.ink, w, h, 1, 1)); for (let i = 0; i < W * H; i++) { if (on[i] < .02) continue; for (let c = 0; c < 3; c++) { const v = Math.max(.004, LIN[src[i * 4 + c]]), q = v * (Math.max(v, ref[c][i]) / v) ** (f * Math.min(1, on[i] * 1.5)); src[i * 4 + c] = 255 * (q <= .0031308 ? q * 12.92 : 1.055 * q ** (1 / 2.4) - .055); } } return src;
}

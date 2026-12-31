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
 * Colore del pigmento, confrontato con la pelle di QUESTA foto in quel punto. T: luce che passa, S: pelle nuda (3 canali lineari).
 * Un nero sotto pelle va dalla stessa pelle piu' scura fino a un grigio un po' freddo: se il colore visto sta su quella strada e' nero, anche sotto una luce calda.
 * Altrimenti conta la direzione in cui se ne allontana. Nei tratti sottili i toni vicini alla pelle chiedono piu' scarto: una linea sfocata o arrossata scurisce e satura la pelle. full: dentro un'area piena.
 */
export function pigment(T, S, full = false) {
  const n = lum(T[0] * S[0], T[1] * S[1], T[2] * S[2]) / Math.max(1e-4, lum(...S)), q = labOf(T[0] * S[0], T[1] * S[1], T[2] * S[2]), A = labOf(S[0] * n, S[1] * n, S[2] * n), ex = -A[1], ey = -2.5 - A[2], t = Math.max(0, Math.min(1, ((q[1] - A[1]) * ex + (q[2] - A[2]) * ey) / (ex * ex + ey * ey + 1e-6)));
  const dx = q[1] - A[1] - t * ex, dy = q[2] - A[2] - t * ey, h = (Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360, near = Math.abs((h - Math.atan2(A[2], A[1]) * 180 / Math.PI + 540) % 360 - 180);
  if (Math.hypot(dx, dy) < (h > 150 && h < 300 ? 6 : near < 40 && !full ? 17 : 10)) return 0; return h < 48 || h >= 345 ? 3 : h < 115 ? 4 : h < 210 ? 2 : h < 292 ? 1 : 5;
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
export function readInk({ px, mask, prob, w, h, nrm, sure = null, cut = .12, hi = .45, lo = .14 }) { // sure: 1 dove l'ha segnato chi usa l'app, li' basta un'ombra d'inchiostro
  const ref = bareSkin(px, mask, prob, w, h, nrm), n = w * h; if (!ref) return null; const near = trust(prob, w, h); const T = [0, 1, 2].map(() => new Float32Array(n).fill(1)), k = new Float32Array(n), ink = new Uint8Array(n), p = G.blur(prob, w, h, Math.max(1, Math.round(w / 400)), 1);
  for (let i = 0; i < n; i++) { if (!mask[i] || p[i] < cut || !near[i]) continue; let c = [0, 1, 2].map(q => LIN[px[i * 4 + q]]); const a = 1 - lum(...c) / Math.max(1e-4, lum(ref[0][i], ref[1][i], ref[2][i])), v = Math.max(a, .8 * (1 - Math.min(...c.map((q, j) => q / Math.max(1e-4, ref[j][i]))))); if (v < (sure && sure[i] ? .05 : hi + (.30 - hi) * smooth(.12, .4, p[i]) - (.30 - lo) * smooth(.3, .8, p[i]))) continue; ink[i] = 1; k[i] = Math.min(1, Math.max(0, v)); for (let q = 0; q < 3; q++) T[q][i] = Math.min(1, Math.max(.01, c[q] / Math.max(1e-4, ref[q][i]))); }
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
  const { gw, gh, cov, area, gm, perCm } = g, n = gw * gh; let skin = 0, ink = 0, load = 0; const lev = LEVELS.map(() => 0), col = CK.map(() => 0), cell = new Uint8Array(n), T = smoothT(r.T, r.ink, w, h), px = [], full = G.blur(Float32Array.from(r.ink), w, h, Math.max(2, Math.round(Math.max(w, h) / 160)), 1);
  for (let i = 0; i < n; i++) if (gm[i]) { skin += area[i]; ink += cov[i] * area[i]; load += g.k[i] * area[i]; cell[i] = cov[i] > .15 ? 1 : 0; }
  const sx = gw / w, sy = gh / h; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (!r.ink[i]) continue; const a = area[Math.min(gh - 1, y * sy | 0) * gw + Math.min(gw - 1, x * sx | 0)] * sx * sy; let l = 0; while (l < 3 && r.k[i] >= LEVELS[l + 1][1]) l++; const c = pigment([T[0][i], T[1][i], T[2][i]], [r.ref[0][i], r.ref[1][i], r.ref[2][i]], full[i] > .95); lev[l] += a; col[c] += a; px.push([Math.min(gh - 1, y * sy | 0) * gw + Math.min(gw - 1, x * sx | 0), l, c, a]); }
  // tratti vicini (meno di 1 cm) sono lo stesso tatuaggio
  const R = Math.max(1, Math.round(perCm * .5)), fat = G.blur(cell, gw, gh, R, 1).map(v => v > .5 / (2 * R + 1) ** 2 ? 1 : 0), at = new Int32Array(n), list = []; for (let s = 0; s < n; s++) { if (!fat[s] || !gm[s] || at[s]) continue; const id = list.length + 1, st = [s], z = { id, ink: 0, load: 0, lev: LEVELS.map(() => 0), pig: CK.map(() => 0), x0: gw, x1: 0, y0: gh, y1: 0, sx: 0, sy: 0, kinds: {}, cells: 0 }; at[s] = id;
    while (st.length) { const i = st.pop(), x = i % gw, y = (i / gw) | 0; if (cell[i]) { const a = cov[i] * area[i]; z.cells++; z.ink += a; z.load += g.k[i] * area[i]; z.sx += x * a; z.sy += y * a; z.x0 = Math.min(z.x0, x); z.x1 = Math.max(z.x1, x); z.y0 = Math.min(z.y0, y); z.y1 = Math.max(z.y1, y); z.kinds[kind[i]] = (z.kinds[kind[i]] || 0) + a; } for (const [j, ok] of [[i - 1, x], [i + 1, x < gw - 1], [i - gw, y], [i + gw, y < gh - 1]]) if (ok && fat[j] && gm[j] && !at[j]) { at[j] = id; st.push(j); } } list.push(z); }
  for (const [i, l, c, a] of px) { const z = list[at[i] - 1]; if (z) { z.lev[l] += a; z.pig[c] += a; } }
  const big = list.filter(z => z.ink > Math.max(.3, ink * .01)).sort((a, b) => b.ink - a.ink).map(z => ({ ...z, x: z.sx / z.ink, y: z.sy / z.ink, w: (z.x1 - z.x0 + 1) / perCm, h: (z.y1 - z.y0 + 1) / perCm, load: z.load / z.ink, kinds: Object.entries(z.kinds).filter(([, a]) => a > .08 * z.ink).sort((a, b) => b[1] - a[1]).map(([k]) => +k) }));
  return { skin, ink, load: ink ? load / ink : 0, lev, col: CK.map((k, i) => ({ k, a: col[i] })).filter(q => q.a > .06 * ink).sort((a, b) => b.a - a.a), list: big, at };
}

/** Piu' tatuaggi letti come uno solo: quelli da coprire. */
export function total(list) {
  const t = { ink: 0, load: 0, lev: LEVELS.map(() => 0), pig: CK.map(() => 0) }; for (const z of list) { t.ink += z.ink; t.load += z.load * z.ink; z.lev.forEach((v, i) => (t.lev[i] += v)); z.pig.forEach((v, i) => (t.pig[i] += v)); }
  t.load /= Math.max(t.ink, 1e-6); t.col = CK.map((k, i) => ({ k, a: t.pig[i] })).filter(q => q.a > .06 * t.ink).sort((a, b) => b.a - a.a); return t;
}
/** Quanto sara' difficile coprirlo: 0 facile, 1 medio, 2 difficile; grow: di quanto allargare il disegno nuovo rispetto al vecchio (per lato). */
export function hardness(t) { const s = t.lev.reduce((a, b) => a + b, 0) || 1, dark = (t.lev[3] + .6 * t.lev[2]) / s, v = dark > .5 || t.load > .68 ? 2 : dark > .2 || t.load > .42 ? 1 : 0; return { v, dark, grow: [1.3, 1.5, 1.75][v] }; }
/** La lettura limitata ad alcuni tatuaggi: gli altri restano come sono e non contano nella copertura. */
export const aim = (g, at, ids) => ({ ...g, cov: Float32Array.from(g.cov, (v, i) => ids.has(at[i]) ? v : 0) });

/** Quanto dev'essere sicura la rete, nel punto migliore, perche' una macchia conti come tatuaggio (SURE) o venga proposta come dubbio (MAYBE). Misurate su foto vere e sintetiche. */
export const SURE = .93, MAYBE = .78;
/** Ombre, peli e sporco hanno un punto molto sicuro ma nel complesso convincono poco. Se in tutta la foto nessuna macchia arriva a questa media (e a questa quota di punti oltre .9), si chiede invece di affermare. */
export const FIRM = .8, DENSE = .45;
/**
 * Tatuaggi gia' presenti. o: come readInk, piu' paint (correzioni per cella: 1 e' tatuaggio, -1 no); d: { gw, gh, vol, gm, perCm, rel, kind }.
 * Ritorna null, o { r, g, m, maybe }: m contiene solo i tatuaggi sicuri; maybe quelli da chiedere, che non entrano nelle misure finche' non si confermano.
 */
/**
 * Capezzoli e ombelico hanno il colore e i bordi di un tatuaggio piccolo. Qui: macchie tonde, al massimo larghe come un'areola, staccate dal resto e al posto giusto
 * (petto: meta' bassa e lontano dal centro; addome: vicino alla mezzeria del busto). Sull'addome anche le briciole di peli lungo la mezzeria, se li' vicino non c'e' un tatuaggio vero. Ritorna gli indici da togliere. forced: 1 dove l'ha segnato l'utente.
 */
export function anatomy(ink, cell, kind, gm, w, h, gw, gh, perCm, forced = null) {
  kind = G.noSide(kind, gm, gw, gh); const P = G.KINDS.indexOf('petto'), A = G.KINDS.indexOf('addome'), box = k => { const X = [], Y = []; for (let i = 0; i < kind.length; i++) if (kind[i] === k && gm[i]) { X.push(i % gw); Y.push(i / gw | 0); } if (X.length < 40) return null; X.sort((a, b) => a - b); Y.sort((a, b) => a - b); const q = (v, t) => v[Math.min(v.length - 1, v.length * t | 0)]; return { x0: q(X, .02), x1: q(X, .98), y0: q(Y, .02), y1: q(Y, .98) }; };
  const p = box(P), a = box(A), out = []; if (!p && !a) return out; const s = w / gw, { at, list } = G.zones(new Uint8Array(w * h), ink, w, h), n = list.length, B = list.map(() => [w, h, 0, 0, 0, 0, 0]); // x0 y0 x1 y1 petto addome segnati
  for (let i = 0; i < w * h; i++) if (at[i]) { const b = B[at[i] - 1], x = i % w, y = i / w | 0, k = kind[cell[i]]; if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (x > b[2]) b[2] = x; if (y > b[3]) b[3] = y; if (k === P) b[4]++; else if (k === A) b[5]++; if (forced && forced[i]) b[6]++; }
  const cm = B.map(b => [(b[2] - b[0] + 1) / s / perCm, (b[3] - b[1] + 1) / s / perCm]), real = a && B.some((b, j) => b[5] > .3 * list[j].area && Math.max(...cm[j]) > 3.5), drop = new Uint8Array(n + 1), mid = p && a ? (a.x0 + a.x1) / 2 : a ? (a.x0 + a.x1) / 2 : 0;
  B.forEach((b, j) => { const z = list[j], [W, H] = cm[j], big = Math.max(W, H), round = z.area > .45 * (b[2] - b[0] + 1) * (b[3] - b[1] + 1) && big < 2.2 * Math.min(W, H); if (b[6]) return; const x = (b[0] + b[2]) / 2 / s, y = (b[1] + b[3]) / 2 / s;
    if (p && round && b[4] > .5 * z.area && big < 5) { const v = (y - p.y0) / (p.y1 - p.y0), u = Math.abs((x - p.x0) / (p.x1 - p.x0) - .5); if (v > .35 && u > .12) drop[j + 1] = 1; }
    else if (a && b[5] > .5 * z.area && big < (round ? 3.5 : 2.5) && (round || !real) && Math.abs(x - mid) < (round ? .22 : .12) * (a.x1 - a.x0)) drop[j + 1] = 1; });
  for (let i = 0; i < w * h; i++) if (at[i] && drop[at[i]]) out.push(i); return out;
}
export function readTattoos({ px, mask, prob, w, h, nrm, paint }, { gw, gh, vol, gm, perCm, rel = null, kind }) {
  const cell = new Int32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) cell[y * w + x] = Math.min(gh - 1, y * gh / h | 0) * gw + Math.min(gw - 1, x * gw / w | 0);
  if (paint) prob = prob.map((v, i) => { const q = paint[cell[i]]; return q > 0 ? 1 : q < 0 ? 0 : v; }); const r = readInk({ px, mask, prob, w, h, nrm, sure: paint && Uint8Array.from(cell, c => paint[c] > 0 ? 1 : 0) }); if (!r) return null;
  for (const i of anatomy(r.ink, cell, kind, gm, w, h, gw, gh, perCm, paint && Uint8Array.from(cell, c => paint[c] > 0 ? 1 : 0))) { r.ink[i] = 0; r.k[i] = 0; for (const t of r.T) t[i] = 1; }
  let g = toGrid(r, w, h, gw, gh, vol, gm, perCm, rel), m = measure(g, r, w, h, kind); let ids = 0; for (const v of m.at) if (v > ids) ids = v; const top = new Float32Array(ids + 1), sum = new Float64Array(ids + 1), hot = new Uint32Array(ids + 1), num = new Uint32Array(ids + 1); for (let i = 0; i < w * h; i++) if (r.ink[i]) { const id = m.at[cell[i]]; num[id]++; sum[id] += prob[i]; if (prob[i] > .9) hot[id]++; if (prob[i] > top[id]) top[id] = prob[i]; }
  const list = m.list.map(z => ({ ...z, sure: top[z.id], cells: [...m.at.keys()].filter(i => m.at[i] === z.id && g.cov[i] > .1) })), firm = list.some(z => z.sure >= SURE && sum[z.id] >= FIRM * num[z.id] && hot[z.id] >= DENSE * num[z.id]), maybe = list.filter(z => (z.sure < SURE || !firm) && z.sure >= MAYBE && z.ink >= .4).slice(0, 3), keep = new Set(list.filter(z => firm && z.sure >= SURE).map(z => z.id));
  let cut = 0; for (let i = 0; i < w * h; i++) if (r.ink[i] && !keep.has(m.at[cell[i]])) { r.ink[i] = 0; r.k[i] = 0; for (const t of r.T) t[i] = 1; cut++; } if (cut) { g = toGrid(r, w, h, gw, gh, vol, gm, perCm, rel); m = measure(g, r, w, h, kind); }
  return { r, g, m, maybe };
}

/**
 * Srotola la pelle: per ogni punto di un foglio piano, dove sta nella foto. xy: posizione sul foglio (cm) di ogni cella, NaN = non raggiunta; box: { x0, y0, x1, y1 } in cm; q: punti per cm.
 * Ritorna { w, h, at }: at = coordinate nella foto 0..1, due per punto, NaN dove non c'e' pelle.
 */
export function unroll(xy, gw, gh, box, q) {
  const w = Math.max(1, Math.round((box.x1 - box.x0) * q)), h = Math.max(1, Math.round((box.y1 - box.y0) * q)), at = new Float32Array(w * h * 2).fill(NaN), ok = i => xy[i * 2] === xy[i * 2], X = i => (xy[i * 2] - box.x0) * q - .5, Y = i => (xy[i * 2 + 1] - box.y0) * q - .5;
  const tri = (a, b, c) => { const ax = X(a), ay = Y(a), bx = X(b) - ax, by = Y(b) - ay, cx = X(c) - ax, cy = Y(c) - ay, d = bx * cy - by * cx; if (Math.abs(d) < 1e-9) return; const u = i => (i % gw + .5) / gw, v = i => (((i / gw) | 0) + .5) / gh, x0 = Math.max(0, Math.ceil(ax + Math.min(0, bx, cx) - 1e-3)), x1 = Math.min(w - 1, Math.floor(ax + Math.max(0, bx, cx) + 1e-3)), y0 = Math.max(0, Math.ceil(ay + Math.min(0, by, cy) - 1e-3)), y1 = Math.min(h - 1, Math.floor(ay + Math.max(0, by, cy) + 1e-3));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const px = x - ax, py = y - ay, s = (px * cy - py * cx) / d, t = (bx * py - by * px) / d; if (s < -1e-3 || t < -1e-3 || s + t > 1.002) continue; const o = (y * w + x) * 2; at[o] = u(a) + (u(b) - u(a)) * s + (u(c) - u(a)) * t; at[o + 1] = v(a) + (v(b) - v(a)) * s + (v(c) - v(a)) * t; } };
  for (let y = 0; y < gh - 1; y++) for (let x = 0; x < gw - 1; x++) { const a = y * gw + x, b = a + 1, c = a + gw, d = c + 1; if (!ok(b) || !ok(c)) continue; if (ok(a)) tri(a, b, c); if (ok(d)) tri(d, b, c); } return { w, h, at };
}
/** Legge un'immagine a un canale (w x h) nei punti di un foglio srotolato; fuori dalla pelle vale 0. */
export function lift(un, a, w, h) { const o = new Float32Array(un.w * un.h); for (let i = 0; i < o.length; i++) { const u = un.at[i * 2]; if (u === u) o[i] = pick(a, w, h, u * w - .5, un.at[i * 2 + 1] * h - .5); } return o; }
/**
 * Ricalco del vecchio tatuaggio, steso in piano: 0..1 = nero da segnare. un: foglio srotolato; px: foto RGBA W x H; r: lettura w x h; on: peso dei tatuaggi scelti (w x h).
 * I bordi vengono dalla foto intera, non dalla lettura, che e' piu' grossolana.
 */
export function trace(un, px, W, H, r, w, h, on) {
  const Y = new Float32Array(W * H); for (let i = 0; i < Y.length; i++) Y[i] = lum(LIN[px[i * 4]], LIN[px[i * 4 + 1]], LIN[px[i * 4 + 2]]); const L = Float32Array.from(r.ref[0], (v, i) => lum(v, r.ref[1][i], r.ref[2][i])), a = lift(un, Y, W, H), b = lift(un, L, w, h), k = lift(un, on, w, h);
  const load = a.map((v, i) => k[i] > .02 ? 1 - v / Math.max(1e-4, b[i]) : 0), z = load.filter(v => v > .14).sort(), top = Math.max(.3, z[z.length * .95 | 0] || 1); // il punto piu' scuro diventa nero, il resto in proporzione: si leggono anche le linee interne
  return load.map((v, i) => smooth(.1, .22, v) * (.22 + .78 * smooth(.4, .95, v / top)) * Math.min(1, k[i] * 2));
}
/** Angolo fra due mappe della stessa pelle (la seconda ha un altro centro), sui punti vicini al centro nuovo: B = A ruotata di questo angolo. */
export function turn(A, B, r) { let s = 0, c = 0, n = 0, m = [0, 0, 0, 0]; const P = []; for (let i = 0; i < A.length; i += 2) if (A[i] === A[i] && B[i] === B[i] && Math.hypot(B[i], B[i + 1]) < r) { const q = [A[i], A[i + 1], B[i], B[i + 1]]; P.push(q); n++; q.forEach((v, j) => (m[j] += v)); } if (n < 3) return 0; m = m.map(v => v / n); for (const q of P) { const [a, b, d, e] = q.map((v, j) => v - m[j]); s += a * e - b * d; c += a * d + b * e; } return Math.atan2(s, c); }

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
  const n = g.gw * g.gh, map = new Float32Array(n), [R0, R1, R2] = g.ref, [T0, T1, T2] = g.T; let was = 0, now = 0, out = 0;
  for (let i = 0; i < n; i++) {
    if (!(g.cov[i] > .02) || !g.gm[i]) continue; const s = .5 / Math.max(.05, lum(R0[i], R1[i], R2[i])), a = R0[i] * s, b = R1[i] * s, c = R2[i] * s, o = pure(a, T0[i]), p = pure(b, T1[i]), q = pure(c, T2[i]), v0 = seen(labOf(a, b, c), labOf(shown(a, o), shown(b, p), shown(c, q))) * g.area[i]; was += v0;
    const t = N ? N[0][i] : 1, u = N ? N[1][i] : 1, w = N ? N[2][i] : 1, L = 1 - laser, v = seen(labOf(shown(a, t), shown(b, u), shown(c, w)), labOf(shown(a, t * o ** L), shown(b, u * p ** L), shown(c, w * q ** L))); map[i] = v; now += v * g.area[i]; if (lum(t, u, w) > .9) out += v * g.area[i];
  }
  return { left: was ? now / was : 0, map, out: was ? out / was : 0 };
}
/** Inchiostro che manca al disegno, per cella: 0 = basta cosi', 1 = serve nero pieno. E' la dose piu' piccola che nasconde il vecchio in quel punto. */
export function missing(g, N) {
  const n = g.gw * g.gh, out = new Float32Array(n); for (let i = 0; i < n; i++) { if (!(g.cov[i] > .02) || !g.gm[i]) continue; const R = g.ref.map(q => q[i]), s = .5 / Math.max(.05, lum(...R)), a = R.map(v => v * s), o = a.map((v, c) => pure(v, g.T[c][i])), t = N.map(q => q[i]); let k = 1;
    for (; k > .05; k -= .05) if (seen(labOf(...a.map((v, c) => shown(v, t[c] * k))), labOf(...a.map((v, c) => shown(v, t[c] * k * o[c])))) < .06) break; out[i] = 1 - Math.max(0, k - .04) / .96; } return out;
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
const CB = Float32Array.from({ length: 1400 }, (_, i) => F(i / 1024)), cb = v => CB[Math.min(1399, v * 1024 + .5 | 0)];
/** Distanza Lab al quadrato, svelta: per provare migliaia di posizioni. */
const quick = (r, g, b, R, V, B) => { const X = cb((.4124 * r + .3576 * g + .1805 * b) / .9505) - cb((.4124 * R + .3576 * V + .1805 * B) / .9505), Y = cb(lum(r, g, b)) - cb(lum(R, V, B)), Z = cb((.0193 * r + .1192 * g + .9505 * b) / 1.089) - cb((.0193 * R + .1192 * V + .9505 * B) / 1.089); return (116 * Y) ** 2 + (500 * (X - Y)) ** 2 + (200 * (Y - Z)) ** 2; };
/**
 * Cerca posizione, grandezza e rotazione del disegno che nascondono meglio il vecchio. uv: mappa in celle centrata sul vecchio tatuaggio; on: celle da coprire.
 * Ritorna { dx, dy (cm), w, h, rot, left }. A parita' di copertura vince il disegno piu' piccolo.
 */
export function bestPlace(g, f, uv, ratio, flip, max = 60) {
  const P = [], pc = g.perCm; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, tot = 0; for (let i = 0; i < g.cov.length; i++) if (g.cov[i] > .1 && g.gm[i] && uv[i * 2] === uv[i * 2]) { const x = uv[i * 2] / pc, y = uv[i * 2 + 1] / pc, R = g.ref.map(q => q[i]), m = .5 / Math.max(.05, lum(...R)), a = R.map(v => v * m); P.push([x, y, a, a.map((v, c) => pure(v, g.T[c][i])), g.area[i]]); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } if (P.length < 4) return null;
  const st = Math.max(1, P.length / 1600), Q = []; for (let i = 0; i < P.length; i += st) { Q.push(P[i | 0]); tot += P[i | 0][4]; } const size = Math.max(x1 - x0, y1 - y0, 1);
  // i punti in fila in un vettore solo: la ricerca prova migliaia di posizioni, e creare liste a ogni punto la rallentava
  const m = Q.length, D = new Float64Array(m * 9), Fw = f.w, Fh = f.h, F0 = f.T[0], F1 = f.T[1], F2 = f.T[2]; Q.forEach(([x, y, A, O, a], i) => D.set([x, y, ...A, ...O, a], i * 9));
  const cost = q => {
    const c = Math.cos(q.rot), s = Math.sin(q.rot), sign = flip ? -1 : 1, qh = q.w * ratio; let e = 0;
    for (let i = 0; i < m * 9; i += 9) {
      const X = D[i] - q.dx, V = D[i + 1] - q.dy, a = D[i + 8], u = ((c * X + s * V) * sign) / q.w + .5, v = (-s * X + c * V) / qh + .5; if (u < 0 || v < 0 || u > 1 || v > 1) { e += 1 * a; continue; }
      const px = Math.max(0, Math.min(Fw - 1.001, u * Fw - .5)), py = Math.max(0, Math.min(Fh - 1.001, v * Fh - .5)), ix = px | 0, iy = py | 0, fx = px - ix, fy = py - iy, k = iy * Fw + ix, gx = 1 - fx, gy = 1 - fy;
      const t0 = (F0[k] * gx + F0[k + 1] * fx) * gy + (F0[k + Fw] * gx + F0[k + Fw + 1] * fx) * fy, t1 = (F1[k] * gx + F1[k + 1] * fx) * gy + (F1[k + Fw] * gx + F1[k + Fw + 1] * fx) * fy, t2 = (F2[k] * gx + F2[k + 1] * fx) * gy + (F2[k + Fw] * gx + F2[k + Fw + 1] * fx) * fy;
      const d = quick(shown(D[i + 2], t0), shown(D[i + 3], t1), shown(D[i + 4], t2), shown(D[i + 2], t0 * D[i + 5]), shown(D[i + 3], t1 * D[i + 6]), shown(D[i + 4], t2 * D[i + 7])); e += (d > 256 ? 1 : d < 25 ? 0 : smooth(5, 16, Math.sqrt(d))) * a;
    }
    q.left = e / tot; q.cost = q.left + .08 * q.w * q.w * ratio / (size * size); return q;
  };
  let top = []; const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, one = Math.max(1, 1 / ratio); max = Math.min(max, size * one * 1.8); // oltre, non e' piu' un cover-up: e' un altro tatuaggio
  for (const k of [.9, 1.15, 1.45, 1.8]) for (let r = 0; r < 8; r++) for (const a of [-.25, 0, .25]) for (const b of [-.25, 0, .25]) { const w = Math.min(max, size * k * one); top.push(cost({ w, rot: (r > 4 ? r - 8 : r) * Math.PI / 4, dx: cx + a * w, dy: cy + b * w * ratio })); } top.sort((a, b) => a.cost - b.cost); top = top.slice(0, 6);
  top = top.map(q => { let d = .12; while (d > .012) { let hit = null; for (const e of [{ dx: q.dx + d * q.w }, { dx: q.dx - d * q.w }, { dy: q.dy + d * q.w }, { dy: q.dy - d * q.w }, { w: Math.min(max, q.w * (1 + d)) }, { w: q.w / (1 + d) }, { rot: q.rot + d * 2 }, { rot: q.rot - d * 2 }]) { const t = cost({ ...q, ...e }); if (t.cost < (hit || q).cost - 1e-5) hit = t; } if (hit) q = hit; else d /= 1.8; } return q; }).sort((a, b) => a.cost - b.cost); return { ...top[0], h: top[0].w * ratio };
}
/** Foto con il vecchio tatuaggio schiarito della quota f. src: RGBA W x H, cambiato sul posto; ref e prob a risoluzione w x h. */
export function lighten(src, W, H, r, w, h, f) {
  const up = a => G.bilinear(a, w, h, W, H), ref = r.ref.map(up), on = up(G.blur(r.ink, w, h, 1, 1)); for (let i = 0; i < W * H; i++) { if (on[i] < .02) continue; for (let c = 0; c < 3; c++) { const v = Math.max(.004, LIN[src[i * 4 + c]]), q = v * (Math.max(v, ref[c][i]) / v) ** (f * Math.min(1, on[i] * 1.5)); src[i * 4 + c] = 255 * (q <= .0031308 ? q * 12.92 : 1.055 * q ** (1 / 2.4) - .055); } } return src;
}

// Bordo della pelle: la rete vede a quadretti larghi, la foto no. Qui il contorno torna sul bordo vero. Funzioni pure.
import * as G from './geometry.js';

/**
 * band: larghezza della fascia incerta (parte del lato lungo); g, look: quadretti di colore e quanto lontano si guardano; sig, wl, col, cap: peso dei colori;
 * span, sure, own, core, firm: vedi slits; net: peso della rete; edge, tie: quanto un bordo della foto separa e quanto due punti uguali stanno insieme; alien, like, wide, puff: vedi strangers.
 */
export const RIM = { band: .011, g: 8, look: 4, sig: 5, wl: .5, net: .5, col: 1, cap: 4, edge: 6, tie: 14, turns: 40, rounds: 2, doubt: .3, wide: 11,
  span: .06, sure: .5, own: 150, core: 2, firm: .7, alien: 260, like: 120, puff: 3 };

/** Passi (8 vicini) dai punti dove on vale v, fino a most; 255 piu' lontano. */
function reach(on, v, w, h, most) {
  const n = w * h, d = new Uint8Array(n).fill(255), q = new Int32Array(n); let a = 0, b = 0;
  for (let i = 0; i < n; i++) if (on[i] === v) { d[i] = 0; const x = i % w; if ((x && on[i - 1] !== v) || (x < w - 1 && on[i + 1] !== v) || (i >= w && on[i - w] !== v) || (i < n - w && on[i + w] !== v)) q[b++] = i; }
  for (let k = 1; k <= most && a < b; k++) { const e = b; for (; a < e; a++) { const i = q[a], x = i % w, l = x ? -1 : 0, r = x < w - 1 ? 1 : 0; for (let y = -w; y <= w; y += w) { if (i + y < 0 || i + y >= n) continue; for (let c = l; c <= r; c++) { const j = i + y + c; if (d[j] === 255) { d[j] = k; q[b++] = j; } } } } }
  return d;
}

/** Colore medio di ogni quadretto di lato g, solo dai punti dove on: k quanti sono, c i colori. Contano i quadretti con almeno un quinto dei punti. */
function swatches(on, lab, w, h, g) {
  const W = Math.ceil(w / g), H = Math.ceil(h / g), k = new Float32Array(W * H), c = [0, 1, 2].map(() => new Float32Array(W * H)), [L, A, B] = lab, [l, a, b] = c;
  for (let y = 0, i = 0; y < h; y++) { const row = (y / g | 0) * W; for (let x = 0; x < w; x++, i++) if (on[i]) { const j = row + (x / g | 0); k[j]++; l[j] += L[i]; a[j] += A[i]; b[j] += B[i]; } }
  for (let j = 0; j < W * H; j++) { if (k[j]) { l[j] /= k[j]; a[j] /= k[j]; b[j] /= k[j]; } k[j] = k[j] >= g * g * .2 ? 1 : 0; }
  return { W, H, k, c };
}
/**
 * Fuori sicuro in uno spazio stretto: la rete ci vede lo sfondo, c'e' pelle o stoffa da due parti opposte (braccio e busto, braccio e pantaloncino, due dita)
 * e il colore non e' quello della pelle li' vicino. Un dito che la rete taglia ha il colore della pelle e resta da decidere.
 * span: spazio piu' largo (parte del lato lungo); sure: quanto la rete ci vede lo sfondo; own: quanto il colore e' lontano dalla pelle; core: solo i punti ben dentro;
 * firm: da qui in su basta la rete. F: colori della pelle sicura.
 */
function slits(m, { bg, ink, cloth }, out, F, [L, A, B], w, h, o) {
  const n = w * h, hit = new Uint8Array(n), far = Math.max(w, h) * o.span, g = o.g, r = o.look, { W, H } = F;
  const unlike = i => { const x = (i % w) / g | 0, y = (i / w | 0) / g | 0; let k = 0; for (let a = Math.max(0, y - r); a <= Math.min(H - 1, y + r); a++) for (let b = Math.max(0, x - r); b <= Math.min(W - 1, x + r); b++) { const e = a * W + b; if (!F.k[e]) continue; k++; if (o.wl * (L[i] - F.c[0][e]) ** 2 + 2 * (A[i] - F.c[1][e]) ** 2 + 2 * (B[i] - F.c[2][e]) ** 2 < o.own) return false; } return k > 0; };
  const see = i => { if (!hit[i]) hit[i] = !m[i] && bg[i] > o.sure && out[i] > 1 && !(ink && ink[i] > .3) && unlike(i) ? 1 : 2; };
  const scan = (lines, len, step, line) => { for (let l = 0; l < lines; l++) { let from = -1; for (let k = 0; k < len; k++) { const i = l * line + k * step; if (!m[i] && !(cloth && cloth[i] > .5)) continue; if (from >= 0 && k - from > 1 && k - from <= far) for (let q = from + 1; q < k; q++) see(l * line + q * step); from = k; } } };
  scan(h, w, 1, w); scan(w, h, w, 1); const core = new Uint8Array(n), e = o.core; for (let i = 0; i < n; i++) { if (hit[i] !== 1) continue; const x = i % w; let ok = 1; for (let a = -e; a <= e && ok; a++) for (let b = -e; b <= e; b++) { const j = i + a * w + b; if (x + b < 0 || x + b >= w || j < 0 || j >= n) continue; if (hit[j] !== 1) { ok = 0; break; } } core[i] = ok; } for (let i = 0; i < n; i++) if (hit[i] && !m[i] && bg[i] > o.firm && out[i] > 2 && !(ink && ink[i] > .3)) core[i] = 1; return core;
}
const mid = v => { v.sort((a, b) => a - b); return v[v.length >> 1]; };

/** Punti ben dentro la pelle con il colore del fuori li' vicino e non della pelle intorno: uno spazio fra le dita, un laccio. Da rivedere, non ancora da togliere. */
function strangers(m, inn, out, ai, lab, w, h, o, R) {
  const n = w * h, g = o.g, [L, A, B] = lab, ink = ai.ink, face = ai.face, F = swatches(m.map((v, i) => v && !(ink && ink[i] > .3) ? 1 : 0), lab, w, h, g), K = swatches(m.map((v, i) => !v && out[i] > R / 2 ? 1 : 0), lab, w, h, g), { W, H } = F, r = 6, z = o.wide, hit = new Uint8Array(n), M = new Array(W * H); let some = false;
  const around = j => { const X = j % W, Y = j / W | 0, c = [[], [], []], k = []; for (let a = Math.max(0, Y - z); a <= Math.min(H - 1, Y + z); a++) for (let b = Math.max(0, X - z); b <= Math.min(W - 1, X + z); b++) { const q = a * W + b; if (F.k[q] && Math.abs(a - Y) <= r && Math.abs(b - X) <= r) for (let e = 0; e < 3; e++) c[e].push(F.c[e][q]); if (K.k[q]) k.push(K.c[0][q], K.c[1][q], K.c[2][q]); } return M[j] = { c: c[0].length ? c.map(mid) : null, k }; };
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    if (!m[i] || inn[i] < 2 || (ink && ink[i] > .1) || (face && face[i] > .4)) continue; const j = (y / g | 0) * W + (x / g | 0), q = M[j] || around(j); if (!q.c || !q.k.length) continue;
    const l = L[i], a = A[i], b = B[i], c = q.c, k = q.k; if (o.wl * (l - c[0]) ** 2 + 2 * (a - c[1]) ** 2 + 2 * (b - c[2]) ** 2 < o.alien) continue;
    for (let e = 0; e < k.length; e += 3) if (o.wl * (l - k[e]) ** 2 + 2 * (a - k[e + 1]) ** 2 + 2 * (b - k[e + 2]) ** 2 < o.like) { hit[i] = 1; some = true; break; }
  }
  if (!some) return null;
  const { at, list } = G.zones(new Uint8Array(n), hit, w, h), ok = new Uint8Array(list.length + 1); for (const s of list) if (s.area > .00006 * n) ok[s.id] = 1;
  return reach(hit.map((v, i) => ok[at[i]] ? 1 : 0), 1, w, h, o.puff);
}

/**
 * m: pelle gia' trovata. ai: quello che dice la rete (skin, ink, face) punto per punto. lab: colori della foto.
 * Il dentro e il fuori sicuri restano; nella fascia incerta decidono insieme la rete, i colori dei due lati li' vicino e i bordi della foto. Ritorna una maschera nuova.
 */
export function snap(m, ai, { L, A, B }, w, h, o = RIM) {
  const lab = [L, A, B].map(v => G.blur(v, w, h, 1, 1)); for (let k = 0; k < o.rounds; k++) m = once(m, ai, lab, w, h, o); return m;
}
function once(m, ai, lab, w, h, o) {
  const n = w * h, [L, A, B] = lab, { ink, skin } = ai, g = o.g, R = Math.max(3, Math.round(Math.max(w, h) * o.band)), inn = reach(m, 0, w, h, R), out = reach(m, 1, w, h, R), odd = strangers(m, inn, out, ai, lab, w, h, o, R);
  const S = new Uint8Array(n), N = new Uint8Array(n), id = new Int32Array(n).fill(-1), list = new Int32Array(n); let z = 0;
  for (let i = 0; i < n; i++) if (m[i] && inn[i] > R && !(odd && odd[i] <= o.puff) && (skin[i] > o.doubt || (ink && ink[i] > .3))) S[i] = 1;
  const F = swatches(ink ? S.map((v, i) => v && ink[i] <= .3 ? 1 : 0) : S, lab, w, h, g), slit = ai.bg ? slits(m, ai, out, F, lab, w, h, o) : null;
  for (const par of [0, 1]) for (let y = 0; y < h; y++) for (let x = (y + par) & 1, i = y * w + x; x < w; x += 2, i += 2) { if (S[i]) continue; if (!m[i] && (out[i] > R || (slit && slit[i] === 1))) N[i] = 1; else { id[i] = z; list[z++] = i; } } // prima le caselle bianche, poi le nere
  if (!z) return m;
  const K = swatches(N, lab, w, h, g), { W, H } = F, q = o.look, near = new Array(W * H), s2 = 2 * o.sig * o.sig;
  const around = j => { const X = j % W, Y = j / W | 0, f = [], k = []; for (let a = Math.max(0, Y - q); a <= Math.min(H - 1, Y + q); a++) for (let b = Math.max(0, X - q); b <= Math.min(W - 1, X + q); b++) { const d = (a - Y) ** 2 + (b - X) ** 2; if (d > q * q + 1) continue; const e = a * W + b, far = 1 + d / (q * q) * .5; if (F.k[e]) f.push(F.c[0][e], F.c[1][e], F.c[2][e], far); if (K.k[e]) k.push(K.c[0][e], K.c[1][e], K.c[2][e], far); } return near[j] = [f, k]; };
  const best = (c, l, a, b) => { let d = 1e9; for (let e = 0; e < c.length; e += 4) { const x = l - c[e], y = a - c[e + 1], t = b - c[e + 2], v = (o.wl * x * x + 2 * y * y + 2 * t * t) * c[e + 3]; if (v < d) d = v; } return d; };
  const x = new Float32Array(z), t = new Float32Array(z), u = new Float32Array(z), J = new Int32Array(z * 4), C = new Float32Array(z * 4), e2 = 2 / (o.edge * o.edge), T = new Float32Array(z);
  for (let e = 0; e < z; e++) {
    const i = list[e], c = i % w, y = i / w | 0, j = (y / g | 0) * W + (c / g | 0), [f, k] = near[j] || around(j), p = Math.min(.985, Math.max(.015, skin[i])), l = L[i], a = A[i], b = B[i];
    let v = o.net * Math.log(p / (1 - p)); if (f.length && k.length) v += o.col * Math.max(-o.cap, Math.min(o.cap, (best(k, l, a, b) - best(f, l, a, b)) / s2)) * Math.max(0, 1 - (ink ? ink[i] : 0) * 2.5); v = Math.max(-o.cap, Math.min(o.cap, v));
    x[e] = 1 / (1 + Math.exp(-v)); u[e] = .05 + Math.abs(x[e] - .5) * 2; T[e] = u[e] * x[e]; let d = u[e];
    // i vicini uguali di colore vanno insieme, un bordo della foto li separa; un vicino sicuro conta come 0 o 1
    for (let r = 0; r < 4; r++) { const s = r === 0 ? (c ? i - 1 : -1) : r === 1 ? (c < w - 1 ? i + 1 : -1) : r === 2 ? i - w : i + w; J[e * 4 + r] = -1; if (s < 0 || s >= n) continue; const q = o.tie * Math.exp(-((l - L[s]) ** 2 * .7 + (a - A[s]) ** 2 + (b - B[s]) ** 2) * e2) + .3; d += q; if (id[s] >= 0) { J[e * 4 + r] = id[s]; C[e * 4 + r] = q; } else if (S[s]) T[e] += q; }
    t[e] = 1 / d;
  }
  for (let k = 0; k < o.turns; k++) for (let e = 0, r = 0; e < z; e++, r += 4) { let s = T[e]; if (J[r] >= 0) s += C[r] * x[J[r]]; if (J[r + 1] >= 0) s += C[r + 1] * x[J[r + 1]]; if (J[r + 2] >= 0) s += C[r + 2] * x[J[r + 2]]; if (J[r + 3] >= 0) s += C[r + 3] * x[J[r + 3]]; x[e] += 1.5 * (s * t[e] - x[e]); }
  const r = S; for (let e = 0; e < z; e++) if (x[e] > .5) r[list[e]] = 1;
  for (const v of [1, 0]) { const { at, list: Z } = G.zones(new Uint8Array(n), r.map(q => q === v ? 1 : 0), w, h), bad = new Uint8Array(Z.length + 1); let any = false; for (const s of Z) if (s.area < (v ? .0004 : .00004) * n) { bad[s.id] = 1; any = true; } if (any) for (let i = 0; i < n; i++) if (bad[at[i]]) r[i] = 1 - v; } // briciole e buchini
  return r;
}

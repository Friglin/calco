// Alterazione (Warp): una griglia di superfici di Bezier che si puo' dividere senza perdere la forma, e la stesura dell'immagine punto per punto.
// Una griglia: { u: tagli da 0 a 1, v: tagli, p: punti di controllo riga per riga, 3 per ogni casella piu' uno }.
import { canvas } from './designs.js';
import { apply, project } from './bezier.js';
import { carry, depth } from './puppet.js';
const add = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k];
export const cols = W => 3 * (W.u.length - 1) + 1;
const B3 = t => { const s = 1 - t; return [s * s * s, 3 * s * s * t, 3 * s * t * t, t * t * t]; }, D3 = t => { const s = 1 - t; return [-3 * s * s, 3 * s * s - 6 * s * t, 6 * s * t - 3 * t * t, 3 * t * t]; };
const cell = (K, t) => { let i = 0; while (i < K.length - 2 && t >= K[i + 1]) i++; return i; };
const sum = (W, i, j, a, b) => { const C = cols(W); let x = 0, y = 0; for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) { const k = a[c] * b[r], q = W.p[(3 * j + r) * C + 3 * i + c]; x += q[0] * k; y += q[1] * k; } return [x, y]; };
/** Il punto della superficie in u, v (0..1, vale anche appena fuori). */
export function at(W, u, v) { const i = cell(W.u, u), j = cell(W.v, v), h = W.u[i + 1] - W.u[i], k = W.v[j + 1] - W.v[j]; return sum(W, i, j, B3((u - W.u[i]) / h), B3((v - W.v[j]) / k)); }
/** Punto, pendenze e torsione in u, v guardando la casella verso um, vm. */
function jet(W, u, v, um, vm) { const i = cell(W.u, u + (um - u) * 1e-6), j = cell(W.v, v + (vm - v) * 1e-6), h = W.u[i + 1] - W.u[i], k = W.v[j + 1] - W.v[j], s = (u - W.u[i]) / h, t = (v - W.v[j]) / k, a = B3(s), b = B3(t), da = D3(s).map(x => x / h), db = D3(t).map(x => x / k); return [sum(W, i, j, a, b), sum(W, i, j, da, b), sum(W, i, j, a, db), sum(W, i, j, da, db)]; }
function build(J, u, v) {
  const C = 3 * (u.length - 1) + 1, R = 3 * (v.length - 1) + 1, p = new Array(C * R);
  for (let j = 0; j < v.length - 1; j++) for (let i = 0; i < u.length - 1; i++) { const h = (u[i + 1] - u[i]) / 3, k = (v[j + 1] - v[j]) / 3, um = (u[i] + u[i + 1]) / 2, vm = (v[j] + v[j + 1]) / 2; for (const b of [0, 1]) for (const a of [0, 1]) { const [q, du, dv, dd] = J(u[i + a], v[j + b], um, vm), H = a ? -h : h, K = b ? -k : k, c = 3 * (i + a), r = 3 * (j + b), sc = a ? -1 : 1, sr = b ? -1 : 1; p[r * C + c] = q; p[r * C + c + sc] = add(q, du, H); p[(r + sr) * C + c] = add(q, dv, K); p[(r + sr) * C + c + sc] = add(add(add(q, du, H), dv, K), dd, H * K); } }
  return { u: [...u], v: [...v], p };
}
/** Griglia che segue una funzione (u, v) -> punto. */
export const fromFn = (f, u = [0, 1], v = [0, 1]) => { const e = 1e-3, d = (a, b, k) => [(a[0] - b[0]) / k, (a[1] - b[1]) / k]; return build((s, t) => [f(s, t), d(f(s + e, t), f(s - e, t), 2 * e), d(f(s, t + e), f(s, t - e), 2 * e), d(d(f(s + e, t + e), f(s - e, t + e), 2 * e), d(f(s + e, t - e), f(s - e, t - e), 2 * e), 2 * e)], u, v); };
/** Cambia i tagli. Se quelli vecchi restano, la superficie e' identica. */
export const regrid = (W, u, v) => build((s, t, um, vm) => jet(W, s, t, um, vm), u, v);
/** Il pezzo di griglia fra u0..u1 e v0..v1, come griglia intera: la superficie e' identica. */
export function piece(W, u0, v0, u1, v1) { const K = (k, a, b) => [a, ...k.filter(t => t > a + 1e-6 && t < b - 1e-6), b], n = regrid(W, K(W.u, u0, u1), K(W.v, v0, v1)); return { u: n.u.map(t => (t - u0) / (u1 - u0)), v: n.v.map(t => (t - v0) / (v1 - v0)), p: n.p }; }
export const evenly = n => Array.from({ length: n + 1 }, (_, i) => i / n);
export const cut = (K, t) => K.some(k => Math.abs(k - t) < .02) ? K : [...K, t].sort((a, b) => a - b);
export const map = (W, f) => ({ u: W.u, v: W.v, p: W.p.map(q => f(q[0], q[1])) });
/** 'a': ancoraggio, 'u' o 'v': maniglia, '': punto interno che segue gli altri. */
export const kind = (W, i) => { const C = cols(W), c = i % C % 3, r = (i / C | 0) % 3; return !c && !r ? 'a' : !r ? 'u' : !c ? 'v' : ''; };
/** Le maniglie di un ancoraggio. */
export function arms(W, i) { const C = cols(W), R = W.p.length / C, c = i % C, r = i / C | 0, o = []; if (c) o.push(i - 1); if (c < C - 1) o.push(i + 1); if (r) o.push(i - C); if (r < R - 1) o.push(i + C); return o; }
/** Sposta un punto. Un ancoraggio porta con se' le sue maniglie; una maniglia tiene dritta quella opposta (free: la spezza). */
export function drag(W, i, dx, dy, free) {
  const C = cols(W), R = W.p.length / C, c = i % C, r = i / C | 0, p = W.p.slice(), k = kind(W, i), mv = (a, b, x, y) => { if (a >= 0 && b >= 0 && a < C && b < R) p[b * C + a] = [p[b * C + a][0] + x, p[b * C + a][1] + y]; };
  if (k === 'a') for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) mv(c + a, r + b, dx, dy);
  else { const U = k === 'u', line = (a, b, x, y) => { for (let s = -1; s < 2; s++) U ? mv(a, b + s, x, y) : mv(a + s, b, x, y); }, m = (U ? c : r) % 3 === 1 ? -1 : 1, A = U ? [c + m, r] : [c, r + m], O = U ? [c + 2 * m, r] : [c, r + 2 * m]; line(c, r, dx, dy); if (!free && O[0] >= 0 && O[1] >= 0 && O[0] < C && O[1] < R) { const K = U ? W.u : W.v, a = (U ? A[0] : A[1]) / 3, k = m < 0 ? (K[a] - K[a - 1]) / (K[a + 1] - K[a]) : (K[a + 1] - K[a]) / (K[a] - K[a - 1]); line(...O, -dx * k, -dy * k); } }
  return { u: W.u, v: W.v, p };
}
/** Sposta piu' ancoraggi insieme. */
export const dragAll = (W, L, dx, dy) => L.reduce((n, i) => drag(n, i, dx, dy), W);
/** Le coppie di maniglie opposte di un ancoraggio: indici [prima, dopo] e quanto la seconda e' lunga rispetto alla prima. */
const pairs = (W, i) => { const C = cols(W), c = i % C, r = i / C | 0, o = [], a = c / 3, b = r / 3; if (c && c < C - 1) o.push([i - 1, i + 1, (W.u[a + 1] - W.u[a]) / (W.u[a] - W.u[a - 1]), C]); if (r && r < W.p.length / C - 1) o.push([i - C, i + C, (W.v[b + 1] - W.v[b]) / (W.v[b] - W.v[b - 1]), 1]); return o; };
const bent = (W, i, [a, z]) => { const o = W.p[i], p = W.p[a], q = W.p[z], x = o[0] - p[0], y = o[1] - p[1], X = q[0] - o[0], Y = q[1] - o[1], l = Math.hypot(x, y) * Math.hypot(X, Y); return l > 1e-6 && (x * X + y * Y) / l < .9994; };
/** Le maniglie di questo ancoraggio non sono piu' in linea: qualcuno le ha staccate. */
export const split = (W, i) => pairs(W, i).some(k => bent(W, i, k));
/** L'ancoraggio di una maniglia. */
export const anchorOf = (W, i) => { const C = cols(W), s = n => Math.round(n / 3) * 3; return s(i / C | 0) * C + s(i % C); };
/** Rimette in linea le maniglie staccate di un ancoraggio. */
export function smooth(W, i) { const C = cols(W), n = W.p.length, p = W.p.slice(), o = W.p[i]; for (const k of pairs(W, i)) { if (!bent(W, i, k)) continue; const [a, z, r, side] = k, d = [0, 1].map(e => ((o[e] - W.p[a][e]) + (W.p[z][e] - o[e]) / r) / 2), to = [[a, -1], [z, r]]; for (const [h, s] of to) { const m = [0, 1].map(e => o[e] + d[e] * s - W.p[h][e]); for (const t of [-side, 0, side]) { const j = h + t; if (j < 0 || j >= n || side === 1 && (j / C | 0) !== (h / C | 0)) continue; p[j] = [p[j][0] + m[0], p[j][1] + m[1]]; } } } return { u: W.u, v: W.v, p }; }
/** Una trasformazione f(x, y) solo su questi ancoraggi, con le loro maniglie. */
export function bendSome(W, L, f) { const C = cols(W), R = W.p.length / C, p = W.p.slice(); for (const i of L) { const c = i % C, r = i / C | 0; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) if (c + a >= 0 && r + b >= 0 && c + a < C && r + b < R) { const k = (r + b) * C + c + a; p[k] = f(...W.p[k]); } } return { u: W.u, v: W.v, p }; }
/** Toglie le linee interne che passano da un ancoraggio, o null se sta solo sul bordo. */
export function without(W, i) { const C = cols(W), c = i % C / 3, r = (i / C | 0) / 3, U = W.u.filter((_, k) => k !== c || !k || k === W.u.length - 1), V = W.v.filter((_, k) => k !== r || !k || k === W.v.length - 1); return U.length === W.u.length && V.length === W.v.length ? null : regrid(W, U, V); }
/** Trascina la superficie: il punto u, v finisce esattamente a dx, dy da dov'era. */
export function pull(W, u, v, dx, dy) {
  const C = cols(W), p = W.p.slice(), i = cell(W.u, u), j = cell(W.v, v), a = B3((u - W.u[i]) / (W.u[i + 1] - W.u[i])), b = B3((v - W.v[j]) / (W.v[j + 1] - W.v[j])), one = W.p.length === 16, L = [];
  if (one) { for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) if (!((c === 0 || c === 3) && (r === 0 || r === 3))) L.push([a[c] * b[r], [r * C + c]]); }
  else for (const s of [0, 1]) for (const t of [0, 1]) { const c = 3 * (i + s), r = 3 * (j + t), q = []; for (let y = -1; y < 2; y++) for (let x = -1; x < 2; x++) if (c + x >= 0 && c + x < C && r + y >= 0 && (r + y) * C < p.length) q.push((r + y) * C + c + x); L.push([(s ? a[2] + a[3] : a[0] + a[1]) * (t ? b[2] + b[3] : b[0] + b[1]), q]); }
  const S = L.reduce((n, l) => n + l[0] * l[0], 0); if (S < 1e-4) { const c = u < .5 ? 0 : C - 1, r = v < .5 ? 0 : p.length / C - 1; return drag(W, r * C + c, dx, dy); } for (const [w, q] of L) for (const k of q) p[k] = [p[k][0] + dx * w / S, p[k][1] + dy * w / S]; return { u: W.u, v: W.v, p };
}
/** Dove sta il punto x, y sulla superficie: [u, v], o null se e' fuori. */
export function locate(W, x, y) {
  const n = 12 * Math.max(W.u.length, W.v.length), P = []; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) P.push(at(W, i / n, j / n)); let hit = null;
  const tri = (a, b, c, A, B, C) => { const D = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]); if (!D) return; const s = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / D, t = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / D; if (s >= -1e-9 && t >= -1e-9 && s + t <= 1 + 1e-9) hit = [A[0] + (B[0] - A[0]) * s + (C[0] - A[0]) * t, A[1] + (B[1] - A[1]) * s + (C[1] - A[1]) * t]; };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * (n + 1) + i, u = i / n, v = j / n, e = 1 / n; tri(P[k], P[k + 1], P[k + n + 2], [u, v], [u + e, v], [u + e, v + e]); tri(P[k], P[k + n + 2], P[k + n + 1], [u, v], [u + e, v + e], [u, v + e]); } return hit;
}
/** Il riquadro che contiene la forma f(u, v). */
export function boxOf(f, n = 32) { let b = [1e9, 1e9, -1e9, -1e9]; if (f.mesh) { const p = f.mesh.p; for (let i = 0; i < p.length; i += 2) b = [Math.min(b[0], p[i]), Math.min(b[1], p[i + 1]), Math.max(b[2], p[i]), Math.max(b[3], p[i + 1])]; return { x0: b[0], y0: b[1], x1: b[2], y1: b[3] }; } for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const p = f(i / n, j / n); b = [Math.min(b[0], p[0]), Math.min(b[1], p[1]), Math.max(b[2], p[0]), Math.max(b[3], p[1])]; } return { x0: b[0], y0: b[1], x1: b[2], y1: b[3] }; }
/** Da quadrilatero a 0..1. */
export function unproject(q) { const f = project(q), P = (u, v) => f(u, v), o = P(0, 0), a = P(1, 0), b = P(1, 1), c = P(0, 1), M = homo([o, a, b, c]), I = inv3(M); return (x, y) => { const z = I[6] * x + I[7] * y + I[8]; return [(I[0] * x + I[1] * y + I[2]) / z, (I[3] * x + I[4] * y + I[5]) / z]; }; }
const homo = ([[x0, y0], [x1, y1], [x2, y2], [x3, y3]]) => { const sx = x0 - x1 + x2 - x3, sy = y0 - y1 + y2 - y3, d1 = x1 - x2, d2 = x3 - x2, e1 = y1 - y2, e2 = y3 - y2, D = d1 * e2 - d2 * e1 || 1e-9, g = (sx * e2 - d2 * sy) / D, h = (d1 * sy - sx * e1) / D; return [x1 - x0 + g * x1, x3 - x0 + h * x3, x0, y1 - y0 + g * y1, y3 - y0 + h * y3, y0, g, h, 1]; };
const inv3 = ([a, b, c, d, e, f, g, h, i]) => { const A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, D = a * A + b * B + c * C || 1e-12; return [A / D, (c * h - b * i) / D, (b * f - c * e) / D, B / D, (a * i - c * g) / D, (c * d - a * f) / D, C / D, (b * g - a * h) / D, (a * e - b * d) / D]; };

/* ---------- stili pronti: b e' la piega da -1 a 1; il rettangolo e' largo w e alto h ---------- */
const S = Math.sin, PI = Math.PI;
export const STYLES = {
  arc: ['Arco', (u, v, b, w, h) => { const A = b * PI; if (Math.abs(A) < .01) return [u * w, v * h]; const R = w / A, r = R + h / 2 - v * h * 1, t = (u - .5) * A; return [w / 2 + r * S(t), h / 2 + R - r * Math.cos(t)]; }],
  low: ['Arco inferiore', (u, v, b, w, h) => [u * w, v * h + v * b * h * .6 * S(PI * u)]], up: ['Arco superiore', (u, v, b, w, h) => [u * w, v * h - (1 - v) * b * h * .6 * S(PI * u)]],
  arch: ['Arcata', (u, v, b, w, h) => [u * w, v * h - b * h * .6 * S(PI * u)]], bulge: ['Rigonfiamento', (u, v, b, w, h) => [u * w, v * h + (2 * v - 1) * b * h * .5 * S(PI * u)]],
  flag: ['Bandiera', (u, v, b, w, h) => [u * w, v * h - b * h * .4 * S(2 * PI * u)]], wave: ['Onda', (u, v, b, w, h) => [u * w, v * h - b * h * .5 * S(2 * PI * u) * S(PI * v)]], fish: ['Pesce', (u, v, b, w, h) => [u * w, v * h + (2 * v - 1) * b * h * .4 * S(2 * PI * u)]],
  rise: ['Aumento', (u, v, b, w, h) => [u * w, v * h - b * h * .6 * (u * u * (3 - 2 * u) - .5)]], inflate: ['Gonfiato', (u, v, b, w, h) => [u * w + (2 * u - 1) * b * w * .3 * S(PI * v), v * h + (2 * v - 1) * b * h * .3 * S(PI * u)]],
  squeeze: ['Schiacciato', (u, v, b, w, h) => [u * w - (2 * u - 1) * b * w * .35 * S(PI * v), v * h + (2 * v - 1) * b * h * .15 * S(PI * u)]], twist: ['Attorcigliato', (u, v, b, w, h) => { const x = u - .5, y = v - .5, t = b * PI * .8 * Math.max(0, 1 - 2 * Math.hypot(x, y) / 1.42) ** 1.5, c = Math.cos(t), s = S(t); return [(.5 + c * x - s * y) * w, (.5 + s * x + c * y) * h]; }]
};
/** Griglia di uno stile sul quadrilatero q. */
export function styled(k, b, q) { const w = Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]), h = Math.hypot(q[3][0] - q[0][0], q[3][1] - q[0][1]), P = project(q), f = STYLES[k][1], K = evenly(k === 'twist' ? 6 : k === 'arc' ? 4 : 2); return fromFn((u, v) => { const [x, y] = f(u, v, b, w, h); return P(x / w, y / h); }, K, K); }

/* ---------- stesura ---------- */
/** Stende src (pixel) secondo f(u, v) su una tela w x h che parte da x0, y0, con k punti per pixel del foglio. Ogni punto prende il colore una volta sola: niente cuciture. */
export function raster(src, f, { x0, y0, w, h, k = 1 }) {
  if (f.mesh) return meshed(src, f.mesh, { x0, y0, w, h, k }); const { width: sw, height: sh } = src, out = new Uint8ClampedArray(w * h * 4), N = Math.max(16, Math.min(110, Math.ceil(w / 9))), M = Math.max(16, Math.min(110, Math.ceil(h / 9))), eu = 1 / sw, ev = 1 / sh, V = new Float64Array((N + 1) * (M + 1) * 4);
  for (let j = 0, n = 0; j <= M; j++) for (let i = 0; i <= N; i++) { const u = -eu + (1 + 2 * eu) * i / N, v = -ev + (1 + 2 * ev) * j / M, p = f(u, v); V[n++] = (p[0] - x0) * k - .5; V[n++] = (p[1] - y0) * k - .5; V[n++] = u * sw - .5; V[n++] = v * sh - .5; }
  const tri = filler(src, V, out, w, h); for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const a = (j * (N + 1) + i) * 4, b = a + 4, c = a + (N + 1) * 4, e = c + 4; tri(a, b, e); tri(a, e, c); } return out;
}
/** Una rete di triangoli, da chi sta davanti a chi sta dietro. mesh: { v: a riposo, p: dove va, t, W, H: misure dell'origine }. */
function meshed(src, { v, p, t, W, H }, { x0, y0, w, h, k }) { const out = new Uint8ClampedArray(w * h * 4), V = new Float64Array(v.length * 2), a = src.width / W, b = src.height / H, tri = filler(src, V, out, w, h, new Float32Array(w * h * 2)); for (let i = 0; i < v.length; i += 2) { V[2 * i] = (p[i] - x0) * k - .5; V[2 * i + 1] = (p[i + 1] - y0) * k - .5; V[2 * i + 2] = v[i] * a - .5; V[2 * i + 3] = v[i + 1] * b - .5; } for (let i = 0; i < t.length; i += 3) tri(t[i] * 4, t[i + 1] * 4, t[i + 2] * 4); return out; }
/** Riempie un triangolo. seen: da che punto dell'origine viene ogni pixel, cosi' una parte che passa dietro resta sotto e fra triangoli vicini non si vedono cuciture. */
function filler(src, V, out, w, h, seen) {
  const { data: d, width: sw, height: sh } = src; return (a, b, c) => {
    const ax = V[a], ay = V[a + 1], bx = V[b], by = V[b + 1], cx = V[c], cy = V[c + 1], D = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay); if (!(Math.abs(D) > 1e-9)) return; const y1 = Math.min(h - 1, Math.floor(Math.max(ay, by, cy) + 1e-6)), g = (n) => { const p = V[b + n] - V[a + n], q = V[c + n] - V[a + n]; return [(p * (cy - ay) - q * (by - ay)) / D, (q * (bx - ax) - p * (cx - ax)) / D]; }, [ux, uy] = g(2), [vx, vy] = g(3);
    for (let y = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 1e-6)); y <= y1; y++) { let lo = 1e9, hi = -1e9; const e = (px, py, qx, qy) => { if (py === qy) { if (Math.abs(py - y) < 1e-6) { lo = Math.min(lo, px, qx); hi = Math.max(hi, px, qx); } return; } const t = (y - py) / (qy - py); if (t < -1e-6 || t > 1 + 1e-6) return; const x = px + (qx - px) * t; if (x < lo) lo = x; if (x > hi) hi = x; }; e(ax, ay, bx, by); e(bx, by, cx, cy); e(cx, cy, ax, ay);
      const xa = Math.max(0, Math.ceil(lo - 1e-6)), xb = Math.min(w - 1, Math.floor(hi + 1e-6)); let s = V[a + 2] + ux * (xa - ax) + uy * (y - ay), t = V[a + 3] + vx * (xa - ax) + vy * (y - ay); for (let x = xa; x <= xb; x++, s += ux, t += vx) {
        const X = Math.floor(s), Y = Math.floor(t); if (X < -1 || Y < -1 || X >= sw || Y >= sh) continue; const p = s - X, q = t - Y; let A = 0, r = 0, gg = 0, bb = 0; for (let m = 0; m < 4; m++) { const i = X + (m & 1), j = Y + (m >> 1); if (i < 0 || j < 0 || i >= sw || j >= sh) continue; const o = (j * sw + i) * 4, z = d[o + 3] * (m & 1 ? p : 1 - p) * (m >> 1 ? q : 1 - q); if (!z) continue; A += z; r += d[o] * z; gg += d[o + 1] * z; bb += d[o + 2] * z; }
        const o = (y * w + x) * 4; if (A < .5) continue; if (seen) { const n = o / 2, old = out[o + 3]; if (old && Math.abs(seen[n] - s) + Math.abs(seen[n + 1] - t) > 4) { if (old < 255) { const u = A * (1 - old / 255), z = old + u; for (const [m, v] of [[0, r], [1, gg], [2, bb]]) out[o + m] = (out[o + m] * old + v / A * u) / z; out[o + 3] = z; } continue; } seen[n] = s; seen[n + 1] = t; } if (A <= out[o + 3]) continue; out[o] = r / A; out[o + 1] = gg / A; out[o + 2] = bb / A; out[o + 3] = A; } }
  };
}
const pix = new WeakMap(); /** I pixel di una tela, dimezzata lv volte; si tengono pronti finche' la tela vive. */
function level(c, lv) { let L = pix.get(c); if (!L) pix.set(c, L = []); if (L[lv]) return L[lv]; let s = c; for (let i = 0; i < lv; i++) { const n = canvas(Math.max(1, Math.round(s.width / 2)), Math.max(1, Math.round(s.height / 2))), x = n.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(s, 0, 0, n.width, n.height); s = n; } return L[lv] = s.getContext('2d').getImageData(0, 0, s.width, s.height); }
/** L'immagine c stesa secondo f: { cv, x, y, w, h } in pixel del foglio. k < 1 per un'anteprima leggera; il calcolo e' lo stesso. */
export function stretch(c, f, k = 1) {
  const b = boxOf(f), x = Math.floor(b.x0) - 2, y = Math.floor(b.y0) - 2, W = Math.min(6000, Math.ceil(b.x1) + 2 - x), H = Math.min(6000, Math.ceil(b.y1) + 2 - y), w = Math.max(1, Math.ceil(W * k)), h = Math.max(1, Math.ceil(H * k)), s = Math.sqrt((b.x1 - b.x0) * (b.y1 - b.y0) / (c.width * c.height)) * k, lv = Math.max(0, Math.min(5, Math.floor(Math.log2(1 / Math.max(s, 1e-3)) + .1)));
  const cv = canvas(w, h), g = cv.getContext('2d', { willReadFrequently: true }); g.putImageData(new ImageData(raster(level(c, lv), f, { x0: x, y0: y, w, h, k }), w, h), 0, 0); return { cv, x, y, w: w / k, h: h / k };
}

/* ---------- forma conservata nel livello: { b: riquadro dell'origine, q: angoli } o { b, net: griglia }, nelle misure dell'origine ---------- */
export const shapeFn = s => { if (s.pup) return puppet(s.pup, s.b); if (s.net) return (u, v) => at(s.net, u, v); return project(s.q); };
/** La Marionetta come funzione: porta con se' la rete, gia' nell'ordine giusto. b: riquadro dell'origine. */
export function puppet({ v, p, t, pins }, b) { const W = b.x1 - b.x0, H = b.y1 - b.y0, m = { v, t }, f = (x, y) => carry(m, p, b.x0 + x * W, b.y0 + y * H); f.mesh = { v: v.map((c, i) => c - (i % 2 ? b.y0 : b.x0)), p, t: depth(m, pins), W, H }; return f; }
/** La stessa forma dopo una matrice. */
export function moved(f, M) { const g = (u, v) => apply(M, ...f(u, v)); if (f.mesh) { const p = f.mesh.p, q = new Array(p.length); for (let i = 0; i < p.length; i += 2) [q[i], q[i + 1]] = apply(M, p[i], p[i + 1]); g.mesh = { ...f.mesh, p: q }; } return g; }
/** La forma si adatta a un'origine cambiata di misura (un testo riscritto). */
export function reframe(s, b) { const o = s.b, kx = (b.x1 - b.x0) / (o.x1 - o.x0), ky = (b.y1 - b.y0) / (o.y1 - o.y0), f = (x, y) => [b.x0 + (x - o.x0) * kx, b.y0 + (y - o.y0) * ky]; if (s.pup) { const L = a => { const o = []; for (let i = 0; i < a.length; i += 2) o.push(...f(a[i], a[i + 1])); return o; }; return { b, pup: { ...s.pup, v: L(s.pup.v), p: L(s.pup.p), pins: s.pup.pins.map(q => ({ ...q, r: f(...q.r), p: f(...q.p) })) } }; } return { b, ...(s.net ? { net: map(s.net, f) } : { q: s.q.map(p => f(...p)) }) }; }

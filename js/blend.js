// Fusione dei livelli: metodi raggruppati come nella lista, «Fondi se», maschere con densita' e sfumatura. Solo conti, niente interfaccia.
import { blur1 } from './pixels.js';
/** Il gruppo di base: i livelli dentro si fondono con quelli sotto, come se il gruppo non ci fosse. */
export const PASS = ['pass', 'Attraversa'];
/** Prima di questi metodi va una riga: scuriscono, schiariscono, contrasto, confronto, colore. */
export const BREAK = new Set(['source-over', 'darken', 'lighten', 'overlay', 'difference', 'hue']);
/** «Fondi se»: a = toni di questo livello, b = toni sotto. Quattro valori: sotto il primo sparisce, dal secondo al terzo si vede, oltre il quarto sparisce. */
export const ALL = [0, 0, 255, 255];
export function tidyBif(f) { const ok = q => Array.isArray(q) && q.length === 4 && q.every(Number.isFinite) && q.every((v, i) => v >= 0 && v <= 255 && (!i || v >= q[i - 1])), o = { a: ok(f?.a) ? [...f.a] : [...ALL], b: ok(f?.b) ? [...f.b] : [...ALL] }; return ['a', 'b'].some(k => o[k].some((v, i) => v !== ALL[i])) ? o : null; }
/** Sposta un cursore (0-3) a v. split: solo lui, altrimenti insieme alla sua meta' tenendo la distanza. Nessuno scavalca gli altri. */
export function slideBif(q, i, v, split) {
  const o = [...q], lo = i < 2, c = (x, a, b) => Math.min(b, Math.max(a, Math.round(x))); if (split) { o[i] = c(v, i ? q[i - 1] : 0, i < 3 ? q[i + 1] : 255); return o; }
  const w = lo ? q[1] - q[0] : q[3] - q[2], d = c(v - q[i], lo ? -q[0] : q[1] - q[2], lo ? q[2] - q[1] : 255 - q[3]); if (lo) { o[0] = q[0] + d; o[1] = o[0] + w; } else { o[2] = q[2] + d; o[3] = o[2] + w; } return o;
}
/** Quanto si vede ogni tono, 0-1. */
export const tones = q => Float32Array.from({ length: 256 }, (_, v) => v < q[0] || v > q[3] ? 0 : v < q[1] ? (v - q[0]) / (q[1] - q[0]) : v > q[2] ? (q[3] - v) / (q[3] - q[2]) : 1);
const lum = (d, i) => (d[i] * 77 + d[i + 1] * 151 + d[i + 2] * 28) >> 8, whole = q => q.every((v, i) => v === ALL[i]);
/** Quanto si vede ogni punto: top = colori del livello, under = quello che c'e' sotto. Dove sotto e' vuoto non si toglie niente. */
export function sieve(top, under, f) { const n = top.length / 4, o = new Float32Array(n).fill(1); if (!whole(f.a)) { const T = tones(f.a); for (let i = 0; i < n; i++) if (top[i * 4 + 3]) o[i] = T[lum(top, i * 4)]; } if (!whole(f.b)) { const T = tones(f.b); for (let i = 0; i < n; i++) { const a = under[i * 4 + 3]; if (a) o[i] *= 1 - a / 255 * (1 - T[lum(under, i * 4)]); } } return o; }
/** Toglie dalla tela x, nel riquadro b, quello che «Fondi se» nasconde. under: la tela che sta sotto. Gli stessi conti di sieve(), saltando i punti vuoti. */
export function sift(x, under, b, f) {
  const w = b.x1 - b.x0, h = b.y1 - b.y0; if (!(w > 0 && h > 0)) return; const im = x.getImageData(b.x0, b.y0, w, h), d = im.data, A = tones(f.a), B = tones(f.b), u = whole(f.b) ? null : under.getImageData(b.x0, b.y0, w, h).data;
  for (let i = 3; i < d.length; i += 4) { if (!d[i]) continue; let k = A[lum(d, i - 3)]; if (u && u[i]) k *= 1 - u[i] / 255 * (1 - B[lum(u, i - 3)]); if (k < 1) d[i] = d[i] * k; } x.putImageData(im, b.x0, b.y0);
}
/** Quanto si puo' rimpicciolire una maschera prima di sfumarla: una sfumatura larga non ha dettagli fini. */
export const coarse = s => { if (s < 6) return 1; const wide = k => (2 * Math.max(1, Math.round(s / k * .95)) + 1) * k, W = wide(1), hi = Math.min(16, Math.floor(s / 3)); let best = 1, d = 1e9; for (let k = Math.max(2, hi >> 1); k <= hi; k++) { const e = Math.abs(wide(k) - W); if (e <= d) { d = e; best = k; } } return best; }; // il passo che lascia la sfumatura larga uguale
/** Sfuma i valori m (w per h) di s pixel. k: passo della griglia su cui fare i conti. Ai bordi si ripete l'ultimo punto. */
export function haze(m, w, h, s, k = coarse(s)) {
  if (k < 2) return blur1(m, w, h, s); const W = Math.ceil(w / k), H = Math.ceil(h / k), q = new Float32Array(W * H), n = new Uint16Array(W * H); for (let y = 0; y < h; y++) { const Y = (y / k | 0) * W; for (let x = 0, c = 0, X = Y; x < w; x++) { q[X] += m[y * w + x]; n[X]++; if (++c === k) { c = 0; X++; } } } for (let i = 0; i < q.length; i++) q[i] /= n[i];
  const g = blur1(q, W, H, s / k), o = new Float32Array(w * h), at = (v, N) => { const t = Math.max(0, Math.min(N - 1, (v + .5) / k - .5)), a = t | 0; return [a, Math.min(N - 1, a + 1), t - a]; }, C = Array.from({ length: w }, (_, x) => at(x, W)), ca = Int32Array.from(C, c => c[0]), cb = Int32Array.from(C, c => c[1]), ct = Float32Array.from(C, c => c[2]), r = new Float32Array(W);
  for (let y = 0; y < h; y++) { const [a, b, t] = at(y, H); for (let x = 0; x < W; x++) r[x] = g[a * W + x] * (1 - t) + g[b * W + x] * t; for (let x = 0; x < w; x++) o[y * w + x] = r[ca[x]] + (r[cb[x]] - r[ca[x]]) * ct[x]; } return o;
}
/** Ammorbidisce una maschera gia' disegnata nel riquadro B della tela x. s: sfumatura in pixel. */
export function soften(x, B, s) { const w = B.x1 - B.x0, h = B.y1 - B.y0; if (!(w > 0 && h > 0)) return; const im = x.getImageData(B.x0, B.y0, w, h), d = im.data, m = new Uint8Array(w * h); for (let i = 0; i < m.length; i++) m[i] = d[i * 4 + 3]; const o = haze(m, w, h, s), p = new Uint32Array(d.buffer); for (let i = 0; i < m.length; i++) p[i] = (o[i] + .5) << 24; x.putImageData(im, B.x0, B.y0); }
/** Quanto si allarga una sfumatura; il riquadro va allineato alla griglia di coarse(), cosi' un pezzo ricalcolato combacia con il resto. */
export const spill = s => s > 0 ? Math.ceil(s * 3) + 2 : 0;
export const gridded = (B, s, w, h) => { const k = coarse(s); return { x0: Math.floor(B.x0 / k) * k, y0: Math.floor(B.y0 / k) * k, x1: Math.min(w, Math.ceil(B.x1 / k) * k), y1: Math.min(h, Math.ceil(B.y1 / k) * k) }; };

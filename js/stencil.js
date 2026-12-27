// Da un'immagine a uno stencil: contorni, nero pieno, puntinato, spessore delle linee. Senza interfaccia.
import { dotwork } from './line.js';
const DOT = 30; // blu dei puntini: a occhio e' lo stesso nero (15), ma il controllo del tratto li riconosce
/** Il punto e' ombra a puntini fatta dall'app? */
export const dotted = (d, i) => d[i * 4 + 2] > 21 && d[i * 4] < 20 && d[i * 4 + 1] < 20 && d[i * 4 + 3] > 60;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function blurF(a, w, h, s) { // sfocatura gaussiana, tre medie mobili
  const r = Math.max(1, Math.round(s * .95)), t = new Float32Array(a.length); a = Float32Array.from(a);
  for (let k = 0; k < 3; k++) { for (let y = 0; y < h; y++) { let q = 0; for (let x = -r; x <= r; x++) q += a[y * w + Math.min(w - 1, Math.max(0, x))]; for (let x = 0; x < w; x++) { t[y * w + x] = q / (2 * r + 1); q += a[y * w + Math.min(w - 1, x + r + 1)] - a[y * w + Math.max(0, x - r)]; } } for (let x = 0; x < w; x++) { let q = 0; for (let y = -r; y <= r; y++) q += t[Math.min(h - 1, Math.max(0, y)) * w + x]; for (let y = 0; y < h; y++) { a[y * w + x] = q / (2 * r + 1); q += t[Math.min(h - 1, y + r + 1) * w + x] - t[Math.max(0, y - r) * w + x]; } } } return a;
}
/** Da immagine a stencil. fx: { mode: orig | lines | black | dots, det 0..1, thick in pixel }. px: RGBA, cambiato sul posto. */
export function stencil(px, w, h, fx) {
  const n = w * h, u = Math.max(w, h) / 1000, a = new Float32Array(n); let dot = null;
  if (fx.mode === 'orig') for (let i = 0; i < n; i++) a[i] = px[i * 4 + 3] / 255;
  else {
    const L = new Float32Array(n); for (let i = 0; i < n; i++) { const o = px[i * 4 + 3] / 255; L[i] = (1 - o) + o * (.299 * px[i * 4] + .587 * px[i * 4 + 1] + .114 * px[i * 4 + 2]) / 255; }
    if (fx.mode === 'black') { const t = .25 + .5 * fx.det, B = blurF(L, w, h, 1.2 * u); for (let i = 0; i < n; i++) a[i] = 1 - smooth(t - .05, t + .05, B[i]); }
    else { const s = (3.4 - 2.5 * fx.det) * u, f = blurF(L, w, h, Math.max(.8, s)), g = blurF(L, w, h, Math.max(1.6, s * 2.2)), t = .05 - .038 * fx.det; for (let i = 0; i < n; i++) a[i] = Math.max(smooth(t * .5, t * 1.5, g[i] - f[i]), 1 - smooth(.1, .2, f[i])); // contorni piu' i neri gia' pieni
      if (fx.mode === 'dots') { const D = new Float32Array(n), k = .55 + .9 * fx.det; for (let i = 0; i < n; i++) D[i] = Math.min(1, k * Math.max(0, 1 - Math.max(f[i], L[i])) ** 1.25); const o = dotwork(D, w, h, Math.max(1.1, 1.5 * u)); dot = new Uint8Array(n); for (let i = 0; i < n; i++) if (o[i] > a[i]) { a[i] = o[i]; if (D[i] < .86) dot[i] = 1; } } }
  }
  if (fx.thick) { const r = Math.abs(fx.thick) * u, b = blurF(a, w, h, r), t = fx.thick > 0 ? .16 : .8; for (let i = 0; i < n; i++) a[i] = fx.thick > 0 ? Math.max(a[i], smooth(t - .1, t + .1, b[i])) : Math.min(a[i], smooth(t - .14, t + .14, b[i])); }
  if (fx.mode !== 'orig') for (let i = 0; i < n; i++) { px[i * 4] = px[i * 4 + 1] = 12; px[i * 4 + 2] = dot && dot[i] ? DOT : 15; px[i * 4 + 3] = a[i] * 255; }
  else { let q = [12, 12, 15]; for (let i = 0; i < n; i++) { if (px[i * 4 + 3] > 40) q = [px[i * 4], px[i * 4 + 1], px[i * 4 + 2]]; else if (a[i] > .02) for (let c = 0; c < 3; c++) px[i * 4 + c] = q[c]; px[i * 4 + 3] = a[i] * 255; } } return px;
}

// Calcoli sul disegno, senza interfaccia: distanze, riempimento, puntinato.
const FAR = 1e12;
/** Distanza al quadrato, in pixel, dal punto acceso piu' vicino (Felzenszwalb e Huttenlocher). */
export function dist2(on, w, h) {
  const f = new Float32Array(w * h), m = Math.max(w, h), a = new Float64Array(m), v = new Int32Array(m), z = new Float64Array(m + 1);
  const run = (n, at, step) => { for (let i = 0; i < n; i++) a[i] = f[at + i * step]; let k = 0; v[0] = 0; z[0] = -Infinity; z[1] = Infinity; for (let q = 1; q < n; q++) { let s; do { const p = v[k]; s = (a[q] + q * q - a[p] - p * p) / (2 * (q - p)); } while (s <= z[k] && --k >= 0); k++; v[k] = q; z[k] = s; z[k + 1] = Infinity; } k = 0; for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; const p = v[k]; f[at + q * step] = Math.min(FAR, (q - p) * (q - p) + a[p]); } };
  for (let i = 0; i < f.length; i++) f[i] = on[i] ? 0 : FAR; for (let x = 0; x < w; x++) run(h, x, w); for (let y = 0; y < h; y++) run(w, y * w, 1); return f;
}
/** Secchiello. wall: inchiostro 0..1. Chiude da solo le piccole aperture (fino a `seal` px per lato). Ritorna la maschera 0..1, o null se il contorno e' aperto o si tocca l'inchiostro. */
export function flood(wall, w, h, x, y, seal = 10) {
  x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= w || y >= h) return null; const at = y * w + x, ink = new Uint8Array(w * h); for (let i = 0; i < ink.length; i++) ink[i] = wall[i] > .5 ? 1 : 0; if (ink[at]) return null; const d = dist2(ink, w, h), st = new Int32Array(w * h);
  const go = lim => { const m = new Uint8Array(w * h); let n = 0; if (d[at] <= lim) return null; st[n++] = at; m[at] = 1; while (n) { const p = st[--n], X = p % w, Y = (p / w) | 0; if (!X || !Y || X === w - 1 || Y === h - 1) return null; for (const q of [p - 1, p + 1, p - w, p + w]) if (!m[q] && d[q] > lim) { m[q] = 1; st[n++] = q; } } return m; };
  for (const s of [0, 2, 4, 7, seal]) { const m = go(s * s); if (!m) continue; const e = dist2(m, w, h), o = new Float32Array(w * h), r = s + 1.6; for (let i = 0; i < o.length; i++) if (e[i] < (r + 1) ** 2 && (!s || e[i] <= 1 || d[i] <= (s + 1) ** 2)) o[i] = Math.min(1, r + .5 - Math.sqrt(e[i])); return o; } return null;
}
/** Puntinato: ombra 0..1 -> puntini tutti uguali, piu' fitti dove e' piu' scuro, nero pieno oltre `full`. r: raggio del puntino in pixel. La distanza oscilla di mezzo pixel, altrimenti le sfumature fanno gli scalini. */
export function dotwork(dark, w, h, r, full = .86) {
  const n = w * h, o = new Float32Array(n), busy = new Uint8Array(n), ord = new Uint32Array(n); let s = 1234567, k = 0; const R = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  for (let i = 0; i < n; i++) if (dark[i] >= full) o[i] = 1; else if (dark[i] > .05) ord[k++] = i; for (let i = k - 1; i > 0; i--) { const j = (R() * (i + 1)) | 0, t = ord[i]; ord[i] = ord[j]; ord[j] = t; }
  for (let i = 0; i < k; i++) { const p = ord[i]; if (busy[p]) continue; const x = p % w, y = (p / w) | 0, sp = r * Math.sqrt(2.19 / dark[p]) + R() - .5, S = Math.ceil(Math.max(sp, r + 1)); for (let b = -S; b <= S; b++) { const Y = y + b; if (Y < 0 || Y >= h) continue; for (let a = -S; a <= S; a++) { const X = x + a; if (X < 0 || X >= w) continue; const q = Math.sqrt(a * a + b * b), j = Y * w + X; if (q < sp) busy[j] = 1; const c = r + .5 - q; if (c > o[j]) o[j] = Math.min(1, c); } } } return o;
}

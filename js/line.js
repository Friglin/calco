// Calcoli sul tratto di uno stencil, senza interfaccia: controllo di linee e spazi, ispessimento, riempimento, puntinato.
const FAR = 1e12;
/** Distanza al quadrato, in pixel, dal punto acceso piu' vicino (Felzenszwalb e Huttenlocher). */
export function dist2(on, w, h) {
  const f = new Float32Array(w * h), m = Math.max(w, h), a = new Float64Array(m), v = new Int32Array(m), z = new Float64Array(m + 1);
  const run = (n, at, step) => { for (let i = 0; i < n; i++) a[i] = f[at + i * step]; let k = 0; v[0] = 0; z[0] = -Infinity; z[1] = Infinity; for (let q = 1; q < n; q++) { let s; do { const p = v[k]; s = (a[q] + q * q - a[p] - p * p) / (2 * (q - p)); } while (s <= z[k] && --k >= 0); k++; v[k] = q; z[k] = s; z[k + 1] = Infinity; } k = 0; for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; const p = v[k]; f[at + q * step] = Math.min(FAR, (q - p) * (q - p) + a[p]); } };
  for (let i = 0; i < f.length; i++) f[i] = on[i] ? 0 : FAR; for (let x = 0; x < w; x++) run(h, x, w); for (let y = 0; y < h; y++) run(w, y * w, 1); return f;
}
const not = m => { const o = new Uint8Array(m.length); for (let i = 0; i < o.length; i++) o[i] = m[i] ? 0 : 1; return o; };
/** Zone unite di una maschera: fn(elenco dei punti, riquadro) per ognuna. */
function blobs(m, w, h, fn) {
  const seen = new Uint8Array(m.length), st = new Int32Array(m.length);
  for (let i = 0; i < m.length; i++) if (m[i] && !seen[i]) { let n = 0, e = 0, x0 = w, x1 = 0, y0 = h, y1 = 0; st[n++] = i; seen[i] = 1; while (e < n) { const p = st[e++], x = p % w, y = (p / w) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const X = x + a, Y = y + b; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const q = Y * w + X; if (m[q] && !seen[q]) { seen[q] = 1; st[n++] = q; } } } fn(st.subarray(0, n), x0, y0, x1, y1); }
}
/** Parti di m piu' strette di `lim` pixel: quello che un pennello tondo di quel diametro non riesce a coprire. */
function narrow(m, w, h, lim) {
  const d = dist2(not(m), w, h), r = lim / 2, core = new Uint8Array(m.length); for (let i = 0; i < core.length; i++) core[i] = m[i] && Math.sqrt(d[i]) > r ? 1 : 0; // il bordo sta a mezzo pixel, piu' mezzo di tolleranza per le larghezze pari
  const e = dist2(core, w, h), out = new Uint8Array(m.length), R = (r + .75) ** 2; for (let i = 0; i < out.length; i++) out[i] = m[i] && e[i] > R ? 1 : 0; return { out, d };
}
/**
 * Controllo di uno stencil. ink: 1 dove c'e' inchiostro; mm: pixel per millimetro; line, gap: minimi in mm.
 * dots: dove l'inchiostro e' ombra a puntini fatta dall'app, che non va giudicata come una linea.
 * Ritorna le maschere thin e close, quanti punti deboli ci sono e `grow`, di quanto ingrandire perche' gli spazi passino (al massimo 3).
 */
export function review(ink, w, h, mm, { line = .3, gap = .8, dots = null } = {}) {
  const body = Uint8Array.from(ink), thin = new Uint8Array(ink.length), close = new Uint8Array(ink.length), bad = { thin: [], close: [] };
  let near = null; if (dots) { near = dist2(dots, w, h); for (let i = 0; i < body.length; i++) if (dots[i]) body[i] = 0; } const N2 = (gap * mm) ** 2;
  // Ombre a puntini di altri: dove macchie e buchi piccoli sono fitti (oltre 12 ogni 3 x 3 mm) e' una trama voluta, non un difetto.
  const C = Math.max(4, 3 * mm), cw = Math.ceil(w / C), ch = Math.ceil(h / C), few = new Uint16Array(cw * ch), cell = i => ((i / w / C) | 0) * cw + ((i % w) / C | 0), tiny = (p, x0, y0, x1, y1) => { const t = Math.max(x1 - x0, y1 - y0) < 1.1 * mm; if (t) few[cell(p[p.length >> 1])]++; return t; };
  blobs(not(body), w, h, tiny); blobs(Uint8Array.from(body), w, h, (p, ...b) => { if (tiny(p, ...b)) for (const i of p) body[i] = 0; });
  const lace = p => { let k = 0; for (const i of p) { if (near && near[i] <= N2) { k++; continue; } const c = cell(i), x = c % cw, y = (c / cw) | 0; let m = few[c]; for (const q of [x && c - 1, x < cw - 1 && c + 1, y && c - cw, y < ch - 1 && c + cw]) if (q !== false && few[q] > m) m = few[q]; if (m > 12) k++; } return k > p.length * .5; };
  if (line * mm >= 1.2) { const { out, d } = narrow(body, w, h, line * mm); blobs(out, w, h, (p, x0, y0, x1, y1) => { if (p.length < 5 * (line * mm) ** 2 || Math.max(x1 - x0, y1 - y0) < 1.5 * mm || lace(p)) return; let t = 0; for (const i of p) { thin[i] = 1; if (d[i] > t) t = d[i]; } bad.thin.push(1); }); }
  const bg = not(body), { out, d } = narrow(bg, w, h, gap * mm); // una punta di angolo si chiude sempre: conta solo un canale lungo o un buco tutto stretto
  blobs(out, w, h, (p, x0, y0, x1, y1) => { let open = false, t = 0; for (const i of p) { if (d[i] > t) t = d[i]; if (!open) { const x = i % w, y = (i / w) | 0; for (const q of [x && i - 1, x < w - 1 && i + 1, y && i - w, y < h - 1 && i + w]) if (q !== false && bg[q] && !out[q]) open = true; } } const hole = !open && p.length > .02 * mm * mm; if ((!hole && p.length < 3 * (gap * mm) ** 2) || lace(p)) return; for (const i of p) close[i] = 1; bad.close.push((2 * Math.sqrt(t) - 1) / mm); });
  const need = (l, lim) => { l.sort((a, b) => a - b); return l.length ? lim / Math.max(.05, l[Math.floor(l.length * .1)]) : 1; };
  return { thin, close, nThin: bad.thin.length, nClose: bad.close.length, grow: Math.min(3, Math.max(1, need(bad.close, gap))) };
}
/** Porta le linee sottili alla larghezza minima, in pixel; il resto non cambia. a: inchiostro 0..1, nuovo anche in uscita. */
export function thicken(a, w, h, lim) {
  const ink = new Uint8Array(a.length); for (let i = 0; i < ink.length; i++) ink[i] = a[i] > .3 ? 1 : 0; const { out, d } = narrow(ink, w, h, lim), mid = new Uint8Array(a.length), o = Float32Array.from(a);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (!out[i]) continue; const v = d[i]; if ((!x || !(d[i - 1] > v) || !(d[i + 1] > v)) && !(x && x < w - 1 && y && y < h - 1 && (d[i - 1] > v) + (d[i + 1] > v) + (d[i - w] > v) + (d[i + w] > v) > 1)) mid[i] = 1; }
  const e = dist2(mid, w, h), r = lim / 2 - .2; for (let i = 0; i < o.length; i++) if (e[i] < (r + 1) ** 2) o[i] = Math.max(o[i], Math.min(1, r + .5 - Math.sqrt(e[i]))); return o;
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
/** Quanta parte del disegno e' grigia (sfumature, non bordi): la carta termica stampa solo bianco o nero. */
export function greyShare(dark, w, h) { let g = 0, n = 0; for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) { const i = y * w + x, v = dark[i]; if (v < .1) continue; n++; if (v < .72 && Math.abs(dark[i - 2] - v) < .16 && Math.abs(dark[i + 2] - v) < .16 && Math.abs(dark[i - 2 * w] - v) < .16 && Math.abs(dark[i + 2 * w] - v) < .16) g++; } return n ? g / n : 0; }

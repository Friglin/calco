// Calcoli dell'editor, senza interfaccia: regolazioni, filtri, selezioni, lazo magnetico. Le immagini sono RGBA a 8 bit, le selezioni maschere 0..255.
import { dist2 } from './line.js';
export const clamp = (v, a = 0, b = 255) => v < a ? a : v > b ? b : v;
const lut = f => Uint8ClampedArray.from({ length: 256 }, (_, i) => f(i)), lum = (r, g, b) => .299 * r + .587 * g + .114 * b;

/* ---------- carta e inchiostro ---------- */
/** Mette l'immagine sulla carta bianca, sul posto. */
export function onWhite(d) { for (let i = 0; i < d.length; i += 4) { const a = d[i + 3] / 255; if (a === 1) continue; for (let c = 0; c < 3; c++) d[i + c] = Math.round(d[i + c] * a + 255 * (1 - a)); d[i + 3] = 255; } return d; }
/** Toglie la carta bianca, sul posto: rimesso sul bianco e' identico a prima. I quasi neri restano pieni. */
export function unwhite(d) {
  for (let i = 0; i < d.length; i += 4) {
    const t = d[i + 3]; if (t < 255) { if (!t) { d[i] = d[i + 1] = d[i + 2] = 0; continue; } for (let c = 0; c < 3; c++) d[i + c] = 255 + (d[i + c] - 255) * t / 255; } // il trasparente e' carta, non inchiostro nero
    const m = Math.min(d[i], d[i + 1], d[i + 2]); let a = Math.min(1, (1 - m / 255) / .94); if (a < .02) { d[i] = d[i + 1] = d[i + 2] = d[i + 3] = 0; continue; }
    a = Math.max(1, Math.round(a * 255)) / 255; for (let c = 0; c < 3; c++) d[i + c] = Math.round(clamp((d[i + c] - 255 * (1 - a)) / a)); d[i + 3] = a * 255;
  } return d;
}
/** Vero se il bordo dell'immagine e' bianco: allora il bianco e' la carta, non parte del disegno. */
export function whitePaper(d, w, h) { let n = 0, k = 0; const t = i => { n++; if (d[i * 4 + 3] < 20 || Math.min(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]) > 232) k++; }; for (let x = 0; x < w; x++) { t(x); t((h - 1) * w + x); } for (let y = 0; y < h; y++) { t(y * w); t(y * w + w - 1); } return k > n * .8; }

/* ---------- colore ---------- */
export function rgb2hsv(r, g, b) { r /= 255; g /= 255; b /= 255; const M = Math.max(r, g, b), m = Math.min(r, g, b), c = M - m; const h = !c ? 0 : M === r ? ((g - b) / c + 6) % 6 : M === g ? (b - r) / c + 2 : (r - g) / c + 4; return [h * 60, M ? c / M : 0, M]; }
export function hsv2rgb(h, s, v) { const f = n => { const k = (n + h / 60) % 6; return Math.round(255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1)))); }; return [f(5), f(3), f(1)]; }
function rgb2hsl(r, g, b) { r /= 255; g /= 255; b /= 255; const M = Math.max(r, g, b), m = Math.min(r, g, b), c = M - m, l = (M + m) / 2, h = !c ? 0 : M === r ? ((g - b) / c + 6) % 6 : M === g ? (b - r) / c + 2 : (r - g) / c + 4; return [h * 60, c ? c / (1 - Math.abs(2 * l - 1)) : 0, l]; }
function hsl2rgb(h, s, l) { const a = s * Math.min(l, 1 - l), f = n => { const k = (n + h / 30) % 12; return 255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))); }; return [f(0), f(8), f(4)]; }
export const hex = c => '#' + c.map(v => clamp(Math.round(v)).toString(16).padStart(2, '0')).join('');
export function unhex(s) { s = String(s).trim().replace(/^#/, ''); if (/^[0-9a-f]{3}$/i.test(s)) s = [...s].map(c => c + c).join(''); return /^[0-9a-f]{6}$/i.test(s) ? [0, 2, 4].map(i => parseInt(s.slice(i, i + 2), 16)) : null; }

/** Curva morbida e senza rimbalzi che passa per i punti [[x, y]], 0..255 (Fritsch e Carlson). */
export function curve(P) {
  P = [...P].sort((a, b) => a[0] - b[0]); const n = P.length; if (n < 2) return lut(i => n ? P[0][1] : i); const d = [], m = []; for (let i = 0; i < n - 1; i++) d.push((P[i + 1][1] - P[i][1]) / Math.max(1e-6, P[i + 1][0] - P[i][0]));
  m[0] = d[0]; m[n - 1] = d[n - 2]; for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2; for (let i = 0; i < n - 1; i++) if (!d[i]) m[i] = m[i + 1] = 0; else { const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b; if (s > 9) { const t = 3 / Math.sqrt(s); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; } }
  return lut(x => { if (x <= P[0][0]) return P[0][1]; if (x >= P[n - 1][0]) return P[n - 1][1]; let i = 0; while (x > P[i + 1][0]) i++; const h = P[i + 1][0] - P[i][0], t = (x - P[i][0]) / h, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * P[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (3 * t2 - 2 * t3) * P[i + 1][1] + (t3 - t2) * h * m[i + 1]; });
}
const LEV = { b: 0, g: 1, w: 255, ob: 0, ow: 255 }, levels = q => { q = { ...LEV, ...q }; return lut(i => { const t = clamp((i - q.b) / Math.max(1, q.w - q.b), 0, 1) ** (1 / q.g); return q.ob + t * (q.ow - q.ob); }); }, chain = (a, b) => lut(i => b[a[i]]);
/** Regolazioni. p: [chiave, nome, minimo, massimo, partenza, passo]; lut(p): una tabella, o tre; run(p, d): sul posto. */
export const ADJ = {
  lum: { name: 'Luminosità/contrasto', p: [['b', 'Luminosità', -150, 150, 0], ['c', 'Contrasto', -50, 100, 0]], lut: ({ b, c }) => { const k = c < 0 ? 1 + c / 100 : 1 / (1 - c * .0085); return lut(i => (i - 127.5) * k + 127.5 + b * .7); } },
  lev: { name: 'Livelli', p: [], init: () => ({ ch: { rgb: { ...LEV }, r: { ...LEV }, g: { ...LEV }, b: { ...LEV } } }), lut: ({ ch }) => { const m = levels(ch.rgb); return [ch.r, ch.g, ch.b].map(q => chain(levels(q), m)); } },
  cur: { name: 'Curve', p: [], init: () => ({ ch: { rgb: [[0, 0], [255, 255]], r: [[0, 0], [255, 255]], g: [[0, 0], [255, 255]], b: [[0, 0], [255, 255]] } }), lut: ({ ch }) => { const m = curve(ch.rgb); return [ch.r, ch.g, ch.b].map(q => chain(curve(q), m)); } },
  exp: { name: 'Esposizione', p: [['e', 'Esposizione', -5, 5, 0, .05], ['o', 'Scostamento', -.5, .5, 0, .005], ['g', 'Correzione gamma', .1, 4, 1, .01]], lut: ({ e, o, g }) => lut(i => 255 * Math.max(0, ((i / 255) ** 2.2 * 2 ** e + o)) ** (1 / 2.2 / g)) },
  vib: { name: 'Vividezza', p: [['v', 'Vividezza', -100, 100, 0], ['s', 'Saturazione', -100, 100, 0]], run({ v, s }, d) { for (let i = 0; i < d.length; i += 4) { const r = d[i], g = d[i + 1], b = d[i + 2], M = Math.max(r, g, b), m = Math.min(r, g, b), sat = M ? (M - m) / M : 0, k = (1 + s / 100) * (1 + v / 100 * (v > 0 ? 1 - sat : 1)), y = lum(r, g, b); d[i] = y + (r - y) * k; d[i + 1] = y + (g - y) * k; d[i + 2] = y + (b - y) * k; } } },
  hue: { name: 'Tonalità/saturazione', p: [['h', 'Tonalità', -180, 180, 0], ['s', 'Saturazione', -100, 100, 0], ['l', 'Luminosità', -100, 100, 0], ['c', 'Colora', 0, 1, 0, 'check']], run({ h, s, l, c }, d) { for (let i = 0; i < d.length; i += 4) { let [H, S, L] = rgb2hsl(d[i], d[i + 1], d[i + 2]); if (c) { H = (h + 360) % 360; S = clamp(.5 + s / 200, 0, 1); } else { H = (H + h + 360) % 360; S = clamp(s > 0 ? S / Math.max(.02, 1 - s / 100) : S * (1 + s / 100), 0, 1); } L = l < 0 ? L * (1 + l / 100) : L + (1 - L) * l / 100; [d[i], d[i + 1], d[i + 2]] = hsl2rgb(H, S, L); } } },
  bal: { name: 'Bilanciamento colore', p: [...[['s', 'Ombre'], ['m', 'Mezzitoni'], ['a', 'Luci']].flatMap(([k, t]) => [[k + 'r', `${t}: ciano – rosso`, -100, 100, 0], [k + 'g', `${t}: magenta – verde`, -100, 100, 0], [k + 'b', `${t}: giallo – blu`, -100, 100, 0]])], lut: p => ['r', 'g', 'b'].map(c => lut(i => { const t = i / 255, s = (1 - t) ** 2, a = t * t, m = 1 - Math.abs(2 * t - 1); return i + .6 * (p['s' + c] * s + p['m' + c] * m + p['a' + c] * a); })) },
  bw: { name: 'Bianco e nero', p: [['r', 'Rossi', -200, 300, 40], ['y', 'Gialli', -200, 300, 60], ['g', 'Verdi', -200, 300, 40], ['c', 'Ciano', -200, 300, 60], ['b', 'Blu', -200, 300, 20], ['m', 'Magenta', -200, 300, 80]], run(p, d) { const K = [p.r, p.y, p.g, p.c, p.b, p.m]; for (let i = 0; i < d.length; i += 4) { const r = d[i], g = d[i + 1], b = d[i + 2], M = Math.max(r, g, b), m = Math.min(r, g, b); let v = m; if (M > m) { const h = rgb2hsv(r, g, b)[0] / 60, j = Math.floor(h) % 6, f = h - Math.floor(h); v = m + (M - m) * (K[j] * (1 - f) + K[(j + 1) % 6] * f) / 100; } d[i] = d[i + 1] = d[i + 2] = v; } } },
  inv: { name: 'Inverti', p: [], lut: () => lut(i => 255 - i) },
  pos: { name: 'Posterizza', p: [['n', 'Livelli', 2, 32, 4]], lut: ({ n }) => lut(i => Math.round(Math.min(n - 1, Math.floor(i / 256 * n)) * 255 / (n - 1))) },
  thr: { name: 'Soglia', p: [['t', 'Livello di soglia', 1, 255, 128]], run({ t }, d) { for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = lum(d[i], d[i + 1], d[i + 2]) >= t ? 255 : 0; } },
  map: { name: 'Mappa sfumatura', p: [['a', 'Ombre', 0, 0, '#101014', 'color'], ['z', 'Luci', 0, 0, '#ffffff', 'color']], run({ a, z }, d) { const A = unhex(a) || [0, 0, 0], Z = unhex(z) || [255, 255, 255]; for (let i = 0; i < d.length; i += 4) { const t = lum(d[i], d[i + 1], d[i + 2]) / 255; for (let c = 0; c < 3; c++) d[i + c] = A[c] + (Z[c] - A[c]) * t; } } }
};
export const start = k => ADJ[k].init ? ADJ[k].init() : Object.fromEntries(ADJ[k].p.map(q => [q[0], q[4]]));
/** Applica una regolazione sul posto. ink: il trasparente e' carta bianca, quindi le ombre stanno nella trasparenza. */
export function adjust(d, kind, p, ink = false) {
  const A = ADJ[kind]; if (ink) onWhite(d); if (A.lut) { const L = A.lut(p), [R, G, B] = Array.isArray(L) ? L : [L, L, L]; for (let i = 0; i < d.length; i += 4) { d[i] = R[d[i]]; d[i + 1] = G[d[i + 1]]; d[i + 2] = B[d[i + 2]]; } } else A.run(p, d); return ink ? unwhite(d) : d;
}
/** Quanti punti per ogni tono, 256 caselle, sulla carta bianca. ch: rgb, r, g, b. */
export function histogram(d, ch = 'rgb') { const H = new Uint32Array(256), c = { r: 0, g: 1, b: 2 }[ch]; for (let i = 0; i < d.length; i += 4) { const a = d[i + 3] / 255; if (a < .02) continue; const v = c === undefined ? lum(d[i], d[i + 1], d[i + 2]) : d[i + c]; H[Math.round(v * a + 255 * (1 - a))]++; } return H; }

/* ---------- filtri ---------- */
/** Sfocatura gaussiana (tre medie mobili) su un canale. */
export function blur1(a, w, h, s) {
  if (s < .3) return Float32Array.from(a); const r = Math.max(1, Math.round(s * .95)), t = new Float32Array(a.length), k = 1 / (2 * r + 1); a = Float32Array.from(a);
  for (let n = 0; n < 3; n++) { for (let y = 0; y < h; y++) { let q = 0; const o = y * w; for (let x = -r; x <= r; x++) q += a[o + Math.min(w - 1, Math.max(0, x))]; for (let x = 0; x < w; x++) { t[o + x] = q * k; q += a[o + Math.min(w - 1, x + r + 1)] - a[o + Math.max(0, x - r)]; } } for (let x = 0; x < w; x++) { let q = 0; for (let y = -r; y <= r; y++) q += t[Math.min(h - 1, Math.max(0, y)) * w + x]; for (let y = 0; y < h; y++) { a[y * w + x] = q * k; q += t[Math.min(h - 1, y + r + 1) * w + x] - t[Math.max(0, y - r) * w + x]; } } } return a;
}
function split(d) { const n = d.length / 4, o = [0, 1, 2, 3].map(() => new Float32Array(n)); for (let i = 0; i < n; i++) { const a = d[i * 4 + 3] / 255; for (let c = 0; c < 3; c++) o[c][i] = d[i * 4 + c] * a; o[3][i] = a * 255; } return o; }
function join4(o, d) { for (let i = 0; i < o[3].length; i++) { const a = clamp(o[3][i]); d[i * 4 + 3] = a; if (a > .5) for (let c = 0; c < 3; c++) d[i * 4 + c] = o[c][i] * 255 / a; } return d; }
/** Filtri: run(d, w, h, p) sul posto. */
export const FILTERS = {
  gauss: { name: 'Controllo sfocatura', p: [['r', 'Raggio', .5, 60, 3, .5]], run: (d, w, h, { r }) => join4(split(d).map(c => blur1(c, w, h, r)), d) },
  unsharp: { name: 'Maschera di contrasto', p: [['a', 'Fattore', 10, 400, 120], ['r', 'Raggio', .5, 20, 2, .5], ['t', 'Soglia', 0, 60, 2]], run(d, w, h, { a, r, t }) { const s = split(d), b = s.slice(0, 3).map(c => blur1(c, w, h, r)); for (let c = 0; c < 3; c++) for (let i = 0; i < s[c].length; i++) { const q = s[c][i] - b[c][i]; if (Math.abs(q) > t) s[c][i] = clamp(s[c][i] + q * a / 100, 0, s[3][i]); } return join4(s, d); } },
  noise: { name: 'Aggiungi disturbo', p: [['a', 'Fattore', 1, 100, 15], ['m', 'Monocromatico', 0, 1, 1, 'check']], run(d, w, h, { a, m }) { let s = 7; const R = () => (s = (s * 16807) % 2147483647) / 2147483647 - .5; for (let i = 0; i < d.length; i += 4) { const q = R(); for (let c = 0; c < 3; c++) d[i + c] += (m ? q : R()) * a * 2.55; } return d; } },
  median: { name: 'Mediana', p: [['r', 'Raggio', 1, 4, 1]], run(d, w, h, { r }) { const s = Uint8ClampedArray.from(d), v = new Uint8Array((2 * r + 1) ** 2); for (let c = 0; c < 4; c++) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let n = 0; for (let b = -r; b <= r; b++) { const Y = clamp(y + b, 0, h - 1) * w; for (let a = -r; a <= r; a++) v[n++] = s[(Y + clamp(x + a, 0, w - 1)) * 4 + c]; } v.sort(); d[(y * w + x) * 4 + c] = v[n >> 1]; } return d; } },
  edges: { name: 'Trova bordi', p: [], run(d, w, h) { const g = new Float32Array(w * h); for (let i = 0; i < g.length; i++) g[i] = lum(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const a = (X, Y) => g[clamp(Y, 0, h - 1) * w + clamp(X, 0, w - 1)], gx = a(x + 1, y - 1) + 2 * a(x + 1, y) + a(x + 1, y + 1) - a(x - 1, y - 1) - 2 * a(x - 1, y) - a(x - 1, y + 1), gy = a(x - 1, y + 1) + 2 * a(x, y + 1) + a(x + 1, y + 1) - a(x - 1, y - 1) - 2 * a(x, y - 1) - a(x + 1, y - 1), i = (y * w + x) * 4; d[i] = d[i + 1] = d[i + 2] = 255 - Math.hypot(gx, gy); } return d; } },
  specks: { name: 'Togli macchie e puntini', p: [['n', 'Più piccoli di, in pixel', 2, 60, 8]], run(d, w, h, { n }) { const m = new Uint8Array(w * h); for (let i = 0; i < m.length; i++) m[i] = d[i * 4 + 3] > 20 && lum(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]) * d[i * 4 + 3] / 255 + 255 - d[i * 4 + 3] < 235 ? 1 : 0; const seen = new Uint8Array(m.length), st = new Int32Array(m.length); for (let i = 0; i < m.length; i++) if (m[i] && !seen[i]) { let k = 0, e = 0, x0 = w, x1 = 0, y0 = h, y1 = 0; st[k++] = i; seen[i] = 1; while (e < k) { const p = st[e++], x = p % w, y = (p / w) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const X = x + a, Y = y + b, q = Y * w + X; if (X >= 0 && Y >= 0 && X < w && Y < h && m[q] && !seen[q]) { seen[q] = 1; st[k++] = q; } } } if (Math.max(x1 - x0, y1 - y0) + 1 < n) for (let b = Math.max(0, y0 - 2); b <= Math.min(h - 1, y1 + 2); b++) for (let a = Math.max(0, x0 - 2); a <= Math.min(w - 1, x1 + 2); a++) { const q = b * w + a; let mine = !m[q]; if (!mine) for (let j = 0; j < k && !mine; j++) mine = st[j] === q; if (mine && !near(m, st, k, w, h, a, b)) d[q * 4] = d[q * 4 + 1] = d[q * 4 + 2] = 255; } } return d; } }
};
/** C'e' un altro segno, diverso dalla macchia st[0..k], a contatto con il punto? Allora non si tocca. */
function near(m, st, k, w, h, x, y) { for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const X = x + a, Y = y + b, q = Y * w + X; if (X < 0 || Y < 0 || X >= w || Y >= h || !m[q]) continue; let mine = false; for (let j = 0; j < k; j++) if (st[j] === q) { mine = true; break; } if (!mine) return true; } return false; }

/* ---------- selezioni ---------- */
const diff = (d, i, r, g, b, a) => { const q = d[i + 3]; if (q < 8 && a < 8) return 0; return Math.max(Math.abs(d[i] - r), Math.abs(d[i + 1] - g), Math.abs(d[i + 2] - b), Math.abs(q - a)); };
/** Bacchetta magica: punti di colore simile a quello toccato. all: anche quelli non collegati. */
export function wand(d, w, h, x, y, { tol = 32, all = false, aa = true } = {}) {
  x |= 0; y |= 0; if (x < 0 || y < 0 || x >= w || y >= h) return null; const o = new Uint8Array(w * h), k = (y * w + x) * 4, R = d[k], G = d[k + 1], B = d[k + 2], A = d[k + 3], hit = i => diff(d, i * 4, R, G, B, A) <= tol;
  if (all) { for (let i = 0; i < o.length; i++) if (hit(i)) o[i] = 255; } else { const st = [y * w + x]; while (st.length) { const p = st.pop(); if (o[p] || !hit(p)) continue; const Y = (p / w) | 0; let a = p % w, z = a; while (a > 0 && !o[Y * w + a - 1] && hit(Y * w + a - 1)) a--; while (z < w - 1 && !o[Y * w + z + 1] && hit(Y * w + z + 1)) z++; let up = false, dn = false; for (let X = a; X <= z; X++) { const i = Y * w + X; o[i] = 255; if (Y) { const v = !o[i - w] && hit(i - w); if (v && !up) st.push(i - w); up = v; } if (Y < h - 1) { const v = !o[i + w] && hit(i + w); if (v && !dn) st.push(i + w); dn = v; } } } }
  return aa ? soften(o, w, h) : o;
}
/** Bordo ammorbidito di un pixel verso l'esterno: riempiendo non resta un alone chiaro. */
export function soften(m, w, h) { const o = Uint8Array.from(m); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (m[i]) continue; let k = 0; if (x && m[i - 1]) k++; if (x < w - 1 && m[i + 1]) k++; if (y && m[i - w]) k++; if (y < h - 1 && m[i + w]) k++; if (k) o[i] = Math.min(200, 90 + k * 40); } return o; }
/** Selezione rapida: dal cerchio passato col pennello si allarga ai punti vicini di colore simile. */
export function quick(d, w, h, x, y, r, { tol = 28, reach = 2.2 } = {}) {
  const o = new Uint8Array(w * h), R = Math.max(2, r), st = []; let n = 0, m = [0, 0, 0, 0]; const in0 = (a, b) => a >= 0 && b >= 0 && a < w && b < h, C = R * .5; for (let b = Math.floor(y - C); b <= y + C; b++) for (let a = Math.floor(x - C); a <= x + C; a++) if (in0(a, b) && (a - x) ** 2 + (b - y) ** 2 <= C * C) { const i = (b * w + a) * 4; for (let c = 0; c < 4; c++) m[c] += d[i + c]; n++; st.push(b * w + a); }
  if (!n) return o; m = m.map(v => v / n); const L = (R * reach) ** 2; const seen = new Uint8Array(w * h); while (st.length) { const p = st.pop(); if (seen[p]) continue; seen[p] = 1; const X = p % w, Y = (p / w) | 0, q = (X - x) ** 2 + (Y - y) ** 2; if (q > L || diff(d, p * 4, ...m) > (q <= R * R ? tol * 1.6 : tol)) continue; o[p] = 255; if (X) st.push(p - 1); if (X < w - 1) st.push(p + 1); if (Y) st.push(p - w); if (Y < h - 1) st.push(p + w); } return o;
}
/** Unisce due selezioni. how: new, add, sub, and. Una selezione vuota torna null. */
export function combine(a, b, how) { let o; if (how === 'new' || !a) o = how === 'sub' || how === 'and' ? null : b; else { o = new Uint8Array(a.length); for (let i = 0; i < o.length; i++) o[i] = how === 'add' ? Math.max(a[i], b[i]) : how === 'sub' ? Math.min(a[i], 255 - b[i]) : Math.min(a[i], b[i]); } return o && o.some(v => v) ? o : null; }
export const invert = m => { const o = new Uint8Array(m.length); for (let i = 0; i < o.length; i++) o[i] = 255 - m[i]; return o.some(v => v) ? o : null; };
/** Allarga (r > 0) o restringe (r < 0) una selezione. Il bordo del foglio non conta come fuori. */
export function grow(m, w, h, r) { const on = new Uint8Array(m.length), R = Math.abs(r); for (let i = 0; i < on.length; i++) on[i] = r > 0 ? m[i] > 127 : m[i] <= 127; const d = dist2(on, w, h), o = new Uint8Array(m.length); for (let i = 0; i < o.length; i++) { const v = clamp(R + 1 - Math.sqrt(d[i]), 0, 1); o[i] = r > 0 ? Math.max(m[i], v * 255) : Math.min(m[i], (1 - v) * 255); } return o.some(v => v) ? o : null; }
export const feather = (m, w, h, r) => { const o = Uint8Array.from(blur1(m, w, h, r), v => clamp(Math.round(v))); return o.some(v => v > 1) ? o : null; };
export const round = (m, w, h, r) => { const b = blur1(m, w, h, r), o = Uint8Array.from(b, v => clamp((v - 127.5) * 4 + 127.5)); return o.some(v => v) ? o : null; };
export function rim(m, w, h, r) { const a = grow(m, w, h, r / 2), b = grow(m, w, h, -r / 2); return combine(a, b || new Uint8Array(m.length), 'sub'); }
export function boxOf(m, w, h, t = 0) { let x0 = w, y0 = h, x1 = -1, y1 = -1; for (let y = 0; y < h; y++) { const o = y * w; let a = 0; while (a < w && m[o + a] <= t) a++; if (a === w) continue; let z = w - 1; while (m[o + z] <= t) z--; if (a < x0) x0 = a; if (z > x1) x1 = z; if (y < y0) y0 = y; y1 = y; } return x1 < 0 ? null : { x0, y0, x1: x1 + 1, y1: y1 + 1 }; }
/** Contorno di una selezione: tratti orizzontali e verticali [x0, y0, x1, y1, ...]. */
export function outline(m, w, h) {
  const o = [], b = boxOf(m, w, h, 127); if (!b) return o; const on = (x, y) => x >= 0 && y >= 0 && x < w && y < h && m[y * w + x] > 127;
  for (let y = b.y0; y <= b.y1; y++) { let s = -1, k = 0; for (let x = b.x0; x <= b.x1; x++) { const q = x < b.x1 ? on(x, y) - on(x, y - 1) : 0; if (q !== k) { if (k) o.push(s, y, x, y); s = x; k = q; } } }
  for (let x = b.x0; x <= b.x1; x++) { let s = -1, k = 0; for (let y = b.y0; y <= b.y1; y++) { const q = y < b.y1 ? on(x, y) - on(x - 1, y) : 0; if (q !== k) { if (k) o.push(x, s, x, y); s = y; k = q; } } } return o;
}
/** Lazo magnetico: il cammino fra due punti che segue meglio i bordi. dark: scurezza 0..255 del foglio. Lavora nel riquadro attorno ai due punti. */
export function wire(dark, w, h, ax, ay, bx, by, pad = 24) {
  ax = clamp(Math.round(ax), 0, w - 1); bx = clamp(Math.round(bx), 0, w - 1); ay = clamp(Math.round(ay), 0, h - 1); by = clamp(Math.round(by), 0, h - 1); const x0 = Math.max(0, Math.min(ax, bx) - pad), y0 = Math.max(0, Math.min(ay, by) - pad), W = Math.min(w, Math.max(ax, bx) + pad + 1) - x0, H = Math.min(h, Math.max(ay, by) + pad + 1) - y0; if (W * H > 260000) return [[ax, ay], [bx, by]];
  const g = (x, y) => { x += x0; y += y0; const p = (X, Y) => dark[clamp(Y, 0, h - 1) * w + clamp(X, 0, w - 1)]; return Math.min(1, Math.hypot(p(x + 1, y) - p(x - 1, y), p(x, y + 1) - p(x, y - 1)) / 200); }, cost = new Float32Array(W * H); for (let i = 0; i < cost.length; i++) cost[i] = .04 + (1 - g(i % W, (i / W) | 0)) ** 2;
  const D = new Float32Array(W * H).fill(Infinity), P = new Int32Array(W * H).fill(-1), done = new Uint8Array(W * H), B = [], put = (i, v) => { const k = (v * 16) | 0; (B[k] ||= []).push(i); }, s = (ay - y0) * W + ax - x0, e = (by - y0) * W + bx - x0; D[s] = 0; put(s, 0);
  for (let k = 0; k < B.length; k++) { const l = B[k]; if (!l) continue; for (let q = 0; q < l.length; q++) { const i = l[q]; if (done[i]) continue; done[i] = 1; if (i === e) { k = B.length; break; } const x = i % W, y = (i / W) | 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const X = x + a, Y = y + b, j = Y * W + X; if ((!a && !b) || X < 0 || Y < 0 || X >= W || Y >= H || done[j]) continue; const v = D[i] + cost[j] * (a && b ? 1.414 : 1); if (v < D[j]) { D[j] = v; P[j] = i; put(j, v); } } } }
  const o = []; for (let i = e; i >= 0; i = P[i]) { o.push([i % W + x0, ((i / W) | 0) + y0]); if (i === s) break; } return o.reverse();
}

/* ---------- pennelli che cambiano i pixel ---------- */
// Contrasta resta fra i toni dei vicini: i bordi si fanno netti senza aloni, anche ripassando.
/** Un colpo di sfoca, contrasta, scherma, brucia o spugna su un riquadro w x h centrato in (cx, cy). k(x, y): forza 0..1. */
export function dab(d, w, h, kind, k, v) {
  const s = /blur|sharp/.test(kind) ? Uint8ClampedArray.from(d) : null;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const f = k(x, y) * v; if (f <= .002) continue; const i = (y * w + x) * 4;
    if (s) { const m = [0, 0, 0, 0], lo = [255, 255, 255, 255], hi = [0, 0, 0, 0], keep = kind === 'sharp'; let n = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const X = x + a, Y = y + b; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const j = (Y * w + X) * 4, q = s[j + 3]; for (let c = 0; c < 3; c++) m[c] += s[j + c] * q; m[3] += q; n++; if (keep) for (let c = q ? 0 : 3; c < 4; c++) { const t = s[j + c]; if (t < lo[c]) lo[c] = t; if (t > hi[c]) hi[c] = t; } } const A = m[3] / n, a0 = s[i + 3], sg = kind === 'blur' ? 1 : -1.2, fit = (t, c) => keep ? Math.min(hi[c], Math.max(lo[c], t)) : clamp(t), a1 = fit(a0 + sg * (A - a0) * f, 3); for (let c = 0; c < 3; c++) { const q = m[3] ? m[c] / m[3] : 0; if (a1 > .5) d[i + c] = a0 ? fit(s[i + c] + sg * (q - s[i + c]) * f, c) : q; } d[i + 3] = a1; continue; }
    const a = d[i + 3]; if (!a) continue; if (kind === 'dodge' || kind === 'burn') { const l = lum(d[i], d[i + 1], d[i + 2]) / 255; if (kind === 'dodge') { if (l < .3) d[i + 3] = a * (1 - f * .5); for (let c = 0; c < 3; c++) d[i + c] += (255 - d[i + c]) * f * .4 * Math.min(1, .15 + 2 * l); } else { for (let c = 0; c < 3; c++) d[i + c] *= 1 - f * .5; if (a < 255 && l < .5) d[i + 3] = a + (255 - a) * f * .5; } } else { const q = lum(d[i], d[i + 1], d[i + 2]), m = kind === 'desat' ? 1 - f : 1 + f; for (let c = 0; c < 3; c++) d[i + c] = q + (d[i + c] - q) * m; }
  } return d;
}
/** Sfumino: buf conserva il colore trascinato (premoltiplicato), stesso riquadro. */
export function smudge(d, buf, k, v) { for (let i = 0, n = d.length / 4, w = Math.sqrt(n) | 0; i < n; i++) { const f = k(i % w, (i / w) | 0), j = i * 4, a = d[j + 3] / 255; const A = a + (buf[j + 3] - a) * f * v, C = [0, 1, 2].map(c => d[j + c] * a + (buf[j + c] - d[j + c] * a) * f * v); if (f > .002) { d[j + 3] = A * 255; if (A > .003) for (let c = 0; c < 3; c++) d[j + c] = C[c] / A; } buf[j + 3] = A; for (let c = 0; c < 3; c++) buf[j + c] = C[c]; } }
export const takeUp = d => { const b = new Float32Array(d.length); for (let i = 0; i < d.length; i += 4) { const a = d[i + 3] / 255; for (let c = 0; c < 3; c++) b[i + c] = d[i + c] * a; b[i + 3] = a; } return b; };

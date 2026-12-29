// Stencil su carta: quanto sono grandi i fogli, come ci si dispongono i disegni e come si disegnano. Tutto in millimetri. La finestra e' in js/printer.js.
import { canvas } from './designs.js';
/** Carte: nome, larghezza e altezza in mm. "own" e' quella scritta a mano (rotoli e carte da stencil). */
export const PAPERS = { a4: ['A4', 210, 297], a3: ['A3', 297, 420], a5: ['A5', 148, 210], letter: ['Lettera USA', 215.9, 279.4], legal: ['Legal USA', 215.9, 355.6], own: ['Su misura', 210, 297] };
/** Come si parte. size: 'real' misura vera, 'fit' riempie il foglio, 'pct' scala a mano; x, y: angolo del disegno dal bordo del foglio, se non e' al centro. */
export const START = { paper: 'a4', ow: 210, oh: 297, turn: 'auto', margin: 10, size: 'real', pct: 100, copies: 1, gang: true, center: true, x: 0, y: 0, line: true, label: false, crop: false, mid: false, lap: 10, color: 'color', pages: '' };
const num = (v, a, b, d) => typeof v === 'number' && Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d, FOOT = 8;
/** Rimette in regola le scelte salvate. Misura, posizione, copie e fogli scelti non si ricordano: cambiano da un disegno all'altro. */
export function tidy(o) {
  o = o && typeof o === 'object' ? { ...o } : {}; if (!(o.v >= 2)) delete o.label; /* prima la scritta c'era sempre: ora solo se la si chiede */ const one = (k, l) => l.includes(o[k]) ? o[k] : START[k], on = k => typeof o[k] === 'boolean' ? o[k] : START[k];
  return { ...START, paper: one('paper', Object.keys(PAPERS)), ow: num(o.ow, 50, 610, 210), oh: num(o.oh, 50, 1500, 297), turn: one('turn', ['auto', 'tall', 'wide']), margin: one('margin', [0, 5, 10, 20]), gang: on('gang'), line: on('line'), label: on('label'), crop: on('crop'), mid: on('mid'), lap: one('lap', [5, 10, 15, 20]), color: one('color', ['color', 'gray']) };
}
/** Il foglio e lo spazio dove si puo' disegnare: M margine, w e h lo spazio utile (sotto resta posto per la riga di controllo e le scritte), base = altezza del margine in basso. */
export function room(o = START) {
  let [, W, H] = PAPERS[o.paper]; if (o.paper === 'own') [W, H] = [o.ow, o.oh]; if (o.turn !== 'auto' && (o.turn === 'wide') !== W > H) [W, H] = [H, W];
  const M = Math.min(o.margin, W / 4, H / 4), foot = o.line || o.label ? FOOT : 0, base = foot ? Math.max(M, 6) : M; return { W, H, M, base, foot, w: W - 2 * M, h: H - M - base - foot };
}
const count = (len, room, lap) => len <= room + 1e-6 ? 1 : Math.ceil((len - lap) / (room - lap) - 1e-9);
/** Come si dispone un disegno di w x h mm: quante colonne e righe, e se conviene girarlo di 90 gradi. */
export function layout(w, h, o = START) {
  const R = room(o), lap = Math.min(o.lap, R.w / 3, R.h / 3), f = (w, h) => ({ cols: count(w, R.w, lap), rows: count(h, R.h, lap) }), p = f(w, h), q = f(h, w), turn = o.turn === 'auto' && q.cols * q.rows < p.cols * p.rows, s = turn ? q : p; return { ...s, turn, n: s.cols * s.rows, room: [R.w, R.h], lap };
}
/** Quanto ingrandire se la riga di 5 cm esce dalla stampante lunga `cm`; fuori da un errore credibile (15%) non si corregge. */
export const printerFix = cm => cm > 4.25 && cm < 5.75 ? 5 / cm : 1;
/** Pixel per millimetro: 12 (305 dpi) finche' i fogli sono pochi, poi meno, per stare sotto i 100 MB circa anche su un telefono; un foglio solo non supera i 16 milioni di pixel, il limite dell'iPhone. */
export const density = (n, area = 210 * 297) => Math.min(12, Math.sqrt(25e6 / (n * area)), Math.sqrt(16e6 / area));
/** Si riesce a stampare: non troppi fogli e abbastanza nitidi (almeno 100 dpi). */
export const fits = (n, R) => n > 0 && n <= 16 && density(n, R.W * R.H) >= 3.9;
const GAP = 8;
/** Mette piu' disegni uno accanto all'altro, a righe. Ritorna i fogli, ognuno con i suoi riquadri. */
function shelves(list, R) {
  const out = []; let page = null, x = 0, y = 0, row = 0; const fresh = () => { out.push(page = []); x = y = row = 0; };
  for (const b of [...list].sort((a, b) => b.bh - a.bh)) { if (!page) fresh(); if (x && x + b.bw > R.w + 1e-6) { x = 0; y += row + GAP; row = 0; } if (y && y + b.bh > R.h + 1e-6) fresh(); page.push({ ...b, x, y }); x += b.bw + GAP; row = Math.max(row, b.bh); }
  return out;
}
/**
 * I fogli da stampare. items: [{ art, w, h (mm sulla pelle), mirror, name }]; fix: correzione della stampante, 1 = precisa.
 * Ogni foglio: { parts: [{ it, w, h, k, turn, x, y, bw, bh }] (x, y dall'angolo del foglio), tile: { i, n, r, c } se il disegno e' diviso }. sets: quante volte ripetere tutto.
 */
export function plan(items, o = START, fix = 1) {
  const R = room(o), auto = o.turn === 'auto', box = (s, turn) => ({ ...s, turn, bw: turn ? s.h : s.w, bh: turn ? s.w : s.h }), big = items.map(it => {
    let k = o.size === 'pct' ? o.pct / 100 : 1; if (o.size === 'fit') { const a = Math.min(R.w / it.w, R.h / it.h), b = Math.min(R.w / it.h, R.h / it.w); k = (auto ? Math.max(a, b) : a) / fix; } return { it, k, w: it.w * k * fix, h: it.h * k * fix };
  });
  const fit1 = s => layout(s.w, s.h, o).n === 1, side = o.gang && items.length * o.copies > 1 ? big.filter(fit1) : [], rest = big.filter(s => !side.includes(s)), pages = [], shift = l => { const w = Math.max(...l.map(b => b.x + b.bw)), h = Math.max(...l.map(b => b.y + b.bh)), dx = R.M + (o.center ? (R.w - w) / 2 : 0), dy = R.M + (o.center ? (R.h - h) / 2 : 0); return l.map(b => ({ ...b, x: b.x + dx, y: b.y + dy })); };
  if (side.length) {
    const all = side.flatMap(s => Array.from({ length: o.copies }, () => s)), ok = (s, t) => t ? s.h <= R.w + 1e-6 && s.w <= R.h + 1e-6 : s.w <= R.w + 1e-6 && s.h <= R.h + 1e-6, way = t => shelves(all.map(s => box(s, ok(s, t) ? t : !t)), R), a = way(false), b = auto ? way(true) : a;
    pages.push(...(b.length < a.length ? b : a).map(l => ({ parts: shift(l), tile: null })));
  }
  let sets = 1; const solo = rest.flatMap(s => {
    const L = layout(s.w, s.h, o), b = box(s, L.turn), sx = R.w - L.lap, sy = R.h - L.lap, tot = [L.cols * sx + L.lap, L.rows * sy + L.lap], ox = (tot[0] - b.bw) / 2, oy = (tot[1] - b.bh) / 2, free = !o.center && L.n === 1;
    const at = (v, len, side) => Math.min(R.M + side - len, Math.max(R.M, v)); return Array.from({ length: L.n }, (_, i) => { const c = i % L.cols, r = Math.floor(i / L.cols); return { parts: [{ ...b, x: free ? at(o.x, b.bw, R.w) : R.M + ox - c * sx, y: free ? at(o.y, b.bh, R.h) : R.M + oy - r * sy }], tile: L.n > 1 ? { i, n: L.n, r, c, lap: L.lap } : null }; });
  });
  if (side.length) for (let i = 0; i < o.copies; i++) pages.push(...solo); else { pages.push(...solo); sets = o.copies; }
  return { R, pages, sets, fix };
}
/** "1-3, 5" -> [0, 1, 2, 4]. Vuoto = tutti; null se non si capisce. */
export function pick(text, n) {
  const t = String(text || '').trim(); if (!t) return Array.from({ length: n }, (_, i) => i); const out = new Set();
  for (const q of t.split(/[,;\s]+/).filter(Boolean)) { const m = /^(\d+)(?:[-–](\d+))?$/.exec(q); if (!m) return null; const a = +m[1], b = +(m[2] || m[1]); if (a < 1 || b < a || b > n) return null; for (let i = a; i <= b; i++) out.add(i - 1); }
  return out.size ? [...out].sort((a, b) => a - b) : null;
}
const cm = v => (v / 10).toLocaleString('it-IT', { maximumFractionDigits: 1 });
/** La scritta in fondo al foglio. */
export function caption(p) {
  const a = p.parts[0], n = p.parts.length, same = p.parts.every(b => b.it === a.it); if (!same) return `${n} disegni`;
  return [a.it.name, `${cm(a.it.w * a.k)} × ${cm(a.it.h * a.k)} cm`, Math.abs(a.k - 1) > .004 && `scala ${Math.round(a.k * 100)}%`, a.it.mirror && 'a specchio', n > 1 && `${n} copie`, p.tile && `foglio ${p.tile.i + 1} di ${p.tile.n}: riga ${p.tile.r + 1}, colonna ${p.tile.c + 1}`].filter(Boolean).join(', ');
}
/** Un foglio disegnato, K pixel per mm. */
export function sheet(P, p, o, K) {
  const { R: { W, H, M, base, foot, w: rw, h: rh }, fix } = P, c = canvas(Math.round(W * K), Math.round(H * K)), x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.scale(c.width / W, c.height / H); x.imageSmoothingQuality = 'high'; const seg = (...l) => { x.beginPath(); for (const [a, b, d, e] of l) { x.moveTo(a, b); x.lineTo(d, e); } x.stroke(); };
  x.save(); x.beginPath(); x.rect(M, M, rw, rh); x.clip(); for (const b of p.parts) { x.save(); x.translate(b.x + b.bw / 2, b.y + b.bh / 2); if (b.turn) x.rotate(Math.PI / 2); if (b.it.mirror) x.scale(-1, 1); x.drawImage(b.it.art, -b.w / 2, -b.h / 2, b.w, b.h); x.restore(); } x.restore();
  // segni attorno al disegno: angoli dove tagliare, tacche a meta' dei lati per centrarlo sul corpo. Non finiscono mai sulle scritte in fondo.
  x.save(); x.beginPath(); x.rect(0, 0, W, foot ? H - base - foot + 3 : H); x.clip(); x.strokeStyle = '#181a24'; x.lineWidth = .2; for (const b of p.parts) { const l = b.x, t = b.y, r = l + b.bw, d = t + b.bh, g = 1, n = 3; if (o.crop) seg([l - g - n, t, l - g, t], [l, t - g - n, l, t - g], [r + g, t, r + g + n, t], [r, t - g - n, r, t - g], [l - g - n, d, l - g, d], [l, d + g, l, d + g + n], [r + g, d, r + g + n, d], [r, d + g, r, d + g + n]); if (o.mid) { const X = (l + r) / 2, Y = (t + d) / 2; seg([X, t - g - n, X, t - g], [X, d + g, X, d + g + n], [l - g - n, Y, l - g, Y], [r + g, Y, r + g + n, Y]); } } x.restore();
  // crocini dove i fogli si sovrappongono: vanno fatti combaciare
  if (p.tile) { const L = p.tile.lap / 2; x.strokeStyle = '#8a8f9d'; x.lineWidth = .15; for (const a of [M + L, M + rw - L]) for (const b of [M + L, M + rh - L]) seg([a - 3, b, a + 3, b], [a, b - 3, a, b + 3]); }
  const y = H - base - 1, X = Math.max(M, 4), wide = W - 2 * X; x.strokeStyle = x.fillStyle = '#181a24'; x.font = '3.1px Inter, Arial, sans-serif';
  if (o.line) { x.lineWidth = .3; seg([X, y, X + 50 * fix, y], ...Array.from({ length: 6 }, (_, i) => [X + i * 10 * fix, y, X + i * 10 * fix, y - (i % 5 ? 1.5 : 3)])); x.fillText('5 cm', X + 50 * fix + 2, y); }
  if (o.label) { x.textAlign = 'right'; const free = wide - (o.line ? 50 * fix + 14 : 0); if (free > 25) x.fillText(caption(p), W - X, y, free); }
  return c;
}

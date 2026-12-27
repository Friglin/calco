// Pennelli dell'editor: punta, spaziatura, flusso, pressione, simmetria. Il tratto si raccoglie su una tela sua e finisce sul livello tutto insieme,
// cosi' l'opacita' non si somma dove il tratto si incrocia.
import { cpu, part } from './document.js';
export const TIPS = { round: 'Tondo', flat: 'Calligrafico', dots: 'Puntini', chalk: 'Grana' };
/** Punte pronte. mm: diametro in millimetri sulla pelle. */
export const PRESETS = [
  ['Tondo netto', { tip: 'round', hard: 100, flow: 100, space: 10, op: 100 }], ['Tondo morbido', { tip: 'round', hard: 0, flow: 60, space: 12, op: 100 }],
  ['Ago 3RL, linea fine', { tip: 'round', hard: 100, flow: 100, op: 100, mm: .4 }], ['Ago 7RL, linea', { tip: 'round', hard: 100, flow: 100, op: 100, mm: .8 }], ['Ago 14RL, linea spessa', { tip: 'round', hard: 100, flow: 100, op: 100, mm: 1.4 }],
  ['Calligrafico', { tip: 'flat', hard: 100, flow: 100, space: 4, op: 100, angle: -40, thin: 22 }], ['Puntinismo', { tip: 'dots', flow: 100, op: 100, space: 22, dens: 28, dot: .35 }], ['Sfumato a puntini', { tip: 'dots', flow: 100, op: 100, space: 34, dens: 8, dot: .3 }], ['Magnum, ombra morbida', { tip: 'round', hard: 0, flow: 22, space: 10, op: 100, mm: 6 }], ['Grana', { tip: 'chalk', flow: 70, op: 100, space: 14 }]
];
let grain = null; const noise = () => { if (grain) return grain; grain = cpu(256, 256); const d = grain.x.createImageData(256, 256); let s = 5; for (let i = 0; i < d.data.length; i += 4) { s = (s * 16807) % 2147483647; d.data[i + 3] = s / 2147483647 > .52 ? 255 : 0; } grain.x.putImageData(d, 0, 0); return grain; };
function tip(b, r, col) { const n = Math.max(2, Math.ceil(r * 2) + 2), c = cpu(n, n), x = c.x, m = n / 2; if (b.tip === 'chalk') { const g = x.createRadialGradient(m, m, 0, m, m, r); g.addColorStop(0, col); g.addColorStop(.7, col); g.addColorStop(1, col + '00'); x.fillStyle = g; x.fillRect(0, 0, n, n); x.globalCompositeOperation = 'destination-in'; x.fillStyle = x.createPattern(noise(), 'repeat'); x.fillRect(0, 0, n, n); return c; } const g = x.createRadialGradient(m, m, 0, m, m, r), h = Math.min(.97, b.hard / 100); g.addColorStop(0, col); for (let i = 0; i <= 8; i++) { const t = i / 8, a = Math.round(255 * (1 - t * t * (3 - 2 * t))); g.addColorStop(Math.min(1, h + (1 - h) * t), col + a.toString(16).padStart(2, '0')); } x.fillStyle = g; x.fillRect(0, 0, n, n); return c; }

export class Stroke {
  /** b: opzioni del pennello, size in pixel del foglio; col: '#rrggbb'; spots(x, y): copie per la simmetria, con angolo. */
  constructor(doc, b, col, spots) { Object.assign(this, { doc, b, col, spots, r: Math.max(.35, b.size / 2), c: doc.buf('stroke'), left: 0, last: null, box: null }); if (b.tip === 'dots' && /^#(0|1)[0-9a-f](0|1)[0-9a-f](0|1)/i.test(col)) this.col = '#0c0c1e'; /* il controllo del tratto riconosce i puntini */ this.c.x.clearRect(0, 0, doc.w, doc.h); this.rnd = doc.rnd || Math.random; this.solid = b.tip === 'round' && b.hard >= 100 && b.flow >= 100; if (!this.solid && b.tip !== 'dots') this.t = b.tip === 'flat' ? null : tip(b, this.r, col); this.dot = Math.max(.6, (b.dot || .35) * doc.px / 20); }
  grow(x, y, r) { const b = this.fresh ||= { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 }; b.x0 = Math.min(b.x0, x - r); b.y0 = Math.min(b.y0, y - r); b.x1 = Math.max(b.x1, x + r); b.y1 = Math.max(b.y1, y + r); }
  one(x, y, k) {
    const b = this.b, c = this.c.x, r = this.r * k; for (const [X, Y, a = 0, f = 1] of this.spots(x, y)) { this.grow(X, Y, r + 3); c.globalAlpha = this.solid ? 1 : b.flow / 100 * (b.pop && this.p !== undefined ? this.p : 1); c.fillStyle = this.col;
      if (b.tip === 'dots') { const n = Math.max(1, Math.round((b.dens || 14) * r * r / 900 + .5)); c.beginPath(); for (let i = 0; i < n; i++) { const q = Math.sqrt(this.rnd()) * r, t = this.rnd() * 7; const u = X + Math.cos(t) * q, v = Y + Math.sin(t) * q; c.moveTo(u + this.dot, v); c.arc(u, v, this.dot, 0, 7); } c.fill(); }
      else if (b.tip === 'flat') { c.beginPath(); c.ellipse(X, Y, r, Math.max(.5, r * (b.thin || 20) / 100), (b.angle || 0) * Math.PI / 180 * f + a, 0, 7); c.fill(); }
      else if (this.solid) { c.beginPath(); c.arc(X, Y, r, 0, 7); c.fill(); } else { if (b.tip === 'chalk') { c.save(); c.translate(X, Y); c.rotate(this.rnd() * 7); c.drawImage(this.t, -r - 1, -r - 1, 2 * r + 2, 2 * r + 2); c.restore(); } else c.drawImage(this.t, X - r - 1, Y - r - 1, 2 * r + 2, 2 * r + 2); } }
  }
  /** Porta il tratto fino a (x, y). p: pressione 0..1. Ritorna il riquadro nuovo. */
  to(x, y, p = 1) {
    const b = this.b, kp = b.psize ? .12 + .88 * p : 1, L = this.last; this.p = p; this.fresh = null; if (!L) { this.one(x, y, kp); this.last = { x, y, k: kp }; return this.done(); } const d = Math.hypot(x - L.x, y - L.y); if (d < .01) return null;
    if (this.solid) { const n = Math.abs(kp - L.k) < .02 ? 1 : Math.min(24, Math.ceil(d / 3)); const c = this.c.x; c.globalAlpha = 1; c.strokeStyle = this.col; c.lineCap = 'round'; const A = this.spots(L.x, L.y); for (let i = 0; i < n; i++) { const t0 = i / n, t1 = (i + 1) / n, a = this.spots(L.x + (x - L.x) * t0, L.y + (y - L.y) * t0), z = this.spots(L.x + (x - L.x) * t1, L.y + (y - L.y) * t1); c.lineWidth = 2 * this.r * (L.k + (kp - L.k) * (t0 + t1) / 2); for (let j = 0; j < A.length; j++) { c.beginPath(); c.moveTo(a[j][0], a[j][1]); c.lineTo(z[j][0], z[j][1]); c.stroke(); this.grow(a[j][0], a[j][1], c.lineWidth / 2 + 2); this.grow(z[j][0], z[j][1], c.lineWidth / 2 + 2); } } }
    else { const S = Math.max(.7, 2 * this.r * kp * (b.space || 10) / 100); let t = S - this.left; while (t <= d) { const q = t / d; this.one(L.x + (x - L.x) * q, L.y + (y - L.y) * q, L.k + (kp - L.k) * q); t += S; } this.left = d - (t - S); }
    this.last = { x, y, k: kp }; return this.done();
  }
  done() { const f = this.fresh; if (!f) return null; this.box = this.box ? { x0: Math.min(this.box.x0, f.x0), y0: Math.min(this.box.y0, f.y0), x1: Math.max(this.box.x1, f.x1), y1: Math.max(this.box.y1, f.y1) } : { ...f }; return f; }
}
/**
 * Campione del tratto, disegnato dal pennello vero su un foglietto finto. b: opzioni (size in pixel del foglio); w, h in pixel dello schermo; px: pixel del foglio in un centimetro;
 * k: quanto si vede grande un pixel del foglio. Le punte che non ci stanno si vedono alla misura massima: il tratto e' lo stesso, solo piu' piccolo. taper: la pressione sale e scende.
 */
export function sample(b, w, h, { px, k = 1, col = '#0c0c0f', taper = false, dpr = Math.min(2, globalThis.devicePixelRatio || 1), bg = '#fff' }) {
  if (b.tip === 'chalk') dpr = 1; const q = k * dpr, W = Math.round(w * dpr), H = Math.round(h * dpr), c = document.createElement('canvas'), ink = cpu(W, H), size = Math.max(dpr, Math.min(b.size * q, H * (b.hard < 60 || b.tip === 'dots' || b.tip === 'chalk' ? .62 : .42))); c.width = W; c.height = H; let s = 7;
  const st = new Stroke({ w: W, h: H, px: px * q, buf: () => ink, rnd: () => (s = s * 16807 % 2147483647) / 2147483647 }, { ...b, size, dens: (b.dens || 14) / (q * q), psize: taper }, col, (x, y) => [[x, y]]), m = Math.max(size / 2, 5 * dpr) + 3 * dpr, a = (H - size) / 2 - 2 * dpr, n = 60;
  for (let i = 0; i <= n; i++) { const t = i / n; st.to(m + (W - 2 * m) * t, H / 2 - Math.sin(t * Math.PI * 2) * a * .8, taper ? Math.sin(Math.PI * t) ** .8 : 1); }
  const x = c.getContext('2d'); x.fillStyle = bg; x.fillRect(0, 0, W, H); x.globalAlpha = (b.op ?? 100) / 100; x.drawImage(ink, 0, 0); return c;
}
/** Tela della selezione: opaca dove si puo' disegnare. */
const masks = new WeakMap(); export function selCanvas(doc) { const m = doc.sel; if (!m) return null; let c = masks.get(m); if (!c) { c = cpu(doc.w, doc.h); const d = c.x.createImageData(doc.w, doc.h), u = d.data; for (let i = 0; i < m.length; i++) u[i * 4 + 3] = m[i]; c.x.putImageData(d, 0, 0); masks.set(m, c); } return c; }
/**
 * Come un segno (tela src) finisce sul livello. how: { op 0..1, erase, mode, lock, mask: grigio 0..1 se si dipinge la maschera, from: [tela, dx, dy] per il timbro }.
 * Ritorna draw(x, riquadro) usato sia per l'anteprima sia per il risultato, cosi' sono identici.
 */
export function lay(doc, src, how) {
  const sel = selCanvas(doc); return (x, b) => {
    let s = src; if (sel || how.from) { s = doc.buf('ink'); const y = s.x; y.save(); y.beginPath(); y.rect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0); y.clip(); y.globalCompositeOperation = 'source-over'; y.clearRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0); part(y, src, 0, 0, b); if (how.from) { const [c, dx, dy] = how.from; y.globalCompositeOperation = 'source-in'; y.drawImage(c, dx, dy); } if (sel) { y.globalCompositeOperation = 'destination-in'; part(y, sel, 0, 0, b); } y.restore(); }
    x.globalAlpha = how.op; if (how.mask !== undefined) { const g = how.mask; x.globalCompositeOperation = g <= 0 ? 'source-over' : 'destination-out'; part(x, s, 0, 0, b); if (g > 0 && g < 1) { x.globalAlpha = how.op * (1 - g); x.globalCompositeOperation = 'lighter'; part(x, s, 0, 0, b); } } else { x.globalCompositeOperation = how.erase ? 'destination-out' : how.lock ? 'source-atop' : how.mode || 'source-over'; part(x, s, 0, 0, b); } x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
  };
}
/** Applica draw a una superficie posata in (at.x, at.y). */
export function bake(sf, at, draw, b) { const x = sf.x; x.save(); x.translate(-at.x, -at.y); x.beginPath(); x.rect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0); x.clip(); draw(x, b); x.restore(); sf.touch(b.x0 - at.x, b.y0 - at.y, b.x1 - at.x, b.y1 - at.y); }

/* ---------- testi e forme: si ridisegnano da capo quando cambiano ---------- */
export const FONTS = [['Inter', 'Inter,Arial,sans-serif'], ['Georgia', 'Georgia,"Times New Roman",serif'], ['Times', '"Times New Roman",Times,serif'], ['Corsivo', '"Snell Roundhand","Segoe Script","Brush Script MT","URW Chancery L",cursive'], ['Macchina da scrivere', '"Courier New",Courier,monospace'], ['Impact', 'Impact,"Arial Black","Arial Narrow Bold",sans-serif'], ['Palatino', '"Palatino Linotype",Palatino,"Book Antiqua",serif'], ['Gotico', '"Old English Text MT","UnifrakturCook","Luminari",fantasy']];
export const family = f => (FONTS.find(q => q[0] === f) || [0, `"${String(f).replace(/["\\]/g, '')}",Inter,sans-serif`])[1];
/** Ricrea l'origine (src) di un livello di testo o di forma. */
export function redraw(l) {
  if (l.text) { const t = l.text, m = cpu(4, 4).x, font = `${t.italic ? 'italic ' : ''}${t.bold ? 700 : 400} ${t.size}px ${family(t.font)}`, rows = (t.s || ' ').split('\n'), sp = t.track || 0; m.font = font; const width = s => { let w = m.measureText(s).width; if (sp) w += sp * [...s].length; return w; }, W = Math.max(...rows.map(width), 4), lh = t.size * (t.lead || 1.2), pad = Math.ceil(t.size * .6), arc = (t.arc || 0) / 100;
    const H = lh * rows.length; let c = cpu(Math.min(5000, W + 2 * pad), Math.min(5000, H + 2 * pad)), x = c.x; const put = (s, X, Y) => { if (!sp) return x.fillText(s, X, Y); for (const ch of s) { x.fillText(ch, X, Y); X += m.measureText(ch).width + sp; } };
    if (!arc) { x.font = font; x.fillStyle = t.color; x.textBaseline = 'alphabetic'; rows.forEach((s, i) => put(s, pad + (t.align === 'center' ? (W - width(s)) / 2 : t.align === 'right' ? W - width(s) : 0), pad + lh * i + t.size * .9)); l.anchor = [pad + (t.align === 'center' ? W / 2 : t.align === 'right' ? W : 0), pad + t.size * .9]; }
    else { const s = rows.join(' '), w = width(s), A = arc * Math.PI * 1.5, R = w / Math.abs(A), up = arc > 0; const n = Math.min(5000, 2 * (R + t.size * 1.5) + 2 * pad); c = cpu(Math.min(5000, Math.max(w + 2 * pad + t.size * 2, Math.min(n, 2 * R + t.size * 4))), Math.min(5000, Math.min(n, R * (1 - Math.cos(Math.min(Math.PI, Math.abs(A) / 2))) + t.size * 3 + 2 * pad))); x = c.x; x.font = font; x.fillStyle = t.color; x.textAlign = 'center'; const cx = c.width / 2, cy = up ? pad + t.size * 1.2 + R : c.height - pad - t.size * .8 - R; let at = -w / 2; for (const ch of s) { const cw = m.measureText(ch).width + sp, a = (at + cw / 2) / R; at += cw; x.save(); x.translate(cx, cy); x.rotate(up ? a : -a); x.fillText(ch, 0, up ? -R : R + t.size * .35); x.restore(); } l.anchor = [cx, up ? pad + t.size * 1.2 : c.height - pad - t.size * .8]; }
    l.src = c; }
  else if (l.shape) { const s = l.shape, p = Math.ceil((s.stroke ? s.sw : 0) / 2 + 2), c = cpu(Math.min(5000, s.w + 2 * p), Math.min(5000, s.h + 2 * p)), x = c.x; x.translate(p, p); x.beginPath(); if (s.k === 'srect') x.roundRect(0, 0, s.w, s.h, Math.min(s.rad || 0, s.w / 2, s.h / 2)); else if (s.k === 'sell') x.ellipse(s.w / 2, s.h / 2, s.w / 2, s.h / 2, 0, 0, 7); else if (s.k === 'sline') { x.moveTo(...s.a); x.lineTo(...s.b); } else { const n = s.n || 5, st = s.star ? s.star / 100 : 0, K = st ? n * 2 : n; for (let i = 0; i < K; i++) { const a = i / K * Math.PI * 2 - Math.PI / 2, r = st && i & 1 ? 1 - st : 1; x[i ? 'lineTo' : 'moveTo'](s.w / 2 + Math.cos(a) * s.w / 2 * r, s.h / 2 + Math.sin(a) * s.h / 2 * r); } x.closePath(); } x.lineJoin = s.k === 'srect' && s.rad ? 'round' : 'miter'; x.lineCap = 'round'; if (s.fill && s.k !== 'sline') { x.fillStyle = s.fill; x.fill(); } if (s.stroke) { x.strokeStyle = s.stroke; x.lineWidth = s.sw; x.stroke(); } l.src = c; l.pad = p; }
  return l;
}

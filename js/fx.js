// Effetti di livello: si calcolano ogni volta dalla sagoma del livello, che resta com'e'. Misure in pixel del foglio.
import { clamp } from './pixels.js';
/** chiave: [nome, valori di partenza, cursori: [chiave, nome, min, max, unita']] */
export const FX = {
  shadow: ['Ombra esterna', { color: '#000000', op: 45, ang: 120, dist: 14, size: 18 }, [['op', 'Opacità', 0, 100, '%'], ['ang', 'Angolo', -180, 180, '°'], ['dist', 'Distanza', 0, 300, 'px'], ['size', 'Sfocatura', 0, 250, 'px']]],
  glow: ['Bagliore esterno', { color: '#8b5cff', op: 70, size: 30 }, [['op', 'Opacità', 0, 100, '%'], ['size', 'Dimensione', 1, 250, 'px']]],
  stroke: ['Traccia', { color: '#0c0c0f', op: 100, size: 6, pos: 'out' }, [['size', 'Dimensione', 1, 100, 'px'], ['op', 'Opacità', 0, 100, '%']]],
  color: ['Sovrapposizione colore', { color: '#0c0c0f', op: 100 }, [['op', 'Opacità', 0, 100, '%']]]
};
export const POS = [['out', 'Esterno'], ['mid', 'Centro'], ['in', 'Interno']];
/** Legge effetti salvati, scartando quello che non torna. Ritorna null se non ne resta nessuno. */
export function tidyFx(f) { const o = {}; for (const [k, [, d, L]] of Object.entries(FX)) { const q = f?.[k]; if (!q || typeof q !== 'object') continue; const n = { ...d, on: q.on !== false }; if (/^#[0-9a-f]{6}$/i.test(q.color)) n.color = q.color; for (const [c, , a, b] of L) if (Number.isFinite(q[c])) n[c] = clamp(q[c], a, b); if (d.pos && POS.some(p => p[0] === q.pos)) n.pos = q.pos; o[k] = n; } if (!Object.keys(o).length) return null; if (f.hid) o.hid = true; return o; }
/** Dove cade l'ombra, in pixel, e i valori per farla cadere li'. */
export const fall = e => [-Math.cos(e.ang * Math.PI / 180) * e.dist, Math.sin(e.ang * Math.PI / 180) * e.dist];
export const aimed = (dx, dy, was) => { const d = Math.min(300, Math.round(Math.hypot(dx, dy))); return { dist: d, ang: d ? Math.round(Math.atan2(dy, -dx) * 180 / Math.PI) : was }; };
/** Ci sono effetti fuori dalla sagoma, o sopra al disegno? */
export const outer = f => !!(f.shadow?.on || f.glow?.on || f.stroke?.on && f.stroke.pos !== 'in'), above = f => !!(f.color?.on || f.stroke?.on && f.stroke.pos !== 'out');
export const lit = f => !!f && !f.hid && Object.values(f).some(e => e.on && e.op > 0);
/** Di quanto gli effetti escono dalla sagoma. */
export const reach = f => { if (!lit(f)) return 0; const on = k => f[k]?.on && f[k]; return Math.ceil(Math.max(on('shadow') ? f.shadow.dist + f.shadow.size * 1.6 : 0, on('glow') ? f.glow.size * 1.6 : 0, on('stroke') ? f.stroke.size : 0)) + 2; };
/** Se il foglio si ingrandisce, gli effetti crescono con lui. */
export const scaleFx = (f, s) => f && Object.fromEntries(Object.entries(f).map(([k, e]) => [k, k === 'hid' ? e : { ...e, ...(e.size ? { size: e.size * s } : {}), ...(e.dist ? { dist: e.dist * s } : {}) }]));
const FAR = 20000, fresh = (x, b) => { x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.beginPath(); x.rect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0); x.clip(); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; x.clearRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0); }, all = (x, c, b, col) => { x.globalCompositeOperation = c; x.fillStyle = col; x.fillRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0); };
const put = (x, c, b, dx = 0, dy = 0) => x.drawImage(c, b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0, b.x0 + dx, b.y0 + dy, b.x1 - b.x0, b.y1 - b.y0);
/** Allarga una sagoma di r pixel: tante copie in cerchio, su anelli vicini perche' non restino buchi. */
function fat(x, c, b, r) { put(x, c, b); for (let q = r; q > 0; q -= Math.max(1.5, r / 4)) { const n = Math.max(12, Math.min(64, Math.ceil(q * 2.5))); for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; put(x, c, b, Math.cos(a) * q, Math.sin(a) * q); } } }
/** Il livello c con i suoi effetti, sulla tela di buf('fx'). b: riquadro da calcolare. half: solo quello che sta fuori dal disegno ('under') o sopra ('over'), senza il disegno. */
export function dress(c, f, b, buf, half) {
  const o = buf('fx'), x = o.x, on = k => f[k]?.on && f[k].op > 0 && f[k]; c.x.save(); c.x.setTransform(1, 0, 0, 1, 0, 0); /* c e' una tela riusata: attorno al riquadro restano segni vecchi, e gli spostamenti di mezzo pixel li prenderebbero */ for (const [X, Y, w, h] of [[b.x0 - 2, b.y0 - 2, b.x1 - b.x0 + 4, 2], [b.x0 - 2, b.y1, b.x1 - b.x0 + 4, 2], [b.x0 - 2, b.y0, 2, b.y1 - b.y0], [b.x1, b.y0, 2, b.y1 - b.y0]]) c.x.clearRect(X, Y, w, h); c.x.restore(); fresh(x, b);
  const cast = (e, dx, dy) => { const s = buf('fx2'), y = s.x; fresh(y, b); y.shadowColor = e.color; y.shadowBlur = e.size; y.shadowOffsetX = FAR + dx; y.shadowOffsetY = dy; put(y, c, b, -FAR); y.shadowColor = 'transparent'; y.shadowBlur = y.shadowOffsetX = y.shadowOffsetY = 0; y.globalCompositeOperation = 'destination-out'; put(y, c, b); y.restore(); x.globalAlpha = e.op / 100; put(x, s, b); x.globalAlpha = 1; };
  const s = on('shadow'), g = on('glow'), k = on('stroke'), p = on('color'); if (half !== 'over') { if (s) { const a = s.ang * Math.PI / 180; cast(s, -Math.cos(a) * s.dist, Math.sin(a) * s.dist); } if (g) cast(g, 0, 0); }
  let ring = null; if (k) { ring = buf('fx2'); const y = ring.x, h = buf('fx3'), z = h.x, out = k.pos === 'in' ? 0 : k.pos === 'mid' ? k.size / 2 : k.size, inn = k.size - out; fresh(y, b); if (out) { fat(y, c, b, out); y.globalCompositeOperation = 'destination-out'; put(y, c, b); } if (inn) { const v = buf('fx4'), w = v.x; fresh(w, b); all(w, 'source-over', b, '#000'); w.globalCompositeOperation = 'destination-out'; put(w, c, b); w.restore(); fresh(z, b); fat(z, v, b, inn); z.globalCompositeOperation = 'destination-in'; put(z, c, b); z.restore(); y.globalCompositeOperation = 'source-over'; put(y, h, b); } all(y, 'source-in', b, k.color); y.restore(); }
  if (p && half !== 'under') { const h = buf('fx3'), z = h.x; fresh(z, b); put(z, c, b); z.globalAlpha = p.op / 100; all(z, 'source-atop', b, p.color); z.restore(); put(x, h, b); } else if (!half) put(x, c, b); if (ring) { x.globalAlpha = k.op / 100; put(x, ring, b); x.globalAlpha = 1; } if (half) { x.globalCompositeOperation = half === 'under' ? 'destination-out' : 'destination-in'; put(x, c, b); } x.restore(); return o;
}

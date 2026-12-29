// Simmetria dei pennelli: dove sta l'asse e dove cadono le copie di un punto. Angoli in radianti, 0 = asse verticale.
export const SYM = [['1', 'Nessuna'], ['m', 'Verticale'], ['h', 'Orizzontale'], ['d', 'Doppio asse'], ['3', 'Mandala 3'], ['4', 'Mandala 4'], ['5', 'Mandala 5'], ['6', 'Mandala 6'], ['8', 'Mandala 8'], ['12', 'Mandala 12']];
/** L'asse del foglio: quello spostato a mano o, finche' nessuno lo tocca, il centro. */
export const axisOf = D => D.axis || { x: D.w / 2, y: D.h / 2, a: 0 };
/** Asse letto da un file; null se non torna. */
export const tidyAxis = v => v && [v.x, v.y, v.a].every(Number.isFinite) && Math.abs(v.x) < 2e4 && Math.abs(v.y) < 2e4 ? { x: v.x, y: v.y, a: norm(v.a) } : null;
/** Angolo fra -180 e 180 gradi. */
export const norm = a => Math.atan2(Math.sin(a), Math.cos(a));
/** Copie di un punto: (x, y) -> [[x, y, angolo della punta, 1 o -1 se specchiata], ...]. Il primo e' sempre il punto stesso. */
export function copies(sym, { x: cx, y: cy, a: t }) {
  if (!sym || sym === '1') return (x, y) => [[x, y]];
  const flip = u => { const c = Math.cos(2 * u), s = Math.sin(2 * u); return (x, y) => { const X = x - cx, Y = y - cy; return [cx - c * X - s * Y, cy - s * X + c * Y, Math.PI + 2 * u, -1]; }; }; // specchio sulla retta che passa dal centro, girata di u dalla verticale
  if (sym === 'm' || sym === 'h') { const f = flip(sym === 'm' ? t : t + Math.PI / 2); return (x, y) => [[x, y], f(x, y)]; }
  if (sym === 'd') { const f = flip(t), g = flip(t + Math.PI / 2); return (x, y) => [[x, y], f(x, y), g(x, y), [2 * cx - x, 2 * cy - y, Math.PI]]; }
  const n = +sym; return (x, y) => Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), X = x - cx, Y = y - cy; return [cx + c * X - s * Y, cy + s * X + c * Y, a]; });
}
/** Direzioni delle linee da mostrare, dal centro verso fuori. */
export function rays(sym, a) { const up = a - Math.PI / 2; return sym === 'm' ? [up, up + Math.PI] : sym === 'h' ? [up + Math.PI / 2, up - Math.PI / 2] : Array.from({ length: sym === 'd' ? 4 : +sym || 0 }, (_, i, n = sym === 'd' ? 4 : +sym) => up + i / n * Math.PI * 2); }
/** L'asse dopo una trasformazione di tutto il foglio (scala, quarti di giro, specchio). */
export function moved(v, m) { if (!v) return null; const dx = Math.sin(v.a), dy = -Math.cos(v.a), X = m[0] * dx + m[2] * dy, Y = m[1] * dx + m[3] * dy; return { x: m[0] * v.x + m[2] * v.y + m[4], y: m[1] * v.x + m[3] * v.y + m[5], a: norm(Math.atan2(X, -Y)) }; }
/** Angolo agganciato: ai 15 gradi se richiesto, altrimenti solo vicino ai 45. */
export function stickTurn(a, hard, soft = true) { const s = Math.PI / (hard ? 12 : 4), k = Math.round(a / s) * s; return norm(hard || soft && Math.abs(k - a) < .035 ? k : a); }

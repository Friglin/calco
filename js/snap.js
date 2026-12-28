// Aggancio e guide intelligenti: solo calcoli. x e y si guardano separatamente; vince il punto piu' vicino.
/** Le modalita' di Visualizza > Aggancia a. */
export const MODES = [['guides', 'Guide'], ['grid', 'Griglia'], ['layers', 'Livelli'], ['doc', 'Limiti del documento']];
/** Dove ci si puo' agganciare. boxes: riquadri degli altri livelli; grid: passo in pixel o 0; to: modalita' accese. */
export function targets({ w, h, guides = { x: [], y: [] }, boxes = [], grid = 0, to = {} }) {
  const T = { x: [], y: [], grid: to.grid ? grid : 0, boxes: to.layers ? boxes : [] };
  if (to.doc) { for (const v of [0, w / 2, w]) T.x.push({ v, k: 'doc', a: 0, b: h }); for (const v of [0, h / 2, h]) T.y.push({ v, k: 'doc', a: 0, b: w }); }
  if (to.guides) { for (const v of guides.x) T.x.push({ v, k: 'guide', a: 0, b: h }); for (const v of guides.y) T.y.push({ v, k: 'guide', a: 0, b: w }); }
  if (to.layers) for (const b of boxes) { for (const v of [b.x0, (b.x0 + b.x1) / 2, b.x1]) T.x.push({ v, k: 'layer', a: b.y0, b: b.y1 }); for (const v of [b.y0, (b.y0 + b.y1) / 2, b.y1]) T.y.push({ v, k: 'layer', a: b.x0, b: b.x1 }); }
  return T;
}
/** Lo spostamento piu' piccolo che porta uno dei punti E su un aggancio entro r, o null. */
export function near(L, grid, E, r) { let d = null; const see = q => { if (Math.abs(q) <= r && (d === null || Math.abs(q) < Math.abs(d) - 1e-9)) d = q; }; for (const t of L) for (const e of E) see(t.v - e); if (d === null && grid) for (const e of E) see(Math.round(e / grid) * grid - e); return d; }
const lines = (L, axis, E, a, b) => { const o = new Map(); for (const t of L) if (E.some(e => Math.abs(t.v - e) < .51)) { const q = o.get(t.v) || { t: 'line', axis, v: t.v, k: t.k, a, b }; q.a = Math.min(q.a, t.a); q.b = Math.max(q.b, t.b); if (t.k === 'doc') q.k = 'doc'; o.set(t.v, q); } return [...o.values()]; };
/** Distanze uguali con i livelli allineati sulla stessa fila. p, q: nomi dei bordi sull'asse, r, s: sull'altro. */
function gaps(B, b, axis, r) {
  const [p, q, c, e] = axis === 'x' ? ['x0', 'x1', 'y0', 'y1'] : ['y0', 'y1', 'x0', 'x1'], L = B.filter(o => o[c] < b[e] && o[e] > b[c]).sort((m, n) => m[p] - n[p]), W = b[q] - b[p]; let best = null;
  const see = (at, segs) => { const d = at - b[p]; if (Math.abs(d) <= r && (!best || Math.abs(d) < Math.abs(best.d))) best = { d, segs }; };
  for (let i = 0; i < L.length; i++) for (let j = 0; j < L.length; j++) { if (i === j) continue; const m = L[i], n = L[j], g = n[p] - m[q]; if (g <= 0) continue; see(n[q] + g, [[m[q], n[p]], [n[q], n[q] + g]]); see(m[p] - g - W, [[m[p] - g, m[p]], [m[q], n[p]]]); if (g > W) { const s = (g - W) / 2; see(m[q] + s, [[m[q], m[q] + s], [n[p] - s, n[p]]]); } } return best;
}
/** Aggancia un riquadro b gia' spostato: { dx, dy, marks }. mid: si aggancia anche il centro. */
export function snapBox(T, b, r, { mid = true, whole = true } = {}) {
  const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2, X = mid ? [b.x0, cx, b.x1] : [b.x0, b.x1], Y = mid ? [b.y0, cy, b.y1] : [b.y0, b.y1]; let dx = near(T.x, T.grid, X, r), dy = near(T.y, T.grid, Y, r); const M = [], real = (L, E, d) => d !== null && L.some(t => E.some(e => Math.abs(t.v - e - d) < 1e-6)), gx = real(T.x, X, dx) ? null : gaps(T.boxes, b, 'x', r), gy = real(T.y, Y, dy) ? null : gaps(T.boxes, b, 'y', r); if (gx) dx = gx.d; if (gy) dy = gy.d;
  dx = dx === null ? 0 : dx; dy = dy === null ? 0 : dy; if (whole) { dx = Math.round(b.x0 + dx) - Math.round(b.x0) + (Math.round(b.x0) - b.x0); dy = Math.round(b.y0 + dy) - Math.round(b.y0) + (Math.round(b.y0) - b.y0); } const y0 = b.y0 + dy, y1 = b.y1 + dy, x0 = b.x0 + dx, x1 = b.x1 + dx; M.push(...lines(T.x, 'x', X.map(v => v + dx), y0, y1), ...lines(T.y, 'y', Y.map(v => v + dy), x0, x1));
  if (gx) for (const s of gx.segs) M.push({ t: 'gap', axis: 'x', a: s[0], b: s[1], v: (y0 + y1) / 2 }); if (gy) for (const s of gy.segs) M.push({ t: 'gap', axis: 'y', a: s[0], b: s[1], v: (x0 + x1) / 2 }); return { dx, dy, marks: M };
}
/** Aggancia un punto solo (angoli, taglierina, forme, selezioni). sx, sy: gli assi che contano. */
export function snapPoint(T, x, y, r, { sx = true, sy = true } = {}) { const dx = sx ? near(T.x, T.grid, [x], r) : null, dy = sy ? near(T.y, T.grid, [y], r) : null, X = x + (dx || 0), Y = y + (dy || 0); return { x: X, y: Y, hx: dx !== null, hy: dy !== null, marks: [...(dx === null ? [] : lines(T.x, 'x', [X], Y, Y)), ...(dy === null ? [] : lines(T.y, 'y', [Y], X, X))] }; }
/** Le distanze fra due riquadri. Separati: lo spazio vuoto; uno sopra l'altro: quanto manca fra i bordi, sui quattro lati. */
export function apart(A, B) { const M = [], one = (axis, p, q, c, e) => { const hit = Math.min(A[e], B[e]) > Math.max(A[c], B[c]), v = hit ? (Math.max(A[c], B[c]) + Math.min(A[e], B[e])) / 2 : (A[c] + A[e]) / 2, add = (a, b) => { if (b - a > .5) M.push({ t: 'gap', axis, a, b, v }); }; if (A[q] <= B[p]) add(A[q], B[p]); else if (B[q] <= A[p]) add(B[q], A[p]); else if (hit) { add(Math.min(A[p], B[p]), Math.max(A[p], B[p])); add(Math.min(A[q], B[q]), Math.max(A[q], B[q])); } }; one('x', 'x0', 'x1', 'y0', 'y1'); one('y', 'y0', 'y1', 'x0', 'x1'); return M; }

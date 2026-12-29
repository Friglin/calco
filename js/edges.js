// Bordi delle zone come linee vettoriali: dalla griglia delle letture a curve morbide, nitide a ogni ingrandimento.
import { blur, spread } from './geometry.js';

/** Curve chiuse dove il campo f (w x h) passa per lo zero, positivo dentro. Punti in celle: il centro della cella (0, 0) e' 0.5. */
export function contour(f, w, h) {
  const W = w + 2, at = (x, y) => x < 0 || y < 0 || x >= w || y >= h ? -1e-3 : f[y * w + x] || -1e-6, go = new Map(), pts = new Map();
  const cut = (x, y, X, Y) => { const k = ((y + 1) * W + x + 1) * 2 + (x === X ? 1 : 0); if (!pts.has(k)) { const a = at(x, y), b = at(X, Y), t = a / (a - b); pts.set(k, [x + (X - x) * t + .5, y + (Y - y) * t + .5]); } return k; };
  for (let y = -1; y < h; y++) for (let x = -1; x < w; x++) {
    if (x >= 0 && y >= 0 && x < w - 1 && y < h - 1) { const i = y * w + x, on = f[i] > 0; if (on === f[i + 1] > 0 && on === f[i + w] > 0 && on === f[i + w + 1] > 0) continue; } // tutto dentro o tutto fuori: qui il bordo non passa
    const a = at(x, y), b = at(x + 1, y), c = at(x + 1, y + 1), d = at(x, y + 1), k = (a > 0 ? 8 : 0) | (b > 0 ? 4 : 0) | (c > 0 ? 2 : 0) | (d > 0 ? 1 : 0); if (!k || k === 15) continue;
    const T = () => cut(x, y, x + 1, y), R = () => cut(x + 1, y, x + 1, y + 1), B = () => cut(x, y + 1, x + 1, y + 1), L = () => cut(x, y, x, y + 1), on = a + b + c + d > 0;
    const S = k === 1 ? [[B, L]] : k === 2 ? [[R, B]] : k === 3 ? [[R, L]] : k === 4 ? [[T, R]] : k === 6 ? [[T, B]] : k === 7 ? [[T, L]] : k === 8 ? [[L, T]] : k === 9 ? [[B, T]] : k === 11 ? [[R, T]] : k === 12 ? [[L, R]] : k === 13 ? [[B, R]] : k === 14 ? [[L, B]] : k === 5 ? (on ? [[T, L], [B, R]] : [[T, R], [B, L]]) : on ? [[L, B], [R, T]] : [[L, T], [R, B]];
    for (const [p, q] of S) go.set(p(), q());
  }
  const out = []; for (const s of [...go.keys()]) { if (!go.has(s)) continue; const l = []; let k = s; while (go.has(k)) { l.push(pts.get(k)); const n = go.get(k); go.delete(k); k = n; } if (l.length > 2) out.push(l); } return out;
}

/** Un'area sola (1 dentro, 0 fuori) con il bordo ammorbidito di r celle. skin: dove la lettura vale; fuori prosegue, cosi' il bordo della pelle non si arrotonda. */
export function areaEdge(m, w, h, r = 2, skin = null) { const a = skin && skin.some(v => v) ? spread(Uint8Array.from(m), skin, new Uint8Array(w * h).fill(1), w, h) : m; return contour(blur(a, w, h, r).map(v => v - .5), w, h); }

/** I bordi di tutte le zone insieme: due zone vicine condividono la stessa linea, senza fessure. Ritorna Map etichetta -> curve. */
export function labelEdges(kind, skin, w, h, r = 2) {
  const n = w * h, all = skin.some(v => v) ? spread(kind, skin, new Uint8Array(n).fill(1), w, h) : kind, ids = [...new Set(all)], F = ids.map(k => blur(Float32Array.from(all, v => v === k ? 1 : 0), w, h, r)), top = new Float32Array(n).fill(-1), two = new Float32Array(n).fill(-1), who = new Uint8Array(n);
  F.forEach((f, k) => { for (let i = 0; i < n; i++) if (f[i] > top[i]) { two[i] = top[i]; top[i] = f[i]; who[i] = k; } else if (f[i] > two[i]) two[i] = f[i]; });
  return new Map(ids.map((id, k) => [id, ids.length === 1 ? [[[0, 0], [w, 0], [w, h], [0, h]]] : contour(F[k].map((v, i) => v - (who[i] === k ? two[i] : top[i])), w, h)]));
}

/** Le curve come Path2D, portate alla misura W x H della foto. */
export function toPath(loops, w, h, W, H) {
  const p = new Path2D(), X = W / w, Y = H / h; for (const l of loops) { const n = l.length, mid = i => [(l[i][0] + l[(i + 1) % n][0]) / 2 * X, (l[i][1] + l[(i + 1) % n][1]) / 2 * Y]; if (n < 5) { l.forEach((q, i) => p[i ? 'lineTo' : 'moveTo'](q[0] * X, q[1] * Y)); p.closePath(); continue; } p.moveTo(...mid(n - 1)); for (let i = 0; i < n; i++) p.quadraticCurveTo(l[i][0] * X, l[i][1] * Y, ...mid(i)); p.closePath(); } return p;
}

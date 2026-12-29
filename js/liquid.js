// Fluidifica: si spingono i pixel come un liquido denso. Una griglia di spostamenti dice, per ogni punto, da dove prendere il colore; i pennelli cambiano la griglia, mai l'immagine.
/** Griglia per un'immagine w x h. s: pixel fra un nodo e l'altro. f: spostamenti x, y; ice: quanto ogni nodo e' bloccato, da 0 a 1. */
export function field(w, h, s = Math.max(2, Math.ceil(Math.sqrt(w * h) / 700))) { const W = Math.ceil(w / s) + 2, H = Math.ceil(h / s) + 2; return { w, h, s, W, H, f: new Float32Array(W * H * 2), ice: new Float32Array(W * H) }; }
export const copy = F => ({ ...F, f: F.f.slice(), ice: F.ice.slice() }), moved = F => F.f.some(v => Math.abs(v) > .02);
const box = (F, x, y, r) => ({ i0: Math.max(0, Math.floor((x - r) / F.s)), j0: Math.max(0, Math.floor((y - r) / F.s)), i1: Math.min(F.W - 1, Math.ceil((x + r) / F.s)), j1: Math.min(F.H - 1, Math.ceil((y + r) / F.s)) });
/** Un colpo di pennello con centro x, y e raggio r. k: push (con dx, dy), back, smooth, bloat, pucker, twirl, freeze, thaw. p: forza da 0 a 1; flip: al contrario. Ritorna il rettangolo cambiato, in pixel. */
export function dab(F, k, x, y, r, p, { dx = 0, dy = 0, flip = false } = {}) {
  const { s, W, f, ice } = F, b = box(F, x, y, r); if (b.i1 < b.i0 || b.j1 < b.j0) return null; const m = k === 'push' ? Math.ceil(Math.hypot(dx, dy) / s) + 2 : k === 'smooth' ? 2 : Math.ceil(r * .2 / s) + 2, o = { i0: Math.max(0, b.i0 - m), j0: Math.max(0, b.j0 - m), i1: Math.min(W - 1, b.i1 + m), j1: Math.min(F.H - 1, b.j1 + m) }, w = o.i1 - o.i0 + 1, h = o.j1 - o.j0 + 1, was = new Float32Array(w * h * 2); for (let j = 0; j < h; j++) was.set(f.subarray(((j + o.j0) * W + o.i0) * 2, ((j + o.j0) * W + o.i1 + 1) * 2), j * w * 2);
  const at = (X, Y, c) => { X = Math.min(w - 1.001, Math.max(0, X / s - o.i0)); Y = Math.min(h - 1.001, Math.max(0, Y / s - o.j0)); const i = X | 0, j = Y | 0, u = X - i, v = Y - j, n = (j * w + i) * 2 + c, d = w * 2; return (was[n] * (1 - u) + was[n + 2] * u) * (1 - v) + (was[n + d] * (1 - u) + was[n + d + 2] * u) * v; }, sg = flip ? -1 : 1;
  for (let j = b.j0; j <= b.j1; j++) for (let i = b.i0; i <= b.i1; i++) {
    const X = i * s, Y = j * s, ux = X - x, uy = Y - y, q = (ux * ux + uy * uy) / (r * r); if (q >= 1) continue; const n = j * W + i; if (k === 'freeze' || k === 'thaw') { const v = Math.min(1, 2.5 * (1 - q)) * p; ice[n] = k === 'freeze' ? Math.max(ice[n], v) : Math.min(ice[n], 1 - v); continue; } const e = (1 - q) ** 2 * p * (1 - ice[n]); if (!e) continue;
    let gx = 0, gy = 0; if (k === 'back') { f[2 * n] *= 1 - e; f[2 * n + 1] *= 1 - e; continue; } if (k === 'smooth') { for (const c of [0, 1]) { const v = (at(X - s, Y, c) + at(X + s, Y, c) + at(X, Y - s, c) + at(X, Y + s, c)) / 4; f[2 * n + c] += (v - f[2 * n + c]) * e; } continue; }
    if (k === 'push') { gx = -dx * e; gy = -dy * e; } else if (k === 'twirl') { const a = -.12 * e * sg, C = Math.cos(a), S = Math.sin(a); gx = C * ux - S * uy - ux; gy = S * ux + C * uy - uy; } else { const g = (k === 'bloat' ? -.1 : .1) * e * sg; gx = ux * g; gy = uy * g; }
    f[2 * n] = at(X + gx, Y + gy, 0) + gx; f[2 * n + 1] = at(X + gx, Y + gy, 1) + gy;
  }
  return { x0: Math.max(0, (b.i0 - 1) * s), y0: Math.max(0, (b.j0 - 1) * s), x1: Math.min(F.w, (b.i1 + 1) * s + 1), y1: Math.min(F.h, (b.j1 + 1) * s + 1) };
}
/** Un tratto da a a b: tanti colpi vicini, cosi' la spinta resta liscia. */
export function pull(F, a, b, r, p) { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L / Math.max(1, r * .12))), dx = (b[0] - a[0]) / n, dy = (b[1] - a[1]) / n; let R = null; for (let i = 0; i < n; i++) { const q = dab(F, 'push', a[0] + dx * (i + .5), a[1] + dy * (i + .5), r, p, { dx, dy }); if (q) R = R ? { x0: Math.min(R.x0, q.x0), y0: Math.min(R.y0, q.y0), x1: Math.max(R.x1, q.x1), y1: Math.max(R.y1, q.y1) } : q; } return R; }
/** Il colore di d nel punto px, py (fra quattro pixel, pesati anche con la trasparenza), scritto in out[k]. */
function pickAt(d, w, h, px, py, out, k) { const I = Math.floor(px), J = Math.floor(py), P = px - I, Q = py - J; let al = 0, r = 0, g = 0, l = 0; for (let m = 0; m < 4; m++) { const c = I + (m & 1), e = J + (m >> 1); if (c < 0 || e < 0 || c >= w || e >= h) continue; const n = (e * w + c) * 4, t = d[n + 3] * (m & 1 ? P : 1 - P) * (m >> 1 ? Q : 1 - Q); if (!t) continue; al += t; r += d[n] * t; g += d[n + 1] * t; l += d[n + 2] * t; } if (al < .5) return; out[k] = r / al; out[k + 1] = g / al; out[k + 2] = l / al; out[k + 3] = al; }
/** Stende d (pixel, w x h) secondo la griglia nel rettangolo b: ritorna i pixel del rettangolo. Dove la griglia e' ferma i pixel restano identici. */
export function paint(F, d, b) {
  const { w, h, s, W, f } = F, bw = b.x1 - b.x0, bh = b.y1 - b.y0, out = new Uint8ClampedArray(bw * bh * 4), a = new Uint32Array(d.buffer, d.byteOffset, w * h), z = new Uint32Array(out.buffer);
  for (let y = 0; y < bh; y++) { const Y = y + b.y0, j = Math.floor(Y / s), v = Y / s - j; for (let x = 0; x < bw; x++) { const X = x + b.x0, i = Math.floor(X / s), u = X / s - i, n = (j * W + i) * 2, q = n + W * 2, A = (1 - u) * (1 - v), B = u * (1 - v), C = (1 - u) * v, D = u * v, sx = f[n] * A + f[n + 2] * B + f[q] * C + f[q + 2] * D, sy = f[n + 1] * A + f[n + 3] * B + f[q + 1] * C + f[q + 3] * D, o = y * bw + x; if (Math.abs(sx) < .004 && Math.abs(sy) < .004) { z[o] = a[Y * w + X]; continue; }
    pickAt(d, w, h, X + sx, Y + sy, out, o * 4); } }
  return out;
}

/* ---------- griglia che si conserva, per riaprirla dopo ---------- */
/** La griglia in poco spazio: solo la parte mossa, con numeri a 16 bit in base64. m: dai suoi pixel a quelli dell'immagine da cui viene. */
export function store(F) {
  const { W, H, s, f } = F; let i0 = W, j0 = H, i1 = -1, j1 = -1, top = 0; for (let j = 0, n = 0; j < H; j++) for (let i = 0; i < W; i++, n += 2) { const v = Math.max(Math.abs(f[n]), Math.abs(f[n + 1])); if (v < .004) continue; if (v > top) top = v; if (i < i0) i0 = i; if (i > i1) i1 = i; if (j < j0) j0 = j; if (j > j1) j1 = j; }
  if (i1 < 0) return blank(); i0--; j0--; const w = i1 - i0 + 2, h = j1 - j0 + 2, k = top / 32767, q = new Int16Array(w * h * 2); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const I = i + i0, J = j + j0; if (I < 0 || J < 0 || I >= W || J >= H) continue; for (const c of [0, 1]) q[(j * w + i) * 2 + c] = Math.round(f[(J * W + I) * 2 + c] / k); }
  const b = new Uint8Array(q.length * 2), v = new DataView(b.buffer); q.forEach((n, i) => v.setInt16(i * 2, n, true)); let t = ''; for (let i = 0; i < b.length; i += 32768) t += String.fromCharCode(...b.subarray(i, i + 32768)); return { W: w, H: h, s, k, d: btoa(t), m: [1, 0, 0, 1, i0 * s, j0 * s] };
}
export const blank = () => ({ W: 2, H: 2, s: 2, k: 0, d: btoa('\0'.repeat(16)), m: [1, 0, 0, 1, 0, 0] });
/** Una griglia salvata va bene? Altrimenti null. */
export function tidyMesh(p) { const n = Number.isFinite, i = v => Number.isInteger(v) && v >= 2 && v <= 4000; if (!p || !i(p.W) || !i(p.H) || p.W * p.H > 4e6 || !n(p.s) || p.s <= 0 || p.s > 1000 || !n(p.k) || p.k < 0 || p.k > 10 || !Array.isArray(p.m) || p.m.length !== 6 || !p.m.every(n) || Math.abs(p.m[0] * p.m[3] - p.m[1] * p.m[2]) < 1e-9 || typeof p.d !== 'string' || p.d.length !== Math.ceil(p.W * p.H * 4 / 3) * 4 || p.d.length * .75 - (p.d.match(/=*$/)[0].length) !== p.W * p.H * 4 || !/^[A-Za-z0-9+/]*={0,2}$/.test(p.d)) return null; return { W: p.W, H: p.H, s: p.s, k: p.k, d: p.d, m: [...p.m] }; }
const kept = new WeakMap(), read = p => { let f = kept.get(p); if (!f) { const t = atob(p.d), b = new Uint8Array(t.length), v = new DataView(b.buffer); for (let i = 0; i < b.length; i++) b[i] = t.charCodeAt(i); f = new Float32Array(p.W * p.H * 2); for (let i = 0; i < f.length; i++) f[i] = v.getInt16(i * 2, true) * p.k; kept.set(p, f); } return f; };
/** Quanto si sposta al massimo un pixel, in pixel della griglia. */
export const reach = p => p.k ? p.k * 32767 * Math.SQRT2 : 0;
/** Il rettangolo della griglia dopo la matrice M. */
export function span(p, M) { const X = (p.W - 1) * p.s, Y = (p.H - 1) * p.s, P = [[0, 0], [X, 0], [0, Y], [X, Y]].map(([x, y]) => [M[0] * x + M[2] * y + M[4], M[1] * x + M[3] * y + M[5]]), a = P.map(q => q[0]), b = P.map(q => q[1]); return { x0: Math.floor(Math.min(...a)), y0: Math.floor(Math.min(...b)), x1: Math.ceil(Math.max(...a)) + 1, y1: Math.ceil(Math.max(...b)) + 1 }; }
const back = M => { const d = M[0] * M[3] - M[1] * M[2], a = M[3] / d, b = -M[1] / d, c = -M[2] / d, e = M[0] / d; return [a, b, c, e, -(a * M[4] + c * M[5]), -(b * M[4] + e * M[5])]; };
/** Lo spostamento salvato nel punto x, y dell'immagine, con la griglia messa da M. */
function shift(p, M) { const f = read(p), I = back(M), { W, H, s } = p, o = [0, 0]; return (x, y) => { const X = (I[0] * x + I[2] * y + I[4]) / s, Y = (I[1] * x + I[3] * y + I[5]) / s; o[0] = o[1] = 0; if (!(X >= 0 && Y >= 0 && X <= W - 1 && Y <= H - 1)) return o; const i = Math.min(W - 2, X | 0), j = Math.min(H - 2, Y | 0), u = X - i, v = Y - j, n = (j * W + i) * 2, q = n + W * 2, A = (1 - u) * (1 - v), B = u * (1 - v), C = (1 - u) * v, D = u * v, a = f[n] * A + f[n + 2] * B + f[q] * C + f[q + 2] * D, b = f[n + 1] * A + f[n + 3] * B + f[q + 1] * C + f[q + 3] * D; o[0] = M[0] * a + M[2] * b; o[1] = M[1] * a + M[3] * b; return o; }; }
/** Rimette una griglia salvata in una nuova F, per continuare a lavorarci. */
export function reload(F, p, M) { const g = shift(p, M); for (let j = 0, n = 0; j < F.H; j++) for (let i = 0; i < F.W; i++, n += 2) { const o = g(i * F.s, j * F.s); F.f[n] = o[0]; F.f[n + 1] = o[1]; } return F; }
/** Stende sul posto i pixel d (w x h) con la griglia salvata, messa da M. */
export function bend(d, w, h, p, M) {
  if (!p.k) return; const src = Uint8ClampedArray.from(d), a = new Uint32Array(src.buffer), z = new Uint32Array(d.buffer, d.byteOffset, w * h), g = shift(p, M), b = span(p, M), x1 = Math.min(w, b.x1), y1 = Math.min(h, b.y1);
  for (let y = Math.max(0, b.y0); y < y1; y++) for (let x = Math.max(0, b.x0); x < x1; x++) { const o = g(x, y); if (Math.abs(o[0]) < .004 && Math.abs(o[1]) < .004) continue; const n = y * w + x; z[n] = 0; pickAt(src, w, h, x + o[0], y + o[1], d, n * 4); }
}

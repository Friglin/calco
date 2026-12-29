// Nei sulla foto, senza interfaccia: definisce quello che la persona ha segnato a grandi linee, e li cerca da solo. Dice dove sono e quanto sono grandi, mai se sono sani.
import { blur, edgeDistance, zones } from './geometry.js';
import { contour } from './edges.js';

const LN = Float32Array.from({ length: 256 }, (_, i) => -Math.log((i + 6) / 261));
/** Quanto e' scuro ogni pixel. In logaritmo: un neo in ombra e uno in luce danno lo stesso salto rispetto alla pelle attorno. */
const dark = (px, n) => { const d = new Float32Array(n); for (let i = 0; i < n; i++) d[i] = .5 * LN[px[i * 4]] + .4 * LN[px[i * 4 + 1]] + .1 * LN[px[i * 4 + 2]]; return d; };
const red = (px, n) => Float32Array.from({ length: n }, (_, i) => LN[px[i * 4]]);

/** Toglie dalla zona la luce e l'ombra del corpo: superficie di secondo grado sulla pelle, senza farsi tirare dalle macchie. Ritorna { r: quanto e' piu' scuro della pelle attorno, noise }. */
export function flat(v, w, h, ok = null) {
  const n = w * h, step = Math.max(1, Math.round(Math.sqrt(n / 3000))), P = []; for (let y = step >> 1; y < h; y += step) for (let x = step >> 1; x < w; x += step) { const i = y * w + x; if (!ok || ok[i]) P.push([x / w * 2 - 1, y / h * 2 - 1, v[i]]); }
  if (P.length < 24) return null; const row = (x, y) => [1, x, y, x * x, x * y, y * y]; let c = null, use = P, noise = 0;
  for (let t = 0; t < 6; t++) {
    const A = Array.from({ length: 6 }, () => new Float64Array(7)); for (const [x, y, q] of use) { const f = row(x, y); for (let a = 0; a < 6; a++) { for (let b = 0; b < 6; b++) A[a][b] += f[a] * f[b]; A[a][6] += f[a] * q; } }
    for (let a = 0; a < 6; a++) A[a][a] += 1e-4 * use.length * (a ? 1 : 0) + 1e-9;
    for (let a = 0; a < 6; a++) { let p = a; for (let b = a + 1; b < 6; b++) if (Math.abs(A[b][a]) > Math.abs(A[p][a])) p = b; [A[a], A[p]] = [A[p], A[a]]; for (let b = 0; b < 6; b++) if (b !== a) { const k = A[b][a] / A[a][a]; for (let j = a; j < 7; j++) A[b][j] -= k * A[a][j]; } }
    c = A.map((q, a) => q[6] / q[a]); const e = P.map(([x, y, q]) => q - row(x, y).reduce((s, f, i) => s + f * c[i], 0)), m = e.map(Math.abs).sort((a, b) => a - b); noise = Math.max(.004, 1.48 * m[Math.floor(m.length * .5)]); const next = P.filter((_, i) => e[i] < 1.6 * noise && e[i] > -3 * noise); if (next.length < 18) break; use = next;
  }
  const r = new Float32Array(n); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const f = row(x / w * 2 - 1, y / h * 2 - 1); r[y * w + x] = v[y * w + x] - (c[0] + c[1] * f[1] + c[2] * f[2] + c[3] * f[3] + c[4] * f[4] + c[5] * f[5]); } return { r, noise };
}
/** La macchia che contiene il pixel k: scende dal suo punto piu' scuro fino a meta' salto. allow: dove puo' arrivare. */
function spot(r, w, h, k, low, allow, seen) {
  const cut = Math.max(low, r[k] * .5), on = new Uint8Array(w * h), q = [k]; on[k] = 1; let edge = 0; for (let a = 0; a < q.length; a++) { const i = q[a], x = i % w, y = (i / w) | 0; for (const [X, Y] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) { const j = Y * w + X; if (X < 0 || Y < 0 || X >= w || Y >= h) { edge++; continue; } if (on[j] || r[j] < cut) continue; if (!allow[j]) { edge++; continue; } on[j] = 1; q.push(j); } } const c0 = q.length;
  for (const i of q) seen[i] = 1; for (let a = 0; a < q.length; a++) { const i = q[a], x = i % w; for (const j of [x ? i - 1 : i, x < w - 1 ? i + 1 : i, i - w, i + w]) if (j >= 0 && j < seen.length && !seen[j] && r[j] > low * .5 && r[j] <= r[i] + .004) { seen[j] = 1; q.push(j); } } // anche la sfumatura attorno, scendendo: non e' un altro neo
  q.length = c0; if (q.length < 5) return null; // peli e sbavature sottili attaccati al bordo si tolgono, i buchi (un riflesso al centro) si chiudono
  const s = blur(on, w, h, q.length > 60 ? 2 : 1, 1); let c = 0, X = 0, Y = 0, sum = 0; const m = new Uint8Array(w * h); for (let i = 0; i < m.length; i++) if (s[i] > .5) { m[i] = 1; c++; X += i % w; Y += (i / w) | 0; sum += r[i]; } if (c < 5) return null; X /= c; Y /= c;
  let xx = 0, yy = 0, xy = 0; for (let i = 0; i < m.length; i++) if (m[i]) { const x = i % w - X, y = ((i / w) | 0) - Y; xx += x * x; yy += y * y; xy += x * y; } xx = xx / c + 1 / 12; yy = yy / c + 1 / 12; xy /= c; const d = Math.sqrt((xx - yy) ** 2 / 4 + xy * xy), l1 = (xx + yy) / 2 + d, l2 = Math.max(1e-6, (xx + yy) / 2 - d);
  return { soft: s, m, area: c, x: X + .5, y: Y + .5, long: 4 * Math.sqrt(l1), thin: 4 * Math.sqrt(l2), fill: c / (4 * Math.PI * Math.sqrt(l1 * l2)), mean: sum / c, peak: r[k], open: edge / (3.6 * Math.sqrt(q.length)) };
}
const loopOf = (s, w, h) => contour(s.soft.map(v => v - .5), w, h).sort((a, b) => b.length - a.length)[0];
/**
 * Dentro una zona segnata a grandi linee (region: 1 dove si e' passati) trova il neo e il suo bordo.
 * px: ritaglio della foto RGBA, con un po' di pelle attorno alla zona. ok: dove c'e' pelle, facoltativo.
 * Ritorna i nei dal piu' evidente: { x, y, long, thin, area, mean, noise, loop } in pixel del ritaglio. Vuoto se non si distingue niente.
 */
export function define({ px, w, h, region, ok = null }) {
  const n = w * h, v0 = dark(px, n); let size = 0; for (let i = 0; i < n; i++) size += region[i]; if (!size) return []; size = Math.sqrt(size);
  const v = blur(v0, w, h, size > 90 ? 2 : 1, 1), F = flat(v, w, h, ok) || flat(v, w, h); if (!F) return []; const { r, noise } = F, low = Math.max(.06, 3 * noise), pad = Math.max(2, Math.round(size * .22)), allow = blur(region, w, h, pad, 1).map(q => q > .02 ? 1 : 0), seen = new Uint8Array(n), out = [];
  for (let t = 0; t < 40; t++) { let k = -1, b = low; for (let i = 0; i < n; i++) if (region[i] && !seen[i] && r[i] > b) { b = r[i]; k = i; } if (k < 0) break; const s = spot(r, w, h, k, low * .7, allow, seen); if (!s || s.long > 3 * s.thin || s.fill < .6 || s.open > .3) continue; out.push({ ...s, noise, score: s.mean * Math.sqrt(s.area) * s.fill }); }
  out.sort((a, b) => b.score - a.score); return out.filter((s, i) => s.score > .55 * out[0].score && s.mean > .09 && s.mean > 3.5 * noise && !out.slice(0, i).some(b => Math.hypot(b.x - s.x, b.y - s.y) < .85 * b.long + s.long / 2)) // attaccato a uno piu' evidente: e' la sua sfumatura
    .slice(0, 12).map(s => ({ x: s.x, y: s.y, long: s.long, thin: s.thin, area: s.area, mean: s.mean, noise, loop: loopOf(s, w, h) })).filter(s => s.loop);
}

/** Tutti i punti che potrebbero essere nei, con quello che serve a giudicarli. px: foto RGBA; mask: 1 dove si puo' cercare; perCm: pixel per centimetro. */
export function candidates({ px, w, h, mask, perCm }) {
  const n = w * h, v0 = dark(px, n), R0 = red(px, n), M = Float32Array.from(mask), out = [], seen = new Uint8Array(n);
  let mean = 0, c = 0; for (let i = 0; i < n; i++) if (mask[i]) { mean += v0[i]; c++; } if (c < 400) return []; mean /= c; const v = Float32Array.from(v0, (q, i) => mask[i] ? q - mean : 0);
  const near = r => { const a = blur(v, w, h, r, 2), b = blur(M, w, h, r, 2); return a.map((q, i) => b[i] > .02 ? q / b[i] : 0); }, tops = [];
  for (const mm of [2, 3.2, 5, 8]) { const s = mm / 10 * perCm; if (s < 3) continue; const a = near(Math.max(1, Math.round(s * .22))), b = near(Math.max(2, Math.round(s * .8))), q = Math.max(2, Math.round(s * .5)); for (let y = q; y < h - q; y++) for (let x = q; x < w - q; x++) { const i = y * w + x, d = a[i] - b[i]; if (!mask[i] || d < .05) continue; let top = true; for (let Y = -q; Y <= q && top; Y++) for (let X = -q; X <= q; X++) { const j = i + Y * w + X; if (a[j] - b[j] > d) { top = false; break; } } if (top) tops.push({ x, y, d, s }); } }
  tops.sort((a, b) => b.d - a.d);
  for (const t of tops.slice(0, 900)) {
    if (seen[t.y * w + t.x]) continue; const m = Math.ceil(t.s * 1.9) + 3, x0 = Math.max(0, t.x - m), y0 = Math.max(0, t.y - m), W = Math.min(w, t.x + m + 1) - x0, H = Math.min(h, t.y + m + 1) - y0, N = W * H, u = new Float32Array(N), rr = new Float32Array(N), ok = new Uint8Array(N), region = new Uint8Array(N);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y + y0) * w + x + x0, j = y * W + x; u[j] = v0[i]; rr[j] = R0[i]; ok[j] = mask[i]; region[j] = Math.hypot(x + x0 - t.x, y + y0 - t.y) <= t.s * .95 ? 1 : 0; }
    const F = flat(blur(u, W, H, 1, 1), W, H, ok), G = flat(rr, W, H, ok); if (!F || !G) continue; const { r, noise } = F; let k = -1, b = .05; for (let i = 0; i < N; i++) if (region[i] && r[i] > b) { b = r[i]; k = i; } if (k < 0) continue;
    const s = spot(r, W, H, k, .03, region, new Uint8Array(N)); if (!s) continue; let R = 0, bad = 0; for (let i = 0; i < N; i++) if (s.m[i]) { R += G.r[i]; if (!ok[i]) bad++; }
    // la pelle attorno, a spicchi: un neo e' piu' scuro di tutti i suoi vicini, un pelo o una piega no
    const S = Array.from({ length: 8 }, () => [0, 0]), rad = s.long / 2; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const dx = x + .5 - s.x, dy = y + .5 - s.y, d = Math.hypot(dx, dy); if (d < rad * 1.25 + 1 || d > rad * 1.9 + 2 || !ok[y * W + x]) continue; const q = S[Math.floor((Math.atan2(dy, dx) / Math.PI + 1) * 4) & 7]; q[0] += r[y * W + x]; q[1]++; }
    const A = S.map(([a, c]) => c > 2 ? a / c : NaN).filter(q => q === q); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (s.m[y * W + x]) seen[(y + y0) * w + x + x0] = 1;
    out.push({ x: s.x + x0, y: s.y + y0, long: s.long, thin: s.thin, area: s.area, mm: s.long / perCm * 10, mean: s.mean, noise, fill: s.fill, open: s.open, red: R / s.area / s.mean, ring: A.length > 5 ? Math.max(...A) / s.mean : 9, low: A.length > 5 ? Math.min(...A) / s.mean : -9, bad: bad / s.area, loop: () => loopOf(s, W, H)?.map(([x, y]) => [x + x0, y + y0]) });
  }
  return out;
}
/** Un candidato e' abbastanza simile a un neo da mostrarlo? Meglio qualcuno in meno che la foto piena di cerchi: gli altri si segnano a mano. */
export const likely = m => m.mm >= 1.4 && m.mm <= 9 && m.mean > .16 && m.mean > 4.5 * m.noise && m.long < 1.75 * m.thin && m.fill > .85 && m.ring < .33 && m.low > -.5 && m.open < .12 && m.bad < .02 && m.red > .42 && m.red < 1.22;
/** Dove si cerca: pelle a piu' di 3 mm dal bordo, non sul viso, non sui tatuaggi. Le macchie d'inchiostro piccole restano: di solito sono proprio nei. Tutto in celle della foto. */
export function where({ gm, kind, ink, gw, gh, perCm, head }) {
  const d = edgeDistance(gm, gw, gh), on = ink ? Uint8Array.from(ink, v => v > .3 ? 1 : 0) : null; if (on) { const { at, list } = zones(new Uint8Array(on.length), on, gw, gh), tiny = new Set(list.filter(z => z.area < .6 * perCm * perCm).map(z => z.id)); for (let i = 0; i < on.length; i++) if (tiny.has(at[i])) on[i] = 0; }
  return Uint8Array.from(gm, (v, i) => v && kind[i] !== head && d[i] > .3 * perCm && !(on && on[i]) ? 1 : 0);
}
/** I possibili nei della foto. cells: vedi where; perCm: pixel della foto per centimetro. */
export function find({ px, w, h, cells, gw, gh, perCm }) {
  const mask = new Uint8Array(w * h); for (let y = 0; y < h; y++) { const Y = Math.min(gh - 1, y * gh / h | 0) * gw; for (let x = 0; x < w; x++) mask[y * w + x] = cells[Y + Math.min(gw - 1, x * gw / w | 0)]; }
  return candidates({ px, w, h, mask, perCm }).filter(likely).sort((a, b) => b.mean - a.mean).slice(0, 80).map(m => ({ x: m.x, y: m.y, long: m.long, loop: m.loop() })).filter(m => m.loop);
}

// Nei sulla foto, senza interfaccia: definisce quello che la persona ha segnato a grandi linee, e li cerca da solo. Dice dove sono e quanto sono grandi, mai se sono sani.
import { blur, edgeDistance, zones } from './geometry.js';
import { contour } from './edges.js';
import { NETS } from './moles-net.js';

const LN = Float32Array.from({ length: 256 }, (_, i) => -Math.log((i + 6) / 261));
/** Quanto e' scuro ogni pixel. In logaritmo: un neo in ombra e uno in luce danno lo stesso salto rispetto alla pelle attorno. */
const dark = (px, n) => { const d = new Float32Array(n); for (let i = 0; i < n; i++) d[i] = .5 * LN[px[i * 4]] + .4 * LN[px[i * 4 + 1]] + .1 * LN[px[i * 4 + 2]]; return d; };
const red = (px, n) => Float32Array.from({ length: n }, (_, i) => LN[px[i * 4]]);

/** Toglie dalla zona la luce e l'ombra del corpo: superficie di secondo grado sulla pelle, senza farsi tirare dalle macchie. Ritorna { r: quanto e' piu' scuro della pelle attorno, noise }. */
export function flat(v, w, h, ok = null, most = 3000) {
  const n = w * h, step = Math.max(1, Math.round(Math.sqrt(n / most))), P = []; for (let y = step >> 1; y < h; y += step) for (let x = step >> 1; x < w; x += step) { const i = y * w + x; if (!ok || ok[i]) P.push([x / w * 2 - 1, y / h * 2 - 1, v[i]]); }
  if (P.length < 24) return null; const row = (x, y) => [1, x, y, x * x, x * y, y * y]; let c = null, use = P, noise = 0;
  for (let t = 0; t < 6; t++) {
    const A = Array.from({ length: 6 }, () => new Float64Array(7)); for (const [x, y, q] of use) { const f = row(x, y); for (let a = 0; a < 6; a++) { for (let b = 0; b < 6; b++) A[a][b] += f[a] * f[b]; A[a][6] += f[a] * q; } }
    for (let a = 0; a < 6; a++) A[a][a] += 1e-4 * use.length * (a ? 1 : 0) + 1e-9;
    for (let a = 0; a < 6; a++) { let p = a; for (let b = a + 1; b < 6; b++) if (Math.abs(A[b][a]) > Math.abs(A[p][a])) p = b; [A[a], A[p]] = [A[p], A[a]]; for (let b = 0; b < 6; b++) if (b !== a) { const k = A[b][a] / A[a][a]; for (let j = a; j < 7; j++) A[b][j] -= k * A[a][j]; } }
    c = A.map((q, a) => q[6] / q[a]); const e = P.map(([x, y, q]) => q - row(x, y).reduce((s, f, i) => s + f * c[i], 0)), m = e.map(Math.abs).sort((a, b) => a - b); noise = Math.max(.004, 1.48 * m[Math.floor(m.length * .5)]); const next = P.filter((_, i) => e[i] < 1.6 * noise && e[i] > -3 * noise); if (next.length < 18) break; use = next;
  }
  const r = new Float32Array(n), [c0, c1, c2, c3, c4, c5] = c; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const X = x / w * 2 - 1, Y = y / h * 2 - 1; r[y * w + x] = v[y * w + x] - (c0 + c1 * X + c2 * Y + c3 * X * X + c4 * X * Y + c5 * Y * Y); } return { r, noise };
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
/** La pelle attorno alla macchia, a otto spicchi, rispetto a lei: un neo e' piu' scuro di tutti i suoi vicini, un pelo o una piega no. Ritorna { max, min } o null se si vede troppo poco. */
function around(s, r, w, h, ok = null) {
  const S = Array.from({ length: 8 }, () => [0, 0]), rad = s.long / 2; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const dx = x + .5 - s.x, dy = y + .5 - s.y, d = Math.hypot(dx, dy); if (d < rad * 1.25 + 1 || d > rad * 1.9 + 2 || (ok && !ok[y * w + x])) continue; const q = S[Math.floor((Math.atan2(dy, dx) / Math.PI + 1) * 4) & 7]; q[0] += r[y * w + x]; q[1]++; }
  const A = S.map(([a, c]) => c > 2 ? a / c : NaN).filter(q => q === q); return A.length > 5 ? { max: Math.max(...A) / s.mean, min: Math.min(...A) / s.mean } : null;
}
/**
 * Dentro una zona segnata a grandi linee (region: 1 dove si e' passati) trova il neo e il suo bordo.
 * Ogni macchia si confronta con la pelle vicina a lei, non con tutto il ritaglio: cosi' il risultato non cambia se il segno e' largo o stretto, col pennello o col lazo.
 * px: ritaglio della foto RGBA, con un po' di pelle attorno alla zona. ok: dove c'e' pelle, facoltativo.
 * Ritorna i nei dal piu' evidente: { x, y, long, thin, area, mean, noise, loop } in pixel del ritaglio. Se ce n'e' solo uno debole, ma nel mezzo del segno, ritorna quello con weak: true. Vuoto se non si distingue niente: allora vale la zona disegnata, vedi outline.
 */
export function define({ px, w, h, region, ok = null }) {
  const n = w * h, v0 = dark(px, n); let size = 0; for (let i = 0; i < n; i++) size += region[i]; if (!size) return []; size = Math.sqrt(size);
  const pad = Math.max(2, Math.round(size * .22)), allow = blur(region, w, h, pad, 1).map(q => q > .02 ? 1 : 0), D = edgeDistance(region, w, h), deep = D.reduce((a, b) => Math.max(a, b), 1), found = [];
  for (let s = size * 1.1; s >= 4; s /= 1.5) {
    const b = blur(v0, w, h, Math.max(2, Math.round(s * .8)), 2), a = blur(v0, w, h, Math.max(1, Math.round(s * .2)), 1).map((v, i) => v - b[i]), q = Math.max(1, Math.round(s * .4)), tops = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x, d = a[i]; if (!region[i] || d < .015 || (x && a[i - 1] > d) || (x < w - 1 && a[i + 1] > d) || (y && a[i - w] > d) || (y < h - 1 && a[i + w] > d)) continue; let top = true; for (let Y = Math.max(0, y - q); Y <= Math.min(h - 1, y + q) && top; Y++) for (let X = Math.max(0, x - q); X <= Math.min(w - 1, x + q); X++) if (a[Y * w + X] > d) { top = false; break; } if (top) tops.push({ x, y, d }); }
    tops.sort((a, b) => b.d - a.d);
    for (const t of tops.slice(0, 14)) {
      const m = Math.ceil(s * 1.7) + 4, x0 = Math.max(0, t.x - m), y0 = Math.max(0, t.y - m), W = Math.min(w, t.x + m + 1) - x0, H = Math.min(h, t.y + m + 1) - y0, N = W * H, u = new Float32Array(N), good = new Uint8Array(N), can = new Uint8Array(N); let k = -1, skin = 0;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y + y0) * w + x + x0, j = y * W + x; u[j] = v0[i]; good[j] = ok ? ok[i] : 1; skin += good[j]; can[j] = allow[i] && (x + x0 - t.x) ** 2 + (y + y0 - t.y) ** 2 <= (s * 1.15) ** 2 ? 1 : 0; }
      const F = flat(blur(u, W, H, s > 24 ? 2 : 1, 1), W, H, skin > .4 * N ? good : null, 700); if (!F) continue; const { r, noise } = F; let top = .02; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const j = y * W + x; if (can[j] && region[(y + y0) * w + x + x0] && r[j] > top && (x + x0 - t.x) ** 2 + (y + y0 - t.y) ** 2 <= (s * .5) ** 2) { top = r[j]; k = j; } } if (k < 0) continue;
      const c = spot(r, W, H, k, Math.max(.015, 1.2 * noise), can, new Uint8Array(N)); if (!c || c.long > 3 * c.thin || c.fill < .6 || c.open > .3) continue; const R = around(c, r, W, H), ring = R ? Math.max(0, R.max) : .5; if (ring > .75) continue;
      const X = c.x + x0, Y = c.y + y0, mid = D[Math.min(h - 1, Math.max(0, Y | 0)) * w + Math.min(w - 1, Math.max(0, X | 0))] / deep;
      found.push({ x: X, y: Y, long: c.long, thin: c.thin, area: c.area, mean: c.mean, noise, ring, mid, score: c.mean * Math.sqrt(c.area) * c.fill * (1 - ring) * (.6 + .4 * mid), loop: () => loopOf(c, W, H)?.map(([x, y]) => [x + x0, y + y0]) });
    }
  }
  found.sort((a, b) => b.score - a.score); const same = (b, s) => Math.hypot(b.x - s.x, b.y - s.y) < .85 * b.long + s.long / 2; // attaccato a uno piu' evidente: e' la sua sfumatura
  const round = s => s.long < 1.9 * s.thin || s.ring < .35, sure = found.filter(s => round(s) && s.mean > .08 && s.mean > 3.2 * s.noise && s.ring < .6), out = []; for (const s of sure) if (s.score > .55 * sure[0].score && !out.some(b => same(b, s))) out.push(s);
  if (!out.length) { const s = found.find(s => round(s) && s.mean > .03 && s.mean > 1.8 * s.noise && s.ring < .5 && s.mid > .4); if (s) out.push({ ...s, weak: true }); }
  return out.slice(0, 12).map(s => ({ ...s, loop: s.loop() })).filter(s => s.loop);
}
/** La zona disegnata cosi' com'e', quando non si distingue niente: chi guarda la foto ha ragione. Stessa forma di define. */
export function outline(region, w, h) {
  const loop = contour(blur(region, w, h, 1, 1).map(v => v - .5), w, h).sort((a, b) => b.length - a.length)[0]; if (!loop) return null; let c = 0, X = 0, Y = 0; for (let i = 0; i < region.length; i++) if (region[i]) { c++; X += i % w + .5; Y += ((i / w) | 0) + .5; }
  return { x: X / c, y: Y / c, long: 2 * Math.sqrt(c / Math.PI), loop };
}
const inside = (l, x, y) => { let on = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) { const [a, b] = l[i], [c, d] = l[j]; if ((b > y) !== (d > y) && x < (c - a) * (y - b) / (d - b) + a) on = !on; } return on; };
/** Raggio minimo dei cerchi, uguale per tutti: di solito 7, piu' stretto se i nei sono fitti, cosi' non coprono la pelle. W, H: misure della foto sullo schermo. */
export function tight(L, W, H) { const g = L.map(m => { let d = 99; for (const n of L) if (n !== m) d = Math.min(d, Math.hypot((m.x - n.x) * W, (m.y - n.y) * H)); return d; }).sort((a, b) => a - b); return Math.min(7, Math.max(2.5, (g[g.length >> 2] ?? 99) / 2 - .5)); }
/** Due segni { x, y, long, loop } sono lo stesso neo? Si', se il centro di uno cade dentro l'altro. W, H: misure della foto se le posizioni vanno da 0 a 1. */
export const same = (m, n, W = 1, H = 1) => Math.hypot((m.x - n.x) * W, (m.y - n.y) * H) < Math.min(m.long, n.long) / 2 || inside(m.loop, n.x, n.y) || inside(n.loop, m.x, m.y);
/** Il lazo ha fatto un giro, o e' una riga che non racchiude niente? In quel caso la riga vale come una pennellata. */
export function encloses(pts) {
  let A = 0, L = 0; for (let i = 0; i < pts.length; i++) { const [a, b] = pts[i], [c, d] = pts[(i + 1) % pts.length]; A += a * d - b * c; L += Math.hypot(c - a, d - b); } return L > 0 && 2 * Math.PI * Math.abs(A) / (L * L) > .15;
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
    const A = around(s, r, W, H, ok); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (s.m[y * W + x]) seen[(y + y0) * w + x + x0] = 1;
    out.push({ x: s.x + x0, y: s.y + y0, long: s.long, thin: s.thin, area: s.area, mm: s.long / perCm * 10, mean: s.mean, noise, fill: s.fill, open: s.open, red: R / s.area / s.mean, ring: A ? A.max : 9, low: A ? A.min : -9, bad: bad / s.area, loop: () => loopOf(s, W, H)?.map(([x, y]) => [x + x0, y + y0]) });
  }
  return out;
}
/** Potrebbe essere un neo? Filtro largo: poi decide il giudice, guardando la macchia con la pelle attorno. */
export const maybe = m => m.mm >= 1.2 && m.mm <= 10 && m.mean > .09 && m.mean > 3 * m.noise && m.long < 2.3 * m.thin && m.fill > .75 && m.ring < .55 && m.low > -1.2 && m.open < .3 && m.bad < .05 && m.red > .1 && m.red < 1.6;
export const SEE = 24;
/** Il riquadro che guarda il giudice: 24 x 24 punti larghi quattro volte e mezza la macchia. Tre colori in logaritmo rispetto alla pelle attorno, piu' dove si puo' cercare. */
export function patch(px, mask, w, h, m) {
  const S = SEE, n = S * S, out = new Float32Array(4 * n), side = Math.max(4.5 * m.long, 14), step = side / S, k = Math.max(1, Math.min(4, Math.ceil(step))), W = new Float32Array(n);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const o = y * S + x; for (let b = 0; b < k; b++) for (let a = 0; a < k; a++) {
    const X = m.x - side / 2 + (x + (a + .5) / k) * step - .5, Y = m.y - side / 2 + (y + (b + .5) / k) * step - .5, x0 = Math.floor(X), y0 = Math.floor(Y); if (x0 < 0 || y0 < 0 || x0 >= w - 1 || y0 >= h - 1) continue; const u = X - x0, v = Y - y0, i = y0 * w + x0;
    for (const [j, q] of [[i, (1 - u) * (1 - v)], [i + 1, u * (1 - v)], [i + w, (1 - u) * v], [i + w + 1, u * v]]) { for (let c = 0; c < 3; c++) out[c * n + o] += q * LN[px[j * 4 + c]]; out[3 * n + o] += q * mask[j]; W[o] += q; } } }
  for (let c = 0; c < 4; c++) for (let o = 0; o < n; o++) if (W[o]) out[c * n + o] /= W[o];
  for (let c = 0; c < 3; c++) { const L = []; for (let o = 0; o < n; o++) if (W[o] > .5 * k * k) L.push(out[c * n + o]); L.sort((a, b) => a - b); const z = L[L.length >> 1] || 0; for (let o = 0; o < n; o++) out[c * n + o] = W[o] ? Math.max(-1.5, Math.min(1.5, out[c * n + o] - z)) : 0; }
  return out;
}
/** Una rete piccolissima, pesi in moles-net.js: tre passaggi 3 x 3 sul riquadro, poi insieme alle misure della macchia. Ritorna un voto: sopra zero e' piu' neo che altro. */
let nets = null; const bytes = t => Int8Array.from(atob(t), c => c.charCodeAt(0));
export function judge(P, m) {
  nets ||= NETS.map(L => L.map(([k, t]) => { const b = bytes(t); return Float32Array.from(b, v => v * k); })); const M = [Math.log(m.mm / 3), m.mean * 4 - 1, Math.min(m.mean / Math.max(m.noise, .004), 20) / 10 - 1, m.long / m.thin - 1.3, (m.fill - .95) * 8, m.ring * 3, Math.max(-1.5, m.low), m.red - .8, Math.log(m.long / 10)]; let sum = 0;
  for (const N of nets) {
    let x = Float32Array.from(P, (v, i) => i < 3 * SEE * SEE ? v * 3 : v), c = 4, s = SEE;
    for (const [l, d] of [[0, 12], [2, 20], [4, 28]]) {
      const W = N[l], y = new Float32Array(d * (s >> 1) ** 2), a = new Float32Array(s * s);
      for (let o = 0; o < d; o++) {
        a.fill(N[l + 1][o]);
        for (let i = 0; i < c; i++) for (let k = 0; k < 9; k++) { const g = W[(o * c + i) * 9 + k], u = k % 3 - 1, b = (k / 3 | 0) - 1, x0 = Math.max(0, -u), x1 = Math.min(s, s - u); for (let Y = Math.max(0, -b), e = Math.min(s, s - b); Y < e; Y++) for (let q = Y * s + x0, z = Y * s + x1, f = i * s * s + b * s + u; q < z; q++) a[q] += g * x[f + q]; }
        for (let Y = 0; Y < s; Y++) for (let X = 0; X < s; X++) { const k = (o * (s >> 1) + (Y >> 1)) * (s >> 1) + (X >> 1), v = a[Y * s + X]; if (v > y[k]) y[k] = v; } // il massimo di ogni quadretto parte da zero: vale anche da soglia
      }
      x = y; c = d; s >>= 1;
    }
    const all = [...x, ...M], n = all.length; let out = N[9][0]; for (let o = 0; o < 20; o++) { let v = N[7][o]; for (let i = 0; i < n; i++) v += N[6][o * n + i] * all[i]; if (v > 0) out += N[8][o] * v; } sum += out;
  }
  return sum / nets.length;
}
/** Si mostra? Meglio qualcuno in meno che la foto piena di cerchi, gli altri si segnano a mano: piu' la macchia e' sbiadita, piu' il voto deve essere alto. */
export const likely = (m, vote) => vote > 1.1 - 3 * Math.min(m.mean, .4);
/** Dove si cerca: pelle a piu' di 3 mm dal bordo, non sul viso, non sui tatuaggi. Le macchie d'inchiostro piccole restano: di solito sono proprio nei. Tutto in celle della foto. */
export function where({ gm, kind, ink, gw, gh, perCm, head }) {
  const d = edgeDistance(gm, gw, gh), on = ink ? Uint8Array.from(ink, v => v > .3 ? 1 : 0) : null; if (on) { const { at, list } = zones(new Uint8Array(on.length), on, gw, gh), tiny = new Set(list.filter(z => z.area < .6 * perCm * perCm).map(z => z.id)); for (let i = 0; i < on.length; i++) if (tiny.has(at[i])) on[i] = 0; }
  return Uint8Array.from(gm, (v, i) => v && kind[i] !== head && d[i] > .3 * perCm && !(on && on[i]) ? 1 : 0);
}
/** I possibili nei della foto. cells: vedi where; perCm: pixel della foto per centimetro. */
export function find({ px, w, h, cells, gw, gh, perCm }) {
  const mask = new Uint8Array(w * h); for (let y = 0; y < h; y++) { const Y = Math.min(gh - 1, y * gh / h | 0) * gw; for (let x = 0; x < w; x++) mask[y * w + x] = cells[Y + Math.min(gw - 1, x * gw / w | 0)]; }
  return candidates({ px, w, h, mask, perCm }).filter(m => maybe(m) && likely(m, judge(patch(px, mask, w, h, m), m))).sort((a, b) => b.mean - a.mean).slice(0, 80).map(m => ({ x: m.x, y: m.y, long: m.long, loop: m.loop() })).filter(m => m.loop);
}

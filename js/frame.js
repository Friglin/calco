// Riquadro del tatuaggio scelto: una sola curva chiusa e liscia, anche dove la pelle finisce o si interrompe.
/**
 * Ritorna i punti del contorno in celle della griglia, a partire dall'angolo in alto a sinistra e in senso orario: N per lato,
 * quindi angoli in 0, N, 2N, 3N e meta' dei lati in mezzo. Terzo valore: 1 se li' sotto c'e' pelle.
 * Si parte dall'andamento generale del disegno sulla foto (piano) e si aggiunge lo scarto delle celle vicine: sulla pelle il
 * bordo segue le curve, oltre il profilo prosegue nella stessa direzione senza scatti.
 * at(i): coordinate nel disegno (cm dal centro) della cella i, o null. C: centro del tatuaggio in celle.
 */
export function ring(at, w, h, tw, th, C, N = 24) {
  const P = [], A = tw * .62, B = th * .62 + tw * .04, n0 = w * h; for (let i = 0; i < n0; i++) { const p = at(i); if (p && Math.abs(p[0]) < A && Math.abs(p[1]) < B) P.push([p[0], p[1], i % w, (i / w) | 0]); } const all = P.length;
  if (all < 6) return null; const st = Math.max(1, Math.round(Math.sqrt(all / 900))), Q = P.filter(p => !(p[2] % st) && !(p[3] % st)); let S = Q.length > 40 ? Q : P;
  // piano ai minimi quadrati, partendo dal centro (la parte piu' affidabile) e allargandosi a chi e' d'accordo: vicino al profilo la pelle
  // scorcia e non deve piegare tutto. Chi sta di lato rispetto a dove dovrebbe e' uno strappo, non una curva, e non conta
  let M = null, near0 = (p, k) => Math.exp(-((p[0] / tw) ** 2 + (p[1] / th) ** 2) * k), W = S.map(p => near0(p, 14)); const far = (p, side) => { const [x, y] = M(p[0], p[1]), a = p[2] - x, b = p[3] - y; if (!side) return Math.hypot(a, b); const [ox, oy] = M(0, 0), u = x - ox, v = y - oy; return Math.abs(a * v - b * u) / (Math.hypot(u, v) || 1); };
  const lim = () => .16 * Math.max(tw, th) / Math.min(...cell(M)); for (let t = 0; t < 6; t++) { M = plane(S, W, C, tw, th) || M; if (!M) return null; const r = S.map(p => far(p)), m = [...r].sort((a, b) => a - b)[r.length >> 1] + .5, L = lim(); W = S.map((p, i) => far(p, 1) > L ? 0 : near0(p, 9 - t) / (1 + (r[i] / (2 * m)) ** 2)); if (!W.some(v => v)) return null; }
  { const L = lim(), ok = S.filter(p => far(p, 1) < L); if (ok.length > S.length * .4) S = ok; }
  const D = S.map(p => { const [x, y] = M(p[0], p[1]); return [p[2] - x, p[3] - y]; }), e = (Math.max(tw, th) * .02) ** 2, gap = 2.2 * Math.max(...cell(M)) ** 2 * st * st, out = [], K = [[-1, -1, 1, 0], [1, -1, 0, 1], [1, 1, -1, 0], [-1, 1, 0, -1]];
  const m = S.length, sx = Float64Array.from(S, p => p[0]), sy = Float64Array.from(S, p => p[1]), du = Float64Array.from(D, p => p[0]), dv = Float64Array.from(D, p => p[1]), far2 = new Float64Array(m);
  for (const [a, b, c, d] of K) for (let i = 0; i < N; i++) { const X = (a + 2 * c * i / N) * tw / 2, Y = (b + 2 * d * i / N) * th / 2; let q = 0, u = 0, v = 0, near = 1e9; for (let j = 0; j < m; j++) { const x = (sx[j] - X) ** 2 + (sy[j] - Y) ** 2; far2[j] = x; if (x < near) near = x; } const soft = e + near * .6; for (let j = 0; j < m; j++) { const k = 1 / (far2[j] + soft) ** 2; q += k; u += k * du[j]; v += k * dv[j]; } out.push([u / q, v / q, near < gap ? 1 : 0, X, Y]); }
  // lo scarto si ammorbidisce lungo ogni lato: poco sulla pelle, molto dove il disegno prosegue oltre
  const n = out.length; for (let t = 0; t < 14; t++) { const was = out.map(p => [p[0], p[1]]); for (let i = 0; i < n; i++) { if (out[i][2] && t > 2 || !(i % N)) continue; const a = was[i - 1], b = was[(i + 1) % n], c = was[i]; out[i][0] = (a[0] + 2 * c[0] + b[0]) / 4; out[i][1] = (a[1] + 2 * c[1] + b[1]) / 4; } }
  return out.map(([u, v, on, X, Y]) => { const [x, y] = M(X, Y); return [x + u, y + v, on]; });
}
/** Quanti cm del disegno copre una cella, nelle due direzioni del piano. */
function cell(M) { const o = M(0, 0), a = M(1, 0), b = M(0, 1); return [1 / Math.max(.3, Math.hypot(a[0] - o[0], a[1] - o[1])), 1 / Math.max(.3, Math.hypot(b[0] - o[0], b[1] - o[1]))]; }
/** Piano (X, Y) -> celle, tenuto vicino al centro C, che e' noto; un poco di freno evita direzioni inventate quando si vede solo una striscia. */
function plane(S, W, C, tw, th) {
  let n = 0, mx = 0, my = 0, ma = 0, mb = 0; W = [...W, W.reduce((a, b) => a + b, 0) * .5]; S = [...S, [0, 0, ...C]]; S.forEach((p, i) => { const k = W[i]; n += k; mx += k * p[0]; my += k * p[1]; ma += k * p[2]; mb += k * p[3]; }); if (!n) return null; mx /= n; my /= n; ma /= n; mb /= n;
  let xx = 0, xy = 0, yy = 0, xa = 0, ya = 0, xb = 0, yb = 0; S.forEach((p, i) => { const k = W[i], x = p[0] - mx, y = p[1] - my, a = p[2] - ma, b = p[3] - mb; xx += k * x * x; xy += k * x * y; yy += k * y * y; xa += k * x * a; ya += k * y * a; xb += k * x * b; yb += k * y * b; });
  // somiglianza (ruota e ingrandisce soltanto) come punto di partenza: e' stabile anche con pochi dati
  const T = xx + yy || 1, p = (xa + yb) / T, q = (xb - ya) / T, f = .08, rx = f * n * tw * tw / 12, ry = f * n * th * th / 12, X = xx + rx, Y = yy + ry, d = X * Y - xy * xy; if (!(d > 1e-9)) return null;
  const s1 = xa + rx * p, s2 = ya - ry * q, s3 = xb + rx * q, s4 = yb + ry * p, a = (s1 * Y - s2 * xy) / d, b = (X * s2 - xy * s1) / d, c = (s3 * Y - s4 * xy) / d, e = (X * s4 - xy * s3) / d; return (u, v) => [ma + a * (u - mx) + b * (v - my), mb + c * (u - mx) + e * (v - my)];
}
/** Tracciati per lo schermo: pieno sulla pelle, tenue dove il disegno prosegue oltre. pts: [x, y, pelle]. */
export function paths(pts) {
  const n = pts.length, f = v => v.toFixed(1); let on = '', off = ''; for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n], t = `M${f(a[0])} ${f(a[1])}L${f(b[0])} ${f(b[1])}`; if (a[2] && b[2]) on += i && pts[i - 1][2] && a[2] ? `L${f(b[0])} ${f(b[1])}` : t; else off += i && off && !(pts[i - 1][2] && a[2]) ? `L${f(b[0])} ${f(b[1])}` : t; } return [on, off];
}

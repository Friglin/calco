// Geometria della pelle: segmentazione, ricostruzione del volume, mappa isometrica.
// Modulo puro (niente DOM), testabile con Node.

/** Converte RGBA sRGB in tre canali Lab. */
export function toLab(rgba, n) {
  const L = new Float32Array(n), A = new Float32Array(n), B = new Float32Array(n);
  const lin = new Float32Array(256);
  for (let i = 0; i < 256; i++) { const c = i / 255; lin[i] = c <= .04045 ? c / 12.92 : Math.pow((c + .055) / 1.055, 2.4); }
  const f = t => t > .008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
  for (let i = 0, j = 0; i < n; i++, j += 4) {
    const r = lin[rgba[j]], g = lin[rgba[j + 1]], b = lin[rgba[j + 2]];
    const x = f((.4124 * r + .3576 * g + .1805 * b) / .9505), y = f(.2126 * r + .7152 * g + .0722 * b), z = f((.0193 * r + .1192 * g + .9505 * b) / 1.089);
    L[i] = 116 * y - 16; A[i] = 500 * (x - y); B[i] = 200 * (y - z);
  }
  return { L, A, B };
}

/** Sfocatura box separabile, ripetuta: approssima una gaussiana. In verticale si scorre per righe, non per colonne: stessi conti, memoria letta in fila. */
export function blur(src, w, h, r, times = 2) {
  let a = new Float32Array(src); if (r < 1) return a;
  let b = new Float32Array(w * h); const c = 2 * r + 1, S = new Float64Array(w);
  const across = (s, d) => {
    const e = w - 1; for (let y = 0, o = 0; y < h; y++, o += w) { let sum = 0; for (let k = -r; k <= r; k++) sum += s[o + (k < 0 ? 0 : k > e ? e : k)];
      for (let x = 0; x < w; x++) { d[o + x] = sum / c; const p = x + r + 1, q = x - r; sum += s[o + (p > e ? e : p)] - s[o + (q < 0 ? 0 : q)]; } }
  }, down = (s, d) => {
    const e = h - 1; S.fill(0); for (let k = -r; k <= r; k++) { const o = (k < 0 ? 0 : k > e ? e : k) * w; for (let x = 0; x < w; x++) S[x] += s[o + x]; }
    for (let y = 0; y < h; y++) { const o = y * w, p = Math.min(e, y + r + 1) * w, q = Math.max(0, y - r) * w; for (let x = 0; x < w; x++) { const v = S[x]; d[o + x] = v / c; S[x] = v + (s[p + x] - s[q + x]); } }
  };
  for (let t = 0; t < times; t++) { across(a, b); down(b, a); }
  return a;
}

/** Punto di partenza automatico: centro della zona piu' estesa con tinta compatibile con la pelle. */
export function autoSeed(lab, w, h) {
  const s = new Float32Array(w * h);
  for (let i = 0; i < s.length; i++) {
    const a = lab.A[i], b = lab.B[i], hue = Math.atan2(b, a), c = Math.hypot(a, b);
    s[i] = lab.L[i] > 12 && c > 7 && c < 55 && hue > .25 && hue < 1.4 ? 1 : 0;
  }
  const d = blur(s, w, h, Math.round(Math.min(w, h) * .07), 2);
  let best = -1, bi = (h >> 1) * w + (w >> 1);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const cx = x / w - .5, cy = y / h - .5, v = d[y * w + x] - .5 * (cx * cx + cy * cy);
    if (s[y * w + x] && v > best) { best = v; bi = y * w + x; }
  }
  return [bi % w, (bi / w) | 0];
}

/** Isola la pelle a partire da un punto, imparando il colore di quel cliente. Ritorna 0/1 per pixel. */
export function segment(lab, w, h, sx, sy, tol = 1) {
  const n = w * h, r0 = Math.max(3, Math.round(Math.min(w, h) * .03));
  const { L, A, B } = evenChroma(lab, w, h);
  let mask = new Uint8Array(n);
  for (let y = Math.max(0, sy - r0); y <= Math.min(h - 1, sy + r0); y++)
    for (let x = Math.max(0, sx - r0); x <= Math.min(w - 1, sx + r0); x++) mask[y * w + x] = 1;
  const stack = new Int32Array(n);
  for (let it = 0; it < 4; it++) {
    let c = 0, mL = 0, mA = 0, mB = 0, vL = 0, vA = 0, vB = 0;
    for (let i = 0; i < n; i++) if (mask[i]) { c++; mL += L[i]; mA += A[i]; mB += B[i]; }
    mL /= c; mA /= c; mB /= c;
    for (let i = 0; i < n; i++) if (mask[i]) { vL += (L[i] - mL) ** 2; vA += (A[i] - mA) ** 2; vB += (B[i] - mB) ** 2; }
    // La luminosita' varia molto con le ombre, la tinta poco.
    const sL = Math.min(20, Math.max(13, Math.sqrt(vL / c))), sA = Math.min(5, Math.max(3, Math.sqrt(vA / c))), sB = Math.min(6, Math.max(3.6, Math.sqrt(vB / c)));
    const T = 9 * tol * tol, next = new Uint8Array(n);
    let top = 0; const s0 = sy * w + sx; stack[top++] = s0; next[s0] = 1;
    while (top) {
      const i = stack[--top], x = i % w;
      for (let k = 0; k < 4; k++) {
        const j = k === 0 ? (x ? i - 1 : -1) : k === 1 ? (x < w - 1 ? i + 1 : -1) : k === 2 ? i - w : i + w;
        if (j < 0 || j >= n || next[j]) continue;
        const e = ((L[j] - mL) / sL) ** 2 * (L[j] < mL ? .3 : .7) + ((A[j] - mA) / sA) ** 2 + ((B[j] - mB) / sB) ** 2;
        const step = Math.abs(L[j] - L[i]) + Math.abs(A[j] - A[i]) + Math.abs(B[j] - B[i]);
        if (e < T && step < 14 * tol) { next[j] = 1; stack[top++] = j; }
      }
    }
    mask = next;
  }
  return cleanMask(mask, w, h);
}

/**
 * Chiude i buchi (nei, peli, riflessi) e liscia il contorno. not: quanto la rete e' sicura che un punto NON sia pelle:
 * un buco grande in cui ne e' sicura e' un vuoto vero (fra braccio e busto, fra le gambe) e resta aperto.
 */
export function cleanMask(mask, w, h, not = null) {
  const n = w * h, out = new Uint8Array(n), stack = new Int32Array(n);
  let m = blur(mask, w, h, 2, 2).map(v => v > .5 ? 1 : 0), top = 0;
  const push = i => { if (!m[i] && !out[i]) { out[i] = 1; stack[top++] = i; } };
  for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
  while (top) { const i = stack[--top], x = i % w; if (x) push(i - 1); if (x < w - 1) push(i + 1); if (i >= w) push(i - w); if (i < n - w) push(i + w); }
  const r = new Uint8Array(n);
  for (let i = 0; i < n; i++) r[i] = out[i] ? 0 : 1;
  if (not) { const { at, list } = zones(new Uint8Array(n), r.map((v, i) => v && !m[i] ? 1 : 0), w, h), sum = new Float32Array(list.length + 1); for (let i = 0; i < n; i++) if (at[i]) sum[at[i]] += not[i];
    const open = new Uint8Array(list.length + 1); for (const z of list) if (z.area > .0008 * n && sum[z.id] > .8 * z.area) open[z.id] = 1; for (let i = 0; i < n; i++) if (open[at[i]]) r[i] = 0; }
  return r;
}

/** Dopo una correzione a mano: toglie solo i puntini rimasti dalla bacchetta. I buchi voluti (fra braccio e fianco, un anello) restano aperti. */
export function tidyMask(mask, w, h) {
  const n = w * h, m = blur(mask, w, h, 1, 1).map(v => v > .5 ? 1 : 0), r = Uint8Array.from(m), seen = new Uint8Array(n), stack = new Int32Array(n), least = Math.max(6, n * 1.5e-5);
  for (let s = 0; s < n; s++) { if (seen[s]) continue; const v = m[s], got = [s]; let top = 0, size = 0; seen[s] = 1; stack[top++] = s;
    while (top) { const i = stack[--top], x = i % w; if (++size < least) got.push(i); for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < n && !seen[j] && m[j] === v) { seen[j] = 1; stack[top++] = j; } }
    if (size < least) for (const i of got) r[i] = v ? 0 : 1; }
  return r;
}

/** Riduce una mappa a una griglia piu' piccola (media d'area). */
export function resample(src, w, h, W, H) {
  const o = new Float32Array(W * H);
  for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) {
    const x0 = Math.floor(X * w / W), x1 = Math.max(x0 + 1, Math.floor((X + 1) * w / W)), y0 = Math.floor(Y * h / H), y1 = Math.max(y0 + 1, Math.floor((Y + 1) * h / H));
    let s = 0; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) s += src[y * w + x];
    o[Y * W + X] = s / ((x1 - x0) * (y1 - y0));
  }
  return o;
}

/**
 * Volume dal profilo: risolve lap(u) = -2 dentro la maschera, u = 0 sul contorno, e prende h = sqrt(u).
 * Per una fascia di raggio r da' h = sqrt(r^2 - x^2): esattamente un cilindro, cioe' un arto.
 * Dove il corpo esce dall'inquadratura la superficie prosegue piatta (Neumann).
 */
export function inflate(mask, w, h, lab = null, D = null, pad = null) {
  const n = w * h, u = new Float32Array(n + 1), sets = [[], []];
  for (let i = 0; i < n; i++) if (mask[i] > .5) sets[((i % w) + ((i / w) | 0)) & 1].push(i);
  // vicini: fuori dalla pelle vale 0 (cella n); dove un'altra parte copre questa, la superficie prosegue piatta
  const nb = sets.map(set => { const N = new Int32Array(set.length * 4); set.forEach((i, q) => { const x = i % w; [[x ? i - 1 : i + 1], [x < w - 1 ? i + 1 : i - 1], [i >= w ? i - w : i + w], [i < n - w ? i + w : i - w]].forEach(([j], k) => { N[q * 4 + k] = mask[j] <= .5 ? (pad && pad[j] ? i : n) : lab && lab[j] !== lab[i] ? (D[i] < D[j] ? i : n) : j; }); }); return N; });
  const om = 2 / (1 + Math.sin(Math.PI / (Math.max(w, h) * 1.1))), iters = Math.round(Math.max(w, h) * 2.2), top = (Math.max(w, h) / 2) ** 2;
  for (let t = 0; t < iters; t++) {
    let delta = 0, peak = 0;
    for (let c = 0; c < 2; c++) { const set = sets[c], N = nb[c]; for (let q = 0; q < set.length; q++) {
      const i = set[q], k = q * 4, d = om * ((u[N[k]] + u[N[k + 1]] + u[N[k + 2]] + u[N[k + 3]] + 2) / 4 - u[i]); u[i] = Math.min(top, u[i] + d);
      if (d > delta) delta = d; else if (-d > delta) delta = -d; if (u[i] > peak) peak = u[i];
    } }
    if (t > 30 && delta < peak * 2e-6) break;
  }
  return u.subarray(0, n).map(v => v > 0 ? Math.sqrt(v) : 0);
}

/** Rilievo fine (muscoli, scapole, solchi) dalle ombre a media frequenza, in unita' di griglia. */
export function relief(L, mask, w, h, R) { // R: raggio del corpo in celle, cosi' il rilievo non dipende dall'inquadratura
  const r1 = Math.max(1, Math.round(R * .03)), r2 = Math.max(2, Math.round(R * .17));
  const m = Float32Array.from(mask, v => v > .5 ? 1 : 0), lm = L.map((v, i) => v * m[i]);
  const f = r => { const a = blur(lm, w, h, r, 3), b = blur(m, w, h, r, 3); return a.map((v, i) => v / Math.max(b[i], 1e-3)); };
  const a = f(r1), b = f(r2), o = new Float32Array(w * h);
  const e = blur(m, w, h, r2, 2);
  for (let i = 0; i < o.length; i++) if (m[i]) o[i] = Math.max(-12, Math.min(12, a[i] - b[i])) * Math.max(0, e[i] * 2 - 1) * r2 / 45;
  return o;
}

/**
 * Mappa esponenziale discreta (Schmidt et al. 2006): per ogni punto della pelle dice a che
 * distanza e direzione si trova dal centro del tatuaggio, camminando SULLA superficie.
 * Cosi' un disegno di 10 cm resta di 10 cm anche dove gira dietro al braccio.
 * Ritorna uv intercalati (NaN = non raggiunto), in unita' di griglia.
 */
export function expMap(H, mask, w, h, ax, ay, maxR) {
  const n = w * h, uv = new Float32Array(n * 2).fill(NaN), done = new Uint8Array(n), dist = new Float32Array(n).fill(Infinity), geo = new Float32Array(n); // geo: strada piu' corta percorsa sulla pelle
  const back = (d, l) => l > 1.45 * d + 10; // la strada e' molto piu' lunga della distanza sul disegno: la mappa si e' ripiegata su se stessa, come facendo il giro da addome a braccio, spalla e petto
  const E = new Float32Array(n * 3), N = new Float32Array(n * 3); // asse e1 trasportato e normale
  const on = i => mask[i] > .5;
  const normal = i => {
    const x = i % w, l = x && on(i - 1) ? i - 1 : i, r = x < w - 1 && on(i + 1) ? i + 1 : i, a = i >= w && on(i - w) ? i - w : i, b = i < n - w && on(i + w) ? i + w : i;
    const gx = r === l ? 0 : (H[r] - H[l]) / (r - l), gy = a === b ? 0 : (H[b] - H[a]) / ((b - a) / w), k = 1 / Math.sqrt(gx * gx + gy * gy + 1);
    N[i * 3] = -gx * k; N[i * 3 + 1] = -gy * k; N[i * 3 + 2] = k;
  };
  const frame = (i, ex, ey, ez) => { // proietta e1 sul piano tangente
    const a = N[i * 3], b = N[i * 3 + 1], c = N[i * 3 + 2], d = ex * a + ey * b + ez * c;
    ex -= d * a; ey -= d * b; ez -= d * c; const k = 1 / (Math.hypot(ex, ey, ez) || 1);
    E[i * 3] = ex * k; E[i * 3 + 1] = ey * k; E[i * 3 + 2] = ez * k;
  };
  // heap binario
  let hi = new Int32Array(4096), hk = new Float32Array(4096), sz = 0;
  const push = (i, k) => {
    if (sz === hi.length) { const a = new Int32Array(sz * 2), b = new Float32Array(sz * 2); a.set(hi); b.set(hk); hi = a; hk = b; }
    let c = sz++; while (c) { const p = (c - 1) >> 1; if (hk[p] <= k) break; hi[c] = hi[p]; hk[c] = hk[p]; c = p; } hi[c] = i; hk[c] = k;
  };
  const pop = () => {
    const r = hi[0], i = hi[--sz], k = hk[sz]; let c = 0;
    for (;;) { let q = 2 * c + 1; if (q >= sz) break; if (q + 1 < sz && hk[q + 1] < hk[q]) q++; if (hk[q] >= k) break; hi[c] = hi[q]; hk[c] = hk[q]; c = q; }
    hi[c] = i; hk[c] = k; return r;
  };
  const X0 = Math.max(0, Math.min(w - 1, Math.round(ax))), Y0 = Math.max(0, Math.min(h - 1, Math.round(ay))), s = Y0 * w + X0;
  if (!on(s)) return uv;
  normal(s); { const a = N[s * 3], b = N[s * 3 + 1], c = N[s * 3 + 2]; frame(s, 1 - a * a / (1 + c), -a * b / (1 + c), -a); }
  // offset sotto la griglia, per uno spostamento fluido
  uv[s * 2] = (X0 - ax) / Math.max(.15, N[s * 3 + 2]); uv[s * 2 + 1] = Y0 - ay; dist[s] = 0; push(s, 0);
  const T = [0, 0];
  const local = (q, r) => { // spostamento q->r nel riferimento medio, con lunghezza 3D conservata
    const dx = r % w - q % w, dy = ((r / w) | 0) - ((q / w) | 0), dz = H[r] - H[q], len = Math.sqrt(dx * dx + dy * dy + dz * dz);
    let nx = N[q * 3], ny = N[q * 3 + 1], nz = N[q * 3 + 2], ex = E[q * 3], ey = E[q * 3 + 1], ez = E[q * 3 + 2];
    if (done[r]) { nx += N[r * 3]; ny += N[r * 3 + 1]; nz += N[r * 3 + 2]; const k = 1 / Math.hypot(nx, ny, nz); nx *= k; ny *= k; nz *= k; }
    const d = ex * nx + ey * ny + ez * nz; ex -= d * nx; ey -= d * ny; ez -= d * nz; const k = 1 / (Math.hypot(ex, ey, ez) || 1); ex *= k; ey *= k; ez *= k;
    const fx = ny * ez - nz * ey, fy = nz * ex - nx * ez, fz = nx * ey - ny * ex;
    const a = dx * ex + dy * ey + dz * ez, b = dx * fx + dy * fy + dz * fz, m = len / (Math.hypot(a, b) || 1);
    T[0] = a * m; T[1] = b * m; return len;
  };
  while (sz) {
    const i = pop(); if (done[i]) continue;
    const x = i % w, y = (i / w) | 0;
    if (i !== s) {
      normal(i); done[i] = 1;
      let W = 0, U = 0, V = 0, ex = 0, ey = 0, ez = 0, far = Infinity;
      for (let dy = -1; dy < 2; dy++) for (let dx = -1; dx < 2; dx++) {
        if (!dx && !dy || x + dx < 0 || x + dx >= w || y + dy < 0 || y + dy >= h) continue;
        const q = i + dy * w + dx; if (!done[q]) continue;
        const l = local(q, i), k = 1 / (l * l);
        if (geo[q] + l < far) far = geo[q] + l; W += k; U += k * (uv[q * 2] + T[0]); V += k * (uv[q * 2 + 1] + T[1]); ex += k * E[q * 3]; ey += k * E[q * 3 + 1]; ez += k * E[q * 3 + 2];
      }
      geo[i] = far; uv[i * 2] = U / W; uv[i * 2 + 1] = V / W; frame(i, ex, ey, ez); if (back(Math.hypot(uv[i * 2], uv[i * 2 + 1]), far)) { uv[i * 2] = uv[i * 2 + 1] = NaN; done[i] = 0; dist[i] = -1; continue; }
    } else done[i] = 1;
    if (Math.hypot(uv[i * 2], uv[i * 2 + 1]) > maxR) continue;
    for (let dy = -1; dy < 2; dy++) for (let dx = -1; dx < 2; dx++) {
      if (!dx && !dy || x + dx < 0 || x + dx >= w || y + dy < 0 || y + dy >= h) continue;
      const r = i + dy * w + dx; if (done[r] || !on(r)) continue;
      const l = local(i, r), d = Math.hypot(uv[i * 2] + T[0], uv[i * 2 + 1] + T[1]);
      if (d < dist[r] && !back(d, geo[i] + l)) { dist[r] = d; push(r, d); }
    }
  }
  return unfold(uv, geo, w, h, s);
}

/**
 * Toglie le copie: sulla pelle due punti distano almeno quanto distano sulla foto, quindi celle lontane fra loro non possono
 * cadere nello stesso punto del disegno. Quando succede (la superficie si e' ripiegata, come fra torace e braccio) resta la cella
 * raggiunta per la via piu' diretta, e poi solo il pezzo attaccato al centro. s: cella di partenza.
 */
function unfold(uv, geo, w, h, s) {
  const n = w * h, X0 = s % w, Y0 = (s / w) | 0, out = []; let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
  for (let i = 0; i < n; i++) { const u = uv[i * 2], v = uv[i * 2 + 1]; if (u !== u) continue; if (u < a0) a0 = u; if (u > a1) a1 = u; if (v < b0) b0 = v; if (v > b1) b1 = v; }
  const B = Math.max(4, Math.sqrt((a1 - a0) * (b1 - b0) / 4e6)), W = Math.floor((a1 - a0) / B) + 3, bins = new Int32Array(W * (Math.floor((b1 - b0) / B) + 3)).fill(-1), at = new Int32Array(n).fill(-1), cost = new Float32Array(n);
  for (let i = 0; i < n; i++) { const u = uv[i * 2]; if (u !== u) continue; const x = i % w - X0, y = ((i / w) | 0) - Y0, k = (Math.floor((uv[i * 2 + 1] - b0) / B) + 1) * W + Math.floor((u - a0) / B) + 1; cost[i] = geo[i] + Math.sqrt(x * x + y * y); at[i] = k; if (bins[k] < 0 || cost[i] < cost[bins[k]]) bins[k] = i; }
  for (let i = 0; i < n; i++) { const k = at[i]; if (k < 0) continue; const x = i % w, y = (i / w) | 0;
    for (let q = 0; q < 9; q++) { const o = bins[k + (q % 3 - 1) + (((q / 3) | 0) - 1) * W]; if (o < 0 || cost[o] >= cost[i]) continue; const X = x - o % w, Y = y - ((o / w) | 0), d = X * X + Y * Y; if (d <= 100) continue; const U = uv[i * 2] - uv[o * 2], V = uv[i * 2 + 1] - uv[o * 2 + 1], m = 2 * Math.sqrt(U * U + V * V) + 10; if (d > m * m) { out.push(i); break; } } }
  if (!out.length) return uv; for (const i of out) uv[i * 2] = uv[i * 2 + 1] = NaN;
  const seen = new Uint8Array(n), st = [s]; seen[s] = 1; while (st.length) { const i = st.pop(), x = i % w; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < n && !seen[j] && uv[j * 2] === uv[j * 2]) { seen[j] = 1; st.push(j); } }
  for (let i = 0; i < n; i++) if (!seen[i]) uv[i * 2] = uv[i * 2 + 1] = NaN; return uv;
}

/** Prolunga la mappa di qualche cella oltre il bordo, per interpolare pulito sul contorno. */
export function extend(uv, w, h, steps = 3) {
  const n = w * h, ok = new Uint8Array(n); let x0 = w, x1 = -1, y0 = h, y1 = -1; for (let i = 0; i < n; i++) if (uv[i * 2] === uv[i * 2]) { ok[i] = 1; const x = i % w, y = (i / w) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; y1 = y; }
  for (let t = 0; t < steps; t++) {
    const add = []; x0 = Math.max(0, x0 - 1); y0 = Math.max(0, y0 - 1); x1 = Math.min(w - 1, x1 + 1); y1 = Math.min(h - 1, y1 + 1); // una cella nuova ha sempre una vicina gia' piena
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = y * w + x; if (ok[i]) continue;
      let c = 0, U = 0, V = 0;
      for (let dy = -1; dy < 2; dy++) { const Y2 = y + 2 * dy; if (Y2 < 0 || Y2 >= h) continue; for (let dx = -1; dx < 2; dx++) {
        const p = i + dy * w + dx; if (!ok[p] || !dx && !dy) continue; const X2 = x + 2 * dx; if (X2 < 0 || X2 >= w) continue; const q = p + dy * w + dx; if (!ok[q]) continue;
        const a = p * 2, b = q * 2; c++; U += 2 * uv[a] - uv[b]; V += 2 * uv[a + 1] - uv[b + 1];
      } }
      if (c) add.push(i, U / c, V / c);
    }
    if (!add.length) break;
    for (let k = 0; k < add.length; k += 3) { const i = add[k]; uv[i * 2] = add[k + 1]; uv[i * 2 + 1] = add[k + 2]; ok[i] = uv[i * 2] === uv[i * 2] ? 1 : 0; }
  }
  return uv;
}

/** Filtro guidato: aggancia una maschera morbida ai bordi veri della foto. */
export function guided(guide, p, w, h, r, eps) {
  const n = w * h, mul = (a, b) => { const o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = a[i] * b[i]; return o; }, f = a => blur(a, w, h, r, 1);
  const mi = f(guide), mp = f(p), ii = f(mul(guide, guide)), ip = f(mul(guide, p)), a = new Float32Array(n), b = new Float32Array(n);
  for (let i = 0; i < n; i++) { a[i] = (ip[i] - mi[i] * mp[i]) / (ii[i] - mi[i] * mi[i] + eps); b[i] = mp[i] - a[i] * mi[i]; }
  const ma = f(a), mb = f(b), o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = ma[i] * guide[i] + mb[i]; return o;
}

/** Tinta riportata alla stessa luce, cosi' ombra e sole sullo stesso braccio si somigliano. */
export function evenChroma(lab, w, h) {
  const L = blur(lab.L, w, h, 1, 1), A = blur(lab.A, w, h, 2, 1), B = blur(lab.B, w, h, 2, 1);
  for (let i = 0; i < L.length; i++) { const k = 76 / (Math.max(L[i], 8) + 16); A[i] *= k; B[i] *= k; }
  return { L, A, B };
}

/**
 * Toglie i pezzetti di sfondo o di vestito presi per pelle sul bordo: non hanno la tinta della pelle (grigi, bianchi, neri) e
 * continuano uguali fuori dalla sagoma. Un tatuaggio invece finisce col corpo e resta; di una frangia sottile si tolgono solo pochi pixel.
 */
export function trimEdge(mask, { L, A, B }, mu, w, h, ink = null) { // ink: dove la rete vede un tatuaggio non si toglie niente
  const n = w * h, c = Math.hypot(mu[1], mu[2]) || 1, near = Math.max(2, Math.round(Math.max(w, h) * .004)), gray = new Uint8Array(n), out = Uint8Array.from(mask), dist = new Uint8Array(n).fill(255); let all = 0;
  for (let i = 0; i < n; i++) if (mask[i]) { all++; if ((A[i] * mu[1] + B[i] * mu[2]) / c < .4 * c && !(ink && ink[i] > .6)) gray[i] = 1; }
  // distanza dal fuori, fino a near pixel
  let front = []; for (let i = 0; i < n; i++) if (!mask[i]) { dist[i] = 0; const x = i % w; if ((x && mask[i - 1]) || (x < w - 1 && mask[i + 1]) || (i >= w && mask[i - w]) || (i < n - w && mask[i + w])) front.push(i); }
  for (let d = 1; d <= near; d++) { const next = []; for (const i of front) { const x = i % w; for (const q of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (q >= 0 && q < n && dist[q] === 255) { dist[q] = d; next.push(q); } } front = next; }
  const seen = new Uint8Array(n); for (let s = 0; s < n; s++) { if (!gray[s] || seen[s]) continue; const st = [s], id = []; seen[s] = 1; let l = 0, ol = 0, oc = 0, o = 0;
    while (st.length) { const i = st.pop(), x = i % w; id.push(i); l += L[i]; for (const [q, far] of [[x ? i - 1 : -1, x > near + 1 ? i - near - 2 : -1], [x < w - 1 ? i + 1 : -1, x < w - near - 2 ? i + near + 2 : -1], [i - w, i - (near + 2) * w], [i + w, i + (near + 2) * w]]) { if (q < 0 || q >= n) continue; if (!mask[q]) { if (far >= 0 && far < n && !mask[far]) { ol += L[far]; oc += (A[far] * mu[1] + B[far] * mu[2]) / c; o++; } } else if (gray[q] && !seen[q] && Math.abs(L[q] - L[i]) < 8) { seen[q] = 1; st.push(q); } } }
    if (!o || oc / o > .4 * c) continue; const same = Math.abs(l / id.length - ol / o) < 7 && id.length < .02 * all; for (const i of id) if (same || dist[i] <= near) out[i] = 0; }
  // briciole staccate
  const { at, list } = zones(new Uint8Array(n), out, w, h), small = new Uint8Array(list.length + 1); for (const z of list) if (z.area < .0004 * n) small[z.id] = 1; for (let i = 0; i < n; i++) if (small[at[i]]) out[i] = 0;
  return out;
}

/**
 * Pezzi aggiunti a base (m = 1, base = 0): restano solo se verso la pelle non c'e' un bordo vero e se la toccano per buona parte
 * del contorno. Un vestito color pelle ha una cucitura o un'ombra dove comincia, la pelle scambiata per stoffa no.
 */
function seamless(m, base, { L, A, B }, w, h) {
  const n = w * h, add = m.map((v, i) => v && !base[i] ? 1 : 0), { at, list } = zones(new Uint8Array(n), add, w, h), G4 = [L, A, B].map(v => blur(v, w, h, 1, 2)), S = list.map(() => ({ d: [], skin: 0, all: 0 })), r = 4;
  for (let i = 0; i < n; i++) { if (!add[i]) continue; const x = i % w, y = i / w | 0, s = S[at[i] - 1]; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + a, Y = y + b; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const j = Y * w + X; if (add[j]) continue; s.all++; if (!base[j]) continue; s.skin++; const X1 = x + a * r, Y1 = y + b * r, X0 = x - a * r, Y0 = y - b * r; if (X1 < 0 || Y1 < 0 || X0 < 0 || Y0 < 0 || X1 >= w || X0 >= w || Y1 >= h || Y0 >= h) continue; const p = Y1 * w + X1, q = Y0 * w + X0; if (base[p] && add[q]) s.d.push(Math.hypot((G4[0][p] - G4[0][q]) * .6, G4[1][p] - G4[1][q], G4[2][p] - G4[2][q])); } }
  const ok = S.map((s, k) => list[k].area < 40 || (s.skin > .5 * s.all && s.d.length > 5 && s.d.sort((a, b) => a - b)[s.d.length >> 1] < 3)); for (let i = 0; i < n; i++) if (add[i] && !ok[at[i] - 1]) m[i] = 0;
}

/**
 * Lo spazio stretto fra braccio e busto, o fra le gambe: la rete ci vede lo sfondo, ma lisciare il bordo e chiudere i buchi lo ricoprono di pelle.
 * Qui si riapre dove la rete e' convinta (bg oltre .5, senza tatuaggio) e c'e' pelle da due parti opposte; da li' si allarga ai vicini
 * che hanno il colore di quello sfondo e non della pelle accanto. Sul contorno esterno non cambia niente. Cambia m.
 */
export function gaps(m, { bg, ink, skin }, { L, A, B }, w, h) {
  const n = w * h, far = Math.max(w, h) * .12, b = new Uint8Array(n), hit = new Uint8Array(n); let some = false;
  for (let i = 0; i < n; i++) if (m[i] && bg[i] > .5 && !(ink && ink[i] > .3)) { b[i] = 1; some = true; } if (!some) return m;
  const scan = (lines, len, step, line) => { for (let l = 0; l < lines; l++) { let from = -1; for (let k = 0; k < len; k++) { const i = l * line + k * step; if (!m[i] || b[i]) continue; if (from >= 0 && k - from > 1 && k - from <= far) for (let q = from + 1; q < k; q++) { const j = l * line + q * step; if (b[j]) hit[j] = 1; } from = k; } } };
  scan(h, w, 1, w); scan(w, h, w, 1);
  const { at, list } = zones(new Uint8Array(n), hit, w, h), big = new Uint8Array(list.length + 1); for (const z of list) if (z.area > .00008 * n) big[z.id] = 1; // le briciole restano pelle
  const reach = Math.round(Math.max(w, h) * .04), mid = v => { v.sort((a, b) => a - b); return v[v.length >> 1]; }, cut = new Uint8Array(n);
  for (const z of list) { if (!big[z.id]) continue; let l = w, r = 0, t = h, d = 0, edge = []; for (let i = 0; i < n; i++) if (at[i] === z.id) { const x = i % w, y = i / w | 0; if (x < l) l = x; if (x > r) r = x; if (y < t) t = y; if (y > d) d = y; cut[i] = 1; edge.push(i); }
    const S = [[], [], []], G = [[], [], []]; for (let y = Math.max(0, t - reach); y <= Math.min(h - 1, d + reach); y++) for (let x = Math.max(0, l - reach); x <= Math.min(w - 1, r + reach); x++) { const i = y * w + x, to = at[i] === z.id ? G : m[i] && !at[i] && skin[i] > .95 ? S : null; if (to) { to[0].push(L[i]); to[1].push(A[i]); to[2].push(B[i]); } }
    if (S[0].length < 50 || !edge.some(i => { for (let y = -2; y < 3; y++) for (let x = -2; x < 3; x++) if (at[i + y * w + x] !== z.id) return false; return true; })) continue; // una striscia sottile e' solo un bordo impreciso: non si allarga
    const g = G.map(mid), v = S.map((q, k) => mid(q) - g[k]), len = v[0] * v[0] + v[1] * v[1] + v[2] * v[2]; if (len < 100) continue; // sfondo dello stesso colore della pelle: non si indovina
    for (let k = 0; k < reach && edge.length; k++) { const next = []; for (const i of edge) { const x = i % w; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) { if (j < 0 || j >= n || !m[j] || cut[j] || (ink && ink[j] > .3)) continue; const a = L[j] - g[0], b = A[j] - g[1], c = B[j] - g[2], q = (a * v[0] + b * v[1] + c * v[2]) / len; if (q > (skin[j] > .97 ? .15 : .45) || a * a + b * b + c * c - q * q * len > .5 * len) continue; cut[j] = 1; next.push(j); } } edge = next; }
  }
  for (let i = 0; i < n; i++) if (cut[i]) m[i] = 0; return m;
}

/**
 * Unisce la rete neurale (probabilita' di sfondo, capelli, pelle) con il colore.
 * La rete a volte prende la pelle nuda per vestiti: li' decide il colore di quel cliente.
 * Ritorna null se la rete non ha visto abbastanza pelle.
 */
export function fuse(lab, even, w, h, ai) {
  const n = w * h, skin = guided(lab.L.map(v => v / 100), ai.skin, w, h, Math.max(3, Math.round(Math.max(w, h) / 170)), 4e-4), m = new Uint8Array(n), { L, A, B } = even;
  let c = 0, s = [0, 0, 0], q = [0, 0, 0]; let bare = 0; if (ai.ink) for (let i = 0; i < n; i++) if (skin[i] > .5 && ai.skin[i] > .9 && ai.ink[i] < .3) bare++; const clean = bare > n * .01; // la tinta della pelle si misura fuori dai tatuaggi, se ne resta abbastanza
  for (let i = 0; i < n; i++) if (skin[i] > .5) { m[i] = 1; if (ai.skin[i] > .9 && !(clean && ai.ink[i] >= .3) && !(ai.extra && ai.extra[i])) { c++; [L[i], A[i], B[i]].forEach((v, k) => { s[k] += v; q[k] += v * v; }); } }
  if (c < n * .003) return null;
  const mu = s.map(v => v / c), sd = q.map((v, k) => Math.max([9, 3, 3.5][k], Math.min([18, 6, 7][k], Math.sqrt(Math.max(0, v / c - mu[k] ** 2)))));
  if (ai.extra) for (let i = 0; i < n; i++) if (ai.extra[i] && ((A[i] - mu[1]) / sd[1]) ** 2 + ((B[i] - mu[2]) / sd[2]) ** 2 > 7) m[i] = 0; // in ombra cambia la luce, non la tinta
  // cresce dalla pelle certa verso le zone dubbie dello stesso colore; quello che la rete chiama vestito si decide a pezzi interi
  const like = j => ((L[j] - mu[0]) / sd[0]) ** 2 * .5 + ((A[j] - mu[1]) / sd[1]) ** 2 + ((B[j] - mu[2]) / sd[2]) ** 2 < 5, st = [], cloth = ai.cloth || new Float32Array(n);
  const grow = free => { for (let i = 0; i < n; i++) if (m[i]) st.push(i); while (st.length) { const i = st.pop(), x = i % w; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) { if (j < 0 || j >= n || m[j] || ai.bg[j] > .5 || ai.hair[j] > .4 || (!free && cloth[j] > .5) || !like(j)) continue; m[j] = 1; st.push(j); } } };
  grow(false); const base = Uint8Array.from(m); grow(true); seamless(m, base, even, w, h);
  const not = ai.bg.map((v, i) => ai.ink && ai.ink[i] > .3 ? 0 : 1 - ai.skin[i]);
  const sure = ai.skin.map((v, i) => v > .7 ? 1 : ai.ink ? ai.ink[i] : 0); // dove la rete e' convinta che sia pelle il lato in ombra resta, anche se e' grigio
  return gaps(cleanMask(trimEdge(cleanMask(m, w, h, not), even, mu, w, h, sure), w, h, not), ai, even, w, h);
}

/**
 * Bacchetta magica. add = true: prende la zona simile non ancora selezionata; false: la toglie.
 * tol 0..100. Ritorna la nuova maschera.
 */
export function wand(even, mask, w, h, sx, sy, tol, add) {
  const n = w * h, { L, A, B } = even, want = add ? 0 : 1, s0 = sy * w + sx, out = Uint8Array.from(mask); if (mask[s0] !== want) return out;
  let c = 0, l = 0, a = 0, b = 0; for (let y = Math.max(0, sy - 3); y <= Math.min(h - 1, sy + 3); y++) for (let x = Math.max(0, sx - 3); x <= Math.min(w - 1, sx + 3); x++) { const i = y * w + x; if (mask[i] === want) { c++; l += L[i]; a += A[i]; b += B[i]; } }
  l /= c; a /= c; b /= c; const T = 3 + tol * .27, E = 2 + tol * .1, hit = new Uint8Array(n), st = [s0]; hit[s0] = 1;
  while (st.length) { const i = st.pop(), x = i % w; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
    if (j < 0 || j >= n || hit[j] || mask[j] !== want) continue; const d = Math.hypot((L[j] - l) * .45, A[j] - a, B[j] - b), e = Math.abs(L[j] - L[i]) * .6 + Math.abs(A[j] - A[i]) + Math.abs(B[j] - B[i]);
    if (d < T && e < E) { hit[j] = 1; st.push(j); } } }
  // chiude puntini e la sottile cucitura verso la zona gia' scelta
  const f = blur(hit, w, h, 2, 2); for (let i = 0; i < n; i++) if (hit[i] || (f[i] > .3 && mask[i] === want)) out[i] = add ? 1 : 0;
  return out;
}

/** Ridimensiona una mappa continua con interpolazione bilineare. */
export function bilinear(src, w, h, W, H) {
  const o = new Float32Array(W * H);
  for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) {
    const x = Math.min(w - 1, Math.max(0, (X + .5) * w / W - .5)), y = Math.min(h - 1, Math.max(0, (Y + .5) * h / H - .5)), a = x | 0, b = y | 0, c = Math.min(w - 1, a + 1), d = Math.min(h - 1, b + 1), f = x - a, g = y - b;
    o[Y * W + X] = (src[b * w + a] * (1 - f) + src[b * w + c] * f) * (1 - g) + (src[d * w + a] * (1 - f) + src[d * w + c] * f) * g;
  }
  return o;
}

/**
 * Separa le parti del corpo che si sovrappongono (mano davanti al viso, dita sul palmo)
 * dove la profondita' stimata fa un salto. D: piu' grande = piu' vicino.
 * Ritorna un'etichetta per cella: 0 fuori dalla pelle, 1..n le parti.
 */
export function splitParts(mask, D, w, h, jump = .06) {
  const n = w * h, lab = new Int32Array(n), edge = new Uint8Array(n); let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < n; i++) { if (D[i] < lo) lo = D[i]; if (D[i] > hi) hi = D[i]; } const T = (hi - lo) * jump, r = 2;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (!mask[i]) continue;
    for (const [dx, dy] of [[r, 0], [0, r], [r, r], [r, -r]]) { const a = [x - dx, y - dy], b = [x + dx, y + dy]; if (Math.min(a[0], b[0], a[1], b[1]) < 0 || Math.max(a[0], b[0]) >= w || Math.max(a[1], b[1]) >= h) continue; const p = a[1] * w + a[0], q = b[1] * w + b[0]; if (!mask[p] || !mask[q]) continue; const J = Math.abs(D[p] - D[q]); if (J < T) continue;
      // un salto vero e' piu' ripido di cio' che ha attorno; una superficie che curva via no
      const far = (X, Y, o) => X < 0 || Y < 0 || X >= w || Y >= h || !mask[Y * w + X] ? J * .6 : Math.abs(D[Y * w + X] - D[o]); if (J - (far(x - 3 * dx, y - 3 * dy, p) + far(x + 3 * dx, y + 3 * dy, q)) * .6 > T * .6) { edge[i] = 1; break; } } }
  let k = 0; const st = []; const small = Math.max(40, n * .0012);
  for (let s = 0; s < n; s++) { if (!mask[s] || edge[s] || lab[s]) continue; k++; const seen = [s]; lab[s] = k; st.push(s);
    while (st.length) { const i = st.pop(), x = i % w; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < n && mask[j] && !edge[j] && !lab[j]) { lab[j] = k; seen.push(j); st.push(j); } }
    // scarta anche le strisce sottili lungo i bordi: servono celle con spazio attorno
    let core = 0; for (const i of seen) { const x = i % w; if (x > 2 && x < w - 3 && i >= 3 * w && i < n - 3 * w && lab[i - 3] === k && lab[i + 3] === k && lab[i - 3 * w] === k && lab[i + 3 * w] === k) core++; }
    if (seen.length < small || core < 12) { for (const i of seen) { lab[i] = 0; edge[i] = 1; } k--; } }
  if (!k) { for (let i = 0; i < n; i++) lab[i] = mask[i] ? 1 : 0; return lab; }
  // le celle di confine vanno alla parte vicina con la profondita' piu' simile
  for (let t = 0; t < Math.max(w, h); t++) { const add = []; for (let i = 0; i < n; i++) { if (!mask[i] || lab[i]) continue; const x = i % w; let b = Infinity, l = 0; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < n && lab[j]) { const d = Math.abs(D[i] - D[j]); if (d < b) { b = d; l = lab[j]; } } if (l) add.push(i, l); } if (!add.length) break; for (let q = 0; q < add.length; q += 2) lab[add[q]] = add[q + 1]; }
  for (let i = 0; i < n; i++) if (mask[i] && !lab[i]) lab[i] = ++k;
  return lab;
}

/** Legge la mappa in un punto qualsiasi (coordinate di griglia), ignorando le celle non valide. */
export function sampleUV(uv, w, h, x, y) {
  const a = Math.floor(x), b = Math.floor(y); let W = 0, U = 0, V = 0;
  for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { const X = Math.min(w - 1, Math.max(0, a + i)), Y = Math.min(h - 1, Math.max(0, b + j)), k = (Y * w + X) * 2, q = (i ? x - a : 1 - x + a) * (j ? y - b : 1 - y + b) + 1e-6; if (uv[k] === uv[k]) { W += q; U += q * uv[k]; V += q * uv[k + 1]; } }
  return W ? [U / W, V / W] : null;
}

/**
 * Mappa per un tatuaggio centrato in (ax, ay). Non parte da quel punto ma dalla pelle piu' frontale
 * li' attorno: sul fianco la superficie gira via e darebbe un orientamento instabile, facendo
 * ruotare e curvare tutto il disegno. Poi la mappa viene traslata sul centro vero.
 */
export function tattooMap(H, mask, w, h, ax, ay, maxR, size, box = null) { // box: { w, h, rot } del disegno in celle, per togliere i pezzi staccati
  const s = Math.max(4, size), st = Math.max(1, Math.round(s / 16)), R = s * 2; let W = 0, X = 0, Y = 0;
  for (let y = Math.max(1, Math.ceil((ay - R) / st) * st); y < Math.min(h - 1, ay + R); y += st) for (let x = Math.max(1, Math.ceil((ax - R) / st) * st); x < Math.min(w - 1, ax + R); x += st) {
    const i = y * w + x; if (!mask[i] || !mask[i - 1] || !mask[i + 1] || !mask[i - w] || !mask[i + w]) continue;
    const gx = (H[i + 1] - H[i - 1]) / 2, gy = (H[i + w] - H[i - w]) / 2, q = Math.exp(-((x - ax) ** 2 + (y - ay) ** 2) / (2 * s * s)) / (1 + gx * gx + gy * gy) ** 2; W += q; X += q * x; Y += q * y;
  }
  let qx = W ? X / W : ax, qy = W ? Y / W : ay; const on = (x, y) => { const X = Math.round(x), Y = Math.round(y); return X >= 0 && Y >= 0 && X < w && Y < h && mask[Y * w + X] > .5; };
  for (let t = 0; t < 40 && !on(qx, qy); t++) { qx += (ax - qx) * .1; qy += (ay - qy) * .1; } if (!on(qx, qy)) { qx = ax; qy = ay; }
  let uv = extend(mend(expMap(H, mask, w, h, qx, qy, maxR + 1.6 * Math.hypot(qx - ax, qy - ay)), mask, w, h), w, h), o = sampleUV(uv, w, h, ax, ay);
  if (!o) { uv = extend(mend(expMap(H, mask, w, h, ax, ay, maxR), mask, w, h), w, h); o = [0, 0]; } // centro non raggiungibile da li'
  for (let i = 0; i < uv.length; i += 2) { uv[i] -= o[0]; uv[i + 1] -= o[1]; } return box ? onePiece(uv, w, h, ax, ay, box) : uv;
}

/**
 * Vicino al profilo la profondita' sale di colpo e la mappa puo' rovesciarsi o stirarsi in modo assurdo. Quelle celle si tolgono e,
 * se sono pelle, si rifanno prolungando le vicine buone: il disegno arriva al bordo senza strappi.
 */
function mend(uv, mask, w, h) {
  const n = w * h, bad = []; for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x, a = i * 2; if (uv[a] !== uv[a]) continue; const l = uv[a - 2] === uv[a - 2] ? i - 1 : i, r = uv[a + 2] === uv[a + 2] ? i + 1 : i, t = uv[a - w * 2] === uv[a - w * 2] ? i - w : i, b = uv[a + w * 2] === uv[a + w * 2] ? i + w : i; if (l === r || t === b) { bad.push(i); continue; }
    const X = r - l, Y = (b - t) / w, p = (uv[r * 2] - uv[l * 2]) / X, q = (uv[r * 2 + 1] - uv[l * 2 + 1]) / X, u = (uv[b * 2] - uv[t * 2]) / Y, v = (uv[b * 2 + 1] - uv[t * 2 + 1]) / Y, d = p * v - q * u; if (d < .35 || p * p + q * q + u * u + v * v > 50) bad.push(i); }
  if (!bad.length) return uv; for (const i of bad) uv[i * 2] = uv[i * 2 + 1] = NaN;
  let todo = bad.filter(i => mask[i]); for (let t = 0; t < 24 && todo.length; t++) { const add = [], rest = []; for (const i of todo) { let c = 0, U = 0, V = 0; const x = i % w; for (let k = 0; k < 9; k++) { if (k === 4) continue; const dx = k % 3 - 1, dy = ((k / 3) | 0) - 1, X = x + 3 * dx, j = i + dy * w + dx, m = i + 3 * dy * w + 3 * dx; if (X < 0 || X >= w || m < 0 || m >= n) continue; const a = j * 2, b = m * 2; if (uv[a] !== uv[a] || uv[b] !== uv[b]) continue; c++; U += uv[a] + (uv[a] - uv[b]) / 2; V += uv[a + 1] + (uv[a + 1] - uv[b + 1]) / 2; } if (c) add.push(i, U / c, V / c); else rest.push(i); } if (!add.length) break; for (let k = 0; k < add.length; k += 3) { uv[add[k] * 2] = add[k + 1]; uv[add[k] * 2 + 1] = add[k + 2]; } todo = rest; }
  return uv;
}

/**
 * Dentro il riquadro del disegno resta il pezzo attaccato al centro. Un altro pezzo si tiene solo se sta dove deve (per esempio oltre
 * una ciocca di capelli): sulla foto due punti non possono essere piu' lontani di quanto lo sono sulla pelle.
 */
function onePiece(uv, w, h, ax, ay, { w: bw, h: bh, rot }) {
  const n = w * h, c = Math.cos(rot), s = Math.sin(rot), at = new Int32Array(n), m = 3; let k0 = -1, d0 = 1e9;
  for (let i = 0; i < n; i++) { const u = uv[i * 2], v = uv[i * 2 + 1]; if (u !== u || Math.abs(c * u + s * v) > bw / 2 + m || Math.abs(c * v - s * u) > bh / 2 + m) continue; at[i] = -1; const d = (i % w - ax) ** 2 + (((i / w) | 0) - ay) ** 2; if (d < d0) { d0 = d; k0 = i; } }
  if (k0 < 0) return uv; { // prima i doppioni: dove la mappa si ripiega lo stesso punto del disegno cade su due pelli lontane. Resta quella che va d'accordo col resto
    const far = Math.max(8, w * .03) ** 2, bin = v => Math.floor(v / 2), twin = new Map(), L = []; let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity; for (let i = 0; i < n; i++) if (at[i]) { L.push(i); const a = bin(uv[i * 2]), b = bin(uv[i * 2 + 1]); if (a < a0) a0 = a; if (a > a1) a1 = a; if (b < b0) b0 = b; if (b > b1) b1 = b; }
    const W = a1 - a0 + 3, first = new Int32Array(W * (b1 - b0 + 3)).fill(-1), next = new Int32Array(n), home = i => (bin(uv[i * 2 + 1]) - b0 + 1) * W + bin(uv[i * 2]) - a0 + 1; for (const i of L) { const k = home(i); next[i] = first[k]; first[k] = i; } // caselle di 2 x 2 celle, una lista per casella
    for (const i of L) { const x = i % w, y = (i / w) | 0, k = home(i), U = uv[i * 2], V = uv[i * 2 + 1]; let T = null; for (let q = 0; q < 9; q++) for (let j = first[k + q % 3 - 1 + (((q / 3) | 0) - 1) * W]; j >= 0; j = next[j]) { const X = j % w - x, Y = ((j / w) | 0) - y; if (X * X + Y * Y > far && (uv[j * 2] - U) ** 2 + (uv[j * 2 + 1] - V) ** 2 < 4) (T ||= []).push(j); } if (T) twin.set(i, T); }
    if (twin.size) { const good = [], tol = Math.max(2, w * .012); for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x, a = i * 2; if (!at[i] || twin.has(i) || !at[i - 1] || !at[i + 1] || !at[i - w] || !at[i + w]) continue; const p = (uv[a + 2] - uv[a - 2]) / 2, q = (uv[a + 3] - uv[a - 1]) / 2, u = (uv[a + w * 2] - uv[a - w * 2]) / 2, v = (uv[a + w * 2 + 1] - uv[a - w * 2 + 1]) / 2, d = p * v - q * u; if (d > .6 && d < 2.4 && p * p + q * q + u * u + v * v < 7) good.push(i); }
      const st = Math.max(1, good.length / 160), G = []; for (let k = 0; k < good.length; k += st) G.push(good[k | 0]);
      const bad = new Map(); for (const i of twin.keys()) { const x = i % w, y = (i / w) | 0; let no = Math.hypot(x - ax, y - ay) / (w + h); for (const j of G) if (Math.hypot(x - j % w, y - ((j / w) | 0)) > 1.12 * Math.hypot(uv[i * 2] - uv[j * 2], uv[i * 2 + 1] - uv[j * 2 + 1]) + tol) no++; bad.set(i, no); } // sulla foto due punti non sono mai piu' lontani che sulla pelle
      const out = []; for (const [i, T] of twin) if (i !== k0 && T.some(j => bad.get(j) < bad.get(i))) out.push(i); for (const i of out) { at[i] = 0; uv[i * 2] = uv[i * 2 + 1] = NaN; } } }
  const flood = (i, id) => { const st = [i], all = [i]; at[i] = id; while (st.length) { const q = st.pop(), x = q % w; for (const j of [x ? q - 1 : -1, x < w - 1 ? q + 1 : -1, q - w, q + w]) if (j >= 0 && j < n && at[j] === -1) { at[j] = id; st.push(j); all.push(j); } } return all; };
  const main = flood(k0, 1), rim = main.filter(i => { const x = i % w; return !x || x === w - 1 || i < w || i >= n - w || at[i - 1] !== 1 || at[i + 1] !== 1 || at[i - w] !== 1 || at[i + w] !== 1; }); let id = 2;
  for (let i = 0; i < n; i++) if (at[i] === -1) { const p = flood(i, id++), step = Math.max(1, (p.length / 24) | 0); let no = 0, all = 0; if (p.length > Math.max(12, main.length * .02)) for (let q = 0; q < p.length; q += step) { all++; const j = p[q]; if (rim.some(o => Math.hypot(j % w - o % w, ((j / w) | 0) - ((o / w) | 0)) > 1.25 * Math.hypot(uv[j * 2] - uv[o * 2], uv[j * 2 + 1] - uv[o * 2 + 1]) + 5)) no++; } if (!all || no > all * .12) for (const j of p) uv[j * 2] = uv[j * 2 + 1] = NaN; }
  // due celle vicine ai lati opposti del disegno: disegnando fra l'una e l'altra comparirebbe un segno in mezzo alla pelle
  const cut = []; for (let i = 0; i < n; i++) { if (uv[i * 2] !== uv[i * 2]) continue; for (const j of [i % w < w - 1 ? i + 1 : -1, i + w < n ? i + w : -1, i % w < w - 1 && i + w < n ? i + w + 1 : -1, i % w && i + w < n ? i + w - 1 : -1]) if (j >= 0 && uv[j * 2] === uv[j * 2] && Math.hypot(uv[i * 2] - uv[j * 2], uv[i * 2 + 1] - uv[j * 2 + 1]) > 9) { if (at[i] !== 1) cut.push(i); if (at[j] !== 1) cut.push(j); } } for (const i of cut) uv[i * 2] = uv[i * 2 + 1] = NaN;
  return uv;
}

/**
 * Dove la pelle finisce sotto qualcosa (elastico, manica, maglia sollevata) il corpo continua: quello non e' il suo
 * profilo. Si riconosce dalla profondita': appena fuori il vestito e' vicino quanto la pelle o di piu', mentre oltre
 * un profilo vero c'e' un salto indietro. Ritorna le celle fuori dalla pelle da trattare come corpo coperto.
 */
export function covered(mask, D, w, h, R) {
  const n = w * h, m = Float32Array.from(mask, v => v ? 1 : 0), s = blur(m, w, h, 3, 2), pad = new Uint8Array(n), rim = [], cut = new Float32Array(n), one = new Float32Array(n), V = []; for (let i = 0; i < n; i += 7) if (mask[i]) V.push(D[i]); if (V.length < 20) return pad;
  V.sort((a, b) => a - b); const T = (V[Math.floor(V.length * .95)] - V[Math.floor(V.length * .05)]) * .05, at = (x, y) => D[Math.round(y) * w + Math.round(x)], inside = (x, y) => x >= 0 && y >= 0 && x <= w - 1 && y <= h - 1;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; if (!mask[i] || (mask[i - 1] && mask[i + 1] && mask[i - w] && mask[i + w])) continue; rim.push(i); one[i] = 1;
    const gx = s[i - 1] - s[i + 1], gy = s[i - w] - s[i + w], k = Math.hypot(gx, gy) || 1, X = gx / k, Y = gy / k; let c = 0, t = 0; for (const o of [3, 5, 7]) { const a = x + X * o, b = y + Y * o, e = x - X * 3, f = y - Y * 3; if (!inside(a, b) || !inside(e, f) || mask[Math.round(b) * w + Math.round(a)]) continue; t++; if (at(a, b) > at(e, f) - T) c++; } cut[i] = t ? c / t : 0; }
  // decisione condivisa con i vicini lungo il contorno, poi estesa alle celle esterne piu' vicine
  const r = Math.max(2, Math.round(R * .06)), a = blur(cut, w, h, r, 2), b = blur(one, w, h, r, 2), seen = Uint8Array.from(mask, v => v ? 1 : 0); let f = rim.map(i => [i, a[i] / Math.max(b[i], 1e-6) > .6 ? 1 : 0]);
  for (let t = 0; t < Math.max(6, R * .4) && f.length; t++) { const g = []; for (const [i, c] of f) { const x = i % w; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < n && !seen[j]) { seen[j] = 1; pad[j] = c; g.push([j, c]); } } f = g; }
  return pad;
}

/** Distanza di ogni cella dal contorno della pelle. I bordi della foto non contano come contorno. */
export function edgeDistance(mask, w, h, pad = null) {
  const n = w * h, d = new Float32Array(n), q = Math.SQRT2; for (let i = 0; i < n; i++) d[i] = mask[i] ? 1e6 : pad && pad[i] ? 1e6 : 0;
  const g = (x, y, v) => x < 0 || y < 0 || x >= w || y >= h ? 1e6 : d[y * w + x] + v;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (mask[i]) d[i] = Math.min(d[i], g(x - 1, y, 1), g(x, y - 1, 1), g(x - 1, y - 1, q), g(x + 1, y - 1, q)); }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) { const i = y * w + x; if (mask[i]) d[i] = Math.min(d[i], g(x + 1, y, 1), g(x, y + 1, 1), g(x + 1, y + 1, q), g(x - 1, y + 1, q)); }
  return d;
}

/**
 * Spessore locale: per ogni punto, il raggio del cerchio piu' grande contenuto nella pelle che lo copre.
 * Distingue da solo un braccio dal tronco nella stessa foto. I bordi della foto non contano come contorno.
 */
export function thickness(mask, w, h, pad = null) {
  const n = w * h, q = Math.SQRT2, o = new Float32Array(n), d = edgeDistance(mask, w, h, pad), g = (x, y, v) => x < 0 || y < 0 || x >= w || y >= h ? 1e6 : d[y * w + x] + v;
  const top = Math.max(w, h) / 2, ridge = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (!mask[i]) continue; d[i] = Math.min(d[i], top); let m = true; for (const [a, b] of [[1, 0], [0, 1], [1, 1], [1, -1]]) { const p = g(x - a, y - b, 0), r = g(x + a, y + b, 0); if ((p < 1e6 && p > d[i] + .9 * Math.hypot(a, b)) || (r < 1e6 && r > d[i] + .9 * Math.hypot(a, b))) m = false; } if (m) ridge.push(i); }
  for (const i of ridge) { const r = d[i], X = i % w, Y = (i / w) | 0; for (let y = Math.max(0, Math.ceil(Y - r)); y <= Math.min(h - 1, Y + r); y++) { const s = Math.sqrt(r * r - (y - Y) ** 2), b = Math.min(w - 1, Math.floor(X + s)); for (let k = y * w + Math.max(0, Math.ceil(X - s)); k <= y * w + b; k++) if (o[k] < r) o[k] = r; } }
  for (let i = 0; i < n; i++) o[i] = mask[i] ? Math.max(o[i], d[i]) : 0; return o;
}

/* ---------- parti del corpo ---------- */
export const KINDS = ['testa', 'braccio', 'avambraccio', 'mano', 'schiena', 'coscia', 'polpaccio', 'piede', 'collo', 'spalla', 'petto', 'addome', 'fianco'];
const K = Object.fromEntries(KINDS.map((k, i) => [k, i]));

/** Zone contigue della mappa kind: at = numero di zona per cella (da 1), list = { id, k, area, x, y, near }. */
export function zones(kind, mask, w, h) {
  const n = w * h, at = new Int32Array(n), list = [], st = new Int32Array(n);
  for (let s = 0; s < n; s++) {
    if (!mask[s] || at[s]) continue; const id = list.length + 1, z = { id, k: kind[s], area: 0, x: 0, y: 0, near: new Map() }; let t = 0; st[t++] = s; at[s] = id;
    while (t) { const i = st[--t], x = i % w; z.area++; z.x += x; z.y += (i / w) | 0; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < n && mask[j] && !at[j] && kind[j] === z.k) { at[j] = id; st[t++] = j; } }
    z.x /= z.area; z.y /= z.area; list.push(z);
  }
  const link = (i, j) => { const a = at[i], b = at[j]; if (a && b && a !== b) { const p = list[a - 1].near, q = list[b - 1].near; p.set(b, (p.get(b) || 0) + 1); q.set(a, (q.get(a) || 0) + 1); } };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (x < w - 1) link(i, i + 1); if (y < h - 1) link(i, i + w); }
  return { at, list };
}

/**
 * Correggendo le zone a mano restano briciole della parte di prima, anche di una cella sola: invisibili, ma il disegno ci si
 * aggancerebbe. Ogni pezzetto prende il nome della zona che lo circonda. Ritorna kind stesso se non c'e' niente da fare.
 */
export function sweep(kind, mask, w, h, share = .0008) {
  let out = kind; for (let t = 0; t < 3; t++) { const { at, list } = zones(out, mask, w, h), tot = list.reduce((a, z) => a + z.area, 0), lim = Math.max(6, tot * share), to = new Map();
    for (const z of list) if (z.area < lim) { const o = [...z.near].filter(([q]) => list[q - 1].area > z.area).sort((a, b) => b[1] - a[1])[0]; if (o) to.set(z.id, list[o[0] - 1].k); }
    if (!to.size) break; if (out === kind) out = kind.slice(); for (let i = 0; i < at.length; i++) if (to.has(at[i])) out[i] = to.get(at[i]); } return out;
}

export const backView = kind => kind.map(k => k === K.petto || k === K.addome ? K.schiena : k);

/** Assegna un tipo alla pelle aggiunta dopo, partendo dalle celle gia' note piu' vicine. */
export function spread(kind, known, mask, w, h) {
  const o = kind.slice(), n = w * h, seen = Uint8Array.from(mask, (v, i) => v && known[i] ? 1 : 0); let f = []; for (let i = 0; i < n; i++) if (seen[i]) f.push(i);
  while (f.length) { const g = []; for (const i of f) { const x = i % w; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < n && mask[j] && !seen[j]) { seen[j] = 1; o[j] = o[i]; g.push(j); } } f = g; } return o;
}

/** Il fianco e' una fetta del busto: dove conta la misura o l'anatomia (parte principale, centimetri, ombelico) vale come la zona del busto che ha accanto, cosi' riconoscerlo o no non cambia i risultati. */
const TRUNK = [K.schiena, K.petto, K.addome], plain = new WeakMap();
export function noSide(kind, mask, w, h) {
  const was = plain.get(kind); if (was && was.mask === mask) return was.k; let side = 0, k = kind; const near = Uint8Array.from(kind, (v, i) => { if (!mask[i]) return 0; if (v === K.fianco) side++; return TRUNK.includes(v) ? 1 : 0; });
  if (side && near.some(v => v)) { const o = spread(kind, near, mask, w, h); k = kind.map((v, i) => v === K.fianco && mask[i] && TRUNK.includes(o[i]) ? o[i] : v); } plain.set(kind, { mask, k }); return k;
}

/** Misura in cm riportata fra lo e hi senza cambiare le proporzioni; se non ci stanno tutte e due (strisce molto sottili) vince il lato lungo. */
export function fitSize(w, h, lo = .5, hi = 80) { const k = Math.min(hi / Math.max(w, h), Math.max(1, lo / Math.min(w, h))); return [w * k, h * k]; }
/** Pelle a meta' risoluzione per mappare i disegni: ogni cella e' la media delle quattro che copre, cosi' resta allineata a quella intera. */
export function half(H, parts, w, h) {
  const W = Math.round(w / 2), K = Math.round(h / 2), v = new Float32Array(W * K), m = new Int32Array(W * K), of = (x, y) => [0, 1, 2, 3].map(c => Math.min(h - 1, y * 2 + (c >> 1)) * w + Math.min(w - 1, x * 2 + (c & 1)));
  for (let y = 0; y < K; y++) for (let x = 0; x < W; x++) { const c = of(x, y); let best = parts[c[0]], most = 0; for (const i of c) { let n = 0; for (const j of c) if (parts[j] === parts[i]) n++; if (n > most || n === most && parts[i] > best) { most = n; best = parts[i]; } } let S = 0, N = 0; for (const i of c) if (parts[i] === best) { S += H[i]; N++; } m[y * W + x] = best; v[y * W + x] = S / N / 2; }
  return { grid: [W, K], v, m, pick: a => { const o = new Uint8Array(W * K); for (let y = 0; y < K; y++) for (let x = 0; x < W; x++) { let n = 0; for (const i of of(x, y)) if (a[i]) n++; o[y * W + x] = n > 1 ? 1 : 0; } return o; } };
}
/** Mappa a meta' risoluzione (valori gia' in celle intere) riportata su quella intera, solo dove on(i): il disegno resta dov'era mentre si trascinava, cambiano solo i bordi. */
export function finer(uv, W, K, w, h, on) { const o = new Float32Array(w * h * 2).fill(NaN); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (!on(i)) continue; const s = sampleUV(uv, W, K, (x + .5) * W / w - .5, (y + .5) * K / h - .5); if (s) { o[i * 2] = s[0]; o[i * 2 + 1] = s[1]; } } return o; }

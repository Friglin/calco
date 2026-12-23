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

/** Sfocatura box separabile, ripetuta: approssima una gaussiana. */
export function blur(src, w, h, r, times = 2) {
  if (r < 1) return Float32Array.from(src);
  let a = Float32Array.from(src), b = new Float32Array(w * h);
  const pass = (s, d, n, m, step, line) => {
    for (let l = 0; l < m; l++) {
      const o = l * line; let sum = 0;
      for (let k = -r; k <= r; k++) sum += s[o + Math.min(n - 1, Math.max(0, k)) * step];
      for (let i = 0; i < n; i++) {
        d[o + i * step] = sum / (2 * r + 1);
        sum += s[o + Math.min(n - 1, i + r + 1) * step] - s[o + Math.max(0, i - r) * step];
      }
    }
  };
  for (let t = 0; t < times; t++) { pass(a, b, w, h, 1, w); pass(b, a, h, w, w, 1); }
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

/** Chiude i buchi (nei, peli, riflessi) e liscia il contorno. */
export function cleanMask(mask, w, h) {
  const n = w * h, out = new Uint8Array(n), stack = new Int32Array(n);
  let m = blur(mask, w, h, 2, 2).map(v => v > .5 ? 1 : 0), top = 0;
  const push = i => { if (!m[i] && !out[i]) { out[i] = 1; stack[top++] = i; } };
  for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
  while (top) { const i = stack[--top], x = i % w; if (x) push(i - 1); if (x < w - 1) push(i + 1); if (i >= w) push(i - w); if (i < n - w) push(i + w); }
  const r = new Uint8Array(n);
  for (let i = 0; i < n; i++) r[i] = out[i] ? 0 : 1;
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
export function inflate(mask, w, h, lab = null, D = null) {
  const n = w * h, u = new Float32Array(n + 1), sets = [[], []];
  for (let i = 0; i < n; i++) if (mask[i] > .5) sets[((i % w) + ((i / w) | 0)) & 1].push(i);
  // vicini: fuori dalla pelle vale 0 (cella n); dove un'altra parte copre questa, la superficie prosegue piatta
  const nb = sets.map(set => { const N = new Int32Array(set.length * 4); set.forEach((i, q) => { const x = i % w; [[x ? i - 1 : i + 1], [x < w - 1 ? i + 1 : i - 1], [i >= w ? i - w : i + w], [i < n - w ? i + w : i - w]].forEach(([j], k) => { N[q * 4 + k] = mask[j] <= .5 ? n : lab && lab[j] !== lab[i] ? (D[i] < D[j] ? i : n) : j; }); }); return N; });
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
  const n = w * h, uv = new Float32Array(n * 2).fill(NaN), done = new Uint8Array(n), dist = new Float32Array(n).fill(Infinity);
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
      let W = 0, U = 0, V = 0, ex = 0, ey = 0, ez = 0;
      for (let dy = -1; dy < 2; dy++) for (let dx = -1; dx < 2; dx++) {
        if (!dx && !dy || x + dx < 0 || x + dx >= w || y + dy < 0 || y + dy >= h) continue;
        const q = i + dy * w + dx; if (!done[q]) continue;
        const l = local(q, i), k = 1 / (l * l);
        W += k; U += k * (uv[q * 2] + T[0]); V += k * (uv[q * 2 + 1] + T[1]); ex += k * E[q * 3]; ey += k * E[q * 3 + 1]; ez += k * E[q * 3 + 2];
      }
      uv[i * 2] = U / W; uv[i * 2 + 1] = V / W; frame(i, ex, ey, ez);
    } else done[i] = 1;
    if (Math.hypot(uv[i * 2], uv[i * 2 + 1]) > maxR) continue;
    for (let dy = -1; dy < 2; dy++) for (let dx = -1; dx < 2; dx++) {
      if (!dx && !dy || x + dx < 0 || x + dx >= w || y + dy < 0 || y + dy >= h) continue;
      const r = i + dy * w + dx; if (done[r] || !on(r)) continue;
      local(i, r); const d = Math.hypot(uv[i * 2] + T[0], uv[i * 2 + 1] + T[1]);
      if (d < dist[r]) { dist[r] = d; push(r, d); }
    }
  }
  return uv;
}

/** Prolunga la mappa di qualche cella oltre il bordo, per interpolare pulito sul contorno. */
export function extend(uv, w, h, steps = 3) {
  for (let t = 0; t < steps; t++) {
    const add = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x; if (uv[i * 2] === uv[i * 2]) continue;
      let c = 0, U = 0, V = 0;
      for (let dy = -1; dy < 2; dy++) for (let dx = -1; dx < 2; dx++) {
        const X = x + dx, Y = y + dy, X2 = X + dx, Y2 = Y + dy; if (!dx && !dy || X2 < 0 || Y2 < 0 || X2 >= w || Y2 >= h) continue;
        const a = (Y * w + X) * 2, b = (Y2 * w + X2) * 2; if (uv[a] !== uv[a] || uv[b] !== uv[b]) continue;
        c++; U += 2 * uv[a] - uv[b]; V += 2 * uv[a + 1] - uv[b + 1];
      }
      if (c) add.push(i, U / c, V / c);
    }
    if (!add.length) break;
    for (let k = 0; k < add.length; k += 3) { uv[add[k] * 2] = add[k + 1]; uv[add[k] * 2 + 1] = add[k + 2]; }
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
 * Unisce la rete neurale (probabilita' di sfondo, capelli, pelle) con il colore.
 * La rete a volte prende la pelle nuda per vestiti: li' decide il colore di quel cliente.
 * Ritorna null se la rete non ha visto abbastanza pelle.
 */
export function fuse(lab, even, w, h, ai) {
  const n = w * h, skin = guided(lab.L.map(v => v / 100), ai.skin, w, h, Math.max(3, Math.round(Math.max(w, h) / 170)), 4e-4), m = new Uint8Array(n), { L, A, B } = even;
  let c = 0, s = [0, 0, 0], q = [0, 0, 0];
  for (let i = 0; i < n; i++) if (skin[i] > .5) { m[i] = 1; if (ai.skin[i] > .9) { c++; [L[i], A[i], B[i]].forEach((v, k) => { s[k] += v; q[k] += v * v; }); } }
  if (c < n * .012) return null;
  const mu = s.map(v => v / c), sd = q.map((v, k) => Math.max([9, 3, 3.5][k], Math.min([18, 6, 7][k], Math.sqrt(Math.max(0, v / c - mu[k] ** 2)))));
  // cresce dalla pelle certa verso le zone dubbie dello stesso colore
  const st = []; for (let i = 0; i < n; i++) if (m[i]) st.push(i);
  while (st.length) { const i = st.pop(), x = i % w; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) { if (j < 0 || j >= n || m[j] || ai.bg[j] > .5 || ai.hair[j] > .4) continue; if (((L[j] - mu[0]) / sd[0]) ** 2 * .5 + ((A[j] - mu[1]) / sd[1]) ** 2 + ((B[j] - mu[2]) / sd[2]) ** 2 < 5) { m[j] = 1; st.push(j); } } }
  return cleanMask(m, w, h);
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

/**
 * Unisce il volume dal contorno (h0, che ha le proporzioni giuste) con la forma vista dall'AI.
 * La profondita' stimata non ha unita': per ogni parte la scala si ricava da h0, una volta tolta l'inclinazione.
 * w = 0 solo contorno, 1 solo AI. Vicino al bordo resta il contorno, dove la pelle gira via.
 * Ritorna anche lo scostamento fra le parti, che serve solo alla vista 3D.
 */
export function shapeFromDepth(h0, D, lab, w, h, amount, R = Math.max(w, h) / 4) { // amount: numero o mappa per cella
  const n = w * h, out = Float32Array.from(h0), d = blur(D, w, h, 1, 2), r = Math.max(2, Math.round(R * .1)), am = i => typeof amount === 'number' ? amount : amount[i]; let k = 0; for (let i = 0; i < n; i++) if (lab[i] > k) k = lab[i];
  const parts = [], offset = new Float32Array(k + 1);
  for (let l = 1; l <= k; l++) {
    const m = new Float32Array(n), id = []; for (let i = 0; i < n; i++) if (lab[i] === l) { m[i] = 1; id.push(i); } if (id.length < 30) continue;
    const e = blur(m, w, h, r, 2); for (const i of id) { const t = Math.min(1, Math.max(0, (e[i] - .55) / .4)); e[i] = t * t * (3 - 2 * t); }
    // minimi quadrati pesati: h0 e d contro un piano
    const S = new Float64Array(6), P = [new Float64Array(3), new Float64Array(3)]; let W = 0, cx = 0, cy = 0; for (const i of id) { W += e[i]; cx += e[i] * (i % w); cy += e[i] * ((i / w) | 0); } if (W < 20) continue; cx /= W; cy /= W;
    for (const i of id) { const x = i % w - cx, y = ((i / w) | 0) - cy, q = e[i]; S[0] += q * x * x; S[1] += q * x * y; S[2] += q * y * y; [h0, d].forEach((f, j) => { P[j][0] += q * f[i]; P[j][1] += q * x * f[i]; P[j][2] += q * y * f[i]; }); }
    const det = S[0] * S[2] - S[1] * S[1] + 1e-6, pl = P.map(p => [p[0] / W, (p[1] * S[2] - p[2] * S[1]) / det, (p[2] * S[0] - p[1] * S[1]) / det]); let hh = 0, dd = 0, hd = 0;
    for (const i of id) { const x = i % w - cx, y = ((i / w) | 0) - cy, a = h0[i] - pl[0][0] - pl[0][1] * x - pl[0][2] * y, b = d[i] - pl[1][0] - pl[1][1] * x - pl[1][2] * y; hh += e[i] * a * a; dd += e[i] * b * b; hd += e[i] * a * b; }
    if (dd < 1e-12 || hh < 1e-9) continue; const corr = hd / Math.sqrt(hh * dd); let s = Math.sqrt(hh / dd) * Math.min(1, Math.max(.35, corr));
    const tilt = s * Math.hypot(pl[1][1], pl[1][2]); if (tilt > .9) s *= .9 / tilt; // inclinazioni oltre ~42 gradi non sono credibili
    parts.push({ l, s, mean: pl[1][0], corr, area: id.length }); for (const i of id) { const q = am(i) * e[i]; out[i] = Math.max(.01, h0[i] * (1 - q) + q * (s * (d[i] - pl[1][0]) + pl[0][0])); }
  }
  if (parts.length > 1) { const s = parts.map(p => p.s).sort((a, b) => a - b)[parts.length >> 1], lo = Math.min(...parts.map(p => p.mean)); for (const p of parts) offset[p.l] = Math.min(s * (p.mean - lo), Math.max(w, h) * .35) * (typeof amount === 'number' ? amount : 1); }
  return { H: out, offset, parts };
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
export function tattooMap(H, mask, w, h, ax, ay, maxR, size) {
  const s = Math.max(4, size), st = Math.max(1, Math.round(s / 16)), R = s * 2; let W = 0, X = 0, Y = 0;
  for (let y = Math.max(1, Math.ceil((ay - R) / st) * st); y < Math.min(h - 1, ay + R); y += st) for (let x = Math.max(1, Math.ceil((ax - R) / st) * st); x < Math.min(w - 1, ax + R); x += st) {
    const i = y * w + x; if (!mask[i] || !mask[i - 1] || !mask[i + 1] || !mask[i - w] || !mask[i + w]) continue;
    const gx = (H[i + 1] - H[i - 1]) / 2, gy = (H[i + w] - H[i - w]) / 2, q = Math.exp(-((x - ax) ** 2 + (y - ay) ** 2) / (2 * s * s)) / (1 + gx * gx + gy * gy) ** 2; W += q; X += q * x; Y += q * y;
  }
  let qx = W ? X / W : ax, qy = W ? Y / W : ay; const on = (x, y) => { const X = Math.round(x), Y = Math.round(y); return X >= 0 && Y >= 0 && X < w && Y < h && mask[Y * w + X] > .5; };
  for (let t = 0; t < 40 && !on(qx, qy); t++) { qx += (ax - qx) * .1; qy += (ay - qy) * .1; } if (!on(qx, qy)) { qx = ax; qy = ay; }
  let uv = extend(expMap(H, mask, w, h, qx, qy, maxR + 1.6 * Math.hypot(qx - ax, qy - ay)), w, h), o = sampleUV(uv, w, h, ax, ay);
  if (!o) { uv = extend(expMap(H, mask, w, h, ax, ay, maxR), w, h); o = [0, 0]; } // centro non raggiungibile da li'
  for (let i = 0; i < uv.length; i += 2) { uv[i] -= o[0]; uv[i + 1] -= o[1]; } return uv;
}

/**
 * Spessore locale: per ogni punto, il raggio del cerchio piu' grande contenuto nella pelle che lo copre.
 * Distingue da solo un braccio dal tronco nella stessa foto. I bordi della foto non contano come contorno.
 */
export function thickness(mask, w, h) {
  const n = w * h, d = new Float32Array(n), q = Math.SQRT2, o = new Float32Array(n); for (let i = 0; i < n; i++) d[i] = mask[i] ? 1e6 : 0;
  const g = (x, y, v) => x < 0 || y < 0 || x >= w || y >= h ? 1e6 : d[y * w + x] + v;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (d[i]) d[i] = Math.min(d[i], g(x - 1, y, 1), g(x, y - 1, 1), g(x - 1, y - 1, q), g(x + 1, y - 1, q)); }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) { const i = y * w + x; if (d[i]) d[i] = Math.min(d[i], g(x + 1, y, 1), g(x, y + 1, 1), g(x + 1, y + 1, q), g(x - 1, y + 1, q)); }
  const top = Math.max(w, h) / 2, ridge = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (!d[i]) continue; d[i] = Math.min(d[i], top); let m = true; for (const [a, b] of [[1, 0], [0, 1], [1, 1], [1, -1]]) { const p = g(x - a, y - b, 0), r = g(x + a, y + b, 0); if ((p < 1e6 && p > d[i] + .9 * Math.hypot(a, b)) || (r < 1e6 && r > d[i] + .9 * Math.hypot(a, b))) m = false; } if (m) ridge.push(i); }
  for (const i of ridge) { const r = d[i], X = i % w, Y = (i / w) | 0; for (let y = Math.max(0, Math.ceil(Y - r)); y <= Math.min(h - 1, Y + r); y++) { const s = Math.sqrt(r * r - (y - Y) ** 2), b = Math.min(w - 1, Math.floor(X + s)); for (let k = y * w + Math.max(0, Math.ceil(X - s)); k <= y * w + b; k++) if (o[k] < r) o[k] = r; } }
  for (let i = 0; i < n; i++) o[i] = mask[i] ? Math.max(o[i], d[i]) : 0; return o;
}

/** 0 = arto (tondo), 1 = tronco (piu' piatto), sfumato alle spalle. perCm: celle per centimetro. */
export function trunkness(thick, mask, w, h, perCm) {
  const t = thick.map(v => { const c = Math.min(1, Math.max(0, (2 * v / perCm - 15) / 9)); return c * c * (3 - 2 * c); }), r = Math.max(1, Math.round(perCm * 1.5));
  const m = Float32Array.from(mask, v => v ? 1 : 0), a = blur(t, w, h, r, 2), b = blur(m, w, h, r, 2); return a.map((v, i) => m[i] ? v / Math.max(b[i], 1e-3) : 0);
}

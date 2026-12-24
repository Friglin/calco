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
 * Toglie i pezzetti di sfondo o di vestito presi per pelle sul bordo: non hanno la tinta della pelle (grigi, bianchi, neri) e
 * continuano uguali fuori dalla sagoma. Un tatuaggio invece finisce col corpo e resta; di una frangia sottile si tolgono solo pochi pixel.
 */
export function trimEdge(mask, { L, A, B }, mu, w, h) {
  const n = w * h, c = Math.hypot(mu[1], mu[2]) || 1, near = Math.max(2, Math.round(Math.max(w, h) * .004)), gray = new Uint8Array(n), out = Uint8Array.from(mask), dist = new Uint8Array(n).fill(255); let all = 0;
  for (let i = 0; i < n; i++) if (mask[i]) { all++; if ((A[i] * mu[1] + B[i] * mu[2]) / c < .4 * c) gray[i] = 1; }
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
 * Unisce la rete neurale (probabilita' di sfondo, capelli, pelle) con il colore.
 * La rete a volte prende la pelle nuda per vestiti: li' decide il colore di quel cliente.
 * Ritorna null se la rete non ha visto abbastanza pelle.
 */
export function fuse(lab, even, w, h, ai) {
  const n = w * h, skin = guided(lab.L.map(v => v / 100), ai.skin, w, h, Math.max(3, Math.round(Math.max(w, h) / 170)), 4e-4), m = new Uint8Array(n), { L, A, B } = even;
  let c = 0, s = [0, 0, 0], q = [0, 0, 0];
  for (let i = 0; i < n; i++) if (skin[i] > .5) { m[i] = 1; if (ai.skin[i] > .9 && !(ai.extra && ai.extra[i])) { c++; [L[i], A[i], B[i]].forEach((v, k) => { s[k] += v; q[k] += v * v; }); } }
  if (c < n * .003) return null;
  const mu = s.map(v => v / c), sd = q.map((v, k) => Math.max([9, 3, 3.5][k], Math.min([18, 6, 7][k], Math.sqrt(Math.max(0, v / c - mu[k] ** 2)))));
  if (ai.extra) for (let i = 0; i < n; i++) if (ai.extra[i] && ((A[i] - mu[1]) / sd[1]) ** 2 + ((B[i] - mu[2]) / sd[2]) ** 2 > 7) m[i] = 0; // in ombra cambia la luce, non la tinta
  // cresce dalla pelle certa verso le zone dubbie dello stesso colore
  const st = []; for (let i = 0; i < n; i++) if (m[i]) st.push(i);
  while (st.length) { const i = st.pop(), x = i % w; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) { if (j < 0 || j >= n || m[j] || ai.bg[j] > .5 || ai.hair[j] > .4) continue; if (((L[j] - mu[0]) / sd[0]) ** 2 * .5 + ((A[j] - mu[1]) / sd[1]) ** 2 + ((B[j] - mu[2]) / sd[2]) ** 2 < 5) { m[j] = 1; st.push(j); } } }
  return cleanMask(trimEdge(cleanMask(m, w, h), even, mu, w, h), w, h);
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
 * La profondita' stimata non ha unita': la scala viene da depthScale o, in mancanza, dalle pendenze di h0.
 * w = 0 solo contorno, 1 solo AI. Vicino al bordo resta la curva del contorno, dove la pelle gira via.
 * Ritorna anche lo scostamento fra le parti, che serve solo alla vista 3D.
 */
export function shapeFromDepth(h0, D, lab, w, h, amount, R = Math.max(w, h) / 4, pad = null, scale = null) { // amount: numero o mappa per cella
  const n = w * h, out = Float32Array.from(h0), d = blur(D, w, h, 1, 2), r = Math.max(2, Math.round(R * .1)), am = i => typeof amount === 'number' ? amount : amount[i]; let k = 0; for (let i = 0; i < n; i++) if (lab[i] > k) k = lab[i];
  const parts = [], offset = new Float32Array(k + 1);
  for (let l = 1; l <= k; l++) {
    const m = new Float32Array(n), id = []; for (let i = 0; i < n; i++) if (lab[i] === l) { m[i] = 1; id.push(i); } else if (pad && pad[i]) m[i] = 1; if (id.length < 30) continue;
    const e = blur(m, w, h, r, 2); for (const i of id) { const t = Math.min(1, Math.max(0, (e[i] - .55) / .4)); e[i] = t * t * (3 - 2 * t); }
    // scala: solo le pendenze di traverso al corpo (dove h0 gira) si possono confrontare. Lungo il corpo il contorno non sa
    // nulla di sporgenze come il mento, e metterle nel conto schiaccerebbe tutto il rilievo.
    let W = 0, hh = 0, dd = 0, hd = 0, dm = 0, hm = 0, tilt = 0; const st = Math.max(1, Math.round(R * .06));
    for (const i of id) { const x = i % w, y = (i / w) | 0; W += e[i]; dm += e[i] * d[i]; hm += e[i] * h0[i]; if (x < st || y < st || x >= w - st || y >= h - st || lab[i - st] !== l || lab[i + st] !== l || lab[i - st * w] !== l || lab[i + st * w] !== l) continue;
      const hx = (h0[i + st] - h0[i - st]) / 2 / st, hy = (h0[i + st * w] - h0[i - st * w]) / 2 / st, dx = (d[i + st] - d[i - st]) / 2 / st, dy = (d[i + st * w] - d[i - st * w]) / 2 / st, k = Math.hypot(hx, hy); if (k < .02) continue; const c = (hx * dx + hy * dy) / k, q = e[i]; hh += q * k * k; dd += q * c * c; hd += q * k * c; tilt += q * (dx * dx + dy * dy); }
    if (W < 20) continue; dm /= W; hm /= W; const corr = hd / Math.sqrt(hh * dd + 1e-20), known = scale && (scale.by.get(l) || scale.all); if (!known && (dd < 1e-14 || hh < 1e-9)) continue; let s = known || Math.sqrt(hh / dd) * Math.min(1, Math.max(.35, corr)); // le sezioni intere sono il metro migliore
    const slope = s * Math.sqrt(tilt / W); if (slope > 1.1) s *= 1.1 / slope; // pendenze medie oltre ~48 gradi non sono credibili
    // vicino al bordo la curva resta quella del contorno, ma spostata insieme alla forma dell'AI li' accanto
    const g = new Float32Array(n), v = new Float32Array(n); for (const i of id) { const c = Math.max(e[i], 1e-4) * m[i]; g[i] = c; v[i] = c * (s * (d[i] - dm) + hm - h0[i]); } const rs = Math.max(2, Math.round(R * .12)), G = blur(g, w, h, rs, 3), V = blur(v, w, h, rs, 3); let low = Infinity;
    for (const i of id) { const o = V[i] / Math.max(G[i], 1e-9), q = am(i); out[i] = h0[i] + q * (e[i] * (s * (d[i] - dm) + hm - h0[i]) + (1 - e[i]) * o); if (out[i] < low) low = out[i]; }
    if (low < .01) for (const i of id) out[i] += .01 - low; parts.push({ l, s, mean: dm, corr, area: id.length });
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

/** Larghezza del corpo in celle: corde da profilo a profilo, ignorando quelle che finiscono sotto un vestito o fuori dalla foto. */
export function bodyWidth(mask, zone, pad, w, h) {
  const o = [], st = Math.max(2, Math.round(Math.max(w, h) / 45)); let all = 0;
  for (let y = 0; y < h; y += st) for (let x = 0; x < w; x += st) { if (!zone[y * w + x]) continue; all++; let best = Infinity;
    for (let t = 0; t < 12; t++) { const c = Math.cos(t * Math.PI / 12), s = Math.sin(t * Math.PI / 12); let L = 0, ok = true; for (const d of [1, -1]) for (let k = 1; ; k++) { const X = Math.round(x + c * k * d), Y = Math.round(y + s * k * d); if (X < 0 || Y < 0 || X >= w || Y >= h || pad[Y * w + X]) { ok = false; break; } if (!mask[Y * w + X]) { L += k; break; } } if (ok && L < best) best = L; }
    if (best < Infinity) o.push(best); }
  if (o.length < all * .15) return 0; o.sort((a, b) => a - b); return o[Math.floor(o.length * .9)];
}

/**
 * Quante celle vale un'unita' della profondita' AI, che di suo non ha misura. Su una sezione vista da profilo a profilo si sa
 * quanto la pelle deve arretrare dal centro ai lati: bend dice quanto e' tonda ogni cella (1 = cilindro). Contano di piu' le parti
 * tonde (collo, braccia), le stesse per tutta la foto. Ritorna { all, by: Map(parte -> valore) }; 0 se non ci sono sezioni.
 */
export function depthScale(mask, pad, D, bend, lab, w, h) {
  const st = Math.max(2, Math.round(Math.max(w, h) / 90)), out = [], in_ = (x, y) => x >= 0 && y >= 0 && x < w && y < h, C = Array.from({ length: 12 }, (_, t) => [Math.cos(t * Math.PI / 12), Math.sin(t * Math.PI / 12)]);
  for (let y = 0; y < h; y += st) for (let x = 0; x < w; x += st) { const i = y * w + x; if (!mask[i]) continue; let best = null;
    for (const [c, s] of C) { const e = [0, 0]; let ok = true; for (const q of [0, 1]) for (let k = 1; ; k++) { const X = Math.round(x + (q ? -c : c) * k), Y = Math.round(y + (q ? -s : s) * k); if (!in_(X, Y) || pad[Y * w + X] || (mask[Y * w + X] && lab[Y * w + X] !== lab[i])) { ok = false; break; } if (!mask[Y * w + X]) { e[q] = k - .5; break; } } if (ok && (!best || e[0] + e[1] < best.L)) best = { L: e[0] + e[1], off: (e[0] - e[1]) / 2, c, s }; }
    if (!best || best.L < 12 || Math.abs(best.off) > Math.max(st, .06 * best.L)) continue; const R = best.L / 2, X = x + best.c * best.off, Y = y + best.s * best.off, at = u => D[Math.min(h - 1, Math.max(0, Math.round(Y + best.s * u * R))) * w + Math.min(w - 1, Math.max(0, Math.round(X + best.c * u * R)))]; let z = 0, d = 0; for (const u of [.6, .72, .84]) { z += R * (1 - Math.sqrt(1 - u * u)); d += at(0) - (at(u) + at(-u)) / 2; } if (d <= 1e-6) continue; out.push([bend[i] * z / d, bend[i] ** 3 * R, lab[i]]); }
  const med = a => { if (a.length < 5) return 0; a.sort((p, q) => p[0] - q[0]); let t = a.reduce((n, p) => n + p[1], 0) / 2; for (const p of a) if ((t -= p[1]) <= 0) return p[0]; return 0; };
  const by = new Map(); for (const l of new Set(out.map(o => o[2]))) { const v = med(out.filter(o => o[2] === l)); if (v) by.set(l, v); } return { all: med(out), by };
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

/**
 * Limita i solchi del volume a una profondita' credibile (cm), lontano dal contorno. Le ombre della spina
 * fanno sembrare la schiena spaccata in due: un solco vero e' largo qualche centimetro e poco profondo.
 */
export function softenDetail(H, mask, w, h, perCm, max = .3, pad = null) { // max: cm, numero o mappa per cella
  const m = Float32Array.from(mask, v => v ? 1 : 0), hm = H.map((v, i) => v * m[i]), f = r => { const a = blur(hm, w, h, r, 3), b = blur(m, w, h, r, 3); return a.map((v, i) => v / Math.max(b[i], 1e-3)); };
  const low = f(Math.max(2, Math.round(perCm * 2.2))), fine = f(Math.max(1, Math.round(perCm * .5))), e = edgeDistance(mask, w, h, pad);
  return H.map((v, i) => { if (!m[i]) return v; const L = Math.max(.01, (typeof max === 'number' ? max : max[i]) * perCm); let t = Math.min(1, Math.max(0, (e[i] / perCm - 2.5) / 4)); t = t * t * (3 - 2 * t); return v + t * (low[i] + L * Math.tanh((fine[i] - low[i]) / L) - v); });
}

/* ---------- parti del corpo ---------- */
export const KINDS = ['testa', 'braccio', 'avambraccio', 'mano', 'schiena', 'coscia', 'polpaccio', 'piede', 'collo', 'spalla', 'petto', 'addome', 'fianco']; // le prime 8 seguono l'ordine della rete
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
 * Unisce il voto della rete (P: 8 mappe) con la forma del corpo. thick: spessore locale; face: pelle del viso (0-1) o null.
 * Ritorna { kind, sure }: tipo di parte per cella e quanto il risultato e' coerente (0-1).
 */
export function bodyParts(P, mask, thick, w, h, face = null, parts = null, pad = null) { // parts: pezzi separati da salti di profondita'
  const n = w * h, m = Float32Array.from(mask, v => v ? 1 : 0), kind = new Uint8Array(n), top = thick.reduce((a, b) => Math.max(a, b), 1), r = Math.max(1, Math.round(top * .08)), b = blur(m, w, h, r, 2);
  const Q = P.map(p => { const f = blur(p.map((v, i) => v * m[i]), w, h, r, 2); return f.map((v, i) => v / Math.max(b[i], 1e-3)); });
  let agree = 0, all = 0; for (let i = 0; i < n; i++) if (m[i]) { let k = 0; for (let c = 1; c < 8; c++) if (Q[c][i] > Q[k][i]) k = c; kind[i] = k; all++; } if (face) headless(kind, mask, thick, face, w, h, Q); const raw = kind.slice();
  // macchie piccole rispetto allo spessore del corpo in quel punto: errori della rete, passano alla zona vicina
  const tidy = () => { for (let turn = 0; turn < 12; turn++) { const { at, list } = zones(kind, mask, w, h), big = new Float32Array(list.length + 1); for (let i = 0; i < n; i++) if (at[i]) big[at[i]] += thick[i] / list[at[i] - 1].area; // spessore medio
    const bad = list.filter(z => z.near.size && z.k !== K.spalla && z.k !== K.collo && z.area < 2 * big[z.id] ** 2).sort((p, q) => p.area / big[p.id] ** 2 - q.area / big[q.id] ** 2)[0]; if (!bad) return; const to = [...bad.near].sort((p, q) => q[1] - p[1])[0][0], k = list[to - 1].k; for (let i = 0; i < n; i++) if (at[i] === bad.id) kind[i] = k; } };
  tidy(); const recolor = (at, id, k) => { for (let i = 0; i < n; i++) if (at[i] === id) kind[i] = k; };
  { const { at, list } = zones(kind, mask, w, h), next = (z, ...k) => [...z.near.keys()].some(j => k.includes(list[j - 1].k)); // un piede attaccato alla mano e' un pollice
    for (const z of list) { if (z.k === K.piede && next(z, K.mano, K.avambraccio)) recolor(at, z.id, K.mano); if (z.k === K.testa) { let f = 0; if (face) for (let i = 0; i < n; i++) if (at[i] === z.id && face[i] > .5) f++; if (f < z.area * .15) recolor(at, z.id, next(z, K.schiena) ? K.collo : K.testa); } } }
  // vicinanze impossibili: un avambraccio sulla gamba e' gamba, dita larghe come la mano non sono busto
  for (let turn = 0; turn < 3; turn++) { const { at, list } = zones(kind, mask, w, h), near = (z, ...k) => [...z.near.keys()].map(j => list[j - 1]).filter(q => k.includes(q.k)), T = new Float64Array(list.length + 1); for (let i = 0; i < n; i++) if (at[i]) T[at[i]] += thick[i] / list[at[i] - 1].area;
    const z = list.find(q => (q.k === K.avambraccio && near(q, K.coscia, K.polpaccio).length && !near(q, K.braccio).length) || (q.k === K.mano && near(q, K.polpaccio).length && !near(q, K.avambraccio, K.braccio).length) || (q.k === K.schiena && near(q, K.mano).some(o => T[q.id] < 1.3 * T[o.id]))); if (!z) break; recolor(at, z.id, z.k === K.avambraccio ? K.polpaccio : z.k === K.mano ? K.piede : K.mano); }
  // un ritaglio di busto grande come un dito e' un errore della rete
  { const { at, list } = zones(kind, mask, w, h), t = list.filter(z => z.k === K.schiena); if (t.reduce((a, z) => a + z.area, 0) < .08 * all) for (const z of t) if (z.near.size) recolor(at, z.id, list[[...z.near].sort((p, q) => q[1] - p[1])[0][0] - 1].k); }
  // un primo piano di una gamba o di un braccio inganna la rete: il busto non tocca polpacci, mani o piedi
  let odd = false; { const { at, list } = zones(kind, mask, w, h), t = list.filter(z => z.k === K.schiena), T = new Float64Array(list.length + 1); for (let i = 0; i < n; i++) if (at[i]) T[at[i]] += thick[i] / list[at[i] - 1].area; odd = t.length > 0 && !list.some(z => [K.braccio, K.collo, K.testa].includes(z.k)) && t.some(z => [...z.near.keys()].some(j => [K.polpaccio, K.mano, K.piede].includes(list[j - 1].k) && T[j] > .5 * T[z.id])); // una mano che sfiora la pancia e' molto piu' stretta: non basta
    if (odd) { const sum = [K.braccio, K.avambraccio, K.coscia, K.polpaccio].map(k => [Q[k].reduce((a, v, i) => a + (m[i] ? v : 0), 0), k]).sort((a, b) => b[0] - a[0]); for (const z of list) if (![K.mano, K.piede].includes(z.k)) recolor(at, z.id, sum[0][1]); } else if (list.length === 1 && t.length) odd = true; }
  for (let i = 0; i < n; i++) if (m[i] && (kind[i] === raw[i] || (kind[i] === K.collo && (raw[i] === K.testa || raw[i] === K.schiena)))) agree++;
  // il busto stretto e' collo oppure attacco del braccio
  const wide = thick.reduce((a, v, i) => kind[i] === K.schiena && m[i] && v > a ? v : a, 0), arm = [];
  const lock = new Uint8Array(n);
  if (wide) {
    // cio' che sta davanti al busto (salto di profondita') ed e' molto piu' stretto e' una mano o un braccio, qualunque cosa dica il voto sul busto
    if (parts) { const size = new Map(); for (let i = 0; i < n; i++) if (m[i]) size.set(parts[i], (size.get(parts[i]) || 0) + 1);
      for (const [l, area] of [...size].sort((a, b) => b[1] - a[1]).slice(1, 7)) { if (area > 1.2 * wide ** 2 || area < .02 * wide ** 2) continue; const one = Uint8Array.from(m, (v, i) => v && parts[i] === l ? 1 : 0), t = thickness(one, w, h); let T = 0; const C = [K.mano, K.avambraccio, K.braccio], v = [0, 0, 0]; for (let i = 0; i < n; i++) if (one[i]) { T += t[i] / area; C.forEach((c, k) => { v[k] += Q[c][i] / area; }); }
        let f = 0; if (face) for (let i = 0; i < n; i++) if (one[i] && face[i] > .5) f++; if (f > .3 * area || T > .42 * wide || Math.max(...v) < .5) continue; /* un orecchio non e' una mano */ const k = v[0] > .7 && v[0] >= Math.max(v[1], v[2]) - .05 ? 0 : v[1] >= v[2] ? 1 : 2; for (let i = 0; i < n; i++) if (one[i]) lock[i] = C[k] + 1; } }
    const put = () => { for (let i = 0; i < n; i++) if (lock[i]) kind[i] = lock[i] - 1; }; put();
    // una mano o un polso appoggiato al busto ha lo stesso colore: lo tradiscono lo spessore e il voto, tolte le classi impossibili cosi' sottili
    { const { at, list } = zones(Uint8Array.from(thick, (t, i) => m[i] ? t < .42 * wide ? 1 : 2 : 0), mask, w, h); for (const z of list) { if (z.k !== 1 || z.area > 1.2 * wide ** 2 || z.area < .02 * wide ** 2) continue; const v = [K.mano, K.avambraccio, K.braccio].map(() => 0); for (let i = 0; i < n; i++) if (at[i] === z.id) [K.mano, K.avambraccio, K.braccio].forEach((c, k) => { v[k] += Q[c][i] / z.area; }); if (v[0] > .7 && v[0] >= Math.max(v[1], v[2]) + (z.near.size ? .05 : 0)) recolor(at, z.id, K.mano); } }
    const slim = kind.map((k, i) => m[i] ? k === K.schiena && thick[i] < .55 * wide ? 1 : k === K.schiena ? 2 : k === K.collo || k === K.testa ? 3 : k === K.braccio ? 4 : 5 : 0), { at, list } = zones(slim, mask, w, h);
    const has = (z, k) => [...z.near.keys()].some(j => list[j - 1].k === k), rim = new Set(); for (let i = 0; i < n; i++) if (at[i] && (i < w || i >= n - w || i % w === 0 || i % w === w - 1)) rim.add(at[i]);
    if (list.some(z => z.k === 2)) for (const z of list) if (z.k === 1) { const b = list.filter(q => q.k === 2).sort((p, q) => q.area - p.area)[0], up = b.y - z.y > Math.abs(b.x - z.x), side = Math.abs(b.x - z.x) > Math.abs(b.y - z.y); if (has(z, 4) || (side && rim.has(z.id) && z.area > .15 * wide ** 2)) recolor(at, z.id, K.braccio); else if (up && (has(z, 3) || (rim.has(z.id) && z.area > .06 * wide ** 2))) recolor(at, z.id, K.collo); }
    // collo tagliato dalla foto: le righe in cima al busto ancora strette
    { const B = zones(kind, mask, w, h), b = B.list.filter(z => z.k === K.schiena).sort((p, q) => q.area - p.area)[0]; if (b) for (let y = 0, on = false; y < h; y++) { let run = 0, s = 0, wd = 0, c = 0; for (let x = 0; x <= w; x++) { if (x < w && B.at[y * w + x] === b.id) { if (!run++) s = x; } else { if (run > wd) { wd = run; c = s; } run = 0; } } if (!wd) { if (on || y > h * .05) break; continue; } on = true; if (wd > .95 * wide || Math.abs(c + wd / 2 - b.x) > .5 * wide) break; for (let x = c; x < c + wd; x++) kind[y * w + x] = K.collo; } }
    // avambraccio attaccato al busto: la meta' piu' vicina e' il braccio
    { const B = zones(kind, mask, w, h); for (const z of B.list) { if (z.k !== K.avambraccio) continue; const q = [...z.near.keys()].map(j => B.list[j - 1]); if (!q.some(o => o.k === K.schiena) || q.some(o => o.k === K.braccio && o.area > .35 * z.area)) continue;
      const D = new Int32Array(n).fill(-1); let f = [], far = 0; for (let i = 0; i < n; i++) if (B.at[i] === z.id && [i - 1, i + 1, i - w, i + w].some(j => m[j] && kind[j] === K.schiena)) { D[i] = 0; f.push(i); } while (f.length) { const g = []; for (const i of f) for (const j of [i - 1, i + 1, i - w, i + w]) if (B.at[j] === z.id && D[j] < 0) { D[j] = D[i] + 1; far = Math.max(far, D[j]); g.push(j); } f = g; }
      const cut = q.some(o => o.k === K.mano) ? .52 : .7; for (let i = 0; i < n; i++) if (D[i] >= 0 && D[i] < far * cut) kind[i] = K.braccio; } }
    // spalla: attorno al punto in cui il braccio entra nel busto
    tidy(); const J = zones(kind, mask, w, h); for (const z of J.list) { if (z.k !== K.braccio) continue; let x = 0, y = 0, c = 0; const t = []; for (let i = 0; i < n; i++) if (J.at[i] === z.id) { t.push(thick[i]); for (const j of [i - 1, i + 1, i - w, i + w]) if (m[j] && kind[j] === K.schiena) { x += i % w; y += (i / w) | 0; c++; } } if (c) { t.sort((p, q) => p - q); arm.push([x / c, y / c, 1.25 * t[t.length >> 1]]); } }
    for (let i = 0; i < n; i++) if (m[i] && (kind[i] === K.schiena || kind[i] === K.braccio)) for (const [x, y, R] of arm) if (Math.hypot(i % w - x, ((i / w) | 0) - y) < R) kind[i] = K.spalla;
    tidy(); put();
  }
  // una "coscia" staccata e sottile rispetto al busto e' una mano o un avambraccio che spunta dalla manica
  { const { at, list } = zones(kind, mask, w, h), T = new Float64Array(list.length + 1); for (let i = 0; i < n; i++) if (at[i]) T[at[i]] += thick[i] / list[at[i] - 1].area; const b = list.filter(z => z.k === K.schiena).sort((p, q) => q.area - p.area)[0];
    if (b) for (const z of list) if (z.k === K.coscia && !z.near.size && T[z.id] < .3 * T[b.id]) { const v = [K.mano, K.avambraccio, K.piede].map(k => { let s = 0; for (let i = 0; i < n; i++) if (at[i] === z.id) s += Q[k][i]; return [s, k]; }).sort((p, q) => q[0] - p[0]); recolor(at, z.id, v[0][1]); } }
  // braccio alzato davanti alla fronte: pelle che la rete chiama testa ma che viso non e', piu' in alto del viso e attaccata a una mano
  if (face) { let fy = 0, fc = 0; for (let i = 0; i < n; i++) if (mask[i] && kind[i] === K.testa && face[i] > .5) { fy += (i / w) | 0; fc++; }
    if (fc > 40) { const part = kind.map((k, i) => k === K.testa && face[i] <= .5 ? 20 : k), { at, list } = zones(part, mask, w, h); for (const z of list) if (z.k === 20 && z.area > .05 * fc && z.y < fy / fc && [...z.near.keys()].some(j => list[j - 1].k === K.mano || list[j - 1].k === K.avambraccio)) for (let i = 0; i < n; i++) if (at[i] === z.id) kind[i] = K.avambraccio; } }
  const neck = face ? faceNeck(kind, mask, face, w, h, pad, lock, Q) : null; if (neck) return { kind, sure: Math.max(.9, agree / Math.max(all, 1)), neck: neck.width };
  return { kind, neck: 0, sure: all ? odd ? Math.min(.4, agree / all) : agree / all : 0 };
}

/**
 * Con il viso in vista le zone si ricavano dalla forma: viso fino alla mandibola (orecchie comprese), collo finche' il profilo
 * si allarga nelle spalle, con la punta verso la fossetta; ai lati del busto le spalle. Il collo intero da' anche la scala.
 * Ritorna { width } in celle (0 se i fianchi del collo non si vedono) oppure null.
 */
function faceNeck(kind, mask, face, w, h, pad, lock, Q) {
  const n = w * h, isF = Uint8Array.from(face, (v, i) => mask[i] && v > .5 && !(lock && lock[i]) ? 1 : 0), Z = zones(isF, isF, w, h), F = Z.list.sort((a, b) => b.area - a.area)[0]; let all = 0; for (let i = 0; i < n; i++) if (mask[i]) all++; if (!F || F.area < Math.max(60, .02 * all)) return null; let head = 0; for (let i = 0; i < n; i++) if (Z.at[i] === F.id) head += Q[K.testa][i]; if (head < .5 * F.area) return null; // un pugno a volte sembra un viso: devono dirlo tutte e due le reti
  const one = new Uint8Array(n).fill(1), C = zones(one, mask, w, h), me = C.at[Z.at.indexOf(F.id)]; let bx = 0, by = 0, c = 0; for (let i = 0; i < n; i++) if (C.at[i] === me && !isF[i] && kind[i] === K.schiena) { bx += i % w; by += (i / w) | 0; c++; }
  let ax = 0, ay = 1; if (c > .3 * F.area) { ax = bx / c - F.x; ay = by / c - F.y; const k = Math.hypot(ax, ay) || 1; ax /= k; ay /= k; } if (ay < .5) return null; // testa in giu' o di lato: resta il voto della rete
  const T = i => (i % w - F.x) * ax + (((i / w) | 0) - F.y) * ay, U = i => (((i / w) | 0) - F.y) * -ax + (i % w - F.x) * ay, cell = (t, u) => { const x = Math.round(F.x + t * ax + u * ay), y = Math.round(F.y + t * ay - u * ax); return x < 0 || y < 0 || x >= w || y >= h ? -1 : y * w + x; };
  for (let i = 0; i < n; i++) if (isF[i]) kind[i] = K.testa;
  const ts = []; let a = 0, b = 0; for (let i = 0; i < n; i++) if (Z.at[i] === F.id) { ts.push(T(i)); a = Math.min(a, U(i)); b = Math.max(b, U(i)); } ts.sort((p, q) => p - q); const fw = b - a, mid = ts[ts.length >> 1];
  // larghezza riga per riga sotto la mandibola
  let u = 0, min = Infinity, end = -Infinity, start = null, ok = 0, tot = 0; const rows = [], q = i => i >= 0 && mask[i] && C.at[i] === me && !(lock && lock[i]);
  for (let t = Math.round(ts[Math.floor(ts.length * .6)]); t < h * 1.5; t++) { if (!q(cell(t, u))) { if (start === null) continue; break; } let l = u, r = u; while (q(cell(t, l - 1))) l--; while (q(cell(t, r + 1))) r++; let f = 0; for (let k = l; k <= r; k++) if (isF[cell(t, k)]) f++; const W = r - l + 1; if (f > .1 * W) { u = (l + r) / 2; continue; }
    if (start === null) start = t; if (W < min) min = W; if (W > 1.5 * min) break; rows.push([t, W, u = (l + r) / 2]); if (W <= 1.22 * min) end = t; tot++; const L = cell(t, l - 2), Q = cell(t, r + 2); if (L >= 0 && Q >= 0 && !(pad && (pad[L] || pad[Q]))) ok++; }
  if (start === null || min < .3 * fw || min > 1.4 * fw) return null; const open = rows.length && rows.at(-1)[1] <= 1.22 * min, narrow = rows.filter(r => r[0] <= end), cu = narrow.length ? narrow.at(-1)[2] : 0;
  for (let i = 0; i < n; i++) { if (C.at[i] !== me || isF[i] || (lock && lock[i])) continue; const t = T(i), d = U(i) - cu, k = d / (.52 * min);
    if (t < mid) { if (kind[i] === K.schiena || kind[i] === K.collo) kind[i] = K.testa; continue; }
    if (Math.abs(d) < .75 * min && t <= end + (Math.abs(k) < 1 ? .45 * min * Math.sqrt(1 - k * k) : 0)) kind[i] = K.collo; else if (kind[i] === K.testa || kind[i] === K.collo || (kind[i] === K.mano && t < end + 1.5 * min)) kind[i] = K.schiena; }
  // spalle: oltre 1,2 larghezze di collo dal centro, se il braccio non si vede
  if (!open && !kind.some((k, i) => mask[i] && (k === K.braccio || k === K.spalla))) for (let i = 0; i < n; i++) if (C.at[i] === me && kind[i] === K.schiena && Math.abs(U(i) - cu) > 1.2 * min && T(i) < end + 1.6 * min) kind[i] = K.spalla;
  // briciole rimaste fra un confine e l'altro
  { const { at, list } = zones(kind, mask, w, h); for (const z of list) if (z.near.size && z.area < .04 * min * min && [K.testa, K.collo, K.schiena, K.spalla].includes(z.k)) { const to = list[[...z.near].sort((p, r) => r[1] - p[1])[0][0] - 1].k; for (let i = 0; i < n; i++) if (at[i] === z.id) kind[i] = to; } }
  return { width: tot >= .12 * min && ok >= .6 * tot ? rows.map(r => r[1]).sort((p, r) => p - r)[Math.floor(rows.length * .2)] : 0 };
}

/** Senza un viso in vista la rete chiama spesso "testa" una pancia o una schiena: vale come busto se e' largo uguale, collo se e' piu' stretto. */
function headless(kind, mask, thick, face, w, h, Q) {
  const n = w * h, { at, list } = zones(kind, mask, w, h), T = new Float64Array(list.length + 1), F = new Float64Array(list.length + 1); for (let i = 0; i < n; i++) if (at[i]) { T[at[i]] += thick[i] / list[at[i] - 1].area; if (face[i] > .5) F[at[i]]++; }
  if (F.reduce((a, b) => a + b, 0) > 40) return; const to = new Map();
  for (const z of list) { if (z.k !== K.testa) continue; const b = [...z.near.keys()].map(j => list[j - 1]).filter(q => q.k === K.schiena).sort((p, q) => q.area - p.area)[0];
    if (b) { if (T[z.id] > .6 * T[b.id]) to.set(z.id, K.schiena); continue; }
    if (z.near.size) continue; let k = 0, top = 0; for (let c = 1; c < 8; c++) { let v = 0; for (let i = 0; i < n; i++) if (at[i] === z.id) v += Q[c][i]; if (v > top) { top = v; k = c; } } const big = list.filter(q => q.k === K.schiena).sort((p, q) => q.area - p.area)[0]; if (top > z.area * .6 || (big && T[z.id] < .5 * T[big.id])) to.set(z.id, k === K.schiena || top < .1 * z.area ? K.mano : k); } // un pezzo piccolo accanto a un busto senza viso e' una mano o un braccio
  for (let i = 0; i < n; i++) if (to.has(at[i])) kind[i] = to.get(at[i]);
}

/** Busto tagliato: senza collo, testa, spalle o braccia attaccate si vede solo la parte bassa (addome o zona lombare). */
export function lowTrunk(kind, mask, w, h) {
  const { list } = zones(kind, mask, w, h), t = list.filter(z => [K.schiena, K.addome, K.petto].includes(z.k)).sort((a, b) => b.area - a.area)[0]; return !!t && ![...t.near.keys()].some(j => [K.collo, K.testa, K.spalla, K.braccio].includes(list[j - 1].k));
}

/** Il busto e' visto davanti: petto in alto, addome in basso se se ne vede abbastanza. */
export function frontView(kind, mask, w, h) {
  if (lowTrunk(kind, mask, w, h)) return kind.map(k => k === K.schiena ? K.addome : k);
  let a = w, b = 0, c = h, d = 0; for (let i = 0; i < kind.length; i++) if (mask[i] && kind[i] === K.schiena) { const x = i % w, y = (i / w) | 0; a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, y); d = Math.max(d, y); }
  const cut = d - c > (b - a) * .95 ? c + (d - c) * .5 : h; return kind.map((k, i) => k === K.schiena ? ((i / w) | 0) < cut ? K.petto : K.addome : k);
}
export const backView = kind => kind.map(k => k === K.petto || k === K.addome ? K.schiena : k);

/** Assegna un tipo alla pelle aggiunta dopo, partendo dalle celle gia' note piu' vicine. */
export function spread(kind, known, mask, w, h) {
  const o = kind.slice(), n = w * h, seen = Uint8Array.from(mask, (v, i) => v && known[i] ? 1 : 0); let f = []; for (let i = 0; i < n; i++) if (seen[i]) f.push(i);
  while (f.length) { const g = []; for (const i of f) { const x = i % w; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < n && mask[j] && !seen[j]) { seen[j] = 1; o[j] = o[i]; g.push(j); } } f = g; } return o;
}

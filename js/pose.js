// Scheletro (MoveNet, Apache 2.0): dove sono spalle, gomiti, polsi, anche, ginocchia. La rete delle zone vede la pelle ma non sa contare le braccia:
// un avambraccio davanti alla pancia e' pelle liscia come la pancia. Qui i punti sicuri dello scheletro correggono le probabilita' delle zone; dove lo scheletro non e' sicuro non cambia niente.
const SURE = .3, Z = { testa: 0, braccio: 1, avambraccio: 2, mano: 3, schiena: 4, petto: 5, addome: 6, coscia: 7, polpaccio: 8, piede: 9, collo: 10, spalla: 11, fianco: 12 }, BODY = [4, 5, 6, 12];
/** Distanza di (x, y) dal segmento a-b e quota lungo il segmento (0 in a, 1 in b, anche fuori). */
function seg(x, y, a, b) { const X = b[0] - a[0], Y = b[1] - a[1], l = X * X + Y * Y || 1e-6, t = ((x - a[0]) * X + (y - a[1]) * Y) / l, c = Math.min(1, Math.max(0, t)); return [Math.hypot(x - a[0] - c * X, y - a[1] - c * Y), t]; }
const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** pose: 17 punti [x, y, fiducia] in frazioni della foto -> gli stessi in celle, con misure del corpo; null se non c'e' una persona leggibile. */
export function frameOf(pose, w, h, mask) {
  if (!pose) return null; const p = pose.map(([x, y, s]) => [x * w, y * h, s]), ok = (...i) => i.every(k => p[k][2] >= SURE); if (!ok(5, 6)) return null;
  const mid = (a, b) => [(p[a][0] + p[b][0]) / 2, (p[a][1] + p[b][1]) / 2], neck = mid(5, 6), hips = ok(11, 12) ? mid(11, 12) : null, sw = far(p[5], p[6]); let ref = Math.max(hips ? far(neck, hips) : 0, 1.35 * sw);
  const arms = []; for (const [s, e, r] of [[5, 7, 9], [6, 8, 10]]) if (ok(s, e)) { ref = Math.max(ref, 1.55 * far(p[s], p[e])); if (ok(r)) ref = Math.max(ref, 1.75 * far(p[e], p[r])); arms.push({ s: p[s], e: p[e], r: ok(r) ? p[r] : null }); }
  if (ref < 24) return null; const legs = []; for (const [s, e, r] of [[11, 13, 15], [12, 14, 16]]) if (ok(e) && (ok(s) || ok(r))) legs.push({ s: ok(s) ? p[s] : null, e: p[e], r: ok(r) ? p[r] : null });
  // mezza larghezza di un tratto: dall'osso al bordo libero piu' vicino; se il braccio e' tutto davanti al corpo non c'e', e vale la misura tipica
  const on = (x, y) => { const X = Math.round(x), Y = Math.round(y); return X >= 0 && Y >= 0 && X < w && Y < h && mask[Y * w + X]; };
  const wide = (a, b, usual) => { const v = [], l = far(a, b) || 1, X = -(b[1] - a[1]) / l, Y = (b[0] - a[0]) / l, top = 1.9 * usual * ref; for (let t = .3; t <= .9; t += .05) { const x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t; if (!on(x, y)) continue; const [c, d] = [1, -1].map(s => { let d = 1; while (d < top && on(x + s * d * X, y + s * d * Y)) d++; return d; }); v.push(Math.max(c, d) < top ? (c + d) / 2 : Math.min(c, d)); } if (!v.length) return usual * ref; v.sort((x, y) => x - y); const m = v[v.length >> 1]; return m >= top ? usual * ref : Math.max(.55 * usual * ref, m); };
  for (const a of arms) { a.ru = wide(a.s, a.e, .09); a.rf = a.r ? wide(a.e, a.r, .07) : 0; if (a.rf) a.ru = Math.min(a.ru, 1.6 * a.rf); }
  return { p, ok, neck, hips, sw, ref, arms, legs };
}
/** Corregge Q (13 mappe, una per zona nell'ordine della rete). H: rilievo sulla griglia (piu' alto = piu' vicino) o null. Ritorna true se ha usato lo scheletro. */
export function skeleton(Q, F, mask, H, w, h) {
  const n = w * h, { ref } = F, S = Math.sqrt(n), tot = i => { let t = 1e-9; for (let c = 0; c < 13; c++) t += Q[c][i]; return t; };
  // un braccio nascosto dietro il corpo ha lo scheletro ma non si vede: serve una prova che sia davvero li' davanti
  const cell = (x, y) => { const X = Math.round(x), Y = Math.round(y); return X < 0 || Y < 0 || X >= w || Y >= h || !mask[Y * w + X] ? -1 : Y * w + X; };
  const seen = (a, b, r) => { let limb = 0, m = 0, up = 0, k = 0; const l = far(a, b) || 1, nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l; for (let t = .15; t <= .95; t += .05) { const x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, i = cell(x, y); if (i < 0) continue; m++; limb += (Q[1][i] + Q[2][i] + Q[3][i]) / tot(i); if (!H) continue; const u = cell(x + nx * 2 * r, y + ny * 2 * r), v = cell(x - nx * 2 * r, y - ny * 2 * r); if (u < 0 || v < 0) continue; k++; up += H[i] - (H[u] + H[v]) / 2; } return { limb: m ? limb / m : 0, up: k ? up / k * S / r : 0, m, k }; };
  const parts = []; for (const a of F.arms) { const u = seen(a.s, a.e, a.ru), f = a.r ? seen(a.e, a.r, a.rf) : null; let hand = null;
    if (a.r) { const L = Math.max(far(a.e, a.r) * .72, .26 * ref), d = far(a.e, a.r) || 1; let hx = (a.r[0] - a.e[0]) / d, hy = (a.r[1] - a.e[1]) / d, X = 0, Y = 0, W = 0; // verso della mano: quello dell'avambraccio, corretto da dove la rete vede la mano
      for (let y = Math.max(0, a.r[1] - L | 0); y < Math.min(h, a.r[1] + L); y++) for (let x = Math.max(0, a.r[0] - L | 0); x < Math.min(w, a.r[0] + L); x++) { const i = y * w + x; if (!mask[i]) continue; const q = Q[3][i] / tot(i), e = Math.hypot(x - a.r[0], y - a.r[1]); if (q < .4 || e > L || (x - a.r[0]) * hx + (y - a.r[1]) * hy < 0) continue; X += q * (x - a.r[0]); Y += q * (y - a.r[1]); W += q; }
      const e = Math.hypot(X, Y); a.hands = W / (.35 * L * L); if (W > 6 && e > 0) { hx = hx * .4 + X / e * .6; hy = hy * .4 + Y / e * .6; const k = Math.hypot(hx, hy) || 1; hx /= k; hy /= k; } hand = { a: a.r, b: [a.r[0] + hx * L * .85, a.r[1] + hy * L * .85], r: L * .34, L }; }
    const front = q => q && (q.limb > .5 || q.up > .35); a.on = front(u) || front(f) || a.hands > .25; a.fore = f && (front(f) || a.hands > .25); parts.push({ ...a, hand }); }
  const whole = [5, 6, 7, 8, 9, 10].every(k => F.p[k][2] >= SURE), trunk = F.hips ? [F.neck, F.hips, Math.max(F.sw * .5, .24 * ref) * 1.3] : [F.neck, [F.neck[0], F.neck[1] + ref], Math.max(F.sw * .5, .24 * ref) * 1.3];
  const move = (i, to, from, k) => { let s = 0; for (const c of from) { const v = Q[c][i] * k; Q[c][i] -= v; s += v; } if (typeof to === 'number') Q[to][i] += s; else { let t = 1e-9; for (const c of to) t += Q[c][i]; for (const c of to) Q[c][i] += s * (Q[c][i] + 1e-9 / to.length) / t; } };
  for (let i = 0; i < n; i++) { if (!mask[i]) continue; const x = i % w, y = i / w | 0; let near = 9, arm = null, fore = false, hd = 9, ht = 0, ha = null;
    for (const a of parts) { if (!a.on) continue; const [d, t] = seg(x, y, a.s, a.e), u = d / a.ru; let v = 9; if (a.fore) v = seg(x, y, a.e, a.r)[0] / a.rf; const m = Math.min(u, v); if (m < near) { near = m; arm = a; fore = a.fore && seg(x, y, a.e, a.r)[0] < seg(x, y, a.s, a.e)[0]; } if (a.fore && a.hand) { const [e, t] = seg(x, y, a.hand.a, a.hand.b); if (e / a.hand.r < hd) { hd = e / a.hand.r; ht = t; ha = a; } } }
    const T = seg(x, y, trunk[0], trunk[1]), inT = T[0] < trunk[2] && T[1] > .02;
    // lontano da ogni braccio, dentro il busto: non puo' essere braccio, ne' gamba
    if (whole && inT && near > 1.5 && hd > 1.5) { const k = Math.min(1, (near - 1.5) / .5); move(i, [...BODY, 11], [1, 2, 3], .95 * k); }
    // sull'osso: e' braccio, o avambraccio
    if (arm && near < 1.35 && !(hd < 1 && ht > .05)) { const k = near < .75 ? .97 : .97 * (1.35 - near) / .6; const T0 = tot(i), up = seg(x, y, arm.s, arm.e)[1], along = fore ? seg(x, y, arm.e, arm.r)[1] : 0, wrist = along > .6 && (Q[3][i] > .35 * T0 || Q[3][i] >= Math.max(Q[1][i], Q[2][i])) || along > 1.1; if (!wrist && (fore || up > .3)) move(i, fore ? 2 : 1, [4, 5, 6, 12, 7, 8, 9, ...(fore ? [3, 11] : [])], k); }
    // braccio o avambraccio: il confine e' il gomito
    if (arm && arm.fore && near < 2.2) { const a = seg(x, y, arm.s, arm.e)[0], b = seg(x, y, arm.e, arm.r)[0], k = Math.min(1, Math.abs(a - b) / (.25 * arm.ru)) * .95; move(i, b < a ? 2 : 1, [b < a ? 1 : 2], k); }
    if (hd < 1.3 && ht > .05 && (Q[3][i] > .4 * tot(i) || seg(x, y, ha.e, ha.r)[1] > .85)) { const k = hd < .8 ? .95 : .95 * (1.3 - hd) / .5; move(i, 3, [1, 2, 4, 5, 6, 12, 7, 8, 9], k); }
  }
  neckOf(Q, F, mask, w, h, tot); return parts;
}
/** Collo: fra il mento e la base delle spalle. Solo di fronte, dove il viso da' la misura della testa. */
function neckOf(Q, F, mask, w, h, tot) {
  const { p, ok, neck, sw } = F; if (!ok(0, 1, 2)) return; const e = [(p[1][0] + p[2][0]) / 2, (p[1][1] + p[2][1]) / 2], gap = far(p[1], p[2]), up = far(e, neck); if (gap < .16 * up || up < 10 || sw < 2.2 * gap) return; // di profilo gli occhi si toccano
  const ex = (p[1][0] - p[2][0]) / gap, ey = (p[1][1] - p[2][1]) / gap, nx = p[0][0] - e[0], ny = p[0][1] - e[1]; let X = -ey, Y = ex; if (X * nx + Y * ny < 0) { X = -X; Y = -Y; } // X, Y: verso il mento, a squadra con gli occhi
  if (Math.abs(nx * ex + ny * ey) > .3 * gap || ((neck[0] - e[0]) * X + (neck[1] - e[1]) * Y) / up < .88) return; // testa girata o piegata: decide la rete da sola
  const chin = Math.max(1.75 * gap, 2.6 * (nx * X + ny * Y)), base = chin + .62 * (up - chin), half = 1.2 * Math.max(gap, chin / 1.75); if (base - chin < 3) return;
  const soft = v => Math.min(1, Math.max(0, .5 + v / 3)); for (let i = 0; i < Q[0].length; i++) { if (!mask[i]) continue; const x = i % w - e[0], y = (i / w | 0) - e[1], d = x * X + y * Y, o = Math.abs(x * Y - y * X); if (o > half * 1.15 || d < 0 || d > base + 3 || Q[1][i] + Q[2][i] + Q[3][i] > .5 * tot(i)) continue; const jaw = chin - .55 * gap * (o / half) ** 2, k = Math.min(soft(d - jaw), soft(base - .45 * gap * (o / half) ** 2 - d)) * .92; for (const c of [0, 4, 5, 11]) { const v = Q[c][i] * k; Q[c][i] -= v; Q[10][i] += v; } if (d < jaw - 2 && o < half) { const v = Q[10][i] * .9; Q[10][i] -= v; Q[0][i] += v; } }
}

// Vista 3D: dal volume stimato a un corpo chiuso, e la telecamera con inerzia, viste pronte e giro automatico.
import * as G from './geometry.js';
import { fill } from './ink.js';

/**
 * Superficie da disegnare. ph: { gm, parts, vol, pad, D }, w x h celle. Ritorna { H, back, side, on }.
 * Dietro la foto non si vede nulla: il corpo si chiude per simmetria attorno al suo profilo, cosi' di lato resta un volume e non un foglio.
 */
export function body(ph, w, h) {
  const n = w * h, { gm, parts, vol, pad, D, thick } = ph, m = Float32Array.from(gm), N = r => [G.blur(vol, w, h, r, 3), G.blur(m, w, h, r, 3)], [a, wa] = N(1), [b, wb] = N(3);
  const inn = G.blur(m.map((v, i) => v || (pad && pad[i]) ? 1 : 0), w, h, 3, 3);
  // sul profilo la superficie e' ripidissima e le celle farebbero i denti: li' vale la media larga
  const H = a.map((v, i) => { const c = wa[i] > 1e-3 ? v / wa[i] : 0, d = wb[i] > 1e-4 ? b[i] / wb[i] : 0, t = Math.min(1, Math.max(0, (inn[i] - .55) / .4)); return wa[i] > .4 ? d + (c - d) * t * t * (3 - 2 * t) : d; }), on = Int32Array.from(parts), back = new Float32Array(n), side = new Float32Array(n * 4);
  for (let t = 0; t < 2; t++) { const o = on.slice(); for (let i = 0; i < n; i++) if (!o[i]) { const x = i % w; on[i] = (x && o[i - 1]) || (x < w - 1 && o[i + 1]) || (i >= w && o[i - w]) || (i < n - w && o[i + w]) || 0; } } // un giro di celle in piu': il contorno lo ritaglia la maschera, liscio
  // quota del profilo: li' l'altezza cresce come la radice della distanza, quindi da due punti (a 1 e a 4 celle) si risale a quella del bordo
  const rim = (i, l) => { const x = i % w, y = (i / w) | 0, gx = inn[y * w + Math.min(w - 1, x + 2)] - inn[y * w + Math.max(0, x - 2)], gy = inn[Math.min(h - 1, y + 2) * w + x] - inn[Math.max(0, y - 2) * w + x], q = Math.hypot(gx, gy) || 1, X = Math.round(x + gx / q * 3), Y = Math.round(y + gy / q * 3), j = Y * w + X; return X >= 0 && Y >= 0 && X < w && Y < h && parts[j] === l ? vol[i] - Math.max(0, vol[j] - vol[i]) : vol[i]; };
  const area = new Map(); for (const l of parts) if (l) area.set(l, (area.get(l) || 0) + 1);
  for (const [l, c] of area) {
    let low = 1e9, high = -1e9; const k = new Float32Array(n); let s = 0;
    for (let i = 0; i < n; i++) if (parts[i] === l) { if (H[i] < low) low = H[i]; if (H[i] > high) high = H[i]; const x = i % w, y = (i / w) | 0; if (!x || !y || x === w - 1 || y === h - 1) continue; // il lato della foto taglia il corpo: non e' profilo
      for (const j of [i - 1, i + 1, i - w, i + w]) if (parts[j] !== l && !(pad && pad[j]) && !(parts[j] && D && D[j] > D[i])) { k[i] = 1; s++; break; } }
    const E = c > 40 && s > 12 ? fill(H.map((v, i) => k[i] ? rim(i, l) : 0), k, w, h) : null, flat = low - .12 * Math.sqrt(c); for (let i = 0; i < n; i++) if (on[i] === l) { const e = E ? E[i] : flat; back[i] = Math.min(H[i], e - .9 * (H[i] - e)); }
  }
  const gap = i => .01 + .29 * Math.min(1, Math.max(0, (inn[i] - .6) / .2)); // distacco minimo fra i due lati, quasi nullo sul contorno
  // il retro e' un'ipotesi: liscio, e rientra tondo verso il profilo invece di cadere in una cella
  { const o = Float32Array.from(on, v => v ? 1 : 0), b = G.blur(back.map((v, i) => v * o[i]), w, h, 3, 2), q = G.blur(o, w, h, 3, 2); for (let i = 0; i < n; i++) if (on[i]) { const t = Math.min(1, Math.max(0, (inn[i] - .6) / .38)), k = t * (2 - t); // sul contorno i due lati si toccano, e la salita e' dolce: altrimenti si apre uno strappo a denti
      back[i] = H[i] - gap(i) - Math.max(0, H[i] - b[i] / q[i]) * k; } }
  // un braccio e' tondo: dietro non puo' essere piu' profondo di quanto e' largo
  if (thick) { const o = Float32Array.from(on, v => v ? 1 : 0), t = G.blur(thick, w, h, 2, 2), q = G.blur(o, w, h, 2, 2); for (let i = 0; i < n; i++) if (on[i]) back[i] = Math.min(H[i] - gap(i), Math.max(back[i], H[i] - 2 * t[i] / Math.max(.2, q[i]))); }
  // normali lisce; vicino al profilo la foto e' gia' sfondo: il colore si prende un paio di celle piu' dentro
  const S = G.blur(H.map((v, i) => v * (on[i] ? 1 : 0)), w, h, 1, 2), W = G.blur(Float32Array.from(on, v => v ? 1 : 0), w, h, 1, 2), Z = i => W[i] > 1e-3 ? S[i] / W[i] : 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (!on[i]) continue; const l = x && on[i - 1] ? i - 1 : i, r = x < w - 1 && on[i + 1] ? i + 1 : i, u = y && on[i - w] ? i - w : i, d = y < h - 1 && on[i + w] ? i + w : i, dx = r > l ? (Z(r) - Z(l)) / (r - l) : 0, dy = d > u ? (Z(d) - Z(u)) / ((d - u) / w) : 0, q = Math.hypot(dx, dy, 1); side[i * 4] = -dx / q; side[i * 4 + 1] = dy / q;
    if (inn[i] < .8) { const gx = inn[Math.min(w - 1, x + 1) + y * w] - inn[Math.max(0, x - 1) + y * w], gy = inn[Math.min(h - 1, y + 1) * w + x] - inn[Math.max(0, y - 1) * w + x], g = Math.hypot(gx, gy); if (g > 1e-4) { const t = Math.min(3.2, (.8 - inn[i]) * 2 / g); side[i * 4 + 2] = gx / g * t; side[i * 4 + 3] = gy / g * t; } } }
  return { H, back, side, on };
}

/** Colore del retro, che nella foto non c'e': la pelle vera li' davanti, molto sfumata, senza tatuaggi e senza ombre forti. ph: { px, w, h, gm, net }. Ritorna RGBA per cella. */
export function rear(ph, w, h) {
  const n = w * h, { px, gm, net } = ph, ink = net && net.ink ? G.bilinear(Float32Array.from(net.ink.d), net.ink.w, net.ink.h, w, h) : null, deep = G.blur(gm, w, h, 2, 2), C = [0, 1, 2].map(() => new Float32Array(n)), W = new Float32Array(n), all = [0, 0, 0], out = new Uint8Array(n * 4); let t = 0;
  for (let i = 0; i < n; i++) { if (deep[i] < .97 || (ink && ink[i] > 76)) continue; const x = Math.min(ph.w - 1, ((i % w) + .5) * ph.w / w | 0), y = Math.min(ph.h - 1, ((i / w | 0) + .5) * ph.h / h | 0), k = (y * ph.w + x) * 4; W[i] = 1; t++; for (let c = 0; c < 3; c++) { C[c][i] = px[k + c]; all[c] += px[k + c]; } }
  if (!t) return out.fill(150); const mean = all.map(v => v / t), lum = (r, g, b) => .3 * r + .59 * g + .11 * b, L = lum(...mean), r = Math.max(2, Math.round(Math.max(w, h) / 16)), S = C.map(m => G.blur(m, w, h, r, 3)), q = G.blur(W, w, h, r, 3);
  for (let i = 0; i < n; i++) { const e = q[i] + .02, v = S.map((m, c) => (m[i] + .02 * mean[c]) / e), k = .35 + .65 * L / Math.max(20, lum(...v)); for (let c = 0; c < 3; c++) out[i * 4 + c] = Math.min(255, v[c] * k); out[i * 4 + 3] = 255; } return out;
}

const REST = { rx: -.1, ry: .42, z: 1, x: 0, y: 0 }, MAXY = 1.45, MAXX = 1.05;
export const VIEWS = { fronte: { rx: 0, ry: 0 }, sinistra: { rx: -.06, ry: 1.12 }, destra: { rx: -.06, ry: -1.12 }, alto: { rx: .85, ry: 0 } };
const ease = t => t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2, clamp = (v, m) => Math.min(m, Math.max(-m, v));
/** Telecamera. draw: chiede un ridisegno. still: niente animazioni (preferenza del sistema). */
export function camera(draw, still = () => false) {
  const c = { rx: 0, ry: 0, z: 1, x: 0, y: 0, pop: 0 }; let go = null, vx = 0, vy = 0, last = 0, spin = 0, t0 = 0, hist = [];
  const lim = () => { c.rx = clamp(c.rx, MAXX); c.ry = clamp(c.ry, MAXY); c.z = Math.min(5, Math.max(.4, c.z)); c.x = clamp(c.x, 1.6); c.y = clamp(c.y, 1.6); };
  const to = (goal, ms = 520, done) => { vx = vy = 0; if (still() || !ms) { Object.assign(c, goal); go = null; lim(); draw(); done?.(); return; } go = { from: { ...c }, goal, ms, t: 0, done }; last = 0; draw(); };
  return {
    c, get spinning() { return !!spin; }, /** true mentre si sta tornando alla foto */ get leaving() { return !!(go && go.done); }, get busy() { return !!(go || spin || vx || vy); },
    enter(from) { spin = 0; Object.assign(c, { rx: 0, ry: 0, z: 1, x: 0, y: 0, pop: 0 }, from); to({ ...REST, pop: 1 }, 760); },
    leave(into, done) { spin = 0; to({ rx: 0, ry: 0, z: 1, x: 0, y: 0, pop: 0, ...into }, 340, done); },
    view(n) { spin = 0; to({ ...(VIEWS[n] || REST), x: 0, y: 0, z: 1, pop: 1 }); },
    /** Prende il controllo. Se si stava uscendo dalla vista 3D, l'uscita si conclude subito invece di annullarsi. */
    grab() { if (go && go.done) { const { goal, done } = go; go = null; Object.assign(c, goal); vx = vy = spin = 0; return done(); } go = null; vx = vy = 0; spin = 0; hist = []; c.pop = 1; },
    turn(dx, dy, now = performance.now()) { c.ry += dx; c.rx += dy; hist.push([now, dx, dy]); lim(); draw(); },
    /** Rilascio: l'inerzia nasce dalla velocita' degli ultimi 90 ms, non dal numero di eventi, e resta un accompagnamento. */
    drop(now = performance.now()) { const l = hist.filter(q => now - q[0] < 90); hist = []; vx = vy = 0; if (l.length > 1 && !still()) { const t = Math.max(32, now - l[0][0]) / 16; let x = 0, y = 0; for (const q of l) { x += q[1]; y += q[2]; } x /= t; y /= t; const m = Math.hypot(x, y), k = m > .045 ? .045 / m : 1; if (m > .003) { vx = x * k; vy = y * k; } } last = 0; draw(); },
    pan(x, y) { c.x += x; c.y += y; lim(); draw(); },
    zoom(k, nx = 0, ny = 0) { const z = c.z; c.z = Math.min(5, Math.max(.4, z * k)); const r = c.z / z; c.x = nx + (c.x - nx) * r; c.y = ny + (c.y - ny) * r; lim(); draw(); }, // il punto sotto le dita resta fermo
    auto(on) { spin = on ? 1 : 0; go = null; vx = vy = 0; t0 = 0; last = 0; c.pop = 1; draw(); },
    /** Posizione del giro automatico: u da 0 a 1 e' un'oscillazione completa. */
    sway(u) { c.ry = .95 * Math.sin(u * 2 * Math.PI); c.rx = -.12 + .1 * Math.sin(u * 4 * Math.PI); },
    /** Avanza all'istante now (ms). Ritorna true se serve un altro fotogramma. */
    step(now) {
      const dt = last ? Math.min(120, now - last) : 16; last = now;
      if (go) { go.t += dt; const k = ease(Math.min(1, go.t / go.ms)); for (const n in go.goal) c[n] = go.from[n] + (go.goal[n] - go.from[n]) * k; if (go.t >= go.ms) { const d = go.done; go = null; d?.(); } return true; }
      if (spin) { if (!t0) t0 = now - Math.asin(clamp(c.ry / .95, 1)) / (2 * Math.PI) * 9000; this.sway((now - t0) / 9000); return true; }
      if (vx || vy) { const f = Math.exp(-dt / 220); c.ry += vx * dt / 16; c.rx += vy * dt / 16; vx *= f; vy *= f; const a = c.ry, b = c.rx; lim(); if (a !== c.ry) vx = 0; if (b !== c.rx) vy = 0; if (Math.hypot(vx, vy) < .0004) vx = vy = 0; return !!(vx || vy); }
      return false;
    },
  };
}

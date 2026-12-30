// Analisi della foto, senza interfaccia: maschera della pelle -> celle, parti del corpo, scala, volume.
// La usano l'app e il banco di prova (tools/bench), cosi' si misura proprio il codice che gira nell'app.
import * as G from './geometry.js';
import * as B from './body.js';
import { snap } from './rim.js';

// larghezza tipica in cm e rotondita' rispetto a un cilindro: servono solo se la rete non e' disponibile
export const PARTS = { avambraccio: ['Avambraccio', 8.5, 1], braccio: ['Braccio', 11, 1], spalla: ['Spalla', 15, .9], mano: ['Mano', 8.5, .45], schiena: ['Schiena', 40, .4], petto: ['Petto', 34, .5], addome: ['Addome', 30, .65], fianco: ['Fianco e costole', 24, .75], coscia: ['Coscia', 18, 1], polpaccio: ['Polpaccio', 12, 1], piede: ['Piede', 9.5, .7], collo: ['Collo', 11.5, 1], testa: ['Viso e testa', 15, .8] };

/** Pelle dalle uscite della rete, agganciata ai bordi della foto; null se non ne ha vista. */
export function skinOf(ph, o) { const { lab, even, w, h } = ph, ai = B.skinMaps(B.solidInk(o, lab, w, h), w, h), m = G.fuse(lab, even, w, h, ai); return m && snap(m, ai, lab, w, h); }

/** Dalla maschera alla griglia: pelle, pezzi separati, spessore, corpo coperto dai vestiti, volume dal contorno. ph.net: uscite della rete o niente. */
export function cells(ph, w, h) {
  const p = ph.pre; ph.pre = null; if (p && p.mask === ph.mask && p.net === ph.net && p.D === ph.D) return Object.assign(ph, p.cells); // gia' pronte dal worker
  ph.gm = G.resample(ph.mask, ph.w, ph.h, w, h).map(v => v > .5 ? 1 : 0); ph.parts = ph.D ? G.splitParts(ph.gm, ph.D, w, h) : Int32Array.from(ph.gm);
  if (ph.net && ph.D) { const f = B.headMap(ph.net, w, h), c = new Map(); ph.parts.forEach((l, i) => { if (!l) return; const v = c.get(l) || [0, 0]; v[0]++; if (f[i] > .5) v[1]++; c.set(l, v); }); // le orecchie restano attaccate al viso
    const L = [...c].filter(([, v]) => v[1] > .5 * v[0] || v[1] > 60).sort((a, b) => b[1][1] - a[1][1]); if (L.length > 1) { const join = new Set(L.slice(1).filter(([, v]) => v[1] > .5 * v[0]).map(([l]) => l)); ph.parts = ph.parts.map(l => join.has(l) ? L[0][0] : l); } }
  ph.thick = G.thickness(ph.gm, w, h); ph.r = Math.max(4, ph.thick.reduce((a, b) => Math.max(a, b), 0)); ph.pad = ph.D ? G.covered(ph.gm, ph.D, w, h, ph.r) : new Uint8Array(w * h);
  ph.base = G.inflate(ph.gm, w, h, ph.D ? ph.parts : null, ph.D, ph.pad); ph.net3d = ph.net ? B.volumeOf(ph.net, ph.gm, ph.parts, w, h) : null; return ph;
}
/** La parte che occupa piu' pelle. */
export function mainPart(ph, w, h) { const n = new Float64Array(G.KINDS.length); G.noSide(ph.kind, ph.gm, w, h).forEach((k, i) => { if (ph.gm[i]) n[k]++; }); let b = 0; n.forEach((v, k) => { if (v > n[b]) b = k; }); return n[b] ? G.KINDS[b] : null; }
/** Celle per centimetro. q: { part, cm }; cm = centimetri per pixel misurati dall'utente, W = larghezza della foto. Senza rete vale la larghezza tipica della zona. */
export function scaleOf(ph, w, h, q, W) {
  if (q.cm) return q.cm * w / W; const me = G.KINDS.indexOf(q.part), kind = q.part === 'fianco' ? ph.kind : G.noSide(ph.kind, ph.gm, w, h), on = ph.gm.map((v, i) => v && kind[i] === me ? 1 : 0);
  if (ph.net) return B.netScale(ph.net, on.some(v => v) ? on : ph.gm, w, h) || 1; let r = 0; for (let i = 0; i < on.length; i++) if (on[i] && ph.thick[i] > r) r = ph.thick[i]; return Math.max(4, r || ph.r) * 2 / PARTS[q.part][1];
}
/** Altezza della pelle (ph.vol, in celle). q: cursori { depth, rel }, 1 = come stimato. */
export function solid(ph, w, h, q, perCm) {
  const n = w * h, bend = q.depth, H = new Float32Array(n);
  if (ph.net3d) for (let i = 0; i < n; i++) H[i] = ph.net3d[i] * bend;
  else { // solo contorno: ogni zona ha la sua rotondita', sfumata ai confini
    const m = Float32Array.from(ph.gm), b = Math.max(1, Math.round(perCm * 1.5)), den = G.blur(m, w, h, b, 2), t = G.KINDS.map(k => Math.min(1.5, bend * PARTS[k][2])), a = G.blur(m.map((v, i) => v ? t[ph.kind[i]] : 0), w, h, b, 2);
    for (let i = 0; i < n; i++) H[i] = ph.base[i] * a[i] / Math.max(den[i], 1e-3); }
  const more = ph.net3d ? q.rel - 1 : q.rel; if (more) { ph.rel ||= G.relief(G.resample(ph.lab.L, ph.w, ph.h, w, h), ph.gm, w, h, ph.r); for (let i = 0; i < n; i++) H[i] += ph.rel[i] * more; }
  const low = []; for (let i = 0; i < n; i++) if (ph.gm[i]) { const l = ph.parts[i]; if (low[l] === undefined || H[i] < low[l]) low[l] = H[i]; }
  ph.vol = H.map((v, i) => ph.gm[i] ? (ph.net3d ? v - low[ph.parts[i]] : Math.max(0, v)) + .01 : 0); return ph.vol;
}
/** Analisi completa senza interfaccia (banco di prova). ph: { w, h, lab, even, W }; o: uscite della rete. */
export function scan(ph, o, gw, gh) {
  const m = skinOf(ph, o); ph.mask = m || G.segment(ph.lab, ph.w, ph.h, ...G.autoSeed(ph.lab, ph.w, ph.h)); ph.net = B.pack(o); ph.D = G.bilinear(o.dep.d, o.dep.w, o.dep.h, gw, gh); cells(ph, gw, gh); ph.net.edge = B.creases(ph.lab, ph.w, ph.h, ph.gm, gw, gh); Object.assign(ph, B.kindsOf(ph.net, ph.gm, gw, gh));
  const part = mainPart(ph, gw, gh) || 'avambraccio', q = { part, depth: 1, rel: 1 }, perCm = scaleOf(ph, gw, gh, q, ph.W); solid(ph, gw, gh, q, perCm); return { ai: !!m, part, perCm };
}

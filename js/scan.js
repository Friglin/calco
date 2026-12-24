// Analisi della foto, senza interfaccia: maschera della pelle -> celle, parti del corpo, scala, volume.
// La usano l'app e il banco di prova (tools/bench), cosi' si misura proprio il codice che gira nell'app.
import * as G from './geometry.js';
import * as B from './body.js';

// larghezza tipica in cm, rotondita' rispetto a un cilindro, peso della profondita' AI.
// Su arti distesi il contorno e' gia' piu' preciso dell'AI (misurato: circa 1% contro 2%); sul tronco no.
export const PARTS = { avambraccio: ['Avambraccio', 8.5, 1, .2], braccio: ['Braccio', 11, 1, .2], spalla: ['Spalla', 15, .9, .6], mano: ['Mano', 8.5, .45, .6], schiena: ['Schiena', 40, .4, .8], petto: ['Petto', 34, .5, .8], addome: ['Addome', 30, .65, .8], fianco: ['Fianco e costole', 24, .75, .7], coscia: ['Coscia', 18, 1, .2], polpaccio: ['Polpaccio', 12, 1, .2], piede: ['Piede', 9.5, .7, .6], collo: ['Collo', 11.5, 1, .7, 1], testa: ['Viso e testa', 15, .8, .85, 1.5] }; // nome, larghezza in cm, rotondita', peso dell'AI, rilievo massimo in cm

/** Dalla maschera e dalla profondita' AI alla griglia: pelle, pezzi separati, spessore, corpo coperto, volume dal contorno. */
export function cells(ph, w, h, ai) {
  ph.gm = G.resample(ph.mask, ph.w, ph.h, w, h).map(v => v > .5 ? 1 : 0); ph.fg = ph.face ? G.resample(ph.face, ph.w, ph.h, w, h) : null;
  ph.split = !!ph.D && ai > 0; ph.parts = ph.split ? G.splitParts(ph.gm, ph.D, w, h) : Int32Array.from(ph.gm);
  if (ph.fg && ph.split) { const f = ph.fg, c = new Map(); ph.parts.forEach((l, i) => { if (!l) return; const v = c.get(l) || [0, 0]; v[0]++; if (f[i] > .5) v[1]++; c.set(l, v); }); // le orecchie restano attaccate al viso
    const L = [...c].filter(([, v]) => v[1] > .5 * v[0] || v[1] > 60).sort((a, b) => b[1][1] - a[1][1]); if (L.length > 1) { const join = new Set(L.slice(1).filter(([, v]) => v[1] > .5 * v[0]).map(([l]) => l)); ph.parts = ph.parts.map(l => join.has(l) ? L[0][0] : l); } }
  ph.thick = G.thickness(ph.gm, w, h); ph.r = Math.max(4, ph.thick.reduce((a, b) => Math.max(a, b), 0)); ph.pad = ph.D ? G.covered(ph.gm, ph.D, w, h, ph.r) : new Uint8Array(w * h);
  ph.base = G.inflate(ph.gm, w, h, ph.split ? ph.parts : null, ph.D, ph.pad); return ph;
}
/** Voto della rete e forma -> tipo di parte per cella. */
export function kinds(ph, w, h) {
  const f = ph.fg, r = G.bodyParts(ph.P, ph.gm, ph.thick, w, h, f, ph.split ? ph.parts : null, ph.pad), front = !!f && f.reduce((a, v, i) => a + (v > .5 && ph.gm[i] ? 1 : 0), 0) > 40 || G.lowTrunk(r.kind, ph.gm, w, h);
  return { sure: r.sure, neck: r.neck, front, kind: front ? G.frontView(r.kind, ph.gm, w, h) : r.kind };
}
/** Un collo visto per intero e' un metro migliore di un busto o di un viso tagliati dalla foto. */
export const byNeck = (ph, q) => ph.neck > 0 && /petto|schiena|spalla|collo|testa/.test(q.part);
const biggest = (ph, me) => { let r = 0; for (let i = 0; i < ph.gm.length; i++) if (ph.gm[i] && ph.kind[i] === me && ph.thick[i] > r) r = ph.thick[i]; return r || ph.r; };
/** Larghezza in celle della zona principale. Se un vestito la copre in parte il cerchio inscritto la sottostima: si misura da profilo a profilo. */
function bodyCells(ph, w, h, me) { const d = Math.max(4, biggest(ph, me)) * 2; return ph.pad.some(v => v) ? Math.min(1.7 * d, Math.max(d, G.bodyWidth(ph.gm, ph.kind.map((k, i) => ph.gm[i] && k === me ? 1 : 0), ph.pad, w, h))) : d; }
/** Celle per centimetro. q: { part, cm, ... }; cm = centimetri per pixel misurati dall'utente, W = larghezza della foto. */
export function scaleOf(ph, w, h, q, W) {
  return q.cm ? q.cm * w / W : byNeck(ph, q) ? ph.neck / PARTS.collo[1] : bodyCells(ph, w, h, G.KINDS.indexOf(q.part)) / (q.part === 'schiena' && G.lowTrunk(ph.kind, ph.gm, w, h) ? PARTS.addome[1] : PARTS[q.part][1]);
}
/** Volume della pelle (ph.vol, in celle). q: cursori { part, depth, rel, ai }. */
export function solid(ph, w, h, q, perCm) {
  const P = PARTS[q.part], me = G.KINDS.indexOf(q.part); ph.rel ||= G.relief(G.resample(ph.lab.L, ph.w, ph.h, w, h), ph.gm, w, h, ph.r);
  // ogni zona ha la sua rotondita' e il suo peso dell'AI, sfumati ai confini; i cursori valgono per la zona piu' grande e le altre seguono
  const m = Float32Array.from(ph.gm), b = Math.max(1, Math.round(perCm * 1.5)), den = G.blur(m, w, h, b, 2), field = f => { const t = G.KINDS.map(k => f(PARTS[k])), a = G.blur(m.map((v, i) => v ? t[ph.kind[i]] : 0), w, h, b, 2); return a.map((v, i) => v / Math.max(den[i], 1e-3)); };
  // dove i vestiti nascondono i fianchi il volume dal contorno non sa fermarsi: l'altezza resta quella di un corpo largo cosi'
  let peak = 0; for (let i = 0; i < w * h; i++) if (ph.gm[i] && ph.kind[i] === me && ph.base[i] > peak) peak = ph.base[i]; const tame = ph.pad.some(v => v) && peak ? Math.min(1, bodyCells(ph, w, h, me) / 2 / peak) : 1;
  const bend = field(p => Math.min(1.5, q.depth * p[2] / P[2]) * (p === P ? tame : 1)), amount = field(p => Math.min(1, q.ai * p[3] / P[3]));
  const round = ph.base.map((v, i) => v * bend[i]), f = ph.split ? G.shapeFromDepth(round, ph.D, ph.parts, w, h, amount, ph.r, ph.pad, G.depthScale(ph.gm, ph.pad, ph.D, bend, ph.parts, w, h)) : { H: round, offset: new Float32Array(ph.parts.reduce((a, b) => Math.max(a, b), 0) + 1), parts: [] }, rel = q.rel * (1 - .5 * (ph.split ? q.ai : 0));
  ph.fit = f.parts; ph.vol = G.softenDetail(f.H.map((v, i) => ph.gm[i] ? Math.max(.01, v + ph.rel[i] * rel) : 0), ph.gm, w, h, perCm, field(p => Math.max(.02, (p[4] || .3) * q.rel)), ph.pad).map((v, i) => ph.gm[i] ? Math.max(.01, v) : 0);
  return { round, offset: f.offset };
}

/** Analisi completa con il modulo del corpo. ph: { w, h, lab, even }; o: uscite della rete. Riempie ph e ritorna { ai, part, perCm }. */
export function scan(ph, o, gw, gh) {
  const { w, h } = ph, m = G.fuse(ph.lab, ph.even, w, h, B.skinMaps(o, w, h)); ph.mask = m || G.segment(ph.lab, w, h, ...G.autoSeed(ph.lab, w, h));
  ph.gm = G.resample(ph.mask, w, h, gw, gh).map(v => v > .5 ? 1 : 0); ph.D = G.bilinear(o.dep.d, o.dep.w, o.dep.h, gw, gh); ph.parts = G.splitParts(ph.gm, ph.D, gw, gh);
  Object.assign(ph, B.kindsOf(o, ph.gm, gw, gh)); const by = new Map(); ph.kind.forEach((k, i) => { if (ph.gm[i]) by.set(k, (by.get(k) || 0) + 1); }); const main = [...by].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 2;
  const perCm = B.netScale(o, ph.gm.map((v, i) => v && ph.kind[i] === main ? 1 : 0), gw, gh), v = B.volumeOf(o, ph.gm, ph.parts, gw, gh); ph.vol = v.H; return { ai: !!m, part: G.KINDS[main], perCm };
}

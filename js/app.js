import * as G from './geometry.js';
import { Renderer } from './render.js';
import { aiSkinFine } from './skin-ai.js';
import { aiDepth } from './depth-ai.js';
import { aiParts } from './parts-ai.js';
import { SAMPLES, clean, canvas } from './designs.js';
import { initInfo } from './info.js';
import { initProjects } from './projects.js';

const $ = id => document.getElementById(id), view = $('view'), stage = $('stage');
const GRID = 384, SEG = 1024, WORK = 1800;
const nf = (v, d = 1) => v.toLocaleString('it-IT', { minimumFractionDigits: d, maximumFractionDigits: d });
// larghezza tipica in cm, rotondita' rispetto a un cilindro, peso della profondita' AI.
// Su arti distesi il contorno e' gia' piu' preciso dell'AI (misurato: circa 1% contro 2%); sul tronco no.
const PARTS = { avambraccio: ['Avambraccio', 8.5, 1, .2], braccio: ['Braccio', 11, 1, .2], spalla: ['Spalla', 15, .9, .6], mano: ['Mano', 8.5, .45, .6], schiena: ['Schiena', 40, .4, .8], petto: ['Petto', 34, .5, .8], addome: ['Addome', 30, .65, .8], fianco: ['Fianco e costole', 24, .75, .7], coscia: ['Coscia', 18, 1, .2], polpaccio: ['Polpaccio', 12, 1, .2], piede: ['Piede', 9.5, .7, .6], collo: ['Collo', 11.5, 1, .7, 1], testa: ['Viso e testa', 15, .8, .85, 1.5] }; // nome, larghezza in cm, rotondita', peso dell'AI, rilievo massimo in cm
const HUE = { schiena: '#3d8bff', petto: '#3d8bff', addome: '#7a5cff', fianco: '#00a7c4', spalla: '#ff7a3d', braccio: '#ffc02e', avambraccio: '#8fd14f', mano: '#19b37d', collo: '#f05fa8', testa: '#b9a3ff', coscia: '#ffc02e', polpaccio: '#8fd14f', piede: '#19b37d' };
const partAt = (x, y) => G.KINDS[ph.kind[Math.min(g.grid[1] - 1, Math.floor(y * g.grid[1])) * g.grid[0] + Math.min(g.grid[0] - 1, Math.floor(x * g.grid[0]))]];
const SHAPES = [.55, 1, 1.4];
const AGES = [['Fresco', { fresh: 1, age: 0, spread: .008 }], ['Guarito', { fresh: 0, age: 0, spread: .022 }], ['5 anni', { fresh: 0, age: .45, spread: .034 }], ['15 anni', { fresh: 0, age: 1, spread: .052 }]];

let R; const S = { layers: [], sel: -1, age: 1, part: 'avambraccio', depth: 1, rel: 1, ai: .2, cm: null, tool: '', add: true, bs: 36, wt: 40, lock: true, view: { x: 0, y: 0, s: 1 }, v3: false, rx: -.12, ry: .5, z3: 1, grid: false, before: false };
const g = { grid: [1, 1], perCm: 1, skin: [.4, .25, .18] };
let ph = null, nid = 1; const arts = new Map(); // disegni caricati: id -> {src, cut, canvas, tex}
const sel = () => S.layers[S.sel];
let hintT; const hint = (t, keep) => { clearTimeout(hintT); const e = $('hint'); e.replaceChildren(); if (t) { const s = document.createElement('span'); s.textContent = t; e.append(s); if (!keep) hintT = setTimeout(() => e.replaceChildren(), 5000); } };

/* ---------- foto e scansione ---------- */
async function loadImage(src) { const im = new Image(); im.src = src; await im.decode(); return im; }
const fit = (im, m) => { const k = Math.min(1, m / Math.max(im.naturalWidth || im.width, im.naturalHeight || im.height)); const c = canvas((im.naturalWidth || im.width) * k, (im.naturalHeight || im.height) * k), x = c.getContext('2d', { willReadFrequently: m <= SEG }); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, c.width, c.height); return c; };
async function setPhoto(im, ai, saved) {
  S.zones = false; if (S.tool) tool('');
  const full = fit(im, Math.min(R.max, 4096)), work = Math.max(full.width, full.height) <= WORK ? full : fit(full, WORK), sg = fit(work, SEG), w = sg.width, h = sg.height;
  R.setPhoto(full, work);
  const lab = G.toLab(sg.getContext('2d').getImageData(0, 0, w, h).data, w * h), k = Math.min(1, Math.sqrt(GRID * GRID * .75 / (w * h))); // stessa quantita' di celle per foto quadrate e panoramiche
  ph = { W: work.width, H: work.height, w, h, lab, px: sg.getContext('2d').getImageData(0, 0, w, h).data, sg, even: G.evenChroma(lab, w, h) };
  g.grid = [Math.round(w * k), Math.round(h * k)]; S.cm = null; $('ruler').setAttribute('hidden', ''); $('cal').hidden = true;
  const old = saved && saved.scan, ok = old && old.w === w && old.h === h && old.kind.length === g.grid[0] * g.grid[1] && old.mask.length === Math.ceil(w * h / 8);
  if (saved && saved.params) Object.assign(S, saved.params);
  if (ok) { ph.mask = Uint8Array.from({ length: w * h }, (_, i) => old.mask[i >> 3] >> (i & 7) & 1); ph.kind = old.kind.map(k => Math.min(k, G.KINDS.length - 1)); if (old.D && old.D.length === ph.kind.length) ph.D = old.D; ph.fixed = !!old.fixed; ph.sure = old.sure; ph.neck = +old.neck || 0; ph.how = old.how || ''; ph.deep = ph.D ? 'attiva' : 'non disponibile'; ph.scan = ''; }
  else { ph.mask = colorScan(); ph.how = 'Pelle riconosciuta dal colore.'; }
  ph.keep = !!saved; volume(); listZones(); fitView(); const me = ph;
  if (ok) { if (JSON.stringify(old.want || null) !== JSON.stringify(S.want) || (old.v !== 3 && !old.fixed)) { // zone cambiate nella scheda, o riconosciute con le regole vecchie
      ph.fixed = false; ph.busy = true; try { await partScan(); } finally { me.busy = false; } } }
  else if (ai) { me.busy = true; try { const d = depthScan(); await aiScan(); if (ph === me && S.tool !== 'mask') await partScan(); await d; } finally { me.busy = false; } }
}
/** Profondita' AI: arriva quando e' pronta e aggiorna il volume senza bloccare la pagina. */
async function depthScan() {
  const me = ph; ph.deep = 'in calcolo…'; ui();
  try { const r = await aiDepth(me.sg, p => { if (ph === me) { me.deep = p < 1 ? `scarico ${Math.round(p * 100)}%` : 'in calcolo…'; ui(); } }); if (ph !== me) return; me.D = G.bilinear(r.d, r.w, r.h, ...g.grid); me.deep = 'attiva'; if (S.tool !== 'mask') volume(); }
  catch (x) { console.warn('AI profondita non disponibile', x); me.deep = 'non disponibile'; }
  ui();
}
const colorScan = () => G.segment(ph.lab, ph.w, ph.h, ...G.autoSeed(ph.lab, ph.w, ph.h));
/** Rete neurale sul dispositivo; se manca o non vede pelle resta il metodo a colori. */
async function aiScan() {
  const me = ph; hint('Riconosco la pelle con l\'AI. La prima volta scarica circa 30 MB…', true);
  try { const m = await aiSkinFine(me.sg); if (ph !== me || S.tool === 'mask') return; const f = m && G.fuse(me.lab, me.even, me.w, me.h, m);
    if (f) { me.mask = f; me.face = m.face; me.how = 'Pelle riconosciuta con l\'AI, sul dispositivo.'; volume(); S.layers.forEach(l => { if (me.keep) keepOnSkin(l); else [l.x, l.y] = center(); l.dirty = true; }); draw(); } else me.how = 'L\'AI non ha trovato pelle: uso il colore.'; }
  catch (x) { console.warn('AI pelle non disponibile', x); me.how = 'AI non disponibile qui: uso il colore.'; }
  ui(); hint('');
}
/** Parti del corpo: rete neurale piu' forma. Se non e' disponibile resta una zona sola, da scegliere a mano. */
async function partScan() {
  const me = ph, [w, h] = g.grid; let a = w, b = h, c = 0, d = 0; for (let i = 0; i < w * h; i++) if (me.gm[i]) { const x = i % w, y = (i / w) | 0; a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x + 1); d = Math.max(d, y + 1); } if (c <= a) return;
  const px = Math.round((c - a) * .05) + 2, py = Math.round((d - b) * .05) + 2; a = Math.max(0, a - px); b = Math.max(0, b - py); c = Math.min(w, c + px); d = Math.min(h, d + py); me.scan = 'Riconosco le parti del corpo…'; ui();
  try {
    const r = await aiParts(me.sg, [a / w, b / h, c / w, d / h]); if (ph !== me) return; const n = r.w * r.h, W = c - a, H = d - b;
    me.P = [...Array(8)].map((_, k) => { const s = G.bilinear(r.d.subarray(k * n, k * n + n), r.w, r.h, W, H), o = new Float32Array(w * h); for (let y = 0; y < H; y++) o.set(s.subarray(y * W, y * W + W), (y + b) * w + a); return o; }); me.scan = '';
    if (!me.fixed) { readParts(); mainPart(); if (S.tool !== 'mask') volume(); }
  } catch (x) { console.warn('AI parti non disponibile', x); me.scan = S.want ? '' : 'Riconoscimento delle parti non disponibile: scegli tu la zona.'; if (S.want) { me.kind = limit(me.kind); listZones(); mainPart(); volume(); } }
  ui(); draw();
}
/** Zone scelte nella scheda del progetto: le altre passano alla piu' vicina fra quelle. */
function limit(kind) {
  const ok = S.want.map(k => G.KINDS.indexOf(k)), [w, h] = g.grid; if (ok.length < 2) return kind.map(() => ok[0]);
  if (S.want.includes('schiena')) { if (!S.want.some(k => /petto|addome/.test(k))) kind = G.backView(kind); } else if (S.want.some(k => /petto|addome/.test(k)) && !kind.some((k, i) => ph.gm[i] && /petto|addome/.test(G.KINDS[k]))) kind = G.frontView(kind, ph.gm, w, h);
  const good = kind.map(k => ok.includes(k) ? 1 : 0), o = good.some((v, i) => v && ph.gm[i]) ? G.spread(kind, good, ph.gm, w, h) : kind; return o.map(k => ok.includes(k) ? k : ok[0]);
}
function readParts() { // voto della rete + forma -> tipo di parte per cella
  const [w, h] = g.grid, f = ph.face ? G.resample(ph.face, ph.w, ph.h, w, h) : null, r = G.bodyParts(ph.P, ph.gm, ph.thick, w, h, f, ph.split ? ph.parts : null, ph.pad); ph.sure = r.sure; ph.neck = r.neck;
  ph.front = !!f && f.reduce((a, v, i) => a + (v > .5 && ph.gm[i] ? 1 : 0), 0) > 40 || G.lowTrunk(r.kind, ph.gm, w, h); ph.kind = ph.front ? G.frontView(r.kind, ph.gm, w, h) : r.kind; if (S.want) { ph.kind = limit(ph.kind); ph.sure = 1; } listZones();
}
function listZones() { // elenco per il pannello: zone in ordine di grandezza, con il lato del cliente
  const [w, h] = g.grid, { at, list } = G.zones(ph.kind, ph.gm, w, h), tot = list.reduce((a, z) => a + z.area, 0), mid = list.filter(z => /schiena|petto|addome/.test(G.KINDS[z.k])).sort((a, b) => b.area - a.area)[0]; ph.at = at;
  ph.zones = list.filter(z => z.area > tot * .004).map(z => { const part = G.KINDS[z.k]; let side = ''; if (mid && Math.abs(z.x - mid.x) > g.grid[0] * .03 && /spalla|braccio|mano|coscia|polpaccio|piede/.test(part)) side = (z.x < mid.x) === (G.KINDS[mid.k] === 'schiena') ? 's' : 'd'; return { ...z, part, side, share: z.area / tot }; }).sort((a, b) => b.area - a.area);
}
const zoneName = z => PARTS[z.part][0] + (z.side ? (/o$/.test(PARTS[z.part][0]) && z.part !== 'mano' ? { s: ' sinistro', d: ' destro' } : { s: ' sinistra', d: ' destra' })[z.side] : '');
/** La zona piu' grande da' la scala e i valori di partenza dei cursori. */
function mainPart() { const by = {}; for (const z of ph.zones) by[z.part] = (by[z.part] || 0) + z.area; const k = Object.entries(by).sort((a, b) => b[1] - a[1])[0]?.[0]; if (k && k !== S.part) { S.part = k; [, , S.depth, S.ai] = PARTS[k]; } }
function fixParts() { ph.fixed = true; ph.sure = 1; listZones(); mainPart(); volume(); S.layers.forEach(keepOnSkin); }
function volume() { // maschera -> volume
  if (!ph) return;
  const [w, h] = g.grid; ph.soft = G.blur(ph.mask, ph.w, ph.h, 1, 2); R.setMask(ph.soft, ph.w, ph.h);
  ph.gm = G.resample(ph.mask, ph.w, ph.h, w, h).map(v => v > .5 ? 1 : 0);
  ph.split = !!ph.D && S.ai > 0; ph.parts = ph.split ? G.splitParts(ph.gm, ph.D, w, h) : Int32Array.from(ph.gm);
  if (ph.face && ph.split) { const f = G.resample(ph.face, ph.w, ph.h, w, h), c = new Map(); ph.parts.forEach((l, i) => { if (!l) return; const v = c.get(l) || [0, 0]; v[0]++; if (f[i] > .5) v[1]++; c.set(l, v); }); const L = [...c].filter(([, v]) => v[1] > .5 * v[0] || v[1] > 60).sort((a, b) => b[1][1] - a[1][1]); if (L.length > 1) { const join = new Set(L.slice(1).filter(([, v]) => v[1] > .5 * v[0]).map(([l]) => l)); ph.parts = ph.parts.map(l => join.has(l) ? L[0][0] : l); } } // le orecchie restano attaccate al viso
  ph.thick = G.thickness(ph.gm, w, h); ph.r = Math.max(4, ph.thick.reduce((a, b) => Math.max(a, b), 0)); ph.pad = ph.D ? G.covered(ph.gm, ph.D, w, h, ph.r) : new Uint8Array(w * h); ph.base = G.inflate(ph.gm, w, h, ph.split ? ph.parts : null, ph.D, ph.pad); ph.rel = null;
  let c = 0, s = [0, 0, 0]; for (let i = 0; i < ph.mask.length; i += 3) if (ph.mask[i]) { c++; for (let j = 0; j < 3; j++) s[j] += Math.pow(ph.px[i * 4 + j] / 255, 2.2); }
  g.skin = s.map(v => Math.max(.01, v / Math.max(c, 1))); { const was = ph.known; ph.known = ph.gm; if (!ph.kind) { ph.kind = new Uint8Array(w * h).fill(G.KINDS.indexOf(S.part)); listZones(); } else if (was) { if (ph.P && !ph.fixed) readParts(); else { ph.kind = G.spread(ph.kind, was, ph.gm, w, h); listZones(); } mainPart(); } }
  ph.rel = G.relief(G.resample(ph.lab.L, ph.w, ph.h, w, h), ph.gm, w, h, ph.r);
  if (c < 60) hint('Non riconosco la pelle: premi "Correggi pelle" e toccala con la bacchetta.', true);
  surface();
}
/** Un collo visto per intero e' un metro migliore di un busto o di un viso tagliati dalla foto. */
const byNeck = () => ph.neck > 0 && /petto|schiena|spalla|collo|testa/.test(S.part);
/** Larghezza in celle della zona principale. Se un vestito la copre in parte il cerchio inscritto la sottostima: si misura da profilo a profilo. */
function bodyCells(r, me) { const [w, h] = g.grid, d = Math.max(4, r) * 2; return ph.pad.some(v => v) ? Math.min(1.7 * d, Math.max(d, G.bodyWidth(ph.gm, ph.kind.map((k, i) => ph.gm[i] && k === me ? 1 : 0), ph.pad, w, h))) : d; }
function surface() {
  if (!ph) return;
  const [w, h] = g.grid, P = PARTS[S.part], me = G.KINDS.indexOf(S.part); let big = 0; for (let i = 0; i < w * h; i++) if (ph.gm[i] && ph.kind[i] === me && ph.thick[i] > big) big = ph.thick[i];
  g.perCm = S.cm ? S.cm * w / ph.W : byNeck() ? ph.neck / PARTS.collo[1] : bodyCells(big || ph.r, me) / (S.part === 'schiena' && G.lowTrunk(ph.kind, ph.gm, w, h) ? PARTS.addome[1] : P[1]);
  // ogni zona ha la sua rotondita' e il suo peso dell'AI, sfumati ai confini; i cursori valgono per la zona piu' grande e le altre seguono
  const m = Float32Array.from(ph.gm), b = Math.max(1, Math.round(g.perCm * 1.5)), den = G.blur(m, w, h, b, 2), field = f => { const t = G.KINDS.map(k => f(PARTS[k])), a = G.blur(m.map((v, i) => v ? t[ph.kind[i]] : 0), w, h, b, 2); return a.map((v, i) => v / Math.max(den[i], 1e-3)); };
  // dove i vestiti nascondono i fianchi il volume dal contorno non sa fermarsi: l'altezza resta quella di un corpo largo cosi'
  let peak = 0; for (let i = 0; i < w * h; i++) if (ph.gm[i] && ph.kind[i] === me && ph.base[i] > peak) peak = ph.base[i]; const tame = ph.pad.some(v => v) && peak ? Math.min(1, bodyCells(big || ph.r, me) / 2 / peak) : 1;
  const bend = field(p => Math.min(1.5, S.depth * p[2] / P[2]) * (p === P ? tame : 1)), amount = field(p => Math.min(1, S.ai * p[3] / P[3]));
  const round = ph.base.map((v, i) => v * bend[i]), f = ph.split ? G.shapeFromDepth(round, ph.D, ph.parts, ...g.grid, amount, ph.r, ph.pad, G.depthScale(ph.gm, ph.pad, ph.D, bend, ph.parts, w, h)) : { H: round, offset: new Float32Array(ph.parts.reduce((a, b) => Math.max(a, b), 0) + 1), parts: [] }, rel = S.rel * (1 - .5 * (ph.split ? S.ai : 0));
  ph.fit = f.parts; ph.vol = G.softenDetail(f.H.map((v, i) => ph.gm[i] ? Math.max(.01, v + ph.rel[i] * rel) : 0), ph.gm, w, h, g.perCm, field(p => Math.max(.02, (p[4] || .3) * S.rel)), ph.pad).map((v, i) => ph.gm[i] ? Math.max(.01, v) : 0);
  // vista 3D: il quadrato del contorno e' liscio fino al bordo, l'altezza no (sale a scalini e il profilo si sfrangia); il resto si aggiunge gia' sfumato
  const free = G.blur(Float32Array.from(ph.pad, v => v ? 0 : 1), w, h, 2, 3), edge = G.blur(round.map(v => v * v), w, h, 2, 3), rest = Float32Array.from(ph.vol, (v, i) => ph.gm[i] ? v - round[i] + f.offset[ph.parts[i]] : 0), N = r => [G.blur(rest, w, h, r, 3), G.blur(m, w, h, r, 3)], [ra, wa] = N(1), [rb, wb] = N(3);
  // fuori un paio di celle di pelle vista di taglio, a distanza costante dal bordo; niente taglio sulle dita sottili e sotto i vestiti
  const inb = G.blur(m.map((v, i) => v || ph.pad[i] ? 1 : 0), w, h, 3, 3), tb = G.blur(ph.thick.map((v, i) => v * m[i]), w, h, 2, 3), tw = G.blur(m, w, h, 2, 3), rim = inb.map((v, i) => v - .45 + Math.max(0, 16 - (tw[i] > 1e-3 ? tb[i] / tw[i] : 16)) * .04);
  R.setMesh(edge.map((v, i) => Math.sqrt(v / Math.max(free[i], .05)) + (wa[i] > .4 ? ra[i] / wa[i] : wb[i] > 1e-4 ? rb[i] / wb[i] : 0)), ...g.grid, ph.parts, rim);
  { const [w, h] = g.grid, W = Math.round(w / 2), H = Math.round(h / 2); ph.lo = { grid: [W, H], m: new Int32Array(W * H), v: new Float32Array(W * H) }; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = Math.min(h - 1, y * 2) * w + Math.min(w - 1, x * 2), o = y * W + x; ph.lo.m[o] = ph.parts[i]; ph.lo.v[o] = ph.vol[i] / 2; } }
  S.layers.forEach(l => l.uvT && keepOnSkin(l)); S.layers.forEach(l => (l.dirty = true)); ui(); draw();
}
const onSkin = (x, y) => { const [w, h] = g.grid, X = Math.floor(x * w), Y = Math.floor(y * h); return X >= 0 && Y >= 0 && X < w && Y < h && ph.gm[Y * w + X] > 0; };
function center() { const [w, h] = g.grid; let b = -1, k = 0; for (let i = 0; i < ph.base.length; i++) { const x = i % w / w - .5, y = ((i / w) | 0) / h - .5, v = ph.thick[i] / ph.r * .5 + ph.base[i] / ph.r * .5 - 1.6 * (x * x + y * y); if (ph.gm[i] && v > b) { b = v; k = i; } } return [(k % w + .5) / w, (((k / w) | 0) + .5) / h]; }
function keepOnSkin(l) { if (ph && !onSkin(l.x, l.y)) [l.x, l.y] = center(); }
let peek = 0, peekT = 0; const gridOn = () => S.grid || peek; // la griglia appare da sola mentre si regola la forma
const showForm = () => { peek = 1; clearTimeout(peekT); peekT = setTimeout(() => { peek = 0; draw(); }, 2500); if (!sel()) hint('Aggiungi un tatuaggio per vedere la curvatura sulla pelle.'); };
let fast = false, fastT = 0; const settle = () => { clearTimeout(fastT); if (fast) { fast = false; S.layers.forEach(l => { if (l.grid === ph.lo.grid) l.dirty = true; }); draw(); } }, quick = ms => { fast = true; clearTimeout(fastT); if (ms) fastT = setTimeout(settle, ms); };
function wrap(l) {
  // mentre si trascina basta mezza risoluzione; al rilascio si ricalcola fine
  const lo = fast && ph.lo, [w, h] = l.grid = lo ? lo.grid : g.grid, k = lo ? 2 : 1, need = Math.hypot(l.w, l.h) / 2 * g.perCm * 1.12 * (S.reach || 1) + 14;
  const P = lo ? lo.m : ph.parts, me = ph.parts[Math.floor(l.y * g.grid[1]) * g.grid[0] + Math.floor(l.x * g.grid[0])]; // il tatuaggio resta sulla parte del corpo toccata
  l.uv = G.tattooMap(lo ? lo.v : ph.vol, P.map(v => v === me ? 1 : 0), w, h, l.x * w - .5, l.y * h - .5, gridOn() ? 1e4 : need / k, Math.min(Math.hypot(l.w, l.h) * .3 * g.perCm, g.grid[0] / 3) / k); if (lo) for (let i = 0; i < l.uv.length; i++) l.uv[i] *= 2;
  l.reach = gridOn() ? 1e4 : need; l.uvT = R.uvTexture(l.uv, w, h, l.uvT); l.dirty = false;
}

/* ---------- tatuaggi ---------- */
function art(src, cut, more = {}) { const c = clean(src, src.naturalWidth || src.width, src.naturalHeight || src.height, cut); if (!c) return null; const id = more.id || nid; nid = Math.max(nid, id) + 1; arts.set(id, { ...more, src, cut, canvas: c, tex: R.tex(c, { mip: true, premul: true }) }); return id; }
function addLayer(aid, cm) { if (!ph) return hint('Carica prima la foto del cliente.'); const c = arts.get(aid).canvas, [x, y] = center(); mark(); S.zones = false; S.layers.push({ art: aid, x, y, w: cm, h: cm * c.height / c.width, rot: 0, flip: false, opacity: .94, dirty: true }); S.sel = S.layers.length - 1; ui(); draw(); }
const layerTex = l => { l.tex = arts.get(l.art).tex; };
const past = [], next = []; const snap = () => JSON.stringify({ sel: S.sel, age: S.age, l: S.layers.map(({ art, x, y, w, h, rot, flip, opacity }) => ({ art, x, y, w, h, rot, flip, opacity })) });
function mark() { const s = snap(); if (past.at(-1) !== s) { past.push(s); if (past.length > 80) past.shift(); } next.length = 0; }
function restore(s) { const o = JSON.parse(s); S.layers.forEach(l => R.del(l.uvT)); S.layers = o.l.map(l => ({ ...l, dirty: true })); S.layers.forEach(keepOnSkin); S.sel = o.sel; S.age = o.age; ui(); draw(); }
const step = (a, b) => { const now = snap(); let s; do s = a.pop(); while (s === now); if (s) { b.push(now); restore(s); } ui(); };

/* ---------- disegno ---------- */
let raf = 0; const draw = () => { raf ||= requestAnimationFrame(paint); };
const dpr = () => Math.min(2, devicePixelRatio || 1);
function paint() {
  raf = 0; const D = dpr(), W = Math.round(stage.clientWidth * D), H = Math.round(stage.clientHeight * D); if (view.width !== W || view.height !== H) { view.width = W; view.height = H; }
  if (!ph) { R.clear([.114, .114, .122]); for (const n of ['handles', 'zones', 'tags']) $(n).hidden = true; $('frame').setAttribute('hidden', ''); return; }
  for (const l of S.layers) { layerTex(l); if (l.dirty || (gridOn() && l.reach < 1e4 && l === sel()) || l.reach < Math.hypot(l.w, l.h) / 2 * g.perCm) wrap(l); }
  const t = S.before || S.tool === 'mask' ? R.photo : R.compose(S.layers, g, AGES[S.age][1]).tex, bg = [.114, .114, .122], l = sel();
  if (S.v3) R.draw3d(t, S.rx, S.ry, S.z3, g, bg);
  else R.draw(t, { x: S.view.x * D, y: S.view.y * D, s: S.view.s * D }, l, g, { bg, grid: gridOn() && !S.before, box: l && !S.before && !S.tool && !S.zones, tint: S.tool === 'mask' });
  placeHandle(); placeZones();
}
function fitView() { if (!ph) return; const w = stage.clientWidth, h = stage.clientHeight, s = Math.min(w / ph.W, h / ph.H) * .98; S.view = { s, x: (w - ph.W * s) / 2, y: (h - ph.H * s) / 2 }; S.z3 = 1; draw(); }
function zoom(k, cx = stage.clientWidth / 2, cy = stage.clientHeight / 2) { if (S.v3) { S.z3 = Math.min(4, Math.max(.5, S.z3 * k)); return draw(); } const v = S.view, s = Math.min(8, Math.max(.05, v.s * k)); v.x = cx - (cx - v.x) * s / v.s; v.y = cy - (cy - v.y) * s / v.s; v.s = s; draw(); }
const toPhoto = (x, y) => [(x - S.view.x) / S.view.s / ph.W, (y - S.view.y) / S.view.s / ph.H], toScreen = (u, v) => [u * ph.W * S.view.s + S.view.x, v * ph.H * S.view.s + S.view.y];
const tatCoord = (l, U, V) => { const a = U / g.perCm, b = V / g.perCm, c = Math.cos(l.rot), s = Math.sin(l.rot); return [(c * a + s * b) * (l.flip ? -1 : 1), -s * a + c * b]; };
/** Punto della foto dove cade un punto del disegno (cm dal centro), con precisione sotto la cella. */
function locate(l, X, Y) {
  const [w, h] = l.grid, T = i => l.uv[i * 2] === l.uv[i * 2] ? tatCoord(l, l.uv[i * 2], l.uv[i * 2 + 1]) : null; let b = 1e9, k = -1;
  for (let i = 0; i < w * h; i++) { if (l.uv[i * 2] !== l.uv[i * 2] || !onSkin((i % w + .5) / w, (((i / w) | 0) + .5) / h)) continue; const [x, y] = tatCoord(l, l.uv[i * 2], l.uv[i * 2 + 1]), d = (x - X) ** 2 + (y - Y) ** 2; if (d < b) { b = d; k = i; } }
  if (k < 0) return null; let fx = 0, fy = 0; const c = T(k), r = k % w < w - 1 && T(k + 1), d = k < w * (h - 1) && T(k + w);
  if (r && d) { const A = r[0] - c[0], B = d[0] - c[0], C = r[1] - c[1], D = d[1] - c[1], q = A * D - B * C; if (Math.abs(q) > 1e-9) { fx = ((X - c[0]) * D - (Y - c[1]) * B) / q; fy = (A * (Y - c[1]) - C * (X - c[0])) / q; fx = Math.max(-.7, Math.min(.7, fx)); fy = Math.max(-.7, Math.min(.7, fy)); } }
  return [(k % w + .5 + fx) / w, (((k / w) | 0) + .5 + fy) / h, Math.sqrt(b)];
}
const HS = [['tl', -1, -1], ['tr', 1, -1], ['br', 1, 1], ['bl', -1, 1], ['l', -1, 0, 1], ['r', 1, 0, 1], ['t', 0, -1, 1], ['b', 0, 1, 1], ['rot', 0, -1]];
const HN = { l: 'Allunga a sinistra', r: 'Allunga a destra', t: 'Allunga in alto', b: 'Allunga in basso', rot: 'Ruota' };
function placeHandle() {
  const l = sel(), off = !l || S.zones || S.v3 || S.before || !!S.tool || !l.uv; $('handles').hidden = off; $('frame').toggleAttribute('hidden', !!off); if (off) return;
  const C = toScreen(l.x, l.y), at = [], pt = {}, k = S.view.s * ph.W / g.grid[0] * g.perCm, c = Math.cos(l.rot), s = Math.sin(l.rot);
  for (const [n, sx, sy] of HS) {
    const e = $('h-' + n), up = n === 'rot' ? 34 / k : 0, X = sx * l.w / 2, Y = sy * l.h / 2 - up; let p, f = 1;
    for (; f > .04; f -= .06) { p = locate(l, X * f, Y * f); if (p && p[2] < 1.6 * g.grid[0] / l.grid[0] / g.perCm) break; p = null; }
    if (p && f < 1) for (let e = .03; e > .004; e /= 2) { const q = locate(l, X * (f + e), Y * (f + e)); if (q && q[2] < 1.6 * g.grid[0] / l.grid[0] / g.perCm) { p = q; f += e; } }
    // la parte che esce dalla pelle prosegue in piano: la maniglia resta dove ci si aspetta
    const r = p ? 1 - Math.max(0, f) : 1, fl = l.flip ? -1 : 1; let [x, y] = p ? toScreen(p[0], p[1]) : C; if (r > .001) { x += (c * X * fl - s * Y) * r * k; y += (s * X * fl + c * Y) * r * k; }
    pt[n] = [x, y, r > .001]; x = Math.min(stage.clientWidth - 14, Math.max(14, x)); y = Math.min(stage.clientHeight - 14, Math.max(14, y));
    // i lati si nascondono quando il tatuaggio e' troppo piccolo per distinguerli
    e.hidden = at.some(q => Math.hypot(q[0] - x, q[1] - y) < 20) && n !== 'rot'; if (!e.hidden) at.push([x, y]);
    e.style.transform = `translate(${x}px,${y}px)`; if (n !== 'rot') e.style.cursor = ['ew', 'nwse', 'ns', 'nesw'][((Math.round(Math.atan2(y - C[1], x - C[0]) / (Math.PI / 4)) % 4) + 4) % 4] + '-resize';
  }
  const ring = ['tl', 't', 'tr', 'r', 'br', 'b', 'bl', 'l']; $('frame').firstElementChild.setAttribute('d', ring.map((a, i) => { const p = pt[a], q = pt[ring[(i + 1) % 8]]; return p[2] || q[2] ? `M${p[0]} ${p[1]}L${q[0]} ${q[1]}` : ''; }).join(''));
}
/** Colori e nomi delle zone sopra la foto. */
function placeZones() {
  const c = $('zones'), on = (S.zones || S.tool === 'zone') && !S.v3 && !S.before && S.tool !== 'mask' && ph.zones; c.hidden = $('tags').hidden = !on; if (!on) return; const [w, h] = g.grid;
  if (ph.drawn !== ph.kind || c.width !== w || c.height !== h) { ph.drawn = ph.kind; c.width = w; c.height = h; const x = c.getContext('2d'), d = x.createImageData(w, h), rgb = G.KINDS.map(k => [1, 3, 5].map(i => parseInt(HUE[k].slice(i, i + 2), 16))); for (let i = 0; i < w * h; i++) if (ph.gm[i]) { const q = rgb[ph.kind[i]], X = i % w, e = (X < w - 1 && ph.gm[i + 1] && ph.kind[i + 1] !== ph.kind[i]) || (i + w < w * h && ph.gm[i + w] && ph.kind[i + w] !== ph.kind[i]); d.data.set(e ? [255, 255, 255, 235] : [...q, 120], i * 4); } x.putImageData(d, 0, 0); }
  c.style.transform = `translate(${S.view.x}px,${S.view.y}px) scale(${ph.W * S.view.s / w},${ph.H * S.view.s / h})`;
  const T = $('tags'); while (T.children.length < ph.zones.length) T.append(document.createElement('span')); const put = []; [...T.children].forEach((e, i) => { const z = ph.zones[i]; e.hidden = !z; if (!z) return; e.textContent = stage.clientWidth < 520 ? PARTS[z.part][0] : zoneName(z); let [x, y] = toScreen((z.x + .5) / w, (z.y + .5) / h); const W = e.textContent.length * 7.5 + 16; if (x > 0 && x < stage.clientWidth) x = Math.max(W / 2 + 4, Math.min(stage.clientWidth - W / 2 - 4, x)); for (let t = 0; t < 6 && put.some(q => Math.abs(q[0] - x) < (q[2] + W) / 2 && Math.abs(q[1] - y) < 26); t++) y += 27; put.push([x, y, W]); e.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%)`; });
}
/** Coordinate sul disegno (cm) del punto sotto il cursore; oltre il bordo della pelle prosegue in piano. */
function under(l, p) {
  const c = toScreen(l.x, l.y), [w, h] = l.grid, k = S.view.s * ph.W / g.grid[0] * g.perCm;
  for (let t = 0; t <= 1; t += .02) { const x = p[0] + (c[0] - p[0]) * t, y = p[1] + (c[1] - p[1]) * t, [u, v] = toPhoto(x, y), i = Math.floor(v * h) * w + Math.floor(u * w); if (!onSkin(u, v) || l.uv[i * 2] !== l.uv[i * 2]) continue;
    const fx = u * w - .5 - Math.floor(u * w), fy = v * h - .5 - Math.floor(v * h), o = tatCoord(l, l.uv[i * 2], l.uv[i * 2 + 1]), g1 = (j, q) => l.uv[j * 2] === l.uv[j * 2] ? tatCoord(l, l.uv[j * 2], l.uv[j * 2 + 1])[q] - o[q] : 0;
    const X = o[0] + fx * g1(i + 1, 0) + fy * g1(i + w, 0), Y = o[1] + fx * g1(i + 1, 1) + fy * g1(i + w, 1), d = Math.hypot(p[0] - x, p[1] - y) / k, a = Math.hypot(X, Y) || 1; return [X + X / a * d, Y + Y / a * d]; }
  return null;
}
function hit(u, v) { if (!onSkin(u, v)) return -1; for (const k of [S.sel, ...S.layers.keys()].reverse()) { const l = S.layers[k]; if (!l || !l.uv) continue; const [w, h] = l.grid, i = Math.floor(v * h) * w + Math.floor(u * w); if (l.uv[i * 2] !== l.uv[i * 2]) continue; const [x, y] = tatCoord(l, l.uv[i * 2], l.uv[i * 2 + 1]); if (Math.abs(x) < l.w / 2 + .4 && Math.abs(y) < l.h / 2 + .4) return k; } return -1; }

/* ---------- gesti ---------- */
const pts = new Map(); let act = null; const pos = e => { const r = stage.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
const lim = v => Math.min(80, Math.max(.5, v)), resize = (l, w) => { w = lim(w); l.h = lim(l.h * w / l.w); l.w = w; }; const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));
const mh = []; let lastWand = null; const keepMask = () => { mh.push(ph.mask.slice()); if (mh.length > 25) mh.shift(); $('e-undo').disabled = false; }, showMask = () => { R.setMask(G.blur(ph.mask, ph.w, ph.h, 1, 1), ph.w, ph.h); draw(); };
const cell = p => { const [u, v] = toPhoto(...p); return u < 0 || v < 0 || u >= 1 || v >= 1 ? null : [Math.floor(u * ph.w), Math.floor(v * ph.h)]; };
function stamp(p, on) { // con "Segui i bordi" dipinge solo cio' che somiglia al centro del pennello
  const [u, v] = toPhoto(...p), cx = u * ph.w, cy = v * ph.h, r = Math.max(.8, S.bs / 2 / S.view.s / ph.W * ph.w), { L, A, B } = ph.even, i0 = Math.min(ph.h - 1, Math.max(0, cy | 0)) * ph.w + Math.min(ph.w - 1, Math.max(0, cx | 0)), edge = $('edge').checked, core = Math.min(r * .25, 6);
  for (let y = Math.max(0, Math.floor(cy - r)); y < Math.min(ph.h, cy + r); y++) for (let x = Math.max(0, Math.floor(cx - r)); x < Math.min(ph.w, cx + r); x++) {
    const d = Math.hypot(x + .5 - cx, y + .5 - cy), i = y * ph.w + x; if (d > r) continue; if (edge && d > core && Math.hypot((L[i] - L[i0]) * .5, A[i] - A[i0], B[i] - B[i0]) > 11) continue; ph.mask[i] = on; }
}
function stroke(a, b, on) { const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / Math.max(2, S.bs / 5))); for (let k = 1; k <= n; k++) stamp([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n], on); showMask(); }
function maskDown(p, inv) {
  const on = (S.add !== inv) ? 1 : 0, c = cell(p); if (!c) { act = { t: 'pan', p, x: S.view.x, y: S.view.y }; return; }
  if (S.etool === 'brush') { keepMask(); lastWand = null; act = { t: 'brush', on }; stroke(p, p, on); return; }
  act = null; if (ph.mask[c[1] * ph.w + c[0]] === on) return hint(on ? 'Questa zona è già selezionata. Tocca un punto scuro, fuori dal contorno.' : 'Questa zona è già esclusa. Tocca un punto dentro il contorno.');
  keepMask(); lastWand = { c, on, from: ph.mask.slice() }; runWand();
}
function runWand() { ph.mask = G.wand(ph.even, lastWand.from, ph.w, ph.h, ...lastWand.c, S.wt, !!lastWand.on); showMask(); }
S.etool = 'wand'; S.zk = 'schiena'; const zh = [];
function zoneStroke(a, b) { // pennello delle zone: colora solo la pelle
  const [w, h] = g.grid, k = G.KINDS.indexOf(S.zk), r = Math.max(.8, S.bs / 2 / S.view.s / ph.W * w), n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / Math.max(2, S.bs / 5))), o = ph.kind.slice();
  for (let t = 0; t <= n; t++) { const [u, v] = toPhoto(a[0] + (b[0] - a[0]) * t / n, a[1] + (b[1] - a[1]) * t / n), X = u * w - .5, Y = v * h - .5; for (let y = Math.max(0, Math.ceil(Y - r)); y <= Math.min(h - 1, Y + r); y++) for (let x = Math.max(0, Math.ceil(X - r)); x <= Math.min(w - 1, X + r); x++) if (ph.gm[y * w + x] && Math.hypot(x - X, y - Y) <= r) o[y * w + x] = k; }
  ph.kind = o; draw();
}
function editor() {
  const zo = S.tool === 'zone', on = S.tool === 'mask', b = S.etool === 'brush'; $('zbar').hidden = !zo; $('zk').value = S.zk; $('zsize').value = S.bs; $('z-undo').disabled = !zh.length; $('editor').hidden = !on; document.body.classList.toggle('masking', on || zo); document.querySelector('.bar.top').hidden = on || zo; $('t-mask').textContent = on ? 'Fatto' : 'Correggi pelle';
  $('m-add').setAttribute('aria-pressed', S.add); $('m-sub').setAttribute('aria-pressed', !S.add); $('e-wand').setAttribute('aria-pressed', !b); $('e-brush').setAttribute('aria-pressed', b);
  $('o-size').hidden = $('o-edge').hidden = !b; $('o-tol').hidden = b; $('bsize').value = S.bs; $('bsize-o').textContent = Math.round(S.bs) + ' px'; $('wtol').value = S.wt; $('wtol-o').textContent = S.wt + '%'; $('e-undo').disabled = !mh.length;
  view.classList.toggle('brush', (on && b) || zo); const c = $('cursor'); c.hidden = !((on && b) || zo); c.className = S.add || zo ? '' : 'sub'; c.style.width = c.style.height = S.bs + 'px'; moveCursor();
}
let cur = [-999, -999]; const moveCursor = () => { $('cursor').style.transform = `translate(${cur[0] - S.bs / 2}px,${cur[1] - S.bs / 2}px)`; };
stage.addEventListener('pointermove', e => { cur = pos(e); if (S.tool === 'mask' || S.tool === 'zone') { moveCursor(); $('cursor').hidden = (S.tool === 'mask' && S.etool !== 'brush') || e.target !== view; } });
function drawRuler(a, b) { const s = $('ruler'); s.removeAttribute('hidden'); const [l, c, d] = s.children, A = toScreen(...a), B = toScreen(...b); l.setAttribute('x1', A[0]); l.setAttribute('y1', A[1]); l.setAttribute('x2', B[0]); l.setAttribute('y2', B[1]); c.setAttribute('cx', A[0]); c.setAttribute('cy', A[1]); d.setAttribute('cx', B[0]); d.setAttribute('cy', B[1]); S.line = [a, b]; }
view.addEventListener('pointerdown', e => {
  if (!ph) return; view.setPointerCapture(e.pointerId); const p = pos(e); pts.set(e.pointerId, p); const [u, v] = toPhoto(...p), l = sel();
  if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), r = Math.atan2(b[1] - a[1], b[0] - a[0]); const tat = act && act.t === 'move' && l; if (tat && !act.m) mark(); act = { t: 'pinch', tat, d, r, w: l && l.w, rot: l && l.rot }; return; }
  if (S.v3) act = { t: 'orbit', p, rx: S.rx, ry: S.ry };
  else if (S.tool === 'ruler') { act = { t: 'ruler', a: [u, v] }; }
  else if (S.tool === 'mask') maskDown(p, e.altKey); else if (S.tool === 'zone') { zh.push(ph.kind.slice()); if (zh.length > 25) zh.shift(); act = { t: 'zone' }; zoneStroke(p, p); }
  else { const k = hit(u, v); if (k >= 0) { S.sel = k; const q = sel(); act = { t: 'move', dx: q.x - u, dy: q.y - v }; S.zones = false; quick(); ui(); draw(); } else act = { t: 'pan', p, x: S.view.x, y: S.view.y }; }
});
view.addEventListener('pointermove', e => {
  if (!pts.has(e.pointerId) || !act) return; const p = pos(e); const prev = pts.get(e.pointerId); pts.set(e.pointerId, p); const [u, v] = toPhoto(...p), l = sel();
  if (act.t === 'move') { if (!act.m) { if (Math.hypot(p[0] - prev[0], p[1] - prev[1]) < .5) return; mark(); act.m = 1; } const x = u + act.dx, y = v + act.dy; if (onSkin(x, y)) { l.x = x; l.y = y; l.dirty = true; } draw(); }
  else if (act.t === 'pan') { S.view.x = act.x + p[0] - act.p[0]; S.view.y = act.y + p[1] - act.p[1]; draw(); }
  else if (act.t === 'orbit') { S.ry = Math.max(-1.25, Math.min(1.25, act.ry + (p[0] - act.p[0]) * .008)); S.rx = Math.max(-1, Math.min(1, act.rx + (p[1] - act.p[1]) * .008)); draw(); }
  else if (act.t === 'zone') zoneStroke(prev, p);
  else if (act.t === 'brush') { stroke(prev, p, act.on); draw(); } else if (act.t === 'ruler') drawRuler(act.a, [u, v]);
  else if (act.t === 'pinch' && pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), r = Math.atan2(b[1] - a[1], b[0] - a[0]); if (act.tat && l) { resize(l, act.w * d / act.d); l.rot = wrapA(act.rot + r - act.r); ui(); draw(); } else { zoom(d / act.d, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); act.d = d; } }
});
const up = e => { pts.delete(e.pointerId); if (!act) return; if (act.t === 'move') settle(); if (act.t === 'ruler' && S.line) { $('cal').hidden = false; $('cal-cm').focus(); hint('Scrivi quanto misura il tratto nel pannello.', true); } if (act.t === 'zone') { listZones(); editor(); draw(); } act = null; ui(); };
view.addEventListener('pointerup', up); view.addEventListener('pointercancel', up);
/* Touchpad: il browser manda le due dita come rotella e il pizzico come rotella + ctrl. Il bersaglio resta fisso per tutto il gesto. */
let wh = null, whT = 0;
const isMouse = e => e.deltaMode === 1 || (!e.deltaX && Math.abs(e.deltaY) >= 50 && Math.abs(e.wheelDeltaY || 0) % 120 === 0);
const target = p => { const l = sel(); return !S.v3 && !S.tool && l && hit(...toPhoto(...p)) === S.sel ? l : null; };
const slide = (l, dx, dy) => { const x = wh.x + dx / S.view.s / ph.W, y = wh.y + dy / S.view.s / ph.H; wh.x = x; wh.y = y; if (onSkin(x, y)) { l.x = x; l.y = y; l.dirty = true; } };
view.addEventListener('wheel', e => {
  e.preventDefault(); if (!ph) return; const p = pos(e); if (!wh) { const l = target(p); wh = { l, x: l && l.x, y: l && l.y, mouse: isMouse(e) }; if (l) mark(); } clearTimeout(whT); whT = setTimeout(() => { wh = null; }, 220);
  const l = wh.l, pinch = Math.exp(-Math.max(-50, Math.min(50, e.deltaY)) * .01), wheel = Math.exp(-e.deltaY * (e.deltaMode ? .03 : .0012));
  if (S.tool === 'mask' && e.altKey) { S.bs = Math.min(140, Math.max(4, S.bs * wheel)); return editor(); }
  if (!l) { if (e.ctrlKey) zoom(pinch, ...p); else if (wh.mouse) zoom(wheel, ...p); else if (S.v3) { S.ry = Math.max(-1.25, Math.min(1.25, S.ry - e.deltaX * .005)); S.rx = Math.max(-1, Math.min(1, S.rx - e.deltaY * .005)); draw(); } else { S.view.x -= e.deltaX; S.view.y -= e.deltaY; draw(); } return; }
  if (e.altKey || (e.shiftKey && wh.mouse)) l.rot = wrapA(l.rot + (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * .004); else if (e.ctrlKey) resize(l, l.w * pinch); else if (wh.mouse) resize(l, l.w * wheel); else { quick(160); slide(l, -e.deltaX, -e.deltaY); }
  ui(); draw();
}, { passive: false });
{ let q = null; // Safari su Mac: pizzico e rotazione veri
  stage.addEventListener('gesturestart', e => { e.preventDefault(); if (pts.size) return; const p = pos(e), l = target(p); if (l) mark(); q = { l, w: l && l.w, r: l && l.rot, s: 1, p }; });
  stage.addEventListener('gesturechange', e => { e.preventDefault(); if (!q) return; if (q.l) { resize(q.l, q.w * e.scale); q.l.rot = wrapA(q.r + e.rotation * Math.PI / 180); ui(); draw(); } else { zoom(e.scale / q.s, ...q.p); q.s = e.scale; } });
  stage.addEventListener('gestureend', e => { e.preventDefault(); q = null; }); }
for (const [n, sx, sy, sd] of HS) {
  const h = document.createElement('button'); h.id = 'h-' + n; h.className = 'handle' + (sd ? ' side' : n === 'rot' ? ' rot' : ''); h.setAttribute('aria-label', HN[n] || 'Ingrandisci'); h.tabIndex = -1; $('handles').append(h); let s = null;
  h.addEventListener('pointerdown', e => { const l = sel(); if (!l) return; h.setPointerCapture(e.pointerId); mark(); const c = toScreen(l.x, l.y), p = pos(e); s = { c, p, d: Math.max(12, Math.hypot(p[0] - c[0], p[1] - c[1])), a: Math.atan2(p[1] - c[1], p[0] - c[0]), w: l.w, h: l.h, r: l.rot }; if (sd) { S.reach = 2.5; wrap(l); S.reach = 1; s.map = { ...l, uv: l.uv }; s.o = under(s.map, p); quick(); } });
  h.addEventListener('pointermove', e => { const l = sel(); if (!s || !l) return; const p = pos(e);
    if (n === 'rot') { let r = wrapA(s.r + Math.atan2(p[1] - s.c[1], p[0] - s.c[0]) - s.a); const q = Math.round(r / (Math.PI / 4)) * Math.PI / 4; if (Math.abs(r - q) < .035) r = q; l.rot = r; }
    else if (sd) { const o = under(s.map, p); if (!o || !s.o) return; const k = sx ? 'w' : 'h', dir = sx || sy, v = lim(s[k] + (o[sx ? 0 : 1] - s.o[sx ? 0 : 1]) * dir), m = (v - s[k]) / 2 * dir; // il lato opposto resta fermo
      if (e.altKey) l[k] = lim(s[k] + 2 * (v - s[k])); else { const c = locate(s.map, sx ? m : 0, sx ? 0 : m); l[k] = v; if (c && c[2] < 1 && onSkin(c[0], c[1])) { l.x = c[0]; l.y = c[1]; l.dirty = true; } } }
    else { const f = Math.hypot(p[0] - s.c[0], p[1] - s.c[1]) / s.d; if (e.shiftKey) { l.w = lim(s.w * f); l.h = lim(s.h * f); } else { l.w = s.w; l.h = s.h; resize(l, s.w * f); } }
    ui(); draw(); });
  for (const k of ['pointerup', 'pointercancel']) h.addEventListener(k, () => { s = null; settle(); });
}
view.addEventListener('keydown', e => { const l = sel(), d = e.shiftKey ? .01 : .002, m = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] }[e.key]; if (!l) return; if (m) { e.preventDefault(); mark(); if (onSkin(l.x + m[0], l.y + m[1])) { l.x += m[0]; l.y += m[1]; l.dirty = true; draw(); } } else if ({ q: 1, e: 1 }[e.key.toLowerCase()]) { mark(); l.rot = wrapA(l.rot + (e.key.toLowerCase() === 'q' ? -1 : 1) * (e.shiftKey ? 5 : 1) * Math.PI / 180); ui(); draw(); } else if (/^[+=-]$/.test(e.key)) { mark(); resize(l, l.w * (e.key === '-' ? .98 : 1.02)); ui(); draw(); } else if (e.key === 'Delete' || e.key === 'Backspace') $('del').click(); });
addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && e.target.type !== 'number') { e.preventDefault(); if (S.tool === 'mask') return $('e-undo').click(); if (S.tool === 'zone') return $('z-undo').click(); (e.shiftKey ? $('redo') : $('undo')).click(); } });

/* ---------- pannello ---------- */
const S2W = v => .5 * Math.pow(160, v), W2S = w => Math.log(w / .5) / Math.log(160);
const thumb = c => { const k = 96 / Math.max(c.width, c.height), t = canvas(c.width * k, c.height * k), x = t.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, t.width, t.height); return t; };
let zoneKey = ''; function panelZones() {
  $('z-box').hidden = !S.zbox; $('z-toggle').setAttribute('aria-expanded', !!S.zbox); if (!ph || !ph.zones) return; $('z-sum').textContent = ph.zones.length ? zoneName(ph.zones[0]) + (ph.zones.length > 1 ? ` + ${ph.zones.length - 1}` : '') : 'nessuna'; $('zone-note').textContent = ph.scan || (ph.sure !== undefined && ph.sure < .7 ? 'Non sono sicuro di cosa si vede: apri "Zone del corpo" e correggi se serve.' : ''); $('show-zones').setAttribute('aria-pressed', !!S.zones); { const l = sel(); $('where').textContent = l ? 'Sulla zona: ' + PARTS[partAt(l.x, l.y)][0].toLowerCase() : ''; }
  $('swap').hidden = !ph.zones.some(z => /schiena|petto|addome/.test(z.part)); $('swap').textContent = ph.zones.some(z => z.part === 'schiena') ? 'È il petto, non la schiena' : 'È la schiena, non il petto';
  const key = ph.zones.map(z => z.id + z.part + z.side + Math.round(z.share * 100)).join(); if (key === zoneKey) return; zoneKey = key;
  $('list').replaceChildren(...ph.zones.map((z, i) => { const li = document.createElement('li'), dot = document.createElement('i'), s = document.createElement('select'), o = document.createElement('span'); dot.style.background = HUE[z.part]; s.setAttribute('aria-label', 'Zona ' + (i + 1)); s.append(...Object.entries(PARTS).map(([k]) => new Option(k === z.part ? zoneName(z) : PARTS[k][0], k))); s.value = z.part;
    s.onchange = () => { const k = G.KINDS.indexOf(s.value); ph.kind = ph.kind.map((v, j) => ph.at[j] === z.id ? k : v); S.zones = true; zoneKey = ''; fixParts(); }; o.textContent = Math.max(1, Math.round(z.share * 100)) + '%'; li.append(dot, s, o); return li; }));
}
let shown = ''; function ui() {
  const l = sel(); $('edit').hidden = !l; $('op').disabled = !l; $('undo').disabled = !past.length; $('redo').disabled = !next.length;
  if (l) { $('dims').textContent = `${nf(l.w)} cm`; $('hgt').value = W2S(l.h); if (document.activeElement !== $('hgt-cm')) $('hgt-cm').value = l.h.toFixed(1); { const q = arts.get(l.art).canvas, k = l.h / l.w * q.width / q.height; $('stretch-o').textContent = nf(l.h) + ' cm' + (Math.abs(k - 1) > .01 ? `, ${k > 1 ? 'allungato' : 'schiacciato'} ${Math.round(Math.abs(k - 1) * 100)}%` : ''); $('ratio').hidden = Math.abs(k - 1) <= .01; } $('size').value = W2S(l.w); if (document.activeElement !== $('size-cm')) $('size-cm').value = l.w.toFixed(1); const d = Math.round(l.rot * 180 / Math.PI); $('rot').value = d; $('rot-o').textContent = d + '°'; $('op').value = l.opacity; $('op-o').textContent = Math.round(l.opacity * 100) + '%'; const c = arts.get(l.art).cut; $('cut').value = c; $('cut-o').textContent = Math.round(c * 200) + '%'; }
  $('depth').value = S.depth; $('depth-o').textContent = Math.round(S.depth * 100) + '%'; $('rel').value = S.rel; $('rel-o').textContent = Math.round(S.rel * 100) + '%'; $('ai').value = S.ai; $('ai').disabled = !(ph && ph.D); $('ai-o').textContent = ph && ph.D ? Math.round(S.ai * 100) + '%' : ph && ph.deep || 'solo sulle tue foto'; $('how').textContent = !ph || /con l'AI/.test(ph.how) ? '' : ph.how; document.body.classList.toggle('nophoto', !ph); $('empty').hidden = !!ph; $('on-skin').hidden = !S.layers.length; panelZones();
  if (ph) { $('scale-o').textContent = S.cm ? 'Centimetri reali impostati.' : `Centimetri stimati: suppongo ${PARTS[byNeck() ? 'collo' : S.part][0].toLowerCase()} di ${nf(PARTS[byNeck() ? 'collo' : S.part][1])} cm di larghezza.`; $('scale-o').classList.toggle('ok', !!S.cm); }
  { const k = S.depth / PARTS[S.part][2]; [...$('shape').children].forEach((b, i) => b.setAttribute('aria-pressed', Math.abs(k - SHAPES[i]) < .03)); }
  [...$('age').children].forEach((b, i) => b.setAttribute('aria-pressed', i === S.age)); for (const t of ['ruler', 'mask', 'zone']) $('t-' + t).setAttribute('aria-pressed', S.tool === t);
  $('grid').setAttribute('aria-pressed', S.grid); $('v3d').setAttribute('aria-pressed', S.v3); view.classList.toggle('tool', !!S.tool);
  const key = S.layers.map(l => l.art + ':' + arts.get(l.art).cut).join() + '|' + S.sel; if (key !== shown) { shown = key; $('placed').replaceChildren(...S.layers.map((l, i) => { const b = document.createElement('button'); b.append(thumb(arts.get(l.art).canvas)); b.setAttribute('aria-label', 'Seleziona tatuaggio ' + (i + 1)); b.setAttribute('aria-pressed', i === S.sel); b.onclick = () => { S.sel = i; ui(); draw(); }; return b; })); }
}
const HINTS = { ruler: 'Trascina una linea sul righello, o tra due punti di cui sai la distanza.', mask: '' };
function tool(t) { if (!ph) return hint('Carica prima la foto del cliente.'); const was = S.tool; S.tool = S.tool === t ? '' : t; if (S.v3 && S.tool) S.v3 = false; hint(S.tool ? HINTS[S.tool] : '', true); if (S.tool !== 'ruler') { $('ruler').setAttribute('hidden', ''); $('cal').hidden = true; S.line = null; } if (was === 'mask' && S.tool !== 'mask') { ph.mask = G.cleanMask(ph.mask, ph.w, ph.h); volume(); S.layers.forEach(keepOnSkin); } if (S.tool === 'mask') { mh.length = 0; lastWand = null; } if (S.tool === 'zone') { zh.length = 0; S.zk = S.part; } if (was === 'zone' && S.tool !== 'zone' && zh.length) fixParts(); editor(); ui(); draw(); }
for (const t of ['ruler', 'mask']) $('t-' + t).onclick = () => tool(t);
$('cal').onsubmit = e => { e.preventDefault(); const cm = parseFloat($('cal-cm').value); if (!(cm > 0) || !S.line) return; const [a, b] = S.line, d = Math.hypot((a[0] - b[0]) * ph.W, (a[1] - b[1]) * ph.H); if (d < 5) return; S.cm = d / cm; tool('ruler'); surface(); hint('Scala impostata: le misure del tatuaggio ora sono reali.'); };
$('m-add').onclick = () => { S.add = true; editor(); }; $('m-sub').onclick = () => { S.add = false; editor(); }; $('e-wand').onclick = () => { S.etool = 'wand'; editor(); }; $('e-brush').onclick = () => { S.etool = 'brush'; editor(); };
$('bsize').oninput = e => { S.bs = +e.target.value; editor(); }; $('wtol').oninput = e => { S.wt = +e.target.value; editor(); if (lastWand) runWand(); };
$('e-undo').onclick = () => { if (mh.length) { ph.mask = mh.pop(); lastWand = null; showMask(); editor(); } }; $('e-reset').onclick = async () => { keepMask(); lastWand = null; let f = null; try { const m = await aiSkinFine(ph.sg); f = m && G.fuse(ph.lab, ph.even, ph.w, ph.h, m); } catch (x) { /* resta il colore */ } ph.mask = f || colorScan(); showMask(); }; $('e-done').onclick = () => tool('mask');
addEventListener('keydown', e => { if (S.tool !== 'mask' || /text|number/.test(e.target.type) || e.ctrlKey || e.metaKey) return; const k = e.key.toLowerCase(); if (k === '[' || k === ']') S.bs = Math.min(140, Math.max(4, S.bs * (k === ']' ? 1.2 : 1 / 1.2))); else if (k === 'x') S.add = !S.add; else if (k === 'w') S.etool = 'wand'; else if (k === 'b') S.etool = 'brush'; else if (k === 'escape') return tool('mask'); else return; editor(); });
const live = (id, f) => { let on = false; $(id).addEventListener('input', () => { if (!on) { mark(); on = true; } f(parseFloat($(id).value)); ui(); draw(); }); $(id).addEventListener('change', () => (on = false)); };
const side = (k, v) => { const l = sel(); if (!l || !(v > 0)) return; if (S.lock) resize(l, k === 'w' ? v : l.w * v / l.h); else l[k] = lim(v); };
live('size', v => side('w', S2W(v))); live('size-cm', v => side('w', v)); live('hgt', v => side('h', S2W(v))); live('hgt-cm', v => side('h', v)); $('lock').onchange = e => (S.lock = e.target.checked);
$('ratio').onclick = () => { const l = sel(), c = arts.get(l.art).canvas; mark(); l.h = lim(l.w * c.height / c.width); ui(); draw(); }; live('rot', v => sel() && (sel().rot = v * Math.PI / 180)); live('op', v => sel() && (sel().opacity = v));
$('cut').addEventListener('input', () => { const l = sel(), a = l && arts.get(l.art), v = +$('cut').value; if (!a) return; const c = clean(a.src, a.src.naturalWidth || a.src.width, a.src.naturalHeight || a.src.height, v); if (!c) return; const old = a.canvas.height / a.canvas.width; a.cut = v; a.canvas = c; R.del(a.tex); a.tex = R.tex(c, { mip: true, premul: true }); S.layers.forEach(q => { if (q.art === l.art) q.h *= c.height / c.width / old; }); ui(); draw(); });
[...$('shape').children].forEach((b, i) => (b.onclick = () => { S.depth = PARTS[S.part][2] * SHAPES[i]; showForm(); surface(); }));
$('auto').onclick = () => { [, , S.depth, S.ai] = PARTS[S.part]; S.rel = 1; showForm(); volume(); };
$('depth').oninput = e => { showForm(); S.depth = +e.target.value; surface(); }; $('ai').oninput = e => { showForm(); const was = S.ai > 0; S.ai = +e.target.value; was !== S.ai > 0 ? volume() : surface(); }; $('rel').oninput = e => { showForm(); S.rel = +e.target.value; surface(); };
$('zk').append(...Object.entries(PARTS).map(([k, v]) => new Option(v[0], k))); $('zk').onchange = e => { S.zk = e.target.value; }; $('zsize').oninput = e => { S.bs = +e.target.value; editor(); }; $('z-done').onclick = () => tool('zone'); $('z-undo').onclick = () => { if (zh.length) { ph.kind = zh.pop(); listZones(); editor(); ui(); draw(); } };
const colors = () => { if (!ph) return; S.zones = !S.zones; if (S.zones) S.v3 = false; ui(); draw(); }; $('show-zones').onclick = colors; $('z-toggle').onclick = () => { S.zbox = !S.zbox; ui(); }; $('t-zone').onclick = () => tool('zone');
$('swap').onclick = () => { const back = ph.zones.some(z => z.part === 'schiena'); ph.kind = back ? G.frontView(ph.kind, ph.gm, ...g.grid) : G.backView(ph.kind); S.zones = true; zoneKey = ''; fixParts(); };
$('age').append(...AGES.map(([n], i) => { const b = document.createElement('button'); b.textContent = n; b.onclick = () => { mark(); S.age = i; ui(); draw(); }; return b; }));
$('undo').onclick = () => step(past, next); $('redo').onclick = () => step(next, past);
$('flip').onclick = () => { mark(); sel().flip = !sel().flip; draw(); }; $('del').onclick = () => { if (!sel()) return; mark(); R.del(sel().uvT); S.layers.splice(S.sel, 1); S.sel = S.layers.length - 1; ui(); draw(); };
$('dup').onclick = () => { const l = sel(); mark(); const y = l.y + .08; S.layers.push({ ...l, uvT: null, uv: null, y: onSkin(l.x, y) ? y : l.y, dirty: true }); S.sel = S.layers.length - 1; ui(); draw(); };
$('zin').onclick = () => zoom(1.25); $('zout').onclick = () => zoom(.8); $('fit').onclick = fitView; $('grid').onclick = () => { S.grid = !S.grid; peek = 0; if (S.grid && !sel()) hint('Aggiungi un tatuaggio per vedere la griglia.'); if (S.grid) S.v3 = false; ui(); draw(); };
$('v3d').onclick = () => { if (S.tool) tool(S.tool); S.v3 = !S.v3; hint(S.v3 ? 'Trascina per girare il volume ricostruito dalla foto.' : ''); ui(); draw(); };
{ const b = $('before'), f = v => () => { S.before = v; draw(); }; b.onpointerdown = f(true); for (const k of ['pointerup', 'pointerleave', 'pointercancel', 'blur']) b.addEventListener(k, f(false)); b.onkeydown = e => { if (e.key === ' ' || e.key === 'Enter') f(true)(); }; b.onkeyup = f(false); }
for (const n of ['photo-file', 'photo-file2']) $(n).onchange = async e => { const f = e.target.files[0]; if (f) await openPhoto(f); e.target.value = ''; }; $('tattoo-file').onchange = async e => { const f = e.target.files[0]; if (f) await openTattoo(f); e.target.value = ''; };
async function openFile(f, ok) { const u = URL.createObjectURL(f); try { await ok(await loadImage(u)); } catch (x) { console.error(x); hint('Non riesco ad aprire questo file. Usa JPG, PNG o WebP (le foto HEIC vanno convertite).'); } finally { URL.revokeObjectURL(u); } }
const openPhoto = f => openFile(f, async im => { if (S.v3) S.v3 = false; if (S.tool) tool(S.tool); past.length = next.length = 0; const go = setPhoto(im, true); ph.blob = f; S.layers.forEach(l => { [l.x, l.y] = center(); l.dirty = true; }); ui(); draw(); await go; });
const openTattoo = f => openFile(f, im => { const id = art(im, .08, { blob: f, name: f.name || '' }); if (!id) return hint('Il disegno sembra vuoto.'); lib(); place(id); });
const place = id => { if (!ph) return hint('Stencil aggiunto. Ora carica la foto del cliente.'); const a = arts.get(id); addLayer(id, a.sample !== undefined ? SAMPLES[a.sample][2] : Math.max(1, PARTS[partAt(...center())][1] * .7)); };
stage.addEventListener('dragover', e => e.preventDefault()); stage.addEventListener('drop', e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) (f.type === 'image/png' || f.type === 'image/svg+xml' ? openTattoo : openPhoto)(f); });
/** Offre un file all'utente. Ritorna false se non e' stato salvato. */
async function download(name, b) {
  try { let dl = null; if (window.claude?.use) dl = await window.claude.use('downloads');
    if (dl) await dl.save({ filename: name, data: b }); else if (!window.claude) { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); } else { hint('Il salvataggio non è disponibile in questa vista.'); return false; } return true;
  } catch (x) { console.error(x); hint(x && x.code === 'declined' ? 'File non salvato.' : 'Salvataggio non riuscito.'); return false; }
}
async function exportPhoto() {
  if (!ph) return hint('Carica prima la foto del cliente.'); hint('Preparo l\'immagine…', true); await new Promise(r => setTimeout(r, 30));
  const c = R.export(S.layers.filter(l => l.uvT), g, AGES[S.age][1]), b = await new Promise(r => c.toBlob(r, 'image/jpeg', .95)); draw(); if (await download(api.fileName() + '.jpg', b)) hint(`Immagine pronta, ${c.width} × ${c.height} pixel.`);
}
$('save').onclick = exportPhoto;
const ro = new ResizeObserver(() => { if (ph) fitView(); }); ro.observe(stage);

/* ---------- stencil ---------- */
let demo = [];
function lib() {
  const own = [...arts].filter(([, a]) => a.sample === undefined).map(([id, a]) => { const d = document.createElement('div'), b = document.createElement('button'), x = document.createElement('button'); b.append(thumb(a.canvas)); b.title = a.name; b.setAttribute('aria-label', 'Aggiungi ' + (a.name || 'stencil')); b.onclick = () => place(id); x.className = 'x'; x.textContent = '×'; x.setAttribute('aria-label', 'Togli dal progetto ' + (a.name || 'stencil'));
    x.onclick = () => { if (S.layers.some(l => l.art === id)) return hint('Questo stencil è sulla pelle: rimuovilo prima da lì.'); if (api.inVersions(id)) return hint('Questo stencil è usato in una versione salvata.'); R.del(a.tex); arts.delete(id); past.length = next.length = 0; lib(); ui(); }; d.append(b, x); return d; });
  $('lib').replaceChildren(...own, ...SAMPLES.map(([n], i) => { const b = document.createElement('button'); b.append(thumb(demo[i])); b.setAttribute('aria-label', 'Aggiungi ' + n); b.title = n + ' (esempio)'; b.onclick = () => place([...arts].find(([, a]) => a.sample === i)?.[0] || art(demo[i], .08, { sample: i, name: n })); return b; }));
}

/* ---------- collegamento con i progetti ---------- */
const refs = new WeakMap(); let refN = 0; const ref = o => { if (!o) return 0; if (!refs.has(o)) refs.set(o, ++refN); return refs.get(o); };
const layersOut = () => S.layers.map(({ art, x, y, w, h, rot, flip, opacity }) => ({ art, x, y, w, h, rot, flip, opacity }));
function reset() {
  if (S.tool) tool(''); for (const l of S.layers) R.del(l.uvT); for (const a of arts.values()) R.del(a.tex); arts.clear(); nid = 1; past.length = next.length = 0; ph = null; zoneKey = shown = '';
  const [, , depth, ai] = PARTS.avambraccio; Object.assign(S, { layers: [], sel: -1, age: 1, part: 'avambraccio', depth, rel: 1, ai, cm: null, v3: false, grid: false, zones: false, zbox: false, want: null }); hint(''); $('cal').hidden = true; $('ruler').setAttribute('hidden', '');
}
const api = {
  S, PARTS, hint, download, exportPhoto, tool, fitView, zoom, place, colors, fileName: () => 'prova-tatuaggio', inVersions: () => false, get ph() { return ph; },
  busy: () => !!(act || S.tool || fast || (ph && ph.busy)),
  sig: () => JSON.stringify([layersOut(), S.age, S.part, S.depth, S.rel, S.ai, S.cm, ref(ph && ph.blob), ref(ph && ph.mask), ref(ph && ph.kind), ref(ph && ph.D), [...arts].map(([id, a]) => [id, a.cut])]),
  scanSig: () => ph ? [ref(ph.blob), ref(ph.mask), ref(ph.kind), ref(ph.D)].join() : '',
  work: () => ({ layers: layersOut(), age: S.age, sel: S.sel, params: { part: S.part, depth: S.depth, rel: S.rel, ai: S.ai, cm: S.cm } }),
  arts: () => [...arts].map(([id, a]) => ({ id, cut: a.cut, name: a.name || '', blob: a.blob, ...(a.sample === undefined ? {} : { sample: a.sample }) })),
  photo: async () => ph ? ph.blob ||= await (await fetch('samples/braccio.jpg')).blob() : null,
  scan: () => { if (!ph || ph.busy) return null; const b = new Uint8Array(Math.ceil(ph.mask.length / 8)); ph.mask.forEach((v, i) => { if (v) b[i >> 3] |= 1 << (i & 7); }); return { w: ph.w, h: ph.h, mask: b, kind: ph.kind, D: ph.D || null, v: 3, neck: ph.neck || 0, fixed: !!ph.fixed, sure: ph.sure, how: ph.how, want: S.want }; },
  found: () => ph && ph.zones ? ph.zones.slice(0, 1).map(z => PARTS[z.part][0]).join() : '',
  thumb: async (m = 480) => { if (!ph) return null; for (const l of S.layers) { layerTex(l); if (l.dirty || !l.uvT) wrap(l); } const c = R.export(S.layers, g, AGES[S.age][1], false), k = Math.min(1, m / Math.max(c.width, c.height)), t = canvas(c.width * k, c.height * k), x = t.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, t.width, t.height); draw(); return new Promise(r => t.toBlob(r, 'image/jpeg', .82)); },
  apply: w => { mark(); restore(JSON.stringify({ sel: Math.min(w.sel, w.layers.length - 1), age: w.age, l: w.layers })); },
  /** Mette in lavorazione un progetto. { photo, scan, work, arts, zones }; done finisce insieme al riconoscimento. */
  async load(p) {
    reset(); const read = async b => { const u = URL.createObjectURL(b); try { return await loadImage(u); } finally { URL.revokeObjectURL(u); } }; S.want = p.zones && p.zones.length ? p.zones : null; let lost = 0;
    for (const a of p.arts) { try { const im = a.sample !== undefined ? demo[a.sample] : await read(a.blob); if (!art(im, a.cut, { id: a.id, blob: a.blob, name: a.name, ...(a.sample === undefined ? {} : { sample: a.sample }) })) lost++; } catch (x) { console.warn('Stencil illeggibile', x); lost++; } }
    let done = Promise.resolve(); if (p.photo) { const im = await read(p.photo); done = setPhoto(im, true, { scan: p.scan, params: p.work && p.work.params }); ph.blob = p.photo; }
    if (p.work && ph) { S.age = p.work.age; S.layers = p.work.layers.filter(l => arts.has(l.art)).map(l => ({ ...l, dirty: true })); S.layers.forEach(keepOnSkin); S.sel = Math.min(p.work.sel, S.layers.length - 1); }
    lib(); ui(); draw(); if (lost) hint('Uno stencil del progetto non si apre più.'); return { done };
  },
  async demo() { reset(); setPhoto(await loadImage('samples/braccio.jpg')); ph.how = ''; place(art(demo[0], .08, { sample: 0, name: SAMPLES[0][0] })); const l = sel(); resize(l, 7); l.x -= .02; l.y = .4; l.dirty = true; past.length = 0; lib(); ui(); draw(); },
  reset() { reset(); lib(); ui(); draw(); },
};

/* ---------- avvio ---------- */
initInfo(); addEventListener('keydown', e => { if (S.tool || e.ctrlKey || e.metaKey || e.altKey || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || document.body.classList.contains('home') || document.querySelector('dialog[open]')) return; const id = { g: 'grid', v: 'v3d', f: 'fit' }[e.key.toLowerCase()]; if (id && ph) $(id).click(); else if (e.key.toLowerCase() === 'z') colors(); });
try { R = new Renderer(view); demo = SAMPLES.map(([, f]) => f()); lib(); ui(); await initProjects(api); }
catch (x) { console.error(x); $('home').hidden = true; hint(/WebGL2/.test(x.message) ? 'Questo browser non supporta WebGL2: aggiorna il browser o usa Chrome, Edge o Safari recenti.' : 'Qualcosa non si è avviato: ricarica la pagina.', true); }
window.__app = { S, g, api, get ph() { return ph; }, openPhoto, draw };

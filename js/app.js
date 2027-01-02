import './select.js'; // prima di tutti: i suoi ascolti vengono prima di quelli degli altri menu
import * as G from './geometry.js';
import * as A from './scan.js';
import * as B from './body.js';
import * as Z from './area.js';
import { Renderer } from './render.js';
import { body, rear, camera } from './view3d.js';
import { initPrinter } from './printer.js';
import { stencil } from './stencil.js';
import { pdf } from './report.js';
import { aiBody, aiLook, each, warm } from './body-ai.js';
import { calc } from './calc.js';
import { figure, short, label, pairs, ORDER } from './figure.js';
import { popMenu } from './menu.js';
import { SAMPLES, clean, canvas } from './designs.js';
import { initInfo } from './info.js';
import { initProjects } from './projects.js';
import { initCover } from './cover.js';
import { initNei, tidy as tidyNei } from './nei.js';
import { initStudio } from './studio.js';
import { initChat } from './chat.js';
import { initLibrary } from './library.js';
import { areaEdge, labelEdges, toPath } from './edges.js';
import * as K from './dab.js';
import { Steps } from './steps.js';
import { placeTags } from './tags.js';
import { ring, paths } from './frame.js';
import { initSky, tilt } from './sky.js';
import { SPRING, toast, calm, moto, leave, fly, sheet as paperFx, thumbs, fill, logo } from './motion.js';
import { initSettings } from './settings.js'; import { initSegnala } from './segnala.js'; import { initSheet } from './sheet.js'; import { media, bar, land, wide, tabp, phone, touch, layout, nudge } from './device.js';

const $ = id => document.getElementById(id), view = $('view'), stage = $('stage');
const BG = null, GRID = 384, SEG = 1024, WORK = 1800, WT = 40; // WT: tolleranza consigliata della bacchetta
const nf = (v, d = 1) => v.toLocaleString('it-IT', { minimumFractionDigits: d, maximumFractionDigits: d });
const PARTS = A.PARTS;
const HUE = { schiena: '#3d8bff', petto: '#3d8bff', addome: '#7a5cff', fianco: '#00a7c4', spalla: '#ff7a3d', braccio: '#ffc02e', avambraccio: '#8fd14f', mano: '#19b37d', collo: '#f05fa8', testa: '#b9a3ff', coscia: '#ffc02e', polpaccio: '#8fd14f', piede: '#19b37d' };
const partAt = (x, y) => G.KINDS[ph.kind[Math.min(g.grid[1] - 1, Math.floor(y * g.grid[1])) * g.grid[0] + Math.min(g.grid[0] - 1, Math.floor(x * g.grid[0]))]];
const SHAPES = [.55, 1, 1.4];
const AGES = [['Fresco', { fresh: 1, age: 0, spread: .008 }], ['Guarito', { fresh: 0, age: 0, spread: .022 }], ['5 anni', { fresh: 0, age: .45, spread: .034 }], ['15 anni', { fresh: 0, age: 1, spread: .052 }], ['Stencil', { fresh: 0, age: 0, spread: .008, sten: 1 }]];

let R; const S = { layers: [], sel: -1, age: 1, part: 'avambraccio', depth: 1, rel: 1, cm: null, tool: '', add: true, bs: 36, wt: WT, lock: true, view: { x: 0, y: 0, s: 1 }, tab: 'pelle', v3: false, clay: false, grid: false, before: false };
const g = { grid: [1, 1], perCm: 1, skin: [.4, .25, .18] };
let ph = null, nid = 1; const arts = new Map(); // disegni caricati: id -> {src, cut, canvas, tex}
const sel = () => S.layers[S.sel];
let hintT; const hint = (t, keep, act) => { clearTimeout(hintT); const e = $('hint'); e.back = act?.[0] === 'Annulla'; if (e.back) e.step = hist.past.at(-1); if (t && keep === true && !act && e.children.length === 1 && e.textContent === t && !e.firstChild.inert) return; if (!t) for (const s of [...e.children]) leave(s, { to: 'translateY(10px)' }); else e.replaceChildren(); if (t) { const s = document.createElement('span'); s.textContent = t; if (act) { const b = document.createElement('button'); b.textContent = act[0]; b.onclick = () => { hint(''); act[1](); }; s.append(b); } e.append(s); if (keep !== true) hintT = setTimeout(() => hint(''), keep || (act ? 9000 : 5000)); } }; // keep: true resta, un numero sono i millisecondi; act: [testo, azione]

/* ---------- foto e scansione ---------- */
async function loadImage(src) { const im = new Image(); im.src = src; await im.decode(); return im; }
const fit = (im, m) => { const k = Math.min(1, m / Math.max(im.naturalWidth || im.width, im.naturalHeight || im.height)); const c = canvas((im.naturalWidth || im.width) * k, (im.naturalHeight || im.height) * k), x = c.getContext('2d', { willReadFrequently: m <= SEG }); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, c.width, c.height); return c; };
let turnPhoto = 0; /** Foto a tutta finestra mentre i conti girano a parte: si vede subito, non c'e' un momento vuoto. */
function still(cv) { const c = $('still'); if (!cv) { c.hidden = true; return; } const f = fitBox(cv.width, cv.height); c.width = cv.width; c.height = cv.height; c.getContext('2d').drawImage(cv, 0, 0); Object.assign(c.style, { left: f.x + 'px', top: f.y + 'px', width: cv.width * f.s + 'px', height: cv.height * f.s + 'px' }); c.hidden = false; }
const famOf = o => /^(braccio|gamba|both)$/.test(o.fam) ? o.fam : null, faceOf = o => /^(davanti|dietro)$/.test(o.face) ? o.face : null;
/** Mette la foto in lavorazione. Ritorna { done } quando ci si puo' lavorare; done finisce insieme al riconoscimento. gone: intanto ne e' arrivata un'altra. */
async function setPhoto(im, ai, saved) {
  const turn = ++turnPhoto; S.zones = false; if (S.tool) tool('');
  const full = fit(im, Math.min(R.max, 4096)), work = Math.max(full.width, full.height) <= WORK ? full : fit(full, WORK), sg = fit(work, SEG), w = sg.width, h = sg.height;
  if (!ph) still(work);
  const px = sg.getContext('2d').getImageData(0, 0, w, h).data, k = Math.min(1, Math.sqrt(GRID * GRID * .75 / (w * h))), grid = [Math.round(w * k), Math.round(h * k)]; // stessa quantita' di celle per foto quadrate e panoramiche
  const old = saved && saved.scan, ok = old && old.w === w && old.h === h && old.kind.length === grid[0] * grid[1] && old.mask.length === Math.ceil(w * h / 8), net = ok && old.v === 25 && old.net || undefined, D = ok && old.D && old.D.length === old.kind.length ? old.D : undefined;
  const q = await calc('photo', { px, w, h, gw: grid[0], gh: grid[1], net, D, mask: ok ? Uint8Array.from({ length: w * h }, (_, i) => old.mask[i >> 3] >> (i & 7) & 1) : null, zones: net && !old.fixed ? { fam: famOf(old), face: faceOf(old) } : null }); if (turn !== turnPhoto) return { done: Promise.resolve(), gone: true };
  R.setPhoto(full, work); ph = { W: work.width, H: work.height, w, h, lab: q.lab, px, sg, work, even: q.even, mask: q.mask }; if (net) ph.net = net; if (D) ph.D = D; ph.pre = { ...q, net: ph.net, D: ph.D };
  g.grid = grid; S.cm = null; $('ruler').setAttribute('hidden', ''); $('cal').hidden = true;
  if (saved && saved.params) { const { ai, ...p } = saved.params; if (ai !== undefined) p.depth = p.depth / PARTS[p.part][2]; Object.assign(S, p); } // prima la curvatura era quella di un cilindro, ora 1 = come stimata
  if (ok) { ph.kind = old.kind.map(k => Math.min(k, G.KINDS.length - 1)); ph.fixed = !!old.fixed; ph.hand = !!old.hand; if (old.paint instanceof Int8Array && old.paint.length === ph.kind.length) { ph.paint = old.paint; ph.paintV = 1; } ph.nei = tidyNei(old.nei); ph.fam = famOf(old); ph.face = faceOf(old); ph.sure = old.sure; ph.how = old.how || ''; ph.scan = ''; }
  else ph.how = 'Pelle riconosciuta dal colore.';
  ph.keep = !!saved; S.loading = false; volume(); listZones(); fitView(); still(null); const me = ph; let done = Promise.resolve(); if (ok && !ph.net && old.net && !S.cm) me.was = A.scaleOf({ ...ph, net: old.net }, ...g.grid, S, ph.W); // scala stimata dalla rete di prima
  if (ai && (!ok || !ph.net)) { me.busy = true; sweep(true); done = (async () => { try { await aiScan(ok && (ph.fixed || ph.hand || !/riconosciuta con l'AI/.test(ph.how))); } finally { me.busy = false; if (ph === me) { sweep(false); ui(); draw(); closer(me); } } })(); } // progetto fatto con le reti di prima: si tiene quello che e' stato corretto a mano, il resto si rilegge
  else if (ok && JSON.stringify(old.want || null) !== JSON.stringify(S.want)) { ph.fixed = false; readParts(); mainPart(); volume(); }
  return { done };
}
/** Rilegge la foto da capo. what: skin, zones, all. Le correzioni a mano della parte riletta si perdono: si avvisa prima e dopo si puo' tornare indietro. */
async function rescan(what) {
  const me = ph; if (!me) return hint('Carica prima la foto del cliente.'); if (me.busy) return hint('Sto ancora leggendo la foto.'); if (S.tool) tool('');
  const skin = what !== 'zones', zones = what !== 'skin', lost = [skin && me.hand && 'la pelle', zones && me.fixed && 'le zone'].filter(Boolean); if (lost.length && !await api.ask('Scansiono di nuovo?', `Hai corretto a mano ${lost.join(' e ')}: la nuova scansione riparte dalla foto e toglie quelle correzioni.`, 'Scansiona di nuovo')) return; if (me.shaping) await me.shaping; if (ph !== me) return;
  const t = skin && zones ? 'nuova scansione' : skin ? 'pelle riletta' : 'zone rilette', part = { p: true, r: true }, was = { ...photoOf(part), t, what: part }; if (zones) { me.fixed = false; me.fam = me.demo ? 'braccio' : null; me.face = null; } if (skin) me.hand = false; me.back = null; me.keep = true; me.busy = true; me.scan = ''; ui(); sweep(true);
  try { await Promise.all([aiScan(what === 'zones' && me.hand), new Promise(r => setTimeout(r, calm.matches ? 0 : 900))]); } finally { me.busy = false; sweep(false); } if (ph !== me) return; ui(); draw(); closer(me); hist.add(was); ui(); hint(what === 'skin' ? 'Pelle riletta dalla foto.' : what === 'zones' ? 'Zone rilette dalla foto.' : 'Pelle e zone rilette dalla foto.', false, hist.top() === was ? undoIt : undefined);
}
/** Una luce che attraversa la foto mentre la si legge. Sta sulla foto anche se intanto la si sposta o la si ingrandisce. */
function sweep(on) { sweeping = on; placeSweep(); }
let sweeping = false; function placeSweep() { const e = $('sweep'), on = sweeping && !!ph && !S.v3; if (on) { const v = S.view; Object.assign(e.style, { left: v.x + 'px', top: v.y + 'px', width: ph.W * v.s + 'px', height: ph.H * v.s + 'px' }); } if (e.hidden === on) e.hidden = !on; }
const colorScan = () => G.segment(ph.lab, ph.w, ph.h, ...G.autoSeed(ph.lab, ph.w, ph.h));
/** Rete neurale sul dispositivo: pelle, zone, volume e scala in un colpo solo. Se manca o non vede pelle resta il metodo a colori, con la zona scelta a mano. */
const READING = 'Analizzo la foto…';
async function aiScan(keepSkin) {
  const me = ph; hint(READING, true); me.scan = READING; ui();
  try {
    const o = await aiLook(me.sg, me.work, p => { if (ph === me && p < 1) hint(`Preparo l'AI, solo la prima volta: ${Math.round(p * 100)}%`, true); else if (ph === me) hint(READING, true); }, () => ph === me); if (ph !== me) return;
    hint(READING, true); const was = me.mask, q = await calc('scan', { lab: me.lab, even: me.even, w: me.w, h: me.h, gw: g.grid[0], gh: g.grid[1], o, keep: keepSkin || S.tool === 'mask' ? was : null, zones: zonesNow(me) }, [...new Set(Object.values(o).map(v => v && v.d && v.d.buffer).filter(Boolean))]); if (ph !== me) return;
    me.net = q.net; me.D = q.D; me.scan = ''; const f = q.found && me.mask === was; if (me.mask === was) { me.mask = q.mask; me.pre = q; }
    if (f || me.mask !== q.mask) { me.how = 'Pelle riconosciuta con l\'AI, sul dispositivo.'; } else me.how = 'L\'AI non ha trovato pelle: uso il colore.';
    volume(); if (me.was && !S.cm) { const k = me.was / g.perCm; S.layers.forEach(l => { l.w *= k; l.h *= k; }); } me.was = 0; // la scala stimata e' cambiata: il tatuaggio resta grande uguale sulla foto, cambia il numero dei centimetri
    S.layers.forEach(l => { if (me.keep) keepOnSkin(l); else { [l.x, l.y] = center(); delete l.area; } l.dirty = true; }); if (S.tool === 'mask') showMask();
  } catch (x) { console.warn('AI non disponibile', x); if (ph !== me) return; me.how = 'AI non disponibile qui: uso il colore.'; me.scan = S.want ? '' : 'Riconoscimento delle parti non disponibile: scegli tu la zona.'; if (S.want) { me.kind = limit(me.kind); listZones(); mainPart(); volume(); } }
  hint(''); ui(); draw();
}
/** Secondo sguardo, a foto gia' pronta: mani e piedi piccoli si rileggono ingranditi e la loro forma sostituisce quella vista da lontano; sui pezzi di pelle piccoli si cercano i tatuaggi che da lontano sfuggono. */
const refined = new WeakSet(); // letture che hanno gia' avuto il secondo sguardo
async function closer(me) {
  if (!me.net || !me.kind) return; const [w, h] = g.grid, net = me.net, L = [...B.closeups(me.kind, me.gm, w, h), ...(net.ink ? B.pieces(me.gm, w, h) : [])]; if (!L.length) return refined.add(me.net); let geo = net.geo, ink = net.ink;
  try { const O = await each(L, q => { if (ph !== me || me.net !== net) return null; const c = canvas(Math.round(q.w * me.W), Math.round(q.h * me.H)); c.getContext('2d').drawImage(me.work, -q.x * me.W, -q.y * me.H); return aiBody(c); }); if (ph !== me || me.net !== net) return; for (const [i, q] of L.entries()) { const o = O[i]; if (q.on) geo = B.graft(geo, o.geo, q, w, h); if (ink) ink = B.graftInk(ink, o, q); } } catch (x) { return console.warn('Secondo sguardo saltato', x); }
  me.net = { ...net, geo, ...(ink ? { ink } : {}) }; refined.add(me.net); if (S.tool) return; if (geo !== net.geo && !await reshape()) return; S.layers.forEach(l => { l.dirty = true; }); ui(); draw();
}
/** Zone scelte nella scheda del progetto: le altre passano alla piu' vicina fra quelle. */
function limit(kind) {
  const ok = S.want.map(k => G.KINDS.indexOf(k)), [w, h] = g.grid; if (ok.length < 2) return kind.map(() => ok[0]);
  if (S.want.includes('schiena')) { if (!S.want.some(k => /petto|addome/.test(k))) kind = G.backView(kind); } else if (S.want.some(k => /petto|addome/.test(k)) && !kind.some((k, i) => ph.gm[i] && /petto|addome/.test(G.KINDS[k]))) kind = G.frontView(kind, ph.gm, w, h);
  const good = kind.map(k => ok.includes(k) ? 1 : 0), o = good.some((v, i) => v && ph.gm[i]) ? G.spread(kind, good, ph.gm, w, h) : kind; return o.map(k => ok.includes(k) ? k : ok[0]);
}
function readParts(q) { // voto della rete + forma -> tipo di parte per cella. q: gia' lette dal worker, se famiglia e lato sono ancora quelli
  Object.assign(ph, q && q.fam === (ph.fam ?? null) && q.face === (ph.face ?? null) ? q.out : B.kindsOf(ph.net, ph.gm, ...g.grid, ph.fam, ph.face)); if (S.want) { ph.kind = limit(ph.kind); ph.sure = 1; } listZones();
}
function listZones() { // elenco per il pannello: zone in ordine di grandezza, con il lato del cliente
  const [w, h] = g.grid; ph.kind = G.sweep(ph.kind, ph.gm, w, h); const { at, list } = G.zones(ph.kind, ph.gm, w, h), tot = list.reduce((a, z) => a + z.area, 0), lato = new Float64Array(list.length + 1); ph.at = at; if (ph.left) for (let i = 0; i < at.length; i++) lato[at[i]] += ph.left[i];
  ph.zones = list.filter(z => z.area > tot * .004).map(z => { const part = G.KINDS[z.k]; let side = ''; if (ph.left && /spalla|braccio|mano|coscia|polpaccio|piede/.test(part)) { const v = lato[z.id] / z.area; side = v > .7 ? 's' : v < .3 ? 'd' : ''; } return { ...z, part, side, share: z.area / tot }; }).sort((a, b) => b.area - a.area);
}
const zoneName = z => PARTS[z.part][0] + (z.side ? (/(o|piede)$/i.test(PARTS[z.part][0]) && z.part !== 'mano' ? { s: ' sinistro', d: ' destro' } : { s: ' sinistra', d: ' destra' })[z.side] : '');
/** La zona piu' grande da' la scala e i valori di partenza dei cursori. */
function mainPart() { const k = A.mainPart(ph, ...g.grid); if (k) S.part = k; }
/** Toglie dalla pelle una zona intera dell'elenco. */
function cutZone(z) {
  mark('zona tolta', { p: true });
  const [w, h] = g.grid, back = { mask: ph.mask, kind: ph.kind, fixed: ph.fixed }, cut = ph.at.map((v, i) => { if (v === z.id) return 1; if (ph.gm[i]) return 0; const x = i % w; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (x + a >= 0 && x + a < w && ph.at[i + b * w + a] === z.id) return 1; return 0; }); // con il bordo sottile che resterebbe attorno
  ph.mask = ph.mask.map((v, i) => v && cut[Math.min(h - 1, ((i / ph.w) | 0) * h / ph.h | 0) * w + Math.min(w - 1, (i % ph.w) * w / ph.w | 0)] ? 0 : v); ph.gm = ph.gm.map((v, i) => cut[i] ? 0 : v); S.zones = true; fixParts(back); hint('Zona tolta.', false, undoIt);
}
function fixParts(back = null) { ph.back = back; ph.known = ph.gm; ph.fixed = true; ph.sure = 1; listZones(); mainPart(); return reshape(); }
const zonesNow = me => me.fixed ? null : { fam: me.fam ?? null, face: me.face ?? null };
/** Come volume(), ma i conti lunghi girano a parte: la pelle nuova si vede subito e lo schermo non si ferma. Chi salva o apre uno strumento aspetta ph.shaping. Ritorna false se intanto e' cambiato altro. */
function reshape() {
  const me = ph, { mask } = me; me.soft = G.blur(mask, me.w, me.h, 1, 2); R.setMask(me.soft, me.w, me.h); const run = (async () => {
    for (;;) {
      const { net, D } = me; let q = null; try { q = await calc('cells', { mask, net, D, w: me.w, h: me.h, gw: g.grid[0], gh: g.grid[1], zones: net ? zonesNow(me) : null }); } catch (x) { console.warn('Volume in pagina', x); }
      const gone = ph !== me || me.mask !== mask; if (!gone && (me.net !== net || me.D !== D)) continue; // il secondo sguardo ha rifinito la lettura mentre si calcolava: si rifa' con quella nuova
      if (me.shaping === run) me.shaping = null; if (gone) return false; if (q) me.pre = { ...q, mask, net, D }; volume(); S.layers.forEach(keepOnSkin); return true;
    }
  })(); return me.shaping = run;
}
function volume() { // maschera -> volume
  if (!ph) return;
  const [w, h] = g.grid, kinds = ph.pre && ph.pre.mask === ph.mask && ph.pre.net === ph.net && ph.pre.kinds; ph.soft = ph.pre && ph.pre.mask === ph.mask ? ph.pre.soft : G.blur(ph.mask, ph.w, ph.h, 1, 2); R.setMask(ph.soft, ph.w, ph.h);
  const ready = ph.pre && fits(ph.pre) ? ph.pre : null; A.cells(ph, w, h); ph.rel = null; ph.calc = ready || { mask: ph.mask, net: ph.net, D: ph.D, soft: ph.soft, cells: Object.fromEntries(CELLS.map(k => [k, ph[k]])), kinds: null };
  let c = 0, s = [0, 0, 0]; for (let i = 0; i < ph.mask.length; i += 3) if (ph.mask[i]) { c++; for (let j = 0; j < 3; j++) s[j] += Math.pow(ph.px[i * 4 + j] / 255, 2.2); }
  g.skin = s.map(v => Math.max(.01, v / Math.max(c, 1))); { const was = ph.known; ph.known = ph.gm; if (ph.net && !ph.fixed) { readParts(kinds); mainPart(); } else if (!ph.kind) { ph.kind = new Uint8Array(w * h).fill(G.KINDS.indexOf(S.part)); listZones(); } else if (was) { { ph.kind = G.spread(ph.kind, was, ph.gm, w, h); listZones(); } mainPart(); } }
  if (c < 60) hint('Non riconosco la pelle: premi "Correggi pelle" e toccala con la bacchetta.', true);
  surface();
}
let probe = null; const gridLayer = () => sel() || (probe ||= (([x, y]) => ({ x, y, w: 6, h: 6, rot: 0, flip: false, dirty: true }))(center())); // senza tatuaggi la griglia parte dal centro della pelle
function surface() {
  if (!ph) return;
  const [w, h] = g.grid; g.perCm = A.scaleOf(ph, w, h, S, ph.W); A.solid(ph, w, h, S, g.perCm); ph.mesh = false; probe = null;
  { const [w, h] = g.grid, W = Math.round(w / 2), H = Math.round(h / 2); ph.lo = { grid: [W, H], pick: a => { const o = new Uint8Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) o[y * W + x] = a[Math.min(h - 1, y * 2) * w + Math.min(w - 1, x * 2)]; return o; }, m: new Int32Array(W * H), v: new Float32Array(W * H) }; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = Math.min(h - 1, y * 2) * w + Math.min(w - 1, x * 2), o = y * W + x; ph.lo.m[o] = ph.parts[i]; ph.lo.v[o] = ph.vol[i] / 2; } }
  S.layers.forEach(l => l.uvT && keepOnSkin(l)); S.layers.forEach(l => (l.dirty = true)); ui(); draw();
}
const onSkin = (x, y) => { const [w, h] = g.grid, X = Math.floor(x * w), Y = Math.floor(y * h); return X >= 0 && Y >= 0 && X < w && Y < h && ph.gm[Y * w + X] > 0; };
function center() { const [w, h] = g.grid; let b = -1, k = 0; for (let i = 0; i < ph.base.length; i++) { const x = i % w / w - .5, y = ((i / w) | 0) / h - .5, v = ph.thick[i] / ph.r * .5 + ph.base[i] / ph.r * .5 - 1.6 * (x * x + y * y); if (ph.gm[i] && v > b) { b = v; k = i; } } return [(k % w + .5) / w, (((k / w) | 0) + .5) / h]; }
/* Area del corpo di un disegno: da li' non esce. l.area = nome dell'area, oppure Z.ALL per tutto il corpo. */
const cellAt = (x, y) => Math.floor(y * g.grid[1]) * g.grid[0] + Math.floor(x * g.grid[0]);
function areasOf() { if (ph.aKey?.[0] !== ph.kind || ph.aKey[1] !== ph.gm || ph.aKey[2] !== ph.parts || ph.aKey[3] !== !!ph.fixed) { const [w, h] = g.grid, { at } = G.zones(ph.kind, ph.gm, w, h); ph.areas = Z.areas(ph.kind, ph.gm, w, h, ph.left, Z.seams(at, ph.parts, ph.even, w, h, ph.w, ph.h), !!ph.fixed); ph.aKey = [ph.kind, ph.gm, ph.parts, !!ph.fixed]; } return ph.areas; }
const areaAt = (x, y) => { const i = cellAt(x, y), A = areasOf(); return A.at[i] ? Z.areaAt(A, A.at[i], ph.kind[i]) : null; };
/* Se il riconoscimento e' incerto (primi piani difficili) si parte da tutto il corpo: meglio non tagliare il disegno su un confine sbagliato. */
function areaOf(l) { if (l.area === Z.ALL) return null; const A = areasOf(); let e = A.list.find(e => e.id === l.area); if (!e && onSkin(l.x, l.y)) { e = ph.net && !ph.fixed && ph.sure < .6 ? null : areaAt(l.x, l.y); l.area = e ? e.id : Z.ALL; } return e || null; }
const areaMask = e => { if (!e) return ph.gm; if (!e.on) { const [w, h] = g.grid, m = Uint8Array.from(ph.areas.at, z => z && e.zones.has(z) ? 1 : 0); e.raw = m; e.on = Z.snap(m, ph.gm, w, h, Math.round(Math.max(4, Math.min(w / 24, 1.8 * g.perCm))), ph.even, ph.w, ph.h, ph.vol); } return e.on; };
/* Dove puo' stare il centro: solo le zone che danno il nome all'area. */
const homeMask = e => { if (!e) return ph.gm; if (!e.in) { const on = areaMask(e); e.in = Uint8Array.from(ph.areas.at, (z, i) => z && on[i] && e.home.has(z) ? 1 : 0); if (!e.in.includes(1)) e.in = on; } return e.in; };
const inArea = (l, x, y) => onSkin(x, y) && homeMask(areaOf(l))[cellAt(x, y)] > 0;
const nearIn = (l, x, y) => { const [w, h] = g.grid, k = Z.nearest(homeMask(areaOf(l)), w, h, x * w - .5, y * h - .5); return k < 0 ? null : [(k % w + .5) / w, (((k / w) | 0) + .5) / h]; };
/** Sposta il centro del disegno; se il punto e' fuori dalla sua area segue il bordo. */
function moveTo(l, x, y) { if (!inArea(l, x, y)) { const p = !S.v3 && nearIn(l, x, y); if (!p) return; [x, y] = p; } l.x = x; l.y = y; l.dirty = true; }
/** Sposta il disegno su una zona del corpo (elemento di ph.zones), nel suo punto piu' largo. */
function toZone(l, z) { const e = z && areasOf().list.find(e => e.home.has(z.id)); if (!l || !z) return; setArea(l, e ? e.id : Z.ALL, null, homeMask(e || null).map((v, i) => v && ph.at[i] === z.id ? 1 : 0)); }
/** Cambia area; p: punto dove appoggiarlo, altrimenti il punto piu' largo dell'area o di only. */
function setArea(l, id, p, only) { mark('parte del corpo'); l.area = id; l.dirty = true; if (p && inArea(l, ...p)) [l.x, l.y] = p; else if (only || !inArea(l, l.x, l.y)) { const [w, h] = g.grid, m = only && only.includes(1) ? only : homeMask(areaOf(l)), d = G.edgeDistance(m, w, h); let b = -1, k = -1, X = 0, Y = 0, c = 0; for (let i = 0; i < m.length; i++) if (m[i]) { X += i % w; Y += (i / w) | 0; c++; } X /= c; Y /= c; for (let i = 0; i < m.length; i++) if (m[i]) { const v = Math.min(d[i], w) - .15 * Math.hypot(i % w - X, ((i / w) | 0) - Y); if (v > b || k < 0) { b = v; k = i; } } if (k >= 0) [l.x, l.y] = [(k % w + .5) / w, (((k / w) | 0) + .5) / h]; } S.rest = false; flash(); ui(); draw(); }
let veilT = 0; const flash = () => { veilT = performance.now() + 1300; setTimeout(draw, 1350); }; // mostra per un attimo l'area scelta
function keepOnSkin(l) { if (ph && !inArea(l, l.x, l.y)) { const p = nearIn(l, l.x, l.y); [l.x, l.y] = p || center(); } }
let peek = 0, peekT = 0; const gridOn = () => S.grid || peek; // la griglia appare da sola mentre si regola la forma
/** Compare un attimo attorno al disegno, che resta leggibile, e sfuma da sola. */
const showForm = () => {
  let t = 0, was = 0; const from = peek, up = 140, hold = 620, out = 420; cancelAnimationFrame(peekT);
  const step = () => { const n = performance.now(); if (was) t += Math.min(50, n - was); was = n; if (t > up + hold + out) { peek = 0; return draw(); } peek = calm.matches ? 1 : t < up ? Math.max(from, t / up) || .01 : t < up + hold ? 1 : 1 - (t - up - hold) / out; draw(); peekT = requestAnimationFrame(step); }; step(); // il tempo va a fotogrammi: se il primo calcolo e' lento la griglia si vede lo stesso
};
const gridNow = () => S.grid ? 1 : peek * .7, holeNow = l => !l ? 0 : S.grid ? .55 : 1;
let fast = false, fastT = 0; const settle = () => { clearTimeout(fastT); if (fast) { fast = false; S.layers.forEach(l => { if (l.grid === ph.lo.grid) l.dirty = true; }); draw(); } }, quick = ms => { fast = true; clearTimeout(fastT); if (ms) fastT = setTimeout(settle, ms); };
/** Quanto inchiostro lascia passare ogni cella: netto dove il corpo finisce o la foto ha un bordo, sfumato dove la pelle continua in un'altra area e il disegno verrebbe tagliato a meta'. */
function shade(l, P, me, M, w, h, k) {
  const on = Uint8Array.from(l.off, (v, i) => v || l.uv[i * 2] !== l.uv[i * 2] ? 0 : 1), E = ph.net?.edge, H = k > 1 ? ph.lo.v : ph.vol, A = arts.get(l.art), cut = Z.rim(on, P.map(v => v === me ? 1 : 0), w, h); if (!cut) return Z.fade(on, P, w, h);
  const c = Math.cos(l.rot), s = Math.sin(l.rot), f = l.flip ? -1 : 1, q = g.perCm; if (A && !A.low) { const t = canvas(48, 48), x = t.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(A.canvas, 0, 0, 48, 48); A.low = G.blur(Float32Array.from({ length: 2304 }, ((d) => (_, i) => d[i * 4 + 3] / 255)(x.getImageData(0, 0, 48, 48).data)), 48, 48, 2, 2); }
  const open = new Float32Array(w * h); for (const i of cut) { const u = l.uv[i * 2] / q, v = l.uv[i * 2 + 1] / q; if (u !== u) continue; const X = Math.floor((f * (c * u + s * v) / l.w + .5) * 48), Y = Math.floor(((c * v - s * u) / l.h + .5) * 48); if (X < 0 || Y < 0 || X > 47 || Y > 47) continue;
    const x = i % w, y = (i / w) | 0, e = E ? E.d[Math.min(E.h - 1, y * E.h / h | 0) * E.w + Math.min(E.w - 1, x * E.w / w | 0)] / 32 : 1; let j = 0; for (const o of [x ? i - 1 : i, x < w - 1 ? i + 1 : i, y ? i - w : i, y < h - 1 ? i + w : i]) if (P[o] === me) j = Math.max(j, Math.abs(H[o] - H[i])); open[i] = Math.min(1, (A ? A.low[Y * 48 + X] : 1) * 4) * (1 - .5 * Math.min(1, Math.max(0, (e - 4) / 5))) * (1 - Math.min(1, Math.max(0, (j - 2) / 2))); }
  return Z.fade(on, P, w, h, Math.max(2, Math.min(w / 30, 1.2 * q / k)), open, cut);
}
function wrap(l) {
  keepOnSkin(l); // il centro sta sempre nella sua area
  // mentre si trascina basta mezza risoluzione; al rilascio si ricalcola fine
  const lo = fast && ph.lo, [w, h] = l.grid = lo ? lo.grid : g.grid, k = lo ? 2 : 1, need = Math.hypot(l.w, l.h) / 2 * g.perCm * 1.12 * (S.reach || 1) + 14;
  const P = lo ? lo.m : ph.parts, me = ph.parts[cellAt(l.x, l.y)], e = areaOf(l), M = e && (lo ? e.lo ||= lo.pick(areaMask(e)) : areaMask(e)); // il tatuaggio resta sulla parte del corpo toccata
  l.uv = G.tattooMap(lo ? lo.v : ph.vol, P.map((v, i) => v === me && (!M || M[i]) ? 1 : 0), w, h, l.x * w - .5, l.y * h - .5, gridOn() ? 1e4 : need / k, Math.min(Math.hypot(l.w, l.h) * .3 * g.perCm, g.grid[0] / 3) / k, { w: l.w * (S.reach || 1) * g.perCm / k, h: l.h * (S.reach || 1) * g.perCm / k, rot: l.rot }); if (lo) for (let i = 0; i < l.uv.length; i++) l.uv[i] *= 2;
  l.reach = gridOn() ? 1e4 : need; l.off = P.map((v, i) => v !== me || M && !M[i] ? 1 : 0); l.uvT = R.uvTexture(l.uv, w, h, l.uvT, shade(l, P, me, M, w, h, k)); l.dirty = false;
}

/* ---------- tatuaggi ---------- */
function art(src, cut, more = {}) { const c = clean(src, src.naturalWidth || src.width, src.naturalHeight || src.height, cut); if (!c) return null; const id = more.id || nid; nid = Math.max(nid, id) + 1; arts.set(id, { ...more, src, cut, canvas: c, tex: R.tex(c, { mip: true, premul: true }) }); return id; }
function addLayer(aid, cm) { if (!ph) return hint('Carica prima la foto del cliente.'); const c = arts.get(aid).canvas, [x, y] = center(); mark('disegno aggiunto'); S.zones = false; const [lw, lh] = G.fitSize(cm, cm * c.height / c.width); S.layers.push({ art: aid, x, y, w: lw, h: lh, rot: 0, flip: false, opacity: .94, dirty: true, born: calm.matches ? 0 : performance.now() }); S.sel = S.layers.length - 1; S.rest = false; ui(); draw(); lay(sel()); }
/** Posa del foglio da stencil: si appoggia, si stacca, resta la traccia viola e poi arriva l'inchiostro. */
function lay(l) { if (!l || S.v3 || !l.born) return; const [x, y] = toScreen(l.x, l.y), k = S.view.s * ph.W / g.grid[0] * g.perCm, ms = paperFx($('paper'), arts.get(l.art).canvas, { x, y, w: l.w * k, h: l.h * k, rot: l.rot, flip: l.flip }); if (ms) { l.born += ms; l.dry = l.born + 420; } }
const layerTex = l => { l.tex = arts.get(l.art).tex; };
/* ---------- annulla e ripeti ---------- */
/* Un passo tiene sempre tatuaggi, misure e forma. Pelle e zone (p), nei (n) e versioni (v) solo se sono loro a cambiare: la lettura automatica le aggiorna anche da sola, e annullare uno spostamento non deve toccarle. */
const CELLS = ['gm', 'parts', 'thick', 'r', 'pad', 'base', 'net3d'], SKIN = ['mask', 'kind', 'gm', 'fixed', 'hand', 'fam', 'face', 'sure', 'how', 'back', 'left', 'paint'], bin = new Map(); // bin: disegni tolti dal vassoio, che si possono ancora riprendere
const fits = q => q.mask === ph.mask && q.net === ph.net && q.D === ph.D, knobs = () => ({ age: S.age, depth: S.depth, rel: S.rel, cm: S.cm, ...cover?.knobs() }), flat = o => JSON.stringify(o);
const photoOf = what => ({ l: flat(layersOut()), sel: S.sel, m: knobs(), cuts: [...arts].map(([id, a]) => [id, a.cut]), bin: [...bin.keys()], ...(what.p && ph ? { p: { ...Object.fromEntries(SKIN.map(k => [k, ph[k]])), calc: ph.calc } } : {}), ...(what.r ? { r: { net: ph.net, D: ph.D } } : {}), ...(what.n && ph ? { n: ph.nei } : {}), ...(what.v ? { v: api.versions?.() } : {}) });
/** Stessa pelle, stesse zone: conta quello che si vede, non se e' lo stesso elenco. Niente vale come tutto zero. */
function sameSkin(a, b) { if (a === b) return true; const n = (a || b).length; for (let i = 0; i < n; i++) if ((a ? a[i] : 0) !== (b ? b[i] : 0)) return false; return true; }
const idle = e => e.l === flat(layersOut()) && flat(e.m) === flat(knobs()) && e.bin.join() === [...bin.keys()].join() && e.cuts.every(([id, c]) => !arts.has(id) || arts.get(id).cut === c) && (!e.p || ['mask', 'kind', 'paint'].every(k => sameSkin(e.p[k], ph[k]))) && (!('n' in e) || e.n === ph.nei || e.n?.length === ph.nei?.length && flat(e.n) === flat(ph.nei)) && (!('v' in e) || e.v === api.versions());
function setLayers(l, n) { S.layers.forEach(l => R.del(l.uvT)); S.layers = l.map(l => ({ ...l, dirty: true })); S.layers.forEach(keepOnSkin); S.sel = Math.min(n, S.layers.length - 1); }
function give(e) {
  for (const id of bin.keys()) if (!e.bin.includes(id)) { const a = bin.get(id); bin.delete(id); a.tex = R.tex(a.canvas, { mip: true, premul: true }); arts.set(id, a); } for (const id of e.bin) if (arts.has(id)) discard(id); { const L = [...arts].sort((a, b) => a[0] - b[0]); arts.clear(); for (const [id, a] of L) arts.set(id, a); } for (const [id, c] of e.cuts) if (arts.has(id) && arts.get(id).cut !== c) recut(arts.get(id), c);
  const { laser, pick, ...m } = e.m, was = [S.depth, S.rel, S.cm], per = g.perCm; Object.assign(S, m);
  if (e.p) { const { calc: c, ...q } = e.p, ink = q.paint !== ph.paint; Object.assign(ph, q, e.r); ph.known = q.gm; ph.pre = c ? { ...c } : null; volume(); Object.assign(ph, { kind: q.kind, gm: q.gm, known: q.gm, fixed: q.fixed, sure: q.sure }); listZones(); zoneKey = ''; if (ink) ph.paintV = (ph.paintV || 0) + 1; if (ink && ph.net) cover.reread(); if (e.r && ph.net && !refined.has(ph.net)) closer(ph); } else if (ph && (was[0] !== S.depth || was[1] !== S.rel || was[2] !== S.cm)) surface();
  if (was[2] !== S.cm) api.onScale?.(per / g.perCm); if ('n' in e) nei.put(e.n); if ('v' in e) api.setVersions(e.v); setLayers(JSON.parse(e.l), e.sel); cover?.setKnobs(laser, pick); S.rest = false; lib(); ui(); draw();
}
const hist = new Steps({ take: photoOf, give, idle }), mark = (t = 'modifica', what, tag) => { if ($('hint').back) hint(''); const e = hist.mark(t, what, tag); lean(); queueMicrotask(arrows); return e; }; // l'avviso con Annulla vale solo per l'ultima cosa fatta
/** I conti gia' pronti pesano: si tengono per gli ultimi passi, per gli altri si rifanno. */
const lean = () => { for (const q of [hist.past, hist.next]) q.filter(e => e.p).slice(0, -5).forEach(e => { e.p.calc = null; }); };
const forget = () => { hist.clear(); bin.clear(); };
let going = null; /** Le frecce in alto e Ctrl+Z: dentro uno strumento tornano indietro di una passata, fuori dell'ultima cosa fatta. Un passo alla volta, anche premendo in fretta. */
function back(redo) { if (act) return; if (held()) { T.step(redo); editor(); ui(); return draw(); } const p = going ? going.then(() => one(redo)) : one(redo); if (p) { const q = going = Promise.resolve(p).catch(x => console.warn('Annulla', x)).then(() => { if (going === q) going = null; }); } }
function one(redo) {
  const me = ph, e = hist.top(redo); if (!e) return ui(); if (e.p && ph.busy) return hint('Sto ancora leggendo la foto.'); const again = () => ph === me && !held() ? one(redo) : null, go = () => { hist.step(redo); lean(); ui(); hint(`${redo ? 'Ripetuto' : 'Annullato'}: ${e.t}.`, 2600); };
  const wait = ph && (ph.closing || ph.shaping); if (wait) return Promise.resolve(wait).then(again); const c = e.p?.calc, { net, D } = e.r || ph || {}; if (!e.p || c && c.mask === e.p.mask && c.net === net && c.D === D) return go();
  const { mask, fixed, fam = null, face = null } = e.p; return calc('cells', { mask, net, D, w: ph.w, h: ph.h, gw: g.grid[0], gh: g.grid[1], zones: net && !fixed ? { fam, face } : null }).then(q => { e.p.calc = { ...q, mask, net, D }; }, x => console.warn('Volume in pagina', x)).then(() => { if (ph === me && !held() && hist.top(redo) === e) go(); }); // senza i conti pronti si fanno a parte: lo schermo non si ferma
}
/** Il pulsante Annulla dei messaggi: vale solo per la cosa appena fatta. Se non ha cambiato niente non tocca quelle prima. */
const undoIt = ['Annulla', () => { if (hist.top() === $('hint').step) back(); }];
/* Passi dentro uno strumento: qui una passata di pennello e' un passo. Uscendo, la correzione intera diventa un passo solo. */
const TOOL = { mask: ['correzione della pelle', { p: true }], zone: ['zone corrette', { p: true }], ink: ['tatuaggio presente corretto', { p: true }], neo: ['nei segnati', { n: true }] }, held = () => !!TOOL[S.tool]; let start = null;
const T = new Steps({ max: 25, take: () => S.tool === 'mask' ? { mask: ph.mask, cov: covOf === ph.mask ? cov.slice() : null, reread } : S.tool === 'neo' ? { nei: ph.nei } : S.tool === 'ink' ? { paint: ph.paint } : { kind: ph.kind, mask: ph.mask, gm: ph.gm },
  give: e => { if (S.tool === 'mask') { ph.mask = e.mask; reread = e.reread; if (e.cov) { cov = e.cov; covOf = e.mask; } lastWand = null; showMask(); } else if (S.tool === 'neo') nei.put(e.nei); else if (S.tool === 'ink') { ph.paint = e.paint; cover.overlay(true); } else { Object.assign(ph, { kind: e.kind, mask: e.mask, gm: e.gm }); listZones(); } } });
const hold = () => { start ||= { ...photoOf(TOOL[S.tool][1]), t: TOOL[S.tool][0], what: TOOL[S.tool][1] }; T.mark(); arrows(); };
/** Chiude la fila dello strumento. Vero se qualcosa e' cambiato; altrimenti si torna proprio a com'era. */
function commit(was) { const e = start, on = T.past.length > 0; start = null; T.clear(); if (!e) return false; if (on) { hist.add(e); lean(); return true; } if (e.p) { const { mask, kind, gm, paint } = e.p; Object.assign(ph, { mask, kind, gm, paint }); if (was === 'zone') listZones(); } return false; }
function arrows() {
  const on = held() ? T : hist, word = (w, e, k) => w + (e?.t ? ': ' + e.t : '') + ` (${k})`; for (const [u, r] of [['undo', 'redo'], ['e-undo', 'e-redo'], ['z-undo', 'z-redo'], ['n-undo', 'n-redo']]) { const a = on.can(false), b = on.can(true); $(u).disabled = !a; $(r).disabled = !b; $(u).title = word('Annulla', a, 'Ctrl+Z'); $(r).title = word('Ripeti', b, 'Ctrl+Maiusc+Z'); }
}

/* ---------- disegno ---------- */
let cover = null, nei = null, studio = null, chat = null, shelf = null, raf = 0; const draw = () => { raf ||= requestAnimationFrame(paint); };
const dpr = () => Math.min(2, devicePixelRatio || 1);
function paint() {
  raf = 0; if (wet && ph) patchMask(); const D = dpr(), W = Math.round(stage.clientWidth * D), H = Math.round(stage.clientHeight * D); if (view.width !== W || view.height !== H) { view.width = W; view.height = H; }
  if (!ph) { R.clear(BG); for (const n of ['handles', 'zones', 'tags']) $(n).hidden = true; placeBar(null); placeArea(); $('veil').classList.remove('on'); $('frame').setAttribute('hidden', ''); placeSweep(); return; }
  for (const l of S.layers) { layerTex(l); if (l.dirty || (gridOn() && l.reach < 1e4 && l === sel()) || l.reach < Math.hypot(l.w, l.h) / 2 * g.perCm) wrap(l); }
  { let more = false; for (const l of S.layers) if (l.born) { l.fade = Math.min(1, Math.max(0, (performance.now() - l.born) / 240)); if (l.dry) { const q = AGES[S.age][1], k = Math.min(1, Math.max(0, (performance.now() - l.dry) / 700)), e = k * k * (3 - 2 * k); l.look = { ...q, sten: 1 + ((q.sten || 0) - 1) * e }; if (k < 1) more = true; else { l.dry = 0; delete l.look; } } if (l.fade < 1) more = true; else if (!l.dry) l.born = 0; } if (more) draw(); } // un disegno appena messo appare in un quarto di secondo
  if (S.v3 && !ph.mesh) { ph.mesh = true; R.setMesh(body(ph, ...g.grid), ...g.grid); R.setRear(rear(ph, ...g.grid), ...g.grid); } // prima dei disegni: la misura sullo schermo viene dal modello
  const plain = S.before || S.tool === 'mask' || S.tool === 'ink' || S.tool === 'neo', look = AGES[S.age][1], room = act || fast ? 1.6e6 : 6e6, hi = plain || S.v3 && S.clay && !S.layers.length ? [] : R.patches(S.layers, g, look, S.v3 ? R.scale3(cam.c, g, W, H) * g.grid[0] / ph.W : S.view.s * D, { room, one: S.v3 }), t = plain ? R.photo : hi.length ? R.alt || R.photo : R.compose(S.layers, g, look).tex, bg = BG, l = sel(); // con i pezzi fitti il resto e' la foto com'e'
  for (const l of S.layers) delete l.fade; const q = gridOn() ? gridLayer() : l; if (q && q !== l && (q.dirty || !q.uvT)) wrap(q);
  if (S.v3) { const more = cam.step(performance.now()); R.draw3d(S.clay && !S.layers.length ? R.photo : t, cam.c, q, g, { clay: S.clay, grid: gridNow(), hole: holeNow(l), box: l && act && act.t === 'move', hi }); if (more) draw(); }
  else R.draw(t, { x: S.view.x * D, y: S.view.y * D, s: S.view.s * D }, q, g, { bg, hi, grid: S.before ? 0 : gridNow(), hole: holeNow(l), tint: S.tool === 'mask' || (S.side && S.tab === 'pelle' && now === 'edit' && !S.before) });
  { const on = S.split && !S.v3 && !S.tool && !S.zones && !S.before && S.layers.length; $('cmp').hidden = !on; if (on) { const X = S.split * stage.clientWidth; R.draw(R.photo, { x: S.view.x * D, y: S.view.y * D, s: S.view.s * D }, null, g, { cut: X * D }); $('cmp').style.transform = `translateX(${X}px)`; $('cmp').setAttribute('aria-valuenow', Math.round(S.split * 100)); } }
  placeArea(); placeHandle(); placeZones(); placeVeil(); placeSweep(); if (S.tool === 'ruler' && S.line) drawRuler(...S.line); cover?.tick(); nei?.tick();
}
/** Porta l'inquadratura a v con un movimento breve; ogni altro gesto lo interrompe. */
let glide = 0, ride = null; const halt = () => { glide++; ride = null; }; function moveView(v, ms = 200) { const a = { ...S.view }, t0 = performance.now(), me = ++glide; if (calm.matches || !a.s) { S.view = v; return draw(); } let last = null; ride = { to: v, at: S.view }; const f = () => { if (me !== glide || (last && S.view !== last)) return; const t = Math.min(1, (performance.now() - t0) / ms), k = 1 - (1 - t) ** 3, s = a.s * (v.s / a.s) ** k, q = Math.abs(v.s - a.s) < 1e-6 ? k : (s - a.s) / (v.s - a.s); S.view = last = ride.at = { s, x: a.x + (v.x - a.x) * q, y: a.y + (v.y - a.y) * q }; paint(); if (t < 1) requestAnimationFrame(f); else ride = null; }; f(); }
/** Telefono in piedi: quanto copre dal basso il pannello aperto (o quello del cover-up, con il vassoio sopra). */
const below = () => { if (!phone()) return 0; if (asked && !S.side && now === 'edit') return $('old-card').offsetHeight + $('dock').offsetHeight; const q = boxNow(), h = q && q.size(); return h ? h + (q === cvBox ? Math.max(0, $('tray').offsetHeight - 20) : $('dock').offsetHeight) : 0; };
/** Il pannello che adesso sta sopra la foto. */
const boxNow = () => now === 'cover' ? cvBox : S.side ? sideBox : bar() || land() ? editBox : null;
/** Telefono e tablet: la parte di schermo che la foto ha a disposizione quando non c'e' niente di aperto. Non dipende dai pannelli: aprirli non cambia mai la misura della foto. */
const frame = () => { const w = stage.clientWidth || innerWidth, h = stage.clientHeight || innerHeight; return land() ? { l: 66, t: 4, r: w - 80, b: h - 4 } : wide() ? { l: 112, t: 0, r: w - 142, b: h } : { l: 0, t: tabp() ? 76 : 64, r: w, b: h - 148 }; };
/** La parte di foto che resta scoperta con il pannello aperto adesso. */
function free() { const f = frame(), q = boxNow(), h = q ? q.size() : 0; if (!h) return f; if (phone()) return { ...f, b: Math.min(f.b, stage.clientHeight - below() - 8) }; if (q.low()) return f; const c = q === cvBox ? $('p-cover') : q === sideBox ? $('side') : $('edit'), x = c.offsetLeft + (q === sideBox ? $('left').offsetLeft : 0), b = c.offsetTop + (q === sideBox ? $('left').offsetTop : 0) + c.offsetHeight, over = { l: x - 8, r: x + c.offsetWidth + 8, t: b - h - 8, b }; return q.right() ? { ...f, r: Math.min(f.r, over.l), over } : { ...f, l: Math.max(f.l, over.r), r: land() ? stage.clientWidth - 8 : f.r, over }; }
/** Foto intera e piu' grande possibile: di solito viene da un telefono, quindi verticale, e occupa tutta l'altezza fra le due colonne di comandi. */
function fitBox(W, H) { const w = stage.clientWidth || innerWidth, q = stage.clientHeight || innerHeight; if (bar() || land()) { const f = frame(), s = Math.min((f.r - f.l) / W, (f.b - f.t) / H); return { s, x: (f.l + f.r - W * s) / 2, y: (f.t + f.b - H * s) / 2 }; } const s = Math.min(Math.max(w - 272, w * .7) / W, q / H); return { s, x: shiftX(w, W * s), y: (q - H * s) / 2 }; }
/** Foto al centro, scostata quanto basta per lasciare posto al pannello aperto e alla scheda del tatuaggio. */
function shiftX(w, W) { const by = S.side && !wide(), L = now === 'cover' ? 24 : by ? 468 : 128, E = w - (now === 'cover' ? 384 : 172), mid = (w - W) / 2; if (now === 'cover') return Math.max(Math.min(L, E - W), Math.min((L + E - W) / 2, Math.max(L, E - 316 - W))); const x = Math.min(mid, Math.max(L, E - 316 - W)); return by ? Math.max(x, Math.min(L, E - W)) : x; }
let fitted = null; function fitView() { if (!ph) return; halt(); S.view = fitBox(ph.W, ph.H); fitted = { ...S.view }; slid = null; if (touch() && !S.v3) { const v = moved4(S.view); if (v) { slid = { from: fitted, to: v }; S.view = { ...v }; } } draw(); }
/* Telefono e tablet: aprendo un pannello la foto resta grande uguale e scivola solo quanto serve per vedere il punto su cui si lavora; chiudendolo torna dov'era. slid: da dove e' scivolata. */
let slid = null; const alike = (a, b) => !!b && Math.abs(a.s / b.s - 1) < 1e-3 && Math.abs(a.x - b.x) < 1 && Math.abs(a.y - b.y) < 1, heading = () => ride?.at === S.view ? ride.to : S.view;
/** Il centro della pelle, in parti della foto: e' il punto da tenere in vista quando si aprono Pelle, Zone, Nei e Misure. */
const heart = () => { if (ph.heartOf !== ph.gm) { ph.heartOf = ph.gm; const [w, h] = g.grid; let n = 0, X = 0, Y = 0; for (let i = 0; i < ph.gm.length; i++) if (ph.gm[i]) { n++; X += i % w; Y += (i / w) | 0; } ph.heart = n ? [(X / n + .5) / w, (Y / n + .5) / h] : [.5, .5]; } return ph.heart; };
/** Dove va l'inquadratura v per non finire sotto il pannello aperto; null se va bene com'e'. Una foto spostata a mano si tocca solo se copre il tatuaggio scelto. */
const onTat = () => sel() && !S.tool && !S.rest && !S.zones && !S.side;
function moved4(v) {
  if (S.tool || !ph.gm || !(now === 'edit' || now === 'cover')) return null; const f = free(), box = { l: v.x, t: v.y, r: v.x + ph.W * v.s, b: v.y + ph.H * v.s }, l = sel(), tat = onTat(), on = (u, w) => [u * ph.W * v.s + v.x, w * ph.H * v.s + v.y]; let at;
  if (tat) { at = on(l.x, l.y); const k = v.s * ph.W / g.grid[0] * g.perCm / 2, c = Math.abs(Math.cos(l.rot)), s = Math.abs(Math.sin(l.rot)), a = (l.w * c + l.h * s) * k + 12, b = (l.w * s + l.h * c) * k + 12; const o = f.over; if (o ? at[0] + a <= o.l || at[0] - a >= o.r || at[1] + b <= o.t || at[1] - b >= o.b : at[1] + b <= f.b) return null; if (o && !land()) { const x = Math.round(boxNow().right() ? o.l - at[0] - a : o.r - at[0] + a); if (at[0] - a + x >= f.l && at[0] + a + x <= f.r) return { s: v.s, x: v.x + x, y: v.y }; } } else if ((S.side || now === 'cover') && alike(v, fitted) && !(f.over && f.over.b - f.over.t < stage.clientHeight * .45)) at = on(...heart()); else return null;
  const [x, y] = nudge(box, f, at); return x || y ? { s: v.s, x: v.x + x, y: v.y + y } : null;
}
function makeRoom() { if (!ph || S.v3 || !fitted || act) return; const was = heading(); if (slid && onTat() && alike(was, slid.to) && !moved4(was)) return; const v = slid && alike(was, slid.to) ? slid.from : { ...was }, to = moved4(v); slid = to ? { from: v, to } : null; if (!alike(was, to || v)) moveView({ ...(to || v) }, 260); }
/** Si apre o si chiude un pannello: la foto fa posto, ma solo se non e' stata spostata a mano. */
function refit(any, live) { if (touch()) return live || makeRoom(); const f = fitted, v = heading(); if (ph && !S.v3 && (any || !S.tool) && f && alike(v, f)) live ? fitView() : fitAll(); }
const fitAll = () => { if (S.v3) return cam.view(); if (!ph) return; const a = { ...S.view }; fitView(); const v = S.view; S.view = a; moveView(v); };
const zoomBtn = k => { if (S.v3 || !ph) return ph && zoom(k); const a = { ...S.view }; zoom(k); const v = S.view; S.view = a; moveView(v, 160); };
function zoom(k, cx = stage.clientWidth / 2, cy = stage.clientHeight / 2) { if (S.v3) return cam.zoom(k, 2 * cx / stage.clientWidth - 1, 1 - 2 * cy / stage.clientHeight); halt(); const v = S.view, s = Math.min(8, Math.max(.05, v.s * k)); v.x = cx - (cx - v.x) * s / v.s; v.y = cy - (cy - v.y) * s / v.s; v.s = s; draw(); }
const toPhoto = (x, y) => [(x - S.view.x) / S.view.s / ph.W, (y - S.view.y) / S.view.s / ph.H], toScreen = (u, v) => [u * ph.W * S.view.s + S.view.x, v * ph.H * S.view.s + S.view.y];
const cam = camera(draw, () => calm.matches);
const flat3 = () => { const [w, h] = g.grid, W = stage.clientWidth, H = stage.clientHeight; return { z: S.view.s * ph.W / w / (.92 * Math.min(W / w, H / h)), x: (S.view.x + ph.W * S.view.s / 2) / W * 2 - 1, y: 1 - (S.view.y + ph.H * S.view.s / 2) / H * 2 }; }; // stessa inquadratura della foto piatta
const at = p => S.v3 ? R.pick3d(cam.c, g, p[0] * dpr(), p[1] * dpr()) || [-1, -1] : toPhoto(...p); // punto della foto sotto il cursore, anche nella vista 3D
/* nel 3D il corpo sta al centro: dove la scheda del tatuaggio e' una finestra di lato parte abbassata */ const cardUp = () => S.v3 && !cam.leaving && !phone() ? editBox.down() : editBox.open();
function show3(on) { if (!ph || on === (S.v3 && !cam.leaving)) return; if (on && cam.leaving) { cam.view(); ui(); return draw(); } if (on) { if (S.tool) tool(S.tool); S.split = 0; S.zones = false; S.v3 = true; cam.enter(flat3()); if (editBox.size()) cardUp(); hint(S.layers.length ? 'Trascina lo sfondo per girare, il tatuaggio per spostarlo sulla pelle.' : 'Trascina per girare il corpo.'); } else { hint(''); if (S.v3) cam.leave(flat3(), () => { S.v3 = false; ui(); draw(); if (editBox.size()) cardUp(); }); } ui(); draw(); }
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
  const l = sel(), off = !l || S.rest || S.zones || S.v3 || S.before || S.split || !!S.tool || !l.uv; $('handles').hidden = off; $('frame').toggleAttribute('hidden', !!off); if (off) return placeBar(null);
  const F = frameOf(l), C = toScreen(l.x, l.y), at = [], pts = F.map(([x, y, on]) => [...toScreen(x, y), on]), N = pts.length / 4, spot = { tl: 0, t: N / 2, tr: N, r: 1.5 * N, br: 2 * N, b: 2.5 * N, bl: 3 * N, l: 3.5 * N };
  for (const [n] of HS) {
    const e = $('h-' + n); let [x, y] = pts[spot[n === 'rot' ? 't' : n]]; if (n === 'rot') { const [bx, by] = pts[spot.b], d = Math.hypot(x - bx, y - by) || 1; x += (x - bx) / d * 34; y += (y - by) / d * 34; }
    x = Math.min(stage.clientWidth - 14, Math.max(14, x)); y = Math.min(stage.clientHeight - 14, Math.max(14, y));
    // i lati si nascondono quando il tatuaggio e' troppo piccolo per distinguerli
    e.hidden = at.some(q => Math.hypot(q[0] - x, q[1] - y) < 20) && n !== 'rot'; if (!e.hidden) at.push([x, y]);
    // con le dita: su un tatuaggio piccolo l'area da toccare si scosta verso fuori (il pallino no), cosi' al centro resta posto per spostarlo
    let ox = 0, oy = 0; if (touch() && n !== 'rot') { const X = x - C[0], Y = y - C[1], d = Math.max(Math.abs(X), Math.abs(Y)) || 1, k = Math.min(18, Math.max(0, 36 - d)) / d; ox = Math.round(X * k); oy = Math.round(Y * k); } e.style.setProperty('--dot', ox || oy ? `${-ox}px ${-oy}px` : 'none');
    e.style.transform = `translate(${x + ox}px,${y + oy}px)`; if (n !== 'rot') e.style.cursor = ['ew', 'nwse', 'ns', 'nesw'][((Math.round(Math.atan2(y - C[1], x - C[0]) / (Math.PI / 4)) % 4) + 4) % 4] + '-resize';
  }
  placeBar([C, ...at]); paths(pts).forEach((d, i) => $('frame').children[i].setAttribute('d', d));
}
/** Riquadro del disegno in coordinate della foto: si rifa' solo quando cambia la mappa o la misura. */
function frameOf(l) {
  const key = [l.w, l.h, l.rot, l.flip].join(); if (l.ringOf === l.uv && l.ringK === key) return l.ring; const [w, h] = l.grid, off = l.off, k = g.perCm * w / g.grid[0], c = Math.cos(l.rot), s = Math.sin(l.rot), f = l.flip ? -1 : 1;
  const r = ring(i => l.uv[i * 2] !== l.uv[i * 2] || off[i] ? null : tatCoord(l, l.uv[i * 2], l.uv[i * 2 + 1]), w, h, l.w, l.h, [l.x * w - .5, l.y * h - .5]) || [[-1, -1, 1, 0], [1, -1, 0, 1], [1, 1, -1, 0], [-1, 1, 0, -1]].flatMap(([a, b, p, q]) => Array.from({ length: 24 }, (_, i) => { const X = (a + p * i / 12) * l.w / 2 * f, Y = (b + q * i / 12) * l.h / 2; return [l.x * w - .5 + (c * X - s * Y) * k, l.y * h - .5 + (s * X + c * Y) * k, 1]; }));
  l.ringOf = l.uv; l.ringK = key; return (l.ring = r.map(([x, y, on]) => [(x + .5) / w, (y + .5) / h, on]));
}
/** Il contorno della pelle come curva, calcolato una volta per ogni maschera. */
const skinPath = () => { if (ph.skinOf !== ph.mask) { ph.skinOf = ph.mask; ph.skinP = toPath(areaEdge(ph.mask, ph.w, ph.h, 2), ph.w, ph.h, ph.W, ph.H); } return ph.skinP; };
/** Disegna sopra la foto alla risoluzione dello schermo, in pixel della foto: i bordi restano netti a ogni ingrandimento. */
function onPhoto(c, f) {
  const W = stage.clientWidth, H = stage.clientHeight, q = Math.min(devicePixelRatio || 1, 2), v = S.view, key = [W, H, q, v.x, v.y, v.s].join(); if (c.key === key && c.for === ph) return; c.key = key; c.for = ph; if (c.width !== Math.round(W * q) || c.height !== Math.round(H * q)) { c.width = Math.round(W * q); c.height = Math.round(H * q); c.style.width = W + 'px'; c.style.height = H + 'px'; }
  const x = c.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, c.width, c.height); x.save(); x.setTransform(v.s * q, 0, 0, v.s * q, v.x * q, v.y * q); x.beginPath(); x.rect(0, 0, ph.W, ph.H); x.clip(); x.lineJoin = 'round'; f(x); x.restore();
}
/** Mentre si trascina il resto del corpo si scurisce: si vede dove il disegno puo' stare. */
function placeVeil() {
  const c = $('veil'), l = sel(), e = l && !S.v3 && !S.tool && !S.zones && !S.before && ((act && act.t === 'move' && act.m) || performance.now() < veilT) && ph.zones && areasOf().list.length > 1 ? areaOf(l) : null; c.classList.toggle('on', !!e); if (!e) return; const [w, h] = g.grid;
  if (c.of !== e) { c.of = e; c.path = toPath(areaEdge(homeMask(e), w, h, 2, ph.gm), w, h, ph.W, ph.H); c.key = ''; }
  onPhoto(c, x => { x.clip(skinPath()); x.fillStyle = 'rgba(7,8,13,.56)'; x.fill(skinPath()); x.globalCompositeOperation = 'destination-out'; x.fillStyle = '#000'; x.fill(c.path); x.globalCompositeOperation = 'source-over'; x.lineWidth = 5 / S.view.s; x.strokeStyle = 'rgba(169,157,255,.2)'; x.stroke(c.path); x.lineWidth = 1.5 / S.view.s; x.strokeStyle = 'rgba(255,255,255,.8)'; x.stroke(c.path); });
}
/** La finestra del tatuaggio si trascina dove si vuole e ci resta, anche riaprendo; doppio clic sulla maniglia e torna accanto al disegno. */
let win = null; try { const w = JSON.parse(localStorage.getItem('pt-finestra')); if (Number.isFinite(w?.x) && Number.isFinite(w.y)) win = { x: w.x, y: w.y }; } catch { /* facoltativo */ }
function putWin() { const c = $('edit'), W = stage.clientWidth, H = stage.clientHeight; c.style.maxHeight = H - 104 + 'px'; c.style.left = Math.max(12, Math.min(W - c.offsetWidth - 12, win.x)) + 'px'; c.style.top = Math.max(84, Math.min(H - c.offsetHeight - 12, win.y)) + 'px'; }
{ const c = $('edit'), g = $('e-grip'); let d = null; const keep = () => { cardKey = ''; try { win ? localStorage.setItem('pt-finestra', JSON.stringify(win)) : localStorage.removeItem('pt-finestra'); } catch { /* facoltativo */ } }, end = () => { if (d?.on) { win = { x: c.offsetLeft, y: c.offsetTop }; c.classList.remove('carry'); keep(); } d = null; };
  c.addEventListener('pointerdown', e => { if (bar() || land() || e.button || !(e.target.closest('#e-grip') || e.pointerType === 'mouse' && !e.target.closest('button,input,select,textarea,label,a,.seg'))) return; d = { id: e.pointerId, x: e.clientX - c.offsetLeft, y: e.clientY - c.offsetTop, X: e.clientX, Y: e.clientY }; });
  addEventListener('pointermove', e => { if (e.pointerId !== d?.id) return; if (!d.on) { if (Math.hypot(e.clientX - d.X, e.clientY - d.Y) < 4) return; d.on = true; c.setPointerCapture(e.pointerId); c.classList.remove('glide'); c.classList.add('carry'); } win = { x: e.clientX - d.x, y: e.clientY - d.y }; putWin(); });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) c.addEventListener(n, end); addEventListener('pointerup', end);
  g.ondblclick = () => { if (bar() || land()) return; win = null; keep(); slip(); draw(); }; g.onkeydown = e => { if (bar() || land()) return; const k = { ArrowLeft: [-24, 0], ArrowRight: [24, 0], ArrowUp: [0, -24], ArrowDown: [0, 24] }[e.key]; if (!k) return; e.preventDefault(); e.stopPropagation(); win = { x: c.offsetLeft + k[0], y: c.offsetTop + k[1] }; putWin(); win = { x: c.offsetLeft, y: c.offsetTop }; keep(); }; }
/** Scheda del tatuaggio: accanto al disegno, dal lato dove c'e' posto. Non si muove mentre la si usa. */
let cardKey = ''; function placeBar(P) {
  placeAsk();
  const c = $('edit'), l = sel(), on = !!(ph && l && !S.rest && !S.tool && !S.zones && !S.before); if (c.hidden !== !l) c.hidden = !l; const off = !on || !!(act && act.t === 'move' && act.m), was = c.classList.contains('off'); c.classList.toggle('off', off); c.inert = off; if (bar() || land()) { c.style.left = c.style.top = c.style.maxHeight = ''; if (off !== was || !c.dataset.at) { if (!off) cardUp(); else sheetVars(); } return; } if (off) return;
  if (win) return putWin(); const W = stage.clientWidth, H = stage.clientHeight, w = c.offsetWidth, h = c.offsetHeight, key = [ph.blob ? ref(ph.blob) : 0, S.sel, l.art, l.x, l.y, S.view.x, S.view.y, S.view.s, W, H, h, S.side, now, S.v3, !$('area-box').hidden].join(); if (key === cardKey || act) return; cardKey = key;
  const L = S.side ? 468 : 128, E = W - (now === 'cover' ? 384 : 172), xs = P ? P.map(p => p[0]) : [0], ys = P ? P.map(p => p[1]) : [96], edge = P ? S.view.x + ph.W * S.view.s + 20 : 1e9, r = Math.max(...xs) + 40, q = Math.min(...xs) - 40 - w, x = !P ? (now === 'cover' ? L : E - w) : edge >= L && edge + w <= E ? edge : r + w <= E ? r : q >= L ? q : E - Math.max(...xs) > Math.min(...xs) - L ? E - w : L;
  const t = $('tray').getBoundingClientRect(), z = $('zoom').getBoundingClientRect(), ar = $('area-box'), aL = ar.offsetLeft, low = Math.min(t.width && x < t.right + 12 && x + w > t.left - 12 ? t.top - 14 : z.width && x + w > z.left - 12 ? z.top - 14 : H - 28, !ar.hidden && x < aL + ar.offsetWidth + 12 && x + w > aL - 12 ? ar.offsetTop - 14 : H); const m = [...document.querySelectorAll('#v3-bar:not([hidden]),#cv-modes:not([hidden])')].map(e => e.getBoundingClientRect()).find(b => b.width && b.right > x - 12 && b.left < x + w + 12), top = m ? m.bottom + 14 : 92; c.style.maxHeight = low - top + 'px'; c.style.left = x + 'px'; c.style.top = Math.max(top, Math.min(low - Math.min(h, low - top), Math.min(...ys) - 8)) + 'px';
}
/** Le frecce della barra ci sono solo se le zone non entrano tutte; quella che non serve si spegne. */
function areaEnds() { const a = $('area'), over = a.scrollWidth - a.clientWidth > 4, l = $('area-l'), r = $('area-r'); if (l.hidden === over) { l.hidden = r.hidden = !over; if (over) a.querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'center' }); } const at = a.scrollLeft < 3, end = a.scrollLeft + a.clientWidth > a.scrollWidth - 3; l.disabled = at; r.disabled = end; a.style.setProperty('--sx', over && !at ? '28px' : '0px'); a.style.setProperty('--dx', over && !end ? '28px' : '0px'); }
{ const a = $('area'), go = k => a.scrollBy({ left: k * Math.max(140, a.clientWidth - 90), behavior: calm.matches ? 'auto' : 'smooth' }); $('area-l').onclick = () => go(-1); $('area-r').onclick = () => go(1); a.addEventListener('scroll', areaEnds, { passive: true }); a.addEventListener('wheel', e => { if (!e.deltaX && a.scrollWidth > a.clientWidth) { e.preventDefault(); a.scrollLeft += e.deltaY; } }, { passive: false }); }
/** Quanto serve alla barra per stare intera, fino a 600 pixel: oltre si scorre, per non coprire la foto. */
function areaWide() { const a = $('area'), G = [...a.children]; a.need ||= G.reduce((n, g) => n + g.offsetWidth, 0) + 6 * (G.length - 1); return Math.min(600, a.need + 84); }
/** Barra delle zone: in basso, sempre nello stesso punto; sul telefono appena sopra la scheda. */
function placeArea() {
  const b = $('area-box'), l = sel(); if (!l || !ph || !$('area').children.length) { b.hidden = true; return; } const v = areaShown(!$('area-b').hidden); if (b.hidden === v) { b.hidden = !v; $('area-b').setAttribute('aria-expanded', v); } if (!v) return;
  const c = $('edit'), W = stage.clientWidth, H = stage.clientHeight; if (land()) { const E = editBox.right() ? c.offsetLeft - 8 : W - 8, L = editBox.right() ? 70 : c.offsetLeft + c.offsetWidth + 8; Object.assign(b.style, { left: L + 'px', width: E - L + 'px', bottom: '8px' }); areaEnds(); return; } if (bar()) { const w = Math.min(W - 20, tabp() ? areaWide() : 9e9); Object.assign(b.style, { left: (W - w) / 2 + 'px', width: w + 'px', bottom: H - c.offsetTop + 10 + 'px' }); areaEnds(); return; }
  const L = now === 'cover' ? 24 : S.side && !wide() ? 468 : 128, E = W - (now === 'cover' ? 372 : 240), w = Math.min(areaWide(), E - L), t = $('tray').getBoundingClientRect(); b.style.width = w + 'px'; b.style.left = L + (E - L - w) / 2 + 'px'; b.style.bottom = (now === 'cover' && t.width ? H - t.top + 14 : 28) + 'px'; areaEnds(); // il posto non dipende dalla scheda: e' lei che le lascia spazio
}
/** La domanda sui tatuaggi gia' presenti sta accanto alla foto, non sopra. */
let asked = false; function placeAsk() {
  if (now === 'cover' && ph) { const m = $('cv-modes'), k = S.view.x + ph.W * S.view.s / 2, q = m.offsetWidth / 2, E = stage.clientWidth - 356; m.style.left = bar() || land() ? '' : Math.max(q + 24, Math.min(E - q, k)) + 'px'; }
  const c = $('old-card'); if (asked !== !c.hidden) { asked = !c.hidden; sheetVars(); } if (c.hidden || !ph) return; if (bar() || land()) { c.style.left = ''; return; } const E = stage.clientWidth - 172, w = c.offsetWidth || 320; c.style.left = Math.max(128, Math.min(E - w, S.view.x + ph.W * S.view.s + 20)) + 'px'; }
/** Colori e nomi delle zone sopra la foto. */
function placeZones() {
  const c = $('zones'), on = (S.zones || S.tool === 'zone') && !S.v3 && !S.before && S.tool !== 'mask' && ph.zones; c.hidden = $('tags').hidden = !on; if (!on || (act && act.t === 'zone' && c.for === ph)) return; const [w, h] = g.grid;
  if (ph.drawn !== ph.kind || c.for !== ph) { ph.drawn = ph.kind; c.key = ''; c.paths = [...labelEdges(ph.kind, ph.gm, w, h)].map(([k, l]) => [HUE[G.KINDS[k]], toPath(l, w, h, ph.W, ph.H)]); }
  onPhoto(c, x => { x.save(); x.clip(skinPath()); x.globalAlpha = .46; for (const [hue, p] of c.paths) { x.fillStyle = hue; x.fill(p); } x.globalAlpha = 1; x.strokeStyle = 'rgba(255,255,255,.92)'; x.lineWidth = 2 / S.view.s; for (const [, p] of c.paths) x.stroke(p); x.restore(); x.strokeStyle = 'rgba(255,255,255,.4)'; x.lineWidth = 1.25 / S.view.s; x.stroke(skinPath()); });
  const T = $('tags'); while (T.children.length < ph.zones.length) T.append(document.createElement('span')); const E = [...T.children], brief = stage.clientWidth < 520, big = !!T.closest('.big'), m = touch(), q = m && free(); E.forEach((e, i) => { const z = ph.zones[i]; if (z) { const n = brief ? PARTS[z.part][0] : zoneName(z); if (e.textContent !== n || e.big !== big) { e.textContent = n; e.big = big; e.w = 0; } } else e.hidden = true; });
  const P = placeTags(ph.zones.map((z, i) => { const e = E[i], [x, y] = toScreen((z.x + .5) / w, (z.y + .5) / h); if (!e.w) { e.hidden = false; e.w = e.offsetWidth; e.h = e.offsetHeight; } return { x, y, w: e.w || 90, h: e.h || 26, share: z.share }; }), m ? { l: q.l + 4, t: Math.max(q.t, 52), r: q.r - 4, b: q.b - 4 } : { l: !$('side').hidden ? $('left').offsetLeft + $('side').offsetLeft + $('side').offsetWidth + 4 : 4, t: 4, r: stage.clientWidth - 4, b: stage.clientHeight - 4 });
  P.forEach((p, i) => { E[i].hidden = !p; if (p) E[i].style.transform = `translate(${p[0]}px,${p[1]}px) translate(-50%,-50%)`; });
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
const pts = new Map(), many = e => { const l = e.getCoalescedEvents?.(); return l?.length ? l : [e]; }; let act = null; const pos = e => { const r = stage.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
const lim = v => Math.min(80, Math.max(.5, v)), shape = (l, w, h) => { [l.w, l.h] = G.fitSize(w, h); }, resize = (l, w) => shape(l, w, l.h * w / l.w); // il limite vale per il disegno intero: le proporzioni non cambiano mai da sole
 const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));
let lastWand = null, reread = false, seen = null; const keepMask = () => { hold(); reread = false; const was = ph.mask; ph.mask = was.slice(); if (covOf === was) covOf = ph.mask; if (seen === was) seen = ph.mask; } /* il pennello scrive nella maschera: quella ricordata non si tocca */, showMask = () => { seen = ph.mask; if (covOf !== ph.mask) { cov = K.cover(ph.mask, ph.w, ph.h); covOf = ph.mask; } R.setMask(Float32Array.from(cov, v => v / 255), ph.w, ph.h); draw(); };
let cov = null, covOf = null, wet = null; // cov: quanto e' coperto ogni punto della maschera covOf, per il pennello; wet: riquadro appena dipinto, da mostrare al prossimo fotogramma
/** Come showMask, ma solo dove e' appena passato il pennello. */
function patchMask() { const [x0, y0, x1, y1] = wet, W = x1 - x0, H = y1 - y0; wet = null; if (seen !== ph.mask || covOf !== ph.mask) return; const d = new Uint8Array(W * H * 4); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) d[(y * W + x) * 4] = cov[(y0 + y) * ph.w + x0 + x]; R.patchMask(d, x0, y0, W, H); }
const cell = p => { const [u, v] = toPhoto(...p); return u < 0 || v < 0 || u >= 1 || v >= 1 ? null : [Math.floor(u * ph.w), Math.floor(v * ph.h)]; };
/** Pezzetto di tratto, a e b in pixel dello schermo. Con "Segui i bordi" prende solo cio' che somiglia al centro del pennello; senza, segue la mano e basta. */
function stroke(a, b, on) {
  const { w, h } = ph, at = p => { const [u, v] = toPhoto(...p); return [u * w, v * h]; }, A = at(a), B = at(b), r = Math.max(.8, S.bs / 2 / S.view.s / ph.W * w); if (covOf !== ph.mask || seen !== ph.mask) showMask(); const dab = (p, q, like) => { const b = K.capsule(cov, ph.mask, w, h, p, q, r, on, like); if (b) wet = wet ? [Math.min(wet[0], b[0]), Math.min(wet[1], b[1]), Math.max(wet[2], b[2]), Math.max(wet[3], b[3])] : b; };
  if (!$('edge').checked) dab(A, B); else { const E = ph.even, core = Math.min(r * .25, 6), n = Math.max(1, Math.ceil(Math.hypot(B[0] - A[0], B[1] - A[1]) / Math.max(1, r * .4))); for (let k = 1; k <= n; k++) { const x = A[0] + (B[0] - A[0]) * k / n, y = A[1] + (B[1] - A[1]) * k / n, i0 = Math.min(h - 1, Math.max(0, y | 0)) * w + Math.min(w - 1, Math.max(0, x | 0)); dab([x, y], [x, y], i => Math.hypot((E.L[i] - E.L[i0]) * .5, E.A[i] - E.A[i0], E.B[i] - E.B[i0]) <= 11 || Math.hypot(i % w + .5 - x, (i / w | 0) + .5 - y) <= core); } }
  draw();
}
function maskDown(p, inv) {
  const on = (S.add !== inv) ? 1 : 0, c = cell(p); if (!c) { act = { t: 'pan', p, x: S.view.x, y: S.view.y }; return; }
  if (S.etool === 'brush') { keepMask(); lastWand = null; act = { t: 'brush', on, at: performance.now(), trail: new K.Trail(p, (a, b) => stroke(a, b, on)) }; return; }
  act = null; if (ph.mask[c[1] * ph.w + c[0]] === on) return hint(on ? 'Questa zona è già selezionata. Tocca un punto scuro, fuori dal contorno.' : 'Questa zona è già esclusa. Tocca un punto dentro il contorno.');
  keepMask(); lastWand = { c, on, from: ph.mask.slice() }; runWand();
}
function runWand() { ph.mask = G.wand(ph.even, lastWand.from, ph.w, ph.h, ...lastWand.c, S.wt, !!lastWand.on); showMask(); }
S.etool = 'wand'; S.zk = 'schiena'; let whole = null; // whole: pelle com'era all'apertura, per ridarla dove si e' tolto per sbaglio
const NONE = [];
/** Cerchio di pelle tolto (o ridato, com'era prima) nella maschera e nelle celle. r in pixel della foto. */
function skinDisc(u, v, r) {
  for (const [m, from, w, h] of [[ph.mask, whole.mask, ph.w, ph.h], [ph.gm, whole.gm, ...g.grid]]) { const R = Math.max(.7, r / ph.W * w), X = u * w - .5, Y = v * h - .5; for (let y = Math.max(0, Math.ceil(Y - R)); y <= Math.min(h - 1, Y + R); y++) for (let x = Math.max(0, Math.ceil(X - R)); x <= Math.min(w - 1, X + R); x++) if (Math.hypot(x - X, y - Y) <= R) m[y * w + x] = S.add ? from[y * w + x] : 0; }
}
/** Dove si puo' segnare un tatuaggio: la pelle trovata e tutto quello che non e' chiaramente sfondo. Il nero pieno a volte non e' stato visto come pelle: segnandolo lo diventa. */
function inkable() { const [w, h] = g.grid, bg = ph.net && B.backMap(ph.net, w, h); return ph.gm.map((v, i) => v || !bg || bg[i] < .85 ? 1 : 0); }
/** Pennello dei tatuaggi: segna le celle e colora subito la mappa; la lettura si rifa' una volta sola, con "Fatto". */
function inkStroke(a, b) {
  const [w, h] = g.grid, k = S.add ? 1 : -1, r = Math.max(.8, S.bs / 2 / S.view.s / ph.W * w), n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / Math.max(2, S.bs / 5))), ok = act.ok; let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let t = 0; t <= n; t++) { const [u, v] = toPhoto(a[0] + (b[0] - a[0]) * t / n, a[1] + (b[1] - a[1]) * t / n), X = u * w - .5, Y = v * h - .5; for (let y = Math.max(0, Math.ceil(Y - r)); y <= Math.min(h - 1, Y + r); y++) for (let x = Math.max(0, Math.ceil(X - r)); x <= Math.min(w - 1, X + r); x++) { if (Math.hypot(x - X, y - Y) > r) continue; const i = y * w + x; act.all++; if (!ok[i]) { act.out++; continue; } ph.paint[i] = k; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
  if (x1 >= x0) cover.dab(x0, y0, x1, y1);
}
/** Fine delle correzioni: le parti segnate fuori dalla pelle entrano nella pelle, con zona e volume, poi si rilegge il tatuaggio. */
async function inkDone(me) {
  if (ph !== me || !me.paint) return; const [w, h] = g.grid, ok = inkable(); let more = false; const cell = i => Math.min(h - 1, ((i / me.w) | 0) * h / me.h | 0) * w + Math.min(w - 1, (i % me.w) * w / me.w | 0);
  const m = me.mask.map((v, i) => { if (v) return 1; const c = cell(i); if (me.paint[c] > 0 && ok[c]) { more = true; return 1; } return 0; }); if (more) { // gli spiragli rimasti chiusi tra una passata e l'altra si riempiono
    const whole = G.cleanMask(m, me.w, me.h), gap = whole.map((v, i) => v && !m[i] ? 1 : 0), { at, list } = G.zones(new Uint8Array(m.length), gap, me.w, me.h), near = new Uint8Array(list.length + 1); for (let i = 0; i < m.length; i++) if (at[i] && !near[at[i]]) for (const j of [i - 1, i + 1, i - me.w, i + me.w]) if (m[j] && !me.mask[j]) near[at[i]] = 1; for (let i = 0; i < m.length; i++) if (near[at[i]]) m[i] = 1;
    me.mask = m; me.back = null; if (!await reshape() && ph !== me) return; } me.paintV = (me.paintV || 0) + 1; cover.reread(); hint(''); ui(); draw();
}
function zoneStroke(a, b) { // pennello delle zone: colora la pelle, oppure la toglie; ricolorando si riprende quella tolta
  const [w, h] = g.grid, k = G.KINDS.indexOf(S.zk), r = Math.max(.8, S.bs / 2 / S.view.s / ph.W * w), n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / Math.max(2, S.bs / 5))), o = ph.kind;
  for (let t = 0; t <= n; t++) { const [u, v] = toPhoto(a[0] + (b[0] - a[0]) * t / n, a[1] + (b[1] - a[1]) * t / n), X = u * w - .5, Y = v * h - .5; for (let y = Math.max(0, Math.ceil(Y - r)); y <= Math.min(h - 1, Y + r); y++) for (let x = Math.max(0, Math.ceil(X - r)); x <= Math.min(w - 1, X + r); x++) if ((S.add ? whole.gm : NONE)[y * w + x] && Math.hypot(x - X, y - Y) <= r) o[y * w + x] = k;
    skinDisc(u, v, r / w * ph.W); }
  // sullo schermo si colora solo la passata: bordi e nomi delle zone si rifanno quando si alza il pennello
  const c = $('zones'); if (c.hidden || c.for !== ph) return; const q = Math.min(devicePixelRatio || 1, 2), v = S.view, x = c.getContext('2d'), A = toPhoto(...a), B = toPhoto(...b); x.save(); x.setTransform(v.s * q, 0, 0, v.s * q, v.x * q, v.y * q); if (S.add) x.clip(whole.path ||= toPath(areaEdge(whole.mask, ph.w, ph.h, 2), ph.w, ph.h, ph.W, ph.H));
  x.lineCap = 'round'; x.lineWidth = S.bs / v.s; x.beginPath(); x.moveTo(A[0] * ph.W, A[1] * ph.H); x.lineTo(B[0] * ph.W + .01, B[1] * ph.H); x.globalCompositeOperation = 'destination-out'; x.stroke(); if (S.add) { x.globalCompositeOperation = 'source-over'; x.globalAlpha = .46; x.strokeStyle = HUE[S.zk]; x.stroke(); } x.restore();
}
function editor() {
  const ik = S.tool === 'ink', zo = S.tool === 'zone' || ik, on = S.tool === 'mask', b = S.etool === 'brush'; $('zbar').hidden = !zo; $('zk').value = S.zk; $('zk-l').hidden = ik || !S.add; $('ink-seg').hidden = !zo; $('ink-add').textContent = ik ? 'È tatuaggio' : 'Colora'; $('ink-sub').textContent = ik ? 'Non lo è' : 'Togli'; $('ink-add').setAttribute('aria-pressed', S.add); $('ink-sub').setAttribute('aria-pressed', !S.add); $('zsize').value = S.bs; $('editor').hidden = !on; document.body.classList.toggle('masking', on || zo); { const t = $('t-mask').querySelector('span') || $('t-mask'); t.textContent = on ? 'Fatto' : 'Correggi la pelle'; }
  nei?.bar(); const no = S.tool === 'neo', nb = no && S.ntool === 'brush'; if (no) document.body.classList.add('masking');
  $('m-add').setAttribute('aria-pressed', S.add); $('m-sub').setAttribute('aria-pressed', !S.add); $('e-wand').setAttribute('aria-pressed', !b); $('e-brush').setAttribute('aria-pressed', b);
  $('o-size').hidden = $('o-edge').hidden = !b; $('o-tol').hidden = b; $('bsize').value = S.bs; $('bsize-o').textContent = Math.round(S.bs) + ' px'; $('wtol').value = S.wt; $('wtol-o').textContent = S.wt + '%'; $('wtol-0').hidden = S.wt === WT; arrows();
  view.classList.toggle('paint', (on && b) || zo || nb); const c = $('cursor'); c.hidden = !((on && b) || zo || nb); c.className = no ? S.add ? 'red' : 'off' : S.add ? '' : 'sub'; c.style.width = c.style.height = S.bs + 'px'; moveCursor(); fill($('editor')); fill($('zbar')); gripLook();
}
let cur = [-999, -999]; const moveCursor = () => { $('cursor').style.transform = `translate(${cur[0] - S.bs / 2}px,${cur[1] - S.bs / 2}px)`; };
stage.addEventListener('pointermove', e => { cur = pos(e); if (/^(mask|zone|ink|neo)$/.test(S.tool)) { moveCursor(); $('cursor').hidden = (S.tool === 'mask' && S.etool !== 'brush') || (S.tool === 'neo' && S.ntool !== 'brush') || e.target !== view || gripping() || act?.t === 'pan'; } });
function drawRuler(a, b) { const s = $('ruler'); s.removeAttribute('hidden'); const [l, c, d] = s.children, A = toScreen(...a), B = toScreen(...b); l.setAttribute('x1', A[0]); l.setAttribute('y1', A[1]); l.setAttribute('x2', B[0]); l.setAttribute('y2', B[1]); c.setAttribute('cx', A[0]); c.setAttribute('cy', A[1]); d.setAttribute('cx', B[0]); d.setAttribute('cy', B[1]); S.line = [a, b]; }
/** La manina: con un pennello in mano la foto si sposta tenendo Spazio o Maiusc, col tasto destro o centrale, o accendendo la mano nella barra (H). */
let held1 = '', dragged = 0, over = false; const gripping = () => !S.v3 && !!(held1 || S.hand && S.tool);
function gripLook() { const on = gripping() || act?.t === 'pan' && !!S.tool; view.classList.toggle('hand', on); view.classList.toggle('grab', on && act?.t === 'pan'); if (on) $('cursor').hidden = true; for (const b of document.querySelectorAll('.hand-b')) b.setAttribute('aria-pressed', !!S.hand); }
view.addEventListener('pointerenter', () => { over = true; }); view.addEventListener('pointerleave', () => { over = false; });
addEventListener('keydown', e => {
  if (!ph || S.v3 || !(now === 'edit' || now === 'cover') || document.querySelector('dialog[open]') || /^(TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.tagName === 'INPUT' && !/^(range|checkbox)$/.test(e.target.type)) return;
  if (e.code === 'Space' && (over || act || held1)) { e.preventDefault(); if (!held1) { held1 = 'Space'; gripLook(); } }
  else if (e.key === 'Shift' && S.tool && !held1) { held1 = 'Shift'; gripLook(); }
  else if (S.tool && S.tool !== 'ruler' && !e.ctrlKey && !e.metaKey && !e.altKey && /^[hwbxl]$/i.test(e.key)) { S.hand = e.key.toLowerCase() === 'h' && !S.hand; editor(); }
}, true);
addEventListener('keyup', e => { if (held1 && (e.code === 'Space' || e.key === 'Shift')) { if (e.code === 'Space') e.preventDefault(); held1 = ''; editor(); } }, true); addEventListener('blur', () => { if (held1) { held1 = ''; editor(); } });
for (const n of ['editor', 'zbar', 'nbar']) { const b = document.createElement('button'); b.className = 'hand-b'; b.title = 'Sposta la foto (H). Oppure tieni premuto Spazio o Maiusc e trascina'; b.setAttribute('aria-label', 'Sposta la foto'); b.innerHTML = '<svg class="ic" aria-hidden="true"><use href="#i-hand"/></svg>'; b.onclick = () => { S.hand = !S.hand; editor(); }; $(n).querySelector('.steps').before(b); $(n).addEventListener('click', e => { if (S.hand && e.target.closest('.seg button')) { S.hand = false; gripLook(); } }, true); }
view.addEventListener('pointerdown', e => {
  if (!ph) return; view.setPointerCapture(e.pointerId); halt(); if (S.v3) cam.grab(); const p = pos(e); pts.set(e.pointerId, p); const [u, v] = at(p), l = sel();
  if (act && act.t === 'neo') nei.cancel(); if (act?.trail && pts.size === 2 && performance.now() - act.at < 400) { T.drop(); arrows(); } /* il secondo dito arriva per ingrandire: il primo non voleva dipingere */ if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), r = Math.atan2(b[1] - a[1], b[0] - a[0]); const tat = act && act.t === 'move' && l; if (tat && !act.m) mark('misura e rotazione'); act = { t: 'pinch', tat, d, r, w: l && l.w, rot: l && l.rot, c: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }; if (S.v3) cam.grab(); return; }
  if (S.v3) { const k = e.button || e.shiftKey ? -1 : hit(u, v); if (k < 0) act = { t: e.button || e.shiftKey ? 'slide' : 'orbit' }; else { S.sel = k; const q = sel(); act = { t: 'move', dx: q.x - u, dy: q.y - v }; quick(); } ui(); draw(); }
  else if (e.button || e.shiftKey || gripping()) { act = { t: 'pan', p, x: S.view.x, y: S.view.y }; gripLook(); }
  else if (S.tool === 'ruler') { act = { t: 'ruler', a: [u, v] }; }
  else if (S.tool === 'neo') { act = { t: 'neo' }; nei.down(p); }
  else if (S.tool === 'mask') maskDown(p, e.altKey); else if (S.tool === 'ink') { hold(); ph.paint = ph.paint ? ph.paint.slice() : new Int8Array(ph.kind.length); act = { t: 'ink', at: performance.now(), ok: inkable(), all: 0, out: 0 }; act.trail = new K.Trail(p, inkStroke); } else if (S.tool === 'zone') { hold(); ph.mask = ph.mask.slice(); ph.gm = ph.gm.slice(); ph.kind = ph.kind.slice(); act = { t: 'zone', at: performance.now(), trail: new K.Trail(p, zoneStroke) }; }
  else { const k = hit(u, v); if (k >= 0) { S.sel = k; S.rest = false; const q = sel(); act = { t: 'move', dx: q.x - u, dy: q.y - v }; S.zones = false; quick(); ui(); draw(); } else act = { t: 'pan', p, x: S.view.x, y: S.view.y, tap: true }; }
});
view.addEventListener('pointermove', e => {
  if (!pts.has(e.pointerId) || !act) return; const p = pos(e); const prev = pts.get(e.pointerId); pts.set(e.pointerId, p); const [u, v] = /move|ruler/.test(act.t) ? at(p) : [0, 0], l = sel();
  if (act.t === 'move') { if (!act.m) { if (Math.hypot(p[0] - prev[0], p[1] - prev[1]) < .5) return; mark('spostamento'); act.m = 1; } moveTo(l, u + act.dx, v + act.dy); stay(l, u, v); draw(); }
  else if (act.t === 'pan') { act.far ||= Math.hypot(p[0] - act.p[0], p[1] - act.p[1]) > 4; if (act.tap && Math.hypot(p[0] - act.p[0], p[1] - act.p[1]) > (e.pointerType === 'touch' ? 10 : 4)) act.tap = false; S.view.x = act.x + p[0] - act.p[0]; S.view.y = act.y + p[1] - act.p[1]; draw(); }
  else if (act.t === 'orbit') cam.turn((p[0] - prev[0]) * .008, (p[1] - prev[1]) * .008); else if (act.t === 'slide') cam.pan((p[0] - prev[0]) / stage.clientWidth * 2, (prev[1] - p[1]) / stage.clientHeight * 2);
  else if (act.t === 'neo') { for (const q of many(e)) nei.move(pos(q)); nei.move(p); }
  else if (act.trail) for (const q of many(e)) act.trail.to(pos(q));
  else if (act.t === 'ruler') drawRuler(act.a, [u, v]);
  else if (act.t === 'pinch' && pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), r = Math.atan2(b[1] - a[1], b[0] - a[0]); if (act.tat && l) { resize(l, act.w * d / act.d); l.rot = wrapA(act.rot + r - act.r); ui(); draw(); } else { const c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; zoom(d / act.d, ...c); if (S.v3) cam.pan((c[0] - act.c[0]) / stage.clientWidth * 2, (act.c[1] - c[1]) / stage.clientHeight * 2); else { S.view.x += c[0] - act.c[0]; S.view.y += c[1] - act.c[1]; } act.d = d; act.c = c; } }
});
/** Il cursore e' finito su un'altra parte del corpo mentre si trascina: il disegno resta dov'e', ma si puo' spostare con un clic. */
function stay(l, u, v) { const e = areaOf(l); if (!e || act.told || !onSkin(u, v) || homeMask(e)[cellAt(u, v)]) return; const o = areaAt(u, v); if (!o || o.id === e.id) return; act.told = 1; hint(`Il disegno resta su: ${e.name.toLowerCase()}.`, false, [`Sposta su: ${o.name.toLowerCase()}`, () => S.layers.includes(l) && setArea(l, o.id, [u, v])]); }
const up = e => { pts.delete(e.pointerId); if (!act) return; act.trail?.end(); if (act.t === 'move') settle(); if (act.t === 'neo') { if (e.type === 'pointerup') nei.up(); else nei.cancel(); editor(); } if (act.tap && e.type === 'pointerup' && sel() && !S.rest) { S.rest = true; draw(); } if (act.t === 'orbit') cam.drop(); if (act.t === 'ruler' && S.line) { if (Math.hypot((S.line[0][0] - S.line[1][0]) * ph.W, (S.line[0][1] - S.line[1][1]) * ph.H) * S.view.s < 24) { hint(HINTS.ruler, true); S.line = null; $('ruler').setAttribute('hidden', ''); $('cal').hidden = true; } else { $('cal').hidden = false; calNote(); $('cal-cm').focus(); hint(''); } } if (act.t === 'zone') { for (const k of ['kind', 'mask', 'gm']) ph[k] = ph[k].slice(); listZones(); editor(); draw(); } if (act.t === 'ink') { editor(); hint(S.add && act.out > .6 * act.all ? 'Qui vedo lo sfondo, non pelle. Se è pelle, aggiungila prima con "Correggi pelle".' : HINTS.ink, true); } dragged = act.t === 'pan' && act.far ? performance.now() : 0; act = null; gripLook(); ui(); if (touch() && !S.tool && !pts.size) refit(true); };
view.addEventListener('pointerup', up); view.addEventListener('pointercancel', up);
// la cornice sparisce toccando altrove o con Esc e torna quando si tocca il tatuaggio o un suo comando
for (const n of ['input', 'click']) $('edit').addEventListener(n, e => { if (S.rest && e.target.closest('input,button:not(.info)')) { S.rest = false; draw(); } }, true);
/* Touchpad: il browser manda le due dita come rotella e il pizzico come rotella + ctrl. Il bersaglio resta fisso per tutto il gesto. */
let wh = null, whT = 0;
const isMouse = e => e.deltaMode === 1 || (!e.deltaX && Math.abs(e.deltaY) >= 50 && Math.abs(e.wheelDeltaY || 0) % 120 === 0);
const target = p => { const l = sel(); return !S.tool && l && (S.v3 || !S.rest) && hit(...at(p)) === S.sel ? l : null; };
const slide = (l, dx, dy) => { const f = S.v3 ? R.scale3(cam.c, g, stage.clientWidth, stage.clientHeight) * g.grid[0] / ph.W : S.view.s, x = wh.x + dx / f / ph.W, y = wh.y + dy / f / ph.H; wh.x = x; wh.y = y; moveTo(l, x, y); };
view.addEventListener('wheel', e => {
  e.preventDefault(); if (!ph) return; const p = pos(e); if (!wh) { const l = target(p); wh = { l, x: l && l.x, y: l && l.y, mouse: isMouse(e) }; if (l) mark('disegno regolato', {}, 'wheel'); } clearTimeout(whT); whT = setTimeout(() => { wh = null; }, 220);
  const l = wh.l, pinch = Math.exp(-Math.max(-50, Math.min(50, e.deltaY)) * .01), wheel = Math.exp(-e.deltaY * (e.deltaMode ? .03 : .0012));
  if (S.tool === 'mask' && e.altKey) { S.bs = Math.min(140, Math.max(4, S.bs * wheel)); return editor(); }
  if (!l) { halt(); if (e.ctrlKey) zoom(pinch, ...p); else if (wh.mouse) zoom(wheel, ...p); else if (S.v3) { cam.grab(); cam.turn(-e.deltaX * .005, -e.deltaY * .005); cam.grab(); } else { S.view.x -= e.deltaX; S.view.y -= e.deltaY; draw(); } return; }
  if (e.altKey || (e.shiftKey && wh.mouse)) l.rot = wrapA(l.rot + (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * .004); else if (e.ctrlKey) resize(l, l.w * pinch); else if (wh.mouse) resize(l, l.w * wheel); else { quick(160); slide(l, -e.deltaX, -e.deltaY); }
  ui(); draw();
}, { passive: false });
{ let q = null; // Safari su Mac: pizzico e rotazione veri
  stage.addEventListener('gesturestart', e => { e.preventDefault(); if (pts.size) return; const p = pos(e), l = target(p); if (l) mark('misura e rotazione'); q = { l, w: l && l.w, r: l && l.rot, s: 1, p }; });
  stage.addEventListener('gesturechange', e => { e.preventDefault(); if (!q) return; if (q.l) { resize(q.l, q.w * e.scale); q.l.rot = wrapA(q.r + e.rotation * Math.PI / 180); ui(); draw(); } else { zoom(e.scale / q.s, ...q.p); q.s = e.scale; } });
  stage.addEventListener('gestureend', e => { e.preventDefault(); q = null; }); }
for (const [n, sx, sy, sd] of HS) {
  const h = document.createElement('button'); h.id = 'h-' + n; h.className = 'handle' + (sd ? ' side' : n === 'rot' ? ' rot' : ''); h.setAttribute('aria-label', HN[n] || 'Ingrandisci'); h.tabIndex = -1; $('handles').append(h); let s = null;
  h.addEventListener('pointerdown', e => { const l = sel(); if (!l || e.button) return; h.setPointerCapture(e.pointerId); mark(n === 'rot' ? 'rotazione' : 'misura'); const c = toScreen(l.x, l.y), p = pos(e); s = { c, p, d: Math.max(12, Math.hypot(p[0] - c[0], p[1] - c[1])), a: Math.atan2(p[1] - c[1], p[0] - c[0]), w: l.w, h: l.h, r: l.rot }; if (sd) { S.reach = 2.5; wrap(l); S.reach = 1; s.map = { ...l, uv: l.uv }; s.o = under(s.map, p); quick(); } });
  h.addEventListener('pointermove', e => { const l = sel(); if (!s || !l) return; const p = pos(e);
    if (n === 'rot') { let r = wrapA(s.r + Math.atan2(p[1] - s.c[1], p[0] - s.c[0]) - s.a); const q = Math.round(r / (Math.PI / 4)) * Math.PI / 4; if (Math.abs(r - q) < .035) r = q; l.rot = r; }
    else if (sd) { const o = under(s.map, p); if (!o || !s.o) return; const k = sx ? 'w' : 'h', dir = sx || sy, v = lim(s[k] + (o[sx ? 0 : 1] - s.o[sx ? 0 : 1]) * dir), m = (v - s[k]) / 2 * dir; // il lato opposto resta fermo
      if (e.altKey) l[k] = lim(s[k] + 2 * (v - s[k])); else { const c = locate(s.map, sx ? m : 0, sx ? 0 : m); l[k] = v; if (c && c[2] < 1 && inArea(l, c[0], c[1])) { l.x = c[0]; l.y = c[1]; l.dirty = true; } } }
    else { const f = Math.hypot(p[0] - s.c[0], p[1] - s.c[1]) / s.d; shape(l, s.w * f, s.h * f); }
    ui(); draw(); });
  for (const k of ['pointerup', 'pointercancel']) h.addEventListener(k, () => { s = null; settle(); });
}
view.addEventListener('keydown', e => { const turn = S.v3 && { ArrowLeft: [-.12, 0], ArrowRight: [.12, 0], ArrowUp: [0, -.12], ArrowDown: [0, .12] }[e.key]; if (turn) { e.preventDefault(); cam.grab(); if (!S.v3) return; cam.turn(...turn); return cam.grab(); } const l = sel(), d = e.shiftKey ? .01 : .002, m = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] }[e.key]; if (!l || (S.rest && !S.v3)) return; if (m) { e.preventDefault(); mark('spostamento', {}, 'arrows'); if (inArea(l, l.x + m[0], l.y + m[1])) { l.x += m[0]; l.y += m[1]; l.dirty = true; draw(); } } else if ({ q: 1, e: 1 }[e.key.toLowerCase()]) { mark('rotazione', {}, 'qe'); l.rot = wrapA(l.rot + (e.key.toLowerCase() === 'q' ? -1 : 1) * (e.shiftKey ? 5 : 1) * Math.PI / 180); ui(); draw(); } else if (/^[+=-]$/.test(e.key)) { mark('misura', {}, '+-'); resize(l, l.w * (e.key === '-' ? .98 : 1.02)); ui(); draw(); } });
addEventListener('keydown', e => { // Ctrl+Z, Ctrl+Maiusc+Z e Ctrl+Y. Dove si scrive restano quelli del testo
  const k = e.key.toLowerCase(), t = e.target, paper = document.body.classList.contains('studio'); if (!(e.ctrlKey || e.metaKey) || e.altKey || k !== 'z' && k !== 'y' || document.querySelector('dialog[open]')) return; if (paper ? !api.onSheet() : !/^(edit|cover)$/.test(now)) return;
  if (/^(INPUT|TEXTAREA)$/.test(t.tagName) && !/^(range|checkbox|radio|button)$/.test(t.type)) { if (!t.closest('#edit')) return; t.blur(); } e.preventDefault(); const redo = k === 'y' || e.shiftKey; paper ? studio.undo(redo) : back(redo); });

/* ---------- pannello ---------- */
const S2W = v => .5 * Math.pow(160, v), W2S = w => Math.log(w / .5) / Math.log(160);
const thumb = c => { const k = 96 / Math.max(c.width, c.height), t = canvas(c.width * k, c.height * k), x = t.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, t.width, t.height); return t; };
let zoneKey = ''; function panelZones() {
  if (!ph) $('zone-note').textContent = ''; if (!ph || !ph.zones) return; $('zone-note').textContent = ph.scan || (!ph.fixed && (ph.sure < .7 || ph.doubt >= B.ASK || ph.turn) ? 'Non sono sicuro di cosa si vede: controlla i nomi e correggi se serve.' : 'Se un nome è sbagliato, cambialo dall\'elenco.'); $('show-zones').checked = !!S.zones; 
  const key = ph.zones.map(z => z.id + z.part + z.side + Math.round(z.share * 100)).join() + !!ph.back; if (key === zoneKey) return; zoneKey = key;
  $('list').replaceChildren(...ph.zones.map((z, i) => { const li = document.createElement('li'), dot = document.createElement('i'), s = document.createElement('select'), o = document.createElement('span'); dot.style.background = HUE[z.part]; s.setAttribute('aria-label', 'Zona ' + (i + 1)); s.append(...Object.entries(PARTS).map(([k]) => new Option(k === z.part ? zoneName(z) : PARTS[k][0], k))); if (ph.zones.length > 1) { const x = new Option('Togli questa zona', 'x'); x.dataset.bad = ''; s.append(x); } s.value = z.part;
    s.onchange = () => { if (s.value === 'x') return cutZone(z); const k = G.KINDS.indexOf(s.value); mark('nome della zona', { p: true }); ph.kind = ph.kind.map((v, j) => ph.at[j] === z.id ? k : v); S.zones = true; zoneKey = ''; fixParts(); }; o.textContent = Math.max(1, Math.round(z.share * 100)) + '%'; li.append(dot, s, o); return li; }), ...(ph.back ? [Object.assign(document.createElement('li'), { className: 'back' })] : []));
  if (ph.back) { const b = document.createElement('button'); b.textContent = 'Rimetti la zona tolta'; b.onclick = () => { mark('zona rimessa', { p: true }); const q = ph.back; Object.assign(ph, { mask: q.mask, kind: q.kind }); const fixed = q.fixed; ph.gm = G.resample(ph.mask, ph.w, ph.h, ...g.grid).map(v => v > .5 ? 1 : 0); const me = ph; fixParts().then(ok => { if (ok) me.fixed = fixed; }); hint(''); }; $('list').lastChild.append(b); }
}
/** Le icone stanno in una barra a parte, che si apre dalla scheda e resta li' finche' non la si chiude. */
const areaShown = on => !!(on && S.pick && !S.rest && !S.tool && !S.zones && !S.before && !S.split && !((bar() || land()) && now === 'cover'));
const slip = () => { const c = $('edit'); c.classList.add('glide'); clearTimeout(slip.t); slip.t = setTimeout(() => c.classList.remove('glide'), 420); };
$('area-b').onclick = () => { slip(); S.pick = !S.pick; ui(); draw(); }; $('area-x').onclick = () => { slip(); S.pick = false; ui(); draw(); };
let areaKey = ''; /** Le parti del corpo che si vedono, come icone: accesa quella dove sta il tatuaggio, toccandone un'altra ci va. */
function panelArea() {
  const l = sel(), by = new Map(); if (l && ph && ph.zones && !ph.busy) for (const z of ph.zones) if (z.share > .012 && !by.has(z.part + z.side)) by.set(z.part + z.side, z); const on = by.size > 1; $('area-b').hidden = !on; $('area-box').hidden = !areaShown(on); $('area-b').setAttribute('aria-expanded', !$('area-box').hidden); if (!on) return;
  const L = [...by.values()].sort((a, b) => ORDER.indexOf(a.part) - ORDER.indexOf(b.part)), i = cellAt(l.x, l.y), here = ph.zones.find(z => z.id === ph.at[i]), free = areaOf(l) === null, me = here && (by.has(here.part + here.side) ? here.part + here.side : ''), back = L.some(z => z.part === 'schiena'), key = L.map(z => z.id + z.part + z.side).join() + me + free; if (key === areaKey) return; areaKey = key; $('area-fig').innerHTML = figure(here ? here.part : '', here ? here.side : '', back); $('area-n').textContent = free ? 'Libera' : here ? short(here.part, here.side, PARTS[here.part][0]) : '';
  const spot = (svg, side, tip, pressed, f) => { const b = document.createElement('button'); b.innerHTML = svg; if (side) b.append(Object.assign(document.createElement('small'), { textContent: side })); b.title = tip; b.setAttribute('aria-label', tip); b.setAttribute('aria-pressed', pressed); b.onclick = f; return b; };
  const group = (name, L) => { const g = document.createElement('div'), q = document.createElement('div'), s = document.createElement('span'); g.className = 'ag'; q.append(...L); s.textContent = name; s.setAttribute('aria-hidden', true); g.append(q, s); g.classList.toggle('two', L.length > 1); g.classList.toggle('on', L.some(b => b.getAttribute('aria-pressed') === 'true')); if (L.length < 2) s.onclick = () => L[0].click(); return g; };
  $('area').need = 0; $('area').replaceChildren(...pairs(L).map(q => group(label(q[0].part, PARTS[q[0].part][0]), q.map(z => spot(figure(z.part, z.side, back), { s: 'sx', d: 'dx' }[z.side], `Sposta su: ${zoneName(z).toLowerCase()}`, me === z.part + z.side, () => toZone(sel(), z))))), group('Libero', [spot(figure(''), '', free ? 'Il tatuaggio può andare ovunque: tocca per tenerlo nella zona dove sta' : 'Lascialo passare da una parte del corpo all\'altra', free, () => { const l = sel(), e = free && areaAt(l.x, l.y); if (free && !e) return; mark('parte del corpo'); l.area = free ? e.id : Z.ALL; l.dirty = true; flash(); ui(); draw(); })]));
  { const a = $('area'), q = a.querySelector('.on'), i = q ? [...a.children].indexOf(q) : -1; if (i !== a.at) { a.at = i; if (q && a.scrollWidth > a.clientWidth + 4) requestAnimationFrame(() => a.scrollTo({ left: q.offsetLeft - a.offsetLeft - (a.clientWidth - q.offsetWidth) / 2, behavior: calm.matches ? 'auto' : 'smooth' })); } }
}
const TABS = { pelle: 'Pelle', zone: 'Zone del corpo', tat: 'Tatuaggi presenti', nei: 'Nei', misure: 'Misure', vers: 'Versioni' };
/** Pannello accanto ai comandi di sinistra. Aprendolo la foto mostra subito quello di cui parla. */
function panelOpen(t) { if (t && S.side && S.tab === t && touch() && sideBox.low()) return sideBox.up(); const on = !!t && !(S.side && S.tab === t), was = S.side; if (S.tool) tool(S.tool); S.side = on; if (on) S.tab = t; S.zones = on && t === 'zone'; cover.marks(on && t === 'tat'); if (on && t !== 'vers' && t !== 'misure') { S.v3 = false; S.split = 0; } cardKey = ''; ui(); if (on && !was) sideBox.open(); draw(); refit(); }
const tabs = $('dock').querySelectorAll('[data-t]'); for (const b of tabs) b.onclick = () => panelOpen(b.dataset.t); $('side-x').onclick = () => panelOpen(''); $('dock-fig').innerHTML = figure('');
$('more-b').onclick = () => { S.more = !S.more; ui(); draw(); };
let shown = ''; function ui() {
  panelArea(); $('p-edit').dataset.tab = S.tab; $('side-t').textContent = TABS[S.tab]; for (const b of tabs) b.setAttribute('aria-pressed', !!S.side && b.dataset.t === S.tab); $('side').hidden = !S.side || now === 'cover'; $('dock').hidden = now === 'cover' || !ph; $('more-box').hidden = !S.more; $('more-b').setAttribute('aria-expanded', !!S.more); $('p-cover').hidden = now !== 'cover'; $('tray').hidden = !ph || !!S.tool; $('zoom').hidden = !ph; $('split').querySelector('span').textContent = S.split ? 'Chiudi' : 'Prima';
  const l = sel(); if (!l) $('edit').hidden = true; $('op').disabled = !l; arrows();
  if (l) { $('dims').textContent = `${nf(l.w)} cm`; $('hgt').value = W2S(l.h); if (document.activeElement !== $('hgt-cm')) $('hgt-cm').value = l.h.toFixed(1).replace('.', ','); { const q = arts.get(l.art).canvas, k = l.h / l.w * q.width / q.height; $('stretch-o').textContent = `${k > 1 ? 'Allungato' : 'Schiacciato'} del ${Math.round(Math.abs(k - 1) * 100)}% rispetto al disegno`; $('stretch-o').hidden = $('ratio').hidden = Math.abs(k - 1) <= .01; } $('size').value = W2S(l.w); if (document.activeElement !== $('size-cm')) $('size-cm').value = l.w.toFixed(1).replace('.', ',').replace(',0', ''); { const v = $('size-cm').value; $('size-cm').style.width = v.replace(',', '').length * .635 + v.includes(',') * .28 + .04 + 'em'; } const d = Math.round(l.rot * 180 / Math.PI); $('rot').value = d; $('rot-o').textContent = d + '°'; $('op').value = l.opacity; $('op-o').textContent = Math.round(l.opacity * 100) + '%'; for (const k of ['lit', 'dim']) { $(k).value = l[k] || 0; $(k + '-o').textContent = Math.round((l[k] || 0) * 100) + '%'; } const c = arts.get(l.art).cut; $('cut').value = c; $('cut-o').textContent = Math.round(c * 200) + '%'; }
  $('depth').value = S.depth; $('depth-o').textContent = Math.round(S.depth * 100) + '%'; $('rel').value = S.rel; $('rel-o').textContent = Math.round(S.rel * 100) + '%'; $('how').textContent = !ph || /con l'AI/.test(ph.how) ? '' : ph.how; document.body.classList.toggle('nophoto', !ph); document.body.classList.toggle('in3d', S.v3 && !!ph); if (now === 'cover') cover?.panel(); else cover?.old(); nei?.panel(); $('empty').hidden = !!ph || !!S.loading; $('hint').classList.toggle('busy', !!(ph && ph.busy)); $('on-skin').hidden = S.layers.length < 2; panelZones();
  if (ph) { $('scale-o').textContent = S.cm ? 'Misure reali, prese col metro.' : ph.net ? `Centimetri stimati dalla foto, larga circa ${nf(g.grid[0] / g.perCm, 0)} cm: possono sbagliare del 10-20%. Per misure esatte premi "Misura col metro".` : `Centimetri stimati: suppongo ${PARTS[S.part][0].toLowerCase()} di ${nf(PARTS[S.part][1])} cm di larghezza.`; $('scale-o').classList.toggle('ok', !!S.cm); }
  { const k = S.depth; [...$('shape').children].forEach((b, i) => b.setAttribute('aria-pressed', Math.abs(k - SHAPES[i]) < .03)); }
  for (const id of ['age', 'age2']) for (const b of $(id).children) b.setAttribute('aria-pressed', +b.value === S.age || (id === 'age' && b.value === '1' && S.age > 1 && S.age < 4));   $('grid').checked = S.grid; $('v3d').setAttribute('aria-pressed', S.v3 && !cam.leaving); $('split').setAttribute('aria-pressed', !!S.split); $('v3-bar').hidden = !S.v3 || !ph; $('cv-modes').hidden = now !== 'cover' || S.v3; $('v3-spin').setAttribute('aria-pressed', cam.spinning); $('v3-clay').setAttribute('aria-pressed', S.clay); view.classList.toggle('aim', !!S.tool);
  fill($('work')); sheetVars(); { const a = l && arts.get(l.art); for (const b of $('lib').querySelectorAll('button')) if (b.mine) b.classList.toggle('on', !!a && b.mine(a)); }
  const key = S.layers.map(l => l.art + ':' + arts.get(l.art).cut).join() + '|' + S.sel; if (key !== shown) { shown = key; $('placed').replaceChildren(...S.layers.map((l, i) => { const b = document.createElement('button'); b.append(thumb(arts.get(l.art).canvas)); b.setAttribute('aria-label', 'Seleziona tatuaggio ' + (i + 1)); b.setAttribute('aria-pressed', i === S.sel); b.onclick = () => { S.sel = i; S.rest = false; ui(); draw(); }; const d = document.createElement('div'), x = document.createElement('button'); x.className = 'x'; x.textContent = '×'; x.title = 'Rimuovi dalla pelle'; x.setAttribute('aria-label', 'Rimuovi tatuaggio ' + (i + 1)); x.onclick = () => drop(i); d.append(b, x); return d; })); }
}
let calThen = null; const HINTS = { ruler: 'Misura col metro un tratto di pelle vicino al tatuaggio, poi trascina la stessa linea sulla foto.', mask: '', zone: 'Colora la pelle con la zona scelta, o passa a Togli per escluderla.', ink: 'Passa sulle parti di tatuaggio che mancano, anche se sono nere piene. Poi premi Fatto.', neo: 'Passa sopra al neo, o cerchialo: il bordo preciso lo trovo io.' };
function tool(t) { if (!ph) return hint('Carica prima la foto del cliente.'); if (t && t !== S.tool && /mask|zone/.test(S.tool) && T.past.length) tool(''); if (ph.shaping && t && t !== S.tool) { const me = ph; me.shaping.then(() => { if (ph === me) tool(t); }); return; } const was = S.tool, done = held() && commit(was); calThen = null; S.tool = S.tool === t ? '' : t; S.hand = false; if (touch() && S.side) S.side = false; if (touch()) queueMicrotask(() => refit(true)); if (S.v3 && S.tool) S.v3 = false; hint(S.tool ? HINTS[S.tool] : '', S.tool !== 'zone'); if (S.tool !== 'ruler') { $('ruler').setAttribute('hidden', ''); $('cal').hidden = true; S.line = null; } if (was === 'mask' && S.tool !== 'mask') { if (done) { ph.back = null; ph.mask = G.tidyMask(ph.mask, ph.w, ph.h); ph.hand = !reread; hint('Aggiorno la pelle…', true); const me = ph; reshape().then(() => { if (ph === me && !me.shaping && $('hint').textContent === 'Aggiorno la pelle…') hint(''); }); } else R.setMask(ph.soft, ph.w, ph.h); } if (S.tool === 'mask') { lastWand = null; seen = null; reread = false; } if (S.tool === 'neo') { S.add = true; nei.bar(); } if (S.tool === 'zone' || S.tool === 'ink') { S.zk = S.part; S.add = true; whole = { mask: ph.mask, gm: ph.gm, path: ph.skinOf === ph.mask ? ph.skinP : null }; } if (was === 'zone' && S.tool !== 'zone' && done) fixParts(); if (was === 'ink' && S.tool !== 'ink' && done) { const me = ph; me.closing = new Promise(ok => setTimeout(() => { hint('Aggiorno il tatuaggio…', true); requestAnimationFrame(() => setTimeout(() => inkDone(me).catch(x => console.warn('Tatuaggio', x)).then(ok), 20)); })).then(() => { me.closing = null; }); } editor(); ui(); draw(); }
for (const t of ['ruler', 'mask']) $('t-' + t).onclick = () => tool(t);
/** Lunghezza in celle fra due punti della foto: camminando sulla pelle, come un metro da sarta, o dritta come un righello. */
function between(a, b, flat) {
  const [w, h] = g.grid, line = Math.hypot((a[0] - b[0]) * w, (a[1] - b[1]) * h); if (flat || !onSkin(...a) || !onSkin(...b)) return line; const me = ph.parts[cellAt(...a)], P = ph.parts.map((v, i) => v === me && ph.gm[i] ? 1 : 0);
  const uv = G.tattooMap(ph.vol, P, w, h, a[0] * w - .5, a[1] * h - .5, line * 2.2 + 10, Math.max(4, line * .3)), q = G.sampleUV(uv, w, h, b[0] * w - .5, b[1] * h - .5); return q ? Math.max(line, Math.hypot(...q)) : line;
}
/** Cambia la scala lasciando i disegni grandi uguali sulla foto: cambiano solo i centimetri. */
function rescale(cm) { mark('misure reali'); const was = g.perCm; S.cm = cm; surface(); const k = was / g.perCm; S.layers.forEach(l => { l.w *= k; l.h *= k; l.dirty = true; }); api.onScale?.(k); ui(); draw(); return k; }
const calNote = () => { const l = S.line; if (!l) return; $('cal-n').textContent = `Ora l'app lo stima ${nf(between(...l, !$('cal-skin').checked) / g.perCm)} cm.`; }; $('cal-skin').onchange = calNote; $('cal-no').onclick = () => { calThen = null; tool('ruler'); };
$('cal').onsubmit = e => {
  e.preventDefault(); const cm = parseFloat($('cal-cm').value.replace(',', '.')), [a, b] = S.line || []; if (!a) return; if (!(cm >= .5 && cm <= 250)) { $('cal-n').textContent = 'Scrivi quanti centimetri misura il tratto.'; return $('cal-cm').focus(); }
  const d = between(a, b, !$('cal-skin').checked), then = calThen; if (d < 6) { $('cal-n').textContent = 'La linea è troppo corta: tracciane una più lunga.'; return; } calThen = null; tool('ruler'); rescale(d / cm * ph.W / g.grid[0]); const l = sel(); $('cal-cm').value = '';
  if (then) return then(); hint(l ? `Misure reali impostate. Sulla foto non cambia nulla: il tatuaggio che vedi è ${nf(l.w)} × ${nf(l.h)} cm.` : 'Misure reali impostate.', false, undoIt);
};
$('m-add').onclick = () => { S.add = true; editor(); }; $('m-sub').onclick = () => { S.add = false; editor(); }; $('e-wand').onclick = () => { S.etool = 'wand'; editor(); }; $('e-brush').onclick = () => { S.etool = 'brush'; editor(); };
$('bsize').oninput = e => { S.bs = +e.target.value; editor(); }; $('wtol').oninput = e => { S.wt = +e.target.value; editor(); if (lastWand) runWand(); }; $('wtol-0').textContent = 'Torna a ' + WT; $('wtol-0').onclick = () => { S.wt = WT; editor(); if (lastWand) runWand(); };
for (const k of ['e-', 'z-', 'n-', '']) { $(k + 'undo').onclick = () => back(); $(k + 'redo').onclick = () => back(true); } $('e-reset').onclick = async () => { keepMask(); lastWand = null; let f = null; try { f = A.skinOf(ph, await aiBody(ph.sg)); } catch (x) { /* resta il colore */ } if (S.tool !== 'mask') return; ph.mask = f || colorScan(); reread = true; showMask(); }; $('e-done').onclick = () => tool('mask'); $('re-skin').onclick = () => rescan('skin'); $('re-zone').onclick = () => rescan('zones');
addEventListener('keydown', e => { if (S.tool !== 'mask' || /text|number/.test(e.target.type) || e.ctrlKey || e.metaKey) return; const k = e.key.toLowerCase(); if (k === '[' || k === ']') S.bs = Math.min(140, Math.max(4, S.bs * (k === ']' ? 1.2 : 1 / 1.2))); else if (k === 'x') S.add = !S.add; else if (k === 'w') S.etool = 'wand'; else if (k === 'b') S.etool = 'brush'; else if (k === 'escape') return tool('mask'); else return; editor(); });
const live = (id, f, t) => { let on = null; $(id).addEventListener('input', () => { if (!on || hist.past.at(-1) !== on) on = mark(t, {}, id); f(parseFloat($(id).value.replace(',', '.'))); ui(); draw(); }); $(id).addEventListener('change', () => (on = null)); };
const side = (k, v) => { const l = sel(); if (!l || !(v > 0)) return; if (S.lock) resize(l, k === 'w' ? v : l.w * v / l.h); else l[k] = lim(v); };
live('size', v => side('w', S2W(v)), 'misura'); live('size-cm', v => side('w', v), 'misura'); live('hgt', v => side('h', S2W(v)), 'misura'); live('hgt-cm', v => side('h', v), 'misura'); $('lock').onchange = e => (S.lock = e.target.checked);
$('ratio').onclick = () => { const l = sel(), c = arts.get(l.art).canvas; mark('proporzioni'); shape(l, l.w, l.w * c.height / c.width); ui(); draw(); }; live('rot', v => sel() && (sel().rot = v * Math.PI / 180), 'rotazione'); live('op', v => sel() && (sel().opacity = v), 'intensità'); for (const k of ['lit', 'dim']) live(k, v => { const l = sel(); if (l) v ? l[k] = v : delete l[k]; }, 'luci e ombre della pelle');
/** Rifa' la pulizia dello sfondo di un disegno. Ritorna di quanto cambia la sua forma, 0 se non resterebbe niente. */
function recut(a, v) { const c = clean(a.src, a.src.naturalWidth || a.src.width, a.src.naturalHeight || a.src.height, v); if (!c) return 0; const k = c.height / c.width * a.canvas.width / a.canvas.height; a.cut = v; a.canvas = c; R.del(a.tex); a.tex = R.tex(c, { mip: true, premul: true }); return k; }
live('cut', v => { const l = sel(), k = l && recut(arts.get(l.art), v); if (k) S.layers.forEach(q => { if (q.art === l.art) q.h *= k; }); }, 'pulizia dello sfondo');
[...$('shape').children].forEach((b, i) => (b.onclick = () => { mark('forma'); S.depth = SHAPES[i]; showForm(); surface(); }));
$('auto').onclick = () => { mark('forma'); S.depth = S.rel = 1; showForm(); volume(); };
live('depth', v => { showForm(); S.depth = v; surface(); }, 'forma'); live('rel', v => { showForm(); S.rel = v; surface(); }, 'forma');
$('zk').append(...Object.entries(PARTS).map(([k, v]) => new Option(v[0], k))); $('zk').onchange = e => { S.zk = e.target.value; }; $('zsize').oninput = e => { S.bs = +e.target.value; editor(); }; $('z-done').onclick = () => tool(S.tool); $('ink-add').onclick = () => { S.add = true; editor(); }; $('ink-sub').onclick = () => { S.add = false; editor(); };
const colors = () => { if (!ph) return; S.zones = !S.zones; if (S.zones) S.v3 = false; ui(); draw(); }; $('show-zones').onclick = colors; $('t-zone').onclick = () => tool('zone');
for (const [id, L] of [['age', [4, 0, 1]], ['age2', [1, 2, 3]]]) $(id).append(...L.map(i => { const b = document.createElement('button'); b.value = i; b.textContent = AGES[i][0]; b.onclick = () => { mark('aspetto del tatuaggio'); S.age = i; ui(); draw(); }; return b; }));
$('turn').onclick = () => { const l = sel(); if (!l) return; mark('rotazione'); l.rot = wrapA(l.rot + Math.PI / 2); ui(); draw(); };
$('flip').onclick = () => { mark('disegno specchiato'); sel().flip = !sel().flip; draw(); }; $('del').onclick = () => drop(S.sel);
function drop(i) { const l = S.layers[i]; if (!l) return; mark('tatuaggio tolto'); R.del(l.uvT); S.layers.splice(i, 1); S.sel = i === S.sel ? S.layers.length - 1 : S.sel - (i < S.sel); ui(); draw(); hint('Tatuaggio rimosso.', false, undoIt); }
$('dup').onclick = () => { if (!sel()) return; const l = sel(); mark('copia'); const y = l.y + .08; S.layers.push({ ...l, uvT: null, uv: null, y: inArea(l, l.x, y) ? y : l.y, dirty: true }); S.sel = S.layers.length - 1; ui(); draw(); };
$('zin').onclick = () => zoomBtn(1.25); $('zout').onclick = () => zoomBtn(.8); $('fit').onclick = fitAll;
/* la linea parte a meta' della foto che si vede, non sotto un pannello */ const midline = () => { if (!touch()) return .5; const f = free(), v = heading(), a = Math.max(f.l, v.x), b = Math.min(f.r, v.x + ph.W * v.s); return b - a > 80 ? (a + b) / 2 / stage.clientWidth : .5; };
$('split').onclick = () => { if (!ph) return; if (!S.layers.length) return hint('Metti prima un disegno sulla pelle.'); S.split = S.split ? 0 : midline(); if (S.split) { S.zones = false; S.v3 = false; if (S.tool) tool(S.tool); hint('Trascina la linea per confrontare prima e dopo.'); } else hint(''); ui(); draw(); };
{ const c = $('cmp'), to = x => { S.split = Math.min(.98, Math.max(.02, x)); draw(); }; c.onpointerdown = e => { e.stopPropagation(); c.setPointerCapture(e.pointerId); c.on = true; }; c.onpointermove = e => { if (c.on) { e.stopPropagation(); to(pos(e)[0] / stage.clientWidth); } }; c.onpointerup = c.onpointercancel = e => { e.stopPropagation(); c.on = false; }; c.onkeydown = e => { const d = { ArrowLeft: -.02, ArrowRight: .02 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); to(S.split + d); } }; }
/* ---------- stampa a misura ---------- */
const PR = { mode: 'orig', mirror: false, old: false, all: false, what: 'tat', cm: 5 }; try { PR.cm = +localStorage.getItem('pt-printer') || 5; } catch { /* facoltativo */ }
const lined = a => { if (PR.mode === 'orig') return a; const c = canvas(a.width, a.height), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(a, 0, 0); const d = x.getImageData(0, 0, c.width, c.height); stencil(d.data, c.width, c.height, { mode: 'lines', det: .55, thick: 0 }); x.putImageData(d, 0, 0); return c; };
const nameOf = l => { const a = arts.get(l.art); return a.name || (a.sample !== undefined ? SAMPLES[a.sample][0] : ''); };
/** Il foglio di un tatuaggio: il disegno com'e' sulla pelle (stirato, tagliato attorno al vecchio), con il vecchio in grigio se serve per allinearlo. */
function paper(l) {
  let a = lined(arts.get(l.art).canvas); const mirror = PR.mirror !== !!l.flip, cut = l.skip && cover.cut(l), o = PR.old && cover.oldUnder(l), B = o ? o.box : { x0: -l.w / 2, y0: -l.h / 2, x1: l.w / 2, y1: l.h / 2 }; if (!cut && !o) return { art: a, w: l.w, h: l.h, mirror, name: nameOf(l) };
  if (cut) { const c = canvas(a.width, a.height), x = c.getContext('2d'); x.drawImage(a, 0, 0); x.globalCompositeOperation = 'destination-out'; x.imageSmoothingQuality = 'high'; x.drawImage(cut, 0, 0, c.width, c.height); a = c; } if (!o) return { art: a, w: l.w, h: l.h, mirror, name: nameOf(l) };
  const w = B.x1 - B.x0, h = B.y1 - B.y0, q = Math.min(120, a.width / l.w, 3000 / Math.max(w, h)), c = canvas(w * q, h * q), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(o.cv, 0, 0, c.width, c.height); x.drawImage(a, (-l.w / 2 - B.x0) * q, (-l.h / 2 - B.y0) * q, l.w * q, l.h * q); return { art: c, w, h, mirror, name: nameOf(l) };
}
const papers = () => { if (PR.what === 'art') return [{ ...PR.art, art: lined(PR.art.art), mirror: PR.mirror }]; if (PR.what === 'old') { const t = cover.trace(); return t ? [{ ...t, art: lined(t.art), mirror: PR.mirror, name: 'Vecchio tatuaggio' }] : []; } return (PR.all ? S.layers : [sel()]).filter(l => l && l.uv).map(paper); };
const gray = a => { const c = canvas(a.width, a.height), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(a, 0, 0); const d = x.getImageData(0, 0, c.width, c.height), p = d.data; for (let i = 0; i < p.length; i += 4) p[i] = p[i + 1] = p[i + 2] = p[i] * .299 + p[i + 1] * .587 + p[i + 2] * .114; x.putImageData(d, 0, 0); return c; };
const printer = initPrinter({ PR, hint, download, papers: () => PR.o.color === 'gray' ? papers().map(p => ({ ...p, art: gray(p.art) })) : papers(), measure: () => { const w = PR.what; S.rest = true; if (S.tool !== 'ruler') tool('ruler'); calThen = () => openPrint(w); },
  name: () => PR.what === 'art' ? (PR.art.name || 'Stencil').replace(/[\\/:*?"<>|]+/g, ' ') : api.fileName() + (PR.what === 'old' ? ' - ricalco' : ' - stencil'), info: () => ({ title: PR.what === 'old' ? 'Stampa il ricalco' : 'Stampa', own: PR.what === 'art', sized: PR.what === 'art' && !!PR.art.sized, cm: S.cm, many: PR.what === 'tat' && S.layers.length > 1, old: PR.what === 'tat' && !!cover.oldUnder(sel()), skip: PR.what === 'tat' && S.layers.some(l => l.skip && (PR.all || l === sel())) }) });
function openPrint(what = 'tat', a = null) { if (what === 'art') { PR.what = what; PR.art = a; PR.all = false; printer.open(); return; } if (!ph) return hint('Carica prima la foto del cliente.'); if (S.tool) tool(S.tool); if (what === 'tat' && !sel()) { if (!S.layers.length) return hint('Metti prima un disegno sulla pelle.'); S.sel = S.layers.length - 1; } settle(); paint(); PR.what = what; if (S.layers.length < 2) PR.all = false; ui(); printer.open(); }
$('to-print').onclick = () => openPrint();
$('grid').onclick = () => { S.grid = !S.grid; peek = 0; cancelAnimationFrame(peekT); ui(); draw(); };
$('v3d').onclick = () => show3(!S.v3 || cam.leaving);
for (const b of $('v3-bar').querySelectorAll('[data-v]')) b.onclick = () => cam.view(b.dataset.v);
$('v3-spin').onclick = () => { cam.auto(!cam.spinning); ui(); }; $('v3-clay').onclick = () => { S.clay = !S.clay; ui(); draw(); }; $('v3-video').onclick = () => video();
view.addEventListener('dblclick', () => { if (ph && !S.tool) fitAll(); }); stage.addEventListener('contextmenu', e => { if (!ph || e.target !== view && !e.target.closest('#handles')) return; e.preventDefault(); if (S.v3 || S.tool || e.pointerType === 'touch' || act?.far || performance.now() - dragged < 400) return; const p = pos(e), k = e.target === view ? hit(...at(p)) : S.sel; if (k >= 0) { S.sel = k; S.rest = false; ui(); draw(); } else if (!clip) return; popMenu(e.clientX, e.clientY, k >= 0 ? [{ t: 'Copia', i: 'dup', k: 'Ctrl+C', f: () => copyTat() }, { t: 'Taglia', i: 'cut', k: 'Ctrl+X', f: () => copyTat(true) }, clip && { t: 'Incolla qui', i: 'paste', k: 'Ctrl+V', f: () => pasteTat(p) }, { t: 'Duplica', i: 'dup', k: 'Ctrl+J', f: () => $('dup').click() }, { t: 'Togli', i: 'del', k: 'Canc', bad: true, f: () => drop(S.sel) }] : [{ t: 'Incolla qui', i: 'paste', k: 'Ctrl+V', f: () => pasteTat(p) }]); });
/* Copia e incolla di un tatuaggio: misura, rotazione e regolazioni comprese, anche in un altro progetto. Il disegno resta uno solo tra gli stencil, per quante copie se ne facciano. */
let clip = null; const MARK = 'Tatuaggio copiato da Calco', free4 = e => ph && !S.tool && (now === 'edit' || now === 'cover') && !document.querySelector('dialog[open]') && !(/^(TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.tagName === 'INPUT' && !/^(range|checkbox)$/.test(e.target.type));
function copyTat(cut) { const l = sel(); if (!l || !ph) return false; clip = { l: structuredClone(layersOut()[S.sel]), a: arts.get(l.art), id: l.art, ph, n: 0, own: false }; if (cut) drop(S.sel); hint(cut ? 'Tatuaggio tagliato: incollalo dove vuoi.' : 'Tatuaggio copiato: incollalo dove vuoi, anche in un altro progetto.'); return true; }
/** p: punto dello schermo; se manca o cade fuori dalla pelle, vicino all'originale (o al centro, in un altro progetto). */
function pasteTat(p) {
  if (!clip || !ph) return; const { a } = clip; let id = arts.get(clip.id) === a ? clip.id : [...arts].find(([, q]) => q === a || a.blob && q.blob === a.blob)?.[0]; if (!id) { id = a.sample !== undefined ? sampleArt(a.sample) : art(a.src, a.cut, { blob: a.blob, name: a.name, px: a.px, ...(a.from ? { from: a.from } : {}) }); if (!id) return; clip.id = id; clip.a = arts.get(id); lib(); }
  mark('tatuaggio incollato'); const l = { ...structuredClone(clip.l), art: id, uv: null, uvT: null, dirty: true }, same = clip.ph === ph, q = p && at(p); if (q && onSkin(...q)) { [l.x, l.y] = q; if (l.area !== Z.ALL || !same) delete l.area; } else if (same) { const d = .04 * ++clip.n; if (inArea(l, l.x + d, l.y + d)) { l.x += d; l.y += d; } else if (inArea(l, l.x, l.y + d)) l.y += d; } else { delete l.area; [l.x, l.y] = center(); }
  S.layers.push(l); S.sel = S.layers.length - 1; S.rest = false; S.zones = false; ui(); draw(); hint('Tatuaggio incollato.', false, undoIt);
}
for (const n of ['copy', 'cut']) document.addEventListener(n, e => { if (!free4(e) || S.rest || !sel() || String(getSelection())) return; if (copyTat(n === 'cut')) { e.preventDefault(); e.clipboardData?.setData('text/plain', MARK); clip.own = true; } });
document.addEventListener('paste', async e => { if (!free4(e)) return; const d = e.clipboardData, f = [...(d?.files || [])].find(f => /^image\//.test(f.type)), mine = clip && (!clip.own || d?.getData('text/plain') === MARK); if (mine && !(f && clip.own)) { e.preventDefault(); return pasteTat(over ? cur : null); } if (f) { e.preventDefault(); await addArt(f, (f.name || '').replace(/\.\w+$/, '').replace(/^image$/, '') || 'Immagine incollata'); } });
addEventListener('keyup', e => { if (S.before && e.key.toLowerCase() === 'b') { S.before = false; draw(); } }); addEventListener('blur', () => { if (S.before) { S.before = false; draw(); } }); // B tenuto premuto: la pelle senza tatuaggio
for (const n of ['photo-file', 'photo-file2', 'photo-file3']) $(n).onchange = async e => { const f = e.target.files[0]; if (f) await openPhoto(f); e.target.value = ''; }; $('tattoo-file').onchange = async e => { const f = e.target.files[0]; if (f) await openTattoo(f); e.target.value = ''; };
async function openFile(f, ok) { const u = URL.createObjectURL(f); try { await ok(await loadImage(u)); } catch (x) { console.error(x); S.loading = false; ui(); hint('Non riesco ad aprire questo file. Usa JPG, PNG o WebP (le foto HEIC vanno convertite).'); } finally { URL.revokeObjectURL(u); } }
addEventListener('pointerdown', () => { if (!navigator.connection?.saveData) warm(); }, { once: true }); // con il risparmio dati attivo la rete si scarica solo alla prima foto
const demoWork = () => ph && ph.demo && S.layers.every(l => arts.get(l.art).sample !== undefined);
const openPhoto = f => (S.loading = !ph, ui(), openFile(f, async im => { if (demoWork()) { S.layers.forEach(l => R.del(l.uvT)); S.layers = []; S.sel = -1; } // la rosa dell'esempio non va sulla foto del cliente
  if (S.v3) S.v3 = false; if (S.tool) tool(S.tool); forget(); cover.reset(); nei.reset(); const r = await setPhoto(im, true); if (r.gone) return; ph.blob = f; api.onPhoto?.(); if (waiting !== null) { if (arts.has(waiting) && !S.layers.length) place(waiting); waiting = null; } S.layers.forEach(l => { [l.x, l.y] = center(); delete l.area; l.dirty = true; }); ui(); draw(); await r.done; }));
const openTattoo = f => openFile(f, im => { const id = art(im, .08, { blob: f, name: f.name || '' }); if (!id) return hint('Il disegno sembra vuoto.'); if (rack && !['file', 'recent'].includes(rack.id)) showShelf(null, '', true); else lib(); place(id); keepFile(id, f); });
/** Le immagini caricate restano nella raccolta, fra le importate, senza doppioni. */
async function keepFile(id, f) { const a = arts.get(id), n = (f.name || 'Immagine').replace(/\.\w+$/, '').slice(0, 60); try { const l = await studio.saved(); if (l.some(s => s.src === 'file' && s.name === n && s.w === a.canvas.width && s.h === a.canvas.height)) return; await studio.store(a.canvas, n, null, null, 'file'); } catch (x) { console.warn(x); } }
let waiting = null; const place = id => { if (!ph) { waiting = id; return hint('Stencil aggiunto. Ora carica la foto del cliente.'); } const a = arts.get(id); addLayer(id, a.px ? a.canvas.width / a.px : a.sample !== undefined ? SAMPLES[a.sample][2] : Math.max(1, PARTS[partAt(...center())][1] * .7)); };
stage.addEventListener('dragover', e => e.preventDefault()); stage.addEventListener('drop', e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) (f.type === 'image/png' || f.type === 'image/svg+xml' ? openTattoo : openPhoto)(f); });
/** Offre un file all'utente. Ritorna false se non e' stato salvato. */
async function download(name, b) {
  try { let dl = null; if (window.claude?.use) dl = await window.claude.use('downloads');
    if (dl) await dl.save({ filename: name, data: b }); else if (!window.claude) { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); } else { hint('Il salvataggio non è disponibile in questa vista.'); return false; } return true;
  } catch (x) { console.error(x); hint(x && x.code === 'declined' ? 'File non salvato.' : 'Salvataggio non riuscito.'); return false; }
}
/** Un'oscillazione completa del corpo registrata dalla vista 3D, pronta da mandare al cliente. */
let filming = false; async function video() {
  if (!ph || filming) return; const type = ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find(t => window.MediaRecorder && MediaRecorder.isTypeSupported(t)); if (!type || !view.captureStream) return hint('Questo browser non registra video. Prova con Chrome o Safari aggiornati.');
  filming = true; if (!S.v3) { S.v3 = true; cam.enter(flat3()); } const sec = 6, parts = [], rec = new MediaRecorder(view.captureStream(30), { mimeType: type, videoBitsPerSecond: 9e6 }), end = new Promise(k => (rec.onstop = k)); rec.ondataavailable = e => e.data.size && parts.push(e.data); cam.grab(); Object.assign(cam.c, { x: 0, y: 0, z: 1 }); cam.sway(0); ui(); hint('Registro il video, sei secondi…', true); rec.start();
  const t0 = performance.now(); await new Promise(k => { const f = () => { const u = (performance.now() - t0) / sec / 1000; if (!S.v3 || !ph || u >= 1) return k(); cam.sway(u); draw(); requestAnimationFrame(f); }; f(); }); rec.stop(); await end; filming = false; if (!ph) return; hint('Preparo il video…', true); if (await download(api.fileName() + (/mp4/.test(type) ? '.mp4' : '.webm'), new Blob(parts, { type: type.split(';')[0] }))) hint('Video pronto.'); cam.view(); ui();
}
/** Prima e dopo in una sola immagine: affiancati se la foto e' alta, uno sopra l'altro se e' larga. */
async function exportPair() {
  if (!ph || !S.layers.some(l => l.uvT)) return hint('Metti prima un disegno sulla pelle.'); settle(); paint();
  const c = R.export(S.layers.filter(l => l.uvT), g, AGES[S.age][1]), q = Math.min(1, 2400 / Math.max(c.width, c.height)), w = Math.round(c.width * q), h = Math.round(c.height * q), tall = h >= w * .9, gap = Math.round(Math.max(w, h) * .012), o = canvas(tall ? 2 * w + gap : w, tall ? h : 2 * h + gap), x = o.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, o.width, o.height); x.imageSmoothingQuality = 'high';
  [['Prima', ph.work], ['Dopo', c]].forEach(([t, im], i) => { const X = tall && i ? w + gap : 0, Y = !tall && i ? h + gap : 0, f = Math.round(Math.min(w, h) * .034); x.drawImage(im, X, Y, w, h); x.font = `600 ${f}px Inter, Arial, sans-serif`; const m = x.measureText(t).width; x.fillStyle = '#12141dcc'; x.beginPath(); x.roundRect(X + f, Y + f, m + f * 1.5, f * 2, f); x.fill(); x.fillStyle = '#fff'; x.textBaseline = 'middle'; x.fillText(t, X + f * 1.75, Y + f * 2.05); });
  draw(); const b = await new Promise(k => o.toBlob(k, 'image/jpeg', .93)); if (await download(api.fileName() + ' - prima e dopo.jpg', b)) hint('Immagine "prima e dopo" pronta.');
}
async function export3() { if (!ph) return; draw(); await new Promise(k => requestAnimationFrame(() => requestAnimationFrame(k))); const b = await new Promise(k => view.toBlob(k, 'image/png')); if (await download(api.fileName() + ' - 3D.png', b)) hint('Immagine della vista 3D pronta.'); }
async function exportPhoto() {
  if (!ph) return hint('Carica prima la foto del cliente.'); hint('Preparo l\'immagine…', true); await new Promise(r => setTimeout(r, 30));
  const c = R.export(S.layers.filter(l => l.uvT), g, AGES[S.age][1]), b = await new Promise(r => c.toBlob(r, 'image/jpeg', .95)); draw(); if (await download(api.fileName() + '.jpg', b)) hint(`Immagine pronta, ${c.width} × ${c.height} pixel.`);
}
const ro = new ResizeObserver(() => { if (ph) fitView(); }); ro.observe(stage);
/** Telefono: chi sta sopra al pannello (vassoio del cover-up, avvisi, linguetta delle segnalazioni) sa quanto e' alto. */
function sheetVars() { const b = document.body.style; b.setProperty('--sheet', (now === 'cover' && phone() ? cvBox.size() : 0) + 'px'); b.setProperty('--low', (now === 'edit' || now === 'cover' ? below() : 0) + 'px'); }
const changed = live => { sheetVars(); refit(true, live); if (!live) { cardKey = ''; if (ph) draw(); } }, card = (low, more) => () => ({ layout: layout(), card: !phone(), low: land() ? 54 : wide() ? 60 : low, ...more?.() });
const sideBox = initSheet($('side'), { name: 'lato', on: () => touch() && !$('side').hidden, room: () => $('left').clientHeight, opt: card(68), change: changed, drop: () => panelOpen('') });
const cvBox = initSheet($('p-cover'), { name: 'cover', on: () => touch() && !$('p-cover').hidden, room: () => stage.clientHeight - (land() ? 64 : wide() ? 188 : (tabp() ? 96 : 64) + $('tray').offsetHeight), opt: card(68, () => phone() ? { mid: 136 } : {}), right: true, change: changed });
/** Trascinata tutta giu', la scheda lascia il tatuaggio, come toccare altrove. */
const editBox = initSheet($('edit'), { name: 'tat', head: $('e-grip'), on: () => (bar() || land()) && !$('edit').hidden && !$('edit').classList.contains('off'), room: () => stage.clientHeight - (land() ? 64 : (tabp() ? 96 + $('tray').offsetHeight : 64) + $('dock').offsetHeight), opt: card(76, () => land() ? { low: 78 } : phone() ? { mid: 140 } : { low: 76 }), right: true, change: changed, drop: () => { S.rest = true; draw(); refit(); } });
for (const m of Object.values(media)) m.addEventListener('change', () => queueMicrotask(() => { for (const b of [sideBox, cvBox, editBox]) b.again(); if (ph) fitView(); }));
{ let t = 0, h = 0; const o = new ResizeObserver(() => { const n = $('side').offsetHeight + $('p-cover').offsetHeight; if (!touch() || !n || n === h) return; h = n; sheetVars(); clearTimeout(t); t = setTimeout(refit, 230, true); }); o.observe($('side')); o.observe($('p-cover')); } // il pannello cresce quando arriva un elenco

/* ---------- stencil ---------- */
let demo = [];
const sampleArt = i => [...arts].find(([, a]) => a.sample === i)?.[0] || art(demo[i], .08, { sample: i, name: SAMPLES[i][0] });
/** Uno stencil della raccolta entra fra quelli in lavorazione, una volta sola. */
async function bringIn(it) {
  if (it.sample !== undefined) return sampleArt(it.sample); const had = [...arts].find(([, a]) => a.from === it.key); if (had) return had[0]; const b = await it.blob(); if (!b) return hint('Questo stencil non si apre più.'), null; const id = await addArt(b, it.name, { put: false, px: it.px, ...(it.cut ? { cut: it.cut } : {}) }); if (id) { arts.get(id).from = it.key; lib(); } return id;
}
/* Cosa mostra il vassoio: null = i disegni di questa prova e gli esempi; altrimenti { id, name, items } di una raccolta. */
let rack = null, shownTurn = 0;
async function showShelf(id, name, move) {
  const me = ++shownTurn, items = id ? await shelf.items(id).catch(() => null) : null; if (me !== shownTurn) return; if (id && !items) id = null; try { id ? localStorage.setItem('pt-vassoio', JSON.stringify({ id, name })) : localStorage.removeItem('pt-vassoio'); } catch { /* facoltativo */ }
  const box = $('lib'), go = move && !calm.matches, side = box.scrollHeight >= box.scrollWidth, out = side ? 'translateX(26px)' : 'translateY(18px)', wave = (from, to, easing, dur) => Promise.all([...box.children].slice(0, 12).map((e, i) => e.animate([from, to], { duration: dur, delay: i * 22, easing, fill: 'backwards' }).finished.then(() => { if (to.opacity === 0) e.style.opacity = 0; }).catch(() => {})));
  if (go) await wave({ opacity: 1, transform: 'none' }, { opacity: 0, transform: out + ' scale(.9)' }, 'ease-in', 130); if (me !== shownTurn) return; rack = id ? { id, name, items } : null; lib(); box.scrollTop = box.scrollLeft = 0; if (go) wave({ opacity: 0, transform: (side ? 'translateX(-22px)' : 'translateY(14px)') + ' scale(.9)' }, { opacity: 1, transform: 'none' }, SPRING, 420);
}
{ const m = $('lib-m'), b = $('lib-b'), set = v => { if (m.hidden === !v) return; m.hidden = !v; b.setAttribute('aria-expanded', v); };
  const open = async () => {
    const V = await shelf.views(), row = v => { const e = document.createElement('button'), s = document.createElement('span'), o = document.createElement('output'); s.textContent = v.name; o.textContent = v.n || ''; e.append(shelf.icon(v.icon), s, o); e.setAttribute('aria-pressed', (rack?.id || '') === v.id); e.onclick = () => { set(false); if ((rack?.id || '') !== v.id) showShelf(v.id, v.name, true); }; return e; }, part = (t, l) => { const s = document.createElement('section'), h = document.createElement('h3'); h.textContent = t; s.append(h, ...l); return s; };
    const all = document.createElement('button'), t = document.createElement('span'); t.textContent = 'Apri la raccolta'; all.append(shelf.icon('all'), t); all.onclick = () => { set(false); pickArt(); };
    m.replaceChildren(part('Mostra nella barra', [row({ id: '', name: 'Questa prova', icon: 'layer', n: [...arts].filter(([, a]) => a.sample === undefined).length }), ...V.base.map(row)]), ...(V.dirs.length ? [part('Cartelle', V.dirs.map(row))] : []), ...(V.who.length ? [part('Clienti', V.who.map(row))] : []), part('', [all]));
    set(true); const r = $('tray').getBoundingClientRect(), w = m.offsetWidth, h = m.offsetHeight, tall = r.height > r.width; m.style.left = Math.max(8, tall ? r.left - w - 40 : Math.min(r.left, innerWidth - w - 8)) + 'px'; m.style.top = Math.max(8, tall ? Math.min(r.top, innerHeight - h - 16) : r.top - h - (bar() ? 38 : 18)) + 'px'; m.style.transformOrigin = tall ? '100% 20px' : '20px 100%';
  };
  b.onclick = () => m.hidden ? open() : set(false); addEventListener('pointerdown', e => { if (!m.hidden && !m.contains(e.target) && !b.contains(e.target)) set(false); }, true); addEventListener('keydown', e => { if (e.key === 'Escape' && !m.hidden) { e.stopPropagation(); set(false); b.focus(); } }, true); }
/** Toglie un disegno dal vassoio; resta da parte per chi torna indietro. */
function discard(id) { const a = arts.get(id); R.del(a.tex); a.tex = null; arts.delete(id); bin.set(id, a); }
function lib() {
  const own = [...arts].filter(([, a]) => a.sample === undefined).map(([id, a]) => { const d = document.createElement('div'), b = document.createElement('button'), x = document.createElement('button'); b.append(thumb(a.canvas)); b.title = a.name; b.setAttribute('aria-label', 'Aggiungi ' + (a.name || 'stencil')); b.pic = a.canvas; b.mine = q => q === a; b.onclick = () => take(id); x.className = 'x'; x.textContent = '×'; x.setAttribute('aria-label', 'Togli dal progetto ' + (a.name || 'stencil'));
    x.onclick = () => { if (S.layers.some(l => l.art === id)) return hint('Questo stencil è sulla pelle: rimuovilo prima da lì.'); if (api.inVersions(id)) return hint('Questo stencil è usato in una versione salvata.'); mark('disegno tolto dal vassoio'); discard(id); lib(); ui(); hint('Disegno tolto dal vassoio.', false, undoIt); }; d.append(b, x); return d; });
  const some = rack && rack.items, list = some ? some.map(it => { const b = document.createElement('button'); b.append(thumb(it.canvas)); b.setAttribute('aria-label', 'Aggiungi ' + it.name); b.title = it.name; b.pic = it.canvas; b.mine = q => it.sample !== undefined ? q.sample === it.sample : q.from === it.key; b.onclick = async () => { const id = await bringIn(it); if (id) take(id); }; return b; })
    : [...own, ...SAMPLES.map(([n], i) => { const b = document.createElement('button'); b.append(thumb(demo[i])); b.setAttribute('aria-label', 'Aggiungi ' + n); b.title = n + ' (esempio)'; b.pic = demo[i]; b.mine = q => q.sample === i; b.onclick = () => take(sampleArt(i)); return b; })];
  $('lib').replaceChildren(...list, ...(some && !some.length ? [Object.assign(document.createElement('p'), { textContent: 'Vuota' })] : [])); $('lib-n').hidden = !rack; $('lib-n').textContent = $('lib-n').title = rack ? rack.name : ''; cover?.badges(); if (ph) ui();
}

/** Aggiunge un disegno (Blob immagine) agli stencil in lavorazione; swap: prende il posto di quello selezionato sulla pelle. */
/** px: pixel del disegno per cm, se la misura e' gia' decisa. */
async function addArt(blob, name, { swap = null, put = true, cut = .08, px = null } = {}) {
  const u = URL.createObjectURL(blob); try { const id = art(await loadImage(u), cut, { blob, name, px }); if (!id) { hint('Il disegno è vuoto.'); return null; } lib(); const l = swap !== null && S.layers.find((q, i) => q.art === swap && (i === S.sel || !S.layers[S.sel] || S.layers[S.sel].art !== swap)); if (l) { mark('disegno sostituito'); const o = arts.get(l.art).canvas, c = arts.get(id).canvas, st = l.h / l.w * o.width / o.height, w = px ? c.width / px : l.w; l.art = id; shape(l, w, w * c.height / c.width * st); ui(); draw(); } else if (put) place(id); return id; } finally { URL.revokeObjectURL(u); }
}
/** Tutti i disegni disponibili, a gruppi: [[titolo, [[canvas, nome, use]]]]; use() lo porta nel progetto e ne ritorna l'id. */
async function designs() {
  const all = await shelf.items('all'), G = [['In questo progetto', [...arts].filter(([, a]) => a.sample === undefined && !a.from).map(([id, a]) => [a.canvas, a.name || 'Stencil', async () => id])], ['I miei stencil', all.map(it => [it.canvas, it.name, () => bringIn(it)])]]; return G.filter(q => q[1].length);
}
/** La raccolta, per scegliere un disegno da mettere sulla pelle. */
const pickArt = () => shelf.open({ go: 'Metti sulla pelle', pick: async it => { const id = await bringIn(it); if (id) take(id); } });
/** Un disegno scelto dal vassoio: nel cover-up va subito dove copre di piu'. */
const take = id => { if (now === 'cover' && cover?.put(id)) return; place(id); };
/** Sezioni: start (benvenuto), home (archivio), edit (prova), cover (stessa schermata, si copre un vecchio tatuaggio), studio (stencil). */
/** Sul telefono Prima e 3D stanno nella barra in basso, con gli altri strumenti della foto; nel cover-up, dove quella barra non c'e', restano in alto. */
function lowBar() { const low = bar() && now === 'edit', at = low ? $('dock') : $('to-print').parentElement; if ($('split').parentElement !== at) for (const id of ['split', 'v3d']) low ? at.append($(id)) : at.insertBefore($(id), $('to-print')); } media.bar.addEventListener('change', lowBar); const narrow = matchMedia('(max-width:759px)');
if (globalThis.visualViewport) visualViewport.addEventListener('resize', () => document.body.classList.toggle('keys', narrow.matches && innerHeight - visualViewport.height * visualViewport.scale > 120)); // tastiera aperta: la barra delle sezioni le lascia il posto
let now = 'start'; function section(v) {
  if (S.tool && v !== now) tool(''); if (S.v3) cam.grab(); now = v; const b = document.body.classList, job = v === 'edit' || v === 'cover'; for (const k of ['start', 'home', 'studio', 'cover', 'edit']) b.toggle(k, v === k); b.toggle('job', !!ph); $('start').hidden = v !== 'start'; $('home').hidden = v !== 'home'; $('studio').hidden = v !== 'studio'; $('work').hidden = !job; cardKey = ''; sky?.wake(); $('work').classList.toggle('gone', !job && !ph);
  for (const [i, k] of [['r-home', 'start'], ['r-arch', 'home'], ['r-studio', 'studio']]) v === k ? $(i).setAttribute('aria-current', 'page') : $(i).removeAttribute('aria-current'); lowBar(); cover?.show(v === 'cover'); chat?.show(v === 'studio'); if (v === 'edit' || v === 'cover') { ui(); if (v === 'cover' && touch()) cvBox.open(); if (ph) fitView(); draw(); } sheetVars();
}

/* ---------- collegamento con i progetti ---------- */
const refs = new WeakMap(); let refN = 0; const ref = o => { if (!o) return 0; if (!refs.has(o)) refs.set(o, ++refN); return refs.get(o); };
const layersOut = () => S.layers.map(({ art, x, y, w, h, rot, flip, opacity, lit, dim, skip, area }) => ({ art, x, y, w, h, rot, flip, opacity, ...(lit ? { lit } : {}), ...(dim ? { dim } : {}), ...(skip ? { skip } : {}), ...(area ? { area } : {}) }));
let resets = 0; function reset() {
  resets++; turnPhoto++; S.loading = false; still(null); if (S.tool) tool(''); for (const l of S.layers) R.del(l.uvT); for (const a of arts.values()) R.del(a.tex); arts.clear(); nid = 1; forget(); ph = null; zoneKey = shown = ''; cover?.reset(); nei?.reset(); for (const n of ['zones', 'inkmap', 'neimap', 'veil']) { const c = $(n); c.key = ''; c.for = null; c.getContext('2d').clearRect(0, 0, c.width, c.height); if (n !== 'veil') c.hidden = true; } for (const n of ['tags', 'inktags', 'handles']) $(n).hidden = true; $('frame').setAttribute('hidden', ''); // niente della foto di prima resta acceso sulla prossima
  Object.assign(S, { layers: [], sel: -1, age: 1, part: 'avambraccio', depth: 1, rel: 1, cm: null, tab: 'pelle', v3: false, clay: false, grid: false, zones: false, zbox: false, want: null, side: false, more: false, split: 0, rest: false }); hint(''); $('cal').hidden = true; $('ruler').setAttribute('hidden', '');
}
const api = {
  S, PARTS, PR, hint, toast, rescan, overPhoto: onPhoto, download, openPhoto, lib: () => [...$('lib').querySelectorAll('button')].filter(b => b.pic), get now2() { return now; }, openPrint, tatCoord, designs, over: o => studio.openOver(o), wrap: l => { layerTex(l); wrap(l); }, now: () => { settle(); paint(); }, swapArt: (l, id) => { l.art = id; l.dirty = true; lib(); ui(); draw(); }, exportPhoto, exportPair, video, export3, tool, fitView: fitAll, zoom, cam, place, colors, fileName: () => 'calco', inVersions: () => false, get ph() { return ph; },
  view: section, toScreen, render: () => R.export(S.layers.filter(l => l.uvT), g, AGES[S.age][1], false), mark, hold, back, undoIt, ui, draw, moving: () => fast || !!act, dragging: () => !!(act && act.t === 'move' && act.m), editor, placeName: (u, v) => { const z = ph && ph.at && u >= 0 && v >= 0 && u < 1 && v < 1 && ph.zones.find(z => z.id === ph.at[cellAt(u, v)]); return z ? zoneName(z) : ''; }, keep: (m, w, h) => { R.setKeep(m, w, h); draw(); }, zoneAt: (z, at) => { const n = {}; if (ph.at) for (let i = 0; i < ph.at.length; i++) if (at ? at[i] === z.id : false) n[ph.at[i]] = (n[ph.at[i]] || 0) + 1; delete n[0]; const k = +Object.entries(n).sort((a, b) => b[1] - a[1])[0]?.[0], q = ph.zones && ph.zones.find(e => e.id === k); return q ? zoneName(q) : z.kinds.length ? PARTS[G.KINDS[z.kinds[0]]][0] : 'questa zona'; }, art: id => arts.get(id), altPhoto: c => { R.setAlt(c); draw(); }, get g() { return g; }, panelOpen, fitBox, areaMask: l => areaMask(areaOf(l)), areaFrom: l => { delete l.area; }, addArt, pickArt, who: () => ({ client: '', title: '' }), resetCover: () => cover?.reset(), get studio() { return studio; },
  busy: () => !!(act || filming || S.tool || fast || (ph && (ph.busy || ph.shaping))), shaped: () => ph && ph.shaping,
  sig: () => JSON.stringify([layersOut(), S.age, S.part, S.depth, S.rel, S.cm, ref(ph && ph.blob), ref(ph && ph.mask), ref(ph && ph.kind), ref(ph && ph.D), ref(ph && ph.paint), ref(ph && ph.nei), [...arts].map(([id, a]) => [id, a.cut])]),
  scanSig: () => ph ? [ref(ph.blob), ref(ph.mask), ref(ph.kind), ref(ph.D), ref(ph.paint), ref(ph.nei), ref(ph.net)].join() : '',
  copyTat, pasteTat, canPaste: () => !!clip,
  work: () => ({ layers: layersOut(), age: S.age, sel: S.sel, params: { part: S.part, depth: S.depth, rel: S.rel, cm: S.cm } }),
  arts: () => [...arts].map(([id, a]) => ({ id, cut: a.cut, name: a.name || '', blob: a.blob, ...(a.sample === undefined ? {} : { sample: a.sample }) })),
  photo: async () => ph ? ph.blob ||= await (await fetch('samples/braccio.jpg')).blob() : null,
  scan: () => { if (!ph || ph.busy) return null; const b = new Uint8Array(Math.ceil(ph.mask.length / 8)); ph.mask.forEach((v, i) => { if (v) b[i >> 3] |= 1 << (i & 7); }); return { w: ph.w, h: ph.h, mask: b, kind: ph.kind, D: ph.D || null, net: ph.net || null, v: 25, fixed: !!ph.fixed, hand: !!ph.hand, sure: ph.sure, how: ph.how, want: S.want, paint: ph.paint || null, nei: ph.nei || null, fam: ph.fam || null, face: ph.face || null }; },
  found: () => ph && ph.zones ? ph.zones.slice(0, 1).map(z => PARTS[z.part][0]).join() : '',
  thumb: async (m = 480) => { if (!ph) return null; for (const l of S.layers) { layerTex(l); if (l.dirty || !l.uvT) wrap(l); } const c = R.export(S.layers, g, AGES[S.age][1], false), k = Math.min(1, m / Math.max(c.width, c.height)), t = canvas(c.width * k, c.height * k), x = t.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, t.width, t.height); draw(); return new Promise(r => t.toBlob(r, 'image/jpeg', .82)); },
  apply: w => { mark('versione aperta'); S.age = w.age; setLayers(w.layers, w.sel); ui(); draw(); },
  /** Mette in lavorazione un progetto. { photo, scan, work, arts, zones }; done finisce insieme al riconoscimento. */
  async load(p) {
    reset(); S.loading = !!p.photo; ui(); const read = async b => { const u = URL.createObjectURL(b); try { return await loadImage(u); } finally { URL.revokeObjectURL(u); } }; S.want = p.zones && p.zones.length ? p.zones : null; let lost = 0;
    for (const a of p.arts) { try { const im = a.sample !== undefined ? demo[a.sample] : await read(a.blob); if (!art(im, a.cut, { id: a.id, blob: a.blob, name: a.name, ...(a.sample === undefined ? {} : { sample: a.sample }) })) lost++; } catch (x) { console.warn('Stencil illeggibile', x); lost++; } }
    let done = Promise.resolve(); if (p.photo) { const im = await read(p.photo), r = await setPhoto(im, true, { scan: p.scan, params: p.work && p.work.params }); if (r.gone) return r; done = r.done; ph.blob = p.photo; }
    if (p.work && ph) { S.age = p.work.age; S.layers = p.work.layers.filter(l => arts.has(l.art)).map(l => ({ ...l, dirty: true })); S.layers.forEach(keepOnSkin); S.sel = Math.min(p.work.sel, S.layers.length - 1); if (S.layers.length) ph.letOld = true; }
    lib(); ui(); draw(); if (lost) hint('Uno stencil del progetto non si apre più.'); return { done };
  },
  /** Foto di esempio. Se mentre si scarica arriva una foto vera, o si apre un progetto, l'esempio non serve piu'. */
  async demo() { reset(); S.loading = true; ui(); const t = resets, im = await loadImage('samples/braccio.jpg'); if (ph || t !== resets) return; const r = await setPhoto(im, true); if (r.gone) return; ph.how = ''; ph.demo = ph.keep = true; ph.fam = 'braccio'; /* la disegna tools/make_sample.py ed e' un avambraccio: senza mano ne' gomito la rete la scambia per un polpaccio */ place(art(demo[0], .08, { sample: 0, name: SAMPLES[0][0] })); const l = sel(); resize(l, 7); l.x -= .02; l.y = .4; delete l.area; l.dirty = true; forget(); lib(); ui(); draw(); },
  reset() { reset(); lib(); ui(); draw(); },
};

/* ---------- avvio ---------- */
initInfo(); addEventListener('keydown', e => { if (e.key === 'Escape' && S.tool && S.tool !== 'mask' && !document.querySelector('dialog[open]')) return tool(S.tool); if (S.tool || e.ctrlKey || e.metaKey || e.altKey || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || !(now === 'edit' || now === 'cover') || document.querySelector('dialog[open]')) return; if (e.key === 'Escape' && !$('area-box').hidden) return $('area-x').click(); if (e.key === 'Escape' && sel()) { S.rest = true; return draw(); } if ((e.key === 'Delete' || e.key === 'Backspace') && sel() && !S.rest) { e.preventDefault(); return drop(S.sel); } if (e.key.toLowerCase() === 'b' && ph) { if (!S.before) { S.before = true; draw(); } return; } const id = { g: 'grid', v: 'v3d', f: 'fit' }[e.key.toLowerCase()]; if (id && ph) $(id).click(); else if (e.key.toLowerCase() === 'z') colors(); });
/* quanto si vede lo sfondo vivo: pieno nella Home, piu' quieto dove si lavora, spento sull'editor e sulla foto */
const sky = initSky($('sky'), () => now === 'start' ? .62 : now === 'home' ? .34 : now === 'studio' ? ($('st-ed').hidden ? .42 : 0) : 0); addEventListener('calco-look', () => sky.wake()); api.sky = sky; tilt($('go-list'), '.pic'); tilt($('h-grid'), '.pic');
for (const e of [$('go-drop'), $('ch-in')]) e.addEventListener('pointermove', v => { const t = e.id === 'go-drop' ? e : v.target.closest('.cards button'); if (!t) return; const r = t.getBoundingClientRect(); t.style.setProperty('--mx', v.clientX - r.left + 'px'); t.style.setProperty('--my', v.clientY - r.top + 'px'); }, { passive: true });
logo($('brand')); try { R = new Renderer(view); demo = SAMPLES.map(([, f]) => f()); lib(); studio = initStudio(api); chat = initChat(api, studio); shelf = api.shelf = initLibrary(api, studio, SAMPLES.map(([name], i) => ({ name, i, canvas: demo[i] }))); { const again = () => { if (rack) showShelf(rack.id, rack.name); chat?.shelf(); }; api.shelfChanged = again; shelf.onChange(again); try { const s = JSON.parse(localStorage.getItem('pt-vassoio') || 'null'); if (s?.id) setTimeout(() => showShelf(s.id, s.name), 600); } catch { /* facoltativo */ } } cover = initCover(api); nei = initNei(api); initSettings(api); initSegnala(api); api.seg = thumbs(); api.fly = fly; $('pick-no').onclick = () => $('pick').close(); $('to-studio').onclick = () => { const l = S.layers[S.sel]; if (l) api.artToChat(l.art); }; $('add-pick').onclick = pickArt; $('add-new').onclick = () => api.goStudio(); { const m = $('add-m'), b = $('add-b'), set = v => { m.hidden = !v; b.setAttribute('aria-expanded', v); }; b.onclick = () => set(m.hidden); m.addEventListener('click', () => setTimeout(set, 0, false)); addEventListener('pointerdown', e => { if (!m.hidden && !$('add-w').contains(e.target)) set(false); }, true); addEventListener('keydown', e => { if (e.key === 'Escape' && !m.hidden) { set(false); b.focus(); } }, true); }
  ui(); await initProjects(api); }
catch (x) { console.error(x); section('edit'); hint(/WebGL2/.test(x.message) ? 'Questo browser non supporta WebGL2: aggiorna il browser o usa Chrome, Edge o Safari recenti.' : 'Qualcosa non si è avviato: ricarica la pagina.', true); }
window.__app = { S, g, api, hist, steps: T, get going() { return going; }, get cover() { return cover; }, get nei() { return nei; }, get studio() { return studio; }, get chat() { return chat; }, get ph() { return ph; }, openPhoto, draw, at, cam };

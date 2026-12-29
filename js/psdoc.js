// Dal PSD al documento dell'editor e ritorno. Quello che non si puo' portare uguale si dice sempre, in notes.
import { Doc, Surface, VEIL, FULL, cpu } from './document.js';
import * as P from './pixels.js';
import { dress, lit, tidyFx, scaleFx } from './fx.js';
import { tidyBif, PASS } from './blend.js';
import { chain } from './layers.js';
import { ADJNEAR, readPsd, writePsd } from './psd.js';
const MAX = 3000, wait = () => new Promise(r => setTimeout(r));
const paint = (d, w, h) => { const c = cpu(w, h); c.x.putImageData(new ImageData(d, w, h), 0, 0); return c; };
/** Un'immagine nel posto x, y del file, portata alla scala k. */
function place(D, l, c, x, y, k) { if (k === 1) { l.s = new Surface(c.width, c.height, c); l.x = x; l.y = y; return; } l.src = c; l.m = [k, 0, 0, k, x * k, y * k]; D.render(l); D.raster(l); }
/** I tracciati di una forma, sulla tela x del foglio. */
function trace(x, path, w, h) { x.beginPath(); if (path.inv) x.rect(0, 0, w, h); for (const { closed, p } of path.subs) { const q = ([a, b]) => [a * w, b * h]; x.moveTo(...q(p[0][1])); for (let i = 1; i < p.length + (closed ? 1 : 0); i++) { const a = p[i - 1], b = p[i % p.length]; x.bezierCurveTo(...q(a[2]), ...q(b[0]), ...q(b[1])); } if (closed) x.closePath(); } x.fill('evenodd'); }
/** Legge un PSD. Ritorna { doc, notes } oppure, se e' un'immagine sola, { image, px }. */
export async function openPsd(bytes, name, tell = () => {}) {
  const F = await readPsd(bytes), k = Math.min(1, MAX / Math.max(F.w, F.h)), W = Math.max(1, Math.round(F.w * k)), H = Math.max(1, Math.round(F.h * k)), real = F.layers.filter(l => l.kind === 'layer'), cm = F.ppi > 1 && Math.abs(F.ppi - 72) > .5 ? F.ppi / 2.54 : 0, notes = new Set(); if (k < 1) notes.add(`Il file è ${F.w} × ${F.h} pixel: qui diventa ${W} × ${H}.`);
  const one = async () => { const d = await F.merged(); return d && paint(d, F.w, F.h); }; if (!real.length || F.layers.length > 200) { const image = await one(); if (!image) throw Object.assign(new Error('Il file non ha livelli da leggere.'), { psd: true }); return { image, px: cm, notes: real.length ? ['Ha più di 200 livelli: l\'ho aperto unito.'] : [] }; }
  const D = new Doc(W, H, { name, paper: false, px: cm ? cm * k : Math.max(W, H) / 20, sized: !!cm }), G = [], lost = new Map(), miss = (l, t) => lost.set(t, [...(lost.get(t) || []), l.name]); let gid = 0; D.guides = { x: F.guides.x.map(v => v * k), y: F.guides.y.map(v => v * k) };
  const veil = async (o, L) => { const m = L.mask; if (!m) return; const d = m.w && m.h && await m.data(), hide = m.def === 0, w = d ? m.w : 1, h = d ? m.h : 1, a = new Uint8ClampedArray(w * h * 4); for (let i = 0; i < w * h; i++) a[i * 4 + 3] = d ? 255 - d[i] : hide ? 255 : 0; const t = {}; place(D, t, paint(a, w, h), m.x, m.y, k); o.mk = { s: t.s, x: t.x, y: t.y, on: m.on, out: hide, dens: m.dens, soft: Math.min(2000, m.soft * k), free: false }; };
  let n = 0; for (const [i, L] of F.layers.entries()) {
    if (L.kind === 'close') { gid++; D.groups[gid] = { name: 'Gruppo', on: true, op: 1, open: true, ...(G.length ? { up: G.at(-1).g } : {}) }; G.push({ g: gid, at: D.layers.length }); continue; }
    if (L.kind === 'open') { const q = G.pop(); if (!q) continue; Object.assign(D.groups[q.g], { name: L.name || 'Gruppo', on: L.on, op: L.op, open: L.open }, L.mode === PASS[0] ? {} : { mode: L.mode }); if (L.fx) { const f = tidyFx(scaleFx(L.fx, k)); if (f) D.groups[q.g].fx = f; } for (const t of L.lost) miss(L, t); if (L.mask && D.layers.length > q.at) { const v = D.make({ name: 'Maschera', adj: VEIL, veil: true, gid: q.g }); await veil(v, L); D.layers.splice(q.at, 0, v); } continue; }
    if (++n % 4 === 1) { tell(`Leggo i livelli, ${n} di ${real.length}…`); await wait(); } for (const t of L.lost) miss(L, t); if (L.lost.size && [...L.lost].some(t => /^Regolazione/.test(t))) continue;
    const l = D.make({ name: L.name || 'Livello', on: L.on, op: L.op, mode: L.mode === PASS[0] ? 'source-over' : L.mode, clip: L.clip, lock: L.lock, ink: false, gid: G.at(-1)?.g || 0, fx: L.fx ? tidyFx(scaleFx(L.fx, k)) : null, bif: tidyBif(L.bif), adj: L.adj || null });
    if (!l.adj) {
      const d = await L.pixels(); if (d) { let c = paint(d, L.w, L.h), { x, y } = L; const x0 = Math.max(x, -F.w), y0 = Math.max(y, -F.h), x1 = Math.min(x + L.w, 2 * F.w), y1 = Math.min(y + L.h, 2 * F.h); if (x1 <= x0 || y1 <= y0) c = null; else if (x1 - x0 < L.w || y1 - y0 < L.h) { const o = cpu(x1 - x0, y1 - y0); o.x.drawImage(c, x - x0, y - y0); c = o; x = x0; y = y0; } if (c) place(D, l, c, x, y, k); }
      if (L.fill && (!l.s || !l.s.box())) { const s = new Surface(W, H); s.x.fillStyle = L.fill.color; if (L.fill.path?.subs.length && !L.fill.path.off) trace(s.x, L.fill.path, W, H); else s.x.fillRect(0, 0, W, H); l.s = s; l.x = l.y = 0; } else if (L.cut && l.s) { const s = new Surface(W, H); trace(s.x, L.cut, W, H); s.x.globalCompositeOperation = 'source-in'; s.x.drawImage(l.s.cv, l.x, l.y); s.x.globalCompositeOperation = 'source-over'; l.s = s; l.x = l.y = 0; }
      l.s ||= new Surface(1, 1); l.s.dirty = true;
      const next = F.layers.slice(i + 1).find(q => q.kind === 'layer'); if (!D.layers.length && !l.gid && d && l.x <= 0 && l.y <= 0 && l.x + l.s.w >= W && l.y + l.s.h >= H && l.op === 1 && l.on && l.mode === 'source-over' && !L.mask && !l.fx && !l.bif && !next?.clip) { const im = l.s.x.getImageData(-l.x, -l.y, W, H); let full = true; for (let q = 3; q < im.data.length && full; q += 4) full = im.data[q] > 250; if (full && P.whitePaper(im.data, W, H)) { if (real.length === 1) return { image: await one() || l.s.cv, px: cm, notes: [...notes] }; P.unwhite(im.data); l.s = new Surface(W, H); l.x = l.y = 0; l.s.x.putImageData(im, 0, 0); l.ink = true; D.paper = true; if (!l.s.box()) continue; } }
    }
    await veil(l, L); if (l.clip && !D.layers.some(q => q.gid === l.gid && !q.adj)) l.clip = false; D.layers.push(l);
  }
  if (!D.layers.length) { const image = await one(); if (!image) throw Object.assign(new Error('Il file non ha livelli da leggere.'), { psd: true }); return { image, px: cm, notes: [...notes] }; }
  D.act = D.layers.findLastIndex(l => !l.veil); for (const [t, L] of lost) notes.add(`${t}: ${L.slice(0, 3).map(n => `«${n}»`).join(', ')}${L.length > 3 ? ` e altri ${L.length - 3}` : ''}`); return { doc: D, notes: [...notes], lost: lost.size };
}
/** Il documento come PSD: { bytes, notes }. Testi e forme diventano disegno, filtri ed effetti sono gia' applicati; live: gli effetti restano modificabili, ma li vede solo Photoshop. */
export async function savePsd(D, tell = () => {}, live = false) {
  const b = FULL(D), out = [], lost = [], stack = [], masks = new Map(), full = c => c.x.getImageData(0, 0, D.w, D.h).data, veil = l => { const h = full(D.hide(l, b, 'mask')), d = new Uint8Array(D.w * D.h), q = l.mk.dens ?? 1; for (let i = 0; i < d.length; i++) d[i] = 255 - Math.round(h[i * 4 + 3] * q); return { x: 0, y: 0, w: D.w, h: D.h, def: l.mk.out ? Math.round(255 * (1 - q)) : 255, on: l.mk.on, data: d }; };
  const shut = () => { const g = stack.pop(), q = D.groups[g]; if (q.fx && live) ; else if (lit(q.fx)) lost.push(`Effetti del gruppo «${q.name}»`); out.push({ kind: 'open', name: q.name, on: q.on, op: q.op, open: q.open, mode: q.mode || PASS[0], mask: masks.get(g), ...(live && q.fx ? { fx: q.fx } : {}) }); };
  if (D.paper) out.push({ kind: 'layer', name: 'Carta', op: 1, x: 0, y: 0, w: D.w, h: D.h, rgba: new Uint8ClampedArray(D.w * D.h * 4).fill(255) }); let n = 0;
  for (const l of D.layers) {
    if (l.guide) continue; if (++n % 3 === 1) { tell(`Preparo i livelli, ${n} di ${D.layers.length}…`); await wait(); } const C = chain(D.groups, l.gid).reverse(); while (stack.length && stack.some((g, i) => C[i] !== g)) shut(); for (const g of C.slice(stack.length)) { stack.push(g); out.push({ kind: 'close', name: '</Layer group>' }); }
    if (l.veil) { if (l.mk) masks.set(l.gid, veil(l)); continue; } const L = { kind: 'layer', name: l.name, on: l.on, op: l.op, mode: l.mode, clip: l.clip, lock: l.lock, bif: l.bif };
    if (l.adj) { L.adj = l.adj; if (ADJNEAR.has(l.adj.k) || l.adj.k === 'cur' && Object.values(l.adj.p.ch).some(q => q.length > 19)) lost.push(`Regolazione «${P.ADJ[l.adj.k].name}»: stessi valori, aspetto un po' diverso`); if (l.adj.k === 'lev') L.adj = { k: 'lev', p: { ch: Object.fromEntries(['rgb', 'r', 'g', 'b'].map(c => [c, { b: 0, g: 1, w: 255, ob: 0, ow: 255, ...l.adj.p.ch[c] }])) } }; if (l.mk) L.mask = veil(l); out.push(L); continue; }
    let c, x, y; if (live && l.fx) L.fx = l.fx; if (lit(l.fx) && !live) { const F = D.near(l, b); if (F) { const o = dress(D.solo(l, F, 'a'), l.fx, F, k => D.buf(k)); c = cpu(F.x1 - F.x0, F.y1 - F.y0); c.x.drawImage(o, -F.x0, -F.y0); x = F.x0; y = F.y0; } if (D.layers[D.layers.indexOf(l) + 1]?.clip) lost.push(`Effetti di «${l.name}» sotto a un ritaglio`); } else if (l.s) { const q = D.shown(l); c = q.cv; x = Math.round(q.x); y = Math.round(q.y); if (l.mk) L.mask = veil(l); }
    const k = c && new Surface(c.width, c.height, c).box(true); if (k) { const w = k.x1 - k.x0, h = k.y1 - k.y0; Object.assign(L, { x: x + k.x0, y: y + k.y0, w, h, rgba: c.getContext('2d').getImageData(k.x0, k.y0, w, h).data }); } out.push(L);
  }
  while (stack.length) shut(); tell('Scrivo il file…'); await wait(); const c = cpu(D.w, D.h); D.paint(c.x, b, { paper: D.paper, guides: false }); const m = full(c); if (lost.length) out.push({ kind: 'layer', name: 'Come in Calco', on: false, op: 1, x: 0, y: 0, w: D.w, h: D.h, rgba: m.slice() });
  if (!D.paper) for (let i = 0; i < m.length; i += 4) { const a = m[i + 3] / 255; for (let q = 0; q < 3; q++) m[i + q] = m[i + q] * a + 255 * (1 - a); } return { bytes: writePsd({ w: D.w, h: D.h, ppi: D.sized ? D.px * 2.54 : 72, guides: D.guides, clear: !D.paper, merged: m, layers: out }), notes: [...new Set(lost)] };
}

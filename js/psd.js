// File di Photoshop: legge e scrive PSD con livelli, gruppi, maschere, metodi, ritaglio, guide e misura vera. Legge anche PSB, 16 bit, grigi e CMYK. Solo byte: nessuna tela.
// Un livello: { kind: 'layer' | 'open' | 'close', name, on, op, mode, clip, lock, x, y, w, h, pixels(): rgba, mask: { x, y, w, h, def, on, dens, soft, data }, fx, adj, fill, lost }.
// La lista va dal basso verso l'alto; un gruppo comincia con 'close' (sotto) e finisce con 'open' (sopra), che porta il nome.
const BLEND = { norm: 'source-over', dark: 'darken', 'mul ': 'multiply', idiv: 'color-burn', lite: 'lighten', scrn: 'screen', 'div ': 'color-dodge', lddg: 'lighter', over: 'overlay', sLit: 'soft-light', hLit: 'hard-light', diff: 'difference', smud: 'exclusion', 'hue ': 'hue', 'sat ': 'saturation', colr: 'color', 'lum ': 'luminosity', pass: 'pass' };
const NEAR = { diss: ['source-over', 'Dissolvi'], lbrn: ['multiply', 'Brucia lineare'], dkCl: ['darken', 'Colore più scuro'], lgCl: ['lighten', 'Colore più chiaro'], vLit: ['hard-light', 'Luce vivida'], lLit: ['hard-light', 'Luce lineare'], pLit: ['hard-light', 'Luce puntiforme'], hMix: ['hard-light', 'Miscela dura'], fsub: ['difference', 'Sottrai'], fdiv: ['color-dodge', 'Dividi'] };
const KEYOF = Object.fromEntries(Object.entries(BLEND).map(([k, v]) => [v, k])), ADJN = { brit: 'Luminosità/contrasto', CgEd: 'Luminosità/contrasto', levl: 'Livelli', curv: 'Curve', expA: 'Esposizione', vibA: 'Vividezza', hue2: 'Tonalità/saturazione', 'hue ': 'Tonalità/saturazione', blnc: 'Bilanciamento colore', blwh: 'Bianco e nero', phfl: 'Filtro fotografico', mixr: 'Miscelatore canale', clrL: 'Consultazione colore', nvrt: 'Inverti', post: 'Posterizza', thrs: 'Soglia', grdm: 'Mappa sfumatura', selc: 'Correzione colore selettiva' };
const FXN = { IrSh: 'Ombra interna', IrGl: 'Bagliore interno', ebbl: 'Smusso', ChFX: 'Finitura lucida', GrFl: 'Sovrapposizione sfumatura', patternFill: 'Sovrapposizione pattern' };
const bad = t => Object.assign(new Error(t), { psd: true });
export const isPsd = a => a.length > 26 && a[0] === 56 && a[1] === 66 && a[2] === 80 && a[3] === 83;

/* ---------- lettura ---------- */
class In {
  constructor(a, i = 0, end = a.length) { this.a = a; this.v = new DataView(a.buffer, a.byteOffset, a.length); this.i = i; this.end = end; }
  need(n) { if (!(n >= 0) || this.i + n > this.end) throw bad('Il file è rovinato o incompleto.'); const i = this.i; this.i += n; return i; }
  u8() { return this.a[this.need(1)]; } u16() { return this.v.getUint16(this.need(2)); } i16() { return this.v.getInt16(this.need(2)); } u32() { return this.v.getUint32(this.need(4)); } i32() { return this.v.getInt32(this.need(4)); } f64() { return this.v.getFloat64(this.need(8)); } f32() { return this.v.getFloat32(this.need(4)); }
  big(psb) { if (!psb) return this.u32(); const h = this.u32(); return h * 4294967296 + this.u32(); }
  s(n) { let o = ''; for (let i = this.need(n), e = i + n; i < e; i++) o += String.fromCharCode(this.a[i]); return o; }
  uni() { const n = this.u32(); let o = ''; if (n > 1e6) throw bad('Il file è rovinato o incompleto.'); for (let k = 0; k < n; k++) o += String.fromCharCode(this.u16()); return o.replace(/\0+$/, ''); }
  sub(n) { const i = this.need(n); return new In(this.a, i, i + n); }
}
/** I «descrittori»: gli elenchi di valori con cui Photoshop salva effetti e colori. */
function desc(r, deep = 0) {
  if (deep > 12) throw bad('descrittore'); const key = () => { const n = r.u32(); return r.s(n || 4); }, val = t => {
    switch (t) { case 'Objc': case 'GlbO': return desc(r, deep + 1); case 'VlLs': return Array.from({ length: Math.min(r.u32(), 1e4) }, () => val(r.s(4))); case 'doub': return r.f64(); case 'UntF': r.s(4); return r.f64(); case 'TEXT': return r.uni(); case 'enum': key(); return key(); case 'long': return r.i32(); case 'comp': r.i32(); return r.i32(); case 'bool': return !!r.u8(); case 'type': case 'GlbC': r.uni(); return key(); case 'tdta': case 'alis': case 'Pth ': r.need(r.u32()); return null; case 'UnFl': { r.s(4); return Array.from({ length: Math.min(r.u32(), 1e5) }, () => r.f64()); } default: throw bad('descrittore'); }
  }; r.uni(); key(); const n = r.u32(), o = {}; for (let i = 0; i < n && i < 1e4; i++) { const k = key().trim(); o[k] = val(r.s(4)); } return o;
}
const hex = c => c && ['Rd', 'Grn', 'Bl'].every(k => Number.isFinite(c[k])) ? '#' + ['Rd', 'Grn', 'Bl'].map(k => Math.max(0, Math.min(255, Math.round(c[k]))).toString(16).padStart(2, '0')).join('') : null;
/** Effetti di livello che qui esistono; gli altri finiscono in lost. */
function effects(r, light, lost) {
  r.u32(); r.u32(); const d = desc(r), o = {}, on = q => q && q.enab !== false && q.present !== false, base = q => ({ on: true, op: q.Opct ?? 100, ...(hex(q.Clr) ? { color: hex(q.Clr) } : {}) }), size = q => (q.blur || 0) * (1 + (q.Ckmt || 0) / 100);
  if (on(d.DrSh)) { let a = d.DrSh.uglg ? light : d.DrSh.lagl ?? 120; a = ((a + 180) % 360 + 360) % 360 - 180; o.shadow = { ...base(d.DrSh), ang: a, dist: d.DrSh.Dstn || 0, size: size(d.DrSh) }; } if (on(d.OrGl)) o.glow = { ...base(d.OrGl), size: Math.max(1, size(d.OrGl)) };
  if (on(d.FrFX)) { if (d.FrFX.PntT && d.FrFX.PntT !== 'SClr') lost.add('Traccia sfumata'); else o.stroke = { ...base(d.FrFX), size: d.FrFX.Sz || 1, pos: { OutF: 'out', CtrF: 'mid', InsF: 'in' }[d.FrFX.Styl] || 'out' }; } if (on(d.SoFi)) o.color = base(d.SoFi);
  for (const [k, n] of Object.entries(FXN)) if (on(d[k])) lost.add(n); if (!Object.keys(o).length) return null; if (d.masterFXSwitch === false) o.hid = true; return o;
}
/** Regolazioni con gli stessi comandi ma una formula nostra: si aprono con gli stessi valori, il risultato e' vicino, non identico. */
export const ADJNEAR = new Set(['lum', 'exp', 'vib', 'bal', 'bw', 'map']);
/** Regolazioni che si leggono con gli stessi valori: null se non si puo'. */
function adjust(k, r) {
  if (k === 'nvrt') return { k: 'inv', p: {} }; if (k === 'post') return { k: 'pos', p: { n: Math.max(2, Math.min(32, r.i16())) } }; if (k === 'thrs') return { k: 'thr', p: { t: Math.max(1, Math.min(255, r.i16())) } };
  if (k === 'levl') { r.u16(); const q = () => { const [b, w, ob, ow, g] = [r.u16(), r.u16(), r.u16(), r.u16(), r.u16()]; return { b, w, g: g / 100, ob, ow }; }; return { k: 'lev', p: { ch: { rgb: q(), r: q(), g: q(), b: q() } } }; }
  if (k === 'hue2') { r.u16(); const c = r.u8(); r.u8(); const [ch, cs, cl, h, s, l] = Array.from({ length: 6 }, () => r.i16()); return { k: 'hue', p: c ? { h: ch > 180 ? ch - 360 : ch, s: cs * 2 - 100, l: cl, c: 1 } : { h, s, l, c: 0 } }; }
  const lim = (v, a, b, z = 0) => Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : z, lum = (b, c) => ({ k: 'lum', p: { b: lim(b, -150, 150), c: lim(c, -50, 100) } });
  if (k === 'brit') return lum(r.i16(), r.i16()); if (k === 'CgEd') { r.u32(); const d = desc(r); return 'Brgh' in d ? lum(d.Brgh, d.Cntr) : null; }
  if (k === 'expA') { r.u16(); const [e, o, g] = [r.f32(), r.f32(), r.f32()].map(v => Math.round(v * 1000) / 1000); return { k: 'exp', p: { e: lim(e, -5, 5), o: lim(o, -.5, .5), g: lim(g, .1, 4, 1) } }; }
  if (k === 'vibA') { r.u32(); const d = desc(r); return { k: 'vib', p: { v: lim(d.vibrance, -100, 100), s: lim(d.Strt, -100, 100) } }; }
  if (k === 'blwh') { r.u32(); const d = desc(r); return d.useTint ? null : { k: 'bw', p: { r: lim(d.Rd, -200, 300, 40), y: lim(d.Yllw, -200, 300, 60), g: lim(d.Grn, -200, 300, 40), c: lim(d.Cyn, -200, 300, 60), b: lim(d.Bl, -200, 300, 20), m: lim(d.Mgnt, -200, 300, 80) } }; }
  if (k === 'blnc') return { k: 'bal', p: Object.fromEntries(['s', 'm', 'a'].flatMap(z => ['r', 'g', 'b'].map(c => [z + c, lim(r.i16(), -100, 100)]))) };
  if (k === 'grdm') { const v = r.u16(), turn = r.u8(); r.u8(); if (v === 3 && r.a[r.i]) r.s(4); r.uni(); const n = r.u16(); if (n < 2 || n > 200) return null; const C = Array.from({ length: n }, () => { r.u32(); r.u32(); const m = r.u16(), c = [r.u16(), r.u16(), r.u16(), r.u16()]; r.u16(); return m ? null : '#' + c.slice(0, 3).map(q => Math.round(q / 257).toString(16).padStart(2, '0')).join(''); }); if (n > 2 || C.includes(null)) return null; return { k: 'map', p: turn ? { a: C[1], z: C[0] } : { a: C[0], z: C[1] } }; }
  if (k === 'curv') { if (r.u8()) return null; const v = r.u16(), n0 = r.u32(), m = v === 4 ? 2 ** Math.min(n0, 4) - 1 : n0, ch = {}; ['rgb', 'r', 'g', 'b'].forEach((c, i) => { ch[c] = [[0, 0], [255, 255]]; if (m >> i & 1) { const n = r.u16(); if (n < 2 || n > 19) throw bad('curva'); ch[c] = Array.from({ length: n }, () => { const y = r.u16(), x = r.u16(); return [x, y]; }); } }); return { k: 'cur', p: { ch } }; } return null;
}
/** Tracciato di una forma, in frazioni del foglio: [{ closed, p: [[prima], [punto], [dopo]] }]. */
function vector(r) { r.u32(); const f = r.u32(), out = []; while (r.i + 26 <= r.end) { const t = r.u16(), q = r.sub(24); if (t === 0 || t === 3) out.push({ closed: !t, p: [] }); else if ((t === 1 || t === 2 || t === 4 || t === 5) && out.length) out.at(-1).p.push([0, 1, 2].map(() => { const y = q.i32() / 16777216; return [q.i32() / 16777216, y]; })); } return { off: !!(f & 4), inv: !!(f & 1), subs: out.filter(s => s.p.length) }; }
async function inflate(a) { try { return new Uint8Array(await new Response(new Blob([a]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()); } catch { throw bad('Il file è rovinato o incompleto.'); } }
/** Un canale in valori 0-255. r: dopo il numero della compressione. */
async function plane(r, how, w, h, deep, psb, counts) {
  const B = deep >> 3, row = w * B; let d; if (how === 0) { const i = r.need(row * h); d = r.a.subarray(i, i + row * h); }
  else if (how === 1) { counts ||= Array.from({ length: h }, () => psb ? r.u32() : r.u16()); d = new Uint8Array(row * h); for (let y = 0; y < h; y++) { let i = r.need(counts[y]), o = y * row; const e = i + counts[y], E = o + row, a = r.a; while (i < e && o < E) { const n = a[i++]; if (n < 128) { for (let k = 0; k <= n && o < E && i < e; k++) d[o++] = a[i++]; } else if (n > 128) { const v = a[i++]; for (let k = 257 - n; k > 0 && o < E; k--) d[o++] = v; } } } }
  else if (how === 2 || how === 3) { d = await inflate(r.a.subarray(r.i, r.end)); if (d.length < row * h) throw bad('Il file è rovinato o incompleto.'); if (how === 3) for (let y = 0; y < h; y++) { const o = y * row; if (B === 1) for (let x = 1; x < w; x++) d[o + x] += d[o + x - 1]; else for (let x = 1; x < w; x++) { const i = o + x * 2, v = (d[i] << 8 | d[i + 1]) + (d[i - 2] << 8 | d[i - 1]) & 65535; d[i] = v >> 8; d[i + 1] = v; } } }
  else throw bad('Il file usa una compressione che non conosco.'); if (B === 1) return d; const o = new Uint8Array(w * h); for (let i = 0; i < o.length; i++) o[i] = Math.round((d[i * 2] << 8 | d[i * 2 + 1]) / 257); return o;
}
/** Dai canali ai colori. P: { 0, 1, 2, 3, a }. */
function colors(P, n, mode, pal) {
  const o = new Uint8ClampedArray(n * 4), A = P.a; for (let i = 0, j = 0; i < n; i++, j += 4) { if (mode === 3) { o[j] = P[0]?.[i] ?? 0; o[j + 1] = P[1]?.[i] ?? 0; o[j + 2] = P[2]?.[i] ?? 0; } else if (mode === 4) { const k = (P[3]?.[i] ?? 255) / 255; o[j] = (P[0]?.[i] ?? 255) * k; o[j + 1] = (P[1]?.[i] ?? 255) * k; o[j + 2] = (P[2]?.[i] ?? 255) * k; } else if (mode === 2) { const v = P[0]?.[i] ?? 0; o[j] = pal[v]; o[j + 1] = pal[256 + v]; o[j + 2] = pal[512 + v]; } else o[j] = o[j + 1] = o[j + 2] = P[0]?.[i] ?? 0; o[j + 3] = A ? A[i] : 255; } return o;
}
/** Legge un file. I colori dei livelli si leggono uno alla volta con pixels(), cosi' un file grande non riempie la memoria. */
export async function readPsd(a) {
  if (!isPsd(a)) throw bad('Non è un file di Photoshop.'); const r = new In(a, 4), ver = r.u16(), psb = ver === 2; if (ver !== 1 && !psb) throw bad('Questa versione di PSD non la conosco.'); r.need(6); const nch = r.u16(), h = r.u32(), w = r.u32(), deep = r.u16(), mode = r.u16();
  if (!w || !h || w > 3e5 || h > 3e5 || nch > 56) throw bad('Il file è rovinato o incompleto.'); if (deep !== 8 && deep !== 16) throw bad(`Il file è a ${deep} bit: salvalo a 8 o 16 bit per canale.`); if (![1, 2, 3, 4, 8].includes(mode)) throw bad('Il file usa un metodo colore che non leggo: salvalo in RGB.');
  const pr = r.sub(r.u32()), pal = mode === 2 ? a.subarray(pr.i, pr.i + 768) : null; let ppi = 0, light = 120; const guides = { x: [], y: [] }, res = r.sub(r.u32());
  while (res.i + 12 <= res.end) { if (!/^(8BIM|MeSa|AgHg|PHUT|DCSR)$/.test(res.s(4))) break; const id = res.u16(), n = res.u8(); res.need(n + (n & 1 ? 0 : 1)); const len = res.u32(), q = res.sub(len); if (len & 1 && res.i < res.end) res.i++; try { if (id === 1005) ppi = q.u32() / 65536; else if (id === 1037) light = q.i32(); else if (id === 1032) { q.need(12); for (let k = Math.min(q.u32(), 1000); k--;) { const v = q.i32() / 32; guides[q.u8() ? 'y' : 'x'].push(v); } } } catch { /* un dato in piu' che non si legge non ferma il resto */ } }
  const layers = [], lm = r.sub(r.big(psb)), after = r.i; if (lm.i < lm.end) { const li = lm.sub(lm.big(psb)); if (li.i < li.end) await records(li); if (!layers.length && lm.i + 4 <= lm.end) { lm.need(Math.min(lm.u32(), lm.end - lm.i)); for (const [k, q] of tags(lm, 4)) if ((k === 'Lr16' || k === 'Layr') && q.end > q.i) { await records(q); break; } } }
  /** Blocchi aggiunti: chiave e contenuto. */
  function* tags(q, pad) { while (q.i + 12 <= q.end) { const sig = q.s(4); if (sig !== '8BIM' && sig !== '8B64') { q.i -= 3; continue; } const k = q.s(4), n = psb && (sig === '8B64' || /^(LMsk|Lr16|Lr32|Layr|Mt16|Mt32|Mtrn|Alph|FMsk|lnk2|FEid|FXid|PxSD)$/.test(k)) ? q.big(true) : q.u32(); if (n > q.end - q.i) return; yield [k, q.sub(n)]; q.i = Math.min(q.end, q.i + (pad - n % pad) % pad); } }
  async function records(q) {
    const n = Math.abs(q.i16()), R = []; for (let k = 0; k < n; k++) {
      const box = () => { const [t, l, b, e] = [q.i32(), q.i32(), q.i32(), q.i32()]; return { x: l, y: t, w: Math.max(0, e - l), h: Math.max(0, b - t) }; }, L = { kind: 'layer', ...box(), ch: [], lost: new Set() }; if (L.w > 3e5 || L.h > 3e5) throw bad('Il file è rovinato o incompleto.'); for (let c = q.u16(); c--;) L.ch.push([q.i16(), q.big(psb)]);
      q.s(4); let key = q.s(4); L.op = q.u8() / 255; L.clip = !!q.u8(); const fl = q.u8(); q.u8(); L.on = !(fl & 2); L.lock = fl & 1 ? 'alpha' : ''; const ex = q.sub(q.u32()), M = ex.sub(ex.u32());
      if (M.end - M.i >= 18) { const [t, l, b, e] = [M.i32(), M.i32(), M.i32(), M.i32()], def = M.u8(), f = M.u8(); L.mask = { x: l, y: t, w: Math.max(0, e - l), h: Math.max(0, b - t), def, on: !(f & 2), dens: 1, soft: 0 }; if (f & 16 && M.i < M.end) { const p = M.u8(); if (p & 1) L.mask.dens = M.u8() / 255; if (p & 2) L.mask.soft = M.f64(); } }
      const br = ex.sub(ex.u32()); if (br.end - br.i >= 8) { const q = Array.from({ length: 8 }, () => br.u8()); L.bif = { a: q.slice(0, 4), b: q.slice(4) }; } const pn = ex.u8(); L.name = ex.s(pn); ex.i = Math.min(ex.end, ex.i + (4 - (pn + 1) % 4) % 4); let solid = null, path = null;
      for (const [k, t] of tags(ex, 1)) try { if (k === 'luni') L.name = t.uni(); else if (k === 'lsct' || k === 'lsdk') { const s = t.u32(); if (s === 1 || s === 2) { L.kind = 'open'; L.open = s === 1; } else if (s === 3) L.kind = 'close'; if (t.end - t.i >= 8) { t.s(4); key = t.s(4); } } else if (k === 'iOpa') L.op *= t.u8() / 255; else if (k === 'lspf') { const f = t.u32(); L.lock = f & 0x80000000 || (f & 7) === 7 ? 'all' : f & 4 ? 'pos' : f & 3 ? 'alpha' : ''; } else if (k === 'lfx2' || k === 'lfxs') L.fx = effects(t, light, L.lost); else if (k === 'SoCo') { t.u32(); solid = hex(desc(t).Clr); } else if (k === 'vmsk' || k === 'vsms') path = vector(t); else if (k === 'GdFl') L.lost.add('Riempimento sfumato'); else if (k === 'PtFl') L.lost.add('Riempimento pattern'); else if (ADJN[k]) { L.adjn = ADJN[k]; if (k !== 'brit' || !L.adj) L.adj = adjust(k, t) || L.adj; } } catch (x) { if (k === 'lfx2' || k === 'lfxs') L.lost.add('Effetti'); else if (ADJN[k]) L.adjn = ADJN[k]; else if (!x.psd) throw x; }
      if (solid) L.fill = { color: solid, path }; else if (path && !path.off && path.subs.length) L.cut = path; if (L.adjn && !L.adj) L.lost.add(`Regolazione «${L.adjn}»`); else if (L.adj && ADJNEAR.has(L.adj.k)) L.lost.add(`«${L.adjn}»: stessi valori, aspetto un po' diverso`); if (BLEND[key]) L.mode = BLEND[key]; else { L.mode = NEAR[key]?.[0] || 'source-over'; L.lost.add(`Metodo «${NEAR[key]?.[1] || key}»`); } L.name = L.name.slice(0, 120); R.push(L);
    }
    for (const L of R) { const at = {}; for (const [id, len] of L.ch) at[id] = q.sub(len); delete L.ch; const get = async (id, w, h) => { const s = at[id]; if (!s || s.end - s.i < 2 || !w || !h) return null; const t = new In(s.a, s.i, s.end); return plane(t, t.u16(), w, h, deep, psb); }; L.pixels = async () => { if (!L.w || !L.h) return null; const P = { a: await get(-1, L.w, L.h) }; for (let c = 0; c < (mode === 4 ? 4 : mode === 3 ? 3 : 1); c++) P[c] = await get(c, L.w, L.h); return P[0] || P.a ? colors(P, L.w * L.h, mode, pal) : null; }; if (L.mask) L.mask.data = () => get(-2, L.mask.w, L.mask.h); layers.push(L); }
  }
  /** L'immagine intera gia' composta da chi ha scritto il file. */
  const merged = async () => { const q = new In(a, after); if (q.i + 2 > q.end) return null; const how = q.u16(), n = mode === 4 ? 4 : mode === 3 ? 3 : 1, all = Math.min(nch, n + 1), P = {}; if (how > 1) return null; const counts = how ? Array.from({ length: nch }, () => Array.from({ length: h }, () => psb ? q.u32() : q.u16())) : []; for (let c = 0; c < all; c++) { const p = await plane(q, how, w, h, deep, psb, counts[c]); P[c < n ? c : 'a'] = p; } const o = colors(P, w * h, mode, pal); if (P.a) for (let i = 0; i < o.length; i += 4) { const k = o[i + 3] / 255; if (k > 0 && k < 1) for (let c = 0; c < 3; c++) o[i + c] = (o[i + c] - 255 * (1 - k)) / k; } return o; };
  return { w, h, ppi, mode, deep, guides, layers, merged };
}

/* ---------- scrittura ---------- */
class Out {
  constructor() { this.b = new Uint8Array(4096); this.v = new DataView(this.b.buffer); this.n = 0; }
  room(k) { if (this.n + k > this.b.length) { const b = new Uint8Array(Math.max(this.b.length * 2, this.n + k)); b.set(this.b.subarray(0, this.n)); this.b = b; this.v = new DataView(b.buffer); } const i = this.n; this.n += k; return i; }
  u8(...v) { for (const x of v) { const i = this.room(1); this.b[i] = x; } return this; } u16(...v) { for (const x of v) { const i = this.room(2); this.v.setUint16(i, x & 65535); } return this; } u32(...v) { for (const x of v) { const i = this.room(4); this.v.setUint32(i, x >>> 0); } return this; }
  s(t) { for (const c of t) this.u8(c.charCodeAt(0)); return this; } raw(a) { const i = this.room(a.length); this.b.set(a, i); return this; }
  /** Scrive la lunghezza prima di quello che fa f; pad: allunga fino a un multiplo. */
  len(f, pad = 1) { const i = this.room(4); f(); while ((this.n - i - 4) % pad) this.u8(0); this.v.setUint32(i, this.n - i - 4); return this; }
  f32(...a) { for (const x of a) { const i = this.room(4); this.v.setFloat32(i, x); } return this; } f64(...a) { for (const x of a) { const i = this.room(8); this.v.setFloat64(i, x); } return this; }
  uni(t) { t += '\0'; this.u32(t.length); for (let i = 0; i < t.length; i++) this.u16(t.charCodeAt(i)); return this; } key(k) { return k.length === 4 ? this.u32(0).s(k) : this.u32(k.length).s(k); }
  /** Un «descrittore»: q = { chiave: [tipo, valore] }. */
  desc(c, q) { this.uni('').key(c).u32(Object.keys(q).length); for (const [k, v] of Object.entries(q)) { this.key(k); this.val(...v); } return this; }
  val(t, v, w) { this.s(t); if (t === 'Objc') this.desc(v, w); else if (t === 'doub') this.f64(v); else if (t === 'UntF') this.s(v).f64(w); else if (t === 'enum') this.key(v).key(w); else if (t === 'long') this.u32(v); else if (t === 'bool') this.u8(v ? 1 : 0); else if (t === 'TEXT') this.uni(v); else if (t === 'VlLs') { this.u32(v.length); for (const e of v) this.val(...e); } return this; }
  tag(k, f) { this.s('8BIM').s(k); return this.len(f, 4); } done() { return this.b.subarray(0, this.n); }
}
/** Una riga compressa (PackBits) in coda a o. Ritorna quanti byte. */
export function pack(o, d, i, n, step = 1) {
  const s = o.n, at = k => d[i + k * step]; let k = 0; while (k < n) { let r = 1; while (r < 128 && k + r < n && at(k + r) === at(k)) r++; if (r > 2 || r === n - k && r > 1) { o.u8(257 - r, at(k)); k += r; continue; } let m = 0; while (m < 128 && k + m < n && !(k + m + 2 < n && at(k + m) === at(k + m + 1) && at(k + m) === at(k + m + 2))) m++; o.u8(m - 1); const p = o.room(m); for (let q = 0; q < m; q++) o.b[p + q] = at(k + q); k += m; } return o.n - s;
}
function rows(o, d, w, h, off, step) { const c = o.room(h * 2); for (let y = 0; y < h; y++) { const n = pack(o, d, off + y * w * step, w, step); o.v.setUint16(c + y * 2, n); } }
const RANGE = [315, 345, 15, 45], CGL = (c = '#000000') => ['Objc', 'RGBC', Object.fromEntries(['Rd  ', 'Grn ', 'Bl  '].map((k, i) => [k, ['doub', parseInt(c.slice(1 + i * 2, 3 + i * 2), 16)]]))], LINE = ['Objc', 'ShpC', { 'Nm  ': ['TEXT', 'Linear'], 'Crv ': ['VlLs', [0, 255].map(v => ['Objc', 'CrPt', { Hrzn: ['doub', v], Vrtc: ['doub', v] }])] }];
/** Una regolazione, con i valori che Photoshop riapre. */
function tint(o, { k, p }) {
  const D = (t, q) => o.tag(t, () => o.u32(16).desc('null', q)), L = v => ['long', Math.round(v)];
  if (k === 'inv') o.tag('nvrt', () => {}); if (k === 'pos') o.tag('post', () => o.u16(p.n, 0)); if (k === 'thr') o.tag('thrs', () => o.u16(p.t, 0)); if (k === 'lev') o.tag('levl', () => { o.u16(2); for (let i = 0; i < 29; i++) { const q = [p.ch.rgb, p.ch.r, p.ch.g, p.ch.b][i]; o.u16(...(q ? [q.b, q.w, q.ob, q.ow, Math.round(q.g * 100)] : [0, 255, 0, 255, 100])); } });
  if (k === 'cur') { const C = ['rgb', 'r', 'g', 'b'].map(c => spare(p.ch[c])), one = q => { o.u16(q.length); for (const [x, y] of q) o.u16(Math.round(y), Math.round(x)); }; o.tag('curv', () => { o.u8(0).u16(1).u32(15); C.forEach(one); o.s('Crv ').u16(4).u32(4); C.forEach((q, i) => { o.u16(i); one(q); }); }); }
  if (k === 'hue') o.tag('hue2', () => { o.u16(2).u8(p.c ? 1 : 0, 0).u16(...(p.c ? [p.h, (p.s + 100) / 2, p.l, 0, 0, 0] : [0, 25, 0, p.h, p.s, p.l]).map(Math.round)); for (let i = 0; i < 6; i++) o.u16(...RANGE.map(v => (v + i * 60) % 360), 0, 0, 0); });
  if (k === 'lum') { o.tag('brit', () => o.u16(Math.round(p.b), Math.round(p.c), 127).u8(0, 0)); D('CgEd', { Vrsn: L(1), Brgh: L(p.b), Cntr: L(p.c), means: L(127), 'Lab ': ['bool', false], useLegacy: ['bool', false], Auto: ['bool', false] }); }
  if (k === 'exp') o.tag('expA', () => o.u16(1).f32(p.e, p.o, p.g).u16(0)); if (k === 'vib') D('vibA', { vibrance: L(p.v), Strt: L(p.s) }); if (k === 'bal') o.tag('blnc', () => o.u16(...['s', 'm', 'a'].flatMap(z => ['r', 'g', 'b'].map(c => Math.round(p[z + c] || 0)))).u8(0, 0));
  if (k === 'bw') D('blwh', { 'Rd  ': L(p.r), Yllw: L(p.y), 'Grn ': L(p.g), 'Cyn ': L(p.c), 'Bl  ': L(p.b), Mgnt: L(p.m), useTint: ['bool', false], tintColor: CGL('#e1d3b3'), bwPresetKind: L(0), blackAndWhitePresetFileName: ['TEXT', ''] });
  if (k === 'map') o.tag('grdm', () => { o.u16(1).u8(0, 0).uni('').u16(2); [p.a, p.z].forEach((c, i) => o.u32(i * 4096, 50).u16(0, ...[1, 3, 5].map(n => parseInt(c.slice(n, n + 2), 16) * 257), 0, 0)); o.u16(2); [0, 4096].forEach(v => o.u32(v, 50).u16(255)); o.u16(2, 4096, 32, 0).u32(0).u16(0, 0).u32(2048).u16(3, 0, 0, 0, 0, 32768, 32768, 32768, 32768, 0); });
}
/** Photoshop accetta 19 punti per curva: se sono di piu' ne tiene 19 ben distribuiti. */
export const spare = q => q.length < 20 ? q : Array.from({ length: 19 }, (_, i) => q[Math.round(i * (q.length - 1) / 18)]);
/** Effetti di livello modificabili. */
function shine(o, f, key = 'lfx2') {
  const P = v => ['UntF', '#Prc', v], X = v => ['UntF', '#Pxl', v], on = e => ({ enab: ['bool', e.on !== false], present: ['bool', true], showInDialog: ['bool', true] }), M = m => ['enum', 'BlnM', m], q = { 'Scl ': P(100), masterFXSwitch: ['bool', !f.hid] }, S = f.shadow, G = f.glow, K = f.color, T = f.stroke;
  if (S) q.DrSh = ['Objc', 'DrSh', { ...on(S), 'Md  ': M('Nrml'), 'Clr ': CGL(S.color), Opct: P(S.op), uglg: ['bool', false], lagl: ['UntF', '#Ang', S.ang], Dstn: X(S.dist), Ckmt: X(0), blur: X(S.size), Nose: P(0), AntA: ['bool', false], TrnS: LINE, layerConceals: ['bool', true] }]; if (G) q.OrGl = ['Objc', 'OrGl', { ...on(G), 'Md  ': M('Nrml'), 'Clr ': CGL(G.color), Opct: P(G.op), GlwT: ['enum', 'BETE', 'SfBL'], Ckmt: X(0), blur: X(G.size), Nose: P(0), ShdN: P(0), AntA: ['bool', false], TrnS: LINE, Inpr: P(50) }];
  if (K) q.SoFi = ['Objc', 'SoFi', { ...on(K), 'Md  ': M('Nrml'), Opct: P(K.op), 'Clr ': CGL(K.color) }]; if (T) q.FrFX = ['Objc', 'FrFX', { ...on(T), Styl: ['enum', 'FStl', { out: 'OutF', mid: 'CtrF', in: 'InsF' }[T.pos] || 'OutF'], PntT: ['enum', 'FrFl', 'SClr'], 'Md  ': M('Nrml'), Opct: P(T.op), 'Sz  ': X(T.size), 'Clr ': CGL(T.color), overprint: ['bool', false] }]; o.tag(key, () => o.u32(0, 16).desc('null', q));
}
/** Scrive un PSD. doc: { w, h, ppi, guides, clear: lo sfondo e' trasparente, merged: rgba }; layers: come in lettura, ma con rgba e mask.data gia' pronti. */
export function writePsd({ w, h, ppi = 72, guides, clear, merged, layers }) {
  if (w > 30000 || h > 30000) throw bad('Un PSD arriva a 30.000 pixel per lato.'); const o = new Out(); o.s('8BPS').u16(1, 0, 0, 0, clear ? 4 : 3).u32(h, w).u16(8, 3).u32(0);
  o.len(() => { const res = (id, f) => { o.s('8BIM').u16(id, 0); o.len(f); if (o.n & 1) o.u8(0); }; const f = Math.round(ppi * 65536); res(1005, () => o.u32(f).u16(1, 2).u32(f).u16(1, 2)); const G = [...(guides?.x || []).map(v => [v, 0]), ...(guides?.y || []).map(v => [v, 1])]; if (G.length) res(1032, () => { o.u32(1, 576, 576, G.length); for (const [v, d] of G) o.u32(Math.round(v * 32)).u8(d); }); });
  o.len(() => { o.len(() => {
    o.u16(clear ? -layers.length : layers.length); const slots = []; layers.forEach((L, id) => {
      const W = L.rgba ? L.w : 0, H = L.rgba ? L.h : 0, m = L.mask, key = KEYOF[L.mode] || 'norm'; o.u32(W ? L.y : 0, W ? L.x : 0, W ? L.y + H : 0, W ? L.x + W : 0); const C = [-1, 0, 1, 2, ...(m ? [-2] : [])], S = []; o.u16(C.length); for (const c of C) { o.u16(c); S.push(o.room(4)); } slots.push({ L, W, H, C, S });
      o.s('8BIM').s(key).u8(Math.round((L.op ?? 1) * 255), L.clip ? 1 : 0, (L.on === false ? 2 : 0) | (L.lock === 'alpha' ? 1 : 0) | 8 | (L.kind && L.kind !== 'layer' || L.adj ? 16 : 0), 0);
      o.len(() => {
        o.len(() => { if (m) o.u32(m.y, m.x, m.y + m.h, m.x + m.w).u8(m.def, m.on === false ? 2 : 0, 0, 0); }); o.len(() => { o.u8(...(L.bif ? [...L.bif.a, ...L.bif.b] : [0, 0, 255, 255, 0, 0, 255, 255])); for (let i = 0; i < 8; i++) o.u8(0, 0, 255, 255); }); const ascii = (L.name || '').replace(/[^ -~]/g, '_').slice(0, 60); o.u8(ascii.length).s(ascii); for (let k = (4 - (ascii.length + 1) % 4) % 4; k--;) o.u8(0);
        if (L.adj) tint(o, L.adj); if (L.fx) shine(o, L.fx, L.kind === 'open' ? 'lfxs' : 'lfx2'); o.tag('luni', () => { const t = L.name || ''; o.u32(t.length); for (let i = 0; i < t.length; i++) o.u16(t.charCodeAt(i)); }); o.tag('lyid', () => o.u32(id + 1)); if (L.kind === 'open') o.tag('lsct', () => o.u32(L.open === false ? 2 : 1).s('8BIM').s(key)); if (L.kind === 'close') o.tag('lsct', () => o.u32(3)); if (L.lock) o.tag('lspf', () => o.u32(L.lock === 'all' ? 0x80000007 : L.lock === 'pos' ? 4 : 1));
      }, 2);
    });
    for (const { L, W, H, C, S } of slots) C.forEach((c, i) => { const s = o.n; if (c === -2) { const m = L.mask; o.u16(m.w && m.h ? 1 : 0); if (m.w && m.h) rows(o, m.data, m.w, m.h, 0, 1); } else if (!W || !H) o.u16(0); else { o.u16(1); rows(o, L.rgba, W, H, c < 0 ? 3 : c, 4); } o.v.setUint32(S[i], o.n - s); });
  }, 4); o.u32(0); });
  o.u16(1); const n = clear ? 4 : 3, c = o.room(n * h * 2); for (let k = 0; k < n; k++) for (let y = 0; y < h; y++) { const m = pack(o, merged, y * w * 4 + k, w, 4); /* prima si scrive la riga: la memoria puo' cambiare posto */ o.v.setUint16(c + (k * h + y) * 2, m); } return o.done();
}

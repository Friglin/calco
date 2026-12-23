import * as G from './geometry.js';
import { Renderer } from './render.js';
import { SAMPLES, clean, canvas } from './designs.js';

const $ = id => document.getElementById(id), view = $('view'), stage = $('stage');
const GRID = 384, SEG = 768, WORK = 1800;
const nf = (v, d = 1) => v.toLocaleString('it-IT', { minimumFractionDigits: d, maximumFractionDigits: d });
// larghezza tipica in cm e rotondita' del volume rispetto a un cilindro
const PARTS = { avambraccio: ['Avambraccio', 8.5, 1], braccio: ['Braccio', 11, 1], spalla: ['Spalla', 15, .9], mano: ['Mano', 8.5, .45], schiena: ['Schiena', 40, .4], petto: ['Petto', 34, .45], addome: ['Addome', 30, .5], fianco: ['Fianco e costole', 24, .75], coscia: ['Coscia', 18, 1], polpaccio: ['Polpaccio', 12, 1], piede: ['Piede', 9.5, .7], collo: ['Collo', 12, 1] };
const AGES = [['Fresco', { fresh: 1, age: 0, spread: .008 }], ['Guarito', { fresh: 0, age: 0, spread: .022 }], ['5 anni', { fresh: 0, age: .45, spread: .034 }], ['15 anni', { fresh: 0, age: 1, spread: .052 }]];

let R; const S = { layers: [], sel: -1, age: 1, part: 'avambraccio', depth: 1, rel: 1, tol: 1, cm: null, tool: '', view: { x: 0, y: 0, s: 1 }, v3: false, rx: -.12, ry: .5, z3: 1, grid: false, before: false };
const g = { grid: [1, 1], perCm: 1, skin: [.4, .25, .18] };
let ph = null, nid = 1; const arts = new Map(); // disegni caricati: id -> {src, cut, canvas, tex}
const sel = () => S.layers[S.sel];
let hintT; const hint = (t, keep) => { clearTimeout(hintT); const e = $('hint'); e.replaceChildren(); if (t) { const s = document.createElement('span'); s.textContent = t; e.append(s); if (!keep) hintT = setTimeout(() => e.replaceChildren(), 5000); } };

/* ---------- foto e scansione ---------- */
async function loadImage(src) { const im = new Image(); im.src = src; await im.decode(); return im; }
const fit = (im, m) => { const k = Math.min(1, m / Math.max(im.naturalWidth || im.width, im.naturalHeight || im.height)); const c = canvas((im.naturalWidth || im.width) * k, (im.naturalHeight || im.height) * k), x = c.getContext('2d', { willReadFrequently: m <= SEG }); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, c.width, c.height); return c; };
function setPhoto(im) {
  const full = fit(im, Math.min(R.max, 4096)), work = Math.max(full.width, full.height) <= WORK ? full : fit(full, WORK), sg = fit(work, SEG), w = sg.width, h = sg.height;
  R.setPhoto(full, work);
  const lab = G.toLab(sg.getContext('2d').getImageData(0, 0, w, h).data, w * h), k = Math.min(1, GRID / Math.max(w, h));
  ph = { W: work.width, H: work.height, w, h, lab, px: sg.getContext('2d').getImageData(0, 0, w, h).data, seed: G.autoSeed(lab, w, h) };
  g.grid = [Math.round(w * k), Math.round(h * k)]; S.cm = null; $('ruler').setAttribute('hidden', ''); $('cal').hidden = true;
  scan(); fitView();
}
function scan() { ph.mask = G.segment(ph.lab, ph.w, ph.h, ...ph.seed, S.tol); volume(); }
function volume() { // maschera -> volume
  const [w, h] = g.grid; ph.soft = G.blur(ph.mask, ph.w, ph.h, 1, 2); R.setMask(ph.soft, ph.w, ph.h);
  ph.gm = G.resample(ph.mask, ph.w, ph.h, w, h).map(v => v > .5 ? 1 : 0);
  ph.base = G.inflate(ph.gm, w, h); ph.rel = G.relief(G.resample(ph.lab.L, ph.w, ph.h, w, h), ph.gm, w, h);
  let c = 0, s = [0, 0, 0]; for (let i = 0; i < ph.mask.length; i += 3) if (ph.mask[i]) { c++; for (let j = 0; j < 3; j++) s[j] += Math.pow(ph.px[i * 4 + j] / 255, 2.2); }
  g.skin = s.map(v => Math.max(.01, v / Math.max(c, 1))); ph.r = ph.base.reduce((a, b) => Math.max(a, b), 0);
  if (c < 60) hint('Non riconosco la pelle: scegli "Tocca la pelle" e indica il punto.', true);
  surface();
}
function surface() {
  ph.vol = ph.base.map((v, i) => ph.gm[i] ? Math.max(.01, v * S.depth + ph.rel[i] * S.rel) : 0); R.setMesh(G.blur(ph.vol.map(v => v * v), ...g.grid, 1, 3).map(v => v > .02 ? Math.sqrt(v) : 0), ...g.grid);
  { const [w, h] = g.grid, W = Math.round(w / 2), H = Math.round(h / 2); ph.lo = { grid: [W, H], m: G.resample(ph.gm, w, h, W, H).map(v => v > .5 ? 1 : 0), v: G.resample(ph.vol, w, h, W, H).map(v => v / 2) }; }
  g.perCm = S.cm ? S.cm * g.grid[0] / ph.W : Math.max(ph.r, 4) * 2 / PARTS[S.part][1]; S.layers.forEach(l => l.uvT && keepOnSkin(l)); S.layers.forEach(l => (l.dirty = true)); ui(); draw();
}
const onSkin = (x, y) => { const [w, h] = g.grid, X = Math.floor(x * w), Y = Math.floor(y * h); return X >= 0 && Y >= 0 && X < w && Y < h && ph.gm[Y * w + X] > 0; };
function center() { const [w, h] = g.grid; let b = -1, k = 0; for (let i = 0; i < ph.base.length; i++) { const x = i % w / w - .5, y = ((i / w) | 0) / h - .5, v = ph.base[i] / (ph.r || 1) - 1.6 * (x * x + y * y); if (ph.gm[i] && v > b) { b = v; k = i; } } return [(k % w + .5) / w, (((k / w) | 0) + .5) / h]; }
function keepOnSkin(l) { if (!onSkin(l.x, l.y)) [l.x, l.y] = center(); }
function wrap(l) {
  // mentre si trascina basta mezza risoluzione; al rilascio si ricalcola fine
  const lo = act && act.t === 'move' && ph.lo, [w, h] = l.grid = lo ? lo.grid : g.grid, k = lo ? 2 : 1, need = Math.hypot(l.w, l.h) / 2 * g.perCm * 1.12 + 6;
  l.uv = G.extend(G.expMap(lo ? lo.v : ph.vol, lo ? lo.m : ph.gm, w, h, l.x * w - .5, l.y * h - .5, S.grid ? 1e4 : need / k), w, h); if (lo) for (let i = 0; i < l.uv.length; i++) l.uv[i] *= 2;
  l.reach = S.grid ? 1e4 : need; l.uvT = R.uvTexture(l.uv, w, h, l.uvT); l.dirty = false;
}

/* ---------- tatuaggi ---------- */
function art(src, cut) { const c = clean(src, src.naturalWidth || src.width, src.naturalHeight || src.height, cut); if (!c) return null; const id = nid++; arts.set(id, { src, cut, canvas: c, tex: R.tex(c, { mip: true, premul: true }) }); return id; }
function addLayer(aid, cm) { const c = arts.get(aid).canvas, [x, y] = center(); mark(); S.layers.push({ art: aid, x, y, w: cm, h: cm * c.height / c.width, rot: 0, flip: false, opacity: .94, dirty: true }); S.sel = S.layers.length - 1; ui(); draw(); }
const layerTex = l => { l.tex = arts.get(l.art).tex; };
const past = [], next = []; const snap = () => JSON.stringify({ sel: S.sel, age: S.age, l: S.layers.map(({ art, x, y, w, h, rot, flip, opacity }) => ({ art, x, y, w, h, rot, flip, opacity })) });
function mark() { const s = snap(); if (past.at(-1) !== s) { past.push(s); if (past.length > 80) past.shift(); } next.length = 0; }
function restore(s) { const o = JSON.parse(s); S.layers.forEach(l => R.del(l.uvT)); S.layers = o.l.map(l => ({ ...l, dirty: true })); S.layers.forEach(keepOnSkin); S.sel = o.sel; S.age = o.age; ui(); draw(); }
const step = (a, b) => { const now = snap(); let s; do s = a.pop(); while (s === now); if (s) { b.push(now); restore(s); } ui(); };

/* ---------- disegno ---------- */
let raf = 0; const draw = () => { raf ||= requestAnimationFrame(paint); };
const dpr = () => Math.min(2, devicePixelRatio || 1);
function paint() {
  raf = 0; if (!ph) return; const D = dpr(), W = Math.round(stage.clientWidth * D), H = Math.round(stage.clientHeight * D); if (view.width !== W || view.height !== H) { view.width = W; view.height = H; }
  for (const l of S.layers) { layerTex(l); if (l.dirty || (S.grid && l.reach < 1e4 && l === sel()) || l.reach < Math.hypot(l.w, l.h) / 2 * g.perCm) wrap(l); }
  const t = S.before ? R.photo : R.compose(S.layers, g, AGES[S.age][1]).tex, bg = [.114, .114, .122], l = sel();
  if (S.v3) R.draw3d(t, S.rx, S.ry, S.z3, g, bg);
  else R.draw(t, { x: S.view.x * D, y: S.view.y * D, s: S.view.s * D }, l, g, { bg, grid: S.grid && !S.before, box: l && !S.before && !S.tool, tint: /pick|add|erase/.test(S.tool) });
  placeHandle();
}
function fitView() { const w = stage.clientWidth, h = stage.clientHeight, s = Math.min(w / ph.W, h / ph.H) * .98; S.view = { s, x: (w - ph.W * s) / 2, y: (h - ph.H * s) / 2 }; S.z3 = 1; draw(); }
function zoom(k, cx = stage.clientWidth / 2, cy = stage.clientHeight / 2) { if (S.v3) { S.z3 = Math.min(4, Math.max(.5, S.z3 * k)); return draw(); } const v = S.view, s = Math.min(8, Math.max(.05, v.s * k)); v.x = cx - (cx - v.x) * s / v.s; v.y = cy - (cy - v.y) * s / v.s; v.s = s; draw(); }
const toPhoto = (x, y) => [(x - S.view.x) / S.view.s / ph.W, (y - S.view.y) / S.view.s / ph.H], toScreen = (u, v) => [u * ph.W * S.view.s + S.view.x, v * ph.H * S.view.s + S.view.y];
const tatCoord = (l, U, V) => { const a = U / g.perCm, b = V / g.perCm, c = Math.cos(l.rot), s = Math.sin(l.rot); return [(c * a + s * b) * (l.flip ? -1 : 1), -s * a + c * b]; };
/** Punto della foto dove cade un punto del disegno (in cm dal centro). */
function locate(l, X, Y) { const [w, h] = l.grid; let b = 1e9, k = -1; for (let i = 0; i < w * h; i++) { if (l.uv[i * 2] !== l.uv[i * 2] || !onSkin((i % w + .5) / w, (((i / w) | 0) + .5) / h)) continue; const [x, y] = tatCoord(l, l.uv[i * 2], l.uv[i * 2 + 1]), d = (x - X) ** 2 + (y - Y) ** 2; if (d < b) { b = d; k = i; } } return k < 0 ? null : [(k % w + .5) / w, (((k / w) | 0) + .5) / h, Math.sqrt(b)]; }
function placeHandle() {
  const e = $('handle'), l = sel(); e.hidden = !l || S.v3 || S.before || !!S.tool; if (e.hidden || !l.uv) return; let p; const sx = l.flip ? -1 : 1;
  for (let f = 1; f > .2; f -= .1) { p = locate(l, sx * l.w / 2 * f, l.h / 2 * f); if (p && p[2] < 1.6 / g.perCm) break; }
  if (!p) return; const [x, y] = toScreen(p[0], p[1]); e.style.transform = `translate(${Math.min(stage.clientWidth - 14, Math.max(14, x))}px,${Math.min(stage.clientHeight - 14, Math.max(14, y))}px)`;
}
function hit(u, v) { if (!onSkin(u, v)) return -1; for (const k of [S.sel, ...S.layers.keys()].reverse()) { const l = S.layers[k]; if (!l || !l.uv) continue; const [w, h] = l.grid, i = Math.floor(v * h) * w + Math.floor(u * w); if (l.uv[i * 2] !== l.uv[i * 2]) continue; const [x, y] = tatCoord(l, l.uv[i * 2], l.uv[i * 2 + 1]); if (Math.abs(x) < l.w / 2 + .4 && Math.abs(y) < l.h / 2 + .4) return k; } return -1; }

/* ---------- gesti ---------- */
const pts = new Map(); let act = null; const pos = e => { const r = stage.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
const resize = (l, w) => { w = Math.min(80, Math.max(.5, w)); l.h *= w / l.w; l.w = w; }; const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));
function brush(p) { const [u, v] = toPhoto(...p), r = 16 / S.view.s / ph.W * ph.w, cx = u * ph.w, cy = v * ph.h, on = S.tool === 'add' ? 1 : 0; for (let y = Math.max(0, Math.floor(cy - r)); y < Math.min(ph.h, cy + r); y++) for (let x = Math.max(0, Math.floor(cx - r)); x < Math.min(ph.w, cx + r); x++) if ((x - cx) ** 2 + (y - cy) ** 2 < r * r) ph.mask[y * ph.w + x] = on; R.setMask(ph.mask, ph.w, ph.h); draw(); }
function drawRuler(a, b) { const s = $('ruler'); s.removeAttribute('hidden'); const [l, c, d] = s.children, A = toScreen(...a), B = toScreen(...b); l.setAttribute('x1', A[0]); l.setAttribute('y1', A[1]); l.setAttribute('x2', B[0]); l.setAttribute('y2', B[1]); c.setAttribute('cx', A[0]); c.setAttribute('cy', A[1]); d.setAttribute('cx', B[0]); d.setAttribute('cy', B[1]); S.line = [a, b]; }
view.addEventListener('pointerdown', e => {
  if (!ph) return; view.setPointerCapture(e.pointerId); const p = pos(e); pts.set(e.pointerId, p); const [u, v] = toPhoto(...p), l = sel();
  if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), r = Math.atan2(b[1] - a[1], b[0] - a[0]); const tat = act && act.t === 'move' && l; if (tat && !act.m) mark(); act = { t: 'pinch', tat, d, r, w: l && l.w, rot: l && l.rot }; return; }
  if (S.v3) act = { t: 'orbit', p, rx: S.rx, ry: S.ry };
  else if (S.tool === 'pick') { ph.seed = [Math.floor(u * ph.w), Math.floor(v * ph.h)]; if (u >= 0 && v >= 0 && u < 1 && v < 1) scan(); act = null; }
  else if (S.tool === 'ruler') { act = { t: 'ruler', a: [u, v] }; }
  else if (S.tool) { act = { t: 'brush' }; brush(p); }
  else { const k = hit(u, v); if (k >= 0) { S.sel = k; const q = sel(); act = { t: 'move', dx: q.x - u, dy: q.y - v }; ui(); draw(); } else act = { t: 'pan', p, x: S.view.x, y: S.view.y }; }
});
view.addEventListener('pointermove', e => {
  if (!pts.has(e.pointerId) || !act) return; const p = pos(e); const prev = pts.get(e.pointerId); pts.set(e.pointerId, p); const [u, v] = toPhoto(...p), l = sel();
  if (act.t === 'move') { if (!act.m) { if (Math.hypot(p[0] - prev[0], p[1] - prev[1]) < .5) return; mark(); act.m = 1; } const x = u + act.dx, y = v + act.dy; if (onSkin(x, y)) { l.x = x; l.y = y; l.dirty = true; } draw(); }
  else if (act.t === 'pan') { S.view.x = act.x + p[0] - act.p[0]; S.view.y = act.y + p[1] - act.p[1]; draw(); }
  else if (act.t === 'orbit') { S.ry = Math.max(-1.25, Math.min(1.25, act.ry + (p[0] - act.p[0]) * .008)); S.rx = Math.max(-1, Math.min(1, act.rx + (p[1] - act.p[1]) * .008)); draw(); }
  else if (act.t === 'brush') brush(p); else if (act.t === 'ruler') drawRuler(act.a, [u, v]);
  else if (act.t === 'pinch' && pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), r = Math.atan2(b[1] - a[1], b[0] - a[0]); if (act.tat && l) { resize(l, act.w * d / act.d); l.rot = wrapA(act.rot + r - act.r); ui(); draw(); } else { zoom(d / act.d, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); act.d = d; } }
});
const up = e => { pts.delete(e.pointerId); if (!act) return; if (act.t === 'brush') volume(); if (act.t === 'move' && act.m && sel()) { sel().dirty = true; draw(); } if (act.t === 'ruler' && S.line) { $('cal').hidden = false; $('cal-cm').focus(); hint('Scrivi quanto misura il tratto nel pannello.', true); } act = null; ui(); };
view.addEventListener('pointerup', up); view.addEventListener('pointercancel', up);
let wt = 0; view.addEventListener('wheel', e => { e.preventDefault(); const p = pos(e), k = Math.exp(-e.deltaY * (e.deltaMode ? .03 : .0012)), l = sel(); if (!S.v3 && !S.tool && l && !e.ctrlKey && hit(...toPhoto(...p)) === S.sel) { if (Date.now() - wt > 600) mark(); wt = Date.now(); if (e.shiftKey) l.rot = wrapA(l.rot + (e.deltaY || e.deltaX) * .002); else resize(l, l.w * k); ui(); draw(); } else zoom(k, ...p); }, { passive: false });
{ const h = $('handle'); let s = null; h.addEventListener('pointerdown', e => { const l = sel(); if (!l) return; h.setPointerCapture(e.pointerId); mark(); const c = toScreen(l.x, l.y), p = pos(e); s = { c, d: Math.max(12, Math.hypot(p[0] - c[0], p[1] - c[1])), a: Math.atan2(p[1] - c[1], p[0] - c[0]), w: l.w, r: l.rot }; });
  h.addEventListener('pointermove', e => { const l = sel(); if (!s || !l) return; const p = pos(e); resize(l, s.w * Math.hypot(p[0] - s.c[0], p[1] - s.c[1]) / s.d); let r = wrapA(s.r + Math.atan2(p[1] - s.c[1], p[0] - s.c[0]) - s.a); const q = Math.round(r / (Math.PI / 4)) * Math.PI / 4; if (Math.abs(r - q) < .035) r = q; l.rot = r; ui(); draw(); });
  for (const k of ['pointerup', 'pointercancel']) h.addEventListener(k, () => (s = null)); }
view.addEventListener('keydown', e => { const l = sel(), d = e.shiftKey ? .01 : .002, m = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] }[e.key]; if (!l) return; if (m) { e.preventDefault(); mark(); if (onSkin(l.x + m[0], l.y + m[1])) { l.x += m[0]; l.y += m[1]; l.dirty = true; draw(); } } else if (e.key === 'Delete' || e.key === 'Backspace') $('del').click(); });
addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && e.target.type !== 'number') { e.preventDefault(); (e.shiftKey ? $('redo') : $('undo')).click(); } });

/* ---------- pannello ---------- */
const S2W = v => .5 * Math.pow(160, v), W2S = w => Math.log(w / .5) / Math.log(160);
const thumb = c => { const k = 96 / Math.max(c.width, c.height), t = canvas(c.width * k, c.height * k), x = t.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, t.width, t.height); return t; };
let shown = ''; function ui() {
  const l = sel(); $('edit').hidden = !l; $('op').disabled = !l; $('undo').disabled = !past.length; $('redo').disabled = !next.length;
  if (l) { $('dims').textContent = `${nf(l.w)} × ${nf(l.h)} cm`; $('size').value = W2S(l.w); if (document.activeElement !== $('size-cm')) $('size-cm').value = l.w.toFixed(1); const d = Math.round(l.rot * 180 / Math.PI); $('rot').value = d; $('rot-o').textContent = d + '°'; $('op').value = l.opacity; $('op-o').textContent = Math.round(l.opacity * 100) + '%'; const c = arts.get(l.art).cut; $('cut').value = c; $('cut-o').textContent = Math.round(c * 200) + '%'; }
  $('depth').value = S.depth; $('depth-o').textContent = Math.round(S.depth * 100) + '%'; $('rel').value = S.rel; $('rel-o').textContent = Math.round(S.rel * 100) + '%'; $('tol').value = S.tol; $('tol-o').textContent = Math.round(S.tol * 100) + '%'; $('part').value = S.part;
  if (ph) $('scale-o').textContent = S.cm ? 'misurata' : `stimata, largo ${nf(PARTS[S.part][1])} cm`;
  [...$('age').children].forEach((b, i) => b.setAttribute('aria-pressed', i === S.age)); for (const t of ['ruler', 'pick', 'add', 'erase']) $('t-' + t).setAttribute('aria-pressed', S.tool === t);
  $('grid').setAttribute('aria-pressed', S.grid); $('v3d').setAttribute('aria-pressed', S.v3); view.classList.toggle('tool', !!S.tool);
  const key = S.layers.map(l => l.art + ':' + arts.get(l.art).cut).join() + '|' + S.sel; if (key !== shown) { shown = key; $('placed').replaceChildren(...S.layers.map((l, i) => { const b = document.createElement('button'); b.append(thumb(arts.get(l.art).canvas)); b.setAttribute('aria-label', 'Seleziona tatuaggio ' + (i + 1)); b.setAttribute('aria-pressed', i === S.sel); b.onclick = () => { S.sel = i; ui(); draw(); }; return b; })); }
}
const HINTS = { ruler: 'Trascina una linea tra due punti di cui conosci la distanza.', pick: 'Tocca la pelle da tatuare: la zona viola è quella riconosciuta.', add: 'Dipingi le parti di pelle mancanti.', erase: 'Dipingi ciò che non è pelle.' };
function tool(t) { S.tool = S.tool === t ? '' : t; if (S.v3 && S.tool) S.v3 = false; hint(S.tool ? HINTS[S.tool] : '', true); if (S.tool !== 'ruler') { $('ruler').setAttribute('hidden', ''); $('cal').hidden = true; S.line = null; } ui(); draw(); }
for (const t of ['ruler', 'pick', 'add', 'erase']) $('t-' + t).onclick = () => tool(t);
$('cal').onsubmit = e => { e.preventDefault(); const cm = parseFloat($('cal-cm').value); if (!(cm > 0) || !S.line) return; const [a, b] = S.line, d = Math.hypot((a[0] - b[0]) * ph.W, (a[1] - b[1]) * ph.H); if (d < 5) return; S.cm = d / cm; tool('ruler'); surface(); hint('Scala impostata: le misure del tatuaggio ora sono reali.'); };
const live = (id, f) => { let on = false; $(id).addEventListener('input', () => { if (!on) { mark(); on = true; } f(parseFloat($(id).value)); ui(); draw(); }); $(id).addEventListener('change', () => (on = false)); };
live('size', v => sel() && resize(sel(), S2W(v))); live('size-cm', v => v > 0 && sel() && resize(sel(), v)); live('rot', v => sel() && (sel().rot = v * Math.PI / 180)); live('op', v => sel() && (sel().opacity = v));
$('cut').addEventListener('input', () => { const l = sel(), a = l && arts.get(l.art), v = +$('cut').value; if (!a) return; const c = clean(a.src, a.src.naturalWidth || a.src.width, a.src.naturalHeight || a.src.height, v); if (!c) return; a.cut = v; a.canvas = c; R.del(a.tex); a.tex = R.tex(c, { mip: true, premul: true }); S.layers.forEach(q => { if (q.art === l.art) q.h = q.w * c.height / c.width; }); ui(); draw(); });
$('depth').oninput = e => { S.depth = +e.target.value; surface(); }; $('rel').oninput = e => { S.rel = +e.target.value; surface(); }; $('tol').onchange = e => { S.tol = +e.target.value; scan(); }; $('tol').oninput = e => ($('tol-o').textContent = Math.round(e.target.value * 100) + '%');
$('part').append(...Object.entries(PARTS).map(([k, v]) => new Option(v[0], k))); $('part').onchange = e => { S.part = e.target.value; S.depth = PARTS[S.part][2]; S.cm = null; surface(); };
$('age').append(...AGES.map(([n], i) => { const b = document.createElement('button'); b.textContent = n; b.onclick = () => { mark(); S.age = i; ui(); draw(); }; return b; }));
$('undo').onclick = () => step(past, next); $('redo').onclick = () => step(next, past);
$('flip').onclick = () => { mark(); sel().flip = !sel().flip; draw(); }; $('del').onclick = () => { if (!sel()) return; mark(); R.del(sel().uvT); S.layers.splice(S.sel, 1); S.sel = S.layers.length - 1; ui(); draw(); };
$('dup').onclick = () => { const l = sel(); mark(); const y = l.y + .08; S.layers.push({ ...l, uvT: null, uv: null, y: onSkin(l.x, y) ? y : l.y, dirty: true }); S.sel = S.layers.length - 1; ui(); draw(); };
$('zin').onclick = () => zoom(1.25); $('zout').onclick = () => zoom(.8); $('fit').onclick = fitView; $('grid').onclick = () => { S.grid = !S.grid; if (S.grid) S.v3 = false; ui(); draw(); };
$('v3d').onclick = () => { if (S.tool) tool(S.tool); S.v3 = !S.v3; hint(S.v3 ? 'Trascina per girare il volume ricostruito dalla foto.' : ''); ui(); draw(); };
{ const b = $('before'), f = v => () => { S.before = v; draw(); }; b.onpointerdown = f(true); for (const k of ['pointerup', 'pointerleave', 'pointercancel', 'blur']) b.addEventListener(k, f(false)); b.onkeydown = e => { if (e.key === ' ' || e.key === 'Enter') f(true)(); }; b.onkeyup = f(false); }
$('photo-file').onchange = async e => { const f = e.target.files[0]; if (f) await openPhoto(f); e.target.value = ''; }; $('tattoo-file').onchange = async e => { const f = e.target.files[0]; if (f) await openTattoo(f); e.target.value = ''; };
async function openFile(f, ok) { const u = URL.createObjectURL(f); try { await ok(await loadImage(u)); } catch (x) { console.error(x); hint('Non riesco ad aprire questo file. Usa JPG, PNG o WebP (le foto HEIC vanno convertite).'); } finally { URL.revokeObjectURL(u); } }
const openPhoto = f => openFile(f, im => { if (S.v3) S.v3 = false; past.length = next.length = 0; setPhoto(im); S.layers.forEach(l => ([l.x, l.y] = center())); S.layers.forEach(l => (l.dirty = true)); ui(); draw(); hint('Controlla la parte del corpo e, se puoi, misura un tratto reale.'); });
const openTattoo = f => openFile(f, im => { const id = art(im, .08); if (!id) return hint('Il disegno sembra vuoto.'); addLayer(id, Math.max(1, PARTS[S.part][1] * .7)); });
stage.addEventListener('dragover', e => e.preventDefault()); stage.addEventListener('drop', e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) (f.type === 'image/png' || f.type === 'image/svg+xml' ? openTattoo : openPhoto)(f); });
$('save').onclick = async () => {
  hint('Preparo l\'immagine…', true); await new Promise(r => setTimeout(r, 30));
  try { const c = R.export(S.layers.filter(l => l.uvT), g, AGES[S.age][1]), b = await new Promise(r => c.toBlob(r, 'image/jpeg', .95)), name = 'prova-tatuaggio.jpg'; let dl = null; if (window.claude?.use) dl = await window.claude.use('downloads');
    if (dl) await dl.save({ filename: name, data: b }); else if (!window.claude) { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); } else return hint('Il salvataggio non è disponibile in questa vista.');
    hint(`Immagine pronta, ${c.width} × ${c.height} pixel.`); } catch (x) { console.error(x); hint('Salvataggio non riuscito o annullato.'); }
};
const ro = new ResizeObserver(() => { if (ph) fitView(); }); ro.observe(stage);

/* ---------- avvio ---------- */
try {
  R = new Renderer(view); const src = SAMPLES.map(([, f]) => f()), ids = [];
  $('lib').append(...SAMPLES.map(([n, , cm], i) => { const b = document.createElement('button'); b.append(thumb(src[i])); b.setAttribute('aria-label', 'Aggiungi ' + n); b.title = n; b.onclick = () => addLayer(ids[i] ||= art(src[i], .08), cm); return b; }));
  setPhoto(await loadImage('samples/braccio.jpg')); ids[0] = art(src[0], .08); addLayer(ids[0], 7); const l = sel(); l.x -= .02; l.y = .4; l.dirty = true; past.length = 0; ui(); draw(); hint('Foto e disegno di esempio: carica i tuoi dal pannello.');
} catch (x) { console.error(x); hint(/WebGL2/.test(x.message) ? 'Questo browser non supporta WebGL2: aggiorna il browser o usa Chrome, Edge o Safari recenti.' : 'Qualcosa non si è avviato: ricarica la pagina.', true); }
window.__app = { S, g, get ph() { return ph; }, openPhoto, draw };

// Raccolta degli stencil: da dove vengono (AI, a mano, importati, esempi), cartelle dello studio e clienti.
// La usano la finestra "I miei stencil" e il vassoio della Prova, che puo' mostrarne una parte alla volta.
import * as DB from './store.js';
import { canvas } from './designs.js';
import { calm, leave } from './motion.js';
const el = (t, o = {}, ...c) => { const e = Object.assign(document.createElement(t), o); e.append(...c); return e; }, $ = id => document.getElementById(id), ic = n => { const b = el('span'); b.innerHTML = `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${DRAW[n] || `<use href="#i-${n}"/>`}</svg>`; return b.firstChild; };
const DRAW = { clock: '<circle cx="12" cy="12" r="8"/><path d="M12 7.500V12l3 2"/>', all: '<rect x="4.500" y="4.500" width="6" height="6" rx="1.500"/><rect x="13.500" y="4.500" width="6" height="6" rx="1.500"/><rect x="4.500" y="13.500" width="6" height="6" rx="1.500"/><rect x="13.500" y="13.500" width="6" height="6" rx="1.500"/>', who: '<circle cx="12" cy="8.500" r="3.500"/><path d="M5 19.500c.6-3.600 3.300-5.500 7-5.500s6.400 1.900 7 5.500"/>', star: '<path d="m12 4.500 2.300 4.800 5.200.7-3.800 3.600.9 5.200-4.600-2.500-4.600 2.500.9-5.200L4.500 10l5.200-.7z"/>', layer: '<path d="m12 4.500 8 4-8 4-8-4zM4 12.500l8 4 8-4"/>', more: '<circle cx="6" cy="12" r="1.200"/><circle cx="12" cy="12" r="1.200"/><circle cx="18" cy="12" r="1.200"/>', plus: '<path d="M12 6v12M6 12h12"/>' };
export const ORIGIN = { ai: ['Creati con l\'AI', 'spark'], edit: ['Ritoccati', 'brush'], hand: ['Fatti da zero', 'pencil'], file: ['Importati', 'photo'] };
const ABOUT = { ai: 'Così come sono usciti dalla chat.', edit: 'Disegni dell\'AI o immagini importate che hai modificato nell\'editor.', hand: 'Disegnati da te su un foglio vuoto dell\'editor.', file: 'Immagini caricate da te, senza modifiche.', demo: 'Disegni di prova, già pronti.', recent: 'Gli ultimi che hai salvato.' };

/* ---------- parti senza interfaccia, provate in tests/library.test.js ---------- */
/** Da dove viene uno stencil. Quelli salvati prima non lo dicono sempre: il livello "Disegno" arriva dalla chat, e se non e' solo il disegno e' stato ritoccato. */
export const originOf = s => { const L = s.doc?.layers || [], more = L.length > 1; if (ORIGIN[s.src]) return more && (s.src === 'ai' || s.src === 'file') ? 'edit' : s.src; return L.some(l => l.name === 'Disegno') ? more ? 'edit' : 'ai' : 'hand'; };
/** Gli stencil di una raccolta, dal piu' recente. view: all, recent, ai, edit, hand, file, dir:<id>. dirs: cartelle esistenti. */
export function inView(list, view, dirs = []) {
  const l = [...list].sort((a, b) => b.at - a.at); if (view === 'recent') return l.slice(0, 24); if (ORIGIN[view]) return l.filter(s => originOf(s) === view);
  if (view?.startsWith('dir:')) return dirs.some(d => 'dir:' + d.id === view) ? l.filter(s => 'dir:' + s.dir === view) : []; return view === 'all' ? l : [];
}
const flat = s => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
/** I clienti che hanno stencil nei loro progetti: [{ id, name, arts: [{ key, name, cut }] }], in ordine di nome; first: chi va in cima. */
export function clientsOf(projects, first = '') {
  const M = new Map(); for (const p of [...projects].sort((a, b) => b.updated - a.updated)) { const n = `${p.client?.first || ''} ${p.client?.last || ''}`.trim(), arts = (p.arts || []).filter(a => a.sample === undefined); if (!n || !arts.length) continue; const id = 'who:' + flat(n), e = M.get(id) || { id, name: n, arts: [] }; e.arts.push(...arts.map(a => ({ key: `${p.id}/art/${a.id}`, name: a.name || p.title || 'Stencil', cut: a.cut }))); M.set(id, e); }
  const f = 'who:' + flat(first); return [...M.values()].sort((a, b) => (b.id === f) - (a.id === f) || a.name.localeCompare(b.name, 'it'));
}

/** sheet: lo studio, che tiene gli stencil salvati; demo: disegni di esempio [{ name, canvas, i }]. */
export function initLibrary(app, sheet, demo) {
  let dirs = null, job = null, view = 'all', turn = 0, menuAt = null; const small = new Map(), dir = async () => dirs ||= (await DB.blob('lib/folders').catch(() => null)) || [], keepDirs = () => DB.put('lib/folders', dirs);
  const pic = async b => { const u = URL.createObjectURL(b), i = new Image(); i.src = u; try { await i.decode(); return i; } finally { setTimeout(() => URL.revokeObjectURL(u), 1000); } }, thumb = (i, k = 200) => { const W = i.naturalWidth || i.width, H = i.naturalHeight || i.height, s = Math.min(1, k / Math.max(W, H)), c = canvas(W * s, H * s), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(i, 0, 0, c.width, c.height); return c; }, toBlob = c => new Promise(ok => c.toBlob(ok, 'image/png'));
  const saved = s => ({ key: `s:${s.id}:${s.at}`, name: s.name, canvas: s.canvas, px: s.px || null, s, blob: async () => s.blob }), sample = d => ({ key: 'demo:' + d.i, name: d.name, canvas: d.canvas, px: null, sample: d.i, blob: () => toBlob(d.canvas) });
  /** Le raccolte da scegliere, con quanti disegni hanno. */
  async function views() {
    const [l, D, P] = await Promise.all([sheet.saved(), dir(), DB.all().catch(() => [])]), n = v => inView(l, v, D).length; return { base: [{ id: 'recent', name: 'Recenti', icon: 'clock', n: n('recent') }, ...Object.entries(ORIGIN).map(([id, [name, icon]]) => ({ id, name, icon, n: n(id) })).filter(v => v.n || v.id !== 'hand'), { id: 'demo', name: 'Esempi', icon: 'star', n: demo.length }], dirs: D.map(d => ({ id: 'dir:' + d.id, name: d.name, icon: 'folder', n: n('dir:' + d.id) })), who: clientsOf(P, app.who().client).map(c => ({ id: c.id, name: c.name, icon: 'who', n: c.arts.length })), all: l.length };
  }
  async function items(v) {
    if (v === 'demo') return demo.map(sample); if (v?.startsWith('who:')) { const c = clientsOf(await DB.all().catch(() => [])).find(q => q.id === v), out = []; for (const a of c?.arts || []) { let q = small.get(a.key); if (!q) { const b = await DB.blob(a.key).catch(() => null); if (!b) continue; try { small.set(a.key, q = { key: a.key, name: a.name, canvas: thumb(await pic(b)), px: null, cut: a.cut, blob: () => DB.blob(a.key) }); } catch { continue; } } out.push(q); } return out; }
    return inView(await sheet.saved(), v, await dir()).map(saved).concat(v === 'all' ? demo.map(sample) : []);
  }
  /** Il disegno intero, per chi lo deve usare. */
  const full = async it => { const blob = await it.blob(), i = await pic(blob), c = canvas(i.naturalWidth, i.naturalHeight); c.getContext('2d').drawImage(i, 0, 0); return { canvas: c, blob, name: it.name, px: it.px, cm: it.px ? c.width / it.px : null, doc: it.s?.doc || null }; };

  /* ---------- finestra ---------- */
  const d = $('shelf'), nav = $('shelf-nav'), box = $('shelf-list'), q = $('shelf-q'), pop = el('div', { className: 'menu', hidden: true }); pop.setAttribute('role', 'menu'); d.append(pop);
  const shut = () => { menuAt?.setAttribute('aria-expanded', 'false'); menuAt = null; pop.hidden = true; }, menu = (b, l) => { if (menuAt === b) return shut(); shut(); menuAt = b; b.setAttribute('aria-expanded', 'true'); pop.replaceChildren(...l.map(([t, f, bad]) => { const e = el('button', { textContent: t, className: bad ? 'bad' : '', onclick: () => { shut(); f(); } }); e.setAttribute('role', 'menuitem'); return e; })); pop.hidden = false; const r = b.getBoundingClientRect(), h = d.getBoundingClientRect(), W = pop.offsetWidth, H = pop.offsetHeight; pop.style.left = Math.max(8, Math.min(r.left - h.left, h.width - W - 8)) + 'px'; pop.style.top = (r.bottom - h.top + H + 8 > h.height ? r.top - h.top - H - 6 : r.bottom - h.top + 6) + 'px'; pop.firstChild?.focus({ preventScroll: true }); };
  d.addEventListener('pointerdown', e => { if (menuAt && !pop.contains(e.target) && !menuAt.contains(e.target)) shut(); }, true); d.addEventListener('cancel', e => { if (menuAt) { e.preventDefault(); shut(); } }); d.addEventListener('click', e => { if (e.target === d) d.close(); }); $('shelf-x').onclick = () => d.close(); q.oninput = () => paint(); d.addEventListener('close', () => { if (d.open) return; shut(); job = null; });
  const say = t => app.toast(t);
  async function side() {
    const V = await views(), row = v => { const b = el('button', { className: 'rowb', onclick: () => { if (view !== v.id) { view = v.id; q.value = ''; mark(); paint(true); } } }, ic(v.icon), el('span', { textContent: v.name, title: v.name }), el('output', { textContent: v.n || '' })); b.dataset.v = v.id; if (v.id.startsWith('dir:')) { dropOn(b, v.id.slice(4)); const m = el('button', { className: 'more', ariaLabel: 'Altro: ' + v.name, title: 'Rinomina o elimina', onclick: () => menu(m, [['Rinomina', () => renameDir(b, v)], ['Elimina cartella', () => dropDir(v), true]]) }, ic('more')); return el('div', { className: 'dir' }, b, m); } return b; };
    if (view !== 'all' && ![...V.base, ...V.dirs, ...V.who].some(v => v.id === view)) view = 'all'; nav.replaceChildren(row({ id: 'all', name: 'Tutti', icon: 'all', n: V.all + demo.length }), ...V.base.map(row), el('h3', { textContent: 'Cartelle' }), ...V.dirs.map(row), el('button', { className: 'rowb new', onclick: e => newDir(e.currentTarget) }, ic('plus'), el('span', { textContent: 'Nuova cartella' })), ...(V.who.length ? [el('h3', { textContent: 'Clienti' }), ...V.who.map(row)] : [])); mark();
  }
  const mark = () => { for (const b of nav.querySelectorAll('[data-v]')) b.toggleAttribute('data-on', b.dataset.v === view); const b = nav.querySelector('[data-on]'); if (b) b.setAttribute('aria-current', 'true'); for (const x of nav.querySelectorAll('[aria-current]')) if (x !== b) x.removeAttribute('aria-current'); };
  async function paint(move) {
    $('shelf-d').textContent = ABOUT[view] || ''; const me = ++turn, f = flat(q.value), l = (await items(view)).filter(i => !f || flat(i.name).includes(f)); if (me !== turn) return; if (move && !calm.matches && box.firstChild) { await box.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 90, fill: 'forwards' }).finished.catch(() => {}); if (me !== turn) return; } box.getAnimations().forEach(a => a.cancel()); box.scrollTop = 0;
    box.replaceChildren(l.length ? el('div', { className: 'tiles' }, ...l.map((it, i) => tile(it, move ? i : -1))) : el('p', { className: 'note none', textContent: f ? 'Nessuno stencil con questo nome.' : view.startsWith('dir:') ? 'Cartella vuota. Trascina qui uno stencil, oppure usa "Sposta in una cartella" dal suo menu.' : view === 'file' ? 'Le immagini che carichi nella Prova arrivano qui da sole.' : 'Qui non c\'è ancora niente.' }));
  }
  function tile(it, i) {
    const b = el('button', { title: it.name, ariaLabel: `${job?.go || 'Usa'} ${it.name}`, onclick: async () => { const j = job; d.close(); try { await j?.pick(it); } catch (x) { console.warn(x); say('Questo stencil non si apre.'); } } }), t = el('div', { className: 'sti' }, b, el('span', { className: 'nm', textContent: it.name || 'Stencil' })); b.append(thumb(it.canvas, 200)); if (i >= 0 && !calm.matches) { t.style.animation = 'sale .34s var(--out) backwards'; t.style.animationDelay = Math.min(i, 14) * 18 + 'ms'; }
    if (it.s) { b.draggable = true; b.addEventListener('dragstart', e => { e.dataTransfer.setData('text/x-stencil', it.s.id); e.dataTransfer.effectAllowed = 'move'; d.classList.add('dragging'); }); b.addEventListener('dragend', () => d.classList.remove('dragging')); const m = el('button', { className: 'more x', ariaLabel: 'Altro: ' + it.name, title: 'Rinomina, sposta o elimina', onclick: () => menu(m, [['Rinomina', () => rename(t, it.s)], ['Sposta in una cartella', () => move(it.s.id)], ...(it.s.dir ? [['Togli dalla cartella', () => put(it.s.id, null)]] : []), ['Elimina', () => drop(t, it.s), true]]) }, ic('more')); t.append(m); } return t;
  }
  /** Nome scritto sul posto. end riceve il testo, o null se si annulla. */
  function write(old, value, label, end) { const i = el('input', { type: 'text', value, maxLength: 80, ariaLabel: label, placeholder: label }); let off = false; const go = ok => { if (off) return; off = true; const v = i.value.trim(); i.replaceWith(old); end(ok && v ? v : null); }; i.onblur = () => go(true); i.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); go(true); } else if (e.key === 'Escape') { e.preventDefault(); go(false); } }; old.replaceWith(i); i.focus(); i.select(); }
  const rename = (t, s) => write(t.querySelector('.nm'), s.name, 'Nome dello stencil', async v => { if (!v || v === s.name) return; await sheet.patch(s.id, { name: v }); paint(); changed(); });
  async function drop(t, s) { if (!await app.ask('Elimino questo stencil?', `"${s.name}" sparisce dai tuoi stencil. Dove l'hai già messo sulla pelle o in un progetto resta.`, 'Elimina', true)) return; await sheet.patch(s.id, null); await leave(t); side(); changed(); }
  function dropOn(b, id) { const ok = e => [...e.dataTransfer.types].includes('text/x-stencil'); b.addEventListener('dragover', e => { if (ok(e)) { e.preventDefault(); b.classList.add('over'); } }); b.addEventListener('dragleave', () => b.classList.remove('over')); b.addEventListener('drop', e => { if (!ok(e)) return; e.preventDefault(); b.classList.remove('over'); put(e.dataTransfer.getData('text/x-stencil'), id); }); }
  async function put(sid, id) { await sheet.patch(sid, { dir: id }); const n = dirs?.find(q => q.id === id)?.name; if (d.open) { side(); paint(); } changed(); say(n ? `Spostato in "${n}".` : 'Tolto dalla cartella.'); }
  const add = async name => { await dir(); const f = { id: DB.newId().replace('p', 'd'), name }; dirs = [...dirs, f].sort((a, b) => a.name.localeCompare(b.name, 'it')); await keepDirs(); return f; };
  const newDir = b => write(b, '', 'Nome della cartella', async v => { if (!v) return; const f = await add(v); view = 'dir:' + f.id; await side(); paint(true); changed(); });
  const renameDir = (b, v) => write(b, v.name, 'Nome della cartella', async n => { if (!n) return; dirs.find(q => 'dir:' + q.id === v.id).name = n; await keepDirs(); side(); changed(); });
  async function dropDir(v) { if (!await app.ask('Elimino la cartella?', `Sparisce solo la cartella "${v.name}": gli stencil che contiene restano in "Tutti".`, 'Elimina cartella', true)) return; const id = v.id.slice(4); dirs = dirs.filter(q => q.id !== id); await keepDirs(); for (const s of await sheet.saved()) if (s.dir === id) await sheet.patch(s.id, { dir: null }); if (view === v.id) view = 'all'; side(); paint(true); changed(); }
  /** Chiede in quale cartella mettere uno stencil salvato. */
  async function move(sid) {
    const s = (await sheet.saved()).find(q => q.id === sid), k = $('pick'); if (!s) return; await dir(); const row = (t, i, f) => el('button', { className: 'rowb', onclick: f }, ic(i), el('span', { textContent: t })); $('pick-t').textContent = 'In quale cartella?';
    $('pick-list').replaceChildren(...dirs.map(q => { const b = row(q.name, q.id === s.dir ? 'ok' : 'folder', () => { k.close(); put(sid, q.id); }); return b; }), row('Nuova cartella', 'plus', e => write(e.currentTarget, '', 'Nome della cartella', async v => { if (!v) return; const f = await add(v); k.close(); put(sid, f.id); }))); k.showModal();
  }
  let heard = () => {}; const changed = () => heard();
  return { views, items, full, move, thumb, icon: ic, onChange: f => { heard = f; }, async reload() { dirs = null; small.clear(); await dir(); },
    /** Apre la raccolta. go: cosa fa il clic (per chi ascolta la pagina), pick(it): riceve lo stencil scelto. */
    async open({ title = 'I miei stencil', go = 'Usa', pick, at = null }) { job = { go, pick }; if (at) view = at; $('shelf-t').textContent = title; q.value = ''; await side(); await paint(); if (!d.open) d.showModal(); d.focus(); } };
}

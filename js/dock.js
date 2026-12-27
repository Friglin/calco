// Pannelli dell'editor: a gruppi di schede nella colonna di destra, oppure staccati in finestre. Una scheda si trascina fuori, sopra un'altra scheda o fra due gruppi; la disposizione resta anche riaprendo.
import { calm, OUT } from './motion.js';

/* ---------- disposizione, senza interfaccia: provata in tests/dock.test.js ---------- */
export const HOME = [['color', 'sw'], ['prop', 'adj', 'sten'], ['lay', 'path', 'hist']];
/** { dock: gruppi dall'alto in basso, float: finestre { x, y, w, h } }; un gruppo: { tabs, at: scheda aperta, back: da dove e' stato staccato }. */
export const fresh = () => ({ dock: HOME.map(t => ({ tabs: [...t], at: t[0] })), float: [] });
const all = L => [...L.dock, ...L.float];
export const groupOf = (L, k) => all(L).find(g => g.tabs.includes(k));
/** Disposizione letta dal browser: ogni pannello c'e' una volta sola, quelli mancanti tornano a casa. */
export function tidy(s) {
  const know = HOME.flat(), seen = new Set(), ok = v => Number.isFinite(v), group = g => { const tabs = (Array.isArray(g?.tabs) ? g.tabs : []).filter(k => know.includes(k) && !seen.has(k) && seen.add(k)); return tabs.length ? { tabs, at: tabs.includes(g.at) ? g.at : tabs[0] } : null; };
  const L = { dock: (Array.isArray(s?.dock) ? s.dock : []).map(group).filter(Boolean), float: (Array.isArray(s?.float) ? s.float : []).map(g => { const n = group(g); return n && { ...n, x: ok(g.x) ? g.x : 200, y: ok(g.y) ? g.y : 140, w: ok(g.w) ? Math.min(700, Math.max(240, g.w)) : 312, ...(ok(g.h) ? { h: Math.max(150, g.h) } : {}), ...(ok(g.back?.i) ? { back: { i: g.back.i, n: ok(g.back.n) ? g.back.n : 0, by: know.includes(g.back.by) ? g.back.by : null } } : {}) }; }).filter(Boolean) };
  for (const t of HOME) for (const k of t) if (!seen.has(k)) { const g = t.map(q => q !== k && L.dock.find(g => g.tabs.includes(q))).find(Boolean); g ? g.tabs.push(k) : L.dock.push({ tabs: [k], at: k }); seen.add(k); } return L;
}
/** Stacca: tutto il gruppo, o solo la scheda k. Ritorna la finestra nuova, ancora senza posto. */
export function split(L, g, k = null) {
  const i = L.dock.indexOf(g), docked = i >= 0; if (!k || g.tabs.length < 2) { if (!docked) return g; L.dock.splice(i, 1); g.back = { i, n: 0, by: null }; L.float.push(g); return g; }
  const n = g.tabs.indexOf(k); g.tabs.splice(n, 1); if (g.at === k) g.at = g.tabs[Math.min(n, g.tabs.length - 1)]; const w = { tabs: [k], at: k, back: docked ? { i, n, by: g.tabs[0] } : g.back || { i: L.dock.length, n: 0, by: null } }; L.float.push(w); return w;
}
/** Mette la finestra w fra i gruppi della colonna (to.dock: posto) o fra le schede di un altro gruppo (to.g, to.i). */
export function join(L, w, to) {
  const i = L.float.indexOf(w); if (i < 0 || to.g === w) return; L.float.splice(i, 1); if (to.g) { to.g.tabs.splice(to.i, 0, ...w.tabs); to.g.at = w.at; } else L.dock.splice(Math.min(to.dock, L.dock.length), 0, { tabs: w.tabs, at: w.at });
}
/** Torna da dove era partita: fra le sue compagne se sono ancora nella colonna, altrimenti alla stessa altezza. */
export function home(L, w) { const b = w.back || { i: L.dock.length }, g = b.by && L.dock.find(g => g.tabs.includes(b.by)); join(L, w, g ? { g, i: Math.min(b.n, g.tabs.length) } : { dock: b.i }); }

/* ---------- interfaccia ---------- */
const KEY = 'pt-pannelli', el = (t, o = {}, ...c) => { const e = Object.assign(document.createElement(t), o); e.append(...c); return e; };
const kind = g => g.tabs.some(k => /lay|path|hist/.test(k)) ? 's-lay' : g.tabs.some(k => /prop|adj|sten/.test(k)) ? 's-prop' : 's-color';
/** side: la colonna; pane: { chiave: contenuto }; names: { chiave: nome }; changed(): un pannello e' diventato visibile. */
export function initDock({ root, side, pane, names, icon, changed }) {
  let L, S = new Map(), d = null, top = 1; try { L = tidy(JSON.parse(localStorage.getItem(KEY)) || fresh()); } catch { L = fresh(); }
  const win = el('div', { id: 'ed-float' }), mark = el('div', { id: 'ed-mark', hidden: true }); root.append(win, mark); const phone = fresh(), slim = () => root.classList.contains('slim'), now = () => slim() ? phone : L, clamp = (v, a, b) => Math.max(a, Math.min(Math.max(a, b), v));
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(L)); } catch { /* facoltativo */ } };
  const place = g => { const s = S.get(g), W = root.clientWidth, H = root.clientHeight; if (!s || !W) return; s.style.width = g.w + 'px'; s.style.height = g.h ? Math.min(g.h, H - 24) + 'px' : ''; s.style.left = clamp(g.x, 8, W - g.w - 8) + 'px'; s.style.top = clamp(g.y, 8, H - (d?.g === g ? 48 : Math.min(s.offsetHeight, H - 24) + 8)) + 'px'; };
  function show(g) { const s = S.get(g); for (const k of g.tabs) { pane[k].hidden = k !== g.at; const b = s.querySelector(`[data-k=${k}]`); b.setAttribute('aria-selected', k === g.at); b.tabIndex = k === g.at ? 0 : -1; } const p = s.querySelector('.dk'), out = L.float.includes(g), t = out ? 'Riattacca nella colonna' : `Stacca ${names[g.at]} in una finestra`; p.title = p.ariaLabel = t; s.querySelector(`[data-k=${g.at}]`).scrollIntoView?.({ block: 'nearest', inline: 'nearest' }); }
  function section(g, out) {
    const tabs = el('div', { className: 'tabs' }, ...g.tabs.map(k => { const b = el('button', { type: 'button', textContent: names[k], onclick: () => tab(k), ondblclick: () => toggle(g, k) }); b.dataset.k = k; b.setAttribute('role', 'tab'); b.setAttribute('aria-controls', 'pn-' + k); return b; })), pin = el('button', { type: 'button', className: 'dk', onclick: () => toggle(g, g.at) }, icon(out ? 'inn' : 'out')), head = el('div', { className: 'thead' }, tabs, pin), s = el('section', { className: kind(g) }, head, ...g.tabs.map(k => pane[k])); tabs.setAttribute('role', 'tablist');
    tabs.onkeydown = e => { const n = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!n) return; e.preventDefault(); e.stopPropagation(); const k = g.tabs[(g.tabs.indexOf(g.at) + n + g.tabs.length) % g.tabs.length]; tab(k); s.querySelector(`[data-k=${k}]`).focus(); }; head.onpointerdown = e => { if (slim() || e.button || d || e.target.closest('.dk')) return; d = { id: e.pointerId, g, k: e.target.closest('[data-k]')?.dataset.k || null, X: e.clientX, Y: e.clientY }; };
    if (out) { const r = el('i', { className: 'size', title: 'Trascina per ridimensionare' }); r.onpointerdown = e => { if (e.button) return; e.preventDefault(); r.setPointerCapture(e.pointerId); const a = s.getBoundingClientRect(), X = e.clientX, Y = e.clientY; g.x = a.left; g.y = a.top; r.onpointermove = v => { g.w = clamp(a.width + v.clientX - X, 240, Math.min(700, root.clientWidth - g.x - 8)); g.h = clamp(a.height + v.clientY - Y, 150, root.clientHeight - g.y - 8); place(g); }; r.onpointerup = r.onpointercancel = () => { r.onpointermove = null; keep(); }; }; s.append(r); s.style.zIndex = g.z ||= ++top; s.addEventListener('pointerdown', () => { s.style.zIndex = g.z = ++top; }, true); s.setAttribute('role', 'group'); s.setAttribute('aria-label', names[g.at]); } return s;
  }
  /** Ridisegna i gruppi; chi cambia posto ci scivola, chi scorreva resta dov'era. */
  function render() {
    const was = new Map([...S].flatMap(([g, s]) => g.tabs.map(k => [k, s.getBoundingClientRect()]))), roll = [...root.querySelectorAll('.pn,#st-list')].map(e => [e, e.scrollTop]), A = now(), focus = document.activeElement?.dataset?.k; S = new Map(all(A).map(g => [g, section(g, A.float.includes(g))]));
    side.replaceChildren(...A.dock.map(g => S.get(g))); win.replaceChildren(...A.float.map(g => S.get(g))); side.classList.toggle('many', A.dock.length > 4); if (!d) root.classList.toggle('nodock', !A.dock.length); all(A).forEach(show); A.float.forEach(place); for (const [e, y] of roll) e.scrollTop = y; if (focus) root.querySelector(`[data-k=${focus}]`)?.focus({ preventScroll: true }); changed();
    if (!calm.matches && was.size) for (const [g, s] of S) { if (d?.g === g) continue; const a = was.get(g.at), b = s.getBoundingClientRect(); if (a?.width && b.width && Math.hypot(a.left - b.left, a.top - b.top) > 2) s.animate([{ transform: `translate(${a.left - b.left}px,${a.top - b.top}px)` }, { transform: 'none' }], { duration: 260, easing: OUT }); }
  }
  function tab(k) { const g = groupOf(now(), k); if (g.at !== k) { g.at = k; show(g); if (!slim()) keep(); } if (g.z) S.get(g).style.zIndex = g.z = ++top; changed(); }
  /** Il pulsante in alto a destra e il doppio clic: stacca la scheda, o rimette la finestra al suo posto. */
  function toggle(g, k) { if (slim() || d) return; if (L.float.includes(g)) home(L, g); else { const r = S.get(g).getBoundingClientRect(), w = split(L, g, k); w.w = Math.max(280, r.width); size(w, r); w.x = r.left - w.w - 20; w.y = r.top; while (L.float.some(q => q !== w && Math.abs(q.x - w.x) < 16 && Math.abs(q.y - w.y) < 16)) { w.x -= 28; w.y += 28; } } render(); keep(); }
  /** Alte quanto il contenuto, tranne quelle con un elenco che cresce. */ const size = (w, r) => { if (w.tabs.some(k => /prop|lay|hist/.test(k))) w.h = clamp(r.height, 270, 440); };
  /** Dove finirebbe lasciandola qui: fra le schede di un gruppo, nella colonna, o niente. */
  function spot(x, y) {
    const inside = (r, m = 0) => x >= r.left - m && x <= r.right + m && y >= r.top - m && y <= r.bottom + m; for (const g of [...L.float].sort((a, b) => b.z - a.z).concat(L.dock)) { if (g === d.g) continue; const s = S.get(g), h = s.querySelector('.thead').getBoundingClientRect(); if (inside(h, 4)) { const t = [...s.querySelectorAll('[data-k]')].map(b => b.getBoundingClientRect()), i = t.filter(r => r.left + r.width / 2 < x).length, X = i < t.length ? t[i].left - 2 : t.at(-1).right + 2; return { to: { g, i }, box: s.getBoundingClientRect(), bar: { left: X, top: h.top + 8, width: 3, height: h.height - 10 } }; } if (L.float.includes(g) && inside(s.getBoundingClientRect())) return null; }
    const c = side.getBoundingClientRect(), W = root.clientWidth; if (x < (c.width > 40 ? c.left - 10 : W - 70)) return null; const l = L.dock.map(g => S.get(g).getBoundingClientRect()); if (!l.length) return { to: { dock: 0 }, bar: c.width > 40 ? c : { left: W - 12, top: 80, width: 4, height: root.clientHeight - 100 }, wide: c.width > 40 }; const i = l.filter(r => r.top + r.height / 2 < y).length, Y = i < l.length ? l[i].top - 8 : Math.min(l.at(-1).bottom + 4, root.clientHeight - 6); return { to: { dock: i }, bar: { left: c.left, top: Y, width: c.width, height: 4 } };
  }
  const hint = z => { mark.hidden = !z; for (const s of S.values()) s.classList.toggle('into', !!z?.to.g && S.get(z.to.g) === s); S.get(d?.g)?.classList.toggle('over', !!z); if (z) { mark.classList.toggle('wide', !!z.wide); for (const k of ['left', 'top', 'width', 'height']) mark.style[k] = z.bar[k] + 'px'; } };
  addEventListener('pointermove', e => {
    if (e.pointerId !== d?.id) return; if (!d.on) { if (Math.hypot(e.clientX - d.X, e.clientY - d.Y) < 6) return; const r = S.get(d.g).getBoundingClientRect(), one = d.k && d.g.tabs.length > 1, w0 = d.g.w; d.on = true; d.was = JSON.stringify(L); const g = split(L, d.g, one ? d.k : null); if (g !== d.g || !w0) { g.w = Math.max(280, w0 || r.width); if (!g.h) size(g, r); } d.g = g; d.dx = one ? 44 : clamp(d.X - r.left, 0, g.w - 20); d.dy = clamp(d.Y - r.top, 0, 44); g.z = ++top; g.x = e.clientX - d.dx; g.y = e.clientY - d.dy; root.classList.add('moving'); render(); S.get(g).classList.add('carry'); }
    d.g.x = e.clientX - d.dx; d.g.y = e.clientY - d.dy; place(d.g); d.z = e.ctrlKey || e.metaKey ? null : spot(e.clientX, e.clientY); hint(d.z);
  });
  const end = ok => { if (!d) return; const { on, g, z, was } = d; if (!on) { d = null; return; } hint(null); root.classList.remove('moving'); if (!ok) L = tidy(JSON.parse(was)); else if (z) join(L, g, z.to); else { const r = S.get(g).getBoundingClientRect(); g.x = r.left; g.y = r.top; } d = null; render(); keep(); };
  addEventListener('pointerup', e => { if (e.pointerId === d?.id) end(true); }); addEventListener('pointercancel', e => { if (e.pointerId === d?.id) end(false); }); addEventListener('keydown', e => { if (e.key === 'Escape' && d?.on) { e.preventDefault(); e.stopPropagation(); end(false); } }, true); new ResizeObserver(() => { if (!slim()) L.float.forEach(place); }).observe(root);
  return { tab, render, shown: k => groupOf(now(), k).at === k, together: (a, b) => groupOf(now(), a) === groupOf(now(), b), reset() { L = fresh(); render(); keep(); }, get moved() { return JSON.stringify(L.dock.map(g => g.tabs)) !== JSON.stringify(HOME) || L.float.length > 0; }, get layout() { return L; } };
}

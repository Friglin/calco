// Menu a tendina: il <select> vero resta al suo posto (valore, onchange, etichetta), qui si disegna la lista che si apre al posto di quella del browser. Vale per ogni select della pagina, anche creato dopo.
// La lista e' un popover: sta sopra a tutto, anche alle finestre <dialog>. Dove i popover non ci sono resta il menu del browser.
/** Dove mettere la lista: sotto il pulsante se ci sta, altrimenti dal lato con piu' spazio. r = riquadro del pulsante, w e h = misura naturale della lista. */
export function place(r, w, h, W, H, gap = 6, edge = 8) {
  const below = H - r.bottom - gap - edge, above = r.top - gap - edge, up = h > below && above > below, max = Math.max(96, Math.min(up ? above : below, 460)), tall = Math.min(h, max);
  return { up, max, left: Math.max(edge, Math.min(r.left, W - w - edge)), top: Math.max(edge, Math.min(up ? r.top - gap - tall : r.bottom + gap, H - tall - edge)) };
}
/** Prossima voce che si puo' scegliere da i in direzione d; agli estremi si ferma. off = elenco di vero o falso. */
export function step(off, i, d) { for (let k = i + d; k >= 0 && k < off.length; k += d) if (!off[k]) return k; return i; }
const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
/** Voce che comincia con quello che si scrive; la stessa lettera ripetuta passa alla successiva. */
export function seek(names, off, i, text) {
  const t = plain(text), one = [...t].every(c => c === t[0]), q = one ? t[0] : t, n = names.length; if (!t) return -1;
  for (let k = one ? 1 : 0; k <= n; k++) { const j = (i + k + n) % n; if (!off[j] && plain(names[j]).startsWith(q)) return j; } return -1;
}

const page = typeof document !== 'undefined' && 'showPopover' in HTMLElement.prototype, CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path pathLength="1" d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
let now = null, eat = false, tap = null, touch = false, seq = 0;

function close(back) {
  if (!now) return; const { s, box } = now; now = null; s.removeAttribute('aria-expanded'); const had = box.contains(document.activeElement);
  if (box.isConnected) box.hidePopover(); setTimeout(() => box.remove(), 400);
  if (had && back && !touch && s.isConnected) s.focus({ preventScroll: true }); // al tocco no: su iPhone il fuoco aprirebbe la lista del telefono
}
function mark(i, show = true) {
  const { list, rows, hl } = now, r = rows[i]; now.i = i; rows.forEach((e, k) => e.classList.toggle('on', k === i)); hl.classList.toggle('see', !!r); if (!r) return list.removeAttribute('aria-activedescendant');
  hl.style.height = r.offsetHeight + 'px'; hl.style.transform = `translateY(${r.offsetTop}px)`; list.setAttribute('aria-activedescendant', r.id);
  if (show) { const t = r.offsetTop, b = t + r.offsetHeight; if (t < list.scrollTop + 6) list.scrollTop = t - 6; else if (b > list.scrollTop + list.clientHeight - 6) list.scrollTop = b - list.clientHeight + 6; }
}
function pick(i) {
  const me = now, { s, rows, opts } = me, o = opts[i]; if (!o || o.disabled || me.done) return; if (!s.isConnected) return close(); /* la pagina l'ha rifatto nel frattempo */ me.done = true;
  rows.forEach((e, k) => e.setAttribute('aria-selected', k === i)); const moved = !o.selected;
  // la spunta si vede arrivare sulla voce nuova, poi la lista si chiude
  if (moved && document.documentElement.dataset.motion !== 'off') setTimeout(() => { if (now === me) close(); }, 130);
  if (!touch) s.focus({ preventScroll: true }); if (!moved || document.documentElement.dataset.motion === 'off') close();
  if (moved) { o.selected = true; for (const t of ['input', 'change']) s.dispatchEvent(new Event(t, { bubbles: true })); }
}
function open(s) {
  close(); if (s.disabled) return; const id = 'tendina-' + ++seq, box = document.createElement('div'), list = document.createElement('div'), hl = document.createElement('i'), opts = [...s.options].filter(o => !o.hidden);
  box.className = 'drop' + (s.closest('#st-ed') ? ' ed' : ''); box.popover = 'manual'; list.className = 'in'; list.tabIndex = -1; list.setAttribute('role', 'listbox'); hl.className = 'hl'; hl.setAttribute('role', 'presentation');
  list.setAttribute('aria-label', s.getAttribute('aria-label') || [...(s.labels?.[0]?.childNodes || [])].filter(n => n !== s && !n.contains(s)).map(n => n.textContent).join(' ').trim() || 'Scelte');
  const rows = opts.map((o, i) => { const r = document.createElement('div'), t = document.createElement('span'); r.className = 'o' + (o.dataset.bad !== undefined ? ' bad' : ''); r.id = `${id}-${i}`; r.setAttribute('role', 'option'); r.setAttribute('aria-selected', o.selected); if (o.disabled) r.setAttribute('aria-disabled', 'true'); t.textContent = o.textContent; r.append(t); r.insertAdjacentHTML('beforeend', CHECK); return r; });
  list.append(hl, ...rows); box.append(list); (s.closest('dialog[open]') || document.body).append(box); // fuori dalla finestra aperta non si potrebbe toccare
  const r = s.getBoundingClientRect(); box.style.minWidth = Math.min(r.width, innerWidth - 16) + 'px'; box.showPopover();
  const p = place(r, box.offsetWidth, box.offsetHeight, innerWidth, innerHeight); box.classList.toggle('up', p.up); Object.assign(box.style, { left: p.left + 'px', top: p.top + 'px', maxHeight: p.max + 'px' });
  now = { s, box, list, rows, opts, hl, i: -1, done: false, at: performance.now(), W: innerWidth, text: '', key: 0 }; s.setAttribute('aria-expanded', 'true');
  const cur = opts.findIndex(o => o.selected); if (cur >= 0) list.scrollTop = rows[cur].offsetTop - (list.clientHeight - rows[cur].offsetHeight) / 2; mark(cur);
  // le voci entrano una dopo l'altra, partendo dalla piu' vicina al pulsante fra quelle che si vedono
  const seen = rows.filter(e => e.offsetTop + e.offsetHeight > list.scrollTop && e.offsetTop < list.scrollTop + list.clientHeight); if (p.up) seen.reverse(); seen.forEach((e, k) => e.style.setProperty('--n', Math.min(k, 9)));
  list.focus({ preventScroll: true });
}
function keys(e) {
  if (e.isComposing) return;
  if (!now) { const s = e.target; if (s?.tagName === 'SELECT' && ours(s) && !e.ctrlKey && !e.metaKey && ['Enter', ' ', 'ArrowDown', 'ArrowUp', 'F4'].includes(e.key)) { stop(e); touch = false; open(s); } return; }
  if (/^(Shift|Control|Alt|Meta)$/.test(e.key)) return; if (e.key === 'Tab') return close(true);
  const { opts, i, rows, list } = now, off = opts.map(o => o.disabled), n = opts.length, jump = Math.max(1, Math.floor(list.clientHeight / (rows[0]?.offsetHeight || 40)) - 1), far = d => { let k = i; for (let j = 0; j < jump; j++) k = step(off, k, d); return k; };
  stop(e); if (now.done) return;
  if (e.key === 'Escape' || e.key === 'F4') close(true); else if (e.key === 'ArrowDown') e.altKey ? close(true) : mark(step(off, i, 1)); else if (e.key === 'ArrowUp') e.altKey ? close(true) : mark(step(off, i < 0 ? n : i, -1));
  else if (e.key === 'Home') mark(step(off, -1, 1)); else if (e.key === 'End') mark(step(off, n, -1)); else if (e.key === 'PageDown') mark(far(1)); else if (e.key === 'PageUp') mark(far(-1));
  else if (e.key === 'Enter' || (e.key === ' ' && !(now.text && performance.now() - now.key < 700))) { if (!e.repeat) i < 0 ? close(true) : pick(i); }
  else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) { const t = performance.now(); now.text = (t - now.key < 700 ? now.text : '') + e.key; now.key = t; const k = seek(opts.map(o => o.textContent), off, i, now.text); if (k >= 0) mark(k); }
}
const ours = s => !s.multiple && s.size < 2, stop = e => { if (e.cancelable) e.preventDefault(); e.stopImmediatePropagation(); }, sel = e => { const s = e.target?.closest?.('select'); return s && ours(s) ? s : null; }, inside = e => !!now && now.box.contains(e.target), row = e => now.rows.indexOf(e.target.closest?.('.o'));

if (page) {
  document.documentElement.classList.add('tendine'); const on = (t, f, o = {}) => addEventListener(t, f, { capture: true, ...o });
  on('keydown', keys);
  on('pointerdown', e => {
    touch = e.pointerType === 'touch'; eat = false; tap = null; const s = sel(e);
    if (inside(e)) return e.stopImmediatePropagation(); // per il resto della pagina non e' un tocco fuori dai suoi menu
    if (now && (!s || s === now.s)) { close(true); eat = true; return stop(e); }
    if (now) close(); if (s && touch) tap = { s, x: e.clientX, y: e.clientY };
  });
  on('pointermove', e => { if (tap && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 10) tap = null; if (inside(e) && !now.done && e.pointerType !== 'touch') { const i = row(e); if (i >= 0 && i !== now.i && !now.opts[i].disabled) mark(i, false); } });
  on('pointercancel', () => { tap = null; });
  on('mousedown', e => { if (eat) return stop(e); if (inside(e)) return stop(e); const s = sel(e); if (s && !e.button && !touch) { e.preventDefault(); open(s); } });
  on('mouseup', e => { if (inside(e) && !e.button && performance.now() - now.at > 280 && !touch) { const i = row(e); if (i >= 0) { eat = true; pick(i); } } }); // si puo' anche tenere premuto e lasciare sulla voce
  on('touchend', e => { if (eat) return stop(e); if (tap) { const { s } = tap; tap = null; if (e.cancelable) { e.preventDefault(); open(s); } } }, { passive: false });
  on('click', e => {
    if (eat) { eat = false; return stop(e); } if (inside(e)) { const i = row(e); stop(e); if (i >= 0) pick(i); return; }
    const l = e.target.closest?.('label'), c = l?.control; if (touch && c?.tagName === 'SELECT' && ours(c)) { e.preventDefault(); open(c); }
  });
  on('scroll', e => { if (now && !inside(e) && e.target !== now.box && performance.now() - now.at > 120) close(); }, { passive: true });
  addEventListener('resize', () => { if (now) close(); }); addEventListener('blur', e => { if (e.target === window) close(); });
}

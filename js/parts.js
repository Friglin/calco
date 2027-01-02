// Barra delle parti del corpo: una casella per parte; quelle doppie aprono una nuvoletta con destra e sinistra, passandoci sopra col mouse, toccandole o da tastiera.
/** Dove fermarsi premendo una freccia: la prima casella tagliata dal bordo diventa la prima (o l'ultima) intera. T: [inizio, fine] di ogni casella; at, w: pezzo in vista; edge: sfumatura dei bordi. */
export function stopAt(T, at, w, dir, max, edge = 30) {
  if (dir > 0) { const t = T.find(([, b]) => b > at + w - edge); return Math.max(0, Math.min(max, t ? Math.max(t[0] - edge, at + 40) : max)); }
  const t = [...T].reverse().find(([a]) => a < at + edge); return Math.max(0, Math.min(max, t ? Math.min(t[1] - w + edge, at - 40) : 0));
}
const ease = t => 1 - (1 - t) ** 4;
export function initParts({ box, area, left, right, still }) {
  const pill = document.createElement('i'), pop = document.createElement('div'), $$ = () => [...area.querySelectorAll('.ag')]; pill.className = 'pill-on'; pill.setAttribute('aria-hidden', true); pop.className = 'sides'; pop.setAttribute('role', 'group'); pop.hidden = true; box.append(pop);
  let open = null, timer = 0, raf = 0, need = 0, groups = [], was = null;
  /* ---------- scorrimento ---------- */
  function glide(to) { cancelAnimationFrame(raf); const from = area.scrollLeft, d = to - from; if (Math.abs(d) < 2) return; if (still()) { area.scrollLeft = to; return; } const ms = Math.min(620, 320 + Math.abs(d) * .7), t0 = performance.now(); const step = n => { const t = Math.min(1, (n - t0) / ms); area.scrollLeft = from + d * ease(t); if (t < 1) raf = requestAnimationFrame(step); }; raf = requestAnimationFrame(step); }
  const go = k => { close(); const a = area.scrollLeft; glide(stopAt($$().map(t => [t.offsetLeft, t.offsetLeft + t.offsetWidth]), a, area.clientWidth, k, area.scrollWidth - area.clientWidth)); };
  const center = (t, now) => { const to = Math.max(0, Math.min(area.scrollWidth - area.clientWidth, t.offsetLeft - (area.clientWidth - t.offsetWidth) / 2)); now ? area.scrollLeft = to : glide(to); };
  /** Le frecce ci sono solo se le parti non entrano tutte; verso i bordi le caselle rimpiccioliscono e sfumano. */
  function ends() {
    const over = area.scrollWidth - area.clientWidth > 4; if (left.hidden === over) { left.hidden = right.hidden = !over; const t = area.querySelector('.ag.on'); if (over && t) center(t, true); } const a = area.scrollLeft, w = area.clientWidth, at = a < 3, end = a + w > area.scrollWidth - 3; left.disabled = at; right.disabled = end; area.style.setProperty('--sx', over && !at ? '34px' : '0px'); area.style.setProperty('--dx', over && !end ? '34px' : '0px');
    for (const t of $$()) { const c = t.offsetLeft + t.offsetWidth / 2 - a, out = over ? Math.max(at ? 0 : 34 - c, end ? 0 : c - w + 34, 0) : 0; t.style.setProperty('--z', (1 - Math.min(.3, out / 120)).toFixed(3)); }
  }
  left.onclick = () => go(-1); right.onclick = () => go(1); area.addEventListener('scroll', () => { ends(); if (open) put(); }, { passive: true }); for (const n of ['pointerdown', 'wheel']) area.addEventListener(n, () => cancelAnimationFrame(raf), { passive: true });
  area.addEventListener('wheel', e => { if (!e.deltaX && area.scrollWidth > area.clientWidth) { e.preventDefault(); close(); area.scrollLeft += e.deltaY; } }, { passive: false });
  /* ---------- destra e sinistra ---------- */
  function put() { const b = box.getBoundingClientRect(), t = open.getBoundingClientRect(), a = area.getBoundingClientRect(), c = Math.max(a.left + 20, Math.min(a.right - 20, t.left + t.width / 2)), w = pop.offsetWidth, x = Math.max(8, Math.min(innerWidth - w - 8, c - w / 2)); pop.style.left = x - b.left - box.clientLeft + 'px'; pop.style.setProperty('--tip', c - x + 'px'); }
  function show(t, focus) {
    clearTimeout(timer); if (open === t) { if (focus) pop.querySelector('button')?.focus(); return; } const g = groups[$$().indexOf(t)], first = !open; if (!g?.two) return; open?.setAttribute('aria-expanded', false); open = t; t.setAttribute('aria-expanded', true); pop.setAttribute('aria-label', g.name);
    pop.replaceChildren(...g.two.map((o, i) => { const b = document.createElement('button'); b.innerHTML = o.fig; b.append(Object.assign(document.createElement('span'), { textContent: o.text })); b.title = o.tip; b.setAttribute('aria-label', o.tip); b.setAttribute('aria-pressed', !!o.on); b.style.setProperty('--i', i); b.onclick = () => { close(); o.f(); }; return b; }));
    pop.classList.toggle('first', first); pop.hidden = false; put(); if (focus) pop.querySelector('button')?.focus();
  }
  function close(back) { clearTimeout(timer); if (!open) return; open.setAttribute('aria-expanded', false); if (back) open.focus(); open = null; pop.hidden = true; }
  const later = ms => { clearTimeout(timer); timer = setTimeout(close, ms); };
  area.addEventListener('pointerover', e => { if (e.pointerType !== 'mouse') return; const t = e.target.closest('.ag'); if (!t) return; if (t.classList.contains('two')) { clearTimeout(timer); timer = setTimeout(() => { if (t.isConnected) show(t); }, open ? 60 : 90); } else later(120); });
  area.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') later(220); }); pop.addEventListener('pointerenter', () => clearTimeout(timer)); pop.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') later(220); });
  addEventListener('pointerdown', e => { if (open && !pop.contains(e.target) && !e.target.closest?.('.ag.two')) close(); }, true);
  box.addEventListener('keydown', e => { if (!open) return; const B = [...pop.querySelectorAll('button')], i = B.indexOf(document.activeElement); if (e.key === 'Escape') close(true); else if (i >= 0 && /^Arrow(Left|Right)$/.test(e.key)) B[(i + 1) % B.length].focus(); else return; e.preventDefault(); e.stopPropagation(); });
  box.addEventListener('focusout', e => { if (open && e.relatedTarget && !box.contains(e.relatedTarget)) close(); });
  /* ---------- caselle ---------- */
  /** G: [{ name, fig, tip, on, f }] oppure, per le parti doppie, { name, fig, on, two: [{ text, fig, tip, on, f }] }. */
  function fill(G) {
    close(); groups = G; const from = was && pill.isConnected ? [pill.offsetLeft, pill.offsetWidth] : null, keep = area.scrollLeft;
    area.replaceChildren(pill, ...G.map(g => { const b = document.createElement('button'), s = document.createElement('span'); b.className = 'ag' + (g.two ? ' two' : '') + (g.on ? ' on' : ''); b.innerHTML = g.fig; s.textContent = g.name; b.append(s); if (g.two) { b.setAttribute('aria-haspopup', 'true'); b.setAttribute('aria-expanded', false); b.setAttribute('aria-label', g.name + ': destra o sinistra'); } else { b.title = g.tip; b.setAttribute('aria-label', g.tip); } b.setAttribute('aria-pressed', !!g.on); b.onclick = e => { if (!g.two) return g.f(); if (open === b && e.pointerType === 'touch') return close(); show(b, !e.detail); }; return b; }));
    area.scrollLeft = keep; need = 0; const t = area.querySelector('.ag.on'); pill.hidden = !t; was = t; if (!t) return; if (from) { pill.style.transition = 'none'; pill.style.left = from[0] + 'px'; pill.style.width = from[1] + 'px'; pill.offsetWidth; } pill.style.transition = from && !still() ? '' : 'none'; pill.style.left = t.offsetLeft + 'px'; pill.style.width = t.offsetWidth + 'px'; if (area.scrollWidth > area.clientWidth + 4) requestAnimationFrame(() => t.isConnected && center(t));
  }
  /** Quanto serve alla barra per stare intera, fino a max pixel: oltre si scorre, per non coprire la foto. */
  const wide = max => { need ||= $$().reduce((n, t) => n + t.offsetWidth + 4, -4); return Math.min(max, need + 84); };
  const settle = () => { const t = area.querySelector('.ag.on'); if (t && pill.offsetWidth !== t.offsetWidth) { pill.style.transition = 'none'; pill.style.left = t.offsetLeft + 'px'; pill.style.width = t.offsetWidth + 'px'; } };
  return { fill, ends: () => { settle(); ends(); }, wide, close };
}

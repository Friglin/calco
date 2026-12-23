// Barra dei menu in stile programma da scrivania. menus = [[nome, () => voci]]; voce = null (riga) oppure { t, k, f, on, off }.
export const MAC = /Mac|iP(hone|ad)/.test(navigator.platform || ''); const key = k => (k || '').replace('Ctrl+', MAC ? '⌘' : 'Ctrl+').replace('Alt+', MAC ? '⌥' : 'Alt+').replace('Maiusc+', MAC ? '⇧' : 'Maiusc+');
export function initMenu(bar, menus) {
  const pop = document.createElement('div'); pop.className = 'menu'; pop.setAttribute('role', 'menu'); pop.hidden = true; document.body.append(pop); let cur = -1;
  const tabs = menus.map(([n], i) => { const b = document.createElement('button'); b.textContent = n; b.id = 'menu-' + i; b.setAttribute('role', 'menuitem'); b.setAttribute('aria-haspopup', 'menu'); b.setAttribute('aria-expanded', 'false'); b.tabIndex = i ? -1 : 0; bar.append(b); return b; });
  const close = back => { if (cur < 0) return; tabs[cur].setAttribute('aria-expanded', 'false'); if (back) tabs[cur].focus(); cur = -1; pop.hidden = true; };
  const open = (i, first) => {
    close(); cur = i; const b = tabs[i]; b.setAttribute('aria-expanded', 'true'); pop.setAttribute('aria-label', menus[i][0]);
    pop.replaceChildren(...menus[i][1]().map(m => { if (!m) return document.createElement('hr'); const e = document.createElement('button'), t = document.createElement('span'), k = document.createElement('kbd'); e.setAttribute('role', m.on === undefined ? 'menuitem' : 'menuitemcheckbox'); if (m.on !== undefined) e.setAttribute('aria-checked', !!m.on); e.disabled = !!m.off; e.tabIndex = -1; t.textContent = m.t; k.textContent = key(m.k); e.append(t, k); e.onclick = () => { close(); m.f(); }; return e; }));
    pop.hidden = false; const r = b.getBoundingClientRect(); pop.style.top = r.bottom + 2 + 'px'; pop.style.left = Math.max(6, Math.min(r.left, innerWidth - pop.offsetWidth - 6)) + 'px'; if (first) pop.querySelector('button:enabled')?.focus();
  };
  const go = d => { const i = ((cur < 0 ? tabs.indexOf(document.activeElement) : cur) + d + tabs.length) % tabs.length; cur < 0 ? tabs[i].focus() : open(i, true); };
  tabs.forEach((b, i) => { b.onclick = e => { cur === i ? close() : open(i, !e.detail); }; b.onpointerenter = e => { if (cur >= 0 && cur !== i && e.pointerType === 'mouse') open(i); }; });
  bar.addEventListener('keydown', e => { if (e.key === 'ArrowRight') go(1); else if (e.key === 'ArrowLeft') go(-1); else if (e.key === 'ArrowDown') open(Math.max(0, tabs.indexOf(document.activeElement)), true); else if (e.key === 'Escape') close(true); else return; e.preventDefault(); });
  pop.addEventListener('keydown', e => { const l = [...pop.querySelectorAll('button:enabled')], i = l.indexOf(document.activeElement); if (e.key === 'ArrowDown') l[(i + 1) % l.length]?.focus(); else if (e.key === 'ArrowUp') l[(i - 1 + l.length) % l.length]?.focus(); else if (e.key === 'ArrowRight') go(1); else if (e.key === 'ArrowLeft') go(-1); else if (e.key === 'Escape') close(true); else if (e.key === 'Tab') return close(); else return; e.preventDefault(); e.stopPropagation(); });
  addEventListener('pointerdown', e => { if (cur >= 0 && !pop.contains(e.target) && !bar.contains(e.target)) close(); }, true); addEventListener('blur', () => close()); addEventListener('resize', () => close());
}

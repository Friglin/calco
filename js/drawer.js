// Finestra laterale che segue il dito, come nelle app per telefono: si scorre verso destra per aprirla, verso sinistra per chiuderla.
/** Di che gesto si tratta: 'x' di lato, 'y' in verticale (la pagina scorre), '' non si capisce ancora. */
export const lean = (dx, dy) => Math.hypot(dx, dy) < 9 ? '' : Math.abs(dx) > Math.abs(dy) * 1.2 ? 'x' : 'y';
/** Lasciando il dito resta aperta? f: quanto e' fuori, da 0 a 1; v: velocita' in pixel al millisecondo, verso destra positiva; was: com'era prima. Basta un terzo della corsa per cambiare. */
export const settle = (f, v, was) => Math.abs(v) > .3 ? v > 0 : f > (was ? .67 : .33);
/** Quanto e' fuori dopo uno spostamento di dx pixel, partendo da aperta o chiusa. */
export const reach = (open, dx, width) => Math.min(1, Math.max(0, (open ? 1 : 0) + dx / Math.max(1, width)));
/** Dentro una striscia che scorre di lato il dito muove quella, non la finestra. */
const strip = (e, host) => { for (; e && e !== host; e = e.parentElement) if (e.scrollWidth > e.clientWidth + 2 && /auto|scroll/.test(getComputedStyle(e).overflowX)) return true; return false; };
/** host: dove si scorre; panel: la finestra; can(): il gesto vale adesso; is(): e' aperta; set(v): aprila o chiudila. Mentre si trascina host ha la classe "drag" e --f da 0 a 1. */
export function swipe(host, panel, { can, is, set, lift }) {
  let g = null; const end = v => { const o = g; g = null; if (!o?.on) return; host.classList.remove('drag'); host.style.removeProperty('--f'); set(v ?? settle(o.f, o.v, o.was)); };
  host.addEventListener('touchstart', e => {
    if (g) return end(g.was); if (e.touches.length !== 1 || !can()) return; const t = e.touches[0], q = e.target;
    if (q.matches?.('input[type=range]') || (/^(INPUT|TEXTAREA)$/.test(q.tagName) && q === document.activeElement) || (!is() && strip(q, host)) || !getSelection().isCollapsed) return;
    g = { x: t.clientX, y: t.clientY, px: t.clientX, t: e.timeStamp, v: 0, f: +is(), was: is(), on: false };
  }, { passive: true });
  host.addEventListener('touchmove', e => {
    if (!g) return; const t = e.touches[0];
    if (!g.on) { const l = lean(t.clientX - g.x, t.clientY - g.y); if (!l) return; if (l === 'y' || !e.cancelable || (t.clientX > g.x) === g.was) return void (g = null); g.on = true; g.x = g.px = t.clientX; g.w = panel.offsetWidth; lift(); host.classList.add('drag'); }
    if (e.cancelable) e.preventDefault(); const dt = e.timeStamp - g.t; if (dt > 0) { g.v = g.v * .4 + (t.clientX - g.px) / dt * .6; g.px = t.clientX; g.t = e.timeStamp; } g.f = reach(g.was, t.clientX - g.x, g.w); host.style.setProperty('--f', g.f);
  }, { passive: false });
  host.addEventListener('touchend', e => { if (g && e.timeStamp - g.t > 90) g.v = 0; end(); }); host.addEventListener('touchcancel', () => end(g?.was));
}

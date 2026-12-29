// Movimento e aspetto: animazioni, vetro dei pannelli, testo grande. Le animazioni sono complete su ogni dispositivo: se il computer fatica si alleggerisce quello che costa (vetro, sfondo), mai il movimento. Si possono solo spegnere a mano.
const page = typeof document !== 'undefined', none = { matches: false, addEventListener() {} }; // nelle prove automatiche non c'e' una pagina
const KEY = 'pt-aspetto', root = page ? document.documentElement : null, clear = page ? matchMedia('(prefers-reduced-transparency: reduce)') : none;
export const look = { moto: '', foglio: true, vetro: true, grande: false };
try { const s = JSON.parse(localStorage.getItem(KEY) || '{}'); if (s.moto === 'off') look.moto = 'off'; for (const k of ['foglio', 'vetro', 'grande']) if (typeof s[k] === 'boolean') look[k] = s[k]; } catch { /* facoltativo */ }
/** Complete ovunque, anche dove il dispositivo chiede meno movimento: scelta di Gianmarco. Spente solo se lo decide chi usa l'app. */
export const moto = () => look.moto === 'off' ? 'off' : 'full';
export const calm = { get matches() { return moto() !== 'full'; } };
export function apply() { if (!page) return; root.dataset.motion = moto(); root.classList.toggle('solid', !look.vetro || clear.matches || root.dataset.lite > 1); root.classList.toggle('big', look.grande); dispatchEvent(new Event('calco-look')); }
export function set(k, v) { look[k] = v; try { localStorage.setItem(KEY, JSON.stringify(look)); } catch { /* facoltativo */ } apply(); }
clear.addEventListener('change', apply); apply();
/** Quanto alleggerire, dai tempi dei fotogrammi (ms) visti durante le animazioni. Il primo non conta e vale quello di mezzo: un calcolo lungo ogni tanto non e' un computer lento. */
export function heavy(gaps) { const g = gaps.slice(1).sort((a, b) => a - b); return g.length >= 5 && g[g.length >> 1] > 26; }
if (page) { // tre animazioni lente di fila: prima il vetro sfoca meno, poi diventa pieno. Il movimento resta uguale.
  let on = false, bad = 0, lite = 0; const watch = () => { if (on || lite > 1 || moto() === 'off' || document.hidden) return; on = true; const g = [], t0 = performance.now(); let was = t0; const f = () => { const n = performance.now(); g.push(n - was); was = n; if (n - t0 < 320 || g.length < 8 && n - t0 < 1200) return requestAnimationFrame(f); on = false; bad = heavy(g) ? bad + 1 : 0; if (bad > 2) { bad = 0; root.dataset.lite = ++lite; apply(); } }; requestAnimationFrame(f); };
  for (const k of ['transitionstart', 'animationstart']) document.addEventListener(k, e => { if (e.propertyName !== 'background-color' && e.propertyName !== 'color') watch(); }, { capture: true, passive: true });
}

export const SPRING = 'linear(0,.12 5%,.36 12%,.62 21%,.80 31%,.905 42%,.96 54%,.985 67%,.997 82%,1)', OUT = 'cubic-bezier(.23,1,.32,1)';
/** Caselle da correggere: un piccolo scossone. Con le animazioni spente non c'e'. */
export function shake(l) { if (calm.matches) return; const d = 8; for (const e of l) { e.shaking?.cancel(); e.shaking = e.animate([0, -d, d, -d * .7, d * .7, -d * .35, 0].map(x => ({ transform: `translateX(${x}px)` })), { duration: 420, easing: 'ease-in-out' }); } }
/** Il segno di Calco si anima quando ci passa sopra il mouse: due fogli che si montano, il ricalco che si stacca e si riappoggia, un giro. A caso, mai la stessa di fila. */
export function logo(b) {
  const v = b.querySelector('svg'), [w, c, x] = v.children; let last = -1, busy = false;
  b.addEventListener('pointerenter', async e => {
    if (e.pointerType !== 'mouse' || busy || calm.matches) return; busy = true; const n = last < 0 ? 0 : (last + 1 + Math.floor(Math.random() * 2)) % 3; last = n;
    const go = (t, f, duration, easing = SPRING) => t.animate(f, { duration, easing }), at = (dx, dy, r = 0, s = 1) => `translate(${dx}px,${dy}px) rotate(${r}deg) scale(${s})`, still = at(0, 0);
    const l = n === 0 ? [go(w, [{ transform: at(-11, -7, -50, .7), opacity: 0 }, { transform: still, opacity: 1 }], 760), go(c, [{ transform: at(11, 7, 50, .7), opacity: 0 }, { transform: still, opacity: 1 }], 760), go(x, [{ opacity: 0 }, { opacity: 0, offset: .45 }, { opacity: 1 }], 760, 'ease-out')]
      : n === 1 ? [go(c, [{ transform: still }, { transform: at(6, 6, 14, 1.06), offset: .38 }, { transform: at(-.8, -.8, 0, .97), offset: .72 }, { transform: still }], 820, 'ease-in-out'), go(w, [{ transform: still }, { transform: at(-2, -2, -5), offset: .38 }, { transform: still, offset: .72 }, { transform: still }], 820, 'ease-in-out'), go(x, [{ opacity: 1 }, { opacity: 0, offset: .16 }, { opacity: 0, offset: .6 }, { opacity: 1, offset: .74 }, { opacity: 1 }], 820, 'linear')]
        : [go(v, [{ transform: 'rotate(0)' }, { transform: 'rotate(360deg)' }], 900)];
    await Promise.allSettled(l.map(a => a.finished)); busy = false;
  });
}
/** La scelta attiva di un gruppo scivola al nuovo posto invece di saltare. */
export function thumbs() {
  const put = s => { const b = s.querySelector('[aria-pressed=true]:not([hidden])'); if (!b || !b.offsetWidth) return s.classList.remove('slid'); const first = !s.classList.contains('slid'); s.style.setProperty('--x', b.offsetLeft + 'px'); s.style.setProperty('--w', b.offsetWidth + 'px'); s.style.setProperty('--y', b.offsetTop + 'px'); s.style.setProperty('--ht', b.offsetHeight + 'px'); if (first) { s.classList.add('still', 'slid'); requestAnimationFrame(() => requestAnimationFrame(() => s.classList.remove('still'))); } };
  const ro = new ResizeObserver(l => l.forEach(e => put(e.target))), mo = new MutationObserver(l => new Set(l.map(m => m.target.closest?.('.seg')).filter(Boolean)).forEach(put));
  const watch = s => { if (s.dataset.th) return; s.dataset.th = 1; ro.observe(s); mo.observe(s, { attributes: true, attributeFilter: ['aria-pressed', 'hidden'], subtree: true, childList: true }); put(s); };
  document.querySelectorAll('.seg').forEach(watch); return watch;
}
/** Una scheda diventa la foto a tutto schermo, o torna scheda. from e to: riquadri; il velo resta finche' done non e' pronto. */
export async function fly(src, from, to, { r0 = 24, r1 = 0, done = null } = {}) {
  if (calm.matches || !src || !from?.width || !to?.width) return done && await done;
  const i = new Image(); i.src = src; i.className = 'fly'; i.alt = ''; try { await i.decode(); } catch { return done && await done; } const big = from.width * from.height > to.width * to.height ? from : to; // grande da subito: si muove solo la trasformazione, che non rallenta con la pagina occupata
  const at = (r, q) => { const k = Math.max(r.width / big.width, r.height / big.height), c = (a, b) => Math.max(0, (1 - a / (b * k)) * 50).toFixed(2) + '%'; return { transform: `translate(${r.left + r.width / 2 - big.left - big.width / 2}px,${r.top + r.height / 2 - big.top - big.height / 2}px) scale(${k})`, clipPath: `inset(${c(r.height, big.height)} ${c(r.width, big.width)} round ${q / k}px)` }; };
  Object.assign(i.style, { left: big.left + 'px', top: big.top + 'px', width: big.width + 'px', height: big.height + 'px' }, at(from, r0)); document.body.append(i);
  const a = i.animate([at(from, r0), at(to, r1)], { duration: 560, easing: SPRING, fill: 'forwards' });
  try { await Promise.all([a.finished, done]); await i.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, easing: 'ease-out', fill: 'forwards' }).finished; } finally { i.remove(); }
}
/** Il foglio da stencil si posa sulla pelle e si stacca. box: centro, misure e rotazione sullo schermo. */
export function sheet(host, art, box) {
  if (calm.matches || !look.foglio) return 0; const d = document.createElement('div'), p = document.createElement('div'), s = document.createElement('div'), c = document.createElement('canvas'), k = Math.min(1, 700 / Math.max(art.width, art.height)); d.className = 'paper'; c.width = Math.max(1, art.width * k); c.height = Math.max(1, art.height * k); const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(art, 0, 0, c.width, c.height); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#e9e3ff'; x.fillRect(0, 0, c.width, c.height);
  d.style.cssText = `left:${box.x}px;top:${box.y}px;width:${box.w}px;height:${box.h}px;margin:${-box.h / 2}px 0 0 ${-box.w / 2}px;rotate:${box.rot}rad;scale:${box.flip ? -1 : 1} 1`; s.append(c); p.append(s); d.append(p); host.append(d); setTimeout(() => d.remove(), 1100); return 620; // ms: quando sotto il foglio compare lo stencil
}
/** Toglie un elemento dalla pagina dopo averlo fatto uscire. fold: chi sta sotto si richiude sul posto vuoto. */
export async function leave(e, { fold = false, to = 'scale(.94)' } = {}) {
  if (!e?.isConnected || e.leaving) return; e.leaving = true; e.style.pointerEvents = 'none'; if (calm.matches || !e.animate) return e.remove(); const h = e.offsetHeight, w = e.offsetWidth, s = getComputedStyle(e);
  const a = [e.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: to }], { duration: 160, easing: 'ease-out', fill: 'forwards' })]; if (fold) { e.style.overflow = 'clip'; const k = fold === 'x' ? ['width', w, 'marginRight'] : ['height', h, 'marginBottom']; a.push(e.animate([{ [k[0]]: k[1] + 'px', [k[2]]: s[k[2]] }, { [k[0]]: '0px', [k[2]]: '0px' }], { duration: 240, delay: 60, easing: OUT, fill: 'both' })); }
  await Promise.all(a.map(q => q.finished)).catch(() => {}); e.remove();
}
/** Avviso che scende dall'alto e se ne va da solo. pic: immagine (URL); act: [testo, azione]; busy: resta finche' non arriva il prossimo. */
export function toast(text, { pic = '', act = null, ms = 0, busy = false } = {}) {
  const e = document.getElementById('toast'); clearTimeout(toast.t); const gone = () => { e.hidden = true; toast.q = setTimeout(() => { try { e.hidePopover(); } catch { /* gia' chiuso */ } }, 260); }; if (!text) return gone(); const s = document.createElement('span'), l = []; s.textContent = text; if (busy) l.push(Object.assign(document.createElement('i'), { className: 'spin' })); if (pic) l.push(Object.assign(new Image(), { src: pic, alt: '' })); l.push(s);
  if (act) l.push(Object.assign(document.createElement('button'), { textContent: act[0], onclick: () => { toast(''); act[1](); } })); const again = !e.hidden; e.replaceChildren(...l); clearTimeout(toast.q); try { e.popover = 'manual'; if (e.matches(':popover-open')) e.hidePopover(); e.showPopover(); } catch { /* resta sotto le finestre */ } e.hidden = false; if (again && !calm.matches) e.animate([{ scale: .96 }, { scale: 1 }], { duration: 300, easing: SPRING }); if (!busy) toast.t = setTimeout(hide, ms || (act ? 7000 : 3600)); function hide() { if (e.matches(':hover,:focus-within')) toast.t = setTimeout(hide, 1200); else gone(); }
}
/** La parte bianca dei cursori arriva fino al valore. */
export const fill = root => { for (const e of root.querySelectorAll('input[type=range]')) e.style.setProperty('--p', (e.value - e.min) / (e.max - e.min) * 100 + '%'); };
if (page) document.addEventListener('input', e => { if (e.target.type === 'range') e.target.style.setProperty('--p', (e.target.value - e.target.min) / (e.target.max - e.target.min) * 100 + '%'); }, true);

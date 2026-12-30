// Telefono: il pannello in basso si trascina dal titolo e resta dove lo si lascia. Tre altezze di riferimento: solo il titolo, quella di partenza, tutta.
export const LOW = 68;
/** room: spazio fra la barra in alto e quella in basso. A "mid" la foto si vede ancora intera e grande; anche tutto alto ne resta una striscia, dove sta la linguetta delle segnalazioni. */
export const stops = room => { const tall = Math.max(LOW, room - 48), mid = Math.max(LOW, Math.min(tall, room * .62, Math.max(200, room * .4))); return { low: Math.min(LOW, tall), mid: Math.round(mid), tall: Math.round(tall) }; };
/** Altezza a cui si ferma lasciando il dito a h con velocita' v (pixel al millisecondo, verso l'alto positiva). 0: si chiude. Senza slancio resta dov'e'. */
export function land(h, v, s) {
  const S = [s.low, s.mid, s.tall]; if (v > .5) return S.find(q => q > h + 4) ?? s.tall; if (v < -.5) return [...S].reverse().find(q => q < h - 4) ?? 0;
  return h < s.low * .6 ? 0 : h < s.low + 36 ? s.low : Math.round(Math.min(s.tall, h));
}
/** host: il pannello, con un header e dentro la maniglia .grip; on(): e' un telefono e il pannello si vede; room(): spazio in altezza; change(live): l'altezza e' cambiata, live mentre si trascina; drop(): trascinato via (se manca si ferma al titolo). */
export function initSheet(host, { on, room, change, drop }) {
  const head = host.querySelector('header'), grip = head.querySelector('.grip'); let h = 0, d = null, hit = null, raf = 0;
  const S = () => stops(room()), full = () => host.scrollHeight, size = () => on() ? Math.min(h || S().mid, S().tall, full()) : 0;
  const put = (v, live) => { h = v; host.style.setProperty('--sh', v + 'px'); const low = v <= LOW; host.classList.toggle('low', low); if (low) host.scrollTop = 0; grip.setAttribute('aria-expanded', !low); change(!!live); };
  const go = v => { if (!v && drop) return drop(); put(v || S().low); }, flip = () => go(size() <= LOW ? S().mid : S().low);
  head.addEventListener('pointerdown', e => { if (!on() || e.button || d) return; const b = e.target.closest('button'); if (b && b !== grip) return; hit = e.target; d = { id: e.pointerId, y: e.clientY, h: size(), py: e.clientY, t: e.timeStamp, v: 0, on: false }; });
  head.addEventListener('pointermove', e => { if (e.pointerId !== d?.id) return; const dy = d.y - e.clientY; if (!d.on) { if (Math.abs(dy) < 6) return; d.on = true; head.setPointerCapture(e.pointerId); host.classList.add('drag'); document.body.classList.add('sheet-drag'); }
    const dt = e.timeStamp - d.t; if (dt > 0) { d.v = d.v * .4 + (d.py - e.clientY) / dt * .6; d.py = e.clientY; d.t = e.timeStamp; } d.to = Math.max(24, Math.min(S().tall, full(), d.h + dy)); raf ||= requestAnimationFrame(() => { raf = 0; if (d?.on) put(d.to, true); }); });
  const end = e => { if (e.pointerId !== d?.id) return; const o = d; d = null; if (!o.on) return; hit = null; host.classList.remove('drag'); document.body.classList.remove('sheet-drag'); go(e.type === 'pointercancel' ? Math.max(S().low, o.h) : land(o.to ?? o.h, e.timeStamp - o.t > 90 ? 0 : o.v, S())); head.dataset.moved = 1; setTimeout(() => delete head.dataset.moved, 0); };
  head.addEventListener('pointerup', end); head.addEventListener('pointercancel', end);
  head.addEventListener('click', e => { if (!on() || head.dataset.moved) return; const q = hit || e.target, b = q.closest?.('button') || e.target.closest('button'); hit = null; if (b && b !== grip) return; if (b === grip || size() <= LOW) flip(); });
  grip.addEventListener('keydown', e => { const k = { ArrowUp: 60, ArrowDown: -60 }[e.key]; if (!k || !on()) return; e.preventDefault(); e.stopPropagation(); put(Math.max(S().low, Math.min(S().tall, full(), size() + k))); });
  host.addEventListener('focusin', e => { if (on() && size() <= LOW && !head.contains(e.target)) put(S().mid); }); // con la tastiera si arriva a un comando nascosto: il pannello si alza
  return { size, low: () => size() <= LOW, mid: () => S().mid, up: () => put(S().mid), open: () => put(h > LOW ? Math.min(h, S().tall) : S().mid) };
}

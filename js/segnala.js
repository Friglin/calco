// «Segnala un problema», a portata di mano ovunque: chi usa Calco scrive cosa non va, il resto lo raccoglie Calco (schermata, ultimi passi, versione, dispositivo).
// Le foto dei clienti nella schermata sono sgranate, nomi e caselle coperti, e chi invia vede prima l'immagine. Parte solo premendo Invia.
const $ = id => document.getElementById(id), el = (t, o = {}, ...c) => { const e = Object.assign(document.createElement(t), o); e.append(...c); return e; };
/** Dove arrivano dal sito. Vuoto: la linguetta non c'e'. Su claude.ai vanno nell'archivio dell'artefatto. */
export const POST = '';
const NAMES = '#proj,#go-list,#h-grid,#s-head,#s-known,#memo,#ask,#pick-list,#report,#ch-side,#ch-log,#ch-t,#versions'; // qui possono esserci nomi di clienti o testi loro
const CLEAR = '#tray,#lib,#shelf,#print,#brand'; // disegni e foglio di stampa: gli unici che si vedono come sono
const CELLS = 30, SIDE = 1200, FAT = 170000; // quadretti sul lato lungo delle foto; lato e peso massimi dell'immagine
const NIL = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', DB = 'pt-segnala', ls = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); return true; } catch { return false; } } };

/** Dispositivo in parole: 'iPhone, Safari'. touch: punti di tocco, perche' un iPad si presenta come un Mac. */
export function device(ua = '', touch = 0) {
  const os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) || /Macintosh/.test(ua) && touch > 1 ? 'iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Macintosh/.test(ua) ? 'Mac' : /Linux|CrOS/.test(ua) ? 'Linux' : 'altro sistema';
  const b = /Edg(A|iOS)?\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : 'altro browser'; return `${os}, ${b}`;
}
/** Copre un testo lasciandone la forma: 'Mario Rossi' diventa '••••• •••••'. */
export const cover = t => t.replace(/[\p{L}\p{N}@]/gu, '•');
/** Un numero corto e' una misura, non un recapito: resta leggibile. */
export const short = v => /^[\d.,\s]{0,6}$/.test(v);
/** Gli ultimi n passi, senza ripetere quello appena fatto. */
export function trail(n = 14) { const l = []; return { add: t => { if (!t) return; const q = l[l.length - 1]; if (q?.t === t) { q.n++; return; } l.push({ t, n: 1 }); if (l.length > n) l.shift(); }, list: () => l.map(q => q.n > 1 ? `${q.t} ×${q.n}` : q.t) }; }
/** Dimensioni dell'immagine: mai piu' larga o alta di max, mai ingrandita. */
export const fit = (w, h, max = SIDE) => { const k = Math.min(1, max / Math.max(w, h, 1)); return [Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))]; };
/** Griglia dei quadretti per una foto larga w e alta h: il lato lungo ne ha CELLS. */
export const grid = (w, h) => { const k = CELLS / Math.max(w, h, 1); return [Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))]; };
export const version = () => document.querySelector('meta[name=calco-versione]')?.content || 'di prova';

const cv = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h }), url64 = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(b); });
/** Un'immagine o una tela com'e' a schermo, in piccolo; blur: a quadretti. Se non si puo' leggere resta un riquadro grigio. */
function copyOf(n, r, blur, whole) {
  try { const a0 = n.naturalWidth || n.width, b0 = n.naturalHeight || n.height, k = whole ? Math.min(r.width / a0, r.height / b0) : 0, [w, h] = fit(Math.max(1, k ? a0 * k : r.width), Math.max(1, k ? b0 * k : r.height)), out = cv(w, h), x = out.getContext('2d'); let s = n; if (blur) { const [a, b] = grid(w, h); s = cv(a, b); const q = s.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(n, 0, 0, a, b); x.imageSmoothingEnabled = false; } x.drawImage(s, 0, 0, w, h); return out.toDataURL('image/webp', .8); } catch { return ''; }
}
let font = null; async function css() { let t = ''; for (const s of document.styleSheets) { try { for (const r of s.cssRules) if (r.type !== 5) t += r.cssText + '\n'; } catch { /* foglio non leggibile */ } } font ??= fetch(new URL('../fonts/inter.woff2', import.meta.url)).then(r => r.ok ? r.blob() : Promise.reject()).then(url64).catch(() => ''); const f = await font; return (f ? `@font-face{font-family:Inter;font-weight:100 900;src:url(${f}) format('woff2')}` : '') + t; }
/** La pagina com'e' adesso, ridisegnata da una copia: foto a quadretti, nomi coperti. Ritorna un data URL o ''. */
export async function shot() {
  const W = innerWidth, H = innerHeight, NS = 'http://www.w3.org/1999/xhtml', open = [...document.querySelectorAll('dialog[open]')].pop(), draft = document.body.classList.contains('studio') && !document.body.classList.contains('job');
  const plain = n => n.closest(CLEAR) || draft && n.closest('#st-ed');
  const walk = (n, hid) => {
    if (n.nodeType === 3) return document.createTextNode(hid ? cover(n.data) : n.data); if (n.nodeType !== 1 || /^(SCRIPT|LINK|META|TITLE|IFRAME|VIDEO|NOSCRIPT|STYLE)$/i.test(n.tagName) || n.classList.contains('sg-no') || n.tagName === 'DIALOG' && !n.open) return null;
    if (n.namespaceURI !== NS) return n.cloneNode(true); const st = getComputedStyle(n); if (st.display === 'none') return n.querySelector('symbol') ? n.cloneNode(true) : null;
    if (n.tagName === 'CANVAS' || n.tagName === 'IMG') { const r = n.getBoundingClientRect(), i = document.createElement('img'); if (n.id === 'sky' || r.width < 1 || r.height < 1 || r.right < 0 || r.bottom < 0 || r.left > W || r.top > H) { i.src = NIL; } else i.src = copyOf(n, r, !plain(n), /contain|scale-down/.test(st.objectFit)) || NIL; for (const a of n.attributes) if (!/^(src|srcset|alt|width|height|loading)$/.test(a.name)) i.setAttribute(a.name, a.value); if (n.tagName === 'CANVAS') i.style.cssText += `;width:${n.offsetWidth}px;height:${n.offsetHeight}px`; return i; }
    const c = n.cloneNode(false), h = hid || n.matches(NAMES); c.removeAttribute('src'); if (/^(INPUT|TEXTAREA)$/.test(n.tagName)) { const free = /^(range|checkbox|radio|number|color)$/.test(n.type) || short(n.value), v = free ? n.value : cover(n.value); if (n.tagName === 'TEXTAREA') c.textContent = v; else { c.setAttribute('value', v); if (n.checked) c.setAttribute('checked', ''); } return c; }
    if (n.tagName === 'OPTION' && n.selected) c.setAttribute('selected', ''); for (const q of n.childNodes) { const k = walk(q, h); if (k) c.append(k); } if (n.tagName === 'DETAILS' && n.open) c.setAttribute('open', '');
    if (n.scrollTop || n.scrollLeft) for (const k of c.children) k.style.cssText += `;translate:${-n.scrollLeft}px ${-n.scrollTop}px`; return c;
  };
  const html = document.createElement('div'), body = walk(document.body, false); html.className = document.documentElement.className; html.style.cssText = `width:${W}px;height:${H}px;overflow:hidden;position:relative`; for (const a of document.documentElement.attributes) if (/^data-|^lang$/.test(a.name)) html.setAttribute(a.name, a.value);
  const fix = `*,*::before,*::after{animation:none!important;transition:none!important}body{margin:0;width:${W}px;height:${H}px;overflow:hidden}dialog[open]{position:fixed;inset:0;margin:auto;opacity:1!important;transform:none!important;z-index:90}`, root = document.createElement('body'); for (const a of document.body.attributes) root.setAttribute(a.name, a.value); root.append(...body.childNodes); if (open) root.append(el('div', { style: 'position:fixed;inset:0;background:#0a0a0c8c;z-index:89' }));
  html.append(el('style', { textContent: await css() + fix }), root); const xml = new XMLSerializer().serializeToString(html).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ''), im = new Image();
  im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><foreignObject x="0" y="0" width="100%" height="100%">${xml}</foreignObject></svg>`); await im.decode();
  const [w, h] = fit(W, H, W < 700 ? SIDE : 1280), out = cv(w, h), x = out.getContext('2d'), put = () => { x.fillStyle = '#141416'; x.fillRect(0, 0, w, h); x.drawImage(im, 0, 0, w, h); }; put(); await new Promise(r => setTimeout(r, 80)); put(); // due volte: Safari carica le immagini interne solo dopo il primo disegno
  for (const q of [.75, .55, .35, .2]) { const u = out.toDataURL('image/jpeg', q); if (u.length < FAT) return u; } return '';
}

/** app: l'interfaccia di js/app.js. La linguetta sta sul bordo destro, sopra tutto, anche sopra le finestre aperte. */
export function initSegnala(app) {
  const onClaude = !!window.claude; if (!onClaude && !POST) return; const steps = trail(), errs = trail(6);
  const name = n => { const b = n.closest?.('button,a,label,summary,select,input'); if (!b || b.closest('.sg-no')) return ''; if (b.closest(NAMES)) return `(${b.closest(NAMES).id})`; return (b.id ? '#' + b.id + ' ' : '') + (b.getAttribute('aria-label') || b.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 34); };
  addEventListener('click', e => steps.add(name(e.target)), true); addEventListener('error', e => errs.add(`${e.message} (${(e.filename || '').split('/').pop()}:${e.lineno})`)); addEventListener('unhandledrejection', e => errs.add(String(e.reason?.message || e.reason).slice(0, 200)));

  /* linguetta: si trascina su e giu', e segue la finestra aperta perche' altrimenti resterebbe sotto */
  const tab = el('button', { id: 'sg-tab', className: 'sg-no', title: 'Segnala un problema. Trascina per spostarla', ariaLabel: 'Segnala un problema', innerHTML: '<svg class="ic" aria-hidden="true"><use href="#i-say"/></svg>' }), d = el('dialog', { id: 'sg', className: 'sg-no' }); d.setAttribute('aria-labelledby', 'sg-t');
  const at = y => { tab.style.setProperty('--y', Math.max(.12, Math.min(.86, y))); }; at(+ls.get(DB + '-y') || .62); let grab = null;
  tab.onpointerdown = e => { grab = { y: e.clientY, was: +tab.style.getPropertyValue('--y'), far: false }; tab.setPointerCapture(e.pointerId); }; tab.onpointermove = e => { if (!grab) return; const dy = e.clientY - grab.y; if (Math.abs(dy) > 6) grab.far = true; if (grab.far) at(grab.was + dy / innerHeight); };
  tab.onpointerup = tab.onpointercancel = () => { if (grab?.far) { ls.set(DB + '-y', tab.style.getPropertyValue('--y')); tab.dataset.far = 1; setTimeout(() => delete tab.dataset.far, 0); } grab = null; };
  const home = () => { const o = [...document.querySelectorAll('dialog[open]')].filter(q => q !== d).pop() || document.body; if (tab.parentNode !== o) o.append(tab); }; new MutationObserver(home).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['open'] });

  /* finestra */
  const t = el('textarea', { rows: 4, maxLength: 2000, placeholder: 'Scrivilo con parole tue', ariaLabel: 'Cosa non va' }), pic = el('img', { alt: 'La schermata che parte con la segnalazione' }), no = el('button', { type: 'button', className: 'x', textContent: '×', ariaLabel: 'Togli la schermata' }), fig = el('figure', { hidden: true }, el('div', {}, pic, no), el('figcaption', { textContent: 'Allego questa schermata. Le foto sono sgranate e i nomi coperti.' })), n = el('p', { className: 'note' }), go = el('button', { type: 'submit', className: 'main', textContent: 'Invia' }), quit = el('button', { type: 'button', textContent: 'Annulla', onclick: () => d.close() });
  n.setAttribute('role', 'status'); const f = el('form', { noValidate: true }, el('h2', { id: 'sg-t', textContent: 'Cosa non va?' }), t, fig, n, el('div', { className: 'row end' }, quit, go)); d.append(f); document.body.append(d, tab); let img = '', state = null, turn = 0;
  const show = u => { img = u; fig.hidden = !u; if (u) pic.src = u; else pic.removeAttribute('src'); }; no.onclick = () => { turn++; show(''); t.focus(); };
  const about = () => { const S = app.S, p = app.ph, o = [...document.querySelectorAll('dialog[open]')].map(q => q.id); return { pagina: document.body.className.trim(), finestre: o, foto: p ? { w: p.w, h: p.h, letta: p.how || '', occupata: !!p.busy } : null, disegni: S.layers.map(l => ({ w: +(+l.w).toFixed(3), h: +(+l.h).toFixed(3), gira: Math.round((l.rot || 0) * 57.3), x: +(+l.x).toFixed(3), y: +(+l.y).toFixed(3) })), strumento: S.tool || '', avviso: ($('hint')?.textContent || '').slice(0, 120) }; };
  tab.onclick = async () => { if (tab.dataset.far) return; const me = ++turn; state = about(); show(''); n.textContent = ''; const s = shot().catch(e => { errs.add('schermata: ' + e.message); return ''; }); await Promise.race([s, new Promise(r => setTimeout(r, 350))]); d.showModal(); t.focus(); const u = await s; if (me === turn && d.open) show(u); };

  /* invio: subito se si puo', altrimenti resta qui e riparte da solo */
  const read = () => { try { return JSON.parse(ls.get(DB)) || []; } catch { return []; } }, keep = l => { if (ls.set(DB, l.length ? JSON.stringify(l) : null)) return true; const s = l.map(q => ({ ...q, img: '' })); return ls.set(DB, s.length ? JSON.stringify(s) : null); };
  async function one(m) {
    const cut = new Promise((_, r) => setTimeout(() => r(Error('nessuna risposta')), 20000));
    if (onClaude) { const db = await Promise.race([window.claude.use('db'), cut]); if (!db) throw Error('archivio non disponibile'); return Promise.race([db.doc('segnalazioni/' + m.id).set(m), cut]); }
    const r = await fetch(POST, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(m), signal: AbortSignal.timeout(20000) }); if (!r.ok) throw Object.assign(Error('risposta ' + r.status), { dead: r.status === 400 || r.status === 413 });
  }
  let busy = null; const flush = () => busy ||= (async () => { let ok = true; for (const m of read()) { try { await one(m); keep(read().filter(q => q.id !== m.id)); } catch (e) { console.warn('Segnalazione non partita', e); if (e.dead) keep(read().filter(q => q.id !== m.id)); ok = false; if (!e.dead) break; } } return ok; })().finally(() => { busy = null; });
  f.onsubmit = async e => {
    e.preventDefault(); if (!t.value.trim()) { n.textContent = 'Scrivi prima cosa non va.'; return t.focus(); } if (go.disabled) return; go.disabled = true; n.textContent = 'Invio…';
    const m = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8), quando: new Date().toISOString(), testo: t.value.trim().slice(0, 2000), versione: version(), dispositivo: device(navigator.userAgent, navigator.maxTouchPoints), schermo: `${innerWidth}×${innerHeight}`, installato: matchMedia('(display-mode: standalone)').matches || navigator.standalone === true, passi: steps.list(), errori: errs.list(), stato: state, img };
    const kept = keep([...read(), m].slice(-5)); await busy; await flush(); go.disabled = false; const here = read().some(q => q.id === m.id);
    if (here || kept) { t.value = ''; turn++; d.close(); app.toast(here ? 'Non riesco a inviarla adesso: parte da sola appena torna la connessione.' : 'Segnalazione inviata, grazie.'); } else n.textContent = 'Non è partita. Riprova fra poco.';
  };
  addEventListener('online', flush); setTimeout(flush, 4000);
}

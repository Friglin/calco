// Studio stencil in forma di chat: si scrive a Gemini, si allegano riferimenti, ogni disegno si prova sulla pelle, si stampa o si ritocca a mano.
// Sul sito risponde Gemini con la chiave personale; nell'artefatto di claude.ai, dove Google non si puo' raggiungere, risponde Claude con disegni vettoriali.
import { swipe } from './drawer.js'; import { titleOf, wants, ask as askTitle, neat } from './titles.js';
import { canvas, clean } from './designs.js';
import * as DB from './store.js';
import * as GEM from './gemini.js';
import { calm, fly, leave, toast } from './motion.js';
import { originOf } from './library.js';
const $ = id => document.getElementById(id), el = (t, o = {}, ...c) => { const e = Object.assign(document.createElement(t), o); e.append(...c); return e; };
const I = { dl: '<path d="M12 4v11m-5-5 5 5 5-5M5 20h14"/>', up: '<path d="M12 19V5m-6 6 6-6 6 6"/>', stop: '<rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor"/>', x: '<path d="m7 7 10 10M17 7 7 17"/>', more: '<circle cx="6" cy="12" r="1.200"/><circle cx="12" cy="12" r="1.200"/><circle cx="18" cy="12" r="1.200"/>' };
const icon = n => { const b = el('span'); b.innerHTML = I[n] ? `<svg viewBox="0 0 24 24" aria-hidden="true">${I[n]}</svg>` : `<svg class="ic" aria-hidden="true"><use href="#i-${n}"/></svg>`; return b.firstChild; };
const A = 1600, MAX = 8; // allegati per messaggio: con il disegno attuale si resta sotto le 14 immagini accettate da Gemini
export const STYLES = [['Linea fine', 'linea fine: tratti sottili e uniformi, molto vuoto, dettagli delicati'], ['Tradizionale', 'old school americano: contorni spessi, forme semplici, ombre nere piene'], ['Blackwork', 'blackwork: grandi campiture di nero pieno e forte contrasto con il vuoto'], ['Puntinato', 'dotwork: ombre fatte solo di puntini, fitti vicino ai contorni'], ['Geometrico', 'geometrico: simmetria esatta, poligoni e linee rette'], ['Ornamentale', 'ornamentale: motivi decorativi, filigrane, simmetria'], ['Giapponese', 'giapponese: contorni decisi, onde, nuvole e vento come sfondo'], ['Tribale', 'tribale: forme nere piene, appuntite, che scorrono'], ['Realistico', 'realistico: ombre morbide in scala di grigi, luce da una sola direzione']];
/** Risposta dell'AI -> sorgente SVG pulito: solo forme, niente script, collegamenti o immagini esterne. Accetta anche testo troncato. */
export function readSvg(text, parse = t => new DOMParser().parseFromString(t, 'text/html')) {
  const i = text.indexOf('<svg'); if (i < 0) return null; const e = text.indexOf('</svg>', i), s = parse(e < 0 ? text.slice(i, text.lastIndexOf('>') + 1) : text.slice(i, e + 6)).querySelector('svg'); if (!s) return null;
  const OK = /^(svg|g|path|circle|ellipse|line|polyline|polygon|rect|defs|clipPath|mask|pattern|linearGradient|radialGradient|stop|use|text|tspan)$/i; for (const q of [...s.querySelectorAll('*')]) { if (!OK.test(q.tagName)) { q.remove(); continue; } for (const a of [...q.attributes]) if (/^on/i.test(a.name) || (/href$/i.test(a.name) && !/^#/.test(a.value)) || /url\(\s*['"]?(?!#)/i.test(a.value)) q.removeAttribute(a.name); }
  if (!s.querySelector('path,circle,ellipse,line,polyline,polygon,rect,text')) return null; for (const a of [...s.attributes]) if (!/^viewbox$/i.test(a.name)) s.removeAttribute(a.name); if (!s.getAttribute('viewBox')) s.setAttribute('viewBox', '0 0 1000 1000'); s.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); s.setAttribute('width', A); s.setAttribute('height', A); return new XMLSerializer().serializeToString(s);
}

/* ---------- parti senza interfaccia, provate in tests/chat.test.js ---------- */
const cut = (t, k) => t.length > k ? t.slice(0, k - 1).trimEnd() + '…' : t;
export { titleOf };
/** Le chat divise per giorno, dalla piu' recente. */
export function byDay(list, now = Date.now()) {
  const d0 = new Date(now); d0.setHours(0, 0, 0, 0); const day = n => new Date(d0.getFullYear(), d0.getMonth(), d0.getDate() - n).getTime(), G = new Map();
  for (const c of [...list].sort((a, b) => b.at - a.at)) { const k = c.at >= day(0) ? 'Oggi' : c.at >= day(1) ? 'Ieri' : c.at >= day(7) ? 'Ultimi 7 giorni' : c.at >= day(30) ? 'Ultimi 30 giorni' : new Date(c.at).toLocaleDateString('it-IT', { month: 'long', year: 'numeric' }).replace(/^./, x => x.toUpperCase()); if (!G.has(k)) G.set(k, []); G.get(k).push(c); } return [...G];
}
/** Come si fa uno stencil, spiegato all'AI dietro le quinte. Le misure sono quelle di js/plan.js, riferite a un disegno largo 15 cm. */
export const CRAFT = `Lavori come un tatuatore esperto che prepara lo stencil, cioè il foglio che si trasferisce sulla pelle e si ripassa con l'ago. Uno stencil non è il tatuaggio finito: è la mappa per farlo. Dice dove passa ogni linea e dove comincia e finisce ogni ombra; le sfumature le farà il tatuatore guardando il riferimento.
Regole:
- Solo segni neri pieni su bianco puro. Niente grigi, sfumature, acquerello, retini, colori, ombre portate o effetto carta.
- Linea continua per i contorni e per i bordi netti. Una riga sola per ogni bordo, mai due parallele ai lati dello stesso tratto.
- Linea tratteggiata, più sottile, dove finisce un'ombra scura. Puntini distanziati dove finisce un'ombra leggera o un mezzo tono. Segna solo il confine della macchia, non riempirla.
- Da 3 a 5 toni in tutto, non di più. Le luci restano vuote; un riflesso importante (per esempio nell'occhio) è una piccola forma chiusa e vuota.
- Le zone di nero pieno si indicano solo con il contorno, senza riempirle: piene, sulla pelle si sbavano.
- Spessori per un disegno largo 15 cm: contorni principali 0,6-0,8 mm, interni 0,4-0,5 mm, segni delle ombre 0,35 mm. Tra due segni vicini almeno 1,5-2 mm: se non ci stanno, togli un dettaglio.
- Linee sicure e fluide, chiuse dove la forma è chiusa, senza tremolii, peli o tratti ripassati.
- Il soggetto è intero, centrato, con un margine bianco. Niente sfondo, cornice, firma, scritte non richieste, mani, pelle o foglio fotografato. Non specchiare il disegno: ci pensa la stampa.`;
const WAY = {
  photo: `Cosa fare: parti dall'immagine dell'utente e ricavane lo stencil restando fedele. Stessa posa, stesse proporzioni, stessa inquadratura, niente elementi inventati. Se è la foto di un tatuaggio su pelle, raddrizza la curva del corpo e ignora pelle, peli, riflessi e rossore. Se è una foto normale, togli lo sfondo.
Procedi così: socchiudi gli occhi e riduci l'immagine a poche macchie di tono; traccia i contorni; poi i bordi netti interni; poi i confini delle ombre con tratti e puntini.
Nei volti la somiglianza sta in occhi (iride, pupilla, riflesso), angoli della bocca, narici e mento: lì sii precisissimo. Del naso segna il lato in ombra e le narici, non tutto il contorno. La riga tra le labbra è continua, il bordo esterno delle labbra a puntini. Capelli e pelo: poche linee che seguono la direzione delle ciocche, più le masse d'ombra, mai pelo per pelo.`,
  idea: `Cosa fare: inventa il disegno a partire dall'idea dell'utente e consegnalo già come stencil. Prima pensa al tatuaggio finito: un punto focale chiaro, una sagoma che si legge da lontano, forme che seguono il corpo, luce da un solo lato. Poi consegna solo la sua mappa, con i confini delle ombre segnati dove la luce lo richiede. Anatomia e prospettiva corrette.`,
  edit: `Cosa fare: cambia solo quello che chiede l'utente. Tutto il resto deve restare identico: posizione, proporzioni, spessori, inquadratura. Se il disegno di partenza ha colori o sfumature ed è ancora un tatuaggio finito, consegnalo come stencil seguendo le regole.` };
/**
 * Testo per l'AI: il mestiere dello stencil (CRAFT) e cosa fare con una foto, un'idea o un disegno gia' iniziato (WAY). Soggetto e composizione restano liberi; lo stile c'e' solo se scelto nelle impostazioni.
 * Le immagini precedenti non si rimandano come risposte di Gemini (le vorrebbe firmate): il disegno attuale parte come primo allegato e della conversazione viaggiano solo le parole.
 */
export function wording(chat, q) {
  const o = q.o || {}, at = chat.msgs.indexOf(q), base = q.base && chat.msgs.find(m => m.id === q.base && m.img), n = (q.pics || []).length, look = (o.styles || []).map(i => STYLES[i]?.[1]).filter(Boolean).join('; ');
  const said = chat.msgs.slice(0, at < 0 ? undefined : at).filter(m => m.who === 'me' ? m.text : m.text || m.img).slice(-12).map(m => m.who === 'me' ? `- Utente: ${cut(m.text, 500)}` : `- Tu: ${[m.text && cut(m.text, 300), m.img && (m.who === 'hand' ? '[l\'utente ha portato qui un suo disegno]' : '[hai disegnato]')].filter(Boolean).join(' ')}`);
  const pics = [...(base ? ['l\'immagine 1 è il disegno di cui si sta parlando'] : []), ...(n ? [n === 1 ? `l'immagine ${base ? 2 : 1} è un riferimento dell'utente` : `le immagini da ${base ? 2 : 1} a ${n + (base ? 1 : 0)} sono riferimenti dell'utente`] : [])].join(', ');
  return [CRAFT, WAY[base ? 'edit' : n ? 'photo' : 'idea'], 'Se l\'utente chiede chiaramente altro (colori, ombre piene, il tatuaggio finito), vale quello che chiede. Se fa solo una domanda, rispondi a parole.', look && `Stile scelto dall'utente: ${look}. Riguarda il tatuaggio finito: lo stencil resta una mappa.`, pics && `Allegati: ${pics}.`, said.length && `Conversazione fin qui:\n${said.join('\n')}`, `Messaggio: ${q.text}`].filter(Boolean).join('\n\n');
}

/* Versioni di un disegno: m.img, m.cm e m.doc sono quella che si vede, la numero m.v; le altre aspettano in m.vers, dove il posto di quella in vista resta vuoto. La 0 e' l'originale. sid: lo stencil salvato da quella versione. */
const PARTS = ['img', 'cm', 'doc', 'svg', 'sid'], take = m => Object.fromEntries(PARTS.filter(k => m[k]).map(k => [k, m[k]])), give = (m, q) => { for (const k of PARTS) q[k] ? m[k] = q[k] : delete m[k]; };
export function version(m, i) { if (!m.vers || i === m.v || !m.vers[i]) return false; m.vers[m.v] = take(m); give(m, m.vers[i]); m.vers[i] = null; m.v = i; return true; }
/** Un ritocco salvato: diventa una versione nuova, l'ultima della fila, e va in vista. */
export function addVersion(m, q) { m.vers ||= [null]; m.v ||= 0; m.vers[m.v] = take(m); m.vers.push(null); m.v = m.vers.length - 1; give(m, q); }
/** Toglie il ritocco in vista e mostra la versione prima. L'originale non si toglie. */
export function dropVersion(m) { if (!m.v) return; const i = m.v; version(m, i - 1); m.vers.splice(i, 1); if (m.vers.length < 2) { delete m.vers; delete m.v; } }
/** Chat salvate quando il ritocco aveva solo l'originale da parte. */
export const upgrade = m => { if (m.orig?.img && !m.vers) { m.vers = [m.orig, null]; m.v = 1; } delete m.orig; return m; };

export function initChat(app, sheet) {
  const log = $('ch-log'), box = $('ch-in'), ta = $('ch-text'), direct = () => !window.claude, AI = () => direct() ? 'Gemini' : 'Claude', jobs = new Map(), drafts = new Map(), urls = new Map(), uid = () => Math.random().toString(36).slice(2, 10);
  let nodes = new WeakMap(), on = false, pane = 'chat', C = blank(), list = null, att = [], O = free(), held = null; // held: disegno arrivato dalla Prova o dal foglio, con dove rimetterlo
  try { localStorage.removeItem('pt-chat'); const s = JSON.parse(localStorage.getItem('pt-pref') || '{}'); if (Array.isArray(s.styles)) O.styles = s.styles.filter(i => STYLES[i]).slice(0, 2); if (s.ratio === 'auto' || GEM.RATIOS.includes(s.ratio)) O.ratio = s.ratio; if (/^[12]K$/.test(s.size)) O.size = s.size; } catch { /* facoltativo */ }
  function free() { return { styles: [], ratio: 'auto', size: '2K' }; } // carta bianca
  function blank() { return { id: 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), title: '', at: 0, msgs: [], cur: null }; } // cur: il disegno da modificare con il prossimo messaggio
  const say = (t, ms) => toast(t, ms === 0 ? { busy: true } : { ms });
  /** In fondo alla chat, e di nuovo quando le immagini hanno preso la loro altezza, se nel frattempo non si e' scorso. */
  async function bottom() { log.scrollTop = log.scrollHeight; const y = log.scrollTop, c = C; await Promise.all([...box.querySelectorAll('img')].map(i => i.decode().catch(() => {}))); if (C === c && Math.abs(log.scrollTop - y) < 4) log.scrollTop = log.scrollHeight; }
  const url = b => { if (!urls.has(b)) urls.set(b, URL.createObjectURL(b)); return urls.get(b); }, find = id => C.msgs.find(m => m.id === id), usd = v => v.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' $', nf = v => v.toLocaleString('it-IT', { maximumFractionDigits: 1 });
  const decode = async b => { const i = new Image(); i.src = url(b); await i.decode(); return i; }, blobOf = (c, type = 'image/png', q) => new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('immagine')), type, q));
  /** Immagine pronta da mandare: fondo bianco, lato massimo 2048, JPEG. */
  async function light(b, max = 2048) { const i = await decode(b), W = i.naturalWidth || A, H = i.naturalHeight || A, k = Math.min(1, max / Math.max(W, H)), c = canvas(W * k, H * k), x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high'; x.drawImage(i, 0, 0, c.width, c.height); return { blob: await blobOf(c, 'image/jpeg', .92), w: c.width, h: c.height }; }
  /** Il disegno senza il bianco attorno, ritagliato: quello che va su pelle, carta e foglio. */
  const inks = new WeakMap(); async function ink(m) { if (!inks.has(m.img)) { const i = await decode(m.img); inks.set(m.img, clean(i, i.naturalWidth, i.naturalHeight, .06)); } const c = inks.get(m.img); if (!c) say('Il disegno sembra vuoto.'); return c; }
  const nameOf = m => { const q = find(m.to); return cut((m.name || (C.title && C.title !== 'Nuova chat' ? C.title : q?.text) || 'Stencil').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim() || 'Stencil', 60).replace(/…$/, ''); };

  /* ---------- archivio ---------- */
  /** Miniatura e numero di disegni per l'elenco delle chat. */
  const count = c => c.msgs.reduce((n, m) => n + (m.img ? (m.vers?.length || 1) : 0), 0), minis = new WeakMap(); async function mini(c) { const m = c.msgs.filter(q => q.img).pop(); if (!m) return null; if (!minis.has(m.img)) { try { minis.set(m.img, (await light(m.img, 96)).blob); } catch { return null; } } return minis.get(m.img); }
  /** Le chat salvate prima delle anteprime le ricevono un po' alla volta. */
  async function fill() { if (fill.on || !list) return; fill.on = true; for (const c of [...list].filter(q => q.n === undefined)) { const f = await DB.blob('chat/' + c.id).catch(() => null); if (!f || !list.includes(c)) continue; c.n = count(f); c.thumb = await mini(f); await DB.puts({ ['chats/' + c.id]: { ...c } }).catch(() => {}); side(); } fill.on = false; }
  let warned = false; async function keep(c) { if (c.gone || !c.msgs.some(m => m.who === 'me' || m.kept)) return; const meta = { id: c.id, title: c.title, at: c.at, n: count(c), thumb: await mini(c), find: cut(c.msgs.filter(m => m.who === 'me').map(m => m.text).join(' '), 3000), tt: c.tt }; if (list) { list = list.filter(x => x.id !== c.id); list.push(meta); side(); } try { await DB.puts({ ['chat/' + c.id]: { id: c.id, title: c.title, at: c.at, cur: c.cur, msgs: c.msgs, tt: c.tt, auto: c.auto }, ['chats/' + c.id]: meta }); } catch (x) { console.warn(x); if (!warned) say('Questa chat non si riesce a salvare: lo spazio del browser potrebbe essere finito.', 0); warned = true; } }
  /** Il titolo che riassume la chat, scritto dall'AI in poche parole. Se non riesce resta quello di prima. L'immagine si manda solo se l'ha disegnata l'AI. Ritorna false se conviene smettere. */
  const naming = new Set(); async function name(c) {
    if (c.gone || naming.has(c.id) || !wants(c) || (direct() && !GEM.key())) return true; naming.add(c.id); const n = c.msgs.filter(m => m.who === 'me').length, was = c.title;
    try {
      const last = c.msgs.filter(m => m.who === 'ai' && m.img).pop(), pic = last ? (await light(last.img, 512)).blob : null, sig = AbortSignal.timeout(30000); let t;
      if (direct()) t = await GEM.words(askTitle(c), pic && { type: pic.type, data: await b64(pic) }, sig); else { const s = await ready(); if (!s) return false; let lim = {}; try { lim = await s.limits(); } catch { /* senza immagini */ } t = (await s(askTitle(c), { modelTier: 'default', cache: false, signal: sig, ...(pic && lim.images ? { images: [pic] } : {}) })).text; }
      const v = neat(t); while (document.querySelector('#ch-list input')) await new Promise(r => setTimeout(r, 500)); // si sta rinominando: si aspetta
      const l = C.id === c.id ? C : jobs.get(c.id)?.chat || c; if (!v || c.gone || l.gone || l.title !== was || list && !list.some(q => q.id === c.id)) return true; l.title = l.auto = v; l.tt = n; if (C === l) { head(); render(); } await keep(l); return true;
    } catch (x) { console.warn('Titolo non riuscito', x); return false; } finally { naming.delete(c.id); }
  }
  /** Le chat di prima hanno ancora il primo messaggio come titolo: si sistemano una alla volta, le piu' recenti prima. */
  async function rename0() { if (!direct() || !GEM.key() || rename0.on || !list) return; rename0.on = true; try { for (const q of [...list].sort((a, b) => b.at - a.at).filter(q => !q.tt).slice(0, 30)) { const c = C.id === q.id ? C : jobs.get(q.id)?.chat || await DB.blob('chat/' + q.id).catch(() => null); if (c && !jobs.has(q.id) && !await name(c)) break; } } finally { rename0.on = false; } }
  const load = () => load.p ||= DB.list('chats/').catch(() => []).then(l => { list = l; side(); fill().then(rename0); });
  async function open(id) {
    if (id === C.id) return drawer(false); stash(); const live = jobs.get(id), c = live ? live.chat : await DB.blob('chat/' + id).catch(() => null); if (!c) return say('Non riesco ad aprire questa chat.'); use(c); drawer(false);
  }
  const stash = () => { drafts.set(C.id, { text: ta.value, att }); }, use = c => { c.msgs.forEach(upgrade); for (const [b, u] of urls) if (!c.msgs.some(m => m.img === b || m.vers?.some(q => q?.img === b) || m.pics?.some(p => p.blob === b))) { URL.revokeObjectURL(u); urls.delete(b); } if (held && held.id !== c.id) held = null; C = c; const d = drafts.get(c.id) || { text: '', att: [] }; ta.value = d.text; att = d.att; say(''); nodes = new WeakMap(); box.replaceChildren(); render(); size(); bottom(); };
  const fresh = () => { if (C.msgs.length || held) { stash(); use(blank()); } drawer(false); ta.focus(); };

  /* ---------- cronologia ---------- */
  function side() {
    if (!list) return; const f = $('ch-q').value.trim().toLowerCase(), l = f ? list.filter(c => (c.title + ' ' + (c.find || '')).toLowerCase().includes(f)) : list;
    $('ch-list').replaceChildren(...byDay(l).flatMap(([t, cs]) => [el('h3', { textContent: t }), el('ul', {}, ...cs.map(row))])); if (!l.length) $('ch-list').append(el('p', { className: 'note', textContent: f ? 'Nessuna chat trovata.' : 'Le tue chat restano qui, con i loro disegni.' }));
  }
  const thumbs = new WeakMap(); function row(c) {
    const li = el('li', {}), n = c.n || 0, pic = el('span', { className: 'th' }); if (c.thumb) { if (!thumbs.has(c.thumb)) thumbs.set(c.thumb, URL.createObjectURL(c.thumb)); pic.append(el('img', { src: thumbs.get(c.thumb), alt: '' })); } else pic.append(icon('pencil')); const b = el('button', { className: 'go', title: c.title, onclick: () => open(c.id) }, pic, el('span', { className: 'tx' }, el('b', { textContent: c.title || 'Nuova chat' }), el('span', { textContent: jobs.has(c.id) ? 'Sta disegnando…' : n === 1 ? '1 disegno' : n ? n + ' disegni' : 'Nessun disegno' }))), m = el('button', { className: 'more', ariaLabel: 'Altro: ' + c.title, title: 'Rinomina o elimina', onclick: e => { e.stopPropagation(); menu(m, [['Rinomina', () => rename(li, c)], ['Elimina', () => drop(c, li), true]]); } }, icon('more')); if (c.id === C.id) b.setAttribute('aria-current', 'true'); if (jobs.has(c.id)) b.classList.add('live'); li.append(b, m); return li;
  }
  function rename(li, c) { const i = el('input', { type: 'text', value: c.title, maxLength: 80, ariaLabel: 'Nome della chat' }); let off = false; const end = async ok => { if (off) return; off = true; const t = i.value.trim(); if (ok && t && t !== c.title) { c.title = t; const f = C.id === c.id ? C : jobs.get(c.id)?.chat || await DB.blob('chat/' + c.id).catch(() => null); if (f) { f.title = t; try { await DB.puts({ ['chat/' + c.id]: { id: f.id, title: t, at: f.at, cur: f.cur, msgs: f.msgs, tt: f.tt, auto: f.auto }, ['chats/' + c.id]: { ...c } }); } catch { say('Non riesco a salvare il nome.'); } } head(); } side(); }; i.onblur = () => end(true); i.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); end(true); } else if (e.key === 'Escape') end(false); }; li.replaceChildren(i); i.focus(); i.select(); }
  async function drop(c, li) { if (!await app.ask('Elimino questa chat?', `"${c.title}" e i suoi disegni spariscono da questo browser. Gli stencil che hai salvato o messo in un progetto restano.`, 'Elimina', true)) return; const j = jobs.get(c.id); if (j) { j.chat.gone = true; j.ctl.abort(); } if (C.id === c.id) C.gone = true; try { await DB.puts({ ['chat/' + c.id]: null, ['chats/' + c.id]: null }); } catch { return say('Non riesco a eliminarla. Riprova.'); } list = list.filter(x => x.id !== c.id); drafts.delete(c.id); await leave(li, { fold: true }); if (C.id === c.id) use(blank()); side(); }
  const wide = matchMedia('(min-width:901px)'), phone = matchMedia('(max-width:759px)'); let low = 0; const lift = () => { clearTimeout(low); document.body.classList.add('chats'); }, drawer = v => { if (wide.matches) return; if (v) lift(); else { clearTimeout(low); low = setTimeout(() => document.body.classList.remove('chats'), 320); } $('chat').classList.toggle('side', v); $('ch-tog').setAttribute('aria-expanded', v); };
  swipe($('chat'), $('ch-side'), { can: () => phone.matches, is: () => $('chat').classList.contains('side'), set: v => { shut(); if (v) document.activeElement?.blur?.(); drawer(v); }, lift });
  const seek = v => { $('ch-side').classList.toggle('find', v); $('ch-sq').setAttribute('aria-expanded', v); if (v) $('ch-q').focus(); else if ($('ch-q').value) { $('ch-q').value = ''; side(); } }; $('ch-sq').onclick = () => seek(!$('ch-side').classList.contains('find')); $('ch-x').onclick = () => { drawer(false); seek(false); $('ch-tog').focus({ preventScroll: true }); }; $('ch-gear').onclick = () => { drawer(false); app.settings(); };
  $('ch-tog').onclick = () => { if (!wide.matches) return drawer(!$('chat').classList.contains('side')); const v = $('chat').classList.toggle('noside'); $('ch-tog').setAttribute('aria-expanded', !v); try { localStorage.setItem('pt-chat-side', v ? '0' : '1'); } catch { /* facoltativo */ } };
  try { $('chat').classList.toggle('noside', localStorage.getItem('pt-chat-side') === '0'); } catch { /* facoltativo */ } $('ch-tog').setAttribute('aria-expanded', wide.matches && !$('chat').classList.contains('noside')); $('ch-veil').onclick = () => drawer(false); $('ch-new').onclick = fresh; $('ch-q').oninput = side; $('ch-hand').onclick = () => { drawer(false); board(); };

  /* ---------- menu piccoli ---------- */
  const pop = el('div', { className: 'menu', hidden: true }); pop.setAttribute('role', 'menu'); document.body.append(pop); let by = null; const shut = b => { if (!by) return; const o = by; by = null; pop.hidden = true; o.setAttribute('aria-expanded', 'false'); if (b) o.focus(); };
  function menu(b, items) { if (by === b) return shut(); shut(); by = b; b.setAttribute('aria-expanded', 'true'); pop.replaceChildren(...items.map(([t, f, bad]) => { const q = el('button', { textContent: t, onclick: () => { shut(); f(); } }); q.setAttribute('role', 'menuitem'); if (bad) q.style.color = 'var(--bad)'; return q; })); pop.hidden = false; const r = b.getBoundingClientRect(), h = pop.offsetHeight; pop.style.left = Math.max(6, Math.min(r.left, innerWidth - pop.offsetWidth - 6)) + 'px'; pop.style.top = (r.bottom + h + 8 > innerHeight ? Math.max(6, r.top - h - 4) : r.bottom + 4) + 'px'; pop.querySelector('button')?.focus({ preventScroll: true }); }
  pop.addEventListener('keydown', e => { const l = [...pop.children], i = l.indexOf(document.activeElement); if (e.key === 'ArrowDown') l[(i + 1) % l.length].focus(); else if (e.key === 'ArrowUp') l[(i - 1 + l.length) % l.length].focus(); else if (e.key === 'Escape' || e.key === 'Tab') shut(true); else return; e.preventDefault(); e.stopPropagation(); }); log.addEventListener('scroll', () => { $('ch-down').hidden = log.scrollHeight - log.scrollTop - log.clientHeight < 160; }, { passive: true }); for (const e of [log, $('ch-list')]) for (const t of ['wheel', 'touchmove']) e.addEventListener(t, () => shut(), { passive: true }); addEventListener('resize', () => shut());
  const pops = [['ch-add', 'ch-add-m']], fold = keepOpen => { for (const [b, m] of pops) if (m !== keepOpen) { $(m).hidden = true; $(b).setAttribute('aria-expanded', 'false'); } }; for (const [b, m] of pops) $(b).onclick = () => { const v = $(m).hidden; fold(); $(m).hidden = !v; $(b).setAttribute('aria-expanded', v); };
  addEventListener('pointerdown', e => { if (by && !pop.contains(e.target) && !by.contains(e.target)) shut(); if (!e.target.closest?.('.pop,#ch-add')) fold(); }, true); $('chat').addEventListener('keydown', e => { if (e.key !== 'Escape') return; const o = pops.find(([, m]) => !$(m).hidden); if (o) { fold(); $(o[0]).focus(); } else drawer(false); }); $('ch-down').onclick = () => log.scrollTo({ top: log.scrollHeight, behavior: 'smooth' });

  /* ---------- conversazione ---------- */
  const lastImg = () => C.msgs.filter(m => m.img).pop();
  function pic(b, alt, cls) { const i = el('img', { src: url(b), alt, className: cls || '', decoding: 'async' }), q = el('button', { className: 'pic', ariaLabel: 'Ingrandisci: ' + alt, onclick: () => { $('big').querySelector('img').src = i.src; $('big').querySelector('img').alt = alt; $('big').classList.remove('full'); $('big').showModal(); } }, i); return q; }
  function bubble(m) {
    if (m.who === 'me') return el('article', { className: 'me' }, ...(m.pics?.length ? [el('div', { className: 'pics' }, ...m.pics.map(p => pic(p.blob, p.name || 'Riferimento')))] : []), ...(m.text ? [el('p', { textContent: m.text })] : []), el('div', { className: 'acts' }, el('button', { textContent: 'Riscrivi', title: 'Riporta questo messaggio nella casella', onclick: () => { ta.value = m.text; att = [...(m.pics || [])]; if (m.base && find(m.base)) C.cur = m.base; size(); attach(); ta.focus(); } })));
    const e = el('article', { className: 'ai' }); if (m.img && m.who === 'hand') e.append(el('p', { className: 'cap', textContent: m.text || 'Il tuo disegno' })); if (m.img) e.append(el('div', { className: 'artbox' }, pic(m.img, nameOf(m), 'art'), acts(m))); if (m.vers) e.append(strip(m)); if (m.text && m.who !== 'hand') e.append(el('p', { textContent: m.text }));
    if (m.err) { const q = find(m.to); e.append(el('div', { className: 'err' }, el('p', { textContent: m.err }), el('div', { className: 'acts' }, ...(m.fix ? [el('button', { className: 'main', textContent: m.fix === 'bill' ? 'Come attivare il pagamento' : 'Controlla la chiave', onclick: () => keyBox(null, { message: m.err, fix: m.fix }) })] : []), ...(q ? [el('button', { textContent: 'Riprova', onclick: () => again(q, m) })] : [])))); }
    return e;
  }
  /** Cosa si fa con un disegno: compare passandoci sopra; con le dita sta sotto l'immagine. "Salvato" vale per la versione mostrata, finche' lo stencil e' davvero nella raccolta; un altro clic lo toglie. */
  let shelf = null, just = null; const have = id => !!id && (!shelf || shelf.some(s => s.id === id));
  const kept = m => have(m.sid), tool = (i, t, f, cls = '', tip = t) => el('button', { className: cls, title: tip, ariaLabel: tip, onclick: f }, icon(i), el('span', { textContent: t }));
  function acts(m) {
    const q = find(m.to), d = el('div', { className: 'acts' }, held?.sheet && sheet.over ? tool('brush', 'Metti sul vecchio tatuaggio', () => over(m), 'main') : tool('hand', 'Prova sulla pelle', () => skin(m), 'main'), tool('pencil', 'Ritocca', () => retouch(m), '', 'Ritocca: pennelli, selezioni, livelli e regolazioni'), kept(m) ? saved(m) : tool('save', 'Salva', () => shelve(m), '', 'Salva tra i miei stencil'), tool('print', 'Stampa', () => paper(m), 'opt', 'Stampa a misura'), tool('dl', 'Scarica', () => save(m), 'opt', 'Scarica il PNG'), ...(q ? [tool('redo', '', () => again(q), 'sq', 'Genera un\'altra versione')] : []), more(m)); d.setAttribute('role', 'toolbar'); d.setAttribute('aria-label', 'Cosa farne'); return d;
  }
  /** Il segno di spunta diventa una x quando ci si torna sopra, non appena salvato. */
  function saved(m) { const b = tool('ok', 'Salvato', () => unshelve(m), 'on' + (just === m.sid ? ' just' : ''), 'Togli dai miei stencil'), x = icon('x'); x.classList.add('no'); b.firstChild.after(x); b.onpointerleave = () => { just = null; b.classList.remove('just'); }; return b; }
  /** I quadratini sotto il disegno: originale e ritocchi. Un clic mette quella versione al posto dell'altra. */
  function strip(m) {
    const d = el('div', { className: 'vers' }); d.setAttribute('role', 'group'); d.setAttribute('aria-label', 'Versioni del disegno');
    d.append(...m.vers.map((q, i) => { const n = i ? 'Ritocco ' + i : 'Originale', b = el('button', { title: n, ariaLabel: n, onclick: () => pickVersion(m, i) }, el('img', { src: url((q || m).img), alt: '', decoding: 'async' }), el('span', { textContent: i || 'Originale' })); b.setAttribute('aria-pressed', i === m.v); return b; })); return d;
  }
  async function pickVersion(m, i) { const q = m.vers?.[i]; if (!q) return; const chat = C; try { await decode(q.img); } catch { return say('Questa versione non si apre più.'); } if (!version(m, i)) return; if (C === chat) { const y = log.scrollTop; render(); log.scrollTop = y; nodes.get(m)?.e.querySelectorAll('.vers button')[i]?.focus({ preventScroll: true }); } keep(chat); }
  function more(m) { const b = el('button', { className: 'more sq', ariaLabel: 'Altre azioni', title: 'Altro', onclick: () => menu(b, [...(C.cur !== m.id ? [['Modifica questa versione', () => { C.cur = m.id; attach(); tools(); ta.focus(); keep(C); }]] : []), ['Usa come riferimento', () => ref(m)], ...(find(m.to) ? [['Genera un\'altra versione', () => again(find(m.to))]] : []), ['Porta in un progetto', async () => { const f = await file(m); if (f) app.sendTo(f); }], ...(m.v ? [['Elimina questo ritocco', () => dropRetouch(m), true]] : [])]) }, icon('more')); b.setAttribute('aria-haspopup', 'menu'); b.setAttribute('aria-expanded', 'false'); return b; }
  function waiting(j) { const e = el('article', { className: 'ai wait' }), b = el('div', { className: 'ghost' + (j.view ? ' seen' : '') }); if (j.view) b.append(j.view); b.style.aspectRatio = (j.ratio || '1:1').replace(':', '/'); e.append(b, el('p', { className: 'cap', id: 'ch-clock' })); e.setAttribute('aria-busy', 'true'); return e; }
  const clock = () => { const j = jobs.get(C.id), p = $('ch-clock'); if (j && p) p.textContent = `${j.step} ${Math.round((Date.now() - j.t0) / 1000)} s`; };
  function render() {
    adopt(); const j = jobs.get(C.id), L = lastImg(), out = []; for (const m of C.msgs) { const sig = [m.err, m.cm, m.v, m.vers?.length, C.title, held?.sheet && sheet.over].join('|'); let n = nodes.get(m); if (!n || n.sig !== sig || n.img !== m.img) nodes.set(m, n = { sig, img: m.img, kept: kept(m), e: bubble(m) }); else if (n.kept !== kept(m)) { n.kept = kept(m); const a = n.e.querySelector('.artbox>.acts'), b = acts(m), at = a && [...a.children].indexOf(document.activeElement); if (a) { a.replaceWith(b); if (at >= 0) b.children[at]?.focus({ preventScroll: true }); } } /* cambia solo la riga dei pulsanti: il disegno resta fermo */ n.e.classList.toggle('last', m === L); out.push(n.e); }
    const q = C.msgs.at(-1); app.sky?.busy(!!j); if (j) out.push(waiting(j)); else if (q?.who === 'me') out.push(el('article', { className: 'ai' }, el('div', { className: 'err' }, el('p', { textContent: 'La risposta non è arrivata.' }), el('div', { className: 'acts' }, el('button', { textContent: 'Riprova', onclick: () => again(q) })))));
    if (!C.msgs.length) out.push(welcome()); const keepE = new Set(out); for (const e of [...box.children]) if (!keepE.has(e)) e.remove(); out.forEach((e, i) => { if (box.children[i] !== e) box.insertBefore(e, box.children[i] || null); }); $('ch-main').classList.toggle('new', !C.msgs.length); head(); clock(); attach(); foot(); side(); tools();
  }
  /** Il disegno su cui agiscono i pulsanti a lato: quello scelto, o l'ultimo. */
  const focus = () => (C.cur && find(C.cur)?.img ? find(C.cur) : null) || lastImg() || null;
  function tools() {
    const m = focus(); for (const n of C.msgs) nodes.get(n)?.e.classList.toggle('now', n === m);
    const L = C.msgs.filter(q => q.img), tray = $('ch-tray'), T = L.map(q => q.id + q.v + (q === m)).join() + jobs.has(C.id); tray.hidden = L.length < 2; if (tray.k === T && tray.c === C) return; tray.k = T; tray.c = C; tray.lastElementChild.replaceChildren(...L.map((q, i) => { const b = el('button', { title: nameOf(q), ariaLabel: `Disegno ${i + 1} di ${L.length}`, onclick: () => { C.cur = q.id; attach(); foot(); keep(C); tools(); nodes.get(q)?.e.scrollIntoView({ block: 'center', behavior: calm.matches ? 'auto' : 'smooth' }); } }, el('img', { src: url(q.img), alt: '', decoding: 'async' })); b.setAttribute('aria-pressed', q === m); return b; })); tray.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  const shelve = async m => { const c = await ink(m); if (!c) return; try { const id = await sheet.store(c, nameOf(m), m.cm, m.doc, origin(m)); m.sid = just = id; if (!have(id)) shelf.push({ id, name: nameOf(m), at: Date.now() }); render(); const from = nodes.get(m)?.e.querySelector('.acts .on')?.getBoundingClientRect(), to = $('ch-shelf').querySelector('.ic').getBoundingClientRect(); keep(C);
    if (from?.width && to.width) fly(url(m.img), { left: from.left + from.width / 2 - 24, top: from.top - 54, width: 48, height: 48 }, { left: to.left - 2, top: to.top - 2, width: 22, height: 22 }, { r0: 12, r1: 6 }).then(() => $('ch-shelf').animate([{ scale: 1 }, { scale: 1.04 }, { scale: 1 }], { duration: calm.matches ? 0 : 260 })); shelfN(); toast('Salvato', { act: ['Cartella…', () => app.shelf.move(id)], ms: 4000 }); } catch (x) { console.warn(x); say('Non riesco a salvare: lo spazio del browser potrebbe essere finito.'); } }, ref = m => { addPics([new File([m.img], nameOf(m), { type: m.img.type })]); ta.focus(); };
  /** Da dove viene, per la raccolta: com'e' uscito dall'AI, ritoccato, o disegnato nell'editor. */
  const origin = m => { const o = m.src || (m.who === 'hand' ? 'hand' : 'ai'); return m.v && o !== 'hand' ? 'edit' : o; };
  async function unshelve(m) { try { const s = await sheet.remove(m.sid); just = null; if (!s) return shelfN(); toast('Tolto', { act: ['Annulla', () => sheet.restore(s).catch(x => { console.warn(x); say('Non riesco a rimetterlo.'); })], ms: 5000 }); } catch (x) { console.warn(x); say('Non riesco a toglierlo.'); } }
  /** Chat di prima: sapevano solo che una versione era stata salvata, non in quale stencil. Si cerca per nome; se non c'e' piu', non e' salvata. */
  function adopt() { if (!shelf) return; let n = 0; for (const m of C.msgs) if (m.shelf !== undefined) { const q = m.shelf === (m.v || 0) ? m : m.vers?.[m.shelf], s = q && !q.sid && shelf.filter(s => s.name === nameOf(m) && s.at >= m.at).sort((a, b) => a.at - b.at)[0]; if (s) q.sid = s.id; delete m.shelf; n++; } if (n) keep(C); }
  /** La raccolta e' cambiata, da qui o altrove: numero e "Salvato" si aggiornano. */
  const shelfN = () => sheet.saved().then(l => { shelf = l.map(({ id, name, at }) => ({ id, name, at })); $('ch-shelf-n').textContent = l.length || ''; if (on && pane === 'chat') render(); }).catch(() => {});
  /** I miei stencil: riprenderne uno apre una chat nuova con quel disegno, da provare, ritoccare o cambiare a parole. */
  $('ch-shelf').onclick = () => { drawer(false); library('open'); };
  const head = () => { $('ch-t').textContent = C.msgs.length ? C.title || 'Nuova chat' : ''; };
  function welcome() {
    const card = (t, s, f) => el('button', { onclick: f }, el('b', { textContent: t }), el('span', { textContent: s })), put = t => { ta.value = t; size(); ta.focus(); ta.setSelectionRange(t.length, t.length); }, pick = t => { put(t); $('ch-file').click(); };
    return el('div', { className: 'hello' }, el('h2', { textContent: 'Cosa disegniamo?' }), el('p', { textContent: 'Descrivi il tatuaggio o allega delle immagini. Poi continua a scrivere per cambiarlo.' }), el('div', { className: 'cards' }, card('Da un\'idea', 'Una rondine in volo con una rosa nel becco', () => put('Una rondine in volo con una rosa nel becco, vista di lato')), card('Da una foto', 'Trasformala in uno stencil a linee pulite', () => pick('Trasforma questa foto in uno stencil a linee pulite')), card('Da più disegni', 'Uniscili in un solo tatuaggio', () => pick('Unisci questi disegni in un solo tatuaggio coerente')), card('Dai miei stencil', 'Riprendi un disegno salvato e cambialo', () => library('open'))));
  }

  /* ---------- casella di testo ---------- */
  const size = () => { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 220) + 'px'; foot(); };
  function foot() { const j = jobs.has(C.id), g = $('ch-go'); g.replaceChildren(icon(j ? 'stop' : 'up')); g.setAttribute('aria-label', j ? 'Ferma' : 'Invia'); g.title = j ? 'Ferma' : 'Invia'; g.disabled = !j && !ta.value.trim() && !att.length; ta.placeholder = C.cur && find(C.cur) ? 'Scrivi cosa cambiare, o fai una domanda' : `Descrivi il tatuaggio a ${AI()}`; prefs(); $('ch-link').hidden = !direct() || !!GEM.key(); }
  function attach() {
    const b = C.cur && find(C.cur), chip = (blob, t, x, f, cls = '') => el('div', { className: 'chip ' + cls }, el('img', { src: url(blob), alt: '' }), ...(t ? [el('span', { textContent: t })] : []), el('button', { type: 'button', ariaLabel: x, title: x, onclick: f }, icon('x')));
    $('ch-att').replaceChildren(...(b ? [chip(b.img, 'Modifica questo', 'Parti da un disegno nuovo', () => { C.cur = null; attach(); foot(); tools(); keep(C); ta.focus(); }, 'base')] : []), ...att.map((p, i) => chip(p.blob, '', 'Togli ' + (p.name || 'immagine'), () => { att.splice(i, 1); attach(); foot(); }))); $('ch-att').hidden = !b && !att.length;
  }
  async function addPics(files) { const f = [...files]; if (!f.length) return; const c = C; let bad = 0; for (const x of f) { if (att.length >= MAX) { say(`Puoi allegare fino a ${MAX} immagini.`); break; } try { const { blob } = await light(x); if (C !== c) return; att.push({ blob, name: cut((x.name || 'Immagine').replace(/\.\w+$/, ''), 60) }); } catch { bad++; } } if (bad) say('Non riesco ad aprire questo file. Usa JPG, PNG, WebP o SVG.'); attach(); foot(); }
  const library = how => app.shelf.open({ go: how === 'open' ? 'Riprendi in una chat nuova' : 'Allega', pick: async it => {
    if (how !== 'open') { addPics([new File([await it.blob()], it.name, { type: 'image/png' })]); return ta.focus(); } const f = await app.shelf.full(it); if (C.msgs.length) { stash(); use(blank()); } await bring({ ...f, sid: it.s?.id, src: it.s ? originOf(it.s) : 'file' }, it.name || 'Dai miei stencil', false);
  } });
  ta.oninput = size; ta.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && matchMedia('(pointer:fine)').matches) { e.preventDefault(); send(); } }; $('ch-box').onsubmit = e => { e.preventDefault(); const j = jobs.get(C.id); j ? j.ctl.abort() : send(); }; $('ch-box').onclick = e => { if (e.target === $('ch-box') || e.target.className === 'ch-row') ta.focus(); };
  $('ch-file').onchange = e => { const f = [...e.target.files]; e.target.value = ''; fold(); addPics(f); }; $('ch-lib').onclick = () => { fold(); library(); };
  document.addEventListener('paste', e => { if (!on || pane !== 'chat') return; const f = [...(e.clipboardData?.files || [])].filter(f => /^image\//.test(f.type)); if (!f.length) return; if (document.querySelector('dialog[open]')) return; e.preventDefault(); addPics(f); });
  let over0 = 0; const zone = $('ch-main'); zone.addEventListener('dragenter', e => { if (![...(e.dataTransfer?.types || [])].includes('Files')) return; e.preventDefault(); over0++; zone.classList.add('drop'); }); zone.addEventListener('dragleave', () => { if (over0 && !--over0) zone.classList.remove('drop'); }); zone.addEventListener('dragover', e => e.preventDefault()); zone.addEventListener('drop', e => { e.preventDefault(); over0 = 0; zone.classList.remove('drop'); addPics(e.dataTransfer.files); });

  /* ---------- impostazioni: tutte facoltative ---------- */
  const optSave = () => { try { localStorage.setItem('pt-pref', JSON.stringify(O)); } catch { /* facoltativo */ } opts(); foot(); }, reset = () => { O = { ...free(), size: O.size }; optSave(); };
  /** Accanto alla casella compaiono solo le preferenze accese, da togliere con un tocco. */
  function prefs() { const l = [...O.styles.map(i => STYLES[i][0]), ...(direct() && O.ratio !== 'auto' ? [$('ch-ratio').querySelector(`[value="${O.ratio}"]`).textContent] : [])]; $('ch-pref').textContent = l.join(', ') || 'Carta bianca'; }
  function opts() { [...$('ch-style').children].forEach((b, i) => b.setAttribute('aria-pressed', O.styles.includes(i))); $('ch-ratio').value = O.ratio; $('ch-size').value = O.size; $('pf-key').hidden = $('pf-two').hidden = !direct(); $('pf-who').textContent = AI(); $('pf-reset').disabled = !O.styles.length && O.ratio === 'auto'; const s = GEM.spent(); $('ch-cost').textContent = `Circa ${usd(GEM.price(O.size))} a immagine.${s.n ? ` Questo mese: ${s.n}, circa ${usd(s.usd)}.` : ''}`; $('ch-key').textContent = GEM.key() ? 'Chiave e spesa' : 'Collega la chiave'; }
  $('ch-style').append(...STYLES.map(([t], i) => el('button', { type: 'button', textContent: t, onclick: () => { O.styles = O.styles.includes(i) ? O.styles.filter(x => x !== i) : [...O.styles, i].slice(-2); optSave(); } }))); $('ch-ratio').onchange = e => { O.ratio = e.target.value; optSave(); }; $('ch-size').onchange = e => { O.size = e.target.value; optSave(); }; $('pf-reset').onclick = reset;
  $('ch-set').onclick = () => { opts(); $('prefs').showModal(); }; $('prefs-no').onclick = () => $('prefs').close(); $('prefs').onclick = e => { if (e.target === $('prefs')) $('prefs').close(); }; $('ch-key').onclick = () => { $('prefs').close(); keyBox(); }; $('ch-link-b').onclick = () => keyBox();

  /* ---------- invio e risposta ---------- */
  function compose() { let text = ta.value.trim(); if (!text && !att.length) return null; if (!text) text = C.cur && find(C.cur) ? 'Modifica il disegno seguendo questi riferimenti.' : att.length > 1 ? 'Unisci questi disegni in un solo tatuaggio coerente.' : 'Trasforma questa immagine in uno stencil.'; return { id: uid(), who: 'me', at: Date.now(), text, pics: att, base: C.cur && find(C.cur) ? C.cur : null, o: { ...O, styles: [...O.styles] } }; }
  const post = q => { C.msgs.push(q); C.at = q.at; C.title ||= titleOf(q.text); ta.value = ''; att = []; drafts.delete(C.id); size(); };
  function send() { if (jobs.has(C.id)) return say('Aspetta la risposta, oppure fermala.'); if (direct() && !GEM.key() && (ta.value.trim() || att.length)) return keyBox(send); const q = compose(); if (!q) return ta.focus(); fold(); post(q); run(C, q); bottom(); }
  function again(q, bad) { if (jobs.has(C.id)) return; if (direct() && !GEM.key()) return keyBox(() => again(q, bad)); if (bad) C.msgs = C.msgs.filter(m => m !== bad); run(C, q); bottom(); }
  async function run(chat, q) {
    const j = { chat, ctl: new AbortController(), t0: Date.now(), step: `${AI()} sta lavorando…`, ratio: null, view: null }, end = setTimeout(() => j.ctl.abort(new DOMException('tempo', 'TimeoutError')), 240000), tick = setInterval(clock, 1000), show = () => { if (C === chat) { render(); } else side(); }; let m;
    try {
      jobs.set(chat.id, j); const base = q.base && chat.msgs.find(x => x.id === q.base && x.img), pics = []; if (base) pics.push(await light(base.img)); for (const p of q.pics || []) pics.push(await light(p.blob)); if (direct()) j.ratio = q.o.ratio && q.o.ratio !== 'auto' ? q.o.ratio : base ? GEM.nearest(pics[0].w, pics[0].h) : null; show(); if (C === chat) bottom(); keep(chat); j.ctl.signal.throwIfAborted();
      const a = await (direct() ? gemini : claude)(chat, q, pics, base, j); if (a.blob) { let ok = false; try { const i = await decode(a.blob); ok = i.naturalWidth > 0; } catch { /* rovinata */ } if (!ok) throw Object.assign(new Error('L\'immagine ricevuta non si apre. Riprova.'), { plain: true }); }
      m = { id: uid(), who: 'ai', to: q.id, at: Date.now(), text: a.text || '', ...(a.blob ? { img: a.blob } : {}), ...(a.svg ? { svg: a.svg } : {}), ...(a.blob && base?.cm ? { cm: base.cm } : {}) }; if (a.blob) chat.cur = m.id;
    } catch (x) { if (!x.plain && !j.ctl.signal.aborted) console.warn(x); m = { id: uid(), who: 'ai', to: q.id, at: Date.now(), err: j.ctl.signal.reason?.name === 'TimeoutError' ? `${AI()} non ha finito in 4 minuti.` : j.ctl.signal.aborted ? direct() ? 'Fermato. Google può aver già contato l\'immagine.' : 'Fermato.' : x.plain ? x.message : 'Il disegno non è riuscito.', ...(x.fix ? { fix: x.fix } : {}) }; }
    clearInterval(tick); clearTimeout(end); jobs.delete(chat.id); chat.msgs = chat.msgs.filter(x => !(x.err && x.to === q.id)); chat.msgs.push(m); chat.at = m.at; const down = log.scrollHeight - log.scrollTop - log.clientHeight < 260; show(); keep(chat).then(() => m.err || name(chat));
    if (C === chat && down) { const e = nodes.get(m)?.e, i = e?.querySelector('img'); try { await i?.decode(); } catch { /* si vede comunque */ } log.scrollTo({ top: log.scrollHeight, behavior: 'smooth' }); } if (!on || pane !== 'chat') app.hint?.(m.err ? 'Il disegno in chat non è riuscito.' : 'La risposta è pronta nello Studio stencil.');
  }
  const b64 = f => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.onerror = () => no(r.error); r.readAsDataURL(f); });
  async function gemini(chat, q, pics, base, j) { const p = []; for (const x of pics) p.push({ type: x.blob.type, data: await b64(x.blob) }); return GEM.draw(wording(chat, q), p, { ratio: j.ratio, size: q.o.size || '2K' }, j.ctl.signal); }

  /* ---------- Claude, solo nell'artefatto ---------- */
  const RULES = `Sei un tatuatore esperto e un bravo illustratore vettoriale. Disegni stencil pronti da tatuare.
Se il messaggio è solo una domanda o chiede consigli, rispondi a parole in italiano, in poche righe. Altrimenti rispondi SOLO con un documento SVG, senza spiegazioni: <svg viewBox="0 0 1000 1000"> ... </svg>.
Regole del disegno:
- Il soggetto riempie il foglio, con almeno 40 unità di margine. Composizione da tatuaggio: un punto focale chiaro, una sagoma leggibile da lontano, forme che si incastrano.
- Prima decidi proporzioni e punti chiave (posa, prospettiva, dove passa ogni contorno), poi traccia. Anatomia e simmetrie corrette, curve di Bézier ampie e pulite, niente linee spezzate o aperte per sbaglio.
- Contorni con stroke #0c0c0f, stroke-linejoin e stroke-linecap round. Tre spessori: contorno esterno 9-12, interno 5-7, dettagli 2-4.
- Dai fill="#fff" alle forme che stanno davanti, così coprono quelle dietro: il bianco diventerà pelle. Disegna dal fondo verso il primo piano.
- Ombre: segna solo dove finiscono, con linee sottili tratteggiate (stroke-dasharray "17 10") per quelle scure e a puntini (stroke-dasharray "0 12", stroke-width 3.5) per quelle leggere. Il nero pieno si indica con il contorno. Niente sfumature, filtri, sfondo, cornici o firme. Niente testo, a meno che sia richiesto.
- Almeno 60 elementi se il soggetto è complesso; usa <g transform> per ripetere petali, squame e motivi.`;
  let ask = null; const ready = async () => { if (ask) return ask; try { ask = window.claude?.use ? await window.claude.use('sample') : null; } catch { ask = null; } return ask; };
  const plain = t => Object.assign(new Error(t), { plain: true }), paintSvg = async v => { const i = await decode(new Blob([v], { type: 'image/svg+xml' })), c = canvas(A, A), x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, A, A); x.drawImage(i, 0, 0, A, A); return c; };
  async function claude(chat, q, pics, base, j) {
    const s = await ready(); if (!s) throw plain('Claude non è disponibile in questa vista. Dal pulsante + puoi usare Gemini.'); let lim = {}; try { lim = await s.limits(); } catch { /* senza immagini */ } const svg = base?.svg, send = (svg ? pics.slice(1) : pics); if (send.length && !lim.images) throw plain('Qui l\'AI non può leggere immagini. Dal pulsante + puoi usare Gemini.');
    let last = 0, busy = false; const show = async t => { if (busy || Date.now() - last < 900) return; busy = true; last = Date.now(); try { const v = readSvg(t); if (v) { j.view = await paintSvg(v); if (C === chat && jobs.has(chat.id)) render(); } } catch { /* pezzo a meta' */ } busy = false; };
    try {
      const small = []; for (const p of send) small.push((await light(p.blob, 1000)).blob); const out = await s([RULES, svg && `Sorgente SVG del disegno attuale (vale come immagine 1):\n${svg}`, wording(chat, q)].filter(Boolean).join('\n\n'), { modelTier: 'complex', cache: false, signal: j.ctl.signal, ...(small.length ? { images: small } : {}), onText: ({ text: t }) => { const k = (t.match(/<(path|circle|ellipse|line|poly|rect)/g) || []).length; if (k) j.step = `Disegno: ${k} tratti…`; show(t); } });
      const v = readSvg(out.text); if (!v) { const t = out.text.replace(/<[^>]*>/g, '').trim(); if (!t) throw plain('L\'AI non ha restituito un disegno. Prova a descriverlo in modo più semplice.'); return { text: cut(t, 3000) }; } return { blob: await blobOf(await paintSvg(v)), svg: v, text: out.truncated ? 'La risposta si è interrotta: potrebbe mancare qualche dettaglio.' : '' };
    } catch (x) { throw x.plain || j.ctl.signal.aborted ? x : plain(x.code === 'not_granted' ? 'Hai scelto di non usare Claude qui.' : x.code === 'rate_limited' ? 'Hai raggiunto il limite del tuo piano per ora. Riprova più tardi.' : 'Il disegno non è riuscito.'); }
  }

  /* ---------- chiave ---------- */
  let then = null, trying = null;
  function keyBox(next, err) {
    const s = GEM.spent(), has = !!GEM.key(); $('key-in').value = ''; $('key-in').placeholder = has ? 'Chiave già salvata' : ''; $('key-no-key').hidden = !has; $('key-steps').open = !has || err?.fix === 'bill'; $('key-n').textContent = err ? err.message : ''; $('key-n').className = err ? 'note bad' : 'note';
    $('key-spent').textContent = s.n ? `Questo mese: ${s.n} ${s.n === 1 ? 'immagine' : 'immagini'}, circa ${usd(s.usd)}. È una stima di questo browser: la spesa vera è in Google AI Studio.` : ''; then = next || null; $('key').showModal(); if (!has) $('key-in').focus();
  }
  $('key').onclose = () => { trying?.abort(); trying = null; opts(); foot(); };
  $('key-form').onsubmit = async e => {
    e.preventDefault(); if (trying) return; const k = $('key-in').value.replace(/\s+/g, ''), tell = (t, bad) => { $('key-n').textContent = t; $('key-n').className = bad ? 'note bad' : 'note'; }; if (!k) return GEM.key() ? $('key').close() : (tell('Incolla la chiave.', true), $('key-in').focus());
    if (/[^\x21-\x7e]/.test(k)) return tell('Questa non sembra una chiave: contiene caratteri non validi.', true); const old = GEM.key(), me = trying = new AbortController(); $('key-ok').disabled = true; tell('Provo la chiave…'); const kept = GEM.setKey(k);
    try { await GEM.check(me.signal); const go = then; $('key').close(); say(kept ? 'Gemini è collegato.' : 'Gemini è collegato, ma questo browser non conserva la chiave: vale finché la pagina è aperta.'); go?.(); }
    catch (x) { GEM.setKey(old); if (!me.signal.aborted) tell(x.plain ? x.message : 'Prova non riuscita. Riprova.', true); } finally { $('key-ok').disabled = false; if (trying === me) trying = null; }
  };
  $('key-no').onclick = () => $('key').close(); $('key-no-key').onclick = () => { GEM.setKey(''); $('key').close(); say('Chiave rimossa da questo browser.'); };

  /* ---------- cosa si fa con un disegno ---------- */
  const file = async m => { const c = await ink(m); return c && new File([await blobOf(c)], nameOf(m) + '.png', { type: 'image/png' }); };
  async function save(m) { const f = await file(m); if (f && await app.download(f.name, f)) say('Scaricato: PNG con sfondo trasparente.'); }
  /** Sulla pelle: una nuova versione prende il posto di quella provata prima dalla stessa chat, se e' ancora li'. */
  async function skin(m) { const c = await ink(m), f = c && await file(m), chat = C; if (!f) return; const h = held?.id === chat.id && held.art && app.art(held.art) === held.obj ? held : null, there = h && app.S.layers.some(l => l.art === h.art); app.view('edit'); const id = await app.addArt(f, nameOf(m), { swap: there ? h.art : null, px: m.cm ? c.width / m.cm : null }); if (!id) return; if (C === chat) held = { id: chat.id, art: id, obj: app.art(id) }; app.hint(!app.ph ? 'Stencil pronto: ora carica la foto del cliente.' : there ? 'Ha preso il posto della versione di prima. Con la freccia indietro torni a prima.' : 'Stencil sulla pelle: spostalo e ingrandiscilo.'); }
  let sizing = null; async function paper(m) { const c = await ink(m); if (!c) return; sizing = { m, c, chat: C }; $('wide-cm').value = m.cm ? nf(m.cm) : ''; $('wide-n').textContent = ''; tall(); $('wide').showModal(); $('wide-cm').focus(); $('wide-cm').select(); }
  const cmIn = () => parseFloat($('wide-cm').value.replace(',', '.')), tall = () => { const v = cmIn(), { c } = sizing; $('wide-h').textContent = v > 0 ? `alto ${nf(v * c.height / c.width)} cm` : ''; }; $('wide-cm').oninput = tall; $('wide-no').onclick = () => $('wide').close();
  $('wide-f').onsubmit = e => { e.preventDefault(); const v = cmIn(), { m, c, chat } = sizing; if (!(v >= .5 && v <= 100)) { $('wide-n').textContent = 'Scrivi una larghezza fra 0,5 e 100 cm.'; return $('wide-cm').focus(); } m.cm = v; keep(chat); $('wide').close(); app.openPrint('art', { art: c, w: v, h: v * c.height / c.width, name: nameOf(m), sized: true }); };
  /** Un disegno portato in chat dall'utente: ritocco a mano, stencil della Prova, foglio. */
  async function bring(o, text, kept, chat = C) { const m = { id: uid(), who: 'hand', at: Date.now(), text, name: o.name || '', img: await blobOf(o.canvas), cm: o.cm || null, ...(o.doc ? { doc: o.doc } : {}), ...(o.sid ? { sid: o.sid } : {}), ...(o.src ? { src: o.src } : {}), kept }; chat.msgs.push(m); chat.cur = m.id; chat.at = m.at; if (kept) chat.title ||= titleOf(o.name); if (chat === C) { render(); bottom(); } if (kept) await keep(chat); return m; }
  /** Ritocco: ogni volta che si salva dall'editor nasce una versione, con i suoi livelli, fra i quadratini sotto il disegno. I salvataggi della stessa seduta aggiornano la stessa. */
  async function retouch(m) {
    const chat = C; if (retouch.on) return; retouch.on = true; say('Apro l\'editor…', 0); let mine = false; const back = () => { if (C !== chat) { stash(); use(chat); } show('chat'); decode(m.img).catch(() => {}).then(() => new Promise(requestAnimationFrame)).then(() => { if (C === chat) nodes.get(m)?.e.scrollIntoView({ block: 'nearest' }); }); }; // con i quadratini e i pulsanti in vista
    try { await sheet.edit({ img: m.img, doc: m.doc, name: nameOf(m), cm: m.cm, skin: () => skin(m), done: async (r, quiet) => { if (r) { const q = { img: r.blob, doc: r.doc, cm: r.cm || m.cm || null }; if (mine) give(m, q); else addVersion(m, q); mine = true; chat.at = Date.now(); if (!chat.gone) await keep(chat); } if (quiet) return; back(); if (r) say('Ritocco salvato'); } }); show('sheet'); say(''); } catch (x) { console.warn(x); say('Non riesco ad aprire questo disegno nell\'editor.'); } retouch.on = false;
  }
  async function dropRetouch(m) { if (!await app.ask('Elimino questo ritocco?', 'Sparisce solo questa versione, con i suoi livelli. L\'originale e gli altri ritocchi restano.', 'Elimina', true)) return; dropVersion(m); render(); keep(C); }
  async function over(m) { const c = await ink(m); if (!c) return; const b = held.box; show('sheet'); await sheet.drop(c, nameOf(m), b); }
  function show(p) { pane = p; $('chat').hidden = p !== 'chat'; $('st-ed').hidden = p !== 'sheet'; if (on) sheet.show(p === 'sheet'); document.body.classList.toggle('sheet', p === 'sheet' && on); if (p === 'chat' && on) { load(); render(); shelfN(); } }
  const board = async () => { await sheet.sheet(); show('sheet'); };
  $('big-no').onclick = () => $('big').close(); $('big').onclick = e => { if (e.target.tagName === 'IMG') $('big').classList.toggle('full'); else $('big').close(); }; $('big').onclose = () => setTimeout(() => { if (!$('big').open) $('big').querySelector('img').removeAttribute('src'); }, 300);

  app.sheet = board; app.closeSheet = () => show('chat'); app.onSheet = () => pane === 'sheet'; app.newChat = () => { show('chat'); fresh(); };
  /** Dal foglio alla chat. o: il disegno, o null se e' vuoto; cover: il risultato deve tornare sul foglio del cover-up. */
  app.toChat = async (o, cover) => { if (o || cover) { stash(); use(blank()); if (cover) held = { id: C.id, sheet: true, box: o?.box || null }; } show('chat'); if (o) await bring(o, 'Dal foglio', false); ta.focus(); };
  /** Uno stencil gia' sulla pelle: si modifica in chat e il risultato prende il suo posto. */
  app.artToChat = async id => { const a = app.art(id); if (!a) return; app.view('studio'); stash(); use(blank()); held = { id: C.id, art: id, obj: a }; show('chat'); await bring({ canvas: a.canvas, name: a.name || 'Stencil', src: 'file', sid: /^s:(s[a-z0-9]+):/.exec(a.from)?.[1] }, 'Lo stencil che è sulla pelle', false); ta.focus(); };
  app.drawing = () => jobs.size > 0; app.flush = () => sheet.saved && app.flushSheet(); app.chats = async () => (await DB.list('chats/').catch(() => [])).length; app.reloadChats = () => { load.p = null; return load(); };
  opts(); foot();
  return { shelf: shelfN, show(v) { on = v; if (v) show('chat'); else { sheet.show(false); document.body.classList.remove('sheet'); } shut(); fold(); }, get chat() { return C; }, get list() { return list; }, get jobs() { return jobs; }, get pane() { return pane; }, open, fresh, wording: q => wording(C, q) };
}

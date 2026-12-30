// «Segnala un problema»: chi prova Calco scrive cosa non va, qui si aggiungono versione e dispositivo. Non parte niente da solo e non si allega nessuna foto.
/** Indirizzo pubblico del modulo che raccoglie le segnalazioni. Vuoto: resta solo Condividi o Copia. */
export const FORM = 'https://jazzy-litter-03d.notion.site/44649ec6940a818f957bf396641bff96?pvs=105';
export const HOW = [['alta', 'Mi ferma'], ['media', 'Mi rallenta'], ['bassa', 'Con calma']];
/** Dispositivo in parole: 'iPhone, Safari', 'Windows, Chrome'. touch: punti di tocco, perche' un iPad si presenta come un Mac. */
export function device(ua = '', touch = 0) {
  const os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) || /Macintosh/.test(ua) && touch > 1 ? 'iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Macintosh/.test(ua) ? 'Mac' : /Linux|CrOS/.test(ua) ? 'Linux' : 'altro sistema';
  const b = /Edg(A|iOS)?\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : 'altro browser'; return `${os}, ${b}`;
}
/** Il testo da mandare, su una riga sola: nel modulo la casella non tiene gli a capo. */
export function report({ text, how, ver, dev, w, h, app }) {
  const t = text.trim().replace(/\s*\n+\s*/g, ' / ').replace(/\s+/g, ' ').slice(0, 1500), u = HOW.find(([k]) => k === how)?.[1] || HOW[1][1]; return `${t} [${u} · Calco ${ver} · ${dev} · ${w}×${h}${app ? ' · installato' : ''}]`;
}
export const version = () => document.querySelector('meta[name=calco-versione]')?.content || 'di prova';

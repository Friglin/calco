// Scorciatoie scelte dall'utente. Solo calcoli: come si scrive una combinazione, quali si possono usare, chi la perde quando passa a un altro comando.
// Mappa salvata: { id del comando: { k: combinazione nuova, o '' se tolta, was: quella di partenza } }. Ci sono solo i comandi cambiati.
const MOD = ['Ctrl', 'Alt', 'Maiusc'], PLACE = { Semicolon: 'Ò', Quote: 'À' };
/** 'Maiusc+Ctrl+c' -> 'Ctrl+Maiusc+C'. */
export function norm(s) { let r = String(s || ''), m = []; for (let g; (g = /^(Ctrl|Alt|Maiusc)\+(?=.)/.exec(r)); r = r.slice(g[0].length)) m.push(g[1]); return r ? [...MOD.filter(k => m.includes(k)), r.length === 1 ? r.toUpperCase() : r].join('+') : ''; }
/** La combinazione premuta, o '' se e' solo Ctrl, Alt o Maiusc (o AltGr, che serve a scrivere). */
export function pressed(e) {
  if (/^(Control|Shift|Alt|Meta|AltGraph|Dead|CapsLock)$/.test(e.key) || e.getModifierState?.('AltGraph')) return '';
  const c = e.code || '', k = /^[a-z]$/i.test(e.key) ? e.key : /^Key[A-Z]$/.test(c) ? c[3] : /^Digit\d$/.test(c) ? c[5] : PLACE[c] || (e.key === ' ' ? 'Spazio' : e.key);
  return norm((e.ctrlKey || e.metaKey ? 'Ctrl+' : '') + (e.altKey ? 'Alt+' : '') + (e.shiftKey ? 'Maiusc+' : '') + k);
}
const BROWSER = /^(Ctrl\+(Maiusc\+)?[NTWQ]|F11|F12)$/, FIXED = /^Ctrl\+[ZV]$/;
/** Perche' una combinazione non si puo' usare, o ''. tool: uno strumento, che vuole una lettera sola. */
export function refuse(s, tool) {
  const g = /^((?:(?:Ctrl|Alt|Maiusc)\+)*)(.+)$/.exec(s); if (!g) return 'Premi una lettera, da sola o con Ctrl.'; const ctrl = /Ctrl/.test(g[1]), letter = /^[A-Z]$/.test(g[2]);
  if (tool) return !g[1] && letter ? '' : 'Per uno strumento serve una lettera sola. Con Maiusc si passa agli altri del gruppo.';
  if (BROWSER.test(s)) return 'Questa la usa il browser: scegline un\'altra.'; if (FIXED.test(s)) return 'Annulla e Incolla restano ferme: scegline un\'altra.';
  if (/Alt/.test(g[1]) && !ctrl) return 'Con Alt serve anche Ctrl.'; if (letter || /^F([1-9]|10)$/.test(g[2])) return ''; return ctrl && g[2].length === 1 ? '' : 'Usa una lettera, un tasto da F1 a F10 oppure Ctrl con un altro tasto.';
}
/** La scorciatoia in vigore per un comando { id, k: quella di partenza }. */
export const now = (M, c) => M[c.id] ? M[c.id].k : norm(c.k);
/** Da' la combinazione s al comando id ('' la toglie). Ritorna { map, lost: id di chi l'ha persa }. */
export function assign(M, list, id, s) {
  const n = { ...M }, lost = [], start = k => norm(list.find(c => c.id === k)?.k) || M[k]?.was || '', set = (k, v) => { const w = start(k); if (v === w) delete n[k]; else n[k] = { k: v, was: w }; };
  if (s) for (const k of new Set([...list.map(c => c.id), ...Object.keys(M)])) if (k !== id && (M[k] ? M[k].k : start(k)) === s) { set(k, ''); lost.push(k); }
  set(id, s); return { map: n, lost };
}
/** Cosa fare di una combinazione: { id } da eseguire, 'mute' se era di un comando che ora ne ha un'altra, null se vale quella di sempre. Gli strumenti li legge l'editor. */
export function find(M, s) { if (!s) return null; let mute = null; for (const [id, v] of Object.entries(M)) if (!id.startsWith('tool/')) { if (v.k === s) return { id }; if (v.was === s) mute = 'mute'; } return mute; }
/** Mappa letta dal browser. */
export function tidyKeys(o) { const n = {}, used = new Set(); for (const [id, v] of Object.entries(o && typeof o === 'object' && !Array.isArray(o) ? o : {}).slice(0, 400)) { if (id.length > 120 || typeof v?.k !== 'string' || typeof v.was !== 'string' || v.was.length > 24) continue; const k = norm(v.k), was = norm(v.was); if (k === was || k && (refuse(k, id.startsWith('tool/')) || used.has(k))) continue; if (k) used.add(k); n[id] = { k, was }; } return n; }

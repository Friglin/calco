// Controlli sui dati del cliente: cosa manca e cosa e' scritto male. Senza interfaccia.
/** Telefono: solo cifre, con un + davanti per il prefisso. Spazi, punti e trattini incollati si tolgono. */
export const digits = s => { const t = String(s || '').trim(), n = t.replace(/\D/g, ''); return (t.startsWith('+') ? '+' : '') + n; };
/** Ritorna [] se va bene, altrimenti i campi da correggere con il motivo: [[campi], testo]. */
export function check({ first = '', last = '', phone = '', mail = '', date = '' }, now = new Date()) {
  const out = [], letter = s => /\p{L}/u.test(s), n = digits(phone).replace('+', '').length, no = ['first', 'last'].filter(k => !letter({ first, last }[k]));
  if (no.length) out.push([no, no.length > 1 ? 'Servono nome e cognome.' : no[0] === 'first' ? 'Manca il nome del cliente.' : 'Manca il cognome del cliente.']);
  if (!phone.trim() && !mail.trim()) out.push([['phone', 'mail'], 'Serve almeno un recapito: telefono o email.']);
  if (phone.trim() && (n < 6 || n > 15)) out.push([['phone'], 'Controlla le cifre del telefono.']);
  if (mail.trim() && !/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;.]{2,}$/.test(mail.trim())) out.push([['mail'], 'Controlla come è scritta l\'email.']);
  if (date && !(+date.slice(0, 4) >= 2000 && +date.slice(0, 4) <= now.getFullYear() + 5)) out.push([['date'], 'Controlla l\'anno dell\'appuntamento.']);
  return out;
}
/** L'appuntamento detto a parole, da "2027-01-14": { text, soon: oggi o domani, past }. L'anno c'e' solo se non e' quello in corso. */
export function when(date, now = new Date()) {
  const [y, m, d] = date.split('-').map(Number), t = new Date(y, m - 1, d), n = Math.round((Date.UTC(y, m - 1, d) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 864e5), say = t.toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'long', ...(y === now.getFullYear() ? {} : { year: 'numeric' }) });
  return { text: n === 0 ? 'Appuntamento oggi' : n === 1 ? 'Appuntamento domani' : n < 0 ? `Era il ${say}` : `Appuntamento: ${say}`, soon: n === 0 || n === 1, past: n < 0 };
}

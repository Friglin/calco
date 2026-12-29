// Controlli sui dati del cliente: cosa manca e cosa e' scritto male. Senza interfaccia.
/** Telefono: solo cifre, con un + davanti per il prefisso. Spazi, punti e trattini incollati si tolgono. */
export const digits = s => { const t = String(s || '').trim(), n = t.replace(/\D/g, ''); return (t.startsWith('+') ? '+' : '') + n; };
/** Ritorna [] se va bene, altrimenti i campi da correggere con il motivo: [[campi], testo]. */
export function check({ first = '', last = '', phone = '', mail = '' }) {
  const out = [], letter = s => /\p{L}/u.test(s), n = digits(phone).replace('+', '').length, no = ['first', 'last'].filter(k => !letter({ first, last }[k]));
  if (no.length) out.push([no, no.length > 1 ? 'Servono nome e cognome del cliente.' : no[0] === 'first' ? 'Manca il nome del cliente.' : 'Manca il cognome del cliente.']);
  if (!phone.trim() && !mail.trim()) out.push([['phone', 'mail'], 'Serve almeno un recapito: telefono o email.']);
  if (phone.trim() && (n < 6 || n > 15)) out.push([['phone'], 'Il telefono non sembra giusto: controlla le cifre.']);
  if (mail.trim() && !/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;.]{2,}$/.test(mail.trim())) out.push([['mail'], 'L\'email non sembra giusta: controllala.']);
  return out;
}

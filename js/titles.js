// Titoli delle chat: un riassunto di poche parole scritto dall'AI, al posto del primo messaggio. Solo calcoli, niente rete.
const cut = (t, k) => t.length > k ? t.slice(0, k - 1).trimEnd() + '…' : t, one = t => (t || '').replace(/\s+/g, ' ').trim();
/** Il titolo provvisorio: l'inizio di quello che e' stato scritto. */
export const titleOf = t => cut(one(t), 48) || 'Nuova chat';
const mine = c => c.msgs.filter(m => m.who === 'me');
/** Serve un titolo nuovo? Dopo la prima risposta e di nuovo dal terzo messaggio, quando si capisce meglio di cosa si parla. Mai se il nome l'ha scelto l'utente. */
export function wants(c) {
  const n = mine(c).length; if (!n || !c.msgs.some(m => m.who === 'ai' && !m.err)) return false;
  const ours = !c.title || c.title === 'Nuova chat' || c.title === c.auto || c.msgs.some(m => titleOf(m.text) === c.title || (m.name && titleOf(m.name) === c.title)); return ours && (!c.tt || (c.tt < 3 && n >= 3));
}
/** La richiesta: le ultime battute, la prima compresa. */
export function ask(c) {
  const l = c.msgs.filter(m => !m.err && one(m.text)), k = l.length > 13 ? [l[0], ...l.slice(-12)] : l;
  return `Questa è una conversazione in cui si crea il disegno di un tatuaggio.${c.msgs.some(m => m.who === 'ai' && m.img) ? ' L\'immagine, se c\'è, è l\'ultimo disegno.' : ''} Scrivi un titolo in italiano, da 2 a 5 parole, che dica di cosa parla: il soggetto e, se conta, lo stile o la zona del corpo. Non ripetere le frasi della conversazione, non usare le parole "stencil", "tatuaggio", "disegno" o "chat" se non servono a capire. Esempi: Rondine con rosa, Scritta No Love con occhio, Leone geometrico sulla spalla. Rispondi solo con il titolo.\n\nConversazione:\n${k.map(m => `${m.who === 'me' ? 'Utente' : 'AI'}: ${cut(one(m.text), 400)}`).join('\n')}`;
}
/** Ripulisce la risposta: una riga, senza virgolette, segni e punto finale. Vuoto se non e' un titolo. */
export function neat(t) {
  const s = one((t || '').trim().split('\n')[0].replace(/[*_#`<>]/g, '')).replace(/^titolo\s*:\s*/i, '').replace(/^["'“”«»‘’\s]+|["'“”«»‘’\s.]+$/g, ''); return !s || s.length > 70 ? '' : cut(s[0].toUpperCase() + s.slice(1), 48);
}

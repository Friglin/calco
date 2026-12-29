// Gemini collegato direttamente, con la chiave personale di chi usa l'app. La chiave sta solo in questo browser e viaggia solo verso Google.
// Funziona dal sito dell'app: una pagina aperta su claude.ai non puo' contattare Google.
const HOST = 'https://generativelanguage.googleapis.com/v1beta/models/', KEY = 'pt-gemini', SPENT = 'pt-gemini-spesa';
/** Dal preferito alla riserva, usata se Google ritira il primo. usd: prezzo di listino per immagine, dicembre 2026. */
export const MODELS = [{ id: 'gemini-nano-banana-3', usd: { '1K': .0336, '2K': .0504 } }, { id: 'gemini-3.1-flash-image', usd: { '1K': .067, '2K': .101 } }];
export const RATIOS = ['1:1', '2:3', '3:2', '9:16', '16:9'];
const val = r => { const [a, b] = r.split(':'); return a / b; };
/** Il formato piu' vicino a quello di un disegno, per modificarlo senza deformarlo. */
export const nearest = (w, h) => RATIOS.reduce((a, b) => Math.abs(Math.log(w / h / val(b))) < Math.abs(Math.log(w / h / val(a))) ? b : a);
const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); return true; } catch { return false; } } };
let mem = null; // se il browser non conserva i dati, la chiave vale finche' la pagina resta aperta
export const key = () => mem ?? store.get(KEY) ?? '';
/** Ritorna false se la chiave non resta salvata dopo la chiusura della pagina. */
export function setKey(k) { mem = k || ''; return store.set(KEY, k || null); }

export const request = (text, pics, { ratio, size }) => ({ contents: [{ role: 'user', parts: [...pics.map(({ type, data }) => ({ inlineData: { mimeType: type, data } })), { text }] }], generationConfig: { responseModalities: ['TEXT', 'IMAGE'], imageConfig: { ...(ratio ? { aspectRatio: ratio } : {}), imageSize: size } } });
const fail = (message, more) => Object.assign(new Error(message), { plain: true }, more);
/** Da una risposta di errore di Google a una frase utile. fix 'key' apre la chiave, 'bill' il pagamento, retry: vale la pena riprovare. */
export function explain(status, body) {
  const e = body?.error || {}, m = String(e.message || ''), why = (e.details || []).map(d => d.reason).filter(Boolean).join(' ');
  if (/API_KEY_INVALID|API key not valid|API key expired/i.test(why + m) || status === 401) return fail('Google non riconosce la chiave. Controlla di averla copiata tutta.', { fix: 'key' });
  if (/leaked|compromised/i.test(m)) return fail('Google ha bloccato questa chiave perché risulta diffusa in rete. Creane una nuova.', { fix: 'key' });
  if (/free_tier/i.test(m) || /billing|prepay|credit|spend/i.test(m) && !/check your plan and billing details/i.test(m)) return fail(/free_tier/i.test(m) ? 'La chiave funziona, ma le immagini richiedono il pagamento attivo in Google AI Studio.' : 'Il credito o il limite di spesa di Google AI Studio è esaurito.', { fix: 'bill' });
  if (status === 403) return fail('Google rifiuta questa chiave: può essere limitata ad altri siti, o Gemini può non essere attivo nel progetto.', { fix: 'key' });
  if (status === 404) return fail('Il modello di Gemini non è più disponibile.', { gone: true });
  if (status === 429) return fail('Hai raggiunto il limite di richieste di Google. Riprova tra un minuto; se continua, controlla il credito in Google AI Studio.');
  if (status >= 500) return fail('Gemini in questo momento non risponde. Riprova tra poco.', { retry: true });
  if (status === 400 && /location/i.test(m)) return fail('Gemini non è disponibile dal Paese in cui ti trovi.');
  return fail(`Google ha rifiutato la richiesta${status ? ` (${status})` : ''}. Prova a cambiare la descrizione.`);
}
/** La risposta: { type, data, text }, senza type e data se Gemini risponde solo a parole. Le prove del ragionamento (thought) si scartano. */
export function reply(r) {
  const c = r?.candidates?.[0], parts = (c?.content?.parts || []).filter(q => !q.thought), p = parts.filter(q => q.inlineData?.data).pop(), text = parts.filter(q => q.text).map(q => q.text).join('').trim(); if (p) return { type: p.inlineData.mimeType || 'image/png', data: p.inlineData.data, text };
  const why = r?.promptFeedback?.blockReason || c?.finishReason || ''; if (/SAFETY|PROHIBITED|BLOCK|RECITATION|SPII/.test(why)) throw fail('Gemini non disegna questo soggetto per le sue regole. Prova a descriverlo in un altro modo.');
  if (text) return { text }; throw fail('Gemini non ha restituito un\'immagine. Riprova o descrivila in modo più semplice.');
}
async function call(path, init) {
  let r; try { r = await fetch(HOST + path, { ...init, headers: { 'x-goog-api-key': key(), ...init.headers }, referrerPolicy: 'strict-origin-when-cross-origin' }); } catch (x) { if (x.name === 'AbortError' || x.name === 'TimeoutError') throw x; throw fail('Non riesco a raggiungere Google. Controlla la connessione.', { retry: true }); }
  const j = await r.json().catch(() => null); if (!r.ok) throw explain(r.status, j); return j;
}
/** Prova la chiave leggendo la scheda del modello: non costa nulla, ma non dice se il pagamento e' attivo. */
export async function check(signal) { for (const m of MODELS) try { return await call(m.id, { signal }); } catch (x) { if (!x.gone) throw x; } throw explain(404); }

const month = () => { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1); };
export function spent() { try { const s = JSON.parse(store.get(SPENT)); if (s && s.m === month() && s.n > 0) return s; } catch { /* mai usato */ } return { m: month(), n: 0, usd: 0 }; }
function count(usd) { const s = spent(); store.set(SPENT, JSON.stringify({ m: s.m, n: s.n + 1, usd: s.usd + usd })); }
let now = 0; const pause = (ms, signal) => new Promise((ok, no) => { const stop = () => { clearTimeout(t); no(signal.reason); }, t = setTimeout(() => { signal.removeEventListener('abort', stop); ok(); }, ms); signal.addEventListener('abort', stop, { once: true }); });
export const price = size => MODELS[now].usd[size];
/** pics: [{ type, data in base64 }]. Ritorna { blob, text }; blob manca se la risposta e' solo a parole. Riprova una volta sola, e solo se Google non ha lavorato la richiesta. */
export async function draw(text, pics, o, signal) {
  const body = JSON.stringify(request(text, pics, o)); let again = true;
  for (;;) try {
    const r = await call(MODELS[now].id + ':generateContent', { method: 'POST', body, signal, headers: { 'content-type': 'application/json' } }), p = reply(r); if (!p.data) return { text: p.text }; count(price(o.size));
    const b = atob(p.data), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return { blob: new Blob([u], { type: p.type }), text: p.text };
  } catch (x) { if (x.gone && now + 1 < MODELS.length) now++; else if (x.retry && again) { again = false; await pause(2500, signal); } else throw x; }
}

/** Modelli solo testo, piccoli ed economici: servono per i titoli delle chat. */
export const TEXT = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'];
/** Una risposta breve a parole. pic: { type, data } facoltativa. */
export async function words(text, pic, signal) {
  const body = JSON.stringify({ contents: [{ role: 'user', parts: [...(pic ? [{ inlineData: { mimeType: pic.type, data: pic.data } }] : []), { text }] }] });
  for (const m of TEXT) try { return reply(await call(m + ':generateContent', { method: 'POST', body, signal, headers: { 'content-type': 'application/json' } })).text || ''; } catch (x) { if (!x.gone) throw x; } throw explain(404);
}

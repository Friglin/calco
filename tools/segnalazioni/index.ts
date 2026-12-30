// Funzione `segnala` su Supabase: riceve una segnalazione dal sito di Calco, la controlla e la mette in tabella. Non restituisce mai dati.
const SITO = 'https://friglin.github.io', MAX = 330000;
const url = Deno.env.get('SUPABASE_URL')!, key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}').default;
const cors = { 'Access-Control-Allow-Origin': SITO, 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'content-type', 'Vary': 'Origin' };
const say = (status: number, t: string) => new Response(t, { status, headers: { ...cors, 'Content-Type': 'text/plain; charset=utf-8' } });
const str = (v: unknown, n: number) => typeof v === 'string' ? v.replaceAll('\u0000', '').slice(0, n) : '';
const box = (v: unknown, n: number) => { const s = JSON.stringify(v ?? null); return s.length <= n && !s.includes('\\u0000') ? v ?? null : null; };

/** Legge al massimo MAX byte, qualunque lunghezza sia dichiarata. */
async function body(r: Request) {
  const out: Uint8Array[] = []; let n = 0;
  for await (const c of r.body ?? []) { n += c.length; if (n > MAX) return null; out.push(c); }
  const a = new Uint8Array(n); let i = 0; for (const c of out) { a.set(c, i); i += c.length; } return new TextDecoder().decode(a);
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (req.method !== 'POST') return say(405, 'no'); if (req.headers.get('origin') !== SITO) return say(403, 'no');
  const raw = await body(req); if (raw === null) return say(413, 'troppo grande');
  let m; try { m = JSON.parse(raw); } catch { return say(400, 'non valida'); }
  const testo = str(m?.testo, 2000).trim(), img = m?.img || ''; if (!testo || typeof m.id !== 'string' || !/^[a-z0-9]{10,24}$/.test(m.id)) return say(400, 'non valida');
  if (typeof img !== 'string' || img.length > 240000 || (img && !/^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+/]+=*$/.test(img))) return say(400, 'immagine non valida');
  const t = Date.parse(m.quando), riga = { id: m.id, quando: Number.isFinite(t) ? new Date(t).toISOString() : null, testo, versione: str(m.versione, 80), dispositivo: str(m.dispositivo, 80), schermo: str(m.schermo, 40), installato: m.installato === true, passi: box(m.passi, 12000), errori: box(m.errori, 12000), stato: box(m.stato, 24000), img };
  const r = await fetch(url + '/rest/v1/rpc/ricevi', { method: 'POST', headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }, body: JSON.stringify({ m: riga }) });
  if (!r.ok) { console.error('tabella', r.status, (await r.text()).slice(0, 300)); return say(500, 'riprova'); }
  const e = await r.json(); return e === 'piena' ? say(429, 'riprova') : say(200, 'ok');
});

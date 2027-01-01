// Fa funzionare l'app senza internet. Conserva solo i file dell'app: foto, progetti e richieste a Google non passano da qui.
// APP e BIG li scrive tools/build_site.sh: BIG sono i file pesanti, scaricati di nuovo solo se cambiano davvero.
const V = '__V__', APP = __APP__, BIG = __BIG__, HERE = new URL('./', self.location).href, NAME = 'pt-app-' + V, HEAVY = 'pt-rete', going = new Map();
const mine = p => HERE + p + '?' + BIG[p];
self.addEventListener('install', e => e.waitUntil(caches.open(NAME).then(c => c.addAll(APP.map(p => new Request(HERE + p, { cache: 'no-cache' }))))));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const n of await caches.keys()) if (n.startsWith('pt-app-') && n !== NAME) await caches.delete(n);
  const c = await caches.open(HEAVY), keep = new Set(Object.keys(BIG).map(mine)); for (const r of await c.keys()) if (!keep.has(r.url)) await c.delete(r); await self.clients.claim();
})()));
const have = async p => (await caches.open(HEAVY)).match(mine(p));
const hash = async b => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map(v => v.toString(16).padStart(2, '0')).join('').slice(0, 12);
/**
 * Mette da parte un file pesante, a pagina gia' servita: sdoppiare lo scaricamento mentre arriva a volte lo blocca. Si legge per intero (a pezzi Chrome puo' dare "network error"),
 * prima dalla memoria del browser, e si conserva solo se e' proprio la versione giusta.
 */
const keep = async p => { for (const cache of ['force-cache', 'reload']) { const r = await fetch(HERE + p, { cache }); if (!r.ok) return false; const b = await r.arrayBuffer(); if (await hash(b) !== BIG[p]) continue; await (await caches.open(HEAVY)).put(mine(p), new Response(b, { headers: r.headers })); return true; } return false; };
const fill = async p => { try { if (going.has(p)) return await going.get(p); if (await have(p)) return true; const job = keep(p).finally(() => going.delete(p)); going.set(p, job); return await job; } catch (x) { console.warn('Copia non salvata', x); return false; } };
/** Pagina isolata: il browser concede piu' processori alla rete (SharedArrayBuffer). GitHub Pages non puo' mandare queste intestazioni, le aggiunge questo file dalla seconda apertura. */
const alone = r => { if (!r || r.type === 'opaqueredirect' || r.type === 'error' || r.status === 304) return r; const h = new Headers(r.headers); h.set('Cross-Origin-Opener-Policy', 'same-origin'); h.set('Cross-Origin-Embedder-Policy', 'require-corp'); h.set('Cross-Origin-Resource-Policy', 'same-origin'); return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h }); };
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || !u.href.startsWith(HERE)) return; const p = e.request.mode === 'navigate' ? '' : (u.origin + u.pathname).slice(HERE.length);
  if (Object.hasOwn(BIG, p)) return e.respondWith(have(p).then(r => r || fetch(e.request)).then(alone));
  if (APP.includes(p)) e.respondWith(caches.open(NAME).then(c => c.match(HERE + p)).then(r => r || fetch(e.request)).then(alone));
});
self.addEventListener('message', e => {
  if (e.data === 'aggiorna') self.skipWaiting();
  if (e.data === 'aggiorna-da-solo') e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(l => l.length < 2 && self.skipWaiting())); // con un'altra scheda aperta decide chi la usa
  if (e.data === 'tutto') e.waitUntil((async () => { let ok = true; for (const p of Object.keys(BIG)) ok = await fill(p) && ok; e.source?.postMessage({ offline: ok }); })());
});

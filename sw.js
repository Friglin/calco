// Fa funzionare l'app senza internet. Conserva solo i file dell'app: foto, progetti e richieste a Google non passano da qui.
// APP e BIG li scrive tools/build_site.sh: BIG sono i file pesanti, scaricati di nuovo solo se cambiano davvero.
const V = 'b66ca6fe5e5b', APP = ["css/style.css", "fonts/inter.woff2", "icon-192.png", "icon-512.png", "icon-apple.png", "icon-mask.png", "", "js/app.js", "js/area.js", "js/body-ai.js", "js/body-worker.js", "js/body.js", "js/cover.js", "js/designs.js", "js/gemini.js", "js/geometry.js", "js/info.js", "js/ink.js", "js/install.js", "js/line.js", "js/menu.js", "js/print.js", "js/projects.js", "js/render.js", "js/report.js", "js/scan.js", "js/store.js", "js/studio.js", "js/view3d.js", "manifest.webmanifest", "samples/braccio.jpg", "samples/home.jpg"], BIG = {"vendor/body-model.wasm": "d959cc79b89f", "vendor/ort-wasm-simd-threaded.mjs": "c0bc2244e2c9", "vendor/ort-wasm-simd-threaded.wasm": "3260fcdb33b4", "vendor/ort.wasm.min.mjs": "d27154a28588"}, HERE = new URL('./', self.location).href, NAME = 'pt-app-' + V, HEAVY = 'pt-rete', going = new Map();
const mine = p => HERE + p + '?' + BIG[p];
self.addEventListener('install', e => e.waitUntil(caches.open(NAME).then(c => c.addAll(APP.map(p => new Request(HERE + p, { cache: 'no-cache' }))))));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const n of await caches.keys()) if (n.startsWith('pt-app-') && n !== NAME) await caches.delete(n);
  const c = await caches.open(HEAVY), keep = new Set(Object.keys(BIG).map(mine)); for (const r of await c.keys()) if (!keep.has(r.url)) await c.delete(r); await self.clients.claim();
})()));
// Il file si legge per intero e poi si conserva: passato a pezzi, Chrome su 10-30 MB puo' dare "network error".
const put = (p, r) => { const job = r.arrayBuffer().then(async b => (await caches.open(HEAVY)).put(mine(p), new Response(b, { headers: r.headers }))).then(() => true, x => { console.warn('Copia non salvata', x); return false; }).finally(() => going.delete(p)); going.set(p, job); return job; };
const have = async p => (await caches.open(HEAVY)).match(mine(p));
/** Un file pesante: dalla copia, o dalla rete tenendone una copia. store si conclude quando la copia e' salva. */
async function heavy(p) { const hit = await have(p); if (hit) return { r: hit }; const r = await fetch(HERE + p, { cache: 'no-cache' }); return { r, store: r.ok && !going.has(p) ? put(p, r.clone()) : null }; }
/** Solo la copia, senza consegnare il file a nessuno. */
async function fill(p) { try { if (going.has(p) && await going.get(p) || await have(p)) return true; const r = await fetch(HERE + p, { cache: 'no-cache' }); return r.ok && await put(p, r); } catch { return false; } }
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || !u.href.startsWith(HERE)) return; const p = e.request.mode === 'navigate' ? '' : (u.origin + u.pathname).slice(HERE.length);
  if (Object.hasOwn(BIG, p)) { const job = heavy(p); e.waitUntil(job.then(j => j.store, () => {})); return e.respondWith(job.then(j => j.r)); }
  if (APP.includes(p)) e.respondWith(caches.open(NAME).then(c => c.match(HERE + p)).then(r => r || fetch(e.request)));
});
self.addEventListener('message', e => {
  if (e.data === 'aggiorna') self.skipWaiting();
  if (e.data === 'tutto') e.waitUntil((async () => { let ok = true; for (const p of Object.keys(BIG)) ok = await fill(p) && ok; e.source?.postMessage({ offline: ok }); })());
});

// Installazione come programma, uso senza internet e aggiornamenti. Vale solo sul sito preparato da tools/build_site.sh: altrove resta spento.
const $ = id => document.getElementById(id), store = { get: () => { try { return localStorage.getItem('pt-installa-no'); } catch { return null; } }, set: () => { try { localStorage.setItem('pt-installa-no', '1'); } catch { /* facoltativo */ } } };
const site = !window.claude && 'serviceWorker' in navigator && !!document.querySelector('link[rel=manifest]'), alone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
let ask = null, ready = null, done = false, paint = () => {}; const keep = () => navigator.storage?.persist?.().catch(() => {}); // chiede al browser di non cancellare l'archivio quando manca spazio
const all = () => navigator.serviceWorker.ready.then(r => r.active?.postMessage('tutto')); // scarica anche i file pesanti, per la prima foto senza internet
if (site) {
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; paint(); });
  addEventListener('appinstalled', () => { ask = null; done = true; keep(); all(); paint(); });
}
/** Come si installa in questo browser, quando non c'e' un pulsante che lo faccia da solo. */
export function how(ua, touch) {
  const ios = /iPhone|iPad|iPod/.test(ua) || /Macintosh/.test(ua) && touch > 1; if (ios) return ['Apri il sito in Safari.', 'Tocca Condividi, il quadrato con la freccia.', 'Scegli "Aggiungi alla schermata Home".'];
  if (/Edg\//.test(ua)) return ['Apri il menu con i tre puntini, in alto a destra.', 'Scegli "App", poi "Installa questo sito come app".']; if (/Chrome\//.test(ua)) return ['Apri il menu con i tre puntini, in alto a destra.', 'Cerca "Installa pagina come app". In alcune versioni è dentro "Trasmetti, salva e condividi".'];
  if (/Macintosh/.test(ua) && /Safari\//.test(ua) && !/Firefox/.test(ua)) return ['In Safari apri il menu File.', 'Scegli "Aggiungi al Dock".']; return ['Questo browser non può installare l\'app.', 'Apri lo stesso indirizzo con Chrome o Edge, oppure con Safari su Mac.'];
}
/** La versione nuova entra da sola solo se nessuno ha ancora toccato la pagina: ricaricare a meta' di una scelta farebbe perdere quello che si stava facendo. */
let touched = false; if (site) for (const k of ['pointerdown', 'keydown']) addEventListener(k, () => { touched = true; }, { capture: true, once: true });
/** save: salva tutto prima di ricaricare, false se non e' possibile adesso. Ritorna le voci di menu del momento. */
export function initInstall({ save }) {
  if (!site) return () => [];
  const box = $('h-app'), [t, p] = box.querySelectorAll('b,p'), go = $('h-app-go'), later = $('h-app-no');
  async function install() { if (!ask) { const L = how(navigator.userAgent, navigator.maxTouchPoints); $('inst-l').replaceChildren(...L.map(s => Object.assign(document.createElement('li'), { textContent: s }))); $('inst-n').hidden = !/Safari/.test(L[0]); return $('inst').showModal(); } const e = ask; ask = null; e.prompt(); const { outcome } = await e.userChoice; if (outcome === 'accepted') { done = true; keep(); } paint(); }
  async function update(alone) { go.disabled = true; try { if (await save() === false || alone === true && touched) return; navigator.serviceWorker.addEventListener('controllerchange', () => alone === true && touched || location.reload(), { once: true }); ready.postMessage(alone === true ? 'aggiorna-da-solo' : 'aggiorna'); } finally { go.disabled = false; } }
  paint = () => {
    const can = !alone() && !done && !store.get(); box.hidden = !ready && !can; box.classList.toggle('new', !!ready); if (box.hidden) return;
    t.textContent = ready ? 'È pronta una versione nuova' : 'Installa l\'app su questo dispositivo'; p.textContent = ready ? 'I progetti restano al loro posto.' : 'Si apre con la sua icona, funziona anche senza internet e i progetti sono più protetti.'; go.textContent = ready ? 'Aggiorna' : 'Installa'; later.hidden = !!ready;
  };
  go.onclick = () => ready ? update() : install(); later.onclick = () => { store.set(); paint(); }; $('inst-no').onclick = () => $('inst').close();
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => {
    const watch = w => { if (!w) return; const see = () => { if (w.state === 'installed' && navigator.serviceWorker.controller) { ready = w; paint(); if (!touched && !document.hidden) update(true); } }; see(); w.addEventListener('statechange', see); }; watch(reg.waiting); watch(reg.installing); reg.addEventListener('updatefound', () => watch(reg.installing));
    let last = Date.now(); document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - last > 3e5) { last = Date.now(); reg.update().catch(() => {}); } });
  }).catch(x => console.warn('Uso senza internet non disponibile', x));
  if (alone()) { keep(); all(); } addEventListener('ai-pronta', () => all().catch(() => {}), { once: true }); paint(); // a rete gia' scaricata la copia per l'uso senza internet non pesa sulla connessione
  return () => [...(ready ? [{ t: 'Aggiorna l\'app', f: () => update() }] : []), ...(alone() ? [] : [{ t: 'Installa l\'app…', f: install }])];
}

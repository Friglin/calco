// La finestra di stampa: anteprima a sinistra, scelte a destra, come nei programmi di grafica. I conti sono in js/print.js.
// Un sito non puo' vedere da solo le stampanti: "Stampa" apre il pannello del dispositivo, che elenca quelle vicine, con il foglio gia' della misura giusta.
import { PAPERS, plan, sheet, room, density, fits, pick, tidy, printerFix } from './print.js';
import { pdf } from './report.js';
const $ = id => document.getElementById(id), nf = (v, d = 1) => v.toLocaleString('it-IT', { maximumFractionDigits: d }), num = s => parseFloat(String(s).replace(',', '.')), KEY = 'pt-stampa';
/** iPhone e iPad: la pagina web stampata non rispetta sempre misura e margini del foglio, il PDF si'. Si passa dal menu Condividi, che ha "Stampa" con le stampanti AirPrint. */
const apple = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1);
/** ctx: { PR, papers(), info() -> { title, own, sized, cm, many, old, skip }, name(), hint, download, measure() } */
export function initPrinter(ctx) {
  const { PR, hint } = ctx, d = $('print'), o = PR.o = tidy(PR.o), web = !window.claude; let P = null, items = [], from = '', ready = null, busy = false, wait = 0, making = false, turn = 0;
  try { const s = JSON.parse(localStorage.getItem(KEY) || '{}'); Object.assign(o, tidy(s)); if (['orig', 'lines'].includes(s.mode)) PR.mode = s.mode; if (typeof s.mirror === 'boolean') PR.mirror = s.mirror; } catch { /* facoltativo */ }
  const save = PR.save = () => { try { const { paper, ow, oh, turn, margin, gang, line, label, crop, mid, lap, color } = o; localStorage.setItem(KEY, JSON.stringify({ v: 2, mode: PR.mode, mirror: PR.mirror, paper, ow, oh, turn, margin, gang, line, label, crop, mid, lap, color })); } catch { /* facoltativo */ } };
  $('pr-paper').append(...Object.entries(PAPERS).map(([k, [n, w, h]]) => new Option(k === 'own' ? 'Su misura…' : `${n}, ${nf(w / 10)} × ${nf(h / 10)} cm`, k)));

  const put = (id, v) => { if (document.activeElement !== $(id)) $(id).value = v; }, press = (id, k, v) => { for (const b of $(id).children) b.setAttribute('aria-pressed', b.dataset[k] === String(v)); };
  const list = () => P ? pick(o.pages, P.pages.length) : null, mm = v => nf(v / 10, 2), solo = () => P && P.pages.length === 1 && P.pages[0].parts.length === 1 && !P.pages[0].tile;
  /** Ridisegna tutto. I disegni si rifanno solo se cambia cosa si stampa. */
  function view() {
    const key = [PR.what, PR.mode, PR.mirror, PR.old, PR.all, o.color].join(), job = ctx.prepare?.(); making = !!job; if (job) { from = ''; const me = ++turn; job.then(() => { if (me === turn && d.open) view(); }); } if (key !== from) { items = ctx.papers().map(p => ({ ...p, w: p.w * 10, h: p.h * 10 })); if (!making) from = key; } ready = null;
    const I = ctx.info(), fix = printerFix(PR.cm); P = items.length ? plan(items, o, fix) : null; const n = P ? P.pages.length : 0, ok = P && fits(n, P.R), L = ok ? list() : null, tot = L ? L.length * P.sets : 0, a = items[0], k = P?.pages[0].parts[0].k || 1, R = room(o), name = o.paper === 'own' ? `${nf(R.W / 10)} × ${nf(R.H / 10)} cm` : PAPERS[o.paper][0];
    $('print-t').textContent = I.title; $('print-ok').disabled = $('pr-go').disabled = !tot || busy || making;
    $('print-n').textContent = making ? 'Preparo lo stencil…' : !P ? '' : !ok ? 'Servono troppi fogli: scegli una carta più grande o riduci la misura.' : `${tot === 1 ? 'Un foglio' : tot + ' fogli'} ${name}, ${R.W > R.H ? 'orizzontal' : 'vertical'}${tot === 1 ? 'e' : 'i'}${solo() && P.pages[0].parts[0].turn ? ', disegno girato per starci meglio' : ''}.${I.skip ? ' Il disegno si ferma attorno al vecchio.' : ''}${solo() ? ' Trascina il disegno per spostarlo.' : ''}`;
    // misura: da dove viene
    $('print-scale').hidden = I.own && I.sized; $('print-cal').hidden = I.own; $('print-scale').classList.toggle('ok', !!I.cm && !I.own); $('print-scale-t').textContent = I.own ? 'Non hai ancora deciso la misura: scrivi qui sotto quanto deve essere largo.' : I.cm ? 'Misure prese col metro: su carta esce grande come lo vedi sulla pelle.' : 'I centimetri sono stimati dalla foto e possono sbagliare del 10-20%. Prima di stampare prendi una misura vera sul corpo.'; $('print-cal').textContent = I.cm ? 'Misura di nuovo' : 'Misura col metro'; $('print-cal').className = I.cm ? '' : 'main';
    $('print-who').hidden = !I.many; press('print-who', 'a', PR.all ? 1 : 0); $('print-old-l').hidden = !I.old; $('print-old').checked = PR.old; press('print-mode', 'm', PR.mode); press('pr-color', 'c', o.color); $('print-mir').checked = PR.mirror;
    put('pr-n', o.copies); $('pr-less').disabled = o.copies < 2; $('pr-more').disabled = o.copies > 98; $('pr-gang-l').hidden = o.copies * items.length < 2; $('pr-gang').checked = o.gang;
    $('pr-paper').value = o.paper; $('pr-own').hidden = o.paper !== 'own'; put('pr-ow', nf(o.ow / 10)); put('pr-oh', nf(o.oh / 10)); press('pr-turn', 't', o.turn); $('pr-margin').value = o.margin;
    press('pr-size', 's', o.size); const one = items.length === 1; $('pr-cm').hidden = !one; if (one) { put('pr-w', mm(a.w * k)); put('pr-h', mm(a.h * k)); } put('pr-pct', nf(k * 100, 1)); $('pr-pct').disabled = !one && o.size === 'fit'; $('pr-off').hidden = Math.abs(k - 1) < .004 || (I.own && !I.sized); $('pr-off').textContent = `Non è la misura ${I.own ? 'decisa' : 'della pelle'}: esce al ${nf(k * 100, 0)}%.`;
    $('pr-pos').hidden = !P || P.pages.some(p => p.tile); $('pr-center').checked = o.center; $('pr-xy').hidden = o.center || !solo(); if (solo()) { const b = P.pages[0].parts[0]; put('pr-x', mm(b.x)); put('pr-y', mm(b.y)); }
    for (const q of ['line', 'label', 'crop', 'mid']) $('pr-' + q).checked = o[q]; $('pr-many').hidden = n < 2 || !ok; $('pr-lap').value = o.lap; $('pr-lap-l').hidden = !P?.pages.some(p => p.tile); put('pr-pages', o.pages); $('pr-pages').placeholder = n > 1 ? `Tutti, 1-${n}` : ''; $('pr-pages').setAttribute('aria-invalid', ok && !L);
    put('print-cm', nf(PR.cm, 2)); $('print-cm-n').textContent = fix !== 1 ? `Correggo del ${nf(Math.abs(fix - 1) * 100)}%.` : ''; $('pr-warn').hidden = o.line;
    draw(ok, L);
  }
  function draw(ok, L) {
    const box = $('print-pages'), n = ok ? P.pages.length : 0; box.classList.toggle('one', n === 1); if (!ok) return box.replaceChildren(); const { W, H, M } = P.R, K = Math.min(4, (n === 1 ? 1000 : 460) / W, 1500 / H);
    box.replaceChildren(...P.pages.map((p, i) => {
      const e = document.createElement('div'), c = sheet(P, p, o, K), m = document.createElement('i'); e.className = 'pr-page' + (L && !L.includes(i) ? ' off' : ''); e.style.setProperty('--r', W / H); e.style.aspectRatio = `${W}/${H}`; c.setAttribute('role', 'img'); c.setAttribute('aria-label', `Anteprima, foglio ${i + 1} di ${n}`); m.className = 'pr-m'; m.style.inset = `${M / H * 100}% ${M / W * 100}%`; e.append(c, m); if (n > 1) { const t = document.createElement('b'); t.textContent = i + 1; e.append(t); } if (solo()) e.append(grab(e, c, K)); return e;
    }));
  }
  /** Il disegno si sposta col dito o col mouse; vicino al centro si aggancia. */
  function grab(e, c, K) {
    const h = document.createElement('i'), b = () => P.pages[0].parts[0], lay = () => { const q = b(), { W, H } = P.R; Object.assign(h.style, { left: q.x / W * 100 + '%', top: q.y / H * 100 + '%', width: q.bw / W * 100 + '%', height: q.bh / H * 100 + '%' }); }; h.className = 'pr-grab'; lay(); let s = null, f = 0;
    h.onpointerdown = v => { if (v.button) return; h.setPointerCapture(v.pointerId); const q = b(); s = { x: v.clientX, y: v.clientY, X: q.x, Y: q.y }; e.classList.add('drag'); };
    h.onpointermove = v => { if (!s) return; const { W, M, w, h: rh } = P.R, k = W / e.clientWidth, q = b(), cx = M + (w - q.bw) / 2, cy = M + (rh - q.bh) / 2, near = (a, t) => Math.abs(a - t) < 2.5 ? t : a; o.x = near(s.X + (v.clientX - s.x) * k, cx); o.y = near(s.Y + (v.clientY - s.y) * k, cy); o.center = o.x === cx && o.y === cy; P = plan(items, o, printerFix(PR.cm)); lay(); e.classList.toggle('cx', o.x === cx); e.classList.toggle('cy', o.y === cy); f ||= requestAnimationFrame(() => { f = 0; if (!e.isConnected) return; const x = c.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(sheet(P, P.pages[0], o, K), 0, 0); }); };
    h.onpointerup = h.onpointercancel = () => { if (!s) return; s = null; cancelAnimationFrame(f); view(); }; return h;
  }

  /** I fogli veri, nitidi, nell'ordine in cui escono: le copie ripetono tutta la serie. */
  const full = () => { const L = list(), K = density(L.length, P.R.W * P.R.H), s = L.map(i => sheet(P, P.pages[i], o, K)); return Array.from({ length: P.sets }, () => s).flat(); };
  const file = () => ctx.name(), paint = () => new Promise(r => requestAnimationFrame(() => setTimeout(r)));
  async function work(b, t, f) { if (busy) return; const old = b.textContent; busy = true; b.textContent = t; $('print-ok').disabled = $('pr-go').disabled = true; try { await paint(); await f(); } catch (x) { console.error(x); hint('La stampa non è riuscita. Prova con «Scarica PDF».'); } finally { busy = false; b.textContent = old; if (d.open) $('print-ok').disabled = $('pr-go').disabled = !list(); } }
  const make = async () => new File([await pdf(full(), file(), [P.R.W, P.R.H])], file() + '.pdf', { type: 'application/pdf' });
  $('print-ok').onclick = () => work($('print-ok'), 'Preparo…', async () => { const f = ready || await make(); if (await ctx.download(f.name, f)) hint('PDF pronto. Stampalo al 100%, senza "adatta alla pagina".'); });
  $('pr-go').onclick = () => work($('pr-go'), 'Preparo…', async () => {
    if (apple() && navigator.canShare) {
      const f = ready || await make(); if (navigator.canShare({ files: [f] })) { ready = f; try { await navigator.share({ files: [f] }); } catch (x) { if (x.name === 'NotAllowedError') tell('Il foglio è pronto: tocca di nuovo «Stampa».'); else if (x.name !== 'AbortError') throw x; } return; }
    }
    await toPaper();
  });
  const tell = t => { $('pr-how').textContent = t; };
  let urls = [], title = ''; const clean = () => { document.documentElement.classList.remove('printing'); $('print-out')?.remove(); $('print-css')?.remove(); urls.forEach(u => URL.revokeObjectURL(u)); urls = []; if (title) { document.title = title; title = ''; } };
  /** Il pannello di stampa del dispositivo. Il foglio ha gia' misura e margini giusti; il nome del disegno diventa quello del lavoro di stampa. */
  async function toPaper() {
    clean(); const { W, H } = P.R, all = full(), src = new Map(), out = document.createElement('div'), css = document.createElement('style'); out.id = 'print-out'; css.id = 'print-css'; css.textContent = `@page{size:${W}mm ${H}mm;margin:0}#print-out div{width:${W}mm;height:${H - .1}mm}#print-out img{width:${W}mm;height:${H}mm}`;
    for (const c of new Set(all)) { const u = URL.createObjectURL(await new Promise(r => c.toBlob(r, 'image/png'))); urls.push(u); src.set(c, u); }
    const im = all.map(c => { const e = document.createElement('div'), i = new Image(); i.src = src.get(c); i.alt = ''; e.append(i); out.append(e); return i; }); document.head.append(css); document.body.append(out); await Promise.all(im.map(i => i.decode()));
    title = document.title; document.title = file(); document.documentElement.classList.add('printing'); window.print(); // i fogli restano pronti finche' la finestra e' aperta: su Android il pannello li chiede anche dopo
  }
  addEventListener('afterprint', () => { if (title) { document.title = title; title = ''; } });

  const on = (id, f, t = 'onchange') => { $(id)[t] = e => { f(e.target); save(); view(); }; }, group = (id, k, f) => { for (const b of $(id).children) b.onclick = () => { f(b.dataset[k]); save(); view(); }; };
  /** Casella con un numero: f lo riceve se e' fra a e b, altrimenti torna quello di prima. */
  const field = (id, a, b, f) => { $(id).onchange = e => { const v = num(e.target.value); if (v >= a && v <= b) f(v); e.target.blur(); save(); view(); }; $(id).onfocus = e => e.target.select(); $(id).addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); } }); };
  group('print-who', 'a', v => { PR.all = v === '1'; }); group('print-mode', 'm', v => { PR.mode = v; }); group('pr-color', 'c', v => { o.color = v; }); group('pr-turn', 't', v => { o.turn = v; }); group('pr-size', 's', v => { if (v === 'pct') o.pct = (P?.pages[0].parts[0].k || 1) * 100; o.size = v; });
  on('print-mir', e => { PR.mirror = e.checked; }); on('print-old', e => { PR.old = e.checked; }); on('pr-gang', e => { o.gang = e.checked; }); on('pr-paper', e => { o.paper = e.value; }); on('pr-margin', e => { o.margin = +e.value; }); on('pr-lap', e => { o.lap = +e.value; }); on('pr-pages', e => { o.pages = e.value; });
  on('pr-center', e => { if (!e.checked && solo()) { const b = P.pages[0].parts[0]; o.x = b.x; o.y = b.y; } o.center = e.checked; }); for (const q of ['line', 'label', 'crop', 'mid']) on('pr-' + q, e => { o[q] = e.checked; });
  field('pr-n', 1, 99, v => { o.copies = Math.round(v); }); $('pr-less').onclick = () => { o.copies = Math.max(1, o.copies - 1); view(); }; $('pr-more').onclick = () => { o.copies = Math.min(99, o.copies + 1); view(); };
  field('pr-ow', 5, 61, v => { o.ow = v * 10; }); field('pr-oh', 5, 150, v => { o.oh = v * 10; }); field('pr-pct', 5, 1000, v => { o.size = 'pct'; o.pct = v; });
  for (const [id, k] of [['pr-w', 'w'], ['pr-h', 'h']]) field(id, .5, 150, v => { o.size = 'pct'; o.pct = v * 1000 / items[0][k]; }); for (const [id, k] of [['pr-x', 'x'], ['pr-y', 'y']]) field(id, 0, 150, v => { const b = P.pages[0].parts[0]; o.x = b.x; o.y = b.y; o[k] = v * 10; o.center = false; });
  $('print-cm').onchange = e => { const v = num(e.target.value), ok = v > 4.25 && v < 5.75; PR.cm = ok ? v : 5; try { localStorage.setItem('pt-printer', PR.cm); } catch { /* facoltativo */ } view(); e.target.value = nf(PR.cm, 2); if (!ok) $('print-cm-n').textContent = 'Deve essere vicino a 5: controlla di stampare al 100%.'; };
  $('print-cal').onclick = () => { d.close(); ctx.measure(); }; $('print-no').onclick = () => d.close(); d.addEventListener('close', () => { if (d.open) return; /* riaperta prima dell'avviso di chiusura */ items = []; from = ''; P = ready = null; $('print-pages').replaceChildren(); clean(); }); d.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p') { e.preventDefault(); e.stopPropagation(); (web ? $('pr-go') : $('print-ok')).click(); } });
  addEventListener('resize', () => { if (d.open) { clearTimeout(wait); wait = setTimeout(() => d.open && P && !busy && draw(fits(P.pages.length, P.R), list()), 150); } });
  $('pr-go').hidden = !web; $('print-ok').classList.toggle('main', !web);
  return { open() { Object.assign(o, { size: 'real', pct: 100, copies: 1, center: true, pages: '' }); from = ''; tell(!web ? 'Da qui si scarica il PDF. Dal sito di Calco si manda direttamente alla stampante.' : apple() ? 'Si apre il menu Condividi: tocca «Stampa» e scegli la stampante vicina.' : 'Si apre il pannello di stampa: lì scegli la stampante fra quelle vicine, la qualità e il fronte-retro.'); view(); if (!d.open) d.showModal(); $('pr-set').scrollTop = 0; } };
}

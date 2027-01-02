// Progetti: galleria, scheda cliente, menu, salvataggio automatico, versioni.
import { shake } from './motion.js';
import * as DB from './store.js';
import { check, digits, when } from './client.js';
import { initMenu } from './menu.js';
import { initInstall } from './install.js';
const $ = id => document.getElementById(id), el = (t, o = {}, ...c) => { const e = Object.assign(document.createElement(t), o); e.append(...c); return e; };
const STATES = ['Da iniziare', 'In lavorazione', 'Da approvare', 'Approvato', 'Completato'];
const HELLO = ['Chi si tatua oggi?', 'Cosa tatuiamo oggi?', 'Su quale pelle lavoriamo?', 'Che idea proviamo oggi?', 'A chi tocca oggi?', 'Da quale foto partiamo?', 'Pronti per il prossimo tatuaggio?', 'Cosa mettiamo sulla pelle oggi?'];
const ls = { get: k => { try { return localStorage.getItem('pt-' + k); } catch { return null; } }, set: (k, v) => { try { v === null ? localStorage.removeItem('pt-' + k) : localStorage.setItem('pt-' + k, v); } catch { /* facoltativo */ } } };
const who = p => `${p.client.first} ${p.client.last}`.trim(), title = p => p.title || (p.trial ? trialName(p) : 'Senza titolo'), name = p => who(p) || title(p), day = t => new Date(t).toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric' }), plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** "Prova di oggi", "Prova di ieri", "Prova del 27 dic": il mese corto sta intero anche nelle schede del telefono. */
const trialName = p => { const a = new Date(p.created), b = new Date(), n = Math.round((new Date(b.getFullYear(), b.getMonth(), b.getDate()) - new Date(a.getFullYear(), a.getMonth(), a.getDate())) / 864e5); return n === 0 ? 'Prova di oggi' : n === 1 ? 'Prova di ieri' : 'Prova del ' + a.toLocaleDateString('it-IT', { day: 'numeric', month: 'short' }); };
const localDay = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };

export async function initProjects(app) {
  let cur = null, saved = '', seen = '', seenAt = 0, scanSaved = '', artsSaved = new Set(), saving = null, atHome = false, list = [], urls = [], failed = false, opening = 0, want = 'edit';
  const lasting = await DB.openStore(), PARTS = Object.keys(app.PARTS);

  app.versions = () => cur?.versions; app.setVersions = l => { if (!cur || !l) return; cur.versions = l; versions(); save(true, true); };
  app.onScale = k => cur?.versions.forEach(v => v.work.layers.forEach(l => { l.w *= k; l.h *= k; })); // nuova scala: anche le versioni salvate restano grandi uguali sulla foto

  /* ---------- finestre ---------- */
  const ask = (t, p, ok, bad) => new Promise(done => { const d = $('ask'); $('ask-t').textContent = t; $('ask-p').textContent = p; $('ask-ok').textContent = ok; $('ask-ok').style.background = bad ? 'var(--bad)' : ''; let v = false; $('ask-ok').onclick = () => { v = true; d.close(); }; $('ask-no').onclick = () => d.close(); d.onclose = () => done(v); d.showModal(); $('ask-no').focus(); }); app.ask = ask;
  $('keys-ok').onclick = () => $('keys').close();

  /* ---------- salvataggio ---------- */
  /** La ricerca dei nei parte da sola: aprire un progetto non deve farlo sembrare modificato. Il risultato si salva insieme alla prima modifica vera. */
  app.kept = () => !!cur && !saving && app.sig() === saved; app.keep = () => { saved = seen = app.sig(); };
  const status = (t, bad) => { $('saved').textContent = t; $('saved').className = bad ? 'bad' : ''; };
  function head() { document.body.classList.toggle('job', !!app.ph); $('proj-t').textContent = cur ? name(cur) : app.ph?.demo ? 'Prova di esempio' : 'Nuova prova'; $('proj-c').textContent = cur && !cur.trial ? title(cur) : 'Senza progetto'; $('save').title = cur && !cur.trial ? 'Salva il progetto' : 'Salva come progetto'; versions(); }
  async function store() {
    const p = cur; await app.shaped(); const sig = app.sig(), sc = app.scanSig(), b = {}; p.work = app.work(); const arts = app.arts();
    if (app.ph) { p.found = app.found(); const [a, ...rest] = sc.split(','), [o, ...old] = scanSaved.split(','); if (a !== o) b[p.id + '/photo'] = await app.photo(); if (a !== o || rest.join() !== old.join()) b[p.id + '/scan'] = app.scan(); p.thumb = await app.thumb(); }
    const now = new Set(arts.map(a => a.id)); for (const a of arts) if (a.blob && !artsSaved.has(a.id)) b[p.id + '/art/' + a.id] = a.blob; for (const id of artsSaved) if (!now.has(id)) b[p.id + '/art/' + id] = null;
    p.arts = arts.map(({ blob, ...a }) => a); p.updated = Date.now(); await DB.write(p, b); if (cur === p) { saved = sig; scanSaved = sc; artsSaved = now; }
  }
  /** force: anche a meta' di un riconoscimento; meta: e' cambiata la scheda o una versione, non il disegno. */
  async function save(force, meta) {
    if (!cur) return true; while (saving) await saving; if (!meta && app.sig() === saved) return true; if (app.busy() && !force) return false;
    status('Salvo…'); saving = store().then(() => { failed = false; status(lasting ? 'Salvato' : 'Solo finché la pagina è aperta', !lasting); return true; }, x => { console.error(x); failed = true; status('Non salvato', true); app.hint(/quota/i.test(x && x.name) ? 'Spazio del browser esaurito: fai un backup ed elimina qualche progetto.' : 'Non riesco a salvare il progetto. Esporta il file del progetto per non perderlo.', true); return false; });
    const ok = await saving; saving = null; return ok;
  }
  setInterval(() => { if (!cur || saving || atHome || app.busy()) return; const s = app.sig(); if (s === saved) { if (s !== seen) { seen = s; status(lasting ? 'Salvato' : 'Solo finché la pagina è aperta', !lasting); } return; } if (s !== seen) { seen = s; seenAt = Date.now(); if (!failed) status('Modificato'); } else if (Date.now() - seenAt > (failed ? 15000 : 900)) { seenAt = Date.now(); save(); } }, 400);
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
  /** Prima di lasciare il lavoro in corso. */
  async function leave() {
    if (cur) { if (app.S.tool) app.tool(app.S.tool); if (app.sig() === saved || await save(true)) return true; return ask('Le ultime modifiche non sono salvate', 'Se continui le perdi.', 'Continua', true); }
    return true; // senza progetto resta solo la foto di esempio: le foto vere diventano subito una prova salvata
  }

  /* ---------- apertura ---------- */
  async function open(id, from = null) {
    if (from) { const i = from.querySelector('img'); if (i) { const r = i.getBoundingClientRect(), f = app.fitBox(i.naturalWidth, i.naturalHeight); return app.fly(i.currentSrc, r, { left: f.x, top: f.y, width: i.naturalWidth * f.s, height: i.naturalHeight * f.s }, { r0: 24, done: open(id) }); } }
    const turn = ++opening; if (!await leave()) return; const p = await DB.get(id); if (!p) { app.hint('Progetto non trovato.'); return home(); }
    const [photo, scan] = await Promise.all([DB.blob(id + '/photo'), DB.blob(id + '/scan')]), arts = await Promise.all(p.arts.map(async a => ({ ...a, ...(a.sample === undefined ? { blob: await DB.blob(`${id}/art/${a.id}`) } : {}) }))); if (turn !== opening) return;
    cur = null; hideHome(want); want = 'edit'; let r; try { r = await app.load({ photo, scan, work: p.work, arts, zones: p.zones }); } catch (x) { console.error(x); app.reset(); r = { done: Promise.resolve() }; app.hint('La foto di questo progetto non si apre.'); }
    cur = p; ls.set('open', id); ls.set('last', id); saved = app.sig(); seen = saved; scanSaved = scan ? app.scanSig() : (app.ph ? app.scanSig().split(',')[0] + ',' : ''); artsSaved = new Set(arts.filter(a => a.blob).map(a => a.id)); status(lasting ? 'Salvato' : 'Solo finché la pagina è aperta', !lasting); head();
    if (p.fresh) r.done.then(() => { if (cur !== p) return; delete p.fresh; if (app.ph && !app.S.layers.length && p.arts.length) app.place(p.arts[0].id); });
  }
  async function free() { if (!await leave()) return; opening++; cur = null; ls.set('open', null); hideHome(); await app.demo(); status(''); head(); }
  /** Una foto e si comincia: la prova si salva da sola, il progetto si crea dopo. */
  async function quick(file) { if (!await leave()) return; opening++; cur = null; ls.set('open', null); app.reset(); hideHome(); await app.openPhoto(file); }
  app.onPhoto = async () => { if (cur) return; const me = { id: DB.newId(), trial: true, created: Date.now(), versions: [], thumb: null, found: '', arts: [], work: null, client: { first: '', last: '', phone: '', mail: '' }, notes: '', title: '', state: STATES[1], date: '', desc: '', zones: null }; cur = me; scanSaved = ''; artsSaved = new Set(); saved = ''; ls.set('open', me.id); head(); keep(); await new Promise(r => setTimeout(r, 60)); if (cur === me) await save(true, true); };

  /* ---------- galleria ---------- */
  function hideHome(v = 'edit') { atHome = false; app.view(v); }
  async function away2(v) {
    if (cur && !await leave()) return; if (cur || app.ph) { cur = null; ls.set('open', null); app.reset(); } opening++; atHome = true; app.view(v); status(lasting ? '' : 'Questo browser non conserva i progetti', !lasting); head(); await refresh();
  }
  const home = () => away2('home'), welcome = () => away2('start');
  /** La frase della Home cambia a ogni avvio, mai due volte la stessa di fila; passando fra le sezioni resta quella. */
  { const l = HELLO.filter(t => t !== ls.get('ciao')), t = l[Math.floor(Math.random() * l.length)]; ls.set('ciao', t); $('hello').textContent = t; }
  /** Ultimi lavori, da riprendere con un clic. */
  let sUrls = []; function recent() {
    sUrls.forEach(u => URL.revokeObjectURL(u)); sUrls = []; const l = [...list].sort((a, b) => b.updated - a.updated).slice(0, 4); $('go-more').hidden = !l.length; $('go-try').hidden = !!l.length;
    $('go-list').replaceChildren(...l.map((p, i) => { const pic = el('span', { className: 'pic' }); if (p.thumb) { const u = URL.createObjectURL(p.thumb); sUrls.push(u); pic.append(el('img', { src: u, alt: '' })); } else pic.textContent = 'Senza foto'; const li = el('li', {}, el('button', { onclick: e => open(p.id, e.currentTarget) }, pic, el('b', { textContent: name(p) }), el('span', { textContent: p.trial ? 'Senza progetto' : [p.title, p.found].filter(Boolean).join(', ') || p.state }))); li.style.setProperty('--i', i); return li; }));
  }
  async function goStudio() { if (atHome) atHome = false; if (!$('studio').hidden && app.onSheet()) app.studio.leave(); else app.view('studio'); status(cur ? 'Salvato' : ''); head(); }
  const inStudio = () => !$('studio').hidden;
  $('r-home').onclick = $('brand').onclick = welcome; $('r-arch').onclick = home; $('r-studio').onclick = goStudio; app.goStudio = goStudio; $('back').onclick = () => inStudio() ? app.view('edit') : welcome();
  $('photo-file0').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) quick(f); }; { const s = $('start'), d = $('go-drop'); const sub = d.querySelector('b + span'), was = sub.textContent; let n = 0, back; s.addEventListener('dragenter', e => { e.preventDefault(); n++; d.classList.add('drop'); }); s.addEventListener('dragleave', () => { if (n && !--n) d.classList.remove('drop'); }); s.addEventListener('dragover', e => e.preventDefault()); s.addEventListener('drop', e => { e.preventDefault(); n = 0; d.classList.remove('drop'); const f = e.dataTransfer.files[0]; if (f) quick(f); });
    document.addEventListener('paste', e => { if (s.hidden || document.querySelector('dialog[open]') || /INPUT|TEXTAREA/.test(e.target.tagName)) return; const f = [...(e.clipboardData?.files || [])].find(f => /^image\//.test(f.type)); e.preventDefault(); if (f) quick(f); else { clearTimeout(back); sub.textContent = 'Negli appunti non c\'è una foto: copiala di nuovo e riprova'; back = setTimeout(() => { sub.textContent = was; }, 4000); } }); }
  app.who = () => cur ? { client: who(cur), title: title(cur) } : { client: '', title: '' };
  function kpi() {
    const real = list.filter(p => !p.trial), st = $('h-state').value, n = new Set(real.map(p => plain(who(p)))).size, tab = (t, v, k) => { const b = el('button', { onclick: () => { $('h-state').value = v; gallery(); } }, t, ...(k === undefined ? [] : [el('b', { textContent: k })])); b.setAttribute('aria-pressed', st === v); return b; };
    const kinds = new Set(list.map(p => p.trial ? 'trial' : p.state)).size, tries = list.length - real.length; $('h-kpi').hidden = kinds < 2 && !st; // un tipo solo: niente da filtrare
    $('h-sub').textContent = real.length ? `${real.length} ${real.length === 1 ? 'progetto' : 'progetti'}, ${n === 1 ? '1 cliente' : n + ' clienti'}` : tries ? `${tries} ${tries === 1 ? 'prova' : 'prove'}` : ''; $('h-kpi').replaceChildren(tab('Tutti', ''), ...STATES.map(s => [s, real.filter(p => p.state === s).length]).filter(([s, k]) => k || s === st).map(([s, k]) => tab(s, s, k)), ...(list.length > real.length || st === 'trial' ? [tab('Prove', 'trial', list.length - real.length)] : []));
  }
  async function refresh() { try { list = await DB.all(); } catch (x) { console.error(x); list = []; status('Archivio non leggibile', true); } gallery(); recent(); }
  function gallery() {
    kpi();
    const words = plain($('h-q').value).split(/\s+/).filter(Boolean), st = $('h-state').value, by = $('h-sort').value; $('h-sort').classList.toggle('on', by !== 'updated');
    const shown = list.filter(p => (!st || (st === 'trial' ? p.trial : p.state === st && !p.trial)) && words.every(w => plain([name(p), title(p), p.desc, p.notes, p.client.phone, p.client.mail, p.found, ...(p.zones || []).map(z => app.PARTS[z][0])].join(' ')).includes(w)))
      .sort((a, b) => by === 'last' ? (a.client.last + a.client.first).localeCompare(b.client.last + b.client.first, 'it') : by === 'date' ? (a.date || '9999').localeCompare(b.date || '9999') : b.updated - a.updated);
    urls.forEach(u => URL.revokeObjectURL(u)); urls = [];
    $('h-grid').replaceChildren(...shown.map((p, i) => {
      const pic = el('span', { className: 'pic' }); if (p.thumb) { const u = URL.createObjectURL(p.thumb); urls.push(u); pic.append(el('img', { src: u, alt: '' })); } else pic.textContent = 'Senza foto';
      const zone = p.zones ? p.zones.map(z => app.PARTS[z][0]).join(', ') : p.found, b = el('button', { className: 'open', onclick: e => open(p.id, e.currentTarget) }, pic, el('b', { textContent: name(p) }), el('span', { textContent: p.trial ? zone || 'Senza progetto' : [title(p), zone].filter(Boolean).join(', ') }), ...(p.trial ? [] : [el('span', { className: 'foot' }, el('span', { className: 'st s' + Math.max(0, STATES.indexOf(p.state)), textContent: p.state }))]), ...(p.date ? [(q => el('span', { className: 'ap' + (q.soon ? ' soon' : q.past ? ' past' : ''), textContent: q.text }))(when(p.date))] : []));
      const li = el('li', {}, b, el('button', { className: 'more', textContent: '···', ariaLabel: p.trial ? `Elimina ${title(p)}` : `Scheda di ${who(p)}, ${title(p)}`, title: p.trial ? 'Elimina questa prova' : 'Scheda del progetto', onclick: () => p.trial ? drop(p.id) : sheet(p.id) })); li.style.setProperty('--i', Math.min(i, 11)); return li;
    }));
    const none = !list.length; $('h-empty').hidden = shown.length > 0; $('h-empty').classList.toggle('few', !none); $('h-empty-t').textContent = none ? 'Un progetto per ogni cliente' : 'Nessun progetto trovato'; $('h-empty-p').textContent = none ? 'Foto della pelle, stencil, zone e proposte restano insieme e li ritrovi quando il cliente torna.' : 'Prova con un altro nome o cambia lo stato scelto.'; $('h-imp').hidden = !none;
    $('h-find').hidden = $('h-sort').hidden = $('h-new').hidden = none; const last = +ls.get('backup') || 0, old = !none && Date.now() - last > 14 * 864e5; $('h-warn').hidden = !old && lasting; $('h-warn').className = lasting ? '' : 'bad'; $('h-backup').hidden = none;
    $('h-warn').firstElementChild.textContent = lasting ? (last ? `Ultimo backup: ${new Date(last).getFullYear() === new Date().getFullYear() ? day(last).replace(/ \d{4}$/, '') : day(last)}` : 'Ancora nessun backup') : 'Qui il browser non conserva i dati: prima di chiudere esporta i progetti.';
  }
  $('h-state').append(new Option('Tutti gli stati', ''), ...STATES.map(s => new Option(s, s)), new Option('Prove', 'trial')); for (const i of ['h-q', 'h-state', 'h-sort']) $(i).addEventListener('input', gallery);

  /* ---------- scheda ---------- */
  const pre = () => form.arts.length && preview($('s-art-v'), form.arts);
  const F = { first: 's-first', last: 's-last', phone: 's-phone', mail: 's-mail', notes: 's-notes', title: 's-name', state: 's-state', date: 's-date', desc: 's-desc' };
  let form = null, asked = 0; $('s-state').append(...STATES.map(s => new Option(s, s)));
  const values = () => Object.fromEntries(Object.entries(F).map(([k, i]) => [k, $(i).value.trim()]));
  const zonesUi = () => { $('s-auto').setAttribute('aria-pressed', !form.pick); $('s-pick').setAttribute('aria-pressed', form.pick); $('s-zones').hidden = !form.pick; for (const b of $('s-zones').children) b.setAttribute('aria-pressed', form.zones.has(b.value)); };
  $('s-zones').append(...PARTS.map(k => el('button', { type: 'button', value: k, textContent: app.PARTS[k][0], onclick: () => { form.zones.has(k) ? form.zones.delete(k) : form.zones.add(k); zonesUi(); } }))); $('s-auto').onclick = () => { form.pick = false; zonesUi(); }; $('s-pick').onclick = () => { form.pick = true; zonesUi(); };
  const preview = (box, files) => { box.querySelectorAll('img').forEach(i => URL.revokeObjectURL(i.src)); box.replaceChildren(...files.map(f => el('img', { src: URL.createObjectURL(f), alt: '' }))); };
  const opens = async f => { const u = URL.createObjectURL(f), i = new Image(); i.src = u; try { await i.decode(); return true; } catch { return false; } finally { URL.revokeObjectURL(u); } };
  let picking = Promise.resolve(); const pickFiles = (input, add) => (picking = readFiles(input, add)); // il salvataggio aspetta che le immagini scelte siano lette
  async function readFiles(input, add) { const good = []; for (const f of input.files) if (await opens(f)) good.push(f); $('s-err').textContent = good.length < input.files.length ? 'Un file non si apre. Usa JPG, PNG o WebP (le foto HEIC vanno convertite).' : ''; input.value = ''; if (good.length && form) add(good); }
  $('s-photo').onchange = e => pickFiles(e.target, f => { form.photo = f[0]; preview($('s-photo-v'), [f[0]]); }); $('s-art').onchange = e => pickFiles(e.target, f => { form.arts.push(...f); preview($('s-art-v'), [...form.old, ...form.arts]); });
  $('s-known').onchange = e => { const p = e.target.value === '' ? null : form.known[+e.target.value]; if (!p && !form.took) return; form.took = !!p; for (const k of ['first', 'last', 'phone', 'mail']) $(F[k]).value = !p ? '' : k === 'phone' ? digits(p.client[k]) : p.client[k] || ''; $('s-notes').value = p ? p.notes || '' : ''; }; // tornando a "Cliente nuovo" si tolgono i dati presi dall'archivio
  /** id: modifica; adopt: trasforma in progetto la prova in corso; draft: testi da rimettere dopo un ricaricamento. */
  async function sheet(id = null, adopt = false, draft = null, files = []) {
    const me = ++asked; if (id && cur && id === cur.id) await save(); const p = id ? await DB.get(id) : null; if (id && !p) return; const everyone = await DB.all().catch(() => []); if (me !== asked) return; // due tocchi di fila: vale l'ultimo
    form = { id, adopt, pick: !!(p && p.zones), zones: new Set(p && p.zones || []), photo: null, arts: [], old: [], known: [...new Map(everyone.filter(who).sort((a, b) => a.updated - b.updated).map(q => [plain(who(q)), q])).values()].sort((a, b) => who(a).localeCompare(who(b), 'it')) };
    const v = draft || (p ? { ...p.client, notes: p.notes, title: p.title, state: p.state, date: p.date, desc: p.desc } : { state: adopt ? STATES[1] : STATES[0] }); for (const [k, i] of Object.entries(F)) { $(i).value = k === 'phone' ? digits(v[k]) : v[k] || ''; $(i).removeAttribute('aria-invalid'); } if (!STATES.includes(v.state)) $('s-state').value = STATES[0];
    $('s-known-l').hidden = !!id || !form.known.length; $('s-known').replaceChildren(new Option('Cliente nuovo', ''), ...form.known.map((q, i) => new Option(who(q), i))); $('s-title').textContent = id ? 'Scheda del progetto' : adopt ? 'Di chi è questa prova?' : 'Nuovo progetto'; $('s-sub').textContent = id ? [title(p), p.found].filter(Boolean).join(', ') : adopt ? 'Bastano nome, cognome e un recapito: il resto si aggiunge quando vuoi.' : 'Bastano nome, cognome e un recapito: foto e disegno puoi metterli anche dopo.'; $('sheet').classList.toggle('short', adopt); $('s-all').hidden = !adopt; if (adopt) app.thumb(200).then(b => { if (b && form?.adopt) { $('s-pic').src = URL.createObjectURL(b); $('s-pic').hidden = false; } }); else if (p?.thumb) { $('s-pic').src = URL.createObjectURL(p.thumb); $('s-pic').hidden = false; } $('s-ok').textContent = id ? 'Salva' : 'Crea progetto'; $('s-del').hidden = !id; $('s-err').textContent = ''; $('s-files').hidden = adopt;
    if (id) { const ph = await DB.blob(id + '/photo'); preview($('s-photo-v'), ph ? [ph] : []); form.old = (await Promise.all(p.arts.filter(a => a.sample === undefined).map(a => DB.blob(`${id}/art/${a.id}`)))).filter(Boolean); } else preview($('s-photo-v'), []); preview($('s-art-v'), form.old);
    form.arts.push(...files); pre(); zonesUi(); $('sheet').showModal(); if (!id) $('s-first').focus();
  }
  $('s-phone').addEventListener('input', e => { const i = e.target, v = digits(i.value), at = digits(i.value.slice(0, i.selectionStart)).length; if (v !== i.value) { i.value = v; i.setSelectionRange(at, at); } });
  $('s-form').addEventListener('input', e => { e.target.removeAttribute('aria-invalid'); if (/^s-(phone|mail)$/.test(e.target.id)) for (const i of ['s-phone', 's-mail']) if (!$(i).value) $(i).removeAttribute('aria-invalid'); $('s-err').textContent = ''; });
  /** Note lunghe: si aprono in grande sopra il modulo, che resta com'e'. Il testo e' lo stesso, si aggiorna mentre si scrive. */
  for (const b of document.querySelectorAll('.memo .grow')) b.onclick = () => { const from = $(b.dataset.for), box = $('memo-in'); $('memo-t').textContent = b.previousElementSibling.firstChild.textContent; box.value = from.value; box.oninput = () => { from.value = box.value; }; $('memo').onclose = () => { from.focus(); }; $('memo').showModal(); box.focus(); box.setSelectionRange(box.value.length, box.value.length); };
  $('memo-ok').onclick = () => $('memo').close();
  $('s-all').onclick = () => { $('sheet').classList.remove('short'); $('s-all').hidden = true; };
  $('sheet').onclose = () => { if ($('sheet').open) return; /* l'avviso di chiusura arriva in ritardo: se intanto e' stata riaperta non va svuotata */ form = null; if ($('s-pic').src) { URL.revokeObjectURL($('s-pic').src); $('s-pic').removeAttribute('src'); } $('s-pic').hidden = true; preview($('s-photo-v'), []); preview($('s-art-v'), []); }; $('s-no').onclick = () => $('sheet').close();
  $('s-form').onsubmit = async e => {
    e.preventDefault(); if (!form || form.lock) return; const v = values(), f = form; const no = check(v), wrong = no.flatMap(q => q[0]); for (const k of ['first', 'last', 'phone', 'mail', 'date']) $(F[k]).setAttribute('aria-invalid', wrong.includes(k)); if (no.length) { shake(wrong.map(k => $(F[k]))); $('s-err').textContent = no.slice(0, 2).map(q => q[1]).join(' '); $(F[wrong[0]]).focus(); return; }
    if (f.pick && !f.zones.size) { $('s-err').textContent = 'Scegli almeno una zona, oppure passa ad Automatico.'; return; } f.lock = true; await picking;
    try {
      const fields = { client: { first: v.first, last: v.last, phone: v.phone, mail: v.mail }, notes: v.notes, title: v.title, state: v.state, date: v.date, desc: v.desc, zones: f.pick ? [...f.zones] : null };
      if (f.adopt && cur?.trial) { const was = { ...cur }; Object.assign(cur, fields); delete cur.trial; if (!await save(true, true)) { Object.assign(cur, was); throw new Error('salvataggio'); } keep(); $('sheet').close(); head(); app.hint(`Salvato in ${name(cur)}.`); if (fields.zones) await open(cur.id); return; }
      if (f.adopt) { cur = { id: DB.newId(), created: Date.now(), versions: [], thumb: null, found: '', arts: [], work: null, ...fields }; scanSaved = ''; artsSaved = new Set(); const ok = await save(true, true); if (!ok) { cur = null; throw new Error('salvataggio'); } ls.set('open', cur.id); keep(); const go = fields.zones && cur.id; $('sheet').close(); head(); if (go) await open(go); return; }
      const mine = f.id && cur && cur.id === f.id; if (mine) await save(true); const p = f.id ? await DB.get(f.id) : { id: DB.newId(), created: Date.now(), versions: [], thumb: null, found: '', arts: [], work: null, fresh: true }, was = JSON.stringify(p.zones || null), b = {};
      Object.assign(p, fields, { updated: Date.now() }); if (f.photo) { b[p.id + '/photo'] = f.photo; b[p.id + '/scan'] = null; p.thumb = await small(f.photo); if (p.work) p.work.params = null; } let n = Math.max(0, ...p.arts.map(a => a.id)); for (const a of f.arts) { p.arts.push({ id: ++n, cut: .08, name: a.name || '' }); b[`${p.id}/art/${n}`] = a; }
      await DB.write(p, b); keep(); $('sheet').close(); if (!f.id) return open(p.id);
      if (mine) { if (f.photo || f.arts.length || was !== JSON.stringify(p.zones)) { saved = app.sig(); await open(p.id); } else { Object.assign(cur, fields, { updated: p.updated }); head(); } } else await refresh();
    } catch (x) { console.error(x); $('s-err').textContent = /quota/i.test(x && x.name) ? 'Spazio del browser esaurito: fai un backup ed elimina qualche progetto.' : 'Non riesco a salvare il progetto.'; } finally { f.lock = false; }
  };
  const keep = () => { navigator.storage?.persist?.().catch(() => {}); };
  async function small(f) { const u = URL.createObjectURL(f), i = new Image(); i.src = u; try { await i.decode(); const k = Math.min(1, 480 / Math.max(i.naturalWidth, i.naturalHeight)), c = el('canvas', { width: Math.round(i.naturalWidth * k), height: Math.round(i.naturalHeight * k) }); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); return await new Promise(r => c.toBlob(r, 'image/jpeg', .82)); } finally { URL.revokeObjectURL(u); } }
  async function drop(id) { const p = await DB.get(id); if (!p || !await ask(p.trial ? 'Eliminare questa prova?' : 'Eliminare questo progetto?', `${p.trial ? title(p) : `${title(p)}, ${who(p)}`}. Foto, stencil e versioni vengono cancellati e non si possono recuperare.`, 'Elimina', true)) return; if (cur && cur.id === id) { while (saving) await saving; cur = null; ls.set('open', null); app.reset(); } await DB.remove(id); if ($('sheet').open) $('sheet').close(); atHome ? await refresh() : await welcome(); }
  $('s-del').onclick = () => drop(form.id);
  async function copy() { if (!await save(true)) return; const p = await DB.get(cur.id), b = {}, old = p.id; p.id = DB.newId(); p.title = title(p) + ' (copia)'; p.created = p.updated = Date.now(); for (const k of await DB.keys(old)) b[p.id + k.slice(old.length)] = await DB.blob(k); await DB.write(p, b); await open(p.id); app.hint('Stai lavorando sulla copia.'); }

  /* ---------- versioni ---------- */
  let vUrls = []; function versions() {
    vUrls.forEach(u => URL.revokeObjectURL(u)); vUrls = []; app.inVersions = id => !!cur && cur.versions.some(v => v.work.layers.some(l => l.art === id));
    $('v-none').hidden = !!cur?.versions.length; $('v-list').replaceChildren(...(cur ? cur.versions : []).map(v => { const i = el('img', { alt: '' }); if (v.thumb) { i.src = URL.createObjectURL(v.thumb); vUrls.push(i.src); } const n = el('input', { value: v.name, maxLength: 200, ariaLabel: 'Nome della versione' }); n.onchange = () => { v.name = n.value.trim() || v.name; n.value = v.name; save(true, true); };
      return el('li', {}, i, n, el('button', { textContent: 'Apri', onclick: () => { app.apply(structuredClone(v.work)); app.hint(`Aperta: ${v.name}`); } }), el('button', { textContent: '×', ariaLabel: 'Elimina ' + v.name, onclick: async () => { if (!await ask('Eliminare questa versione?', v.name, 'Elimina', true)) return; app.mark('versione eliminata', { v: true }); cur.versions = cur.versions.filter(q => q !== v); versions(); save(true, true); } })); }));
  }
  async function addVersion() { if (!cur) return sheet(null, true); if (!app.ph || !app.S.layers.length) return app.hint('Metti prima un tatuaggio sulla foto.'); const { layers, age, sel } = app.work(); let n = cur.versions.length + 1; while (cur.versions.some(v => v.name === 'Versione ' + n)) n++; const me = cur, v = { id: DB.newId(), name: 'Versione ' + n, at: Date.now(), work: { layers, age, sel }, thumb: await app.thumb(200) }; if (cur !== me) return; app.mark('versione salvata', { v: true }); cur.versions = [...cur.versions, v]; versions(); if (await save(true, true)) app.hint(`Salvata: Versione ${n}.`); }
  $('v-add').onclick = addVersion;

  /** Mette uno stencil (File) in un progetto scelto dall'elenco. */
  app.sendTo = async file => {
    const all = (await DB.all()).sort((a, b) => b.updated - a.updated), d = $('pick'), row = (t, s, f) => el('button', { onclick: () => { d.close(); f(); } }, t, el('span', { textContent: s })); $('pick-t').textContent = 'In quale progetto?';
    $('pick-list').replaceChildren(row('Nuovo progetto', 'Crea la scheda con questo stencil già dentro', () => sheet(null, false, null, [file])), ...all.map(p => row(name(p), (p.trial ? 'Senza progetto' : title(p)) + (cur && cur.id === p.id ? ', aperto adesso' : ''), async () => { if (!cur || cur.id !== p.id) await open(p.id); else app.view('edit'); if (cur && cur.id === p.id) await app.addArt(file, file.name.replace(/\.png$/, '')); }))); d.showModal();
  };

  /* ---------- file ---------- */
  const safe = s => s.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 90) || 'progetto'; app.fileName = () => cur ? safe(cur.trial ? title(cur) : `${who(cur)} - ${title(cur)}`) : 'calco';
  async function exportOne() { if (!cur) return sheet(null, true); if (!await save(true)) return; app.hint('Preparo il file…', true); if (await app.download(app.fileName() + '.json', await DB.exportFile([cur.id]))) app.hint('File del progetto pronto.'); }
  async function backup() { if (cur) await save(true); const ids = (await DB.all()).map(p => p.id); if (!ids.length && !(await app.stencils()).length && !await app.chats()) return app.hint('Non ci sono progetti da salvare.'); const d = new Date(), z = n => String(n).padStart(2, '0'); $('h-backup').disabled = true; try { if (await app.download(`backup-calco-${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}.json`, await DB.exportFile(ids, true))) { ls.set('backup', Date.now()); app.hint('Backup pronto.'); } } finally { $('h-backup').disabled = false; } if (atHome) gallery(); }
  $('imp-file').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { const r = await DB.importFile(f, PARTS); app.reloadChats(); await home(); const s = (n, a, b) => n === 1 ? a : `${n} ${b}`; await ask('Importazione finita', [r.added ? s(r.added, 'Un progetto aggiunto.', 'progetti aggiunti.') : '', r.same ? s(r.same, 'Un progetto era già presente.', 'progetti erano già presenti.') : '', r.bad ? s(r.bad, 'Un progetto non era leggibile.', 'progetti non erano leggibili.') : '', r.stencils ? s(r.stencils, 'Uno stencil aggiunto.', 'stencil aggiunti.') : '', r.chats ? s(r.chats, 'Una chat aggiunta.', 'chat aggiunte.') : ''].filter(Boolean).join(' ') || 'Il file è vuoto.', 'Ho capito'); } catch (x) { await ask('Importazione non riuscita', x.message, 'Ho capito'); } };
  const imp = () => $('imp-file').click(); const newOne = () => sheet(); $('h-new').onclick = $('h-new2').onclick = newOne; $('h-free').onclick = free; $('h-imp').onclick = imp; $('h-backup').onclick = backup; app.backup = backup; app.imp = imp;
  const saveNow = async () => { if (!cur || cur.trial) return atHome ? null : app.ph ? sheet(null, true) : app.hint('Carica prima la foto del cliente.'); if (app.S.tool) app.tool(app.S.tool); if (await save(true)) app.hint('Progetto salvato.'); }; $('proj').onclick = () => cur && !cur.trial ? sheet(cur.id) : sheet(null, true); $('save').onclick = () => saveNow();

  /* ---------- menu ---------- */
  const click = id => () => $(id).click(), S = app.S;
  const away = () => atHome || inStudio();
  const extra = initInstall({ save: async () => { if (app.drawing()) { app.hint('Aspetta che il disegno sia finito, poi aggiorna.'); return false; } if (!await save(true)) return false; await app.flush(); } });
  app.extra = extra; const real = () => cur && !cur.trial;
  const EXP = 'Esporta', PRJ = 'Progetto';
  initMenu($('menus'), () => { const o = !app.ph; return [
    [EXP, [{ t: 'Foto', i: 'photo', k: 'Ctrl+E', f: app.exportPhoto, off: o }, { t: 'Prima e dopo', i: 'split', f: app.exportPair, off: o || !S.layers.length }, S.v3 && { t: 'Immagine della vista 3D', i: 'cube', f: app.export3 }, { t: 'Video che gira', i: 'turn', f: app.video, off: o }, { t: 'File del progetto', i: 'folder', f: exportOne, off: !cur }]],
    ...(S.layers.length || app.canPaste() ? [['Tatuaggio', [{ t: 'Copia', i: 'dup', k: 'Ctrl+C', f: () => app.copyTat(), off: o || !S.layers[S.sel] }, { t: 'Incolla', i: 'paste', k: 'Ctrl+V', f: () => app.pasteTat(), off: o || !app.canPaste() }]]] : []),
    [PRJ, [{ t: 'Versioni', i: 'ver', f: () => app.panelOpen('vers'), off: o }, real() && { t: 'Scheda del progetto', i: 'pencil', f: () => sheet(cur.id) }, { t: 'Duplica', i: 'dup', f: copy, off: !cur }, { t: 'Cambia foto', i: 'photo', f: click('photo-file') }, { t: 'Scansiona pelle e zone', i: 'eye', f: () => app.rescan('all'), off: o }, { t: cur?.trial ? 'Elimina questa prova' : 'Elimina progetto', i: 'del', bad: true, f: () => drop(cur.id), off: !cur }]],
  ]; });
  addEventListener('keydown', e => {
    if (document.querySelector('dialog[open]')) return; const k = e.key.toLowerCase(); if (e.altKey && !e.ctrlKey && !e.metaKey && e.code === 'KeyN') { e.preventDefault(); return newOne(); } if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
    const f = { s: () => inStudio() || saveNow(), o: () => atHome || home(), e: () => away() || app.exportPhoto(), j: () => away() || !S.layers[S.sel] || $('dup').click() }[k]; if (f) { e.preventDefault(); f(); }
  });

  /* ---------- avvio ---------- */
  const again = performance.getEntriesByType?.('navigation')[0]?.type === 'reload', start = async d => { const id = ls.get('open'); if (id && (again || d?.back) && await DB.get(id).catch(() => null)) await open(id); else await welcome(); // ricaricando si resta sul lavoro aperto, aprendo l'app si parte dalla home
     if (d && d.sheet) await sheet(d.sheet.id, false, d.sheet.v); };
  const hot = window.claude?.hot; hot?.snapshot?.(() => form && !form.adopt ? { back: true, sheet: { id: form.id, v: values() } } : { back: true }); if (hot?.ready) hot.ready(start); else await start(hot?.data ?? {});
  app.state = () => ({ cur, atHome, saved: $('saved').textContent });
}

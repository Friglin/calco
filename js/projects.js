// Progetti: galleria, scheda cliente, menu, salvataggio automatico, versioni.
import * as DB from './store.js';
import { initMenu } from './menu.js';
const $ = id => document.getElementById(id), el = (t, o = {}, ...c) => { const e = Object.assign(document.createElement(t), o); e.append(...c); return e; };
const STATES = ['Da iniziare', 'In lavorazione', 'Da approvare', 'Approvato', 'Completato'];
const ls = { get: k => { try { return localStorage.getItem('pt-' + k); } catch { return null; } }, set: (k, v) => { try { v === null ? localStorage.removeItem('pt-' + k) : localStorage.setItem('pt-' + k, v); } catch { /* facoltativo */ } } };
const who = p => `${p.client.first} ${p.client.last}`.trim(), title = p => p.title || 'Senza titolo', day = t => new Date(t).toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric' }), plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const localDay = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };

export async function initProjects(app) {
  let cur = null, saved = '', seen = '', seenAt = 0, scanSaved = '', artsSaved = new Set(), saving = null, atHome = false, list = [], urls = [], failed = false, opening = 0;
  const lasting = await DB.openStore(), PARTS = Object.keys(app.PARTS);

  /* ---------- finestre ---------- */
  const ask = (t, p, ok, bad) => new Promise(done => { const d = $('ask'); $('ask-t').textContent = t; $('ask-p').textContent = p; $('ask-ok').textContent = ok; $('ask-ok').style.background = bad ? 'var(--bad)' : ''; let v = false; $('ask-ok').onclick = () => { v = true; d.close(); }; $('ask-no').onclick = () => d.close(); d.onclose = () => done(v); d.showModal(); $('ask-no').focus(); });
  $('keys-ok').onclick = () => $('keys').close();

  /* ---------- salvataggio ---------- */
  const status = (t, bad) => { $('saved').textContent = t; $('saved').className = bad ? 'bad' : ''; };
  function head() { $('proj-t').textContent = cur ? title(cur) : 'Prova libera'; $('proj-c').textContent = cur ? who(cur) : 'Non salvata: crea un progetto'; versions(); }
  async function store() {
    const p = cur, sig = app.sig(), sc = app.scanSig(), b = {}; p.work = app.work(); const arts = app.arts();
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
    return !(app.ph && app.ph.blob && !app.ph.demo) || ask('Questa prova non è salvata', 'Per tenerla, annulla e scegli "Salva" nel menu File. Se continui la perdi.', 'Continua senza salvare', true);
  }

  /* ---------- apertura ---------- */
  async function open(id) {
    const turn = ++opening; if (!await leave()) return; const p = await DB.get(id); if (!p) { app.hint('Progetto non trovato.'); return home(); }
    const [photo, scan] = await Promise.all([DB.blob(id + '/photo'), DB.blob(id + '/scan')]), arts = await Promise.all(p.arts.map(async a => ({ ...a, ...(a.sample === undefined ? { blob: await DB.blob(`${id}/art/${a.id}`) } : {}) }))); if (turn !== opening) return;
    cur = null; hideHome(); let r; try { r = await app.load({ photo, scan, work: p.work, arts, zones: p.zones }); } catch (x) { console.error(x); app.reset(); r = { done: Promise.resolve() }; app.hint('La foto di questo progetto non si apre.'); }
    cur = p; ls.set('open', id); saved = app.sig(); seen = saved; scanSaved = scan ? app.scanSig() : (app.ph ? app.scanSig().split(',')[0] + ',' : ''); artsSaved = new Set(arts.filter(a => a.blob).map(a => a.id)); status(lasting ? 'Salvato' : 'Solo finché la pagina è aperta', !lasting); head();
    if (p.fresh) r.done.then(() => { if (cur !== p) return; delete p.fresh; if (app.ph && !app.S.layers.length && p.arts.length) app.place(p.arts[0].id); });
  }
  async function free() { if (!await leave()) return; opening++; cur = null; ls.set('open', null); hideHome(); await app.demo(); status(''); head(); }

  /* ---------- galleria ---------- */
  function hideHome() { atHome = false; $('home').hidden = true; document.body.classList.remove('home'); for (const e of [$('stage'), document.querySelector('aside')]) e.inert = false; }
  async function home() {
    if (cur && !await leave()) return; if (cur) { cur = null; ls.set('open', null); app.reset(); } opening++; atHome = true; $('home').hidden = false; document.body.classList.add('home'); for (const e of [$('stage'), document.querySelector('aside')]) e.inert = true; status(lasting ? '' : 'Questo browser non conserva i progetti', !lasting); head(); await refresh();
  }
  async function refresh() { try { list = await DB.all(); } catch (x) { console.error(x); list = []; status('Archivio non leggibile', true); } gallery(); }
  function gallery() {
    const words = plain($('h-q').value).split(/\s+/).filter(Boolean), st = $('h-state').value, by = $('h-sort').value;
    const shown = list.filter(p => (!st || p.state === st) && words.every(w => plain([who(p), title(p), p.desc, p.notes, p.client.phone, p.client.mail, p.found, ...(p.zones || []).map(z => app.PARTS[z][0])].join(' ')).includes(w)))
      .sort((a, b) => by === 'last' ? (a.client.last + a.client.first).localeCompare(b.client.last + b.client.first, 'it') : by === 'date' ? (a.date || '9999').localeCompare(b.date || '9999') : b.updated - a.updated);
    urls.forEach(u => URL.revokeObjectURL(u)); urls = [];
    $('h-grid').replaceChildren(...shown.map(p => {
      const pic = el('span', { className: 'pic' }); if (p.thumb) { const u = URL.createObjectURL(p.thumb); urls.push(u); pic.append(el('img', { src: u, alt: '' })); } else pic.textContent = 'Senza foto';
      const zone = p.zones ? p.zones.map(z => app.PARTS[z][0]).join(', ') : p.found, b = el('button', { className: 'open', onclick: () => open(p.id) }, pic, el('b', { textContent: who(p) }), el('span', { textContent: [title(p), zone].filter(Boolean).join(', ') }), el('span', { className: 'st', textContent: p.state + (p.date ? ', ' + day(localDay(p.date)) : '') }));
      return el('li', {}, b, el('button', { className: 'more', textContent: '···', ariaLabel: `Scheda di ${who(p)}, ${title(p)}`, title: 'Scheda del progetto', onclick: () => sheet(p.id) }));
    }));
    const none = !list.length; $('h-empty').hidden = shown.length > 0; $('h-empty').classList.toggle('few', !none); $('h-empty-t').textContent = none ? 'Un progetto per ogni cliente' : 'Nessun progetto trovato'; $('h-empty-p').textContent = none ? 'Foto della pelle, stencil, zone e proposte restano insieme e li ritrovi quando il cliente torna.' : 'Prova con un altro nome o cambia lo stato scelto.'; $('h-free').hidden = $('h-imp').hidden = !none;
    for (const i of ['h-q', 'h-state', 'h-sort', 'h-new']) $(i).hidden = none; const last = +ls.get('backup') || 0, old = !none && Date.now() - last > 14 * 864e5; $('h-warn').hidden = !old && lasting; $('h-warn').className = lasting ? '' : 'bad'; $('h-backup').hidden = none;
    $('h-warn').firstElementChild.textContent = lasting ? (last ? `Ultimo backup: ${day(last)}.` : 'Non hai ancora fatto un backup.') : 'Qui il browser non conserva i dati: prima di chiudere esporta i progetti.';
  }
  $('h-state').append(new Option('Tutti gli stati', ''), ...STATES.map(s => new Option(s, s))); for (const i of ['h-q', 'h-state', 'h-sort']) $(i).addEventListener('input', gallery);

  /* ---------- scheda ---------- */
  const F = { first: 's-first', last: 's-last', phone: 's-phone', mail: 's-mail', notes: 's-notes', title: 's-name', state: 's-state', date: 's-date', desc: 's-desc' };
  let form = null; $('s-state').append(...STATES.map(s => new Option(s, s)));
  const values = () => Object.fromEntries(Object.entries(F).map(([k, i]) => [k, $(i).value.trim()]));
  const zonesUi = () => { $('s-auto').setAttribute('aria-pressed', !form.pick); $('s-pick').setAttribute('aria-pressed', form.pick); $('s-zones').hidden = !form.pick; for (const b of $('s-zones').children) b.setAttribute('aria-pressed', form.zones.has(b.value)); };
  $('s-zones').append(...PARTS.map(k => el('button', { type: 'button', value: k, textContent: app.PARTS[k][0], onclick: () => { form.zones.has(k) ? form.zones.delete(k) : form.zones.add(k); zonesUi(); } }))); $('s-auto').onclick = () => { form.pick = false; zonesUi(); }; $('s-pick').onclick = () => { form.pick = true; zonesUi(); };
  const preview = (box, files) => { box.querySelectorAll('img').forEach(i => URL.revokeObjectURL(i.src)); box.replaceChildren(...files.map(f => el('img', { src: URL.createObjectURL(f), alt: '' }))); };
  const opens = async f => { const u = URL.createObjectURL(f), i = new Image(); i.src = u; try { await i.decode(); return true; } catch { return false; } finally { URL.revokeObjectURL(u); } };
  async function pickFiles(input, add) { const good = []; for (const f of input.files) if (await opens(f)) good.push(f); $('s-err').textContent = good.length < input.files.length ? 'Un file non si apre. Usa JPG, PNG o WebP (le foto HEIC vanno convertite).' : ''; input.value = ''; if (good.length && form) add(good); }
  $('s-photo').onchange = e => pickFiles(e.target, f => { form.photo = f[0]; preview($('s-photo-v'), [f[0]]); }); $('s-art').onchange = e => pickFiles(e.target, f => { form.arts.push(...f); preview($('s-art-v'), [...form.old, ...form.arts]); });
  $('s-known').onchange = e => { const p = form.known[+e.target.value]; if (p) for (const k of ['first', 'last', 'phone', 'mail']) $(F[k]).value = p.client[k]; if (p) $('s-notes').value = p.notes; };
  /** id: modifica; adopt: trasforma in progetto la prova in corso; draft: testi da rimettere dopo un ricaricamento. */
  async function sheet(id = null, adopt = false, draft = null) {
    if (id && cur && id === cur.id) await save(); const p = id ? await DB.get(id) : null; if (id && !p) return; const everyone = await DB.all().catch(() => []);
    form = { id, adopt, pick: !!(p && p.zones), zones: new Set(p && p.zones || []), photo: null, arts: [], old: [], known: [...new Map(everyone.sort((a, b) => a.updated - b.updated).map(q => [plain(who(q)), q])).values()].sort((a, b) => who(a).localeCompare(who(b), 'it')) };
    const v = draft || (p ? { ...p.client, notes: p.notes, title: p.title, state: p.state, date: p.date, desc: p.desc } : { state: adopt ? STATES[1] : STATES[0] }); for (const [k, i] of Object.entries(F)) { $(i).value = v[k] || ''; $(i).removeAttribute('aria-invalid'); } if (!STATES.includes(v.state)) $('s-state').value = STATES[0];
    $('s-known-l').hidden = !!id || !form.known.length; $('s-known').replaceChildren(new Option('Cliente nuovo', ''), ...form.known.map((q, i) => new Option(who(q), i))); $('s-title').textContent = id ? 'Scheda del progetto' : adopt ? 'Salva come progetto' : 'Nuovo progetto'; $('s-ok').textContent = id ? 'Salva scheda' : 'Crea progetto'; $('s-del').hidden = !id; $('s-err').textContent = ''; $('s-files').hidden = adopt;
    if (id) { const ph = await DB.blob(id + '/photo'); preview($('s-photo-v'), ph ? [ph] : []); form.old = (await Promise.all(p.arts.filter(a => a.sample === undefined).map(a => DB.blob(`${id}/art/${a.id}`)))).filter(Boolean); } else preview($('s-photo-v'), []); preview($('s-art-v'), form.old);
    zonesUi(); $('sheet').showModal(); if (!id) $('s-first').focus();
  }
  $('s-form').addEventListener('input', e => { e.target.removeAttribute('aria-invalid'); $('s-err').textContent = ''; });
  $('sheet').onclose = () => { form = null; preview($('s-photo-v'), []); preview($('s-art-v'), []); }; $('s-no').onclick = () => $('sheet').close();
  $('s-form').onsubmit = async e => {
    e.preventDefault(); if (!form || form.lock) return; const v = values(), f = form; let bad = null; for (const k of ['first', 'last']) { $(F[k]).setAttribute('aria-invalid', !v[k]); if (!v[k]) bad ||= F[k]; } if (bad) { $('s-err').textContent = 'Servono nome e cognome del cliente.'; $(bad).focus(); return; }
    if (f.pick && !f.zones.size) { $('s-err').textContent = 'Scegli almeno una zona, oppure passa ad Automatico.'; return; } f.lock = true;
    try {
      const fields = { client: { first: v.first, last: v.last, phone: v.phone, mail: v.mail }, notes: v.notes, title: v.title, state: v.state, date: v.date, desc: v.desc, zones: f.pick ? [...f.zones] : null };
      if (f.adopt) { cur = { id: DB.newId(), created: Date.now(), versions: [], thumb: null, found: '', arts: [], work: null, ...fields }; scanSaved = ''; artsSaved = new Set(); const ok = await save(true, true); if (!ok) { cur = null; throw new Error('salvataggio'); } ls.set('open', cur.id); keep(); const go = fields.zones && cur.id; $('sheet').close(); head(); if (go) await open(go); return; }
      const mine = f.id && cur && cur.id === f.id; if (mine) await save(true); const p = f.id ? await DB.get(f.id) : { id: DB.newId(), created: Date.now(), versions: [], thumb: null, found: '', arts: [], work: null, fresh: true }, was = JSON.stringify(p.zones || null), b = {};
      Object.assign(p, fields, { updated: Date.now() }); if (f.photo) { b[p.id + '/photo'] = f.photo; b[p.id + '/scan'] = null; p.thumb = await small(f.photo); if (p.work) p.work.params = null; } let n = Math.max(0, ...p.arts.map(a => a.id)); for (const a of f.arts) { p.arts.push({ id: ++n, cut: .08, name: a.name || '' }); b[`${p.id}/art/${n}`] = a; }
      await DB.write(p, b); keep(); $('sheet').close(); if (!f.id) return open(p.id);
      if (mine) { if (f.photo || f.arts.length || was !== JSON.stringify(p.zones)) { saved = app.sig(); await open(p.id); } else { Object.assign(cur, fields, { updated: p.updated }); head(); } } else await refresh();
    } catch (x) { console.error(x); $('s-err').textContent = /quota/i.test(x && x.name) ? 'Spazio del browser esaurito: fai un backup ed elimina qualche progetto.' : 'Non riesco a salvare il progetto.'; } finally { f.lock = false; }
  };
  const keep = () => { navigator.storage?.persist?.().catch(() => {}); };
  async function small(f) { const u = URL.createObjectURL(f), i = new Image(); i.src = u; try { await i.decode(); const k = Math.min(1, 480 / Math.max(i.naturalWidth, i.naturalHeight)), c = el('canvas', { width: Math.round(i.naturalWidth * k), height: Math.round(i.naturalHeight * k) }); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); return await new Promise(r => c.toBlob(r, 'image/jpeg', .82)); } finally { URL.revokeObjectURL(u); } }
  async function drop(id) { const p = await DB.get(id); if (!p || !await ask('Eliminare questo progetto?', `${title(p)}, ${who(p)}. Foto, stencil e versioni vengono cancellati e non si possono recuperare.`, 'Elimina', true)) return; if (cur && cur.id === id) { while (saving) await saving; cur = null; ls.set('open', null); app.reset(); } await DB.remove(id); if ($('sheet').open) $('sheet').close(); atHome ? await refresh() : await home(); }
  $('s-del').onclick = () => drop(form.id);
  async function copy() { if (!await save(true)) return; const p = await DB.get(cur.id), b = {}, old = p.id; p.id = DB.newId(); p.title = title(p) + ' (copia)'; p.created = p.updated = Date.now(); for (const k of await DB.keys(old)) b[p.id + k.slice(old.length)] = await DB.blob(k); await DB.write(p, b); await open(p.id); app.hint('Stai lavorando sulla copia.'); }

  /* ---------- versioni ---------- */
  let vUrls = []; function versions() {
    vUrls.forEach(u => URL.revokeObjectURL(u)); vUrls = []; app.inVersions = id => !!cur && cur.versions.some(v => v.work.layers.some(l => l.art === id));
    $('v-list').replaceChildren(...(cur ? cur.versions : []).map(v => { const i = el('img', { alt: '' }); if (v.thumb) { i.src = URL.createObjectURL(v.thumb); vUrls.push(i.src); } const n = el('input', { value: v.name, maxLength: 200, ariaLabel: 'Nome della versione' }); n.onchange = () => { v.name = n.value.trim() || v.name; n.value = v.name; save(true, true); };
      return el('li', {}, i, n, el('button', { textContent: 'Apri', onclick: () => { app.apply(structuredClone(v.work)); app.hint(`Aperta: ${v.name}`); } }), el('button', { textContent: '×', ariaLabel: 'Elimina ' + v.name, onclick: async () => { if (!await ask('Eliminare questa versione?', v.name, 'Elimina', true)) return; cur.versions = cur.versions.filter(q => q !== v); versions(); save(true, true); } })); }));
  }
  async function addVersion() { if (!cur) return sheet(null, true); if (!app.ph || !app.S.layers.length) return app.hint('Metti prima un tatuaggio sulla foto.'); const { layers, age, sel } = app.work(); let n = cur.versions.length + 1; while (cur.versions.some(v => v.name === 'Versione ' + n)) n++; cur.versions.push({ id: DB.newId(), name: 'Versione ' + n, at: Date.now(), work: { layers, age, sel }, thumb: await app.thumb(200) }); versions(); if (await save(true, true)) app.hint(`Salvata: Versione ${n}.`); }
  $('v-add').onclick = addVersion;

  /* ---------- file ---------- */
  const safe = s => s.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 90) || 'progetto'; app.fileName = () => cur ? safe(`${who(cur)} - ${title(cur)}`) : 'prova-tatuaggio';
  async function exportOne() { if (!cur) return sheet(null, true); if (!await save(true)) return; app.hint('Preparo il file…', true); if (await app.download(app.fileName() + '.json', await DB.exportFile([cur.id]))) app.hint('File del progetto pronto.'); }
  async function backup() { if (cur) await save(true); const ids = (await DB.all()).map(p => p.id); if (!ids.length) return app.hint('Non ci sono progetti da salvare.'); const d = new Date(), z = n => String(n).padStart(2, '0'); $('h-backup').disabled = true; try { if (await app.download(`backup-tatuaggi-${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}.json`, await DB.exportFile(ids))) { ls.set('backup', Date.now()); app.hint('Backup pronto.'); } } finally { $('h-backup').disabled = false; } if (atHome) gallery(); }
  $('imp-file').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { const r = await DB.importFile(f, PARTS); await home(); const s = (n, a, b) => n === 1 ? a : `${n} ${b}`; await ask('Importazione finita', [r.added ? s(r.added, 'Un progetto aggiunto.', 'progetti aggiunti.') : '', r.same ? s(r.same, 'Un progetto era già presente.', 'progetti erano già presenti.') : '', r.bad ? s(r.bad, 'Un progetto non era leggibile.', 'progetti non erano leggibili.') : ''].filter(Boolean).join(' ') || 'Il file è vuoto.', 'Ho capito'); } catch (x) { await ask('Importazione non riuscita', x.message, 'Ho capito'); } };
  const imp = () => $('imp-file').click(); const newOne = () => sheet(); $('h-new').onclick = $('h-new2').onclick = newOne; $('h-free').onclick = free; $('h-imp').onclick = imp; $('h-backup').onclick = backup;
  const saveNow = async () => { if (!cur) return atHome ? null : app.ph ? sheet(null, true) : null; if (app.S.tool) app.tool(app.S.tool); if (await save(true)) app.hint('Progetto salvato.'); }; $('proj').onclick = () => cur ? sheet(cur.id) : sheet(null, true);

  /* ---------- menu ---------- */
  const click = id => () => $(id).click(), S = app.S;
  initMenu($('menus'), [
    ['File', () => [{ t: 'Nuovo progetto…', k: 'Alt+N', f: newOne }, { t: 'Apri progetto…', k: 'Ctrl+O', f: home, off: atHome }, { t: 'Prova senza progetto', f: free }, null, { t: 'Salva', k: 'Ctrl+S', f: saveNow, off: atHome || !(cur || app.ph) }, { t: 'Duplica progetto', f: copy, off: !cur }, null, { t: 'Carica foto…', f: click('photo-file'), off: atHome }, { t: 'Carica stencil…', f: click('tattoo-file'), off: atHome }, { t: 'Esporta foto', k: 'Ctrl+E', f: app.exportPhoto, off: atHome || !app.ph }, null, { t: 'Esporta file del progetto', f: exportOne, off: !cur }, { t: 'Importa progetto o backup…', f: imp }, { t: 'Backup di tutti i progetti', f: backup }, null, { t: 'Chiudi progetto', f: home, off: !cur }]],
    ['Modifica', () => { const l = !atHome && S.layers[S.sel]; return [{ t: 'Annulla', k: 'Ctrl+Z', f: click('undo'), off: atHome || $('undo').disabled }, { t: 'Ripeti', k: 'Ctrl+Maiusc+Z', f: click('redo'), off: atHome || $('redo').disabled }, null, { t: 'Duplica tatuaggio', k: 'Ctrl+J', f: click('dup'), off: !l }, { t: 'Specchia tatuaggio', f: click('flip'), off: !l }, { t: 'Ripristina proporzioni', f: click('ratio'), off: !l || $('ratio').hidden }, { t: 'Rimuovi tatuaggio', f: click('del'), off: !l }]; }],
    ['Progetto', () => { const o = atHome || !app.ph; return [{ t: 'Scheda del progetto…', f: () => sheet(cur.id), off: !cur }, { t: 'Salva versione', f: addVersion, off: o }, null, { t: 'Correggi pelle', f: () => app.tool('mask'), off: o }, { t: 'Correggi confini delle zone', f: () => app.tool('zone'), off: o }, { t: 'Imposta i centimetri', f: () => app.tool('ruler'), off: o }, null, { t: 'Elimina progetto…', f: () => drop(cur.id), off: !cur }]; }],
    ['Vista', () => { const o = atHome || !app.ph; return [{ t: 'Adatta', k: 'F', f: app.fitView, off: o }, { t: 'Ingrandisci', f: () => app.zoom(1.25), off: o }, { t: 'Riduci', f: () => app.zoom(.8), off: o }, null, { t: 'Griglia 1 cm', k: 'G', f: click('grid'), on: S.grid, off: o }, { t: 'Vista 3D', k: 'V', f: click('v3d'), on: S.v3, off: o }, { t: 'Colori delle zone', k: 'Z', f: app.colors, on: S.zones, off: o }]; }],
    ['Aiuto', () => [{ t: 'Comandi rapidi', f: () => $('keys').showModal() }, { t: 'Dove stanno i progetti', f: () => ask('Dove stanno i progetti', 'Schede e foto sono salvate solo in questo browser, su questo dispositivo, senza password. Se cancelli i dati del browser spariscono: fai spesso un backup dal menu File e conservalo al sicuro.', 'Ho capito') }]],
  ]);
  addEventListener('keydown', e => {
    if (document.querySelector('dialog[open]')) return; const k = e.key.toLowerCase(); if (e.altKey && !e.ctrlKey && !e.metaKey && e.code === 'KeyN') { e.preventDefault(); return newOne(); } if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
    const f = { s: saveNow, o: () => atHome || home(), e: () => atHome || app.exportPhoto(), j: () => atHome || !S.layers[S.sel] || $('dup').click() }[k]; if (f) { e.preventDefault(); f(); }
  });

  /* ---------- avvio ---------- */
  const start = async d => { const id = ls.get('open'); if (id && await DB.get(id).catch(() => null)) await open(id); else await home(); if (d && d.sheet) await sheet(d.sheet.id, false, d.sheet.v); };
  const hot = window.claude?.hot; hot?.snapshot?.(() => form && !form.adopt ? { sheet: { id: form.id, v: values() } } : {}); if (hot?.ready) hot.ready(start); else await start(hot?.data ?? {});
  app.state = () => ({ cur, atHome, saved: $('saved').textContent });
}

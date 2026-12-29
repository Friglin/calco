// Nei nella schermata Prova: pannello, pennello rosso e lazo per segnarli, cerchi sulla foto, avviso se il disegno ci passa sopra. I conti sono in moles.js.
import { outline, same, encloses, tight } from './moles.js';
import { calm } from './motion.js';
import { calc } from './calc.js';
import { sampleUV } from './geometry.js';
import { toPath } from './edges.js';
const $ = id => document.getElementById(id), el = (t, o = {}, ...c) => { const e = Object.assign(document.createElement(t), o); e.append(...c); return e; };
const RED = '#ff4a3d', r5 = v => Math.round(v * 1e5) / 1e5;
export const size = mm => mm < 1 ? 'meno di 1 mm' : `circa ${Math.round(mm)} mm`;
/** Nei letti da un file o dall'archivio: tiene solo quelli con la forma attesa. */
export const tidy = l => Array.isArray(l) ? l.filter(m => m && [m.x, m.y, m.long].every(Number.isFinite) && m.long > 0 && Array.isArray(m.loop) && m.loop.length > 2 && m.loop.length < 200 && m.loop.every(p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite))).slice(0, 300).map(m => ({ x: m.x, y: m.y, long: m.long, loop: m.loop, ...(m.auto ? { auto: true } : {}) })) : null;
/** Meno punti, stessa forma: basta e avanza per un neo. */
const thin = (l, n = 36) => l.length <= n ? l : Array.from({ length: n }, (_, i) => l[Math.floor(i * l.length / n)]);

export function initNei(app) {
  const S = app.S; let open = false, hot = null, back = [], run = null, busy = null, shown = '', near = { k: '' }; S.ntool = 'brush';
  const all = () => app.ph?.nei || [], mm = m => m.long * app.g.grid[0] / app.ph.W / app.g.perCm * 10, cov = $('neimap');
  /** Si cambia sempre l'elenco intero, mai quello vecchio: cosi' Annulla e il salvataggio lo riconoscono. */
  function put(l) { app.ph.nei = l; near.k = ''; shown = ''; cov.key = ''; bar(); app.ui(); app.draw(); }
  const change = l => { back.push(all()); if (back.length > 40) back.shift(); put(l); };
  const drop = m => { const was = all(), me = app.ph; put(was.filter(q => q !== m)); app.hint('Neo tolto.', false, ['Annulla', () => { if (app.ph === me) put(was); }]); };

  /* ---------- pennello e lazo ---------- */
  const at = p => { const V = S.view; return [(p[0] - V.x) / V.s, (p[1] - V.y) / V.s]; };
  /** Durante il segno si ridisegna solo questo livello, non la foto. */
  let soon = 0; const again = () => { cov.key = ''; soon ||= requestAnimationFrame(() => { soon = 0; if (app.ph) tick(); }); };
  function down(p) { const q = at(p); run = { lazo: S.ntool === 'lazo', on: S.add, r: S.bs / 2 / S.view.s, pts: [q] }; again(); }
  function move(p) { if (!run) return; const q = at(p), l = run.pts.at(-1); if (Math.hypot(q[0] - l[0], q[1] - l[1]) * S.view.s < 2.5) return; run.pts.push(q); again(); }
  function cancel() { run = null; again(); }
  /** La mano fa tanti trattini: qui diventano una curva sola. */
  const curve = (x, l) => { x.moveTo(...l[0]); for (let i = 1; i < l.length - 1; i++) x.quadraticCurveTo(...l[i], (l[i][0] + l[i + 1][0]) / 2, (l[i][1] + l[i + 1][1]) / 2); const e = l.at(-1); x.lineTo(e[0] + (l.length < 2 ? .01 : 0), e[1]); };
  /** La traccia come area: il pennello largo quanto si vede, il lazo chiuso da solo col suo bordo. Un tocco, o una riga che non racchiude niente, col lazo valgono come una pennellata. */
  function trace(x, R, fill) {
    const { pts } = R, ring = R.lazo && pts.length > 2 && Math.max(...[0, 1].map(k => Math.max(...pts.map(p => p[k])) - Math.min(...pts.map(p => p[k])))) * S.view.s > 8 && encloses(pts); x.beginPath(); curve(x, pts); x.lineCap = x.lineJoin = 'round';
    if (ring) { x.closePath(); x.fillStyle = fill; x.fill(); if (R.solid) { x.lineWidth = 6 / S.view.s; x.strokeStyle = fill; x.stroke(); } return; } x.lineWidth = 2 * (R.lazo ? 14 / S.view.s : R.r); x.strokeStyle = fill; x.stroke();
  }
  const waiting = new Set();
  async function up() {
    const R = run, ph = app.ph; run = null; again(); if (!R || !ph) return; const r = R.lazo ? 14 / S.view.s : R.r, X = R.pts.map(p => p[0]), Y = R.pts.map(p => p[1]); let x0 = Math.min(...X) - r, x1 = Math.max(...X) + r, y0 = Math.min(...Y) - r, y1 = Math.max(...Y) + r; const pad = Math.max(8, .7 * Math.max(x1 - x0, y1 - y0));
    x0 = Math.max(0, Math.floor(x0 - pad)); y0 = Math.max(0, Math.floor(y0 - pad)); x1 = Math.min(ph.W, Math.ceil(x1 + pad)); y1 = Math.min(ph.H, Math.ceil(y1 + pad)); if (x1 - x0 < 4 || y1 - y0 < 4) return app.draw();
    const side = Math.max(x1 - x0, y1 - y0), k = side > 300 ? 300 / side : side < 120 ? Math.min(3, 120 / side) : 1, w = Math.max(4, Math.round((x1 - x0) * k)), h = Math.max(4, Math.round((y1 - y0) * k)), crop = f => { const c = el('canvas', { width: w, height: h }), x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.scale(w / (x1 - x0), h / (y1 - y0)); x.translate(-x0, -y0); f(x); return x.getImageData(0, 0, w, h).data; };
    const a = crop(x => trace(x, { ...R, solid: true }, '#000')), region = Uint8Array.from({ length: w * h }, (_, i) => a[i * 4 + 3] > 127 ? 1 : 0), out = p => [x0 + p[0] / w * (x1 - x0), y0 + p[1] / h * (y1 - y0)], inn = (x, y) => { const i = Math.floor((x - x0) / (x1 - x0) * w), j = Math.floor((y - y0) / (y1 - y0) * h); return i >= 0 && j >= 0 && i < w && j < h && region[j * w + i] > 0; };
    if (!R.on) { const l = all(), stay = l.filter(m => ![[m.x, m.y], ...m.loop].some(([u, v]) => inn(u * ph.W, v * ph.H))); if (stay.length < l.length) { change(stay); app.hint(l.length - stay.length > 1 ? `Tolti ${l.length - stay.length} nei.` : 'Neo tolto.'); } else { app.hint('Qui non c\'è un neo segnato.'); app.draw(); } return; }
    const px = crop(x => x.drawImage(ph.work, 0, 0)), ok = new Uint8Array(w * h); let skin = 0; for (let i = 0; i < ok.length; i++) { const [u, v] = out([i % w + .5, ((i / w) | 0) + .5]); if (ph.mask[Math.min(ph.h - 1, v / ph.H * ph.h | 0) * ph.w + Math.min(ph.w - 1, u / ph.W * ph.w | 0)]) { ok[i] = 1; skin++; } }
    if (!region.some(v => v)) return app.draw(); // fuori dalla foto
    const mole = q => { const c = out([q.x, q.y]); return { x: r5(c[0] / ph.W), y: r5(c[1] / ph.H), long: Math.round(q.long / k * 10) / 10, loop: thin(q.loop).map(p => { const e = out(p); return [r5(e[0] / ph.W), r5(e[1] / ph.H)]; }) }; }, alike = (m, n) => same(m, n, ph.W, ph.H), add = L => change([...all().filter(m => !L.some(n => alike(m, n))), ...L]);
    const seek = region => calc('mole', { px, w, h, region, ok: skin > .4 * ok.length ? ok : null }), drawn = region => { const o = outline(region, w, h); return o && mole(o); };
    let q; waiting.add(R); try { q = await seek(region); } catch (e) { console.warn('Neo', e); q = []; } finally { waiting.delete(R); again(); } if (app.ph !== ph) return; // il conto gira a parte: intanto si puo' gia' segnare il prossimo
    const here = all().filter(m => inn(m.x * ph.W, m.y * ph.H)), L = q.map(mole), known = n => here.some(m => alike(m, n)), say = n => n > 1 ? `Trovati ${n} nei.` : null;
    // chi segna a mano ha ragione: qualcosa si aggiunge sempre. Prima il neo che si distingue, poi quello appena visibile, poi la zona com'e' stata disegnata
    if (!here.length) { if (L.length) { add(L); return app.hint(say(L.length) || `Neo ${q[0].weak ? 'segnato' : 'trovato'}, ${size(mm(L[0]))}.`); } const o = drawn(region); if (!o) return app.draw(); add([o]); return app.hint(`Segnato come l'hai disegnato, ${size(mm(o))}.`); }
    // dentro il segno c'e' gia' un neo: si cerca se accanto ce n'e' un altro, altrimenti quello diventa confermato a mano
    const fresh = q[0]?.weak ? [] : L.filter(n => !known(n)); if (fresh.length) { add(L); return app.hint(say(fresh.length) || `Neo trovato, ${size(mm(fresh[0]))}.`); }
    const rest = Uint8Array.from(region, (v, i) => { if (!v) return 0; const [u, y] = out([i % w + .5, ((i / w) | 0) + .5]); return here.some(m => Math.hypot(u - m.x * ph.W, y - m.y * ph.H) < m.long * .85 + 1 / k) ? 0 : 1; }), more = rest.some(v => v) ? await seek(rest).catch(() => []) : []; if (app.ph !== ph) return; const next = more[0]?.weak ? [] : more.map(mole).filter(n => !known(n)); if (next.length) { change([...all().map(hand(here)), ...next]); return app.hint(say(next.length) || `Neo trovato, ${size(mm(next[0]))}.`); }
    if (here.some(m => m.auto)) change(all().map(hand(here))); else app.draw(); const whole = drawn(region); app.hint(here.length > 1 ? 'Questi nei sono già segnati.' : 'Questo neo è già segnato.', false, whole && ['Segna anche la mia zona', () => { if (app.ph === ph) change([...all(), whole]); }]);
  }
  /** Confermato da chi guarda: da qui in poi la ricerca non lo tocca piu'. */
  const hand = L => m => { if (!L.includes(m) || !m.auto) return m; const { auto, ...q } = m; return q; };
  const undo = () => { if (back.length) put(back.pop()); };

  /* ---------- ricerca automatica ---------- */
  /** Cerca nella foto intera. Quelli segnati a mano restano. */
  let auto = null, later = 0; const basis = () => [app.ph.mask, app.ph.kind, app.ph.net?.ink, app.g.perCm];
  /** Da rifare: l'ultima ricerca automatica non e' stata toccata a mano, ma pelle, zone o misura nel frattempo sono cambiate. */
  const stale = () => { if (!auto || app.ph.nei !== auto.list) return false; const b = basis(); return b.some((v, i) => i < 3 ? v !== auto.of[i] : Math.abs(v / auto.of[i] - 1) > .1); };
  async function search(ask) {
    const ph = app.ph; if (!ph || ph.busy || busy === ph) return; busy = ph; app.ui(); const of = basis();
    try {
      const [gw, gh] = app.g.grid, ink = ph.net?.ink, f = Math.min(1, 45 / (app.g.perCm * ph.W / gw)), t = el('canvas', { width: Math.round(ph.W * f), height: Math.round(ph.H * f) }), x = t.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(ph.work, 0, 0, t.width, t.height); // da vicino bastano 45 pixel per centimetro
      const c = x.getImageData(0, 0, t.width, t.height).data, q = await calc('moles', { px: c, w: t.width, h: t.height, gw, gh, gm: ph.gm, kind: ph.kind, ink: ink ? { d: ink.d, w: ink.w, h: ink.h } : null, perCm: app.g.perCm }, [c.buffer]); if (app.ph !== ph) return; for (const m of q) { m.x /= f; m.y /= f; m.long /= f; m.loop = m.loop.map(p => [p[0] / f, p[1] / f]); }
      const mine = all().filter(m => !m.auto), L = q.map(m => ({ x: r5(m.x / ph.W), y: r5(m.y / ph.H), long: Math.round(m.long * 10) / 10, loop: thin(m.loop).map(p => [r5(p[0] / ph.W), r5(p[1] / ph.H)]), auto: true })).filter(n => !mine.some(m => same(m, n, ph.W, ph.H)));
      busy = null; const kept = !ask && app.kept?.(); put([...mine, ...L]); auto = mine.length ? null : { list: ph.nei, of }; if (kept) app.keep(); if (ask) app.hint(L.length ? `${L.length === 1 ? 'Un possibile neo trovato' : `${L.length} possibili nei trovati`}. Controlla che siano giusti.` : 'Non ne vedo altri.');
    } catch (x) { console.warn('Ricerca dei nei', x); ph.noNei = true; if (app.ph === ph && (ask || open)) app.hint('La ricerca non è riuscita: segnali tu.'); } finally { if (busy === ph) busy = null; app.ui(); }
  }

  /* ---------- pannello ---------- */
  /** Ritaglio della foto attorno al neo, con il suo cerchio. */
  function thumb(m) {
    const ph = app.ph, k = 104, q = Math.min(Math.max(m.long * 3.2, 24), ph.W, ph.H), x0 = Math.min(ph.W - q, Math.max(0, m.x * ph.W - q / 2)), y0 = Math.min(ph.H - q, Math.max(0, m.y * ph.H - q / 2)), c = el('canvas', { width: k, height: k }), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.scale(k / q, k / q); x.translate(-x0, -y0); x.drawImage(ph.work, 0, 0); x.strokeStyle = RED; x.lineWidth = q / 34; x.stroke(shape(m)); return el('span', { className: 'th', ariaHidden: 'true' }, c);
  }
  const paths = new WeakMap(), shape = m => { let p = paths.get(m); if (!p) paths.set(m, p = toPath([m.loop], 1, 1, app.ph.W, app.ph.H)); return p; };
  const heat = m => { if (hot === m) return; hot = m; for (const e of $('n-list').children) e.classList.toggle('hot', !!m && e.m === m); cov.key = ''; app.draw(); };
  function panel() {
    const ph = app.ph, l = all(); open = !!S.side && S.tab === 'nei'; { const n = $('dock-nei'); n.hidden = !l.length; n.textContent = l.length; } if (!ph) return; const wait = busy === ph || ph.busy, k = [l.length, wait, app.g.perCm, ph.nei ? 1 : 0].join(); $('n-find').disabled = wait;
    if (k === shown && $('n-list').of === ph.nei) return; shown = k; $('n-list').of = ph.nei; hot = null;
    $('n-sum').textContent = wait ? 'Cerco i nei…' : l.length ? `${l.length === 1 ? 'Un possibile neo' : `${l.length} possibili nei`}. Se il disegno ci passa sopra, te lo dico.` : 'Non ne vedo. Se ce n\'è uno, segnalo tu.'; $('n-find').textContent = l.some(m => m.auto) || ph.nei ? 'Cerca di nuovo' : 'Cercali nella foto';
    $('n-list').replaceChildren(...[...l].sort((a, b) => b.long - a.long).map(m => { const where = app.placeName(m.x, m.y), li = el('li', {}, thumb(m), el('div', {}, el('b', { textContent: where || 'Neo' }), size(mm(m))), el('button', { textContent: 'Togli', ariaLabel: `Togli il neo: ${where}`, onclick: () => drop(m) })); li.m = m; li.onpointerenter = e => { if (e.pointerType === 'mouse') heat(m); }; li.onpointerleave = e => { if (e.pointerType === 'mouse') heat(null); }; li.onfocusin = () => heat(m); li.onfocusout = () => heat(null); li.onclick = e => { if (!e.target.closest('button') && e.pointerType !== 'mouse') heat(hot === m ? null : m); }; return li; }));
  }
  function bar() {
    const on = S.tool === 'neo', b = S.ntool === 'brush'; $('nbar').hidden = !on; if (!on) return; for (const [id, v] of [['nt-brush', b], ['nt-lazo', !b], ['n-add', S.add], ['n-sub', !S.add]]) $(id).setAttribute('aria-pressed', v); $('n-size-l').hidden = !b; $('n-size').value = S.bs; $('n-undo').disabled = !back.length;
  }

  /* ---------- il disegno passa sopra a un neo? ---------- */
  const inks = new WeakMap(), inkOf = c => { let a = inks.get(c); if (!a) { const k = Math.min(1, 360 / Math.max(c.width, c.height)), w = Math.max(1, Math.round(c.width * k)), h = Math.max(1, Math.round(c.height * k)), t = el('canvas', { width: w, height: h }), x = t.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, w, h); const d = x.getImageData(0, 0, w, h).data; inks.set(c, a = { w, h, on: Uint8Array.from({ length: w * h }, (_, i) => d[i * 4 + 3] > 40 ? 1 : 0) }); } return a; };
  /** I nei sotto le parti inchiostrate del disegno, con 2 mm di margine attorno. */
  function under(l) {
    const ph = app.ph, out = []; if (!l.uv || !all().length) return out; const [w, h] = l.grid, A = inkOf(app.art(l.art).canvas), cm = ph.W / app.g.grid[0] * app.g.perCm;
    for (const m of all()) { const far = 1 + .2 * cm / Math.max(1, m.long / 2), P = [[m.x, m.y]]; for (const f of [far, (1 + far) / 2, .6]) for (const [x, y] of thin(m.loop, 16)) P.push([m.x + (x - m.x) * f, m.y + (y - m.y) * f]);
      if (P.some(([x, y]) => { const i = Math.floor(y * h) * w + Math.floor(x * w); if (x < 0 || y < 0 || x >= 1 || y >= 1 || (l.off && l.off[i]) || l.uv[i * 2] !== l.uv[i * 2]) return false; const q = sampleUV(l.uv, w, h, x * w - .5, y * h - .5); if (!q) return false; const [a, b] = app.tatCoord(l, ...q), X = Math.floor((a / l.w + .5) * A.w), Y = Math.floor((b / l.h + .5) * A.h); return X >= 0 && Y >= 0 && X < A.w && Y < A.h && A.on[Y * A.w + X] > 0; })) out.push(m); } return out;
  }
  const lit = new WeakMap(), flashes = new Set();
  /** Un cerchio che si accende sul neo. hold: resta acceso finche' si tiene in mano il disegno; poi si dissolve. Con il movimento ridotto non si muove, si accende e basta. */
  function flash(m, hold) {
    let f = [...flashes].find(f => f.m === m); if (!f) { const e = el('i'); $('neiflash').append(e); f = { m, e }; flashes.add(f); place(f); e.style.opacity = 1; e.animate([{ opacity: 0, scale: calm.matches ? 1 : 1.9 }, { opacity: 1, scale: 1 }], { duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)' }); } else if (f.out && hold) { f.out.onfinish = null; f.out.cancel(); f.out = null; }
    f.hold = hold; if (!hold) fade(f, 550);
  }
  function fade(f, wait) { if (f.out) return; f.hold = false; f.out = f.e.animate([{ opacity: 1, scale: 1 }, { opacity: 0, scale: calm.matches ? 1 : 1.25 }], { delay: wait, duration: 900, easing: 'ease-in-out', fill: 'forwards' }); f.out.onfinish = () => { f.e.remove(); flashes.delete(f); }; }
  function place(f) { const ph = app.ph, V = S.view; if (!ph) return; const r = Math.max(f.m.long / 2 * V.s * 1.35, 9), t = f.e.style; t.width = t.height = 2 * r + 'px'; t.translate = `${f.m.x * ph.W * V.s + V.x - r}px ${f.m.y * ph.H * V.s + V.y - r}px`; }
  /** Accende i nei su cui il disegno e' appena arrivato; mentre lo si trascina, tutti quelli che ha sotto. */
  function touch(l, quiet, hold) { const now = under(l), was = lit.get(l); lit.set(l, new Set(now)); if (!quiet && !S.tool && !S.v3 && !S.before) for (const m of now) if (hold || !was?.has(m)) flash(m, hold); if (hold) for (const f of flashes) if (f.hold && !now.includes(f.m)) fade(f, 0); return now; }
  function check() {
    const l = S.layers[S.sel]; if (app.moving() || S.layers.some(l => l.dirty)) { if (l && !l.dirty && app.moving() && all().length && near.of === app.ph.nei) touch(l, false, app.dragging()); return; } for (const f of flashes) if (f.hold) fade(f, 300); const k = JSON.stringify(S.layers.map(l => [l.art, l.x, l.y, l.w, l.h, l.rot, l.flip, l.area])) + S.sel + app.g.perCm + all().length; if (k === near.k && near.of === app.ph?.nei) return;
    const was = near.mine || 0, first = near.of !== app.ph?.nei, hits = new Set(); let mine = 0; for (const q of S.layers) { const n = touch(q, first); if (q === l) mine = n.length; n.forEach(m => hits.add(m)); } near = { k, of: app.ph?.nei, mine, hits };
    $('nei-over').hidden = !mine; $('nei-over-t').textContent = mine === 1 ? 'Passa sopra a un possibile neo, o a meno di 2 mm.' : `Passa sopra a ${mine} possibili nei, o a meno di 2 mm.`; if (mine > was && !first && !S.tool) app.hint(mine === 1 ? 'Il disegno passa sopra a un possibile neo.' : `Il disegno passa sopra a ${mine} possibili nei.`);
  }

  /* ---------- sulla foto ---------- */
  function tick() {
    const ph = app.ph, tool = S.tool === 'neo'; if (ph && !ph.busy && busy !== ph && !app.moving() && !S.tool) { if (!ph.nei) { if (!ph.noNei) search(false); } else if (!later && stale()) later = setTimeout(() => { later = 0; if (app.ph && !app.ph.busy && !app.moving() && !S.tool && stale()) search(false); }, 700); } if (ph) check(); for (const f of flashes) place(f); const drag = app.dragging(), every = tool || open || !!hot || drag, show = ph && !S.v3 && !S.before && !S.split && (!S.tool || tool) && !S.zones && every; if (cov.hidden === !!show) cov.hidden = !show; if (!show) return;
    const quiet = drag && !tool && !open, held = new Set([...flashes].filter(f => f.hold).map(f => f.m)), mode = [quiet, hot ? all().indexOf(hot) : '', ...[...held].map(m => all().indexOf(m))].join(); if (cov.mode !== mode || cov.of !== ph.nei) { cov.mode = mode; cov.of = ph.nei; cov.key = ''; }
    app.overPhoto(cov, x => {
      const s = S.view.s; x.globalAlpha = quiet ? .55 : 1; const L = all(), least = tight(L, ph.W * s, ph.H * s), b = .55 + .45 * least / 7; for (const m of L) { if (held.has(m)) continue; const R = m.long / 2 * s, X = m.x * ph.W, Y = m.y * ph.H, c = new Path2D(); if (R > 12) c.addPath(shape(m)); else c.arc(X, Y, Math.max(R * 1.35, least) / s, 0, 7); if (m === hot) { x.strokeStyle = 'rgba(255,74,61,.5)'; x.lineWidth = 9 / s; x.stroke(c); } x.strokeStyle = 'rgba(0,0,0,.45)'; x.lineWidth = 3.6 * b / s; x.stroke(c); x.strokeStyle = m === hot ? '#fff' : RED; x.lineWidth = 1.9 * b / s; x.stroke(c); } x.globalAlpha = 1;
      for (const r of run ? [...waiting, run] : waiting) { // pennello: macchia rossa. Lazo: una linea sola, con il pezzo che manca tratteggiato
        if (!r.lazo) { trace(x, r, r.on ? 'rgba(255,45,35,.42)' : 'rgba(12,12,16,.5)'); continue; } const { pts } = r, c = r.on ? RED : '#fff'; if (pts.length < 2) continue; const go = (w, k) => { x.lineWidth = w / s; x.strokeStyle = k; x.stroke(); }; x.lineCap = x.lineJoin = 'round';
        x.beginPath(); curve(x, pts); x.closePath(); x.fillStyle = r.on ? 'rgba(255,74,61,.09)' : 'rgba(12,12,16,.14)'; x.fill(); if (encloses(pts)) { x.beginPath(); x.moveTo(...pts.at(-1)); x.lineTo(...pts[0]); x.setLineDash([.1 / s, 5 / s]); go(1.8, c); x.setLineDash([]); }
        x.beginPath(); curve(x, pts); go(4.5, 'rgba(20,8,6,.16)'); go(2, c); }
    });
  }
  $('nei-show').onclick = () => { const l = S.layers[S.sel]; if (l) under(l).forEach(m => flash(m, false)); };
  $('t-neo').onclick = () => app.tool('neo'); $('n-find').onclick = () => search(true); $('n-done').onclick = () => app.tool('neo'); $('n-undo').onclick = undo; $('n-size').oninput = e => { S.bs = +e.target.value; app.editor(); };
  for (const [id, f] of [['nt-brush', () => { S.ntool = 'brush'; }], ['nt-lazo', () => { S.ntool = 'lazo'; }], ['n-add', () => { S.add = true; }], ['n-sub', () => { S.add = false; }]]) $(id).onclick = () => { f(); app.editor(); };
  addEventListener('keydown', e => { if (S.tool !== 'neo' || /text|number/.test(e.target.type) || e.ctrlKey || e.metaKey || e.altKey) return; const k = e.key.toLowerCase(); if (k === 'b') S.ntool = 'brush'; else if (k === 'l') S.ntool = 'lazo'; else if (k === 'x') S.add = !S.add; else if (k === '[' || k === ']') S.bs = Math.min(140, Math.max(4, S.bs * (k === ']' ? 1.2 : 1 / 1.2))); else return; e.preventDefault(); app.editor(); });
  return { down, move, up, cancel, undo, panel, bar, tick, search, get drawing() { return !!run; }, start() { back = []; bar(); }, reset() { back = []; auto = null; run = null; waiting.clear(); hot = null; busy = null; shown = ''; near = { k: '' }; for (const f of flashes) f.e.remove(); flashes.clear(); $('nei-over').hidden = true; cov.hidden = true; cov.key = ''; cov.getContext('2d').clearRect(0, 0, cov.width, cov.height); }, get hits() { return near.hits || new Set(); } };
}

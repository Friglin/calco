// Aree del corpo su cui un tatuaggio puo' stare: petto e addome, un braccio, una gamba... Funzioni pure.
// Un disegno resta nella sua area: dal busto non passa sulle braccia, neanche se nella foto si toccano.
// home = zone dove puo' stare il centro del disegno (quello che dice il nome dell'area); zones = fin dove il disegno puo' arrivare: da petto a spalla la pelle e' una.
import { KINDS, zones, blur } from './geometry.js';

const FAM = { schiena: 'busto', petto: 'busto', addome: 'busto', fianco: 'busto', braccio: 'braccio', avambraccio: 'braccio', mano: 'braccio', coscia: 'gamba', polpaccio: 'gamba', piede: 'gamba', testa: 'testa', collo: 'testa', spalla: 'spalla' };
export const ALL = 'tutto';

function title(fam, parts, side) {
  const has = k => (parts[k] || 0) > 0, tot = Object.values(parts).reduce((a, b) => a + b, 0), most = k => (parts[k] || 0) > .9 * tot, m = { s: ' sinistro', d: ' destro' }[side] || '', f = { s: ' sinistra', d: ' destra' }[side] || '';
  if (fam === 'busto') return (parts.schiena || 0) > .5 * tot ? 'Schiena' : has('petto') && has('addome') ? 'Petto e addome' : has('petto') ? 'Petto' : has('addome') ? 'Addome' : has('schiena') ? 'Schiena' : 'Fianco';
  if (fam === 'braccio') return most('mano') ? 'Mano' + f : most('avambraccio') ? 'Avambraccio' + m : 'Braccio' + m;
  if (fam === 'gamba') return most('piede') ? 'Piede' + m : most('polpaccio') ? 'Polpaccio' + m : most('coscia') ? 'Coscia' + f : 'Gamba' + f;
  return fam === 'spalla' ? 'Spalla' + f : has('testa') ? 'Viso e collo' : 'Collo';
}

/**
 * kind: parte per cella, mask: pelle, left: > .5 = lato sinistro della persona (o null), smooth(a, b): vero se fra le zone a e b
 * la pelle continua senza un bordo. Ritorna { at, list }: list = { id, name, area, home e zones: Set di zone }, at = zona per cella.
 */
export function areas(kind, mask, w, h, left = null, smooth = () => false, strict = false) {
  const { at, list } = zones(kind, mask, w, h), tot = list.reduce((a, z) => a + z.area, 0) || 1, lato = new Float64Array(list.length + 1), rim = new Float64Array(list.length + 1), up = list.map((_, i) => i), find = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let i = 0; i < at.length; i++) { const z = at[i]; if (!z) continue; if (left) lato[z] += left[i]; const x = i % w; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j < 0 || j >= at.length || at[j] !== z) rim[z]++; }
  // un viso sta sopra un collo: se non lo tocca e la pelle continua in un'altra parte e' una lettura sbagliata (di solito un ritratto tatuato)
  const as = new Map(); for (const z of list) { if (KINDS[z.k] !== 'testa' || [...z.near.keys()].some(q => KINDS[list[q - 1].k] === 'collo')) continue; const o = [...z.near].filter(([q]) => FAM[KINDS[list[q - 1].k]] !== 'testa' && smooth(z.id, q)).sort((a, b) => b[1] - a[1])[0]; if (o) as.set(z.id, list[o[0] - 1]); }
  // una spalla che arriva fino all'avambraccio e' tutto il braccio: non fa parte del busto
  for (const z of list) if (KINDS[z.k] === 'spalla' && [...z.near].some(([q, c]) => c > 3 && KINDS[list[q - 1].k] === 'avambraccio')) as.set(z.id, { k: KINDS.indexOf('braccio') });
  const fam = z => FAM[KINDS[(as.get(z.id) || z).k]], limb = z => /braccio|gamba/.test(fam(z)), side = z => { if (!left || !(limb(z) || fam(z) === 'spalla')) return ''; const v = lato[z.id] / z.area; return v > .7 ? 's' : v < .3 ? 'd' : ''; }, big = list.filter(z => z.area >= .03 * tot);
  const sides = new Map(list.map(z => [z.id - 1, side(z)])), join = (a, b) => { a = find(a); b = find(b); if (a === b) return; const s = sides.get(a) || sides.get(b); up[b] = a; sides.set(a, s); };
  const clash = (a, b) => { const s = sides.get(find(a)), t = sides.get(find(b)); return s && t && s !== t; };
  // pezzi dello stesso arto; braccio e gamba che continuano uno nell'altro senza un bordo sono lo stesso arto letto male
  for (const z of [...list].sort((a, b) => b.area - a.area)) for (const q of z.near.keys()) { const o = list[q - 1]; if (o.area > z.area || !limb(z) || !limb(o)) continue; if (fam(o) === fam(z) ? !clash(z.id - 1, q - 1) : smooth(z.id, q)) join(z.id - 1, q - 1); }
  const G = new Map(); for (const z of list) { const f = fam(z), r = find(z.id - 1), key = limb(z) ? 'arto' + r : f === 'spalla' ? f + side(z) : f; if (!G.has(key)) G.set(key, { fam: f, zones: new Set(), parts: {}, by: {}, area: 0, side: limb(z) ? sides.get(r) : side(z) }); const e = G.get(key); e.zones.add(z.id); e.area += z.area; e.by[f] = (e.by[f] || 0) + z.area; { const k = KINDS[(as.get(z.id) || z).k]; e.parts[k] = (e.parts[k] || 0) + z.area; } }
  let A = [...G.values()]; for (const e of A) if (e.by.gamba && e.by.braccio) { e.fam = e.by.gamba > e.by.braccio ? 'gamba' : 'braccio'; for (const k in e.parts) if (FAM[k] !== e.fam) delete e.parts[k]; }
  // due pezzi separati dello stesso arto (una manica rimboccata, un bracciale) sono la stessa area
  A = A.filter(e => { const f = e.side && A.find(o => o.fam === e.fam && o.side === e.side); if (!f || f === e) return true; for (const z of e.zones) f.zones.add(z); for (const k in e.parts) f.parts[k] = (f.parts[k] || 0) + e.parts[k]; f.area += e.area; e.gone = 1; return false; });
  const get = f => A.filter(e => e.fam === f), touch = (e, z) => [...z.near.keys()].some(q => e.zones.has(q));
  // un pezzetto staccato (pelle fra i trafori di un pizzo, un residuo di correzione) non e' un posto dove appoggiare il centro del disegno
  const crumb = id => list[id - 1].area < .004 * tot; A.forEach(e => { e.core = e.area; e.home = new Set([...e.zones].filter(id => !crumb(id))); if (!e.home.size) e.home = new Set(e.zones); });
  // un disegno sul busto o sul braccio puo' continuare sulla spalla e viceversa; dal busto anche sul collo
  const trunk = get('busto')[0], head = get('testa')[0]; for (const sp of get('spalla')) for (const id of sp.home) { const z = list[id - 1]; for (const e of A) if (e === trunk || (e.fam === 'braccio' && [...z.near.keys()].some(q => e.home.has(q)))) { e.zones.add(id); for (const q of e.home) sp.zones.add(q); } }
  if (trunk && head) for (const id of [...head.zones]) if (KINDS[list[id - 1].k] === 'collo' && touch(trunk, list[id - 1])) { trunk.zones.add(id); for (const q of trunk.home) head.zones.add(q); }
  // l'anca continua nella coscia: li' il disegno puo' passare, se la pelle non ha un bordo; strict: i confini li ha messi la persona e valgono i suoi
  if (trunk && !strict) for (const e of get('gamba')) for (const id of [...e.zones]) { const z = list[id - 1]; if (KINDS[z.k] === 'coscia') for (const q of z.near.keys()) if (FAM[KINDS[list[q - 1].k]] === 'busto' && !crumb(q) && smooth(id, q)) trunk.zones.add(id); }
  // macchie lette male: un pezzo piccolo chiuso dentro un'area ne fa parte
  for (const z of list) { if (z.area > .05 * tot) continue; for (const e of A) { if (e.zones.has(z.id)) continue; let c = 0; for (const [q, n] of z.near) if (e.zones.has(q)) c += n; if (c > .7 * rim[z.id]) { e.zones.add(z.id); if (!crumb(z.id) && ![...A].some(o => o.home.has(z.id) && o.core >= .012 * tot)) e.home.add(z.id); } } }
  const n = {}; A = A.filter(e => e.core >= .012 * tot || A.length === 1).sort((a, b) => b.core - a.core); for (const e of A) { const k = e.side ? e.fam + '-' + e.side : e.fam; n[k] = (n[k] || 0) + 1; e.id = k + (n[k] > 1 ? n[k] : ''); e.name = title(e.fam, e.parts, e.side); }
  const names = {}; for (const e of A) names[e.name] = (names[e.name] || 0) + 1; const seen = {}; for (const e of A) if (names[e.name] > 1) { seen[e.name] = (seen[e.name] || 0) + 1; e.name += ' ' + seen[e.name]; }
  return { at, list: A.map(({ id, name, home, zones, core, fam }) => ({ id, name, home, zones, area: core, fam })) };
}

/** Area di partenza per un disegno appoggiato in una cella: quella di cui la zona fa parte davvero. */
export function areaAt(A, zone, kind) {
  const l = A.list.filter(e => e.home.has(zone)); if (!l.length) l.push(...A.list.filter(e => e.zones.has(zone))); if (l.length < 2) return l[0] || null; const f = FAM[KINDS[kind]]; return l.find(e => e.fam === f) || l[0];
}

/** Cella dell'area piu' vicina a (x, y) in celle, o -1. */
export function nearest(on, w, h, x, y) {
  let b = Infinity, k = -1; for (let i = 0; i < on.length; i++) { if (!on[i]) continue; const d = (i % w - x) ** 2 + (((i / w) | 0) - y) ** 2; if (d < b) { b = d; k = i; } } return k;
}

/** Dice se fra due zone vicine la pelle continua: niente salto di profondita' (parts) ne' bordo di colore (L, A, B sulla foto ew x eh). */
export function seams(at, parts, { L, A, B }, w, h, ew, eh) {
  const by = new Map(), inn = new Map(), diff = (p, q) => Math.hypot((L[p] - L[q]) * .5, A[p] - A[q], B[p] - B[q]), px = (x, y) => Math.min(eh - 1, ((y + .5) * eh / h) | 0) * ew + Math.min(ew - 1, ((x + .5) * ew / w) | 0), r = 3;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (!at[i]) continue; for (const [a, b] of [[1, 0], [0, 1]]) { const X = x + a, Y = y + b; if (X >= w || Y >= h) continue; const j = Y * w + X; if (!at[j]) continue; if (at[j] === at[i]) { if ((x + 3 * y) % 7 === 0 && x > a * r && y > b * r && X + a * r < w && Y + b * r < h) { const o = (y - b * r) * w + x - a * r, u = (Y + b * r) * w + X + a * r; if (at[o] === at[i] && at[u] === at[i]) { if (!inn.has(at[i])) inn.set(at[i], []); inn.get(at[i]).push(diff(px(x - a * r, y - b * r), px(X + a * r, Y + b * r))); } } continue; } const k = Math.min(at[i], at[j]) + '-' + Math.max(at[i], at[j]); if (!by.has(k)) by.set(k, []);
    const x0 = x - a * r, y0 = y - b * r, x1 = X + a * r, y1 = Y + b * r; if (x0 < 0 || y0 < 0 || x1 >= w || y1 >= h) continue; const p = px(x0, y0), q = px(x1, y1); by.get(k).push(parts && parts[i] !== parts[j] ? 99 : diff(p, q)); } }
  const usual = z => { const v = (inn.get(z) || []).sort((p, q) => p - q); return v.length ? v[(v.length * .6) | 0] : 0; }; // sulla pelle tatuata il contrasto e' alto ovunque
  const memo = new Map(); return (a, b) => { const k = Math.min(a, b) + '-' + Math.max(a, b); if (!memo.has(k)) { const v = (by.get(k) || []).sort((p, q) => p - q); memo.set(k, v.length > 4 && v[(v.length * .6) | 0] < Math.max(5, 1.25 * Math.max(usual(a), usual(b)))); } return memo.get(k); };
}

/**
 * Aggancia il confine di un'area al bordo vero della foto. on: area, mask: pelle, r: quanto puo' spostarsi (celle), { L, A, B } sulla foto
 * ew x eh, H: rilievo in celle. Le due parti crescono una verso l'altra e attraversare un bordo costa: dove un bordo non c'e'
 * si incontrano a meta' strada, cioe' dove il confine era gia'.
 */
export function snap(on, mask, w, h, r, { L, A, B }, ew, eh, H = null) {
  const n = w * h, near = new Float32Array(n).fill(Infinity), nb = i => { const x = i % w; return [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]; }; let f = [];
  for (let i = 0; i < n; i++) if (mask[i]) for (const j of nb(i)) if (j >= 0 && j < n && mask[j] && !on[j] !== !on[i]) { near[i] = 0; f.push(i); break; }
  if (!f.length) return on; const band = []; while (f.length) { const g = []; for (const i of f) { band.push(i); if (near[i] >= r) continue; for (const j of nb(i)) if (j >= 0 && j < n && mask[j] && near[j] === Infinity && !on[j] === !on[i]) { near[j] = near[i] + 1; g.push(j); } } f = g; }
  // colore medio della cella e forza del bordo
  const C = new Float32Array(n * 3), sx = ew / w, sy = eh / h, get = i => { const x = i % w, y = (i / w) | 0; let c = 0, l = 0, a = 0, b = 0; for (let Y = Math.floor(y * sy); Y < Math.min(eh, (y + 1) * sy); Y++) for (let X = Math.floor(x * sx); X < Math.min(ew, (x + 1) * sx); X++) { const k = Y * ew + X; c++; l += L[k]; a += A[k]; b += B[k]; } if (c) { C[i * 3] = l / c; C[i * 3 + 1] = a / c; C[i * 3 + 2] = b / c; } }, has = new Uint8Array(n);
  const need = i => { if (!has[i]) { has[i] = 1; get(i); } }, edge = i => { const x = i % w; let m = 0; for (const [p, q] of [[x ? i - 1 : i, x < w - 1 ? i + 1 : i], [i >= w ? i - w : i, i < n - w ? i + w : i]]) { if (!mask[p] || !mask[q]) continue; need(p); need(q); m = Math.max(m, Math.hypot((C[p * 3] - C[q * 3]) * .6, C[p * 3 + 1] - C[q * 3 + 1], C[p * 3 + 2] - C[q * 3 + 2]) + (H ? 4 * Math.max(0, Math.abs(H[p] - H[q]) / 2 - 1.5) : 0)); } return m; };
  const cost = new Map(band.map(i => [i, 1 + .9 * Math.max(0, edge(i) - 3)])), dist = new Map(), out = Uint8Array.from(on), Q = new Map(); let top = 0;
  const put = (i, d, v) => { if (d >= (dist.get(i) ?? Infinity)) return; dist.set(i, d); out[i] = v; const k = Math.round(d * 2); if (!Q.has(k)) Q.set(k, []); Q.get(k).push(i, d); if (k > top) top = k; };
  for (const i of band) if (near[i] >= r) put(i, 0, on[i]); const kept = new Set(dist.keys()); if (![...kept].some(i => on[i]) || ![...kept].some(i => !on[i])) return on;
  for (let k = 0; k <= top; k++) { const q = Q.get(k); if (!q) continue; for (let t = 0; t < q.length; t += 2) { const i = q[t], d = q[t + 1]; if (d > dist.get(i)) continue; for (const j of nb(i)) if (j >= 0 && j < n && cost.has(j)) put(j, d + cost.get(j), out[i]); } }
  for (const i of band) if (!dist.has(i)) out[i] = on[i]; return out; // pezzi piu' sottili della fascia restano com'erano
}

/** Celle di on che confinano con altra pelle della stessa parte del corpo (same). */
export function rim(on, same, w, h) {
  const L = []; for (let i = 0; i < on.length; i++) if (on[i]) { const x = i % w; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < on.length && same[j] && !on[j]) { L.push(i); break; } } return L.length ? L : null;
}
/**
 * Quanto inchiostro lascia passare ogni cella (0..1). on: area del disegno, skin: pelle. Il confine viene liscio invece che a quadretti.
 * open (0..1, sulle celle cut del bordo): dove la pelle continua il disegno sfuma verso il confine, in circa 2r celle, senza mai superarlo.
 */
export function fade(on, skin, w, h, r = 0, open = null, cut = null) {
  const n = w * h, out = new Float32Array(n), step = (a, b, v) => { v = Math.min(1, Math.max(0, (v - a) / (b - a))); return v * v * (3 - 2 * v); }, R = open && cut ? Math.round(r) : 0;
  const b = around(skin, w, h, 3); for (let i = 0; i < n; i++) if (!(b[i] > 1e-4)) out[i] = 1; // lontano dal disegno resta 0 sulla pelle e 1 fuori
  // si lavora solo nel riquadro del disegno, largo abbastanza da contenere tutta la sfumatura
  let x0 = w, x1 = -1, y0 = h, y1 = -1; const see = i => { const x = i % w, y = (i / w) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }; for (let i = 0; i < n; i++) if (on[i]) see(i); if (R || open) for (const i of cut || []) see(i); if (x1 < 0) return out;
  const m = 2 * Math.max(3, R) + 2; x0 = Math.max(0, x0 - m); y0 = Math.max(0, y0 - m); x1 = Math.min(w - 1, x1 + m); y1 = Math.min(h - 1, y1 + m); const W = x1 - x0 + 1, H = y1 - y0 + 1, O = new Float32Array(W * H), at = i => ((i / w | 0) - y0) * W + i % w - x0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) O[y * W + x] = on[(y + y0) * w + x + x0];
  const each = f => { for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) f((y + y0) * w + x + x0, y * W + x); }, a = blur(O, W, H, 3, 2); each((i, j) => { if (b[i] > 1e-4) out[i] = step(.32, .68, a[j] / b[i]); }); if (!open || !cut) return out;
  const C = blur(O, W, H, R, 2), D = around(skin, w, h, R), A = new Float32Array(W * H), V = new Float32Array(W * H); for (const i of cut) { A[at(i)] = 1; V[at(i)] = open[i]; } const p = blur(A, W, H, R, 2), q = blur(V, W, H, R, 2);
  each((i, j) => { if (p[j] > 1e-5 && D[i] > 1e-4) { const k = Math.min(1, q[j] / p[j]); out[i] *= 1 - k + k * step(.5, .97, C[j] / D[i]); } }); return out;
}
/** Quanta pelle c'e' attorno a ogni cella: mentre si trascina un disegno la pelle e' sempre la stessa, quindi si tiene da parte. */
const near = new WeakMap(); function around(skin, w, h, r) { let m = near.get(skin); if (!m) near.set(skin, m = new Map()); const k = w + '/' + r; if (!m.has(k)) { if (m.size > 3) m.clear(); m.set(k, blur(Float32Array.from(skin, v => v ? 1 : 0), w, h, r, 2)); } return m.get(k); }

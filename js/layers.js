// Piu' livelli insieme e gruppi. I livelli stanno in una lista dal basso verso l'alto; un gruppo e' un numero (gid) condiviso da livelli vicini
// e puo' stare dentro un altro (up). La maschera di un gruppo e' un livello speciale (veil) che sta in fondo al gruppo e non si vede nell'elenco.
/** Nome libero per un gruppo nuovo. */
export const freshId = G => Math.max(0, ...Object.keys(G).map(Number)) + 1;
/** Copia dei gruppi che si puo' cambiare senza toccare la cronologia. */
export const loose = G => Object.fromEntries(Object.entries(G).map(([g, v]) => [g, { ...v }]));
/** Il gruppo g e quelli che lo contengono, dal piu' interno. */
export function chain(G, g) { const o = []; while (g && G[g] && !o.includes(g)) { o.push(g); g = +G[g].up || 0; } return o; }
/** I livelli dentro il gruppo g, anche nei gruppi interni. */
export const inside = (L, G, g) => L.filter(l => l.gid && chain(G, l.gid).includes(g));
/** Il figlio di p che contiene il gruppo g: 0 se g e' proprio p. Se g non sta dentro p, il gruppo piu' esterno. */
export function under(G, g, p) { const c = chain(G, g), i = c.indexOf(p); return i < 0 ? c.at(-1) || 0 : i ? c[i - 1] : 0; }
/** I figli diretti di p, in ordine: { l } un livello oppure { g } un gruppo, con i livelli che contengono (all). */
export function nodes(L, G, p) { const out = [], seen = new Map(); for (const l of p ? inside(L, G, p) : L) { const g = l.gid && l.gid !== p ? under(G, l.gid, p) : 0; if (!g) out.push({ l, all: [l] }); else if (seen.has(g)) seen.get(g).all.push(l); else { const n = { g, all: [l] }; seen.set(g, n); out.push(n); } } return out; }
/** Rimette vicini i livelli dello stesso gruppo, attorno a quello piu' in basso; le maschere dei gruppi vanno in fondo. Un gruppo che non esiste piu' si dimentica. */
export function gather(L, G) { for (const l of L) if (l.gid && !G[l.gid]) l.gid = 0; const go = (M, p) => { const N = nodes(M, G, p), v = N.filter(n => n.l?.veil); return [...v, ...N.filter(n => !v.includes(n))].flatMap(n => n.g ? go(n.all, n.g) : n.l); }; return go(L, 0); }
/** Toglie i gruppi rimasti vuoti. Quelli dentro un gruppo che non esiste piu' tornano liberi. */
export const prune = (L, G) => { const on = new Set(L.filter(l => !l.veil).flatMap(l => chain(G, l.gid))), k = Object.keys(G).filter(g => on.has(+g)); return k.length === Object.keys(G).length ? G : Object.fromEntries(k.map(g => [g, G[g]])); };
/** Divide i livelli P in pezzi da muovere interi: gruppi scelti per intero o livelli singoli. g: il gruppo scelto apposta, se c'e'. */
export function units(L, P, G, g = 0) {
  if (g) return [{ g, all: P }]; const S = new Set(P), out = [], seen = new Set(); for (const l of P) { if (l.veil && !inside(L, G, l.gid).some(k => k !== l && S.has(k))) continue; let u = 0, n = 1; if (P.length > 1) for (const c of chain(G, l.gid)) { const m = inside(L, G, c); if (!m.every(k => S.has(k))) break; if (m.length > n) { u = c; n = m.length; } } if (!u) out.push({ l, all: [l] }); else if (!seen.has(u)) { seen.add(u); out.push({ g: u, all: inside(L, G, u) }); } } return out;
}
const parent = (u, G) => u.g ? +G[u.g].up || 0 : u.l.gid;
/** Mette i pezzi di P dentro il gruppo p (0 = fuori da tutti), prima del livello che nella lista senza di loro sta al posto i. */
function land(L, P, U, G, p, i) { if (U.some(u => u.g && chain(G, p).includes(u.g))) return L; for (const u of U) if (u.g) G[u.g].up = p; else u.l.gid = p; const R = L.filter(l => !P.includes(l)); R.splice(i, 0, ...L.filter(l => P.includes(l))); return gather(R, G); }
/** Porta i livelli P accanto a ref, sopra o sotto, nello stesso gruppo di ref. ref: un livello, il numero di un gruppo; into: in cima dentro il gruppo ref. Cambia G. */
export function put(L, P, ref, above, G, { g = 0, into = false } = {}) {
  if (P.includes(ref)) return L; const U = units(L, P, G, g); if (U.some(u => u.g === ref)) return L; const all = typeof ref === 'number' ? inside(L, G, ref) : [ref], R = L.filter(l => !P.includes(l)), M = all.filter(l => R.includes(l)), p = typeof ref !== 'number' ? ref.gid : into ? ref : +G[ref].up || 0;
  const i = M.length ? R.indexOf(above || into ? M.at(-1) : M[0]) + (above || into ? 1 : 0) : L.slice(0, L.indexOf(all[0])).filter(l => R.includes(l)).length; return land(L, P, U, G, p, i);
}
/** Un passo avanti o indietro, oppure in cima o in fondo. Dentro un gruppo ci si muove prima fra i suoi livelli, poi si esce. Cambia G. */
export function step(L, P, d, G, g = 0) {
  const U = units(L, P, G, g); if (!U.length) return L; const up = d === 'top' || d === 1, ps = U.map(u => parent(u, G)), same = ps.every(p => p === ps[0]), C = ps.map(p => [...chain(G, p), 0]), p = C[0].find(q => C.every(c => c.includes(q))), N = nodes(L, G, p).filter(n => !n.l?.veil); if (!up) N.reverse();
  const mine = n => U.some(u => u.g ? u.g === n.g : u.l === n.l), key = n => n.g || n.l, go = n => put(L, P, key(n), up, G, { g }), rest = N.filter(n => !mine(n)), at = N.findLastIndex(n => n.all.some(l => P.includes(l)));
  const tight = same && N.slice(-U.length).every(mine); if (tight) return typeof d === 'string' || !p ? L : put(L, P, p, up, G, { g }); if (typeof d === 'string') return rest.length ? go(rest.at(-1)) : L; const n = N.slice(at + 1).find(n => !mine(n)) || rest.at(-1); return n ? go(n) : L;
}
/** Stessa distanza fra i riquadri: i due agli estremi restano fermi. Ritorna di quanto si sposta ognuno. */
export function spread(B, a, b) { const o = B.map((r, i) => i).sort((i, j) => B[i][a] + B[i][b] - B[j][a] - B[j][b]), size = B.reduce((n, r) => n + r[b] - r[a], 0), lo = B[o[0]][a], hi = Math.max(...B.map(r => r[b])), gap = (hi - lo - size) / (B.length - 1), out = B.map(() => 0); let at = lo; for (const i of o) { out[i] = at - B[i][a]; at += B[i][b] - B[i][a] + gap; } return out; }

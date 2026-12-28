// Piu' livelli insieme e gruppi. I livelli stanno in una lista dal basso verso l'alto; un gruppo e' un numero (gid) condiviso da livelli vicini.
/** Nome libero per un gruppo nuovo. */
export const freshId = G => Math.max(0, ...Object.keys(G).map(Number)) + 1;
/** I livelli dello stesso gruppo restano vicini, attorno a quello piu' in basso; un gruppo che non esiste piu' si dimentica. */
export function gather(L, G) { const out = [], seen = new Set(); for (const l of L) { if (l.gid && !G[l.gid]) l.gid = 0; if (!l.gid) out.push(l); else if (!seen.has(l.gid)) { seen.add(l.gid); out.push(...L.filter(k => k.gid === l.gid)); } } return out; }
/** Toglie i gruppi rimasti vuoti. */
export const prune = (L, G) => { const on = new Set(L.map(l => l.gid)), k = Object.keys(G).filter(g => on.has(+g)); return k.length === Object.keys(G).length ? G : Object.fromEntries(k.map(g => [g, G[g]])); };
/** I livelli scelti sono uno o piu' gruppi interi. */
export const whole = (L, P) => P.every(l => l.gid && L.every(k => k.gid !== l.gid || P.includes(k)));
/** Porta i livelli P accanto a ref (sopra o sotto). Entrano nel gruppo di ref; un gruppo intero invece resta intero e si mette fuori. */
export function put(L, P, ref, above, G) { if (P.includes(ref)) return L; const rest = L.filter(l => !P.includes(l)); let i; if (ref.gid && whole(L, P)) { const m = rest.filter(l => l.gid === ref.gid); i = rest.indexOf(above ? m.at(-1) : m[0]) + (above ? 1 : 0); } else { i = rest.indexOf(ref) + (above ? 1 : 0); if (!whole(L, P) || ref.gid) for (const l of P) l.gid = ref.gid; } rest.splice(i, 0, ...P); return gather(rest, G); }
/** Un passo avanti o indietro, oppure in cima o in fondo. Dentro un gruppo ci si muove prima fra i suoi livelli, poi si esce. */
export function step(L, P, d, G) {
  const g = P[0].gid, inside = g && P.every(l => l.gid === g) && !whole(L, P), pool = inside ? L.filter(l => l.gid === g) : L, up = d === 'top' || d === 1, rest = pool.filter(l => !P.includes(l)); if (!rest.length) return L;
  const edge = up ? pool.indexOf(P.at(-1)) === pool.length - 1 : pool.indexOf(P[0]) === 0, tight = P.every((l, i) => !i || pool.indexOf(l) === pool.indexOf(P[i - 1]) + 1);
  if (d === 'top' || d === 'bottom') { const r = up ? rest.at(-1) : rest[0]; if (inside) return put(L, P, r, up, G); const o = L.filter(l => !P.includes(l)); if (!whole(L, P)) for (const l of P) l.gid = 0; return gather(up ? [...o, ...P] : [...P, ...o], G); }
  if (edge && tight) { if (!inside) return L; const m = L.filter(l => l.gid === g && !P.includes(l)), o = L.filter(l => !P.includes(l)); for (const l of P) l.gid = 0; o.splice(o.indexOf(up ? m.at(-1) : m[0]) + (up ? 1 : 0), 0, ...P); return gather(o, G); }
  const n = up ? pool.slice(pool.indexOf(P.at(-1)) + 1).find(l => !P.includes(l)) || rest.at(-1) : pool.slice(0, pool.indexOf(P[0])).findLast(l => !P.includes(l)) || rest[0]; if (inside || !n.gid) return put(L, P, n, up, G); const m = L.filter(l => l.gid === n.gid && !P.includes(l)), o = L.filter(l => !P.includes(l)); if (!whole(L, P)) for (const l of P) l.gid = 0; o.splice(o.indexOf(up ? m.at(-1) : m[0]) + (up ? 1 : 0), 0, ...P); return gather(o, G);
}
/** Stessa distanza fra i riquadri: i due agli estremi restano fermi. Ritorna di quanto si sposta ognuno. */
export function spread(B, a, b) { const o = B.map((r, i) => i).sort((i, j) => B[i][a] + B[i][b] - B[j][a] - B[j][b]), size = B.reduce((n, r) => n + r[b] - r[a], 0), lo = B[o[0]][a], hi = Math.max(...B.map(r => r[b])), gap = (hi - lo - size) / (B.length - 1), out = B.map(() => 0); let at = lo; for (const i of o) { out[i] = at - B[i][a]; at += B[i][b] - B[i][a] + gap; } return out; }

import { chain, inside } from './layers.js';
// Gesti da tastiera e mouse che non toccano il foglio: numeri per l'opacita', livello da solo, punta trascinata. Solo calcoli.
/** Una cifra vale le decine (0 = 100), due cifre vicine il valore esatto. last: quello che ha dato la cifra prima, o null; key: a cosa si riferisce. */
export function digits(last, d, key, t) { return last?.d !== undefined && last.key === key && t - last.t < 1000 ? { v: last.d * 10 + d, key, t } : { v: d ? d * 10 : 100, d, key, t }; }
/** Quali livelli restano accesi quando se ne guarda uno solo. what: { l: id } un livello, { g: numero } un gruppo, {} la carta. */
export function alone(D, what) { const C = chain(D.groups, what.g || D.layers.find(l => l.id === what.l)?.gid), M = what.g ? inside(D.layers, D.groups, what.g) : []; return { on: new Map(D.layers.map(l => [l.id, what.g ? l.on && M.includes(l) : l.id === what.l])), groups: C.length ? Object.fromEntries(Object.entries(D.groups).map(([g, v]) => [g, C.includes(+g) ? { ...v, on: true } : v])) : D.groups, paper: !what.l && !what.g }; }
/** Cosa si vede adesso: due stampe uguali vogliono dire stessi occhi accesi. */
export const eyes = D => ({ on: new Map(D.layers.map(l => [l.id, l.on])), groups: D.groups, paper: D.paper });
export const sameEyes = (D, s) => D.paper === s.paper && D.layers.every(l => l.on === s.on.get(l.id)) && Object.keys(D.groups).every(g => D.groups[g].on === s.groups[g]?.on);
/** Accende e spegne gli occhi come nella stampa s; i livelli nati dopo restano come sono. */
export function setEyes(D, s) { for (const l of D.layers) if (s.on.has(l.id)) l.on = s.on.get(l.id); D.groups = Object.fromEntries(Object.entries(D.groups).map(([g, v]) => [g, { ...v, on: s.groups[g]?.on ?? v.on }])); D.paper = s.paper; }
/** Punta trascinata: di lato la grandezza (cresce in proporzione, cosi' si regola bene anche da piccola), in giu' piu' dura. dx, dy in pixel dello schermo. */
export const tipDrag = (size, hard, dx, dy) => ({ size: Math.min(600, Math.max(1, Math.round(size * Math.exp(dx * .011) * 10) / 10)), hard: Math.min(100, Math.max(0, Math.round(hard + dy * .5))) });

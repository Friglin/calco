// Figurina del corpo con una parte accesa: l'icona dei pulsanti che spostano il tatuaggio. Funzioni pure.
// Il lato e' quello della persona: vista da davanti la sua destra sta a sinistra, vista da dietro no.
const L = { // forme sul lato sinistro dell'icona; le altre sono al centro o specchiate
  testa: 'M32 2.5c4.6 0 7.4 3.2 7.4 8.2S36.4 20 32 20s-7.4-4.300-7.400-9.300S27.400 2.500 32 2.500z', collo: 'M28.300 21.200c2.400 1.200 5 1.200 7.400 0v4.600h-7.400z',
  spalla: 'M27 27.200c-6 .6-10.800 2.600-12 9.200l.2 3.600h6.300V30z', petto: 'M23 29c2-1.400 4-1.900 6-1.900h6c2 0 4 .5 6 1.900v12.500c-6 2.600-12 2.600-18 0z', addome: 'M24.600 44c5 1.700 9.800 1.700 14.800 0l-.3 8c.2 4 .9 6.800 1.500 9.500H23.400c.6-2.700 1.300-5.500 1.500-9.500z',
  fianco: 'M22.300 43.200l.6 9c-.1 3.400-.6 6-1.400 9.300l-1.600-.2c.9-6 1.200-11.600.9-18.700z', braccio: 'M15.100 41.700h6.200l-1.500 12.600h-6z', avambraccio: 'M13.600 56h6.100l-2.600 14.500h-4.500z', mano: 'M12.400 72.200h4.800l.3 5.200c-.4 3.200-4.600 3.600-5.400.6z',
  coscia: 'M23 63.500h8.200l-1 23.500h-6.600z', polpaccio: 'M23.700 89h6.400l-1.300 19.500h-3.900z', piede: 'M24.700 110.300h4.300l.6 4.400c-.4 2.300-6.600 2.300-6.400-.2z' };
const PAIR = new Set(['spalla', 'fianco', 'braccio', 'avambraccio', 'mano', 'coscia', 'polpaccio', 'piede']);
const BOX = { testa: '12 0 40 40', collo: '12 6 40 40', spalla: '8 12 48 48', petto: '8 14 48 48', schiena: '8 18 48 48', addome: '8 26 48 48', fianco: '8 26 48 48', braccio: '6 24 46 46', avambraccio: '6 34 46 46', mano: '4 40 46 46', coscia: '8 54 48 48', polpaccio: '8 70 48 48', piede: '8 76 44 44' };
/** Codice SVG. part: zona; side: 's', 'd' o ''; back: la persona e' di schiena. part vuota: figura intera. */
export function figure(part, side = '', back = false) {
  const right = PAIR.has(part) && side && (side === 'd') === !!back, on = k => k === part || (part === 'schiena' && (k === 'petto' || k === 'addome')), draw = (k, flip, lit) => `<path d="${L[k]}"${flip ? ' transform="matrix(-1 0 0 1 64 0)"' : ''}${lit ? ' class="lit"' : ''}/>`;
  let box = part ? BOX[part] : '4 14 56 56'; if (right && /^[46] /.test(box)) box = box.replace(/^[46]/, v => 64 - 46 - v);
  return `<svg class="fig" viewBox="${box}" aria-hidden="true">${Object.keys(L).map(k => PAIR.has(k) ? draw(k, false, on(k) && (!side || !right)) + draw(k, true, on(k) && (!side || right)) : draw(k, false, on(k) || !part && /petto|addome/.test(k))).join('')}</svg>`;
}
export const ORDER = ['testa', 'collo', 'spalla', 'petto', 'schiena', 'braccio', 'addome', 'fianco', 'avambraccio', 'mano', 'coscia', 'polpaccio', 'piede'];
const SHORT = { testa: 'Viso', fianco: 'Fianco', avambraccio: 'Avambr.' };
/** Nome corto da scrivere sotto l'icona. */
export const short = (part, side, name) => (SHORT[part] || name) + (side ? { s: ' sx', d: ' dx' }[side] : '');
/** Nome da scrivere una volta sola sotto la parte, senza il lato. */
export const label = (part, name) => part === 'avambraccio' ? name : SHORT[part] || name;
/** Mette insieme destra e sinistra della stessa parte, nell'ordine in cui si vedono sulla foto. L: zone { part, side, x }, gia' in ordine. */
export function pairs(L) { const M = new Map(); for (const z of L) M.set(z.part, [...(M.get(z.part) || []), z]); return [...M.values()].map(q => q.sort((a, b) => a.x - b.x)); }

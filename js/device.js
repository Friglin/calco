// Dove siamo: un solo posto per decidere la disposizione. Le stesse frasi stanno in css/style.css (tests/device.test.js controlla che coincidano).
/** Comandi in basso: telefono in piedi, finestra stretta, tablet in piedi. */
export const BAR = '(max-width:559px),(max-width:759px) and (min-height:501px),(max-width:759px) and (pointer:fine),(pointer:coarse) and (orientation:portrait) and (min-width:700px)';
/** Telefono coricato: comandi ai lati, la foto usa tutta l'altezza. */
export const LAND = '(pointer:coarse) and (min-width:560px) and (max-height:500px)';
/** Tablet in piedi: comandi in basso come il telefono, ma i pannelli sono finestre di lato. */
export const TABP = '(pointer:coarse) and (orientation:portrait) and (min-width:700px)';
/** Tablet coricato: la disposizione del computer, con i pannelli che si alzano, si abbassano e cambiano lato. */
export const WIDE = '(pointer:coarse) and (orientation:landscape) and (min-width:700px) and (min-height:501px)';
const mq = q => globalThis.matchMedia ? matchMedia(q) : { matches: false, addEventListener() {} }, M = { bar: mq(BAR), land: mq(LAND), tabp: mq(TABP), wide: mq(WIDE) };
export const media = M, bar = () => M.bar.matches, land = () => M.land.matches, wide = () => M.wide.matches, tabp = () => M.tabp.matches, phone = () => M.bar.matches && !M.tabp.matches, touch = () => M.bar.matches || M.land.matches || M.wide.matches;
/** Nome della disposizione: serve a ricordare per ognuna l'altezza scelta dei pannelli. */
export const layout = () => land() ? 'land' : wide() ? 'wide' : tabp() ? 'tabp' : bar() ? 'phone' : 'pc';
/** Di quanto spostare la foto, senza cambiarne la misura, perche' il punto su cui si lavora si veda. box: la foto sullo schermo, free: la parte non coperta, at: il punto. Mai oltre il necessario: il bordo della foto non si stacca da quello libero. */
export function nudge(box, free, at) {
  const one = (a, b, p, q, c) => { const d = (p + q) / 2 - c, lo = Math.min(0, q - b), hi = Math.max(0, p - a); return Math.round(Math.max(lo, Math.min(hi, d))); };
  return [one(box.l, box.r, free.l, free.r, at[0]), one(box.t, box.b, free.t, free.b, at[1])];
}

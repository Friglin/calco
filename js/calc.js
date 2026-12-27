// I conti lunghi (pelle, volume, inchiostro) girano in un worker: mentre lavora l'interfaccia non si ferma. Senza worker si fanno qui.
import { run } from './calc-ops.js';
let w = null, seq = 0, dead = false; const wait = new Map();
const fail = e => { dead = true; w = null; for (const [, q] of wait) try { q.ok(run(q.op, q.a)); } catch (x) { q.no(x); } wait.clear(); if (e) console.warn('Calcolo in pagina', e.message || ''); };
function start() {
  try { w = new Worker(new URL('./calc-worker.js', import.meta.url), { type: 'module' }); } catch (e) { return fail(e); }
  w.onmessage = ({ data: m }) => { const q = wait.get(m.id); if (!q) return; wait.delete(m.id); m.error ? q.no(new Error(m.error)) : q.ok(m.out); }; w.onerror = fail;
}
/** Esegue un'operazione di calc-ops.js. give: buffer da cedere invece di copiare (non si usano piu' qui). */
export function calc(op, a, give = []) {
  if (!w && !dead) start(); if (dead) return new Promise((ok, no) => { try { ok(run(op, a)); } catch (e) { no(e); } });
  return new Promise((ok, no) => { const id = ++seq; wait.set(id, { ok, no, op, a }); w.postMessage({ id, op, a }, give); });
}

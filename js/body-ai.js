// Una rete sola, in un worker con ONNX Runtime: Depth Anything V2 Small (Apache 2.0) piu' il nostro modulo del corpo, addestrato su corpi 3D (tools/bench).
let worker = null, seq = 0, told = false; const wait = new Map();
function start() {
  worker = new Worker(new URL('./body-worker.js', import.meta.url), { type: 'module' });
  worker.onmessage = ({ data: m }) => { const w = wait.get(m.id); if (!w) return; if (m.progress !== undefined) return w.progress?.(m.progress); wait.delete(m.id); if (m.error) return w.no(new Error(m.error)); if (!told) { told = true; dispatchEvent(new Event('ai-pronta')); } w.ok(m); };
  worker.onerror = e => { for (const w of wait.values()) w.no(new Error(e.message || 'worker non avviato')); wait.clear(); worker = null; };
}
/** Scarica e prepara la rete in anticipo, cosi' la prima foto non aspetta. */
export function warm() { if (!worker) start(); worker.postMessage({ warm: true }); }
/** Ritorna { dep, seg, geo, fin, tok }, ognuna { d, w, h } con le mappe in fila; dep piu' grande = piu' vicino. Vedi body.js. */
export function aiBody(cv, progress) {
  if (!worker) start(); const k = Math.min(Math.sqrt(518 * 392 / (cv.width * cv.height)), 1036 / Math.max(cv.width, cv.height)), w = Math.max(14, Math.round(cv.width * k / 14) * 14), h = Math.max(14, Math.round(cv.height * k / 14) * 14), c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(cv, 0, 0, w, h); const px = x.getImageData(0, 0, w, h).data, id = ++seq;
  return new Promise((ok, no) => { wait.set(id, { ok, no, progress }); worker.postMessage({ id, px, w, h }, [px.buffer]); });
}

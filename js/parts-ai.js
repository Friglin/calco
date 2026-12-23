// Parti del corpo: BodyPix MobileNetV1 (Google, Apache 2.0) in un worker. Non distingue schiena e petto in modo affidabile.
let worker = null, seq = 0; const wait = new Map();
function start() {
  worker = new Worker(new URL('./parts-worker.js', import.meta.url));
  worker.onmessage = ({ data: m }) => { const q = wait.get(m.id); wait.delete(m.id); if (q) m.error ? q.no(new Error(m.error)) : q.ok(m); };
  worker.onerror = e => { for (const q of wait.values()) q.no(new Error(e.message || 'worker non avviato')); wait.clear(); worker = null; };
}
/** Ritaglia box = [x0, y0, x1, y1] (0-1) e ritorna { d, w, h }: 8 mappe w x h di probabilita', una per classe. */
export function aiParts(cv, [x0, y0, x1, y1]) {
  if (!worker) start(); const W = (x1 - x0) * cv.width, H = (y1 - y0) * cv.height, k = 513 / Math.max(W, H), side = v => Math.max(2, Math.round(v * k / 16)) * 16 + 1, w = side(W), h = side(H), c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(cv, x0 * cv.width, y0 * cv.height, W, H, 0, 0, w, h); const px = x.getImageData(0, 0, w, h).data, id = ++seq;
  return new Promise((ok, no) => { wait.set(id, { ok, no }); worker.postMessage({ id, px, w, h }, [px.buffer]); });
}

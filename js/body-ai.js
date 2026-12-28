// Una rete sola, in un worker con ONNX Runtime: Depth Anything V2 Small (Apache 2.0) piu' il nostro modulo del corpo, addestrato su corpi 3D (tools/bench).
import { looks, graftSeg } from './body.js';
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
/** Scheletro (MoveNet Thunder, Apache 2.0): 17 punti [x, y, fiducia] in frazioni della foto, o null. Prima la foto intera, poi due sguardi sul riquadro dei punti sicuri. */
async function aiPose(src) {
  const W = src.width, H = src.height, run = async (x, y, d) => { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.fillRect(0, 0, 256, 256); g.drawImage(src, -x * 256 / d, -y * 256 / d, W * 256 / d, H * 256 / d);
    const px = g.getImageData(0, 0, 256, 256).data, id = ++seq, { pose } = await new Promise((ok, no) => { wait.set(id, { ok, no }); worker.postMessage({ id, px, w: 256, h: 256, pose: true }, [px.buffer]); }); return pose && Array.from({ length: 17 }, (_, i) => [x + pose[i * 3 + 1] * d, y + pose[i * 3] * d, pose[i * 3 + 2]]); };
  const sum = k => k.reduce((t, p) => t + p[2], 0), D = Math.max(W, H); let k = await run((W - D) / 2, (H - D) / 2, D); if (!k) return null;
  for (let t = 0; t < 2; t++) { const g = k.filter(p => p[2] > .25); if (g.length < 4) break; const X = g.map(p => p[0]), Y = g.map(p => p[1]), l = Math.min(...X), r = Math.max(...X), a = Math.min(...Y), b = Math.max(...Y), d = 1.5 * Math.max(r - l, b - a), q = await run((l + r - d) / 2, (a + b - d) / 2, d); if (sum(q) < .9 * sum(k)) break; k = q; }
  return k.map(([x, y, s]) => [x / W, y / H, s]);
}
/** Lettura completa: la foto intera (cv), poi il corpo riguardato da vicino per le zone, ritagliato da src, la stessa foto piu' grande. tell(i, n): riquadro in corso; go(): false per smettere. */
export async function aiLook(cv, src, progress, tell, go = () => true) {
  const o = await aiBody(cv, progress); if (go()) o.pose = await aiPose(src).catch(() => null); const L = go() ? looks(o, cv.width, cv.height) : [], near = [];
  for (const [i, q] of L.entries()) { if (!go()) return o; tell?.(i + 1, L.length); const c = document.createElement('canvas'); c.width = Math.round(q.w * src.width); c.height = Math.round(q.h * src.height); c.getContext('2d').drawImage(src, -q.x * src.width, -q.y * src.height); near.push({ q, seg: (await aiBody(c)).seg }); }
  if (near.length) o.seg = graftSeg(o.seg, near); return o;
}

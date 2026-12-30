// Una rete sola, in un worker con ONNX Runtime: Depth Anything V2 Small (Apache 2.0) piu' il nostro modulo del corpo, addestrato su corpi 3D (tools/bench).
import { looks, busts, graftSeg } from './body.js';
/* Se la pagina e' isolata il motore usa da solo piu' processori (body-worker.js). Altrimenti ne usa uno: sul computer se ne accende qualcuno in piu' per leggere i riquadri insieme; sul telefono la memoria e' poca e resta uno. */
const EXTRA = (() => { const n = navigator.hardwareConcurrency || 2, m = navigator.deviceMemory || 8; return self.crossOriginIsolated || matchMedia('(pointer: coarse)').matches || m < 4 || n < 4 ? 0 : n < 8 || m < 8 ? 1 : 2; })(), REST = 60000;
let crew = [], seq = 0, told = false, restT = 0; const wait = new Map();
function start(i) {
  const e = crew[i] = { w: new Worker(new URL('./body-worker.js', import.meta.url), { type: 'module' }), n: 0 };
  const bad = t => Object.assign(new Error(t), { extra: i > 0 }), end = (id, f) => { const q = wait.get(id); if (!q) return; wait.delete(id); e.n--; if (!wait.size) { clearTimeout(restT); restT = setTimeout(sleep, REST); } f(q); };
  e.w.onmessage = ({ data: m }) => { if (m.progress !== undefined) return wait.get(m.id)?.progress?.(m.progress); if (m.error) return end(m.id, q => q.no(bad(m.error))); if (!told) { told = true; dispatchEvent(new Event('ai-pronta')); } end(m.id, q => q.ok(m)); };
  e.w.onerror = x => { e.w.terminate(); crew[i] = null; for (const [id, q] of wait) if (q.e === e) end(id, q => q.no(bad(x.message || 'worker non avviato'))); }; return e;
}
/** Dopo un minuto senza lavoro i motori in piu' si spengono e liberano la memoria. */
function sleep() { for (let i = 1; i < crew.length; i++) if (crew[i] && !crew[i].n) { crew[i].w.terminate(); crew[i] = null; } }
const main = () => crew[0] || start(0), helpers = () => { for (let i = 1; i <= EXTRA; i++) if (!crew[i]) start(i).w.postMessage({ warm: true, lite: true }); };
/** Manda un lavoro al motore meno occupato (only: sempre al primo). */
function send(msg, buf, progress, only) { main(); const e = only ? crew[0] : crew.filter(Boolean).reduce((a, b) => b.n < a.n ? b : a), id = ++seq; e.n++; return new Promise((ok, no) => { wait.set(id, { ok, no, progress, e }); e.w.postMessage({ id, ...msg }, buf); }); }
/** Scarica e prepara la rete in anticipo, cosi' la prima foto non aspetta. */
export function warm() { main().w.postMessage({ warm: true }); }
/** Fa f su ogni elemento, tanti insieme quanti sono i motori. Risultati nello stesso ordine. */
export async function each(L, f) { const out = [], q = [...L.entries()]; if (L.length > 1) helpers(); await Promise.all(Array.from({ length: Math.min(L.length, EXTRA + 1) }, async () => { for (let k; (k = q.shift());) out[k[0]] = await f(k[1]); })); return out; }
/** Ritorna { dep, seg, geo, fin, tok }, ognuna { d, w, h } con le mappe in fila; dep piu' grande = piu' vicino. Vedi body.js. */
export async function aiBody(cv, progress, only) {
  const k = Math.min(Math.sqrt(518 * 392 / (cv.width * cv.height)), 1036 / Math.max(cv.width, cv.height)), w = Math.max(14, Math.round(cv.width * k / 14) * 14), h = Math.max(14, Math.round(cv.height * k / 14) * 14), c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(cv, 0, 0, w, h); const px = x.getImageData(0, 0, w, h).data;
  try { return await send({ px, w, h }, [px.buffer], progress, only); } catch (e) { if (only || !e.extra) throw e; return aiBody(cv, progress, true); } // un motore in piu' che non parte (poca memoria) non ferma la lettura
}
/** Scheletro (MoveNet Thunder, Apache 2.0): 17 punti [x, y, fiducia] in frazioni della foto, o null. Prima la foto intera, poi due sguardi sul riquadro dei punti sicuri. */
async function aiPose(src) {
  const W = src.width, H = src.height, run = async (x, y, d) => { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.fillRect(0, 0, 256, 256); g.drawImage(src, -x * 256 / d, -y * 256 / d, W * 256 / d, H * 256 / d);
    const px = g.getImageData(0, 0, 256, 256).data, { pose } = await send({ px, w: 256, h: 256, pose: true }, [px.buffer], null, true); return pose && Array.from({ length: 17 }, (_, i) => [x + pose[i * 3 + 1] * d, y + pose[i * 3] * d, pose[i * 3 + 2]]); };
  const sum = k => k.reduce((t, p) => t + p[2], 0), D = Math.max(W, H); let k = await run((W - D) / 2, (H - D) / 2, D); if (!k) return null;
  for (let t = 0; t < 2; t++) { const g = k.filter(p => p[2] > .25); if (g.length < 4) break; const X = g.map(p => p[0]), Y = g.map(p => p[1]), l = Math.min(...X), r = Math.max(...X), a = Math.min(...Y), b = Math.max(...Y), d = 1.5 * Math.max(r - l, b - a), q = await run((l + r - d) / 2, (a + b - d) / 2, d); if (sum(q) < .9 * sum(k)) break; k = q; }
  return k.map(([x, y, s]) => [x / W, y / H, s]);
}
/** Lettura completa: la foto intera (cv), poi il corpo riguardato da vicino per le zone, ritagliato da src, la stessa foto piu' grande. go(): false per smettere. */
export async function aiLook(cv, src, progress, go = () => true) {
  const one = aiBody(cv, progress, true), pose = aiPose(src).catch(() => null); helpers(); const o = await one, L = go() ? looks(o, cv.width, cv.height) : [], B = go() ? busts(o, cv.width, cv.height, L) : [];
  const near = (await each([...L, ...B], async q => { if (!go()) return null; const c = document.createElement('canvas'); c.width = Math.round(q.w * src.width); c.height = Math.round(q.h * src.height); c.getContext('2d').drawImage(src, -q.x * src.width, -q.y * src.height); return { q, seg: (await aiBody(c)).seg }; })).filter(Boolean);
  o.pose = await pose; if (go() && near.length) for (const b of [false, true]) { const n = near.filter(({ q }) => B.includes(q) === b); if (n.length) o.seg = graftSeg(o.seg, n); } return o; // il busto per ultimo: e' lo sguardo piu' vicino
}

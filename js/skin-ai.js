// Rete neurale di segmentazione (Google MediaPipe, "selfie multiclass"), eseguita nel browser.
// Classi: sfondo, capelli, pelle del corpo, pelle del viso, vestiti, altro.
let ready = null;
const base = new URL('../vendor/', import.meta.url).href;
async function load() {
  const { ImageSegmenter } = await import(base + 'vision_bundle.mjs');
  const r = await fetch(base + 'skin-model.wasm'); if (!r.ok) throw new Error('modello non trovato'); // .wasm solo per il tipo di file: e' un .tflite
  return ImageSegmenter.createFromOptions({ wasmLoaderPath: base + 'vision_wasm_internal.js', wasmBinaryPath: base + 'vision_wasm_internal.wasm' },
    { baseOptions: { modelAssetBuffer: new Uint8Array(await r.arrayBuffer()), delegate: 'CPU' }, runningMode: 'IMAGE', outputConfidenceMasks: true, outputCategoryMask: false });
}
/**
 * Come aiSkin, ma ripassa la foto a riquadri ingranditi: la rete lavora a 256 pixel e da lontano le sfuggono
 * mani piccole o in ombra. extra segna la pelle vista solo da vicino: chi la usa deve confermarla col colore.
 */
export async function aiSkinFine(cv) {
  const a = await aiSkin(cv), W = cv.width, H = cv.height, w = Math.round(W * .56), h = Math.round(H * .56), extra = new Uint8Array(W * H), c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true });
  for (const [X, Y] of [[0, 0], [W - w, 0], [0, H - h], [W - w, H - h]]) { x.drawImage(cv, X, Y, w, h, 0, 0, w, h); const t = await aiSkin(c); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const q = j * w + i, o = (j + Y) * W + i + X; if (t.skin[q] > .7 && a.skin[o] < .5 && t.skin[q] > a.skin[o]) { a.skin[o] = t.skin[q]; a.bg[o] = t.bg[q]; a.hair[o] = t.hair[q]; extra[o] = 1; } } }
  return { ...a, extra };
}
/** Probabilita' per pixel, alla risoluzione del canvas dato. */
export async function aiSkin(cv) {
  ready ||= load().catch(e => { ready = null; throw e; }); const s = await ready, r = s.segment(cv);
  try { const m = r.confidenceMasks.map(a => a.getAsFloat32Array()); if (m[0].length !== cv.width * cv.height) throw new Error('dimensioni inattese'); return { bg: Float32Array.from(m[0]), hair: Float32Array.from(m[1]), face: Float32Array.from(m[3]), skin: m[2].map((v, i) => v + m[3][i]) }; }
  finally { r.close(); }
}

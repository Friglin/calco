// Worker classico: TensorFlow.js con backend wasm e BodyPix (MobileNetV1).
const base = new URL('../vendor/', self.location.href).href; let ready = null;
// 24 uscite della rete (sinistra/destra, davanti/dietro) -> testa, braccio, avambraccio, mano, busto, coscia, polpaccio, piede
const CLASS = [0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 4, 4, 5, 5, 5, 5, 6, 6, 6, 6, 7, 7];
async function load() {
  importScripts(base + 'tf.min.js', base + 'tf-backend-wasm.min.js');
  tf.wasm.setWasmPaths({ 'tfjs-backend-wasm.wasm': base + 'tfjs-backend-wasm.wasm', 'tfjs-backend-wasm-simd.wasm': base + 'tfjs-backend-wasm-simd.wasm', 'tfjs-backend-wasm-threaded-simd.wasm': base + 'tfjs-backend-wasm-simd.wasm' });
  if (!await tf.setBackend('wasm')) throw new Error('backend wasm non avviato');
  const [m, b] = await Promise.all(['json', 'wasm'].map(async e => { const r = await fetch(base + 'parts-model.' + e); if (!r.ok) throw new Error('modello non trovato'); return e === 'json' ? r.json() : r.arrayBuffer(); }));
  return tf.loadGraphModel(tf.io.fromMemory({ modelTopology: m.modelTopology, weightSpecs: m.weightSpecs, weightData: b }));
}
onmessage = async ({ data: { id, px, w, h } }) => {
  try {
    ready ||= load().catch(e => { ready = null; throw e; }); const net = await ready, a = new Float32Array(w * h * 3);
    for (let i = 0; i < w * h; i++) for (let c = 0; c < 3; c++) a[i * 3 + c] = px[i * 4 + c] / 127.5 - 1;
    const t = tf.tidy(() => net.execute(tf.tensor4d(a, [1, h, w, 3]), 'float_part_heatmaps')), [, H, W] = t.shape, d = await t.data(), out = new Float32Array(W * H * 8); t.dispose();
    for (let i = 0; i < W * H; i++) for (let c = 0; c < 24; c++) { const p = 1 / (1 + Math.exp(-d[i * 24 + c])), k = CLASS[c] * W * H + i; if (p > out[k]) out[k] = p; }
    postMessage({ id, d: out, w: W, h: H }, [out.buffer]);
  } catch (e) { postMessage({ id, error: String(e && e.message || e) }); }
};

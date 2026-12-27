const base = new URL('../vendor/', import.meta.url).href; let ready = null;
/** Scarica un file intero. Se i dati smettono di arrivare per STALL millisecondi si ricomincia, invece di aspettare per sempre. */
const STALL = 15000;
async function take(url, tell) {
  for (let turn = 1; ; turn++) {
    const stop = new AbortController(); let timer; const wait = () => { clearTimeout(timer); timer = setTimeout(() => stop.abort(), STALL); }; wait();
    try {
      const r = await fetch(url, { signal: stop.signal }); if (!r.ok) throw new Error('modello non trovato'); const parts = [], rd = r.body.getReader(); let got = 0;
      for (;;) { const { done, value } = await rd.read(); if (done) break; wait(); parts.push(value); got += value.length; tell?.(got); }
      const b = new Uint8Array(got); let o = 0; for (const p of parts) { b.set(p, o); o += p.length; } return b;
    } catch (e) { if (turn > 2 || !stop.signal.aborted) throw e; } finally { clearTimeout(timer); }
  }
}
async function load(tell) {
  const ort = await import(base + 'ort.wasm.min.mjs'), total = 32768071 + 11815498; ort.env.wasm.numThreads = 1; ort.env.wasm.wasmPaths = { mjs: base + 'ort-wasm-simd-threaded.mjs', wasm: base + 'ort-wasm-simd-threaded.wasm' }; let a = 0, c = 0; const up = () => tell(Math.min(1, (a + c) / total));
  const [net, wasm] = await Promise.all([take(base + 'body-model.wasm', v => { a = v; up(); }), take(base + 'ort-wasm-simd-threaded.wasm', v => { c = v; up(); })]); // la rete e' un .onnx: l'estensione serve solo al server
  ort.env.wasm.wasmBinary = wasm.buffer; return { ort, s: await ort.InferenceSession.create(net, { executionProviders: ['wasm'] }) };
}
let last = Promise.resolve();
let who = 0, done = 0; const prepare = () => ready ||= load(p => { done = p; if (who) postMessage({ id: who, progress: p }); }).catch(e => { ready = null; throw e; }); // l'avanzamento va alla foto che sta aspettando
onmessage = ({ data: { id, px, w, h, warm } }) => { if (warm) return void prepare().catch(() => {}); who = id; last = last.then(async () => {
  try {
    if (ready && done < 1) postMessage({ id, progress: done }); prepare(); const { ort, s } = await ready, n = w * h, a = new Float32Array(n * 3), M = [.485, .456, .406], D = [.229, .224, .225];
    for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) a[c * n + i] = (px[i * 4 + c] / 255 - M[c]) / D[c];
    const r = await s.run({ pixel_values: new ort.Tensor('float32', a, [1, 3, h, w]) }), o = {}; for (const [k, name] of [['dep', 'predicted_depth'], ['seg', 'h_seg'], ['geo', 'h_geo'], ['fin', 'h_fin'], ['tok', 'h_tok']]) { const t = r[name], n = t.dims.length; o[k] = { d: Float32Array.from(t.data), w: t.dims[n - 1], h: t.dims[n - 2] }; }
    postMessage({ id, ...o }, Object.values(o).map(v => v.d.buffer));
  } catch (e) { postMessage({ id, error: String(e && e.message || e) }); }
}); };

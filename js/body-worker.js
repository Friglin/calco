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
/** Con piu' processori (sito servito isolato, vedi tools/site/sw.js) la rete va due o tre volte piu' veloce; se non partono si ricomincia con uno. */
const CORES = self.crossOriginIsolated ? Math.min(4, Math.max(1, (navigator.hardwareConcurrency || 2) - (navigator.hardwareConcurrency > 4 ? 2 : 1))) : 1;
async function load(tell, lite) { // lite: motore in piu', legge solo i riquadri e non serve lo scheletro
  const total = 33963309 + 11815498 + 12623834; let a = 0, c = 0, e = 0; const up = () => tell(Math.min(1, (a + c + e) / total));
  const [net, wasm, bones] = await Promise.all([take(base + 'body-model.wasm', v => { a = v; up(); }), take(base + 'ort-wasm-simd-threaded.wasm', v => { c = v; up(); }), lite ? null : take(base + 'pose-model.wasm', v => { e = v; up(); }).catch(() => { e = 12623834; up(); return null; })]); // la rete e' un .onnx: l'estensione serve solo al server
  const go = async cores => {
    const ort = await import(base + 'ort.wasm.min.mjs' + (cores < CORES ? '?uno' : '')); Object.assign(ort.env.wasm, { numThreads: cores, initTimeout: cores > 1 ? 10000 : 0, wasmBinary: wasm.buffer, wasmPaths: { mjs: base + 'ort-wasm-simd-threaded.mjs', wasm: base + 'ort-wasm-simd-threaded.wasm' } });
    const open = b => ort.InferenceSession.create(b, { executionProviders: ['wasm'] }), s = await open(net); return { ort, s, bones: bones && await open(bones).catch(() => null) };
  };
  return CORES > 1 ? go(CORES).catch(x => { console.warn('Un processore solo', x); return go(1); }) : go(1); // senza scheletro si legge lo stesso, solo con meno aiuto sulle braccia
}
let last = Promise.resolve();
let who = 0, done = 0; const prepare = lite => ready ||= load(p => { done = p; if (who) postMessage({ id: who, progress: p }); }, lite).catch(e => { ready = null; throw e; }); // l'avanzamento va alla foto che sta aspettando
onmessage = ({ data: { id, px, w, h, warm, lite, pose } }) => { if (warm) return void prepare(lite).catch(() => {}); who = id; last = last.then(async () => {
  try {
    if (ready && done < 1) postMessage({ id, progress: done }); prepare(); const { ort, s, bones } = await ready;
    if (pose) { if (!bones) return void postMessage({ id, pose: null }); const a = new Int32Array(w * h * 3); for (let i = 0; i < w * h; i++) for (let c = 0; c < 3; c++) a[i * 3 + c] = px[i * 4 + c]; const r = await bones.run({ input: new ort.Tensor('int32', a, [1, h, w, 3]) }); return void postMessage({ id, pose: Array.from(r.output_0.data) }); }
    const n = w * h, a = new Float32Array(n * 3), M = [.485, .456, .406], D = [.229, .224, .225];
    for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) a[c * n + i] = (px[i * 4 + c] / 255 - M[c]) / D[c];
    const r = await s.run({ pixel_values: new ort.Tensor('float32', a, [1, 3, h, w]) }), o = {}; for (const [k, name] of [['dep', 'predicted_depth'], ['seg', 'h_seg'], ['geo', 'h_geo'], ['fin', 'h_fin'], ['tok', 'h_tok'], ['side', 'h_side'], ['back', 'h_back']]) { const t = r[name]; if (!t) continue; const n = t.dims.length; o[k] = { d: Float32Array.from(t.data), w: t.dims[n - 1], h: t.dims[n - 2] }; }
    postMessage({ id, ...o }, Object.values(o).map(v => v.d.buffer));
  } catch (e) { postMessage({ id, error: String(e && e.message || e) }); }
}); };

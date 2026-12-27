#!/bin/sh
# Prepara in vendor/ la rete (30 MB) e il motore che la esegue (12 MB). Serve python3 con `pip install onnx`.
# Depth Anything V2 Small: Apache 2.0; ONNX Runtime: MIT; il modulo del corpo e' nostro (models/body-head.onnx).
set -e
cd "$(dirname "$0")/.."; mkdir -p vendor; T=$(mktemp -d)
curl -sfL https://registry.npmjs.org/onnxruntime-web/-/onnxruntime-web-1.23.0.tgz | tar xz -C "$T"
cp "$T/package/dist/ort.wasm.min.mjs" "$T/package/dist/ort-wasm-simd-threaded.mjs" "$T/package/dist/ort-wasm-simd-threaded.wasm" vendor/
curl -sfL -o "$T/depth.onnx" https://huggingface.co/onnx-community/depth-anything-v2-small/resolve/4472b7362082ad9968fee890ca0f1e5aca36b93d/onnx/model_quantized.onnx
python3 tools/build_model.py "$T/depth.onnx"
rm -r "$T"; ls -l vendor

#!/bin/sh
# Scarica in vendor/ le reti per pelle (30 MB) e profondita' (39 MB). MediaPipe e Depth Anything V2 Small: Apache 2.0; ONNX Runtime: MIT. Non sta nel repo.
set -e
cd "$(dirname "$0")/.."; mkdir -p vendor; T=$(mktemp -d)
curl -sfL https://registry.npmjs.org/@mediapipe/tasks-vision/-/tasks-vision-1.5.0.tgz | tar xz -C "$T"
cp "$T/package/vision_bundle.mjs" "$T/package/wasm/vision_wasm_internal.js" "$T/package/wasm/vision_wasm_internal.wasm" vendor/
curl -sfL -o vendor/skin-model.wasm https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite
curl -sfL https://registry.npmjs.org/onnxruntime-web/-/onnxruntime-web-1.23.0.tgz | tar xz -C "$T"
cp "$T/package/dist/ort.wasm.min.mjs" "$T/package/dist/ort-wasm-simd-threaded.mjs" "$T/package/dist/ort-wasm-simd-threaded.wasm" vendor/
curl -sfL -o vendor/depth-model.wasm https://huggingface.co/onnx-community/depth-anything-v2-small/resolve/4472b7362082ad9968fee890ca0f1e5aca36b93d/onnx/model_quantized.onnx
rm -r "$T"; ls -l vendor
python3 -I tools/fetch_parts.py # parti del corpo (15 MB)

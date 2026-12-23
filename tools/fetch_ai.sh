#!/bin/sh
# Scarica in vendor/ la rete per la pelle (circa 30 MB, licenza Apache 2.0). Non sta nel repo.
set -e
cd "$(dirname "$0")/.."; mkdir -p vendor; T=$(mktemp -d)
curl -sfL https://registry.npmjs.org/@mediapipe/tasks-vision/-/tasks-vision-1.5.0.tgz | tar xz -C "$T"
cp "$T/package/vision_bundle.mjs" "$T/package/wasm/vision_wasm_internal.js" "$T/package/wasm/vision_wasm_internal.wasm" vendor/
curl -sfL -o vendor/skin-model.wasm https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite
rm -r "$T"; ls -l vendor

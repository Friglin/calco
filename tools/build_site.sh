#!/bin/sh
# Prepara dist/prova-tatuaggio (e lo zip) da trascinare su Netlify Drop: solo i file che la pagina usa, piu' _headers con le regole di sicurezza.
set -e
cd "$(dirname "$0")/.."; O=dist/prova-tatuaggio; rm -rf dist; mkdir -p $O/samples $O/vendor
cp -r index.html css js $O/; cp samples/home.jpg samples/braccio.jpg $O/samples/; cp tools/_headers $O/
for f in body-model.wasm ort.wasm.min.mjs ort-wasm-simd-threaded.mjs ort-wasm-simd-threaded.wasm; do cp vendor/$f $O/vendor/; done
(cd dist/prova-tatuaggio && python3 -m zipfile -c ../prova-tatuaggio.zip *); du -h dist/prova-tatuaggio.zip

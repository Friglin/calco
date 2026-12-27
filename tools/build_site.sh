#!/bin/sh
# Prepara dist/prova-tatuaggio (e lo zip) da trascinare su Netlify Drop: solo i file che la pagina usa, piu' tools/site (icone, uso senza internet, regole di sicurezza).
set -e
cd "$(dirname "$0")/.."; O=dist/prova-tatuaggio; rm -rf dist; mkdir -p $O/samples $O/vendor
cp -r index.html css js fonts $O/; cp samples/home.jpg samples/braccio.jpg $O/samples/; cp tools/site/* $O/
for f in body-model.wasm ort.wasm.min.mjs ort-wasm-simd-threaded.mjs ort-wasm-simd-threaded.wasm; do cp vendor/$f $O/vendor/; done
python3 - $O <<'P'
import hashlib, json, pathlib, sys
o = pathlib.Path(sys.argv[1]); h = lambda b: hashlib.sha256(b).hexdigest()[:12]
page = o / 'index.html'; s = page.read_text(); assert s.count('</head>') == 1
page.write_text(s.replace('</head>', '<link rel="manifest" href="manifest.webmanifest"><link rel="icon" href="icon-192.png"><link rel="apple-touch-icon" href="icon-apple.png"></head>'))
files = sorted(p.relative_to(o).as_posix() for p in o.rglob('*') if p.is_file() and p.name not in ('_headers', 'sw.js', 'OFL.txt'))
big = {f: h((o / f).read_bytes()) for f in files if f.startswith('vendor/')}; app = ['' if f == 'index.html' else f for f in files if f not in big]
sw = o / 'sw.js'; t = sw.read_text(); v = h(t.encode() + b''.join((o / f).read_bytes() for f in files if f not in big) + json.dumps(big).encode())
sw.write_text(t.replace('__V__', v).replace('__APP__', json.dumps(app)).replace('__BIG__', json.dumps(big))); print('versione', v)
P
(cd dist/prova-tatuaggio && python3 -m zipfile -c ../prova-tatuaggio.zip *); du -h dist/prova-tatuaggio.zip
# Pacchetto per provare l'app su un computer Windows senza hosting: stessa cartella piu' un piccolo server avviato con doppio clic.
L="dist/Prova tatuaggio"; mkdir -p "$L"; cp -r $O "$L/app"; cp tools/local/avvio.ps1 "$L/app/"
for f in "Avvia Prova tatuaggio.bat" LEGGIMI.txt; do sed 's/\r*$/\r/' "tools/local/$f" > "$L/$f"; done
(cd dist && python3 -m zipfile -c prova-tatuaggio-windows.zip "Prova tatuaggio"); du -h dist/prova-tatuaggio-windows.zip

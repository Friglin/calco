"""Scarica in vendor/ la rete delle parti del corpo: BodyPix MobileNetV1 (14 MB) e TensorFlow.js. Google, Apache 2.0."""
import io
import json
import pathlib
import tarfile
import urllib.request

OUT = pathlib.Path(__file__).resolve().parent.parent / 'vendor'
MODEL = 'https://storage.googleapis.com/tfjs-models/savedmodel/bodypix/mobilenet/float/100/'
NPM = 'https://registry.npmjs.org/@tensorflow/{0}/-/{0}-3.21.0.tgz'
FILES = {'tfjs': ['tf.min.js'],
         'tfjs-backend-wasm': ['tf-backend-wasm.min.js', 'tfjs-backend-wasm-simd.wasm', 'tfjs-backend-wasm.wasm']}


def get(url):
    with urllib.request.urlopen(url, timeout=120) as r:
        return r.read()


def main():
    OUT.mkdir(exist_ok=True)
    m = json.loads(get(MODEL + 'model-stride16.json'))
    groups = m['weightsManifest']
    # l'estensione .wasm serve solo per il tipo di file: dentro ci sono i pesi
    (OUT / 'parts-model.wasm').write_bytes(b''.join(get(MODEL + p) for g in groups for p in g['paths']))
    (OUT / 'parts-model.json').write_text(json.dumps(
        {'modelTopology': m['modelTopology'], 'weightSpecs': [w for g in groups for w in g['weights']]}))
    for pkg, names in FILES.items():
        with tarfile.open(fileobj=io.BytesIO(get(NPM.format(pkg)))) as t:
            for n in names:
                (OUT / n).write_bytes(t.extractfile('package/dist/' + n).read())
    for f in sorted(OUT.iterdir()):
        print(f'{f.stat().st_size:>10} {f.name}')


main()

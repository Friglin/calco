"""Unisce Depth Anything V2 Small (quantizzata) e il modulo del corpo in una rete sola: vendor/body-model.wasm. Serve `pip install onnx`.

uso: build_model.py <depth.onnx> [models/body-head.onnx] [vendor/body-model.wasm]
"""
import pathlib
import sys

import onnx
from onnx import compose, helper

ROOT = pathlib.Path(__file__).resolve().parent.parent


def tap(model):
    """Aggiunge come uscite i tratti interni che il modulo del corpo legge."""
    nodes = {n.name: n for n in model.graph.node}
    made = {o: n for n in model.graph.node for o in n.output}
    want = {f't{q}': made[nodes[f'/depth_head/projects.{q}/Conv_quant'].input[0]].input[0] for q in (1, 2, 3)}
    want['r1'] = '/depth_head/refinenet1/out_conv/Conv_output_0'
    want['px'] = 'pixel_values'
    for name, src in want.items():
        model.graph.node.append(helper.make_node('Identity', [src], [name]))
        model.graph.output.append(helper.make_tensor_value_info(name, 1, None))
    return model


def main(depth, head=ROOT / 'models/body-head.onnx', out=ROOT / 'vendor/body-model.wasm'):
    a, b = tap(onnx.load(depth)), onnx.load(head)
    for m, extra in ((a, []), (b, [helper.make_opsetid('com.microsoft', 1)])):
        m.ir_version = 8
        del m.opset_import[:]
        m.opset_import.extend([helper.make_opsetid('', 17), *extra])
    merged = compose.merge_models(a, compose.add_prefix(b, 'h_'), io_map=[(k, 'h_' + k) for k in ('t1', 't2', 't3', 'r1', 'px')])
    onnx.save(merged, str(out))
    print(out, pathlib.Path(out).stat().st_size, [o.name for o in merged.graph.output])


main(*sys.argv[1:])

"""Alleggerisce la rete dello scheletro (MoveNet Thunder, Apache 2.0): pesi a 16 bit, conti a 32. uso: build_pose.py <pose.onnx> [vendor/pose-model.wasm]"""
import pathlib
import sys

import numpy as np
import onnx
from onnx import helper, numpy_helper

ROOT = pathlib.Path(__file__).resolve().parent.parent


def main(src, out=ROOT / 'vendor/pose-model.wasm'):
    m = onnx.load(src)
    casts = []
    for t in m.graph.initializer:
        a = numpy_helper.to_array(t)
        if a.dtype != np.float32 or a.size < 64 or np.abs(a).max() > 6e4:
            continue
        name = t.name
        t.CopyFrom(numpy_helper.from_array(a.astype(np.float16), name + '_16'))
        casts.append(helper.make_node('Cast', [name + '_16'], [name], to=onnx.TensorProto.FLOAT))
    keep = [i for i in m.graph.input if i.name == 'input']  # i pesi non sono ingressi
    del m.graph.input[:]
    m.graph.input.extend(keep)
    nodes = casts + list(m.graph.node)
    del m.graph.node[:]
    m.graph.node.extend(nodes)
    onnx.checker.check_model(m)
    onnx.save(m, str(out))
    print(out, pathlib.Path(out).stat().st_size)


main(*sys.argv[1:])

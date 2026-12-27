import { run } from './calc-ops.js';
const bufs = (v, s = new Set()) => { if (ArrayBuffer.isView(v)) s.add(v.buffer); else if (v && typeof v === 'object') Object.values(v).forEach(q => bufs(q, s)); return s; };
onmessage = ({ data: { id, op, a } }) => { try { const out = run(op, a); postMessage({ id, out }, [...bufs(out)]); } catch (e) { postMessage({ id, error: String(e && e.message || e) }); } };

import test from 'node:test'; import assert from 'node:assert/strict'; import { gaps } from '../js/geometry.js';
const w = 200, h = 200, n = w * h, BRACCIO = [40, 70], BUSTO = [90, 160], PELLE = [70, 14, 18], MURO = [94, 0, 3];
/** Braccio e busto verticali con in mezzo uno spazio di 20 pixel; la rete e' sicura dello sfondo solo al centro (sicuro). Pelle data dappertutto fra 40 e 160. */
const scena = ({ sicuro = [76, 84], muro = MURO, ink = null, alto = 180 } = {}) => {
  const m = new Uint8Array(n), bg = new Float32Array(n), skin = new Float32Array(n), L = new Float32Array(n), A = new Float32Array(n), B = new Float32Array(n);
  for (let i = 0; i < n; i++) { const x = i % w, y = i / w | 0, body = x >= BRACCIO[0] && x < BRACCIO[1] || x >= BUSTO[0] && x < BUSTO[1], c = body ? PELLE : muro; m[i] = +(x >= 40 && x < 160 && y >= 20 && y < alto); [L[i], A[i], B[i]] = c; const s = x >= sicuro[0] && x < sicuro[1] || x < 40 || x >= 160; bg[i] = s ? .9 : body ? 0 : .3; skin[i] = s ? .05 : body ? .99 : .7; }
  return { m, ai: { bg, skin, ink }, lab: { L, A, B } };
}, conta = (m, a, b) => { let c = 0; for (let y = 40; y < 160; y++) for (let x = a; x < b; x++) c += m[y * w + x]; return c / (120 * (b - a)); };

test('lo spazio fra braccio e busto si riapre tutto, la pelle resta', () => { const { m, ai, lab } = scena(); gaps(m, ai, lab, w, h); assert.equal(conta(m, 70, 90), 0); assert.equal(conta(m, 40, 70), 1); assert.equal(conta(m, 90, 160), 1); });
test('se il muro ha il colore della pelle si apre solo dove la rete e\' sicura', () => { const { m, ai, lab } = scena({ muro: PELLE }); gaps(m, ai, lab, w, h); assert.equal(conta(m, 76, 84), 0); assert.equal(conta(m, 70, 76), 1); assert.equal(conta(m, 84, 90), 1); });
test('un tatuaggio non e\' uno spazio vuoto', () => { const { m, ai, lab } = scena({ ink: new Float32Array(n).fill(.9) }), prima = m.slice(); gaps(m, ai, lab, w, h); assert.deepEqual(m, prima); });
test('una striscia sottile non si allarga', () => { const { m, ai, lab } = scena({ sicuro: [78, 81] }); gaps(m, ai, lab, w, h); assert.equal(conta(m, 70, 78), 1); assert.equal(conta(m, 81, 90), 1); });
test('sul contorno esterno non cambia niente', () => { const { m, ai, lab } = scena({ sicuro: [0, 0] }); for (let i = 0; i < n; i++) if (i % w >= 156 && i % w < 160) ai.bg[i] = .9; const prima = m.slice(); gaps(m, ai, lab, w, h); assert.deepEqual(m, prima); });

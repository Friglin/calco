import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../js/geometry.js';

// una striscia di pelle; al centro la rete dice "vestito" ma il colore e' simile alla pelle
function scene(edge) {
  const w = 120, h = 120, n = w * h, px = new Uint8ClampedArray(n * 4), ai = { bg: new Float32Array(n), hair: new Float32Array(n), skin: new Float32Array(n), cloth: new Float32Array(n) };
  for (let i = 0; i < n; i++) {
    const x = i % w, skin = x >= 20 && x < 100, mid = x >= 45 && x < 75, k = mid && edge ? .86 : 1, c = skin ? [205 * k, 160 * k, 135 * k] : [40, 60, 90]; c.forEach((v, j) => { px[i * 4 + j] = v + (i * 7 % 5) - 2; }); px[i * 4 + 3] = 255;
    ai.bg[i] = skin ? 0 : 1; ai.cloth[i] = mid ? .9 : 0; ai.skin[i] = skin && !mid ? .97 : 0;
  }
  const lab = G.toLab(px, n), m = G.fuse(lab, G.evenChroma(lab, w, h), w, h, ai); let c = 0; for (let y = 20; y < 100; y++) for (let x = 50; x < 70; x++) c += m[y * w + x]; return c / 1600;
}
test('pelle scambiata per stoffa, senza bordo: torna pelle', () => assert.ok(scene(false) > .95));
test('vestito color pelle, con un bordo vero: resta fuori', () => assert.ok(scene(true) < .05));

// Disegni: pulizia dello sfondo dei file caricati e quattro esempi disegnati da codice.
export function canvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }

/** Toglie lo sfondo (carta bianca, scansione) tenendo le sfumature, e ritaglia sul disegno. */
export function clean(src, sw, sh, cut) {
  const k = Math.min(1, 2048 / Math.max(sw, sh)), w = Math.max(1, Math.round(sw * k)), h = Math.max(1, Math.round(sh * k)), c = canvas(w, h), x = c.getContext('2d', { willReadFrequently: true });
  x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, w, h); const im = x.getImageData(0, 0, w, h), d = im.data, n = w * h;
  let clear = 0; for (let i = 3; i < d.length; i += 4) if (d[i] < 200) clear++;
  if (clear < n * .01) {
    const bg = [0, 1, 2].map(ch => { const v = []; for (let i = 0; i < w; i += 2) v.push(d[i * 4 + ch], d[((h - 1) * w + i) * 4 + ch]); for (let i = 0; i < h; i += 2) v.push(d[i * w * 4 + ch], d[(i * w + w - 1) * 4 + ch]); return v.sort((a, b) => a - b)[v.length >> 1]; });
    for (let i = 0; i < d.length; i += 4) {
      let a = 0; for (let j = 0; j < 3; j++) { const q = d[i + j] - bg[j]; a = Math.max(a, q < 0 ? -q / Math.max(bg[j], 1) : bg[j] < 200 ? q / (255 - bg[j]) : 0); }
      if (a > 0) for (let j = 0; j < 3; j++) d[i + j] = (d[i + j] - (1 - a) * bg[j]) / a;
      d[i + 3] = 255 * Math.min(1, Math.max(0, (a - cut) / (.94 - cut)));
    }
  }
  let x0 = w, y0 = h, x1 = 0, y1 = 0; for (let y = 0; y < h; y++) for (let X = 0; X < w; X++) if (d[(y * w + X) * 4 + 3] > 24) { if (X < x0) x0 = X; if (X > x1) x1 = X; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 <= x0 || y1 <= y0) return null;
  x.putImageData(im, 0, 0); const p = 4, o = canvas(x1 - x0 + 1 + 2 * p, y1 - y0 + 1 + 2 * p); o.getContext('2d').drawImage(c, p - x0, p - y0); return o;
}

const T = Math.PI * 2;
const pen = (w, h) => { const c = canvas(w, h), g = c.getContext('2d'); g.strokeStyle = g.fillStyle = '#0c0c0f'; g.lineJoin = g.lineCap = 'round'; return [c, g]; };
function dots(g, x, y, r, n, seed, dens) { let s = seed; const R = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < n; i++) { const a = R() * T, q = Math.pow(R(), dens) * r; g.beginPath(); g.arc(x + q * Math.cos(a), y + q * Math.sin(a), 1.7, 0, T); g.fill(); } }

function mandala() {
  const [c, g] = pen(1200, 1200); g.translate(600, 600);
  const petal = (r0, r1, wd) => { g.beginPath(); g.moveTo(0, -r0); g.bezierCurveTo(wd, -r0 - (r1 - r0) * .35, wd * .8, -r0 - (r1 - r0) * .75, 0, -r1); g.bezierCurveTo(-wd * .8, -r0 - (r1 - r0) * .75, -wd, -r0 - (r1 - r0) * .35, 0, -r0); };
  const ring = (n, f, o = 0) => { for (let i = 0; i < n; i++) { g.save(); g.rotate((i + o) / n * T); f(i); g.restore(); } };
  const shade = (r0, r1, wd, n, s) => { g.save(); petal(r0, r1, wd); g.clip(); dots(g, 0, -r0, (r1 - r0) * .9, n, s, 1.1); g.restore(); };
  g.lineWidth = 7;
  ring(16, i => { petal(330, 575, 95); g.stroke(); shade(330, 575, 95, 420, 11 + i); g.lineWidth = 4; petal(350, 510, 50); g.stroke(); g.lineWidth = 7; g.beginPath(); g.arc(0, -590, 6, 0, T); g.fill(); });
  g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(0, 0, 352, 0, T); g.fill(); g.globalCompositeOperation = 'source-over';
  g.beginPath(); g.arc(0, 0, 352, 0, T); g.stroke(); g.lineWidth = 4; g.beginPath(); g.arc(0, 0, 334, 0, T); g.stroke();
  ring(48, () => { g.beginPath(); g.arc(0, -318, 6, 0, T); g.fill(); });
  g.lineWidth = 7; ring(12, i => { petal(150, 300, 62); g.stroke(); shade(150, 300, 62, 260, 51 + i); }); ring(12, () => { petal(200, 262, 20); g.fill(); });
  g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(0, 0, 165, 0, T); g.fill(); g.globalCompositeOperation = 'source-over';
  g.beginPath(); g.arc(0, 0, 165, 0, T); g.stroke(); ring(8, i => { petal(30, 150, 46); g.stroke(); shade(30, 150, 46, 150, 91 + i); }); g.beginPath(); g.arc(0, 0, 26, 0, T); g.fill(); return c;
}
function rose() {
  const [c, g] = pen(1000, 1300); let s = 5; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const leaf = (x, y, a, l) => { g.save(); g.translate(x, y); g.rotate(a); const p = () => { g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(l * .25, -l * .42, l * .75, -l * .3, l, 0); g.bezierCurveTo(l * .7, l * .3, l * .25, l * .36, 0, 0); }; const q = g.createLinearGradient(0, 0, l, 0); q.addColorStop(0, '#16331f'); q.addColorStop(1, '#5f8a4a'); p(); g.fillStyle = q; g.fill(); g.lineWidth = 9; g.stroke(); g.lineWidth = 5; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l * .5, -l * .05, l * .93, 0); g.stroke(); for (let i = 1; i < 5; i++) { g.beginPath(); g.moveTo(l * i * .18, 0); g.lineTo(l * (i * .18 + .13), -l * .15); g.moveTo(l * i * .18, 0); g.lineTo(l * (i * .18 + .13), l * .13); g.stroke(); } g.restore(); };
  g.lineWidth = 24; g.beginPath(); g.moveTo(500, 640); g.quadraticCurveTo(560, 960, 480, 1270); g.stroke(); g.strokeStyle = '#3f6b39'; g.lineWidth = 9; g.stroke(); g.strokeStyle = '#0c0c0f';
  leaf(520, 930, .35, 330); leaf(515, 1010, 2.75, 320); leaf(330, 640, 2.5, 270); leaf(690, 620, .45, 270);
  for (const [n, r, o] of [[6, 390, .2], [6, 315, .75], [5, 240, .1], [5, 172, .7], [4, 108, .3]]) for (let i = 0; i < n; i++) {
    const a = (i + o) / n * T, w = T / n * .82 + R() * .1, q = r * (.94 + R() * .1); g.save(); g.translate(500, 440); g.rotate(a); g.beginPath(); g.moveTo(0, 0);
    g.bezierCurveTo(q * .45, -q * w * .55, q * .85, -q * w * .62, q, -q * w * .2); g.quadraticCurveTo(q * 1.06, 0, q * .98, q * w * .22); g.bezierCurveTo(q * .82, q * w * .62, q * .4, q * w * .5, 0, 0);
    const k = g.createRadialGradient(0, 0, q * .3, 0, 0, q * 1.02); k.addColorStop(0, '#2a0509'); k.addColorStop(.55, '#98141f'); k.addColorStop(1, '#d8404a'); g.fillStyle = k; g.fill(); g.lineWidth = 9; g.stroke();
    g.lineWidth = 4; g.beginPath(); g.moveTo(q * .86, -q * w * .3); g.quadraticCurveTo(q * .93, 0, q * .85, q * w * .3); g.stroke(); g.restore();
  }
  g.beginPath(); g.arc(500, 440, 44, 0, T); g.fillStyle = '#5d0b14'; g.fill(); g.lineWidth = 8; g.stroke(); g.beginPath(); for (let a = 0; a < 9; a += .2) g.lineTo(500 + a * 4 * Math.cos(a), 440 + a * 4 * Math.sin(a)); g.lineWidth = 6; g.stroke(); return c;
}
function dagger() {
  const [c, g] = pen(620, 1500); const X = 310; g.lineWidth = 9;
  g.beginPath(); g.moveTo(X, 1470); g.lineTo(X - 78, 1290); g.lineTo(X - 66, 520); g.lineTo(X + 66, 520); g.lineTo(X + 78, 1290); g.closePath(); g.stroke(); g.save(); g.clip();
  for (let i = 0; i < 6; i++) dots(g, X + 80, 560 + i * 160, 120, 520, 13 + i, .8); g.restore(); g.lineWidth = 6; g.beginPath(); g.moveTo(X, 540); g.lineTo(X, 1440); g.stroke();
  g.lineWidth = 9; g.beginPath(); g.moveTo(X - 230, 440); g.quadraticCurveTo(X, 500, X + 230, 440); g.quadraticCurveTo(X + 262, 490, X + 215, 520); g.quadraticCurveTo(X, 560, X - 215, 520); g.quadraticCurveTo(X - 262, 490, X - 230, 440); g.fill();
  g.beginPath(); g.rect(X - 40, 190, 80, 270); g.stroke(); for (let y = 215; y < 455; y += 30) { g.lineWidth = 12; g.beginPath(); g.moveTo(X - 40, y + 18); g.lineTo(X + 40, y - 12); g.stroke(); }
  g.lineWidth = 9; g.beginPath(); g.arc(X, 120, 74, 0, T); g.stroke(); g.beginPath(); g.arc(X, 120, 74, 0, T); g.arc(X + 34, 104, 62, 0, T, true); g.fill();
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { g.save(); g.translate(X + s * 118, 640 + i * 165); g.rotate(s * .5); g.beginPath(); g.moveTo(0, 62); g.quadraticCurveTo(44, 0, 0, -62); g.quadraticCurveTo(-44, 0, 0, 62); i % 2 ? g.fill() : g.stroke(); g.restore(); } return c;
}
function band() {
  const [c, g] = pen(2000, 520); g.fillRect(0, 20, 2000, 46); g.fillRect(0, 454, 2000, 46); g.fillRect(0, 84, 2000, 9); g.fillRect(0, 427, 2000, 9);
  for (let i = 0; i < 10; i++) { const x = 100 + i * 200; for (const [r, f] of [[158, 0], [118, 1], [66, 2]]) { g.beginPath(); g.moveTo(x, 260 - r); g.lineTo(x + r * .62, 260); g.lineTo(x, 260 + r); g.lineTo(x - r * .62, 260); g.closePath(); g.lineWidth = 9; if (f === 1) g.fill(); else if (f === 2) { g.globalCompositeOperation = 'destination-out'; g.fill(); g.globalCompositeOperation = 'source-over'; } else g.stroke(); } g.beginPath(); g.arc(x, 260, 15, 0, T); g.fill(); for (const y of [135, 385]) { g.beginPath(); g.moveTo(x + 100, y > 260 ? 418 : 102); g.lineTo(x + 58, y > 260 ? 418 : 102); g.lineTo(x + 100, y > 260 ? 330 : 190); g.lineTo(x + 142, y > 260 ? 418 : 102); g.fill(); } } return c;
}
export const SAMPLES = [['Rosa', rose, 9], ['Mandala', mandala, 9], ['Pugnale', dagger, 6], ['Fascia', band, 24]];

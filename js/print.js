// Stencil su carta a grandezza reale, su fogli A4.
import { canvas } from './designs.js';
const W = 210, H = 297, M = 10, FOOT = 26, LAP = 10; // in mm: foglio, margine, spazio in basso per la riga di controllo, sovrapposizione fra i fogli
const count = (len, room) => len <= room ? 1 : Math.ceil((len - LAP) / (room - LAP));
/** Come si dispone un disegno di w x h mm: quante colonne e righe, e se conviene girarlo di 90 gradi. */
export function layout(w, h) {
  const a = [W - 2 * M, H - M - FOOT], f = (w, h) => ({ cols: count(w, a[0]), rows: count(h, a[1]) }), p = f(w, h), q = f(h, w), turn = q.cols * q.rows < p.cols * p.rows, o = turn ? q : p; return { ...o, turn, n: o.cols * o.rows, room: a };
}
/** Quanto ingrandire se la riga di 5 cm esce dalla stampante lunga `cm`; fuori da un errore credibile (15%) non si corregge. */
export const printerFix = cm => cm > 4.25 && cm < 5.75 ? 5 / cm : 1;
/** Pixel per millimetro: 10 (254 dpi) finche' i fogli sono pochi, poi meno, per stare sotto i 100 MB circa anche su un telefono. */
export const density = n => Math.max(5, Math.min(10, Math.sqrt(25e6 / (n * W * H))));
/** Pagine pronte per il PDF. art: disegno (canvas); w, h in mm veri sulla pelle; fix: correzione della stampante, 1 = precisa (vedi printerFix). */
export function sheets(art, w, h, { mirror = false, name = '', fix = 1 } = {}) {
  const real = [w, h]; w *= fix; h *= fix;
  const L = layout(w, h), K = density(L.n), [rw, rh] = L.room, [dw, dh] = L.turn ? [h, w] : [w, h], tot = [L.cols * (rw - LAP) + LAP, L.rows * (rh - LAP) + LAP], ox = (tot[0] - dw) / 2, oy = (tot[1] - dh) / 2, out = [];
  for (let r = 0; r < L.rows; r++) for (let c = 0; c < L.cols; c++) {
    const p = canvas(Math.round(W * K), Math.round(H * K)), x = p.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, p.width, p.height); x.scale(p.width / W, p.height / H); const X = M - c * (rw - LAP), Y = M - r * (rh - LAP);
    x.save(); x.beginPath(); x.rect(M, M, rw, rh); x.clip(); x.translate(X + ox + dw / 2, Y + oy + dh / 2); if (L.turn) x.rotate(Math.PI / 2); if (mirror) x.scale(-1, 1); x.imageSmoothingQuality = 'high'; x.drawImage(art, -w / 2, -h / 2, w, h); x.restore();
    x.strokeStyle = x.fillStyle = '#8a8f9d'; x.lineWidth = .15;
    // crocini dove i fogli si sovrappongono: vanno fatti combaciare
    const cross = (a, b) => { x.beginPath(); x.moveTo(a - 3, b); x.lineTo(a + 3, b); x.moveTo(a, b - 3); x.lineTo(a, b + 3); x.stroke(); }; if (L.n > 1) for (const a of [M + LAP / 2, M + rw - LAP / 2]) for (const b of [M + LAP / 2, M + rh - LAP / 2]) cross(a, b);
    const y = H - 14; x.strokeStyle = '#181a24'; x.lineWidth = .3; x.beginPath(); x.moveTo(M, y); x.lineTo(M + 50 * fix, y); for (let i = 0; i <= 5; i++) { x.moveTo(M + i * 10 * fix, y - (i % 5 ? 1.5 : 3)); x.lineTo(M + i * 10 * fix, y); } x.stroke();
    x.fillStyle = '#181a24'; x.font = '3.1px Inter, Arial, sans-serif'; x.fillText('Questa riga deve misurare 5 cm. Stampa al 100%, senza "adatta alla pagina".', M, y + 5); x.textAlign = 'right'; const cm = v => (v / 10).toLocaleString('it-IT', { maximumFractionDigits: 1 }); x.fillText(`${name ? name + ', ' : ''}${cm(real[0])} × ${cm(real[1])} cm${mirror ? ', a specchio' : ''}`, W - M, y - 1); if (L.n > 1) x.fillText(`Foglio ${out.length + 1} di ${L.n}: riga ${r + 1}, colonna ${c + 1}`, W - M, y + 5); out.push(p);
  }
  return out;
}

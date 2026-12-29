// Esporta un disegno: formato, scala, sfondo, e la misura vera scritta nel file, cosi' gli altri programmi lo stampano grande giusto.
export const KINDS = [['png', 'PNG'], ['jpeg', 'JPG'], ['webp', 'WebP']];
/** Quello che esce davvero: pixel e centimetri. o: { kind, scale (%), pad (pixel del foglio), white }; il lato piu' lungo resta entro 12000 pixel. */
export function plan(w, h, px, { kind = 'png', scale = 100, pad = 0, white = false } = {}) {
  const W = w + 2 * pad, H = h + 2 * pad, k = Math.max(1 / Math.min(W, H), Math.min(scale / 100, 12000 / Math.max(W, H), Math.sqrt(36e6 / (W * H)))); return { w: Math.round(W * k), h: Math.round(H * k), k, cut: k < scale / 100 - 1e-6, cm: px ? [W / px, H / px] : null, ppm: px ? px * k * 100 : 0, white: white || kind === 'jpeg' };
}
/** "840 KB", "1,2 MB". */
export const weigh = n => n < 1000 ? `${n} byte` : n < 999500 ? `${Math.round(n / 1000).toLocaleString('it-IT')} KB` : `${(n / 1e6).toLocaleString('it-IT', { maximumFractionDigits: 1 })} MB`;
const TAB = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ n >>> 1 : n >>> 1; return n; }), crc = a => { let c = -1; for (const b of a) c = TAB[(c ^ b) & 255] ^ c >>> 8; return ~c >>> 0; };
/** Scrive nei byte di un PNG o di un JPG quanti pixel ci sono in un metro. Se il file non e' come previsto lo lascia stare. */
export function sized(a, ppm) {
  ppm = Math.round(ppm); if (!(ppm > 0)) return a;
  if (a[0] === 0x89 && a[1] === 0x50 && String.fromCharCode(...a.subarray(12, 16)) === 'IHDR') { const v = new DataView(a.buffer, a.byteOffset, a.length); for (let i = 8; i + 8 < a.length;) { const n = v.getUint32(i), t = String.fromCharCode(...a.subarray(i + 4, i + 8)); if (t === 'pHYs') return a; if (t === 'IDAT') break; i += n + 12; } /* la misura va subito dopo l'intestazione */ const at = 8 + 12 + v.getUint32(8), c = new Uint8Array(21), d = new DataView(c.buffer); d.setUint32(0, 9); c.set([112, 72, 89, 115], 4); d.setUint32(8, ppm); d.setUint32(12, ppm); c[16] = 1; d.setUint32(17, crc(c.subarray(4, 17))); const o = new Uint8Array(a.length + 21); o.set(a.subarray(0, at)); o.set(c, at); o.set(a.subarray(at), at + 21); return o; }
  if (a[0] === 0xff && a[1] === 0xd8 && a[2] === 0xff && a[3] === 0xe0 && String.fromCharCode(...a.subarray(6, 10)) === 'JFIF') { const o = Uint8Array.from(a), n = Math.min(65535, Math.round(ppm / 100)); o[13] = 2; o[14] = o[16] = n >> 8; o[15] = o[17] = n & 255; return o; }
  return a;
}

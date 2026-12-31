// Pennello della pelle, senza interfaccia. cov dice quanto ogni punto della maschera e' coperto (0..255): il bordo sfuma su poco piu' di due punti, cosi' il contorno passa anche a meta' di un punto e resta tondo da vicino.

/** Copertura di partenza da una maschera 0/1: la stessa sfumatura di un punto con cui il contorno si vede sullo schermo. */
export function cover(m, w, h) {
  const o = new Uint8Array(w * h); for (let y = 0; y < h; y++) { const up = Math.max(0, y - 1) * w, at = y * w, dn = Math.min(h - 1, y + 1) * w; for (let x = 0; x < w; x++) { const l = x ? x - 1 : 0, q = x < w - 1 ? x + 1 : x; o[at + x] = Math.round((m[up + l] + m[up + x] + m[up + q] + m[at + l] + m[at + x] + m[at + q] + m[dn + l] + m[dn + x] + m[dn + q]) * 255 / 9); } } return o;
}

/**
 * Un tratto tondo da a a b, tutto insieme e senza scalini: mette (on = 1) o toglie (0) la pelle. a, b e r in punti della maschera. like(i): se c'e', dice quali punti prendere.
 * Cambia cov e mask solo dove passa. Ritorna il riquadro toccato [x0, y0, x1, y1], o null.
 */
export function capsule(cov, mask, w, h, a, b, r, on, like = null) {
  const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0]) - r - 2)), y0 = Math.max(0, Math.floor(Math.min(a[1], b[1]) - r - 2)), x1 = Math.min(w, Math.ceil(Math.max(a[0], b[0]) + r + 2)), y1 = Math.min(h, Math.ceil(Math.max(a[1], b[1]) + r + 2)); if (x1 <= x0 || y1 <= y0) return null;
  const X = b[0] - a[0], Y = b[1] - a[1], len = X * X + Y * Y; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const p = x + .5 - a[0], q = y + .5 - a[1], t = len ? Math.min(1, Math.max(0, (p * X + q * Y) / len)) : 0, c = Math.min(1, .5 + (r - Math.hypot(p - t * X, q - t * Y)) / 2.4); if (c <= 0) continue; const i = y * w + x; if (like && !like(i)) continue;
    const v = Math.round(c * 255); if (on ? v > cov[i] : 255 - v < cov[i]) { cov[i] = on ? v : 255 - v; mask[i] = cov[i] > 127 ? 1 : 0; } }
  return [x0, y0, x1, y1];
}

/** Dalla posizione della mano a una curva: passa a meta' fra un punto e il successivo, cosi' anche un gesto veloce non fa spigoli. line(a, b) disegna ogni pezzetto. */
export class Trail {
  constructor(p, line) { this.line = line; this.a = this.p = this.q = p; line(p, p); }
  /** size: ogni quanto spezzare la curva, in pixel dello schermo. */
  to(q, size = 4) { const { p, a } = this, m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], n = Math.min(32, Math.max(1, Math.ceil(Math.hypot(m[0] - a[0], m[1] - a[1]) / size))); this.q = q; if (Math.hypot(q[0] - p[0], q[1] - p[1]) < .75) return; let was = a;
    for (let k = 1; k <= n; k++) { const t = k / n, u = 1 - t, now = [u * u * a[0] + 2 * u * t * p[0] + t * t * m[0], u * u * a[1] + 2 * u * t * p[1] + t * t * m[1]]; this.line(was, now); was = now; } this.a = m; this.p = q; }
  /** Ultimo pezzetto, fino a dove la mano si e' alzata. */
  end() { if (this.a !== this.q) this.line(this.a, this.q); this.a = this.p = this.q; }
}

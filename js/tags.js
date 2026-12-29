// Dove scrivere i nomi delle zone sulla foto: vicino al loro punto, senza coprirsi e senza uscire dalla finestra.
const GAP = 3;
/** tags: [{ x, y, w, h, share }] in pixel, punto della zona e misura del nome. box: { l, t, r, b }, lo spazio libero.
 *  Risponde nello stesso ordine con [x, y] del centro del nome, o null se la zona e' fuori dalla finestra. Prima le zone grandi: tengono il loro posto, si spostano le piccole. */
export function placeTags(tags, box) {
  const out = tags.map(() => null), put = [], order = tags.map((_, i) => i).sort((a, b) => (tags[b].share || 0) - (tags[a].share || 0) || a - b);
  for (const i of order) {
    const { x, y, w, h } = tags[i]; if (x < box.l || x > box.r || y < box.t || y > box.b) continue;
    const X = v => Math.max(box.l + w / 2, Math.min(box.r - w / 2, v)), Y = v => Math.max(box.t + h / 2, Math.min(box.b - h / 2, v)), x0 = X(x), y0 = Y(y);
    // i posti buoni sono quello naturale e quelli a filo dei nomi gia' messi: fra tutti vince il piu' vicino che non copre niente
    const xs = [x0], ys = [y0]; for (const q of put) { const dx = (q.w + w) / 2 + GAP, dy = (q.h + h) / 2 + GAP; xs.push(q.x - dx, q.x + dx); ys.push(q.y - dy, q.y + dy); }
    let best = null; for (const cx of xs) for (const cy of ys) { if (X(cx) !== cx || Y(cy) !== cy) continue; const d = Math.hypot(cx - x, cy - y); if (best && d >= best.d) continue; if (put.some(q => Math.abs(q.x - cx) < (q.w + w) / 2 + GAP - .01 && Math.abs(q.y - cy) < (q.h + h) / 2 + GAP - .01)) continue; best = { d, x: cx, y: cy }; }
    const p = best || { x: x0, y: y0 }; put.push({ x: p.x, y: p.y, w, h }); out[i] = [p.x, p.y];
  }
  return out;
}

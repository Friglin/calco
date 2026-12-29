// Report del cover-up: due pagine A4 disegnate su canvas, poi un PDF con le pagine come immagini. Nessuna libreria.
const W = 1240, H = 1754, M = 84, INK = '#181a24', SOFT = '#626878', LINE = '#dfe1ea', V = '#6d3df0', font = (s, w = 400) => `${w} ${s}px Inter, "Helvetica Neue", Arial, sans-serif`;
const n1 = v => v.toLocaleString('it-IT', { maximumFractionDigits: v < 10 ? 1 : 0 }), pc = v => Math.round(v * 100) + '%';
function page(d, i, of) {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.textBaseline = 'alphabetic';
  text(x, d.studio || 'Calco', M, 92, 26, 600); text(x, d.date, W - M, 92, 20, 400, SOFT, 'right'); text(x, `Pagina ${i} di ${of}`, W - M, H - 56, 18, 400, SOFT, 'right'); return [c, x];
}
function text(x, t, X, Y, s, w = 400, col = INK, al = 'left', max) { x.font = font(s, w); x.fillStyle = col; x.textAlign = al; if (max) while (t.length > 3 && x.measureText(t).width > max) t = t.slice(0, -2).trimEnd() + '…'; x.fillText(t, X, Y); x.textAlign = 'left'; }
function para(x, t, X, Y, s, w, max, col = INK, lh = 1.45) { x.font = font(s, w); let line = ''; for (const q of t.split(' ')) { if (line && x.measureText(line + ' ' + q).width > max) { text(x, line, X, Y, s, w, col); line = q; Y += s * lh; } else line = line ? line + ' ' + q : q; } text(x, line, X, Y, s, w, col); return Y + s * lh; }
function box(x, X, Y, w, h, r, col) { x.fillStyle = col; x.beginPath(); x.roundRect(X, Y, w, h, r); x.fill(); }
function photo(x, im, X, Y, w, h, cap) { const k = Math.min(w / im.width, h / im.height), a = im.width * k, b = im.height * k, px = X + (w - a) / 2; x.save(); x.beginPath(); x.roundRect(px, Y, a, b, 14); x.clip(); x.imageSmoothingQuality = 'high'; x.drawImage(im, px, Y, a, b); x.restore(); if (cap) text(x, cap, px, Y + b + 30, 19, 500, SOFT); return [px, Y, a, b]; }
function kpis(x, list, Y) { const g = 18, w = (W - 2 * M - g * (list.length - 1)) / list.length; list.forEach(([a, b], i) => { const X = M + i * (w + g); box(x, X, Y, w, 112, 16, '#f3f1fd'); text(x, a, X + 22, Y + 40, 19, 400, SOFT, 'left', w - 40); text(x, b, X + 22, Y + 84, 33, 600, INK, 'left', w - 40); }); return Y + 112; }
function bars(x, list, X, Y, w) { for (const [n, v, t, col] of list) { text(x, n, X, Y + 17, 20); box(x, X + 150, Y, w - 290, 22, 11, '#eceef4'); if (v > .004) box(x, X + 150, Y, Math.max(22, (w - 290) * v), 22, 11, col); text(x, t, X + w, Y + 17, 20, 500, INK, 'right'); Y += 42; } return Y; }

/** d: { studio, client, project, date, photo, map, result, gaps (canvas), m (measure), zones: [nomi], levels, colors, tattoos, design|null, tips, notes } */
export function pages(d) {
  const of = d.design ? 2 : 1, [a, x] = page(d, 1, of); let Y = 178;
  text(x, 'Analisi per cover-up', M, Y, 52, 600); Y += 42; text(x, [d.client, d.project, d.zones.join(', ')].filter(Boolean).join('  ·  '), M, Y, 23, 400, SOFT, 'left', W - 2 * M); Y += 40;
  const w2 = (W - 2 * M - 24) / 2; { const [, , , h1] = photo(x, d.photo, M, Y, w2, 560, 'Com\'è adesso'); const [, , , h2] = photo(x, d.map, M + w2 + 24, Y, w2, 560, 'Mappa dell\'inchiostro'); Y += Math.max(h1, h2) + 62; }
  Y = kpis(x, [['Area inchiostrata', n1(d.m.ink) + ' cm²'], ['Carico medio', pc(d.m.load)], ['Difficoltà', d.hard], ['Disegno, almeno', d.need]], Y) + 52;
  text(x, 'Quanto è carico', M, Y, 25, 600); text(x, 'Colori presenti', M + w2 + 24, Y, 25, 600); const y0 = Y + 26, ya = bars(x, d.levels, M, y0, w2), yb = bars(x, d.colors, M + w2 + 24, y0, w2); Y = Math.max(ya, yb) + 34;
  const rows = d.tattoos.slice(0, Math.max(1, Math.floor((H - 190 - Y) / 46) - 1)); text(x, 'Tatuaggi trovati', M, Y, 25, 600); Y += 16; const col = [M, M + 60, M + 480, M + 700, M + 860]; for (const [i, t] of rows.entries()) { x.fillStyle = LINE; x.fillRect(M, Y, W - 2 * M, 1); Y += 32; text(x, String(i + 1), col[0], Y, 20, 600, V); text(x, t.zone, col[1], Y, 20, 500, INK, 'left', 400); text(x, t.size, col[2], Y, 20); text(x, t.area, col[3], Y, 20); text(x, t.load, W - M, Y, 20, 400, INK, 'right', 330); Y += 14; }
  para(x, d.scaleNote, M, H - 108, 17, 400, W - 2 * M - 180, SOFT);
  if (!d.design) return [a];
  const [b, z] = page(d, 2, of); Y = 178; text(z, 'Proposta di copertura', M, Y, 52, 600); Y += 60; { const [, , , h1] = photo(z, d.result, M, Y, w2, 600, d.design.laser ? `Simulazione, dopo uno schiarimento del ${pc(d.design.laser)}` : 'Simulazione sulla pelle'); const [, , , h2] = photo(z, d.gaps, M + w2 + 24, Y, w2, 600, 'Dove il vecchio si vedrebbe ancora'); Y += Math.max(h1, h2) + 62; }
  box(z, M, Y, W - 2 * M, 146, 18, '#f3f1fd'); text(z, pc(1 - d.design.left), M + 30, Y + 92, 68, 600, V); text(z, d.design.verdict, M + 236, Y + 58, 28, 600); para(z, 'Quota del vecchio tatuaggio che non si nota più sotto il nuovo disegno.', M + 236, Y + 94, 20, 400, W - 2 * M - 270, SOFT); Y += 196;
  Y = kpis(z, [['Nuovo disegno', d.design.size], ['Rispetto al vecchio', d.design.times], ['Schiarire prima', d.design.need]], Y) + 54;
  text(z, 'Cosa consiglia l\'analisi', M, Y, 25, 600); Y += 42; for (const t of d.tips) { if (Y > H - 230) break; box(z, M, Y - 14, 11, 11, 6, V); Y = para(z, t, M + 30, Y, 21, 400, W - 2 * M - 30) + 12; }
  para(z, 'Simulazione calcolata da una sola foto: luce, gonfiore e cicatrici possono cambiare il risultato. La decisione finale resta al tatuatore, con la pelle davanti.', M, H - 108, 17, 400, W - 2 * M - 180, SOFT); return [a, b];
}
/** Pagine -> Blob PDF (immagini JPEG). mm: misura del foglio. Una pagina ripetuta nella lista occupa posto una volta sola. */
export async function pdf(list, title = 'Report', mm = [210, 297]) {
  const enc = new TextEncoder(), out = [], at = []; let n = 0; const put = b => { b = typeof b === 'string' ? enc.encode(b) : b; out.push(b); n += b.length; }, obj = (i, s) => { at[i] = n; put(`${i} 0 obj\n${s}\nendobj\n`); }, hex = '<FEFF' + [...title].map(c => c.codePointAt(0) > 0xffff ? '' : c.charCodeAt(0).toString(16).padStart(4, '0')).join('') + '>';
  const [W, H] = mm.map(v => (v * 72 / 25.4).toFixed(2)), one = [...new Set(list)], img = c => 4 + one.indexOf(c) * 2, page = i => 4 + one.length * 2 + i;
  put('%PDF-1.4\n'); put(Uint8Array.of(37, 200, 201, 202, 203, 10)); obj(1, '<</Type/Catalog/Pages 2 0 R/ViewerPreferences<</PrintScaling/None>>>>'); obj(2, `<</Type/Pages/Count ${list.length}/Kids[${list.map((_, i) => `${page(i)} 0 R`).join(' ')}]>>`); obj(3, `<</Title${hex}>>`);
  for (const c of one) { const j = new Uint8Array(await (await new Promise(r => c.toBlob(r, 'image/jpeg', .92))).arrayBuffer()), k = img(c), s = `q ${W} 0 0 ${H} 0 0 cm /I Do Q`; obj(k + 1, `<</Length ${s.length}>>\nstream\n${s}\nendstream`);
    at[k] = n; put(`${k} 0 obj\n<</Type/XObject/Subtype/Image/Width ${c.width}/Height ${c.height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${j.length}>>\nstream\n`); put(j); put('\nendstream\nendobj\n'); }
  for (const [i, c] of list.entries()) obj(page(i), `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${W} ${H}]/Resources<</XObject<</I ${img(c)} 0 R>>>>/Contents ${img(c) + 1} 0 R>>`);
  const x = n; put(`xref\n0 ${at.length}\n0000000000 65535 f \n` + at.slice(1).map(v => String(v).padStart(10, '0') + ' 00000 n \n').join('') + `trailer\n<</Size ${at.length}/Root 1 0 R/Info 3 0 R>>\nstartxref\n${x}\n%%EOF`); return new Blob(out, { type: 'application/pdf' });
}

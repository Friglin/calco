// Annulla e ripeti: una fila di passi, senza sapere cosa contengono. La usano la schermata Prova (tutto il lavoro) e ogni strumento di correzione mentre e' aperto.
/** take(what): com'e' adesso, per la parte indicata da what. give(e): rimette un passo. idle(e): rimetterlo non cambierebbe niente, quindi non e' un passo (un tocco senza spostare, per esempio). */
export class Steps {
  constructor({ take, give, idle = () => false, max = 80, now = () => performance.now() }) { Object.assign(this, { take, give, idle, max, now, past: [], next: [] }); }
  /** Da chiamare prima di cambiare qualcosa. t: nome per chi legge; tag: passi uguali uno dopo l'altro, come tenere premuta una freccia, contano per uno. */
  mark(t = '', what = {}, tag = '') {
    const a = this.past.at(-1), n = this.now(); if (tag && a?.tag === tag && n - a.at < 700 && !this.next.length) { a.at = n; return a; } return this.add({ ...this.take(what), t, what, tag, at: n });
  }
  /** Aggiunge un passo fotografato prima, con take. */
  add(e) { this.trim(); const a = this.past.at(-1); if (a) a.lost = null; e.lost = this.next; this.next = []; this.past.push(e); if (this.past.length > this.max) this.past.shift(); return e; }
  /** Via i passi che non hanno cambiato niente, e con loro torna quello che si poteva ripetere. */
  trim() { for (let a; (a = this.past.at(-1)) && this.idle(a);) { this.past.pop(); if (!this.next.length && a.lost) this.next = a.lost; } while (this.next.length && this.idle(this.next.at(-1))) this.next.pop(); }
  /** Il passo che toccherebbe adesso, o undefined. */
  top(redo) { this.trim(); return (redo ? this.next : this.past).at(-1); }
  /** Come top, ma senza toccare niente: serve per accendere e spegnere i pulsanti. */
  can(redo) {
    let i = this.past.length; while (i && this.idle(this.past[i - 1])) i--; if (!redo) return this.past[i - 1]; let L = this.next; for (let k = this.past.length; k > i && !L.length; k--) L = this.past[k - 1].lost || L; return L.findLast(e => !this.idle(e));
  }
  step(redo) { const e = this.top(redo); if (!e) return; const [a, b] = redo ? [this.next, this.past] : [this.past, this.next]; a.pop(); e.lost = null; b.push({ ...this.take(e.what), t: e.t, what: e.what, tag: '', at: 0 }); this.give(e); return e; }
  /** Toglie l'ultimo passo come se non fosse mai cominciato: non si puo' ripetere. */
  drop() { const e = this.past.pop(); if (!e) return; this.give(e); this.next = e.lost || []; }
  clear() { this.past = []; this.next = []; }
}

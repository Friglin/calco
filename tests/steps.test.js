import test from 'node:test';
import assert from 'node:assert/strict';
import { Steps } from '../js/steps.js';
const make = (o = {}) => { const s = { v: 0, w: 0, t: 0 }; s.h = new Steps({ take: q => ({ v: s.v, ...(q.w ? { w: s.w } : {}) }), give: e => { s.v = e.v; if ('w' in e) s.w = e.w; }, idle: e => e.v === s.v && (!('w' in e) || e.w === s.w), now: () => s.t, ...o }); s.set = (v, t = 'v', tag) => { s.h.mark(t, {}, tag); s.v = v; }; return s; };

test('annulla e ripeti tornano esattamente ai valori di prima', () => {
  const s = make(); s.set(1); s.set(2); s.set(3); assert.equal(s.h.step().t, 'v'); assert.equal(s.v, 2); s.h.step(); s.h.step(); assert.equal(s.v, 0); assert.equal(s.h.step(), undefined); assert.equal(s.h.can(false), undefined);
  s.h.step(true); s.h.step(true); s.h.step(true); assert.equal(s.v, 3); assert.equal(s.h.step(true), undefined);
});
test('un passo nuovo cancella quelli da ripetere', () => { const s = make(); s.set(1); s.set(2); s.h.step(); s.set(9); assert.equal(s.h.can(true), undefined); s.h.step(); assert.equal(s.v, 1); });
test('un tocco che non cambia niente non conta e non fa perdere quello da ripetere', () => {
  const s = make(); s.set(1); s.set(2); s.h.step(); s.h.mark('tocco'); assert.ok(s.h.can(true)); assert.equal(s.h.can(false).t, 'v'); s.h.step(true); assert.equal(s.v, 2); s.h.mark('tocco'); s.h.mark('tocco'); s.h.step(); assert.equal(s.v, 1);
});
test('la stessa azione ripetuta in fretta vale un passo solo', () => { const s = make(); s.set(1, 'sposta', 'f'); s.t = 300; s.set(2, 'sposta', 'f'); s.t = 900; s.set(3, 'sposta', 'f'); s.t = 2000; s.set(4, 'sposta', 'f'); s.h.step(); assert.equal(s.v, 3); s.h.step(); assert.equal(s.v, 0); });
test('un passo rimette solo la sua parte: quello che cambia da solo nel frattempo resta', () => { const s = make(); s.set(1); s.w = 7; s.h.step(); assert.equal(s.w, 7); s.h.mark('w', { w: 1 }); s.w = 8; s.h.step(); assert.equal(s.w, 7); s.h.step(true); assert.equal(s.w, 8); });
test('un gesto interrotto sparisce senza lasciare niente da ripetere', () => { const s = make(); s.set(1); s.set(2); s.h.step(); s.h.mark('pennello'); s.v = 50; s.h.drop(); assert.equal(s.v, 1); s.h.step(true); assert.equal(s.v, 2); });
test('un passo fotografato prima si aggiunge dopo', () => { const s = make(), e = { ...s.h.take({}), t: 'correzione', what: {} }; s.v = 5; s.h.add(e); assert.equal(s.h.step().t, 'correzione'); assert.equal(s.v, 0); s.h.step(true); assert.equal(s.v, 5); });
test('si ricorda un numero limitato di passi', () => { const s = make({ max: 3 }); for (let i = 1; i < 9; i++) s.set(i); while (s.h.step()); assert.equal(s.v, 5); });

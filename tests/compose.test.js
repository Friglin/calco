import test from 'node:test';
import assert from 'node:assert/strict';
import { composeKey } from '../js/render.js';

const R = { rev: 3, maskT: {}, keepT: null }, photo = {}, g = { perCm: 12, skin: [.7, .6, .5] }, look = { age: 0, fresh: 1, spread: 0 }, L = () => ({ uvT: U, tex: T, grid: [100, 80], rot: 0, w: 10, h: 8, opacity: .94 }), U = {}, T = {};
const k = (l = {}, o = {}, q = {}) => composeKey({ ...R, ...o }, photo, [{ ...L(), ...l }], { ...g, ...q }, look);
test('spostare solo la vista non cambia la foto tatuata', () => assert.equal(k(), k()));
test('ogni cosa che si vede la cambia', () => { const a = k(); for (const [n, b] of Object.entries({ rot: k({ rot: .1 }), larghezza: k({ w: 11 }), specchio: k({ flip: true }), sbiadito: k({ fade: .5 }), luci: k({ lit: .2 }), ombre: k({ dim: .2 }), opacita: k({ opacity: .5 }), disegno: k({ tex: {} }), stile: k({ look: { ...look, sten: 1 } }), eta: k({ look: { ...look, age: 5 } }), salta: k({ skip: true }), versione: k({}, { rev: 4 }), pelle: k({}, { maskT: {} }), scala: k({}, {}, { perCm: 13 }) })) assert.notEqual(a, b, n); });

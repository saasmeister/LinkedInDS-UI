// botsingen: krachten, schade, 112, berger, herstel en opslaan
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { Graph, gunzip } from '../src/graph.js'; import { Sim } from '../src/sim.js'; import { Game } from '../src/game.js'; import { cameras } from '../src/law-data.js';
const rd = f => fs.readFileSync(new URL('../public/' + f, import.meta.url)), js = f => JSON.parse(rd(f)); const G = new Graph(js('map/graph.json'), await gunzip(rd('map/graph.bin')), await gunzip(rd('map/dem.bin'))), poi = js('map/poi.json'), C = cameras(G, js('map/flits.json'));
const teller = z => () => { z = (z * 1103515245 + 12345) % 2147483648; return z / 2147483648; }, dt = 1 / 60, { hypot, cos, sin, abs } = Math;
const doos = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k) }; };
const spel = (o = {}) => { const rng = teller(o.z || 7), store = o.store || doos(); Math.random = rng; const game = new Game({ poi, partners: js('partners.json'), store, rng }); if (o.verder) assert.ok(game.laad_(), 'geen bewaard spel'); else game.nieuw({ naam: 'Test', bedrijf: 'Test BV', vest: 2, truck: 'daf_xf', polis: o.polis || 'tvm-casco' }); const s = new Sim({ G, poi, game, cams: C, traj: C.traj, rng, cap: 0, names: [] }); Object.assign(s.opt, { hulp: 0, noodrem: false, raar: 0 }); s.start(); return { s, game, store, log: [] }; };
const rijd = (q, sec, stop = () => false, stuur = () => 0) => { for (let i = 0; i < sec / dt; i++) { q.s.step(dt, { gas: 0, brake: 0, steer: stuur() }); for (const m of q.s.uit.splice(0)) q.log.push(m); if (stop()) return true; } return false; };
const snelweg = (() => { for (let e = 0; e < G.E; e++) if (G.cls[e] === 0 && !G.link[e] && !G.los[e] && G.ow[e] && G.len[e] > 2200 && G.nl(e, 1) >= 2 && G.lim[e] >= 100) return e; })();
/** met kmh op de snelweg, en 60 meter verderop staat iets stil */
const op = (q, kmh, soort) => { const { s } = q; s._opWeg(snelweg, 700, 1, kmh / 3.6, 0); s.P.on = true; s.P.park = false; s._ctx(); return soort ? s.T.make(soort, snelweg, soort === 'daf_xf' ? 790 : 770, 1, 0, { stat: true, keep: true }) : null; };
const zwaar = q => q.log.find(m => m.t === 'schade' && m.wat === 'zwaar');

test('een auto raken: de auto vliegt vooruit, de truck houdt een deuk', () => {
  const q = spel(), { s, game } = q, v = op(q, 80, 'estate'); assert.ok(rijd(q, 6, () => q.log.some(m => m.t === 'inslag')), 'geen klap'); rijd(q, .5); assert.ok(hypot(v.wr.vx, v.wr.vy) > 12, 'auto komt niet op gang'); assert.ok(v.wr.deuk.length, 'auto heeft geen deuk'); assert.ok(s.P.v < 21, 'truck verliest geen snelheid'); assert.ok(s.P.v > 13, 'truck verliest te veel snelheid: ' + s.P.v);
  assert.ok(rijd(q, 20, () => zwaar(q)), 'geen verslag'); const m = zwaar(q); assert.equal(!!m.wrak, false); assert.equal(m.ander, 1); assert.ok(m.regels.some(r => /ander/.test(r.txt))); assert.ok(s.P.deuk.length); assert.ok(game.truck.schade.cabine > .02); assert.ok(!game.truck.wrak);
});
test('stoot blijft behouden', () => {
  const q = spel(), { s } = q, v = op(q, 80, 'estate'); let voor = 0, na = null; rijd(q, 6, () => { const E = s.W.eigen, P = s.P; if (!v.wr) { voor = P.v; return false; } if (!na && E && s.W.t > .02) na = E.A; return !!na && hypot(v.wr.vx, v.wr.vy) > 8; }); const m = na.m, a = v.wr, c = cos(na.a), n = sin(na.a), P0 = m * voor, P1 = m * (na.vx * c + na.vy * n) + a.m * (a.vx * c + a.vy * n); assert.ok(abs(P1 / P0 - 1) < .06, `stoot ${P0.toFixed(0)} -> ${P1.toFixed(0)}`);
});
test('hard achter op een vrachtwagen: 112, berger, werkplaats en herstel', () => {
  const q = spel(), { s, game } = q; op(q, 85, 'daf_xf'); assert.ok(rijd(q, 25, () => zwaar(q)), 'geen verslag'); const m = zwaar(q), t = game.truck; assert.ok(m.wrak, 'geen total loss'); assert.equal(t.wrak, 1); assert.ok(s.P.deuk.some(d => d.c > .6), 'cabine niet ingedrukt'); assert.equal(s.motor(), false); assert.ok(!s.P.on);
  assert.equal(s.akt[0].k, 'hulp'); const u = s.hulp(); assert.ok(u.berg); assert.equal(s.akt[0].k, 'berg'); assert.ok(s.E.A.some(a => a.k === 'hulp' && a.cars.length >= 3), 'geen hulpdiensten');
  const h = game.herstel(), r = s.berging(); assert.ok(r.kost > 0); assert.equal(t.wrak, 2); assert.equal(s.akt[0].k, 'herstel'); assert.equal(s.motor(), false, 'wrak rijdt weer'); assert.equal(game.herstel().zelf, h.zelf); assert.equal(s.T.V.filter(v => v.wr).length, 0);
  const geld = game.s.geld; assert.equal(typeof game.repareer({ depot: true }), 'object'); s._plek(); assert.ok(!t.wrak && !t.deuk.length && !t.bag); assert.ok(abs(game.s.geld - (geld - h.zelf)) < 400, 'verkeerd bedrag'); // in die dertig uur lopen ook je vaste lasten door assert.ok(s.motor(), 'start niet na herstel'); assert.ok(game.rijOver > 4 * 3600, 'niet uitgerust na dertig uur werkplaats');
});
test('zonder casco en zonder geld kun je toch verder: op rekening', () => {
  const q = spel({ polis: 'wa-basis' }), { s, game } = q; if (game.cover(game.truck).casco) return; op(q, 85, 'daf_xf'); assert.ok(rijd(q, 25, () => zwaar(q))); s.hulp(); s.berging(); game.s.geld = 500; const h = game.herstel(game.truck, { depot: true }); assert.ok(h.zelf > 5000); assert.equal(typeof game.repareer({ depot: true }), 'string'); assert.equal(typeof game.repareer({ depot: true, rekening: true }), 'object'); assert.ok(game.s.geld < 0); assert.ok(!game.truck.wrak);
});
test('opslaan met een wrak: na herladen bel je alsnog 112', () => {
  const q = spel(); op(q, 85, 'daf_xf'); assert.ok(rijd(q, 25, () => zwaar(q))); q.s.bewaar(); const n = spel({ store: q.store, verder: true }), { s, game } = n; assert.equal(game.truck.wrak, 1); assert.ok(s.P.deuk.length, 'deuken weg na herladen'); assert.ok(s.P.kort > .3); s._plek(); assert.equal(s.akt[0].k, 'hulp'); assert.equal(s.motor(), false); assert.ok(s.hulp().berg); s.berging(); assert.equal(typeof game.repareer({ depot: true }), 'object'); s._plek(); assert.ok(s.motor());
});
test('de vangrail houdt je tegen bij een kleine hoek', () => {
  const q = spel(), { s } = q; op(q, 85); let erin = false; rijd(q, 9, () => { erin ||= !!s.P.wrak; return false; }, () => s.P.wrak ? 0 : .4); const g = G.near(s.P.x, s.P.y, 60).filter(k => k.e === snelweg)[0]; assert.ok(g, 'ver van de weg geraakt'); assert.ok(isFinite(s.P.x + s.P.y + s.P.a + s.P.v)); if (erin) assert.ok(q.log.some(m => m.t === 'inslag' || m.t === 'schade'));
});
test('bermpaaltjes breken af zonder grote schade', () => {
  const q = spel(), { s, game } = q; op(q, 60); const P = s.P, b = { x: P.x + cos(P.a) * 20, y: P.y + sin(P.a) * 20, a: 0, hl: .05, hw: .05, k: 'hecto', p: 1, F: 2600, E: 150, h: 1, z: P.z, weg: 0 }, oud = P.vast?.bind(P); P.vast = (x, y) => [...(oud?.(x, y) || []), ...(b.weg ? [] : [b])]; const oud2 = s.obst?.weg?.bind(s.obst); if (s.obst) s.obst.weg = k => { if (k === b) b.weg = 1; else oud2?.(k); }; rijd(q, 3); assert.ok(P.v > 10, 'stilgezet door een paaltje'); assert.ok(game.truck.schade.cabine < .05);
});

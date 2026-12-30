// botsingen: krachten, schade, 112, berger, herstel en opslaan
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { Graph, gunzip } from '../src/graph.js'; import { Sim } from '../src/sim.js'; import { Game } from '../src/game.js'; import { cameras } from '../src/law-data.js'; import { WAGENS } from '../src/wagens.js'; import { muur, tuinmuur } from '../src/plek.js'; import { bouwHuizen, huizen, leesHuizen } from '../src/huis.js'; import { losUit } from '../src/vlak.js';
const rd = f => fs.readFileSync(new URL('../public/' + f, import.meta.url)), js = f => JSON.parse(rd(f)); const G = new Graph(js('map/graph.json'), await gunzip(rd('map/graph.bin')), await gunzip(rd('map/dem.bin'))), poi = js('map/poi.json'), C = cameras(G, js('map/flits.json'));
const teller = z => () => { z = (z * 1103515245 + 12345) % 2147483648; return z / 2147483648; }, dt = 1 / 60, { hypot, cos, sin, abs, atan2, floor, max, PI } = Math;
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
  const geld = game.s.geld; assert.equal(typeof game.repareer({ depot: true }), 'object'); s._plek(); assert.ok(!t.wrak && !t.deuk.length && !t.bag); assert.ok(abs(game.s.geld - (geld - h.zelf)) < 400, 'verkeerd bedrag'); /* in die dertig uur lopen ook je vaste lasten door */ assert.ok(s.motor(), 'start niet na herstel'); assert.ok(game.rijOver > 4 * 3600, 'niet uitgerust na dertig uur werkplaats');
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
  const q = spel(), { s, game } = q; op(q, 60); const P = s.P, b = { x: P.x + cos(P.a) * 20, y: P.y + sin(P.a) * 20, a: 0, hl: .05, hw: .05, k: 'hecto', p: 1, F: 2600, E: 150, h: 1, z: P.z }; P.boxes = () => [b]; rijd(q, 3); assert.ok(b.om, 'paaltje staat nog'); assert.ok(P.v > 10, 'stilgezet door een paaltje'); assert.ok(game.truck.schade.cabine < .05);
});

// ---- wat je raakt gaat ook kapot ----
/** geparkeerde wagens voor de truck: [soort, meters vooruit, meters opzij, gedraaid in graden] */
const parkeer = (q, L) => {
  const { P } = q.s, c = cos(P.a), n = sin(P.a), ch = { cx: floor(P.x / 1000), cy: floor(P.y / 1000) }, R = L.map(([m, f, l, dr]) => { const x = P.x + c * f - n * l, y = P.y + n * f + c * l; return { m, a: P.a + dr * PI / 180, c: .3, x: x - ch.cx * 1000, y: P.z, z: -(y - ch.cy * 1000) }; });
  P.boxes = () => R.filter(p => !p.weg).map(p => { const W = WAGENS[p.m], o = (W.f - W.b) / 2; return { x: ch.cx * 1000 + p.x + cos(p.a) * o, y: ch.cy * 1000 - p.z + sin(p.a) * o, z: p.y, a: p.a, hl: (W.f + W.b) / 2, hw: W.w / 2, k: 'wagen', park: { c: ch, p } }; });
  return R.map(p => ({ p, x: ch.cx * 1000 + p.x, y: ch.cy * 1000 - p.z, weg() { return this.p.weg ? hypot(this.p.weg.x - this.x, this.p.weg.y - this.y) : 0; } }));
};
/** een huis van b bij d meter met zijn voorgevel f meter voor de truck; geeft terug hoever de neus binnen is */
const huis = (q, { f = 24, l = 0, b = 6, d = 9, top = 5.6, soort = 1 } = {}) => {
  const { P } = q.s, c = cos(P.a), n = sin(P.a), O = [P.x + c * (f + 5.32) - n * l, P.y + n * (f + 5.32) + c * l], H = [[0, -b / 2], [0, b / 2], [d, b / 2], [d, -b / 2]].map(([a, u]) => [O[0] + c * a - n * u, O[1] + n * a + c * u]), M = [O[0] + c * d / 2, O[1] + n * d / 2];
  const W = H.map((p, j) => { const k = H[(j + 1) % 4], h = atan2(k[1] - p[1], k[0] - p[0]), x = (p[0] + k[0]) / 2, y = (p[1] + k[1]) / 2, om = (M[0] - x) * sin(h) - (M[1] - y) * cos(h) > 0; return muur(x, y, om ? h + PI : h, hypot(k[0] - p[0], k[1] - p[1]) / 2, P.z, P.z + top, soort, 'h'); }), B = W.map(w => ({ x: w.x, y: w.y, a: w.a, hl: w.hl, hw: .3, k: 'gebouw', w }));
  P.boxes = () => B; return () => (P.x + cos(P.a) * 5.32 - O[0]) * c + (P.y + sin(P.a) * 5.32 - O[1]) * n;
};
/** een gemetselde tuinmuur dwars voor de truck */
const tuin = (q, f = 24, h = 1.02) => { const { P } = q.s, w = tuinmuur(P.x + cos(P.a) * (f + 5.32), P.y + sin(P.a) * (f + 5.32), P.a + PI / 2, 10, P.z, P.z + h, 't'), B = [{ x: w.x, y: w.y, a: w.a, hl: w.hl, hw: .11, k: 'tuinmuur', w, ws: [w, w.om] }]; P.boxes = () => B; };
const los = q => { if (q.s.P.tr) q.s.P.detach(); }, zeg = (q, r) => q.log.some(m => r.test(m.txt || ''));

test('een geparkeerde auto deukt in en schuift weg, je dak blijft heel', () => {
  const q = spel(), { s, game } = q; op(q, 50); los(q); const [a] = parkeer(q, [['enyaq', 20, 0, 90]]); assert.ok(rijd(q, 15, () => zwaar(q)), 'geen verslag'); assert.ok(a.p.weg, 'auto staat er nog alsof er niets is gebeurd'); assert.ok(a.weg() > 3, 'auto schuift maar ' + a.weg().toFixed(1) + ' m'); const D = a.p.weg.wr.deuk; assert.ok(D.length && max(...D.map(d => d.c)) > .15, 'auto zonder deuk'); assert.ok(s.P.deuk.length, 'truck zonder deuk'); assert.ok(max(...s.P.deuk.map(d => d.y1)) < 2.4, 'cabinedak ingedrukt door een lage auto'); assert.ok(!game.truck.wrak); assert.ok(zwaar(q).regels.some(r => /aan de ander/.test(r.txt)), 'de schade aan de auto staat niet op de rekening'); assert.equal(zwaar(q).txt, 'Je raakte een geparkeerde Škoda Enyaq');
});
test('stapvoets duw je een geparkeerde auto opzij', () => {
  const q = spel(), { s } = q; op(q, 8); los(q); const [a] = parkeer(q, [['corolla', 9, 0, 90]]); for (let i = 0; i < 8 / dt; i++) { s.step(dt, { gas: .35, brake: 0, steer: 0 }); for (const m of s.uit.splice(0)) q.log.push(m); } assert.ok(a.weg() > .4, 'auto geeft niet mee'); assert.ok(!s.P.wrak && !q.game.truck.wrak); assert.ok(isFinite(s.P.x + s.P.y + s.P.v));
});
test('een wrak dat stilligt schuift weer weg als je het nog eens raakt', () => {
  const q = spel(), { s } = q; op(q, 40); los(q); const [a] = parkeer(q, [['yaris', 18, 0, 90]]); assert.ok(rijd(q, 20, () => zwaar(q))); rijd(q, 4); const v = a.p.weg, x = v.x, y = v.y, P = s.P, h = atan2(y - P.y, x - P.x); P.x = x - cos(h) * 24; P.y = y - sin(h) * 24; P.a = h; P.settle(); P.v = 40 / 3.6; P.on = true; if (P.wear) P.wear.motor = 0; rijd(q, 5); assert.ok(hypot(v.x - x, v.y - y) > 1, 'wrak blijft staan als een rots');
});
test('een huis inrijden: gat in de muur, melding, en je kunt er weer uit', () => {
  const q = spel(), { s } = q; op(q, 50); los(q); const neus = huis(q); assert.ok(rijd(q, 15, () => zwaar(q)), 'geen verslag'); assert.equal(s.W.gaten.length, 1, 'geen gat'); const g = s.W.gaten[0], n = neus(); assert.ok(g.t1 - g.t0 > 2.4 && g.h > 2.5, 'gat te klein voor de cabine'); assert.ok(n > .8 && n < 4, 'neus ' + n.toFixed(2) + ' m binnen'); assert.ok(zeg(q, /huis/), 'geen melding over het huis'); assert.ok(zwaar(q).regels.some(r => /het pand: € \d\d/.test(r.txt.replace(/\s/g, ' '))), 'het huis staat niet op de rekening');
  const P = s.P; P.on = true; if (P.wear) P.wear.motor = 0; for (let i = 0; i < 8 / dt; i++) s.step(dt, { gas: 0, brake: .6, steer: 0 }); assert.ok(neus() < -2, 'truck zit vast in de muur');
});
test('zachtjes tegen een huis: geen gat, de muur houdt je tegen', () => {
  const q = spel(), { s } = q; op(q, 3); los(q); const neus = huis(q, { f: 2 }); rijd(q, 6); assert.ok(neus() < .15, 'door de muur gerold'); assert.ok(!s.W.gaten.some(g => g.d > .3), 'groot gat bij stapvoets');
});
test('een tuinmuur valt om bij 50, en houdt stand als je uitrolt', () => {
  let q = spel(); op(q, 50); los(q); tuin(q); rijd(q, 4); assert.equal(q.s.W.gaten.length, 1, 'muur staat nog'); assert.ok(q.s.P.v * 3.6 > 28, 'stilgezet door een tuinmuur: ' + (q.s.P.v * 3.6).toFixed(0)); assert.ok(!q.game.truck.wrak);
  q = spel(); op(q, 4); los(q); tuin(q, 1.5); rijd(q, 5); assert.equal(q.s.W.gaten.length, 0, 'muur valt om bij uitrollen'); assert.ok(abs(q.s.P.v) < .4, 'rijdt door de muur heen');
});
test('de hoogte van muren telt vanaf de grond van de kaart', async () => {
  const b = rd('map/h/20_20.bin'), h = huizen(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), L = leesHuizen(await losUit((h.vak || h.get || h).call(h, 23))), m = bouwHuizen(L, { grond: () => 40, mag: () => true, dicht: () => 20, lod: 0 }).muur; assert.ok(m.length > 700, 'geen muren'); let laag = 0; for (let i = 0; i < m.length; i += 7) if (m[i + 5] < m[i + 4] + 1 || m[i + 5] > m[i + 4] + 120) laag++; assert.ok(laag < m.length / 7 * .02, laag + ' van ' + m.length / 7 + ' muren hebben een onmogelijke hoogte');
});

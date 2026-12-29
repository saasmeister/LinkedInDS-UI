// speelt het spel zonder beeld: rit rijden, laden, lossen, overslaan, flitsen, politie en opslaan
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { Graph, gunzip } from '../src/graph.js'; import { Sim } from '../src/sim.js'; import { Game } from '../src/game.js'; import { cameras } from '../src/law-data.js'; import { CARGO } from '../src/econ.js'; import { limit } from '../src/traffic.js';
const rd = f => fs.readFileSync(new URL('../public/' + f, import.meta.url)), js = f => JSON.parse(rd(f)); const G = new Graph(js('map/graph.json'), await gunzip(rd('map/graph.bin')), await gunzip(rd('map/dem.bin'))), poi = js('map/poi.json'), C = cameras(G, js('map/flits.json'));
const teller = z => () => { z = (z * 1103515245 + 12345) % 2147483648; return z / 2147483648; }, dt = 1 / 25, STIL = { gas: 0, brake: 0, steer: 0 };
const doos = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k) }; };
const spel = (o = {}) => { const rng = teller(o.z || 7), store = o.store || doos(); Math.random = rng; const game = new Game({ poi, partners: js('partners.json'), store, rng }); if (o.verder) assert.ok(game.laad_(), 'geen bewaard spel'); else game.nieuw({ naam: 'Test', bedrijf: 'Test BV', vest: 2, truck: 'daf_xf', polis: 'tvm-casco' }); const s = new Sim({ G, poi, game, cams: C, traj: C.traj, rng, cap: o.cap ?? 0, names: [] }); s.opt.hulp = o.hulp ?? 2; s.start(); return { s, game, store, log: [] }; };
/** rijden tot stop() waar is, hooguit zoveel seconden */
const rijd = (q, sec, stop = () => false, inp = () => STIL) => { for (let i = 0; i < sec / dt; i++) { q.s.step(dt, inp(i * dt)); for (const m of q.s.uit.splice(0)) q.log.push(m); if (stop()) return true; } return false; };
/** op de route zetten, zoveel meter voor het einde */
const naar = (q, over) => { const rt = q.s.rt, p = rt.point(Math.max(0, rt.len - over)); rt.zet(Math.max(0, rt.len - over)); q.s._opWeg(p.e, p.s, p.d, 15, 0); q.s.P.on = true; q.s.P.park = false; };
const snelweg = (L = 2200) => { for (let e = 0; e < G.E; e++) if (G.cls[e] === 0 && !G.link[e] && !G.los[e] && G.ow[e] && G.len[e] > L && G.nl(e, 1) >= 2 && G.lim[e] >= 100) return e; };

test('rit: laden, lossen en betaald krijgen', () => {
  const q = spel(), { s, game } = q; let r = null; for (const o of game.aanbod()) if (CARGO[o.c].lv <= 1) { r = s.neem(o); if (typeof r !== 'string') break; } assert.equal(typeof r, 'object'); const geld = game.s.geld;
  naar(q, 500); assert.ok(rijd(q, 150, () => s.akt.some(a => a.k === 'laden') && s.stil), 'komt niet aan bij het laadadres'); const v = s.laden(); assert.ok(v && s.P.tr, 'geen oplegger'); assert.equal(game.s.rit.fase, 'rijden');
  naar(q, 500); assert.ok(rijd(q, 150, () => s.akt.some(a => a.k === 'lossen') && s.stil), 'komt niet aan bij het losadres'); const u = s.lossen(); assert.ok(u.totaal > 0); assert.equal(game.s.rit, null); assert.ok(game.s.geld > geld); assert.ok(!s.P.tr); assert.ok(!q.log.some(m => m.t === 'schade'), 'schade onderweg');
});
test('blijven remmen is niet achteruit', () => {
  const q = spel({ hulp: 0 }), { s } = q; s._opWeg(snelweg(), 500, 1, 14, 0); rijd(q, 14, () => false, () => ({ gas: 0, brake: 1, steer: 0 })); assert.ok(Math.abs(s.P.v) < .05, 'staat niet stil: ' + s.P.v); assert.equal(s.P.rev, false);
  rijd(q, .3); rijd(q, 4, () => false, () => ({ gas: 0, brake: 1, steer: 0 })); assert.equal(s.P.rev, true); assert.ok(s.P.v < -.3, 'rijdt niet achteruit: ' + s.P.v);
});
test('flitspaal geeft een boete', () => {
  const q = spel({ hulp: 0 }), { s, game } = q; let k = null; for (const [e, L] of s.L.m) { for (const p of L) if (p.sn && !p.rl && G.lim[e] === 80 && G.len[e] > 300 && (p.d > 0 ? p.s : G.len[e] - p.s) > 100) { k = { e, p }; break; } if (k) break; }
  s._opWeg(k.e, k.p.s - k.p.d * 30, k.p.d, 97 / 3.6, 0); rijd(q, 4, () => game.s.boetes?.length); const b = game.s.boetes[0]; assert.ok(b && b.k === 'snel' && b.bedrag > 0, 'geen boete'); assert.ok(q.log.some(m => m.t === 'boete' && m.flits));
});
test('politie zet je aan de kant en rijdt weer weg', () => {
  const q = spel({ hulp: 0 }), { s } = q, e = snelweg(); s._opWeg(e, 700, 1, 22, 0); rijd(q, .1); assert.ok(s.L.roep(s.P, s.me, 'controle')); s.opt.hulp = 1; const inp = () => s.L.pol?.f === 'komt' ? { gas: s.P.v < 21 ? .5 : 0, brake: 0, steer: 0 } : { gas: 0, brake: .5, steer: 0 };
  assert.ok(rijd(q, 70, () => q.log.some(m => m.t === 'controle'), inp), 'geen controle'); assert.ok(Math.abs(s.P.v) < .4); s.politieKlaar(); assert.ok(rijd(q, 12, () => !s.L.pol), 'politie blijft staan');
});
test('overslaan telt een keer en zet je verderop', () => {
  const q = spel(), { s, game } = q; let r = null; for (const o of game.aanbod().sort((a, b) => b.km - a.km)) if (CARGO[o.c].lv <= 1) { r = s.neem(o); if (typeof r !== 'string') break; } naar(q, 500); assert.ok(rijd(q, 150, () => s.akt.some(a => a.k === 'laden') && s.stil)); s.laden(); const rt = s.rt; let k = null; for (let at = 1000; at < rt.len && !k; at += 700) { const p = rt.point(at); if (G.cls[p.e] || G.link[p.e]) continue; rt.zet(at); s._opWeg(p.e, p.s, p.d, 20, 0); s.P.on = true; s.P.park = false; rijd(q, .2); k = s.kanSpringen(); if (k?.m < 6000) k = null; }
  assert.ok(k, 'nergens een lang stuk'); const t = game.s.t, f = game.truck.fuel, d = rt.done; const u = s.spring(); assert.equal(typeof u, 'object', String(u)); const uur = game.s.t - t; assert.ok(uur > k.m / 1000 / 85 && uur < k.m / 1000 / 45 + 1, `${uur} uur voor ${k.m} m`); assert.ok(f - game.truck.fuel > 0); rijd(q, .2); assert.ok(Math.abs(rt.done - d - k.m) < 60, `staat op ${rt.done}, verwacht ${d + k.m}`); assert.ok(!s.kanSpringen() || s.kanSpringen().m < k.m);
});
test('ook in de avond en nacht rijdt het verkeer door', () => {
  for (let e = 0; e < G.E; e++) for (const u of [3, 12, 21]) { const l = limit(G, e, u); assert.ok(l >= 5 && l <= 130, `weg ${e} om ${u} uur: ${l} km/u`); }
  // een snelweg zonder aparte avondsnelheid en een provinciale weg, om 21 uur, met de automatische bestuurder
  const prov = (() => { for (let e = 0; e < G.E; e++) if (G.cls[e] === 1 && !G.link[e] && G.lim[e] === 80 && G.len[e] > 1200) return e; })(), snel = (() => { for (let e = 0; e < G.E; e++) if (G.cls[e] === 0 && !G.link[e] && G.lim[e] === 100 && G.limN[e] === 100 && G.len[e] > 2500 && G.nl(e, 1) >= 2) return e; })();
  for (const e of [snel, prov]) { const q = spel({ cap: 40 }), { s, game } = q; game.s.t = Math.floor(game.s.t / 24) * 24 + 21; s._opWeg(e, 300, 1, 20, 0); s.P.on = true; s.P.park = false; rijd(q, .2); s.T.fill(s.c); const V = s.T.V.filter(v => !v.fi && !G.link[v.e] && G.cls[v.e] < 2); assert.ok(V.length > 5, 'geen verkeer'); const stil = V.filter(v => v.v < 1).length; assert.ok(stil < V.length * .2, `${stil} van ${V.length} wagens staan stil`); let m = 0, n = 0; rijd(q, 18, () => { m += s.P.v; n++; }); assert.ok(m / n > 11, `truck rijdt gemiddeld ${Math.round(m / n * 3.6)} km/u`); assert.ok(!game.s.boetes?.length, 'boete zonder te hard te rijden'); }
});
test('opslaan en later verder', () => {
  const a = spel(), { s, game } = a; let r = null; for (const o of game.aanbod()) if (CARGO[o.c].lv <= 1) { r = s.neem(o); if (typeof r !== 'string') break; } naar(a, 500); rijd(a, 150, () => s.akt.some(q => q.k === 'laden') && s.stil); s.laden(); naar(a, 2500); rijd(a, 6); s.bewaar();
  const b = spel({ store: a.store, verder: true }); assert.ok(Math.hypot(b.s.P.x - s.P.x, b.s.P.y - s.P.y) < 2); assert.ok(b.s.P.tr, 'oplegger weg'); assert.equal(b.game.s.geld, game.s.geld); assert.equal(b.game.s.rit.b, game.s.rit.b); assert.ok(b.s.rt, 'geen route'); const m = b.s.uit.find(m => m.t === 'liv'); assert.equal(m?.txt, poi.companies[game.s.rit.a].n, 'oplegger zonder naam van de klant'); assert.equal(b.s.P.tr.liv, m.i);
});

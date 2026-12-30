// garage, banden en wasstraat: de deuren, de streep, de tijd en het geld van een klus, zonder beeld
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { Graph, gunzip } from '../src/graph.js'; import { Sim } from '../src/sim.js'; import { Game } from '../src/game.js'; import { Klus } from '../src/klus.js'; import { HAL } from '../src/poi.js';
const rd = f => fs.readFileSync(new URL('../public/' + f, import.meta.url)), js = f => JSON.parse(rd(f)), G = new Graph(js('map/graph.json'), await gunzip(rd('map/graph.bin')), await gunzip(rd('map/dem.bin'))), poi = js('map/poi.json'), dt = 1 / 25;
const doos = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k) }; };
const spel = () => { let z = 7; const rng = () => { z = (z * 1103515245 + 12345) % 2147483648; return z / 2147483648; }, game = new Game({ poi, partners: js('partners.json'), store: doos(), rng }); game.nieuw({ naam: 'Test', bedrijf: 'Test BV', vest: 2, truck: 'daf_xf', polis: 'tvm-casco' }); const s = new Sim({ G, poi, game, cams: [], traj: [], rng, cap: 0, names: [] }); s.opt.hulp = 0; s.start(); return { s, game, log: [] }; };
const hallen = s => s.pk.S.filter(q => s.pk.bay(q).hal);
/** rijden met een vaste snelheid tot stop() */
const rijd = (q, sec, v, stop = () => false) => { for (let i = 0; i < sec / dt; i++) { const d = v - q.s.P.v; q.s.step(dt, { gas: Math.max(0, Math.min(.6, d * .6)), brake: Math.max(0, Math.min(1, -d * .8)), steer: 0 }); for (const m of q.s.uit.splice(0)) q.log.push(m); if (stop()) return true; } return false; };

test('elke hal: neergezet sta je goed op de streep, zonder een muur te raken', () => {
  const q = spel(), { s } = q; let n = 0; for (const p of hallen(s)) { s.parkeer(p); q.log.length = 0; s.uit.length = 0; rijd(q, .6, 0); assert.ok(s.hal.goed, `${p.n}: niet goed (rest ${s.hal.rest}, zij ${s.hal.zij})`); assert.ok(!q.log.some(m => m.t === 'schade'), `${p.n}: raakt iets`); n++; } assert.ok(n > 70, `${n} hallen`);
});
test('naar binnen rijden, klus doen en weer naar buiten zonder schade', () => {
  for (const t of ['m', 'w', 'b']) { const q = spel(), { s } = q, p = hallen(s).find(p => p.t === t), H = s.hal, P = s.P; s.parkeer(p); const o = s.pk.plaats(p, HAL.u0 - 22, HAL.BAAN); Object.assign(P, { x: o.x, y: o.y, a: o.a, v: 0, on: true, park: false }); P.settle(); rijd(q, .2, 0);
    assert.ok(rijd(q, 45, 2.4, () => H.rest < 1.2), `${t}: komt niet binnen`); rijd(q, 4, 0); assert.ok(H.goed, `${t}: staat niet goed: ${H.rest}`); assert.ok(H.deur[1] < .1, 'uitrit staat al open'); H.werk = {}; rijd(q, 6, 0); assert.deepEqual(H.deur, [0, 0]); H.werk = null; H.klaar = true; rijd(q, 5, 0); assert.equal(H.deur[1], 1); assert.equal(H.licht[1], 1);
    assert.ok(rijd(q, 40, 2.4, () => H.staart > HAL.u1 + 1 || !H.B), `${t}: komt niet naar buiten`); assert.ok(!q.log.some(m => m.t === 'schade'), `${t}: schade`); }
});
test('klus: tijd en geld per onderdeel, en overslaan geeft hetzelfde', () => {
  const uit = [false, true].map(over => { const { game: g } = spel(); g.s.geld = 5000; g.s.tacho.rij = 9000; const t0 = g.s.t, k = new Klus(g, { soort: 'garage', titel: 'Werkplaats', plek: 'Test', werk: [{ id: 'a', naam: 'A', uren: 3, prijs: 700, doe: () => { g.boek(-700, 'A', 'onderhoud'); g.tijd(3); return 700; } }, { id: 'b', naam: 'B', uren: 1.5, prijs: 90000, doe: () => assert.fail('te duur, mag niet') }, { id: 'c', naam: 'C', uren: 2, prijs: 200, doe: () => { g.boek(-200, 'C', 'onderhoud'); return 200; } }] }); let n = 0; if (over) k.overslaan(); else while (k.stap(1 / 30) && n < 1e5) n++; return { uur: +(g.s.t - t0).toFixed(6), geld: Math.round(g.s.geld), betaald: k.betaald, rij: g.s.tacho.rij, fout: k.werk.map(w => !!w.fout), sec: n / 30 }; });
  assert.equal(uit[0].uur, 5); assert.equal(uit[0].betaald, 900); assert.equal(uit[0].rij, 0); assert.deepEqual(uit[0].fout, [false, true, false]); assert.ok(uit[0].sec > 10 && uit[0].sec < 40, `duurt ${uit[0].sec} s`); const [a, b] = uit; delete a.sec; delete b.sec; assert.deepEqual(a, b);
});
test('pauze: 45 minuten achter elkaar, of eerst 15 en dan 30', () => {
  const { game: g } = spel(), h = g.s.tacho; h.rij = 8000; g.pauze(.2); assert.equal(h.rij, 8000); g.pauze(.3); assert.equal(h.rij, 8000); g.pauze(.5); assert.equal(h.rij, 0); h.rij = 8000; g.pauze(.5); assert.equal(h.rij, 8000); h.deel = 0; g.pauze(.75); assert.equal(h.rij, 0); h.dag = 20000; g.pauze(9); assert.equal(h.dag, 0);
});
test('camera blijft binnen de muren', () => {
  const { s } = spel(), p = hallen(s).find(p => p.t === 'm'), H = s.hal; s.parkeer(p); H.step(.6, s.P); const o = (u, v) => s.pk.plaats(p, u, v), a = o(0, 3.5), z = a.z, k = (u, v, h) => { const b = o(u, v); return H.zicht(a.x, a.y, z + 2.4, b.x, b.y, z + h); };
  H.deur = [0, 0]; assert.equal(k(6, 5, 4), 1); assert.ok(k(-20, 3.5, 3) < .5); assert.ok(k(0, -20, 3) < .25); assert.ok(k(0, 3.5, 14) < .4); H.deur = [1, 0]; assert.equal(k(-20, 3.5, 3), 1); assert.ok(k(-20, 3.5, 8) < .8);
});

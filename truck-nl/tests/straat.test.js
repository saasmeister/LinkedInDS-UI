// straatspullen: leesbare kaart, omver rijden, en rustig blijven liggen
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import zlib from 'node:zlib';
import { Graph, gunzip } from '../src/graph.js'; import { Sim } from '../src/sim.js'; import { Game } from '../src/game.js'; import { cameras } from '../src/law-data.js'; import { SPUL, MODEL, ST, SF, straatGebied, leesStraat } from '../src/straat.js'; import { Stuiter } from '../src/stuiter.js'; import { Obstakels } from '../src/plek.js'; import { gestald, FIETS } from '../src/fietsen.js';
const map = new URL('../public/', import.meta.url), rd = f => fs.readFileSync(new URL(f, map)), js = f => JSON.parse(rd(f)), G = new Graph(js('map/graph.json'), await gunzip(rd('map/graph.bin')), await gunzip(rd('map/dem.bin'))), poi = js('map/poi.json'), C = cameras(G, js('map/flits.json')), { cos, sin, hypot, max, min, PI } = Math, dt = 1 / 60;
const teller = z => () => { z = (z * 1103515245 + 12345) % 2147483648; return z / 2147483648; }, doos = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k) }; };
const snelweg = (() => { for (let e = 0; e < G.E; e++) if (G.cls[e] === 0 && !G.link[e] && !G.los[e] && G.ow[e] && G.len[e] > 2200 && G.nl(e, 1) >= 2 && G.lim[e] >= 100) return e; })();
/** rij met kmh op spullen af die [soort, meters voor de neus, meters opzij, gedraaid] staan */
const rijd = (kmh, L, sec = 3) => {
  const rng = teller(9); Math.random = rng; const game = new Game({ poi, partners: js('partners.json'), store: doos(), rng }); game.nieuw({ naam: 'Test', bedrijf: 'Test BV', vest: 2, truck: 'daf_xf', polis: 'tvm-casco' }); const s = new Sim({ G, poi, game, cams: C, traj: C.traj, rng, cap: 0, names: [] }); Object.assign(s.opt, { hulp: 0, noodrem: false, raar: 0 }); s.start(); s._opWeg(snelweg, 700, 1, kmh / 3.6, 0); const P = s.P; P.on = true; P.park = false; P.tr = null; s._ctx();
  const cx = Math.floor(P.x / 1000), cy = Math.floor(P.y / 1000), U = [], F = [], B = L.map(([k, d, l = 0, a = 90]) => { const M = SPUL[k], x = P.x + cos(P.a) * (d + 5.32) - sin(P.a) * l - cx * 1000, z = cy * 1000 - P.y - sin(P.a) * (d + 5.32) - cos(P.a) * l, h = P.a + a * PI / 180; if (M) { U.push(M.i, x, P.z, z, h, 0, 0, 0, 0); return ['sw', U.length - ST]; } F.push(x, P.z, z, h, .1, .4); return ['fw', F.length - SF]; });
  const c = { cx, cy, o: { straat: Float32Array.from(U), fiets: Float32Array.from(F) } }, om = i => !!c[B[i][0]]?.has(B[i][1]); s.obst = new Obstakels(G, { near: () => [] }, () => [c]); s.obst._weg = () => false; s.obst.dag = 0;
  const log = []; for (let i = 0; i < sec / dt; i++) { s.step(dt, { gas: 0, brake: 0, steer: 0 }); for (const m of s.uit.splice(0)) log.push(m); } return { s, P, game, log, om, v: P.v * 3.6 };
};

test('elk gebied met straatspullen is leesbaar en klopt', () => {
  const T = {}; let n = 0, mis = 0; for (const f of fs.readdirSync(new URL('map/s/', map))) { const b = rd('map/s/' + f), g = straatGebied(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); for (let i = 0; i < 100; i++) { const u = g.vak(i); if (!u) continue; for (const p of leesStraat(new Uint8Array(zlib.inflateRawSync(u)))) { n++; T[p.k] = (T[p.k] || 0) + 1; if (!(p.x >= 0 && p.x <= 1000 && p.y >= 0 && p.y <= 1000) || p.k >= 22 && !p.nm) mis++; } } }
  console.log({ spullen: n, soorten: Object.keys(T).length, naamborden: T[22] + T[25] }); assert.ok(n > 200000); assert.equal(mis, 0); for (const k of [1, 3, 5, 7, 8, 11, 14, 22, 25]) assert.ok(T[k] > 4000, 'soort ' + k + ' ontbreekt');
});
test('elk ding heeft een model, een naam, een prijs en een maat', () => {
  const b = rd('map/straat.bin'), kop = JSON.parse(b.subarray(8, 8 + b.readUInt32LE(4))); for (const M of MODEL) { if (M.k === 'onderplaat') continue; /* ligt plat in de stoep */ assert.ok(kop[M.k], M.k + ' heeft geen model'); assert.ok(kop[M.k].w.t <= kop[M.k].v.t, M.k + ': de grove versie is zwaarder'); assert.ok(M.n && M.eur >= 0 && M.F > 0 && M.E > 0 && M.m > 0 && M.hl > 0 && M.hw > 0 && M.h > 0, M.k); } assert.equal(MODEL.length, Object.keys(kop).length);
});
test('een bankje en een prullenbak vliegen eruit, je rijdt door en betaalt ze', () => {
  const q = rijd(45, [['bank_leuning', 9], ['bak_kap', 16]]); assert.ok(q.om(0), 'bankje staat nog'); assert.ok(q.om(1), 'prullenbak staat nog'); assert.ok(q.v > 30, `nog maar ${q.v.toFixed(0)} km/u`); assert.ok(q.log.some(m => /bankje/.test(m.txt || '')), 'geen melding'); assert.ok(q.game.truck.schade.cabine > 0 && q.game.truck.schade.cabine < .12, 'schade ' + q.game.truck.schade.cabine);
});
test('een geparkeerde fiets valt om en ligt op straat', () => {
  const q = rijd(30, [['fiets', 8]]); assert.ok(q.om(0), 'fiets staat nog'); assert.ok(q.v > 20, `nog maar ${q.v.toFixed(0)} km/u`); const f = gestald(.37), n = q.s.V.om.length; q.s.V.grond = () => q.P.z; assert.ok(FIETS[f.fm] && f.kl); q.s.V.omver(f, q.P.x + 9, q.P.y, q.P.z, 0, { a: PI / 2, v: 8 }); const o = q.s.V.om[n]; for (let i = 0; i < 240; i++) q.s.V._schuif(o, dt); assert.ok(Math.abs(o.rol) > 1.2, 'fiets staat nog'); assert.ok(hypot(o.vx, o.vy) < .1, 'fiets schuift nog'); assert.ok(isFinite(o.x + o.y + o.z));
});
test('stapvoets tegen een zwaar bushokje: je staat stil of duwt het langzaam om, zonder rare sprong', () => {
  const q = rijd(9, [['abri', 4]], 5); assert.ok(isFinite(q.P.x + q.P.y + q.P.v)); assert.ok(q.v < 9); assert.ok(!q.game.truck.wrak); assert.ok(q.game.truck.schade.cabine < .15, 'schade ' + q.game.truck.schade.cabine);
});
test('wat je omver rijdt rolt uit, zakt niet door de grond en blijft liggen', () => {
  for (const k of ['bank_leuning', 'kliko', 'ondergronds', 'abri', 'paal_adam', 'kast_groot']) for (const v of [4, 14, 24]) { const M = SPUL[k], b = new Stuiter({ m: M.m, hl: M.hl, hw: M.hw, h: M.h, x: 3 + M.hl, y: .3, z: 0, a: .4 }), w = [0, 0, 0, -6, 3, 1.25, 0, v, 0, 0]; let diep = 0, t = 0; for (; t < 14; t += dt) { w[7] = max(0, v - t * 5); w[0] += w[7] * dt; b.stap(dt, () => 0, w[7] > 0 ? [w] : []); for (let i = 0; i < 8; i++) diep = min(diep, b.z + b.P[3 * i + 2]); assert.ok(isFinite(b.x + b.y + b.z + b.q[0]), k); if (b.rust && !w[7]) break; } assert.ok(diep > -.09, `${k} bij ${v} m/s zakt ${(-diep * 100).toFixed(0)} cm weg`); assert.ok(b.rust, `${k} bij ${v} m/s komt niet tot rust`); assert.ok(b.x > 3, k + ' bleef achter'); }
});

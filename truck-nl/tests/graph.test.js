import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import { Graph, gunzip, routeLen } from '../src/graph.js';
const rd = f => fs.readFileSync(new URL('../public/map/' + f, import.meta.url)); const t0 = performance.now();
const G = new Graph(JSON.parse(rd('graph.json')), await gunzip(rd('graph.bin')), await gunzip(rd('dem.bin'))); const poi = JSON.parse(rd('poi.json')); console.log('laden', Math.round(performance.now() - t0), 'ms');
test('hartlijnen zijn vloeiend en sluiten aan', () => {
  let mx = 0, st = 0, n = 0; for (let e = 0; e < G.E; e += 7) { const L = G.line(e); for (let i = 1; i < L.n; i++) { const d = Math.hypot(L.x[i] - L.x[i - 1], L.y[i] - L.y[i - 1]); assert.ok(Number.isFinite(d) && Number.isFinite(L.z[i])); mx = Math.max(mx, d); if (d > 2) { n++; if (Math.abs(L.z[i] - L.z[i - 1]) / d > .09) st++; } } }
  const P = {}, Q = {}; let m = 0, gat = 0, knik = 0, trede = 0; for (let e = 0; e < G.E; e++) { const f = G.nxt[e]; if (f < 0) continue; G.pos(e, G.len[e], 0, P); G.pos(f, 0, 0, Q); m++; gat = Math.max(gat, Math.hypot(P.x - Q.x, P.y - Q.y)); trede = Math.max(trede, Math.abs(P.z - Q.z)); if (P.tx * Q.tx + P.ty * Q.ty < .99) knik++; }
  console.log({ mx, steil: st, n, naden: m, gat: +gat.toFixed(3), trede: +trede.toFixed(3), knik }); assert.ok(mx < 36); assert.ok(st / n < .002); assert.ok(m > 60000); assert.ok(gat < .1, `gat van ${gat} m in een doorgaande weg`); assert.ok(trede < .1, `trede van ${trede} m in een doorgaande weg`); assert.ok(knik < m * .002, `${knik} knikken`);
});
test('stroken liggen op het asfalt en lopen door in de volgende weg', () => {
  const a = {}, b = {}, S = {}; let n = 0, buiten = 0, smal = 0, sprong = 0, m = 0; for (let e = 0; e < G.E; e += 3) {
    for (const f of [.1, .5, .9]) { const s = G.len[e] * f; G.section(e, s, S); n++; assert.ok(S.l <= S.ml + 1e-6 && S.ml <= S.mr + 1e-6 && S.mr <= S.r + 1e-6, `weg ${e}: stroken door elkaar`); if (S.r > S.hi + .3 || S.l < S.lo - .3) buiten++; for (const d of [1, -1]) if (G.nl(e, d) && G.laneW(e, s, d) < 2.2) smal++; }
    const f = G.nxt[e]; if (f < 0 || G.degree(G.node(e, 1)) > 2) continue; G.section(e, G.len[e], a); G.section(f, 0, b); m++; if (Math.abs(a.hi - b.hi) > 1 || Math.abs(a.lo - b.lo) > 1) sprong++;
  } console.log({ n, buiten, smal, naden: m, sprong }); assert.ok(buiten < n * .002, `${buiten} van ${n} buiten het asfalt`); assert.ok(smal < n * .01, `${smal} van ${n} te smal`); assert.ok(sprong < m * .006, `${sprong} van ${m} verspringt`);
});
test('een strook die doorgaat verspringt niet waar het aantal stroken verandert', () => {
  const T = {}, tel = k => { T[k] = (T[k] || 0) + 1; }; let erg = 0; for (let e = 0; e < G.E; e++) { const f = G.nxt[e]; if (f < 0) continue; for (const d of [1, -1]) { const a = G.nl(e, d), b = G.nl(f, d); if (!a || !b) continue; const gewoon = G.degree(G.node(e, 1)) === 2, kb = d > 0 ? G.wissel(e, 1, f) : G.wissel(f, -1, e); if (!gewoon && kb < 0) continue; let w = 0; const o = Math.max(0, kb); for (let i = 0; i < Math.min(a, b); i++) w = Math.max(w, Math.abs(G.laneLat(e, a > b ? i + o : i, G.len[e], d) - G.laneLat(f, a > b ? i : a < b ? i + o : i, 0, d))); tel(a === b ? 'gelijk' : 'wisselt'); if (w > .3) erg++; } }
  let nul = 0; for (let e = 0; e < G.E; e++) if (G.wis[e]) for (const d of [1, -1]) for (let i = 0; i < G.nl(e, d); i++) for (const s of [0, G.len[e]]) { const w = G.deel(e, s, d, i); assert.ok(w >= 0 && w <= 1); if (!w) nul++; }
  console.log({ ...T, erg, nul }); assert.ok(nul > 15000); assert.ok(erg < 5, `${erg} stroken verspringen`);
});
test('routes tussen bedrijven', () => { const c = poi.companies; let ok = 0, tot = 0, t = performance.now(); for (let i = 0; i < 40; i++) { const a = c[i * 3 % c.length], b = c[(i * 7 + 31) % c.length]; if (a === b) continue; tot++; const r = G.route(a, b); if (!r) { console.log('geen route', a.n, b.n); continue; } ok++; for (let k = 1; k < r.length; k++) { const p = r[k - 1], q = r[k]; assert.equal(G.node(p.e, p.d > 0 ? 1 : 0), G.node(q.e, q.d > 0 ? 0 : 1)); if (G.ow[q.e]) assert.equal(q.d, 1); } if (i < 6) console.log(a.n, '->', b.n, Math.round(routeLen(r) / 1000) + ' km', Math.round(r.time / 60) + ' min', [...new Set(r.map(q => G.ref(q.e)).filter(x => x[0] === 'A'))].join(' ')); } console.log({ ok, tot, ms: Math.round((performance.now() - t) / tot) }); assert.ok(ok / tot > .97); });
test('rijbanen van een snelweg overlappen niet', () => {
  let n = 0, mis = 0, kleinst = 99; const p = {}, A = {}, B = {}, a = {}, b = {}; for (let e = 0; e < G.E; e += 2) {
    if (!G.ow[e] || G.cls[e] > 1 || G.link[e]) continue; for (let s = 15; s < G.len[e] - 12; s += 60) {
      G.pos(e, s, 0, p); G.section(e, s, A); for (const q of G.near(p.x, p.y, 40)) {
        if (q.e === e || q.o > 0 || !G.ow[q.e] || G.link[q.e] || G.cls[q.e] > 1 || q.tx * p.tx + q.ty * p.ty > -.97 || Math.abs(q.z - p.z) > 1.5) continue; G.section(q.e, q.s, B); G.pos(e, s, A.l, a); G.pos(q.e, q.s, B.l, b); const d = -((b.x - a.x) * p.ty - (b.y - a.y) * p.tx); n++; kleinst = Math.min(kleinst, d); if (d < .2) mis++;
      }
    }
  } console.log({ n, mis, kleinst: +kleinst.toFixed(2) }); assert.ok(n > 5000); assert.ok(mis < n * .002, `${mis} van ${n}`);
});

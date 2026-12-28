import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import { Graph, gunzip, routeLen } from '../src/graph.js';
const rd = f => fs.readFileSync(new URL('../public/map/' + f, import.meta.url)); const t0 = performance.now();
const G = new Graph(JSON.parse(rd('graph.json')), await gunzip(rd('graph.bin')), await gunzip(rd('dem.bin'))); const poi = JSON.parse(rd('poi.json')); console.log('laden', Math.round(performance.now() - t0), 'ms');
test('hartlijnen zijn vloeiend en sluiten aan', () => { let mx = 0, gap = 0, st = 0, n = 0; for (let e = 0; e < G.E; e += 7) { const L = G.line(e); for (let i = 1; i < L.n; i++) { const d = Math.hypot(L.x[i] - L.x[i - 1], L.y[i] - L.y[i - 1]); assert.ok(Number.isFinite(d) && Number.isFinite(L.z[i])); mx = Math.max(mx, d); if (d > 2) { n++; if (Math.abs(L.z[i] - L.z[i - 1]) / d > .09) st++; } } const q = G.cont(e, 1); if (q >= 0) { const M = G.line(q >> 1), k = q & 1 ? M.n - 1 : 0; gap = Math.max(gap, Math.hypot(M.x[k] - L.x[L.n - 1], M.y[k] - L.y[L.n - 1])); } } console.log({ mx, gap, steil: st, n }); assert.ok(gap < .2); assert.ok(mx < 36); assert.ok(st / n < .002); });
test('uitvoegstroken', () => { let r = 0, l = 0; for (const a of G.aux.values()) for (const q of a) q.side > 0 ? r++ : l++; let mxs = 0, mz = 0; for (const [e, a] of G.shift) for (const { t } of a) for (const q of t) { mxs = Math.max(mxs, Math.abs(q[1])); mz = Math.max(mz, Math.abs(q[2])); } console.log({ mxs, mz }); assert.ok(mxs < 20);   // grootste: Utrechtsebaan (Den Haag), verbindingsweg langs drie rijstroken = 16 m
  console.log({ wegen: G.aux.size, rechts: r, links: l, verschoven: G.shift.size }); assert.ok(r > 2000 && l < r * .25); });
test('routes tussen bedrijven', () => { const c = poi.companies; let ok = 0, tot = 0, t = performance.now(); for (let i = 0; i < 40; i++) { const a = c[i * 3 % c.length], b = c[(i * 7 + 31) % c.length]; if (a === b) continue; tot++; const r = G.route(a, b); if (!r) { console.log('geen route', a.n, b.n); continue; } ok++; for (let k = 1; k < r.length; k++) { const p = r[k - 1], q = r[k]; assert.equal(G.node(p.e, p.d > 0 ? 1 : 0), G.node(q.e, q.d > 0 ? 0 : 1)); if (G.ow[q.e]) assert.equal(q.d, 1); } if (i < 6) console.log(a.n, '->', b.n, Math.round(routeLen(r) / 1000) + ' km', Math.round(r.time / 60) + ' min', [...new Set(r.map(q => G.ref(q.e)).filter(x => x[0] === 'A'))].join(' ')); } console.log({ ok, tot, ms: Math.round((performance.now() - t) / tot) }); assert.ok(ok / tot > .97); });
test('tegenliggers hebben hun eigen strook', () => {
  let n = 0, mis = 0, kleinst = 99; const p = {}, a = {}, b = {}; for (let e = 0; e < G.E; e += 3) {
    if (!G.ow[e]) continue; const t = G.duw(e); if (!t || !Math.max(...t.p)) continue; const w = G.laneW(e);
    for (let s = 5; s < G.len[e]; s += 40) {
      G.pos(e, s, 0, p); G.pos(e, s, G.laneLat(e, G.nl(e) - 1, s), a); for (const q of G.near(p.x, p.y, 12)) {
        if (q.e === e || !G.ow[q.e] || G.link[q.e] !== G.link[e] || q.tx * p.tx + q.ty * p.ty > -.97 || Math.abs(q.z - p.z) > 1.5 || q.s < 12 || q.s > G.len[q.e] - 12 || s < 12 || s > G.len[e] - 12) continue; const links = (q.lat < 0 ? 1 : -1) * Math.abs(q.lat); if (links < -2.5) continue;
        G.pos(q.e, q.s, G.laneLat(q.e, G.nl(q.e) - 1, q.s), b); const d = -((b.x - a.x) * p.ty - (b.y - a.y) * p.tx); n++; kleinst = Math.min(kleinst, d); if (d < (w + G.laneW(q.e)) / 2 - .45) mis++;
      }
    }
  } console.log({ n, mis, kleinst: +kleinst.toFixed(2) }); assert.ok(n > 500); assert.ok(mis < n * .01, `${mis} van ${n}`);
});

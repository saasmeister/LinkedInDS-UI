// Alle plekken waar je iets kunt doen (klanten, vestigingen, tankstations, service) en alles waar je tegenaan kunt rijden.
import { bayOf, SERV } from './poi.js';
const { abs, floor, hypot, cos, sin, PI, max, min } = Math, KM = 1000;
export class Plekken {
  constructor(G, poi) {
    this.G = G; this.L = []; this.g = new Map(); const add = (t, p, i) => { const q = { t, p, i, x: p.x, y: p.y, n: p.n }; this.L.push(q); const k = floor(p.x / 2000) * 1000 + floor(p.y / 2000); if (!this.g.has(k)) this.g.set(k, []); this.g.get(k).push(q); return q; };
    this.C = poi.companies.map((p, i) => add('c', p, i)); this.D = poi.depots.map((p, i) => add('d', p, i)); this.F = poi.fuel.map((p, i) => add('f', p, i)); this.S = poi.serv.map((p, i) => add(SERV[p.t], p, i));
  }
  bay(q) { return q.B ||= bayOf(this.G, q.p, q.t); }
  near(x, y, r = 300) { const o = [], a = floor(x / 2000), b = floor(y / 2000), n = Math.ceil(r / 2000); for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) for (const q of this.g.get((a + i) * 1000 + b + j) || []) { const d = hypot(q.x - x, q.y - y); if (d < r) o.push([d, q]); } return o.sort((p, q) => p[0] - q[0]).map(q => q[1]); }
  /** dichtstbijzijnde plek van een soort, zonder afstandsgrens */
  best(L, x, y, f) { let b = null, bd = 1e12; for (const q of L) { if (f && !f(q)) continue; const d = hypot(q.x - x, q.y - y); if (d < bd) { bd = d; b = q; } } return b ? { q: b, d: bd } : null; }
  /** plaats in het assenstelsel van het terrein */
  uv(B, x, y) { const dx = x - B.x, dy = y - B.y; return [dx * B.tx + dy * B.ty, dx * B.rx + dy * B.ry]; }
  /** op welk terrein staat de truck? geeft ook hoe recht hij staat (0-1) */
  op(t) { for (const q of this.near(t.x, t.y, 130)) { const B = this.bay(q), [u, v] = this.uv(B, t.x, t.y); if (u < B.yard[0] - 1 || u > B.yard[1] + 1 || v < B.yard[2] - 2.6 || v > B.yard[3] + 1) continue; let da = abs(((t.a - B.a) % PI + PI) % PI); da = min(da, PI - da); let r = max(0, 1 - da / .35); if (t.tr) { let db = abs(((t.tr.a - B.a) % PI + PI) % PI); db = min(db, PI - db); r *= max(0, 1 - db / .35); } r *= max(0, 1 - max(0, abs(v) - 1) / (B.D / 2)); return { q, B, u, v, recht: r }; } return null; }
  /** startplek op een terrein: u langs de weg, v van de weg af */
  plaats(q, u = 0, v = 0) { const B = this.bay(q); return { x: B.x + B.tx * u + B.rx * v, y: B.y + B.ty * u + B.ry * v, z: B.z + B.su * u, a: B.a }; }
  /** gebouwen en muren op een terrein: [u0, u1, v0, v1] */
  muren(q) { if (q.m) return q.m; const B = this.bay(q), H = B.D / 2, f = H + 6, L = [...B.walls]; switch (q.t) { case 'c': L.push([-31, 31, f, f + 38]); break; case 'd': L.push([-23, 23, H + 2, H + 26]); break; case 'f': L.push([-8.5, 8.5, H + 2, H + 9]); break; case 'w': L.push([-22, 18, f + 2, f + 20]); break; case 'b': L.push([-28, 28, f + 1, f + 27]); break; default: L.push([-29, 31, f + 1, f + 27]); } return q.m = L; }
}

// straal van de stam als deel van de hoogte, per soort boom (zelfde maten als in trees.js)
const STAM = [.030, .018, .0112, .040, .022, .018, 0];
/** palen langs de weg: naam, halve dikte (m), kracht waarbij ze afbreken (N) en hoeveel werk dat kost (J) */
const PAAL = [['paal', .09, 62e3, 13e3], ['bord', .05, 9e3, 900], ['licht', .10, 7e4, 16e3], ['portaal', .24, 0, 0], ['flits', .16, 38e3, 7e3], ['hecto', .05, 2.6e3, 150]];
/** gebouwen, bomen en muren in de buurt van de truck */
export class Obstakels {
  constructor(G, plek, chunks) { this.G = G; this.pk = plek; this.ch = chunks; this.L = []; this.qx = 1e9; this.qy = 1e9; this.oud = true; this.nq = []; this.S = {}; this.R = 38; }
  fris() { this.oud = true; }
  /** iets omgereden: niet meer in de weg (tot dit stuk van de kaart opnieuw geladen wordt) */
  weg(b) { b.om = 1; const r = b.ref; if (!r) return; if (b.k === 'boom') r.c.o.trees[r.n * 6 + 4] = 0; else (r.c.om ||= new Set()).add(r.n); this.oud = true; }
  _bin(c) { // huizen en muren in vakken van 50 m
    const m = new Map(), put = (x, z, q) => { const k = floor(x / 50) * 100 + floor(-z / 50); let l = m.get(k); if (!l) m.set(k, l = []); l.push(q); }, o = c.o; if (o.nBld) for (let i = 0; i < o.nBld; i++) { const x = o.bldA[i * 4], z = o.bldA[i * 4 + 2], w = o.bldB[i * 4], d = o.bldB[i * 4 + 1], a = o.bldA[i * 4 + 3], h = Math.ceil(max(w, d) / 50); const q = { x, z, a, hl: w / 2, hw: d / 2, k: 'gebouw' }; if (h < 2) put(x, z, q); else for (let u = -w / 2; u <= w / 2; u += 25) put(x + cos(a) * u, z - sin(a) * u, q); }
    const P = o.prism; if (P) { const N = P.pos.length / 3, st = P.nor.length / N; for (let i = 0; i + 1 < N;) { if (P.nor[i * st + 1] !== 0) { i++; continue; } const x0 = P.pos[i * 3], z0 = P.pos[i * 3 + 2], x1 = P.pos[i * 3 + 3], z1 = P.pos[i * 3 + 5], l = hypot(x1 - x0, z1 - z0), a = Math.atan2(-(z1 - z0), x1 - x0), n = Math.ceil(l / 24); for (let j = 0; j < n; j++) { const f = (j + .5) / n, x = x0 + (x1 - x0) * f, z = z0 + (z1 - z0) * f; put(x, z, { x, z, a, hl: l / n / 2, hw: .3, k: 'gebouw' }); } i += 4; } } return c.bin = m;
  }
  /** staat dit op een weg? dan telt het niet mee (fout in de kaartbron) */
  _weg(x, y, m = .3) { for (const q of this.G.near(x, y, 24, this.nq)) { if (q.o > 0) continue; const S = this.G.section(q.e, q.s, this.S); if (q.lat > S.lo - m && q.lat < S.hi + m) return true; } return false; }
  boxes(x, y) {
    if (!this.oud && abs(x - this.qx) < 5 && abs(y - this.qy) < 5) return this.L; this.qx = x; this.qy = y; this.oud = false; const L = this.L = [], R = this.R;
    for (const q of this.pk.near(x, y, 120)) { const B = this.pk.bay(q); for (const [a, b, c, d] of this.pk.muren(q)) { const u = (a + b) / 2, v = (c + d) / 2; L.push({ x: B.x + B.tx * u + B.rx * v, y: B.y + B.ty * u + B.ry * v, a: B.a, hl: (b - a) / 2, hw: (d - c) / 2, k: 'gebouw' }); } }
    for (const c of this.ch()) { if (c.lod) continue; const X = c.cx * KM, Y = c.cy * KM, lx = x - X, ly = y - Y; if (lx < -R || ly < -R || lx > KM + R || ly > KM + R) continue; const m = c.bin || this._bin(c); for (let i = floor((lx - R) / 50); i <= floor((lx + R) / 50); i++) for (let j = floor((ly - R) / 50); j <= floor((ly + R) / 50); j++) for (const q of m.get(i * 100 + j) || []) { const wx = X + q.x, wy = Y - q.z; if (hypot(wx - x, wy - y) > R + max(q.hl, q.hw)) continue; if (this._weg(wx, wy) || q.hw > .5 && [[1, 1], [1, -1], [-1, 1], [-1, -1]].some(([s, t]) => this._weg(wx + cos(q.a) * q.hl * s - sin(q.a) * q.hw * t, wy + sin(q.a) * q.hl * s + cos(q.a) * q.hw * t, -.2))) continue; L.push({ x: wx, y: wy, a: q.a, hl: q.hl, hw: q.hw, k: q.k }); }
      for (const p of c.o.park || []) { const wx = X + p.x, wy = Y - p.z, tr = p.m.startsWith('t:'), opl = p.m === 'curtain' || p.m === 'reefer' || p.m === 'container'; if (hypot(wx - x, wy - y) > R + 7) continue; L.push({ x: wx, y: wy, a: p.a, hl: tr ? 3 : opl ? 6.8 : 2.35, hw: opl || tr ? 1.27 : .95, k: opl ? 'oplegger' : tr ? 'gebouw' : 'wagen' }); }
      const T = c.o.trees, C = c.o.treeCells; if (T) for (let i = max(0, floor((lx - R) / 125)); i <= min(7, floor((lx + R) / 125)); i++) for (let j = max(0, floor((ly - R) / 125)); j <= min(7, floor((ly + R) / 125)); j++) for (let n = C[j * 8 + i]; n < C[j * 8 + i + 1]; n++) { const k = n * 6; if (T[k + 3] === 6 || T[k + 4] < 5) continue; const wx = X + T[k], wy = Y - T[k + 2]; if (hypot(wx - x, wy - y) > R || this._weg(wx, wy)) continue; const r = max(.08, STAM[T[k + 3]] * T[k + 4] * 1.12), d = r * 2; L.push({ x: wx, y: wy, a: 0, hl: r, hw: r, k: 'boom', p: 1, F: 1.7e6 * d * d, E: 1.05e6 * d * d, h: T[k + 4], ref: { c, n } }); }
      const Q = c.o.palen; if (Q) for (let n = 0; n < Q.length; n += 7) { if (abs(Q[n] - lx) > R || abs(-Q[n + 2] - ly) > R || c.om?.has(n)) continue; const wx = X + Q[n], wy = Y - Q[n + 2], [k, r, F, E] = PAAL[Q[n + 3]]; if (this._weg(wx, wy, .1)) continue; L.push({ x: wx, y: wy, a: 0, hl: r, hw: r, k, p: 1, F, E, h: Q[n + 4], z: Q[n + 1], ref: { c, n } }); } }
    return L;
  }
}

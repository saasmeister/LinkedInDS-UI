// Alle plekken waar je iets kunt doen (klanten, vestigingen, tankstations, service) en alles waar je tegenaan kunt rijden.
import { bayOf, SERV } from './poi.js';
import { stam } from './bomen.js';
import { WAGENS } from './wagens.js';
import { MODEL, ST, SF } from './straat.js';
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
  /** gebouwen en muren op een terrein: [u0, u1, v0, v1, 1 als er geen gat in kan vallen] */
  muren(q) { if (q.m) return q.m; const B = this.bay(q), H = B.D / 2, f = H + 6, L = [...B.walls]; switch (q.t) { case 'c': L.push([-31, 31, f, f + 38]); break; case 'd': L.push([-23, 23, H + 2, H + 26]); break; case 'f': L.push([-8.5, 8.5, H + 2, H + 9]); break; case 'w': L.push([-9, 23, 17.3, f + 14], [-26, -13, f + 1, f + 9], ...[28, 33.6, 39.2].map(u => [u - .11, u + .11, 10.9, 16.3, 1])); break; case 'b': L.push([-9, 23, 17.3, f + 22], [-31, -12, f + 1, f + 15]); break; case 'm': L.push([-40, -12, f + 1, f + 17], [-9, 23, 17.3, f + 21]); break; default: L.push([-29, 31, f + 1, f + 27]); } return q.m = L; }
}

/** palen langs de weg: naam, halve dikte (m), kracht waarbij ze afbreken (N) en hoeveel werk dat kost (J) */
const PAAL = [['paal', .09, 62e3, 13e3], ['bord', .05, 9e3, 900], ['licht', .10, 7e4, 16e3], ['portaal', .24, 0, 0], ['flits', .16, 38e3, 7e3], ['hecto', .05, 2.6e3, 150]];
/** Muur van een pand. Buiten ligt rechts van de looprichting a (nx, ny); t = langs de muur; y0 = grond, top = hoogte, soort = gebruik van het pand, c = kaartblok */
export const muur = (x, y, a, hl, y0, top, soort, pand, c = null) => ({ x, y, a, hl, y0, top, soort, pand, c, tx: cos(a), ty: sin(a), nx: sin(a), ny: -cos(a), k: Math.round(x * 10) + '_' + Math.round(y * 10) + '_' + Math.round(a * 40) });
/** Tuinmuur van een halve steen of een steen dik: twee kanten die van elkaar weten. De eerste is de hoofdkant, daar staan de gaten op */
export const tuinmuur = (x, y, a, hl, y0, top, pand, c = null, dik = .22) => { const dx = sin(a) * dik / 2, dy = -cos(a) * dik / 2, w = muur(x + dx, y + dy, a, hl, y0, top, 12, pand, c), om = muur(x - dx, y - dy, a + PI, hl, y0, top, 12, pand, c); w.dun = om.dun = dik; w.om = om; om.om = w; w.hoofd = 1; return w; };
/** gebouwen, bomen en muren in de buurt van de truck */
export class Obstakels {
  constructor(G, plek, chunks) { this.G = G; this.pk = plek; this.ch = chunks; this.L = []; this.qx = 1e9; this.qy = 1e9; this.oud = true; this.nq = []; this.S = {}; this.R = 38; this.sn = 0; }
  fris() { this.oud = true; }
  /** iets omgereden: niet meer in de weg (tot dit stuk van de kaart opnieuw geladen wordt) */
  weg(b) { b.om = 1; const r = b.ref; if (!r) return; if (b.k === 'boom') r.c.o.trees[r.n * 6 + 4] = 0; else if (r.s !== undefined) { (r.c.sw ||= new Set()).add(r.s); this.sn++; } else if (r.f !== undefined) (r.c.fw ||= new Set()).add(r.f); else (r.c.om ||= new Set()).add(r.n); this.oud = true; }
  /** de vier muren van een hal op een bedrijfsterrein; de lage muurtjes daar horen bij geen gebouw */
  _hal(q, B, a, b, c, d) { if (d - c < 2 || b - a < 2) return null; const k = [a, b, c, d].join(), M = q.ws ||= {}; return M[k] ||= [[a, c, b, c], [b, c, b, d], [b, d, a, d], [a, d, a, c]].map(([u0, v0, u1, v1]) => { const P = (u, v) => [B.x + B.tx * u + B.rx * v, B.y + B.ty * u + B.ry * v], [x0, y0] = P(u0, v0), [x1, y1] = P(u1, v1), [mx, my] = P((a + b) / 2, (c + d) / 2), h = Math.atan2(y1 - y0, x1 - x0), l = hypot(x1 - x0, y1 - y0) / 2, x = (x0 + x1) / 2, y = (y0 + y1) / 2, om = (mx - x) * sin(h) - (my - y) * cos(h) > 0; const w = muur(x, y, om ? h + PI : h, l, B.z, B.z + 7.5, 9, 'hal' + q.t + q.i); w.diep = v0 === v1 ? d - c : b - a; return w; }); }
  _bin(c) { // huizen en muren in vakken van 50 m
    const m = new Map(), put = (x, z, q) => { const k = floor(x / 50) * 100 + floor(-z / 50); let l = m.get(k); if (!l) m.set(k, l = []); l.push(q); }, P = c.o.muren;
    if (P) for (let i = 0; i < P.length; i += 7) { const x0 = P[i], z0 = P[i + 1], x1 = P[i + 2], z1 = P[i + 3], l = hypot(x1 - x0, z1 - z0); if (l < .2) continue; const a = Math.atan2(-(z1 - z0), x1 - x0), n = Math.ceil(l / 24), s = P[i + 6] % 16, pand = c.cx + '_' + c.cy + '_' + floor(P[i + 6] / 16), mx = c.cx * KM + (x0 + x1) / 2, my = c.cy * KM - (z0 + z1) / 2, w = s === 12 ? tuinmuur(mx, my, a, l / 2, P[i + 4], P[i + 5], pand, c) : muur(mx, my, a, l / 2, P[i + 4], P[i + 5], s, pand, c); for (let j = 0; j < n; j++) { const f = (j + .5) / n, x = x0 + (x1 - x0) * f, z = z0 + (z1 - z0) * f; put(x, z, { x, z, a, hl: l / n / 2, hw: w.dun ? .11 : .3, k: w.dun ? 'tuinmuur' : 'gebouw', w, ws: w.dun ? [w, w.om] : null }); } } return c.bin = m;
  }
  /** staat dit op een weg? dan telt het niet mee (fout in de kaartbron) */
  _weg(x, y, m = .3) { for (const q of this.G.near(x, y, 24, this.nq)) { if (q.o > 0) continue; const S = this.G.section(q.e, q.s, this.S); if (q.lat > S.lo - m && q.lat < S.hi + m) return true; } return false; }
  boxes(x, y) {
    if (!this.oud && abs(x - this.qx) < 5 && abs(y - this.qy) < 5) return this.L; this.qx = x; this.qy = y; this.oud = false; const L = this.L = [], R = this.R;
    for (const q of this.pk.near(x, y, 120)) { const B = this.pk.bay(q); for (const [a, b, c, d, vast] of this.pk.muren(q)) { const u = (a + b) / 2, v = (c + d) / 2; L.push({ x: B.x + B.tx * u + B.rx * v, y: B.y + B.ty * u + B.ry * v, a: B.a, hl: (b - a) / 2, hw: (d - c) / 2, k: 'gebouw', ws: vast ? null : this._hal(q, B, a, b, c, d) }); } }
    for (const c of this.ch()) { if (c.lod) continue; const X = c.cx * KM, Y = c.cy * KM, lx = x - X, ly = y - Y; if (lx < -R || ly < -R || lx > KM + R || ly > KM + R) continue; const m = c.bin || this._bin(c); for (let i = floor((lx - R) / 50); i <= floor((lx + R) / 50); i++) for (let j = floor((ly - R) / 50); j <= floor((ly + R) / 50); j++) for (const q of m.get(i * 100 + j) || []) { const wx = X + q.x, wy = Y - q.z; if (hypot(wx - x, wy - y) > R + max(q.hl, q.hw)) continue; if (this._weg(wx, wy) || q.hw > .5 && [[1, 1], [1, -1], [-1, 1], [-1, -1]].some(([s, t]) => this._weg(wx + cos(q.a) * q.hl * s - sin(q.a) * q.hw * t, wy + sin(q.a) * q.hl * s + cos(q.a) * q.hw * t, -.2))) continue; L.push({ x: wx, y: wy, a: q.a, hl: q.hl, hw: q.hw, k: q.k, w: q.w, ws: q.ws }); }
      for (const p of c.o.park || []) { if (p.weg) continue; const wx = X + p.x, wy = Y - p.z, tr = p.m.startsWith('t:'), opl = p.m === 'curtain' || p.m === 'reefer' || p.m === 'container'; if (hypot(wx - x, wy - y) > R + 7) continue; const W = WAGENS[p.m], o = W ? (W.f - W.b) / 2 : 0; L.push({ x: wx + cos(p.a) * o, y: wy + sin(p.a) * o, z: p.y, a: p.a, hl: W ? (W.f + W.b) / 2 : tr ? 3.13 : opl ? 6.81 : 2.35, hw: W ? W.w / 2 : opl || tr ? 1.27 : .95, k: opl ? 'oplegger' : 'wagen', park: { c, p } }); }
      const T = c.o.trees, C = c.o.treeCells; if (T) for (let i = max(0, floor((lx - R) / 125)); i <= min(7, floor((lx + R) / 125)); i++) for (let j = max(0, floor((ly - R) / 125)); j <= min(7, floor((ly + R) / 125)); j++) for (let n = C[j * 8 + i]; n < C[j * 8 + i + 1]; n++) { const k = n * 6; const dik = stam(T[k + 3], T[k + 4]); if (!dik || T[k + 4] < 5) continue; const wx = X + T[k], wy = Y - T[k + 2]; if (hypot(wx - x, wy - y) > R || this._weg(wx, wy)) continue; const r = max(.08, dik * 1.12), d = r * 2; L.push({ x: wx, y: wy, a: 0, hl: r, hw: r, k: 'boom', p: 1, F: 1.7e6 * d * d, E: 1.05e6 * d * d, h: T[k + 4], ref: { c, n } }); }
      const Q = c.o.palen; if (Q) for (let n = 0; n < Q.length; n += 7) { if (abs(Q[n] - lx) > R || abs(-Q[n + 2] - ly) > R || c.om?.has(n)) continue; const wx = X + Q[n], wy = Y - Q[n + 2], [k, r, F, E] = PAAL[Q[n + 3]]; if (this._weg(wx, wy, .1)) continue; L.push({ x: wx, y: wy, a: 0, hl: r, hw: r, k, p: 1, F, E, h: Q[n + 4], z: Q[n + 1], ref: { c, n } }); }
      const U = c.o.straat; if (U) for (let i = 0; i < U.length; i += ST) { if (abs(U[i + 1] - lx) > R || abs(-U[i + 3] - ly) > R || c.sw?.has(i) || U[i + 8] && U[i + 8] !== this.dag) continue; const m = MODEL[U[i]]; if (m.F) L.push({ x: X + U[i + 1], y: Y - U[i + 3], z: U[i + 2], a: U[i + 4], hl: m.hl, hw: m.hw, k: m.k, los: 1, F: m.F, E: m.E, h: m.h, ref: { c, s: i } }); }
      const B = c.o.fiets; if (B) for (let i = 0; i < B.length; i += SF) if (abs(B[i] - lx) < R && abs(-B[i + 2] - ly) < R && !c.fw?.has(i)) L.push({ x: X + B[i], y: Y - B[i + 2], z: B[i + 1], a: B[i + 3], hl: .86, hw: .20, k: 'fiets', los: 1, F: 420, E: 70, h: 1.1, ref: { c, f: i } }); }
    return L;
  }
}

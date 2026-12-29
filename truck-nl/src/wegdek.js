// Wegdek van één vak: de laag met wielsporen op de rijstroken, het dek van bruggen en tunnels, en alle strepen en pijlen.
// Rijkswegen krijgen hun strepen uit de officiële kaart; andere wegen volgens de Nederlandse richtlijnen.
import { K, HARD, ASFALT } from './grond.js';
const { floor, ceil, min, max, abs, hypot, round, sin, cos, PI } = Math, KM = 1000, clamp = (v, a, b) => v < a ? a : v > b ? b : v;

/** strepen en figuren op het wegdek */
export class Strepen {
  constructor() { this.p = []; this.o = []; this.u = []; this.d = []; this.i = []; this.n = 0; }
  _v(x, y, z, ox, oy, oz, a, b, w, t, on, per) { this.p.push(x, z, -y); this.o.push(ox * 127, oz * 127, -oy * 127, 0); this.u.push(a, b, w, t); this.d.push(on, per); return this.n++; }
  /** P = [[x, y, z, s], ...]; breedte w, streep `on` van elke `per` meter (per 0 = doorgetrokken), t = soort (0 wit, 1 groen) */
  lijn(P, w, on = 0, per = 0, t = 0) {
    const n = P.length; if (n < 2) return; let q0 = -1, q1 = -1;
    for (let i = 0; i < n; i++) { const a = P[max(0, i - 1)], b = P[min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = hypot(dx, dy) || 1, [x, y, z, s] = P[i], rz = P[i][4] || 0, v0 = this._v(x, y, z, -dy / l, dx / l, -rz, -1, s, w, t, on, per), v1 = this._v(x, y, z, dy / l, -dx / l, rz, 1, s, w, t, on, per); if (i) this.i.push(q0, q1, v1, q0, v1, v0); q0 = v0; q1 = v1; }
  }
  /** figuur in een rechthoek: hoeken A (links onder), B (rechts onder), C, D; w breed, l lang, soort t (2 rechtdoor, 3 links, 4 rechts, 5 links+rechtdoor, 6 rechts+rechtdoor, 7 haaientanden) */
  figuur(A, B, C, D, w, l, t) { const v = (p, x, y) => this._v(p[0], p[1], p[2], 0, 0, 0, x, y, w, t, l, 0), a = v(A, 0, 0), b = v(B, w, 0), c = v(C, w, l), d = v(D, 0, l); this.i.push(a, b, c, a, c, d); }
  uit() { return this.n ? { pos: new Float32Array(this.p), o: new Int8Array(this.o), u: new Float32Array(this.u), d: new Float32Array(this.d), idx: this.n > 65535 ? new Uint32Array(this.i) : new Uint16Array(this.i) } : null; }
}
class Lint {
  constructor() { this.p = []; this.no = []; this.r = []; this.q = []; this.c = []; this.i = []; this.n = 0; }
  uit() { return this.n ? { pos: new Float32Array(this.p), nor: new Int8Array(this.no), r: new Float32Array(this.r), q: new Float32Array(this.q), c: new Float32Array(this.c), idx: this.n > 65535 ? new Uint32Array(this.i) : new Uint16Array(this.i) } : null; }
}
const stijl = (G, e) => G.link[e] ? 5 : G.cls[e] === 0 ? 0 : G.lim[e] >= 100 ? 1 : G.lim[e] >= 70 ? 2 : G.lim[e] >= 60 ? 3 : 4;

/** public/map/verf.bin: geeft per vak de witte vlakken, zie tools/wegen/verf.py */
export function leesVerf(u8) {
  const b = u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength), D = new DataView(b), n = D.getUint32(0, true), M = new Map(); let o = 4 + 12 * n; for (let i = 0; i < n; i++) { const a = 4 + 12 * i, p = D.getUint32(a + 4, true), h = D.getUint32(a + 8, true); M.set(D.getUint16(a, true) + '_' + D.getUint16(a + 2, true), [o, p, h]); o += 12 * p + 2 * h; }
  return (cx, cy) => { const q = M.get(cx + '_' + cy); if (!q) return null; const [o, p, h] = q; return { n: p, x: new Uint16Array(b, o, p), y: new Uint16Array(b, o + 2 * p, p), z: new Int16Array(b, o + 4 * p, p), a: new Int16Array(b, o + 6 * p, p), d: new Int16Array(b, o + 8 * p, p), s: new Uint8Array(b, o + 10 * p, 2 * p), i: new Uint16Array(b, o + 12 * p, h) }; };
}

export class Wegdek {
  /** c = vak met c.edges (zie Builder.collect), g = Grond of null op afstand */
  constructor(G, c, g) { this.G = G; this.c = c; this.g = g; this.L = new Lint(); this.S = new Strepen(); this.o = {}; this.a = {}; this.b = {}; }
  maak(lit) {
    const { G, c, g } = this; if (g) this._dekking(); for (const E of c.edges) { E.style = stijl(G, E.e); E.lit = lit(E.e); E.t0 = G.trimC(E.e, 0); E.t1 = G.trimC(E.e, 1); if (!E.seg.length) continue; g ? this._dichtbij(E) : this._ver(E); }
    if (g) { this._officieel(); this._pijlen(); this._verf(); } c.out.road = this.L.uit(); c.out.streep = this.S.uit();
  }
  _in(x, y) { const c = this.c; return x >= c.X0 && x < c.X0 + KM && y >= c.Y0 && y < c.Y0 + KM; }
  /** plek van een punt op lat meter rechts van de lijn; op de grond volgt het het net, op een brug het dek */
  _plek(p, lat, gelegd) {
    const c = this.c, x = p.x + p.ty * lat - c.X0, y = p.y - p.tx * lat - c.Y0, o = { x, y, z: p.z + lat * p.b, nx: -p.ty * p.b, ny: p.tx * p.b, nz: 1, til: 0, lat, p }; if (gelegd && x >= 0 && y >= 0 && x <= KM && y <= KM) { const q = this.g.punt(x, y, this.o); if (q.z === q.z && abs(q.z - o.z) < 1.5) { o.z = q.z; o.nx = q.nx; o.ny = q.ny; o.nz = q.nz; } } return o;
  }
  /** soort: 0..1 plaats over de breedte van een dek, -1 zoab, -2 asfalt */
  _punt(E, o, k, vlag) { const L = this.L, G = this.G, q = o.p; L.p.push(o.x, o.z + o.til + (k < 0 ? .008 : .004), -o.y); L.no.push(o.nx * 127, o.nz * 127, -o.ny * 127, 0); L.r.push(o.lat, q.s, q.l, q.r); L.q.push(q.ml, q.mr, E.t0 > .6 ? E.t0 : -99, E.t1 > .6 ? E.len - E.t1 : 1e6); L.c.push(E.style + (E.lit ? 16 : 0) + vlag, G.aantal(E.e, q.s, 1) * this._anker(E.e, 0), G.aantal(E.e, q.s, -1) * this._anker(E.e, 1), k); return L.n++; }
  /** -1: stroken tellen vanaf de binnenkant, omdat er aan de buitenkant een bij komt of afvalt */
  _anker(e, w) { const G = this.G; if (!(G.wis[e] & 1 << w)) return 1; const a = G.tk[4 * e + w], b = G.tk[4 * e + 2 + w], k = a && b ? G.tt[2 * e] >= G.tt[2 * e + 1] ? a : b : a || b; return k & 7 ? -1 : 1; }
  _doorsnede(e, s, p) { const G = this.G; G.pos(e, s, 0, p); G.section(e, s, p); p.b = G.bank(e, s); p.s = s; return p; }
  /** op afstand: één lint over het hele asfalt, met strepen uit de shader */
  _ver(E) { const I = this.L.i; let vorig = -2, a0, a1; for (const i of E.seg) { const a = E.A[i], b = E.A[i + 1]; if (a.hi - a.lo < .3 && b.hi - b.lo < .3) continue; const v = p => { p.b = this.G.bank(E.e, p.s); return [this._punt(E, this._plek(p, p.lo), 0, 0), this._punt(E, this._plek(p, p.hi), 1, 0)]; }; if (vorig !== i - 1) [a0, a1] = v(a); const [b0, b1] = v(b); I.push(a0, a1, b1, a0, b1, b0); a0 = b0; a1 = b1; vorig = i; } }
  /** wat ligt hier: 0 zoab of 3 asfalt op de grond (dunne laag erover), 1 andere verharding (niets), 2 brug, tunnel of niet op de kaart (heel dek) */
  _soort(p) {
    if (p.f) return 2; const c = this.c, g = this.g, k = l => g.punt(clamp(p.x + p.ty * l - c.X0, 0, KM), clamp(p.y - p.tx * l - c.Y0, 0, KM), this.o).k, m = (p.l + p.r) / 2, a = k(m), b = k(p.l * .75 + p.r * .25), d = k(p.l * .25 + p.r * .75); const n = (ASFALT[a] ? 1 : 0) + (ASFALT[b] ? 1 : 0) + (ASFALT[d] ? 1 : 0); if (n === 3) return a === K.zoab ? 0 : 3; const h = (HARD[a] || a === K.zandweg ? 1 : 0) + (HARD[b] || b === K.zandweg ? 1 : 0) + (HARD[d] || d === K.zandweg ? 1 : 0); return h >= 2 ? 1 : a === K.gat || b === K.gat || d === K.gat || h === 0 ? 2 : 1;
  }
  _dichtbij(E) {
    const { G, L } = this, { e, A, seg, len } = E, t0 = E.t0 > .6 ? E.t0 : 0, t1 = E.t1 > .6 ? len - E.t1 : len; E.dek = [];
    const stuk = (s0, s1, soort) => {   // doorgaand stuk van dezelfde soort
      if (soort === 1 || s1 - s0 < .4) return; const dek = soort === 2; if (dek) E.dek.push([s0, s1]); else { s0 = max(s0, t0); s1 = min(s1, t1); if (s1 - s0 < 1) return; }
      const V = []; for (const a of A) if (a.s > s0 + .3 && a.s < s1 - .3) V.push(a.s); V.unshift(s0); V.push(s1); const S = []; for (let i = 0; i < V.length; i++) { if (i) { const n = ceil((V[i] - V[i - 1]) / 4); for (let j = 1; j < n; j++) S.push(V[i - 1] + (V[i] - V[i - 1]) * j / n); } S.push(V[i]); }
      const R = S.map(s => { const p = this._doorsnede(e, s, {}); return { p, lo: dek ? p.lo : max(p.lo + .25, p.l - .7), hi: dek ? p.hi : min(p.hi - .25, p.r + .7) }; }); const n = dek ? 1 : max(1, ceil(R.reduce((m, q) => max(m, q.hi - q.lo), 0) / 3.5));
      const V2 = R.map(q => q.hi - q.lo < 1 ? null : Array.from({ length: n + 1 }, (_, j) => this._plek(q.p, q.lo + (q.hi - q.lo) * j / n, !dek)));
      // ligt de grond halverwege iets hoger, dan gaat de laag daar mee omhoog
      if (!dek) for (let i = 1; i < V2.length; i++) if (V2[i] && V2[i - 1]) for (let j = 0; j < n; j++) { const a = V2[i - 1][j], b = V2[i - 1][j + 1], d = V2[i][j + 1], f = V2[i][j], T = (P, w) => { let x = 0, y = 0, z = 0; for (const q of P) { x += q.x / P.length; y += q.y / P.length; z += q.z / P.length; } if (x < 0 || y < 0 || x > KM || y > KM) return; const q = this.g.punt(x, y, this.o), h = min(.06, q.z - z); if (h > .002) for (const o of P) if (o.til < h * w) o.til = h * w; }; T([a, b, d, f], 1); T([a, f], 1); T([a, b], 1); T([a, d], 1); }
      const soortk = soort === 0 ? -1 : -2; let rij = null; for (const q of V2) { if (!q) { rij = null; continue; } const nw = q.map((o, j) => this._punt(E, o, dek ? j / n : soortk, 32)); if (rij) for (let j = 0; j < n; j++) L.i.push(rij[j], rij[j + 1], nw[j + 1], rij[j], nw[j + 1], nw[j]); rij = nw; }
    };
    let i = 0; while (i < seg.length) {   // aaneengesloten stukken binnen dit vak
      let j = i; while (j + 1 < seg.length && seg[j + 1] === seg[j] + 1) j++; const a = A[seg[i]].s, b = A[seg[j] + 1].s; i = j + 1; const S = [a]; for (let s = ceil(a / 4) * 4; s < b; s += 4) if (s > a + .5 && s < b - .5) S.push(s); S.push(b); const wat = s => this._soort(this._doorsnede(e, clamp(s, a + .02, b - .02), this.b)); let s0 = a, k = wat(a);
      for (let m = 1; m < S.length; m++) { const q = wat(S[m]); if (q === k) continue; let u = S[m - 1], v = S[m]; while (v - u > .15) { const h = (u + v) / 2; wat(h) === k ? u = h : v = h; } if (v - s0 > .3) stuk(max(0, s0 - (k === 2 ? 2 : 0)), min(len, v + (k === 2 ? 2 : 0)), k); s0 = u; k = q; } stuk(max(0, s0 - (k === 2 && s0 > a ? 2 : 0)), b, k);
    }
    this._strepen(E);
  }
  /** ligt hier al een zebrapad van de officiële kaart? */
  _zebra(x, y) { const v = this.c.verf; if (!v) return false; for (let i = 0; i < v.n; i++) if (v.s[2 * i + 1] === 2 && abs(v.x[i] / 50 - x) < 9 && abs(v.y[i] / 50 - y) < 9) return true; return false; }
  /** witte vlakken: verdrijvingsvlakken, puntstukken en zebrapaden van rijkswegen */
  _verf() { const v = this.c.verf, S = this.S; if (!v) return; const m = new Int32Array(v.n); for (let i = 0; i < v.n; i++) { const x = v.x[i] / 50, y = v.y[i] / 50; m[i] = S._v(x, y, this._hoogte(x, y, v.z[i] / 10) + .002, 0, 0, 1, v.a[i] / 100, v.d[i] / 100, v.s[2 * i] / 10, 8 + v.s[2 * i + 1], 0, 0); } for (const j of v.i) S.i.push(m[j]); }
  // ---------- strepen ----------
  /** hoogte van een punt op het wegdek: op een brug het dek, anders de grond */
  _hoogte(x, y, z0) { const c = this.c, H = this.g.H, X = clamp(x, .01, KM - .01), Y = clamp(y, .01, KM - .01); if (z0 !== undefined) { const h = H.bij(c.X0 + X, c.Y0 + Y, z0); if (H.f) return h + .004; } const o = this.g.punt(X, Y, this.o); return o.z === o.z ? o.z : z0 ?? H.z(c.X0 + X, c.Y0 + Y); }
  /** na _hoogte: ligt dit punt los op gras, een dak of water, zonder verharding binnen een halve meter? */
  _los(x, y) { const o = this.o, g = this.g; if (g.H.f) return false; const k = (a, b) => { const c = g.punt(clamp(a, .01, KM - .01), clamp(b, .01, KM - .01), o).k; return HARD[c] || c === K.gat || c === K.kunstwerk; }; return !(k(x, y) || k(x + .5, y) || k(x - .5, y) || k(x, y + .5) || k(x, y - .5)); }
  /** waar liggen officiële strepen? raster van 8 m */
  _dekking() { const D = this.D = new Map(), v = this.g.v?.L; if (!v) return; let k = 0, m = 0; for (let i = 0; i < v.n; i++) { const t = v.k[i], n = v.c[i]; for (let j = 0; j < n; j++, k++) { const z = t < 10 ? v.z[m++] / 10 : 0; if (t > 3) continue; const x = v.x[k] / 50, y = v.y[k] / 50; let f = 1; if (j) { const px = v.x[k - 1] / 50, py = v.y[k - 1] / 50; f = max(1, ceil(hypot(x - px, y - py) / 5)); for (let q = 1; q < f; q++) this._zet(D, px + (x - px) * q / f, py + (y - py) * q / f, z); } this._zet(D, x, y, z); } } }
  _zet(D, x, y, z) { const q = floor(x / 8) * 512 + floor(y / 8); let a = D.get(q); if (!a) D.set(q, a = []); a.push(x, y, z); }
  _heeft(p) { const c = this.c, D = this.D; if (!D.size) return false; const m = (p.lo + p.hi) / 2, x = p.x + p.ty * m - c.X0, y = p.y - p.tx * m - c.Y0, r = (p.hi - p.lo) / 2 + 3, i = floor(x / 8), j = floor(y / 8), n = ceil(r / 8); for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) { const L = D.get((i + a) * 512 + j + b); if (L) for (let k = 0; k < L.length; k += 3) { const dx = L[k] + c.X0 - p.x, dy = L[k + 1] + c.Y0 - p.y, lat = dx * p.ty - dy * p.tx, s = dx * p.tx + dy * p.ty; if (abs(s) < 5 && lat > p.lo - .5 && lat < p.hi + .5 && abs(L[k + 2] - p.z) < 1.6) return true; } } return false; }
  _strepen(E) {
    const { G } = this, { e, A, seg, len, style } = E, nF = G.nF[e], nB = G.nB[e], twee = !G.ow[e]; if (G.lim[e] <= 30 && style === 4) return this._dwars(E, null); const a = max(A[seg[0]].s, E.t0 > .6 ? E.t0 + .5 : 0), b = min(A[seg[seg.length - 1] + 1].s, E.t1 > .6 ? len - E.t1 - .5 : len), q = {}; if (b - a < 2) return this._dwars(E, null);
    // stukken zonder officiële strepen; korte gaten tellen niet mee
    const N = max(1, ceil((b - a) / 6)), vrij = []; for (let i = 0; i <= N; i++) { const p = this._doorsnede(e, a + (b - a) * i / N, q); vrij.push(!this._heeft(p) && this._in(p.x, p.y) && this._soort(p) !== 1); } let i = 0; const T = E.eigen = []; while (i <= N) { if (!vrij[i]) { i++; continue; } let j = i; while (j < N && vrij[j + 1]) j++; if (j - i >= 5 || i === 0 || j === N) T.push([a + (b - a) * i / N, a + (b - a) * j / N]); i = j + 1; }
    for (const [s0, s1] of T) {
      if (s1 - s0 < 3) continue; const S = []; const n = max(1, ceil((s1 - s0) / 5)); for (let k = 0; k <= n; k++) S.push(s0 + (s1 - s0) * k / n);
      const streep = (f, w, on, per, t) => { let P = []; for (const s of S) { const p = this._doorsnede(e, s, q), l = f(p); if (l === null) { this.S.lijn(P, w, on, per, t); P = []; continue; } const x = p.x + p.ty * l - this.c.X0, y = p.y - p.tx * l - this.c.Y0, z = p.f ? p.z + l * p.b + .004 : this._hoogte(x, y, p.z + l * p.b); P.push([x, y, z, s, p.b]); } this.S.lijn(P, w, on, per, t); };
      const st = style, snel = st < 2 || st === 5, kant = snel ? .18 : .12, breed = p => p.r - p.l, rR = p => min(p.r + .02, p.hi - .12), rL = p => max(p.l - .02, p.lo + .12);
      if (st !== 4) { const [on, per] = snel ? [0, 0] : st === 2 ? [3, 6] : [1, 4]; streep(rR, kant, on, per, 0); streep(rL, kant, on, per, 0); }
      const [on, per] = st === 4 ? [1, 4] : [3, 12]; for (const d of [1, -1]) for (let k = 1; k < (d > 0 ? nF : nB); k++) streep(p => min(G.deel(e, p.s, d, k - 1), G.deel(e, p.s, d, k)) < .45 ? null : G.grens(e, p.s, k, d), snel ? .15 : .10, on, per, 0);
      if (twee && nF && nB && st !== 3) { const m = p => (p.ml + p.mr) / 2, los = p => p.mr - p.ml > .5; if (st < 2) { streep(p => los(p) ? p.ml : m(p) - .28, .15, 0, 0, 0); streep(p => los(p) ? p.mr : m(p) + .28, .15, 0, 0, 0); streep(p => los(p) ? null : m(p), .30, 0, 0, 1); } else if (st === 2 || st === 5) { const h = (e * 7919 % 100) / 100 < .55, [o, r] = h ? [0, 0] : [3, 6]; streep(p => los(p) ? p.ml : m(p) - .16, .11, o, r, 0); streep(p => los(p) ? p.mr : m(p) + .16, .11, o, r, 0); } else streep(p => los(p) || breed(p) < 5.3 ? null : m(p), .10, nF + nB > 2 ? 0 : 3, nF + nB > 2 ? 0 : 6, 0); }
    }
    this._dwars(E);
  }
  /** stopstrepen, haaientanden, zebrapaden en pijlen op deze weg */
  _dwars(E) {
    const { G, c } = this, { e } = E, q = {}, eigen = !this.D.size || E.eigen?.length; const plek = (s, lat) => { const p = this._doorsnede(e, clamp(s, 0, E.len), q), x = p.x + p.ty * lat - c.X0, y = p.y - p.tx * lat - c.Y0; return [x, y, p.f ? p.z + lat * p.b + .004 : this._hoogte(x, y, p.z + lat * p.b), 0]; };
    const vier = (s, l0, l1, L, d, t) => { const a = d > 0 ? [l0, l1] : [l1, l0]; this.S.figuur(plek(s, a[0]), plek(s, a[1]), plek(s + d * L, a[1]), plek(s + d * L, a[0]), abs(l1 - l0), L, t); };
    for (const f of G.feats.get(e) || []) { const s = f.type === 0 ? G.stopS(e, f.dir) : f.s, p = this._doorsnede(e, s, {}); if (!this._in(p.x, p.y) || this._heeft(p) || p.f) continue; const l0 = f.dir > 0 ? p.mr + .1 : p.l + .1, l1 = f.dir > 0 ? p.r - .1 : p.ml - .1; if (l1 - l0 < 1.5) continue; if (f.type === 0) this.S.lijn([plek(s + f.dir * .15, l0), plek(s + f.dir * .15, (l0 + l1) / 2), plek(s + f.dir * .15, l1)], .3); else vier(s, l0, l1, .7, f.dir, 7);
      if (f.type === 0 && eigen) { const n = G.nl(e, f.dir), T = G.turns(e, f.dir); for (let i = 0; i < n; i++) { const b = T?.[i] ?? (n > 1 ? i === 0 ? 4 : i === n - 1 ? 1 : 2 : 0), t = b & 2 ? b & 1 ? 5 : b & 4 ? 6 : 2 : b & 1 ? 3 : b & 4 ? 4 : 0; if (t) for (const d of [14, 38]) { const s1 = s - f.dir * d; if (s1 < 7 || s1 > E.len - 7) continue; const l = G.laneLat(e, i, s1, f.dir); if (this._soort(this._doorsnede(e, s1, q)) !== 1) vier(s1, l - .72, l + .72, 5, f.dir, t); } } } }
    for (const f of G.extra.get(e) || []) if (f.type === 3) { const p = this._doorsnede(e, f.s, {}); if (!this._in(p.x, p.y) || p.f || this._zebra(p.x - this.c.X0, p.y - this.c.Y0)) continue; const n = floor((p.hi - p.lo) / 1), o = (p.hi - p.lo - n + .5) / 2; for (let i = 0; i < n; i++) { const l = p.lo + o + i + .25; this.S.lijn([plek(f.s - 2, l), plek(f.s, l), plek(f.s + 2, l)], .5); } }
  }
  /** strepen uit de officiële kaart, op de hoogte waar ze echt liggen */
  _officieel() {
    const v = this.g.v?.L; if (!v) return; let k = 0, m = 0; const MAAT = { 1: [.17, 0, 0], 2: [.15, 3, 12], 3: [.45, 3, 6] };
    for (let i = 0; i < v.n; i++) {
      const t = v.k[i], n = v.c[i], k0 = k, m0 = m; k += n; if (t < 10) m += n; if (t > 4) continue; const Z = j => v.z[m0 + j] / 10, X = j => v.x[k0 + j] / 50, Y = j => v.y[k0 + j] / 50;
      if (t === 4) { for (let j = 1; j < n; j++) { const x0 = X(j - 1), y0 = Y(j - 1), dx = X(j) - x0, dy = Y(j) - y0, l = hypot(dx, dy); if (l < .4) continue; const ux = dx / l, uy = dy / l, P = (a, b) => { const x = x0 + ux * a - uy * b, y = y0 + uy * a + ux * b; return [x, y, this._hoogte(x, y, Z(j))]; }; this.S.figuur(P(0, 0), P(l, 0), P(l, .7), P(0, .7), l, .7, 7); } continue; }
      // komt een streep naast een tunnel of viaduct op een andere laag terecht, dan stopt hij
      const [w, on, per] = MAAT[t]; let P = []; const punt = (x, y, z, s) => { const h = this._hoogte(x, y, z), u = P[P.length - 1], los = this.g.H.f ? abs(h - z) > 1.2 : this._los(x, y); if (los || u && abs(h - u[2]) > .6 + .12 * hypot(x - u[0], y - u[1])) { this.S.lijn(P, w, on, per); P = []; } if (!los) P.push([x, y, h, s]); }; let s = v.s[i] / 10; for (let j = 0; j < n; j++) { const x = X(j), y = Y(j), z = Z(j); if (j) { const px = X(j - 1), py = Y(j - 1), pz = Z(j - 1), l = hypot(x - px, y - py), f = ceil(l / 6); for (let q = 1; q < f; q++) { const a = px + (x - px) * q / f, b = py + (y - py) * q / f; punt(a, b, pz + (z - pz) * q / f, s + l * q / f); } s += l; } punt(x, y, z, s); } this.S.lijn(P, w, on, per);
    }
  }
  _pijlen() {
    const v = this.g.v?.P; if (!v) return; const S = { 20: 3, 21: 2, 22: 4, 23: 5, 24: 6, 25: 3, 26: 4 }; let m = 0; for (let i = 0; i < v.n; i++) { const t = v.k[i], z = t >= 20 ? v.z[m++] / 10 : 0; if (!S[t]) continue; const x = v.x[i] / 50, y = v.y[i] / 50, a = v.a[i] / 256 * 2 * PI, ux = sin(a), uy = cos(a), P = (b, l) => { const X = x + ux * l + uy * b, Y = y + uy * l - ux * b; return [X, Y, this._hoogte(X, Y, z)]; }, Q = [P(-.8, -3.75), P(.8, -3.75), P(.8, 3.75), P(-.8, 3.75)]; if (!this._los(x, y) && Q.every(q => abs(q[2] - Q[0][2]) < 1.2)) this.S.figuur(...Q, 1.6, 7.5, S[t]); }
  }
}

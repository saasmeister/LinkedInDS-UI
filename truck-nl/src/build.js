// Bouwt één vierkante kilometer Nederland uit de kaartdata. Draait in een worker.
// Lokale coördinaten: x = oost (0..1000), y = hoogte (NAP), z = -noord (-1000..0).
import { ShapeUtils, Vector2 } from 'three';
import { gunzip } from './graph.js';
import { poiParts, bayOf, SERV } from './poi.js';
import { drawSigns } from './signs.js';
import { Grond, K } from './grond.js';
import { gebied, losUit, lees, VELD } from './vlak.js';
import { Wegdek, leesVerf } from './wegdek.js';
import { Kunstwerk } from './kunstwerk.js';
import { boomsoort } from './bomen.js';

export const KM = 1000;
const hash = (a, b = 0, c = 0) => { let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 2147483647); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
export { hash };
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

// ---------- vaste objecten (beton, staal, borden) ----------
export class Solid {
  constructor() { this.p = []; this.n = []; this.c = []; this.m = []; this.i = []; this.k = 0; }
  v(x, y, z, nx, ny, nz, c, m, ao = 255) { this.p.push(x, y, z); this.n.push(nx * 127, ny * 127, nz * 127, 0); this.c.push(c[0], c[1], c[2], ao); this.m.push(m); return this.k++; }
  quad(a, b, c, d, col, m = 0, ao0 = 255, ao1 = 255) {   // tegen de klok in, gezien vanaf de zichtbare kant
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const k = this.v(a[0], a[1], a[2], nx, ny, nz, col, m, ao0); this.v(b[0], b[1], b[2], nx, ny, nz, col, m, ao0); this.v(c[0], c[1], c[2], nx, ny, nz, col, m, ao1); this.v(d[0], d[1], d[2], nx, ny, nz, col, m, ao1); this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  /** blok: midden van het grondvlak op (x,y,z), a = RD-hoek van de lengteas */
  box(x, y, z, a, l, w, h, col, m = 0, bottom = false) {
    const ca = Math.cos(a), sa = Math.sin(a), P = (u, v, t) => [x + ca * u + sa * v, y + t, z - sa * u + ca * v], L = l / 2, W = w / 2; // u vooruit, v rechts
    const A = P(-L, -W, 0), B = P(-L, W, 0), C = P(L, W, 0), D = P(L, -W, 0), E = P(-L, -W, h), F = P(-L, W, h), G = P(L, W, h), H = P(L, -W, h);
    this.quad(A, B, F, E, col, m, 200); this.quad(B, C, G, F, col, m, 200); this.quad(C, D, H, G, col, m, 200); this.quad(D, A, E, H, col, m, 200); this.quad(E, F, G, H, col, m); if (bottom) this.quad(D, C, B, A, col, m, 140, 140);
  }
  cyl(x, y, z, r0, r1, h, n, col, m = 0, cap = true, y1 = null) {
    const b = this.k; for (let i = 0; i <= n; i++) { const t = i / n * Math.PI * 2, c = Math.cos(t), s = Math.sin(t); this.v(x + c * r0, y, z + s * r0, c, 0, s, col, m, 200); this.v(x + c * r1, y + h, z + s * r1, c, 0, s, col, m); }
    for (let i = 0; i < n; i++) { const k = b + 2 * i; this.i.push(k, k + 1, k + 3, k, k + 3, k + 2); }
    if (cap) { const q = this.v(x, y1 ?? y + h, z, 0, 1, 0, col, m), f = this.k; for (let i = 0; i <= n; i++) { const t = i / n * Math.PI * 2; this.v(x + Math.cos(t) * r1, y + h, z + Math.sin(t) * r1, 0, 1, 0, col, m); } for (let i = 0; i < n; i++) this.i.push(q, f + i + 1, f + i); }
  }
  /** staaf tussen twee punten */
  bar(a, b, t, col, m = 0) {
    let dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2]; const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l; let ux = Math.abs(dy) > .9 ? 1 : 0, uy = Math.abs(dy) > .9 ? 0 : 1, uz = 0; let rx = dy * uz - dz * uy, ry = dz * ux - dx * uz, rz = dx * uy - dy * ux; let q = Math.hypot(rx, ry, rz); rx *= t / 2 / q; ry *= t / 2 / q; rz *= t / 2 / q; ux = ry * dz - rz * dy; uy = rz * dx - rx * dz; uz = rx * dy - ry * dx;
    const C = (p, s, v) => [p[0] + rx * s + ux * v, p[1] + ry * s + uy * v, p[2] + rz * s + uz * v], S = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (let i = 0; i < 4; i++) { const p = S[i], r = S[(i + 1) % 4]; this.quad(C(a, ...r), C(a, ...p), C(b, ...p), C(b, ...r), col, m); }
  }
  out() { return this.k ? { pos: new Float32Array(this.p), nor: new Int8Array(this.n), col: new Uint8Array(this.c), m: new Uint8Array(this.m), idx: this.k > 65535 ? new Uint32Array(this.i) : new Uint16Array(this.i) } : null; }
}
const CON = [168, 165, 158], CON2 = [140, 138, 133], STEEL = [170, 176, 180], DARK = [60, 63, 66], WHITE = [235, 236, 236], BLUE = [0, 63, 135], ROOF = [95, 97, 100];

// ---------- regio's uitpakken ----------
export function decodeRegion(u8, rx, ry) {
  const h = new Uint32Array(u8.buffer, u8.byteOffset, 12); if (h[0] !== 0x4e4c5231) throw new Error('regiobestand onleesbaar');
  const [, nP, nR, nRP, nL, nLP, nB, nPr, nPP, nT, nLa, nPt] = h; let o = u8.byteOffset + 48; const B = u8.buffer;
  const U = n => { const a = new Uint16Array(B, o, n); o += 2 * n; return a; }, u = n => { const a = new Uint8Array(B, o, n); o += n; return a; };
  const r = { rx, ry, x0: rx * 10000 - 100, y0: 300000 + ry * 10000 - 100 }; const Q = .2;
  const un = (len, x, y) => { const st = new Uint32Array(len.length + 1), X = new Float32Array(x.length), Y = new Float32Array(x.length); let k = 0; for (let i = 0; i < len.length; i++) { st[i] = k; let a = 0, b = 0; for (let j = 0; j < len[i]; j++, k++) { a = (a + x[k]) & 0xffff; b = (b + y[k]) & 0xffff; X[k] = a * Q; Y[k] = b * Q; } } st[len.length] = k; return { st, X, Y }; };
  const prc = U(nP); r.rings = un(U(nR), U(nRP), U(nRP)); r.lines = un(U(nL), U(nLP), U(nLP)); r.bx = U(nB); r.by = U(nB); r.bw = U(nB); r.bd = U(nB); r.prism = un(U(nPr), U(nPP), U(nPP)); r.tx = U(nT); r.ty = U(nT); r.lx = U(nLa); r.ly = U(nLa); r.px = U(nPt); r.py = U(nPt);
  r.pt = u(nP); r.lt = u(nL); r.lw = u(nL); r.ba = u(nB); r.bh = u(nB); r.bt = u(nB); r.prt = u(nPr); r.prh = u(nPr); r.tk = u(nT); r.ptt = u(nPt); r.pth = u(nPt); r.ptr = u(nPt);
  // omhullenden per vlak/lijn en index per vierkante kilometer
  r.prs = new Uint32Array(nP + 1); for (let i = 0; i < nP; i++) r.prs[i + 1] = r.prs[i] + prc[i];
  const bb = (g, a, b) => { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (let k = g.st[a]; k < g.st[b]; k++) { const x = g.X[k], y = g.Y[k]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } return [x0, y0, x1, y1]; };
  const cells = () => Array.from({ length: 100 }, () => []), put = (C, b, i, m = 30) => { const i0 = clamp(Math.floor((b[0] - 100 - m) / KM), 0, 9), i1 = clamp(Math.floor((b[2] - 100 + m) / KM), 0, 9), j0 = clamp(Math.floor((b[1] - 100 - m) / KM), 0, 9), j1 = clamp(Math.floor((b[3] - 100 + m) / KM), 0, 9); for (let j = j0; j <= j1; j++) for (let q = i0; q <= i1; q++) C[j * 10 + q].push(i); };
  r.cP = cells(); for (let i = 0; i < nP; i++) put(r.cP, bb(r.rings, r.prs[i], r.prs[i] + 1), i); r.cL = cells(); for (let i = 0; i < nL; i++) put(r.cL, bb(r.lines, i, i + 1), i);
  const one = (C, x, y, n, get) => { for (let i = 0; i < n; i++) { const c = clamp(Math.floor((y(i) - 100) / KM), 0, 9) * 10 + clamp(Math.floor((x(i) - 100) / KM), 0, 9); C[c].push(i); } return C; };
  r.cB = one(cells(), i => r.bx[i] * Q, i => r.by[i] * Q, nB); r.cPr = one(cells(), i => r.prism.X[r.prism.st[i]], i => r.prism.Y[r.prism.st[i]], nPr); r.cT = one(cells(), i => r.tx[i] * Q, i => r.ty[i] * Q, nT); r.cLa = one(cells(), i => r.lx[i] * Q, i => r.ly[i] * Q, nLa); r.cPt = one(cells(), i => r.px[i] * Q, i => r.py[i] * Q, nPt);
  return r;
}

/** waar bomen mogen staan volgens de officiële kaart */
const GROEI = new Uint8Array(64); for (const k of ['buiten', 'berm', 'gras', 'perk', 'bos', 'naaldbos', 'weiland', 'akker', 'ruig', 'erf', 'tuin', 'oever']) GROEI[K[k]] = 1;

export class Builder {
  /** load(k): oude kaartregio, vload(k): officiële kaart per 10 x 10 km (of null) */
  constructor(graph, poi, list, load, canvas, vload) { this.g = graph; this.poi = poi; this.list = new Set(list); this.load = load; this.vload = vload; this.canvas = canvas; this.reg = new Map(); this.vreg = new Map(); this.pois = new Map();
    const add = (p, t) => { const k = `${Math.floor(p.x / KM)}_${Math.floor(p.y / KM)}`; let a = this.pois.get(k); if (!a) this.pois.set(k, a = []); a.push([p, t]); };
    for (const c of poi.companies) add(c, 'c'); for (const c of poi.depots) add(c, 'd'); for (const c of poi.fuel) add(c, 'f'); for (const c of poi.serv || []) add(c, SERV[c.t]);
  }
  async region(rx, ry) {
    const k = `${rx}_${ry}`; if (!this.list.has(k)) return null; let r = this.reg.get(k); if (!r) { r = this.load(k).then(gunzip).then(u => decodeRegion(u.byteOffset & 3 ? u.slice() : u, rx, ry)); this.reg.set(k, r); if (this.reg.size > 6) this.reg.delete(this.reg.keys().next().value); } else { this.reg.delete(k); this.reg.set(k, r); }
    try { return await r; } catch (e) { this.reg.delete(k); throw e; }
  }
  /** officiële kaart van één vierkante kilometer: grenzen tussen soorten grond, hoogtes, strepen, lantaarns, bomen */
  async vak(cx, cy) {
    if (!this.vload) return null; const rx = Math.floor(cx / 10), ry = Math.floor((cy - 300) / 10), k = `${rx}_${ry}`; let r = this.vreg.get(k); if (r === undefined) { r = this.vload(k).then(b => b && b.byteLength > 808 && new DataView(b).getUint32(0, true) === 0x314B4156 ? gebied(b) : null).catch(() => { this.vreg.delete(k); return null; }); this.vreg.set(k, r); if (this.vreg.size > 8) this.vreg.delete(this.vreg.keys().next().value); } else { this.vreg.delete(k); this.vreg.set(k, r); }
    const g = await r, u = g?.vak((cy - 300 - ry * 10) * 10 + cx - rx * 10); return u?.length ? lees(await losUit(u)) : null;
  }
  async chunk(cx, cy, lod) {
    const X0 = cx * KM, Y0 = cy * KM, [R, v, verf] = await Promise.all([this.region(Math.floor(X0 / 10000), Math.floor((Y0 - 300000) / 10000)), this.vak(cx, cy), lod || !this.verf ? null : this.verf.then(f => f(cx, cy))]); const c = { cx, cy, lod, X0, Y0, R, v, verf, ci: R ? (cy - 300 - R.ry * 10) * 10 + (cx - R.rx * 10) : 0, tr: [] };
    c.S = new Solid(); c.La = []; c.pl = []; c.out = { cx, cy, lod, signs: [], lights: [], gantries: [], park: [], tr: c.tr, y0: 1e9, y1: -1e9 }; c.near = (this.pois.get(`${cx}_${cy}`) || []);
    c.around = []; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) c.around.push(...(this.pois.get(`${cx + i}_${cy + j}`) || [])); c.bays = c.around.map(([p, t]) => this.bay(p, t));
    // de ondergrond: één net van driehoeken met op elke plek de echte hoogte en soort
    const G = this.g, g = c.g = new Grond(G, v, X0, Y0, lod, c.bays, lod ? null : this.panden(c)); c.h = (x, y) => x >= X0 && y >= Y0 && x <= X0 + KM && y <= Y0 + KM ? g.z(x - X0, y - Y0) : G.ground(x, y); const Z = g.V.Z; for (let i = 0; i < Z.length; i++) { const z = Z[i]; if (z < c.out.y0) c.out.y0 = z; if (z > c.out.y1) c.out.y1 = z; }
    this.collect(c); this.splat(c); const kw = c.kw = new Kunstwerk(G, c, g, c.S), B = g.beeld(lod ? null : (...a) => kw.rand(...a)); c.out.vlak = B.vlak; c.out.land = B.land; c.out.meer = B.water; this.water(c);
    const wd = c.wd = new Wegdek(G, c, lod ? null : g); wd.maak(e => this.lit(e)); for (const E of c.edges) if (E.seg.length) kw.weg(E); if (!lod) kw.lijnen();
    this.buildings(c); this.lines(c); this.points(c); if (!lod) this.furniture(c); for (const [p, t] of c.near) this.site(c, p, t); if (c.erf) c.out.erf = new Float32Array(c.erf); if (c.La.length) c.out.lamps = new Float32Array(c.La); if (c.pl.length) c.out.palen = new Float32Array(c.pl); this.plants(c);
    if (!lod) { c.out.rails = new Float32Array(kw.rails); const { X, Y, v: V, t: N, S, Z } = g.V; c.out.vloer = { X, Y, v: V, t: N, S, Z }; }
    c.out.solid = c.S.out(); const T = c.tr; for (const k of ['vlak', 'land', 'meer', 'road', 'streep', 'solid', 'prism', 'water', 'vloer']) if (c.out[k]) for (const a of Object.values(c.out[k])) if (a?.buffer) T.push(a.buffer); for (const k of ['bldA', 'bldB', 'trees', 'treeCells', 'wires', 'turbines', 'lamps', 'rails', 'palen']) if (c.out[k]?.buffer) T.push(c.out[k].buffer);
    if (c.out.signs.length) { const s = drawSigns(c.out.signs, this.canvas, lod, this.firm); c.out.sign = s; T.push(s.img, s.pos.buffer, s.uv.buffer, s.nor.buffer, s.idx.buffer); } delete c.out.signs; delete c.out.tr; return [c.out, T];
  }
  L(c, x, y) { return [x - c.X0, c.Y0 - y]; }   // RD -> lokaal x,z

  // ---------- doorsneden van alle wegen in dit blok ----------
  /** middelpunten van panden met hun oppervlak: [x, y, m2, soort: 0 huis, 1 bedrijf, 2 flat of school] */
  panden(c) { const R = c.R, Q = .2, L = [], srt = (t, m) => t === 1 || t === 0 || t === 9 ? (m < 900 ? 0 : 1) : t === 2 || t === 8 || t === 10 ? 2 : m < 160 ? 0 : 1; if (!R) return L; for (const i of R.cB[c.ci]) { const m = R.bw[i] * R.bd[i] / 100, t = R.bt[i]; L.push([R.bx[i] * Q + R.x0, R.by[i] * Q + R.y0, m, srt(t, m)]); } const g = R.prism; for (const i of R.cPr[c.ci]) { let a = 0, mx = 0, my = 0, n = g.st[i + 1] - g.st[i]; for (let j = g.st[i], k = g.st[i + 1] - 1; j < g.st[i + 1]; k = j++) { a += g.X[k] * g.Y[j] - g.X[j] * g.Y[k]; mx += g.X[j] / n; my += g.Y[j] / n; } a = Math.abs(a) / 2; const t = R.prt[i]; L.push([mx + R.x0, my + R.y0, a, srt(t, a)]); } return L; }
  collect(c) {
    const G = this.g, m = 40, X1 = c.X0 + KM, Y1 = c.Y0 + KM; c.edges = [];
    for (const e of G.edgesIn(c.X0 - m, c.Y0 - m, X1 + m, Y1 + m)) {
      if (c.lod && G.cls[e] === 3 && G.len[e] < 60) continue;
      const L = G.line(e), len = L.s[L.n - 1]; let ss = Array.from(L.s); const add = v => { if (v > .4 && v < len - .4) ss.push(v); }; add(G.trimC(e, 0)); add(len - G.trimC(e, 1));
      // knippen op de rand van het vak, dan sluiten buren precies aan
      for (let i = 1; i < L.n; i++) for (const [P, r] of [[L.x, c.X0], [L.x, X1], [L.y, c.Y0], [L.y, Y1]]) if ((P[i - 1] - r) * (P[i] - r) < 0) add(L.s[i - 1] + (L.s[i] - L.s[i - 1]) * (r - P[i - 1]) / (P[i] - P[i - 1]));
      ss.sort((a, b) => a - b); ss = ss.filter((v, i) => !i || v - ss[i - 1] > .02 || i === ss.length - 1);
      const A = []; for (const s of ss) { const p = G.pos(e, s, 0, {}); G.section(e, s, p); p.e = e; p.s = s; if (p.f) { p.hi = Math.max(p.hi, p.r + .6); p.lo = Math.min(p.lo, p.l - .6); } p.g = G.ground(p.x, p.y); p.h = p.z - p.g; A.push(p); }
      const seg = []; for (let i = 0; i + 1 < A.length; i++) { const x = (A[i].x + A[i + 1].x) / 2, y = (A[i].y + A[i + 1].y) / 2; if (x >= c.X0 && x < X1 && y >= c.Y0 && y < Y1) seg.push(i); }
      c.edges.push({ e, A, seg, len });
    }
  }
  // ---------- bodemkaart: twee kleine schilderijen met wat waar ligt ----------
  splat(c) {
    const N = c.lod ? 192 : 640, k = N / KM, a = this.canvas(N, N), b = this.canvas(N, N), p = a.getContext('2d', { alpha: false, willReadFrequently: true }), q = b.getContext('2d', { alpha: false, willReadFrequently: true });
    p.fillStyle = q.fillStyle = '#000'; p.fillRect(0, 0, N, N); q.fillRect(0, 0, N, N); p.lineJoin = q.lineJoin = 'round'; const R = c.R; const G = this.g;
    if (R) {
      const ox = R.x0 - c.X0, oy = c.Y0 + KM - R.y0, g = R.rings; c.poly = [];
      const path = (P, i) => { const t = new P(); for (let r = R.prs[i]; r < R.prs[i + 1]; r++) { for (let j = g.st[r]; j < g.st[r + 1]; j++) { const x = (g.X[j] + ox) * k, y = (oy - g.Y[j]) * k; j === g.st[r] ? t.moveTo(x, y) : t.lineTo(x, y); } t.closePath(); } return t; };
      const id = (i, an) => `rgb(0,${Math.min(255, i * 16 + an)},0)`, Pt = this.Path || Path2D;
      for (const i of R.cP[c.ci]) {
        const t = R.pt[i], r = R.prs[i], j = g.st[r], h = hash(Math.round(g.X[j] * 5) + R.rx * 77777, Math.round(g.Y[j] * 5) + R.ry * 55555, 7), P = path(Pt, i); let v = 0, an = 0;
        if (t === 3 || t === 12) { // rijrichting van het gewas: langste zijde
          let bl = 0; for (let m = j; m + 1 < g.st[r + 1]; m++) { const dx = g.X[m + 1] - g.X[m], dy = g.Y[m + 1] - g.Y[m], l = dx * dx + dy * dy; if (l > bl) { bl = l; an = Math.atan2(dy, dx); } } an = Math.round((an + 2 * Math.PI) % Math.PI / Math.PI * 16) & 15;
          v = t === 12 ? 12 : this.crop(R.x0 + g.X[j], R.y0 + g.Y[j], h);
        } else v = { 4: 10, 5: 11, 6: 6, 7: 7, 8: 8, 9: 9, 13: 13, 14: 14 }[t] || 0;
        if (t === 10 || t === 11) { p.fillStyle = '#000'; q.fillStyle = '#f00'; p.fill(P, 'evenodd'); q.fill(P, 'evenodd'); continue; }
        if (t === 1 || t === 2) { p.fillStyle = '#0f0'; q.fillStyle = id(t === 2 ? 1 : 0, 0); } else { p.fillStyle = '#f00'; q.fillStyle = id(v, an); }
        p.fill(P, 'evenodd'); q.fill(P, 'evenodd');
        if (t === 3) { p.strokeStyle = '#000'; p.lineWidth = Math.max(1.2, 3.4 * k); p.stroke(P); }   // graskant om elke akker
      }
      // sloten en vaarten
      const l = R.lines; for (const i of R.cL[c.ci]) { const t = R.lt[i]; if (t !== 10 && t !== 11 && t !== 23) continue; const P = new Pt(); for (let j = l.st[i]; j < l.st[i + 1]; j++) { const x = (l.X[j] + ox) * k, y = (oy - l.Y[j]) * k; j === l.st[i] ? P.moveTo(x, y) : P.lineTo(x, y); } if (t === 23) { p.strokeStyle = '#000'; p.lineWidth = 9 * k; p.stroke(P); continue; } p.strokeStyle = '#000'; q.strokeStyle = '#f00'; p.lineWidth = q.lineWidth = Math.max(1.1, (t === 10 ? 7 : 3.1) * k); p.stroke(P); q.stroke(P); }
    }
    // bermen langs de weg: gemaaid gras; verdiepte wegen: gat in het maaiveld
    const XY = (P, lat) => [(P.x + P.ty * lat - c.X0) * k, (c.Y0 + KM - P.y + P.tx * lat) * k];
    const band = (A, i, f0, f1) => { const [a0, b0] = XY(A[i], f0(A[i])), [a1, b1] = XY(A[i + 1], f0(A[i + 1])), [a2, b2] = XY(A[i + 1], f1(A[i + 1])), [a3, b3] = XY(A[i], f1(A[i])); return [a0, b0, a1, b1, a2, b2, a3, b3]; };
    const fill = (x, L, s) => { x.fillStyle = s; x.beginPath(); for (const v of L) { x.moveTo(v[0], v[1]); x.lineTo(v[2], v[3]); x.lineTo(v[4], v[5]); x.lineTo(v[6], v[7]); x.closePath(); } x.fill('nonzero'); };
    const ka = c.lod ? null : c.g.kaart(N); c.ka = ka; if (!c.v || c.lod) { const G1 = []; for (const { e, A } of c.edges) for (let i = 0, br = G.cls[e] ? 4.5 : G.link[e] ? 7 : 10; i + 1 < A.length; i++) { if (A[i].f) continue; G1.push(band(A, i, p => p.lo - br, p => p.hi + br)); } fill(p, G1, '#000'); }
    for (const [s, t] of c.around) { const B = this.bay(s, t), W = (u, v) => [(B.x + B.tx * u + B.rx * v - c.X0) * k, (c.Y0 + KM - B.y - B.ty * u - B.ry * v) * k], yd = B.yard, C = [W(yd[0], yd[2]), W(yd[1], yd[2]), W(yd[1], yd[3]), W(yd[0], yd[3])]; for (const [x, s2] of [[p, '#00f'], [q, id0(15)]]) { x.fillStyle = s2; x.beginPath(); C.forEach((v, i) => i ? x.lineTo(...v) : x.moveTo(...v)); x.closePath(); x.fill(); } }
    const ia = p.getImageData(0, 0, N, N), ib = q.getImageData(0, 0, N, N), pa = ia.data, pb = ib.data; c.N = N; c.k = k; c.pa = pa; c.pb = pb;
    if (ka) { // binnen de officiële kaart: geen getekende sloten; soort begroeiing uit de kaart
      const zet = (i, a, b, g) => { pa[i] = a; pa[i + 1] = b; pb[i + 1] = g; }; for (let m = 0; m < ka.length; m++) { const s = ka[m]; if (s === K.buiten) continue; const i = 4 * m; pb[i] = 0; if (pa[i + 2] > 128) continue; if (s === K.akker) { if (pa[i] < 128 || pb[i + 1] >> 4 > 5) zet(i, 255, 0, 64); } else if (s === K.bos) zet(i, 0, 255, 0); else if (s === K.naaldbos) zet(i, 0, 255, 16); else if (s === K.perk) zet(i, 255, 0, 128); else if (s === K.ruig) zet(i, 255, 0, 160); else zet(i, 0, 0, 0); } }
    { const [ta, tb] = this.schoon(ia, ib, ka, N, p); p.putImageData(ta, 0, 0); q.putImageData(tb, 0, 0); }
    // bezet: wegen, gebouwen, spoor, terreinen - daar groeit niets
    const M = c.lod ? 200 : 500, km = M / KM, o = this.canvas(M, M), w = o.getContext('2d', { alpha: false, willReadFrequently: true }); w.fillStyle = '#000'; w.fillRect(0, 0, M, M); w.fillStyle = w.strokeStyle = '#f00'; w.beginPath();
    for (const { A } of c.edges) for (let i = 0; i + 1 < A.length; i++) { if (A[i].f === 2) continue; const v = band(A, i, p => p.lo - .4, p => p.hi + .4), f = km / k; w.moveTo(v[0] * f, v[1] * f); w.lineTo(v[2] * f, v[3] * f); w.lineTo(v[4] * f, v[5] * f); w.lineTo(v[6] * f, v[7] * f); w.closePath(); }
    w.fill('nonzero');
    // groen kanaal: vrije zone langs snelwegen, daar staan geen bomen waarvan de kroon boven de rijbaan hangt
    w.globalCompositeOperation = 'lighter'; w.fillStyle = '#0f0'; w.beginPath(); for (const { e, A } of c.edges) { if (G.cls[e]) continue; const br = G.link[e] ? 6 : 8.5; for (let i = 0; i + 1 < A.length; i++) { if (A[i].f === 2) continue; const v = band(A, i, p => p.lo - br, p => p.hi + br), f = km / k; w.moveTo(v[0] * f, v[1] * f); w.lineTo(v[2] * f, v[3] * f); w.lineTo(v[4] * f, v[5] * f); w.lineTo(v[6] * f, v[7] * f); w.closePath(); } } w.fill('nonzero'); w.fillStyle = '#f00';
    w.lineWidth = Math.max(1, 1.2 * km);
    if (R) { const Q = .2; w.beginPath(); for (const i of R.cB[c.ci]) { const x = R.bx[i] * Q + R.x0 - c.X0, y = c.Y0 + KM - (R.by[i] * Q + R.y0), t = R.ba[i] / 256 * Math.PI, u = R.bw[i] / 20 + 1.2, v = R.bd[i] / 20 + 1.2, ca = Math.cos(t), sa = -Math.sin(t); w.moveTo((x + ca * u - sa * v) * km, (y + sa * u + ca * v) * km); w.lineTo((x + ca * u + sa * v) * km, (y + sa * u - ca * v) * km); w.lineTo((x - ca * u + sa * v) * km, (y - sa * u - ca * v) * km); w.lineTo((x - ca * u - sa * v) * km, (y - sa * u + ca * v) * km); w.closePath(); } for (const i of R.cPr[c.ci]) { const g = R.prism; for (let j = g.st[i]; j < g.st[i + 1]; j++) { const x = (g.X[j] + R.x0 - c.X0) * km, y = (c.Y0 + KM - g.Y[j] - R.y0) * km; j === g.st[i] ? w.moveTo(x, y) : w.lineTo(x, y); } w.closePath(); } w.fill('nonzero'); const l = R.lines; w.lineWidth = 7 * km; w.beginPath(); for (const i of R.cL[c.ci]) if (R.lt[i] === 23) for (let j = l.st[i]; j < l.st[i + 1]; j++) { const x = (l.X[j] + R.x0 - c.X0) * km, y = (c.Y0 + KM - l.Y[j] - R.y0) * km; j === l.st[i] ? w.moveTo(x, y) : w.lineTo(x, y); } w.stroke(); }
    c.M = M; c.km = km; const oc = w.getImageData(0, 0, M, M).data; const gro = ka ? (x, y) => GROEI[ka[clamp(Math.floor((KM - y) * k), 0, N - 1) * N + clamp(Math.floor(x * k), 0, N - 1)]] : () => 1; c.kaart = ka ? (x, y) => ka[clamp(Math.floor((KM - y) * k), 0, N - 1) * N + clamp(Math.floor(x * k), 0, N - 1)] : () => K.buiten; c.occ = (x, y) => { const i = Math.floor(x * km), j = Math.floor((KM - y) * km); return i < 0 || j < 0 || i >= M || j >= M ? 1 : oc[(j * M + i) * 4] > 60 || !gro(x, y); }; c.vrij = (x, y) => oc[(clamp(Math.floor((KM - y) * km), 0, M - 1) * M + clamp(Math.floor(x * km), 0, M - 1)) * 4 + 1] > 60;
    c.at = (x, y) => { const i = clamp(Math.floor(x * k), 0, N - 1), j = clamp(Math.floor((KM - y) * k), 0, N - 1); return (j * N + i) * 4; };
    let wet = false; for (let i = 0; i < c.pb.length; i += 4) if (c.pb[i] > 120) { wet = true; break; } c.wet = wet;
    if (a.transferToImageBitmap) { c.out.splat = [a.transferToImageBitmap(), b.transferToImageBitmap()]; c.tr.push(...c.out.splat); } else c.out.splat = null;
  }
  /**
   * Schone versie van de bodemkaart om te tekenen. Op de rand van twee kleuren zit een mengkleur en die zou een heel ander gewas
   * betekenen; daar krijgt een pixel het gewas van zijn buurman. Hetzelfde voor alles wat al op de officiële kaart staat.
   */
  schoon(ia, ib, ka, N, cx) {
    const A = cx.createImageData(N, N), B = cx.createImageData(N, N), a = A.data, b = B.data, n = N * N, vol = new Uint8Array(n), id = new Uint8Array(n), open = [], D = [-1, 1, -N, N]; a.set(ia.data); b.set(ib.data);   // vol = alles onbekend, id = gewas onbekend
    for (let i = 0, j = 0; i < n; i++, j += 4) { if (ka && ka[i] !== K.buiten && !VELD[ka[i]] && a[j + 2] < 128) { vol[i] = id[i] = 1; a[j] = a[j + 1] = b[j + 1] = 0; } else if (a[j] < 250 && a[j + 1] < 250 && a[j + 2] < 250) { id[i] = 1; b[j + 1] = 0; } if (id[i]) open.push(i); }
    for (let r = 0; r < 3; r++) { const nu = []; for (const i of open) if (id[i]) for (const d of D) { const m = i + d; if (m >= 0 && m < n && !id[m]) { nu.push(i, m); break; } } for (let q = 0; q < nu.length; q += 2) { const i = nu[q], j = 4 * i, k = 4 * nu[q + 1]; b[j + 1] = b[k + 1]; if (vol[i]) { a[j] = a[k]; a[j + 1] = a[k + 1]; a[j + 2] = a[k + 2]; } id[i] = 0; } }
    return [A, B];
  }
  crop(x, y, h) {
    const tulip = (x > 86000 && x < 101000 && y > 462000 && y < 486000) || (x > 172000 && x < 192000 && y > 512000 && y < 538000) || (x > 104000 && x < 120000 && y > 527000 && y < 556000) || (x > 155000 && x < 172000 && y > 495000 && y < 515000); if (tulip && h < .42) return 5;
    const klei = (x > 143000 && x < 190000 && y > 475000 && y < 540000) || (x < 85000 && y < 425000) || (y > 580000); const zand = x > 130000 && y < 430000; h = tulip ? (h - .42) / .58 : h;
    return zand ? (h < .5 ? 2 : h < .68 ? 3 : h < .84 ? 4 : 1) : klei ? (h < .36 ? 1 : h < .74 ? 3 : h < .9 ? 4 : 2) : (h < .3 ? 1 : h < .55 ? 3 : h < .8 ? 2 : 4);
  }
  /** water buiten de officiële kaart: een vlak onder het landschap, zichtbaar waar de bodemkaart water heeft */
  water(c) { if (!c.wet) return; const m = c.lod ? 5 : 10, q = KM / m, V = [], J = [], F = c.g.F; for (let j = 0; j <= m; j++) for (let i = 0; i <= m; i++) { let h = F.h[Math.min(100, Math.round(j * q / 10)) * 101 + Math.min(100, Math.round(i * q / 10))]; V.push(i * q, h - .85, -j * q); } for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { const a = j * (m + 1) + i; J.push(a, a + 1, a + m + 2, a, a + m + 2, a + m + 1); } c.out.water = { pos: new Float32Array(V), idx: new Uint16Array(J) }; }
  lit(e) { const G = this.g; return G.cls[e] === 0 ? (G.lanes[e] >= 3 || G.link[e]) && hash(G.refId(e), 3) < .75 : G.lim[e] <= 50 || (G.cls[e] === 1 && hash(e, 5) < .3); }
  // ---------- gebouwen ----------
  buildings(c) {
    const R = c.R; if (!R) return; const Q = .2, A = [], B = [], G = this.g; const bays = c.bays, free = (x, y, r) => { for (const b of bays) { const u = (x - b.x) * b.tx + (y - b.y) * b.ty, v = (x - b.x) * b.rx + (y - b.y) * b.ry; if (u > b.site[0] - r && u < b.site[1] + r && v > b.site[2] - r && v < b.site[3] + r) return false; } return true; };
    // gebouwen staan nooit op een rijstrook, ook niet als de weg nieuwer is dan de gebouwenkaart
    const H = c.g.H, inweg = (x, y, w, d, a, h) => { const ca = Math.cos(a), sa = Math.sin(a), z = c.h(x, y), nu = Math.max(2, Math.ceil(w / 1.5)), nv = Math.max(2, Math.ceil(d / 1.5)); for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const u = (i / nu - .5) * w, v = (j / nv - .5) * d; if (H.raak(x + ca * u - sa * v, y + sa * u + ca * v, z - 4.3, z + h, -.3, true)) return true; } return false; };
    const HGT = [6, 8, 14, 9, 13, 7, 7, 5.5, 16, 3, 11, 9]; const wm = []; for (let i = 0; i < R.px.length; i++) if (R.ptt[i] === 1) { const x = R.px[i] * Q + R.x0, y = R.py[i] * Q + R.y0; if (x > c.X0 - 20 && x < c.X0 + KM + 20 && y > c.Y0 - 20 && y < c.Y0 + KM + 20) wm.push([x, y]); } const voet = (x, y) => wm.some(([a, b]) => Math.hypot(a - x, b - y) < 13);
    for (const i of R.cB[c.ci]) { const x = R.bx[i] * Q + R.x0, y = R.by[i] * Q + R.y0, w = R.bw[i] / 10, d = R.bd[i] / 10, t = R.bt[i], s = hash(R.bx[i], R.by[i], t); if (c.lod && w * d < 120 && s > .35) continue; let h = R.bh[i] / 2; if (h < 2) h = HGT[t] * (.85 + s * .4); if (!free(x, y, Math.min(w, d) * .4) || voet(x, y) || inweg(x, y, w, d, R.ba[i] / 256 * Math.PI, h)) continue; const [lx, lz] = this.L(c, x, y); A.push(lx, c.h(x, y) - .15, lz, R.ba[i] / 256 * Math.PI); B.push(w, d, h, t + s * .99); }
    c.out.bldA = new Float32Array(A); c.out.bldB = new Float32Array(B); c.out.nBld = A.length / 4;
    // grote panden met hun echte plattegrond
    const P = [], N = [], U = [], T = [], I = []; let n = 0; const g = R.prism; const v = (x, y, z, nx, ny, nz, a, b, t, s, h) => { P.push(x, y, z); N.push(nx * 127, ny * 127, nz * 127, 0); U.push(a, b); T.push(t, s, h, 0); return n++; };
    for (const i of R.cPr[c.ci]) { let pts = []; for (let j = g.st[i]; j < g.st[i + 1]; j++) pts.push([g.X[j] + R.x0 - c.X0, g.Y[j] + R.y0 - c.Y0]); if (pts.length < 3) continue; let ar = 0, mx = 0, my = 0; for (let j = 0; j < pts.length; j++) { const a = pts[j], b = pts[(j + 1) % pts.length]; ar += a[0] * b[1] - b[0] * a[1]; mx += a[0]; my += a[1]; } mx /= pts.length; my /= pts.length; if (!free(mx + c.X0, my + c.Y0, 0) || voet(mx + c.X0, my + c.Y0)) continue; if (ar < 0) pts.reverse();
      const t = R.prt[i], s = hash(pts[0][0] * 5, pts[0][1] * 5, i), h = Math.max(R.prh[i] / 2, 0) < 2.5 ? HGT[t] * (.85 + s * .4) : R.prh[i] / 2, y = c.h(mx + c.X0, my + c.Y0) - .2; if (pts.some((a, j) => { const b = pts[(j + 1) % pts.length], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]))); for (let q = 0; q < n; q++) if (H.raak(a[0] + (b[0] - a[0]) * q / n + c.X0, a[1] + (b[1] - a[1]) * q / n + c.Y0, y - 4.3, y + h, -.3, true)) return true; return false; })) continue; let u = 0;
      for (let j = 0; j < pts.length; j++) { const a = pts[j], b = pts[(j + 1) % pts.length], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy); if (l < .3) continue; const nx = dy / l, nz = dx / l, k = v(a[0], y, -a[1], nx, 0, nz, u, 0, t, s, h); v(b[0], y, -b[1], nx, 0, nz, u + l, 0, t, s, h); v(b[0], y + h, -b[1], nx, 0, nz, u + l, h, t, s, h); v(a[0], y + h, -a[1], nx, 0, nz, u, h, t, s, h); I.push(k, k + 1, k + 2, k, k + 2, k + 3); u += l; }
      const f = ShapeUtils.triangulateShape(pts.map(p => new Vector2(p[0], p[1])), []), k = n; for (const p of pts) v(p[0], y + h, -p[1], 0, 1, 0, p[0], p[1], t + 32, s, h); for (const q of f) I.push(k + q[0], k + q[1], k + q[2]); c.out.y1 = Math.max(c.out.y1, y + h); }
    if (n) c.out.prism = { pos: new Float32Array(P), nor: new Int8Array(N), u: new Float32Array(U), b: new Float32Array(T), idx: n > 65535 ? new Uint32Array(I) : new Uint16Array(I) };
  }
  // ---------- spoor, geluidsschermen, hoogspanning ----------
  lines(c) {
    const R = c.R, S = c.S, W = []; if (!R) return; const l = R.lines; c.rows = [];
    for (const i of R.cL[c.ci]) { const t = R.lt[i], a = l.st[i], b = l.st[i + 1];
      if (t === 41) { for (let j = a; j + 1 < b; j++) { const p = [l.X[j] + R.x0, l.Y[j] + R.y0], q = [l.X[j + 1] + R.x0, l.Y[j + 1] + R.y0], mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2; if (mx < c.X0 || mx >= c.X0 + KM || my < c.Y0 || my >= c.Y0 + KM) continue; const L = Math.hypot(q[0] - p[0], q[1] - p[1]); if (L < 60 || L > 700) continue; const h = clamp(R.lw[i] || 40, 24, 60), rx = (q[1] - p[1]) / L, ry = -(q[0] - p[0]) / L, g0 = c.h(...p), g1 = c.h(...q), N = c.lod ? 5 : 10; for (const [o, y] of [[-7.5, .62], [7.5, .62], [-5.6, .8], [5.6, .8], [-9, .62], [9, .62], [0, 1]]) { let u = null; for (let k = 0; k <= N; k++) { const f = k / N, [x, z] = this.L(c, p[0] + (q[0] - p[0]) * f + rx * o, p[1] + (q[1] - p[1]) * f + ry * o), yy = g0 + (g1 - g0) * f + h * y - (y < 1 ? L * L / 26000 : L * L / 40000) * 4 * f * (1 - f); if (u) W.push(...u, x, yy, z); u = [x, yy, z]; } } } continue; }
      if (t === 30) { c.rows.push([a, b]); continue; }
      if (t === 40 && !c.lod) { const h = clamp((R.lw[i] || 8) / 2, 2.5, 7); let u = null, w = 0; for (let j = a; j < b; j++) { const x = l.X[j] + R.x0, y = l.Y[j] + R.y0; if (u) { const mx = (u[0] + x) / 2, my = (u[1] + y) / 2; if (mx >= c.X0 && mx < c.X0 + KM && my >= c.Y0 && my < c.Y0 + KM) this.wall(c, u, [x, y], h, w); w += Math.hypot(x - u[0], y - u[1]); } u = [x, y]; } continue; }
      if (t === 23 && !c.lod) { let u = null; for (let j = a; j < b; j++) { const q = [l.X[j] + R.x0, l.Y[j] + R.y0]; if (u) this.rail(c, u, q); u = q; } }
    }
    if (W.length) c.out.wires = new Float32Array(W);
  }
  wall(c, p, q, h, off) { const S = c.S, L = Math.hypot(q[0] - p[0], q[1] - p[1]), an = Math.atan2(q[1] - p[1], q[0] - p[0]), n = Math.max(1, Math.round(L / 4)); for (let i = 0; i < n; i++) { const f = (i + .5) / n, x = p[0] + (q[0] - p[0]) * f, y = p[1] + (q[1] - p[1]) * f, [a, b] = this.L(c, x, y), g = c.h(x, y) - .3, s = hash(Math.round(off / 40), 9) > .5; S.box(a, g, b, an, L / n - .16, .14, h * .72, s ? [122, 132, 104] : [150, 128, 104], 5); S.box(a, g + h * .72, b, an, L / n - .16, .06, h * .28 + .3, [176, 200, 204], 3); const [u, v] = this.L(c, p[0] + (q[0] - p[0]) * i / n, p[1] + (q[1] - p[1]) * i / n); S.box(u, g, v, an, .18, .24, h + .35, DARK, 1); } }
  rail(c, p, q) { const S = c.S, L = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.ceil(L / 60)); for (let i = 0; i < n; i++) { const A = [p[0] + (q[0] - p[0]) * i / n, p[1] + (q[1] - p[1]) * i / n], B = [p[0] + (q[0] - p[0]) * (i + 1) / n, p[1] + (q[1] - p[1]) * (i + 1) / n], mx = (A[0] + B[0]) / 2, my = (A[1] + B[1]) / 2; if (mx < c.X0 || mx >= c.X0 + KM || my < c.Y0 || my >= c.Y0 + KM) continue; const l = L / n, rx = (B[1] - A[1]) / l, ry = -(B[0] - A[0]) / l, g0 = c.h(...A), g1 = c.h(...B), V = (P, g, o, y) => { const [x, z] = this.L(c, P[0] + rx * o, P[1] + ry * o); return [x, g + y, z]; }, st = (o0, y0, o1, y1, col, m) => S.quad(V(A, g0, o0, y0), V(A, g0, o1, y1), V(B, g1, o1, y1), V(B, g1, o0, y0), col, m); st(-3, -.1, -1.7, .28, [120, 112, 104], 8); st(-1.7, .28, 1.7, .28, [120, 112, 104], 8); st(1.7, .28, 3, -.1, [120, 112, 104], 8); for (const o of [-.72, .72]) { st(o - .035, .44, o + .035, .44, [150, 146, 142], 1); st(o + .035, .44, o + .035, .28, [98, 74, 58], 1); st(o - .035, .28, o - .035, .44, [98, 74, 58], 1); } } }
  // ---------- windmolens, masten, tanks ----------
  points(c) {
    const R = c.R, S = c.S, T = []; if (!R) return; const Q = .2;
    for (const i of R.cPt[c.ci]) { const X = R.px[i] * Q + R.x0, Y = R.py[i] * Q + R.y0, t = R.ptt[i], h = R.pth[i], r = R.ptr[i] / 2, [x, z] = this.L(c, X, Y), g = c.h(X, Y) - .4; c.out.y1 = Math.max(c.out.y1, g + h + (t === 1 ? r : 0));
      if (t === 1) { const H = Math.max(h, 40), rr = Math.max(r, 18); S.cyl(x, g, z, H * .024 + .6, H * .012 + .4, H, c.lod ? 8 : 16, WHITE, 0, false); T.push(x, g + H, z, rr, hash(i, 3), H); }
      else if (t === 2) this.pylon(c, x, g, z, clamp(h || 40, 24, 60), R.ptr[i] / 120 * Math.PI);
      else if (t === 3) { const H = Math.max(h, 28); S.cyl(x, g, z, 3.4, 3, H * .72, 14, [160, 92, 74], 5, false); S.cyl(x, g + H * .7, z, 3.2, 6, H * .06, 14, [160, 92, 74], 5, false); S.cyl(x, g + H * .76, z, 6, 6, H * .16, 14, [168, 98, 78], 5, false); S.cyl(x, g + H * .92, z, 6.3, 1, H * .08, 14, DARK, 0); }
      else if (t === 4) { const H = Math.max(h, 30); if (c.lod && H < 60) continue; S.cyl(x, g, z, H > 80 ? 3.5 : .5, H > 80 ? 1.6 : .25, H, 8, H > 80 ? CON : STEEL, H > 80 ? 0 : 1); if (H <= 80) for (let k = 0; k < 3; k++) S.box(x + Math.cos(k * 2.1) * .7, g + H - 3.5, z + Math.sin(k * 2.1) * .7, -k * 2.1, .2, .35, 2.4, WHITE); }
      else if (t === 5) { const H = Math.max(h, 40), rr = Math.max(r, 14); S.cyl(x, g, z, rr, rr * .62, H * .7, 24, CON, 0, false); S.cyl(x, g + H * .7, z, rr * .62, rr * .7, H * .3, 24, CON, 0, false); }
      else if (t === 6) { const rr = Math.max(r, 3), H = clamp(h || rr * .9, 5, 22); if (c.lod && rr < 9) continue; S.cyl(x, g, z, rr, rr, H, c.lod ? 10 : 22, hash(i, 1) > .3 ? [214, 216, 214] : [190, 198, 190], 9, true, g + H + rr * .12); }
      else if (t === 7) { const H = clamp(h || 12, 7, 45), rr = Math.max(r, 1.8); if (c.lod && H < 18) continue; S.cyl(x, g, z, rr, rr, H * .9, 12, [196, 200, 198], 9, false); S.cyl(x, g + H * .9, z, rr, .3, H * .1, 12, [176, 180, 178], 1); } }
    if (T.length) c.out.turbines = new Float32Array(T);
  }
  pylon(c, x, y, z, h, a) { const S = c.S, ca = Math.cos(a), sa = Math.sin(a), P = (u, v, t) => [x + ca * u + sa * v, y + t, z - sa * u + ca * v], col = [150, 158, 160], b = h * .11, w = h * .035, t = c.lod ? .34 : .24; const L = [[0, b], [.32, b * .55], [.6, w], [1, .25]]; for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) for (let k = 0; k < 3; k++) S.bar(P(i * L[k][1], j * L[k][1], L[k][0] * h), P(i * L[k + 1][1], j * L[k + 1][1], L[k + 1][0] * h), t, col, 1);
    if (!c.lod) for (let k = 0; k < 6; k++) { const f0 = k / 10, f1 = (k + 1) / 10, W = f => f < .32 ? b + (b * .55 - b) * f / .32 : b * .55 + (w - b * .55) * (f - .32) / .28; for (const s of [-1, 1]) { S.bar(P(-W(f0), s * W(f0), f0 * h), P(W(f1), s * W(f1), f1 * h), .12, col, 1); S.bar(P(W(f0), s * W(f0), f0 * h), P(-W(f1), s * W(f1), f1 * h), .12, col, 1); S.bar(P(s * W(f0), -W(f0), f0 * h), P(s * W(f1), W(f1), f1 * h), .12, col, 1); } }
    for (const [f, o] of [[.65, 9.2], [.83, 5.8]]) for (const s of [-1, 1]) { S.bar(P(0, 0, f * h + 1.1), P(0, s * o, f * h), t * .8, col, 1); S.bar(P(0, 0, f * h - .6), P(0, s * o, f * h), t * .8, col, 1); } }
  // ---------- lantaarns, borden, portalen, verkeerslichten ----------
  /** lantaarnpalen en portalen die op de officiële kaart staan */
  palen(c) {
    const P = c.v?.P, L = [], M = []; if (!P) return { L, M }; let m = 0; const G = this.g, zien = new Map(), o = {}, erf = (c.around || []).map(([s, t]) => this.bay(s, t)).filter(B => B.yard), opErf = (x, y) => erf.some(B => { const dx = x - B.x, dy = y - B.y, u = dx * B.tx + dy * B.ty, v = dx * B.rx + dy * B.ry, Y = B.yard; return u > Y[0] - .5 && u < Y[1] + .5 && v > Y[2] - .5 && v < Y[3] + .5; }); for (let i = 0; i < P.n; i++) {
      const t = P.k[i], z = t >= 20 ? P.z[m++] / 10 : null; if (t !== 1 && t !== 32 && t !== 31) continue; const lx = P.x[i] / 50, ly = P.y[i] / 50, x = c.X0 + lx, y = c.Y0 + ly; if (lx < 0 || ly < 0 || lx >= KM || ly >= KM || t !== 31 && (opErf(x, y) || c.g.H.rijstrook(x, y, c.h(x, y), -.2))) continue; // niet op de rijbaan en niet midden op een bedrijfsterrein
      if (t !== 31) { const q = Math.round(lx / 3) * 512 + Math.round(ly / 3); let dub = false; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) if (zien.has(q + a * 512 + b)) dub = true; if (dub) continue; zien.set(q, 1); }
      const g = c.h(x, y), N = G.near(x, y, t === 31 ? 30 : 18, []).filter(q => q.o < 3 && Math.abs(q.z - (z ?? g)) < (t === 31 ? 12 : 4)).map(q => { G.section(q.e, q.s, o); return { ...q, lo: o.lo, hi: o.hi, d: Math.max(q.lat - o.hi, o.lo - q.lat, 0) }; }).sort((a, b) => a.d - b.d); if (t === 31) { if (N[0] && N[0].d < 2 && z - N[0].z > 4) M.push({ e: N[0].e, s: N[0].s }); } else L.push({ x, y, lx, ly, z: N[0]?.f === 1 && N[0].d < 1.5 && z !== null && Math.abs(z - N[0].z) < 2 ? N[0].z : g, N });
    } return { L, M };
  }
  furniture(c) {
    const G = this.g, S = c.S, La = c.La, R = c.R, kw = c.kw; const at = (e, s, lat) => { const p = G.pos(e, s, lat, {}); p.in = p.x >= c.X0 && p.x < c.X0 + KM && p.y >= c.Y0 && p.y < c.Y0 + KM; [p.lx, p.lz] = this.L(c, p.x, p.y); p.a = Math.atan2(p.ty, p.tx); return p; };
    const staat = (x, y, z, k, h, i0) => c.pl.push(x, y, z, k, h, i0, S.i.length); // losse palen: die kunnen omvallen
    const pole = (x, y, z, h, a, arm, col = STEEL, dubbel) => { const i0 = S.i.length; S.cyl(x, y - .3, z, .1, .06, h + .3, 9, col, 1, false); for (const w of dubbel ? [a, a + Math.PI] : [a]) { const ca = Math.sin(w) * arm, sa = Math.cos(w) * arm; if (arm > .4) S.bar([x, y + h, z], [x + ca, y + h + .25, z + sa], .08, col, 1); S.box(x + ca, y + h + .18, z + sa, w, .32, .8, .12, DARK, 1); S.box(x + ca, y + h + .165, z + sa, w, .24, .62, .02, [255, 236, 200], 2, true); La.push(x + ca, y + h + .1, z + sa, h); } staat(x, y, z, 0, h, i0); };
    const { L: echt, M: portaal } = this.palen(c), vak = new Map(); for (const q of echt) { const k = Math.floor(q.lx / 50) * 32 + Math.floor(q.ly / 50); vak.set(k, 1); const w = q.N[0]; if (!w || w.d > 9) { pole(q.lx, q.z, -q.ly, 4.6, hash(q.lx, q.ly) * 6, 0); continue; }
      const cls = G.cls[w.e], lim = G.lim[w.e], h = cls === 0 ? 12.5 : lim >= 70 ? 10 : lim >= 50 ? 8 : 6, a0 = Math.atan2(w.ty, w.tx), u = q.N.find(b => b.e !== w.e && b.d < 7 && b.d > 0 && ((b.lat > 0) !== (w.lat > 0)) === (b.tx * w.tx + b.ty * w.ty > 0)); pole(q.lx, q.z, -q.ly, h, w.lat > 0 ? a0 + Math.PI : a0, cls === 0 ? 2.4 : lim >= 50 ? 1.6 : .8, STEEL, cls <= 1 && u && w.d > .3); }
    const lampen = (x, y) => { const i = Math.floor((x - c.X0) / 50), j = Math.floor((y - c.Y0) / 50); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) if (vak.has((i + a) * 32 + j + b)) return true; return false; };
    for (const E of c.edges) {
      const { e, A, lit, style, t0, t1, len } = E, cls = G.cls[e], ow = G.ow[e], link = G.link[e], mw = cls === 0 && !link, dtb = c.wd.D?.size && !E.eigen?.length;
      if (lit && !dtb) { const st = mw ? 55 : 36, H = mw ? 11.5 : style === 4 ? 7.2 : 9; for (let s = st / 2; s < len; s += st) { if (s < t0 || s > len - t1) continue; const p = at(e, s, 0); if (!p.in || p.f === 2 || lampen(p.x, p.y)) continue; G.section(e, s, p); const sd = mw || link ? 1 : (Math.round(s / st) & 1 ? 1 : -1); if (kw.buur(e, p, sd)) continue; const lat = sd > 0 ? p.hi + (style === 4 ? 2.25 : 1.1) : p.lo - (style === 4 ? 2.25 : 1.1), q = at(e, s, lat); pole(q.lx, p.f ? p.z : c.h(q.x, q.y), q.lz, H, p.a + (sd > 0 ? Math.PI : 0), style === 4 ? 1.6 : 2.4); } }
      const rd = (d) => { if (ow && d < 0) return; const s0 = d > 0 ? 0 : len, side = d; const spot = (k, off = 1.2) => { const s = s0 + d * k; if (s < 1 || s > len - 1) return null; const p = at(e, s, 0); if (!p.in || p.f) return null; G.section(e, s, p); if (kw.buur(e, p, side)) return null; const lat = side > 0 ? p.hi + off + (style === 4 ? 1.2 : 0) : p.lo - off - (style === 4 ? 1.2 : 0), q = at(e, s, lat); q.z = c.h(q.x, q.y); q.a = d > 0 ? p.a : p.a + Math.PI; return q; };
        // snelheidsbord waar de limiet verandert
        const pr = G.contC(e, d > 0 ? 0 : 1), pl = pr < 0 ? 0 : G.lim[pr >> 1]; if (pl !== G.lim[e] && len > 45 && (cls < 2 || G.lim[e] !== 50)) { const q = spot(Math.min(18, len * .3)); if (q) { const i0 = S.i.length; S.cyl(q.lx, q.z - .4, q.lz, .04, .04, 3, 6, STEEL, 1, false); staat(q.lx, q.z, q.lz, 1, 2.9, i0); c.out.signs.push({ k: 'lim', v: G.lim[e], x: q.lx, y: q.z + 2.3, z: q.lz, a: q.a, r: mw ? .52 : .4 }); } }
        // reflectorpaaltjes en hectometerbordjes
        if (cls <= 1 || style === 2) for (let s = 50; s < len - 20; s += 50) { const q = spot(s, .75); if (!q) continue; const i0 = S.i.length; S.box(q.lx, q.z - .3, q.lz, q.a, .06, .13, 1.15, WHITE); S.box(q.lx, q.z + .62, q.lz, q.a, .075, .1, .14, [210, 40, 30], 10); if (mw && s % 100 === 0) { S.box(q.lx, q.z + .84, q.lz, q.a, .04, .5, .34, [0, 104, 70], 10); } staat(q.lx, q.z, q.lz, 5, 1, i0); }
      }; rd(1); rd(-1);
      // matrixportalen: waar ze echt staan, anders op vaste afstand
      if (mw && ow && !dtb && G.lanes[e] >= 2) { const base = hash(G.refId(e), 11) * 300; for (let s = 350 + base; s < len - 200; s += 900) this.gantry(c, e, s, at); }
      for (const f of G.feats.get(e) || []) if (f.type === 0) this.signal(c, e, f, at); else { const p = at(e, f.s, 0); if (!p.in) continue; G.section(e, f.s, p); const lat = f.dir > 0 ? p.hi + .9 : p.lo - .9, q = at(e, f.s, lat); q.z = p.f ? p.z : c.h(q.x, q.y); const i0 = S.i.length; S.cyl(q.lx, q.z - .4, q.lz, .04, .04, 2.9, 6, STEEL, 1, false); staat(q.lx, q.z, q.lz, 1, 2.8, i0); c.out.signs.push({ k: 'B6', x: q.lx, y: q.z + 2.2, z: q.lz, a: f.dir > 0 ? p.a : p.a + Math.PI, r: .42 }); }
    }
    const al = []; for (const m of portaal) { if (al.some(q => q.e === m.e && Math.abs(q.s - m.s) < 12)) continue; al.push(m); if (G.ow[m.e] && G.lanes[m.e] >= 1) this.gantry(c, m.e, m.s, at); }
    if (R) for (const i of R.cLa[c.ci]) { const X = R.lx[i] * .2 + R.x0, Y = R.ly[i] * .2 + R.y0, [x, z] = this.L(c, X, Y); if (hash(R.lx[i], R.ly[i]) < .5 && !c.occ(x, -z) && !lampen(X, Y)) pole(x, c.h(X, Y), z, 5, hash(R.lx[i], R.ly[i], 2) * 6, .3); }
    // afritborden
    for (const g of this.exits()) { if (g.x < c.X0 || g.x >= c.X0 + KM || g.y < c.Y0 || g.y >= c.Y0 + KM) continue; const p = at(g.e, g.s, 0); G.section(g.e, g.s, p); if (p.f) continue; this.board(c, g, p, at); }
    // flitspalen en trajectcontrole
    for (const f of this.cams || []) { if (f.x < c.X0 || f.x >= c.X0 + KM || f.y < c.Y0 || f.y >= c.Y0 + KM) continue; const p = at(f.e, f.s, 0); G.section(f.e, f.s, p); if (f.k === 'paal') { const lat = f.d > 0 ? p.hi + 1.5 : p.lo - 1.5, q = at(f.e, f.s, lat), a = f.d > 0 ? p.a : p.a + Math.PI, y = p.f ? p.z : c.h(q.x, q.y), i0 = S.i.length; S.cyl(q.lx, y - .3, q.lz, .16, .14, 2.7, 10, [112, 118, 122], 1, false); S.cyl(q.lx, y + 2.35, q.lz, .3, .3, .95, 14, [96, 101, 106], 1); S.box(q.lx - Math.cos(a) * .22, y + 2.55, q.lz + Math.sin(a) * .22, a, .2, .34, .5, [22, 24, 26], 3); staat(q.lx, y, q.lz, 4, 3.3, i0); } else this.gantry(c, f.e, f.s, at, true); }
  }
  gantry(c, e, s, at, cam = false) { const G = this.g, S = c.S, p = at(e, s, 0); if (!p.in || p.f === 2) return; G.section(e, s, p); const l0 = p.lo - .9, l1 = p.hi + 1.1, a = at(e, s, l0), b = at(e, s, l1), y = p.z, H = 6.6; for (const [q, sd] of [[a, -1], [b, 1]]) { if (c.kw.buur(e, p, sd)) continue; const g = p.f ? p.z : Math.min(y, c.h(q.x, q.y)); S.box(q.lx, g - .5, q.lz, p.a, .42, .42, H + .9 + y - g, STEEL, 1); c.pl.push(q.lx, g, q.lz, 3, H, 0, 0); S.box(q.lx, g - .4, q.lz, p.a, 1, 1, .7, CON); } for (const h of [H - .25, H + .55]) for (const o of [-.35, .35]) { const dx = Math.cos(p.a) * o, dz = -Math.sin(p.a) * o; S.bar([a.lx + dx, y + h, a.lz + dz], [b.lx + dx, y + h, b.lz + dz], .11, STEEL, 1); } const k = Math.round((l1 - l0) / 1.4); for (let i = 0; i < k; i++) { const u = at(e, s, l0 + (l1 - l0) * i / k), v = at(e, s, l0 + (l1 - l0) * (i + 1) / k); for (const o of [-.35, .35]) { const dx = Math.cos(p.a) * o, dz = -Math.sin(p.a) * o; S.bar([u.lx + dx, y + H + (i & 1 ? .55 : -.25), u.lz + dz], [v.lx + dx, y + H + (i & 1 ? -.25 : .55), v.lz + dz], .07, STEEL, 1); } }
    const L = []; for (let i = 0; i < G.lanes[e]; i++) { const q = at(e, s, G.laneLat(e, i, s)); if (cam) { S.box(q.lx - Math.cos(p.a) * .6, y + H - .75, q.lz + Math.sin(p.a) * .6, p.a, .55, .26, .24, WHITE); continue; } S.box(q.lx, y + H - 1.35, q.lz, p.a, .3, 1.15, 1.15, [26, 28, 30], 0, true); L.push([q.lx - Math.cos(p.a) * .17, y + H - .775, q.lz + Math.sin(p.a) * .17]); } if (!cam) c.out.gantries.push({ e, s, a: p.a, p: L }); }
  signal(c, e, f, at) { const G = this.g, S = c.S, sp = G.stopS(e, f.dir), p = at(e, sp, 0); if (!p.in) return; G.section(e, sp, p); const a = f.dir > 0 ? p.a : p.a + Math.PI, lat = f.dir > 0 ? p.hi + .7 : p.lo - .7, q = at(e, sp, lat), y = p.f ? p.z : c.h(q.x, q.y), n = G.nl(e, f.dir), W = G.laneW(e, sp, f.dir); const BL = [24, 26, 28], YE = [240, 240, 236]; const head = (x, yy, z, back) => { S.box(x, yy, z, a, .22, .34, .98, BL, 0, true); if (back) { S.box(x + Math.cos(a) * .12, yy - .14, z - Math.sin(a) * .12, a, .02, .66, 1.26, YE); S.box(x + Math.cos(a) * .105, yy - .1, z - Math.sin(a) * .105, a, .02, .58, 1.18, BL); } c.out.lights.push({ e, d: f.dir, s: sp, n: c.pl.length, x: x - Math.cos(a) * .125, y: yy, z: z + Math.sin(a) * .125, a }); };
    const i0 = S.i.length; for (let i = 0; i < 5; i++) S.box(q.lx, y - .3 + i * .52, q.lz, a, .12, .12, .52, i & 1 ? [30, 30, 30] : WHITE); head(q.lx, y + 2.3, q.lz, false); if (n > 1 || W > 3.2) { S.cyl(q.lx, y + 2.2, q.lz, .09, .07, 3.6, 8, STEEL, 1, false); const o = at(e, sp, G.laneLat(e, n - 1, sp, f.dir)); S.bar([q.lx, y + 5.8, q.lz], [o.lx, y + 5.9, o.lz], .11, STEEL, 1); for (let i = 0; i < n; i++) { const u = at(e, sp, G.laneLat(e, i, sp, f.dir)); head(u.lx, y + 4.75, u.lz, true); } } c.pl.push(q.lx, y, q.lz, 2, n > 1 || W > 3.2 ? 5.8 : 3.2, i0, S.i.length); }
  /** alle bewegwijzering van Nederland, één keer berekend */
  exits() {
    if (this._ex) return this._ex; const G = this.g, out = this._ex = []; const J = G.meta.junctions;
    for (const g of G.gores) { if (!g.fwd || G.cls[g.from] > 1) continue; const j = J[g.node], dst = (G.dest(g.link) || '').split('|').filter(Boolean), thr = (G.dest(g.main) || '').split('|').filter(Boolean), ref = G.ref(g.main) || G.ref(g.from); if (!dst.length && !j) continue; let e = g.from, d = 0; const place = (dist, k) => { let e = g.from, r = dist; while (r > G.len[e]) { r -= G.len[e]; const q = G.contC(e, 0); if (q < 0 || !(q & 1) || !G.ow[q >> 1] || G.link[q >> 1]) return; e = q >> 1; } const s = G.len[e] - r, p = G.pos(e, s, 0, {}); if (s < 3) return; out.push({ k, e, s, x: p.x, y: p.y, no: j?.[0] || '', nm: j?.[1] || '', dst, thr, ref, side: g.side, dist }); };
      if (G.cls[g.main] === 0) { place(1200, 'voor'); place(610, 'voor'); } place(G.cls[g.main] ? 165 : 265, 'portaal'); { const s = Math.min(G.len[g.link] - 1, g.g + 14); if (s > 0) { const p = G.pos(g.link, s, 0, {}); out.push({ k: 'uit', e: g.link, s, x: p.x, y: p.y, no: j?.[0] || '', nm: '', dst: [], thr: [], ref, side: g.side }); } } }
    return out;
  }
  board(c, g, p, at) {
    const S = c.S, G = this.g, y = p.z; const put = (lat, h, w, ht, d) => { const q = at(g.e, g.s, lat); c.out.signs.push({ k: 'anwb', x: q.lx - Math.cos(p.a) * .1, y: y + h, z: q.lz + Math.sin(p.a) * .1, a: p.a, w, h: ht, d }); return q; };
    if (g.k === 'uit') { const lat = g.side > 0 ? p.l - 1.1 : p.r + 1.1, q = at(g.e, g.s, lat); const i0 = S.i.length; S.cyl(q.lx, y - .3, q.lz, .05, .05, 2.6, 6, STEEL, 1, false); c.pl.push(q.lx, y, q.lz, 1, 2.5, i0, S.i.length); c.out.signs.push({ k: 'anwb', x: q.lx, y: y + 1.6, z: q.lz, a: p.a, w: 1.7, h: .95, d: { t: 'uit', no: g.no } }); return; }
    if (g.k === 'voor') { if (c.kw.buur(g.e, p, 1)) return; const w = 4.4, h = 3, lat = p.hi + 1.4 + w / 2; const q = put(lat, 1.7, w, h, { t: 'voor', no: g.no, nm: g.nm, dst: g.dst.slice(0, 4), m: Math.round(g.dist / 100) * 100 }); for (const o of [-1.4, 1.4]) { const u = at(g.e, g.s, lat + o); S.box(u.lx, c.h(u.x, u.y) - .4, u.lz, p.a, .16, .16, y + 4.8 - c.h(u.x, u.y), STEEL, 1); } S.box(q.lx, y + 1.7, q.lz, p.a, .06, w, h, [120, 124, 128], 1); return; }
    // portaal boven de weg
    const l0 = p.lo - 1, l1 = p.hi + 1, a = at(g.e, g.s, l0), b = at(g.e, g.s, l1), H = 6.2, W = G.laneW(g.e, g.s, 1), n = G.lanes[g.e]; for (const q of [a, b]) { S.box(q.lx, y - .5, q.lz, p.a, .4, .4, H + 1.8, STEEL, 1); } for (const h of [H + .1, H + 1.1]) S.bar([a.lx, y + h, a.lz], [b.lx, y + h, b.lz], .2, STEEL, 1); const k = Math.round((l1 - l0) / 1.6); for (let i = 0; i < k; i++) { const u = at(g.e, g.s, l0 + (l1 - l0) * i / k), v = at(g.e, g.s, l0 + (l1 - l0) * (i + 1) / k); S.bar([u.lx, y + H + (i & 1 ? 1.1 : .1), u.lz], [v.lx, y + H + (i & 1 ? .1 : 1.1), v.lz], .09, STEEL, 1); }
    const ex = 3.4, wT = Math.max(3.6, n * W * .72), hs = 2.5, cT = 0, cE = g.side > 0 ? p.r + ex / 2 - .1 : p.l - ex / 2 + .1; const thr = g.thr.length ? g.thr : g.ref ? [g.ref] : []; if (thr.length) { const q = put(cT - .3 * g.side, H - .5, Math.min(wT, 7), hs, { t: 'door', dst: thr.slice(0, 3), ref: g.ref, n }); S.box(q.lx, y + H - .5, q.lz, p.a, .08, Math.min(wT, 7), hs, [110, 114, 118], 1); } const q = put(cE, H - .5, 3.6, hs, { t: 'af', no: g.no, nm: g.nm, dst: g.dst.slice(0, 3), side: g.side }); S.box(q.lx, y + H - .5, q.lz, p.a, .08, 3.6, hs, [110, 114, 118], 1);
  }
  // ---------- bedrijven, vestigingen, tankstations ----------
  bay(p, t) { return bayOf(this.g, p, t); }
  site(c, p, t) { const B = this.bay(p, t), S = c.S, [ox, oz] = this.L(c, B.x, B.y), ca = Math.cos(B.a), sa = Math.sin(B.a); const P = (u, v) => [ox + ca * u + sa * v, oz - sa * u + ca * v]; poiParts({ S, P, B, p, t, y: B.z, lod: c.lod, signs: c.out.signs, park: c.out.park, lamps: c.La, hash }); c.out.y1 = Math.max(c.out.y1, B.z + 40); if (B.yard) { const [u0, u1, v0, v1] = B.yard; for (const [u, v] of [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]) { const [x, z] = P(u, v); (c.erf ||= []).push(x, B.z + B.su * u, z); } } }
  // ---------- bomen en struiken ----------
  plants(c) {
    const G = this.g, T = [], X0 = c.X0, Y0 = c.Y0, R = c.R, pa = c.pa, pb = c.pb, lod = c.lod; const y = (x, n) => c.h(X0 + x, Y0 + n); const F = c.lod ? 1.7 : 1;
    // zichtlijnen: voor een bord langs de weg staat geen boom (ook niet voor een bord net over de rand van dit stuk)
    const zicht = c.out.signs.map(q => [q.x, -q.z, Math.cos(q.a), Math.sin(q.a), q.w / 2, q.k === 'lim' ? 50 : 120]); if (!lod) for (const g of this.exits()) { const u = g.x - X0, v = g.y - Y0; if (g.k !== 'voor' || u < -120 || v < -120 || u > KM + 120 || v > KM + 120 || (u >= 0 && v >= 0 && u < KM && v < KM)) continue; const p = G.pos(g.e, g.s, 0, {}); G.section(g.e, g.s, p); const l = p.hi + 3.6; zicht.push([p.x + p.ty * l - X0, p.y - p.tx * l - Y0, p.tx, p.ty, 2.2, 120]); }
    const opweg = (x, n, h) => { const z = c.h(X0 + x, Y0 + n); return c.g.H.raak(X0 + x, Y0 + n, z - 4, z + h * .7, -.4, true); }; let eigen = false; const binnen = (x, n) => c.kaart(x, n) !== K.buiten; 
    // in een straat of laan staat meestal dezelfde boom, in een bos staat alles door elkaar (meng = deel dat afwijkt)
    const tree = (x, n, k, h, meng = .2) => { if (x < 0 || n < 0 || x >= KM || n >= KM || !eigen && h > 3.4 && c.vrij(x, n) || opweg(x, n, h)) return; for (const [bx, by, ca, sa, hw, D] of zicht) { const dx = x - bx, dy = n - by, voor = -dx * ca - dy * sa, op = dx * sa - dy * ca; if (voor > -4 && voor < D && op > -hw - 12 && op < hw + .8 + Math.min(5, h * .34)) return; } const e = hash(x * 10, n * 10, 6); T.push([x, y(x, n) - .1, -n, boomsoort(k, h, e < meng ? e / meng : hash(Math.floor((x + X0) / 95), Math.floor((n + Y0) / 95), 17)), h, hash(x * 10, n * 10, 4) * .99 + (lod ? 10 : 0)]); }, ok = (x, n) => !c.occ(x, n);
    // bomen die op de officiële kaart staan, met hun echte hoogte
    const P = c.v?.P; if (P) { eigen = true; for (let i = 0; i < P.n; i++) if (P.k[i] === 2) { const x = P.x[i] / 50, n = P.y[i] / 50, h = hash(P.x[i], P.y[i], 3); if (lod && h > .6) continue; const H = P.h[i] / 10; if (H && H < 1.6) continue; const wijk = hash(Math.floor((x + X0) / 70), Math.floor((n + Y0) / 70), 9), s = (wijk + h * .3) % 1; tree(x, n, s < .42 ? 0 : s < .62 ? 1 : s < .8 ? 2 : s < .92 ? 3 : 5, clamp(H || 6 + h * 7, 2.5, 26)); } eigen = false; }
    // bossen, struweel, boomgaarden; langs de rand van een bos staan struiken
    const zoom = (x, n) => { for (const [a, b] of [[11, 0], [-11, 0], [0, 11], [0, -11]]) { const u = x + a, v = n + b; if (u > 0 && v > 0 && u < KM && v < KM && !(pa[c.at(u, v) + 1] > 128)) return true; } return false; };
    const st = lod ? 17 : 8.5, m = Math.floor(KM / st); for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { const h = hash(i + c.cx * 131, j + c.cy * 173, 1), h2 = hash(i + c.cx * 131, j + c.cy * 173, 2), x = (i + .15 + h * .7) * st, n = (j + .15 + h2 * .7) * st, k = c.at(x, n), id = pb[k + 1] >> 4; if (pb[k] > 90) continue;
      if (pa[k + 1] > 128) { if (ok(x, n)) { const st_ = id !== 1 && h >= .8 && h2 <= .5; tree(x, n, id === 1 ? (h2 < .72 ? 4 : 5) : h < .55 ? 0 : h < .8 ? 2 : st_ ? 6 : 0, st_ ? 2.2 + h2 * 5 : id === 1 ? 13 + h * 9 : 11 + h2 * 9, 1); if (!lod && zoom(x, n)) tree(x + (h2 - .5) * 6, n + (h - .5) * 6, 6, 1.8 + h2 * 2.6, 1); } }
      else if (pa[k] > 128) { if (id === 8 && h < .6) ok(x, n) && tree(x, n, 6, 2 + h2 * 3, 1); else if (id === 7 && h < .05) tree(x, n, 4, 5 + h2 * 5); else if (id === 9 && h < .08) tree(x, n, 3, 4 + h2 * 5); else if (id === 10 && h < (lod ? .35 : .2)) ok(x, n) && tree(x, n, h2 < .4 ? 0 : h2 < .65 ? 2 : 6, h2 < .65 ? 4 + h2 * 8 : 2 + (h2 - .65) * 8); else if (id === 14 && h < .4) ok(x, n) && tree(x, n, h2 < .5 ? 0 : 1, 9 + h2 * 8); else if (id === 11 && h < .05) ok(x, n) && tree(x, n, h2 < .5 ? 0 : 6, h2 < .5 ? 3 + h2 * 8 : 2 + (h2 - .5) * 5); } }
    if (!lod) for (let n = 3; n < KM; n += 3.6) for (let x = 3; x < KM; x += 3.6) { const k = c.at(x, n); if (pa[k] > 160 && pb[k + 1] >> 4 === 12 && pb[k] < 60 && ok(x, n)) { const an = (pb[k + 1] & 15) / 16 * Math.PI, v = -x * Math.sin(an) + n * Math.cos(an); if (((v % 4.4) + 4.4) % 4.4 < 1.3) tree(x + hash(x, n) * .6, n, 6, 2.7); } }
    if (R) { for (const i of R.cT[c.ci]) { const x = R.tx[i] * .2 + R.x0 - X0, n = R.ty[i] * .2 + R.y0 - Y0, h = hash(R.tx[i], R.ty[i]); if (lod && h > .5) continue; if (ok(x, n) && !binnen(x, n)) tree(x, n, R.tk[i] ? 4 : h < .5 ? 0 : h < .7 ? 2 : h < .85 ? 1 : 3, 7 + h * 9); }
      const l = R.lines; for (const [a, b] of c.rows || []) { const kd = hash(a, b) < .5 ? 0 : 1; for (let j = a; j + 1 < b; j++) { const x0 = l.X[j] + R.x0 - X0, n0 = l.Y[j] + R.y0 - Y0, dx = l.X[j + 1] - l.X[j], dy = l.Y[j + 1] - l.Y[j], L = Math.hypot(dx, dy), k = Math.max(1, Math.round(L / (lod ? 18 : 9))); for (let q = 0; q < k; q++) { const x = x0 + dx * (q + .5) / k, n = n0 + dy * (q + .5) / k; if (ok(x, n) && !binnen(x, n)) tree(x, n, kd, 12 + hash(q, j) * 5); } } } }
    // laanbomen langs N-wegen, bosjes in snelwegbermen
    for (const { e, A, seg, len, t0, t1, style } of c.edges) {
      if (c.v) break; const cls = G.cls[e], lane = !G.link[e] && cls >= 1 && G.lim[e] >= 60 && hash(e, 21) < .42, kd = hash(e, 22) < .6 ? 0 : 1; if (!seg.length) continue; const s0 = A[seg[0]].s, s1 = A[seg[seg.length - 1] + 1].s; const P = {};
      if (lane) for (let s = Math.ceil(Math.max(s0, 30) / 13) * 13; s < Math.min(s1, len - 30); s += lod ? 26 : 13) { G.pos(e, s, 0, P); if (P.f || P.z - G.ground(P.x, P.y) > .8) continue; G.section(e, s, P); for (const sd of [-1, 1]) { if (sd < 0 && G.ow[e]) continue; const l = sd > 0 ? P.hi + 3.6 : P.lo - 3.6, x = P.x + P.ty * l - X0, n = P.y - P.tx * l - Y0; if (x < 0 || n < 0 || x >= KM || n >= KM) continue; const k = c.at(x, n); if (pb[k] < 90 && ok(x, n) && hash(s, e, sd) < .93) tree(x, n, kd, 14 + hash(s, e) * 4); } }
      if (cls === 0 || lane === false) for (let s = Math.ceil(s0 / 9) * 9; s < s1; s += lod ? 27 : 9) { const nz = hash(Math.floor(s / 170), e, 31); if (nz > (cls === 0 ? .45 : .16)) continue; G.pos(e, s, 0, P); if (P.f || P.z - G.ground(P.x, P.y) > 1) continue; G.section(e, s, P); const sd = hash(s, e, 32) < .72 || cls > 0 ? 1 : -1; if (sd < 0 && G.ow[e]) continue; const l = P.hi + 9 + hash(s, e, 33) * 14, x = P.x + P.ty * l - X0, n = P.y - P.tx * l - Y0; if (x < 0 || n < 0 || x >= KM || n >= KM) continue; const k = c.at(x, n); if (pb[k] < 60 && pa[k] < 40 && pa[k + 2] < 40 && ok(x, n)) { const h = hash(s, e, 34); tree(x, n, h < .55 ? 6 : h < .8 ? 2 : 0, h < .55 ? 2 + h * 5 : 6 + h * 7); } }
    }
    const cell = q => Math.min(7, Math.floor(-q[2] / 125)) * 8 + Math.min(7, Math.floor(q[0] / 125)); const pack = (L, w) => { const cn = new Uint32Array(65); for (const q of L) cn[cell(q) + 1]++; for (let i = 0; i < 64; i++) cn[i + 1] += cn[i]; const at = cn.slice(), o = new Float32Array(L.length * w); for (const q of L) { let k = at[cell(q)]++ * w; for (let i = 0; i < w; i++) o[k++] = q[i]; } return [o, cn]; };
    [c.out.trees, c.out.treeCells] = pack(T, 6);
  }
}
const id0 = i => `rgb(0,${Math.min(255, i * 16)},0)`;

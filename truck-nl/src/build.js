// Bouwt één vierkante kilometer Nederland uit de kaartdata. Draait in een worker.
// Lokale coördinaten: x = oost (0..1000), y = hoogte (NAP), z = -noord (-1000..0).
import { ShapeUtils, Vector2 } from 'three';
import { LIFT, gunzip } from './graph.js';
import { poiParts, bayOf, SERV } from './poi.js';
import { drawSigns } from './signs.js';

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

export class Builder {
  constructor(graph, poi, list, load, canvas) { this.g = graph; this.poi = poi; this.list = new Set(list); this.load = load; this.canvas = canvas; this.reg = new Map(); this.pois = new Map();
    const add = (p, t) => { const k = `${Math.floor(p.x / KM)}_${Math.floor(p.y / KM)}`; let a = this.pois.get(k); if (!a) this.pois.set(k, a = []); a.push([p, t]); };
    for (const c of poi.companies) add(c, 'c'); for (const c of poi.depots) add(c, 'd'); for (const c of poi.fuel) add(c, 'f'); for (const c of poi.serv || []) add(c, SERV[c.t]);
  }
  async region(rx, ry) {
    const k = `${rx}_${ry}`; if (!this.list.has(k)) return null; let r = this.reg.get(k); if (!r) { r = this.load(k).then(gunzip).then(u => decodeRegion(u.byteOffset & 3 ? u.slice() : u, rx, ry)); this.reg.set(k, r); if (this.reg.size > 6) this.reg.delete(this.reg.keys().next().value); } else { this.reg.delete(k); this.reg.set(k, r); }
    try { return await r; } catch (e) { this.reg.delete(k); throw e; }
  }
  async chunk(cx, cy, lod) {
    const X0 = cx * KM, Y0 = cy * KM, R = await this.region(Math.floor(X0 / 10000), Math.floor((Y0 - 300000) / 10000)); const c = { cx, cy, lod, X0, Y0, R, ci: R ? (cy - 300 - R.ry * 10) * 10 + (cx - R.rx * 10) : 0, tr: [] };
    c.S = new Solid(); c.La = []; c.out = { cx, cy, lod, signs: [], lights: [], gantries: [], park: [], tr: c.tr, y0: 1e9, y1: -1e9 }; c.near = (this.pois.get(`${cx}_${cy}`) || []);
    c.around = []; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) c.around.push(...(this.pois.get(`${cx + i}_${cy + j}`) || []));
    this.collect(c); this.splat(c); this.roads(c); this.terrain(c); this.buildings(c); this.lines(c); this.points(c); if (!lod) this.furniture(c); for (const [p, t] of c.near) this.site(c, p, t); if (c.La.length) c.out.lamps = new Float32Array(c.La); this.plants(c);
    c.out.solid = c.S.out(); const T = c.tr; for (const k of ['terrain', 'road', 'decal', 'solid', 'prism', 'water']) if (c.out[k]) for (const a of Object.values(c.out[k])) if (a?.buffer) T.push(a.buffer); for (const k of ['bldA', 'bldB', 'trees', 'treeCells', 'wires', 'turbines', 'lamps']) if (c.out[k]?.buffer) T.push(c.out[k].buffer);
    if (c.out.signs.length) { const s = drawSigns(c.out.signs, this.canvas, lod, this.firm); c.out.sign = s; T.push(s.img, s.pos.buffer, s.uv.buffer, s.nor.buffer, s.idx.buffer); } delete c.out.signs; delete c.out.tr; return [c.out, T];
  }
  L(c, x, y) { return [x - c.X0, c.Y0 - y]; }   // RD -> lokaal x,z
  gr(x, y) { return this.g.ground(x, y); }

  // ---------- doorsneden van alle wegen in dit blok ----------
  collect(c) {
    const G = this.g, m = 40; c.edges = [];
    for (const e of G.edgesIn(c.X0 - m, c.Y0 - m, c.X0 + KM + m, c.Y0 + KM + m)) {
      if (c.lod && G.cls[e] === 3 && G.len[e] < 60) continue;
      const L = G.line(e), len = L.s[L.n - 1]; let ss = Array.from(L.s); const add = v => { if (v > .4 && v < len - .4) ss.push(v); };
      if (!c.lod) { for (const q of G.aux.get(e) || []) { add(q.s0); add(q.s1); if (q.t0) { add(q.s0 + q.t0 / 2); add(q.s0 + q.t0); } if (q.t1) { add(q.s1 - q.t1 / 2); add(q.s1 - q.t1); } } if (len > 30) { const T = Math.min(60, len / 2); for (const u of [.25, .5, .75, 1]) { add(T * u); add(len - T * u); } } add(G.trimC(e, 0)); add(len - G.trimC(e, 1)); if (G.ow[e]) { G.mixAt(e, 0); if (G._m.get(e)) { const T = Math.min(60, len * .6); for (const u of [.2, .4, .6, .8, 1]) { add(T * u); add(len - T * u); } } const D = G.duw(e); if (D) for (let i = 1; i < D.n - 1; i++) if (D.p[i] > .01 || D.p[i - 1] > .01 || D.p[i + 1] > .01 || D.m && D.m[i] < 6) add(i * D.st); } }
      for (const q of G.shift.get(e) || []) for (const t of q.t) add(t[0]);
      ss.sort((a, b) => a - b); ss = ss.filter((v, i) => !i || v - ss[i - 1] > .35 || i === ss.length - 1);
      const A = []; for (const s of ss) { const p = G.pos(e, s, 0, {}); G.section(e, s, p); p.s = s; p.g = G.ground(p.x, p.y); p.h = p.z - p.g; A.push(p); }
      // stukken binnen dit blok
      const seg = []; for (let i = 0; i + 1 < A.length; i++) { const x = (A[i].x + A[i + 1].x) / 2, y = (A[i].y + A[i + 1].y) / 2; if (x >= c.X0 && x < c.X0 + KM && y >= c.Y0 && y < c.Y0 + KM) seg.push(i); }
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
    const G1 = [], HO = []; for (const { e, A } of c.edges) for (let i = 0, br = G.cls[e] ? 4.5 : G.link[e] ? 7 : 10; i + 1 < A.length; i++) { if (A[i].f === 1 && A[i].h > 1.5) continue; if (A[i].f === 2 && A[i + 1].f === 2) continue; if (A[i].h < .06 || A[i + 1].h < .06) HO.push(band(A, i, p => p.lo - .25, p => p.hi + .25)); else G1.push(band(A, i, p => p.lo - br, p => p.hi + br)); }
    fill(p, G1, '#000');
    for (const [s, t] of c.around) { const B = this.bay(s, t), W = (u, v) => [(B.x + B.tx * u + B.rx * v - c.X0) * k, (c.Y0 + KM - B.y - B.ty * u - B.ry * v) * k], yd = B.yard, C = [W(yd[0], yd[2]), W(yd[1], yd[2]), W(yd[1], yd[3]), W(yd[0], yd[3])]; for (const [x, s2] of [[p, '#00f'], [q, id0(15)]]) { x.fillStyle = s2; x.beginPath(); C.forEach((v, i) => i ? x.lineTo(...v) : x.moveTo(...v)); x.closePath(); x.fill(); } }
    fill(q, HO, '#00f'); c.hole = HO.length > 0;
    c.N = N; c.k = k; c.pa = p.getImageData(0, 0, N, N).data; c.pb = q.getImageData(0, 0, N, N).data;
    // bezet: wegen, gebouwen, spoor, terreinen - daar groeit niets
    const M = c.lod ? 200 : 500, km = M / KM, o = this.canvas(M, M), w = o.getContext('2d', { alpha: false, willReadFrequently: true }); w.fillStyle = '#000'; w.fillRect(0, 0, M, M); w.fillStyle = w.strokeStyle = '#f00'; w.beginPath();
    for (const { A } of c.edges) for (let i = 0; i + 1 < A.length; i++) { if (A[i].f === 2) continue; const v = band(A, i, p => p.lo - .4, p => p.hi + .4), f = km / k; w.moveTo(v[0] * f, v[1] * f); w.lineTo(v[2] * f, v[3] * f); w.lineTo(v[4] * f, v[5] * f); w.lineTo(v[6] * f, v[7] * f); w.closePath(); }
    w.fill('nonzero');
    // groen kanaal: vrije zone langs snelwegen, daar staan geen bomen waarvan de kroon boven de rijbaan hangt
    w.globalCompositeOperation = 'lighter'; w.fillStyle = '#0f0'; w.beginPath(); for (const { e, A } of c.edges) { if (G.cls[e]) continue; const br = G.link[e] ? 6 : 8.5; for (let i = 0; i + 1 < A.length; i++) { if (A[i].f === 2) continue; const v = band(A, i, p => p.lo - br, p => p.hi + br), f = km / k; w.moveTo(v[0] * f, v[1] * f); w.lineTo(v[2] * f, v[3] * f); w.lineTo(v[4] * f, v[5] * f); w.lineTo(v[6] * f, v[7] * f); w.closePath(); } } w.fill('nonzero'); w.fillStyle = '#f00';
    w.lineWidth = Math.max(1, 1.2 * km);
    if (R) { const Q = .2; w.beginPath(); for (const i of R.cB[c.ci]) { const x = R.bx[i] * Q + R.x0 - c.X0, y = c.Y0 + KM - (R.by[i] * Q + R.y0), t = R.ba[i] / 256 * Math.PI, u = R.bw[i] / 20 + 1.2, v = R.bd[i] / 20 + 1.2, ca = Math.cos(t), sa = -Math.sin(t); w.moveTo((x + ca * u - sa * v) * km, (y + sa * u + ca * v) * km); w.lineTo((x + ca * u + sa * v) * km, (y + sa * u - ca * v) * km); w.lineTo((x - ca * u + sa * v) * km, (y - sa * u - ca * v) * km); w.lineTo((x - ca * u - sa * v) * km, (y - sa * u + ca * v) * km); w.closePath(); } for (const i of R.cPr[c.ci]) { const g = R.prism; for (let j = g.st[i]; j < g.st[i + 1]; j++) { const x = (g.X[j] + R.x0 - c.X0) * km, y = (c.Y0 + KM - g.Y[j] - R.y0) * km; j === g.st[i] ? w.moveTo(x, y) : w.lineTo(x, y); } w.closePath(); } w.fill('nonzero'); const l = R.lines; w.lineWidth = 7 * km; w.beginPath(); for (const i of R.cL[c.ci]) if (R.lt[i] === 23) for (let j = l.st[i]; j < l.st[i + 1]; j++) { const x = (l.X[j] + R.x0 - c.X0) * km, y = (c.Y0 + KM - l.Y[j] - R.y0) * km; j === l.st[i] ? w.moveTo(x, y) : w.lineTo(x, y); } w.stroke(); }
    c.M = M; c.km = km; const oc = w.getImageData(0, 0, M, M).data; c.occ = (x, y) => { const i = Math.floor(x * km), j = Math.floor((KM - y) * km); return i < 0 || j < 0 || i >= M || j >= M ? 1 : oc[(j * M + i) * 4] > 60; }; c.vrij = (x, y) => oc[(clamp(Math.floor((KM - y) * km), 0, M - 1) * M + clamp(Math.floor(x * km), 0, M - 1)) * 4 + 1] > 60;
    c.at = (x, y) => { const i = clamp(Math.floor(x * k), 0, N - 1), j = clamp(Math.floor((KM - y) * k), 0, N - 1); return (j * N + i) * 4; };
    let wet = false; for (let i = 0; i < c.pb.length; i += 4) if (c.pb[i] > 120) { wet = true; break; } c.wet = wet;
    if (a.transferToImageBitmap) { c.out.splat = [a.transferToImageBitmap(), b.transferToImageBitmap()]; c.tr.push(...c.out.splat); } else c.out.splat = null;
  }
  crop(x, y, h) {
    const tulip = (x > 86000 && x < 101000 && y > 462000 && y < 486000) || (x > 172000 && x < 192000 && y > 512000 && y < 538000) || (x > 104000 && x < 120000 && y > 527000 && y < 556000) || (x > 155000 && x < 172000 && y > 495000 && y < 515000); if (tulip && h < .42) return 5;
    const klei = (x > 143000 && x < 190000 && y > 475000 && y < 540000) || (x < 85000 && y < 425000) || (y > 580000); const zand = x > 130000 && y < 430000; h = tulip ? (h - .42) / .58 : h;
    return zand ? (h < .5 ? 2 : h < .68 ? 3 : h < .84 ? 4 : 1) : klei ? (h < .36 ? 1 : h < .74 ? 3 : h < .9 ? 4 : 2) : (h < .3 ? 1 : h < .55 ? 3 : h < .8 ? 2 : 4);
  }
  // ---------- maaiveld, taluds en water ----------
  terrain(c) {
    const n = c.lod ? 10 : 32, P = [], K = [], I = [], d = KM / n, H = [], W = n + 1; const add = (x, y, z, k) => { P.push(x, y, z); K.push(k); return K.length - 1; };
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const h = this.gr(c.X0 + i * d, c.Y0 + j * d); H.push(h); add(i * d, h, -j * d, 0); c.out.y0 = Math.min(c.out.y0, h); c.out.y1 = Math.max(c.out.y1, h); }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * W + i; I.push(a, a + 1, a + W + 1, a, a + W + 1, a + W); }
    const rim = []; for (let i = 0; i < n; i++) rim.push(i); for (let j = 0; j < n; j++) rim.push(j * W + n); for (let i = n; i > 0; i--) rim.push(n * W + i); for (let j = n; j > 0; j--) rim.push(j * W); const s0 = K.length; for (const r of rim) add(P[3 * r], P[3 * r + 1] - 6, P[3 * r + 2], 1); for (let i = 0; i < rim.length; i++) { const j = (i + 1) % rim.length; I.push(rim[i], s0 + i, s0 + j, rim[i], s0 + j, rim[j]); }
    // taluds
    const G = this.g, S = c.S;
    for (const { e, A, seg } of c.edges) for (const side of [-1, 1]) {
      let last = -2, k0 = 0; const T = (p) => { // buitenrand van het talud
        const lat = side > 0 ? p.hi : p.lo, h = p.h; let ext = h > .7 ? 1.9 * h + .8 : 1.25 + h, y1 = null; const ex = p.x + p.ty * (lat + side * ext), ey = p.y - p.tx * (lat + side * ext);
        if (h > 1.1) for (const q of G.near(p.x + p.ty * lat, p.y - p.tx * lat, ext + 9, this._n ||= [])) { if (q.e === e || q.f === 2) continue; const o = G.section(q.e, q.s, {}), dd = Math.abs(q.lat) < 40 ? Math.max(0, q.lat > 0 ? q.lat - o.hi : o.lo - q.lat) : 99, fx = (q.tx * p.tx + q.ty * p.ty); if (Math.abs(fx) < .5) { if (q.z < p.z - 3 && dd < 3) { ext = Math.min(ext, .6); y1 = Math.min(y1 ?? 1e9, q.z - .3); } continue; } if (dd < ext && q.z < p.z + .5) { ext = Math.max(.25, dd - .1); y1 = q.z - .08; } }
        const g = this.gr(ex, ey) - .1; return { lat, ext, y: y1 ?? Math.min(g, p.z - .1) };
      };
      for (const i of seg) {
        const a = A[i], b = A[i + 1]; if (a.f && b.f) continue; if (a.hi - a.lo < .5 && b.hi - b.lo < .5) continue; if (c.lod && a.h < .7 && b.h < .7) continue; if (a.h < .06 || b.h < .06) continue; const ms = (a.s + b.s) / 2; if (G.joined(e, ms, side)) continue;
        const put = p => { const t = T(p), Q = (l, y) => { const [x, z] = this.L(c, p.x + p.ty * l, p.y - p.tx * l); return add(x, y, z, 1); }; const l = t.lat, m = Math.min(.9, t.ext * .4); return [Q(l - side * .06, p.z - .015), Q(l + side * m, p.z - .07 * (t.ext > .5 ? 1 : 2)), Q(l + side * t.ext, t.y)]; };
        const u = last === i - 1 ? k0 : put(a), v = put(b); for (let m = 0; m < 2; m++) side > 0 ? I.push(u[m], u[m + 1], v[m + 1], u[m], v[m + 1], v[m]) : I.push(u[m + 1], u[m], v[m], u[m + 1], v[m], v[m + 1]); last = i; k0 = v;
      }
    }
    c.out.terrain = { pos: new Float32Array(P), k: new Uint8Array(K), idx: K.length > 65535 ? new Uint32Array(I) : new Uint16Array(I) };
    if (c.wet) { const m = c.lod ? 5 : 10, q = KM / m, V = [], J = []; for (let j = 0; j <= m; j++) for (let i = 0; i <= m; i++) V.push(i * q, this.gr(c.X0 + i * q, c.Y0 + j * q) - .85, -j * q); for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { const a = j * (m + 1) + i; J.push(a, a + 1, a + m + 2, a, a + m + 2, a + m + 1); } c.out.water = { pos: new Float32Array(V), idx: new Uint16Array(J) }; }
  }
  // ---------- wegdek, belijning, bruggen, tunnels ----------
  roads(c) {
    const G = this.g, S = c.S, P = [], R = [], Q = [], C = [], I = []; let n = 0; const D = { p: [], u: [], i: [], k: 0 }; c.D = D; const lod = c.lod;
    const vert = (p, lat, a, b, d, k) => { const [x, z] = this.L(c, p.x + p.ty * lat, p.y - p.tx * lat); P.push(x, p.z, z); R.push(lat, p.s, p.l, p.r); Q.push(p.aL, p.aR, a, b); C.push(d[0], d[1], (d[2] ? 1 : -1) * (1 + k), d[3]); return n++; }; // derde getal: + is eenrichting, 1-2 loopt van de linker- naar de rechterkant van het asfalt
    for (const E of c.edges) {
      const { e, A, seg, len } = E; if (!seg.length) continue; const cls = G.cls[e], link = G.link[e], lim = G.lim[e], ow = G.ow[e]; const t0 = G.trimC(e, 0), t1 = G.trimC(e, 1); E.t0 = t0; E.t1 = t1;
      const style = link ? 5 : cls === 0 ? 0 : lim >= 100 ? 1 : lim >= 70 ? 2 : lim >= 60 ? 3 : 4; const W = G.laneW(e); E.style = style; const lit = this.lit(e); E.lit = lit;
      const d = [style + (lit ? 16 : 0), G.lanes[e], ow ? 1 : 0, W]; let last = -2, v0, v1;
      for (const i of seg) { const a = A[i], b = A[i + 1]; if (a.hi - a.lo < .05 && b.hi - b.lo < .05) continue; if (last !== i - 1) { v0 = vert(a, Math.min(a.lo, a.hi), t0, len - t1, d, 0); v1 = vert(a, a.hi, t0, len - t1, d, 1); } const w0 = vert(b, Math.min(b.lo, b.hi), t0, len - t1, d, 0), w1 = vert(b, b.hi, t0, len - t1, d, 1); I.push(v0, v1, w1, v0, w1, w0); v0 = w0; v1 = w1; last = i; }
      this.structure(c, E); if (lod) continue;
      if (style === 4 && !link) this.kerbs(c, E);
    }
    // kruisingsvlakken
    if (!lod) { const done = new Set(); for (const { e } of c.edges) for (let end = 0; end < 2; end++) { const nd = G.node(e, end); if (done.has(nd)) continue; done.add(nd); const L = G.line(e), k = end ? L.n - 1 : 0, x = L.x[k], y = L.y[k]; if (x < c.X0 || x >= c.X0 + KM || y < c.Y0 || y >= c.Y0 + KM) continue; if (G.degree(nd) < 3) continue; const pts = []; for (const q of G.at(nd)) { const f = q >> 1, g = q & 1, t = G.trimC(f, g); if (t < .5) continue; const p = G.pos(f, g ? G.len[f] - t : t, 0, {}); G.section(f, g ? G.len[f] - t : t, p); if (p.hi - p.lo < .5) continue; for (const l of [p.lo, p.hi]) pts.push([p.x + p.ty * l, p.y - p.tx * l, p.z]); } if (pts.length < 5) continue; pts.sort((a, b) => Math.atan2(a[1] - y, a[0] - x) - Math.atan2(b[1] - y, b[0] - x)); const put = (X, Y, z) => { const [u, v] = this.L(c, X, Y); P.push(u, z - .025, v); R.push(0, 0, -3, 3); Q.push(0, 0, 1e6, 1e6); C.push(4, 2, 0, 3); return n++; }, m = put(x, y, L.z[k]), f = pts.map(p => put(...p)); for (let i = 0; i < f.length; i++) I.push(m, f[i], f[(i + 1) % f.length]); } }
    if (n) c.out.road = { pos: new Float32Array(P), r: new Float32Array(R), q: new Float32Array(Q), c: new Float32Array(C), idx: n > 65535 ? new Uint32Array(I) : new Uint16Array(I) };
    if (!lod) this.decals(c); if (D.k) c.out.decal = { pos: new Float32Array(D.p), u: new Float32Array(D.u), idx: new Uint32Array(D.i) };
  }
  lit(e) { const G = this.g; return G.cls[e] === 0 ? (G.lanes[e] >= 3 || G.link[e]) && hash(G.refId(e), 3) < .75 : G.lim[e] <= 50 || (G.cls[e] === 1 && hash(e, 5) < .3); }
  /** vlak op het asfalt: soort t, breedte w dwars, lengte l in rijrichting d vanaf s */
  decal(c, e, s, lat, w, l, d, t, extra = 0) {
    const G = this.g, D = c.D, a = G.pos(e, s, 0, {}), b = G.pos(e, s + d * l, 0, {}); if (a.x < c.X0 || a.x >= c.X0 + KM || a.y < c.Y0 || a.y >= c.Y0 + KM) return; const V = (p, q, u, v) => { const [x, z] = this.L(c, p.x + p.ty * q, p.y - p.tx * q); D.p.push(x, p.z + .012, z); D.u.push(u, v, t, extra); return D.k++; };
    const h = w / 2 * d, k = V(a, lat - h, 0, 0); V(a, lat + h, w, 0); V(b, lat + h, w, l); V(b, lat - h, 0, l); d > 0 ? D.i.push(k, k + 1, k + 2, k, k + 2, k + 3) : D.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  decals(c) {
    const G = this.g; for (const { e } of c.edges) {
      const W = G.laneW(e), fs = G.feats.get(e) || [];
      for (const f of fs) { const sp = this.feat(e, f), n = G.nl(e, f.dir), h = G.halfAt(e, sp), wd = n * W - .3, lat = G.ow[e] ? G.mixAt(e, sp) : f.dir * (h - n * W / 2); f.type === 0 ? this.decal(c, e, sp, lat + G.shiftAt(e, sp), wd, .35, f.dir, 0) : this.decal(c, e, sp, lat + G.shiftAt(e, sp), wd, .75, f.dir, 1); }
      // pijlen op uitvoegstroken en voor verkeerslichten
      for (const q of G.aux.get(e) || []) if (q.kind & 1 && q.side > 0) for (let s = q.s0 + 40; s < q.s1 - 20; s += 60) this.decal(c, e, s, G.halfAt(e, s) + W / 2, 1.5, 6, 1, 3);
      for (const f of fs) if (f.type === 0) { const n = G.nl(e, f.dir), sp = this.feat(e, f); if (n > 1) for (let i = 0; i < n; i++) for (const d of [12, 38]) { const s = sp - f.dir * d; if (s < 4 || s > G.len[e] - 4) continue; this.decal(c, e, s, G.laneLat(e, i, s, f.dir), 1.4, 5, f.dir, i === 0 ? 3 : i === n - 1 ? 4 : 2); } }
    }
  }
  /** werkelijke plek van een stopstreep */
  feat(e, f) { return this.g.featS(e, f); }
  kerbs(c, E) { // trottoir in de bebouwde kom, alleen waar geen andere weg ligt
    const G = this.g, { e, A, seg, t0, t1, len } = E, S = c.S, TIL = [150, 148, 144], KRB = [186, 184, 178]; const both = !G.ow[e], o = {}, vrij = (p, side) => { for (const w of [1, 3.4]) { const l = side > 0 ? p.hi + w : p.lo - w; for (const q of G.near(p.x + p.ty * l, p.y - p.tx * l, 14, this._k ||= [])) { if (q.e === e || q.f) continue; G.section(q.e, q.s, o); if (q.o < 6 && Math.max(q.lat - o.hi, o.lo - q.lat) < 1.6) return false; } } return true; };
    for (const side of [1, -1]) { if (side < 0 && !both && G.lanes[e] > 1) continue; for (const i of seg) { const a = A[i], b = A[i + 1]; if (a.s < t0 + 1.5 || b.s > len - t1 - 1.5 || a.f || b.f || a.h < .1 || a.h > 1.2 || b.h > 1.2 || !vrij(a, side) || !vrij(b, side)) continue; const V = (p, o, y) => { const l = side > 0 ? p.hi + o : p.lo - o, [x, z] = this.L(c, p.x + p.ty * l, p.y - p.tx * l); return [x, p.z + y, z]; };
      const st = (o0, y0, o1, y1, col, m = 0) => side > 0 ? S.quad(V(a, o0, y0), V(a, o1, y1), V(b, o1, y1), V(b, o0, y0), col, m) : S.quad(V(a, o1, y1), V(a, o0, y0), V(b, o0, y0), V(b, o1, y1), col, m);
      st(-.02, -.02, 0, .11, KRB); st(0, .11, .16, .115, KRB); st(.16, .115, 2.0, .1, TIL, 5); st(2.0, .1, 2.08, .1, KRB); st(2.08, .1, 2.14, -.5, KRB); } }
  }
  structure(c, E) { // bruggen, tunnels, verdiepte ligging, vangrails
    const G = this.g, S = c.S, { e, A, seg } = E, cls = G.cls[e]; const V = (p, l, y) => { const [x, z] = this.L(c, p.x + p.ty * l, p.y - p.tx * l); return [x, y, z]; }; const strip = (a, b, l0, y0, l1, y1, col, m = 0) => S.quad(V(a, l0(a), y0(a)), V(a, l1(a), y1(a)), V(b, l1(b), y1(b)), V(b, l0(b), y0(b)), col, m);
    let acc = 14; for (const i of seg) {
      const a = A[i], b = A[i + 1]; if (a.hi - a.lo < .5 && b.hi - b.lo < .5) continue; const ms = (a.s + b.s) / 2, L = b.s - a.s, z = d => p => p.z + d, br = a.f === 1 && b.f === 1, tu = a.f === 2 && b.f === 2, hh = (a.h + b.h) / 2, big = hh > 1.3;
      if (br) { // dek
        const T = big ? 1.15 : .45; for (const s of [-1, 1]) { const l = s > 0 ? p => p.hi : p => p.lo, jn = G.joined(e, ms, s); if (jn) continue; const lo = p => l(p) + s * .42; if (s > 0) { strip(a, b, l, z(0), l, z(.22), CON); strip(a, b, l, z(.22), lo, z(.22), CON); strip(a, b, lo, z(.22), lo, z(-T), CON2); } else { strip(a, b, l, z(.22), l, z(0), CON); strip(a, b, lo, z(.22), l, z(.22), CON); strip(a, b, lo, z(-T), lo, z(.22), CON2); }
          if (!c.lod) { const q = p => l(p) + s * .2; strip(a, b, q, z(s > 0 ? .72 : 1.12), q, z(s > 0 ? 1.12 : .72), STEEL, 1); strip(a, b, q, z(s > 0 ? 1.12 : .72), q, z(s > 0 ? .72 : 1.12), STEEL, 1); const k = Math.max(1, Math.round(L / 2.4)); for (let j = 0; j < k; j++) { const p = G.pos(e, a.s + (j + .5) * L / k, 0, {}); G.section(e, p.s = a.s + (j + .5) * L / k, p); const [x, , zz] = V(p, q(p), 0); S.box(x, p.z + .2, zz, Math.atan2(p.ty, p.tx), .08, .08, .9, STEEL, 1); } } }
        strip(a, b, p => p.hi + .42, z(-T), p => p.lo - .42, z(-T), CON2);
        acc += L; if (big && hh > 3 && acc > 26) { acc = 0; const p = G.pos(e, ms, 0, {}); G.section(e, ms, p); let ok = true; for (const q of G.near(p.x, p.y, 30, this._n ||= [])) if (q.e !== e && q.z < p.z - 2.5) { const o = G.section(q.e, q.s, {}); if (q.lat > o.lo - 2.2 && q.lat < o.hi + 2.2) ok = false; } if (ok) { const w = p.hi - p.lo, g = this.gr(p.x, p.y) - 1.5, k = Math.max(2, Math.round(w / 7)), an = Math.atan2(p.ty, p.tx); for (let j = 0; j < k; j++) { const l = p.lo + (j + .5) * w / k, [x, , zz] = V(p, l, 0); S.cyl(x, g, zz, .55, .55, p.z - T - .8 - g, 10, CON, 0, false); } const [x, , zz] = V(p, (p.lo + p.hi) / 2, 0); S.box(x, p.z - T - .85, zz, an, 1.3, w * .94, .86, CON, 0, true); } }
      } else if (tu) {
        const H = 5.4, LT = [176, 178, 172], TOP = [58, 58, 58]; strip(a, b, p => p.hi, z(-.1), p => p.hi, z(1.2), [66, 74, 84], 0); strip(a, b, p => p.hi, z(1.2), p => p.hi, z(H), LT, 7); strip(a, b, p => p.lo, z(1.2), p => p.lo, z(-.1), [66, 74, 84], 0); strip(a, b, p => p.lo, z(H), p => p.lo, z(1.2), LT, 7); strip(a, b, p => p.hi, z(H), p => p.lo, z(H), TOP, 7);
        for (const f of [.3, .7]) { const l = p => p.lo + (p.hi - p.lo) * f; strip(a, b, p => l(p) + .16, z(H - .1), p => l(p) - .16, z(H - .1), [255, 246, 225], 4); }
      } else if (a.h < .06 || b.h < .06) { // open tunnelbak
        for (const s of [-1, 1]) { if (G.joined(e, ms, s)) continue; const l = s > 0 ? p => p.hi : p => p.lo, top = p => Math.max(p.z + .9, this.gr(p.x + p.ty * l(p), p.y - p.tx * l(p)) + .85), lo = p => l(p) + s * .45, g = p => this.gr(p.x + p.ty * l(p), p.y - p.tx * l(p)) - .4; if (s > 0) { strip(a, b, l, z(-.1), l, top, CON); strip(a, b, l, top, lo, top, CON); strip(a, b, lo, top, lo, g, CON2); } else { strip(a, b, l, top, l, z(-.1), CON); strip(a, b, lo, top, l, top, CON); strip(a, b, lo, g, lo, top, CON2); } }
        const m = a.f === 2 ? a : b.f === 2 ? b : null; if (m) { const H = 5.4, g = this.gr(m.x, m.y) + 1, d = m === b ? -1 : 1, l0 = m.lo - .5, l1 = m.hi + .5; if (g > m.z + H) { const q = [V(m, l0, m.z + H), V(m, l1, m.z + H), V(m, l1, g), V(m, l0, g)]; d < 0 ? S.quad(q[0], q[1], q[2], q[3], CON) : S.quad(q[1], q[0], q[3], q[2], CON); } }
      }
      if (c.lod || tu) continue;
      // vangrail
      for (const s of [-1, 1]) { const t = G.barrier(e, ms, s, a, b); if (t !== 1) continue; const l = p => (s > 0 ? p.hi : p.lo) + s * .3; const prof = [[0, .42], [.07, .5], [0, .58], [.07, .66], [0, .74]]; for (let j = 0; j < 4; j++) { const [o0, y0] = prof[j], [o1, y1] = prof[j + 1]; if (s > 0) strip(a, b, p => l(p) - o0, z(y0), p => l(p) - o1, z(y1), STEEL, 1); else strip(a, b, p => l(p) + o1, z(y1), p => l(p) + o0, z(y0), STEEL, 1); } strip(a, b, p => l(p) + s * .02, z(s > 0 ? .74 : .42), p => l(p) + s * .02, z(s > 0 ? .42 : .74), STEEL, 1);
        const k = Math.max(1, Math.round(L / 4)); for (let j = 0; j < k; j++) { const q = a.s + (j + .5) * L / k, p = G.pos(e, q, 0, {}); G.section(e, q, p); const [x, , zz] = V(p, l(p) + s * .1, 0); S.box(x, p.z - .45, zz, Math.atan2(p.ty, p.tx), .1, .14, 1.12, STEEL, 1); } }
    }
  }
  // ---------- gebouwen ----------
  buildings(c) {
    const R = c.R; if (!R) return; const Q = .2, A = [], B = [], G = this.g; const bays = c.around.map(([p, t]) => this.bay(p, t)), free = (x, y, r) => { for (const b of bays) { const u = (x - b.x) * b.tx + (y - b.y) * b.ty, v = (x - b.x) * b.rx + (y - b.y) * b.ry; if (u > b.site[0] - r && u < b.site[1] + r && v > b.site[2] - r && v < b.site[3] + r) return false; } return true; };
    const HGT = [6, 8, 14, 9, 13, 7, 7, 5.5, 16, 3, 11, 9]; const wm = []; for (let i = 0; i < R.px.length; i++) if (R.ptt[i] === 1) { const x = R.px[i] * Q + R.x0, y = R.py[i] * Q + R.y0; if (x > c.X0 - 20 && x < c.X0 + KM + 20 && y > c.Y0 - 20 && y < c.Y0 + KM + 20) wm.push([x, y]); } const voet = (x, y) => wm.some(([a, b]) => Math.hypot(a - x, b - y) < 13);
    for (const i of R.cB[c.ci]) { const x = R.bx[i] * Q + R.x0, y = R.by[i] * Q + R.y0, w = R.bw[i] / 10, d = R.bd[i] / 10, t = R.bt[i], s = hash(R.bx[i], R.by[i], t); if (c.lod && w * d < 120 && s > .35) continue; if (!free(x, y, Math.min(w, d) * .4) || voet(x, y)) continue; let h = R.bh[i] / 2; if (h < 2) h = HGT[t] * (.85 + s * .4); const [lx, lz] = this.L(c, x, y); A.push(lx, this.gr(x, y) - .15, lz, R.ba[i] / 256 * Math.PI); B.push(w, d, h, t + s * .99); }
    c.out.bldA = new Float32Array(A); c.out.bldB = new Float32Array(B); c.out.nBld = A.length / 4;
    // grote panden met hun echte plattegrond
    const P = [], N = [], U = [], T = [], I = []; let n = 0; const g = R.prism; const v = (x, y, z, nx, ny, nz, a, b, t, s, h) => { P.push(x, y, z); N.push(nx * 127, ny * 127, nz * 127, 0); U.push(a, b); T.push(t, s, h, 0); return n++; };
    for (const i of R.cPr[c.ci]) { let pts = []; for (let j = g.st[i]; j < g.st[i + 1]; j++) pts.push([g.X[j] + R.x0 - c.X0, g.Y[j] + R.y0 - c.Y0]); if (pts.length < 3) continue; let ar = 0, mx = 0, my = 0; for (let j = 0; j < pts.length; j++) { const a = pts[j], b = pts[(j + 1) % pts.length]; ar += a[0] * b[1] - b[0] * a[1]; mx += a[0]; my += a[1]; } mx /= pts.length; my /= pts.length; if (!free(mx + c.X0, my + c.Y0, 0) || voet(mx + c.X0, my + c.Y0)) continue; if (ar < 0) pts.reverse();
      const t = R.prt[i], s = hash(pts[0][0] * 5, pts[0][1] * 5, i), h = Math.max(R.prh[i] / 2, 0) < 2.5 ? HGT[t] * (.85 + s * .4) : R.prh[i] / 2, y = this.gr(mx + c.X0, my + c.Y0) - .2; let u = 0;
      for (let j = 0; j < pts.length; j++) { const a = pts[j], b = pts[(j + 1) % pts.length], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy); if (l < .3) continue; const nx = dy / l, nz = dx / l, k = v(a[0], y, -a[1], nx, 0, nz, u, 0, t, s, h); v(b[0], y, -b[1], nx, 0, nz, u + l, 0, t, s, h); v(b[0], y + h, -b[1], nx, 0, nz, u + l, h, t, s, h); v(a[0], y + h, -a[1], nx, 0, nz, u, h, t, s, h); I.push(k, k + 1, k + 2, k, k + 2, k + 3); u += l; }
      const f = ShapeUtils.triangulateShape(pts.map(p => new Vector2(p[0], p[1])), []), k = n; for (const p of pts) v(p[0], y + h, -p[1], 0, 1, 0, p[0], p[1], t + 32, s, h); for (const q of f) I.push(k + q[0], k + q[1], k + q[2]); c.out.y1 = Math.max(c.out.y1, y + h); }
    if (n) c.out.prism = { pos: new Float32Array(P), nor: new Int8Array(N), u: new Float32Array(U), b: new Float32Array(T), idx: n > 65535 ? new Uint32Array(I) : new Uint16Array(I) };
  }
  // ---------- spoor, geluidsschermen, hoogspanning ----------
  lines(c) {
    const R = c.R, S = c.S, W = []; if (!R) return; const l = R.lines; c.rows = [];
    for (const i of R.cL[c.ci]) { const t = R.lt[i], a = l.st[i], b = l.st[i + 1];
      if (t === 41) { for (let j = a; j + 1 < b; j++) { const p = [l.X[j] + R.x0, l.Y[j] + R.y0], q = [l.X[j + 1] + R.x0, l.Y[j + 1] + R.y0], mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2; if (mx < c.X0 || mx >= c.X0 + KM || my < c.Y0 || my >= c.Y0 + KM) continue; const L = Math.hypot(q[0] - p[0], q[1] - p[1]); if (L < 60 || L > 700) continue; const h = clamp(R.lw[i] || 40, 24, 60), rx = (q[1] - p[1]) / L, ry = -(q[0] - p[0]) / L, g0 = this.gr(...p), g1 = this.gr(...q), N = c.lod ? 5 : 10; for (const [o, y] of [[-7.5, .62], [7.5, .62], [-5.6, .8], [5.6, .8], [-9, .62], [9, .62], [0, 1]]) { let u = null; for (let k = 0; k <= N; k++) { const f = k / N, [x, z] = this.L(c, p[0] + (q[0] - p[0]) * f + rx * o, p[1] + (q[1] - p[1]) * f + ry * o), yy = g0 + (g1 - g0) * f + h * y - (y < 1 ? L * L / 26000 : L * L / 40000) * 4 * f * (1 - f); if (u) W.push(...u, x, yy, z); u = [x, yy, z]; } } } continue; }
      if (t === 30) { c.rows.push([a, b]); continue; }
      if (t === 40 && !c.lod) { const h = clamp((R.lw[i] || 8) / 2, 2.5, 7); let u = null, w = 0; for (let j = a; j < b; j++) { const x = l.X[j] + R.x0, y = l.Y[j] + R.y0; if (u) { const mx = (u[0] + x) / 2, my = (u[1] + y) / 2; if (mx >= c.X0 && mx < c.X0 + KM && my >= c.Y0 && my < c.Y0 + KM) this.wall(c, u, [x, y], h, w); w += Math.hypot(x - u[0], y - u[1]); } u = [x, y]; } continue; }
      if (t === 23 && !c.lod) { let u = null; for (let j = a; j < b; j++) { const q = [l.X[j] + R.x0, l.Y[j] + R.y0]; if (u) this.rail(c, u, q); u = q; } }
    }
    if (W.length) c.out.wires = new Float32Array(W);
  }
  wall(c, p, q, h, off) { const S = c.S, L = Math.hypot(q[0] - p[0], q[1] - p[1]), an = Math.atan2(q[1] - p[1], q[0] - p[0]), n = Math.max(1, Math.round(L / 4)); for (let i = 0; i < n; i++) { const f = (i + .5) / n, x = p[0] + (q[0] - p[0]) * f, y = p[1] + (q[1] - p[1]) * f, [a, b] = this.L(c, x, y), g = this.gr(x, y) - .3, s = hash(Math.round(off / 40), 9) > .5; S.box(a, g, b, an, L / n - .16, .14, h * .72, s ? [122, 132, 104] : [150, 128, 104], 5); S.box(a, g + h * .72, b, an, L / n - .16, .06, h * .28 + .3, [176, 200, 204], 3); const [u, v] = this.L(c, p[0] + (q[0] - p[0]) * i / n, p[1] + (q[1] - p[1]) * i / n); S.box(u, g, v, an, .18, .24, h + .35, DARK, 1); } }
  rail(c, p, q) { const S = c.S, L = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.ceil(L / 60)); for (let i = 0; i < n; i++) { const A = [p[0] + (q[0] - p[0]) * i / n, p[1] + (q[1] - p[1]) * i / n], B = [p[0] + (q[0] - p[0]) * (i + 1) / n, p[1] + (q[1] - p[1]) * (i + 1) / n], mx = (A[0] + B[0]) / 2, my = (A[1] + B[1]) / 2; if (mx < c.X0 || mx >= c.X0 + KM || my < c.Y0 || my >= c.Y0 + KM) continue; const l = L / n, rx = (B[1] - A[1]) / l, ry = -(B[0] - A[0]) / l, g0 = this.gr(...A), g1 = this.gr(...B), V = (P, g, o, y) => { const [x, z] = this.L(c, P[0] + rx * o, P[1] + ry * o); return [x, g + y, z]; }, st = (o0, y0, o1, y1, col, m) => S.quad(V(A, g0, o0, y0), V(A, g0, o1, y1), V(B, g1, o1, y1), V(B, g1, o0, y0), col, m); st(-3, -.1, -1.7, .28, [120, 112, 104], 8); st(-1.7, .28, 1.7, .28, [120, 112, 104], 8); st(1.7, .28, 3, -.1, [120, 112, 104], 8); for (const o of [-.72, .72]) { st(o - .035, .44, o + .035, .44, [150, 146, 142], 1); st(o + .035, .44, o + .035, .28, [98, 74, 58], 1); st(o - .035, .28, o - .035, .44, [98, 74, 58], 1); } } }
  // ---------- windmolens, masten, tanks ----------
  points(c) {
    const R = c.R, S = c.S, T = []; if (!R) return; const Q = .2;
    for (const i of R.cPt[c.ci]) { const X = R.px[i] * Q + R.x0, Y = R.py[i] * Q + R.y0, t = R.ptt[i], h = R.pth[i], r = R.ptr[i] / 2, [x, z] = this.L(c, X, Y), g = this.gr(X, Y) - .4; c.out.y1 = Math.max(c.out.y1, g + h + (t === 1 ? r : 0));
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
  furniture(c) {
    const G = this.g, S = c.S, La = c.La, R = c.R; const at = (e, s, lat) => { const p = G.pos(e, s, lat, {}); p.in = p.x >= c.X0 && p.x < c.X0 + KM && p.y >= c.Y0 && p.y < c.Y0 + KM; [p.lx, p.lz] = this.L(c, p.x, p.y); p.a = Math.atan2(p.ty, p.tx); return p; };
    const pole = (x, y, z, h, a, arm, col = STEEL) => { S.cyl(x, y - .3, z, .1, .06, h + .3, 7, col, 1, false); const ca = Math.sin(a) * arm, sa = Math.cos(a) * arm; S.bar([x, y + h, z], [x + ca, y + h + .25, z + sa], .08, col, 1); S.box(x + ca, y + h + .18, z + sa, a, .32, .8, .12, DARK, 1); S.box(x + ca, y + h + .165, z + sa, a, .24, .62, .02, [255, 236, 200], 2, true); La.push(x + ca, y + h + .1, z + sa, h); };
    for (const { e, A, lit, style, t0, t1, len } of c.edges) {
      const cls = G.cls[e], ow = G.ow[e], link = G.link[e], mw = cls === 0 && !link;
      if (lit) { const st = mw ? 55 : 36, H = mw ? 11.5 : style === 4 ? 7.2 : 9; for (let s = st / 2; s < len; s += st) { if (s < t0 || s > len - t1) continue; const p = at(e, s, 0); if (!p.in || p.f === 2) continue; G.section(e, s, p); const sd = mw || link ? 1 : (Math.round(s / st) & 1 ? 1 : -1); if (G.joined(e, s, sd)) continue; const lat = sd > 0 ? p.hi + (style === 4 ? 2.25 : 1.1) : p.lo - (style === 4 ? 2.25 : 1.1), q = at(e, s, lat); pole(q.lx, p.z, q.lz, H, p.a + (sd > 0 ? Math.PI : 0), style === 4 ? 1.6 : 2.4); } }
      const rd = (d) => { if (ow && d < 0) return; const s0 = d > 0 ? 0 : len, side = d; const spot = (k, off = 1.2) => { const s = s0 + d * k; if (s < 1 || s > len - 1) return null; const p = at(e, s, 0); if (!p.in || p.f) return null; G.section(e, s, p); if (G.joined(e, s, side)) return null; const lat = side > 0 ? p.hi + off + (style === 4 ? 3.2 : 0) : p.lo - off - (style === 4 ? 3.2 : 0), q = at(e, s, lat); q.z = p.z; q.a = d > 0 ? p.a : p.a + Math.PI; return q; };
        // snelheidsbord waar de limiet verandert
        const pr = G.contC(e, d > 0 ? 0 : 1), pl = pr < 0 ? 0 : G.lim[pr >> 1]; if (pl !== G.lim[e] && len > 45 && (cls < 2 || G.lim[e] !== 50)) { const q = spot(Math.min(18, len * .3)); if (q) { S.cyl(q.lx, q.z - .4, q.lz, .04, .04, 3, 6, STEEL, 1, false); c.out.signs.push({ k: 'lim', v: G.lim[e], x: q.lx, y: q.z + 2.3, z: q.lz, a: q.a, r: mw ? .52 : .4 }); } }
        // reflectorpaaltjes en hectometerbordjes
        if (cls <= 1 || style === 2) for (let s = 50; s < len - 20; s += 50) { const q = spot(s, .75); if (!q) continue; S.box(q.lx, q.z - .3, q.lz, q.a, .06, .13, 1.15, WHITE); S.box(q.lx, q.z + .62, q.lz, q.a, .075, .1, .14, [210, 40, 30], 10); if (mw && s % 100 === 0) { S.box(q.lx, q.z + .84, q.lz, q.a, .04, .5, .34, [0, 104, 70], 10); } }
      }; rd(1); rd(-1);
      // matrixportalen
      if (mw && ow && G.lanes[e] >= 2) { const base = hash(G.refId(e), 11) * 300; for (let s = 350 + base; s < len - 200; s += 900) this.gantry(c, e, s, at); }
      for (const f of G.feats.get(e) || []) if (f.type === 0) this.signal(c, e, f, at); else { const sp = this.feat(e, f), p = at(e, sp, 0); if (!p.in) continue; G.section(e, sp, p); const lat = f.dir > 0 ? p.hi + .9 : p.lo - .9, q = at(e, sp, lat); S.cyl(q.lx, p.z - .4, q.lz, .04, .04, 2.9, 6, STEEL, 1, false); c.out.signs.push({ k: 'B6', x: q.lx, y: p.z + 2.2, z: q.lz, a: f.dir > 0 ? p.a : p.a + Math.PI, r: .42 }); }
    }
    if (R) for (const i of R.cLa[c.ci]) { const X = R.lx[i] * .2 + R.x0, Y = R.ly[i] * .2 + R.y0, [x, z] = this.L(c, X, Y); if (hash(R.lx[i], R.ly[i]) < .5 && !c.occ(x, -z)) pole(x, this.gr(X, Y), z, 5, hash(R.lx[i], R.ly[i], 2) * 6, .3); }
    // afritborden
    for (const g of this.exits()) { if (g.x < c.X0 || g.x >= c.X0 + KM || g.y < c.Y0 || g.y >= c.Y0 + KM) continue; const p = at(g.e, g.s, 0); G.section(g.e, g.s, p); if (p.f) continue; this.board(c, g, p, at); }
    // flitspalen en trajectcontrole
    for (const f of this.cams || []) { if (f.x < c.X0 || f.x >= c.X0 + KM || f.y < c.Y0 || f.y >= c.Y0 + KM) continue; const p = at(f.e, f.s, 0); G.section(f.e, f.s, p); if (f.k === 'paal') { const lat = f.d > 0 ? p.hi + 1.5 : p.lo - 1.5, q = at(f.e, f.s, lat), a = f.d > 0 ? p.a : p.a + Math.PI; S.cyl(q.lx, p.z - .3, q.lz, .16, .14, 2.7, 10, [112, 118, 122], 1, false); S.cyl(q.lx, p.z + 2.35, q.lz, .3, .3, .95, 14, [96, 101, 106], 1); S.box(q.lx - Math.cos(a) * .22, p.z + 2.55, q.lz + Math.sin(a) * .22, a, .2, .34, .5, [22, 24, 26], 3); } else this.gantry(c, f.e, f.s, at, true); }
  }
  gantry(c, e, s, at, cam = false) { const G = this.g, S = c.S, p = at(e, s, 0); if (!p.in || p.f || G.joined(e, s, 1) || G.joined(e, s, -1)) return; G.section(e, s, p); const l0 = p.lo - 1.1, l1 = p.hi + 1.3, a = at(e, s, l0), b = at(e, s, l1), y = p.z, H = 6.6; for (const q of [a, b]) { S.box(q.lx, y - .5, q.lz, p.a, .42, .42, H + .9, STEEL, 1); S.box(q.lx, y - .4, q.lz, p.a, 1, 1, .7, CON); } for (const h of [H - .25, H + .55]) for (const o of [-.35, .35]) { const dx = Math.cos(p.a) * o, dz = -Math.sin(p.a) * o; S.bar([a.lx + dx, y + h, a.lz + dz], [b.lx + dx, y + h, b.lz + dz], .11, STEEL, 1); } const k = Math.round((l1 - l0) / 1.4); for (let i = 0; i < k; i++) { const u = at(e, s, l0 + (l1 - l0) * i / k), v = at(e, s, l0 + (l1 - l0) * (i + 1) / k); for (const o of [-.35, .35]) { const dx = Math.cos(p.a) * o, dz = -Math.sin(p.a) * o; S.bar([u.lx + dx, y + H + (i & 1 ? .55 : -.25), u.lz + dz], [v.lx + dx, y + H + (i & 1 ? -.25 : .55), v.lz + dz], .07, STEEL, 1); } }
    const L = []; for (let i = 0; i < G.lanes[e]; i++) { const q = at(e, s, G.laneLat(e, i, s)); if (cam) { S.box(q.lx - Math.cos(p.a) * .6, y + H - .75, q.lz + Math.sin(p.a) * .6, p.a, .55, .26, .24, WHITE); continue; } S.box(q.lx, y + H - 1.35, q.lz, p.a, .3, 1.15, 1.15, [26, 28, 30], 0, true); L.push([q.lx - Math.cos(p.a) * .17, y + H - .775, q.lz + Math.sin(p.a) * .17]); } if (!cam) c.out.gantries.push({ e, s, a: p.a, p: L }); }
  signal(c, e, f, at) { const G = this.g, S = c.S, sp = this.feat(e, f), p = at(e, sp, 0); if (!p.in) return; G.section(e, sp, p); const a = f.dir > 0 ? p.a : p.a + Math.PI, lat = f.dir > 0 ? p.hi + .7 : p.lo - .7, q = at(e, sp, lat), y = p.z, n = G.nl(e, f.dir), W = G.laneW(e); const BL = [24, 26, 28], YE = [240, 240, 236]; const head = (x, yy, z, back) => { S.box(x, yy, z, a, .22, .34, .98, BL, 0, true); if (back) { S.box(x + Math.cos(a) * .12, yy - .14, z - Math.sin(a) * .12, a, .02, .66, 1.26, YE); S.box(x + Math.cos(a) * .105, yy - .1, z - Math.sin(a) * .105, a, .02, .58, 1.18, BL); } c.out.lights.push({ e, d: f.dir, s: sp, x: x - Math.cos(a) * .125, y: yy, z: z + Math.sin(a) * .125, a }); };
    for (let i = 0; i < 5; i++) S.box(q.lx, y - .3 + i * .52, q.lz, a, .12, .12, .52, i & 1 ? [30, 30, 30] : WHITE); head(q.lx, y + 2.3, q.lz, false); if (n > 1 || W > 3.2) { S.cyl(q.lx, y + 2.2, q.lz, .09, .07, 3.6, 8, STEEL, 1, false); const o = at(e, sp, G.laneLat(e, n - 1, sp, f.dir)); S.bar([q.lx, y + 5.8, q.lz], [o.lx, y + 5.9, o.lz], .11, STEEL, 1); for (let i = 0; i < n; i++) { const u = at(e, sp, G.laneLat(e, i, sp, f.dir)); head(u.lx, y + 4.75, u.lz, true); } } }
  /** alle bewegwijzering van Nederland, één keer berekend */
  exits() {
    if (this._ex) return this._ex; const G = this.g, out = this._ex = []; const J = G.meta.junctions;
    for (const g of G.gores) { if (!g.fwd || G.cls[g.from] > 1) continue; const j = J[g.node], dst = (G.dest(g.link) || '').split('|').filter(Boolean), thr = (G.dest(g.main) || '').split('|').filter(Boolean), ref = G.ref(g.main) || G.ref(g.from); if (!dst.length && !j) continue; let e = g.from, d = 0; const place = (dist, k) => { let e = g.from, r = dist; while (r > G.len[e]) { r -= G.len[e]; const q = G.contC(e, 0); if (q < 0 || !(q & 1) || !G.ow[q >> 1] || G.link[q >> 1]) return; e = q >> 1; } const s = G.len[e] - r, p = G.pos(e, s, 0, {}); if (s < 3) return; out.push({ k, e, s, x: p.x, y: p.y, no: j?.[0] || '', nm: j?.[1] || '', dst, thr, ref, side: g.side, dist }); };
      if (G.cls[g.main] === 0) { place(1200, 'voor'); place(610, 'voor'); } place(G.cls[g.main] ? 165 : 265, 'portaal'); { const s = Math.min(G.len[g.link] - 1, g.g + 14); if (s > 0) { const p = G.pos(g.link, s, 0, {}); out.push({ k: 'uit', e: g.link, s, x: p.x, y: p.y, no: j?.[0] || '', nm: '', dst: [], thr: [], ref, side: g.side }); } } }
    return out;
  }
  board(c, g, p, at) {
    const S = c.S, G = this.g, y = p.z; const put = (lat, h, w, ht, d) => { const q = at(g.e, g.s, lat); c.out.signs.push({ k: 'anwb', x: q.lx - Math.cos(p.a) * .1, y: y + h, z: q.lz + Math.sin(p.a) * .1, a: p.a, w, h: ht, d }); return q; };
    if (g.k === 'uit') { const lat = g.side > 0 ? p.l - 1.1 : p.r + 1.1, q = at(g.e, g.s, lat); S.cyl(q.lx, y - .3, q.lz, .05, .05, 2.6, 6, STEEL, 1, false); c.out.signs.push({ k: 'anwb', x: q.lx, y: y + 1.6, z: q.lz, a: p.a, w: 1.7, h: .95, d: { t: 'uit', no: g.no } }); return; }
    if (g.k === 'voor') { if (G.joined(g.e, g.s, 1)) return; const w = 4.4, h = 3, lat = p.hi + 1.4 + w / 2; const q = put(lat, 1.7, w, h, { t: 'voor', no: g.no, nm: g.nm, dst: g.dst.slice(0, 4), m: Math.round(g.dist / 100) * 100 }); for (const o of [-1.4, 1.4]) { const u = at(g.e, g.s, lat + o); S.box(u.lx, this.gr(u.x, u.y) - .4, u.lz, p.a, .16, .16, y + 4.8 - this.gr(u.x, u.y), STEEL, 1); } S.box(q.lx, y + 1.7, q.lz, p.a, .06, w, h, [120, 124, 128], 1); return; }
    // portaal boven de weg
    const l0 = p.lo - 1, l1 = p.hi + 1, a = at(g.e, g.s, l0), b = at(g.e, g.s, l1), H = 6.2, W = G.laneW(g.e), n = G.lanes[g.e]; for (const q of [a, b]) { S.box(q.lx, y - .5, q.lz, p.a, .4, .4, H + 1.8, STEEL, 1); } for (const h of [H + .1, H + 1.1]) S.bar([a.lx, y + h, a.lz], [b.lx, y + h, b.lz], .2, STEEL, 1); const k = Math.round((l1 - l0) / 1.6); for (let i = 0; i < k; i++) { const u = at(g.e, g.s, l0 + (l1 - l0) * i / k), v = at(g.e, g.s, l0 + (l1 - l0) * (i + 1) / k); S.bar([u.lx, y + H + (i & 1 ? 1.1 : .1), u.lz], [v.lx, y + H + (i & 1 ? .1 : 1.1), v.lz], .09, STEEL, 1); }
    const ex = Math.max(3.4, p.side < 0 ? p.aL : p.aR), wT = Math.max(3.6, n * W * .72), hs = 2.5, cT = 0, cE = g.side > 0 ? p.r + ex / 2 - .1 : p.l - ex / 2 + .1; const thr = g.thr.length ? g.thr : g.ref ? [g.ref] : []; if (thr.length) { const q = put(cT - .3 * g.side, H - .5, Math.min(wT, 7), hs, { t: 'door', dst: thr.slice(0, 3), ref: g.ref, n }); S.box(q.lx, y + H - .5, q.lz, p.a, .08, Math.min(wT, 7), hs, [110, 114, 118], 1); } const q = put(cE, H - .5, 3.6, hs, { t: 'af', no: g.no, nm: g.nm, dst: g.dst.slice(0, 3), side: g.side }); S.box(q.lx, y + H - .5, q.lz, p.a, .08, 3.6, hs, [110, 114, 118], 1);
  }
  // ---------- bedrijven, vestigingen, tankstations ----------
  bay(p, t) { return bayOf(this.g, p, t); }
  site(c, p, t) { const B = this.bay(p, t), S = c.S, [ox, oz] = this.L(c, B.x, B.y), ca = Math.cos(B.a), sa = Math.sin(B.a); const P = (u, v) => [ox + ca * u + sa * v, oz - sa * u + ca * v]; poiParts({ S, P, B, p, t, y: B.z, lod: c.lod, signs: c.out.signs, park: c.out.park, lamps: c.La, hash }); c.out.y1 = Math.max(c.out.y1, B.z + 40); }
  // ---------- bomen en struiken ----------
  plants(c) {
    const G = this.g, T = [], X0 = c.X0, Y0 = c.Y0, R = c.R, pa = c.pa, pb = c.pb, lod = c.lod; const y = (x, n) => this.gr(X0 + x, Y0 + n); const F = c.lod ? 1.7 : 1;
    // zichtlijnen: voor een bord langs de weg staat geen boom (ook niet voor een bord net over de rand van dit stuk)
    const zicht = c.out.signs.map(q => [q.x, -q.z, Math.cos(q.a), Math.sin(q.a), q.w / 2, q.k === 'lim' ? 50 : 120]); if (!lod) for (const g of this.exits()) { const u = g.x - X0, v = g.y - Y0; if (g.k !== 'voor' || u < -120 || v < -120 || u > KM + 120 || v > KM + 120 || (u >= 0 && v >= 0 && u < KM && v < KM)) continue; const p = G.pos(g.e, g.s, 0, {}); G.section(g.e, g.s, p); const l = p.hi + 3.6; zicht.push([p.x + p.ty * l - X0, p.y - p.tx * l - Y0, p.tx, p.ty, 2.2, 120]); }
    const tree = (x, n, k, h) => { if (x < 0 || n < 0 || x >= KM || n >= KM || h > 3.4 && c.vrij(x, n)) return; for (const [bx, by, ca, sa, hw, D] of zicht) { const dx = x - bx, dy = n - by, voor = -dx * ca - dy * sa, op = dx * sa - dy * ca; if (voor > -4 && voor < D && op > -hw - 12 && op < hw + .8 + Math.min(5, h * .34)) return; } T.push([x, y(x, n) - .1, -n, k, h, hash(x * 10, n * 10, 4) * .99 + (lod ? 10 : 0)]); }, ok = (x, n) => !c.occ(x, n);
    // bossen, struweel, boomgaarden
    const st = lod ? 17 : 8.5, m = Math.floor(KM / st); for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { const h = hash(i + c.cx * 131, j + c.cy * 173, 1), h2 = hash(i + c.cx * 131, j + c.cy * 173, 2), x = (i + .15 + h * .7) * st, n = (j + .15 + h2 * .7) * st, k = c.at(x, n), id = pb[k + 1] >> 4; if (pb[k] > 90) continue;
      if (pa[k + 1] > 128) { if (ok(x, n)) tree(x, n, id === 1 ? (h2 < .72 ? 4 : 5) : h < .55 ? 0 : h < .8 ? 2 : 1 + (h2 > .5 ? -1 : 5), id === 1 ? 13 + h * 9 : 11 + h2 * 9); }
      else if (pa[k] > 128) { if (id === 8 && h < .6) ok(x, n) && tree(x, n, 6, 2 + h2 * 3); else if (id === 7 && h < .05) tree(x, n, 4, 5 + h2 * 5); else if (id === 9 && h < .08) tree(x, n, 3, 4 + h2 * 5); else if (id === 10 && h < (lod ? .35 : .2)) ok(x, n) && tree(x, n, h2 < .4 ? 0 : h2 < .65 ? 2 : 6, 4 + h2 * 8); else if (id === 14 && h < .4) ok(x, n) && tree(x, n, h2 < .5 ? 0 : 1, 9 + h2 * 8); else if (id === 11 && h < .05) ok(x, n) && tree(x, n, h2 < .5 ? 0 : 6, 3 + h2 * 8); } }
    if (!lod) for (let n = 3; n < KM; n += 3.6) for (let x = 3; x < KM; x += 3.6) { const k = c.at(x, n); if (pa[k] > 160 && pb[k + 1] >> 4 === 12 && pb[k] < 60 && ok(x, n)) { const an = (pb[k + 1] & 15) / 16 * Math.PI, v = -x * Math.sin(an) + n * Math.cos(an); if (((v % 4.4) + 4.4) % 4.4 < 1.3) tree(x + hash(x, n) * .6, n, 6, 2.7); } }
    if (R) { for (const i of R.cT[c.ci]) { const x = R.tx[i] * .2 + R.x0 - X0, n = R.ty[i] * .2 + R.y0 - Y0, h = hash(R.tx[i], R.ty[i]); if (lod && h > .5) continue; if (ok(x, n)) tree(x, n, R.tk[i] ? 4 : h < .5 ? 0 : h < .7 ? 2 : h < .85 ? 1 : 3, 7 + h * 9); }
      const l = R.lines; for (const [a, b] of c.rows || []) { const kd = hash(a, b) < .5 ? 0 : 1; for (let j = a; j + 1 < b; j++) { const x0 = l.X[j] + R.x0 - X0, n0 = l.Y[j] + R.y0 - Y0, dx = l.X[j + 1] - l.X[j], dy = l.Y[j + 1] - l.Y[j], L = Math.hypot(dx, dy), k = Math.max(1, Math.round(L / (lod ? 18 : 9))); for (let q = 0; q < k; q++) { const x = x0 + dx * (q + .5) / k, n = n0 + dy * (q + .5) / k; if (ok(x, n)) tree(x, n, kd, 12 + hash(q, j) * 5); } } } }
    // laanbomen langs N-wegen, bosjes in snelwegbermen
    for (const { e, A, seg, len, t0, t1, style } of c.edges) {
      const cls = G.cls[e], lane = !G.link[e] && cls >= 1 && G.lim[e] >= 60 && hash(e, 21) < .42, kd = hash(e, 22) < .6 ? 0 : 1; if (!seg.length) continue; const s0 = A[seg[0]].s, s1 = A[seg[seg.length - 1] + 1].s; const P = {};
      if (lane) for (let s = Math.ceil(Math.max(s0, 30) / 13) * 13; s < Math.min(s1, len - 30); s += lod ? 26 : 13) { G.pos(e, s, 0, P); if (P.f || P.z - G.ground(P.x, P.y) > .8) continue; G.section(e, s, P); for (const sd of [-1, 1]) { if (sd < 0 && G.ow[e]) continue; const l = sd > 0 ? P.hi + 3.6 : P.lo - 3.6, x = P.x + P.ty * l - X0, n = P.y - P.tx * l - Y0; if (x < 0 || n < 0 || x >= KM || n >= KM) continue; const k = c.at(x, n); if (pb[k] < 90 && ok(x, n) && hash(s, e, sd) < .93) tree(x, n, kd, 14 + hash(s, e) * 4); } }
      if (cls === 0 || lane === false) for (let s = Math.ceil(s0 / 9) * 9; s < s1; s += lod ? 27 : 9) { const nz = hash(Math.floor(s / 170), e, 31); if (nz > (cls === 0 ? .45 : .16)) continue; G.pos(e, s, 0, P); if (P.f || P.z - G.ground(P.x, P.y) > 1) continue; G.section(e, s, P); const sd = hash(s, e, 32) < .72 || cls > 0 ? 1 : -1; if (sd < 0 && G.ow[e]) continue; const l = P.hi + 9 + hash(s, e, 33) * 14, x = P.x + P.ty * l - X0, n = P.y - P.tx * l - Y0; if (x < 0 || n < 0 || x >= KM || n >= KM) continue; const k = c.at(x, n); if (pb[k] < 60 && pa[k] < 40 && pa[k + 2] < 40 && ok(x, n)) { const h = hash(s, e, 34); tree(x, n, h < .55 ? 6 : h < .8 ? 2 : 0, h < .55 ? 2 + h * 5 : 6 + h * 7); } }
    }
    const cell = q => Math.min(7, Math.floor(-q[2] / 125)) * 8 + Math.min(7, Math.floor(q[0] / 125)); const pack = (L, w) => { const cn = new Uint32Array(65); for (const q of L) cn[cell(q) + 1]++; for (let i = 0; i < 64; i++) cn[i + 1] += cn[i]; const at = cn.slice(), o = new Float32Array(L.length * w); for (const q of L) { let k = at[cell(q)]++ * w; for (let i = 0; i < w; i++) o[k++] = q[i]; } return [o, cn]; };
    [c.out.trees, c.out.treeCells] = pack(T, 6);
  }
}
const id0 = i => `rgb(0,${Math.min(255, i * 16)},0)`;

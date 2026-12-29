// Hagen langs tuinen en stoepen: een geknipte kern die altijd te zien is, en daaromheen losse takjes blad zolang je dichtbij bent.
import { verstek } from './huis.js';
import { GRAS } from './grasdata.js';
const { hypot, ceil, cos, sin, min, max, floor } = Math, CEL = 125;
const h1 = (a, b) => { let t = Math.imul(a ^ 0x9E3779B9, 0x85EBCA6B) ^ Math.imul(b + 0x7F4A7C15 | 0, 0xC2B2AE35); t ^= t >>> 15; t = Math.imul(t, 0x2C1B3C6D); t ^= t >>> 12; t = Math.imul(t, 0x297A2D39); t ^= t >>> 15; return (t >>> 0) / 4294967296; };

const voet = p => min(.8, p[2] - (p[3] ?? p[2])) + .2;

class Net {
  constructor() { this.p = []; this.n = []; this.u = []; this.k = []; this.i = []; }
  /** punt met normaal en uv; k = [soort haag, schaduw 0-255, toeval 0-255, 1 = los takje] */
  v(x, y, z, nx, ny, nz, u, v, k) { this.p.push(x, z, -y); this.n.push(nx * 127, nz * 127, -ny * 127, 0); this.u.push(u, v); this.k.push(...k); return this.u.length / 2 - 1; }
  vier(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  uit() { const n = this.u.length / 2; return n ? { pos: new Float32Array(this.p), nor: new Int8Array(this.n), uv: new Float32Array(this.u), kl: new Uint8Array(this.k), idx: n > 65535 ? new Uint32Array(this.i) : new Uint16Array(this.i) } : null; }
}
/** H: lijst van {P: [[oost, noord, hoogte], …], h, w, zaad}. Geeft de kernen als één net en het blad per vak van 125 m */
export function bouwHagen(H) {
  const K = new Net(), D = new Map(), [u0, v0, bu, bv] = GRAS.find(q => q.naam === 'struik').uv;
  for (const { P, h, w, zaad } of H) {
    const V = verstek(P, 1).map((r, i) => [(r[0] - P[i][0]) * 2, (r[1] - P[i][1]) * 2]), soort = floor(h1(zaad, 1) * 4), hw = w / 2, vorm = [[.92, 0], [1, .35 * h], [.94, h - .13], [.70, h], [-.70, h], [-.94, h - .13], [-1, .35 * h], [-.92, 0]]; let s = 0, nr = 0;
    for (let i = 1; i < P.length; i++) {
      const a = P[i - 1], b = P[i], L = hypot(b[0] - a[0], b[1] - a[1]); if (L < .05) continue; const dx = (b[0] - a[0]) / L, dy = (b[1] - a[1]) / L, nx = -dy, ny = dx, A = V[i - 1], B = V[i];
      for (let j = 1, m = 0; j < vorm.length; j++) { const [o0, y0] = vorm[j - 1], [o1, y1] = vorm[j], ez = (o0 - o1) * hw, eo = y1 - y0, l = hypot(ez, eo) || 1, N = [nx * eo / l, ny * eo / l, ez / l], k = y => [soort, 70 + 150 * min(1, y / h), 128, 0], q = [K.v(b[0] + B[0] * o0 * hw, b[1] + B[1] * o0 * hw, b[2] + y0 - (y0 ? 0 : voet(b)), ...N, s + L, m, k(y0)), K.v(a[0] + A[0] * o0 * hw, a[1] + A[1] * o0 * hw, a[2] + y0 - (y0 ? 0 : voet(a)), ...N, s, m, k(y0)), K.v(a[0] + A[0] * o1 * hw, a[1] + A[1] * o1 * hw, a[2] + y1 - (y1 ? 0 : voet(a)), ...N, s, m + l, k(y1)), K.v(b[0] + B[0] * o1 * hw, b[1] + B[1] * o1 * hw, b[2] + y1 - (y1 ? 0 : voet(b)), ...N, s + L, m + l, k(y1))]; K.vier(...q); m += l; }
      const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, vak = floor(mx / CEL) * 8 + floor(my / CEL); let F = D.get(vak); if (!F) D.set(vak, F = new Net());
      /** los takje: midden, as naar rechts, as omhoog, normaal */
      const tak = (x, y, z, R, U, N, wit) => { const r = q => h1(zaad * 977 + nr, q), f = r(9) < .5, ul = .10 + .14 * r(10), ur = ul + .62, ho = .05 + .10 * r(11), k = [soort, wit, floor(r(12) * 255), 1], g = .27 + .08 * r(13), t = .40 + .10 * r(14), P4 = [[-g, -.13], [g, -.13], [g, t - .13], [-g, t - .13]].map(([p, q], j) => F.v(x + R[0] * p + U[0] * q, y + R[1] * p + U[1] * q, z + R[2] * p + U[2] * q, ...N, u0 + bu * ((j === 0 || j === 3) !== f ? ul : ur), v0 + bv * (j < 2 ? ho + .78 : ho), k)); F.vier(...P4); nr++; };
      const nk = max(1, Math.round(L / .30)); for (let c = 0; c < nk; c++) {
        for (const z of [1, -1]) for (let y = .10; y < h - .10; y += .28) { const r = q => h1(zaad * 131 + nr, q), f = (c + .1 + .8 * r(1)) / nk, yy = min(h - .16, y + (r(2) - .5) * .16), fi = (r(3) - .5) * 1.3, uit = .22 + .30 * r(4), o = hw * (yy < .35 * h ? .94 : .99) - .02; tak(a[0] + (b[0] - a[0]) * f + nx * z * o, a[1] + (b[1] - a[1]) * f + ny * z * o, a[2] + (b[2] - a[2]) * f + yy, [-dx * z * cos(fi), -dy * z * cos(fi), sin(fi)], [dx * z * sin(fi) + nx * z * uit, dy * z * sin(fi) + ny * z * uit, cos(fi)], [nx * z * .92, ny * z * .92, .38], 95 + 150 * min(1, yy / h)); }
        const r = q => h1(zaad * 577 + nr, q), f = (c + r(1)) / nk, o = (r(2) - .5) * 1.5 * hw, g = r(3) * 6.283; tak(a[0] + (b[0] - a[0]) * f + nx * o, a[1] + (b[1] - a[1]) * f + ny * o, a[2] + (b[2] - a[2]) * f + h - .13, [cos(g), sin(g), (r(4) - .5) * .3], [-sin(g) * .4, cos(g) * .4, .72], [nx * .1, ny * .1, .98], 250); }
      s += L;
    }
    // kopse kanten
    for (const [i, j] of [[0, 1], [P.length - 1, P.length - 2]]) { const a = P[i], l = hypot(a[0] - P[j][0], a[1] - P[j][1]) || 1, N = [(a[0] - P[j][0]) / l, (a[1] - P[j][1]) / l, 0], Q = vorm.map(([o, y]) => K.v(a[0] + V[i][0] * o * hw, a[1] + V[i][1] * o * hw, a[2] + y - (y ? 0 : voet(a)), ...N, o * hw, y, [soort, 70 + 150 * min(1, y / h), 128, 0])); for (let q = 2; q < Q.length; q++) i ? K.i.push(Q[0], Q[q - 1], Q[q]) : K.i.push(Q[0], Q[q], Q[q - 1]); }
  }
  const blad = []; for (const F of D.values()) { const o = F.uit(); if (!o) continue; const m = [1e9, 1e9, 1e9], M = [-1e9, -1e9, -1e9]; for (let i = 0; i < o.pos.length; i++) { m[i % 3] = min(m[i % 3], o.pos[i]); M[i % 3] = max(M[i % 3], o.pos[i]); } o.bol = [(m[0] + M[0]) / 2, (m[1] + M[1]) / 2, (m[2] + M[2]) / 2, hypot(M[0] - m[0], M[1] - m[1], M[2] - m[2]) / 2]; blad.push(o); }
  return { kern: K.uit(), blad };
}

// Bruggen, viaducten, tunnels, vangrails, geluidsschermen, stoepranden en hekken van één vak.
import { K, VELD } from './grond.js';
const { floor, ceil, min, max, abs, hypot, round, atan2, cos, sin, PI } = Math, KM = 1000;
const BETON = [168, 165, 158], BETON2 = [140, 138, 133], STAAL = [176, 181, 184], DONKER = [60, 63, 66];
export const HOOG = 5.4;   // vrije hoogte in een tunnel

export class Kunstwerk {
  constructor(G, c, g, S) { this.G = G; this.c = c; this.g = g; this.S = S; this.rails = []; this.muren = []; this.hagen = []; this.glas = new S.constructor(); this.sch = []; this.n = []; this.o = {}; }
  /** de delen van een muur of leuning die niet op een rijstrook staan: [begin, eind] als deel van de lengte */
  _delen(x0, y0, x1, y1, z) {
    const H = this.g.H, X = this.c.X0, Y = this.c.Y0, n = max(2, ceil(hypot(x1 - x0, y1 - y0) / 1.2)), uit = []; let s = -1; for (let q = 0; q < n; q++) { let ok = true; for (const w of [.02, .5, .98]) { const f = (q + w) / n; if (H.rijstrook(X + x0 + (x1 - x0) * f, Y + y0 + (y1 - y0) * f, z, .2, 3.9)) { ok = false; break; } } if (ok) { if (s < 0) s = q; } else if (s >= 0) { uit.push([s / n, q / n]); s = -1; } } if (s >= 0) uit.push([s / n, 1]); return uit;
  }
  V(p, l, y) { return [p.x + p.ty * l - this.c.X0, y, this.c.Y0 - p.y + p.tx * l]; }
  _p(e, s) { const p = this.G.pos(e, s, 0, {}); this.G.section(e, s, p); p.e = e; p.s = s; if (p.f) { p.hi = max(p.hi, p.r + .6); p.lo = min(p.lo, p.l - .6); } p.b = this.G.bank(e, s); return p; }
  /** ligt er direct naast deze kant van de weg nog een weg op dezelfde hoogte? dan komt daar geen rand */
  buur(e, p, side) { const l = side > 0 ? p.hi + .5 : p.lo - .5, x = p.x + p.ty * l, y = p.y - p.tx * l, z = p.z + l * (p.b || 0), G = this.G; for (const q of G.near(x, y, 16, this.n)) { if (q.e === e || abs(q.z - z) > 1.3 || q.o > 1.5) continue; const o = G.section(q.e, q.s, this.o); if (q.lat > o.lo - .7 && q.lat < o.hi + .7) return true; } return false; }

  /** ligt de grond naast het dek even hoog (een weg over het dak van een tunnel)? dan hoort daar geen leuning */
  _gelijk(p, side) { for (const d of [1, 2.5]) { const l = side > 0 ? p.hi + d : p.lo - d; if (!(this.c.h(p.x + p.ty * l, p.y - p.tx * l) > p.z + l * (p.b || 0) - .6)) return false; } return true; }

  // ---------- stoepranden, kades en keerwanden: overal waar twee soorten ondergrond op andere hoogte liggen ----------
  /** A -> B met de hoge kant links; k = soort van de hoge kant, m van de lage */
  rand(A, B, laA, laB, hoA, hoB, d, k, m) {
    const S = this.S, dx = B[0] - A[0], dz = B[2] - A[2], l = hypot(dx, dz); if (l < .03) return; const P = (q, y, u = 0) => [q[0] + dz / l * u, y, q[2] - dx / l * u];   // u = meter naar links, de hoge kant op
    const groen = VELD[k] || k === K.berm || k === K.gras || k === K.bos || k === K.naaldbos || k === K.ruig || k === K.zand || k === K.oever; if (d < .4) { const c = groen ? [120, 114, 104] : BETON; S.quad(P(A, laA), P(B, laB), P(B, hoB + .004), P(A, hoA + .004), c, 0, 150, 255); if (!groen) S.quad(P(A, hoA + .004), P(B, hoB + .004), P(B, hoB + .004, .13), P(A, hoA + .004, .13), c, 0); return; }
    // wand: beton met een deksloof
    if (d > 1) { const D = this._delen(A[0], -A[2], B[0], -B[2], laA); if (D.length !== 1 || D[0][0] || D[0][1] < 1) { const m1 = (a, b, f) => a + (b - a) * f, Q = f => [m1(A[0], B[0], f), 0, m1(A[2], B[2], f)]; for (const [f0, f1] of D) this._wand(Q(f0), Q(f1), m1(laA, laB, f0), m1(laA, laB, f1), m1(hoA, hoB, f0), m1(hoA, hoB, f1), d, m); return; } }
    this._wand(A, B, laA, laB, hoA, hoB, d, m);
  }
  _wand(A, B, laA, laB, hoA, hoB, d, m) {
    const S = this.S, dx = B[0] - A[0], dz = B[2] - A[2], l = hypot(dx, dz); if (l < .03) return; const P = (q, y, u = 0) => [q[0] + dz / l * u, y, q[2] - dx / l * u];
    S.quad(P(A, laA), P(B, laB), P(B, hoB + .06), P(A, hoA + .06), BETON2, 0, 150, 255); S.quad(P(A, hoA + .06), P(B, hoB + .06), P(B, hoB + .06, .38), P(A, hoA + .06, .38), BETON, 0); S.quad(P(B, hoB - .1, .38), P(A, hoA - .1, .38), P(A, hoA + .06, .38), P(B, hoB + .06, .38), BETON, 0);
    if (d > 1 && m !== K.water) this.rails.push(A[0], -A[2], B[0], -B[2], min(laA, laA + d - 2.9), 2);   // wie bovenlangs rijdt, raakt de muur niet
  }

  /** punt van een weg tussen a en b */
  _tussen(a, b, f) { if (f <= 0) return a; if (f >= 1) return b; const o = { f: a.f, e: a.e }; for (const k of ['x', 'y', 'z', 'tx', 'ty', 'hi', 'lo', 'l', 'r', 'b', 's', 'h']) o[k] = a[k] + (b[k] - a[k]) * f; return o; }

  // ---------- bruggen en tunnels ----------
  weg(E) {
    const { G, S, c } = this, { e, A, seg } = E; const V = (p, l, y) => this.V(p, l, y), strip = (a, b, l0, y0, l1, y1, col, m = 0) => S.quad(V(a, l0(a), y0(a)), V(a, l1(a), y1(a)), V(b, l1(b), y1(b)), V(b, l0(b), y0(b)), col, m); let acc = 14;
    for (const i of seg) {
      const a = A[i], b = A[i + 1]; if (a.hi - a.lo < .5 && b.hi - b.lo < .5) continue; const f = a.f; if (!f) continue; const ms = (a.s + b.s) / 2, L = b.s - a.s; a.b ??= G.bank(e, a.s); b.b ??= G.bank(e, b.s); const op = (l, d) => p => p.z + l(p) * p.b + d, hi = p => p.hi, lo = p => p.lo;
      if (f === 1) {
        const hh = (a.h + b.h) / 2, groot = hh > 1.3, T = groot ? 1.15 : .45, mp = this._p(e, ms);
        for (const s of [-1, 1]) {
          const l = s > 0 ? hi : lo, bu = p => l(p) + s * .42, R = [a.x + a.ty * l(a) - c.X0, a.y - a.tx * l(a) - c.Y0, b.x + b.ty * l(b) - c.X0, b.y - b.tx * l(b) - c.Y0]; if (this.buur(e, mp, s) || this._gelijk(mp, s)) continue; const heel = R; for (const [f0, f1] of this._delen(...heel, a.z)) { const A0 = a, B0 = b; { const a = this._tussen(A0, B0, f0), b = this._tussen(A0, B0, f1), L = b.s - a.s, R = [a.x + a.ty * l(a) - c.X0, a.y - a.tx * l(a) - c.Y0, b.x + b.ty * l(b) - c.X0, b.y - b.tx * l(b) - c.Y0];
          if (s > 0) { strip(a, b, l, op(l, 0), l, op(l, .22), BETON); strip(a, b, l, op(l, .22), bu, op(l, .22), BETON); strip(a, b, bu, op(l, .22), bu, op(l, -T), BETON2); } else { strip(a, b, l, op(l, .22), l, op(l, 0), BETON); strip(a, b, bu, op(l, .22), l, op(l, .22), BETON); strip(a, b, bu, op(l, -T), bu, op(l, .22), BETON2); }
          if (c.lod) continue; const q = p => l(p) + s * .24; for (const [y, d] of [[1.08, .06], [.72, .035], [.45, .035]]) S.bar(V(a, q(a), a.z + l(a) * a.b + y), V(b, q(b), b.z + l(b) * b.b + y), d, STAAL, 1);
          const k = max(1, round(L / 2)); for (let j = 0; j < k; j++) { const p = this._p(e, a.s + (j + .5) * L / k), [x, , z] = V(p, q(p), 0); S.box(x, p.z + l(p) * p.b + .2, z, atan2(p.ty, p.tx), .06, .06, .9, STAAL, 1); }
          this.rails.push(...R, a.z, 2);
        } }
        }
        strip(a, b, p => p.hi + .42, op(hi, -T), p => p.lo - .42, op(lo, -T), BETON2); if (i === seg[0] || !A[i - 1]?.f) this._kop(a, T, -1); if (!A[i + 2] || !b.f) this._kop(b, T, 1);
        // pijlers, niet op een weg eronder
        acc += L; if (groot && hh > 3 && acc > 26 && !mp.w) { let ok = true; for (const q of G.near(mp.x, mp.y, 30, this.n)) if (q.e !== e && q.z < mp.z - 2.5) { const o = G.section(q.e, q.s, this.o); if (q.lat > o.lo - 2.2 && q.lat < o.hi + 2.2) ok = false; } if (ok) { acc = 0; const w = mp.hi - mp.lo, g = c.h(mp.x, mp.y) - 1.5, k = max(2, round(w / 7)), an = atan2(mp.ty, mp.tx); if (mp.z - T - .8 - g > .5) { for (let j = 0; j < k; j++) { const [x, , z] = V(mp, mp.lo + (j + .5) * w / k, 0); S.cyl(x, g, z, .55, .55, mp.z - T - .8 - g, c.lod ? 6 : 14, BETON, 0, false); } const [x, , z] = V(mp, (mp.lo + mp.hi) / 2, 0); S.box(x, mp.z - T - .85, z, an, 1.3, w * .94, .86, BETON, 0, true); } } }
      } else if (f === 2) {
        const LT = [176, 178, 172], TOP = [58, 58, 58], H = HOOG, z = d => p => p.z + d; const dl = l => this._delen(a.x + a.ty * l(a) - c.X0, a.y - a.tx * l(a) - c.Y0, b.x + b.ty * l(b) - c.X0, b.y - b.tx * l(b) - c.Y0, a.z), WL = [[hi, 1, dl(hi)], [lo, -1, dl(lo)]]; for (const [l, s, D] of WL) for (const [f0, f1] of D) { const p = this._tussen(a, b, f0), q = this._tussen(a, b, f1); if (s > 0) { strip(p, q, hi, z(-.2), hi, z(1.2), [66, 74, 84], 0); strip(p, q, hi, z(1.2), hi, z(H), LT, 7); } else { strip(p, q, lo, z(1.2), lo, z(-.2), [66, 74, 84], 0); strip(p, q, lo, z(H), lo, z(1.2), LT, 7); } if (!c.lod) this.rails.push(p.x + p.ty * l(p) - c.X0, p.y - p.tx * l(p) - c.Y0, q.x + q.ty * l(q) - c.X0, q.y - q.tx * l(q) - c.Y0, p.z, 2); } strip(a, b, hi, z(H), lo, z(H), TOP, 7);
        for (const q of [.3, .7]) { const l = p => p.lo + (p.hi - p.lo) * q; strip(a, b, p => l(p) + .16, z(H - .1), p => l(p) - .16, z(H - .1), [255, 246, 225], 4); }
        if (i > 0 && A[i - 1].f !== 2) this._mond(a, 1); if (b.f !== 2 && A[i + 2]) this._mond(b, -1);
      }
    }
  }
  /** kopse kant van een brugdek */
  _kop(p, T, d) { const V = (l, y) => this.V(p, l, p.z + l * p.b + y), l0 = p.lo - .42, l1 = p.hi + .42, q = [V(l0, -T), V(l1, -T), V(l1, 0), V(l0, 0)]; d < 0 ? this.S.quad(q[0], q[1], q[2], q[3], BETON2) : this.S.quad(q[1], q[0], q[3], q[2], BETON2); }
  /** tunnelmond: muur boven de opening, d = 1 waar de weg de tunnel in gaat (langs de lijn) */
  _mond(p, d) {
    const S = this.S, V = (l, y, u = 0) => { const q = this.V(p, l, y); return [q[0] + p.tx * u, q[1], q[2] - p.ty * u]; }, boven = l => { const x = p.x + p.ty * l + p.tx * d * 9, y = p.y - p.tx * l + p.ty * d * 9; return max(p.z + HOOG + .5, this.G.ground(x, y) + .5); }, l0 = p.lo - (this.buur(p.e ?? -1, p, -1) ? 0 : 1.2), l1 = p.hi + (this.buur(p.e ?? -1, p, 1) ? 0 : 1.2), g0 = boven(l0), g1 = boven(l1), y = p.z + HOOG;
    const vlak = (a, b, y0, y1, h0, h1, u, col) => { const q = [V(a, y0, u), V(b, y1, u), V(b, h1, u), V(a, h0, u)]; d > 0 ? S.quad(q[0], q[1], q[2], q[3], col) : S.quad(q[1], q[0], q[3], q[2], col); }; vlak(l0, l1, y, y, g0, g1, -d * .3, BETON); if (l0 < p.lo) vlak(l0, p.lo, p.z - .3, p.z - .3, y, y, -d * .3, BETON); if (l1 > p.hi) vlak(p.hi, l1, p.z - .3, p.z - .3, y, y, -d * .3, BETON);
    const q = [V(l0, g0, -d * .3), V(l1, g1, -d * .3), V(l1, g1, d * .4), V(l0, g0, d * .4)]; d > 0 ? S.quad(q[0], q[1], q[2], q[3], BETON) : S.quad(q[1], q[0], q[3], q[2], BETON); const r = [V(p.hi, y, -d * .3), V(p.lo, y, -d * .3), V(p.lo, y), V(p.hi, y)]; d > 0 ? S.quad(r[0], r[1], r[2], r[3], BETON2) : S.quad(r[1], r[0], r[3], r[2], BETON2); for (const [l, s] of [[p.lo, 1], [p.hi, -1]]) { const w = [V(l, p.z - .3, -d * .3), V(l, p.z - .3), V(l, y), V(l, y, -d * .3)]; d * s > 0 ? S.quad(w[1], w[0], w[3], w[2], BETON2) : S.quad(w[0], w[1], w[2], w[3], BETON2); }
  }

  // ---------- alles wat als lijn op de officiële kaart staat ----------
  lijnen() {
    const L = this.g?.v?.L, { S, c } = this; if (!L) return; let k = 0, m = 0; const H = this.g.H;
    for (let i = 0; i < L.n; i++) {
      const t = L.k[i], n = L.c[i], P = [], DD = []; for (let j = 0; j < n; j++, k++) { const x = min(999.98, max(.02, L.x[k] / 50)), y = min(999.98, max(.02, L.y[k] / 50)); let z = t < 10 ? L.z[m++] / 10 : null, g; if (z !== null) { const h = H.bij(c.X0 + x, c.Y0 + y, z - .7, 1.6); g = H.f ? h : this.g.z(x, y); if (abs(g - z) > (t === 7 ? 12 : 2.5) && H.f) g = this.g.z(x, y); if (abs(g + (t === 7 ? 4 : .7) - z) > (t === 7 ? 8 : 2.5)) { DD.push(P.splice(0)); continue; } } else g = this.g.z(x, y); P.push([x, y, g, z]); }
      // een hek of rail op een viaduct dat niet in het wegennet zit, heeft hier geen brug om op te staan: weglaten
      DD.push(P); if (t < 5) continue; for (const Q of DD) if (Q.length > 1) for (const E of this._buiten(Q)) for (const D of this._vrij(E)) this._lijn(t, D, i);
    }
  }
  /** stukken van een hek of rail die niet op een rijstrook staan: de bron is soms ouder dan de weg */
  _vrij(P) { const H = this.g.H, c = this.c, uit = []; let D = [P[0]]; for (let j = 1; j < P.length; j++) { const a = P[j - 1], b = P[j], l = hypot(b[0] - a[0], b[1] - a[1]), n = max(1, ceil(l / 1.2)); let fout = false; for (let q = 0; q <= n && !fout; q++) { const f = (q + .02) / (n + .04), z = a[2] + (b[2] - a[2]) * f; fout = H.raak(c.X0 + a[0] + (b[0] - a[0]) * f, c.Y0 + a[1] + (b[1] - a[1]) * f, z - 4.2, z + 1.4, .2, true); } if (fout) { if (D.length > 1) uit.push(D); D = [b]; } else D.push(b); } if (D.length > 1) uit.push(D); return uit; }
  _lijn(t, P, i) {
    const n = P.length; if (t === 5 || t === 10) this._rail(P, t === 10); else if (t === 6) this._step(P); else if (t === 7) this._scherm(P, P.reduce((a, p) => a + p[3] - p[2], 0) / n); else if (t === 13) this._scherm(P, 3.2); else if (t === 8 || t === 17) this._hek(P, 1.05, 2, STAAL); else if (t === 11) this._hek(P, 1.2, 2.5, [92, 100, 92]); else if (t === 14) this._hek(P, 1.05, 4, [120, 112, 98], true); else if (t === 12) this._tuinmuur(P, i); else if (t === 16) this.hagen.push({ P: this._volg(P), h: .95 + .85 * (i * 37 % 100) / 100, w: .55 + .3 * (i * 53 % 100) / 100, zaad: i }); else if (t === 18) this._muur(P, .5, .3, BETON, 0);
  }
  /** de delen van een lijn die niet over een bedrijfsterrein lopen */
  _buiten(Q) {
    const { c } = this; let D = [Q]; for (const B of c.bays) { const [a0, a1, b0, v1] = B.site, u0 = a0 - 8, u1 = a1 + 8, v0 = b0 - 6 /* ook niets tussen de weg en het terrein: daar rijd je op */, f = ([x, y]) => { const dx = c.X0 + x - B.x, dy = c.Y0 + y - B.y; return [dx * B.tx + dy * B.ty, dx * B.rx + dy * B.ry]; }; if (hypot(Q[0][0] + c.X0 - B.x, Q[0][1] + c.Y0 - B.y) > 900) continue;
      D = D.flatMap(P => { const uit = []; let R = []; const klaar = () => { if (R.length > 1) uit.push(R); R = []; }; for (let j = 1; j < P.length; j++) { const a = P[j - 1], b = P[j], [au, av] = f(a), [bu, bv] = f(b); let s0 = 0, s1 = 1; for (const [p, d, lo, hi] of [[au, bu - au, u0, u1], [av, bv - av, v0, v1]]) { if (abs(d) < 1e-9) { if (p < lo || p > hi) s1 = -1; continue; } const m = (lo - p) / d, n = (hi - p) / d; s0 = max(s0, min(m, n)); s1 = min(s1, max(m, n)); }
        const op = s => a.map((q, i) => q === null || b[i] === null ? null : q + (b[i] - q) * s); if (s1 <= s0) { if (!R.length) R.push(a); R.push(b); continue; } if (s0 > 0) { if (!R.length) R.push(a); R.push(op(s0)); } klaar(); if (s1 < 1) R.push(op(s1), b); } klaar(); return uit; }); }
    return D;
  }
  /** lijn die om de paar meter de grond volgt: [oost, noord, bovenkant van de grond, onderkant]. Langs een kade of talud staat een muur aan de hoge kant, kleine kuilen loopt hij voorbij */
  _volg(P) {
    const R = []; for (let j = 1; j < P.length; j++) { const a = P[j - 1], b = P[j], L = hypot(b[0] - a[0], b[1] - a[1]) || 1, n = max(1, ceil(L / 4)), nx = (b[1] - a[1]) / L, ny = (a[0] - b[0]) / L; for (let q = j > 1 ? 1 : 0; q <= n; q++) { const f = q / n, x = a[0] + (b[0] - a[0]) * f, y = a[1] + (b[1] - a[1]) * f, z = a[2] + (b[2] - a[2]) * f, Z = [0, .3, -.3, .8, -.8].map(o => { const g = this.g.z(min(999.98, max(.02, x + nx * o)), min(999.98, max(.02, y + ny * o))); return abs(g - z) < 2.5 ? g : z; }).sort((p, q) => q - p); R.push([x, y, Z[1], max(Z[4], Z[1] - 1)]); } }
    const n = R.length, op = (Z, f) => Z.map((z, i) => f(Z[max(0, i - 1)], z, Z[min(n - 1, i + 1)])); let Z = R.map(p => p[2]); for (let i = 0; i < 2; i++) Z = op(Z, max); for (let i = 0; i < 2; i++) Z = op(Z, min); R.forEach((p, i) => { p[2] = Z[i]; }); return R;
  }
  _stuk(P, st, f) { for (let j = 1; j < P.length; j++) { const a = P[j - 1], b = P[j], l = hypot(b[0] - a[0], b[1] - a[1]); if (l < .05) continue; const n = max(1, ceil(l / st)); for (let q = 0; q < n; q++) f([a[0] + (b[0] - a[0]) * q / n, a[1] + (b[1] - a[1]) * q / n, a[2] + (b[2] - a[2]) * q / n], [a[0] + (b[0] - a[0]) * (q + 1) / n, a[1] + (b[1] - a[1]) * (q + 1) / n, a[2] + (b[2] - a[2]) * (q + 1) / n], l / n, atan2(b[1] - a[1], b[0] - a[0])); } }
  /** stalen geleiderail: W-profiel op palen, van twee kanten te zien */
  _rail(P) {
    const S = this.S, W = [[0, .44], [.055, .50], [.055, .54], [0, .595], [.055, .65], [.055, .69], [0, .75]], n = P.length, N = P.map((p, i) => { const a = P[max(0, i - 1)], b = P[min(n - 1, i + 1)], l = hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; }), V = (i, o, y) => [P[i][0] + N[i][0] * o, P[i][2] + y, -P[i][1] - N[i][1] * o];
    for (let i = 1; i < n; i++) for (const s of [-1, 1]) for (let j = 0; j < 6; j++) { const [o0, y0] = W[j], [o1, y1] = W[j + 1], a = V(i - 1, s * (o0 + .02), y0), b = V(i, s * (o0 + .02), y0), d = V(i, s * (o1 + .02), y1), e = V(i - 1, s * (o1 + .02), y1); s > 0 ? S.quad(a, b, d, e, STAAL, 1) : S.quad(b, a, e, d, STAAL, 1); }
    this._stuk(P, 4, (a, b, l, h) => S.box(a[0], a[2] - .4, -a[1], h, .1, .05, 1.1, [150, 156, 160], 1)); for (let j = 1; j < n; j++) this.rails.push(P[j - 1][0], P[j - 1][1], P[j][0], P[j][1], (P[j - 1][2] + P[j][2]) / 2, 1);
  }
  /** betonnen barrier (step) */
  _step(P) { const S = this.S, W = [[.32, -.1], [.30, .08], [.17, .26], [.10, .86]], n = P.length, N = P.map((p, i) => { const a = P[max(0, i - 1)], b = P[min(n - 1, i + 1)], l = hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; }), V = (i, o, y) => [P[i][0] + N[i][0] * o, P[i][2] + y, -P[i][1] - N[i][1] * o]; for (let i = 1; i < n; i++) { for (const s of [-1, 1]) for (let j = 0; j < 3; j++) { const [o0, y0] = W[j], [o1, y1] = W[j + 1], a = V(i - 1, s * o0, y0), b = V(i, s * o0, y0), d = V(i, s * o1, y1), e = V(i - 1, s * o1, y1); s > 0 ? S.quad(a, b, d, e, BETON, 0, 170 + 28 * j, 198 + 28 * j) : S.quad(b, a, e, d, BETON, 0, 170 + 28 * j, 198 + 28 * j); } S.quad(V(i - 1, .1, .86), V(i, .1, .86), V(i, -.1, .86), V(i - 1, -.1, .86), BETON); this.rails.push(P[i - 1][0], P[i - 1][1], P[i][0], P[i][1], (P[i - 1][2] + P[i][2]) / 2, 2); } }
  /** geluidsscherm: stalen palen om de vier meter, betonnen voet en daartussen cassettes, houtvezelbeton of glas. Elk gebied van twee kilometer heeft zijn eigen soort */
  _scherm(P, h) {
    const S = this.S, B = this.glas, { c } = this, zf = (a, b) => { const q = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return q - Math.floor(q); }, gx = Math.floor((c.X0 + P[0][0]) / 2000), gy = Math.floor((c.Y0 + P[0][1]) / 2000), s = zf(gx, gy), kl = [[58, 86, 68], [172, 177, 174], [104, 118, 128], [166, 156, 134], [84, 98, 74]][Math.floor(zf(gy, gx + 9) * 5)]; h = min(9, max(1.5, h));
    const paal = s < .45 ? [142, 147, 150] : [66, 74, 72], voet = s > .82 ? .75 : .45, ruit = s < .30 ? 0 : s < .62 ? max(1, h * .42) : s < .80 ? h - voet : 0, vezel = s < .12, y0 = voet + .3, dicht = h - voet - ruit;
    this._stuk(P, 4, (a, b, l, t) => {
      const x = (a[0] + b[0]) / 2, y = -(a[1] + b[1]) / 2, g = min(a[2], b[2]) - .3, ux = (b[0] - a[0]) / l, uy = -(b[1] - a[1]) / l; S.box(x, g, y, t, l, .20, y0 + .02, BETON); if (dicht > .1) S.box(x, g + y0, y, t, l - .1, vezel ? .16 : .12, dicht, vezel ? [150, 144, 130] : kl, vezel ? 19 : 18);
      if (ruit > .1) { const lo = g + y0 + max(0, dicht), hi = lo + ruit, V = (d, z) => [x + ux * d, z, y + uy * d], e = l / 2 - .06; B.quad(V(-e, lo), V(e, lo), V(e, hi), V(-e, hi), [190, 210, 208]); for (const z of dicht > .1 ? [hi] : [hi, lo + .05]) S.box(x, z - .06, y, t, l - .1, .07, .07, paal, 16); }
      S.box(a[0], g, -a[1], t, .15, .24, h + .36, paal, 16);
    }); for (let j = 1; j < P.length; j++) this.rails.push(P[j - 1][0], P[j - 1][1], P[j][0], P[j][1], (P[j - 1][2] + P[j][2]) / 2, 2);
    this._stuk(P, 4, a => this.sch.push(a[0], a[1])); const e = P[P.length - 1]; this.sch.push(e[0], e[1]);
  }
  /** geluidsschermen die wel in OpenStreetMap staan maar niet op de officiële kaart */
  schermen() {
    const { c } = this, R = c.R; if (!R) return; const l = R.lines, N = this.sch.slice(), goed = (x, y) => { if (x < 0 || y < 0 || x > 1000 || y > 1000) return false; for (let i = 0; i < N.length; i += 2) if (abs(N[i] - x) < 14 && abs(N[i + 1] - y) < 14) return false; return true; }, zet = (Q, x, y) => Q.push([x, y, this.g.z(x, y), null]);
    // van een punt dat meedoet naar een punt dat niet meedoet: tot precies op de grens
    const grens = (ax, ay, bx, by) => { for (let k = 0; k < 9; k++) { const x = (ax + bx) / 2, y = (ay + by) / 2; if (goed(x, y)) { ax = x; ay = y; } else { bx = x; by = y; } } return [ax, ay]; };
    for (const i of R.cL[c.ci]) { if (R.lt[i] !== 40) continue; const ox = R.x0 - c.X0, oy = R.y0 - c.Y0; let Q = []; const klaar = () => { if (Q.length > 1) for (const E of this._buiten(Q)) for (const D of this._vrij(E)) this._scherm(D, min(7, max(2.5, (R.lw[i] || 8) / 2))); Q = []; };
      for (let j = l.st[i] + 1; j < l.st[i + 1]; j++) { const ax = l.X[j - 1] + ox, ay = l.Y[j - 1] + oy, dx = l.X[j] + ox - ax, dy = l.Y[j] + oy - ay, n = max(1, ceil(hypot(dx, dy) / 4)); for (let q = j === l.st[i] + 1 ? 0 : 1; q <= n; q++) { const x = ax + dx * q / n, y = ay + dy * q / n, X = x - dx / n, Y = y - dy / n; if (goed(x, y)) { if (!Q.length && q) zet(Q, ...grens(x, y, X, Y)); zet(Q, x, y); } else if (Q.length) { zet(Q, ...grens(X, Y, x, y)); klaar(); } } } klaar(); }
  }
  _hek(P, h, st, col, hout) { const S = this.S; for (let j = 1; j < P.length; j++) for (const y of hout ? [h * .92, h * .6, h * .3] : [h, h * .55, h * .15]) S.bar([P[j - 1][0], P[j - 1][2] + y, -P[j - 1][1]], [P[j][0], P[j][2] + y, -P[j][1]], hout ? .012 : .035, hout ? DONKER : col, 1); this._stuk(P, st, (a, b, l, t) => S.box(a[0], a[2] - .2, -a[1], t, hout ? .09 : .05, hout ? .09 : .05, h + .22, col, hout ? 8 : 1)); }
  /** gemetselde muur: huis.js maakt hem met echte bakstenen */
  _tuinmuur(P, i) { const q = i * 7 % 10; P = this._volg(P); this.muren.push({ P, h: q < 3 ? .65 : q < 8 ? .95 : 1.25, w: .22, zaad: i & 255 }); for (let j = 1; j < P.length; j++) this.rails.push(P[j - 1][0], P[j - 1][1], P[j][0], P[j][1], (P[j - 1][2] + P[j][2]) / 2, 2); }
  _muur(P, h, w, col, m) { this._stuk(P, 12, (a, b, l, t) => this.S.box((a[0] + b[0]) / 2, min(a[2], b[2]) - .3, -(a[1] + b[1]) / 2, t, l + .04, w, h + .3 + abs(a[2] - b[2]), col, m)); }
}

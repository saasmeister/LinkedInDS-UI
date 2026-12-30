// Iemand die valt: vijftien punten met vaste afstanden (botten) die onder zwaartekracht bewegen.
// Uit de punten volgt weer de draaiing van elk bot. Ruimte van het model: x links, y naar achteren, z omhoog.
import { B, NB, mul, draai, uitAs, nm, kr } from './skelet.js';
const { hypot, min, max, abs } = Math;
const PT = [B.Pelvis, B.Spine2, B.Head, B.LThigh, B.LCalf, B.LFoot, B.RThigh, B.RCalf, B.RFoot, B.LUpperArm, B.LForearm, B.LHand, B.RUpperArm, B.RForearm, B.RHand], DIK = [.12, .13, .10, .11, .06, .05, .11, .06, .05, .09, .05, .04, .09, .05, .04], MA = [4, 5, 2, 3, 2, 1, 3, 2, 1, 2.5, 1, .6, 2.5, 1, .6];
const [BE, BO, HO, LH, LK, LE, RH, RK, RE, LS, LB, LP, RS, RB, RP] = PT.keys();
/** [a, b, stijfheid, kleinste deel van de lengte (0 = vaste lengte)] */
const BOT_ = [[BE, LH, 1], [BE, RH, 1], [LH, RH, 1], [BE, BO, 1], [LH, BO, 1], [RH, BO, 1], [BO, LS, 1], [BO, RS, 1], [LS, RS, 1], [LS, LH, .5], [RS, RH, .5], [LS, RH, .4], [RS, LH, .4], [BE, LS, .8], [BE, RS, .8], [BO, HO, 1], [HO, LS, .35], [HO, RS, .35], [LH, LK, 1], [LK, LE, 1], [RH, RK, 1], [RK, RE, 1], [LS, LB, 1], [LB, LP, 1], [RS, RB, 1], [RB, RP, 1], [LH, LE, 1, .55], [RH, RE, 1, .55], [LS, LP, 1, .4], [RS, RP, 1, .4], [LK, RK, 1, .5], [LE, RE, 1, .3], [LP, BE, 1, .5], [RP, BE, 1, .5], [HO, BE, 1, .8], [LP, HO, 1, .3], [RP, HO, 1, .3]];
const _a = new Float64Array(3), Q0 = new Float64Array(4);
/** kleinste draaiing van richting a naar b */
const zwaai = (a, b, u, k) => { const d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; if (d < -.9999) { u[k] = 1; u[k + 1] = u[k + 2] = u[k + 3] = 0; return; } const c = kr(a, b), w = 1 + d, l = 1 / hypot(c[0], c[1], c[2], w); u[k] = c[0] * l; u[k + 1] = c[1] * l; u[k + 2] = c[2] * l; u[k + 3] = w * l; };
export class Val {
  /** gq, gp: houding op het moment van de klap; v: snelheid in modelruimte (m/s); hoog: hoogte waarop de klap valt */
  constructor(gq, gp, v, hoog = 1.05) {
    this.q = Float64Array.from(gq); this.p = Float64Array.from(gp); const n = PT.length, X = this.X = new Float64Array(n * 3), V = this.V = new Float64Array(n * 3); this.t = 0; this.stil = 0; this.rest = 0;
    for (let i = 0; i < n; i++) { for (let c = 0; c < 3; c++) X[3 * i + c] = gp[3 * PT[i] + c]; const z = X[3 * i + 2], k = z < hoog + .35 ? .55 + .45 * min(1, z / hoog) : .8 - .25 * min(1, (z - hoog - .35) / .5); V[3 * i] = v[0] * k; V[3 * i + 1] = v[1] * k; V[3 * i + 2] = v[2] * (.6 + .4 * k); }
    this.L = BOT_.map(([a, b, s, m]) => [a, b, s, hypot(X[3 * a] - X[3 * b], X[3 * a + 1] - X[3 * b + 1], X[3 * a + 2] - X[3 * b + 2]), m || 0]); for (const l of this.L) if (l[4]) { const [a, b] = l; const via = { [LE]: [LH, LK, LE], [RE]: [RH, RK, RE] }[b] || { [LP]: [LS, LB, LP], [RP]: [RS, RB, RP] }[b]; const len = (i, j) => hypot(X[3 * i] - X[3 * j], X[3 * i + 1] - X[3 * j + 1], X[3 * i + 2] - X[3 * j + 2]); if (via && via[0] === a) l[3] = len(via[0], via[1]) + len(via[1], via[2]); else l[3] = max(l[3], .35); }
    this.B0 = this._romp(); this.d = new Float64Array(NB * 4);
  }
  _v(i, j) { const X = this.X; return [X[3 * i] - X[3 * j], X[3 * i + 1] - X[3 * j + 1], X[3 * i + 2] - X[3 * j + 2]]; }
  /** stand van bekken en borst als quaternion */
  _romp() { const st = (z, o) => { const X = nm(z), Z0 = nm(o), Y = nm(kr(Z0, X)), Z = kr(X, Y), u = new Float64Array(4); uitAs(X, Y, Z, u, 0); return u; }; return [st(this._v(LH, RH), this._v(BO, BE)), st(this._v(LS, RS), this._v(BO, BE))]; }
  /** grond(x, y): hoogte van de grond; duw = voorkant van de truck in modelruimte: { x, y plek, nx, ny vooruit, b halve breedte, l lengte, v snelheid, h hoogte } */
  stap(dt, grond = () => 0, duw = null) {
    if (this.rest > 1.2) return; this.t += dt; const n = PT.length, X = this.X, V = this.V, m = max(1, Math.ceil(dt / .006)), h = dt / m, O = new Float64Array(n * 3), W = new Uint8Array(n); if (duw && !this.vrij) { let u = 0; for (let i = 0; i < n; i++) u = min(u, this._in(duw, i, -duw.v * dt)); for (let i = 0; i < n; i++) { X[3 * i] -= duw.nx * u; X[3 * i + 1] -= duw.ny * u; } } this.vrij = true;
    for (let s = 0; s < m; s++) {
      O.set(X); W.fill(0); for (let i = 0; i < n; i++) { V[3 * i + 2] -= 9.81 * h; for (let c = 0; c < 3; c++) X[3 * i + c] += V[3 * i + c] * h; }
      for (let k = 0; k < 6; k++) { for (const [a, b, st, l, mn] of this.L) { const dx = X[3 * a] - X[3 * b], dy = X[3 * a + 1] - X[3 * b + 1], dz = X[3 * a + 2] - X[3 * b + 2], d = hypot(dx, dy, dz) || 1e-6; if (mn && d > l * mn && d < l * 1.001) continue; const w = mn && d < l * mn ? l * mn : l, e = (d - w) / d * st, wa = 1 / MA[a], wb = 1 / MA[b], fa = e * wa / (wa + wb), fb = e * wb / (wa + wb); X[3 * a] -= dx * fa; X[3 * a + 1] -= dy * fa; X[3 * a + 2] -= dz * fa; X[3 * b] += dx * fb; X[3 * b + 1] += dy * fb; X[3 * b + 2] += dz * fb; }
        for (let i = 0; i < n; i++) { const g = grond(X[3 * i], X[3 * i + 1]) + DIK[i]; if (X[3 * i + 2] < g) X[3 * i + 2] = g; } if (duw) for (let i = 0; i < n; i++) { const u = this._in(duw, i, duw.v * (h * (s + 1) - dt)); if (!u) continue; X[3 * i] -= duw.nx * u; X[3 * i + 1] -= duw.ny * u; W[i] = 1; } }
      let sn = 0; for (let i = 0; i < n; i++) { const op = X[3 * i + 2] <= grond(X[3 * i], X[3 * i + 1]) + DIK[i] + .002; for (let c = 0; c < 3; c++) V[3 * i + c] = (X[3 * i + c] - O[3 * i + c]) / h; if (W[i]) { const v = V[3 * i] * duw.nx + V[3 * i + 1] * duw.ny - duw.v * 1.08; if (v > 0) { V[3 * i] -= duw.nx * v; V[3 * i + 1] -= duw.ny * v; } } if (op) { const v = hypot(V[3 * i], V[3 * i + 1]), f = max(0, 1 - 6.8 * h / max(v, 1e-3)); V[3 * i] *= f; V[3 * i + 1] *= f; if (V[3 * i + 2] > 0) V[3 * i + 2] *= .3; } const dm = 1 - (this.t > 1.2 ? 2.2 : .5) * h; V[3 * i] *= dm; V[3 * i + 1] *= dm; V[3 * i + 2] *= dm; sn = max(sn, hypot(V[3 * i], V[3 * i + 1], V[3 * i + 2])); } if (sn < .12) this.rest += h; else this.rest = 0;
    }
  }
  /** hoe diep zit punt i in de truck? (0 of negatief); s = verschuiving van de truck langs zijn rijrichting */
  _in(d, i, s) { const X = this.X, dx = X[3 * i] - d.x - d.nx * s, dy = X[3 * i + 1] - d.y - d.ny * s, u = dx * d.nx + dy * d.ny - DIK[i], w = -dx * d.ny + dy * d.nx; return u >= 0 || u < -d.l || abs(w) > d.b || X[3 * i + 2] > d.h || X[3 * i + 2] < .22 ? 0 : u; }
  /** houding terugrekenen */
  uit(gq, gp) {
    const { q, p, d, X, B0 } = this, N = this._romp(), inv = new Float64Array(4), ver = (k, u) => { inv[0] = -B0[k][0]; inv[1] = -B0[k][1]; inv[2] = -B0[k][2]; inv[3] = B0[k][3]; mul(N[k], 0, inv, 0, u, 0); }, D0 = new Float64Array(4), D1 = new Float64Array(4); ver(0, D0); ver(1, D1);
    const zet = (j, D, k = 0) => { for (let c = 0; c < 4; c++) d[4 * j + c] = D[k + c]; }, plek = (j, i) => { for (let c = 0; c < 3; c++) gp[3 * j + c] = X[3 * i + c]; }, mee = (j, o) => { draai(d, 4 * o, p[3 * j] - p[3 * o], p[3 * j + 1] - p[3 * o + 1], p[3 * j + 2] - p[3 * o + 2], _a, 0); for (let c = 0; c < 3; c++) gp[3 * j + c] = gp[3 * o + c] + _a[c]; };
    const richt = (j, k, D, dk, van, naar) => { draai(D, dk, p[3 * k] - p[3 * j], p[3 * k + 1] - p[3 * j + 1], p[3 * k + 2] - p[3 * j + 2], _a, 0); zwaai(nm(_a), nm(this._v(naar, van)), Q0, 0); mul(Q0, 0, D, dk, d, 4 * j); };
    zet(B.Pelvis, D0); plek(B.Pelvis, BE); const half = new Float64Array(4); { const s = D0[0] * D1[0] + D0[1] * D1[1] + D0[2] * D1[2] + D0[3] * D1[3] < 0 ? -1 : 1; for (let c = 0; c < 4; c++) half[c] = D0[c] + s * D1[c]; const l = 1 / hypot(...half); for (let c = 0; c < 4; c++) half[c] *= l; } zet(B.Spine, D0); mee(B.Spine, B.Pelvis); zet(B.Spine1, half); mee(B.Spine1, B.Spine); zet(B.Spine2, D1); plek(B.Spine2, BO); richt(B.Neck, B.Head, D1, 0, BO, HO); { const s = d.slice(4 * B.Neck, 4 * B.Neck + 4); let k = 0; for (let c = 0; c < 4; c++) k += s[c] * D1[c]; const sg = k < 0 ? -1 : 1; for (let c = 0; c < 4; c++) s[c] = s[c] + sg * D1[c]; const l = 1 / hypot(...s); for (let c = 0; c < 4; c++) d[4 * B.Neck + c] = s[c] * l; } mee(B.Neck, B.Spine2); zet(B.Head, d, 4 * B.Neck); mee(B.Head, B.Neck);
    for (const [cl, ua, fa, ha, f0, f2, f21, S, E, P] of [[B.LClavicle, B.LUpperArm, B.LForearm, B.LHand, B.LFinger0, B.LFinger2, B.LFinger21, LS, LB, LP], [B.RClavicle, B.RUpperArm, B.RForearm, B.RHand, B.RFinger0, B.RFinger2, B.RFinger21, RS, RB, RP]]) { zet(cl, D1); mee(cl, B.Neck); richt(ua, fa, D1, 0, S, E); plek(ua, S); richt(fa, ha, d, 4 * ua, E, P); plek(fa, E); zet(ha, d, 4 * fa); plek(ha, P); for (const f of [f0, f2, f21]) { zet(f, d, 4 * fa); mee(f, f === f21 ? f2 : ha); } }
    for (const [th, ca, fo, to, H, K, E] of [[B.LThigh, B.LCalf, B.LFoot, B.LToe0, LH, LK, LE], [B.RThigh, B.RCalf, B.RFoot, B.RToe0, RH, RK, RE]]) { richt(th, ca, D0, 0, H, K); plek(th, H); richt(ca, fo, d, 4 * th, K, E); plek(ca, K); zet(fo, d, 4 * ca); plek(fo, E); zet(to, d, 4 * ca); mee(to, fo); }
    for (let j = 0; j < NB; j++) mul(d, 4 * j, q, 4 * j, gq, 4 * j);
  }
}

// Skelet van de mensen: opgenomen bewegingen op ieders eigen botlengtes zetten, en houdingen die niet zijn
// opgenomen (fietsen) uitrekenen. Ruimte van de modellen: x links, y naar achteren, z omhoog, in meters.
const { hypot, sqrt, max, min, floor, abs } = Math;
export const BOT = ['Pelvis', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'L Clavicle', 'L UpperArm', 'L Forearm', 'L Hand', 'L Finger0', 'L Finger2', 'L Finger21', 'L Thigh', 'L Calf', 'L Foot', 'L Toe0', 'R Clavicle', 'R UpperArm', 'R Forearm', 'R Hand', 'R Finger0', 'R Finger2', 'R Finger21', 'R Thigh', 'R Calf', 'R Foot', 'R Toe0'];
export const NB = BOT.length, B = Object.fromEntries(BOT.map((b, i) => [b.replace(' ', ''), i])), RIJ = 96;   // tekenpunten per mens in de bottentextuur

export async function pak(url) {
  const u = new Uint8Array(await new Response((await fetch(url)).body.pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()), d = new DataView(u.buffer);
  if (d.getUint32(0, true) !== 0x534e454d) throw new Error('geen mensenbestand: ' + url); const n = d.getUint32(4, true); return { kop: JSON.parse(new TextDecoder().decode(u.subarray(8, 8 + n))), u: u.subarray(8 + n) };
}
/** kolom teruglezen: eerst alle lage bytes, dan alle hoge, en verschillen met de vorige waarde */
export function kolom(u, o, n, T, uit = new T(n), stap = 1, plek = 0) { const b = T.BYTES_PER_ELEMENT; const vol = b === 1 ? 255 : 65535; let v = 0; for (let i = 0; i < n; i++) { v = v + (b === 1 ? u[o + i] : u[o + i] | u[o + n + i] << 8) & vol; uit[plek + i * stap] = v; } return o + n * b; }

// ---------- quaternionen in platte rijen ----------
const mul = (a, i, b, j, u, k) => { const ax = a[i], ay = a[i + 1], az = a[i + 2], aw = a[i + 3], bx = b[j], by = b[j + 1], bz = b[j + 2], bw = b[j + 3]; u[k] = aw * bx + ax * bw + ay * bz - az * by; u[k + 1] = aw * by - ax * bz + ay * bw + az * bx; u[k + 2] = aw * bz + ax * by - ay * bx + az * bw; u[k + 3] = aw * bw - ax * bx - ay * by - az * bz; };
const draai = (q, i, x, y, z, u, k) => { const a = q[i], b = q[i + 1], c = q[i + 2], w = q[i + 3], tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x); u[k] = x + w * tx + b * tz - c * ty; u[k + 1] = y + w * ty + c * tx - a * tz; u[k + 2] = z + w * tz + a * ty - b * tx; };
/** quaternion uit drie assen (kolommen) */
const uitAs = (X, Y, Z, u, k) => { const t = X[0] + Y[1] + Z[2]; let s; if (t > 0) { s = sqrt(t + 1) * 2; u[k + 3] = s / 4; u[k] = (Y[2] - Z[1]) / s; u[k + 1] = (Z[0] - X[2]) / s; u[k + 2] = (X[1] - Y[0]) / s; } else if (X[0] > Y[1] && X[0] > Z[2]) { s = sqrt(1 + X[0] - Y[1] - Z[2]) * 2; u[k + 3] = (Y[2] - Z[1]) / s; u[k] = s / 4; u[k + 1] = (Y[0] + X[1]) / s; u[k + 2] = (Z[0] + X[2]) / s; } else if (Y[1] > Z[2]) { s = sqrt(1 + Y[1] - X[0] - Z[2]) * 2; u[k + 3] = (Z[0] - X[2]) / s; u[k] = (Y[0] + X[1]) / s; u[k + 1] = s / 4; u[k + 2] = (Z[1] + Y[2]) / s; } else { s = sqrt(1 + Z[2] - X[0] - Y[1]) * 2; u[k + 3] = (X[1] - Y[0]) / s; u[k] = (Z[0] + X[2]) / s; u[k + 1] = (Z[1] + Y[2]) / s; u[k + 2] = s / 4; } };
const kr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], nm = a => { const l = hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, af = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** alle opgenomen bewegingen */
export class Bewegingen {
  constructor({ kop, u }) { this.stand = kop.stand; this.L = {}; for (const l of kop.loop) { let o = l.op; const n = l.n, q = new Int16Array(n * NB * 3), p = new Int16Array(n * 3); for (let c = 0; c < NB * 3; c++) o = kolom(u, o, n, Int16Array, q, NB * 3, c); for (let c = 0; c < 3; c++) o = kolom(u, o, n, Int16Array, p, 3, c); this.L[l.naam] = { naam: l.naam, n, d: l.d, v: l.v, q, p }; } }
  /** houding op tijdstip t (s): draaiing per bot in Q, plek van het bekken in P */
  neem(l, t, Q, P) {
    const f = ((t / l.d) % 1 + 1) % 1 * l.n, a = floor(f) % l.n, b = (a + 1) % l.n, k = f - floor(f), q = l.q, i0 = a * NB * 3, i1 = b * NB * 3;
    for (let j = 0; j < NB; j++) { const x0 = q[i0 + 3 * j] / 32767, y0 = q[i0 + 3 * j + 1] / 32767, z0 = q[i0 + 3 * j + 2] / 32767, w0 = sqrt(max(0, 1 - x0 * x0 - y0 * y0 - z0 * z0)), x1 = q[i1 + 3 * j] / 32767, y1 = q[i1 + 3 * j + 1] / 32767, z1 = q[i1 + 3 * j + 2] / 32767, w1 = sqrt(max(0, 1 - x1 * x1 - y1 * y1 - z1 * z1)), s = x0 * x1 + y0 * y1 + z0 * z1 + w0 * w1 < 0 ? -k : k, r = 1 - k, x = x0 * r + x1 * s, y = y0 * r + y1 * s, z = z0 * r + z1 * s, w = w0 * r + w1 * s, m = 1 / hypot(x, y, z, w), o = 4 * j; Q[o] = x * m; Q[o + 1] = y * m; Q[o + 2] = z * m; Q[o + 3] = w * m; }
    for (let c = 0; c < 3; c++) P[c] = (l.p[a * 3 + c] * (1 - k) + l.p[b * 3 + c] * k) / 16000; return Q;
  }
}
/** Q en P een stuk k naar R en S schuiven; van en tot = alleen deze botten */
export function meng(Q, P, R, S, k, van = 0, tot = NB) { for (let j = van; j < tot; j++) { const o = 4 * j, s = Q[o] * R[o] + Q[o + 1] * R[o + 1] + Q[o + 2] * R[o + 2] + Q[o + 3] * R[o + 3] < 0 ? -k : k, r = 1 - k, x = Q[o] * r + R[o] * s, y = Q[o + 1] * r + R[o + 1] * s, z = Q[o + 2] * r + R[o + 2] * s, w = Q[o + 3] * r + R[o + 3] * s, m = 1 / hypot(x, y, z, w); Q[o] = x * m; Q[o + 1] = y * m; Q[o + 2] = z * m; Q[o + 3] = w * m; } if (P && !van) for (let c = 0; c < 3; c++) P[c] += (S[c] - P[c]) * k; }

/** het skelet van één mens */
export class Skelet {
  constructor(m, ouder, u, stand) {
    const f = new Float32Array(u.slice(m.op, m.op + (NB * 15 + 12) * 4).buffer); this.ou = ouder; this.T = f.slice(NB * 12, NB * 15); this.zool = f.slice(NB * 15); this.k = m.bek / stand; this.h = m.h; const r = this.r = new Float32Array(NB * 4), i = this.i = new Float32Array(NB * 4), t = this.t = new Float32Array(NB * 3);
    for (let j = 0; j < NB; j++) { const o = 12 * j; uitAs([f[o], f[o + 4], f[o + 8]], [f[o + 1], f[o + 5], f[o + 9]], [f[o + 2], f[o + 6], f[o + 10]], r, 4 * j); for (let c = 0; c < 3; c++) { i[4 * j + c] = -r[4 * j + c]; t[3 * j + c] = f[o + 3 + 4 * c]; } i[4 * j + 3] = r[4 * j + 3]; }
    const lang = j => hypot(this.T[3 * j], this.T[3 * j + 1], this.T[3 * j + 2]); this.been = [lang(B.LCalf), lang(B.LFoot)]; this.arm = [lang(B.LForearm), lang(B.LHand)]; this.enkel = t[3 * B.LFoot + 2]; this.bal = abs(t[3 * B.LToe0 + 1] - t[3 * B.LFoot + 1]);
  }
  /** van plaatselijke draaiingen naar plek (gp) en draaiing (gq) van elk bot; dx, dy, dz verschuift het bekken */
  bouw(Q, P, gq, gp, van = 0, tot = NB) {
    const T = this.T, ou = this.ou, k = this.k; for (let j = van; j < tot; j++) { const p = ou[j], o = 4 * j, q = 3 * j; if (p < 0) { for (let c = 0; c < 4; c++) gq[o + c] = Q[o + c]; gp[0] = P[0] * k; gp[1] = P[1] * k; gp[2] = P[2] * k; continue; } mul(gq, 4 * p, Q, o, gq, o); draai(gq, 4 * p, T[q], T[q + 1], T[q + 2], gp, q); gp[q] += gp[3 * p]; gp[q + 1] += gp[3 * p + 1]; gp[q + 2] += gp[3 * p + 2]; }
  }
  /** laagste punt van beide schoenen (hielen en tenen) */
  laag(gq, gp) { let z = 9; const s = this.zool; for (let i = 0; i < 4; i++) { const j = [B.LFoot, B.LToe0, B.RFoot, B.RToe0][i]; draai(gq, 4 * j, s[3 * i], s[3 * i + 1], s[3 * i + 2], _v, 0); z = min(z, gp[3 * j + 2] + _v[2]); } return z; }
  /** arm of been laten reiken: j = bovenste bot, E = waar pols of enkel moet komen, K = kant waar knie of elleboog heen wijst */
  reik(j, E, K, gq, gp) {
    const S = [gp[3 * j], gp[3 * j + 1], gp[3 * j + 2]], [a, b] = j === B.LThigh || j === B.RThigh ? this.been : this.arm; let d = af(E, S), l = hypot(d[0], d[1], d[2]); const u = nm(d); l = min(l, (a + b) * .9995); const c = (a * a + l * l - b * b) / (2 * a * l), h = a * sqrt(max(0, 1 - c * c)), k = dt(K, u), n = nm([K[0] - u[0] * k, K[1] - u[1] * k, K[2] - u[2] * k]), M = [S[0] + u[0] * a * c + n[0] * h, S[1] + u[1] * a * c + n[1] * h, S[2] + u[2] * a * c + n[2] * h], X = nm(af(M, S)), e = [S[0] + u[0] * l, S[1] + u[1] * l, S[2] + u[2] * l], V = nm(af(e, M));
    let Z = kr(X, V); if (hypot(Z[0], Z[1], Z[2]) < 1e-4) Z = kr(u, n).map(x => -x); Z = nm(Z).map(x => -x); uitAs(X, kr(Z, X), Z, gq, 4 * j); uitAs(V, kr(Z, V), Z, gq, 4 * j + 4); for (let c = 0; c < 3; c++) { gp[3 * j + 3 + c] = M[c]; gp[3 * j + 6 + c] = e[c]; }
  }
  /** bot recht zetten: X langs het bot, Y ongeveer die kant op */
  zet(j, X, Y, gq) { X = nm(X); const Z = nm(kr(X, Y)); uitAs(X, kr(Z, X), Z, gq, 4 * j); }
  /** draaiing en verschuiving per bot voor de shader: drie rijen van vier getallen */
  uit(gq, gp, M, o) {
    const i = this.i, t = this.t; for (let j = 0; j < NB; j++) { mul(gq, 4 * j, i, 4 * j, _q, 0); const [x, y, z, w] = _q; draai(_q, 0, t[3 * j], t[3 * j + 1], t[3 * j + 2], _v, 0); M[o] = 1 - 2 * (y * y + z * z); M[o + 1] = 2 * (x * y - w * z); M[o + 2] = 2 * (x * z + w * y); M[o + 3] = gp[3 * j] - _v[0]; M[o + 4] = 2 * (x * y + w * z); M[o + 5] = 1 - 2 * (x * x + z * z); M[o + 6] = 2 * (y * z - w * x); M[o + 7] = gp[3 * j + 1] - _v[1]; M[o + 8] = 2 * (x * z - w * y); M[o + 9] = 2 * (y * z + w * x); M[o + 10] = 1 - 2 * (x * x + y * y); M[o + 11] = gp[3 * j + 2] - _v[2]; o += 12; }
  }
}
const _v = new Float64Array(3), _q = new Float64Array(4);
export { mul, draai, uitAs, nm, kr };

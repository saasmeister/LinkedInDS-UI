// Skelet van de eigen chauffeur: 80 botten, dus met alle vingers, oogleden en kaak. Ruimte van het model: x links, y naar
// achteren, z omhoog, in meters. Opgenomen bewegingen (28 botten, zie skelet.js) worden hier op het hele skelet gezet.
import { BOT, mul, draai, uitAs, nm, kr, kolom } from './skelet.js';
const { hypot, sqrt, max, min, abs, sin, cos, atan2, acos, PI } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const TW = 2;                                     // extra botten: per arm één die de onderarm laat meedraaien met de pols
/** kolommen uit het bestand: [plek, rijen, kolommen, soort] */
export const rij = (u, [o, n, k, t]) => { const C = { i1: Int8Array, u1: Uint8Array, i2: Int16Array, u2: Uint16Array }[t], uit = new C(n * k); for (let c = 0; c < k; c++) o = kolom(u, o, n, C, uit, k, c); return uit; };
export async function pak(url) {
  const r = await fetch(url); if (!r.ok) throw Error(url); const u = new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()), d = new DataView(u.buffer);
  if (d.getUint32(0, true) !== 0x55414843) throw new Error('geen chauffeurbestand: ' + url); const n = d.getUint32(4, true); return { J: JSON.parse(new TextDecoder().decode(u.subarray(8, 8 + n))), u: u.subarray(8 + n) };
}
export const as = (x, y, z, h, u = [0, 0, 0, 1], k = 0) => { const s = sin(h / 2); u[k] = x * s; u[k + 1] = y * s; u[k + 2] = z * s; u[k + 3] = cos(h / 2); return u; };
export const keer = (a, b, u = [0, 0, 0, 1]) => { mul(a, 0, b, 0, u, 0); return u; };
export const om = (q, v, u = [0, 0, 0]) => { draai(q, 0, v[0], v[1], v[2], u, 0); return u; };
export const terug = q => [-q[0], -q[1], -q[2], q[3]];
/** tussen twee draaiingen in */
export const tussen = (a, b, k, u = [0, 0, 0, 1]) => { const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -k : k, r = 1 - k; let l = 0; for (let c = 0; c < 4; c++) { u[c] = a[c] * r + b[c] * s; l += u[c] * u[c]; } l = 1 / sqrt(l); for (let c = 0; c < 4; c++) u[c] *= l; return u; };
/** draaiing uit twee richtingen: X precies, Y ongeveer */
export const naar = (X, Y) => { X = nm(X); const Z = nm(kr(X, Y)), u = [0, 0, 0, 1]; uitAs(X, kr(Z, X), Z, u, 0); return u; };
const VING = [0, 1, 2, 3, 4], af = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export class Lijf {
  constructor(s) {
    const n = this.n = s.bot.length, N = this.N = n + TW; this.naam = s.bot; this.B = Object.fromEntries(s.bot.map((b, i) => [b.replace(' ', ''), i])); this.ou = [...s.ouder]; this.zool = s.zool.flat(); const r = this.r = new Float64Array(N * 4), t = this.t = new Float64Array(N * 3); this.L0 = new Float64Array(N * 4); this.T = new Float64Array(N * 3); this.Q = new Float64Array(N * 4); this.gq = new Float64Array(N * 4); this.gp = new Float64Array(N * 3);
    s.rust.forEach((f, j) => { uitAs([f[0], f[4], f[8]], [f[1], f[5], f[9]], [f[2], f[6], f[10]], r, 4 * j); for (let c = 0; c < 3; c++) t[3 * j + c] = f[3 + 4 * c]; }); const B = this.B; ['L', 'R'].forEach((z, i) => { const j = n + i, f = B[z + 'Forearm']; this.ou[j] = f; for (let c = 0; c < 4; c++) r[4 * j + c] = r[4 * f + c]; for (let c = 0; c < 3; c++) t[3 * j + c] = t[3 * f + c]; });
    for (let j = 0; j < N; j++) { const p = this.ou[j]; if (p < 0) { this.L0.set(r.subarray(4 * j, 4 * j + 4), 4 * j); this.T.set(t.subarray(3 * j, 3 * j + 3), 3 * j); continue; } const i = terug(r.subarray(4 * p, 4 * p + 4)), d = om(i, af(t.subarray(3 * j, 3 * j + 3), t.subarray(3 * p, 3 * p + 3))); mul(i, 0, r, 4 * j, this.L0, 4 * j); this.T.set(d, 3 * j); }
    this.van = BOT.map(b => B[b.replace(' ', '')]); const lang = j => hypot(this.T[3 * j], this.T[3 * j + 1], this.T[3 * j + 2]); this.been = [lang(B.LCalf), lang(B.LFoot)]; this.arm = [lang(B.LForearm), lang(B.LHand)]; this.bek = t[2]; this.Q.set(this.L0); this.Tn = this.T.slice(); this.armn = [...this.arm]; this.beenn = [...this.been];
    // buigrichting van elke vinger: om de z-as van het bot, naar de handpalm toe
    this.buig = {}; for (const z of 'LR') for (const v of VING) { const a = 4 * B[`${z}Finger${v}`], b = 4 * B[`${z}Finger${v}2`], X = q => om(r.subarray(q, q + 4), [1, 0, 0]), d = af(X(b), X(a)); this.buig[z + v] = dt(d, om(r.subarray(a, a + 4), [0, 1, 0])) > 0 ? 1 : -1; }
    this.lengte = {}; for (const z of 'LR') for (const v of VING) this.lengte[z + v] = [lang(B[`${z}Finger${v}1`]), lang(B[`${z}Finger${v}2`]), lang(B[`${z}Finger${v}2`]) * .82];
  }
  /** opgenomen houding (28 botten) op het hele skelet zetten; de andere vingers doen mee met de middelvinger */
  stand(Q28) {
    const Q = this.Q, B = this.B; Q.set(this.L0); this.van.forEach((j, i) => { for (let c = 0; c < 4; c++) Q[4 * j + c] = Q28[4 * i + c]; });
    for (const z of 'LR') for (const [k, e] of [['', 'Finger2'], ['1', 'Finger21']]) { const j = B[z + e], d = keer(terug(this.L0.subarray(4 * j, 4 * j + 4)), Q.subarray(4 * j, 4 * j + 4)); for (const v of [1, 3, 4]) { const i = B[`${z}Finger${v}${k}`]; mul(this.L0, 4 * i, d, 0, Q, 4 * i); } if (k) for (const v of [1, 2, 3, 4]) { const i = B[`${z}Finger${v}2`]; mul(this.L0, 4 * i, d, 0, Q, 4 * i); } }
  }
  rust() { this.Q.set(this.L0); }
  /** bot extra draaien om een eigen as */
  extra(j, x, y, z, h) { const Q = this.Q; mul(Q, 4 * j, as(x, y, z, h, _q), 0, Q, 4 * j); }
  /** vingers van een hand: per vinger drie hoeken (radialen, bovenop de ontspannen stand), en hoe ver ze uit elkaar staan */
  vingers(z, H, k = 1) { const Q = this.Q; for (const v of VING) { const s = this.buig[z + v], h = H[v]; ['', '1', '2'].forEach((e, i) => { const j = 4 * this.B[`${z}Finger${v}${e}`]; as(0, 0, 1, s * h[i], _q); if (i === 0 && h[3]) keer(as(0, 1, 0, h[3], _r), _q.slice(), _q); mul(this.L0, j, _q, 0, _s, 0); if (k < 1) tussen(Q.subarray(j, j + 4), _s, k, _s); for (let c = 0; c < 4; c++) Q[j + c] = _s[c]; }); } }
  /** plek en draaiing van alle botten uitrekenen vanaf bot 'van' */
  bouw(P, van = 0) {
    const { Q, T, ou, gq, gp, N } = this; for (let j = van; j < N; j++) { const p = ou[j], o = 4 * j, q = 3 * j; if (p < 0) { for (let c = 0; c < 4; c++) gq[o + c] = Q[o + c]; gp[0] = P[0]; gp[1] = P[1]; gp[2] = P[2]; continue; } if (this.vastj?.has(j)) continue; mul(gq, 4 * p, Q, o, gq, o); draai(gq, 4 * p, T[q], T[q + 1], T[q + 2], gp, q); gp[q] += gp[3 * p]; gp[q + 1] += gp[3 * p + 1]; gp[q + 2] += gp[3 * p + 2]; }
  }
  /** alleen wat onder bot j hangt opnieuw uitrekenen */
  onder(j) { const { Q, T, ou, gq, gp, N } = this, m = this._m ||= new Uint8Array(N); m.fill(0); m[j] = 1; for (let i = j + 1; i < N; i++) { const p = ou[i]; if (p < 0 || !m[p]) continue; m[i] = 1; const o = 4 * i, q = 3 * i; mul(gq, 4 * p, Q, o, gq, o); draai(gq, 4 * p, T[q], T[q + 1], T[q + 2], gp, q); gp[q] += gp[3 * p]; gp[q + 1] += gp[3 * p + 1]; gp[q + 2] += gp[3 * p + 2]; } }
  plek(j) { return [this.gp[3 * j], this.gp[3 * j + 1], this.gp[3 * j + 2]]; }
  draai(j) { return this.gq.slice(4 * j, 4 * j + 4); }
  /** arm: de hand komt op plek E met draaiing H; de elleboog wijst naar K. De onderarm draait geleidelijk mee met de pols */
  armNaar(z, E, H, K) {
    const B = this.B, { gq, gp } = this, j = B[z + 'UpperArm'], f = B[z + 'Forearm'], h = B[z + 'Hand'], w = this.n + (z === 'L' ? 0 : 1), S = this.plek(j), [a, b] = this.arm; let d = af(E, S), l = hypot(...d); const u = nm(d); l = min(l, (a + b) * .9992); const c = (a * a + l * l - b * b) / (2 * a * l), e = a * sqrt(max(0, 1 - c * c)), k = dt(K, u), n = nm([K[0] - u[0] * k, K[1] - u[1] * k, K[2] - u[2] * k]), M = [0, 1, 2].map(i => S[i] + u[i] * a * c + n[i] * e), P = [0, 1, 2].map(i => S[i] + u[i] * l), X = nm(af(M, S)), V = nm(af(P, M));
    // de as van het ellebooggewricht (z van het bot) staat haaks op het vlak van de arm
    let Z = kr(X, V); Z = nm(hypot(...Z) < 1e-3 ? kr(u, n) : Z).map(x => -x);
    uitAs(X, kr(Z, X), Z, gq, 4 * j); uitAs(V, kr(Z, V), Z, gq, 4 * f); for (let i = 0; i < 3; i++) { gp[3 * f + i] = M[i]; gp[3 * h + i] = P[i]; gp[3 * w + i] = M[i]; } for (let i = 0; i < 4; i++) gq[4 * h + i] = H[i];
    // draaiing van de hand om de lengteas van de onderarm: zoveel moet het polseinde van de onderarm meedraaien
    const L = keer(terug(this.draai(f)), H), D = keer(L, terug(this.L0.subarray(4 * h, 4 * h + 4))); let tw = 2 * atan2(D[0], D[3]); tw = atan2(sin(tw), cos(tw)); this[z + 'tw'] = tw; as(1, 0, 0, clamp(tw, -2.2, 2.2) * .86, _q); mul(gq, 4 * f, _q, 0, gq, 4 * w); this.onder(h); return M;
  }
  /** assen van een hand, vast aan het bot: X langs de vingers, N uit de handpalm, W = X x N, en M van die assen naar het bot */
  handas(z) {
    const H = this._ha ||= {}; if (H[z]) return H[z]; const B = this.B, T = v => { const j = 3 * B[`${z}Finger${v}`]; return [this.T[j], this.T[j + 1], this.T[j + 2]]; }, a = T(1), d = T(4), X = nm([0, 1, 2].map(i => a[i] + T(2)[i] + T(3)[i] + d[i])); let D = af(a, d); const e = dt(D, X); D = nm([0, 1, 2].map(i => D[i] - X[i] * e)); let N = kr(X, D); const j = 4 * B[z + 'Finger2'], y = om(this.L0.subarray(j, j + 4), [0, 1, 0]).map(x => x * this.buig[z + 2]); if (dt(N, y) < 0) N = N.map(x => -x);
    const W = kr(X, N), M = [0, 0, 0, 1]; uitAs(X, N, W, M, 0); return H[z] = { X, N, W, M: terug(M) };
  }
  /** draaiing van het handbot uit de richting van de vingers en de kant van de handpalm */
  handstand(z, X, N) { X = nm(X); const W = nm(kr(X, N)), M = [0, 0, 0, 1]; uitAs(X, kr(W, X), W, M, 0); return keer(M, this.handas(z).M); }
  /** been: enkel op plek E, knie wijst naar K, voet met draaiing F (of blijft staan zoals hij stond ten opzichte van het onderbeen) */
  beenNaar(z, E, K, F) {
    const B = this.B, { gq, gp } = this, j = B[z + 'Thigh'], f = B[z + 'Calf'], h = B[z + 'Foot'], S = this.plek(j), [a, b] = this.been; let d = af(E, S), l = hypot(...d); const u = nm(d); l = min(l, (a + b) * .9992); const c = (a * a + l * l - b * b) / (2 * a * l), e = a * sqrt(max(0, 1 - c * c)), k = dt(K, u), n = nm([K[0] - u[0] * k, K[1] - u[1] * k, K[2] - u[2] * k]), M = [0, 1, 2].map(i => S[i] + u[i] * a * c + n[i] * e), P = [0, 1, 2].map(i => S[i] + u[i] * l), X = nm(af(M, S)), V = nm(af(P, M)); let Z = kr(X, V); Z = nm(hypot(...Z) < 1e-3 ? kr(u, n) : Z);
    Z = Z.map(x => -x); uitAs(X, kr(Z, X), Z, gq, 4 * j); uitAs(V, kr(Z, V), Z, gq, 4 * f); for (let i = 0; i < 3; i++) { gp[3 * f + i] = M[i]; gp[3 * h + i] = P[i]; } if (F) for (let i = 0; i < 4; i++) gq[4 * h + i] = F[i]; else mul(gq, 4 * f, this.Q, 4 * h, gq, 4 * h); this.onder(h); return M;
  }
  /** hoofd kijkt naar yaw (links +), pitch (omhoog +), rol; ogen kunnen vooruitlopen (oy, opi) */
  hoofd(y, p, rol = 0, oy = 0, opi = 0) {
    const B = this.B, r = j => this.r.slice(4 * j, 4 * j + 4), ri = (y, p, w) => keer(as(0, 0, 1, y), keer(as(1, 0, 0, -p), as(0, 1, 0, w))), wH = keer(ri(y, p, rol), r(B.Head)), sp = this.draai(B.Spine2), wN0 = keer(sp, this.L0.subarray(4 * B.Neck, 4 * B.Neck + 4)), wN = tussen(wN0, keer(ri(y * .5, p * .4, rol * .5), r(B.Neck)), .75); this.Q.set(keer(terug(sp), wN), 4 * B.Neck); this.Q.set(keer(terug(wN), wH), 4 * B.Head); this.gq.set(wN, 4 * B.Neck); this.onder(B.Neck);
    const o = ri(y + oy, p + opi, 0); for (const z of 'LR') { const j = B[z + 'Eye']; this.gq.set(keer(o, r(j)), 4 * j); }
  }
  /** oogleden: 0 open, 1 dicht; de bovenlid zakt voor het oog langs en volgt een blik omlaag (pi) */
  leden(k, pi = 0) { const B = this.B, h = this.draai(B.Head), op = om(h, [1, 0, 0]), vo = om(h, [0, 1, 0]), s = k * .0092 - min(0, pi) * .006; for (const z of 'LR') { let j = 3 * B[z + 'EyeBlinkTop']; for (let c = 0; c < 3; c++) this.gp[j + c] += -op[c] * s + vo[c] * s * .16; j = 3 * B[z + 'EyeBlinkBottom']; for (let c = 0; c < 3; c++) this.gp[j + c] += op[c] * k * .0012; } }
  /** mond open: 0 dicht, 1 wijd */
  praat(k) { const j = this.B.MJaw; this.Q.set(keer(this.L0.subarray(4 * j, 4 * j + 4), as(0, 0, 1, k * .20)), 4 * j); this.onder(j); }
  /** gewone lengte van armen en benen (achter het stuur zijn ze iets opgerekt) */
  normaal() { if (!this.rek) return; this.rek = 0; this.T.set(this.Tn); this.arm = [...this.armn]; this.been = [...this.beenn]; }
  laag() { let z = 9; const B = this.B, s = this.zool, v = [0, 0, 0]; [B.LFoot, B.LToe0, B.RFoot, B.RToe0].forEach((j, i) => { draai(this.gq, 4 * j, s[3 * i], s[3 * i + 1], s[3 * i + 2], v, 0); z = min(z, this.gp[3 * j + 2] + v[2]); }); return z; }
  /** drie rijen van vier getallen per bot voor de shader */
  uit(M, o = 0) {
    const { r, t, gq, gp, N } = this, i = _i, v = _v; for (let j = 0; j < N; j++) { i[0] = -r[4 * j]; i[1] = -r[4 * j + 1]; i[2] = -r[4 * j + 2]; i[3] = r[4 * j + 3]; mul(gq, 4 * j, i, 0, _q, 0); const [x, y, z, w] = _q; draai(_q, 0, t[3 * j], t[3 * j + 1], t[3 * j + 2], v, 0); M[o] = 1 - 2 * (y * y + z * z); M[o + 1] = 2 * (x * y - w * z); M[o + 2] = 2 * (x * z + w * y); M[o + 3] = gp[3 * j] - v[0]; M[o + 4] = 2 * (x * y + w * z); M[o + 5] = 1 - 2 * (x * x + z * z); M[o + 6] = 2 * (y * z - w * x); M[o + 7] = gp[3 * j + 1] - v[1]; M[o + 8] = 2 * (x * z - w * y); M[o + 9] = 2 * (y * z + w * x); M[o + 10] = 1 - 2 * (x * x + y * y); M[o + 11] = gp[3 * j + 2] - v[2]; o += 12; }
  }
}
const _q = [0, 0, 0, 1], _r = [0, 0, 0, 1], _s = [0, 0, 0, 1], _i = [0, 0, 0, 1], _v = [0, 0, 0];
export { clamp, af, dt, acos, abs, PI };

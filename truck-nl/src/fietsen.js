// Fietsen en hoe je erop zit. De maten horen bij tools/blender/fietsen.py: x = vooruit vanaf het midden tussen de
// assen, z = hoogte boven de weg, l = naar buiten, in meters.
import { B, NB, mul, draai, nm } from './skelet.js';
const { sin, cos, hypot, abs, max, min, PI, sqrt } = Math;
export const KRUK = .17, HOEK = 67.5 * PI / 180;
/** zit = waar je op het zadel zit; g0 en g1 = binnen- en buitenkant van het handvat; trap = trapas; voet = l van het pedaal; rug = minste hoek van de rug in graden;
 *  vast = zadel niet te verstellen; km = snelheid; verzet = meters per omwenteling van de trappers; n = aandeel; wie: v vrouw, m man */
export const FIETS = {
  fopa: { wb: 1.136, r: .355, zit: [-.418, 1.000], g0: [.087, 1.034, .263], g1: [-.043, 1.021, .2745], trap: [-.088, .299], voet: .118, rug: 5, km: [14, 19], verzet: 4.9, n: 9, wie: 'm', H: 1.10 },
  foma: { wb: 1.136, r: .355, zit: [-.418, 1.000], g0: [.087, 1.034, .263], g1: [-.043, 1.021, .2745], trap: [-.088, .299], voet: .118, rug: 5, km: [13, 18], verzet: 4.7, n: 14, wie: 'v', H: 1.10 },
  fstad: { wb: 1.140, r: .357, zit: [-.407, 1.016], g0: [.207, 1.147, .240], g1: [.102, 1.080, .3065], trap: [-.103, .300], voet: .118, rug: 7, km: [15, 20], verzet: 5.2, n: 24, wie: 'vvm', H: 1.19 },
  febike: { wb: 1.147, r: .357, zit: [-.4105, 1.016], g0: [.2035, 1.159, .240], g1: [.0985, 1.092, .3065], trap: [-.0835, .289], voet: .118, rug: 7, km: [20, 25], verzet: 6.6, n: 28, wie: 'vm', H: 1.20 },
  fsport: { wb: 1.087, r: .355, zit: [-.3625, .966], g0: [.2065, 1.068, .215], g1: [.1425, 1.070, .3165], trap: [-.1005, .298], voet: .118, rug: 14, km: [18, 25], verzet: 5.9, n: 11, wie: 'm', H: 1.10 },
  fbak: { wb: 1.925, r: .255, zit: [-.8935, .990], g0: [-.3075, 1.105, .250], g1: [-.4225, 1.050, .302], trap: [-.4965, .304], voet: .118, rug: 7, km: [16, 22], verzet: 5.4, n: 4, wie: 'vm', as: [-.2125, .620], H: 1.15 },
  ffat: { wb: 1.155, r: .254, zit: [-.4175, .794], g0: [.1535, 1.063, .240], g1: [.1095, 1.055, .350], trap: [-.1155, .238], voet: .140, rug: 5, km: [23, 29], verzet: 6.2, n: 12, wie: 'mmv', vast: 1, H: 1.09 },
};
/** lakkleuren (lineair) met hun aandeel */
const KLEUR = {
  oud: [[.012, .012, .013, 74], [.018, .050, .030, 8], [.020, .034, .090, 6], [.15, .012, .014, 5], [.52, .47, .36, 4], [.030, .12, .13, 3]],
  stad: [[.012, .012, .014, 34], [.14, .145, .15, 18], [.55, .54, .52, 10], [.38, .33, .24, 9], [.022, .040, .10, 11], [.022, .10, .11, 7], [.20, .012, .015, 6], [.17, .24, .20, 5]],
  fat: [[.011, .011, .012, 58], [.045, .060, .030, 16], [.12, .125, .13, 12], [.36, .30, .20, 7], [.55, .54, .52, 4], [.50, .27, .01, 3]],
  bak: [[.013, .013, .014, 48], [.24, .36, .32, 18], [.15, .155, .16, 18], [.52, .51, .49, 10], [.025, .045, .11, 6]],
}, SOORT = { fopa: 'oud', foma: 'oud', ffat: 'fat', fbak: 'bak' };
const uitLijst = (L, r) => { let t = 0; for (const q of L) t += q[3]; let q = r * t; for (const c of L) if ((q -= c[3]) <= 0) return c.slice(0, 3); return L[0].slice(0, 3); };
export const fietslak = (k, r) => uitLijst(KLEUR[SOORT[k] || 'stad'], r);
/** nummers in mens.bin; met een lange of strakke rok fietst het niet */
export const VROUW = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], MAN = [12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23], ROK = new Set([3, 9]);
/** welke fiets past bij deze mens? vr = vrouw */
export function kiesFiets(r, vr) { const g = k => { const F = FIETS[k], w = F.wie; return F.n * (w === 'vm' ? 1 : w.includes(vr ? 'v' : 'm') ? (w.length === 1 ? 1.7 : 1.2) : .08); }; let t = 0; for (const k in FIETS) t += g(k); let q = r * t; for (const k in FIETS) if ((q -= g(k)) <= 0) return k; return 'fstad'; }
/** losse spullen op de fiets: 1 tassen, 2 krat, 8 kinderzitje (4 = op de standaard) */
export function spullen(k, r, vr) { if (k === 'fbak' || k === 'ffat') return 0; const a = r * 7.31 % 1, b = r * 23.7 % 1; return (a < .30 ? 1 : 0) + (b < (k === 'foma' || k === 'fopa' ? .30 : .09) ? 2 : 0) + (a > .92 && vr && k !== 'fopa' ? 8 : 0); }

/** geparkeerde fiets bij een loting (0-1): model, kleur, spullen en hoe hij erbij staat */
export function gestald(r) { const q = i => { const s = Math.sin((r * 991 + i * 17.13) * 78.233) * 43758.5453; return s - Math.floor(s); }, vr = q(0) < .5, fm = kiesFiets(q(1), vr), seed = q(3); return { fm, kl: fietslak(fm, q(2)), sp: spullen(fm, seed, vr), seed, st: (q(4) - .5) * .7, bl: q(5) * 6.283, lift: (q(6) - .6) * .10 }; }

/** iemand die gaat fietsen */
export const wieFietst = r => { const L = r() < .5 ? VROUW : MAN; for (;;) { const m = L[Math.floor(r() * L.length)]; if (!ROK.has(m)) return m; } };
/** alles wat bij een fietser hoort: fiets, kleur, spullen en hoe hard hij rijdt (m/s). r = loting, m = mens */
export function berijder(r, m, fm = null) { const vr = VROUW.includes(m), seed = r(); fm ??= kiesFiets(r(), vr); const F = FIETS[fm]; return { k: 'fiets', m, fm, kl: fietslak(fm, r()), sp: spullen(fm, seed, vr), seed, vw: (F.km[0] + r() * (F.km[1] - F.km[0])) / 3.6 }; }

const _t = new Float64Array(3), _a = new Float64Array(4), _b = new Float64Array(4), _c = new Float64Array(4), S = p => p * p * (3 - 2 * p), mix = (a, b, k) => a + (b - a) * k;
const ROMP = [[B.Pelvis, .45], [B.Spine, .75], [B.Spine1, 1], [B.Spine2, 1.12], [B.Neck, .55], [B.Head, .10]];
const KANT = [[1, B.LThigh, B.LFoot, B.LToe0, B.LClavicle, B.LUpperArm, B.LHand, [B.LFinger0, B.LFinger2, B.LFinger21]], [-1, B.RThigh, B.RFoot, B.RToe0, B.RClavicle, B.RUpperArm, B.RHand, [B.RFinger0, B.RFinger2, B.RFinger21]]];
const LIJF = [...ROMP.map(q => q[0]), ...KANT.flatMap(k => [k[4], k[5], k[1]])];
const mee = (sk, j, gq, gp) => { const p = sk.ou[j], T = sk.T; draai(gq, 4 * p, T[3 * j], T[3 * j + 1], T[3 * j + 2], _t, 0); for (let c = 0; c < 3; c++) gp[3 * j + c] = gp[3 * p + c] + _t[c]; };
/** bot j in de stand van het model, daarna voorover (h) en opzij (z) gekanteld */
const kantel = (sk, j, h, z, gq) => { _a[0] = sin(h / 2); _a[1] = _a[2] = 0; _a[3] = cos(h / 2); if (z) { _b[0] = _b[2] = 0; _b[1] = sin(z / 2); _b[3] = cos(z / 2); mul(_b, 0, _a, 0, _c, 0); mul(_c, 0, sk.r, 4 * j, gq, 4 * j); } else mul(_a, 0, sk.r, 4 * j, gq, 4 * j); };
/** romp op zijn plek: heupen op (X, Y, Z), rug h voorover, z opzij */
function romp(sk, gq, gp, X, Y, Z, h, z, hz, hk) {
  for (const [j, f] of ROMP) kantel(sk, j, h * f + (j === B.Head ? hk : 0), j === B.Head ? hz : j === B.Neck ? (z + hz) / 2 : z, gq); gp[0] = gp[1] = gp[2] = 0;
  for (const [j] of ROMP) if (j) mee(sk, j, gq, gp); for (const k of KANT) { kantel(sk, k[4], h * .9, z, gq); mee(sk, k[4], gq, gp); mee(sk, k[5], gq, gp); mee(sk, k[1], gq, gp); }
  const a = 3 * B.LThigh, b = 3 * B.RThigh, dx = X - (gp[a] + gp[b]) / 2, dy = Y - (gp[a + 1] + gp[b + 1]) / 2, dz = Z - (gp[a + 2] + gp[b + 2]) / 2; for (const j of LIJF) { gp[3 * j] += dx; gp[3 * j + 1] += dy; gp[3 * j + 2] += dz; }
}
/** het handvat draait mee met het stuur; geeft midden en richting (naar buiten) in modelruimte */
function greep(F, g, st, s) {
  const as = F.as || [F.wb / 2 - .0508, F.r - .021], cs = cos(st), sn = sin(st), ay = cos(HOEK), az = sin(HOEK), om = q => { const x = g * q[2], y = -(q[0] - as[0]), z = q[1] - as[1], d = y * ay + z * az, k = 1 - cs; return [(x * cs + (ay * z - az * y) * sn) / s, (y * cs + az * x * sn + ay * d * k - as[0]) / s, (z * cs - ay * x * sn + az * d * k + as[1]) / s]; };
  const a = om(F.g0), b = om(F.g1); return [[mix(a[0], b[0], .46), mix(a[1], b[1], .46), mix(a[2], b[2], .46)], nm([b[0] - a[0], b[1] - a[1], b[2] - a[2]])];
}
/** waar de hand komt: pols, richting van de vingers en van de handpalm */
function hand(F, g, st, s) { const [m, r] = greep(F, g, st, s), a = [g * .30, -.84, -.45], d = .5 * (a[0] * r[0] + a[1] * r[1] + a[2] * r[2]), x = nm([a[0] - d * r[0], a[1] - d * r[1], a[2] - d * r[2]]), q = [-g * .22, -.34, -.91], e = q[0] * x[0] + q[1] * x[1] + q[2] * x[2], p = nm([q[0] - e * x[0], q[1] - e * x[1], q[2] - e * x[2]]); return { E: [m[0] - x[0] * .078 - p[0] * .032, m[1] - x[1] * .078 - p[1] * .032, m[2] - x[2] * .078 - p[2] * .032], x, p }; }
/** enkel boven het pedaal; f = stand van dit pedaal (0 = vooruit, een kwart slag verder = onder) */
function enkel(sk, F, g, f, s) { const th = .23 + .17 * cos(f - 2.36), y = sk.bal * .92, z = sk.enkel, c = cos(th), n = sin(th); return [g * F.voet / s, -(F.trap[0] + KRUK * cos(f)) / s + y * c - z * n, (F.trap[1] - KRUK * sin(f) + .012) / s + y * n + z * c, th]; }
const heup = sk => .100 * sk.k;

/** fiets afstellen op deze mens: hoogte van het zadel en hoe ver je vooroverbuigt */
export function pas(sk, F, s = 1) {
  const L = (sk.been[0] + sk.been[1]) * .968; let lift = F.vast ? 0 : .075; if (!F.vast) for (; lift > -.19; lift -= .005) { let v = 0; for (let f = .6; f < 2.2; f += .1) { const e = enkel(sk, F, 1, f, s); v = max(v, hypot(e[1] + F.zit[0] / s, e[2] - (F.zit[1] + lift) / s - heup(sk), .02)); } if (v <= L) break; }
  const gq = new Float64Array(NB * 4), gp = new Float64Array(NB * 3), H = hand(F, 1, 0, s).E, A = (sk.arm[0] + sk.arm[1]) * .96, j = 3 * B.LUpperArm; let rug = F.rug, vo = 0;
  for (; vo < .061; vo += .02) { for (rug = F.rug; rug < F.rug + 34; rug += 1.5) { romp(sk, gq, gp, 0, -F.zit[0] / s - vo, (F.zit[1] + lift) / s + heup(sk), rug * PI / 180, 0, 0, 0); if (hypot(gp[j] - H[0], gp[j + 1] - H[1], gp[j + 2] - H[2]) < A) break; } if (rug < F.rug + 9) break; } return { lift, vo: min(vo, .06), rug: rug * PI / 180 };
}
/** o: { fase, st stuurhoek, voet 0..1 = linkervoet aan de grond, rol, lift, rug, kijk, hand = houding met kromme vingers } */
export function berijd(sk, gq, gp, F, o, s = 1) {
  const w = S(o.voet || 0), ro = o.rol || 0, L = sk.been[0] + sk.been[1], zY = -F.zit[0] / s - (o.vo || 0), zZ = (F.zit[1] + o.lift) / s + heup(sk), hx = abs(sk.T[3 * B.LThigh + 2]), cr = cos(ro), sr = sin(ro), f = o.fase, zw = (1 - w) * .010 * cos(f);
  // voet aan de grond: van het zadel af naar voren, behalve als je laag genoeg zit
  const gX = .25, gY = zY - .13, gx = gX * cr - sk.enkel * sr, gz = gX * sr + sk.enkel * cr, dz = sqrt(max(.01, (L * .985) ** 2 - (gx - .04 - hx) ** 2 - .03 ** 2)), vr = min(1, max(0, (zZ - gz - dz) / .07)), sX = .045, sY = zY - .20 * vr, sZ = min(zZ, gz + dz); const X = mix(zw, sX, w), Y = mix(zY, sY, w), Z = mix(zZ, sZ, w);
  romp(sk, gq, gp, X, Y, Z, mix(o.rug, min(o.rug, .10), w) + (1 - w) * .010 * sin(2 * f), mix(-ro * .15 - .012 * cos(f) * (1 - w), -ro, w), -ro * mix(.55, 1, w), (o.kijk || 0) + .05);
  for (const [g, th, fo, to, , ua, ha, vi] of KANT) {
    const p = g > 0 ? f + PI : f, e = enkel(sk, F, g, p, s); if (g > 0 && w > 0) { e[0] = mix(e[0], gx, w); e[1] = mix(e[1], gY + sk.bal * .3, w); e[2] = mix(e[2], gz, w) + .05 * sin(PI * w); e[3] *= 1 - w; }
    sk.reik(th, e, [g * (.13 + (g > 0 ? .1 * w : .12 * w)), -1, .25], gq, gp); kantel(sk, fo, e[3], g > 0 ? -ro * w : 0, gq); kantel(sk, to, e[3] * .6, g > 0 ? -ro * w : 0, gq); mee(sk, to, gq, gp);
    const h = hand(F, g, o.st || 0, s); sk.reik(ua, h.E, [g * .62, .30, -.72], gq, gp); sk.zet(ha, h.x, h.p, gq); for (const j of vi) { mul(gq, 4 * sk.ou[j], o.hand, 4 * j, gq, 4 * j); mee(sk, j, gq, gp); }
  }
}

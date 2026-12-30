// Botsen met echte natuurkunde. Zodra er hard iets geraakt wordt, worden de wagens losse zware lichamen: kreukzones vangen
// de klap op, banden glijden, opleggers scharen en kantelen, vangrails buigen door en bomen breken.
// Staat los van het beeld, zodat het ook zonder 3D te testen is. Plaats in RD-meters; eigen assen: f vooruit, l naar links.
import { TRAILER, KP, LT, LB, DIM, wrap } from './drive.js';
import { TYPE } from './traffic.js';
import { WAGENS, isMoto, geparkeerd } from './wagens.js';
const { sin, cos, abs, min, max, hypot, sign, atan, atan2, exp, sqrt, ceil, floor, PI } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v, g = 9.81;
export const STAP = 1 / 240;

// kreukzones: kracht waarbij het blik begint te kreuken (N), stijfheid (N per meter kreukel), hoe diep het zachte deel is (m)
// en de stijfheid van de harde kern daarachter: motorblok, chassis
const ZONE = {
  auto: { v: [45e3, 850e3, .66, 5e6], a: [40e3, 620e3, .78, 4e6], z: [30e3, 520e3, .46, 3e6] },
  bus: { v: [80e3, 1.15e6, .9, 8e6], a: [80e3, 1e6, .8, 8e6], z: [60e3, 900e3, .5, 5e6] },
  trekker: { v: [110e3, 2.3e6, 1.10, 3e7], a: [220e3, 5e6, .15, 2e7], z: [60e3, 900e3, .45, 6e6] },
  bak: { v: [100e3, 2e6, .5, 8e6], a: [90e3, 1.7e6, .8, 1.2e7], z: [50e3, 700e3, .5, 5e6] },
  licht: { v: [5e3, 80e3, .28, 6e5], a: [5e3, 80e3, .28, 6e5], z: [4e3, 50e3, .2, 5e5] },
};
// gewicht (kg), hoogte, hoogte zwaartepunt, halve spoorbreedte, soort kreukzone
/** opleggers: hoe hoog is de zijkant en hoe hoog de achterkant? Een dieplader raakt je bumper, een schuifzeil ook je ruit */
const OPL = { curtain: [4, 4], reefer: [3.98, 3.98], container: [3.8, 1.2], tanker: [3.5, 3.3], tipper: [3, 3], steel: [1.3, 1.28], bricks: [2.6, 2.42], low: [1.35, 1.6], berg: [2.2, 1.9] }, hoog = k => { const h = OPL[k] || OPL.curtain; return { Hz: h[0], Ha: h[1] }; };
const VORM = {
  hatch: [1350, 1.48, .54, .76, 'auto'], estate: [1560, 1.50, .55, .78, 'auto'], ev: [1980, 1.52, .50, .80, 'auto'], suv: [1950, 1.70, .68, .80, 'auto'], mini: [1080, 1.50, .55, .70, 'auto'], van: [2500, 2.0, .86, .82, 'auto'], bigvan: [3000, 2.7, 1.02, .85, 'auto'],
  politie: [1900, 1.55, .55, .78, 'auto'], rws: [2500, 2.1, .86, .82, 'auto'], ambulance: [4200, 2.8, 1.1, .85, 'auto'], bus: [14000, 3.1, 1.2, 1.02, 'bus'], moto: [260, 1.45, .62, .16, 'licht'], fiets: [95, 1.7, .95, .10, 'licht'], agri: [7500, 2.8, 1.1, .85, 'bus'], rigid: [13500, 3.7, 1.45, .98, 'trekker'], caravan: [1300, 2.5, .95, .85, 'licht'],
};
for (const k in WAGENS) { const W = WAGENS[k], H = W.H; VORM[k] = W.moto ? [W.kg, 1.45, .60, .16, 'licht'] : [W.kg, H, H * (H < 1.55 ? .365 : H < 1.78 ? .385 : .43), W.w / 2 * .85, 'auto']; }
let nr = 1;
/** vaste naam van een stuk vangrail */
export const sleutel = (x0, y0, x1) => Math.round(x0 * 10) + '_' + Math.round(y0 * 10) + '_' + Math.round(x1 * 10);
/** diepste deuk aan de voorkant */
export const diep = D => { let k = 0; for (const d of D || []) if (d.rf < -.6) k = max(k, d.c); return k; };
/** hoeveel korter de voorkant is na een brede klap */
export const kort = D => { let k = 0; for (const d of D || []) if (d.rf < -.8 && d.hw > .7) k = max(k, d.c * .8); return k; };
/** traagheid van een doos om de staande as en om de lengteas */
const traag = (m, l, b, H) => [m * (l * l + b * b) / 12, m * (b * b + H * H) / 12 * 1.15];

export class Lijf {
  constructor(o) {
    Object.assign(this, { id: nr++, k: '', x: 0, y: 0, a: 0, vx: 0, vy: 0, w: 0, m: 1500, cg: 0, r0: -2.1, r1: 2.2, hb: .9, H: 1.5, hc: .55, bt: .76, onder: .28, zone: ZONE.auto, assen: null, st: 0, rem: 1, mu: .75, zacht: 0, rol: .008, z: 0, zl: 0, zr: 0, hel: 0, zc: undefined, vz: 0, th: 0, p: 0, pit: 0, vpit: 0, N: 0, deuk: [], E: 0, R0: null, R1: null, slip: 0, rust: 0, t: 0, dv: 0, met: null }, o);
    this.R0 ??= this.r0; this.R1 ??= this.r1; const L = this.r1 - this.r0; if (!this.assen) this.assen = [[this.r1 - L * .19, .5, 1], [this.r0 + L * .20, .5, 0]]; [this.I, this.Ir] = traag(this.m, L, this.hb * 2, this.H); if (o.I) this.I = o.I; this.lang = L;
    const W = this.hb, B = this.bt; this.punt = [[-B, 0, 0], [B, 0, 0], [-W, .42, 1], [W, .42, 1], [-W * .94, this.H, 1], [W * .94, this.H, 1]];
  }
  /** plaats van het model-nulpunt en snelheid daar (vooruit v, opzij u naar links) */
  zet(x, y, a, v, w = 0, u = 0) { const c = cos(a), s = sin(a); this.a = a; this.w = w; this.x = x + c * this.cg; this.y = y + s * this.cg; const ul = u + w * this.cg; this.vx = c * v - s * ul; this.vy = s * v + c * ul; return this; }
  get ox() { return this.x - cos(this.a) * this.cg; }
  get oy() { return this.y - sin(this.a) * this.cg; }
  /** snelheid vooruit en naar links op f meter voor het nulpunt */
  vooruit() { return this.vx * cos(this.a) + this.vy * sin(this.a); }
  opzij(f = 0) { return -this.vx * sin(this.a) + this.vy * cos(this.a) + this.w * (f - this.cg); }
  get snel() { return hypot(this.vx, this.vy); }
  get stil() { return this.rust > .35; }
  /** ligt hij op zijn kant of op zijn dak? */
  get om() { return abs(wrap(this.th)) > .85; }
  /** staat hij gewoon op zijn wielen? */
  get recht() { return !this.om && abs(this.th - atan((this.zl - this.zr) / (2 * this.bt))) < .07 && abs(this.p) < .2; }
  /** wat het beeld nodig heeft: plaats van het nulpunt, ook als hij kantelt */
  beeld(o = {}) { const c = cos(this.a), s = sin(this.a), q = this.hc * sin(this.th); o.x = this.ox - s * q; o.y = this.oy + c * q; o.z = (this.zc ?? this.z + this.hc) - this.hc * cos(this.th); o.a = this.a; o.p = this.hel + this.pit; o.r = -this.th; return o; }
  duw(Jx, Jy, px, py) { if (this.rust && hypot(Jx, Jy) > this.m * .02) this.rust = 0; this.vx += Jx / this.m; this.vy += Jy / this.m; this.w += ((px - this.x) * Jy - (py - this.y) * Jx) / this.I; }
  /** snelheid van een punt in de wereld */
  bij(px, py) { return [this.vx - this.w * (py - this.y), this.vy + this.w * (px - this.x)]; }
  /** 1/massa zoals een duw in richting n op dit punt die voelt */
  im(px, py, nx, ny) { const q = (px - this.x) * ny - (py - this.y) * nx; return 1 / this.m + q * q / this.I; }
  hoeken() { const c = cos(this.a), s = sin(this.a), ox = this.ox, oy = this.oy, P = (f, l) => [ox + c * f - s * l, oy + s * f + c * l]; return [P(this.r1, this.hb), P(this.r0, this.hb), P(this.r0, -this.hb), P(this.r1, -this.hb)]; }
}
const vak = ([x, y, a, r0, r1, hb], m = 0) => ({ hoeken: Lijf.prototype.hoeken, ox: x, oy: y, a, r0: r0 - m, r1: r1 + m, hb: hb + m });
/** vast voorwerp: oneindig zwaar */
class Vast { constructor(o) { Object.assign(this, { id: 0, x: 0, y: 0, a: 0, vx: 0, vy: 0, w: 0, m: Infinity, r0: -1, r1: 1, hb: 1, H: 8, onder: 0, hc: 1, vast: true, deuk: null }, o); } bij() { return [0, 0]; } im() { return 0; } duw() {} hoeken() { return Lijf.prototype.hoeken.call(this); } get ox() { return this.x; } get oy() { return this.y; } }

/** doorsnede van twee rechthoeken als veelhoek */
function knip(A, B) {
  let P = A.hoeken(); const Q = B.hoeken(); for (let i = 0; i < 4 && P.length; i++) { const [ax, ay] = Q[i], [bx, by] = Q[(i + 1) % 4], ex = bx - ax, ey = by - ay, d = p => ex * (p[1] - ay) - ey * (p[0] - ax), R = []; for (let j = 0; j < P.length; j++) { const p = P[j], q = P[(j + 1) % P.length], dp = d(p), dq = d(q); if (dp >= 0) R.push(p); if (dp >= 0 !== dq >= 0) { const f = dp / (dp - dq); R.push([p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f]); } } P = R; } return P;
}
const zacht = ([F0, K, D, K2], F, k) => { F /= k; return F <= F0 ? 0 : F <= F0 + K * D ? (F - F0) / K : D + (F - F0 - K * D) / K2; };
/** kreukkracht van twee zones achter elkaar bij een indrukking d: [kracht, deel van A, deel van B]. ka, kb: smalle raakvlakken kreuken makkelijker */
export function kreuk(za, zb, d, ka = 1, kb = 1) {
  let lo = 0, hi = 1e5; while (zacht(za, hi, ka) + zacht(zb, hi, kb) < d && hi < 1e9) { lo = hi; hi *= 2; } for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; if (zacht(za, m, ka) + zacht(zb, m, kb) < d) lo = m; else hi = m; } return [hi, zacht(za, hi, ka), zacht(zb, hi, kb)];
}
const HRD = [2e6, 6e7, .02, 9e7], HARD = { v: HRD, a: HRD, z: HRD };
// muren van panden: bakstenen spouwmuur, staalplaat op een frame, beton, dik metselwerk en licht spul (schuurtje, kas)
const STEEN = [250e3, 200e3, 7, 8e5], PLAAT = [150e3, 100e3, 8, 6e5], BETON = [600e3, 900e3, 1.2, 2e7], DIK = [650e3, 420e3, 2.2, 1e7], LICHT = [40e3, 30e3, 5, 4e5];
/** per gebruik van het pand, zelfde volgorde als SOORT in huis.js */
const PAND = [LICHT, STEEN, BETON, PLAAT, STEEN, STEEN, STEEN, LICHT, DIK, PLAAT, STEEN, BETON];
/** hoe hoog een wagen een muur openbreekt als hij d meter naar binnen is: een neus is lager dan het dak erachter */
const neus = (l, d, voor) => { const H = l.Hz || l.H; if (!voor) return H; if (l.zone === ZONE.trekker) return d < .3 ? 2.2 + d * 2.6 : min(H, 2.98 + (d - .3) * 1.25); if (l.zone !== ZONE.auto) return H; return H < 1.9 ? .85 + (H - .85) * clamp((d - .5) / 1.3, 0, 1) : 1.2 + (H - 1.2) * clamp(d / .9, 0, 1); };
/** veelhoek afsnijden: houdt over waar a * x + b * y + c >= 0 */
const half = (P, a, b, c) => { const R = []; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length], d = a * p[0] + b * p[1] + c, e = a * q[0] + b * q[1] + c; if (d >= 0) R.push(p); if (d >= 0 !== e >= 0) { const f = d / (d - e); R.push([p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f]); } } return R; };
/** het deel van een wagen dat voorbij de buitenkant van een muur is, in muurassen: [langs de muur, naar binnen] */
const voorbij = (H, w) => { let in_ = false; const Q = H.map(([x, y]) => { const n = (w.x - x) * w.nx + (w.y - y) * w.ny; if (n > 0) in_ = true; return [(x - w.x) * w.tx + (y - w.y) * w.ty, n]; }); if (!in_) return null; const V = half(half(half(Q, 0, 1, 0), -1, 0, w.hl), 1, 0, w.hl); return V.length < 3 ? null : V; };
/** hoe breed het gat is waar de wagen door de muur zelf steekt (de eerste 30 cm) */
const breed = V => { const W = half(V, 0, -1, .3); let a = 1e9, b = -1e9; for (const [t] of W) { a = min(a, t); b = max(b, t); } return W.length < 3 ? null : [a, b]; };

export class Wrak {
  /** T: verkeer, P: truck van de speler */
  constructor(T, P, rng = Math.random) { this.T = T; this.P = P; this.r = rng; T.W = this; P.klap = () => this.neemTruck(); P.wand = (b, O, O0) => this.wand(b, O, O0); this.gaten = []; P.gebogen = (x0, y0, x1, s) => this.gebogen(x0, y0, x1, s); this.wis(); }
  /** hoe ver is een vangrail hier al weggedrukt? -1 = kapot gereden */
  gebogen(x0, y0, x1, s) { if (!this.rails.size) return 0; const k = sleutel(x0, y0, x1); if (this.gat.size) for (const l of ['p', ...this.L.map(l => l.id)]) if (this.gat.has(k + l)) return -1; const R = this.rails.get(k); if (!R) return 0; let d = 0; for (const p of R.P) d = max(d, p.d * max(0, 1 - abs(p.s - s) / 3)); return d; }
  wis() { this.leeg = (this.leeg || 0) + 1; this.L = []; this.S = []; this.q = []; this.K = new Map(); this.eigen = null; this.t = 0; this.ev = []; this.slag = null; this.vers = false; this.rails = new Map(); this.kl = 0; this.klapT = -9; this.gat = new Set(); this.gp = []; this.du = null; this.vv = new Map(); if (this.P) this.P.wrak = null; }
  /** alle wagens die een klap kregen: uit het verkeer en geparkeerde */
  get wrakken() { return [...this.T.V.filter(v => v.wr), ...this.gp]; }
  get actief() { return this.L.some(l => !l.stil); }
  /** is de truck van de speler los van zijn normale rijgedrag? */
  get mee() { return !!this.eigen; }
  // ---------- lichamen maken ----------
  /** truck van de speler (en oplegger) losmaken van het gewone rijgedrag */
  neemTruck() {
    if (this.eigen) return this.eigen; this._duwweg(); const P = this.P, t = P.tr, last = t ? t.t + t.cargo : 0, druk = t ? last * .28 : 0, m = P.spec.t; const A = new Lijf({ k: 'trekker', speler: 1, m, cg: 2.35, r0: -DIM.back, r1: DIM.front - kort(P.deuk), R1: DIM.front, hb: DIM.w, H: 3.9, hc: 1.0, bt: 1.0, onder: .32, zone: ZONE.trekker, assen: [[LB, .62, 1], [0, .38, 0]], z: P.z, hel: P.p0, druk, deuk: P.deuk ||= [] }); if (t) { const q = druk / (m + druk); A.assen = [[LB, .62 * (1 - q) + .15 * q, 1], [0, .38 * (1 - q) + .85 * q, 0]]; }
    A.zet(P.x, P.y, P.a, P.v, P.r); this.L.push(A); let B = null; if (t) { const h = (t.t * .95 + t.cargo * (TRAILER[t.k]?.h || 1.7)) / last; B = new Lijf({ ...hoog(t.k), k: 'oplegger', speler: 2, m: last, cg: -(t.t * 6.6 + t.cargo * 5.6) / last, r0: -DIM.tBack, r1: DIM.tFront, hb: 1.28, H: 4, hc: h, bt: .97, onder: .45, zone: ZONE.bak, assen: [[-LT, .72, 0]], z: t.z, hel: t.p, deuk: t.deuk ||= [] }); const kx = P.x + cos(P.a) * KP, ky = P.y + sin(P.a) * KP, c = cos(t.a), s = sin(t.a), ux = cos(P.a) * P.v - sin(P.a) * P.r * KP, uy = sin(P.a) * P.v + cos(P.a) * P.r * KP; B.zet(kx, ky, t.a, ux * c + uy * s, t.r || 0, -ux * s + uy * c); this.L.push(B); this.S.push({ A, fa: KP, B, fb: 0, max: 1.82, T: 9e5 }); }
    this.eigen = { A, B, t: 0, dv: 0, los: 0, nood: 0, v0: abs(P.v) }; P.wrak = this; this.slag = { dv: 0, EA: 0, EB: 0, om: false, diep: 0, v0: abs(P.v) }; this._diep0 = diep(P.deuk); return this.eigen;
  }
  /** de truck een stukje terugzetten langs zijn rijrichting, tot hij net niet meer raakt */
  terug(m) { const P = this.P, e = this.eigen, x = -cos(P.a) * m * sign(P.v), y = -sin(P.a) * m * sign(P.v); for (const o of [P, P.tr, e?.A, e?.B]) if (o) { o.x += x; o.y += y; } if (P.tr?.ax !== undefined) { P.tr.ax += x; P.tr.ay += y; } }
  /** weggebruiker losmaken van zijn rijstrook */
  neem(v) {
    if (v.wr) return v.wr; const T = v.art ? TYPE.truck : TYPE[v.k] || TYPE.hatch, V = VORM[v.k] || VORM.hatch, vx = v.v; let A, B = null; if (v.solo === 'trekker') A = new Lijf({ k: v.k, m: 7900, cg: 2.35, r0: -v.b, r1: v.f, hb: 1.27, H: 3.9, hc: 1.0, bt: 1.0, onder: .32, zone: ZONE.trekker, assen: [[LB, .62, 1], [0, .38, 0]] }); else if (v.solo) A = new Lijf({ ...hoog(v.k), k: v.k, m: v.kg, cg: -6, r0: -v.b, r1: v.f, hb: 1.28, H: 4, hc: 1.65, bt: .97, onder: .45, zone: ZONE.bak, assen: [[-LT, .72, 0], [-1.6, .28, 0]] }); else if (v.art) { A = new Lijf({ k: v.k, m: 7900, cg: 2.35, r0: -.95, r1: v.f, hb: 1.27, H: 3.9, hc: 1.0, bt: 1.0, onder: .32, zone: ZONE.trekker, assen: [[LB, .45, 1], [0, .55, 0]] }); const mo = 6900 + (4000 + ((v.id * 7919) % 97) / 97 * 18000); B = new Lijf({ ...hoog(v.tk), k: v.tk, m: mo, cg: -6, r0: v.tk === 'berg' ? -5.2 : -12.2, r1: 1.42, hb: 1.28, H: 4, hc: 1.65, bt: .97, onder: .45, zone: ZONE.bak, assen: [[-LT, .72, 0]] }); A.druk = mo * .28; } else { const tow = v.tk ? 6.1 : 0; A = new Lijf({ k: v.k, m: V[0], cg: V[4] === 'auto' ? .08 : 0, r0: -v.b + tow, r1: v.f, hb: v.w / 2, H: V[1], hc: V[2], bt: V[3], onder: isMoto(v.k) || v.k === 'fiets' ? .1 : .26, zone: ZONE[V[4]] }); if (v.tk) B = new Lijf({ k: v.tk, m: 1300, cg: 0, r0: -2.5, r1: 2.6, hb: 1.12, H: 2.5, hc: .95, bt: .9, zone: ZONE.licht, assen: [[0, 1, 0]] }); }
    if (v.deuk) A.deuk = v.deuk; A.v = v; A.zet(v.x, v.y, v.h, vx, 0); A.z = v.z; A.hel = v.p || 0; A.st = 0; this.L.push(A); if (B) { B.v = v; B.deel = 2; B.zet(v.art ? v.x + cos(v.h) * v.KP : v.ax, v.art ? v.y + sin(v.h) * v.KP : v.ay, v.ta, vx * cos(wrap(v.h - v.ta)), 0); B.z = v.z; B.hel = v.tp || 0; this.L.push(B); this.S.push({ A, fa: v.KP, B, fb: v.art ? 0 : v.LT, max: v.art ? 1.82 : 1.2, T: v.art ? 9e5 : 4e4 }); }
    v.wr = A; v.wr2 = B; v.wb = A.beeld({}); v.wb2 = B ? B.beeld({}) : null; v.keep0 = v.keep; v.keep = true; v.hz = null; v.tlane = undefined; v.rem = 0; v.wT = this.t; return A;
  }
  /** een geparkeerde wagen wordt een echt lichaam: hij kan indeuken, wegschuiven en tegen de volgende aan knallen */
  neemPark(b) {
    const { c, p } = b.park; b.om = 1; if (p.weg) return p.weg; const Q = geparkeerd(p), W = WAGENS[Q.k] || TYPE[Q.k], a = p.a, tr = Q.solo === 'trekker', opl = Q.solo === 'oplegger', v = { id: this.T.id++, k: Q.k, solo: Q.solo, geparkeerd: 1, stat: true, keep: true, f: tr ? DIM.front : opl ? DIM.tFront : W.f, b: tr ? DIM.back : opl ? DIM.tBack : W.b, w: Q.solo ? 2.55 : W.w, x: c.cx * 1000 + p.x + cos(a) * Q.u, y: c.cy * 1000 - p.z + sin(a) * Q.u, z: p.y, h: a, p: p.p || 0, v: 0, a: 0, c: Q.c, seed: Q.seed, liv: Q.liv, li: 0, br: 0, ind: 0, dd: 0, st: 0, rl: 0, dirt: 0, mt: isMoto(Q.k), kg: 7000 + (Q.seed * 131 % 1) * 15000 };
    p.weg = v; this.gp.push(v); const A = this.neem(v); A.zg = A.z = v.z; if (p.p) A.hel = v.p; A.rem = 1; return v;
  }
  /** een tik bij lage snelheid: de wagen houdt er een deuk aan over en rijdt gewoon door. o, a: vakken van truck en wagen, E: energie van de tik (J) */
  tik(o, a, v, nx, ny, E) {
    const V = knip(vak(o, .05), vak(a)); if (V.length < 3) return 0; let px = 0, py = 0, t0 = 1e9, t1 = -1e9; for (const [x, y] of V) { px += x / V.length; py += y / V.length; } for (const [x, y] of V) { const t = -(x - px) * ny + (y - py) * nx; t0 = min(t0, t); t1 = max(t1, t); } const Z = ZONE[v.art ? 'trekker' : (VORM[v.k] || VORM.hatch)[4]], c = cos(a[2]), s = sin(a[2]), rf = nx * c + ny * s, rl = -nx * s + ny * c, [F0, K, D] = rf < -.6 ? Z.v : rf > .6 ? Z.a : Z.z, d = min((sqrt(F0 * F0 + 2 * K * E) - F0) / K, D * .7); if (d < .012) return 0;
    this._deuk({ deuk: v.deuk ||= [], R0: a[3], R1: a[4], r0: a[3], r1: a[4], hb: a[5] }, { f: (px - a[0]) * c + (py - a[1]) * s, l: -(px - a[0]) * s + (py - a[1]) * c }, [rf, rl], d, (t1 - t0) / 2, .34, 1.05); return d;
  }
  /** een weggebruiker weer laten rijden of weghalen */
  _los(v) { this.vergeet(v); if (v.geparkeerd) { const i = this.gp.indexOf(v); if (i >= 0) this.gp.splice(i, 1); } else if (!v.dead) this.T.kill(v); }
  vergeet(v) { for (const l of [v.wr, v.wr2]) if (l) this._weg(l); this._vrijgeven(v); v.wr = v.wr2 = null; }
  _weg(l) { const i = this.L.indexOf(l); if (i >= 0) this.L.splice(i, 1); this.S = this.S.filter(s => s.A !== l && s.B !== l); for (const [k, q] of this.K) if (q.A === l || q.B === l) this.K.delete(k); }

  // ---------- één beeldstap ----------
  /** i: {steer, brake} van de speler */
  step(dt) {
    this.ev.length = 0; this.kl = 0; if (!this.L.length) return this.ev; const P = this.P, T = this.T; this.t += dt; const du = this._duwer(dt), act = this.L.filter(l => !l.stil); if (!act.length && !du) { this._opruimen(dt); return this.ev; }
    for (const l of act) this._grond(l); const e = this.eigen; if (e) { const A = e.A, B = e.B; A.st = P.del; if (!e.nood && e.dv > 4.5) e.nood = 1; const r = max(P.press, e.nood, P.park ? 1 : 0); A.rem = r; if (B) B.rem = r; }
    for (const l of act) this._rails(l); const vast = this._vast(act, dt), n = max(1, ceil(dt / STAP - .01)), h = dt / n; for (let i = 0; i < n; i++) this._sub(act, vast, h, du); if (du) this._duwklaar(du); for (const l of act) { l.t += dt; const s = l.snel + abs(l.w) * 1.5 + abs(l.p) * .8; if (s < .10 && abs(l.vz) < .15) l.rust += dt; else l.rust = 0; if (l.stil) { l.vx = l.vy = l.w = l.p = l.vz = 0; } }
    this._erbij(act); this._terug(dt); this._opruimen(dt); return this.ev;
  }
  /** ondergrond: hoogte links en rechts, helling en hoe glad het is */
  _grond(l) {
    const P = this.P, c = cos(l.a), s = sin(l.a), o = l.go ||= {}, H = (f, w) => P.height(l.x + c * f - s * w, l.y + s * f + c * w, l.zg ?? l.z, o); const w = l.bt, q = l.lang * .3, zl = H(0, w), zr = H(0, -w), zv = H(q, 0), za = H(-q, 0), on = o.on; if (l.zc === undefined) { l.zc = (zl + zr) / 2 + l.hc; l.zg = (zl + zr) / 2; } l.zl = zl; l.zr = zr; l.zg = (zl + zr) / 2; const hel = atan((zv - za) / (2 * q)); l.hel += (clamp(hel, -.6, .6) - l.hel) * .3; const wx = P.wx.nat || 0, z = on === 'berm' || on === 'terrein'; l.zacht = z ? 1 : 0; l.mu = z ? .46 : .76 * (1 - .30 * wx); l.rol = z ? .075 : .008; l.op = on;
  }
  // ---------- duwen ----------
  /** De truck rijdt gewoon en duwt een wrak of een geparkeerde wagen opzij. Hij telt mee met zijn volle gewicht, maar stuur en gas blijven werken. */
  _duwer(dt) {
    const P = this.P, t = P.tr; if (this.eigen || !P.obbs) return null; let du = this.du; const m = .10 + abs(P.v) * dt * 1.5, O = P.obbs().map(([x, y, a, r0, r1], i) => vak([x, y, a, r0, r1, i ? 1.28 : DIM.w], m)); if (!this.L.some(l => abs((l.zg ?? l.z) - P.z) < 2.6 && O.some(o => abs(l.x - o.ox) < 24 && abs(l.y - o.oy) < 24 && knip(l, o).length > 2))) { this._duwweg(); return null; }
    if (!du || !du.B !== !t || du.A.deuk !== P.deuk || t && du.B.deuk !== t.deuk) { this._duwweg(); const q = { speler: 1, duwt: 1, m: P.mass, I: 1e12, cg: 0 }, A = new Lijf({ ...q, k: 'trekker', r0: -DIM.back, r1: DIM.front - kort(P.deuk), R1: DIM.front, hb: DIM.w, H: 3.9, hc: 1, bt: 1, onder: .32, zone: ZONE.trekker, deuk: P.deuk ||= [] }), B = t ? new Lijf({ ...q, ...hoog(t.k), k: 'oplegger', speler: 2, r0: -DIM.tBack, r1: DIM.tFront, hb: 1.28, H: 4, hc: 1.6, bt: .97, onder: .45, zone: ZONE.bak, deuk: t.deuk ||= [] }) : null; du = this.du = { A, B, L: B ? [A, B] : [A] }; }
    const c = cos(P.a), s = sin(P.a), v = P.v, w = P.r; du.A.zet(P.x, P.y, P.a, v, w); if (du.B) { const ux = c * v - s * w * KP, uy = s * v + c * w * KP, ca = cos(t.a), sa = sin(t.a); du.B.zet(t.x, t.y, t.a, ux * ca + uy * sa, t.r || 0, -ux * sa + uy * ca); }
    for (const l of du.L) { l.z = l.zg = P.z; l.b0 = [l.vx, l.vy, l.w]; l.x -= l.vx * dt; l.y -= l.vy * dt; l.a = wrap(l.a - l.w * dt); } du.f = 1; du.v0 = v; return du;
  }
  /** de banden houden de truck op zijn spoor: hij verliest alleen vaart */
  _houd(du, h) { let dv = 0; for (const l of du.L) dv += (l.vx - l.b0[0] * du.f) * cos(l.a) + (l.vy - l.b0[1] * du.f) * sin(l.a); if (abs(du.v0) > .05) du.f = clamp(du.f + dv / du.v0, 0, 1); for (const l of du.L) { l.vx = l.b0[0] * du.f; l.vy = l.b0[1] * du.f; l.w = l.b0[2] * du.f; l.x += l.vx * h; l.y += l.vy * h; l.a = wrap(l.a + l.w * h); } }
  _duwklaar(du) { if (du.f > .9995) return; const P = this.P, t = P.tr, c = cos(P.a), s = sin(P.a), d = (du.A.ox - P.x) * c + (du.A.oy - P.y) * s; for (const o of [P, t]) if (o) { o.x += c * d; o.y += s * d; } if (t?.ax !== undefined) { t.ax += c * d; t.ay += s * d; } P.v = du.v0 * du.f; if (du.f < .97) P.cc = 0; }
  _duwweg() { const du = this.du; if (!du) return; this.du = null; for (const [k, q] of this.K) if (du.L.includes(q.A) || du.L.includes(q.B)) { this.K.delete(k); this._klaar(q); } }
  /** alles wat niet meegeeft in de buurt van de lichamen; een geparkeerde wagen die geraakt gaat worden, doet voortaan mee */
  _vast(act, dt) {
    const P = this.P, B = P.boxes ? P.boxes(P.x, P.y) : [], uit = [], S = new Set(); for (const b of B) { if (b.om) continue; const M = b.ws || (b.w ? [b.w] : null); if (M) { for (const w of M) { if (S.has(w.k)) continue; S.add(w.k); for (const l of act) { const dx = l.x - w.x, dy = l.y - w.y, z = l.zg ?? l.z; if (abs(dx * w.nx + dy * w.ny) > l.lang + 12 || abs(dx * w.tx + dy * w.ty) > w.hl + l.lang || z > w.top - .4 || z + l.H < w.y0) continue; let q = this.vv.get(w.k); if (!q) this.vv.set(w.k, q = new Vast({ id: nr++, w, x: w.x, y: w.y, a: w.a, b: { k: 'gebouw' }, H: w.dun ? w.top - w.y0 : max(1, w.top - w.y0), zone: PAND[w.soort] || STEEN })); q.w = w; uit.push(q); break; } } continue; }
      const R = max(b.hl, b.hw) + 8; for (const l of act) { if (hypot(b.x - l.x, b.y - l.y) > l.lang + R) continue; if (b.park) { if (abs(b.z - (l.zg ?? l.z)) > 2.6 || knip(vak([l.ox + l.vx * dt, l.oy + l.vy * dt, l.a + l.w * dt, l.r0, l.r1, l.hb], .06), vak([b.x, b.y, b.a, -b.hl, b.hl, b.hw])).length < 3) continue; const v = this.neemPark(b); act.push(v.wr); this._grond(v.wr); this.ev.push({ t: 'erbij', v, l }); break; }
      const k = b.k + Math.round(b.x * 20) + '_' + Math.round(b.y * 20); let q = this.vv.get(k); if (!q) { q = new Vast({ id: nr++, x: b.x, y: b.y, a: b.a, r0: -b.hl, r1: b.hl, hb: b.hw, b, H: b.h || 9, zone: HARD }); if (b.F) q.breek = b.F; if (b.p) q.rond = 1; this.vv.set(k, q); } q.b = b; uit.push(q); break; } } return uit;
  }

  _sub(act, vast, h, du) {
    for (const l of act) this._banden(l, h); const L = du ? [...this.L, ...du.L] : this.L; for (let i = 0; i < L.length; i++) { const A = L[i]; for (let j = i + 1; j < L.length; j++) { const B = L[j]; if (A.stil && B.stil) continue; if (abs(A.x - B.x) > 18 || abs(A.y - B.y) > 18 || abs((A.zg ?? A.z) - (B.zg ?? B.z)) > 3) continue; if (A.duwt && B.duwt || this.S.some(s => s.A === A && s.B === B || s.A === B && s.B === A)) continue; this._paar(A, B, h); for (const l of [A, B]) if (!l.rust && !l.duwt && !act.includes(l)) { act.push(l); this._grond(l); } } }
    for (const l of act) { this._muren(l, vast, h); for (const o of vast) if (!o.w && !o.b.om && abs(o.x - l.x) < l.lang + o.r1 + 3 && abs(o.y - l.y) < l.lang + max(o.r1, o.hb) + 3) { if (o.rond) o.a = l.a; this._paar(l, o, h); } this._hek(l, h); }
    for (let k = 0; k < 10; k++) for (const s of this.S) this._pen(s, h, k); for (const l of act) { l.a = wrap(l.a + l.w * h); l.x += l.vx * h; l.y += l.vy * h; this._rol(l, h); } for (const s of this.S) this._draai(s, h); if (du) this._houd(du, h);
  }
  // ---------- banden en glijden ----------
  _banden(l, h) {
    const om = l.om, c0 = cos(l.a), s0 = sin(l.a), Nt = (l.N || l.m * g) + (l.druk && !om ? l.druk * g : 0); let Fs = 0, sl = 0; for (const [f, q, st, vr] of l.assen) {
      const rf = f - l.cg, rx = c0 * rf, ry = s0 * rf, ux = l.vx - l.w * ry, uy = l.vy + l.w * rx, ah = st ? l.a + l.st : l.a, c = st ? cos(ah) : c0, s = st ? sin(ah) : s0, vl = ux * c + uy * s, vs = -ux * s + uy * c, N = q * Nt * h, v = hypot(vl, vs); if (v < 1e-4) continue; let jl, js, mu = l.mu;
      if (om) { mu = l.zacht ? .62 : .46; const k = -mu * N / v; jl = vl * k; js = vs * k; } else { const br = vr === 0 ? 0 : l.rem, al = atan(vs / (abs(vl) + .45)); jl = -sign(vl) * N * min(mu, br * mu * .92 + l.rol); js = -sign(al) * N * min(l.zacht && abs(vs) > 2 ? 1.0 : mu, abs(al) * 7.5); const lim = mu * N * (l.zacht && abs(vs) > 2 ? 2 : 1), t = hypot(jl, js); if (t > lim) { jl *= lim / t; js *= lim / t; } }
      const me = 1 / (1 / l.m + rf * rf / l.I), kl = l.m * q * abs(vl), ks = me * abs(vs) * .8; jl = clamp(jl, -kl, kl); js = clamp(js, -ks, ks); const Jx = jl * c - js * s, Jy = jl * s + js * c; l.vx += Jx / l.m; l.vy += Jy / l.m; l.w += (rx * Jy - ry * Jx) / l.I; Fs += js / h; if (abs(vs) > 1.2 || l.rem > .9 && abs(vl) > 1.5) sl = max(sl, min(1, (abs(vs) * .4 + (l.rem > .9 ? .5 : 0)) * (v > 1 ? 1 : 0)));
    }
    // lange lichamen die liggen, schuren over hun hele lengte: draait ook af
    if (om) l.w *= 1 - min(1, 1.1 * h); l.Fs = Fs; l.slip = sl;
  }
  /** kantelen: de dwarsdoorsnede als doos die op zijn wielen, flank of dak rust */
  _rol(l, h) {
    const c = cos(l.th), s = sin(l.th), zm = (l.zl + l.zr) / 2, sl = (l.zl - l.zr) / (2 * l.bt); let N = 0, tq = 0; for (const [px, py, hard] of l.punt) { const X = px * c - (py - l.hc) * s, Y = px * s + (py - l.hc) * c, sag = hard ? .012 : .045, k = l.m * g / (2 * sag), gap = l.zc + Y - (zm + sl * X) - (hard ? 0 : sag); if (gap >= 0) continue; const vy = l.vz + l.p * X, F = clamp(-k * gap - (hard ? 1.1 : 1.3) * sqrt(k * l.m) * .7 * vy, 0, l.m * g * 9); N += F; tq += X * F; }
    const zh = max(.1, l.zc - zm); tq += zh * (l.Fs || 0) * (abs(l.th) > 1.2 ? .5 : 1); l.p += tq / l.Ir * h; l.vz += (N / l.m - g) * h; if (l.om) l.p *= 1 - min(1, 1.6 * h); else l.p *= 1 - min(1, .25 * h); l.p = clamp(l.p, -7, 7); l.th += l.p * h; l.zc += l.vz * h; l.N = N;
    l.vpit += (-l.pit * 70 - l.vpit * 8) * h; l.pit = clamp(l.pit + l.vpit * h, -.16, .16);
  }
  // ---------- koppeling ----------
  _pen(s, h, k) {
    const { A, B, fa, fb } = s, ca = cos(A.a), sa = sin(A.a), cb = cos(B.a), sb = sin(B.a), ra = fa - A.cg, rb = fb - B.cg, ax = ca * ra, ay = sa * ra, bx = cb * rb, by = sb * rb; const ex = B.x + bx - A.x - ax, ey = B.y + by - A.y - ay, dx = (B.vx - B.w * by) - (A.vx - A.w * ay) + ex * .2 / h * .5, dy = (B.vy + B.w * bx) - (A.vy + A.w * ax) + ey * .2 / h * .5;
    const im = 1 / A.m + 1 / B.m, k11 = im + ay * ay / A.I + by * by / B.I, k12 = -ax * ay / A.I - bx * by / B.I, k22 = im + ax * ax / A.I + bx * bx / B.I, D = k11 * k22 - k12 * k12, Jx = -(k22 * dx - k12 * dy) / D, Jy = -(k11 * dy - k12 * dx) / D; B.vx += Jx / B.m; B.vy += Jy / B.m; B.w += (bx * Jy - by * Jx) / B.I; A.vx -= Jx / A.m; A.vy -= Jy / A.m; A.w -= (ax * Jy - ay * Jx) / A.I;
    // verder dan dit kan hij niet scharen: de hoek van de oplegger zit tegen de cabine
    const q = wrap(A.a - B.a); if (abs(q) > s.max) { const wr = (A.w - B.w) * sign(q), kant = sign(q); if (wr > 0) { const J = wr / (1 / A.I + 1 / B.I); A.w -= kant * J / A.I; B.w += kant * J / B.I; if (!s.klem && wr > .25) { s.klem = 1; this._klap(min(1, wr * .35), A.x, A.y, 'schaar'); if (A.speler) this.ev.push({ t: 'schaar', w: wr }); this._deuk(A, { f: A.r0 + 1.5, l: -kant * A.hb }, [0, kant], min(.28, wr * .16), .9, 1.0, 3.2); } } if (k === 9) { const o = (abs(q) - s.max) * .15; A.a -= kant * o * .7; B.a += kant * o * .3; } } else if (abs(q) < s.max - .15) s.klem = 0;
  }
  /** de koppelschotel geeft kantelen door zolang trekker en oplegger in elkaars verlengde staan */
  _draai(s, h) { const { A, B } = s, c = cos(wrap(A.a - B.a)), kk = max(0, c) ** 2; if (kk < .02) return; const d = B.th - A.th * c, T = clamp(d * s.T + (B.p - A.p) * s.T * .10, -s.T * .42, s.T * .42) * kk * h; A.p += T / A.Ir * c; B.p -= T / B.Ir; }

  // ---------- raakvlakken ----------
  _paar(A, B, h) {
    const key = A.id * 65536 + B.id; let K = this.K.get(key); const V = knip(A, B); if (V.length < 3) { if (K) { if ((K.weg = (K.weg || 0) + h) > .12) { this.K.delete(key); this._klaar(K); } } return; }
    let px = 0, py = 0; for (const p of V) { px += p[0]; py += p[1]; } px /= V.length; py /= V.length; const [ax, ay] = A.bij(px, py), [bx, by] = B.bij(px, py), rx = ax - bx, ry = ay - by;
    if (!K) { // langs welke kant kwamen ze binnen?
      let best = null; for (const [q, L] of [[0, A], [1, A], [0, B], [1, B]]) { const c = cos(L.a), s = sin(L.a); let nx = q ? -s : c, ny = q ? c : s; const m = (L.r0 + L.r1) / 2; void m; const mid = o => { const k = (o.r0 + o.r1) / 2 ; return [o.ox + cos(o.a) * k, o.oy + sin(o.a) * k]; }, [mx, my] = mid(A), [kx, ky] = mid(B); let sg = 1; if ((kx - mx) * nx + (ky - my) * ny < 0) { nx = -nx; ny = -ny; sg = -1; } const R = o => { const co = cos(o.a) * nx + sin(o.a) * ny, si = -sin(o.a) * nx + cos(o.a) * ny; return abs(co) * (o.r1 - o.r0) / 2 + abs(si) * o.hb; }, ov = R(A) + R(B) - abs((kx - mx) * nx + (ky - my) * ny), cl = rx * nx + ry * ny, sc = ov / max(cl, .8); if (!best || sc < best.sc) best = { sc, L, q, sg, cl }; }
      this.K.set(key, K = { A, B, L: best.L, q: best.q, sg: best.sg, v0: max(0, best.cl), d: 0, da: 0, db: 0, t: 0, W: 0, J: 0 }); }
    K.weg = 0; K.t += h; const c = cos(K.L.a), s = sin(K.L.a), nx = (K.q ? -s : c) * K.sg, ny = (K.q ? c : s) * K.sg, tx = -ny, ty = nx; // n wijst van A naar B
    let n0 = 1e9, n1 = -1e9, t0 = 1e9, t1 = -1e9; for (const [x, y] of V) { const n = (x - px) * nx + (y - py) * ny, t = (x - px) * tx + (y - py) * ty; n0 = min(n0, n); n1 = max(n1, n); t0 = min(t0, t); t1 = max(t1, t); } const d = n1 - n0, br = t1 - t0, vn = rx * nx + ry * ny, vt = rx * tx + ry * ty; if (vn > K.v0) K.v0 = vn;
    const za = this._zone(A, nx, ny), zb = this._zone(B, -nx, -ny), smal = o => clamp(br / max(.5, za && o.vast ? br : (abs(cos(o.a) * nx + sin(o.a) * ny) > .7 ? o.hb * 2 : (o.r1 - o.r0) * .5)), .28, 1) ** .7, ka = smal(A), kb = smal(B); let [F, da, db] = kreuk(za, zb, max(d, K.d), ka, kb); const im = A.im(px, py, nx, ny) + B.im(px, py, nx, ny);
    if (B.breek && F > B.breek) { F = B.breek; const q = this._breekt(A, B, px, py, nx, ny, vn, h, F); if (q) { this._ink(K, A, B, px, py, nx, ny, br, da, 0, t0, t1); this.K.delete(key); return; } }
    if (vn > 0) { if (d >= K.d - .002) { let J = vn / im; const Fh = F * h; if (Fh < J) J = Fh; else J = (vn + .07 * K.v0) / im; const it = A.im(px, py, tx, ty) + B.im(px, py, tx, ty), Jt = -clamp(vt / it, -.42 * J, .42 * J); A.duw(-nx * J + tx * Jt, -ny * J + ty * Jt, px, py); B.duw(nx * J - tx * Jt, ny * J - ty * Jt, px, py); K.J += J; const E = J * vn; K.W += E; A.E += E * da / max(.01, da + db); if (!B.vast) B.E += E * db / max(.01, da + db); this._stoot(A, -nx * J, -ny * J, B, px, py); this._stoot(B, nx * J, ny * J, A, px, py); this.kl = max(this.kl, min(1, J / h / 1.4e6)); if (d > K.d) { K.d = d; K.da = da; K.db = db; this._ink(K, A, B, px, py, nx, ny, br, da, db, t0, t1); } } }
    // blijven ze in elkaar zitten zonder te kreuken, dan rustig uit elkaar schuiven
    const te = d - K.d; if (te > .004 || K.d === 0) { const wm = 1 / A.m + (B.vast ? 0 : 1 / B.m), o = max(0, te) * .12; A.x -= nx * o / A.m / wm; A.y -= ny * o / A.m / wm; if (!B.vast) { B.x += nx * o / B.m / wm; B.y += ny * o / B.m / wm; } }
    if (!K.gemeld && K.v0 > .8) { K.gemeld = 1; this.ev.push({ t: 'raak', A, B, v: K.v0, x: px, y: py, z: (A.zg ?? A.z) + .8 }); this._klap(clamp(K.v0 / 16, .05, 1), px, py, B.vast ? 'vast' : 'wagen'); }
  }
  // ---------- muren van panden ----------
  /** Een muur geeft mee: eerst scheurt hij, dan breekt er een gat in waar de wagen in schuift. Per pand telt de muur waar hij het eerst doorheen ging; de andere breken mee. */
  _muren(l, vast, h) {
    let H = null, G = null; for (const o of vast) { const w = o.w; if (!w) continue; H ||= l.hoeken(); const key = l.id * 65536 + o.id, K = this.K.get(key), V = voorbij(H, w); if (V && w.dun) { if ((w.x - l.x) * w.nx + (w.y - l.y) * w.ny <= 0) this._tuin(l, o, V); continue; } if (!V) { if (K && (K.weg = (K.weg || 0) + h) > .12) { this.K.delete(key); this._klaar(K); } continue; } const r = { o, V, K, mid: (w.x - l.x) * w.nx + (w.y - l.y) * w.ny, n1: max(...V.map(p => p[1])) }; G ||= new Map(); if (G.has(w.pand)) G.get(w.pand).push(r); else G.set(w.pand, [r]); }
    if (G) for (const R of G.values()) { let m = R.find(r => r.K); if (!m) for (const r of R) { const w = r.o.w, b = breed(r.V); if (r.mid > 0 && !(b && this.bijgat(w, ...b))) continue; r.s = r.n1 / max(-(l.vx * w.nx + l.vy * w.ny), .3); if (!m || r.s < m.s) m = r; } if (!m) continue; const K = this._gevel(l, m, h); for (const r of R) if (r !== m) this._sleur(l, r, K, h); }
  }
  /** de muur waar de wagen tegenaan reed */
  _gevel(l, { o, V, n1 }, h) {
    const w = o.w, key = l.id * 65536 + o.id, ix = -w.nx, iy = -w.ny; let tm = 0, nm = 0, t0 = 1e9, t1 = -1e9; for (const [t, n] of V) { tm += t / V.length; nm += n / V.length; t0 = min(t0, t); t1 = max(t1, t); } const px = w.x + w.tx * tm + ix * nm, py = w.y + w.ty * tm + iy * nm, [vx, vy] = l.bij(px, py), vn = vx * ix + vy * iy, vt = vx * w.tx + vy * w.ty; let K = this.K.get(key);
    if (!K) { const b = breed(V), g = b && this.bijgat(w, ...b); this.K.set(key, K = { A: l, B: o, L: w, q: 1, sg: 1, v0: max(0, vn), vrij: g ? g.d : n1 > .5 + max(0, vn) * .03 ? n1 : 0, d: 0, da: 0, db: 0, t: 0, W: 0, J: 0 }); }
    K.weg = 0; K.t += h; if (vn > K.v0) K.v0 = vn; const br = t1 - t0, d = n1 - K.vrij, voor = cos(l.a) * ix + sin(l.a) * iy; if (d <= 0) return K; const ka = clamp(br / (abs(voor) > .7 ? l.hb * 2 : l.lang * .5), .28, 1) ** .7, kb = clamp(br / 2.5, .05, 1.1) ** .8, [F, da, db] = kreuk(this._zone(l, ix, iy), o.zone, max(d, K.d), ka, kb), im = l.im(px, py, ix, iy);
    if (vn > 0 && d >= K.d - .002) { const J = min(F * h, vn / im), mu = .42 + min(1, K.db), Jt = -clamp(vt / l.im(px, py, w.tx, w.ty), -mu * J, mu * J); l.duw(-ix * J + w.tx * Jt, -iy * J + w.ty * Jt, px, py); const E = J * vn; K.J += J; K.W += E; l.E += E * da / max(.01, da + db); this._stoot(l, -ix * J, -iy * J, o, px, py); this.kl = max(this.kl, min(1, J / h / 1.4e6)); }
    if (d > K.d) { K.d = d; K.da = da; K.db = db; this._ink(K, l, o, px, py, ix, iy, br, da, 0, tm - t1, tm - t0); const b = breed(V); if (b && db > .015) K.g = this._gat(w, b[0], b[1], K.vrij + db, (l.zg ?? l.z) + neus(l, K.vrij + db, voor > .6) - w.y0, vn, l); }
    if (!K.gemeld && K.v0 > .8) { K.gemeld = 1; this.ev.push({ t: 'raak', A: l, B: o, v: K.v0, x: px, y: py, z: (l.zg ?? l.z) + .8 }); this._klap(clamp(K.v0 / 16, .05, 1), px, py, 'muur'); } return K;
  }
  /** een muur van hetzelfde pand die meegaat: hij remt en breekt, maar duwt de wagen niet opzij */
  _sleur(l, { o, V, n1 }, K, h) {
    if (K.db < .15) return; const w = o.w, b = breed(V); if (!b) return; const px = w.x + w.tx * (b[0] + b[1]) / 2, py = w.y + w.ty * (b[0] + b[1]) / 2, [vx, vy] = l.bij(px, py), v = hypot(vx, vy), vt = vx * w.tx + vy * w.ty; if (v < .3) return; if (abs(vt) > v * .5) b[vt > 0 ? 1 : 0] -= sign(vt) * K.da; const br = b[1] - b[0]; if (br < .1) return; const J = min(o.zone[0] * (abs(vt) > v * .7 ? .2 : .5 * clamp(br / 2.5, .05, 1) ** .8) * h, v / l.im(px, py, vx / v, vy / v)); l.duw(-vx / v * J, -vy / v * J, px, py); l.E += J * v * .3; this._gat(w, b[0], b[1], min(n1, 5), (l.zg ?? l.z) + neus(l, K.vrij + K.db, true) - w.y0, v, l);
  }
  /** Een gemetselde tuinmuur houdt een zachte duw tegen en valt anders om. De klap komt van het gewicht van de stenen die de wagen in beweging moet brengen. */
  _tuin(l, o, V) {
    const w = o.w, b = breed(V); if (!b || b[1] - b[0] < .05) return; const key = l.id * 65536 + o.id; let K = this.K.get(key); if (!K) this.K.set(key, K = { A: l, B: o, L: w, q: 1, sg: 1, v0: 0, d: 0, da: 0, db: 0 }); K.weg = 0;
    const k = w.hoofd ? 1 : -1, g = this.gaten.find(g => g.k === (w.hoofd ? w : w.om).k && b[0] < (k > 0 ? g.t1 : -g.t0) + .1 && b[1] > (k > 0 ? g.t0 : -g.t1) - .1), q = g && (k > 0 ? [g.t0, g.t1] : [-g.t1, -g.t0]), li = q ? max(0, q[0] - b[0]) : b[1] - b[0], re = q ? max(0, b[1] - q[1]) : 0, br = li + re; if (br < .04) return;
    // een nieuw stuk wordt omgeduwd, naast een gat rijdt hij de kop van de muur mee
    const t = q ? (li > re ? b[0] : b[1]) : (b[0] + b[1]) / 2, px = w.x + w.tx * t, py = w.y + w.ty * t, [vx, vy] = l.bij(px, py), v = hypot(vx, vy), vn = -(vx * w.nx + vy * w.ny), s = q ? v : vn, ux = q && v ? vx / v : -w.nx, uy = q && v ? vy / v : -w.ny, hg = min(w.top - w.y0, 1.4), im = l.im(px, py, ux, uy); if (s > K.v0) K.v0 = s; const staat = .5 * max(0, s) ** 2 / im < 4e3 * hg * (q ? br : max(1, br));
    if (!K.gemeld && K.v0 > .8) { K.gemeld = 1; this.ev.push({ t: 'raak', A: l, B: o, v: K.v0, x: px, y: py, z: (l.zg ?? l.z) + .6 }); this._klap(clamp(K.v0 / 18, .05, .9), px, py, 'muur'); }
    if (staat) { if (vn > 0) { const J = 1.05 * vn / l.im(px, py, w.nx, w.ny), Jt = -clamp((vx * w.tx + vy * w.ty) / l.im(px, py, w.tx, w.ty), -.35 * J, .35 * J); l.duw(w.nx * J + w.tx * Jt, w.ny * J + w.ty * Jt, px, py); } const d = min(.004, max(...V.map(p => p[1])) * .05); l.x += w.nx * d; l.y += w.ny * d; return; }
    const J = min(hg * (br + .12) * 400 * s, .75 * s / im), W = J * s, da = min(.24, W * .11 / this._zone(l, -w.nx, -w.ny)[0]), tm = (b[0] + b[1]) / 2; l.duw(-ux * J, -uy * J, px, py); l.E += W * .3; this._stoot(l, -ux * J, -uy * J, o, px, py); this.kl = max(this.kl, min(.8, J / l.m / 2.5));
    if (da > .015 && da > K.d) { K.d = da; this._ink(K, l, o, w.x + w.tx * tm, w.y + w.ty * tm, -w.nx, -w.ny, b[1] - b[0], da, 0, 0, 0); } const G = this._gat(w, b[0], b[1], 99, 9, s, l); G.kant ??= k; G.va = max(G.va || 0, s);
  }
  /** het gat in deze muur waar het stuk t0-t1 in past */
  bijgat(w, t0, t1) { if (w.dun && !w.hoofd) { [t0, t1] = [-t1, -t0]; w = w.om; } return this.gaten.find(g => g.k === w.k && g.d > .12 && t0 > g.t0 - .25 && t1 < g.t1 + .25); }
  /** gat maken of groter maken. t0-t1: langs de muur, d: diepte, h: hoogte boven de grond van het pand */
  _gat(w, t0, t1, d, h, v, l) {
    if (w.dun && !w.hoofd) { [t0, t1] = [-t1, -t0]; w = w.om; } t0 = max(-w.hl, t0 - .12); t1 = min(w.hl, t1 + .12); h = clamp(h + .2, .5, w.top - w.y0); let g = this.gaten.find(g => g.k === w.k && t0 < g.t1 + .1 && t1 > g.t0 - .1); if (!g) { if (this.gaten.length > 15) this.gaten.shift(); this.gaten.push(g = { id: nr++, k: w.k, t0, t1, d: 0, h: 0, zaad: this.r() * 61 % 61, v: 0, los: 0, tv: -9 }); }
    const m0 = (g.t1 - g.t0) * g.h, d0 = g.d; g.w = w; g.t0 = min(g.t0, t0); g.t1 = max(g.t1, t1); g.h = max(g.h, h); g.d = max(g.d, d); g.los += max(0, g.d - d0) + max(0, (g.t1 - g.t0) * g.h - m0) * (w.dun ? .5 : .1);
    if (g.los > .16 || !g.v || d0 < .12 && g.d >= .12) { g.los = 0; g.v++; if (g.d >= .12) this.ev.push({ t: 'gat', g, v, A: l, x: w.x + w.tx * (t0 + t1) / 2, y: w.y + w.ty * (t0 + t1) / 2 }); } return g;
  }
  /** Rijdt de truck langzaam tegen een pand? Door een gat mag hij heen en weer, tot waar het open is. O: vakken [x, y, a, achter, voor, breedte] van nu, O0: die van net ervoor. Geeft 0 = vrij, 1 = raak, 2 = raak bij een pand dat al open ligt */
  wand(b, O, O0) {
    const M = b.ws || [b.w], z = this.P.z, fout = O => { let m = 0; for (const w of M) if (z < w.top - .4 && z > w.y0 - 4) for (const o of O) { const V = voorbij(vak(o).hoeken(), w); if (!V) continue; const s = breed(V), n1 = max(...V.map(p => p[1])), g = s && this.bijgat(w, ...s), mid = (o[3] + o[4]) / 2, in_ = (w.x - o[0] - cos(o[2]) * mid) * w.nx + (w.y - o[1] - sin(o[2]) * mid) * w.ny > 0; if (g) m = max(m, n1 - g.d - .15); else if (!in_) m = max(m, min(n1, s ? s[1] - s[0] : n1)); } return m; }, f = fout(O); return f > .01 && f > fout(O0) + 1e-4 ? (this.gaten.some(g => M.some(w => w.pand === g.w.pand)) ? 2 : 1) : 0;
  }
  /** kreukzone aan de kant waar de duw vandaan komt; n wijst naar buiten */
  _zone(L, nx, ny) { const Z = L.zone; if (!Z) return HARD.v; const f = cos(L.a) * nx + sin(L.a) * ny; return f > .6 ? Z.v : f < -.6 ? Z.a : Z.z; }
  /** een duw op een lijf laat het ook knikken en overhellen */
  _stoot(L, Jx, Jy, M, px, py) {
    if (L.vast) return; const J = hypot(Jx, Jy);
    // tweewielers vallen om en glijden schuin weg, uit de baan van de wagen
    if (L.m < 500 && !L.val && J > L.m * .3) { L.val = 1; const ux = Jx / J, uy = Jy / J, q = (L.x - M.x) * -uy + (L.y - M.y) * ux, k = M.vast ? (L.id & 1 ? 1 : -1) : abs(q) > .08 ? sign(q) : L.id & 1 ? 1 : -1, v = 2.4 + min(3.4, hypot(M.vx || 0, M.vy || 0) * .11); L.vx -= uy * k * v; L.vy += ux * k * v; L.p = -k * sign(ux * cos(L.a) + uy * sin(L.a) || 1) * 4.6; L.w += k * (1.2 + v * .35); } const c = cos(L.a), s = sin(L.a), jf = Jx * c + Jy * s, jl = -Jx * s + Jy * c, top = min(L.H, M.H ?? 9), hq = max(L.onder, M.onder || 0) * .5 + min(top, 1.6) * .5; L.p -= clamp((hq - L.hc) * (L.m > 5000 ? .35 : .17), -.5, .5) * jl / L.Ir; L.vpit += clamp(jf / L.m * (L.speler || L.m > 6000 ? .030 : .055), -.4, .4); L.dv += hypot(Jx, Jy) / L.m; if (L.speler && this.eigen) this.eigen.dv += hypot(Jx, Jy) / (this.eigen.A.m + (this.eigen.B?.m || 0)); void px; void py; }
  /** deuk vastleggen op beide lichamen */
  _ink(K, A, B, px, py, nx, ny, br, da, db, t0, t1) {
    const mt = (t0 + t1) / 2, qx = px - ny * mt, qy = py + nx * mt, top = L => L.Ha && (qx - L.ox) * cos(L.a) + (qy - L.oy) * sin(L.a) < L.r0 + 1 ? L.Ha : L.Hz || L.H, y0 = max(A.onder, B.onder), y1 = max(y0 + .3, min(top(A), top(B))); for (const [L, d, sg, wie] of [[A, da, 1, 'ia'], [B, db, -1, 'ib']]) { if (L.vast || d < .015) continue; const c = cos(L.a), s = sin(L.a), diep = min(d, this._zone(L, nx * sg, ny * sg)[2] + .22), f = (qx - L.ox) * c + (qy - L.oy) * s, l = -(qx - L.ox) * s + (qy - L.oy) * c, nf = (nx * c + ny * s) * sg, nl = (-nx * s + ny * c) * sg; const D = K[wie] = this._deuk(L, { f, l }, [-nf, -nl], diep, br / 2, y0, y1, K[wie]); if (D) D.met = (sg > 0 ? B : A).vast ? 1 : 0; }
  }
  /** p: plek in eigen assen, r: richting naar binnen, c: diepte, hw: halve breedte, y0-y1: hoogte */
  _deuk(L, p, r, c, hw, y0, y1, oud = null) {
    // naar het oorspronkelijke oppervlak schuiven, tegen de duwrichting in
    let f = p.f, l = p.l; const uf = -r[0], ul = -r[1]; let t = 1e9; if (abs(uf) > .05) t = min(t, ((uf > 0 ? L.R1 : L.R0) - f) / uf); if (r[0] < -.8) c += L.R1 - L.r1; else if (r[0] > .8) c += L.r0 - L.R0; // al korter door een eerdere klap
    if (abs(ul) > .05) t = min(t, ((ul > 0 ? L.hb : -L.hb) - l) / ul); if (t < 1e8) { f += uf * t; l += ul * t; } let q = oud && L.deuk.includes(oud) ? oud : null; if (!q) for (const e of L.deuk) if (e.rf * r[0] + e.rl * r[1] > .75 && abs(e.f - f) < .7 && abs(e.l - l) < .7 && abs(e.y0 - y0) < .5) { q = e; break; }
    if (!q) { if (L.deuk.length >= 6) { q = L.deuk.reduce((a, b) => a.c < b.c ? a : b); if (q.c > c) return q; q.c = 0; } else L.deuk.push(q = { c: 0, hw: 0, n: L.deuk.length + 1, zaad: (this.r() * 97) % 97 }); Object.assign(q, { f, l, rf: r[0], rl: r[1], y0, y1, hw }); }
    if (c > q.c) { q.c = c; q.f += (f - q.f) * .25; q.l += (l - q.l) * .25; q.rf = r[0]; q.rl = r[1]; } q.hw = max(q.hw, min(hw, 3)); q.y0 = min(q.y0, y0); q.y1 = max(q.y1, y1); L.deukT = this.t; return q;
  }
  /** boom, lantaarnpaal of bord: breekt af als de kracht te groot wordt */
  _breekt(A, B, px, py, nx, ny, vn, h, F) { B.W = (B.W || 0) + F * max(0, vn) * h; const im = A.im(px, py, nx, ny), J = min(F * h, max(0, vn) / im); A.duw(-nx * J, -ny * J, px, py); this._stoot(A, -nx * J, -ny * J, B, px, py); A.E += F * max(0, vn) * h * .5; this.kl = max(this.kl, min(1, F / 1.4e6)); if (B.W < (B.b.E || F * .12)) return false; B.b.om = 1; const o = { b: B.b, k: B.b.k, x: B.x, y: B.y, a: atan2(ny, nx), v: max(1.5, vn), t: 0 }; this.ev.push({ ...o, t: 'omver', A }); this._klap(clamp(F / 9e5, .15, .9), px, py, B.b.k); return true; }
  _klap(k, x, y, wat) { if (this.t - this.klapT < .05 && k < (this.klapK || 0)) return; this.klapT = this.t; this.klapK = k; this.ev.push({ t: 'klap', k, x, y, wat }); }
  _klaar(K) { // na een brede botsing is de wagen echt korter
    for (const [L, d, sg] of [[K.A, K.da, 1], [K.B, K.db, -1]]) { if (L.vast || d < .08) continue; const c = cos(K.L.a), s = sin(K.L.a), nx = (K.q ? -s : c) * K.sg * sg, ny = (K.q ? c : s) * K.sg * sg, f = cos(L.a) * nx + sin(L.a) * ny; if (f > .8 && L.r1 - d * .8 > L.cg) L.r1 -= d * .8; else if (f < -.8 && L.r0 + d * .8 < L.cg) L.r0 += d * .8; }
  }
  // ---------- vangrails en muren ----------
  _rails(l) { const P = this.P, H = l.hek ||= []; H.length = 0; if (!P.hek) return; const z = l.zg ?? l.z, S = new Set(), c = cos(l.a), s = sin(l.a), n = ceil(l.lang / 7); for (let i = 0; i <= n; i++) { const f = l.r0 + l.lang * i / n; for (const [x0, y0, x1, y1, rz, b] of P.hek(l.ox + c * f, l.oy + s * f)) { if (rz - z < -1.2 || rz - z > 2.4) continue; const dx = x1 - x0, dy = y1 - y0, L = hypot(dx, dy); if (L < .1) continue; const key = sleutel(x0, y0, x1); if (S.has(key) || this.gat.has(key + l.id)) continue; S.add(key); H.push({ x0, y0, x1, y1, rz, b, key, L, tx: dx / L, ty: dy / L }); } } }
  _hek(l, h) {
    const P = this.P; if (!l.hek?.length || l.om && l.snel < 1) return; const c = cos(l.a), s = sin(l.a), ox = l.ox, oy = l.oy, m = (l.r0 + l.r1) / 2, mx = ox + c * m, my = oy + s * m, z = l.zg ?? l.z, n = max(1, ceil(l.lang / 3.2)); void P;
    for (const kant of [1, -1]) for (let i = 0; i <= n; i++) {
      const f = l.r0 + l.lang * i / n, x = ox + c * f - s * kant * l.hb, y = oy + s * f + c * kant * l.hb; let hit = null; for (const { x0, y0, x1, y1, rz, b, key, L, tx, ty } of l.hek) { if (this.gat.size && this.gat.has(key + l.id)) continue; const k = (x - x0) * ty - (y - y0) * tx, q = (mx - x0) * ty - (my - y0) * tx, sd = q > 0 ? 1 : -1, ov = .06 - k * sd; if (ov <= 0 || ov > 3 || abs(q) > l.lang) continue; const t = (x - x0) * tx + (y - y0) * ty; if (t < -.1 || t > L + .1) continue; if (!hit || ov > hit.ov) hit = { nx: ty * sd, ny: -tx * sd, tx, ty, ov, b, key, t, x0, y0, x1, y1, rz, L }; }
      if (!hit) continue; const { nx, ny, tx, ty, ov, b } = hit, [ux, uy] = l.bij(x, y), vn = -(ux * nx + uy * ny), vt = ux * tx + uy * ty, kk = hit.key + l.id + '_' + kant + i; const Q = this.K.get(kk) || { d: 0, v0: 0, A: l, B: { vast: true } }; Q.weg = 0; this.K.set(kk, Q); Q.v0 = max(Q.v0, vn); const im = l.im(x, y, nx, ny), it = l.im(x, y, tx, ty);
      const staal = b === 1, Z = this._zone(l, -nx, -ny), Fr = staal ? 22e3 + 100e3 * min(ov, 1.7) : 1e12, Fz = Z[0] * .5 + Z[1] * .45 * max(0, ov); const F = min(Fr, staal ? 1e12 : ov > Z[2] ? 1e12 : Fz); if (vn > 0) { const J0 = vn / im, J = min(F * h, J0 * 1.04), Jt = -clamp(vt / it, -.30 * J, .30 * J); l.duw(nx * J + tx * Jt, ny * J + ty * Jt, x, y); l.E += J * vn * (staal ? .35 : 1); this._stoot(l, nx * J, ny * J, { H: staal ? .85 : 1.4, onder: .3 }, x, y); this.kl = max(this.kl, min(1, J / h / 9e5)); }
      if (ov > Q.d) { Q.d = ov; if (staal) { const R = this.rails.get(hit.key) || { x0: hit.x0, y0: hit.y0, x1: hit.x1, y1: hit.y1, z: hit.rz, L: hit.L, nx: -nx, ny: -ny, P: [] }; this.rails.set(hit.key, R); const o = R.P.find(p => abs(p.s - hit.t) < 1.2); if (o) { if (ov > o.d) { o.d = ov; o.s = hit.t; } } else if (R.P.length < 40) R.P.push({ s: hit.t, d: ov }); R.n = (R.n || 0) + 1; } if (Q.v0 > 2 || !staal) this._deuk(l, { f, l: kant * l.hb }, [nx * c + ny * s, -nx * s + ny * c], min(Z[2] * .7, staal ? .05 + ov * .10 : ov * .8), staal ? 1.1 : .8, staal ? .42 : .3, staal ? .86 : 1.5); }
      else if (vn <= 0 && !staal) { const o = max(0, ov - Q.d) * .1; l.x += nx * o; l.y += ny * o; } if (!Q.gemeld && Q.v0 > .7) { Q.gemeld = 1; if (this.t - (l.railT ?? -9) > .8) { this.ev.push({ t: 'rail', A: l, v: Q.v0, b, x, y }); this._klap(clamp(Q.v0 / 9, .08, .9), x, y, 'rail'); } l.railT = this.t; } l.schuur = this.t; l.schuurP = [x, y, z + (staal ? .62 : .7), kant];
      if (staal && ov > 1.65 && !this.gat.has(hit.key + l.id)) { this.gat.add(hit.key + l.id); if (l.speler) this.gat.add(hit.key + 'p'); this.ev.push({ t: 'doorbraak', x, y, A: l }); }
    }
  }
  // ---------- na elke beeldstap ----------
  /** rijdende auto's die op een wrak botsen, doen ook mee */
  _erbij(act) { const T = this.T; for (const v of T.V) { if (v.wr || !(v.v > 1.5) && !act.some(l => l.snel > 1.5 && abs(l.x - v.x) < 25 && abs(l.y - v.y) < 25)) continue; for (const l of this.L) { if (l.speler && !this.eigen || abs(l.x - v.x) > 24 || abs(l.y - v.y) > 24 || abs((l.zg ?? l.z) - v.z) > 2.6) continue; const O = T.obbs(v).map(([x, y, a, r0, r1, w]) => ({ hoeken: Lijf.prototype.hoeken, ox: x, oy: y, a, r0, r1, hb: w })); if (O.some(o => knip(l, o).length > 2)) { const A = this.neem(v), c = cos(v.h), s = sin(v.h), rv = (c * v.v - l.vx) ** 2 + (s * v.v - l.vy) ** 2; if (rv < 1.2) { A.rem = 1; } this.ev.push({ t: 'erbij', v, l }); break; } } } }
  /** stand van alles terugschrijven, en de truck weer gewoon laten rijden als dat kan */
  _terug(dt) {
    const P = this.P, e = this.eigen, sch = (l, o) => l.beeld(o); if (e) { const { A, B } = e; e.t += dt; P.x = A.ox; P.y = A.oy; P.a = A.a; const v0 = P.v; P.v = A.vooruit(); P.acc += ((P.v - v0) / max(dt, .001) - P.acc) * min(1, dt * 14); P.r = A.w; P.latG = clamp((A.Fs || 0) / A.m / g, -1.5, 1.5); P.z = A.zg ?? P.z; P.p0 = P.pitch = A.hel; P.wb = sch(A, P.wb || {}); P.skid = A.slip > .4 ? 1 : 0; P.road = { on: A.op, e: -1 }; if (B) { const t = P.tr; t.x = B.ox; t.y = B.oy; t.a = B.a; t.z = B.zg ?? t.z; t.p = B.hel; t.zA = t.z; t.r = B.w; t.ax = t.x - cos(t.a) * LT; t.ay = t.y - sin(t.a) * LT; t.wb = sch(B, t.wb || {}); } if (abs(P.v) > .3) P.d += P.v * dt;
      const raak = [...this.K.values()].some(k => (k.A === A || k.A === B || k.B === A || k.B === B) && !k.weg && k.t !== undefined && k.v0 > .5 && !k.B.vast && !(k.B.stil || k.A.stil)), slip = abs(A.opzij(0)) + abs(A.w - A.vooruit() * Math.tan(P.del) / LB) * 1.2, recht = A.recht && (!B || B.recht && abs(wrap(A.a - B.a)) < 1.3); e.los = !raak && recht && slip < .45 ? e.los + dt : 0; e.gekanteld = A.om || !!B?.om; Object.assign(this.slag, { dv: e.dv, EA: A.E, EB: B?.E || 0, om: e.gekanteld, kop: A.om, diep: diep(P.deuk), nieuw: diep(P.deuk) - this._diep0 }); if (e.los > .30 && this.t - this.klapT > .25 && !(e.nood > 0 && A.snel > .5)) this._vrij(); else if (A.stil && (!B || B.stil) && recht) this._vrij(); }
    for (const l of this.L) { const v = l.v; if (!v) continue; if (l === v.wr) { v.x = l.ox; v.y = l.oy; v.h = l.a; v.z = l.zg ?? v.z; v.v = max(0, l.vooruit()); v.p = l.hel; v.wb = sch(l, v.wb || {}); v.dd += (l.om ? 0 : l.vooruit()) * dt * (l.rem > .8 ? .15 : 1); v.br = l.stil ? 0 : 1; v.a = 0; } else { v.ax = l.ox - (v.art ? cos(l.a) * v.LT : 0); v.ay = l.oy - (v.art ? sin(l.a) * v.LT : 0); v.ta = l.a; v.tp = l.hel; v.wb2 = sch(l, v.wb2 || {}); } }
  }
  /** de truck van de speler rijdt weer gewoon */
  _vrij() { const P = this.P, { A, B } = this.eigen; P.wrak = null; P.v = abs(P.v) < .1 ? 0 : P.v; P.wb = null; if (P.tr) P.tr.wb = null; P.vp = P.vr = 0; P.kort = kort(P.deuk); for (const D of [P.deuk, P.tr?.deuk]) for (const d of D || []) for (const k in d) d[k] = Math.round(d[k] * 1000) / 1000; this._weg(A); if (B) this._weg(B); this.eigen = null; if (P.settle) P.settle(); this.ev.push({ t: 'los' }); }
  /** wrakken op de weg aan het andere verkeer laten zien, en opruimen als niemand ze meer ziet */
  _opruimen(dt) {
    if ((this.ot = (this.ot || 0) - dt) > 0) return; this.ot = .25; const T = this.T, G = T.G, P = this.P; for (const v of this.wrakken) { const D = hypot(v.x - P.x, v.y - P.y); if (D > 900 && this.t - (v.wT || 0) > 20) { this._los(v); continue; } if (v.wr.stil && (!v.wr2 || v.wr2.stil) && v.wfix) continue; this._vrijgeven(v); const F = v.wfix = []; for (const l of [v.wr, v.wr2]) { if (!l) continue; const n = max(1, Math.round(l.lang / 4)); for (let i = 0; i < n; i++) { const f = l.r0 + l.lang * (i + .5) / n, x = l.ox + cos(l.a) * f, y = l.oy + sin(l.a) * f; for (const q of G.near(x, y, 14, this.nq ||= [])) { if (abs(q.z - (l.zg ?? l.z)) > 2.6 || q.o > .5) continue; const S = G.section(q.e, q.s, this.sec ||= {}); if (q.lat > S.hi + 1 || q.lat < S.lo - 1) continue; const c = abs(cos(l.a) * q.tx + sin(l.a) * q.ty), si = sqrt(max(0, 1 - c * c)), hl = c * l.lang / n / 2 + si * l.hb + .2, w = 2 * l.hb * c + si * l.lang / n; for (const d of G.ow[q.e] ? [1] : [1, -1]) { const u = d > 0 ? q.s : G.len[q.e] - q.s, o = { e: q.e, d, u0: u - hl, u1: u + hl, lat: q.lat, w, v: 0, obj: v }; T.fix.push(o); F.push(o); } } } } }
  }
  _vrijgeven(v) { if (!v.wfix) return; const F = this.T.fix; for (const o of v.wfix) { const i = F.indexOf(o); if (i >= 0) F.splice(i, 1); } v.wfix = null; }
  /** alle wrakken weg (na berging) */
  ruim() { for (const v of this.wrakken) this._los(v); this.wis(); }
}
export { ZONE, VORM, knip };

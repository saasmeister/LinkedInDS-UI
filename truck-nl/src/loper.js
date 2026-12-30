// Een mens dat zelf loopt en werkt: de monteur in de garage en de chauffeur bij de pomp. Plekken zijn in de assen van het terrein of
// de hal: x naar rechts, y vooruit, z omhoog. De bewegingen zijn opgenomen; op een trap zoekt elke voet zijn eigen trede.
import { Matrix4 } from 'three';
import { Persoon } from './persoon.js';
import { Staander } from './staan.js';
import { STAND, vorm } from './mensdata.js';
import { NB } from './skelet.js';
import { tussen, clamp, om } from './lijf.js';
const { cos, sin, hypot, atan2, PI, min, exp, sqrt } = Math, wrap = a => atan2(sin(a), cos(a)), zacht = k => k * k * (3 - 2 * k);
/** vingers om een handvat: per vinger drie buigingen */
export const GREEP = [[.30, .55, .45, 0], [1.05, 1.25, .75, 0], [1.10, 1.30, .75, 0], [1.10, 1.30, .75, 0], [1.05, 1.25, .75, 0]], DUIM = [[-.55, -.1, -.1, .25], [1.45, 1.6, .9, 0], [1.45, 1.6, .9, 0], [1.45, 1.6, .9, 0], [1.4, 1.55, .9, 0]];
const _m = new Matrix4(), _n = new Matrix4(), _q = [0, 0, 0, 1];

export class Loper {
  /** mens: afwijkingen van de standaardchauffeur (mensdata.js) */
  static async maak(r, scene, base, bew, mens, naam) { const L = new Loper(await Persoon.maak(r, scene, base, 1), bew); await L.P.zet(Loper.vorm(mens, naam)); L.P.zicht(false); return L; }
  static vorm(mens, naam) { return vorm({ ...STAND, ...mens }, naam); }
  /** S en P mogen ook van de eigen chauffeur zijn: dan loopt die */
  constructor(P, bew, S) { this.P = P; this.bew = bew; this.S = S || new Staander(P, bew); this.Q = new Float64Array(NB * 4); this.Pp = new Float64Array(3); this.W = new Matrix4(); this.H = new Matrix4(); this.vrij(); }
  vrij() { this.p = [0, 0]; this.z = 0; this.a = PI / 2; this.v = 0; this.fase = 0; this.kl = 0; this.tk = 0; this.pad = []; this.eind = null; this.vloer = null; this.hel = null; this.hand = { L: { k: 0, d: null }, R: { k: 0, d: null } }; this.snel = 1.25; this.clip = 'idle_neutral_01'; this.o = {}; }
  zet(x, y, a) { this.p = [x, y]; this.a = a; this.pad = []; this.v = 0; this.kl = 0; }
  /** naar de volgende punten lopen en daar met het gezicht naar a gaan staan */
  loop(pad, a = null) { this.pad = pad.map(q => [...q]); this.eind = a; }
  get er() { return !this.pad.length && this.v < .15; }
  /** wat een hand doet, of null: {E pols, X vingers, N kant van de handpalm, F vingers} in de assen van het terrein */
  doe(z, d) { const h = this.hand[z]; if (d) h.d = d; h.wil = d ? 1 : 0; }
  _rest() { let l = 0, [x, y] = this.p; for (const [a, b] of this.pad) { l += hypot(a - x, b - y); x = a; y = b; } return l; }
  _loop(dt) {
    const p = this.p, rest = this._rest(), trap = this.hel ? this.hel(p[0], p[1]) : 0; this.tk += clamp(trap - this.tk, -dt * 4, dt * 4); const top = this.snel * (1 - .52 * this.tk), wil = this.pad.length ? min(top, sqrt(2 * 1.5 * rest) + .10) : 0; this.v += clamp(wil - this.v, -4 * dt, 2.4 * dt); let d = this.v * dt, r = null; const weg = d; while (d > 0 && this.pad.length) { const q = this.pad[0], dx = q[0] - p[0], dy = q[1] - p[1], l = hypot(dx, dy); if (l > .02) r = atan2(dy, dx); if (l <= d) { p[0] = q[0]; p[1] = q[1]; this.pad.shift(); d -= l; } else { p[0] += dx / l * d; p[1] += dy / l * d; d = 0; } }
    if (!this.pad.length) { this.v = 0; r ??= this.eind; } if (r !== null) this.a += clamp(wrap(r - this.a) * (1 - exp(-dt * 7)), -dt * 4.5, dt * 4.5); this.kl += clamp((this.v > .12 ? 1 : 0) - this.kl, -dt * 3.6, dt * 4.5); return weg - d;
  }
  /** basis: stand van de assen in de wereld van het beeld; o: {kijk, praat} */
  stap(dt, basis, o = {}) {
    const P = this.P, L = P.L, B = L.B, s = P.schaal, weg = this._loop(dt), l = this.bew.L[(P.p.g === 'v' ? 'f_' : 'm_') + 'walk_neutral_01']; let mix = null; if (this.kl > 0 && l) { this.fase += weg / (l.v * s * (1 - .5 * this.tk)); this.bew.neem(l, this.fase * l.v > 0 ? this.fase : 0, this.Q, this.Pp); mix = { Q: this.Q, P: this.Pp, k: zacht(this.kl) }; }
    const [x, y] = this.p, z0 = this.vloer ? this.vloer(x, y, 1) : 0; this.z += (z0 - this.z) * (this.tk > .02 ? 1 - exp(-dt * 14) : 1); const laag = this.S.stap(dt, { clip: this.clip, ...o, mix }), c = cos(this.a), n = sin(this.a);
    // plek op het terrein <-> plek in het lichaam (x links, y naar achteren)
    const zak = .055 * this.tk, h0 = this.z - zak, naarLijf = q => { const dx = (q[0] - x) / s, dy = (q[1] - y) / s; return [-dx * n + dy * c, -(dx * c + dy * n), (q[2] - h0) / s + laag]; }, draaiL = v => [-v[0] * n + v[1] * c, -(v[0] * c + v[1] * n), v[2]];
    if (this.tk > .02) for (const k of 'LR') { const j = B[k + 'Foot'], d = B[k + 'Thigh'], E = L.plek(j), F = L.draai(j), H = L.plek(d); E[1] = H[1] + (E[1] - H[1]) * (1 - .5 * this.tk); const fx = x + s * (-E[0] * n - E[1] * c) + c * .05, fy = y + s * (E[0] * c - E[1] * n) + n * .05; E[2] += (this.vloer(fx, fy) - this.z + zak) / s; L.beenNaar(k, E, [0, -1, .15], F); }
    for (const k of 'LR') { const h = this.hand[k]; h.k = clamp(h.k + clamp((h.wil || 0) - h.k, -dt * 2.6, dt * 2.2), 0, 1); if (!h.d || h.k <= 0) continue; const j = B[k + 'Hand'], w = zacht(h.k), d = typeof h.d === 'function' ? h.d(this.S.t) : h.d, E = naarLijf(d.E), nu = L.plek(j), q = L.draai(j), H = L.handstand(k, draaiL(d.X), draaiL(d.N)); L.vingers(k, d.F || GREEP, w); L.armNaar(k, [0, 1, 2].map(i => nu[i] + (E[i] - nu[i]) * w), tussen(q, H, w, _q.slice()), d.K ? draaiL(d.K) : [k === 'L' ? .45 : -.45, .35, -.85]); }
    this.laag = laag; this.H0 = h0; this.W.copy(basis).multiply(_m.makeRotationY(this.a - PI / 2).setPosition(x, h0, -y)); P.plaats(this.W, 0, -laag * s); P.klaar();
  }
  /** gereedschap in hand k: zet M (three, assen van het terrein) zo dat het punt op (in de assen van het model) in de handpalm ligt.
   *  as 'z': het handvat staat rechtop en het gereedschap wijst mee met de vingers, 'y': het handvat ligt in de lengte */
  greep(k, M, op = [0, 0, 0], as = 'z') {
    const L = this.P.L, j = L.B[k + 'Hand'], s = this.P.schaal, q = L.draai(j), H = L.handas(k), t = k === 'R' ? 1 : -1, X = om(q, H.X), N = om(q, H.N), W = om(q, H.W).map(v => v * t), h = L.plek(j), c = [0, 1, 2].map(i => h[i] + X[i] * .085 + N[i] * .030), T = v => [-v[0], v[2], v[1]];
    const [x, y, z] = as === 'z' ? [N.map(v => -v * t), X, W] : [X.map(v => v * t), W, N.map(v => -v)], P = T([0, 1, 2].map(i => c[i] * s - x[i] * op[0] - y[i] * op[1] - z[i] * op[2])), a = T(x), b = T(z), e = T(y).map(v => -v);
    _n.set(a[0], b[0], e[0], P[0], a[1], b[1], e[1], P[1] - this.laag * s, a[2], b[2], e[2], P[2], 0, 0, 0, 1); return M.makeRotationY(this.a - PI / 2).setPosition(this.p[0], this.H0, -this.p[1]).multiply(_n);
  }
  zicht(aan) { this.P.zicht(aan); }
}

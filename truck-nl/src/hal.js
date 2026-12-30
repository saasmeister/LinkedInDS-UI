// De garage, het bandencentrum of de wasstraat waar je doorheen rijdt: welke er in de buurt is, de deuren, het stoplicht en hoe je
// truck erin staat. Zonder beeld: halbeeld.js tekent wat hier gebeurt.
import { HAL } from './poi.js';
import { DIM } from './drive.js';
const { min, max, abs, cos, sin } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
/** deel van de deur per seconde; zo ver open moet hij zijn om eronderdoor te kunnen */
const SNEL = .24, VRIJ = .86, DEUR = [HAL.u0 + .13, HAL.u1 - .13];

export class Hal {
  constructor(pk) { this.pk = pk; this.tik = 0; this.wis(); }
  wis() { this.q = this.B = this.werk = null; this.deur = [0, 0]; this.loopt = [0, 0]; this.klaar = this.in = this.heel = this.goed = false; this.rest = 99; this.zij = 0; this.neus = this.staart = 0; this.licht = [1, 1]; }
  uv(x, y) { return this.pk.uv(this.B, x, y); }
  /** elke stap. P: truck */
  step(dt, P) {
    if ((this.tik -= dt) <= 0) { this.tik = .5; const q = this.pk.near(P.x, P.y, 140).find(q => this.pk.bay(q).hal) || null; if (q !== this.q) { const w = this.werk; this.wis(); this.q = q; this.B = q && this.pk.bay(q); this.werk = q && w; } } if (!this.B) return;
    const c = cos(P.a - this.B.a), [f, g] = this.uv(...P.at(DIM.front)), [r, s] = this.uv(...P.at(-DIM.back)), [, h] = this.uv(P.x, P.y), L = [[f, g, r, s]]; let staart = r; if (P.tr) { const t = P.tr, k = this.uv(t.x, t.y), e = this.uv(t.x - cos(t.a) * DIM.tBack, t.y - sin(t.a) * DIM.tBack); L.push([...k, ...e]); staart = e[0]; }
    // hoe staat hij ten opzichte van de baan en de witte streep?
    const baan = v => abs(v - HAL.BAAN) < 2.4; this.neus = f; this.staart = staart; this.in = c > 0 && baan(g) && f > HAL.u0 && staart < HAL.u1; this.heel = this.in && staart > HAL.u0 + .4 && f < HAL.u1 - .3; this.rest = HAL.STOP - f; this.zij = h - HAL.BAAN; this.goed = this.heel && abs(this.rest) < 1.4 && abs(this.zij) < .8 && abs(g - HAL.BAAN) < .8 && c > .985; if (!this.in) this.klaar = false;
    // deuren: open als je eraan komt of ervoor staat, dicht zodra er gewerkt wordt; nooit op de truck
    const v = P.v * c, raakt = u => L.some(([a, b, d, e]) => { const lo = min(a, d), hi = max(a, d); return lo < u + .9 && hi > u - .9 && abs((b + e) / 2 - HAL.BAAN) < 5; }), om = c < 0 && abs(g - HAL.BAAN) < 9, wil = [0, 0]; if (!this.werk) {
      wil[0] = c > .4 && f <= HAL.u0 && f > HAL.u0 - 45 && abs(g - HAL.BAAN) < 11 || this.in && !this.klaar && f < HAL.STOP + 1 || om && f < HAL.u1 + 2 && staart > HAL.u0 - 6 ? 1 : 0; wil[1] = this.in && (this.klaar || f > HAL.STOP + .9 || v > 2 && this.rest < v * v / 3.2) || om && f > HAL.u0 - 2 && f < HAL.u1 + 40 ? 1 : 0; }
    for (const i of [0, 1]) { const w = raakt(DEUR[i]) ? 1 : wil[i], d = clamp(w - this.deur[i], -dt * SNEL, dt * SNEL); this.deur[i] = clamp(this.deur[i] + d, 0, 1); this.loopt[i] = d === 0 ? 0 : d > 0 ? 1 : -1; }
    this.licht[0] = !this.werk && this.deur[0] > VRIJ ? 1 : 0; this.licht[1] = !this.werk && (this.klaar ? this.deur[1] > VRIJ : this.rest > .45) ? 1 : 0;
  }
  /** Hoe ver je van (x, y, z) naar (X, Y, Z) komt voor er een muur of het dak tussen zit, 1 = helemaal. Een open deur telt niet als muur */
  zicht(x, y, z, X, Y, Z) {
    const B = this.B, h = B?.hal; if (!h) return 1; const [u, v] = this.uv(x, y), [p, q] = this.uv(X, Y), a = z - B.z, b = Z - B.z, was = this.q.t === 'w', H = was ? 5.9 : 6.25, v0 = was ? .25 : h[2] + .2, v1 = was ? 6.75 : h[3] - .2; let t = 1; const vlak = (s, e, w, o) => { if (s === e || (s < w) === (e < w)) return; const k = (w - s) / (e - s); if (k < t && o(k)) t = k; }, U = k => u + (p - u) * k, V = k => v + (q - v) * k, Q = k => a + (b - a) * k;
    [h[0], h[1]].forEach((w, i) => vlak(u, p, w, k => V(k) > v0 && V(k) < v1 && Q(k) < H && !(this.deur[i] > .5 && abs(V(k) - HAL.BAAN) < 2.4 && Q(k) < 4.6))); for (const w of [v0, v1]) vlak(v, q, w, k => U(k) > h[0] && U(k) < h[1] && Q(k) < H); vlak(a, b, H, k => U(k) > h[0] && U(k) < h[1] && V(k) > v0 && V(k) < v1); return t < 1 ? max(.16, t - .4 / max(1, Math.hypot(p - u, q - v, b - a))) : 1;
  }
  /** dichte deuren, om tegenaan te rijden */
  boxes() { const B = this.B; if (!B) return []; return [0, 1].filter(i => this.deur[i] < VRIJ).map(i => { const u = DEUR[i], v = HAL.BAAN; return { x: B.x + B.tx * u + B.rx * v, y: B.y + B.ty * u + B.ry * v, a: B.a, hl: .06, hw: 2.5, k: 'deur' }; }); }
  /** waar de achteras moet staan om op de witte streep uit te komen */
  static get plek() { return [HAL.STOP - DIM.front, HAL.BAAN]; }
}

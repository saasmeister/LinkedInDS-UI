// Een chauffeur buiten de truck: staat rustig, ademt, knippert en kijkt je aan.
import { clamp } from './lijf.js';
import { NB, meng } from './skelet.js';
const { sin, exp, PI, max, min, random } = Math;

export class Staander {
  constructor(P, bew) { this.P = P; this.bew = bew; this.t = random() * 20; this.Q = new Float64Array(NB * 4); this.Pp = new Float64Array(3); this.k = [0, 0]; this.o = [0, 0]; this.sak = { t: 1, y: 0, p: 0 }; this.knip = { t: 2, k: 0 }; this.mond = 0; }
  /** kijk: [yaw, pitch] naar wie hij kijkt, of null; praat 0-1; clip: opgenomen houding; mix: {Q, P, k} andere houding die er voor een
   *  deel overheen gaat (lopen). Een nieuwe clip vloeit over uit de vorige. Geeft de hoogte van de voeten */
  stap(dt, { kijk = null, praat = 0, clip = 'idle_neutral_01', mix = null } = {}) {
    const L = this.P.L, l = this.bew.L[(this.P.p.g === 'v' ? 'f_' : 'm_') + clip], e = r => 1 - exp(-dt * r); this.t += dt; L.normaal(); if (l) { if (this.cl && this.cl !== l) { this.oud = this.cl; this.ov = 0; } this.cl = l; this.bew.neem(l, this.t, this.Q, this.Pp); if (this.oud) { this.ov = min(1, this.ov + dt / .45); this.bew.neem(this.oud, this.t, this.Q2 ||= new Float64Array(NB * 4), this.P2 ||= new Float64Array(3)); const k = this.ov; meng(this.Q, this.Pp, this.Q2, this.P2, 1 - k * k * (3 - 2 * k)); if (k >= 1) this.oud = null; } if (mix) meng(this.Q, this.Pp, mix.Q, mix.P, mix.k); L.stand(this.Q); } else L.rust(); L.bouw([0, 0, L.bek]);
    const y = kijk ? clamp(kijk[0], -1.25, 1.25) : 0, p = kijk ? clamp(kijk[1], -.7, .6) : -.03, s = this.sak; this.o[0] += (y - this.o[0]) * e(22); this.o[1] += (p - this.o[1]) * e(22); this.k[0] += (y * .74 - this.k[0]) * e(4.5); this.k[1] += (p * .66 - this.k[1]) * e(4.5); if ((s.t -= dt) <= 0) { s.t = .7 + random() * 2.2; s.y = (random() - .5) * .05; s.p = (random() - .5) * .03; }
    L.hoofd(this.k[0] + sin(this.t * .55) * .018, this.k[1] + sin(this.t * .83) * .010, sin(this.t * .37) * .02, clamp(this.o[0] - this.k[0] + s.y, -.5, .5), clamp(this.o[1] - this.k[1] + s.p, -.35, .3));
    const n = this.knip; if ((n.t -= dt) <= 0) { n.t = 2 + random() * 4; n.k = 1; } n.k = max(0, n.k - dt / .2); L.leden(n.k > 0 ? sin(PI * min(1, n.k)) : 0, this.o[1]); this.mond += (praat - this.mond) * e(24); if (this.mond > .005) L.praat(this.mond); return L.laag();
  }
}

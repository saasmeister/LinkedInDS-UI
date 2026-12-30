// Jouw eigen chauffeur in de truck: het zelfgemaakte mens (persoon.js) met het gedrag achter het stuur (rijder.js).
import { Matrix4 } from 'three';
import { Persoon } from './persoon.js';
import { Rijder } from './rijder.js';
import { Staander } from './staan.js';
import { vorm, schoonMens } from './mensdata.js';
const { abs, max, min, PI } = Math;

export class Chauffeur {
  static async maak(r, scene, base, bew, plek, klein = 0) { return new Chauffeur(await Persoon.maak(r, scene, base, klein), bew, plek); }
  constructor(P, bew, plek) { this.P = P; this.R = new Rijder(P, bew, plek); this.S = new Staander(P, bew); this.W = new Matrix4(); this.modus = 'stoel'; this.toet = false; this.park = null; this.on = null; this.li = null; P.zicht(false); }
  /** mens: keuzes uit de maker, naam: bedrijfsnaam op de kleding */
  async zet(mens, naam, houd = 0) { const p = vorm(schoonMens(mens), naam), ok = await this.P.zet(p, houd); if (ok) { this.R.gesl = ''; this.er = true; this.P.zicht(this.modus !== 'weg'); } return ok; }
  /** stoel: achter het stuur, buiten: naast de truck, weg: er is niemand */
  zetModus(m) { if (this.modus === m) return; this.modus = m; this.R.gesl = ''; if (this.er) { this.P.zicht(m !== 'weg'); this.P.kop(true); } }
  /** t: Truck, o: stand uit het beeld (li, ind, toet, praat), rig: de truck in beeld */
  stap(dt, t, o, rig) {
    if (!this.er || this.modus !== 'stoel') return; const R = this.R, w = rig.sw * 7.6, eigen = rig.cam === 'cabine'; R.meet();
    if (o.toet !== this.toet) { this.toet = o.toet; if (o.toet) R.doe('toeter', 9e9); else R.klaar('toeter'); } if (this.park !== null && t.park !== this.park) R.doe('handrem'); this.park = t.park; if (this.on !== null && t.on !== this.on && t.on) R.doe('start'); this.on = t.on; if (this.li !== null && o.li !== this.li && abs(t.v) < 40) R.doe('licht'); this.li = o.li; if (!!o.praat !== !!this.pr) { this.pr = !!o.praat; if (this.pr) R.doe('zender', 9e9); else R.klaar('zender'); }
    R.stap(dt, { eerst: eigen, sw: w, v: t.v, gas: max(0, t.gas || 0), rem: min(1, t.press || 0), latG: t.latG || 0, acc: t.acc || 0, ind: o.ind, klap: rig.schok || 0, kijk: eigen && abs(rig.look.y) > .25 ? [rig.look.y, rig.look.p] : null, praat: o.stem || 0 }); this.P.plaats(rig.M, ...R.nul, 0, 1); this.P.klaar();
  }
  /** staan op plek q {x, y, z, a} op de kaart, met het gezicht naar a. o: {kijk, praat, clip} */
  sta(dt, w, q, o) { if (!this.er) return; const P = this.P; this.laag = this.S.stap(dt, o); this.W.makeRotationY(q.a - PI / 2).setPosition(w.sx(q.x), q.z, w.sz(q.y)); P.plaats(this.W, 0, -this.laag * P.schaal); P.klaar(); }
  /** hoogte van het midden van het hoofd boven de grond, als je staat */
  hoogte() { const L = this.P.L; return (L.gp[3 * L.B.Head + 2] + .078 - (this.laag || 0)) * this.P.schaal; }
  kop(aan) { if (this.er) this.P.kop(aan || this.modus !== 'stoel'); }
  zicht(aan) { if (this.er) this.P.zicht(aan && this.modus !== 'weg'); }
  weg() { this.P.weg(); }
}

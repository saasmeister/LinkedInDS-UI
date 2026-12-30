// Werk aan je truck waar je bij zit: onderhoud in de garage, nieuwe banden, een wasbeurt of tanken. Laat de speluren verstrijken en
// boekt elk onderdeel zodra het klaar is. Zonder beeld: regie.js laat het zien en klusbord.js toont de balkjes.
const { min, max, sqrt } = Math;
/** seconden voordat het werk begint en nadat het klaar is, en hoe lang het werk zelf hooguit duurt */
const ROND = { garage: [6.6, 3.4], band: [4.4, 2.6], was: [3.2, 1.2], tank: [.8, .6] }, MAX = { garage: 26, band: 12, was: 20, tank: 4.4 };
/** seconden waarin je een klus van zoveel uur ziet gebeuren */
const kijktijd = (soort, uren) => soort === 'was' ? 14 + min(6, uren * 12) : soort === 'tank' ? 2.4 + min(2, uren * 9) : min(11, 3.6 + 2.5 * sqrt(uren));

export class Klus {
  /** g: Game; o: {soort: garage|band|was|tank, titel, plek, werk: [{naam, uren, prijs, doe: () => resultaat, of een tekst als het niet kan}]} */
  constructor(g, o) { this.g = g; this.soort = o.soort; this.titel = o.titel; this.plek = o.plek; const s = o.werk.map(w => kijktijd(o.soort, w.uren)), k = min(1, MAX[o.soort] / s.reduce((a, b) => a + b, 0)); this.werk = o.werk.map((w, i) => ({ ...w, sec: s[i] * k, k: 0, fout: '', r: null })); this.fase = 'voor'; this.t = 0; this.i = 0; this.uren = 0; this.betaald = 0; this.klaar = null; }
  /** waar nu aan gewerkt wordt, of null */
  get nu() { return this.fase === 'werk' ? this.werk[this.i] : null; }
  /** hoe ver de fase is, 0..1 */
  get f() { const [a, b] = ROND[this.soort]; return this.fase === 'voor' ? min(1, this.t / a) : this.fase === 'na' ? min(1, this.t / b) : this.nu ? this.nu.k : 1; }
  /** speluren die nog komen */
  get nog() { let u = 0; for (const w of this.werk) u += w.uren * (1 - w.k); return u; }
  /** hoe ver al het werk samen is, 0..1 */
  get deel() { let a = 0, b = 0; for (const w of this.werk) { a += w.sec * w.k; b += w.sec; } return a / b; }
  /** onderdelen waarvoor het geld er bij het begin al niet is, slaan we over */
  _start() { while (this.i < this.werk.length) { const w = this.werk[this.i]; if (!w.prijs || this.g.kan(w.prijs)) return; w.k = 1; w.fout = 'Hier had je niet genoeg geld voor'; this.klaar = w; this.i++; } }
  /** geeft false als alles voorbij is. Na een stap staat in klaar het onderdeel dat net af kwam */
  stap(dt) {
    if (this.fase === 'af') return false; this.klaar = null; this.t += dt; const [a, b] = ROND[this.soort]; if (this.fase === 'voor') { if (this.t >= a) { this.fase = 'werk'; this.t = 0; this._start(); } }
    else if (this.fase === 'werk') { const w = this.nu; if (w) { const d = min(dt / w.sec, 1 - w.k); w.k += d; this.g.tijd(w.uren * d); this.uren += w.uren * d; if (w.k > 1 - 1e-9) { w.k = 1; const r = this.g.zonderTijd(w.doe); if (typeof r === 'string') w.fout = r; else { w.r = r; this.betaald += w.prijs || 0; } this.klaar = w; this.i++; this._start(); } } if (!this.nu) { this.fase = 'na'; this.t = 0; this.g.pauze(this.uren); } }
    else if (this.t >= b) this.fase = 'af'; return this.fase !== 'af';
  }
  /** alles in één keer afmaken. f: wordt voor elk onderdeel dat klaarkomt aangeroepen */
  overslaan(f) { for (let i = 0; i < 9999 && this.stap(.2); i++) if (this.klaar) f?.(this.klaar); return max(0, this.betaald); }
}

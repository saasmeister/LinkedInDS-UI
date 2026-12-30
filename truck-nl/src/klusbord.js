// Paneel tijdens een klus: per onderdeel een balk, hoe lang het nog duurt, de klok en wat het kost.
import { h, zet, tekst, klas, knop, ikoon } from './dom.js';
import { eur } from './econ.js';
const { round, floor } = Math;
/** 1,5 uur wordt '1 uur 30 min' */
export const duurTekst = u => { const m = round(u * 60), d = floor(m / 1440), r = m - d * 1440, U = floor(r / 60), M = r % 60; return [d ? `${d} ${d > 1 ? 'dagen' : 'dag'}` : '', U ? `${U} uur` : '', M && !d || !d && !U ? `${M} min` : ''].filter(Boolean).join(' '); };
const klok = t => `${String(floor(t % 24)).padStart(2, '0')}:${String(floor(t * 60 % 60)).padStart(2, '0')}`, IK = { garage: 'moer', band: 'band', was: 'was', tank: 'tank' };

export class Klusbord {
  constructor(app) { this.app = app; this.el = h('section.klus', { hidden: true, 'aria-label': 'Werk aan je truck' }); this.sr = h('p.sr', { 'aria-live': 'polite' }); document.getElementById('app').append(this.el, this.sr); }
  open(k, over) {
    this.k = k; this.R = k.werk.map(w => { const i = h('i'), balk = h('div.balk', { role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': 0, 'aria-label': w.naam }, i), s = h('span'); return { w, i, balk, s, li: h('li', h('div.klus-r', h('b', w.naam), s), balk) }; }); this.kl = h('b.klus-k'); this.nog = h('span'); this.pr = h('b');
    zet(this.el, h('header', ikoon(IK[k.soort]), h('div', h('h2', k.titel), h('p', k.plek)), this.kl), h('ol', this.R.map(r => r.li)), h('footer', h('div', this.nog, this.pr), knop('Overslaan (T)', over, { k: 'stil' }))); klas(this.el, 'n' + k.werk.length, true); this.el.className = 'klus ' + k.soort; this.el.hidden = false; this.vorig = null; this.zeg(`${k.titel} begint. Het duurt ${duurTekst(k.nog)}.`); this.stap();
  }
  zeg(t) { this.sr.textContent = t; }
  stap() {
    const k = this.k; if (!k) return; tekst(this.kl, klok(k.g.s.t)); tekst(this.nog, k.fase === 'na' ? 'Klaar' : `Nog ${duurTekst(k.nog)}`); tekst(this.pr, k.soort === 'tank' ? eur(k.werk[0].prijs * k.werk[0].k, 2) : eur(k.werk.reduce((a, w) => a + (w.fout ? 0 : w.prijs || 0), 0)));
    for (const r of this.R) { const w = r.w, p = round(w.k * 100); r.i.style.transform = `scaleX(${w.k.toFixed(4)})`; if (r.p !== p) { r.p = p; r.balk.setAttribute('aria-valuenow', p); } klas(r.li, 'bezig', k.nu === w); klas(r.li, 'af', w.k >= 1 && !w.fout); klas(r.li, 'mis', !!w.fout); tekst(r.s, w.fout || (w.k >= 1 ? 'Klaar' : w.maat ? `${round(w.maat * w.k)} van ${round(w.maat)} liter` : k.nu === w ? `nog ${duurTekst(w.uren * (1 - w.k))}` : duurTekst(w.uren))); }
    if (k.klaar) this.zeg(k.klaar.fout ? `${k.klaar.naam}: ${k.klaar.fout}` : `${k.klaar.naam} is klaar`);
  }
  dicht() { this.k = null; this.el.hidden = true; zet(this.el); }
}

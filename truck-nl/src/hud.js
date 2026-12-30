// Wat je tijdens het rijden over het beeld heen ziet: aanwijzingen als blauw bord, snelheid, je rit, meldingen en boetes.
import { h, zet, tekst, toon, klas, ikoon, schild, getal } from './dom.js';
import { drawMap, arrow, dist, klok, duur } from './mapview.js';
import { CARGO, eur } from './econ.js';
import { toets } from './invoer.js';
const { min, max, abs, round } = Math;
const ICO = { fout: 'kruis', info: 'bel', waarsch: 'weg', goed: 'ster', radio: 'geluid', geld: 'geld', nav: 'pijl', koppel: 'truck', schade: 'moer', niveau: 'ster', politie: 'polis' };
/** 'A27|Breda|Hilversum' opsplitsen in wegnummers en plaatsen */
export const richting = m => { const L = (m?.naar || '').split('|').filter(Boolean), w = L.filter(q => /^[ANES]\s?\d+[a-z]?$/.test(q)), p = L.filter(q => !w.includes(q)); return { w, p }; };
const klein = t => t ? t[0].toLowerCase() + t.slice(1) : '';

export class Hud {
  constructor(app) {
    this.app = app; this.t = 0; this.tk = 0; this.gezegd = new Map(); this.spT = 0; this.pn = null; const cv = (w, hh, k) => { const c = h('canvas.' + k, { width: w * 2, height: hh * 2, 'aria-hidden': 'true' }); c.style.width = w + 'px'; c.style.height = hh + 'px'; return c; };
    this.pijl = cv(62, 62, 'nav-p'); this.pijl2 = cv(24, 24, 'nav-p2'); this.nA = h('b.nav-a'); this.nR = h('div.nav-r'); this.nT = h('div.nav-t'); this.n2 = h('div.nav-2'); this.n2t = h('span'); this.n2.append(h('span', 'daarna'), this.pijl2, this.n2t); this.nav = h('section.nav', { 'aria-label': 'Navigatie' }, h('div.nav-bord', this.pijl, h('div', this.nA, this.nR, this.nT)), this.n2);
    this.max = h('div.bord50', { 'aria-hidden': 'true' }); this.kmh = h('b'); this.vl = h('div.lampen'); this.tra = h('div.traject'); this.snel = h('section.snel', { 'aria-label': 'Snelheid' }, h('div.snel-r', h('div.kmh', this.kmh, h('span', 'km/h')), this.max), this.vl, this.tra); this.L = {}; for (const [k, t, ti] of [['li', '◀', 'Richting links'], ['re', '▶', 'Richting rechts'], ['p', 'P', 'Handrem'], ['r', 'R', 'Achteruit'], ['cc', '', 'Cruisecontrol'], ['ret', '', 'Retarder'], ['lic', '', 'Lichten'], ['die', '', 'Diesel']]) { this.L[k] = h('span.lamp.l-' + k, { title: ti, hidden: true }, t); this.vl.append(this.L[k]); }
    this.r1 = h('div.rit-1'); this.r2 = h('div.rit-2'); this.r3 = h('div.rit-3'); this.ta = h('i'); this.tt = h('span'); this.gd = h('b.rit-g'); this.rit = h('section.ritk', { 'aria-label': 'Je rit' }, this.r1, this.r2, this.r3, h('div.tacho', ikoon('klok'), h('div.balk', this.ta), this.tt, this.gd));
    this.aT = h('span'); this.aS = h('small'); this.aK = h('kbd', toets('actie')); this.akt = h('button.akt', { type: 'button', hidden: true, onclick: () => app.doe('actie') }, this.aK, h('span', this.aT, this.aS)); this.ber = h('div.berichten', { role: 'status', 'aria-live': 'polite' }); this.alarm = h('div.alarm', { role: 'alert', hidden: true }); this.kc = cv(236, 164, 'mini'); this.flits = h('div.flits'); this.tips = h('div.tips', { hidden: true }); this.spr = h('div.springt', { hidden: true }); this.foto = h('div.fotos', { 'aria-live': 'polite' });
    this.el = h('div#hud.hud', this.nav, this.snel, this.rit, this.spr, this.akt, this.ber, this.alarm, this.kc, this.tips, this.foto, this.flits); app.wortel.append(this.el);
  }
  /** alles behalve de meldingen verbergen, bv. in het kantoor of het menu */
  zie(aan) { klas(this.el, 'uit', !aan); }
  /** korte melding boven in beeld */
  meld(k, t, o = {}) {
    const e = h('div.ber.b-' + k, ikoon(o.ik || ICO[k] || 'bel'), h('span', t), o.xp ? h('b', `+${o.xp}`) : null, o.actie ? h('button', { type: 'button', onclick: () => { o.actie[1](); e.remove(); } }, o.actie[0]) : null); this.ber.prepend(e); while (this.ber.children.length > (innerHeight < 560 ? 2 : 4)) this.ber.lastChild.remove(); setTimeout(() => { e.classList.add('weg'); setTimeout(() => e.remove(), 400); }, (o.s || 4.5 + t.length * .045) * 1000); return e;
  }
  /** rood of blauw blok midden boven dat blijft staan */
  alarmeer(t, sub, k = 'politie') { if (!t) { toon(this.alarm, false); this.alT = null; return; } if (this.alT === t + sub) return; this.alT = t + sub; this.alarm.className = 'alarm a-' + k; zet(this.alarm, h('b', t), sub ? h('span', sub) : null); toon(this.alarm, true); }
  /** beschikking die rechts binnenschuift; canvas = foto van de flitspaal */
  boete(b, cv) { const e = h('div.besch', cv ? h('figure', cv, h('figcaption', b.plaats || '')) : null, h('div', h('small', 'Beschikking'), h('b', b.txt), cv ? null : h('span', b.plaats || ''), h('div.besch-b', eur(b.bedrag)), h('span', 'Betalen of bezwaar maken kan in je kantoor.'))); this.foto.append(e); while (this.foto.children.length > 2) this.foto.firstChild.remove(); setTimeout(() => { e.classList.add('weg'); setTimeout(() => e.remove(), 500); }, 9000); }
  flitsen() { this.flits.classList.remove('aan'); void this.flits.offsetWidth; this.flits.classList.add('aan'); }
  toonTips(L) { zet(this.tips, h('b', 'Zo rijd je'), ...L.map(([k, t]) => h('div', h('span', ...k.map(q => h('kbd', q))), t)), h('button', { type: 'button', onclick: () => this.geenTips() }, 'Begrepen')); toon(this.tips, true); }
  geenTips() { toon(this.tips, false); this.app.inst.tips = false; this.app.instBewaar(); }
  // ---------- navigatie ----------
  _nav(sim, dt) {
    const rt = sim.rt, m = rt?.next(); toon(this.nav, !!m); if (!m) return; const d = m.at - rt.done; tekst(this.nA, d < 25 ? m.t === 'doel' ? 'Je bent er' : 'Nu' : dist(d)); const sl = m.t + '|' + m.at + '|' + m.txt; if (sl !== this.nk) {
      this.nk = sl; const x = this.pijl.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, 124, 124); arrow(x, 62, 64, 104, m, '#fff'); const { w, p } = richting(m); zet(this.nR, ...w.slice(0, 2).map(schild), p.length ? h('span', p.slice(0, 2).join(', ')) : m.t === 'doel' ? h('span', m.ref) : !w.length && m.ref ? (schild(m.ref) || h('span', m.ref)) : null); tekst(this.nT, m.knoop || m.txt); const i = rt.man.indexOf(m), n = rt.man[i + 1]; toon(this.n2, !!n && n.at - m.at < 2600); if (n) { const y = this.pijl2.getContext('2d'); y.setTransform(1, 0, 0, 1, 0, 0); y.clearRect(0, 0, 48, 48); arrow(y, 24, 25, 42, n, '#fff'); tekst(this.n2t, dist(n.at - m.at)); } }
    // gesproken aanwijzing
    this.spT -= dt; if (this.spT > 0 || !sim.rijdend) return; const v = abs(sim.P.v), snelw = v > 19, S = m.t === 'doel' ? [500, 45] : snelw ? (m.t === 'invoeg' ? [400] : m.t === 'afrit' ? [2000, 900, 260] : [900, 220]) : [320, 55]; for (let i = S.length - 1; i >= 0; i--) if (d < S[i]) { const k = sl + i; if (this.gezegd.has(k)) return; for (let j = 0; j <= i; j++) this.gezegd.set(sl + j, 1); if (d < S[i] * .45 && i < S.length - 1) return; const af = d > 950 ? `${getal(round(d / 500) / 2, d % 1000 < 250 || d % 1000 > 750 ? 0 : 1)} kilometer` : `${d > 300 ? round(d / 100) * 100 : max(20, round(d / 50) * 50)} meter`; const { p } = richting(m), extra = m.t === 'aanhouden' && p.length ? `, richting ${p[0]}` : ''; this.spT = 4; this.app.geluid.zeg(m.t === 'doel' ? (i ? 'Je bestemming is hier' : `Over ${af} ben je bij ${m.ref}`) : d < 70 ? m.txt + extra : `Over ${af}, ${klein(m.txt)}${extra}`); return; }
  }
  // ---------- elke beeldstap, tekst tien keer per seconde ----------
  update(dt, sim, o) {
    if ((this.t -= dt) > 0) return; const stap = .1 - this.t; this.t = .1; klas(this.el, 'cab', this.app.beeld.rig.cam === 'cabine'); const P = sim.P, g = sim.game, s = g.s, v = round(abs(P.kmh)), lim = sim.L.lim || sim.max; this._nav(sim, stap);
    tekst(this.kmh, String(v)); const te = lim ? v - lim : 0; klas(this.snel, 'te', te > 4 && te <= 9); klas(this.snel, 'veel', te > 9); toon(this.max, !!lim); if (lim) tekst(this.max, String(lim)); const L = this.L; toon(L.li, !!(sim.ind & 1)); toon(L.re, !!(sim.ind & 2)); toon(L.p, P.park); toon(L.r, P.rev); toon(L.cc, !!P.cc); if (P.cc) tekst(L.cc, 'Cruise ' + round(P.cc * 3.6)); toon(L.ret, P.ret > 0); if (P.ret) tekst(L.ret, 'Retarder ' + P.ret); toon(L.lic, sim.li === 3 || sim.li < 2 && sim.wx.nacht); tekst(L.lic, sim.li === 3 ? 'Groot licht' : 'Lampen uit'); const f = g.truck.fuel / P.spec.tank; toon(L.die, f < .12); if (f < .12) tekst(L.die, `Diesel ${round(g.truck.fuel)} l`);
    const T = sim.L.tj; toon(this.tra, !!T?.t); if (T?.t) { tekst(this.tra, `Trajectcontrole: gemiddeld ${round(T.gem || v)}`); klas(this.tra, 'te', (T.gem || v) > lim + 3); }
    // rit
    const r = s.rit, rt = sim.rt; if (r) { const q = sim.poi.companies[r.fase === 'halen' ? r.a : r.b]; tekst(this.r1, r.fase === 'halen' ? `${CARGO[r.c].n} ophalen` : CARGO[r.c].n); tekst(this.r2, q.n); const aan = rt ? sim.uur + rt.eta / 3600 : 0; if (r.fase === 'halen') tekst(this.r3, !rt ? '' : rt.left < 40 ? 'Je bent er' : `nog ${dist(rt.left)}, aankomst ${klok(aan)}`); else { const over = r.tot - s.t - (rt ? rt.eta / 3600 : 0); tekst(this.r3, rt && rt.left < 40 ? `Je bent er, uiterlijk ${klok(r.tot)}` : `nog ${rt ? dist(rt.left) : ''}, uiterlijk ${klok(r.tot)}`); klas(this.r3, 'krap', over < .25 && over >= 0); klas(this.r3, 'laat', over < 0); } } else { tekst(this.r1, sim.doel ? 'Onderweg' : 'Geen rit'); tekst(this.r2, sim.doel ? sim.doel.n : `Kies een rit in je kantoor (${toets('kantoor')})`); tekst(this.r3, rt ? `nog ${dist(rt.left)}, aankomst ${klok(sim.uur + rt.eta / 3600)}` : ''); }
    const ro = g.rijOver; this.ta.style.transform = `scaleX(${min(1, max(0, ro / 16200)).toFixed(3)})`; klas(this.ta, 'krap', ro < 1800); klas(this.ta, 'op', ro < 300); tekst(this.tt, ro > 0 ? `${duur(ro)} rijtijd` : 'Pauze nodig'); tekst(this.gd, eur(s.geld)); klas(this.gd, 'min', s.geld < 0);
    // actie
    const a = sim.akt[0]; toon(this.akt, !!a && !sim.L.pol); if (a) { tekst(this.aT, a.txt); const stil = sim.stil; tekst(this.aS, !stil ? 'Zet je truck stil' : !a.dicht && (a.k === 'laden' || a.k === 'lossen') ? 'Rijd het terrein op voor extra punten, of druk nu' : a.hint || ''); klas(this.akt, 'kan', stil); }
    const k = o.spring; toon(this.spr, !!k); if (k) { if (this.sk !== round(k.m / 1000)) { this.sk = round(k.m / 1000); zet(this.spr, h('kbd', toets('spring')), `${this.sk} km overslaan`); } }
    // kaartje linksonder, alleen buiten de cabine
    const mini = o.mini; toon(this.kc, mini); if (mini && (this.tk -= stap) <= 0) { this.tk = .2; const x = this.kc.getContext('2d'); x.setTransform(2, 0, 0, 2, 0, 0); const sn = abs(P.v); this.mpp = (this.mpp || 2) + ((sn > 17 ? 5.5 : sn > 9 ? 3 : 1.7) - (this.mpp || 2)) * .1; drawMap(x, sim.G, 236, 164, { x: P.x, y: P.y, a: P.a, mpp: this.mpp, route: rt, theme: sim.wx.nacht || sim.wx.schemer ? 'nacht' : 'dag', cy: 122, ms: 10, k: .8 }); }
  }
}


// Jezelf maken: gezicht, haar, lichaam en kleding van je eigen chauffeur. Elke keuze zie je meteen op de persoon naast je truck.
import { h, zet, ikoon, knop, tekst } from './dom.js';
import { Werkplaats } from './werkplaats.js';
import { HUID, HAARKL, OOGKL, STOFKL, SCHUIF, GEZ, HAARST, BAARDEN, KLEREN, schoonMens, verras } from './mensdata.js';
const { PI, exp, sin, cos, tan, abs, round, atan2, min, max } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v, wrap = a => atan2(sin(a), cos(a)), kopie = o => JSON.parse(JSON.stringify(o));
const TABS = [['gezicht', 'Gezicht', 'gezicht'], ['trek', 'Trekken', 'regel'], ['huid', 'Huid en ogen', 'oog'], ['haar', 'Haar', 'haar'], ['baard', 'Baard', 'baard'], ['lijf', 'Lichaam', 'lijf'], ['kleren', 'Kleding', 'kleren']];
/** camera: draaiing om de persoon, hoogtehoek, afstand, en waar hij naar kijkt: 1 is het hoofd, 0 de voeten */
const ZICHT = { kop: [.40, .02, 1.04, 1], half: [.42, .03, 1.95, .80], heel: [.42, .05, 4.5, .515], rug: [PI - .35, .04, 2.3, .78] };
const BIJ = { gezicht: 'kop', trek: 'kop', huid: 'kop', haar: 'kop', baard: 'kop', lijf: 'heel', kleren: 'heel' }, FOV = 26;
const pct = v => `${round(v * 100)}%`, lengte = m => round((m.g === 'v' ? 173 : 181) * (.985 + .075 * m.lang));

export class Maker {
  constructor(app) { this.app = app; this.el = null; }
  get base() { return this.app.base + 'assets/ch/kiek/'; }
  /** o: {mens, naam, klaar(mens), terug(), stappen, verder: tekst op de groene knop} */
  open(o) {
    this.o = o; this.m = schoonMens(o.mens); this.nu = JSON.stringify(this.m); this.per = {}; this.oud = []; this.weer = []; this.groep = null; this.cam = null; this.binnen = false;
    this.tb = {}; const rail = h('nav.wp-rail', { 'aria-label': 'Wat wil je aanpassen?' }, ...TABS.map(([k, n, i]) => (this.tb[k] = h('button', { type: 'button', onclick: () => this.ga(k) }, ikoon(i), h('span', n)))), h('button.terug', { type: 'button', onclick: () => this.terug() }, ikoon('pijl'), h('span', 'Terug')));
    this.ub = [knop('', () => this.stap(-1), { k: 'stil vk', ik: 'undo', label: 'Ongedaan maken', titel: 'Ongedaan maken (Ctrl + Z)' }), knop('', () => this.stap(1), { k: 'stil vk', ik: 'redo', label: 'Opnieuw doen', titel: 'Opnieuw doen (Ctrl + Shift + Z)' })]; this.kop = h('h1'); this.lijf = h('div.wp-lijf', { tabindex: -1 }); this.zeg = h('p.sr', { role: 'status' });
    this.zk = {}; const zb = (k, n) => (this.zk[k] = h('button', { type: 'button', 'aria-pressed': 'false', onclick: () => this.zicht(k) }, n)); const zicht = h('div.wp-zicht', h('div', { role: 'group', 'aria-label': 'Bekijk jezelf' }, zb('kop', 'Gezicht'), zb('half', 'Bovenlijf'), zb('heel', 'Helemaal'), zb('rug', 'Achterkant'), zb('stuur', 'Achter het stuur')));
    const voet = h('footer.wp-voet.mk-voet', knop('Verras me', () => this.verras(), { k: 'stil', ik: 'dobbel' }), knop(o.verder || 'Zo wil ik eruitzien', () => this.klaar(), { k: 'groen groot', ik: o.verder ? null : 'mens' }));
    this.el = h('div.wp.mk', { role: 'region', 'aria-label': 'Jezelf maken' }, rail, h('section.wp-p', h('header.wp-kop', h('div', o.stappen || null, this.kop), h('div.rijtje', ...this.ub)), this.lijf, voet), zicht, h('p.wp-tip', 'Sleep om te draaien, scrol om dichterbij te komen.'), this.zeg); this.app.wortel.append(this.el);
    this.L = [[window, 'keydown', e => this._toets(e)]]; for (const [e, n, f] of this.L) e.addEventListener(n, f); const er = this.app.beeld.rig.ch?.er; this.zicht('kop', true); this.ga('gezicht'); this._pas().then(() => { if (!er && this.el) this._vul(); }); this.lijf.focus({ preventScroll: true });
  }
  sluit() { if (!this.el) return; for (const [e, n, f] of this.L) e.removeEventListener(n, f); this.el.remove(); this.el = null; }
  _anders() { return JSON.stringify(this.m) !== this.nu; }
  terug() { const weg = () => { this.sluit(); this.o.terug?.(this.m); }; if (this.o.vraag && this._anders()) this.app.dlg.vraag('Wijzigingen weggooien?', 'Je chauffeur wordt weer zoals hij was.', 'Weggooien', weg); else weg(); return true; }
  async klaar() { if (this.druk) await new Promise(r => setTimeout(r, 250)); const m = kopie(this.m); this.app.pasfoto(this); this.sluit(); this.o.klaar(m); }

  // ---------- veranderen ----------
  doe(f, groep, stil) { if (!groep || groep !== this.groep) { this.oud.push(JSON.stringify(this.m)); if (this.oud.length > 80) this.oud.shift(); this.weer.length = 0; } this.groep = groep || null; f(this.m); this.m = schoonMens(this.m); this._pas(); if (!stil && !groep) this._vul(); else this._knoppen(); }
  stap(n) { const [van, naar] = n < 0 ? [this.oud, this.weer] : [this.weer, this.oud]; if (!van.length) return; naar.push(JSON.stringify(this.m)); this.m = JSON.parse(van.pop()); this.groep = null; this._pas(); this._vul(); this._meld(n < 0 ? 'Ongedaan gemaakt' : 'Opnieuw gedaan'); }
  verras() { const v = verras(); this.doe(() => { this.m = { ...v, nm: this.m.nm }; }); this._meld('Een nieuwe chauffeur'); }
  /** de persoon omkleden; tijdens het laden telt alleen de laatste stand */
  async _pas() { if (this.druk) { this.nog = true; return; } this.druk = true; try { do { this.nog = false; await this.app.beeld.chauffeur(this.m, this.o.naam, 40); } while (this.nog && this.el); } catch (e) { console.error(e); this.app.fout('Een onderdeel kon niet worden geladen'); } finally { this.druk = false; } }
  _meld(t) { tekst(this.zeg, ''); requestAnimationFrame(() => tekst(this.zeg, t)); }
  _toets(e) { if (!this.el || this.app.dlg.open || e.target.closest?.('input:not([type=range],[type=checkbox],[type=radio]), select, textarea')) return; const z = e.key.toLowerCase(); if ((e.ctrlKey || e.metaKey) && (z === 'z' || z === 'y')) { e.preventDefault(); this.stap(z === 'y' || e.shiftKey ? 1 : -1); } }

  // ---------- kijken ----------
  ga(k) { this.tab = k; for (const q in this.tb) { this.tb[q].classList.toggle('nu', q === k); q === k ? this.tb[q].setAttribute('aria-current', 'page') : this.tb[q].removeAttribute('aria-current'); } tekst(this.kop, TABS.find(t => t[0] === k)[1]); if (!this.binnen) this.zicht(BIJ[k]); this._vul(); this.lijf.scrollTop = 0; }
  zicht(k, meteen) {
    const a = this.app, ch = a.beeld.rig.ch, in_ = k === 'stuur'; for (const q in this.zk) this.zk[q].setAttribute('aria-pressed', String(q === k)); if (in_ !== this.binnen) { this.binnen = in_; a.toonBinnen(in_); if (ch) ch.zetModus(in_ ? 'stoel' : 'buiten'); if (in_) { const l = a.beeld.rig.look; l.tp = l.p = a.kijkP = -.42; } }
    if (in_) return; const [y, p, d, t] = ZICHT[k], N = { y, p, d, t }; if (!this.cam || meteen || a.beeld.rig.rustig) { this.cam = { ...N }; this.naar = null; } else this.naar = N;
  }
  /** elke beeldstap: draaien met de muis of rustig naar de gekozen kant, en de persoon laten leven */
  draai(dt) {
    const a = this.app, { inv } = a, rig = a.beeld.rig, [dx, dy, wiel] = inv.muis(), c = this.cam; if (this.binnen) { a.kijkY = clamp(a.kijkY - dx * .0034, -2.4, 2.4); a.kijkP = clamp(a.kijkP - dy * .0026, -.75, .6); rig.look.ty = a.kijkY; rig.look.tp = a.kijkP; return; }
    if (dx || dy || wiel) { this.naar = null; c.y = wrap(c.y - dx * .008); c.p = clamp(c.p + dy * .004, -.25, .9); const d0 = c.d; c.d = clamp(c.d * (1 + wiel * .09), .62, 6); if (wiel) c.t += ((c.d < 1.3 ? 1 : c.d > 3.8 ? .515 : c.t) - c.t) * min(1, abs(c.d - d0) * 1.5); }
    const N = this.naar; if (N) { const q = 1 - exp(-dt * 5.5); c.y = wrap(c.y + wrap(N.y - c.y) * q); for (const k of ['p', 'd', 't']) c[k] += (N[k] - c[k]) * q; if (abs(wrap(N.y - c.y)) < .002 && abs(N.d - c.d) < .004) this.naar = null; }
    const ch = rig.ch; if (!ch?.er) return; if (ch.modus !== 'buiten') ch.zetModus('buiten'); const s = this._plek(); ch.sta(dt, a.beeld.w, s, { kijk: abs(c.y) < 1.5 ? [c.y * .95, c.p * .8] : null });
  }
  /** waar je staat: schuin voor je truck, met de zon opzij en de truck achter je. Je terrein is vlak, dus even hoog als de truck */
  _plek() {
    const { sim, beeld } = this.app, P = sim.P, z = beeld.sky.real; if (this.pl && this.pl.v === `${P.x},${P.y},${P.a}`) return this.pl; const zon = atan2(-z.z, z.x); let best = null; for (let k = -10; k <= 10; k++) { const a = P.a + k * .1, f = abs(abs(wrap(a - zon)) - .95) + abs(k) * .035; if (!best || f < best[0]) best = [f, a]; }
    const a = best[1], cx = P.x + cos(P.a) * 3.6, cy = P.y + sin(P.a) * 3.6, r = 3.9, x = cx + cos(a) * r, y = cy + sin(a) * r; return (this.pl = { x, y, z: P.z, a, v: `${P.x},${P.y},${P.a}` });
  }
  /** camera om de persoon; het paneel links telt mee, zodat je in het midden van de vrije ruimte staat */
  kijk(cam) {
    if (this.binnen) return; const c = this.cam, s = this._plek(), w = this.app.beeld.w, ch = this.app.beeld.rig.ch, H = ch?.er ? ch.hoogte() : 1.68, A = s.a + c.y, zt = s.z + c.t * H - (c.t > .95 ? .01 : 0), r = c.d * cos(c.p), X = s.x + cos(A) * r, Y = s.y + sin(A) * r, Z = max(s.z + .25, zt + c.d * sin(c.p)); cam.up.set(0, 1, 0); cam.position.set(w.sx(X), Z, w.sz(Y)); cam.lookAt(w.sx(s.x), zt, w.sz(s.y)); cam.fov = FOV; cam.near = .08; const f = tan(FOV * PI / 360), smal = innerWidth < 900, links = smal ? 0 : min(innerWidth * .6, 534);
    if (smal) cam.translateY(-c.d * f * .42); else cam.translateX(-c.d * f * cam.aspect * links / innerWidth); cam.updateMatrix(); cam.matrixWorld.copy(cam.matrix); cam.matrixWorldInverse.copy(cam.matrixWorld).invert(); cam.updateProjectionMatrix();
  }
  /** vast standpunt voor de pasfoto, en het vak in het beeld waar het hoofd dan staat: midden x, midden y, hoogte */
  voorFoto() { if (this.binnen) this.zicht('kop', true); this.cam = { y: .34, p: .02, d: 1.15, t: 1 }; this.naar = null; }
  vak(cv) { const links = innerWidth < 900 ? 0 : min(innerWidth * .6, 534), q = cv.height * .40 / (2 * 1.15 * tan(FOV * PI / 360)); return [cv.width * (.5 + links / innerWidth / 2), cv.height * (innerWidth < 900 ? .29 : .5) + q * .06, q]; }
  /** scherp op de persoon, de achtergrond zacht */
  get scherp() { return this.binnen ? null : { ver: this.cam.d, sterkte: .0034 / tan(FOV * PI / 360) * clamp(1.5 / this.cam.d, .35, 1.1) }; }

  // ---------- paneel ----------
  _knoppen() { this.ub[0].disabled = !this.oud.length; this.ub[1].disabled = !this.weer.length; }
  _vul() { if (!this.el) return; const f = document.activeElement?.dataset?.f, y = this.lijf.scrollTop; zet(this.lijf, this['_' + this.tab]()); this.lijf.scrollTop = y; if (f) this.lijf.querySelector(`[data-f="${CSS.escape(f)}"]`)?.focus({ preventScroll: true }); this._knoppen(); }
  /** plaatjes om uit te kiezen */
  _plaat(titel, L, nu, kies, f, k = '') { const id = 'm' + f; return h('fieldset.mk-plaat', { class: k }, titel ? h('legend', titel) : null, h('div', L.map(([w, n]) => h('label', { title: n }, h('input', { type: 'radio', name: id, checked: w === nu, 'data-f': f + w, onchange: () => this.doe(() => kies(w)) }), h('span', w ? h('img', { src: `${this.base}${w}.webp`, alt: '', width: 132, height: 132, loading: 'lazy' }) : h('i.niets', ikoon('kruis')), h('small', { class: k === 'gz' ? 'sr' : '' }, n)))))); }
  _schuif(n, lees, zetW, a, b, stap, toon, f, uit) { const op = h('output'), zie = () => tekst(op, toon(lees())), e = h('input', { type: 'range', min: a, max: b, step: stap, value: lees(), 'data-f': f, 'aria-valuetext': toon(lees()), oninput: () => { this.doe(() => zetW(+e.value), f); zie(); e.setAttribute('aria-valuetext', toon(lees())); }, onpointerdown: () => { this.groep = null; }, onblur: () => { this.groep = null; } }); zie(); return h('label.wp-schuif', h('span', n), op, e, uit ? h('small.mk-uit', h('span', uit[0]), h('span', uit[1])) : null); }
  _gezicht() {
    const m = this.m, L = Array.from({ length: GEZ[m.g] }, (_, i) => [m.g + (i + 1), `Gezicht ${i + 1}`]); return [this._keuze('Je bent', [['m', 'Man'], ['v', 'Vrouw']], m.g, g => { this.per[m.g] = kopie(this.m); const o = this.per[g]; this.m = o ? { ...o, nm: m.nm } : { ...m, g, a: g + '1', b: g + (g === 'm' ? '4' : '2'), k: .4, s: {}, huid: m.huid, h: '-', kl: '-', kb: '', kbr: '', ks: '', bd: '' }; }, 'geslacht'),
      h('p.dof', 'Meng twee gezichten tot jouw gezicht. Daarna pas je bij Trekken elk detail aan.'), this._plaat('Eerste gezicht', L, m.a, v => { this.m.a = v; }, 'ga', 'gz'), this._schuif('Op wie lijk je het meest?', () => this.m.k, v => { this.m.k = v; }, 0, 1, .01, v => v < .01 ? 'Helemaal eerste' : v > .99 ? 'Helemaal tweede' : `${pct(1 - v)} en ${pct(v)}`, 'meng', ['Eerste gezicht', 'Tweede gezicht']), this._plaat('Tweede gezicht', L, m.b, v => { this.m.b = v; }, 'gb', 'gz')];
  }
  _trek() { const m = this.m; return [h('div.rijtje', knop('Alles in het midden', () => this.doe(() => { this.m.s = {}; }), { k: 'stil', ik: 'undo', uit: !Object.keys(m.s).length })), h('div.mk-schuiven', SCHUIF.map(([k, n, l, r]) => this._schuif(n, () => this.m.s[k] || 0, v => { this.m.s[k] = v; }, -1, 1, .05, v => abs(v) < .03 ? 'Midden' : `${v > 0 ? r : l} ${pct(abs(v))}`, 's' + k)))]; }
  _huid() {
    const m = this.m, z = (n, k, t, u) => this._schuif(n, () => this.m[k], v => { this.m[k] = v; }, 0, k === 'wd' ? 1.4 : 1, .05, t || pct, k, u); return [this._kleur('Huidskleur', m.huid, v => { this.m.huid = v; }, { lijst: HUID.map((x, i) => [`Huid ${i + 1}`, x]), leeg: 'Zoals het gezicht' }), z('Lijnen en rimpels', 'rim', null, ['Glad', 'Doorleefd']), z('Rode wangen', 'blos'), z('Sproeten', 'spr'), m.g === 'v' ? z('Lippenstift', 'lip') : null,
      this._kleur('Oogkleur', m.oog, v => { this.m.oog = v; }, { lijst: OOGKL.map((x, i) => [['Blauw', 'Lichtblauw', 'Groen', 'Hazelnoot', 'Lichtbruin', 'Bruin', 'Donkerbruin', 'Grijs'][i], x]) }), z('Wenkbrauwen', 'wd', v => v < .1 ? 'Bijna geen' : v > 1.15 ? 'Extra dik' : pct(v)), this._kleur('Kleur van de wenkbrauwen', m.wk, v => { this.m.wk = v; }, { lijst: HAAR, leeg: 'Zoals je haar' })];
  }
  _haar() { const m = this.m, N = this.app.beeld.rig.ch?.P.b.haar || {}; return [this._plaat('', HAARST[m.g].map(k => [k, k ? N[k]?.naam || k : 'Kaal']), m.h, v => { this.m.h = v; }, 'h', 'hr'), m.h ? this._kleur('Haarkleur', m.hk, v => { this.m.hk = v; }, { lijst: HAAR }) : null, this._schuif('Grijs', () => this.m.gr, v => { this.m.gr = v; }, 0, 1, .05, v => v < .03 ? 'Niet' : pct(v), 'gr')]; }
  _baard() { const m = this.m, N = this.app.beeld.rig.ch?.P.b.baard || {}; if (m.g !== 'm') return [h('p.dof', 'Een baard kan alleen bij een mannengezicht.')]; return [this._plaat('', BAARDEN.map(k => [k, k ? N[k]?.naam || k : 'Glad']), m.bd, v => { this.m.bd = v; }, 'bd', 'hr'), m.bd ? [this._schuif('Hoe vol', () => this.m.bdik, v => { this.m.bdik = v; }, .2, 1, .05, pct, 'bdik'), this._kleur('Kleur', m.bk, v => { this.m.bk = v; }, { lijst: HAAR, leeg: 'Zoals je haar', f: 'bk' })] : null]; }
  _lijf() { return [this._schuif('Lengte', () => this.m.lang, v => { this.m.lang = v; }, -1, 1, .05, () => `${lengte(this.m)} cm`, 'lang', ['Klein', 'Groot']), this._schuif('Bouw', () => this.m.breed, v => { this.m.breed = v; }, -1, 1, .05, v => abs(v) < .03 ? 'Gemiddeld' : v < 0 ? `Slank ${pct(-v)}` : `Stevig ${pct(v)}`, 'breed', ['Slank', 'Stevig']), this._schuif('Buik', () => this.m.buik, v => { this.m.buik = v; }, 0, 1, .05, v => v < .03 ? 'Plat' : pct(v), 'buik', ['Plat', 'Vol'])]; }
  _kleren() { const m = this.m, N = this.app.beeld.rig.ch?.P.b.kleed || {}, K = (n, k) => this._kleur(n, m[k], v => { this.m[k] = v; }, { lijst: STOF, leeg: 'Eigen kleur van de kleding', f: k }); return [this._plaat('', KLEREN[m.g].map(k => [k, N[k]?.naam || k]), m.kl, v => { Object.assign(this.m, { kl: v }); }, 'kl', 'kd'), K('Kleur bovenkleding', 'kb'), K('Kleur broek', 'kbr'), K('Kleur schoenen', 'ks'), this._keuze('Je bedrijfsnaam', [['0', 'Niet'], ['1', 'Op de borst'], ['2', 'Borst en rug']], String(m.nm), v => { this.m.nm = +v; }, 'nm')]; }
}
const HAAR = HAARKL.map((x, i) => [['Zwart', 'Donkerbruin', 'Bruin', 'Kastanje', 'Middenbruin', 'Lichtbruin', 'Donkerblond', 'Blond', 'Lichtblond', 'Donkerrood', 'Rood', 'Grijs', 'Zilver', 'Wit', 'Blauw', 'Paars'][i], x]), STOF = STOFKL.map((x, i) => [['Zwart', 'Antraciet', 'Grijs', 'Wit', 'Marineblauw', 'Blauw', 'Lichtblauw', 'Groen', 'Olijfgroen', 'Bordeaux', 'Rood', 'Oranje', 'Geel', 'Bruin', 'Zand', 'Paars'][i], x]);
// kleurbolletjes en keuzeknoppen werken hetzelfde als in de werkplaats
Maker.prototype._kleur = Werkplaats.prototype._kleur; Maker.prototype._keuze = Werkplaats.prototype._keuze;

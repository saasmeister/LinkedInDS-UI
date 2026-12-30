// Truck NL. Start het spel en laat simulatie, beeld, geluid, besturing en schermen samenwerken.
import '@fontsource/overpass/latin-400.css';
import '@fontsource/overpass/latin-500.css';
import '@fontsource/overpass/latin-600.css';
import '@fontsource/overpass/latin-700.css';
import '@fontsource/overpass/latin-800.css';
import '@fontsource/overpass/latin-900.css';
import '@fontsource/overpass-mono/latin-400.css';
import '@fontsource/overpass-mono/latin-500.css';
import '@fontsource/overpass-mono/latin-700.css';
import './style.css';
import { h, zet, tekst, slaap, ikoon, knop, getal } from './dom.js';
import { Sim } from './sim.js';
import { Game } from './game.js';
import { Beeld, KWAL, U } from './beeld.js';
import { Geluid } from './audio.js';
import { Invoer, toets } from './invoer.js';
import { Hud } from './hud.js';
import { Dialogen } from './dialoog.js';
import { Kantoor } from './kantoor.js';
import { Werkplaats } from './werkplaats.js';
import { Maker } from './maker.js';
import { Klus } from './klus.js';
import { Klusbord } from './klusbord.js';
import { Regie } from './regie.js';
import { STAND } from './mensdata.js';
import { HUISSTIJL } from './stijlen.js';
import { schoon } from './pimpdata.js';
import { Menu } from './menu.js';
import { Obstakels } from './plek.js';
import { CAMS, ORB } from './rig.js';
import { OPEN } from './drive.js';
import { KLEUR, eur } from './econ.js';
import { OPLEG } from './poi.js';
const { min, max, abs, ceil, exp, round } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
/** de truck van het hoofdmenu */
const HUIS = { k: OPEN[0], kleur: KLEUR[0][1], kt: 'TR-00-NL', pimp: schoon(HUISSTIJL) };

const INST0 = { hulp: 1, makkelijk: true, noodrem: true, licht: true, raar: true, kwal: 'auto', fov: 62, mini: false, geluid: true, stem: true, vol: .8, tips: true, cam: 'cabine', cal: null, veeg: !globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches, diep: true, klap: !globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches };
const VERKEER = { laag: 60, middel: 90, hoog: 110, ultra: 130 }, HULP = ['uit', 'strook houden', 'automatisch rijden'], CAMNAAM = { cabine: 'Cabine', achter: 'Achter de truck', motorkap: 'Voor op de truck', wiel: 'Bij het wiel', langs: 'Langs de weg' };
const STIL = { gas: 0, brake: 0, steer: 0, direct: false };
/** kleine opslag zonder schijf: voor het menu, en als de browser opslag blokkeert */
const geheugen = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => { m.set(k, String(v)); }, removeItem: k => { m.delete(k); } }; };
const opslag = (() => { try { const s = window.localStorage; s.setItem('trucknl.test', '1'); s.removeItem('trucknl.test'); return s; } catch { return geheugen(); } })();
/** camera's die het hoofdmenu afwisselt */
const SHOTS = [{ cam: 'achter', y: 2.5, p: .06, d: 15 }, { cam: 'langs' }, { cam: 'achter', y: -.5, p: .16, d: 19 }];

class App {
  constructor() {
    this.wortel = document.getElementById('app'); this.cv = document.getElementById('beeld'); this.base = new URL(import.meta.env.BASE_URL, location.href).href;
    this.stand = 'laden'; this.bezig = false; this.toonkamer = false; this.stilNu = null; this.kl = 0; this.kijkY = 0; this.kijkP = 0; this.shot = 0; this.shotT = 0; this.foto = null; this.spr = null; this.sprT = 0;
    let i = {}; try { i = JSON.parse(opslag.getItem('trucknl.inst')) || {}; } catch { /* oude of kapotte instellingen */ } this.inst = { ...INST0, ...i };
    this.gd = h('div#gordijn', { hidden: true, role: 'status' }); this.wortel.append(this.gd);
  }

  // ---------- laden ----------
  async start() {
    const L = this._laadscherm(); try {
      this.beeld = new Beeld(this.cv, this.inst.kwal, this.inst.lager);
    } catch (e) { console.error(e); L.fout('Je browser kan dit 3D-beeld niet tonen', 'Gebruik een recente versie van Chrome, Edge, Firefox of Safari en zet hardwareversnelling aan.'); return; }
    try {
      const { beeld } = this, pj = fetch(this.base + 'partners.json').then(r => { if (!r.ok) throw new Error(`Bestand partners.json ontbreekt (${r.status})`); return r.json(); });
      this.geluid = new Geluid(); const los = opslag.getItem('trucknl.spel'); let firma = 'Truck NL'; try { firma = JSON.parse(los)?.bedrijf || firma; } catch { /* geen spel bewaard */ } this.firma = firma;
      const [partners] = await Promise.all([pj, beeld.laad(this.base, firma, (v, t) => L.stap(v * .78, t))]); this.partners = partners; this.poi = beeld.poi;
      OPLEG.forEach((n, i) => { if (n) beeld.liv.set(i, n); }); beeld.liv.plate(31, 'OX-41-NL'); beeld.liv.set(0, 'Truck NL', { bg: '#0a56a3', fg: '#ffffff', style: 1 });
      this.game = new Game({ poi: this.poi, partners, store: opslag }); if (this.game.heeft && this.game.laad_()) this._bij(this.game.s);
      this.demo = new Game({ poi: this.poi, partners, store: geheugen() }); this.demo.nieuw({ bedrijf: 'Truck NL', vest: max(0, this.poi.depots.findIndex(d => d.n === 'Utrecht')), truck: OPEN[0], kleur: KLEUR[0][1], polis: 'basis-wa' });
      const sim = this.sim = new Sim({ G: beeld.G, poi: this.poi, game: this.demo, cams: beeld.cams, traj: beeld.traj, cap: VERKEER[beeld.qn], names: OPLEG }); sim.eigenWeer = false; sim.obst = new Obstakels(beeld.G, sim.pk, () => beeld.w.ch.values()); beeld.koppel(sim);
      this.inv = this.invoer = new Invoer(this.cv, (a, m) => this.doe(a, m), () => this.vrij()); this.inv.cal = this.inst.cal; this.dlg = new Dialogen(this); this.hud = new Hud(this); this.hud.zie(false); this.kantoor = new Kantoor(this); this.menu = new Menu(this); this.wp = new Werkplaats(this); this.maker = new Maker(this); this.bord = new Klusbord(this); this.regie = new Regie(this); beeld.rig.pi.S.eigen = id => this.fotoVan(id);
      beeld.onTraag = () => { const K = Object.keys(KWAL), n = K.indexOf(beeld.qn); if (this.inst.kwal !== 'auto' || n < 1) return; this.inst.lager = beeld.advies = K[n - 1]; this.instellen('kwal'); this.hud.meld('info', `Beeldkwaliteit op ${KWAL[K[n - 1]].naam.toLowerCase()} gezet, zodat het soepel loopt`); };
      beeld.sky.thunder = d => this.geluid.speel('donder', clamp(1 - d / 6000, .08, 1)); beeld.onWeg = () => { this._veilig(); this._laadscherm().fout('Het beeld is gestopt', 'De videokaart gaf het op. Je spel is bewaard. Laad de pagina opnieuw om verder te rijden.'); };
      this.instellen(); L.stap(.8, 'Je truck klaarzetten'); await beeld.truck(HUIS); this._demo(); L.stap(.84, 'De A2 opbouwen'); await this._klaarzetten(v => L.stap(.84 + v * .15, 'De A2 opbouwen'), 'halfbewolkt'); L.stap(1, 'Klaar'); this._luister(); this._wie(this.game.s?.mens); this.stand = 'menu'; this.menu.toon(); requestAnimationFrame(this._lus); await slaap(60); L.weg();
    } catch (e) { console.error(e); L.fout('Het laden is niet gelukt', e.message || 'Onbekende fout'); }
  }
  /** hectometerpaal die oploopt tot 100,0 */
  _laadscherm() {
    const km = h('strong', '0,0'), t = h('p.laden-t', 'Truck NL starten'), b = h('div.laden-b', { role: 'progressbar', 'aria-label': 'Laden', 'aria-valuemin': 0, 'aria-valuemax': 100 }, h('i')), v = h('div.laden-v'), el = h('div.laden', h('div.hm', { 'aria-hidden': 'true' }, h('div', h('span.schild.a', 'A2'), h('b', 'Re')), km), t, b, v); this.wortel.append(el); let nu = 0;
    return { stap: (d, s) => { nu = max(nu, min(1, d)); tekst(km, (nu * 100).toFixed(1).replace('.', ',')); if (s) tekst(t, s); b.setAttribute('aria-valuenow', round(nu * 100)); b.firstChild.style.transform = `scaleX(${nu.toFixed(3)})`; }, fout: (k, u) => { el.classList.add('mis'); el.setAttribute('role', 'alert'); tekst(t, k); b.remove(); zet(v, h('p', u), knop('Opnieuw proberen', () => location.reload(), { k: 'blauw', focus: true })); v.querySelector('button').focus(); }, weg: () => { el.classList.add('weg'); setTimeout(() => el.remove(), 600); } };
  }
  /** bewaard spel van een oudere versie bijwerken */
  _bij(s) {
    for (const t of s.trucks) if (!OPEN.includes(t.k)) t.k = OPEN[0]; if (s.kaart === 2) return;
    // de wegenkaart is vernieuwd: elke truck naar zijn vestiging, of naar de dichtstbijzijnde weg als hij onderweg was
    const G = this.beeld.G; for (const t of s.trucks) {
      const p = t.pos, h = this.poi.depots[t.vest ?? s.vest[0].i] || this.poi.depots[0], mee = s.rit && t.id === s.act; t.pos = null; if (!p || !mee && Math.hypot(p.x - h.x, p.y - h.y) < 1500) continue;
      const L = G.near(p.x, p.y, 900).filter(q => !G.los[q.e] && !G.link[q.e] && !G.ro[q.e]).map(q => ({ ...q, k: q.d + (G.cls[q.e] < 2 ? 400 : 0) })).sort((a, b) => a.k - b.k), q = L[0]; if (!q) continue;
      const d = G.ow[q.e] || Math.cos(Math.atan2(q.ty, q.tx) - p.a) >= 0 ? 1 : -1, u = G.pos(q.e, q.s, G.laneLat(q.e, 0, q.s, d), {}); t.pos = { x: u.x, y: u.y, z: u.z, a: Math.atan2(u.ty * d, u.tx * d) };
    } if (s.doel && !'cd'.includes(s.doel[0])) s.doel = null; s.kaart = 2;
  }
  _luister() {
    const wek = () => { this.geluid.start(); }; addEventListener('pointerdown', wek); addEventListener('keydown', wek); addEventListener('resize', () => this._maat()); document.addEventListener('fullscreenchange', () => this._maat()); addEventListener('pagehide', () => this._veilig());
  }
  _maat() { if (this.bezig) return; this.beeld.maat(); this.nodig = true; }
  _veilig() { if (this.sim?.game === this.game && this.game?.s) this.sim.bewaar(); }

  // ---------- elke beeldstap ----------
  _lus = nu => { requestAnimationFrame(this._lus); const ms = this.tv ? nu - this.tv : 16; this.tv = nu; if (!this.hand) this.beeldje(clamp(ms / 1000, .001, .1), ms); };
  vrij() { return this.stand === 'rijden' && !this.dlg?.open && !this.bezig; }
  beeldje(dt, ms = 0) {
    const { sim, beeld, inv, geluid, rig = this.beeld.rig } = this; if (this.bezig || document.hidden || beeld.weg) return; const vrij = this.vrij(), in_ = inv.lees(dt); if (this.stilNu !== !vrij) { this.stilNu = !vrij; geluid.stil(!vrij); }
    if (vrij) { const f = this._traag(dt), dg = dt * f; beeld.weerNaar(sim); this._stap(dg, in_); this._bellen(); this._naKlap(dt); this._inHal(dt); if (!this.vrij()) { this._teken(dg); return; } this._kijk(dt); this._teken(dg); if (ms) beeld.meet(ms); this.hud.update(dt, sim, { spring: this._spr(dt), mini: this.inst.mini || rig.cam !== 'cabine' }); geluid.update(dt, sim, { binnen: rig.cam === 'cabine', wind: beeld.sky.w.wind, regen: beeld.sky.w.regen * (1 - beeld.tun), nat: beeld.sky.nat, ut: U.uT.value }); return; }
    if (this.stand === 'menu' || this.stand === 'nieuw') { if (this.maker.el) this._maak(dt); else if (this.toonkamer) { this._draai(dt); this._teken(dt, 'halfbewolkt', cam => this._opzij(cam)); } else if (this.menu.stap !== 1 || !this.menu.o) { beeld.weerNaar(sim); this._stap(dt, STIL); this._shot(dt); this._teken(dt, 'halfbewolkt'); } if (ms) beeld.meet(ms); return; }
    if (this.stand === 'maker') { if (this.maker.el) this._maak(dt); if (ms) beeld.meet(ms); return; }
    if (this.stand === 'klus') { this._klus(dt); if (ms) beeld.meet(ms); return; }
    if (this.stand === 'werkplaats') { this.wp.draai(dt); this._teken(dt, 'halfbewolkt', cam => this._opzij(cam)); if (ms) beeld.meet(ms); return; }
    if (this.nodig) this._teken(0); inv.muis();
  }
  _stap(dt, in_) { const { sim } = this; if (this.pronk && abs(sim.P.v) > .4) this._pronkUit(); const n = max(1, ceil(dt * 60 - .2)); if (this.inv.in.has('toeter')) sim.horn = max(sim.horn, .12); for (let i = 0; i < n; i++) { sim.step(dt / n, in_); if (sim.uit.length) { for (const m of sim.uit.splice(0)) this._bericht(m); if (this.dlg.open) break; } } if (this.al && !sim.L.pol) { this.al = false; this.hud.alarmeer(); } }
  // ---------- een harde klap ----------
  /** vertraagd en van buiten laten zien, daarna terug naar de eigen camera. m: {v snelheidsverschil, x, y, wat} */
  _inslag(m) {
    const { sim, beeld: { rig, G } } = this, P = sim.P, K = this.inslag, v = m.v * (m.wat === 'rail' ? 1.35 : 1); this._airbag(m); if (!this.inst.klap || v < 8 || this.stand !== 'rijden') return; if (K) { if (v > K.v * .8 && K.t > 1.2 && K.n < 3) { K.t = .6; K.n++; } return; } if (sim.t - (this.inslagT ?? -99) < 9) return; this.inslagT = sim.t;
    const c = Math.cos(P.a), s = Math.sin(P.a), kant = -(m.x - P.x) * s + (m.y - P.y) * c, L = m.wat === 'rail' ? [[17, 3.6, 1.1], [13, 5, 1.4], [21, 4.5, 1.3]] : [[10.5, 7.5, 1.5], [5.5, 9.5, 1.7], [14, 6.5, 1.5], [1, 9, 1.9], [8, 13, 2.2], [-4, 9, 2.4]]; let best = null; for (const z of m.wat === 'rail' ? [Math.sign(kant) || -1] : [1, -1]) for (const [f, l, h] of L) { const x = P.x + c * f - s * l * z, y = P.y + s * f + c * l * z, q = this._zicht(x, y, h, m) + (m.wat !== 'rail' && z * kant > .3 ? .4 : 0) - abs(f - 8) * .03; if (!best || q > best.q) best = { x, y, h, q, mee: m.wat === 'rail' ? .55 : .62, fov: m.wat === 'rail' ? 46 : 52 }; }
    this.inslag = { t: 0, v, n: 0, cam: rig.cam === 'klap' ? 'cabine' : rig.cam }; rig.inslag(best, m, P, G); this.hud.zie(false);
  }
  /** hoe vrij is het zicht vanaf deze plek op de klap? hoger is beter */
  _zicht(x, y, h_, m) {
    const { sim, beeld: { w, G } } = this, P = sim.P, D = Math.hypot(m.x - x, m.y - y); let q = 0; const in_ = (b, px, py, r) => { const dx = px - b.x, dy = py - b.y, c = Math.cos(b.a), s = Math.sin(b.a); return abs(dx * c + dy * s) < b.hl + r && abs(-dx * s + dy * c) < b.hw + r; }, gewicht = k => k === 'boom' ? .8 : k === 'gebouw' || k === 'oplegger' ? 4 : .25;
    for (const [fx, fy, r] of [[0, 0, 1.2], [P.v * .5, 0, 1], [P.v, 0, 1]]) { const px = x + Math.cos(P.a) * fx * .62, py = y + Math.sin(P.a) * fx * .62; for (const b of sim.obst?.boxes(px, py) || []) if (in_(b, px, py, r)) q -= gewicht(b.k) * (fx ? 1 : 2.5); void fy; }
    for (let d = 1; d < D - 2.6; d += 1) { const px = x + (m.x - x) * d / D, py = y + (m.y - y) * d / D; for (const b of sim.obst?.boxes(px, py) || []) if (in_(b, px, py, .15)) q -= gewicht(b.k) * .6; for (const v of sim.T.V) if (!v.wr && abs(v.x - px) < 9 && abs(v.y - py) < 9 && in_({ x: v.x, y: v.y, a: v.h, hl: v.art ? 6 : v.f, hw: v.w / 2 }, px, py, .5)) q -= d < 3 ? 2 : .8; }
    const g = w.grond(x, y) ?? G.ground(x, y), dz = g - P.z; q -= max(0, abs(dz) - .8) * 1.1; if (dz < -2.5) q -= 2; void h_; return q;
  }
  /** hoe snel de speltijd loopt: 1 is gewoon */
  _traag(dt) { const K = this.inslag; if (!K) return 1; K.t += dt; const t = K.t; if (t > 5.4) { this._inslagUit(); return 1; } const u = clamp((t - 2.1) / 1.5, 0, 1); return .15 + .85 * u * u * (3 - 2 * u); }
  _inslagUit() { const K = this.inslag; if (!K) return; this.inslag = null; const rig = this.beeld.rig; if (rig.cam === 'klap') { rig.cam = K.cam; rig.ca = rig.lc = null; } if (this.stand === 'rijden') this.hud.zie(true); }
  /** de airbag gaat af bij een flinke klap van voren */
  /** een fietser belt als je hem de pas afsnijdt */
  _bellen() { const { V, P } = this.sim; for (const q of V.ge) { const d = Math.hypot(q.x - P.x, q.y - P.y); if (d < 45) this.geluid.speel('bel', Math.exp(-d / 14) * (this.beeld.rig.cam === 'cabine' ? .6 : 1)); } V.ge.length = 0; }
  _airbag(m) { const P = this.sim.P, t = this.game.truck; if (t.bag || m.v < 7 || m.wat === 'rail' || (m.x - P.x) * Math.cos(P.a) + (m.y - P.y) * Math.sin(P.a) < 3.2) return; t.bag = 1; this.beeld.rig.airbag(true, true); this.geluid.speel('airbag'); }
  /** schade pas laten zien als alles stilstaat */
  _naKlap(dt) {
    const m = this.klapM; if (!m || this.inslag || this.dlg.open) return; const { sim } = this; m.w = (m.w || 0) + dt; if (!sim.stil || sim.W.mee && m.w < 14) { if (m.w > 90 || Math.hypot(sim.P.x - m.x, sim.P.y - m.y) > 300) this.klapM = null; return; } if ((m.r = (m.r || 0) + dt) < .7) return; this.klapM = null; this._veilig(); this.dlg.schade(m);
  }
  /** 112: hulpdiensten komen erbij. Kan de truck niet verder, dan staat er ook een berger */
  async hulp() {
    const { sim, beeld: { rig }, hud, geluid } = this; if (this.bezig) return; let u = null; this._inslagUit(); await this.gordijn('Hulpdiensten onderweg', () => { u = sim.hulp(); Object.assign(rig.orb, { y: 2.45, p: .30, d: 27 }); rig.cam = 'achter'; rig.ca = null; }); if (!u) return; geluid.speel('sirene'); if (u.berg) hud.meld('politie', 'De politie zet de weg af en de berger staat klaar', { s: 9 }); else { hud.meld('politie', 'De politie heeft je verklaring opgenomen. Je kunt voorzichtig verder rijden', { s: 9 }); rig.cam = this.inst.cam; }
  }
  /** truck laten meenemen en op de vestiging de schade afhandelen */
  async bergen() { const { sim, beeld, game: g } = this; if (this.bezig) return; let r = null; await this.gordijn('De berger brengt je truck naar huis', async () => { r = sim.berging(); const t = g.truck; await beeld.truck(t); beeld.rig.cam = this.inst.cam; beeld.rig.ca = null; Object.assign(beeld.rig.orb, { y: 2.5, p: .16, d: 17 }); beeld.rig.cam = 'achter'; }); this.klapM = null; if (r) this.dlg.berging(r); }

  _maak(dt) { const m = this.maker; m.draai(dt); this._teken(dt, 'halfbewolkt', cam => m.kijk(cam), m.scherp); }
  _teken(dt, weer, kijk, scherp) { const o = { weer, kijk, scherp }, f = this.foto; if (f) { this.foto = null; o.foto = f; } this.beeld.teken(dt, this.sim, o); this.nodig = false; if (f) f.klaar(); }
  _spr(dt) { if ((this.sprT -= dt) <= 0) { this.sprT = .25; this.spr = this.sim.kanSpringen(); } return this.spr; }
  /** rondkijken met muis, toetsen of de rechterstick */
  _kijk(dt) {
    const { inv, inst } = this, rig = this.beeld.rig, P = this.sim.P, L = rig.look, I = inv.in, [dx, dy, wiel] = inv.muis(), zij = I.has('kijkl') ? 1.15 : I.has('kijkr') ? -1.15 : 0;
    if (rig.cam === 'cabine') { this.kijkY = clamp(this.kijkY - dx * .0034, -2.2, 2.2); this.kijkP = clamp(this.kijkP - dy * .0026, -.75, .6); if (inv.sleep === null && inv.kijkT > 1.8) { const f = exp(-dt * 3); this.kijkY *= f; this.kijkP *= f; } L.ty = zij || this.kijkY - (abs(this.kijkY) < .1 ? P.st * .12 : 0); L.tp = zij ? 0 : this.kijkP; if (wiel) { rig.fov = inst.fov = clamp(inst.fov + wiel * 2, 45, 80); clearTimeout(this.fovT); this.fovT = setTimeout(() => this.instBewaar(), 800); } }
    else { const o = rig.orb; o.y -= dx * .0052; o.p = clamp(o.p + dy * .0036, .02, 1.3); o.d = clamp(o.d * (1 + wiel * .09), this.pronk ? 4.5 : 9, 60); if (P.v > 3 && inv.sleep === null && inv.kijkT > 6) { const q = Math.atan2(Math.sin(o.y), Math.cos(o.y)); o.y = q * exp(-dt * .9); } L.ty = zij; L.tp = 0; }
  }
  _shot(dt) { const rig = this.beeld.rig; if ((this.shotT -= dt) <= 0) { this.shotT = 14; const s = SHOTS[this.shot++ % SHOTS.length]; rig.cam = s.cam; rig.ca = rig.lc = null; if (s.d) Object.assign(rig.orb, { y: s.y, p: s.p, d: s.d }); rig.look.ty = rig.look.tp = rig.look.y = rig.look.p = 0; } this.inv.muis(); }
  /** truck in de showroom langzaam laten draaien, of slepen */
  _draai(dt) { const { inv } = this, rig = this.beeld.rig, o = rig.orb, [dx, dy, wiel] = inv.muis(); if (rig.cam === 'cabine') { this.kijkY = clamp(this.kijkY - dx * .0034, -2.4, 2.4); this.kijkP = clamp(this.kijkP - dy * .0026, -.75, .6); rig.look.ty = this.kijkY; rig.look.tp = this.kijkP; return; } o.y -= dx * .006; o.p = clamp(o.p + dy * .004, .02, .8); o.d = clamp(o.d * (1 + wiel * .08), 9, 26); if (inv.sleep === null && inv.kijkT > 3) o.y += dt * .11; }
  /** ruimte voor het paneel links: truck naar rechts schuiven */
  _opzij(cam) { const smal = innerWidth < 900; if (this.beeld.rig.cam === 'cabine' || smal && this.stand !== 'werkplaats') return; if (smal) cam.translateY(-this.beeld.rig.orb.d * .21); else cam.translateX(-this.beeld.rig.orb.d * .13); cam.updateMatrix(); cam.matrixWorld.copy(cam.matrix); cam.matrixWorldInverse.copy(cam.matrixWorld).invert(); }

  // ---------- meldingen uit de simulatie ----------
  _bericht(m) {
    const { hud, geluid, dlg, beeld, sim } = this; if (m.t === 'liv') { beeld.liv.set(m.i, m.txt); return; } if (this.stand === 'klus') { if (m.t !== 'snd' && m.t !== 'geld') this.later.push(m); return; } if (this.stand !== 'rijden') return;
    switch (m.t) {
      case 'snd': geluid.speel(m.txt); break;
      case 'boete': if (m.flits) { hud.flitsen(); geluid.speel('flits'); const c = h('canvas', { width: 360, height: 240, role: 'img', 'aria-label': 'Foto van de flitspaal' }); this.foto = { canvas: c, klaar: () => hud.boete(m.b, c) }; } else { geluid.speel('papier'); hud.boete(m.b); } break;
      case 'inslag': this._inslag(m); break; case 'omver': break;
      case 'dreun': { const P = sim.P, dx = m.x - P.x, dy = m.y - P.y; geluid.klap(m, beeld.rig.cam === 'cabine', !!this.inslag, m.mee ? 0 : (dx * Math.sin(P.a) - dy * Math.cos(P.a)) / 14); break; }
      case 'schade': if (m.wat !== 'zwaar') geluid.klap({ k: clamp((m.sev || .02) * 1.6, .1, .8), wat: m.wat, mee: 1 }, beeld.rig.cam === 'cabine'); if (m.sev >= .1) { if (!this.klapM || m.sev >= this.klapM.sev) this.klapM = { ...m, x: sim.P.x, y: sim.P.y }; if (!sim.stil) hud.meld('schade', `${m.txt}. Zet je truck stil`); } else hud.meld('schade', m.txt); break;
      case 'politie': this.al = true; geluid.speel('waarsch'); hud.alarmeer('Volgen, politie', 'Zet je truck veilig aan de kant en stop'); break;
      case 'controle': this.al = false; hud.alarmeer(); dlg.controle(m); break;
      case 'niveau': geluid.speel('niveau'); dlg.niveau(m); break;
      case 'waarsch': geluid.speel('waarsch'); hud.meld('waarsch', m.txt, m.pech ? { s: 25, actie: ['Pechhulp', () => dlg.pech(m.pech)] } : {}); break;
      case 'koppel': geluid.speel('koppel'); hud.meld('koppel', m.txt); break;
      default: if (m.t === 'goed' || m.t === 'geld') geluid.speel(m.t === 'geld' ? 'munt' : 'goed'); hud.meld(m.t, m.txt, { xp: m.xp });
    }
  }
  fout(t) { this.geluid.speel('waarsch'); this.hud.meld('fout', t, { ik: 'kruis' }); }

  // ---------- knoppen ----------
  /** voert een handeling uit; geeft terug of er iets gebeurde */
  doe(a, menu) {
    const { sim, dlg } = this; if (this.stand === 'laden' || this.bezig) return false; if (a === 'verborgen') { this._veilig(); if (this.vrij()) this.pauze(); return true; }
    if (this.stand === 'klus') { if (a === 'pauze' || a === 'spring') { this.klusOver(); return true; } return false; }
    if (menu || !this.vrij()) { if (dlg.open) return a === 'pauze' ? dlg.sluit() : false; if (this.stand === 'kantoor') { if (a === 'pauze' || a === 'kaart' && this.kantoor.tab === 'kaart') { this.kantoorDicht(); return true; } if (a === 'kaart') { this.kantoor.open('kaart'); return true; } return false; } if (this.stand === 'werkplaats') return a === 'pauze' && this.wp.terug(); if (this.maker.el) return a === 'pauze' && this.maker.terug(); if (this.stand === 'nieuw' || this.stand === 'menu') return a === 'pauze' && this.menu.terug(); return false; }
    if (/^camera\d$/.test(a)) { this.camera(CAMS[+a[6] - 1]); return true; }
    switch (a) {
      case 'actie': this.actie(); break; case 'kantoor': this.kantoorOpen(); break; case 'kaart': this.kantoorOpen('kaart'); break; case 'camera': this.camera(CAMS[(CAMS.indexOf(this.beeld.rig.cam) + 1) % CAMS.length]); break;
      case 'ril': sim.richting(1); break; case 'rir': sim.richting(2); break; case 'alarm': sim.richting(3); break; case 'lampen': sim.lamp(); this.hud.meld('info', ['Lampen uit', 'Dagrijlicht', 'Dimlicht', 'Groot licht'][sim.li], { s: 2 }); break; case 'toeter': sim.toeter(); break;
      case 'cruise': sim.cruise(0); break; case 'plus': sim.cruise(1); break; case 'min': sim.cruise(-1); break; case 'retm': sim.retarder(-1); break; case 'retp': sim.retarder(1); break; case 'motor': sim.motor(); break; case 'handrem': sim.handrem(); break; case 'achteruit': sim.achteruit(); break;
      case 'spring': this.spring(); break; case 'hulp': this.inst.hulp = (this.inst.hulp + 1) % 3; this.instellen('hulp'); this.hud.meld('info', `Rijhulp: ${HULP[this.inst.hulp]}${this.inst.hulp > 1 && !this.sim.rt ? '. Kies eerst een rit of bestemming' : ''}`, { ik: 'regel' }); break; case 'pauze': this.pauze(); break; default: return false;
    } return true;
  }
  /** je nieuwe truck van buiten bekijken; zodra je wegrijdt weer de gewone camera */
  _pronkUit() { if (!this.pronk) return; this.pronk = false; const rig = this.beeld.rig; rig.cam = this.inst.cam; rig.ca = null; Object.assign(rig.orb, ORB); this.kijkY = this.kijkP = 0; }
  camera(k) { if (!CAMS.includes(k)) return; this._pronkUit(); this._inslagUit(); const rig = this.beeld.rig; if (rig.cam !== k) this.hud.meld('info', CAMNAAM[k], { s: 1.2 }); rig.cam = k; rig.lc = null; this.kijkY = this.kijkP = 0; if (k === 'langs') return; this.inst.cam = k; this.instBewaar(); }
  /** E: het belangrijkste wat je hier kunt doen, of kiezen als er meer is */
  actie() {
    const { sim, dlg } = this, L = sim.akt; if (!L.length || sim.L.pol) return; if (!sim.stil) { this.hud.meld('info', 'Zet je truck eerst stil'); return; } if (L.length === 1) { this._actie(L[0]); return; }
    const IK = { laden: 'rit', lossen: 'rit', tank: 'tank', rust: 'bed', vest: 'bedrijf', was: 'was', band: 'band', dealer: 'truck', verz: 'polis' }, titel = sim.bij?.n && sim.bij.n !== 'Tankstation' ? sim.bij.n : 'Wat wil je doen?';
    const kies = (a, i) => h('button.keuze', { type: 'button', autofocus: !i, onclick: () => { d.dicht(); this._actie(a); } }, ikoon(IK[a.k] || 'pijl'), h('div', h('b', a.txt)), ikoon('pijl')), d = dlg.toon(titel, h('div.keuzes', L.map(kies)), { klas: 'klein' });
  }
  async _actie(a) {
    const { sim, dlg } = this; let u = null; switch (a.k) {
      case 'hulp': this.klapM = null; await this.hulp(); break; case 'berg': await this.bergen(); break; case 'herstel': dlg.berging({ nog: 1 }); break;
      case 'laden': await this.gordijn('Laden', () => { u = sim.laden(); }, { kort: true }); if (u) { this.geluid.speel('koppel'); dlg.vrachtbrief(u); } break;
      case 'lossen': await this.gordijn('Lossen', () => { u = sim.lossen(); }, { kort: true }); if (u) { this.geluid.speel('munt'); dlg.afrekening(u); } break;
      case 'tank': dlg.tanken(a.q); break; case 'rust': dlg.rusten(); break; case 'vest': dlg.vestiging(a.q, a.eigen); break; case 'was': dlg.wassen(a.q); break; case 'band': dlg.banden({ band: true, q: a.q }); break; case 'dealer': dlg.dealer(a.q); break; case 'verz': dlg.verzekeraar(); break;
    }
  }
  pauze() {
    const { dlg } = this, d = dlg.toon('Pauze', h('div.pauze', knop('Verder rijden', () => d.dicht(), { k: 'groen groot', focus: true, ik: 'rit' }), knop('Kantoor', () => { d.dicht(); this.kantoorOpen(); }, { ik: 'bedrijf' }), knop('Instellingen en toetsen', () => { d.dicht(); this.kantoorOpen('regel'); }, { ik: 'regel' }), knop('Volledig scherm', () => this.volScherm(), { ik: 'kaart' }), knop('Zet me terug op de weg', () => { d.dicht(); this.gordijn('Even geduld', () => { if (!this.sim.terugzetten()) this.fout('Er is hier geen weg in de buurt'); }); }, { ik: 'weg', titel: 'Voor als je vastzit' }), knop('Naar het hoofdmenu', () => { d.dicht(); this.naarMenu(); }, { ik: 'vlag' }))); return d;
  }
  async spring() { const r = this.sim.spring(); if (typeof r === 'string') { this.fout(r); return; } await this.gordijn(`${round(r.km)} km verder`); if (r.ex > 60) this.hud.meld('radio', `Je stond ${round(r.ex / 60)} minuten in de file`); }

  // ---------- scherm dicht, iets verplaatsen, scherm open ----------
  async gordijn(t, f, o = {}) {
    if (this.bezig) return; this.bezig = true; this.inv.leeg(); this.geluid.stil(true); this.stilNu = true; const g = this.gd, b = h('i'); zet(g, t ? h('p', t) : null, o.kort ? null : h('div.laden-b', b)); g.hidden = false; void g.offsetWidth; g.classList.add('dicht'); await slaap(240);
    try { await f?.(); if (o.kort) { await this.beeld.hemel(this.sim.game, o.weer); this._warm(o.weer, 2); } else await this._klaarzetten(v => { b.style.transform = `scaleX(${v.toFixed(3)})`; }, o.weer); } finally { this.bezig = false; this.tv = 0; }
    g.classList.remove('dicht'); setTimeout(() => { if (!this.bezig) g.hidden = true; }, 320); if (this.stand === 'rijden' && !this.dlg.open) this.cv.focus({ preventScroll: true });
  }
  /** de wereld rond de truck laden, het weer zetten en het verkeer laten rijden */
  async _klaarzetten(stap, weer) { const { beeld, sim } = this, P = sim.P; await beeld.haal(P.x, P.y, P.z, stap); await beeld.hemel(sim.game, weer); beeld.weerNaar(sim); sim._ctx(); if (!sim.T.V.length) sim.T.fill(sim.c); const g = beeld.wrak?.gaten; g?.warm(true); this._warm(weer, 1); g?.warm(false); this._warm(weer, 2); }
  _warm(weer, n) { for (let i = 0; i < n; i++) this._teken(.016, weer, this.toonkamer ? cam => this._opzij(cam) : undefined); }
  // ---------- werk aan je truck ----------
  /** sta je op de streep in een hal, dan komt het scherm vanzelf één keer tevoorschijn */
  _inHal(dt) {
    const { sim, regie } = this, H = sim.hal; regie.rijden(); if (!H.in) this.halG = null; if (!H.goed || H.klaar || !sim.stil || this.halG === H.q) { this.halT = 0; return; } if ((this.halT = (this.halT || 0) + dt) < .8) return; this.halT = 0; this.halG = H.q; const a = sim.akt.find(a => a.q === H.q && a.binnen); if (a) this._actie(a).then(() => { const d = this.dlg.L[this.dlg.L.length - 1]; if (d) { const f = d.o.bijSluiten; d.o.bijSluiten = r => { f?.(r); if (this.stand === 'rijden') H.klaar = true; }; } });
  }
  /** truck op de streep laten zetten */
  async binnen(q) { this.dlg.alles(); await this.gordijn('Je truck wordt binnengezet', () => { this.sim.parkeer(q); this.halG = q; }); const a = this.sim.akt.find(a => a.q === q && a.binnen !== undefined); if (a) this._actie(a); }
  /** een klus die je ziet gebeuren. o: zie klus.js; q: tankstation, dan komt de truck eerst netjes naast de pomp */
  async klus(o, q) {
    if (this.bezig || this.stand !== 'rijden') return; const { sim, regie, hud } = this; this.dlg.alles(); sim.hal.klaar = false; this._pronkUit(); this._inslagUit(); this.later = []; hud.zie(false); this.inv.leeg(); const k = new Klus(this.game, o); if (q) await this.gordijn('', async () => { sim.parkeer(q); await regie.open(k); }, { kort: true }); else { this.bezig = true; try { await regie.open(k); } finally { this.bezig = false; } } this.k = k; this.stand = 'klus'; this.bord.open(k, () => this.klusOver()); this.tv = 0; this.cv.focus({ preventScroll: true });
  }
  _klus(dt) { const k = this.k, { geluid, beeld: { rig, sky }, sim } = this; if (!k) return; this.inv.muis(); const door = k.stap(dt); if (k.klaar) this.geluid.speel(k.klaar.fout ? 'waarsch' : 'goed'); if (!door) { this._klusUit(); return; } this.regie.stap(dt); this.bord.stap(); { const O = sim.opt, m = O.makkelijk; O.makkelijk = false; this._stap(dt, STIL); O.makkelijk = m; } /* de hulp start anders de motor weer */ this._teken(dt); geluid.stil(false); this.stilNu = false; geluid.update(dt, sim, { binnen: rig.cam === 'cabine', wind: 0, regen: 0, nat: sky.nat, ut: U.uT.value }); }
  /** meteen naar het eind: alles wordt afgemaakt en geboekt */
  async klusOver() { const k = this.k; if (!k || this.bezig || this.stand !== 'klus') return; await this.gordijn('', () => { k.overslaan(); this._klusUit(); }, { kort: true }); }
  _klusUit() {
    const k = this.k, { hud, regie } = this; this.k = null; this.stand = 'rijden'; this.bord.dicht(); regie.dicht(); hud.zie(true); const af = k.werk.filter(w => !w.fout), mis = k.werk.filter(w => w.fout); if (af.length) { this.geluid.speel('munt'); hud.meld('geld', k.soort === 'tank' ? `${round(af[0].r?.l ?? af[0].maat)} liter getankt voor ${eur(af[0].r?.n ?? af[0].prijs)}` : `${k.soort === 'was' ? this.game.truck.vuil < .05 ? 'Je truck glimt weer' : 'Je truck is een stuk schoner' : af.length > 1 ? `${af.length} klussen klaar` : `${af[0].naam}: klaar`}. ${k.betaald ? 'Betaald: ' + eur(k.betaald) : ''}`); } for (const w of mis) this.fout(`${w.naam}: ${w.fout}`); this.naTijd(); for (const m of this.later.splice(0)) this._bericht(m); this.tv = 0; if (!this.dlg.open) this.cv.focus({ preventScroll: true });
  }
  /** tijd vooruit na werkplaats, tanken of een cursus */
  naTijd() { const { sim, beeld } = this, t = sim.game.s.t; sim._plek(); this.bewaar(); if (abs(t - (this.tH || 0)) > .4) { beeld.hemel(sim.game); this.nodig = true; } this.tH = t; }
  slaap(u) { const lang = u > 5; return this.gordijn(lang ? 'Slapen' : 'Pauze', () => { this.sim.rust(u); }, { kort: true }).then(() => { this.hud.meld('goed', lang ? 'Uitgeslapen. Je mag weer 9 uur rijden' : 'Je mag weer 4,5 uur rijden', { ik: 'klok' }); }); }

  // ---------- menu, showroom, beginnen ----------
  _demo() {
    const { sim, demo: g, beeld } = this, s = g.s; s.t = 117 * 24 + 19.4; s.rit = null; s.doel = null; s.tacho = { rij: 0, pauze: 0, deel: 0, dag: 0, dienst: s.t }; const t = g.truck; t.fuel = 700; t.vuil = .06; t.pos = null; sim.game = g; Object.assign(sim.opt, { hulp: 2, makkelijk: true, noodrem: true, licht: true, raar: 0 }); sim.start(); const G = beeld.G, P = sim.P; P.attach('curtain', 14000); P.tr.liv = 0;
    const L = G.near(129500, 462000, 1200).filter(q => G.cls[q.e] === 0 && !G.link[q.e] && !q.f).sort((a, b) => a.d - b.d), c = L[0]; if (c) sim._opWeg(c.e, c.s, G.ow[c.e] ? 1 : c.lat > 0 ? 1 : -1, 22); const C = sim.pk.C.map(q => [Math.hypot(q.x - P.x, q.y - P.y), q]).sort((a, b) => b[0] - a[0]); for (const [, q] of C.slice(0, 6)) if (sim.naar(q)) break; sim.T.clear(); sim._ctx(); this.shotT = 0; this.shot = 0;
  }
  async toonkamerOpen(o) { this.stand = 'nieuw'; await this.gordijn('', async () => { this.toonkamer = true; const { sim, demo: g, beeld } = this, s = g.s, t = g.truck; s.t = 117 * 24 + 18.6; s.vest[0].i = t.vest = o.vest; t.pos = null; t.vuil = 0; Object.assign(t, { k: o.truck, kleur: o.kleur, pimp: null }); sim.game = g; sim.start(); sim.li = 1; await beeld.truck(t); this._wie(o.mens, o.bedrijf); this.toonBinnen(false); sim.T.clear(); }, { weer: 'halfbewolkt' }); }
  /** je chauffeur in de truck zetten. Lukt dat niet, dan rijd je gewoon door */
  _wie(mens, naam) { return this.beeld.chauffeur(mens || STAND, naam || 'Truck NL').then(ok => { if (ok && this.stand !== 'werkplaats' && !this.maker.el) this.beeld.rig.ch.zetModus('stoel'); }).catch(e => console.error('chauffeur', e)); }
  async toonkamerDicht() { if (!this.toonkamer) { this.stand = 'menu'; return; } await this.gordijn('', async () => { this.toonkamer = false; await this.beeld.truck(HUIS); this._demo(); }, { weer: 'halfbewolkt' }); if (!this.menu.o) this.stand = 'menu'; }
  toonTruck(o) { const t = this.demo.truck; Object.assign(t, { k: o.truck, kleur: o.kleur }); return this.beeld.truck(t); }
  toonBinnen(aan) { const rig = this.beeld.rig; rig.cam = aan ? 'cabine' : 'achter'; rig.fov = 66; rig.ca = null; this.kijkY = this.kijkP = 0; rig.look.ty = rig.look.tp = rig.look.y = rig.look.p = 0; Object.assign(rig.orb, { y: 2.62, p: .10, d: 14.5 }); }
  async begin(o) { this.game.nieuw({ ...o, naam: o.naam || 'Chauffeur' }); this.fotoRuim(new Set()); this.kiekWeg(this.game.truck.id); if (!o.mens) opslag.removeItem('trucknl.pas'); this.menu.o = null; await this._speel(); this._welkom(); }
  async verder() { await this._speel(); if (this.inst.tips) this._tips(); if (!this.game.s.mens) this.hud.meld('info', 'Nieuw: maak je eigen chauffeur', { s: 14, ik: 'mens', actie: ['Maken', () => { this.kantoorOpen('bedrijf'); this.makerOpen(); }] }); }
  async _speel(titel = 'Naar je truck') {
    const g = this.game, s = g.s, t = g.truck, { beeld, sim } = this; this.menu.weg(); await this.gordijn(titel, async () => { this.toonkamer = false; this.stand = 'rijden'; sim.game = g; this.instellen(); beeld.liv.set(0, s.bedrijf); if (this.firma !== s.bedrijf) { this.firma = s.bedrijf; beeld.w.firm(s.bedrijf); } sim.start(); for (const m of sim.uit.splice(0)) this._bericht(m); await Promise.all([beeld.truck(t), Promise.race([this._wie(s.mens, s.bedrijf), slaap(9000)])]); const rig = beeld.rig; rig.cam = this.inst.cam; rig.fov = this.inst.fov; Object.assign(rig.orb, ORB); this.kijkY = this.kijkP = 0; sim.T.clear(); }); this.tH = s.t; this.hud.t = 0; this.hud.update(.1, sim, { spring: null, mini: this.inst.mini || beeld.rig.cam !== 'cabine' }); this.hud.zie(true); this.bewaar();
  }
  _welkom() {
    const s = this.game.s, d = this.dlg.toon(`Je truck staat klaar in ${this.poi.depots[s.vest[0].i].n}`, [h('p', `${s.bedrijf} is begonnen. Kies in je kantoor een rit: je haalt de lading op bij de klant en brengt hem op tijd weg.`), h('p.dof', `Rustig rijden, op tijd zijn en je houden aan de regels levert het meeste op. Je mag 80 km per uur met een vrachtwagen.`), h('div.dlg-v', knop('Eerst rondkijken', () => { d.dicht(); this._tips(); }, { k: 'stil' }), knop('Rit kiezen', () => { d.dicht(); this.kantoorOpen('ritten'); }, { k: 'groen', focus: true, ik: 'rit' }))], { klas: 'klein' });
  }
  _tips() { this.hud.toonTips([[['W', 'S'], 'Gas geven en remmen. Sta je stil, druk S dan opnieuw in voor achteruit'], [['A', 'D'], 'Sturen'], [[toets('actie')], 'Laden, lossen, tanken en meer'], [[toets('kantoor')], 'Kantoor: ritten, trucks en geld'], [[toets('kaart')], 'Kaart van Nederland'], [[toets('camera')], 'Andere camera. Sleep met de muis om rond te kijken'], [[toets('hulp')], 'Rijhulp: uit, strook houden of automatisch rijden'], [[toets('pauze')], 'Pauze']]); }
  async naarMenu() { this._veilig(); this.kantoor.sluit(); this.hud.zie(false); this.hud.alarmeer(); this.al = false; this.stand = 'menu'; this._wie(this.game.s?.mens); await this.gordijn('', async () => { await this.beeld.truck(HUIS); this.beeld.liv.set(0, 'Truck NL', { bg: '#0a56a3', fg: '#ffffff', style: 1 }); this._demo(); }, { weer: 'halfbewolkt' }); this.menu.toon(); }
  wis() { this.sim.game = this.demo; this.game.wis(); this.naarMenu(); }

  // ---------- kantoor ----------
  kantoorOpen(tab) { if (this.bezig || this.stand !== 'rijden' && this.stand !== 'kantoor') return; this.stand = 'kantoor'; this.inv.leeg(); this.hud.geenTip?.(); this.hud.zie(false); this.kantoor.open(tab || this.kantoor.tab); }
  kantoorDicht() { if (this.stand !== 'kantoor') return; this.kantoor.sluit(); this.stand = 'rijden'; this.hud.zie(true); this.naTijd(); this.cv.focus({ preventScroll: true }); if (this.inst.tips && this.hud.tips.hidden) this._tips(); }
  koopDialoog(k, klaar) { return this.dlg.koop(k, klaar); }
  async wissel(id) { const { sim, game: g, beeld } = this; sim.onthoud(); const r = g.wissel(id); if (typeof r === 'string') { this.fout(r); return; } this.kantoor.sluit(); this.stand = 'rijden'; await this.gordijn('Naar je andere truck', async () => { sim.start(); const t = g.truck; await beeld.truck(t); sim.T.clear(); }); this.hud.zie(true); this.bewaar(); }
  /** achtergrond uitzetten zolang er een dialoog open is */
  naDialoog() { const L = this.dlg.L, top = L[L.length - 1]?.wrap; for (const e of this.wortel.children) if (e !== this.gd && e !== this.hud.el) e.inert = !!top && e !== top; if (!top && this.stand === 'rijden' && !this.bezig) { this.tv = 0; this.cv.focus({ preventScroll: true }); } }

  // ---------- jezelf maken ----------
  /** vanuit het kantoor: je staat naast je eigen truck op je terrein, het echte spel wacht */
  async makerOpen() {
    const g = this.game, s = g.s, t = g.truck; if (this.bezig || this.stand !== 'kantoor') return; this._veilig(); this.liVoor = this.sim.li; this.kantoor.sluit(); this.stand = 'maker'; await this.gordijn('Even omkleden', async () => { this.toonkamer = true; const { sim, demo: d, beeld } = this, q = d.truck; d.s.t = 117 * 24 + 17.6; d.s.vest[0].i = q.vest = t.vest ?? s.vest[0].i; q.pos = null; q.vuil = 0; Object.assign(q, { k: t.k, kleur: t.kleur, kt: t.kt, pimp: t.pimp || null }); sim.game = d; sim.start(); sim.li = 1; await Promise.all([beeld.truck(q), beeld.chauffeur(s.mens || STAND, s.bedrijf, 40)]); this.toonBinnen(false); sim.T.clear(); }, { weer: 'halfbewolkt' });
    this.maker.open({ mens: s.mens || STAND, naam: s.bedrijf, vraag: true, klaar: m => { s.mens = m; this._makerDicht(true); }, terug: () => this._makerDicht(false) });
  }
  /** pasfoto van jezelf: voor je kaart in het kantoor */
  pasfoto(m) {
    try { m.voorFoto(); for (let i = 0; i < 4; i++) this._maak(.016); const { cv } = this, [mx, my, q] = m.vak(cv), o = document.createElement('canvas'), W = 192, H = 240; o.width = W; o.height = H; const x = o.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(cv, mx - q * W / H / 2, my - q / 2, q * W / H, q, 0, 0, W, H); let u = o.toDataURL('image/webp', .86); if (!u.startsWith('data:image/webp')) u = o.toDataURL('image/jpeg', .86); opslag.setItem('trucknl.pas', u); } catch { /* geen plek of geen beeld: dan zonder foto */ }
  }
  pasVan() { return this.game.s?.mens ? opslag.getItem('trucknl.pas') : null; }
  async _makerDicht(nieuw) { this.sim.li = this.liVoor ?? 0; const { look } = this.beeld.rig; look.y = look.p = look.ty = look.tp = 0; Object.assign(this.demo.truck, { pimp: null, kt: HUIS.kt }); await this._speel('Naar je truck'); if (!nieuw) return; const { rig } = this.beeld; rig.cam = 'achter'; rig.ca = null; const tr = !!this.sim.P.tr; Object.assign(rig.orb, { y: -2.2, p: .05, d: tr ? 4.7 : 6.5, f: tr ? 7.3 : 4.1, h: 2.45 }); this.pronk = true; this.geluid.speel('papier'); this.hud.meld('goed', 'Je zit achter het stuur', { ik: 'mens' }); }

  // ---------- werkplaats ----------
  /** truck id aankleden: hij staat op je eigen terrein, het echte spel wacht */
  async werkplaatsOpen(id) {
    const g = this.game, t = g.s.trucks.find(q => q.id === id); if (!t || this.bezig || this.stand !== 'kantoor') return; this._veilig(); this.liVoor = this.sim.li; this.kantoor.sluit(); this.stand = 'werkplaats'; this.beeld.rig.ch?.zetModus('weg'); await this.gordijn('Naar de werkplaats', async () => { this.toonkamer = true; const { sim, demo: d, beeld } = this, q = d.truck; d.s.t = 117 * 24 + 14.2; d.s.vest[0].i = q.vest = t.vest ?? g.s.vest[0].i; q.pos = null; q.vuil = 0; Object.assign(q, { k: t.k, kleur: t.kleur, kt: t.kt, pimp: t.pimp || null }); sim.game = d; sim.start(); sim.li = 1; await beeld.truck(q); this.toonBinnen(false); sim.T.clear(); }, { weer: 'halfbewolkt' }); this.wp.open(t);
  }
  /** terug naar het spel; een andere truck dan waar je in rijdt: terug naar het kantoor */
  async werkplaatsDicht(t, schets) {
    this.wp.sluit(); this.sim.li = this.liVoor ?? 0; this.beeld.sky.vloer = null; const { look } = this.beeld.rig; look.y = look.p = look.ty = look.tp = 0; Object.assign(this.demo.truck, { pimp: null, kt: HUIS.kt }); const eigen = t.id === this.game.s.act; await this._speel(eigen ? 'Naar je truck' : 'Terug naar kantoor'); if (!eigen) this.kantoorOpen('trucks'); else { const { rig } = this.beeld; rig.cam = 'achter'; rig.ca = null; Object.assign(rig.orb, { y: 2.45, p: .12, d: 17 }); this.pronk = true; } if (schets) this.hud.meld('info', 'Je ontwerp is bewaard. Laat het monteren in de werkplaats', { s: 6 });
  }
  /** dag of avond in de werkplaats */
  async werkplaatsUur(avond) { const { sim, beeld, demo: d } = this; if (sim.game !== d) return; beeld.sky.vloer = [.084, .087, .094]; d.s.t = 117 * 24 + (avond ? 22.6 : 14.2); sim.li = avond ? 3 : 1; await beeld.hemel(d, 'halfbewolkt'); beeld.weerNaar(sim); }
  /** foto van de truck schuin van voren, voor op de kaart in het kantoor */
  async werkplaatsKiek(t) {
    await this.gordijn('De monteurs zijn bezig', async () => { const { sim, beeld: B, cv } = this, P = sim.P, w = B.w, c = Math.cos(P.a), s = Math.sin(P.a), W = 640, H = 440; if (this.wp.avond) { this.wp.zelf = false; await this.wp.zetAvond(false); } const X = (f, l) => [w.sx(P.x + c * f - s * l), w.sz(P.y + s * f + c * l)], kijk = k => { const [x, z] = X(12.6, -7.4), [a, b] = X(2.35, 0); k.position.set(x, P.z + 2.3, z); k.up.set(0, 1, 0); k.lookAt(a, P.z + 1.92, b); k.fov = 25; k.updateMatrix(); k.matrixWorld.copy(k.matrix); k.matrixWorldInverse.copy(k.matrixWorld).invert(); k.updateProjectionMatrix(); }, cam = B.rig.cam; B.rig.cam = 'achter'; for (let i = 0; i < 4; i++) B.teken(.016, sim, { weer: 'halfbewolkt', kijk }); const o = document.createElement('canvas'), q = min(cv.width / W, cv.height / H); o.width = W; o.height = H; o.getContext('2d').drawImage(cv, (cv.width - W * q) / 2, (cv.height - H * q) / 2, W * q, H * q, 0, 0, W, H); B.rig.cam = cam; let u = o.toDataURL('image/webp', .84); if (!u.startsWith('data:image/webp')) u = o.toDataURL('image/jpeg', .84); try { opslag.setItem('trucknl.kiek.' + t.id, u); } catch { /* geen plek: dan de standaardfoto */ } }, { kort: true, weer: 'halfbewolkt' });
  }
  kiekWeg(id) { opslag.removeItem('trucknl.kiek.' + id); }
  kiekVan(t) { return t.pimp || t.kast ? opslag.getItem('trucknl.kiek.' + t.id) : null; }
  /** het beeld van dit moment als foto bewaren, zonder knoppen erop */
  werkplaatsFoto() { this._teken(.001, 'halfbewolkt', cam => this._opzij(cam)); const { cv } = this, o = document.createElement('canvas'); o.width = cv.width; o.height = cv.height; o.getContext('2d').drawImage(cv, 0, 0); o.toBlob(b => { if (!b) return; const u = URL.createObjectURL(b), a = h('a', { href: u, download: `${this.game.s.bedrijf.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-truck.jpg` }); a.click(); setTimeout(() => URL.revokeObjectURL(u), 4000); }, 'image/jpeg', .92); this.geluid.speel('papier'); }
  // eigen foto's voor airbrush staan alleen in deze browser, los van het spel
  fotoVan(id) { return opslag.getItem('trucknl.foto.' + id); }
  fotoBewaar(id, u) { try { opslag.setItem('trucknl.foto.' + id, u); return true; } catch { return false; } }
  fotoRuim(L) { for (let i = (opslag.length || 0) - 1; i >= 0; i--) { const k = opslag.key?.(i); if (k?.startsWith('trucknl.foto.') && !L.has(k.slice(13))) opslag.removeItem(k); } }

  // ---------- instellingen ----------
  bewaar() { if (this.sim.game === this.game) this.sim.bewaar(); else if (this.game.s) this.game.bewaar(); }
  instBewaar() { try { opslag.setItem('trucknl.inst', JSON.stringify(this.inst)); } catch { /* opslag vol of uit */ } }
  instellen(k) {
    const { inst: i, sim, beeld, geluid } = this; if (sim.game === this.game) Object.assign(sim.opt, { hulp: i.hulp, makkelijk: i.makkelijk, noodrem: i.noodrem, licht: i.licht, raar: +i.raar }); geluid.stem = i.stem; geluid.zet(i.geluid, i.vol); if (this.stilNu) geluid.stil(true); beeld.rig.fov = i.fov; beeld.veeg = i.veeg ? 1 : 0; beeld.diep = i.diep;
    if (k === 'kwal') { beeld.kwaliteit(i.kwal === 'auto' ? beeld.advies : i.kwal); sim.T.cap = VERKEER[beeld.qn]; this.nodig = true; } if (k) this.instBewaar();
  }
  kwalNaam(k) { return KWAL[k]?.naam || k; }
  async volScherm() { try { if (document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen(); } catch { this.fout('Volledig scherm mag niet van je browser'); } }
  /** stuur of gamepad inmeten: laat de speler elke as een keer bewegen */
  stuurInstellen() {
    const inv = this.inv, S = [['as', 'Draai je stuur of linkerstick helemaal naar rechts'], ['gas', 'Trap het gaspedaal helemaal in'], ['rem', 'Trap het rempedaal helemaal in']]; let n = -1, s0 = null, best = null, houd = 0, los = false; const cal = {}, t = h('p.groot', { 'aria-live': 'polite' }), sub = h('p.dof'), bal = h('div.laden-b', h('i')), zie = v => { bal.firstChild.style.transform = `scaleX(${clamp(v, 0, 1).toFixed(2)})`; };
    const begin = h('div.dlg-v', knop('Standaard gebruiken', () => { inv.cal = this.inst.cal = null; this.instBewaar(); d.dicht(); }, { k: 'stil' }), knop('Beginnen', () => { s0 = inv.stand(); if (!s0) return; cal.id = s0.id; n = 0; begin.hidden = true; }, { k: 'blauw' })), d = this.dlg.toon('Gamepad of stuur instellen', [t, bal, sub, begin], { klas: 'klein', bijSluiten: () => clearInterval(tik) });
    const tik = setInterval(() => {
      const s = inv.stand(); if (!s) { n = -1; begin.hidden = false; begin.lastChild.disabled = true; tekst(t, 'Sluit je stuur of gamepad aan en druk op een knop'); tekst(sub, ''); zie(0); return; } begin.lastChild.disabled = false; if (n < 0) { tekst(t, 'Laat het stuur en de pedalen los'); tekst(sub, `Gevonden: ${s.id.replace(/\s*\(.*$/, '')}`); return; } const q = Invoer.verschil(s0, s);
      if (los) { zie(0); if (!q) { los = false; n++; best = null; houd = 0; s0 = s; if (n >= S.length) { inv.cal = this.inst.cal = cal; this.instBewaar(); d.dicht(); this.hud.meld('goed', 'Je stuur is ingesteld'); } } return; }
      tekst(t, S[n][1]); tekst(sub, `Stap ${n + 1} van ${S.length}`); if (q && (!best || abs(q.d) > abs(best.d) + .02)) { best = q; houd = 0; } else if (best && q) houd += .06; zie(best ? abs(best.d) / (best.b !== undefined || n === 0 ? 1 : 2) : 0); if (best && houd > .7) { if (n === 0) { if (best.a === undefined) { best = null; return; } cal.as = best.a; cal.om = best.d < 0; cal.k = clamp(1 / max(.4, abs(best.d)), 1, 2.4); } else cal[S[n][0]] = best.b !== undefined ? { b: best.b } : { a: best.a, r: best.r, v: best.v }; los = true; tekst(t, 'Goed. Laat weer los'); }
    }, 60);
  }

  // ---------- spelbestand ----------
  exporteer() { this._veilig(); const s = this.game.s, F = {}; for (const t of s.trucks) for (const p of [t.pimp, t.schets?.p]) for (const q of p?.st || []) if (q.k === 'beeld' && q.id.startsWith('eigen')) F[q.id] = this.fotoVan(q.id); const u = URL.createObjectURL(new Blob([JSON.stringify({ ...s, fotos: F })], { type: 'application/json' })), a = h('a', { href: u, download: `truck-nl-${s.bedrijf.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json` }); a.click(); setTimeout(() => URL.revokeObjectURL(u), 4000); this.hud.meld('goed', 'Je spel is opgeslagen als bestand', { ik: 'doc' }); }
  async importeer(f) {
    let s; try { s = JSON.parse(await f.text()); } catch { s = null; } if (!s || s.v !== 1 || !Array.isArray(s.trucks) || !s.trucks.length || !s.bedrijf) { this.fout('Dit bestand is geen opgeslagen spel van Truck NL'); return; }
    const g = this.game, oud = opslag.getItem('trucknl.spel'), zet_ = () => { for (const [id, u] of Object.entries(s.fotos || {})) if (/^eigen\w{1,9}$/.test(id) && /^data:image\/(webp|jpeg|png);base64,/.test(u)) this.fotoBewaar(id, u); delete s.fotos; this._bij(s); try { opslag.setItem('trucknl.spel', JSON.stringify(s)); } catch { this.fout('Je browser kan het spel niet bewaren'); return; } if (!g.laad_()) { if (oud) { opslag.setItem('trucknl.spel', oud); g.laad_(); } this.fout('Dit bestand kan niet worden gelezen'); } else this.hud.meld('goed', `${s.bedrijf} is geopend`); this.menu.toon(); }; if (oud && g.s) this.dlg.vraag('Spel vervangen?', `${g.s.bedrijf} wordt vervangen door ${s.bedrijf}. Dat bedrijf had ${getal(s.stat?.ritten || 0)} ritten.`, 'Vervangen', zet_); else zet_();
  }
}

const app = window.spel = new App();
/** voor testen: simulatie vooruit zonder te tekenen */
app.vooruit = (s, in_ = STIL) => { const n = round(s * 60); for (let i = 0; i < n; i++) { app.beeld.weerNaar(app.sim); app.sim.step(1 / 60, in_); for (const m of app.sim.uit.splice(0)) app._bericht(m); if (app.dlg.open) return i / 60; } return s; };
app.start();

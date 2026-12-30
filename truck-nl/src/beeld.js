// Alles wat je ziet: wereld, lucht, verkeer, je eigen truck, regen en de nabewerking. Tekent wat de simulatie uitrekent.
import * as T from 'three';
import { loadGraph } from './graph.js';
import { World } from './world.js';
import { Sky } from './sky.js';
import { Post, KWAL } from './post.js';
import { Omring, spiegelt } from './omring.js';
import { Film } from './film.js';
import { loadTextures, U } from './materials.js';
import { laadGevels } from './gevel.js';
import { laadBomen } from './trees.js';
import { laadGras } from './gras.js';
import { laadGrond } from './grondmat.js';
import { Fleet, Glows, Liveries, V, loadModel } from './models.js';
import { Rig } from './rig.js';
import { Chauffeur } from './chauffeur.js';
import { View } from './view.js';
import { Deuken } from './deuk.js';
import { WrakBeeld } from './wrakbeeld.js';
import { Rain } from './rain.js';
import { VolkBeeld } from './volkbeeld.js';
import { StraatBeeld } from './straatbeeld.js';
import { HalBeeld } from './halbeeld.js';
import { dagVan, uurVan, lin } from './econ.js';
import { slaap } from './dom.js';
import { duur } from './mapview.js';
const { min, max, abs, cos, sin, hypot, tan, PI, round } = Math;
const PR = { laag: 1, middel: 1, hoog: 1.5, ultra: 2 };
export { KWAL };

/** kwaliteit die waarschijnlijk soepel draait op deze videokaart */
export function raadKwaliteit(gl) {
  let n = ''; try { const e = gl.getExtension('WEBGL_debug_renderer_info'); n = gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || ''; } catch { /* browser geeft de naam niet */ }
  if (/swiftshader|llvmpipe|software|basic render|softpipe/i.test(n)) return ['laag', n]; if (/mali|adreno [1-6]\d\d|powervr|intel.*(hd|uhd) /i.test(n)) return ['laag', n]; if (/intel|iris|vega \d\b|radeon\(tm\) graphics|adreno/i.test(n)) return ['middel', n]; return ['hoog', n];
}

export class Beeld {
  /** naam: gekozen kwaliteit of 'auto', lager: stand die bij 'auto' eerder te zwaar bleek */
  constructor(cv, naam, lager) {
    this.cv = cv; const r = this.r = new T.WebGLRenderer({ canvas: cv, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' }); r.setPixelRatio(1); r.toneMapping = T.NoToneMapping; r.outputColorSpace = T.LinearSRGBColorSpace; r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap; r.shadowMap.autoUpdate = false; r.info.autoReset = false;
    [this.advies, this.kaart] = raadKwaliteit(r.getContext()); const K = Object.keys(KWAL); if (K.indexOf(lager) >= 0 && K.indexOf(lager) < K.indexOf(this.advies)) this.advies = lager; this.qn = KWAL[naam] ? naam : this.advies; this.q = { ...KWAL[this.qn] }; this.scene = new T.Scene(); this.cam = new T.PerspectiveCamera(60, 1, .12, 9000); this.cam.layers.enable(2); this.wis = 0; this.tun = 0; this.fps = { n: 0, t: 0, s: 1, wacht: 0 }; this.nacht = null; this.water = true; this.wt = 0; this.gr = { y: 0, n: new T.Vector3(0, 1, 0) }; this.li = new T.Vector3();
    cv.addEventListener('webglcontextlost', e => { e.preventDefault(); this.weg = true; this.onWeg?.(); });
  }
  /** stap(deel 0-1, tekst) */
  async laad(base, firma, stap) {
    this.base = base; const { r, scene, q } = this, json = async f => { const a = await fetch(base + f); if (!a.ok) throw new Error(`Bestand ${f} ontbreekt (${a.status})`); return a.json(); };
    const deel = { kaart: 0, beeld: 0, wereld: 0, wagens: 0 }, G_ = { kaart: .25, beeld: .3, wereld: .2, wagens: .25 }, zet = (k, v, t) => { deel[k] = max(deel[k], v); stap?.(Object.keys(deel).reduce((n, d) => n + deel[d] * G_[d], 0), t); };
    zet('kaart', .05, 'Wegenkaart laden'); const fonts = Promise.all(['500 20px Overpass', '700 20px Overpass', '800 20px Overpass', '900 20px Overpass', '500 14px "Overpass Mono"'].map(f => document.fonts.load(f).catch(() => null)));
    let nt = 0; const [G, ov, poi, cab, luchten] = await Promise.all([loadGraph(base + 'map/').then(g => (zet('kaart', .8, 'Bedrijven en tankstations laden'), g)), json('map/overview.json'), json('map/poi.json'), json('assets/cabins.json'), json('assets/lucht/luchten.json'), loadTextures(base + 'assets/', r, () => zet('beeld', min(.8, ++nt / 100), 'Asfalt, gras en bakstenen laden')), laadBomen(base + 'assets/', r, () => zet('beeld', min(.8, ++nt / 100), 'Bomen planten')), laadGras(base + 'assets/', r, () => zet('beeld', min(.8, ++nt / 100), 'Gras zaaien')), this._grond(base, () => zet('beeld', min(.8, ++nt / 100), 'Asfalt, gras en bakstenen laden')), laadGevels(base + 'assets/', r, () => zet('beeld', min(.8, ++nt / 100), 'Huizen metselen')), fonts]);
    Object.assign(this, { G, ov, poi }); zet('kaart', 1); zet('beeld', .8, 'Lucht en wolken maken'); await slaap(0);
    const sky = this.sky = new Sky(r, scene, luchten, base + 'assets/lucht/', q); this._schaduw(); const post = this.post = new Post(r, sky, q); this.omring = new Omring(r, q); spiegelt(sky.dome); spiegelt(sky.sun); this.film = post.film = new Film(r); this.film.setQuality(q); this.veeg = 1; this.diep = true; this.maat(); zet('beeld', 1, 'Wereldbouwers starten'); await slaap(0);
    let C = [], J = []; const w = this.w = new World({ renderer: r, scene, base: base + 'map/', q, firm: firma, graph: G, overview: ov, onCams: (c, t) => { C = c; J = t || c.traj || []; } }); this.glows = new Glows(scene); this.fleet = new Fleet(scene, base + 'assets/', this.glows, q); this.fleet.film = this.film; this.volk = new VolkBeeld(scene, r, base + 'assets/mens/', q); this.straat = new StraatBeeld(scene, w, q); this.hal = new HalBeeld(scene, w, q); this.dak = this.dakC = 0;
    await Promise.all([w.ready.then(() => zet('wereld', 1, 'Auto’s en opleggers klaarzetten')), this.fleet.load().then(() => zet('wagens', 1)), this.volk.laad(), json('partners.json').catch(() => null).then(pj => this.straat.laad(base + 'map/straat.bin', base + 'assets/', pj)), this.hal.laad(base + 'assets/hal/hal.bin')]); this.cams = C; this.traj = J; this.liv = new Liveries(); this.rain = new Rain(scene, q); this.rig = new Rig(r, scene, w, base + 'assets/', this.fleet, this.glows, cab, q); void post; return this;
  }
  _schaduw() { const s = this.sky.sun.shadow, q = this.q; U.uZa.value = q.za; s.mapSize.set(q.sh, q.sh); s.camera.far = q.shD; s.grens = q.za ? [22, 80] : [15, 50]; s.normalBias = .02; s.bias = -.0004; s.map?.dispose(); s.map = null; }
  /** foto-scans van de grond: 1024 beeldpunten per tegel, op lagere kwaliteit 512 */
  _grond(base, tick) { const n = this.qn === 'laag' || this.qn === 'middel' ? 512 : 1024; if (this.gn === n) return null; this.gn = n; return laadGrond(base + 'assets/', this.r, n, tick); }
  /** koppelt de simulatie aan het beeld */
  koppel(sim) { const w = this.w, P = sim.P; P.vloer = (x, y) => { const z = w.grond(x, y); P.vk = w.gk; return z; }; P.hek = (x, y) => w.vangrails(x, y); this.view = new View(this.scene, this.w, this.G, sim.T, this.fleet, this.glows); this.wrak ||= new WrakBeeld(this.scene, w, this.fleet, this.rig); this.wrak.koppel(sim); this.wrak.straat = this.straat; this.straat.koppel(sim, this.wrak); this.hal.koppel(sim); sim.V.koppel(w.ch, (x, y) => w.grond(x, y)); sim.V.cap = this.q.volk; this.volk.foto(); this.sim = sim; this.w.onChunk = (c, on) => { sim.V.fris(c, on); this.glows.chunk(c, on); this.view.chunk(c, on); this.straat.vuil = true; sim.obst?.fris(); }; this.w.onShift(() => this.view.shift()); if (!this.kubs) { this.kubs = 1; this.w.onShift((dx, dz) => this.omring.schuif(dx, dz)); } }
  /** t: truck uit het spel {k, kleur, kt, pimp} */
  async truck(t) { if (t.kt) this.liv.plate(0, t.kt); if (this.rig.k === t.k) await this.rig.pimp(t.pimp, lin(t.kleur)); else await this.rig.truck(t.k, lin(t.kleur), t.pimp); }
  maat() { const p = min(devicePixelRatio || 1, PR[this.qn] || 1), W = max(64, round(innerWidth * p)), H = max(64, round(innerHeight * p)); if (this.W !== W || this.H !== H) { this.W = W; this.H = H; this.r.setSize(W, H, false); this.cam.aspect = W / H; } this.post?.resize(W, H); }
  /** je eigen chauffeur: één keer gemaakt, daarna alleen omgekleed. mens: keuzes uit de maker, naam: op de kleding */
  async chauffeur(mens, naam, houd = 0) { this._ch ||= Chauffeur.maak(this.r, this.scene, this.base + 'assets/', this.volk.M.bew, undefined, this.q.mens ? 1 : 0); try { this.rig.ch = await this._ch; } catch (e) { this._ch = null; throw e; } return this.rig.ch.zet(mens, naam, houd); }
  kwaliteit(naam) { if (!KWAL[naam]) return; this.qn = naam; this.q = { ...KWAL[naam] }; this.post.scale = 1; this.fps = { n: 0, t: 0, s: 1, wacht: 0 }; this.post.setQuality(this.q); this.omring.setQuality(this.q); this.film.setQuality(this.q); this._grond(this.base); this.rig.q = this.fleet.q = this.q; if (this.rig.pp) this.rig.pimp(this.rig.pp); this.sky.setQuality(this.q); this._schaduw(); this.w.setQuality(this.q); this.straat.q = this.q; this.straat.vuil = true; if (this.sim) this.sim.V.cap = this.q.volk; this.maat(); }
  /** de wereld rond een plek klaarzetten na een sprong */
  async haal(x, y, z, stap) {
    const w = this.w, c = new T.Vector3(); w.recenter(x, y, true); let n = 0, top = 1; do { c.set(w.sx(x), z + 3, w.sz(y)); w.update(x, y, 0, 0, c, true); await slaap(16); const b = w.busy(); top = max(top, b); stap?.(1 - b / top); } while ((w.busy() || n < 4) && ++n < 2400); this.cam.position.copy(c); this.rig.ca = null; this.rig.lc = null;
  }
  /** weer en tijd zonder overgang zetten */
  async hemel(g, kind) { const s = this.sky, w = this.w, k = kind || g.weer(); s.uur = uurVan(g.s.t); s.dag = dagVan(g.s.t); s.setWeather(k, true); s.off.set(w.o.x, -w.o.y); s.cam.set(this.cam.position.x, this.cam.position.z); U.uLamp.value = 0; await s.rebuild(); U.uLamp.value = s.lampOn ? 1 : 0; this.post.lumK = 1; this.rig.wetG = 0; this.nacht = null; this.w.trees.last.x = 1e9; this.omring.nieuw(); }
  /** wat de simulatie over het weer moet weten */
  weerNaar(sim) { const s = this.sky, w = sim.wx; w.nat = s.nat; w.regen = s.w.regen; w.vis = s.w.vis; w.nacht = s.real.y < -.02; w.schemer = abs(s.real.y) < .14; }
  /** snelheid van de ruitenwissers bij deze regen; wisselt alleen als ze stilliggen */
  _wis(regen, tun) { const r = regen * (1 - tun), wil = r < .03 ? 0 : r < .3 ? 4.6 : r < .7 ? 2.3 : 1.25, p = this.wis, t = U.uT.value; if (wil !== p && (!p || t % p > 1.12) && (!wil || t % wil > 1.12)) this.wis = wil; return this.wis; }
  /** één beeld tekenen. o: {kijk: functie(cam) na de camera, stil: geen tijd} */
  teken(dt, sim, o = {}) {
    if (this.weg) return; const { w, sky, post, cam, fleet, glows, rig, r, G } = this, P = sim.P, g = sim.game, me = sim.me, t = g.truck; U.uT.value += dt; r.info.reset();
    const vx = P.v * cos(P.a), vy = P.v * sin(P.a); w.update(P.x, P.y, vx, vy, cam.position); sky.uur = uurVan(g.s.t); sky.dag = dagVan(g.s.t); const kind = o.weer || g.weer(); if (kind !== sky.kind) sky.setWeather(kind); sky.update(dt, cam.position, { x: w.o.x, z: -w.o.y });
    this.tun += ((me?.f === 2 ? 1 : 0) - this.tun) * (1 - Math.exp(-dt * 2.4)); post.tun = this.tun < .01 ? 0 : this.tun; this.hal.draw(dt, cam.position, sky); this.dak = this.hal.binnen(w.sx(P.x + cos(P.a) * 3.7), P.z + 2.2, w.sz(P.y + sin(P.a) * 3.7)); const droog = max(this.tun, this.dak); /* onder een dak: in een tunnel of in de garage */ const licht = sky.night > .3 ? .13 : sky.real.y < .2 ? 1.6 : 4.2; V.uScr.value += (licht * (1 - .85 * max(this.tun, this.dak * .8)) - V.uScr.value) * min(1, dt * 2 + (dt ? 0 : 1)); V.uCab.value = max(sky.night, this.tun * .5) * .05; const n = U.uLamp.value > .3; if (n !== this.nacht) { this.nacht = n; glows.night(n); } glows.u.uK.value = 1;
    const regen = sky.w.regen, wis = this._wis(regen, droog), st = { li: sim.li, ind: sim.ind, dirt: this.vuil ?? t.vuil, dirtT: (this.vuil ?? t.vuil) * .8, liv: P.tr?.liv ?? 0, wis, toet: sim.horn > 0 };
    this.film.begin(w.o, dt); Deuken.begin(); fleet.begin(cam.position, sky.night); glows.begin(); { const e = cam.matrixWorld.elements, l = Math.hypot(e[8], e[10]) || 1; this.view.voor = [-e[8] / l, -e[10] / l]; } this.view.draw(dt, cam.position, V.uScr.value, sim.los); this.wrak?.update(dt, cam, V.uScr.value, this.li.set(1.9, 1.95, 2.05).multiplyScalar(max(.004, min(1, max(0, sky.real.y + .06) * 2.4)) * (1 - .55 * sky.over))); rig.donker = max(this.tun, this.dak * .6, .05 + .95 * (1 - min(1, max(0, (sky.real.y + .05) / .19)))); rig.schok = this.wrak?.schok || 0; rig.airbag(!!sim.game?.truck?.bag); rig.update(dt, P, st); rig.hal = sim.hal || null; rig.camera(cam, dt, P, G); o.kijk?.(cam); this.mee?.(cam, dt); /* regie bij een klus */ this.dakC = this.hal.binnen(cam.position.x, cam.position.y, cam.position.z); rig.sync(cam); this.volk.draw(dt, cam, this.cv.height, sim.V, w, fleet, sim.c.nacht || sim.c.vis < 2500); this.straat.draw(dt, cam.position, sim.obst?.dag || 0); w.gras.richt(cam, this._zog(sim)); rig.glass(post, max(regen * (1 - droog), this.spoel || 0), wis);
    this._regen(dt, sim, regen, vx, vy); fleet.end(); Deuken.end(); U.uPx.value = 2 * tan(cam.fov * PI / 360) / post.H; glows.end(U.uPx.value); sky.cam.set(cam.position.x, cam.position.z); if ((this.wt -= dt) <= 0) { this.wt = .6; this.water = false; for (const c of w.ch.values()) if (!c.lod && (c.o.water || c.o.meer) && hypot(max(c.ox - cam.position.x, 0, cam.position.x - c.ox - 1000), max(c.oz - 1000 - cam.position.z, 0, cam.position.z - c.oz)) < 420) { this.water = true; break; } }
    if (rig.cam === 'cabine' && rig.ck) { const m = sim.meters(); rig.ck.draw({ ...m, rij: duur(m.rij), rust: m.rij < 1800, waar: sim.me ? sim.L.plaats(sim.me.e) : '' }, G); }
    r.shadowMap.needsUpdate = true; if (o.foto) this._foto(o.foto, sim, dt); rig.mirror(sky); sky.stad = (sky.stad || 0) + ((w.stad || 0) - (sky.stad || 0)) * (this.post.lumK ? 1 : .01); this.omring.update(this.scene, w.sx(P.x) + cos(P.a) * 2.6, P.z + 1.9, w.sz(P.y) - sin(P.a) * 2.6, P.z, 1 - this.tun, rig.cam === 'cabine'); { const l = U.uHalL.value; post.C.uBin.value.set(l.x * .28, l.y * .28, l.z * .28, this.dakC); } post.ev = sky.vloer ? .42 : (.30 + 1.25 * sky.night) * this.dakC; /* werkplaats: iets lichter, dan kies je makkelijker een kleur */ post.render(this.scene, cam, { dt, ground: P.z, water: this.water, film: this._film(rig, cam, P, dt, o.scherp || this.scherp) });
  }
  _regen(dt, sim, regen, vx, vy) {
    const { rain, sky, cam, w, rig } = this, P = sim.P, c = cos(P.a), s = sin(P.a), h = tan(P.p0 || P.pitch), L = this.li.set(1.5, 1.9, 2.5).multiplyScalar(max(.0022, min(1, max(0, sky.real.y + .06) * 2.4)) * (1 - .72 * sky.over)); const g = this.gr, X = cam.position.x - w.sx(P.x), Z = cam.position.z - w.sz(P.y); g.n.set(-c * h, 1, s * h).normalize(); g.y = P.z + h * (X * c - Z * s);
    const mee = rig.cam === 'langs' ? 0 : 1; rain.update(dt, cam.position, vx * mee, -vy * mee, regen, U.uWind.value, L, g, rig.cam === 'cabine' ? 2.3 : 0, max(this.tun, this.dakC)); rain.begin(sky.nat * (1 - max(this.tun, this.dakC)), cam.position);
    if (this.q.vol && this.q.nevel) this._nevel(dt, sim); else if (sky.nat > .35) { for (const v of sim.T.V) if (v.v > 9 && v.k !== 'fiets') { const a = v.art ? v.ta : v.h, C = cos(a), S = sin(a), b = v.art ? 7.9 + 0 : v.b, x = v.art ? v.x + cos(v.h) * v.KP - C * 12 : v.x - C * b, y = v.art ? v.y + sin(v.h) * v.KP - S * 12 : v.y - S * b; rain.spray(w.sx(x), v.z, w.sz(y), C, -S, v.v, v.w * 2, v.art ? 1.6 : v.big ? 1.3 : .7, v.seed || .3); } if (P.v > 9) { const q = P.tr, a = q ? q.a : P.a, d = q ? 12 : 1; rain.spray(w.sx((q ? q.x : P.x) - cos(a) * d), P.z, w.sz((q ? q.y : P.y) - sin(a) * d), cos(a), -sin(a), P.v, 2.5, 1.6, .5); } } rain.end();
  }
  /** spatwater achter de wielen, stof uit de berm en lichtbundels in mist en regen, als echte volumes */
  _nevel(dt, sim) {
    const { sky, w, cam } = this, P = sim.P, N = this.post.nevel, open = 1 - this.tun, nat = min(1, max(0, (sky.nat - .28) / .45)) * open, kr = v => min(1, max(0, (v - 9) / 13)) ** 1.25, b = [0, 1, 4.5]; N.begin(cam.position);
    if (nat > .02) for (const v of sim.T.V) { if (v.v < 9 || v.k === 'fiets') continue; const a = v.art ? v.ta : v.h, d = v.art ? 12.2 : v.b, x = (v.art ? v.x + cos(v.h) * v.KP : v.x) - cos(a) * d, y = (v.art ? v.y + sin(v.h) * v.KP : v.y) - sin(a) * d, big = v.big || v.art; N.spat(v, w.sx(x), v.z, w.sz(y), a - PI / 2, v.w / 2, big ? 3.3 : 1.35, v.art ? 16.4 : v.b + v.f * .6, v.v, nat * kr(v.v) * (big ? .30 : .11), dt, b[(v.li > 1 ? 1 : 0) + (v.br > .5 ? 1 : 0)]); }
    const q = P.tr, a = q ? q.a : P.a, d = q ? 12.2 : .95, X = w.sx((q ? q.x : P.x) - cos(a) * d), Z = w.sz((q ? q.y : P.y) - sin(a) * d), l = q ? 16.4 : 4.2; if (nat > .02 && P.v > 9) N.spat(P, X, P.z, Z, a - PI / 2, 1.27, 3.3, l, P.v, nat * kr(P.v) * .30, dt, b[(sim.li > 1 ? 1 : 0) + (P.rem ? 1 : 0)]);
    const los = P.road?.on === 'berm' || P.road?.on === 'terrein'; this.stof = (this.stof || 0) + ((los && P.v > 3 ? min(1, P.v / 12) * (1 - min(1, sky.nat * 3)) : 0) - (this.stof || 0)) * (1 - Math.exp(-dt * 2)); if (this.stof > .03) N.spat('stof', X, P.z, Z, a - PI / 2, 1.27, 3, l, max(6, P.v), this.stof * .16, dt, 0, [1.12, .92, .70]);
    // bundels: alleen als er iets in de lucht hangt om ze zichtbaar te maken
    const wk = sky.w, wazig = min(1, wk.mist * 1.6 + wk.regen * .7), k = max(sky.night, wk.mist * .35) * (wazig + .15) * open; if (k > .03) for (const v of sim.T.V) if (v.li > 1 && v.k !== 'fiets') N.koplamp(w.sx(v.x + cos(v.h) * v.f), v.z + (v.big ? .95 : .66), w.sz(v.y + sin(v.h) * v.f), v.h - PI / 2, v.w * .36, k * (1 + wk.regen * 1.5), v.li > 2 ? 1 : 0);
    if (U.uLamp.value > .3 && wazig > .05 && open > .5) { if ((this.lt = (this.lt || 0) - dt) <= 0) { this.lt = .4; const L = []; for (const c of w.ch.values()) { const l = c.o.lamps; if (!l || hypot(max(c.ox - cam.position.x, 0, cam.position.x - c.ox - 1000), max(c.oz - 1000 - cam.position.z, 0, cam.position.z - c.oz)) > 150) continue; for (let i = 0; i < l.length; i += 4) { const x = l[i] + c.ox, z = l[i + 2] + c.oz, r = hypot(x - cam.position.x, z - cam.position.z); if (r < 150) L.push([r, x + w.o.x, w.o.y - z, l[i + 1], l[i + 3]]); } } this.lmp = L.sort((p, r) => p[0] - r[0]).slice(0, 14); } for (const l of this.lmp) N.lantaarn(w.sx(l[1]), l[3], w.sz(l[2]), l[4], 6 * wazig * U.uLamp.value); }
    N.end();
  }
  /** luchtstroom van langsrijdende trucks, voor het gras in de berm: de vier dichtstbijzijnde */
  _zog(sim) {
    const w = this.w, c = this.cam.position, P = sim.P, L = []; if (P.v > 5) L.push([w.sx(P.x), w.sz(P.y), P.a, min(1, P.v / 23)]); for (const v of sim.T.V) if (v.big && v.v > 5) { const x = w.sx(v.x), z = w.sz(v.y); if (abs(x - c.x) < 90 && abs(z - c.z) < 90) L.push([x, z, v.h, min(1, v.v / 23)]); } if (L.length > 4) L.sort((a, b) => hypot(a[0] - c.x, a[1] - c.z) - hypot(b[0] - c.x, b[1] - c.z)); return L;
  }
  /** sluiter en scherpstelling: de filmcamera's krijgen een onscherpe achtergrond, tijdens het rijden blijft alles leesbaar */
  _film(rig, cam, P, dt, scherp) {
    const k = rig.cam, w = this.w, d = hypot(cam.position.x - w.sx(P.x), cam.position.y - P.z - 1.8, cam.position.z - w.sz(P.y)), kijk = abs(rig.look.y - (this.ly ?? rig.look.y)) / max(dt, .001); this.ly = rig.look.y; const f = tan(cam.fov * PI / 360), diep = !this.diep ? null : scherp ? scherp : k === 'langs' ? { ver: d, sterkte: .0050 / f } : k === 'wiel' ? { ver: 3.4, sterkte: .0042 } : null;
    return { dt, veeg: this.veeg * (k === 'cabine' ? .8 / (1 + kijk * .7) : 1), diep, sleutel: k + (k === 'langs' ? rig.lcs : k === 'klap' ? rig.kn : '') + (this.snede || '') };
  }
  /** foto van de flitspaal: schuin van voren, in grijstinten */
  _foto(f, sim, dt) {
    const { rig, post, sky, cam, w } = this, P = sim.P, c2 = this.fc ||= new T.PerspectiveCamera(24, 1.5, .2, 2500), _l = c2.layers.enable(2), a = P.a, X = P.x + cos(a) * 21 + sin(a) * 5.4, Y = P.y + sin(a) * 21 - cos(a) * 5.4, oud = rig.cam, drup = post.X.uDrop.value.y, asp = cam.aspect; void sky; void _l; rig.cam = 'achter'; V.uIn.value = 0; post.X.uDrop.value.y = 0; c2.aspect = asp; c2.fov = 27; c2.position.set(w.sx(X), P.z + 2.9, w.sz(Y)); c2.lookAt(w.sx(P.x + cos(a) * 1.5), P.z + 1.9, w.sz(P.y + sin(a) * 1.5)); c2.updateProjectionMatrix(); c2.updateMatrixWorld(true); post.render(this.scene, c2, { dt: 0, ground: P.z, water: false });
    const k = f.canvas, x = k.getContext('2d'), W = k.width, H = k.height, s = max(W / this.W, H / this.H); x.filter = 'grayscale(1) contrast(1.25) brightness(1.12)'; x.drawImage(this.cv, (W - this.W * s) / 2, (H - this.H * s) / 2, this.W * s, this.H * s); x.filter = 'none'; rig.cam = oud; V.uIn.value = oud === 'cabine' ? 1 : 0; post.X.uDrop.value.y = drup; void dt;
  }
  /** meet hoe soepel het loopt en past de scherpte aan. Blijft het traag, dan vraagt onTraag om een lagere kwaliteit */
  meet(ms) {
    const f = this.fps; if (ms > 400) return; f.t += ms; if (++f.n < 45) return; const m = f.t / f.n; this.ms = m; f.n = 0; f.t = 0; f.hz = min(f.hz || 99, m); if (this.vast) return; if (f.wacht-- > 0) return; let s = this.post.scale; const goed = max(14.5, min(17.6, f.hz * 1.05)); f.traag = m > 25 && s <= .55 ? (f.traag || 0) + 1 : 0; if (f.traag > 3) { f.traag = 0; this.onTraag?.(); return; } if (m > 23 && s > .55) { s = max(.55, s - (m > 34 ? .15 : .08)); f.wacht = 1; f.terug = 20; } else if (m < goed && s < 1 && !((f.terug = (f.terug || 0) - 1) > 0)) { s = min(1, s + .05); f.wacht = 3; } else return; this.post.scale = s; this.post.resize(this.W, this.H);
  }
}
export { V, U, loadModel };

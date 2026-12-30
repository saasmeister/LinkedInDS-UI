// Regie bij een klus: de monteur die de put in gaat, het wasportaal dat over je truck rijdt, of jij die staat te tanken. Kiest ook de
// camera. De tijd en het geld regelt klus.js; hier gebeurt alleen wat je ziet en hoort.
// Assen van de hal: x van de weg af, y in de rijrichting, z omhoog. Bij het tanken: x naar rechts en y naar voren vanaf de achteras.
import * as T from 'three';
import { Loper, GREEP, DUIM } from './loper.js';
import { BX } from './halbeeld.js';
import { HAL } from './poi.js';
import { DIM } from './drive.js';
import { Sproei } from './sproei.js';
const { min, max, abs, sin, cos, PI, floor, atan2, hypot } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v, glad = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, meng = (a, b, k) => a + (b - a) * k;
/** de put: vloer, eerste trede en maat van een trede; de neus, achteras en vooras van de truck op de streep */
const DIEP = -1.55, TREDE = .19375, STAP = .325, T0 = 7.5, T1 = T0 + 8 * STAP, NEUS = HAL.STOP - HAL.U, AS2 = NEUS - DIM.front, AS1 = AS2 + 3.7, WIEL = BX + 1.25;
/** wie er in de garage werkt; elke garage heeft zijn eigen monteur */
const MONTEURS = [{ a: 'm6', b: 'm2', k: .3, h: 'h8', hk: '#2a1f19', bd: 'b3', bdik: .9, buik: .25, kl: 't13' }, { a: 'm9', b: 'm12', k: .2, h: 'h2', hk: '#8b8780', gr: .5, bd: 'b2', buik: .45, rim: .9, kl: 't13' }, { a: 'm3', b: 'm7', k: .4, h: 'h11', hk: '#6a5038', bd: '', buik: .05, kl: 't13' }, { a: 'm14', b: 'm10', k: .3, h: 'h5', hk: '#14100e', bd: 'b4', buik: .15, kl: 't13' }];
const _m = new T.Matrix4(), _v = new T.Vector3(), _w = new T.Vector3(), _x = new T.Vector3(), _y = new T.Vector3(), _z = new T.Vector3();
/** hoogte van de putvloer, de trap en de garagevloer. gladjes: rechte lijn over de treden, voor het lijf */
const putvloer = (x, y, gladjes) => { if (abs(x - BX) > .475 || y > T1 || y < -8.2) return 0; if (y <= T0 - STAP / 2) return DIEP; if (gladjes) return clamp(DIEP + TREDE * ((y - T0) / STAP + .5), DIEP, 0); return y < T0 ? DIEP : min(0, DIEP + TREDE * (floor((y - T0) / STAP) + 1)); };
const optrap = (x, y) => abs(x - BX) < .7 ? glad(T0 - .45, T0 - .05, y) * glad(T1 + .25, T1 - .1, y) : 0;
/** plek f meter voor en r meter rechts van iemand, op hoogte z */
const bij = (L, f, r, z) => { const c = cos(L.a), s = sin(L.a); return [L.p[0] + c * f + s * r, L.p[1] + s * f - c * r, z]; };
const richt = (L, f, r, z) => { const c = cos(L.a), s = sin(L.a); return [c * f + s * r, s * f - c * r, z]; };
/** hoogste punt van je truck op plek y in de hal, voor de borstel en de droger */
const profiel = (y, tr) => { const d = y - AS2; if (d > 5.4) return 0; if (d > 5.05) return meng(3.0, 1.2, (d - 5.05) / .35); if (d > 4.2) return meng(3.85, 3.0, (d - 4.2) / .85); if (d > 2.9) return 3.9; if (tr) return d > 2.0 ? 3.9 : d > -11.7 ? 4.0 : 0; return d > -1 ? 1.35 : 0; };

export class Regie {
  constructor(app) { this.app = app; this.k = null; this.L = null; this.B = new T.Matrix4(); this.rol = 0; this.t = 0; }
  get beeld() { return this.app.beeld; }
  get hal() { return this.app.sim.hal; }
  get rustig() { return !this.app.inst.klap; }

  // ---------- de monteur ----------
  /** alvast klaarzetten zodra je bij een garage in de buurt bent, dan hoef je straks niet te wachten */
  monteur(q) {
    if (!q || q.t === 'w') return Promise.resolve(null); const n = ((q.i || 0) * 7 + (q.t === 'b' ? 3 : 0)) % MONTEURS.length, naam = q.p?.b || q.n || 'Garage', id = n + naam; if (this.mid === id) return this.mp; this.mid = id; const b = this.beeld;
    return this.mp = (this.L ? this.L.P.zet(Loper.vorm(MONTEURS[n], naam)) : Loper.maak(b.r, b.scene, b.base + 'assets/', b.volk.M.bew, MONTEURS[n], naam).then(L => { this.L = L; L.vloer = putvloer; L.hel = optrap; })).then(() => { this._wacht(q); return this.L; }).catch(e => { console.error('monteur', e); this.mid = null; return null; });
  }
  /** staat te wachten tot je binnen bent */
  _wacht(q) { const L = this.L; if (!L || this.k) return; L.zet(-1.7, 12.6, -PI / 2 - .35); L.clip = 'idle_neutral_03'; L.doe('L', null); L.doe('R', null); this.wq = q; this.wat = 'wacht'; L.zicht(true); }
  /** elk beeld tijdens het rijden */
  rijden() {
    this._poort(); const H = this.hal, q = H.q; if (!q || q.t === 'w') { if (this.wat) { this.wat = null; this.L?.zicht(false); this.beeld.mee = null; } return; } this.monteur(q); const L = this.L; if (!L || this.k) return; if (this.wat === 'klaar' && !H.in && H.neus > HAL.u1) this._wacht(q); if (this.wq !== q) return;
    if (this.wat === 'klaar' && H.in && abs(this.app.sim.P.v) > .2 && L.p[0] > -7.2) { L.doe('R', null); L.loop([[-7.35, L.p[1] + .5]], -.9); } this.beeld.mee = (cam, dt) => this._mee(cam, dt);
  }
  /** de monteur in beeld bijwerken, na de hal en de camera */
  _mee(cam, dt) { const L = this.L, G = this.beeld.hal.groep; if (!L || !G.visible || !this.wat) return; const P = this.app.sim.P, [u, v] = this.hal.uv(...P.at(4.2)), x = v - HAL.V, y = u - HAL.U; L.stap(dt, G.matrix, { kijk: this._blik(L, x, y, 2.5) }); L.zicht(true); }
  /** draaiing en helling van het hoofd om naar een plek te kijken */
  _blik(L, x, y, z) { const dx = x - L.p[0], dy = y - L.p[1], a = atan2(dy, dx) - L.a; return [atan2(sin(a), cos(a)), atan2(z - L.z - 1.66, hypot(dx, dy))]; }

  // ---------- begin en eind ----------
  async open(k) {
    const { sim, beeld } = this.app, rig = beeld.rig, bij = k.soort === 'garage' || k.soort === 'band'; if (bij) await this.monteur(this.hal.q); this.k = k; this.sn = null; this.s = null; this.t = 0; this.cam0 = rig.cam; this.look0 = { ...rig.look }; this.on = sim.P.on; rig.look.ty = rig.look.tp = 0; if (bij) { this.hal.werk = { krant: 'WERKPLAATS', sub: 'even geduld' }; this.wat = 'klus'; } else if (k.soort === 'was') { this.hal.werk = { krant: 'WASSEN', sub: 'blijf zitten' }; this.sp ||= new Sproei(beeld.scene); this.hal.was = this._was(0); } else this._tankklaar(); if (sim.P.on) sim.motor(); sim.P.park = true; sim.P.rev = false; sim.P.gear = 0; beeld.mee = (cam, dt) => this._beeld(cam, dt);
  }
  /** klaar met kijken; na: het werk is af en de uitrit mag open */
  dicht() {
    const { sim, beeld, geluid } = this.app, rig = beeld.rig, k = this.k; if (!k) return; this.k = null; this.s = null; rig.cam = this.cam0; rig.ca = null; Object.assign(rig.look, this.look0); beeld.snede = (beeld.snede || 0) + 1; beeld.spoel = 0; beeld.vuil = null; beeld.scherp = null; beeld.mee = null; geluid.lus(); const H = this.hal; H.werk = null; H.was = null; if (this.sp) this.sp.m.visible = false;
    if (k.soort === 'tank') { this.T?.P && rig.ch.zetModus('stoel'); beeld.hal.slang(null); } else { H.klaar = true; if (this.L && k.soort !== 'was') { const L = this.L; L.zet(-6.15, 10.9, -1.40); L.clip = 'idle_neutral_01'; L.doe('L', null); L.doe('R', null); this.wat = 'klaar'; this.wq = H.q; } } if (this.on && !sim.P.on) sim.motor();
  }

  /** de motor van de deur, zolang er een beweegt */
  _poort() { const H = this.hal, i = H.loopt[0] ? 0 : H.loopt[1] ? 1 : -1; this.app.geluid.lus('poort', i < 0 || !H.B ? 0 : .5 * clamp(1.1 - abs((i ? HAL.u1 : HAL.u0) - H.neus) / 42, 0, 1)); }

  // ---------- elk beeld ----------
  stap(dt) {
    const k = this.k; if (!k) return; this._poort(); this.t += dt; this.dt = dt; const n = this._kies(k); if (n !== this.sn) { this.sn = n; const [f, ...a] = n.split(':'), s = this.s = this[f](...a), b = this.beeld; this.st = 0; b.snede = (b.snede || 0) + 1; b.post.lumK = 1; b.rig.cam = s.cabine ? 'cabine' : 'achter'; b.rig.ca = null; } else this.st += dt; this.s.stap?.(this.st, dt);
  }
  _kies(k) {
    const t = k.t, w = k.nu, i = w ? floor(w.k * w.sec / 4.6) % 2 : 0; if (k.soort === 'tank') return '_tank'; if (k.soort === 'was') return k.fase === 'voor' ? '_wascab:in' : k.fase !== 'werk' ? '_wascab:uit' : w.k < .30 ? '_wascab:in' : w.k < .46 ? '_wasbuiten:0' : w.k < .62 ? '_wasbuiten:1' : w.k < .80 ? '_wasbuiten:2' : '_wascab:uit';
    if (k.fase === 'na') return '_duim'; if (k.soort === 'band') return k.fase === 'voor' ? '_naarwiel' : `_wiel:${w && w.k > .5 ? 1 : 0}`; if (k.fase === 'voor') return t < 2.7 ? '_komt' : '_trap'; return { schade: `_schade:${i}`, beurt: `_onder:0:${i}`, chassis: `_onder:1:${i}`, rem: '_wiel:0', apk: '_keur' }[w?.id] || '_onder:0:0';
  }
  /** na het tekenen van de hal: mensen, gereedschap en camera */
  _beeld(cam, dt) {
    const s = this.s, H = this.beeld.hal; if (!s) return; if (this.k?.soort === 'tank') this._basis(this.B); else this.B.copy(H.groep.matrix); s.na?.(this.st, dt); if (s.cabine || !s.cam) return; const u = this.rustig ? 0 : this.st, [x, y, z, a, b, c, fov] = s.cam(u); _v.set(x, z, -y).applyMatrix4(this.B); _w.set(a, c, -b).applyMatrix4(this.B); cam.position.copy(_v); cam.up.set(0, 1, 0); cam.lookAt(_w); this._ruimte(cam, fov); cam.fov = fov; cam.near = .10; cam.updateMatrix(); cam.matrixWorld.copy(cam.matrix); cam.matrixWorldInverse.copy(cam.matrixWorld).invert(); cam.updateProjectionMatrix(); this.beeld.scherp = s.scherp ? { ver: _v.distanceTo(_w), sterkte: s.scherp / Math.tan(fov * PI / 360) } : null;
  }
  /** het paneel staat rechtsonder: draai de camera zo dat waar het om gaat links daarvan staat (smal scherm: erboven) */
  _ruimte(cam, fov) { const W = innerWidth, H = innerHeight, t = Math.tan(fov * PI / 360); if (W < 760) cam.rotateX(-Math.atan(min(.45, 300 / H) * t)); else cam.rotateY(-Math.atan(.62 * min(.4, 410 / W) * t * W / H)); }
  /** assen van de truck, vlak op de grond */
  _basis(M) { const { w } = this.beeld, P = this.app.sim.P, c = cos(P.a), s = sin(P.a); return M.set(s, 0, -c, w.sx(P.x), 0, 1, 0, P.z + .01, c, 0, s, w.sz(P.y), 0, 0, 0, 1); }
  _mens(dt, o) { const L = this.L; if (!L) return; L.zicht(true); L.stap(dt, this.B, o); }
  /** gereedschap in een hand */
  _houd(z, k, op, as = 'z', i = 0) { const L = this.L; if (L) { const D = this.beeld.hal.D[k]; D.count = max(D.count, i + 1); D.visible = true; this.beeld.hal._los(D, i, L.greep(z, _m, op, as)); } }

  // ---------- garage ----------
  _komt() { const L = this.L; L?.zet(-1.9, 12.5, -2.6); if (L) { L.clip = 'idle_neutral_01'; L.doe('L', null); L.doe('R', null); L.snel = 1.35; L.loop([[-3.4, 11.7], [BX, 10.9], [BX, 5]]); } return { cam: t => [1.4 - t * .10, 14.4, 1.72, -4.9, 8.6, 1.32, 50], na: (t, dt) => { this._mens(dt, { kijk: this._blik(this.L || { p: [0, 0], a: 0, z: 0 }, BX, 7, t < 1.2 ? 2.4 : .6) }); this._lamp(); } }; }
  _trap() { const L = this.L; if (L) { L.zet(BX, 10.45, -PI / 2); L.v = .8; L.snel = 1.3; L.loop([[BX, 4.6]]); } return { cam: t => [-7.2 + t * .08, 11.0 - t * .10, 1.55, BX + .1, 8.7 - t * .28, meng(.75, -.45, glad(0, 3.6, t)), 50], na: (t, dt) => { this._mens(dt, { kijk: [0, -.42] }); this._lamp(); } }; }
  /** looplamp in de linkerhand, langs het lijf */
  _lamp() { const L = this.L; if (!L) return; L.doe('L', () => ({ E: bij(L, .10, -.30, L.z + .93), X: richt(L, .45, 0, -.89), N: richt(L, 0, 1, 0), F: GREEP })); if (L.hand.L.k > .5) this._houd('L', 'looplamp', [0, 0, -.04]); }
  /** in de put, onder de truck. w: 0 bij de motor, 1 bij de achteras */
  _onder(w, i) {
    const L = this.L, y = +w ? AS2 - .25 : AS1 - .72; if (L) { L.zet(BX + .02, y, +w ? -PI / 2 : PI / 2); L.clip = 'idle_neutral_05'; L.tk = 0; L.z = DIEP; } const d = +w ? -1 : 1, c = +i ? [BX - .30, y + d * 1.75, -.72, BX + .10, y + d * .1, .04, 60] : [BX + .26, y + d * 2.9, -.46, BX, y, -.02, 52];
    return { scherp: .0016, cam: t => { const q = [...c]; q[1] -= d * t * .05; q[0] += (+i ? 1 : -1) * t * .012; return q; }, na: (t, dt) => { this._mens(dt, { kijk: [.12 * sin(t * .5), .55] }); this._boven(t); } };
  }
  /** lamp en slagmoersleutel omhoog, tegen de onderkant van de truck */
  _boven(t) {
    const L = this.L; if (!L) return; const aan = this._slag(t), tr = aan * .004 * sin(t * 160), zw = .012 * sin(t * .8); L.doe('L', () => ({ E: bij(L, .24 + zw, -.27, DIEP + 1.60), X: richt(L, .20, .12, .97), N: richt(L, .1, .99, 0), F: GREEP })); L.doe('R', () => ({ E: bij(L, .31, .13 + zw * .6, DIEP + 1.61 + tr), X: richt(L, .28, -.04, .96), N: richt(L, 0, -1, 0), F: GREEP })); this._houd('L', 'looplamp', [0, 0, -.04]); this._houd('R', 'slagmoer', [0, -.01, -.05]);
  }
  /** 1 als de slagmoersleutel draait, met geluid */
  _slag(t) { const aan = (t * .62) % 1 < .42 ? 1 : 0; if (aan && !this.sl) this.app.geluid.speel('slagmoer', this.beeld.rig.cam === 'cabine' ? .3 : 1); this.sl = aan; return aan; }
  _schade(i) { const L = this.L; if (L) { L.zet(BX + .55, NEUS + .62, -PI / 2 - .12); L.clip = 'work_mid'; L.doe('L', null); L.doe('R', null); L.tk = 0; L.z = 0; } let klop = .4; return { scherp: .0012, cam: +i ? t => [BX - 2.5, NEUS + 1.9 + t * .05, 1.35, BX + .35, NEUS + .2, 1.15, 48] : t => [BX + 3.0 - t * .06, NEUS + 2.4, 1.68, BX + .25, NEUS + .1, 1.2, 46], na: (t, dt) => { this._mens(dt, { kijk: [0, -.38] }); if ((klop -= dt) < 0) { klop = .34 + .5 * ((t * 7.3) % 1); this.app.geluid.speel('klop', .7); } } }; }
  /** keuring: een ronde langs de truck met het klembord */
  _keur() {
    const L = this.L; if (L) { L.zet(WIEL + 1.30, NEUS - .2, -PI / 2); L.snel = .62; L.clip = 'idle_neutral_01'; L.tk = 0; L.z = 0; L.loop([[WIEL + 1.15, AS1 - .4], [WIEL + 1.15, AS2 - .3]], PI); }
    return { scherp: .0010, cam: t => [WIEL + 3.5 - t * .06, AS2 - 1.0 - t * .10, 1.58, WIEL + .55, AS1 + .6 - t * .42, 1.28, 46], na: (t, dt) => { if (!L) return; this._mens(dt, { kijk: (t % 2.4) < 1.5 ? [L.pad.length ? .75 : 0, -.12] : [.1, -.62] }); this._klembord(t); } };
  }
  _klembord(t) { const L = this.L, kr = .006 * sin(t * 17) * ((t % 2.4) > 1.6 ? 1 : 0); L.doe('L', () => ({ E: bij(L, .17, -.20, L.z + 1.10), X: richt(L, .82, .50, .20), N: richt(L, -.22, 0, .97), F: [[.1, .2, .2, .3], [.3, .4, .3, 0], [.3, .4, .3, 0], [.3, .4, .3, 0], [.3, .4, .3, 0]] })); L.doe('R', () => ({ E: bij(L, .20 + kr, .15 + kr, L.z + 1.23), X: richt(L, .72, -.62, -.28), N: richt(L, -.25, -.12, -.96), F: [[.5, .7, .5, 0], [.7, 1.0, .6, 0], [.8, 1.1, .6, 0], [1.0, 1.2, .7, 0], [1.1, 1.3, .7, 0]] })); const h = .62, y = richt(L, -sin(h), 0, cos(h)), z = richt(L, cos(h), 0, sin(h)), p = bij(L, .36, -.03, L.z + 1.165); this._stand('klembord', 0, p, y, z); }
  /** los ding op plek p met zijn eigen y- en z-as, in de assen van de hal */
  _stand(k, i, p, y, z) { const D = this.beeld.hal.D[k], q = v => [v[0], v[2], -v[1]]; _y.set(...q(y)).normalize(); _z.set(...q(z)).normalize(); _x.crossVectors(_y, _z); /* blender-assen naar three: x, z, -y */ _m.set(_x.x, _z.x, -_y.x, p[0], _x.y, _z.y, -_y.y, p[2], _x.z, _z.z, -_y.z, -p[1], 0, 0, 0, 1); D.count = max(D.count, i + 1); D.visible = true; this.beeld.hal._los(D, i, _m); }
  /** gehurkt bij een wiel, moeren losdraaien. w: 0 voorwiel, 1 achterwiel */
  _wiel(w) {
    const L = this.L, y = +w ? AS2 : AS1; if (L) { L.zet(WIEL + .80, y - .10, PI); L.clip = 'crouch_idle'; L.tk = 0; L.z = 0; }
    return { scherp: .0014, cam: t => [WIEL + 2.0 - t * .03, y + 2.15, 1.02, WIEL + .25, y - .05, .66, 46], na: (t, dt) => { if (!L) return; this._mens(dt, { kijk: [.05, -.10] }); const aan = this._slag(t), i = floor(t * .62), h = (i * 3 % 10) / 10 * 2 * PI + .3, r = .1675, ty = y + r * cos(h), tz = .505 + r * sin(h), tr = aan * .003 * sin(t * 170); L.doe('R', () => ({ E: [WIEL + .30 + tr, ty, tz + .02], X: [-1, 0, .02], N: richt(L, 0, -1, 0), F: GREEP })); L.doe('L', () => ({ E: [WIEL + .20, y - .34, .92], X: [-.80, .15, .30], N: [-.35, 0, -.93], F: [[.1, .2, .1, .3], [.25, .35, .2, 0], [.25, .35, .2, 0], [.25, .35, .2, 0], [.25, .35, .2, 0]] })); this._houd('R', 'slagmoer', [0, -.01, -.05]); } };
  }
  _naarwiel() { const L = this.L; if (L) { L.zet(-.2, 11.0, -2.2); L.clip = 'idle_neutral_01'; L.snel = 1.3; L.loop([[WIEL + 1.0, AS1 + 1.2], [WIEL + .85, AS1 + .1]], PI); L.doe('L', null); } return { cam: t => [1.6 - t * .08, 12.6, 1.66, -2.6, 6.4, 1.05, 50], na: (t, dt) => { if (!L) return; this._mens(dt, { kijk: [0, -.15] }); L.doe('R', () => ({ E: bij(L, .10, .30, L.z + .92), X: richt(L, .40, 0, -.92), N: richt(L, 0, -1, 0), F: GREEP })); if (L.hand.R.k > .5) this._houd('R', 'slagmoer', [0, -.01, -.05]); } }; }
  /** klaar: vanuit je stoel zie je de monteur zijn duim opsteken */
  _duim() {
    const L = this.L, H = this.hal; H.werk = null; H.klaar = true; if (L) { L.zet(BX - .5, 11.9, -2.7); L.v = .9; L.clip = 'idle_neutral_01'; L.tk = 0; L.z = 0; L.doe('L', null); L.doe('R', null); L.loop([[-6.15, 10.9]], -1.40); } const rig = this.beeld.rig; rig.look.y = rig.look.ty = .10; rig.look.p = rig.look.tp = 0;
    return { cabine: 1, na: (t, dt) => { if (!L) return; this._mens(dt, { kijk: this._blik(L, BX - .78, AS1 + .1, 2.74), praat: t > 1.1 && t < 2.4 ? max(0, sin(t * 19)) * .5 : 0 }); if (t > 1.0) L.doe('R', () => ({ E: bij(L, .27, .21, 1.25 + .015 * sin(t * 6)), X: richt(L, .80, -.10, .58), N: richt(L, .05, -1, 0), F: DUIM })); } };
  }

  // ---------- wasstraat ----------
  /** stand van het portaal bij voortgang k: eerst van voor naar achter borstelen, dan terug met spoelen en drogen */
  _was(k) {
    const tr = !!this.app.sim.P.tr, E = tr ? -10.2 : -1.2, heen = k < .56, y = k < .10 ? meng(8.9, 7.95, glad(0, .05, k)) : k < .16 ? 7.95 : heen ? meng(7.95, E, glad(.14, .56, k) * .3 + clamp((k - .16) / .40, 0, 1) * .7) : meng(E, 8.9, glad(.58, 1, k) * .4 + clamp((k - .58) / .42, 0, 1) * .6), kaal = !!this.k?.werk[0].zonder, b = heen && !kaal ? glad(.03, .07, k) * glad(.565, .54, k) : 0, h = profiel(y - .1, tr), neer = k < .10 ? meng(4.62, .95, glad(.03, .10, k)) : k < .17 ? meng(.95, 3.0, (k - .10) / .07) : max(h, k < .2 ? 3.2 : 0) + .40, langs = y < 7.6 && y > E + .6 ? 1 : k < .16 ? .35 : 0;
    return { y, zij: b * (.18 + .32 * langs), dak: b ? min(4.62, meng(4.62, neer, b)) : 4.62, rol: this.rol, balk: heen ? 4.4 : min(4.4, max(1.9, profiel(y + .6, tr) + .35)), b, spoel: !heen && k < .80 || kaal && heen && k > .03 ? 1 : 0, blaas: !heen && k > .62 ? 1 : 0 };
  }
  _wasstap(dt) {
    const k = this.k, w = k.fase === 'werk' && k.nu ? k.nu.k : k.fase === 'voor' ? 0 : 1, s = this.hal.was = this._was(w), P = this.app.sim.P, b = this.beeld, G = this.app.geluid, cab = b.rig.cam === 'cabine'; this.rol += dt * 9.5 * (.15 + .85 * s.b); s.rol = this.rol; const ruit = AS2 + 4.85, bij_ = glad(1.5, .35, abs(s.y - ruit)); this.nat = clamp((this.nat || 0) + dt * (bij_ * (s.b + s.spoel) > .2 ? 3.2 : s.blaas && s.y > ruit - .3 ? -1.1 : -.03), 0, 1); b.spoel = this.nat; if (this.v0 === undefined || k.fase === 'voor') this.v0 = this.app.game.truck.vuil; b.vuil = this.v0 * (1 - (k.werk[0].schoon ?? .9) * clamp((8 - s.y) / (8 + 10), 0, 1) * (w < .56 ? 1 : 0) - (w < .56 ? 0 : k.werk[0].schoon ?? .9)); const n = k.fase === 'werk' ? 1 : 0; G.lus('water', n * (s.b || s.spoel ? .5 : .1) * (cab ? .55 : 1)); G.lus('borstel', n * s.b * (cab ? .5 : .8)); G.lus('blazer', n * s.blaas * (cab ? .5 : .9)); void P;
  }
  _waswater(dt) { const s = this.hal.was, sp = this.sp; if (!sp || !s) return; const b = this.beeld; sp.zet(dt, this.B, { y: s.y, dak: s.dak, zij: s.zij, borstel: this.k?.fase === 'werk' ? s.b : 0, spoel: this.k?.fase === 'werk' ? s.spoel : 0, balk: s.balk, blaas: s.blaas }, b.sky); }
  _wascab(w) { const rig = this.beeld.rig; rig.look.y = rig.look.ty = w === 'in' ? 0 : .05; rig.look.p = rig.look.tp = w === 'in' ? .03 : 0; if (w === 'uit' && this.k.fase === 'na') { this.hal.werk = null; this.hal.klaar = true; } return { cabine: 1, stap: (t, dt) => { this._wasstap(dt); if (this.k?.fase === 'na' && this.hal.werk) { this.hal.werk = null; this.hal.klaar = true; } }, na: (t, dt) => this._waswater(dt) }; }
  _wasbuiten(i) { const c = [t => [-1.75, 12.6 - t * .22, 1.75, -4.6, 3.4, 1.9, 58], t => [-7.35, AS1 + 1.4 - t * .30, 1.55, -4.3, 1.4 - t * .5, 1.9, 60], t => [-7.25, 11.7 - t * .18, 1.45, -4.25, 4.6, 2.05, 56]][+i]; return { cam: c, stap: (t, dt) => this._wasstap(dt), na: (t, dt) => this._waswater(dt) }; }

  // ---------- tanken ----------
  /** jij bij de tank, met het pistool erin. De truck staat al goed: de dop zit naast de pomp */
  _tankklaar() { const rig = this.beeld.rig, ch = rig.ch; this.T = null; if (ch?.er) { ch.zetModus('buiten'); this.T = new Loper(ch.P, this.beeld.volk.M.bew, ch.S); this.T.zet(1.50, 1.76, 2.55); } }
  _tank() {
    const L = this.T, G = this.app.geluid, D = [.842, 2.10, 1.0], h = .36, f = [-cos(h), 0, -sin(h)], u = [-sin(h), 0, cos(h)], O = [0, 1, 2].map(i => D[i] - f[i] * .335 + u[i] * .045), H = [0, 1, 2].map(i => O[i] - f[i] * .02 + u[i] * .02), X = [f[0] * .50, -.86, f[2] * .50 + .05], N = [-u[0], 0, -u[2]], E = [0, 1, 2].map(i => H[i] - X[i] * .085 - N[i] * .034);
    this.beeld.hal.slang([[2.26, 2.62, 2.05], [2.12, 2.66, 1.55], [1.98, 2.58, .92], [1.62, 2.42, .70], [1.26, 2.20, 1.05], [O[0] - f[0] * .16, O[1], O[2] - f[2] * .16]]);
    if (L) L.doe('R', () => ({ E, X, N, F: GREEP, K: [.35, .75, -.55] })); return { scherp: .0011, cam: t => [2.46 - t * .008, 3.42 - t * .03, 1.72, 1.24, 1.90, 1.12, 58], stap: () => G.lus('pomp', this.k?.fase === 'werk' ? .8 : 0), na: (t, dt) => { this.beeld.hal.pistool(this.B, O, f, u); if (L) { L.zicht(true); L.stap(dt, this.B, { kijk: t % 5 < 3 ? [-.30, -.34] : [.55, .02] }); } } };
  }
}

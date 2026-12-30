// Tekent de mensen op straat: kiest per persoon de opgenomen beweging, mengt de overgangen en laat ze kijken, zwaaien, fietsen en vallen.
import { Mensen } from './mensen.js';
import { B, NB, meng, mul } from './skelet.js';
import { Val } from './val.js';
import { FIETS, pas, berijd } from './fietsen.js';
const { min, max, abs, hypot, cos, sin, atan, atan2, PI, floor, round } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v, wrap = a => a - 2 * PI * Math.round(a / (2 * PI));
const LOOPJES = ['walk_neutral_01', 'walk_neutral_02', 'walk_neutral_03', 'walk_stroll_01', 'walk_slow_01', 'walk_fast_01', 'walk_cool_01', 'walk_self-assured'], STIL = ['idle_neutral_01', 'idle_neutral_03', 'idle_neutral_05'], PRAAT = ['gestic_talk_neutral_01', 'gestic_talk_relaxed_01'], HOOR = ['gestic_listen_neutral_01', 'gestic_listen_relaxed_01', 'idle_neutral_05'];
/** kleuren van kleding (lineair): jassen en truien, broeken. Wat op straat veel voorkomt staat er vaker in */
const BOVEN = [[.016, .017, .020], [.016, .020, .036], [.018, .022, .040], [.055, .057, .062], [.16, .16, .165], [.33, .32, .30], [.55, .53, .49], [.060, .011, .014], [.022, .040, .026], [.055, .062, .036], [.030, .062, .125], [.19, .14, .085], [.30, .235, .155], [.085, .055, .034], [.24, .12, .022]], BROEK = [[.011, .012, .015], [.014, .018, .034], [.022, .034, .064], [.024, .036, .070], [.048, .074, .125], [.052, .053, .057], [.13, .105, .073], [.26, .22, .165], [.035, .037, .025]];
/** elke persoon loopt in meer kleuren rond, zodat je geen dubbelgangers ziet; plooien en patroon blijven. Werkkleding verandert niet, en een jurk of pak krijgt een kleur */
export function kleding(nr, m, s) {
  const kl = m.kl; if (nr > 23 || !kl) return {}; const h = k => { const v = sin(s * 917.3 + k * 78.2) * 43758.55; return v - floor(v); }, in_ = (K, c) => { const l = max(.012, .2126 * c[0] + .7152 * c[1] + .0722 * c[2]); return [K[0] / l, K[1] / l, K[2] / l, 1]; }; if (h(0) < .22) return {};
  if (EEN.has(nr)) { const K = BOVEN[floor(h(1) * 4)]; return { bo: in_(K, kl[0]), br: in_(K, kl[1]) }; } return { bo: h(2) < .8 ? in_(BOVEN[floor(h(3) * BOVEN.length)], kl[0]) : undefined, br: h(4) < .7 ? in_(BROEK[floor(h(5) * BROEK.length)], kl[1]) : undefined };
}
const EEN = new Set([3, 11]);
const Q = new Float64Array(NB * 4), P = new Float64Array(3), R = new Float64Array(NB * 4), S = new Float64Array(3), O = { Q, P }, R_ = {}, _k = new Float64Array(4);

export class VolkBeeld {
  constructor(scene, renderer, basis, q) { this.M = new Mensen(scene, renderer, basis, q.mens ?? 0); this.n = 0; }
  async laad() { await this.M.laad(); const L = this.M.bew.L; this.lo = { m: this._loopjes('m_', L), f: this._loopjes('f_', L) }; return this; }
  foto() { this.M.haal(this.M.M.map((_, i) => i)); }
  _loopjes(g, L) { return LOOPJES.map(n => L[g + n]).filter(Boolean); }
  _clip(p, n) { const L = this.M.bew.L; return L[(this.M.M[p.m].vrouw ? 'f_' : 'm_') + n] || L[(this.M.M[p.m].vrouw ? 'f_' : 'm_') + 'idle_neutral_01']; }
  _begin(p) {
    const m = this.M.M[p.m], C = this.lo[m.vrouw ? 'f' : 'm'], k = m.sk.k * p.s, W = C.filter(l => abs(l.v * k / p.vw - 1) < .22), b = { ts: p.seed * 20, tl: p.seed * 7, w: p.v > .2 ? 1 : 0, lo: (W.length ? W : C)[floor(p.seed * 997 % (W.length || C.length))], st: null, oud: null, f: 1, kj: 0, zw: -1 }; return p.vb = b;
  }
  _kleed(b, nr, s) { const k = b.kl ||= kleding(nr, this.M.M[nr], s); O.bo = k.bo; O.br = k.br; }
  /** welke stilstaande beweging hoort hierbij? */
  _stil(p) { const s = p.seed; if (p.st === 'praat') return p.beurt ? PRAAT[floor(s * 2)] : HOOR[floor(s * 3)]; if (p.st === 'sta' && p.sta) return p.sta; if (p.st === 'kijk') return s < .5 ? 'idle_look_around_01' : 'idle_waiting_01'; return STIL[floor(s * 3)]; }
  _pose(p, dt, T) {
    const b = p.vb || this._begin(p), M = this.M, m = M.M[p.m], k = m.sk.k * p.s, bw = M.bew; const ren = p.v > 2.1, n = this._stil(p); if (b.sn !== n) { b.oud = b.st; b.to = b.ts; b.st = this._clip(p, n); b.sn = n; b.f = b.oud ? 0 : 1; b.ts = p.st === 'sta' && !b.oud ? b.ts : p.seed * 5; } b.ts += dt; if (b.f < 1) { b.f = min(1, b.f + dt * 2.6); b.to += dt; }
    const lo = ren ? this._clip(p, p.v > 3.6 ? 'run_fast_01' : 'run_neutral_01') : b.lo; if (b.wl !== lo) { b.tl *= b.wl ? lo.d / b.wl.d : 1; b.wl = lo; } b.tl += dt * clamp(p.v / (lo.v * k), 0, 2.2); b.w += clamp((p.v > .14 ? min(1, .35 + p.v / 1.0) : 0) - b.w, -dt * 4, dt * 4);
    if (b.w > .995) bw.neem(lo, b.tl, Q, P); else { bw.neem(b.st, b.ts, Q, P); if (b.f < 1) { bw.neem(b.oud, b.to, R, S); meng(Q, P, R, S, 1 - b.f * b.f * (3 - 2 * b.f)); } if (b.w > .005) { bw.neem(lo, b.tl, R, S); meng(Q, P, R, S, b.w * b.w * (3 - 2 * b.w)); } }
    // bedanken met een zwaai
    if (p.dank === 1) { p.dank = 2; b.zw = 0; } if (b.zw >= 0) { const l = this._clip(p, 'wave_01'); b.zw += dt; const w = min(1, b.zw * 3, (l.d - b.zw) * 3); if (w <= 0) b.zw = -1; else { bw.neem(l, b.zw, R, S); meng(Q, null, R, S, w, B.Spine2, B.LClavicle); meng(Q, null, R, S, w, B.RClavicle, B.RThigh); } }
    // omkijken naar de truck
    const wil = p.kijk > 0 && T ? min(1, p.kijk) : p.dank === 2 && p.st === 'over' && T ? 1 : 0; b.kj += clamp(wil - b.kj, -dt * 2.4, dt * 3.5); return b;
  }
  /** handen met kromme vingers, voor om het stuur */
  _greep() { if (!this.hand) { this.hand = new Float64Array(NB * 4); const L = this.M.bew.L; this.M.bew.neem(L.m_hold_bag_idle || L.f_hold_bag_idle, 1, this.hand, new Float64Array(3)); } return this.hand; }
  /** fiets met wie erop zit. o: { m, s, fm, kl, sp, seed } en waar hij is: x, y (RD), z, h, v, af = afgelegde meters, rem, wacht. Geeft de stand terug */
  _fietser(o, b, dt, w, d, T, kijk) {
    const F = FIETS[o.fm], sk = this.M.M[o.m].sk, s = o.s || 1, v = o.v; b.pas ||= pas(sk, F, s); if (b.hd === undefined) Object.assign(b, { hd: o.h, gier: 0, st: 0, rol: 0, fase: o.seed * 6.28, voet: v < .3 ? 1 : 0, tt: o.seed * 60, kf: 0, hel: 0, ad: o.af });
    b.tt += dt; const gier = dt ? clamp(wrap(o.h - b.hd) / dt, -2.6, 2.6) : 0; b.hd = o.h; b.gier += (gier - b.gier) * min(1, dt * 8); const traag = 1 - min(1, v / 3.6), stap = max(0, o.af - b.ad); b.ad = o.af;
    // afstappen: voet aan de grond zodra hij stilstaat, weer op de trapper bij het wegrijden
    b.voet = clamp(b.voet + (v < .32 && (o.rem || o.wacht || v < .06) ? 2.8 : v > .45 ? -2.6 : 0) * dt, 0, 1); const vt = b.voet * b.voet * (3 - 2 * b.voet), slinger = traag * (1 - vt) * .055 * sin(b.tt * 2.7 + o.seed * 9);
    b.rol += (clamp(v * b.gier / 9.81, -.40, .40) * (1 - vt) + slinger + vt * .115 - b.rol) * min(1, dt * 6); b.st += (clamp(atan(F.wb * b.gier / max(1.1, v)), -.6, .6) * (1 - vt) - slinger * 1.6 + vt * .30 * (o.seed > .5 ? 1 : -.4) - b.st) * min(1, dt * 7);
    // trappen, en af en toe laten rollen met de trappers plat
    const rol = o.rem || v < .25 || sin(b.tt * .55 + o.seed * 40) > .86; if (!rol) b.fase += stap / (F.verzet * clamp(v / (F.km[1] / 3.6), .45, 1)) * 2 * PI; else { const wil = b.voet > .2 ? round((b.fase + .7) / (2 * PI)) * 2 * PI - .7 : round(b.fase / PI) * PI; b.fase += clamp(wil - b.fase, -2.4 * dt, 2.4 * dt); } if (b.fase > 600) b.fase -= 200 * PI;
    let z = o.z; if (d < 95 && w.grond) { const c = cos(o.h) * F.wb / 2, n = sin(o.h) * F.wb / 2, z1 = w.grond(o.x + c, o.y + n), z0 = w.grond(o.x - c, o.y - n); if (z1 !== null && z0 !== null && abs(z1 - o.z) < .7 && abs(z0 - o.z) < .7) { z = (z0 + z1) / 2; b.hel = atan((z1 - z0) / F.wb); } }
    let kf = 0; if (kijk > 0 && T && d < 70) kf = clamp(wrap(atan2(T.y + sin(T.a) * 3 - o.y, T.x + cos(T.a) * 3 - o.x) - o.h), -1.25, 1.25) * min(1, kijk); b.kf += (kf - b.kf) * min(1, dt * 5); b.z = z; return b;
  }
  /** tekent de fiets (bij de voertuigen) en de berijder */
  _opfiets(o, b, x, z, cam, li) {
    const F = FIETS[o.fm], h = this._greep(); this.f.add({ id: b, k: o.fm, x, y: b.z, z, a: o.h, p: b.hel, r: b.rol, c: o.kl, seed: o.seed, liv: b.pas.lift, ind: o.sp, li, br: 0, d: o.af, st: b.st, bl: b.fase % (2 * PI), v: o.v });
    O.m = o.m; O.x = x; O.y = b.z; O.z = z; O.a = o.h; O.s = o.s || 1; O.vrij = true; O.ren = false; O.rol = b.rol; O.hel = b.hel; O.na = (sk, gq, gp) => berijd(sk, gq, gp, F, { fase: b.fase, st: b.st, voet: b.voet, rol: b.rol, lift: b.pas.lift, rug: b.pas.rug, vo: b.pas.vo, kijk: b.kf, hand: h }, O.s); this._kleed(b, o.m, o.seed); this.M.zet(O);
  }
  /** dt: tijd sinds het vorige beeld; V: gedrag; w: wereld */
  draw(dt, cam, hoogte, V, w, fleet, nacht) {
    const M = this.M; this.f = fleet; if (!M.g) return; M.begin(cam, hoogte); if (V?.S) {
      const c = cam.position, e = cam.matrixWorld.elements, l = hypot(e[8], e[10]) || 1, vx = -e[8] / l, vz = -e[10] / l, T = V.P, licht = (fm, seed) => nacht ? (seed < .88 ? 2 : 0) : fm === 'febike' || fm === 'ffat' ? 2 : 0; dt = min(dt, .1);
      for (const p of V.L) {
        const x = p.x - w.o.x, z = w.o.y - p.y, dx = x - c.x, dz = z - c.z, d = hypot(dx, dz), v = dx * vx + dz * vz; if (d > 210 || v < -6 && d > 62) { if (p.vb) { p.vb.tl += dt * p.v; p.vb.ad = p.af || 0; p.vb.hd = p.h; } continue; }
        if (p.st === 'val') { this._val(p, dt, w, T); continue; }
        if (p.k === 'fiets') { p.af ||= 0; const b = this._fietser(p, p.vb ||= {}, dt, w, d, T, p.kijk || (p.st === 'rem' ? 1 : 0)); this._opfiets(p, b, x, z, cam, licht(p.fm, p.seed)); continue; }
        const b = this._pose(p, dt, T); O.m = p.m; O.x = x; O.y = p.z; O.z = z; O.a = p.h; O.s = p.s; O.ren = p.v > 2.1; O.vrij = false; O.rol = 0; O.hel = 0; O.na = null; this._kleed(b, p.m, p.seed);
        if (b.kj > .02 && T && d < 60) { const y = clamp(wrap(atan2(T.y + sin(T.a) * 3 - p.y, T.x + cos(T.a) * 3 - p.x) - p.h), -1.15, 1.15) * b.kj, s = sin(y / 2), k = cos(y / 2); O.na = (sk, gq) => { _k[0] = _k[1] = 0; _k[2] = s; _k[3] = k; mul(_k, 0, gq, 4 * B.Head, gq, 4 * B.Head); }; }
        M.zet(O);
      }
      // fietsers op de rijbaan, uit het gewone verkeer
      for (const v of V.T.V) {
        if (!v.rf || v.wr) continue; const f = v.rf, X = v.x + (v.zx || 0), Y = v.y + (v.zy || 0), x = X - w.o.x, z = w.o.y - Y, dx = x - c.x, dz = z - c.z, d = hypot(dx, dz); if (v.zx || v.zy) { const k = max(0, 1 - dt * 1.1); v.zx = abs(v.zx) < .01 ? 0 : v.zx * k; v.zy = abs(v.zy) < .01 ? 0 : v.zy * k; } if (d > 260 || dx * vx + dz * vz < -6 && d > 62) { if (f.vb) { f.vb.ad = v.dd; f.vb.hd = v.h; } continue; }
        const o = R_; o.m = f.m; o.s = f.s; o.fm = f.fm; o.kl = f.kl; o.sp = f.sp; o.seed = f.seed; o.x = X; o.y = Y; o.z = v.z; o.h = v.h; o.v = v.v; o.af = v.dd; o.rem = v.br; this._opfiets(o, this._fietser(o, f.vb ||= {}, dt, w, d, T, 0), x, z, cam, licht(f.fm, f.seed));
      }
      // omgevallen fietsen
      for (const q of V.om) { const x = q.x - w.o.x, z = w.o.y - q.y; if (hypot(x - c.x, z - c.z) > 240) continue; const op = .035 * min(1, abs(q.rol)) + .02; fleet.add({ id: q, k: q.fm, x, y: q.z + op, z, a: q.h, r: q.rol, c: q.kl, seed: q.seed, liv: q.lift, ind: q.sp, li: 0, d: q.af, st: q.kant * .45 * min(1, abs(q.rol)), bl: .6, v: hypot(q.vx, q.vy) }); }
    } M.end(); this.n = M.n;
  }
  /** voorkant (of achterkant) van de truck, gezien vanuit wie er valt */
  _truck(b, T, c, s) { if (!T || abs(T.v) < .05) return null; const k = T.v > 0 ? 1 : -1, ca = cos(T.a) * k, sa = sin(T.a) * k, f = k > 0 ? 5.30 : .97, dx = T.x + ca * f - b.x0, dy = T.y + sa * f - b.y0; if (hypot(dx, dy) > 40) return null; const mx = (x, y) => -x * s + y * c, my = (x, y) => -(x * c + y * s); return { x: mx(dx, dy), y: my(dx, dy), nx: mx(ca, sa), ny: my(ca, sa), b: 1.28, l: 2.2, v: abs(T.v), h: 3.4 }; }
  _val(p, dt, w, T) {
    const b = p.k === 'fiets' ? p.vb ||= {} : p.vb || this._begin(p); if (!b.val) { if (p.k === 'fiets') { b.pas ||= pas(this.M.M[p.m].sk, FIETS[p.fm], p.s); } else this._pose(p, 0, null); O.m = p.m; O.a = p.h; b.h0 = p.h; } const c = cos(b.h0), s = sin(b.h0); O.m = p.m; O.a = b.h0; O.s = p.s; O.vrij = true; O.ren = false; O.rol = O.hel = 0; this._kleed(b, p.m, p.seed);
    O.na = (sk, gq, gp) => { if (!b.val) { if (p.k === 'fiets') berijd(sk, gq, gp, FIETS[p.fm], { fase: b.fase || 0, st: 0, voet: b.voet || 0, rol: 0, lift: b.pas.lift, rug: b.pas.rug, vo: b.pas.vo, hand: this._greep() }, p.s); else { const g = sk.laag(gq, gp); for (let j = 0; j < NB; j++) gp[3 * j + 2] -= g; } const k = p.klap; b.val = new Val(gq, gp, [-k.vx * s + k.vy * c, -(k.vx * c + k.vy * s), k.vz]); b.x0 = p.x; b.y0 = p.y; } const z0 = p.z; b.val.stap(dt, (X, Y) => { const g = w.grond(b.x0 - c * Y - s * X, b.y0 - s * Y + c * X); return g === null || abs(g - z0) > .8 ? 0 : g - z0; }, this._truck(b, T, c, s)); b.val.uit(gq, gp); const X = gp[0], Y = gp[1]; for (let j = 0; j < NB; j++) { gp[3 * j] -= X; gp[3 * j + 1] -= Y; } p.x = b.x0 - c * Y - s * X; p.y = b.y0 - s * Y + c * X; };
    O.x = p.x - w.o.x; O.y = p.z; O.z = w.o.y - p.y; this.M.zet(O);
  }
}

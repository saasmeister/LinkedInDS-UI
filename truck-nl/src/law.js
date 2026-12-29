// Handhaving: flitspalen, trajectcontroles, stoplichten, rode kruizen en de politie.
import { isPol } from './wagens.js';
import { limit } from './traffic.js';
import { loop } from './events.js';
const { abs, min, max, floor, hypot, cos, sin } = Math;
export const soortWeg = (G, e) => G.cls[e] === 0 ? 'snelweg' : G.lim[e] <= 50 ? 'binnen' : 'buiten';
export class Law {
  /** cams: flitspalen uit law-data, traj: trajecten */
  constructor(G, T, cams = [], traj = []) { this.G = G; this.T = T; this.m = new Map(); this.zet(cams, traj); this.uit = []; this.heat = 0; this.pol = null; this.v = null; this.tj = null; this.kr = 0; this.fo = 0; this.st = 0; this.next = 900; this.flits = 0; }
  zet(cams, traj) { this.cams = cams; this.traj = traj; this.m.clear(); for (const c of cams) if (c.k === 'paal') { if (!this.m.has(c.e)) this.m.set(c.e, []); this.m.get(c.e).push(c); } this.tb = new Map(); traj.forEach((t, i) => { const a = t.path[0]; if (!this.tb.has(a.e)) this.tb.set(a.e, []); this.tb.get(a.e).push(i); }); }
  zeg(t, o) { this.uit.push({ t, ...o }); }
  plaats(e) { const G = this.G, r = (G.ref(e) || '').split(/[;/]/)[0], n = G.name(e); return [r, n && n !== r ? n : ''].filter(Boolean).join(', ') || 'onbekende weg'; }
  max(e, uur) { return min(limit(this.G, e, uur), 80); }
  reset() { this.v = null; this.tj = null; this.stopPol(); this.heat *= .4; this.top = null; }
  /** passeer: van vorige plek naar de plek nu; roept f(e, s0, s1, d) aan voor elk stukje weg */
  _stukken(me, f) { const v = this.v; if (!v) return; if (v.e === me.e) { if (abs(v.s - me.s) < 60 && v.d === me.d) f(me.e, v.s, me.s, me.d); } else { const L = this.G.len; const r = v.d > 0 ? L[v.e] - v.s : v.s; if (r < 60) f(v.e, v.s, v.d > 0 ? L[v.e] : 0, v.d); const a = me.d > 0 ? me.s : L[me.e] - me.s; if (a < 60) f(me.e, me.d > 0 ? 0 : L[me.e], me.s, me.d); } }
  /** P: Truck, me: plek op de weg, c: {uur, t (s speltijd), licht, tacho} */
  update(dt, P, me, c) {
    const G = this.G, T = this.T; this.uit.length = 0; this.flits = max(0, this.flits - dt); this.heat = max(0, this.heat - dt * .0035); if (!me || me.ov > 3) { this.v = null; this._politie(dt, P, me, c); return this.uit; } const kmh = abs(P.kmh), mx = this.max(me.e, c.uur), over = floor(kmh - 3) - mx, werk = (T.zones.get(me.e) || []).some(z => z.all && !z.golf && z.d === me.d && me.s > z.s0 && me.s < z.s1), M = werk ? min(mx, 70) : mx; this.lim = M; this.werk = werk;
    this._stukken(me, (e, a, b, d) => { const tus = s => d > 0 ? s > a && s <= b : s < a && s >= b; for (const q of this.m.get(e) || []) if (q.d === d && q.sn !== 0 && tus(q.s) && (q.laatst === undefined || c.t - q.laatst > 20)) { q.laatst = c.t; const o = floor(kmh - 3) - this.max(e, c.uur); if (o >= 4) { this.flits = .35; this.zeg('boete', { k: 'snel', over: o, kmh: Math.round(kmh), max: this.max(e, c.uur), soort: soortWeg(G, e), plaats: this.plaats(e), bij: 'flitspaal', x: q.x, y: q.y }); } else if (o > -12) this.zeg('goed', { txt: 'Flitspaal netjes gepasseerd', xp: 3 }); }
      for (const q of G.feats.get(e) || []) { if (q.type !== 0 || q.dir !== d) continue; const s = G.featS(e, q) - d * 3.3; if (!tus(s)) continue; const k = T.li.state(q, T.t)[0]; if (k === 2 && T.li.state(q, T.t - .5)[0] === 2 && kmh > 6 && c.t - (this.roodT ?? -99) > 12) { this.roodT = c.t; const cam = (this.m.get(e) || []).some(m => m.rl && m.d === d && abs(m.s - q.s) < 45), pol = T.V.some(v => isPol(v.k) && hypot(v.x - P.x, v.y - P.y) < 140); this.heat += .3; if (cam || pol) { if (cam) this.flits = .35; this.zeg('boete', { k: 'rood', plaats: this.plaats(e), bij: cam ? 'roodlichtcamera' : 'politie' }); } else this.zeg('waarsch', { txt: 'Je reed door rood' }); } }
      for (const i of this.tb.get(e) || []) { const t = this.traj[i], q = t.path[0]; if (q.d === d && tus(q.s0 + (q.s0 === (d > 0 ? 0 : G.len[e]) ? d * .01 : 0)) || q.d === d && this.v.e !== e && abs(a - q.s0) < 1) this.tj = { t, i, t0: c.t, D: 0, k: 0 }; } });
    // trajectcontrole
    const j = this.tj; if (j) { const p = j.t.path; let n = -1; for (let k = j.k; k < min(p.length, j.k + 6); k++) if (p[k].e === me.e && p[k].d === me.d) { n = k; break; } if (n < 0) { j.weg = (j.weg || 0) + dt; if (j.weg > 4) { this.klaar(j, c, P); this.tj = null; } } else { j.weg = 0; j.k = n; const q = p[n]; let D = 0; for (let k = 0; k < n; k++) D += abs(p[k].s1 - p[k].s0); D += (me.s - q.s0) * q.d; j.D = max(j.D, D); j.gem = j.D / max(1, c.t - j.t0) * 3.6; if (n === p.length - 1 && (q.s1 - me.s) * q.d < 6) { this.klaar(j, c, P); this.tj = null; } } }
    // rijgedrag dat de politie opvalt
    if (over >= 9) { this.heat += dt * .0032 * over; if (!this.top || c.t - this.top.t > 90 || over > this.top.o) this.top = { o: over, t: c.t, w: soortWeg(G, me.e) }; } if (me.fout && kmh > 12 && !P.yards?.some(B => hypot(B.x - P.x, B.y - P.y) < 80)) { if ((this.fo += dt) > (G.ow[me.e] ? 3.5 : 14) && !this.foT) { this.foT = 1; this.heat += .8; this.zeg('boete', { k: 'spook', plaats: this.plaats(me.e), bij: 'melding van weggebruikers' }); } } else { this.fo = max(0, this.fo - dt); if (this.fo === 0) this.foT = 0; }
    const X = T.dicht.get(me.e); if (X && me.d > 0) for (const x of X) if (me.s > x.s0 + 2 && me.s < x.s1 && x.lanes.includes(me.lane) && abs(me.dl) < 1.2 && kmh > 20 && !x.boet) { x.boet = 1; this.zeg('boete', { k: 'kruis', plaats: this.plaats(me.e), bij: 'camera boven de weg' }); }
    const bu = this._rand(me); if (G.cls[me.e] < 2 && bu > .6 && kmh > 45 && !G.link[me.e]) { if ((this.st += dt) > 6) { this.st = -25; this.heat += .25; this.zeg('waarsch', { txt: 'De vluchtstrook is alleen voor noodgevallen' }); } } else if (this.st > 0) this.st = 0; else this.st = min(0, this.st + dt);
    if (G.cls[me.e] < 2 && !G.link[me.e] && bu < .2 && kmh < 2 && !this.pol) { const vrij = !T.V.some(v => { const f = (v.x - P.x) * cos(P.a) + (v.y - P.y) * sin(P.a); return f > 4 && f < 45 && abs(-(v.x - P.x) * sin(P.a) + (v.y - P.y) * cos(P.a)) < 3; }); this.sl = vrij ? (this.sl || 0) + dt : 0; if (this.sl > 45) { this.sl = -120; this.zeg('boete', { k: 'stil', plaats: this.plaats(me.e), bij: 'politie' }); } } else this.sl = 0;
    this._politie(dt, P, me, c); this.v = { e: me.e, s: me.s, d: me.d }; return this.uit;
  }
  /** hoe ver rechts van de rijstroken */
  _rand(me) { const S = this.G.section(me.e, me.s, this.sc ||= {}); return me.d > 0 ? me.lat - S.r : S.l - me.lat; }
  klaar(j, c, P) { const D = j.D; if (D < j.t.len * .9) return; const gem = D / (c.t - j.t0) * 3.6, m = this.max(j.t.path[0].e, c.uur), o = floor(gem - 3) - m; if (o >= 4) this.zeg('boete', { k: 'snel', over: o, kmh: Math.round(gem), max: m, soort: soortWeg(this.G, j.t.path[0].e), plaats: j.t.n, bij: 'trajectcontrole' }); else this.zeg('goed', { txt: `Trajectcontrole ${j.t.n}: gemiddeld ${Math.round(gem)} km/h`, xp: 12 }); void P; }
  // ---------- politie ----------
  /** o.reden: snelheid | aanrijding | controle */
  roep(P, me, reden) { const T = this.T, G = this.G; if (this.pol || !me || T.spoed) return false; const p = loop(G, me.e, me.s, me.d, -190); if (!p) return false; const v = T.make(T.pol(), p.e, p.s, p.d, max(0, min(G.nl(p.e, p.d) - 1, 1))); if (T.V.some(o => o !== v && hypot(o.x - v.x, o.y - v.y) < 11)) { T.kill(v); return false; } v.keep = true; v.zw = 1; v.T = .5; v.A = 3.4; v.brutaal = 99; v.v = min(34, abs(P.v) + 8); v.hz = () => { v.brutaal = 99; }; T.spoed = v; this.pol = { v, f: 'komt', t: 0, reden, w: 0 }; return true; }
  stopPol() { const p = this.pol; if (!p) return; const v = p.v; if (this.T.spoed === v) this.T.spoed = null; if (!v.dead) { v.keep = false; v.zw = 0; v.hz = null; v.vx = undefined; v.brutaal = 0; v.stat = false; v.off = 0; v.ind = 0; } this.pol = null; }
  _politie(dt, P, me, c) {
    const T = this.T, G = this.G; this.next -= dt; if (!this.pol) { if (me && this.heat > .75 && Math.random() < dt * .09) { if (this.roep(P, me, 'gedrag')) this.heat = .3; } else if (me && this.next < 0) { this.next = 1500 + Math.random() * 2400; if (abs(P.v) > 12 && Math.random() < .55) this.roep(P, me, 'controle'); } return; }
    const p = this.pol, v = p.v; p.t += dt; if (v.dead) { this.pol = null; T.spoed = null; return; } const f = (v.x - P.x) * cos(P.a) + (v.y - P.y) * sin(P.a), D = hypot(v.x - P.x, v.y - P.y), len = P.tr ? 13.5 : 2, gap = -f - len - v.f; v.li = 2;
    if (p.f === 'komt') { v.vx = max(0, abs(P.v) + max(-6, min(13, (gap - 11) * .32))); if (gap < 34 && gap > -4 && D < 60) { p.f = 'volgt'; p.t = 0; this.zeg('politie', { fase: 'volgt', reden: p.reden }); } else if (p.t > 75) this.stopPol(); return; }
    if (p.f === 'volgt') { v.vx = gap < 6 ? 0 : max(0, abs(P.v) + max(-7, min(8, (gap - 11) * .32))); const bu = me ? this._rand(me) : 9, veilig = !me || me.ov > .5 || bu > -1.5 || G.berm(me.e, me.s, me.d) < 1.9; if (abs(P.v) < .4) { p.w += dt; if (p.w > 2.5) { p.f = 'praat'; p.t = 0; v.vx = 0; this.zeg('politie', { fase: 'praat', reden: p.reden, veilig }); } } else p.w = 0; if (p.t > 95 && abs(P.v) > 5) { this.zeg('boete', { k: 'stop', plaats: me ? this.plaats(me.e) : '', bij: 'politie' }); this.zeg('politie', { fase: 'weg' }); this.stopPol(); this.next = 1200; } return; }
    if (p.f === 'praat') { v.vx = 0; if (p.klaar) { p.f = 'weg'; p.t = 0; } return; } if (p.t > 4) this.stopPol(); void c;
  }
  klaarPol() { if (this.pol) this.pol.klaar = 1; }
}

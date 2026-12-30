// Mensen op straat: waar ze lopen, wat ze doen en hoe ze op jou reageren. Hier zit alleen het gedrag; volkbeeld.js tekent ze.
// Ze lopen over de echte stoepen en fietspaden (stoep.js), steken over als er ruimte is en springen opzij als je op ze af komt.
import { Stoep, LOOP, FIETS } from './stoep.js';
import { VROUW, MAN, ROK, berijder } from './fietsen.js';
const { min, max, abs, hypot, cos, sin, atan2, floor, exp, sqrt, PI } = Math, KM = 1000, TEG = 62.5, clamp = (v, a, b) => v < a ? a : v > b ? b : v, wrap = a => a - 2 * PI * Math.round(a / (2 * PI));
/** nummers in mens.bin; de gewone mannen en vrouwen staan in fietsen.js */
const WERK = [24, 25], KOERIER = 26;
/** voetgangers per meter gevel op het drukste moment: schuur, huis, flat, bedrijf, kantoor, winkel, boerderij, kas, kerk, loods, school, parkeergarage, tuinmuur */
const GEVEL = [0, .010, .018, .009, .017, .085, .001, 0, .010, .003, .020, .012, 0];
/** hoe druk is het op dit uur? bij winkels en in woonstraten */
const lijn = (L, u) => { for (let i = 1; i < L.length; i++) if (u <= L[i][0]) { const [a, x] = L[i - 1], [b, y] = L[i]; return x + (y - x) * (u - a) / (b - a); } return L[L.length - 1][1]; };
const WINKEL = [[0, .05], [5, .02], [7, .15], [9, .6], [11, 1], [17, 1], [18.5, .6], [21, .35], [24, .05]], STRAAT = [[0, .04], [5, .03], [6.5, .3], [8, .9], [9.5, .55], [15, .7], [17, 1], [19, .8], [22, .3], [24, .04]];
const TRAP = [[0, .06], [5, .04], [6.5, .35], [8, 1], [9.2, .55], [12, .5], [15, .72], [17, 1], [18.5, .65], [21, .3], [24, .06]];
export const drukte = (uur, winkel) => lijn(WINKEL, uur) * winkel + lijn(STRAAT, uur) * (1 - winkel);

export class Volk {
  constructor(G, T, rng = Math.random) { this.G = G; this.T = T; this.r = rng; this.L = []; this.ev = []; this.S = null; this.grond = null; this.dicht = 1; this.cap = 64; this.t = 0; this.tg = []; this.tx = this.ty = 1e9; this.tt = 0; this.sp = 0; this.gebruik = new Uint8Array(32); this.nr = 0; this.Z = new Map(); this.zt = 0; this.hek = []; this.vol = true; this.fg = []; this.om = []; this.ge = []; }
  /** ch: kaartblokken; grond(x, y): hoogte of null */
  koppel(ch, grond) { this.S = new Stoep(ch); this.ch = ch; this.grond = grond; this.T.opWis = () => this.wis(); this.wis(); }
  fris(c, aan) { if (!this.S) return; this.S.fris(c); this.tt = 0; if (aan) for (const p of this.L) { if (p.x >= c.cx * KM && p.y >= c.cy * KM && p.x < c.cx * KM + KM && p.y < c.cy * KM + KM) p.b = p.a = null; } }
  wis() { this.L.length = 0; this.om.length = 0; this.gebruik.fill(0); this.vol = true; this.hek.length = 0; this.tt = 0; this.tx = 1e9; }

  // ---------- wie zijn er? ----------
  /** hoeveel mensen horen in deze tegel van 62,5 m thuis? w = op het drukste moment, s = deel winkels */
  _drukte(c, i, j) {
    const B = this.S._blok(c), D = B.D ||= new Array(256), n = j * 16 + i; if (D[n]) return D[n]; const W = c.o.muren; let w = 0, s = 0; for (const k of B.M[n]) { const l = min(TEG, hypot(W[k + 2] - W[k], W[k + 3] - W[k + 1])), u = W[k + 6] % 16, q = l * (GEVEL[u] || 0); w += q; if (u === 5) s += q; }
    let st = 0, f = 0; const T = this.S._tegel(c, i, j); for (let k = 0; k < T.length; k += 3) if (LOOP[T[k]]) st += 3; else if (FIETS[T[k]]) f += 3; return D[n] = { w: w * min(1, st / 420), s: w ? s / w : 0, f: f * .25 / 2.3, g: w };
  }
  _buurt(x, y) {
    const R = 185, L = this.tg = [], F = this.fg = []; for (let a = floor((x - R) / TEG); a <= (x + R) / TEG; a++) for (let b = floor((y - R) / TEG); b <= (y + R) / TEG; b++) { const X = (a + .5) * TEG, Y = (b + .5) * TEG; if (hypot(X - x, Y - y) > R) continue; const cx = floor(X / KM), cy = floor(Y / KM), c = this.ch.get(cx * 4096 + cy); if (!c || c.lod || !c.vloer || !c.o?.muren) continue; const i = floor((X - cx * KM) / TEG), j = floor((Y - cy * KM) / TEG), q = this._drukte(c, i, j); if (q.f > 12) F.push({ X, Y, f: q.f, g: q.g, n: 0 }); if (q.w <= .05) continue; let z = 1e9; for (const e of this.G.near(X, Y, 90, this.nq ||= [])) if (this.G.cls[e.e] > 1) z = min(z, e.d); L.push({ X, Y, w: q.w * (z < 28 ? 1 : z < 48 ? .6 : .22), s: q.s, n: 0 }); }   /* in straten waar je niet kunt rijden zie je ze toch niet */
    for (const q of F) { let g = 0; for (const o of F) if (abs(o.X - q.X) < 130 && abs(o.Y - q.Y) < 130) g += o.g; for (const o of L) if (abs(o.X - q.X) < 130 && abs(o.Y - q.Y) < 130) g += o.w * .5; q.wil0 = q.f / 100 * (.22 + min(2.1, g * .16)); }   /* in de stad fietsen er meer dan langs een provinciale weg */
    this.tx = x; this.ty = y;
  }
  _model(rol) { const r = this.r, L = rol === 'werk' ? WERK : rol === 'koerier' ? [KOERIER] : r() < .5 ? VROUW : MAN; let b = L[0], bw = 99; for (const m of L) { if (rol === 'fiets' && ROK.has(m)) continue; const w = this.gebruik[m] + r(); if (w < bw) { bw = w; b = m; } } return b; }
  _nieuw(x, y, h, o = {}) { const r = this.r, m = o.m ?? this._model(o.rol), p = { id: ++this.nr, m, x, y, z: this.grond?.(x, y) ?? 0, h, v: 0, vw: 1.05 + r() * .5, st: 'loop', t: 0, a: null, b: null, n: null, zij: r() * 1.15 - .2, gr: null, loop: 0, sta: null, seed: r(), s: .965 + r() * .06, kijk: 0, leeft: 0, zt: 0, ...o }; this.gebruik[m]++; this.L.push(p); return p; }
  /** fietser op (x, y) in richting h */
  _fietser(x, y, h, o = {}) { const B = berijder(this.r, o.m ?? this._model('fiets'), o.fm); return this._nieuw(x, y, h, { ...B, zij: .45 + this.r() * .45, pad: null, ...o }); }
  /** rijdt iemand hier aan de goede kant van de weg? het fietspad ligt rechts, dus de weg ligt links */
  _goed(P, h) { let b = null, bd = 17; for (const q of this.G.near(P.x, P.y, 17, this.nq ||= [])) if (q.o <= 0 && q.d < bd && this.G.cls[q.e] > 0) { bd = q.d; b = { e: q.e, s: q.s }; } if (!b) return 1; const g = this.G.pos(b.e, b.s, 0, {}), links = cos(h) * (g.y - P.y) - sin(h) * (g.x - P.x) > 0; return links ? 1 : P.r > 1.3 ? .45 : .02; }
  _fietsbij(q, x, y, dm) {
    const r = this.r, S = this.S; for (let k = 0; k < 14; k++) {
      const X = q.X + (r() - .5) * TEG, Y = q.Y + (r() - .5) * TEG, P = S.punt(floor(X / 5), floor(Y / 5), true); if (!P || P.r < .4 || hypot(P.x - x, P.y - y) < dm || this.L.some(p => abs(p.x - P.x) < 3.4 && abs(p.y - P.y) < 3.4)) continue; let e = null, bw = 0; for (const o of S.buren(P)) { const w = this._goed(P, o.h) * (.3 + r()); if (w > bw) { bw = w; e = o; } } if (!e || bw < .02) continue;
      const p = this._fietser(P.x, P.y, e.h, { pad: [P, e.p], b: e.p }); p.v = p.vw; if (P.r > .85 && r() < .24) { const g = [p]; p.gr = g; p.vw *= .92; const m = this._fietser(P.x, P.y, e.h, { volgt: p, plek: -1 }); m.vw = p.vw; m.v = p.v; m.gr = g; g.push(m); const n = this._ernaast(m, p); m.x = n[0]; m.y = n[1]; return 2; } return 1;
    } return 0;
  }
  _weg(i) { const p = this.L[i]; this.gebruik[p.m]--; p.weg = true; this.L[i] = this.L[this.L.length - 1]; this.L.pop(); if (p.gr) { const g = p.gr; g.splice(g.indexOf(p), 1); if (g.length === 1) g[0].gr = null; } }
  /** mensen bijzetten in tegel q; dm = minstens zo ver van de truck */
  _bij(q, x, y, dm) {
    const r = this.r, S = this.S; for (let k = 0; k < 10; k++) {
      const X = q.X + (r() - .5) * TEG, Y = q.Y + (r() - .5) * TEG, P = S.punt(floor(X / 4), floor(Y / 4)); if (!P || P.r < .3 || hypot(P.x - x, P.y - y) < dm || this.L.some(p => abs(p.x - P.x) < 1.1 && abs(p.y - P.y) < 1.1)) continue; const B = S.buren(P); if (!B.length) continue; const e = B[floor(r() * B.length)], w = r(), ruim = P.r > 1.05, staan = ruim ? .14 + .22 * q.s : .03;
      if (w < staan) { // staand groepje, bellen, op iemand wachten
        const n = r() < .55 ? 2 + (r() < .3) : 1, h0 = r() * 2 * PI; if (n === 1) { this._nieuw(P.x, P.y, h0, { st: 'sta', duur: 15 + r() * 60, sta: ['cell_phone_textmessage', 'idle_waiting_01', 'idle_look_around_01', 'cell_phone_talk_01', 'hold_bag_idle'][floor(r() * 5)], a: P, b: null }); return 1; }
        const g = [], R = .52 + n * .07; for (let i = 0; i < n; i++) { const h = h0 + i * 2 * PI / n; const p = this._nieuw(P.x + cos(h) * R, P.y + sin(h) * R, h + PI, { st: 'praat', duur: 1e9, a: P, sta: null, beurt: i === 0 }); p.gr = g; g.push(p); } g.tot = 25 + r() * 120; g.wissel = 3; return n;
      }
      const ren = w > .97 && q.s < .3, rol = w > .955 && w < .965 ? 'werk' : w > .965 && w < .97 ? 'koerier' : undefined, p = this._nieuw(P.x, P.y, e.h, { a: P, b: e.p, rol, ...(ren ? { vw: 2.7 + r() * .7, ren: 1 } : {}) }); p.v = p.vw; if (!ren && !rol && r() < .32) { const g = [p]; p.gr = g; const m = this._nieuw(P.x, P.y, e.h, { volgt: p, plek: r() < .5 ? 1 : -1 }); m.vw = p.vw; m.v = p.v; m.gr = g; g.push(m); const n = this._naast(m, p); m.x = n[0]; m.y = n[1]; return 2; } return 1;
    } return 0;
  }

  // ---------- zebra's ----------
  _zebras(x, y) { const G = this.G, S = this.S; for (const [k, z] of this.Z) if (hypot(z.x - x, z.y - y) > 260) this.Z.delete(k); for (const q of G.near(x, y, 170, [])) for (const f of G.extra.get(q.e) || []) { if (f.type !== 3) continue; const k = q.e + '_' + Math.round(f.s); if (this.Z.has(k)) continue; const o = G.pos(q.e, f.s, 0, {}); if (hypot(o.x - x, o.y - y) > 170) continue; const uit = []; for (const z of [1, -1]) { const nx = o.ty * z, ny = -o.tx * z; let d = 1; while (d < 13 && !(LOOP[S.op(o.x + nx * d, o.y + ny * d)])) d += .4; if (d >= 13) break; const X = o.x + nx * (d + .3), Y = o.y + ny * (d + .3); let b = null, bd = 7; for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const p = S.punt(floor(X / 4) + i, floor(Y / 4) + j); if (!p) continue; const e = hypot(p.x - X, p.y - Y); if (e < bd && S.recht(X, Y, p.x, p.y, LOOP, .05)) { bd = e; b = p; } } if (!b) break; uit.push({ x: X, y: Y, p: b }); } if (uit.length === 2) this.Z.set(k, { x: o.x, y: o.y, e: q.e, s: f.s, A: uit[0], B: uit[1] }); } this.zp = new Map(); for (const z of this.Z.values()) for (const [a, b] of [[z.A, z.B], [z.B, z.A]]) this.zp.set(a.p, { x0: a.x, y0: a.y, x1: b.x, y1: b.y, p: b.p, zebra: z }); }

  // ---------- lopen ----------
  /** aangekomen bij punt b: waarheen nu? */
  _kies(p) {
    const r = this.r, S = this.S, b = p.b, h = atan2(b.y - p.a.y, b.x - p.a.x); if (!p.volgt && this.t - p.zt > 25) { const z = this.zp?.get(b); if (z && r() < .55) { p.zt = this.t; return { over: z }; } if (r() < .035) { const o = S.over(b, h + (r() < .5 ? 1 : -1) * PI / 2, 11); p.zt = this.t; if (o && this._mag(o)) return { over: o }; } }
    let e = null, bw = 0; for (const q of S.buren(b)) { if (q.p === p.a) continue; const dh = abs(wrap(q.h - h)); if (dh > 2.5) continue; const w = exp(-dh * 1.7) * (q.d + 1) * (.35 + r()) * min(1, .4 + q.p.r); if (w > bw) { bw = w; e = q; } } if (e) return { p: e.p };
    for (const d of [0, .8, -.8, PI / 2, -PI / 2]) { const o = S.over(b, h + d, 13); if (o && this._mag(o)) return { over: o }; } return { p: p.a, om: 1 };
  }
  /** hier oversteken? niet op wegen waar harder dan 50 wordt gereden */
  _mag(o, fi) { const G = this.G; for (const q of G.near((o.x0 + o.x1) / 2, (o.y0 + o.y1) / 2, 14, this.nq ||= [])) if (q.o <= 0 && (G.cls[q.e] < 2 || G.lim[q.e] > (fi ? 80 : 55))) return false; return true; }
  /** staat de truck tussen p en (X, Y)? dan de richting waarin je eromheen gaat, anders null. m = afstand die je houdt */
  _omheen(p, X, Y, m) {
    const P = this.P, O = this.po; if (!P || !O || abs(P.v) > 2 || abs(p.x - P.x) > 26 || abs(p.y - P.y) > 26 || abs(P.z - p.z) > 2.5) { p.om = null; return null; }
    const D = hypot(X - p.x, Y - p.y) || 1, V = max(D, 3 + p.v * .8), dx = (X - p.x) / D, dy = (Y - p.y) / D, H = 1.27 + m; let q = null;
    for (let i = 0; i < O.length; i++) {
      const [ox, oy, a, r0, r1] = O[i], c = cos(a), s = sin(a), a0 = r0 - m, a1 = r1 + m, u = (p.x - ox) * c + (p.y - oy) * s, w = -(p.x - ox) * s + (p.y - oy) * c, du = dx * c + dy * s, dw = -dx * s + dy * c; let t0 = 0, t1 = V, eind = false;
      if (abs(du) < 1e-6) { if (u < a0 || u > a1) continue; } else { const k0 = (a0 - u) / du, k1 = (a1 - u) / du; if (min(k0, k1) > t0) { t0 = min(k0, k1); eind = true; } t1 = min(t1, max(k0, k1)); }
      if (abs(dw) < 1e-6) { if (abs(w) > H) continue; } else { const k0 = (-H - w) / dw, k1 = (H - w) / dw; if (min(k0, k1) > t0) { t0 = min(k0, k1); eind = false; } t1 = min(t1, max(k0, k1)); }
      if (t0 >= t1 || q && q.t <= t0) continue; let bij = 0; if (t0 === 0) { const e = min(u - a0, a1 - u); eind = e < H - abs(w); bij = 1; } q = { t: t0, i, eind, bij, a, u, w, a0, a1, wt: w + dw * D, ut: u + du * D, du, c, s, ox, oy };
    }
    if (!q) { p.om = null; return null; } p.omd = q.t; const oud = p.om, vast = oud && oud.i === q.i && oud.eind === q.eind; let k = vast ? oud.k : 0;
    if (!k) { const vrij = j => { const [U, W] = q.eind ? [q.u, j * (H + .5)] : [j > 0 ? q.a1 + .5 : q.a0 - .5, q.w]; return this.S.op(q.ox + q.c * U - q.s * W, q.oy + q.s * U + q.c * W) ? 0 : 14; }, prijs = j => q.eind ? H - j * q.w + max(0, H - j * q.wt) + vrij(j) : (j > 0 ? q.a1 - q.u + max(0, q.a1 - q.ut) : q.u - q.a0 + max(0, q.ut - q.a0)) + (q.du * j > .3 ? -4 : 0) + vrij(j); k = prijs(1) <= prijs(-1) ? 1 : -1; p.om = { i: q.i, eind: q.eind, k }; }
    let h = q.a + (q.eind ? k * PI / 2 : k > 0 ? 0 : PI); if (q.bij) { const uit = q.eind ? (q.u > (q.a0 + q.a1) / 2 ? q.a : q.a + PI) : q.a + (q.w > 0 ? 1 : -1) * PI / 2; h = atan2(sin(h) + sin(uit) * .7, cos(h) + cos(uit) * .7); } return h;
  }
  _stuur(p, X, Y, dt, vt, dr = 3.4) { let wil = atan2(Y - p.y, X - p.x) + (p.wijk || 0); const om = this._omheen(p, X, Y, .5); if (om !== null) { wil = om; vt = min(vt, 1.5); } const dh = wrap(wil - p.h), m = dr * dt * (p.v < .3 ? 1.4 : 1); p.h += clamp(dh, -m, m); vt *= 1 - .75 * min(1, max(0, abs(dh) - .3)); p.v += clamp(vt - p.v, -3.4 * dt, 1.9 * dt); p.x += cos(p.h) * p.v * dt; p.y += sin(p.h) * p.v * dt; }
  /** plaats naast degene met wie je loopt; op een smalle stoep erachter */
  _naast(m, p) { const c = cos(p.h), s = sin(p.h), k = m.plek * .66, x = p.x + s * k - c * .08, y = p.y - c * k - s * .08; if (p.st === 'over' || LOOP[this.S.op(x + s * m.plek * .18, y - c * m.plek * .18)]) return [x, y]; return [p.x - c * .95 + s * m.plek * .12, p.y - s * .95 - c * m.plek * .12]; }
  _lopen(p, dt) {
    const S = this.S; if (!p.b) { const P = S.punt(floor(p.x / 4), floor(p.y / 4)), B = P && S.buren(P); if (!B?.length) { p.kwijt = (p.kwijt || 0) + dt; p.v = max(0, p.v - 2 * dt); return; } p.a = P; p.b = B[floor(this.r() * B.length)].p; p.n = null; p.kwijt = 0; }
    const A = p.a, C = p.b; let dx = C.x - A.x, dy = C.y - A.y; const l = hypot(dx, dy) || 1; dx /= l; dy /= l; const s = (p.x - A.x) * dx + (p.y - A.y) * dy; if (s > l - 1.7 && !p.n) p.n = this._kies(p);
    if (s > l - .3) { const n = p.n; p.n = null; if (n.over) { this._oversteek(p, n.over); return; } p.a = C; p.b = n.p; if (n.om) { p.st = 'sta'; p.duur = 1.5 + this.r() * 4; p.sta = 'idle_look_around_01'; p.t = 0; } return; }
    let u = s + 1.3 + p.v * .25, X, Y, R = min(A.r, C.r), nx = dy, ny = -dx; if (u > l && p.n?.p) { const D = p.n.p; let ex = D.x - C.x, ey = D.y - C.y; const m = hypot(ex, ey) || 1; ex /= m; ey /= m; u = min(u - l, m); X = C.x + ex * u; Y = C.y + ey * u; nx = ey; ny = -ex; R = min(R, D.r); } else { u = min(u, l); X = A.x + dx * u; Y = A.y + dy * u; } const o = p.zij * max(0, R - .4) * .85; if (abs(o) > .05 && LOOP[S.op(X + nx * o * 1.15, Y + ny * o * 1.15)]) { X += nx * o; Y += ny * o; } this._stuur(p, X, Y, dt, p.vw * (p.gr && p.gr.length > 1 ? .92 : 1));
  }

  // ---------- fietsen ----------
  /** volgende punt van het fietspad na A en C: liefst rechtdoor, en aan de goede kant van de weg */
  _verder(A, C) {
    const r = this.r, h = atan2(C.y - A.y, C.x - A.x), K = []; for (const q of this.S.buren(C)) { const dh = abs(wrap(q.h - h)); if (q.p !== A && dh < 1.65) K.push([q, dh]); } if (K.length < 2) return K[0]?.[0].p; const keus = K.some(a => K.some(b => abs(wrap(a[0].h - b[0].h)) > .6)); let e = null, bw = 0;
    for (const [q, dh] of K) { const w = exp(-dh * 2.6) * (q.d + 2) * (.55 + r() * .45) * min(1, .3 + q.p.r) * (keus ? this._goed(C, q.h) : 1); if (w > bw) { bw = w; e = q; } } return e?.p;
  }
  /** heeft een fietser die hier rechtdoor gaat voorrang op het verkeer dat hij kruist? */
  _voorrang(o, h) { const G = this.G, z = this.grond?.(o.x0, o.y0) ?? 0, L = o.G ||= this._wegen((o.x0 + o.x1) / 2, (o.y0 + o.y1) / 2, z), dwars = L.filter(g => abs(cos(h) * g.tx + sin(h) * g.ty) < .75); if (!dwars.length) return 0; const c1 = min(...dwars.map(g => G.cls[g.e])); let c2 = 9; for (const q of G.near(o.x0, o.y0, 24, [])) if (q.o <= 0 && abs(q.z - z) < 3 && abs(cos(h) * q.tx + sin(h) * q.ty) > .8) c2 = min(c2, G.cls[q.e]); return c2 < c1 || c2 === c1 && dwars.some(g => (G.feats.get(g.e) || []).some(f => f.type === 1 && abs(f.s - g.s) < 25)) ? 1 : 0; }
  /** het fietspad houdt op: oversteken, over de rijbaan verder, of omkeren */
  _einde(p, A, C) {
    const G = this.G, h = atan2(C.y - A.y, C.x - A.x); for (const d of [0, .7, -.7]) { const o = this.S.over(C, h + d, 27); if (!o || !this._mag(o, true)) continue; o.voor = abs(wrap(o.h - h)) < .6 && this._voorrang(o, h); return { over: o }; }
    let b = null; for (const q of G.near(C.x, C.y, 10, [])) { if (q.o > 0 || G.cls[q.e] < 2 || G.lim[q.e] > (G.cls[q.e] < 3 ? 50 : 60) || G.link[q.e] || abs(q.z - p.z) > 2) continue; const k = cos(h) * q.tx + sin(h) * q.ty, d = k > 0 ? 1 : -1; if (abs(k) < .6 || d < 0 && G.ow[q.e] || b && b.ver < q.d) continue; b = { e: q.e, s: q.s, d, ver: q.d }; } return b ? { weg: b } : { om: 1 };
  }
  /** rijdt mee met het gewone verkeer: vanaf hier is hij van traffic.js */
  _baanop(p, b) { const T = this.T, v = T.make('fiets', b.e, b.s, b.d, 0, { rf: { k: 'fiets', m: p.m, fm: p.fm, kl: p.kl, sp: p.sp, seed: p.seed, vw: p.vw, s: p.s, vb: p.vb } }); v.v = p.v; v.dd = p.af || 0; v.zx = p.x - v.x; v.zy = p.y - v.y; v.h = p.h; const i = this.L.indexOf(p); if (i >= 0) this._weg(i); }
  /** nummer van het dichtstbijzijnde fietspad, in de richting waarin hij al rijdt */
  _haakaan(p) { const S = this.S, i = floor(p.x / 5), j = floor(p.y / 5); let A = null, d0 = 8; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const q = S.punt(i + a, j + b, true), d = q ? hypot(q.x - p.x, q.y - p.y) : 9; if (d < d0) { d0 = d; A = q; } } if (!A) return false; let e = null, bw = -9; for (const q of S.buren(A)) { const w = cos(q.h - p.h) - q.d * .02; if (w > bw) { bw = w; e = q; } } if (!e) return false; p.pad = [A, e.p]; p.b = e.p; p.eind = null; p.kwijt = 0; return true; }
  /** staat of komt er zo een auto op zijn pad? */
  _auto(p) { const c = cos(p.h) * p.v, s = sin(p.h) * p.v; for (const v of this.T.V) { const dx = p.x - v.x, dy = p.y - v.y; if (dx > 26 || dx < -26 || dy > 26 || dy < -26 || v.fi || abs(v.z - p.z) > 3) continue; const ch = cos(v.h), sh = sin(v.h); for (const t of [.3, .75, 1.25]) { const X = dx + (c - ch * v.v) * t, Y = dy + (s - sh * v.v) * t, u = X * ch + Y * sh, w = -X * sh + Y * ch; if (u > -(v.b || 2) - 1 && u < v.f + 1 && abs(w) < v.w / 2 + .5) return true; } } return false; }
  _trap(p, X, Y, dt, vt, rem = 2.4) {
    let wil = atan2(Y - p.y, X - p.x); const om = this._omheen(p, X, Y, .7); if (om !== null) { p.wo = (p.wo || 0) + dt; if (p.wo < 2 + p.seed * 4) vt = min(vt, sqrt(3 * max(0, p.omd - 1))); else { wil = om; vt = min(vt, 1.7); } } else if (p.wo) p.wo = max(0, p.wo - dt * .5);
    const g = min(2.2, 3.6 / max(1.2, p.v)), dh = wrap(wil - p.h), w0 = p.gier || 0; p.gier = w0 + clamp(clamp(dh * 2.8, -g, g) - w0, -7 * dt, 7 * dt); p.h = wrap(p.h + p.gier * dt * min(1, p.v / .7)); vt *= 1 - .7 * min(1, max(0, abs(dh) - .4)); p.rem = vt < p.v - .5; p.v += clamp(vt - p.v, -rem * dt, (p.fm === 'febike' || p.fm === 'ffat' ? 1.5 : .95) * dt); p.x += cos(p.h) * p.v * dt; p.y += sin(p.h) * p.v * dt;
  }
  _rijden(p, dt) {
    if ((!p.pad || !p.b) && !this._haakaan(p)) { p.kwijt = (p.kwijt || 0) + dt; p.rem = true; p.v = max(0, p.v - 2 * dt); p.x += cos(p.h) * p.v * dt; p.y += sin(p.h) * p.v * dt; return; }
    const L = p.pad; let l, s, dx, dy; for (;;) { const A = L[0], C = L[1]; dx = C.x - A.x; dy = C.y - A.y; l = hypot(dx, dy) || 1; dx /= l; dy /= l; s = (p.x - A.x) * dx + (p.y - A.y) * dy; if (s < l || L.length < 3) break; L.shift(); } p.b = L[1];
    let rest = l - s; for (let i = 2; i < L.length; i++) rest += hypot(L[i].x - L[i - 1].x, L[i].y - L[i - 1].y);
    while (rest < 16 && !p.eind) { const n = L.length, q = this._verder(L[n - 2], L[n - 1]); if (q) { rest += hypot(q.x - L[n - 1].x, q.y - L[n - 1].y); L.push(q); } else p.eind = this._einde(p, L[n - 2], L[n - 1]); } p.rest = rest;
    const E = p.eind; if (E?.over && rest < 6) { p.eind = null; this._oversteek(p, E.over); return; } if (E && !E.over && rest < 1) { p.eind = null; if (E.weg) { this._baanop(p, E.weg); return; } if (this.P && hypot(p.x - this.P.x, p.y - this.P.y) > 75) { this._weg(this.L.indexOf(p)); return; } const n = L.length; p.pad = [L[n - 1], L[n - 2]]; p.b = p.pad[1]; return; }
    // snelheid: rustig door een scherpe bocht
    let vt = p.vw, D = l - s, ax = dx, ay = dy; for (let i = 2; i < L.length && D < 14; i++) { const ex = L[i].x - L[i - 1].x, ey = L[i].y - L[i - 1].y, m = hypot(ex, ey) || 1, k = Math.acos(clamp((ax * ex + ay * ey) / m, -1, 1)); if (k > .55) { const vb = max(1.8, 6.2 - 4.2 * k); vt = min(vt, sqrt(vb * vb + 2.4 * max(0, D - 1))); } D += m; ax = ex / m; ay = ey / m; } if (E && !E.over) vt = min(vt, 1 + sqrt(2.2 * max(0, rest)));
    // mikpunt een eindje vooruit, rechts van het midden
    let u = s + 1.4 + .55 * p.v, i = 1, m = l, x0 = L[0].x, y0 = L[0].y, ex = dx, ey = dy, R = min(L[0].r, L[1].r); while (u > m && i < L.length - 1) { u -= m; x0 = L[i].x; y0 = L[i].y; i++; ex = L[i].x - x0; ey = L[i].y - y0; m = hypot(ex, ey) || 1; ex /= m; ey /= m; R = min(R, L[i].r); } u = min(u, m + 2); let X = x0 + ex * u, Y = y0 + ey * u, uit = 0; const nx = ey, ny = -ex;
    // anderen: inhalen als het kan, anders erachter blijven; tegenliggers rechts laten
    const c = cos(p.h), sn = sin(p.h); for (const q of this.L) { if (q === p || q.gr && q.gr === p.gr || q.st === 'val') continue; const qx = q.x - p.x, qy = q.y - p.y; if (qx > 14 || qx < -14 || qy > 14 || qy < -14) continue; const U = qx * c + qy * sn, W = -qx * sn + qy * c; if (U < .3 || U > 3 + p.v * 1.7 || abs(W) > .95) continue; const vq = q.v * cos(q.h - p.h), gat = U - (q.k === 'fiets' ? 1.95 : 1.15); if (vq > p.v * .35 + .3) { if (R > 1.25 && p.vw > vq + .7) uit = min(uit, -(1.1 + W)); else vt = min(vt, max(0, vq + clamp(gat * .6, -1.5, 3))); } else { uit = W > -.15 ? max(uit, 1.05 - W) : min(uit, -1.05 - W); if (vq > -.4) vt = min(vt, sqrt(2.6 * max(0, gat)) + .25); } }
    const wil = clamp(p.zij * max(0, R - .45) + uit, -max(.2, R - .3), max(.2, R - .3)); p.of = (p.of || 0) + clamp(wil - (p.of || 0), -1.3 * dt, 1.3 * dt); let o = p.of; if (abs(o) > .1 && !FIETS[this.S.op(X + nx * o * 1.2, Y + ny * o * 1.2)]) o *= .4; X += nx * o; Y += ny * o;
    if ((p.at = (p.at || 0) - dt) < 0) { p.at = .12; p.au = this._auto(p); } this._trap(p, X, Y, dt, p.au ? 0 : vt, p.au ? 4.6 : 2.4);
  }
  /** plaats naast of achter degene met wie je fietst */
  _ernaast(m, p) { const c = cos(p.h), s = sin(p.h), k = m.plek * .95, smal = p.st !== 'over' && !FIETS[this.S.op(p.x + s * m.plek * 1.2, p.y - c * m.plek * 1.2)]; return smal ? [p.x - c * 2.4, p.y - s * 2.4] : [p.x + s * k - c * .15, p.y - c * k - s * .15]; }
  _oversteek(p, o) { p.st = 'rand'; p.o = { ...o }; p.t = 0; p.wacht = 0; p.vrij = false; }
  /** verkeerslichten voor het verkeer dat hier gekruist wordt */
  _lichten(o) { if (o.li) return o.li; const G = this.G, x = (o.x0 + o.x1) / 2, y = (o.y0 + o.y1) / 2; o.li = []; for (const g of o.G ||= this._wegen(x, y, this.z0)) for (const f of G.feats.get(g.e) || []) if (f.type === 0 && abs(f.s - g.s) < 32) o.li.push(f); return o.li; }
  /** is er ruimte om over te steken? haast: 0 = voorzichtig, 1 = roekeloos */
  _vrij(o, snel, haast = 0) {
    const L = hypot(o.x1 - o.x0, o.y1 - o.y0), T = L / snel, mx = (o.x0 + o.x1) / 2, my = (o.y0 + o.y1) / 2; if (haast < .8) for (const f of this._lichten(o)) { const [st, nog] = this.T.li.state(f, this.T.t); if (st !== 2 || nog < min(7, T * .7 + 1)) return false; }
    const kan = (x, y, h, v, f, b, traag) => { const c = cos(h), s = sin(h), dx = mx - x, dy = my - y, u = dx * c + dy * s, w = -dx * s + dy * c; if (u < -b - 1.2 || abs(w) > L / 2 + 1.5) return true; const g = u - f; if (abs(v) < .4) return g > 1.3; if (v < 0) return true; if (o.zebra || o.voor) return g > 1.5 && v * v / 2 / max(.4, g - 1.6) < traag; return g / v > T * (1 - .45 * haast) + 1.6 - haast * 1.2; };
    for (const v of this.T.V) { if (abs(v.x - mx) > 90 || abs(v.y - my) > 90 || abs(v.z - this.z0) > 4) continue; if (!kan(v.x, v.y, v.h, v.v, v.f, v.b || 2, 2.6)) return false; } const P = this.P; if (P && abs(P.x - mx) < 110 && abs(P.y - my) < 110 && !kan(P.x, P.y, P.a, P.v, 5.4, P.tr ? 13 : 1.2, 1.9)) return false; for (const q of this.L) if (q.k === 'fiets' && q.v > 1 && abs(q.x - mx) < 40 && abs(q.y - my) < 40 && !kan(q.x, q.y, q.h, q.v, .9, .9, 3)) return false; return true;
  }
  _over(p, dt) {
    const o = p.o; p.t += dt; this.z0 = p.z; const fi = p.k === 'fiets', snel = fi ? 3.8 : max(1.25, p.vw * 1.08);
    if (p.st === 'rand') { const d = hypot(o.x0 - p.x, o.y0 - p.y); if (fi && d < (o.voor ? 9 : 5) && !p.vrij) p.vrij = this._vrij(o, snel, .3); if (d < (fi ? .8 : .28) || p.t > 9) { if (p.vrij && fi) { p.st = 'over'; p.t = 0; return; } p.st = 'kijk'; p.t = 0; p.kt = 0; return; } if (fi) this._trap(p, o.x0, o.y0, dt, p.vrij ? max(3.4, p.vw * .8) : min(p.vw, .3 + sqrt(3.2 * max(0, d - .5)))); else this._stuur(p, o.x0, o.y0, dt, p.vw * min(1, .35 + d)); return; }
    if (p.st === 'kijk') {
      p.rem = true; p.v = max(0, p.v - 4 * dt); const h = atan2(o.y1 - o.y0, o.x1 - o.x0); if (!fi) p.h += clamp(wrap(h - p.h), -3 * dt, 3 * dt); p.wacht += dt; if ((p.kt -= dt) > 0) return; p.kt = .2; const ok = p.wacht > (fi ? .1 : o.zebra ? .9 : .5) && this._vrij(o, snel, p.seed > .94 ? .9 : min(.4, p.wacht / 60));
      if (ok) { p.st = 'over'; p.t = 0; const P = this.P; p.dank = !fi && P && abs(P.v) < 1.2 && p.wacht > 1 && hypot(P.x + cos(P.a) * 5 - (o.x0 + o.x1) / 2, P.y + sin(P.a) * 5 - (o.y0 + o.y1) / 2) < 14 ? 1 : 0; } else if (p.wacht > 30 + p.seed * 30 && !o.zebra && !o.li?.length) { p.st = 'loop'; p.o = null; if (fi) { const [A, C] = p.pad || []; p.pad = A && C ? [C, A] : null; p.b = A || null; } else { p.a = p.b; p.b = null; } } return;
    }
    const d = hypot(o.x1 - p.x, o.y1 - p.y); if (d < (fi ? .9 : .4) || p.t > 25) { const A = { x: p.x, y: p.y, r: .5, i: o.p.i, j: o.p.j, f: fi, b: [{ p: o.p, d: 1, h: p.h }] }; p.st = 'loop'; p.a = A; p.b = o.p; p.o = null; p.n = null; p.pad = fi ? [A, o.p] : null; p.eind = null; return; } if (fi) { const l = hypot(o.x1 - o.x0, o.y1 - o.y0) || 1, k = min(d, 3.5) / l, u = clamp(((p.x - o.x0) * (o.x1 - o.x0) + (p.y - o.y0) * (o.y1 - o.y0)) / l / l + k, 0, 1.15); this._trap(p, o.x0 + (o.x1 - o.x0) * u, o.y0 + (o.y1 - o.y0) * u, dt, max(snel, p.vw * .85)); } else this._stuur(p, o.x1, o.y1, dt, snel, 2.6);
  }

  // ---------- reageren ----------
  /** komt de truck op deze persoon af? beide rijden of lopen door zoals ze nu gaan. Geeft seconden tot de klap en aan welke kant hij staat */
  _gevaar(p) {
    const P = this.P, O = this.po; if (!P || !O || abs(P.z - p.z) > 3) return null; const v = P.v; if (abs(v) < .7 || abs(p.x - P.x) > 45 || abs(p.y - P.y) > 45) return null; const vx = cos(p.h) * p.v, vy = sin(p.h) * p.v, bocht = v > 0 ? Math.tan((P.st || 0) * .7) / 3.7 : 0, R = p.k === 'fiets' ? .6 : .45;
    for (const t of [.12, .3, .5, .75, 1, 1.3, 1.65, 2.05, 2.5]) for (let i = 0; i < O.length; i++) { const [ox, oy, a, r0, r1] = O[i], c = cos(a), s = sin(a), dx = p.x + vx * t - ox, dy = p.y + vy * t - oy, u = dx * c + dy * s - v * t, w0 = -dx * s + dy * c, w = i ? w0 : w0 - bocht * max(0, u + v * t) ** 2 / 2; if (u > r0 - R && u < r1 + R && abs(w) < 1.27 + R) return { t, zij: w, u, i, a }; } return null;
  }
  _schrik(p) {
    const P = this.P, q = this._gevaar(p), fi = p.k === 'fiets'; if (!q) return false; if (q.t > (fi || p.st === 'over' ? 1.5 : 1.35) - p.seed * (fi ? .55 : .35)) { if (q.t < 2.6) p.kijk = 1; return false; } const kant = q.zij >= 0 ? 1 : -1;
    if (fi) { if (p.st !== 'rem') { p.st = 'rem'; p.t = 0; p.o = null; p.boos = 1; this.ge.push({ k: 'bel', x: p.x, y: p.y }); } p.nog = .7; const mee = cos(q.a - p.h) * P.v > 1; p.hs = mee ? q.a + (P.v > 0 ? 1 : -1) * kant * .5 : p.h + clamp(wrap(q.a + kant * PI / 2 - p.h), -.5, .5); p.door = mee && q.u > -1; return true; }
    const h = P.a + kant * PI / 2, vrij = k => { const a = P.a + k * PI / 2; return this.S.op(p.x + cos(a) * 1.3, p.y + sin(a) * 1.3) > 0; }; p.st = 'spring'; p.t = 0; p.duur = .75 + p.seed * .35; p.hs = abs(q.zij) < .5 && !vrij(kant) && vrij(-kant) ? h + PI : h + (P.v > 0 ? -1 : 1) * kant * .25; p.o = null; p.boos = 1; this._los(p); return true;
  }
  /** niet meer samen op pad */
  _los(p) { for (const m of p.gr || []) if (m.volgt === p) m.volgt = null; p.volgt = null; }
  /** wat duwt er tegen dit punt: de truck, of een wagen die na een klap doorschuift? Geeft de kortste weg eruit en hoe hard dat ding gaat */
  _stoot(x, y, z, R) {
    let b = null; const P = this.P, O = this.po, W = this.T.W, vak = (ox, oy, a, r0, r1, H, vx, vy, eigen) => { const c = cos(a), s = sin(a), dx = x - ox, dy = y - oy, u = dx * c + dy * s, w = -dx * s + dy * c; if (u < r0 - R || u > r1 + R || abs(w) > H + R) return; const du = min(u - r0, r1 - u) + R, dw = H + R - abs(w), eind = du < dw, k = eind ? (r1 - u < u - r0 ? 1 : -1) : w > 0 ? 1 : -1, d = eind ? du : dw; if (!b || d < b.d) b = { nx: eind ? c * k : -s * k, ny: eind ? s * k : c * k, d, vx, vy, eigen }; };
    if (P && O && abs(P.z - z) < 2.5 && abs(P.x - x) < 24 && abs(P.y - y) < 24) O.forEach(([ox, oy, a, r0, r1], i) => { const l = W?.eigen && (i ? W.eigen.B : W.eigen.A); vak(ox, oy, a, r0, r1, 1.27, l ? l.vx : cos(a) * P.v, l ? l.vy : sin(a) * P.v, 1); });
    for (const l of W?.L || []) if (!l.speler && l.snel > .8 && abs(l.x - x) < 14 && abs(l.y - y) < 14 && abs((l.zg ?? l.z) - z) < 2.5) vak(l.ox, l.oy, l.a, l.r0, l.r1, l.hb, l.vx, l.vy, W.eigen ? 1 : 0); return b;
  }
  /** raakt een deel van de truck deze persoon? */
  _raak(p) {
    let b = null; if (p.k === 'fiets') { const c = cos(p.h), s = sin(p.h); for (const u of [.62, 0, -.62]) { const q = this._stoot(p.x + c * u, p.y + s * u, p.z, .26); if (q && (!b || q.d > b.d)) b = q; } } else b = this._stoot(p.x, p.y, p.z, .24); if (!b) return;
    const rel = (b.vx - cos(p.h) * p.v) * b.nx + (b.vy - sin(p.h) * p.v) * b.ny; p.x += b.nx * (b.d + .01); p.y += b.ny * (b.d + .01);
    if (rel > 1.5) { p.klap = { vx: b.vx * .78 + b.nx * rel * .25, vy: b.vy * .78 + b.ny * rel * .25, vz: min(3.2, .5 + rel * .16), v: rel }; if (p.k === 'fiets') this._valom(p, b, rel); p.st = 'val'; p.t = 0; p.v = 0; p.o = null; this._los(p); this.ev.push({ t: 'mens', p, dv: rel, eigen: b.eigen }); } else if (p.k === 'fiets') { p.v = 0; p.st = 'rem'; p.t = 0; p.nog = .8; p.hs = p.h; p.o = null; p.door = false; } else if (p.st !== 'spring') { p.st = 'spring'; p.t = 0; p.duur = .5; p.hs = atan2(b.ny, b.nx); p.boos = 1; p.o = null; this._los(p); }
  }
  /** de fiets valt los van wie erop zat */
  _valom(p, b, rel) { const kant = -sin(p.h) * b.nx + cos(p.h) * b.ny >= 0 ? 1 : -1; this.om.push({ fm: p.fm, kl: p.kl, sp: p.sp, seed: p.seed, x: p.x, y: p.y, z: p.z, h: p.h, rol: kant * .15, vr: kant * (.8 + min(3, rel * .25)), kant, vx: b.vx * .5 + b.nx * rel * .3 + cos(p.h) * p.v * .3, vy: b.vy * .5 + b.ny * rel * .3 + sin(p.h) * p.v * .3, w: (this.r() - .5) * min(6, rel * .7), af: p.af || 0, t: 0, lift: p.vb?.pas?.lift || 0 }); if (this.om.length > 24) this.om.shift(); }
  /** een geparkeerde fiets die omver gaat. e = {a richting, v snelheid} */
  omver(b, x, y, z, h, e) { const kant = -sin(h) * cos(e.a) + cos(h) * sin(e.a) >= 0 ? 1 : -1, v = e.v; this.om.push({ fm: b.fm, kl: b.kl, sp: b.sp & ~4, seed: b.seed, x, y, z, h, rol: kant * .15, vr: kant * (.8 + min(3.5, v * .3)), kant, vx: cos(e.a) * v * (.75 + .3 * this.r()), vy: sin(e.a) * v * (.75 + .3 * this.r()), w: (this.r() - .5) * min(7, v * .8), af: 0, t: 0, lift: b.lift }); if (this.om.length > 24) this.om.shift(); }
  _schuif(q, dt) {
    q.t += dt; const L = 1.32, a = abs(q.rol); if (a < L || q.vr * q.kant < 0) { q.vr += q.kant * 8.6 * sin(max(.12, min(a, 1.5))) * dt; q.rol += q.vr * dt; if (abs(q.rol) > L) { q.rol = q.kant * L; q.vr = abs(q.vr) > .8 ? -.16 * q.vr : 0; } }
    const b = this._stoot(q.x, q.y, q.z, .42); if (b) { q.x += b.nx * b.d; q.y += b.ny * b.d; const n = (b.vx - q.vx) * b.nx + (b.vy - q.vy) * b.ny; if (n > 0) { q.vx += b.nx * n; q.vy += b.ny * n; } } const v = hypot(q.vx, q.vy); if (v < .02 && !b) return; const k = max(0, v - (a > 1 ? 5.4 : 2) * dt) / (v || 1); q.vx *= k; q.vy *= k; q.x += q.vx * dt; q.y += q.vy * dt; q.h += q.w * dt; q.w *= max(0, 1 - 2.4 * dt); const z = this.grond(q.x, q.y); if (z !== null) q.z = abs(z - q.z) > .6 ? z : q.z + clamp(z - q.z, -2 * dt, 2 * dt);
  }

  // ---------- elke stap ----------
  /** mensen en fietsers bijzetten en weghalen, zodat het zo druk is als het hier op dit uur hoort */
  _vul(c, x, y, hc, hs) {
    const r = this.r, L = this.L, in_ = (p, q) => abs(p.x - q.X) <= TEG / 2 && abs(p.y - q.Y) <= TEG / 2, vol = this.vol; for (const q of this.tg) q.n = 0; for (const q of this.fg) q.n = 0;
    for (let i = L.length - 1; i >= 0; i--) { const p = L[i], dx = p.x - x, dy = p.y - y, D = hypot(dx, dy); if (D > 230 || D > 120 && dx * hc + dy * hs < -60 || p.kwijt > 2 && D > 50 || p.kwijt > 20) { this._weg(i); continue; } for (const q of p.k === 'fiets' ? this.fg : this.tg) if (in_(p, q)) { q.n++; break; } }
    for (let i = this.om.length - 1; i >= 0; i--) if (hypot(this.om[i].x - x, this.om[i].y - y) > 260) this.om.splice(i, 1);
    const nat = c.nat > .35, weeg = (T, f) => { let s = 0; for (const q of T) { const D = q.D = hypot(q.X - x, q.Y - y); q.wil = f(q) * this.dicht * (D < 95 ? 1 : 1 - .5 * (D - 95) / 90); s += q.wil; } return s; }, tot = weeg(this.tg, q => q.w * drukte(c.uur, q.s) * (nat ? .45 : 1)), tf = weeg(this.fg, q => q.wil0 * lijn(TRAP, c.uur) * (nat ? .5 : 1)), kf = min(1, this.cap * (tot > this.cap * .6 ? .4 : .6) / max(1, tf)), kl = min(1, (this.cap - tf * kf) / max(1, tot));
    const nf = L.reduce((n, p) => n + (p.k === 'fiets'), 0), bij = (T, k, zet, dv, da, mag) => { let n = 0; for (let ronde = 0; ronde < (vol ? 12 : 1); ronde++) for (const q of T) { if (n >= mag) break; const te = q.wil * k - q.n; if (te <= 0 || te < 1 && r() > te * (vol ? 1 : .15)) continue; const voor = (q.X - x) * hc + (q.Y - y) * hs > -20; if (!vol && q.D < (voor ? dv + 8 : da + 13)) continue; const b = zet.call(this, q, x, y, vol ? 3 : voor ? dv : da); q.n += b; if ((n += b) > 6 && !vol) break; } }; bij(this.tg, kl, this._bij, 72, 32, this.cap - L.length + 2); bij(this.fg, kf, this._fietsbij, 105, 42, Math.round(tf * kf) - nf); this.vol = false;
  }
  update(dt, c) {
    if (!this.S || !this.dicht) return; this.t += dt; const { x, y, P } = c, r = this.r, L = this.L; this.P = P; this.po = P?.obbs(); const hc = P ? cos(P.a) : 1, hs = P ? sin(P.a) : 0; this.ev.length = 0; if (this.ge.length > 20) this.ge.length = 0;
    if ((this.tt -= dt) <= 0 || hypot(x - this.tx, y - this.ty) > 45) { this.tt = 4; this._buurt(x, y); this._zebras(x, y); }
    if ((this.sp -= dt) <= 0 || this.vol) { this.sp = .3; this._vul(c, x, y, hc, hs); }
    // wie op de rijbaan fietst en geraakt wordt, hoort vanaf dat moment bij de mensen op straat
    for (let i = this.T.V.length - 1; i >= 0; i--) { const v = this.T.V[i]; if (!v.rf || abs(v.x - x) > 24 || abs(v.y - y) > 24 && !this.T.W?.L.length) continue; const b = this._stoot(v.x, v.y, v.z, .8); if (!b || !this._stoot(v.x, v.y, v.z, .3) && !this._stoot(v.x + cos(v.h) * .62, v.y + sin(v.h) * .62, v.z, .26) && !this._stoot(v.x - cos(v.h) * .62, v.y - sin(v.h) * .62, v.z, .26)) continue; const p = this._fietser(v.x, v.y, v.h, { ...v.rf, z: v.z, af: v.dd }); p.v = v.v; this.T.kill(v); this._raak(p); }
    this.hek.length = 0; const toet = c.horn > 0;
    for (let i = 0; i < L.length; i++) {
      const p = L[i], fi = p.k === 'fiets', D = hypot(p.x - x, p.y - y), dicht = D < 45; p.leeft += dt; if (p.kijk) p.kijk = max(0, p.kijk - dt * .4); if (p.boos && !fi && p.st === 'loop' && dicht && P) { p.boos = 0; if (r() < .7) { p.st = 'sta'; p.sta = 'gestic_talk_angry_01'; p.duur = 2.5 + r() * 2; p.t = 0; p.hw = atan2(y - p.y, x - p.x); p.kijk = 1.5; } }
      if (toet && D < 32 && p.kijk < .5) p.kijk = 1.4; if (dicht && P && p.st !== 'val' && p.st !== 'spring') this._schrik(p); if (p.st !== 'val' && (D < 24 || this.T.W?.L.length)) this._raak(p);
      // elkaar ontwijken
      p.wijk = 0; if (!fi && D < 90 && p.v > .3 && !p.volgt) { const cx = cos(p.h), sy = sin(p.h); for (let j = 0; j < L.length; j++) { if (j === i) continue; const q = L[j], dx = q.x - p.x, dy = q.y - p.y; if (dx > 2.4 || dx < -2.4 || dy > 2.4 || dy < -2.4 || q.gr && q.gr === p.gr) continue; const u = dx * cx + dy * sy, w = -dx * sy + dy * cx; if (u < .1 || u > 2.4 || abs(w) > .62) continue; p.wijk += (w > .02 ? -1 : 1) * .55 * (1 - u / 2.6); if (u < .8 && q.v < p.v) p.v = max(p.v - 3 * dt, q.v * .9); } p.wijk = clamp(p.wijk, -.8, .8); }
      switch (p.st) {
        case 'loop': if (p.volgt) this._volg(p, dt); else if (fi) this._rijden(p, dt); else this._lopen(p, dt); break;
        case 'rand': case 'kijk': case 'over': this._over(p, dt); break;
        case 'rem': { p.t += dt; p.nog -= dt; p.rem = !p.door; const dh = wrap(p.hs - p.h); p.gier = clamp(dh * 3, -1.8, 1.8); p.h += p.gier * dt * min(1, p.v / .7); p.v = p.door ? min(p.vw * 1.2, p.v + .6 * dt) : max(0, p.v - 5.4 * dt); p.x += cos(p.h) * p.v * dt; p.y += sin(p.h) * p.v * dt; if (p.nog < 0 && p.t > .9 && (p.v > 1 || p.t > 1.8)) { p.st = 'loop'; p.b = null; p.pad = null; } break; }
        case 'sta': p.t += dt; p.v = max(0, p.v - 3.4 * dt); p.x += cos(p.h) * p.v * dt; p.y += sin(p.h) * p.v * dt; if (p.hw !== undefined) p.h += clamp(wrap(p.hw - p.h), -3 * dt, 3 * dt); if (p.t > p.duur) { p.st = 'loop'; p.hw = undefined; if (!p.b) p.n = null; } break;
        case 'praat': { p.t += dt; p.v = 0; const g = p.gr; if (!g) { p.st = 'loop'; p.b = null; break; } if (g[0] === p) { g.tot -= dt; if ((g.wissel -= dt) < 0) { g.wissel = 3 + r() * 6; const k = floor(r() * g.length); g.forEach((m, j) => { m.beurt = j === k; }); } if (g.tot < 0) { for (const m of [...g]) { m.st = 'loop'; m.b = null; m.gr = null; } g.length = 0; } } break; }
        case 'spring': p.t += dt; { const dh = wrap(p.hs - p.h); p.h += clamp(dh, -9 * dt, 9 * dt); p.v += clamp((p.t < p.duur ? 3.7 : 0) - p.v, -7 * dt, 9 * dt); p.x += cos(p.hs) * p.v * dt; p.y += sin(p.hs) * p.v * dt; if (p.t > p.duur + .5) { p.st = 'loop'; p.b = null; p.v = 0; } } break;
        case 'val': p.t += dt; break;
      }
      if (p.weg) { i--; continue; } if (p.st !== 'val') { p.zk = (p.zk || 0) - dt; if (p.v > .05 || p.zk < 0) { const z = this.grond(p.x, p.y); if (z !== null) p.z += clamp(z - p.z, -dt * 1.6, dt * 1.6); p.zk = 1; if (z !== null && abs(z - p.z) > .6) p.z = z; } } p.af = (p.af || 0) + p.v * dt; if (D < 190) this._letop(p, fi, dt);
    }
    for (const q of this.om) { this._schuif(q, dt); this._ligt(q, dt); }
  }
  _volg(m, dt) {
    const p = m.volgt; if (!p || p.st === 'val' || p.weg) { m.volgt = null; m.b = null; return; } const fi = m.k === 'fiets', [X, Y] = fi ? this._ernaast(m, p) : this._naast(m, p), c = cos(p.h), s = sin(p.h), al = (X - m.x) * c + (Y - m.y) * s, d = hypot(X - m.x, Y - m.y);
    if (fi) { if (p.v < .2 && al < .5) { m.rem = true; m.v = max(0, m.v - 4 * dt); m.x += cos(m.h) * m.v * dt; m.y += sin(m.h) * m.v * dt; return; } if ((m.at = (m.at || 0) - dt) < 0) { m.at = .12; m.au = this._auto(m); } const k = 2.2 + .5 * m.v; this._trap(m, X + c * k, Y + s * k, dt, m.au ? 0 : clamp(p.v + al * .8, 0, p.vw * 1.35), m.au ? 4.6 : 3); return; }
    if (p.v < .15 && d < .35) { m.v = max(0, m.v - 3 * dt); m.h += clamp(wrap(p.h - m.h), -2.5 * dt, 2.5 * dt); m.x += (X - m.x) * dt; m.y += (Y - m.y) * dt; return; } this._stuur(m, X + c * 1.4, Y + s * 1.4, dt, clamp(p.v + al * 1.1, 0, p.vw * 1.5));
  }

  // ---------- waar het verkeer op moet letten ----------
  _wegen(x, y, z) { const G = this.G, L = []; for (const q of G.near(x, y, 16, [])) { if (q.o > 0 || abs(q.z - z) > 3) continue; const g = G.pos(q.e, q.s, 0, {}); L.push({ e: q.e, s: q.s, x: g.x, y: g.y, tx: g.tx, ty: g.ty }); } return L; }
  /** p gaat naar (x, y): hindernis op elke weg die hij daarbij kruist. smal: alleen als hij echt kruist */
  _hek(p, L, x, y, smal = 0) { const G = this.G; for (const g of L) { const lat = (X, Y) => (X - g.x) * g.ty - (Y - g.y) * g.tx, nu = lat(p.x, p.y), na = lat(x, y); if (abs(na - nu) < smal) continue; const s = g.s + (p.x - g.x) * g.tx + (p.y - g.y) * g.ty, len = G.len[g.e]; for (const d of G.ow[g.e] ? [1] : [1, -1]) { const u = d > 0 ? s : len - s; if (u < -1 || u > len + 1) continue; this.hek.push({ e: g.e, d, u0: u - 1.1, u1: u + 1.1, lat: (nu + na) / 2, w: abs(na - nu) + .9, v: 0, mens: p }); } } }
  /** wie of wat op straat ligt, daar rijdt niemand overheen */
  _ligt(p, dt) { if (!p.wg || (p.wt -= dt) < 0) { p.wt = 1.5; p.wg = this._wegen(p.x, p.y, p.z); } this._hek(p, p.wg, p.x, p.y); }
  _letop(p, fi, dt) {
    if (p.st === 'val') { this._ligt(p, dt); return; } const o = p.o; if (o) { if (p.st === 'over' || p.st === 'kijk' && o.zebra || fi && p.vrij && o.voor) { const nu = p.st === 'over', L = hypot(o.x1 - p.x, o.y1 - p.y) || 1, k = nu ? min(1, (fi ? 7 : 4.5) / L) : 1; this._hek(p, o.G ||= this._wegen((o.x0 + o.x1) / 2, (o.y0 + o.y1) / 2, p.z), p.x + (o.x1 - p.x) * k, p.y + (o.y1 - p.y) * k); } return; }
    if (fi && p.st === 'loop' && p.v > 1 && !p.volgt) { const l = min(p.v * 2.3, p.rest ?? 99); if ((p.wt = (p.wt || 0) - dt) < 0) { p.wt = .45; p.wg = this._wegen(p.x + cos(p.h) * l / 2, p.y + sin(p.h) * l / 2, p.z); } if (l > 1 && p.wg) this._hek(p, p.wg, p.x + cos(p.h) * l, p.y + sin(p.h) * l, l * .55); }
  }
}

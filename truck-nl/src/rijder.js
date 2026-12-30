// De chauffeur achter het stuur: zithouding, voeten op de pedalen, handen die het stuur vasthouden en overpakken, en handelingen
// zoals richting aangeven, toeteren en de handrem. Rekent in de ruimte van het lijf (x links, y naar achteren, z omhoog).
import { as, keer, om, terug, tussen, naar, clamp, af, dt as inp } from './lijf.js';
import { uitAs, nm, kr, NB } from './skelet.js';
const { sin, cos, min, max, abs, exp, hypot, PI, atan2, sqrt, acos } = Math, G = PI / 180, glad = k => k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k), KANT = ['L', 'R'], VING = [1, 2, 3, 4];
const op = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], mix = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k), hoek = a => atan2(sin(a), cos(a));
/** plekken in de cabine: x naar rechts, y omhoog, z naar achteren, vanaf de achteras. Standaard: DAF XF */
export const PLEK = {
  heup: [-.775, 2.005, -3.985], oog: .745, leun: 7, vloer: 1.472,
  stuur: { p: [-.775, 2.285, -4.39], h: .7549, R: .2084, r: .0166 },
  gas: [-.525, 1.625, -4.86], rem: [-.665, 1.725, -4.756], steun: [-.985, 1.472, -4.60],
  hendel: [-.955, 2.262, -4.462], hendelR: [-.595, 2.262, -4.462], start: [-.445, 2.215, -4.512], handrem: [-.488, 2.262, -4.470], licht: [-1.037, 2.254, -4.552], scherm: [-.28, 2.34, -4.60], toeter: [-.775, 2.300, -4.376], zender: [-.40, 2.86, -4.36]
};

export class Rijder {
  /** P: Persoon, bew: opgenomen bewegingen, Z: plekken in de cabine */
  constructor(P, bew, Z = PLEK) {
    this.P = P; this.bew = bew; this.Z = Z; this.Q = new Float64Array(NB * 4); this.Pp = new Float64Array(3); this.t = Math.random() * 30; this.lat = 0; this.lon = 0; this.vl = 0; this.vo = 0; this.reik = 0; this.kijk = { y: 0, p: 0 }; this.oog = [0, 0]; this.sak = { t: 1, y: 0, p: 0 }; this.knip = { t: 2, k: 0 }; this.voet = { g: 1, r: 0, p: 0 }; this.w = 0; this.wv = 0; this.stil = 0; this.mond = 0; this.acties = []; this.ind = 0; this.hand = {}; this.blik = { t: 3, y: 0, p: 0, d: 0 }; this.gesl = '';
  }
  /** ruimte van de cabine naar die van het lijf */
  m(p) { const o = this.nul, s = this.P.schaal; return [(o[0] - p[0]) / s, (p[2] - o[2]) / s, (p[1] - o[1]) / s]; }
  r(v) { return [-v[0], v[2], v[1]]; }
  /** na een wijziging van het lijf: maten opnemen en de handgrepen uitrekenen */
  meet() {
    const L = this.L = this.P.L, B = L.B, Z = this.Z, s = this.P.schaal, sl = `${this.P.p.g}${s.toFixed(4)}`; if (this.gesl === sl) return; this.gesl = sl; this.eerst = null; this.nul = [Z.heup[0], Z.heup[1], Z.heup[2]];
    // de armen en benen van het model zijn wat kort voor een volwassene; onder de kleding zie je de verlenging niet
    if (!L.rek) { L.rek = 1; for (const z of KANT) for (const [b, k] of [['Forearm', 1.05], ['Hand', 1.03], ['Calf', 1.07], ['Foot', 1.07]]) { const j = 3 * B[z + b]; for (let c = 0; c < 3; c++) L.T[j + c] *= k; } for (let i = 0; i < 2; i++) { const j = 3 * (L.n + i), f = 3 * B['LR'[i] + 'Forearm']; for (let c = 0; c < 3; c++) L.T[j + c] = L.T[f + c]; } L.arm = [L.arm[0] * 1.05, L.arm[1] * 1.03]; L.been = L.been.map(x => x * 1.07); L.arm0 = L.arm; L.T0 = L.T.slice(); }
    this._maat(0);
    // eigen assen van de hand: vingers, handpalm en duimkant, uit de rusthouding
    this.H = {}; for (const z of KANT) {
      const T = v => { const j = 3 * B[`${z}Finger${v}`]; return [L.T[j], L.T[j + 1], L.T[j + 2]]; }, a = T(1), b = T(2), c = T(3), d = T(4), mid = [0, 1, 2].map(i => (a[i] + b[i] + c[i] + d[i]) / 4), lang = hypot(...mid), X = nm(mid); let D = af(a, d); const e = inp(D, X); D = nm(op(D, X, -e)); let Pn = kr(X, D); const i = L.L0.subarray(4 * B[z + 'Finger2'], 4 * B[z + 'Finger2'] + 4), y = om(i, [0, 1, 0]).map(x => x * L.buig[z + 2]); if (inp(Pn, y) < 0) Pn = Pn.map(x => -x);
      /* kolommen: X vingers, Pn uit de handpalm, X x Pn */ const W = kr(X, Pn), M = [0, 0, 0, 1]; uitAs(X, Pn, W, M, 0); this.H[z] = { M: terug(M), lang, duim: inp(D, W) > 0 ? 1 : -1, knok: [a, b, c, d] };
    }
    this._houding(0, 0, 0); this.greep = {}; for (const z of KANT) this._grepen(z); for (const z of KANT) { const th = z === 'L' ? -62 * G : 62 * G; this.hand[z] = { z, al: th - this.w, st: 'stuur', t: 0, d: 1, p: null }; }
  }
  /** eerst = 1: je kijkt uit de ogen van de chauffeur. Het lijf zit dan iets verder naar achteren, met langere armen, zodat de kraag niet in beeld komt.
   *  Van buiten schuift de stoel naar voren voor wie korte armen heeft, net als in het echt */
  _maat(eerst) {
    if (this.eerst === eerst) return; this.eerst = eerst; const Z = this.Z, L = this.L, s = this.P.schaal, q = Z.stuur, h = q.h, arm = (L.arm0[0] + L.arm0[1]) * s, k = eerst ? max(1.20, .685 / arm) : 1; this.nul[2] = Z.heup[2] + (eerst ? .115 : clamp((arm - .571) * 1.35, -.11, .02)); this.S = { C: this.m(q.p), X: this.r([1, 0, 0]), N: nm(this.r([0, cos(h), sin(h)])), Y: nm(this.r([0, sin(h), -cos(h)])), R: q.R / s, r: q.r / s };
    L.arm = L.arm0.map(x => x * k); for (const b of ['LForearm', 'LHand', 'RForearm', 'RHand']) { const j = 3 * L.B[b]; for (let c = 0; c < 3; c++) L.T[j + c] = L.T0[j + c] * k; } for (let i = 0; i < 2; i++) { const j = 3 * (L.n + i), f = 3 * L.B['LR'[i] + 'Forearm']; for (let c = 0; c < 3; c++) L.T[j + c] = L.T[f + c]; } for (const z of KANT) if (this.hand[z]) this.hand[z].laatst = null;
  }
  /** draaiing van de hand uit de richting van de vingers en de kant van de handpalm */
  _H(z, X, Pn) { X = nm(X); const W = nm(kr(X, Pn)), M = [0, 0, 0, 1]; uitAs(X, kr(W, X), W, M, 0); return keer(M, this.H[z].M); }
  /** rand van het stuur bij klokhoek th: plek, buitenwaarts, raaklijn met de klok mee */
  _rand(th) { const { C, X, Y, R } = this.S, s = sin(th), c = cos(th), O = [0, 1, 2].map(i => X[i] * s + Y[i] * c); return { p: op(C, O, R), O, T: [0, 1, 2].map(i => X[i] * c - Y[i] * s) }; }
  /** afstand van een punt tot het hart van de stuurrand */
  _af(p) { const { C, N, R } = this.S, d = af(p, C), a = inp(d, N); return hypot(a, sqrt(max(0, inp(d, d) - a * a)) - R); }
  /** stand van de hand op de rand: fi = om de rand heen (0 buitenkant, 90 bovenkant), ps = schuin langs de rand */
  _stand(z, th, fi, ps) {
    const { N, r } = this.S, { p, O, T } = this._rand(th), k = z === 'L' ? 1 : -1, d = op(O.map(x => x * cos(fi)), N, sin(fi)), e = op(O.map(x => x * sin(fi)), N, -cos(fi)), X = op(e.map(x => x * cos(ps)), T, sin(ps) * k), H = this._H(z, X, d.map(x => -x)), h = this.H[z];
    // de rand ligt in de plooi tussen handpalm en vingers, het midden van de vier vingers op de rand
    const E = op(op(p, d, r + .0165), X, -(h.lang - .006)); return { H, E, X, d };
  }
  /** botten van één vinger bij deze buiging: vier punten */
  _vinger(z, v, H, E, a, uit) { const L = this.L, B = L.B, s = L.buig[z + v], P = uit || []; let q = H, p = E; ['', '1', '2'].forEach((e, i) => { const j = B[`${z}Finger${v}${e}`], T = om(q, [L.T[3 * j], L.T[3 * j + 1], L.T[3 * j + 2]]); p = op(p, T); P[i] = p; q = keer(q, L.L0.subarray(4 * j, 4 * j + 4)); if (i === 0 && a[3]) q = keer(q, as(0, 1, 0, a[3])); q = keer(q, as(0, 0, 1, s * a[i])); }); P[3] = op(p, om(q, [L.lengte[z + v][2], 0, 0])); return P; }
  /** buigt de vingers totdat elk kootje de rand raakt */
  _sluit(z, H, E) {
    const r = this.S.r, F = [], dik = [0, .0088, .0092, .0088, .0078], stuk = (a, b) => { let m = 9; for (let i = 0; i <= 5; i++) m = min(m, this._af(mix(a, b, i / 5))); return m; };
    for (const v of VING) { const a = [0, 0, 0, 0], g = r + dik[v], top = [1.35, 1.75, 1.15]; for (let i = 0; i < 3; i++) { let best = null, w = top[i] * (i ? .55 : .4), wd = 9; for (let h = i ? 0 : -.25; h <= top[i]; h += .035) { a[i] = h; for (let n = i + 1; n < 3; n++) a[n] = .15; const P = this._vinger(z, v, H, E, a), d = stuk(mix(P[i], P[i + 1], i ? .45 : .35), P[i + 1]); if (d <= g) { best = h; break; } if (d < wd) { wd = d; w = h; } } a[i] = best ?? w; } F[v] = a; }
    F[0] = this._duim(z, H, E); return F;
  }
  /** duim langs de rand, op de kant van de chauffeur */
  _duim(z, H, E) {
    const g = this.S.r + .0105, { N } = this.S, rust = [0, .12, .12, 0], B = this.L.B, doel = a => { const P = this._vinger(z, 0, H, E, a); let k = 0; for (const [i, j, n] of [[1, 2, 3], [2, 3, 4]]) for (let q = 0; q <= n; q++) { const p = mix(P[i], P[j], q / n), d = this._af(p) - g; k += d < 0 ? d * d * 60 : d * d * (i === 2 ? 4 : 1.2); } const uit = inp(af(P[3], this.S.C), N); k += max(0, .010 - uit) ** 2 * 2; return k * 1e4 + (a[0] - rust[0]) ** 2 * .35 + (a[1] - rust[1]) ** 2 * .12 + (a[2] - rust[2]) ** 2 * .12 + a[3] ** 2 * .30; }; void B;
    let a = rust.slice(), k = doel(a), st = .3; const lo = [-.7, -.35, -.35, -.9], ho = [.8, .9, 1.1, .9]; while (st > .015) { let beter = false; for (let i = 0; i < 4; i++) for (const s of [-st, st]) { const b = a.slice(); b[i] = clamp(b[i] + s, lo[i], ho[i]); const q = doel(b); if (q < k - 1e-6) { k = q; a = b; beter = true; } } if (!beter) st *= .5; } return a;
  }
  /** hoe onprettig is deze stand voor pols en arm? */
  _pijn(z, th, fi, ps) {
    const L = this.L, B = L.B, g = this._stand(z, th, fi, ps), S = this.schouder[z], [a, b] = L.arm, d = af(g.E, S), l = hypot(...d), lm = min(l, (a + b) * .999), u = nm(d), c = (a * a + lm * lm - b * b) / (2 * a * lm), e = a * sqrt(max(0, 1 - c * c)), K = this._elleboog(z), k = inp(K, u), n = nm(op(K, u, -k)), M = op(op(S, u, a * c), n, e), V = nm(af(g.E, M)), Pn = g.d.map(x => -x), W = kr(g.X, Pn), buig = atan2(inp(V, Pn), inp(V, g.X)), zij = atan2(inp(V, W), hypot(inp(V, Pn), inp(V, g.X))); void B;
    return (buig / (48 * G)) ** 2 + (zij / (24 * G)) ** 2 + (max(0, l - (a + b) * .965) / .012) ** 2 + ((fi - 42 * G) / (70 * G)) ** 2 * .35 + (ps / (44 * G)) ** 2 * .55;
  }
  _elleboog(z) { return nm(z === 'L' ? [.50, .34, -.80] : [-.50, .34, -.80]); }
  /** per klokhoek de prettigste greep, met de buiging van de vingers erbij */
  _grepen(z) {
    const k = z === 'L' ? -1 : 1, U = []; let fi = 40 * G, ps = 25 * G; const zoek = th => { let st = 12 * G, q = this._pijn(z, th, fi, ps); while (st > 1.2 * G) { let b = false; for (const [x, y] of [[st, 0], [-st, 0], [0, st], [0, -st]]) { const f = clamp(fi + x, -25 * G, 105 * G), p = clamp(ps + y, -42 * G, 46 * G), w = this._pijn(z, th, f, p); if (w < q - 1e-5) { q = w; fi = f; ps = p; b = true; } } if (!b) st *= .5; } return q; };
    const doe = g => { const th = g * G * k, q = zoek(th), s = this._stand(z, th, fi, ps); U[g / 10 + 1] = { th, fi, ps, q, F: this._sluit(z, s.H, s.E) }; }; for (let g = 60; g <= 190; g += 10) doe(g); fi = U[7].fi; ps = U[7].ps; for (let g = 50; g >= -10; g -= 10) doe(g); this.greep[z] = U;
  }
  /** hand op het stuur bij klokhoek th */
  _opStuur(z, th) { const U = this.greep[z], k = z === 'L' ? -1 : 1, x = clamp(th * k / (10 * G) + 1, 0, U.length - 1.001), i = x | 0, f = x - i, a = U[i], b = U[i + 1], s = this._stand(z, th, a.fi + (b.fi - a.fi) * f, a.ps + (b.ps - a.ps) * f); return { E: s.E, H: s.H, F: a.F.map((q, v) => mix(q, b.F[v], f)), K: 0 }; }
  /** hand vrij in de ruimte: E pols of, met punt, de vingertop op die plek; X vingerrichting, Pn kant van de handpalm; F vingers */
  _vrij(z, p, X, Pn, F, { top = 0, K = 0 } = {}) { X = nm(X); const H = this._H(z, X, Pn); let E = p; if (top) { const q = this._vinger(z, top, H, [0, 0, 0], F[top]); E = af(p, q[3]); } return { E, H, F, K }; }
  /** bekken, rug, hoofd en schouders */
  _houding(dl, dn, rk) {
    const L = this.L, B = L.B, P = this.P, bew = this.bew, l = bew.L[(P.p.g === 'v' ? 'f_' : 'm_') + 'sit_chair_idle_neutral_01'], Q = this.Q; bew.neem(l, this.t, Q, this.Pp); L.stand(Q); const lean = -((this.Z.leun + (this.eerst ? 4 : 0)) * G) + dn; let q = as(1, 0, 0, lean); q = keer(as(0, 1, 0, dl * .5), q); const b = keer(q, L.Q.subarray(0, 4)); L.Q.set(b, 0);
    // reiken: bovenrug iets naar voren, zodat de handen bovenaan het stuur kunnen
    L.bouw([0, 0, 0]);
    const rug = L.draai(B.Spine2), kan = keer(as(1, 0, 0, rk * .5), keer(as(0, 1, 0, dl * .6), rug)), ou = L.draai(B.Spine1), lok = keer(terug(ou), kan); L.Q.set(lok, 4 * B.Spine2); L.onder(B.Spine1); this.schouder = {}; for (const z of KANT) { const c = B[z + 'Clavicle'], g = L.draai(c), k = z === 'L' ? 1 : -1, w = keer(as(0, 0, 1, -k * (.10 + rk * .5)), g), p = L.draai(L.ou[c]); L.Q.set(keer(terug(p), w), 4 * c); L.onder(L.ou[c]); }
    for (const z of KANT) this.schouder[z] = L.plek(B[z + 'UpperArm']);
  }
  /** voet: hak op plek hk, zool wijst omhoog met hoek p en naar buiten met y */
  _voet(z, hk, p, y) { const L = this.L, B = L.B, i = z === 'L' ? 0 : 2, k = z === 'L' ? 1 : -1, F = keer(keer(as(0, 0, 1, k * y), as(1, 0, 0, -p)), L.r.slice(4 * B[z + 'Foot'], 4 * B[z + 'Foot'] + 4)), v = om(F, [L.zool[3 * i], L.zool[3 * i + 1], L.zool[3 * i + 2]]), E = af(hk, v); L.beenNaar(z, E, [k * .16, -.55, .8], F); }
  /** handeling met een hand: soort, en hoe lang hij blijft */
  doe(soort, duur) { const A = HANDELING[soort]; if (!A) return; const z = A.hand, h = this.hand[z]; if (!h || h.soort === soort) { if (h) h.vast = duur ?? A.duur; return; } h.wacht = { soort, duur: duur ?? A.duur }; }
  /** stopt een handeling die doorloopt, zoals toeteren of praten */
  klaar(soort) { for (const z of KANT) { const h = this.hand[z]; if (h?.soort === soort) h.vast = 0; if (h?.wacht?.soort === soort) h.wacht = null; } }
  _nu(h) { return h.laatst; }
  _hand(dt, z) {
    const h = this.hand[z], k = z === 'L' ? -1 : 1, th = h.al + this.w, W = this.wv, rust = 62 * G * k; h.t += dt;
    h.laatst ||= this._opStuur(z, th); const pak = (doel, d) => { h.van = h.laatst; h.al = doel - this.w; h.st = 'pak'; h.t = 0; h.d = d; }, ander = this.hand[z === 'L' ? 'R' : 'L'];
    if (h.st === 'stuur') {
      if (h.wacht) { h.soort = h.wacht.soort; h.vast = h.wacht.duur; h.wacht = null; h.van = h.laatst; h.st = 'heen'; h.t = 0; h.d = HANDELING[h.soort].d || .3; }
      else { const a = th * k / G, vrij = ander.st === 'stuur' || abs(W) > 4; if (vrij && h.t > .12 && (a > 152 || a < 22 || abs(W) > .5 && (a > 138 && W * k > 0 || a < 34 && W * k < 0))) pak((W * k > 0 ? 40 : W * k < 0 ? 128 : 62) * G * k, clamp(.34 - abs(W) * .02, .2, .34)); else if (vrij && this.stil > 1.1 && abs(hoek(th - rust)) > 26 * G) pak(rust, .5); }
    }
    let p; if (h.st === 'pak') { const q = this._opStuur(z, h.al + this.w), f = min(1, h.t / h.d); p = this._tussen(h.van, q, glad(f), sin(PI * f), .035); if (f >= 1) { h.st = 'stuur'; h.t = 0; p = q; } }
    else if (h.st === 'heen' || h.st === 'daar') { const A = HANDELING[h.soort], q = A.doe(this, z, h.t, h); if (h.st === 'heen') { const f = min(1, h.t / h.d); p = this._tussen(h.van, q, glad(f), sin(PI * f), .03); if (f >= 1) { h.st = 'daar'; h.t = 0; } } else { p = q; h.vast -= dt; if (h.wacht) { h.soort = h.wacht.soort; h.vast = h.wacht.duur; h.wacht = null; h.van = p; h.st = 'heen'; h.t = 0; h.d = HANDELING[h.soort].d || .3; } else if (h.vast <= 0) { h.soort = null; h.laatst = p; pak(clamp(th * k, 40 * G, 128 * G) * k, A.d || .34); } } }
    else p = this._opStuur(z, th);
    h.laatst = p; return p;
  }
  _tussen(a, b, k, los, hoog) { const N = this.S.N, E = op(mix(a.E, b.E, k), N, los * hoog), H = tussen(a.H, b.H, k), F = a.F.map((q, v) => { const w = mix(q, b.F[v], k); return v ? [w[0] * (1 - .55 * los), w[1] * (1 - .6 * los), w[2] * (1 - .5 * los), w[3]] : [w[0] - .25 * los, w[1] * (1 - .5 * los), w[2] * (1 - .5 * los), w[3]]; }); return { E, H, F, K: a.K && b.K ? mix(a.K, b.K, k) : b.K || a.K ? { mengsel: k, a: a.K, b: b.K } : 0 }; }
  _armen(dt) {
    const L = this.L; for (const z of KANT) { const p = this._hand(dt, z), e = this._elleboog(z), K = !p.K ? e : Array.isArray(p.K) ? p.K : mix(p.K.a || e, p.K.b || e, p.K.mengsel); L.vingers(z, p.F); L.armNaar(z, p.E, p.H, nm(K)); }
  }
  /** s: {sw stuurhoek in radialen met de klok mee, v, gas, rem, latG, acc, ind, kijk: [yaw, pitch] of null, praat 0-1} */
  stap(dt, s) {
    this.meet(); this._maat(s.eerst ? 1 : 0); const L = this.L, e = (r) => 1 - exp(-dt * r); this.t += dt; const wo = this.w; this.w = s.sw; const wv = dt > 0 ? (s.sw - wo) / dt : 0; this.wv += (wv - this.wv) * min(1, dt * 12); this.stil = abs(this.wv) > .35 || abs(s.sw) > .5 ? 0 : this.stil + dt; if (abs(s.sw - wo) > 3) for (const z of KANT) { const h = this.hand[z]; h.st = 'stuur'; h.al = (z === 'L' ? -62 : 62) * G - this.w; }
    // lijf veert mee met bochten, remmen en gas geven
    const doelL = clamp(s.latG * .16, -.11, .11), doelN = clamp(-(s.acc || 0) * .010, -.05, .09) + (s.klap || 0) * .5; this.vl += ((doelL - this.lat) * 60 - this.vl * 11) * min(dt, .05); this.lat += this.vl * min(dt, .05); this.vo += ((doelN - this.lon) * 70 - this.vo * 12) * min(dt, .05); this.lon += this.vo * min(dt, .05);
    const nodig = s.eerst ? -1 : max(...KANT.map(z => { const h = this.hand[z], p = h.laatst; return p ? hypot(...af(p.E, this.schouder?.[z] || p.E)) - (L.arm[0] + L.arm[1]) * .955 : 0; })); this.reik += ((s.eerst ? 0 : clamp(nodig * 3.2 + this.reik * .97, 0, .28)) - this.reik) * e(7); this._houding(this.lat, this.lon, this.reik);
    // kijken: de speler, de bocht, of af en toe een spiegel en het scherm
    const b = this.blik; b.t -= dt; if (b.t <= 0) { if (b.d) { b.y = b.p = b.d = 0; b.t = 2.5 + Math.random() * 5; } else { const r = Math.random(), q = r < .34 ? [.62, -.02] : r < .56 ? [-.95, -.02] : r < .74 ? [-.10, -.40] : r < .84 ? [-.55, -.26] : [Math.random() * .5 - .25, .02]; [b.y, b.p] = q; b.d = 1; b.t = .55 + Math.random() * .7; } } if (s.ind !== this.ind) { if (s.ind === 1 || s.ind === 2) { b.y = s.ind === 1 ? .66 : -1.0; b.p = -.03; b.d = 1; b.t = .9; this.doe('richting'); } this.ind = s.ind; }
    const bocht = clamp(-s.sw * .11, -.5, .5), wy = s.kijk ? s.kijk[0] : b.y + bocht * (b.d ? .4 : 1), wp = s.kijk ? s.kijk[1] : b.p - .045; this.oog[0] += (wy - this.oog[0]) * e(26); this.oog[1] += (wp - this.oog[1]) * e(26); this.kijk.y += (wy * .82 - this.kijk.y) * e(5.5); this.kijk.p += (wp * .75 - this.kijk.p) * e(5.5); const sk = this.sak; sk.t -= dt; if (sk.t <= 0) { sk.t = .5 + Math.random() * 1.6; sk.y = (Math.random() - .5) * .10; sk.p = (Math.random() - .5) * .05; }
    L.hoofd(this.kijk.y, this.kijk.p, -this.lat * .35, clamp(this.oog[0] - this.kijk.y + sk.y, -.5, .5), clamp(this.oog[1] - this.kijk.p + sk.p, -.35, .3)); this._armen(dt);
    const kn = this.knip; kn.t -= dt; if (kn.t <= 0) { kn.t = 2 + Math.random() * 4; kn.k = 1; } kn.k = max(0, kn.k - dt / .2); const dicht = kn.k > 0 ? sin(PI * kn.k) : 0; L.leden(s.dicht ? 1 : dicht, this.oog[1]);
    // praten: kaak en onderlip
    this.mond += ((s.praat || 0) - this.mond) * e(24); L.praat(this.mond);
    this._voeten(dt, s); return this;
  }
  _voeten(dt, s) {
    const Z = this.Z, f = this.voet, e = r => 1 - exp(-dt * r), rem = s.rem > .02, g = rem ? 0 : 1; f.g += (g - f.g) * e(13); f.r += ((rem ? s.rem : 0) - f.r) * e(12); f.p += ((rem ? 0 : s.gas) - f.p) * e(9); const a = f.g, hak = [Z.rem[0] + (Z.gas[0] - Z.rem[0]) * a, Z.vloer + .012 + (1 - a) * .045 + sin(PI * clamp(a, 0, 1)) * .02, Z.gas[2] + .165 + (1 - a) * .045]; this._voet('R', this.m(hak), (46 - f.p * 15) * G * a + (44 - f.r * 14) * G * (1 - a), .10);
    this._voet('L', this.m([Z.steun[0], Z.vloer + .010, Z.steun[2]]), 14 * G, .16);
  }
}

/** wat handen kunnen doen. doe(rijder, kant, tijd, hand) geeft de houding van de hand */
const VUIST = [[.35, .5, .5, 0], [1.2, 1.5, .9, 0], [1.25, 1.55, .9, 0], [1.25, 1.55, .9, 0], [1.2, 1.5, .9, 0]], WIJS = [[.25, .45, .45, 0], [.12, .18, .12, 0], [1.0, 1.35, .8, 0], [1.1, 1.45, .85, 0], [1.1, 1.45, .85, 0]], PLAT = [[-.15, .05, .05, .15], [.06, .10, .08, .05], [.06, .12, .08, 0], [.08, .12, .08, -.03], [.10, .12, .08, -.08]], LOSJES = [[.1, .25, .25, 0], [.42, .55, .35, .03], [.50, .62, .38, 0], [.55, .66, .40, -.02], [.55, .62, .38, -.05]];
export const HANDELING = {
  richting: { hand: 'L', duur: .22, d: .2, doe: (R, z, t) => { const p = R.m(R.Z.hendel); return R._vrij(z, op(p, [0, 0, 1], (R.ind === 2 ? 1 : -1) * .012 * min(1, t * 6)), [-.10, -.94, .32], [-.55, -.2, -.8], WIJS.map((q, v) => v === 2 ? [.25, .35, .2, 0] : q), { top: 1 }); } },
  toeter: { hand: 'R', duur: .3, d: .16, doe: (R, z) => R._vrij(z, op(R.m(R.Z.toeter), R.S.N, .115), op(R.S.N.map(x => -x * .55), [.25, -.55, .6]), op(R.S.N.map(x => -x), [0, 0, 0]), PLAT) },
  start: { hand: 'R', duur: .7, d: .42, doe: (R, z, t) => R._vrij(z, op(R.m(R.Z.start), [0, -1, 0], .006 * min(1, t * 5)), [-.32, -.90, .10], [.55, 0, -.8], WIJS, { top: 1 }) },
  handrem: { hand: 'R', duur: .55, d: .42, doe: (R, z, t) => R._vrij(z, op(R.m(R.Z.handrem), [0, 1, 0], .02 * min(1, t * 4)), [-.35, -.92, .02], [.3, .1, -.95], LOSJES, { top: 2 }) },
  licht: { hand: 'L', duur: .5, d: .4, doe: (R, z) => R._vrij(z, R.m(R.Z.licht), [.1, -.98, .1], [-.7, 0, -.7], LOSJES, { top: 1 }) },
  scherm: { hand: 'R', duur: .6, d: .45, doe: (R, z) => R._vrij(z, R.m(R.Z.scherm), [-.35, -.90, .22], [.5, -.1, -.85], WIJS, { top: 1 }) },
  /** groeten: hand omhoog van het stuur */
  groet: { hand: 'R', duur: 1.1, d: .34, doe: (R, z, t) => { const s = R.schouder[z], w = sin(t * 11) * .14; return R._vrij(z, op(s, [-.13 + w * .15, -.42, .10]), [w - .05, -.18, .98], [0, -.98, -.18], PLAT, { K: nm([-.45, .1, -.88]) }); } },
  /** microfoon van de zender voor de mond */
  zender: { hand: 'R', duur: 9e9, d: .42, doe: (R, z) => { if (R.eerst) return R._vrij(z, R.m([-.600, 2.462, -4.055]), [.42, -.45, .79], [.62, .70, .10], [[.45, .55, .5, .25], [1.0, 1.15, .7, 0], [1.05, 1.2, .7, 0], [1.05, 1.2, .7, 0], [1.0, 1.15, .7, 0]], { K: nm([-.40, .1, -.9]) }); const B = R.L.B, h = R.L.plek(B.Head), q = R.L.draai(B.Head), vo = om(q, [0, 1, 0]), on = om(q, [-1, 0, 0]), li = om(q, [0, 0, 1]); const p = op(op(op(h, vo, .150), on, -.022), li, -.050); return R._vrij(z, op(p, [-.045, -.02, -.085]), [.42, -.10, .90], [.55, .80, -.15], [[.45, .55, .5, .25], [1.0, 1.15, .7, 0], [1.05, 1.2, .7, 0], [1.05, 1.2, .7, 0], [1.0, 1.15, .7, 0]], { K: nm([-.30, -.15, -.94]) }); } }
};
export { hoek, acos, naar };

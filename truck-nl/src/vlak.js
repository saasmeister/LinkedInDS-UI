// De echte ondergrond: randen uit de officiële kaart worden driehoeken met de hoogte van de weg en het maaiveld.
// Dezelfde driehoeken bepalen wat je ziet en waar de wielen op staan.
import { CDT } from './cdt.js';

/** soorten ondergrond; dezelfde nummers als in tools/wegen/bron.py */
export const K = { niets: 0, zoab: 1, asfalt: 2, steen: 3, klinker: 4, beton: 5, drempel: 6, drempelsteen: 7, zandweg: 8, busbaan: 9, fietsrood: 10, fietstegel: 11, fietsbeton: 12, tegel: 13, stoepsteen: 14, stoepasfalt: 15, pad: 16, parkeer: 17, parkeerklinker: 18, parkeerasfalt: 19, parkeergras: 20, inrit: 21, inritasfalt: 22, inritpad: 23, berm: 24, grasbeton: 25, eilandsteen: 26, eilandbeton: 27, gras: 28, perk: 29, bos: 30, naaldbos: 31, weiland: 32, akker: 33, ruig: 34, erf: 35, plein: 36, terrein: 37, grind: 38, zand: 39, water: 40, oever: 41, spoor: 42, kunstwerk: 44, overweg: 45, vliegveld: 46, trap: 47, gat: 48, buiten: 60 };
const vlag = (...n) => { const a = new Uint8Array(64); for (const k of n) a[K[k]] = 1; return a; };
/** rijbaan: hier hoor je te rijden */
export const RIJ = vlag('zoab', 'asfalt', 'steen', 'klinker', 'beton', 'drempel', 'drempelsteen', 'zandweg', 'busbaan', 'overweg', 'inrit', 'inritasfalt', 'parkeer', 'parkeerklinker', 'parkeerasfalt', 'vliegveld');
export const HARD = vlag('zoab', 'asfalt', 'steen', 'klinker', 'beton', 'drempel', 'drempelsteen', 'busbaan', 'overweg', 'inrit', 'inritasfalt', 'parkeer', 'parkeerklinker', 'parkeerasfalt', 'vliegveld', 'fietsrood', 'fietstegel', 'fietsbeton', 'tegel', 'stoepsteen', 'stoepasfalt', 'eilandsteen', 'eilandbeton', 'plein', 'trap', 'kunstwerk', 'erf');
export const ZACHT = vlag('berm', 'grasbeton', 'gras', 'perk', 'bos', 'naaldbos', 'weiland', 'akker', 'ruig', 'terrein', 'grind', 'zand', 'oever', 'spoor', 'pad', 'zandweg', 'inritpad', 'parkeergras', 'buiten', 'niets');
/** hoeveel hoger dan de rijbaan (m) */
export const OP = (() => { const a = new Float32Array(64); for (const [n, h] of Object.entries({ tegel: .11, stoepsteen: .11, stoepasfalt: .10, eilandsteen: .12, eilandbeton: .12, trap: .12, inrit: .035, inritasfalt: .03, drempel: .07, drempelsteen: .07 })) a[K[n]] = h; return a; })();
const { floor, min, max, abs, hypot, sqrt } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v, glad = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };

// ---------- bestand lezen ----------
export async function losUit(u8) { return new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()); }
/** stuk van 10 x 10 km: geeft per vak de ingepakte bytes */
export function gebied(buf) { const h = new Uint32Array(buf, 0, 202); if (h[0] !== 0x314B4156) throw new Error('ondergrond onleesbaar'); return { vak: i => { const o = h[2 + 2 * i], l = h[3 + 2 * i]; return l ? new Uint8Array(buf, o, l) : null; } }; }
class Lezer {
  constructor(b) { this.b = b; this.i = 0; }
  get() { const b = this.b; let v = 0, m = 1; for (;;) { const c = b[this.i++]; v += (c & 127) * m; if (c < 128) break; m *= 128; } return v % 2 ? -(v + 1) / 2 : v / 2; }
  rij(n) { const a = new Int32Array(n); for (let i = 0; i < n; i++) a[i] = this.get(); return a; }
  som(n) { const a = new Int32Array(n); let s = 0; for (let i = 0; i < n; i++) a[i] = s += this.get(); return a; }
  bytes(n) { const a = this.b.slice(this.i, this.i + n); this.i += n; return a; }
  /** lijnen: eerste punt t.o.v. het eerste punt van de vorige lijn, de rest t.o.v. het vorige punt */
  lijnen(L) { const n = L.reduce((a, b) => a + b, 0), D = [this.rij(n), this.rij(n)]; for (const d of D) { let k = 0, s = 0; for (const m of L) { d[k] = s += d[k]; for (let j = 1; j < m; j++) d[k + j] += d[k + j - 1]; k += m; } } return D; }
}
/** alles uit een vak; plaatsen in meters t.o.v. de linkerbenedenhoek */
export function lees(d) {
  const o = {}; let i = 0; while (i < d.length) {
    const t = String.fromCharCode(d[i]), m = d[i + 1] | d[i + 2] << 8 | d[i + 3] << 16 | d[i + 4] << 24, r = new Lezer(d.subarray(i + 5, i + 5 + m)); i += 5 + m;
    if (t === 'A') { const n = r.get(), nn = r.get(), x = r.som(nn), y = r.som(nn), l = r.bytes(n), k = r.bytes(n), a = r.som(n), e = r.rij(n), c = r.rij(n); let s = 0; for (const q of c) s += q; o.A = { n, nn, x, y, l, r: k, a, b: e.map((q, j) => a[j] + q), c, dx: r.rij(s), dy: r.rij(s) }; }
    else if (t === 'W') { const n = r.get(), [x, y] = r.lijnen(new Array(n).fill(1)); o.W = { n, x, y, z: r.rij(n) }; }
    else if (t === 'H') { const b = r.bytes(1276), h = new Float32Array(10201).fill(NaN); let s = 0; for (let j = 0; j < 10201; j++) if (b[j >> 3] & 128 >> (j & 7)) h[j] = (s += r.get()) * .05; o.H = h; }
    else if (t === 'L') { const n = r.get(), k = r.bytes(n), s = r.bytes(n), c = r.rij(n), [x, y] = r.lijnen(Array.from(c)); let m = 0; for (let j = 0; j < n; j++) if (k[j] < 10) m += c[j]; o.L = { n, k, s, c, x, y, z: r.som(m) }; }
    else if (t === 'P') { const n = r.get(), k = r.bytes(n), a = r.bytes(n), h = r.bytes(n), [x, y] = r.lijnen(new Array(n).fill(1)); let m = 0; for (let j = 0; j < n; j++) if (k[j] >= 20) m++; o.P = { n, k, a, h, x, y, z: r.som(m) }; }
  } return o;
}

// ---------- maaiveld ----------
/** hoogtes om de 10 m, met een vloeiende overgang naar de grove kaart waar geen metingen zijn */
export function veld(G, X0, Y0, H) {
  const N = 101, h = new Float32Array(N * N), q = new Uint8Array(N * N); for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k++) h[k] = G.ground(X0 + i * 10, Y0 + j * 10); if (!H) return { h, q };
  const d = new Uint8Array(N * N).fill(9); for (let k = 0; k < N * N; k++) if (H[k] !== H[k]) d[k] = 0; else q[k] = 1;
  for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k++) { if (i) d[k] = min(d[k], d[k - 1] + 1); if (j) d[k] = min(d[k], d[k - N] + 1); } for (let j = N - 1, k = N * N - 1; j >= 0; j--) for (let i = N - 1; i >= 0; i--, k--) { if (i < N - 1) d[k] = min(d[k], d[k + 1] + 1); if (j < N - 1) d[k] = min(d[k], d[k + N] + 1); }
  for (let k = 0; k < N * N; k++) if (q[k]) { const w = min(1, d[k] / 3); h[k] += (H[k] - h[k]) * w; } return { h, q };
}
export const inVeld = (h, u, v) => { const x = clamp(u / 10, 0, 99.9999), y = clamp(v / 10, 0, 99.9999), i = floor(x), j = floor(y), f = x - i, g = y - j, k = j * 101 + i; return (h[k] * (1 - f) + h[k + 1] * f) * (1 - g) + (h[k + 101] * (1 - f) + h[k + 102] * f) * g; };

// ---------- hoogte van weg en berm samen ----------
/** tunnelmonden: hoe ver zijn we (langs de weg) van een tunnel? Daar staan rechte wanden in plaats van taluds */
export function kuilen(G) {
  if (G._kuil) return G._kuil; const K = G._kuil = new Map(), rij = [];
  for (let e = 0; e < G.E; e++) for (const eind of [0, 1]) { const a = G.first[e], b = G.first[e + 1] - 1; let t = false; for (let i = a; i <= b; i++) if ((G.flag[i] & 3) === 2) { t = true; break; } if (t) { rij.push([e, 0]); break; } }
  for (const [e, d] of rij) { if ((K.get(e) ?? 1e9) <= d) continue; K.set(e, d); if (d > 260) continue; for (const n of [0, 1]) for (const q of G.at(G.node(e, n))) { const f = q >> 1; if (f !== e) rij.push([f, d ? d + G.len[e] : 1]); } } return K;
}
export class Hoogte {
  /** wegen binnen dit gebied; maai(x, y) = maaiveld */
  constructor(G, x0, y0, x1, y1, maai) {
    this.maai = maai; this.C = 20; this.x0 = x0; this.y0 = y0; this.w = Math.ceil((x1 - x0) / this.C) + 1; this.h = Math.ceil((y1 - y0) / this.C) + 1; this.c = new Array(this.w * this.h); const B = this.B = [], P = kuilen(G), S = {}; this.ov = 99; this.zr = 0; this.f = 0;
    for (const e of G.edgesIn(x0 - 30, y0 - 30, x1 + 30, y1 + 30)) {
      const L = G.line(e), kuil = P.get(e); let A = {}, C = {}; G.section(e, L.s[0], A); for (let i = 0; i < L.n - 1; i++) {
        G.section(e, L.s[i + 1], C); const a = A, c = C; A = c; C = a;
        const dx = L.x[i + 1] - L.x[i], dy = L.y[i + 1] - L.y[i], l = hypot(dx, dy); if (l < .02) continue; const f = L.f[i], lo0 = a.lo, hi0 = a.hi, lo1 = c.lo, hi1 = c.hi, m = max(-lo0, -lo1, hi0, hi1, 0) + 13; let wand = 0;
        if (kuil !== undefined && !f) { const mx = (L.x[i] + L.x[i + 1]) / 2, my = (L.y[i] + L.y[i + 1]) / 2, z = (L.z[i] + L.z[i + 1]) / 2, zij = (t) => maai(clamp(mx + L.ty[i] * t, x0, x1), clamp(my - L.tx[i] * t, y0, y1)); if (max(zij(hi0 + 7), zij(lo0 - 7)) > z + .8) wand = 1; }
        const b = B.length; B.push(L.x[i], L.y[i], dx / l, dy / l, l, L.z[i], L.z[i + 1], G.bank(e, L.s[i]), G.bank(e, L.s[i + 1]), lo0, lo1, hi0, hi1, f, wand, e, a.l, c.l, a.r, c.r);
        const i0 = max(0, floor((min(L.x[i], L.x[i + 1]) - m - x0) / this.C)), i1 = min(this.w - 1, floor((max(L.x[i], L.x[i + 1]) + m - x0) / this.C)), j0 = max(0, floor((min(L.y[i], L.y[i + 1]) - m - y0) / this.C)), j1 = min(this.h - 1, floor((max(L.y[i], L.y[i + 1]) + m - y0) / this.C)); for (let j = j0; j <= j1; j++) for (let k = i0; k <= i1; k++) (this.c[j * this.w + k] ||= []).push(b);
      }
    }
  }
  _doe(b, x, y) {   // zet u (langs), ov (buiten het asfalt) en z op de weg
    const B = this.B, ex = x - B[b], ey = y - B[b + 1], l = B[b + 4], s = ex * B[b + 2] + ey * B[b + 3], lat = ex * B[b + 3] - ey * B[b + 2], u = clamp(s / l, 0, 1), lo = B[b + 9] + (B[b + 10] - B[b + 9]) * u, hi = B[b + 11] + (B[b + 12] - B[b + 11]) * u, o = s < 0 ? -s : s > l ? s - l : 0, d = max(0, lat - hi, lo - lat); this._l = clamp(lat, lo - .6, hi + .6); this._o = o ? hypot(o, d) : d; const st = max(0, B[b + 16] + (B[b + 17] - B[b + 16]) * u - lat, lat - B[b + 18] - (B[b + 19] - B[b + 18]) * u); this._s = o ? hypot(o, st) : st; return B[b + 5] + (B[b + 6] - B[b + 5]) * u + this._l * (B[b + 7] + (B[b + 8] - B[b + 7]) * u);
  }
  /** hoogte van de grond (geen bruggen of tunnels): de weg waarvan de rijstroken het dichtst bij liggen weegt het zwaarst; daarna staat in ov hoe ver het dichtstbijzijnde asfalt is */
  z(x, y, weg = false) {
    const g = this.maai(x, y), L = this.c[floor((y - this.y0) / this.C) * this.w + floor((x - this.x0) / this.C)]; this.ov = 99; this.wand = 0; if (!L) return g; let A = 0, Z = 0, d = 99, laag = 1e9; for (const b of L) { if (this.B[b + 13]) continue; const z = this._doe(b, x, y); if (this._o < .35 && z < laag) laag = z; } laag += 1.4; for (const b of L) { if (this.B[b + 13]) continue; const z = this._doe(b, x, y), o = this._o; if (o > 13 || z > laag) continue; if (o < d) { d = o; this.wand = this.B[b + 14]; } const a = 1 / ((this._s + .15) * (this._s + .15) * (this._s + .15)); A += a; Z += a * z; }
    if (d > 13) return g; this.ov = d; const zr = this.zr = Z / A, R = this.wand ? .5 : clamp(2.4 + 1.7 * abs(zr - g), 3.4, 13); return d <= (weg ? 4 : .4) ? zr : g + (zr - g) * (1 - glad(.4, R, d));
  }
  /** hoogte van het wegvlak dat het dichtst bij z0 ligt, ook op bruggen en in tunnels */
  bij(x, y, z0, marge = 1.2) { const L = this.c[floor((y - this.y0) / this.C) * this.w + floor((x - this.x0) / this.C)]; let best = this.z(x, y), v = abs(best - z0); this.f = 0; if (L) for (const b of L) { const f = this.B[b + 13]; if (!f) continue; const z = this._doe(b, x, y); if (this._o < marge && abs(z - z0) < v) { v = abs(z - z0); best = z; this.f = f; } } return best; }
}

// ---------- driehoeken ----------
const M = 100000;
/** v = inhoud van een vak (lees), H = Hoogte, F = veld. Geeft het net waar beeld en wielen allebei op rusten */
export function net(v, H, F, X0, Y0, lod = 0) {
  const x = [], y = [], z = [], A = v?.A, E = []; const punt = (a, b, h) => { x.push(a); y.push(b); z.push(h ?? H.z(X0 + a / 100, Y0 + b / 100)); return x.length - 1; };
  if (A && !lod) {
    for (let i = 0; i < A.nn; i++) punt(clamp(A.x[i] * 2, 0, M), clamp(A.y[i] * 2, 0, M)); let k = 0;
    // lange rechte randen extra punten geven waar de weg of de grond bol of hol loopt
    const rand = (a, b, l, r) => { const L = hypot(x[a] - x[b], y[a] - y[b]); if (L > 700) { const p = Math.round((x[a] + x[b]) / 2), q = Math.round((y[a] + y[b]) / 2), h = H.z(X0 + p / 100, Y0 + q / 100); if (L > 3600 || abs(h - (z[a] + z[b]) / 2) > .015) { const m = punt(p, q, h); rand(a, m, l, r); rand(m, b, l, r); return; } } E.push(a, b, l, r); };
    for (let i = 0; i < A.n; i++) { const l = A.l[i] === 255 ? K.buiten : A.l[i] || K.gras, r = A.r[i] === 255 ? K.buiten : A.r[i] || K.gras; let p = A.a[i], X = A.x[p] * 2, Y = A.y[p] * 2; for (let j = 0; j < A.c[i]; j++, k++) { X += A.dx[k] * 2; Y += A.dy[k] * 2; const q = punt(clamp(X, 0, M), clamp(Y, 0, M)); if (l !== r) rand(p, q, l, r); p = q; } if (l !== r) rand(p, A.b[i], l, r); }
  }
  // maaiveld: grof waar het vlak is, fijn waar het hobbelt
  const q = F.q, st = lod ? 50 : 40, gr = lod ? .25 : .05; const hz = new Float32Array(101 * 101); for (let j = 0, k = 0; j <= 100; j++) for (let i = 0; i <= 100; i++, k++) hz[k] = q[k] || !lod ? H.z(X0 + i * 10, Y0 + j * 10) : F.h[k];
  const n = st / 10; for (let j = 0, k = 0; j <= 100; j++) for (let i = 0; i <= 100; i++, k++) {
    const rnd = i === 0 || j === 0 || i === 100 || j === 100; let ja = i % n === 0 && j % n === 0 || rnd && (!lod || i % 5 === 0 && j % 5 === 0); if (!ja && (!lod || i % 2 === 0 && j % 2 === 0)) { const a = min(floor(i / n) * n, 100 - n), b = min(floor(j / n) * n, 100 - n), f = (i - a) / n, g = (j - b) / n, p = b * 101 + a; ja = abs(hz[k] - ((hz[p] * (1 - f) + hz[p + n] * f) * (1 - g) + (hz[p + n * 101] * (1 - f) + hz[p + n * 102] * f) * g)) > gr; }
    if (ja) punt(i * 1000, j * 1000, hz[k]);
  }
  // voet van het talud en, op afstand, de rand van het asfalt
  const B = H.B; for (let b = 0; b < B.length; b += 20) { if (B[b + 13]) continue; const l = B[b + 4], m = max(1, Math.round(l / (lod ? 40 : 14))); for (let i = 0; i < m; i++) { const u = (i + .5) / m, s = u * l, lo = B[b + 9] + (B[b + 10] - B[b + 9]) * u, hi = B[b + 11] + (B[b + 12] - B[b + 11]) * u; for (const t of lod ? [lo, hi, lo - 5, hi + 5] : B[b + 14] ? [lo - .7, hi + .7] : [lo - 1.6, hi + 1.6, lo - 4, hi + 4]) { const px = B[b] + B[b + 2] * s + B[b + 3] * t - X0, py = B[b + 1] + B[b + 3] * s - B[b + 2] * t - Y0; if (px <= .5 || py <= .5 || px >= 999.5 || py >= 999.5) continue; const h = H.z(X0 + px, Y0 + py); if (!lod && !B[b + 14] && (H.ov < abs(t > 0 ? t - hi : lo - t) - .3 || abs(h - F0(F, px, py)) < .10 && abs(H.zr - h) < .10)) continue; punt(Math.round(px * 100), Math.round(py * 100), h); } } }
  const W = v?.W, w0 = x.length; if (W && !lod) for (let i = 0; i < W.n; i++) punt(clamp(W.x[i] * 2, 1, M - 1), clamp(W.y[i] * 2, 1, M - 1), W.z[i] * .05);
  const bouw = () => { const c = new CDT(x, y, M); for (let i = 0; i < E.length; i += 4) c.rand(E[i], E[i + 1], E[i + 2], E[i + 3]); const S = lod || !A ? new Uint8Array(c.nt).fill(K.buiten) : c.soorten(), Z = new Float32Array(c.nv); for (let i = 0; i < x.length; i++) if (c.id[i] === i) Z[i] = z[i]; const hk = [[0, 0], [M, 0], [M, M], [0, M]]; for (let i = 0; i < 4; i++) Z[c.n + i] = H.z(X0 + hk[i][0] / 100, Y0 + hk[i][1] / 100); const N = { c, S, Z, Zs: Z, n: x.length, O: null }; if (!lod && A) hoogtes(N, H, X0, Y0); return N; };
  let N = bouw(); if (!lod && A) { for (let ronde = 0; ronde < 2; ronde++) { const nw = naast(N, H, X0, Y0); if (!nw.length) break; for (let i = 0; i < nw.length; i += 3) { x.push(nw[i]); y.push(nw[i + 1]); z.push(nw[i + 2]); } N = bouw(); } water(N, W, w0); } const { c, S, Z } = N;
  // stoep hoger dan de rijbaan; zachte grond sluit aan op de hoogste buur; water bepaalt de oever
  const op = new Float32Array(c.nv); for (let q = 0; q < c.nt; q++) { const o = OP[S[q]]; if (o > .05 && !RIJ[S[q]]) for (let i = 0; i < 3; i++) op[c.v[3 * q + i]] = max(op[c.v[3 * q + i]], o); }
  const O = N.O, Zs = N.Zs; N.hoog = (p, k) => { if (O && O[p] === O[p]) { if (k === K.water) return O[p]; if (ZACHT[k]) return min(Zs[p], O[p] + .05); } return ZACHT[k] ? Zs[p] + (Zs[p] - Z[p] < .3 ? op[p] : 0) : Z[p] + OP[k]; }; return N;
}
/** plekken op het asfalt waar het net meer dan een paar centimeter naast de weg ligt */
function naast(N, H, X0, Y0) {
  const B = H.B, uit = [], V = new Vloer({ X: N.c.X, Y: N.c.Y, v: N.c.v, t: N.c.t, S: N.S, Z: null }), Zp = N.Z, gehad = new Set();
  for (let b = 0; b < B.length; b += 20) { if (B[b + 13]) continue; const l = B[b + 4], m = max(1, Math.round(l / 7)); for (let i = 0; i <= m; i++) { const u = i / m, s = u * l, lo = B[b + 9] + (B[b + 10] - B[b + 9]) * u, hi = B[b + 11] + (B[b + 12] - B[b + 11]) * u; for (const f of [.02, .5, .98]) { const la = lo + (hi - lo) * f, px = B[b] + B[b + 2] * s + B[b + 3] * la - X0, py = B[b + 1] + B[b + 3] * s - B[b + 2] * la - Y0; if (px < .3 || py < .3 || px > 999.7 || py > 999.7) continue; const q = V.zoek(px, py); if (q < 0 || N.S[q] === K.gat) continue; const h = V.vlakke(q, px, py, Zp), z = H.z(X0 + px, Y0 + py, true); if (abs(h - z) < .05) continue; const X = Math.round(px * 100), Y = Math.round(py * 100), k = Math.round(X / 60) * 4096 + Math.round(Y / 60); if (gehad.has(k)) continue; gehad.add(k); uit.push(X, Y, z); } } } return uit;
}
/** punten van het wegdek volgen altijd de weg, ook als de officiële rand iets buiten onze band valt */
function hoogtes(N, H, X0, Y0) {
  const { c, S, Z } = N, nv = c.nv, w = new Uint8Array(nv), Zs = N.Zs = Z.slice(); for (let q = 0; q < c.nt; q++) { const k = S[q], f = RIJ[k] || k === K.eilandsteen || k === K.eilandbeton || k === K.fietsrood ? 1 : ZACHT[k] ? 2 : 0; if (f) for (let i = 0; i < 3; i++) w[c.v[3 * q + i]] |= f; }
  for (let p = 0; p < nv; p++) if (w[p] & 1) { const z = H.z(X0 + c.X[p] / 100, Y0 + c.Y[p] / 100, true); if (H.ov > 4) continue; Z[p] = z; if (!H.wand || !(w[p] & 2) || Zs[p] < z + .6) Zs[p] = z; else Zs[p] = max(Zs[p], H.maai(X0 + c.X[p] / 100, Y0 + c.Y[p] / 100)); }
}
const F0 = (F, u, v) => inVeld(F.h, u, v);
/** waterpeil: vanaf een bekend punt in elk water naar de oevers */
function water(N, W, w0) {
  const { c, S, Z } = N, nt = c.nt, P = new Float32Array(nt).fill(NaN); let rij = []; const nat = new Uint8Array(c.nv); for (let q = 0; q < nt; q++) if (S[q] === K.water) for (let i = 0; i < 3; i++) nat[c.v[3 * q + i]] = 1;
  if (W) for (let i = 0; i < W.n; i++) { const p = c.id[w0 + i]; let h = c.e[p], s = h, n = 0; do { const q = floor(h / 3); if (S[q] === K.water && P[q] !== P[q]) { P[q] = W.z[i] * .05; rij.push(q); } h = c.t[h % 3 ? h - 1 : h + 2]; } while (h >= 0 && h !== s && ++n < 60); }
  const vol = () => { while (rij.length) { const nw = []; for (const q of rij) for (let i = 0; i < 3; i++) { const j = c.t[3 * q + i]; if (j < 0) continue; const u = floor(j / 3); if (S[u] === K.water && P[u] !== P[u]) { P[u] = P[q]; nw.push(u); } } rij = nw; } }; vol();
  for (let q = 0; q < nt; q++) if (S[q] === K.water && P[q] !== P[q]) { let m = 1e9; for (let i = 0; i < 3; i++) m = min(m, Z[c.v[3 * q + i]]); P[q] = m - .5; rij.push(q); vol(); }   // onbekend water: iets onder de laagste oever
  const s = new Float32Array(c.nv), n = new Uint16Array(c.nv); for (let q = 0; q < nt; q++) if (S[q] === K.water) for (let i = 0; i < 3; i++) { const p = c.v[3 * q + i]; s[p] += P[q]; n[p]++; } const O = N.O = new Float32Array(c.nv).fill(NaN); for (let p = 0; p < c.nv; p++) if (n[p]) O[p] = s[p] / n[p];
}

// ---------- van net naar beeld ----------
/** vlakken per soort (water en buiten apart), stoepranden en keermuren */
export function beeld(N, H, X0, Y0, S3) {
  const { c, S, Z } = N, { v, t, X, Y, nt } = c, nv = c.nv, R = {};
  // vloeiende normaal per punt
  const nx = new Float32Array(nv), ny = new Float32Array(nv), nz = new Float32Array(nv); for (let q = 0; q < nt; q++) { const a = v[3 * q], b = v[3 * q + 1], d = v[3 * q + 2], x1 = (X[b] - X[a]) / 100, y1 = (Y[b] - Y[a]) / 100, z1 = Z[b] - Z[a], x2 = (X[d] - X[a]) / 100, y2 = (Y[d] - Y[a]) / 100, z2 = Z[d] - Z[a], p = y1 * z2 - z1 * y2, r = z1 * x2 - x1 * z2, s = x1 * y2 - y1 * x2, l = sqrt(p * p + r * r + s * s) || 1, w = min(1, s) / l; for (const i of [a, b, d]) { nx[i] += p * w; ny[i] += r * w; nz[i] += s * w; } }
  const hoog = N.hoog;
  const maak = keus => { const ix = new Map(), P = [], C = [], Q = [], I = []; const pt = (p, k) => { const s = p * 64 + k; let i = ix.get(s); if (i === undefined) { ix.set(s, i = C.length); P.push(X[p] / 100, hoog(p, k), -Y[p] / 100); const l = hypot(nx[p], ny[p], nz[p]) || 1; Q.push(nx[p] / l * 127, nz[p] / l * 127, -ny[p] / l * 127, 0); C.push(k); } return i; }; for (let q = 0; q < nt; q++) { const k = S[q]; if (!keus(k)) continue; I.push(pt(v[3 * q], k), pt(v[3 * q + 1], k), pt(v[3 * q + 2], k)); } return C.length ? { pos: new Float32Array(P), nor: new Int8Array(Q), k: new Uint8Array(C), idx: C.length > 65535 ? new Uint32Array(I) : new Uint16Array(I) } : null; };
  R.vlak = maak(k => k !== K.water && k !== K.buiten && k !== K.gat); R.water = maak(k => k === K.water); R.land = maak(k => k === K.buiten);
  // hoogteverschil tussen twee soorten: stoeprand, kademuur of wand
  if (S3) for (let h = 0; h < 3 * nt; h++) {
    const g = t[h]; if (g < 0) continue; const k = S[floor(h / 3)], m = S[floor(g / 3)]; if (k === m || k === K.water || k === K.gat || m === K.gat) continue; const a = v[h], b = v[h % 3 === 2 ? h - 2 : h + 1], ha = hoog(a, k), hb = hoog(b, k), la = hoog(a, m), lb = hoog(b, m); if (ha - la < .012 && hb - lb < .012) continue;
    // k (links van a -> b) ligt hoger: vlak naar rechts gericht
    const A = [X[a] / 100, 0, -Y[a] / 100], B = [X[b] / 100, 0, -Y[b] / 100], d = max(ha - la, hb - lb), diep = m === K.water ? .6 : .03; S3.rand(A, B, min(la, ha) - diep, min(lb, hb) - diep, ha, hb, d, k, m);
  } return R;
}

// ---------- waar staan de wielen? ----------
/** zoekt in hetzelfde net als het beeld: soort ondergrond en precieze hoogte */
export class Vloer {
  constructor(o) { Object.assign(this, o); this.q = 0; }   // X, Y, v, t, S, Z (hoogte per hoek: 3 per driehoek)
  zoek(x, y) {
    const { X, Y, v, t } = this, a = x * 100, b = y * 100; if (a < 0 || b < 0 || a > M || b > M) return -1; let q = this.q; for (let n = 0; n < 4000; n++) { let w = -1, m = -1e-7; for (let i = 0; i < 3; i++) { const p = v[3 * q + i], r = v[3 * q + (i + 1) % 3], o = (X[r] - X[p]) * (b - Y[p]) - (Y[r] - Y[p]) * (a - X[p]); if (o < m) { m = o; w = 3 * q + i; } } if (w < 0) { this.q = q; return q; } const g = t[w]; if (g < 0) { this.q = q; return q; } q = floor(g / 3); } return this.q = 0, -1;
  }
  /** hoogte binnen driehoek q met een hoogte per punt */
  vlakke(q, x, y, Z) { const { X, Y, v } = this, a = v[3 * q], b = v[3 * q + 1], c = v[3 * q + 2], px = x * 100, py = y * 100, D = (X[b] - X[a]) * (Y[c] - Y[a]) - (Y[b] - Y[a]) * (X[c] - X[a]), u = ((px - X[a]) * (Y[c] - Y[a]) - (py - Y[a]) * (X[c] - X[a])) / D, w = ((X[b] - X[a]) * (py - Y[a]) - (Y[b] - Y[a]) * (px - X[a])) / D; return Z[a] * (1 - u - w) + Z[b] * u + Z[c] * w; }
  hoogte(x, y) { const q = this.zoek(x, y); if (q < 0) return NaN; const { X, Y, v, Z } = this, i = 3 * q, a = v[i], b = v[i + 1], c = v[i + 2], px = x * 100, py = y * 100, D = (X[b] - X[a]) * (Y[c] - Y[a]) - (Y[b] - Y[a]) * (X[c] - X[a]), u = ((px - X[a]) * (Y[c] - Y[a]) - (py - Y[a]) * (X[c] - X[a])) / D, w = ((X[b] - X[a]) * (py - Y[a]) - (Y[b] - Y[a]) * (px - X[a])) / D; this.k = this.S[q]; return Z[i] * (1 - u - w) + Z[i + 1] * u + Z[i + 2] * w; }
}
export function vloer(N) { const { c, S } = N, n = 3 * c.nt, Z = new Float32Array(n); for (let q = 0; q < c.nt; q++) for (let i = 0; i < 3; i++) Z[3 * q + i] = N.hoog(c.v[3 * q + i], S[q]); return { X: Int32Array.from(c.X), Y: Int32Array.from(c.Y), v: c.v.slice(0, n), t: c.t.slice(0, n), S: S.slice(0, c.nt), Z }; }

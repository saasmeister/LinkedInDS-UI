// De echte ondergrond: randen uit de officiële kaart worden driehoeken met de hoogte van de weg en het maaiveld.
// Dezelfde driehoeken bepalen wat je ziet en waar de wielen op staan.
import { CDT } from './cdt.js';

/** soorten ondergrond; dezelfde nummers als in tools/wegen/bron.py */
export const K = { niets: 0, zoab: 1, asfalt: 2, steen: 3, klinker: 4, beton: 5, drempel: 6, drempelsteen: 7, zandweg: 8, busbaan: 9, fietsrood: 10, fietstegel: 11, fietsbeton: 12, tegel: 13, stoepsteen: 14, stoepasfalt: 15, pad: 16, parkeer: 17, parkeerklinker: 18, parkeerasfalt: 19, parkeergras: 20, inrit: 21, inritasfalt: 22, inritpad: 23, berm: 24, grasbeton: 25, eilandsteen: 26, eilandbeton: 27, gras: 28, perk: 29, bos: 30, naaldbos: 31, weiland: 32, akker: 33, ruig: 34, erf: 35, plein: 36, terrein: 37, grind: 38, zand: 39, water: 40, oever: 41, spoor: 42, kunstwerk: 44, overweg: 45, vliegveld: 46, trap: 47, gat: 48, tuin: 49, buiten: 60 };
const vlag = (...n) => { const a = new Uint8Array(64); for (const k of n) a[K[k]] = 1; return a; };
/** rijbaan: hier hoor je te rijden */
export const RIJ = vlag('zoab', 'asfalt', 'steen', 'klinker', 'beton', 'drempel', 'drempelsteen', 'zandweg', 'busbaan', 'overweg', 'inrit', 'inritasfalt', 'parkeer', 'parkeerklinker', 'parkeerasfalt', 'vliegveld');
export const HARD = vlag('zoab', 'asfalt', 'steen', 'klinker', 'beton', 'drempel', 'drempelsteen', 'busbaan', 'overweg', 'inrit', 'inritasfalt', 'parkeer', 'parkeerklinker', 'parkeerasfalt', 'vliegveld', 'fietsrood', 'fietstegel', 'fietsbeton', 'tegel', 'stoepsteen', 'stoepasfalt', 'eilandsteen', 'eilandbeton', 'plein', 'trap', 'kunstwerk', 'erf');
export const ZACHT = vlag('tuin', 'berm', 'grasbeton', 'gras', 'perk', 'bos', 'naaldbos', 'weiland', 'akker', 'ruig', 'terrein', 'grind', 'zand', 'oever', 'spoor', 'pad', 'zandweg', 'inritpad', 'parkeergras', 'buiten', 'niets');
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
const BS = 21;   // getallen per stuk weg in Hoogte.B
/** tunnelmonden: hoe ver zijn we (langs de weg) van een tunnel? Daar staan rechte wanden in plaats van taluds */
export function kuilen(G) {
  if (G._kuil) return G._kuil; const K = G._kuil = new Map(), rij = [];
  for (let e = 0; e < G.E; e++) for (const eind of [0, 1]) { const a = G.first[e], b = G.first[e + 1] - 1; let t = false; for (let i = a; i <= b; i++) if ((G.flag[i] & 3) === 2) { t = true; break; } if (t) { rij.push([e, 0]); break; } }
  for (const [e, d] of rij) { if ((K.get(e) ?? 1e9) <= d) continue; K.set(e, d); if (d > 260) continue; for (const n of [0, 1]) for (const q of G.at(G.node(e, n))) { const f = q >> 1; if (f !== e) rij.push([f, d ? d + G.len[e] : 1]); } } return K;
}
export class Hoogte {
  /** wegen binnen dit gebied; maai(x, y) = maaiveld; erven = terreinen (zie bayOf in poi.js) */
  constructor(G, x0, y0, x1, y1, maai, erven = []) {
    this.erf = erven; this.maai = maai; this.C = 20; this.G = G; this.x0 = x0; this.y0 = y0; this.x1 = x1; this.y1 = y1; this.w = Math.ceil((x1 - x0) / this.C) + 1; this.h = Math.ceil((y1 - y0) / this.C) + 1; this.c = new Array(this.w * this.h); const B = this.B = [], P = kuilen(G); this.ov = 99; this.zr = 0; this.f = 0;
    for (const e of G.edgesIn(x0 - 30, y0 - 30, x1 + 30, y1 + 30)) {
      const L = G.line(e), kuil = P.get(e); let A = {}, C = {}; G.section(e, L.s[0], A); for (let i = 0; i < L.n - 1; i++) {
        G.section(e, L.s[i + 1], C); const a = A, c = C; A = c; C = a;
        const dx = L.x[i + 1] - L.x[i], dy = L.y[i + 1] - L.y[i], l = hypot(dx, dy); if (l < .02) continue; const f = L.f[i], lo0 = a.lo, hi0 = a.hi, lo1 = c.lo, hi1 = c.hi, m = max(-lo0, -lo1, hi0, hi1, 0) + 13; let wand = 0;
        if (kuil !== undefined && !f) { const mx = (L.x[i] + L.x[i + 1]) / 2, my = (L.y[i] + L.y[i + 1]) / 2, z = (L.z[i] + L.z[i + 1]) / 2, zij = (t) => maai(clamp(mx + L.ty[i] * t, x0, x1), clamp(my - L.tx[i] * t, y0, y1)); if (max(zij(hi0 + 7), zij(lo0 - 7)) > z + .8) wand = 1; }
        const b = B.length; B.push(L.x[i], L.y[i], dx / l, dy / l, l, L.z[i], L.z[i + 1], G.bank(e, L.s[i]), G.bank(e, L.s[i + 1]), lo0, lo1, hi0, hi1, f, wand, e, a.l, c.l, a.r, c.r, L.s[i]);
        const i0 = max(0, floor((min(L.x[i], L.x[i + 1]) - m - x0) / this.C)), i1 = min(this.w - 1, floor((max(L.x[i], L.x[i + 1]) + m - x0) / this.C)), j0 = max(0, floor((min(L.y[i], L.y[i + 1]) - m - y0) / this.C)), j1 = min(this.h - 1, floor((max(L.y[i], L.y[i + 1]) + m - y0) / this.C)); for (let j = j0; j <= j1; j++) for (let k = i0; k <= i1; k++) (this.c[j * this.w + k] ||= []).push(b);
      }
    }
  }
  /** ligt dit punt midden op een rijstrook? (RD, z = hoogte; m = zoveel meter binnen de rand van de rijstroken) */
  rijstrook(x, y, z, m = .35, lager = 1.4) { return this.raak(x, y, z - lager, z + 1.4, m, true); }
  /** loopt hier tussen de hoogtes z0 en z1 een rijstrook? (m = zoveel meter binnen de rand van de rijstroken; ook net voorbij het eind van een stuk, in de knik van een bocht) */
  raak(x, y, z0, z1, m = .35, tunnel = false) {
    if (x < this.x0 || y < this.y0 || x >= this.x1 || y >= this.y1) return this._buur(x, y).raak(x, y, z0, z1, m, tunnel); const L = this.c[floor((y - this.y0) / this.C) * this.w + floor((x - this.x0) / this.C)], B = this.B; if (L) for (const b of L) { if (B[b + 13] === 2 && !tunnel) continue; const h = this._doe(b, x, y); if (this._o > 3 || h < z0 || h > z1) continue; const ex = x - B[b], ey = y - B[b + 1], u = clamp((ex * B[b + 2] + ey * B[b + 3]) / B[b + 4], 0, 1), lat = ex * B[b + 3] - ey * B[b + 2]; if (lat > B[b + 16] + (B[b + 17] - B[b + 16]) * u + m && lat < B[b + 18] + (B[b + 19] - B[b + 18]) * u - m) return true; } return false; }
  /** de wegen in het vak hiernaast, voor gebouwen, muren en vangrails die over de rand van dit vak heen lopen */
  _buur(x, y) {
    const w = this.x1 - this.x0, h = this.y1 - this.y0, i = floor((x - this.x0) / w), j = floor((y - this.y0) / h), B = this.B_ ||= new Map(), k = i * 100 + j; let H = B.get(k);
    if (!H) { const a = this.x0 + i * w, b = this.y0 + j * h; B.set(k, H = new Hoogte(this.G, a, b, a + w, b + h, (u, v) => this.maai(clamp(u, this.x0, this.x1 - .01), clamp(v, this.y0, this.y1 - .01)))); } return H;
  }
  /** ligt hier asfalt van een weg op de grond (geen brug of tunnel)? */
  grondweg(x, y) { const L = this.c[floor((y - this.y0) / this.C) * this.w + floor((x - this.x0) / this.C)], B = this.B; if (L) for (const b of L) { if (B[b + 13]) continue; this._doe(b, x, y); if (!this._o) return true; } return false; }
  _doe(b, x, y) {   // zet u (langs), ov (buiten het asfalt) en z op de weg
    const B = this.B, ex = x - B[b], ey = y - B[b + 1], l = B[b + 4], s = ex * B[b + 2] + ey * B[b + 3], lat = ex * B[b + 3] - ey * B[b + 2], u = clamp(s / l, 0, 1), lo = B[b + 9] + (B[b + 10] - B[b + 9]) * u, hi = B[b + 11] + (B[b + 12] - B[b + 11]) * u, o = s < 0 ? -s : s > l ? s - l : 0, d = max(0, lat - hi, lo - lat); this._l = clamp(lat, lo - .6, hi + .6); this._o = o ? hypot(o, d) : d; const st = max(0, B[b + 16] + (B[b + 17] - B[b + 16]) * u - lat, lat - B[b + 18] - (B[b + 19] - B[b + 18]) * u); this._s = o ? hypot(o, st) : st; return B[b + 5] + (B[b + 6] - B[b + 5]) * u + this._l * (B[b + 7] + (B[b + 8] - B[b + 7]) * u);
  }
  /** hoogte van de grond (geen bruggen of tunnels): de weg waarvan de rijstroken het dichtst bij liggen weegt het zwaarst; daarna staat in ov hoe ver het dichtstbijzijnde asfalt is */
  z(x, y, weg = false) {
    let z = this._z(x, y, weg); if (this.erf.length) for (const b of this.erf) {
      const dx = x - b.x, dy = y - b.y, u = dx * b.tx + dy * b.ty, v = dx * b.rx + dy * b.ry, [u0, u1, v0, v1] = b.yard, du = max(u0 - u, u - u1), dv = max(v0 - v, v - v1); if (du > 7 || dv > 7) continue; const h = b.z + b.su * clamp(u, u0, u1) - .03, d = max(du, dv);
      if (d < 0) { if (this.ov > .3) { z = min(z, h - .6 * min(1, -d * 2)); if (b.hal) { const [a0, a1, b0, b1] = b.hal; z = min(z, h - .6 - 1.55 * clamp(min(u - a0, a1 - u, v - b0, b1 - v), 0, 1)); /* onder een hal extra diep: daar zit de put */ } } } else { const w = this.ov < 9 && v < v0 ? d / (d + max(0, this.ov - .4) + 1e-6) : glad(0, 7, hypot(max(0, du), max(0, dv))); z = h + (z - h) * w; }
    } return z;
  }
  _z(x, y, weg) {
    const g = this.maai(x, y), L = this.c[floor((y - this.y0) / this.C) * this.w + floor((x - this.x0) / this.C)], B = this.B, T = this.t3 ||= []; this.ov = 99; this.wand = 0; if (!L) return g; let A = 0, Z = 0, d = 99, laag = 1e9, lr = 1e9, n = 0;
    for (const b of L) { if (B[b + 13]) continue; const z = this._doe(b, x, y), o = this._o; if (o > 13) continue; if (o < .35 && z < laag) laag = z; if (o < .35 && this._s < .35 && z < lr) lr = z; T[n++] = z; T[n++] = o; T[n++] = this._s; T[n++] = b; } laag = (lr < 1e9 ? lr : laag) + 1.4;   // liggen hier wegen op verschillende hoogte, dan telt de laagste met een rijstrook op deze plek
    let zn = 0, sn = 1e9; for (let i = 0; i < n; i += 4) { if (T[i] > laag) continue; if (T[i + 1] < d) { d = T[i + 1]; this.wand = B[T[i + 3] + 14]; } const s = T[i + 2] + max(0, T[i + 1] - .35) * 4; if (s < sn) { sn = s; zn = T[i]; } } if (d > 13) return g;
    const op = 1 - glad(.3, 2.5, d);   // op het asfalt van een weg telt een andere weg alleen mee als die daar ook ligt en ongeveer even hoog is; ertussenin wegen ze naar afstand
    for (let i = 0; i < n; i += 4) { if (T[i] > laag) continue; const s = T[i + 2] + .15, a = (1 - op * max(glad(.3, 2.5, T[i + 1]), glad(.5, 1.3, abs(T[i] - zn)))) / (s * s * s); A += a; Z += a * T[i]; }
    this.ov = d; const zr = this.zr = A > 0 ? Z / A : g, R = this.wand ? .5 : clamp(2.4 + 1.7 * abs(zr - g), 3.4, 13); return d <= (weg ? 4 : .4) ? zr : g + (zr - g) * (1 - glad(.4, R, d));
  }
  /** stuk weg op de grond met hier een rijstrook (marge m), of -1 */
  strook(x, y, m) { const L = this.c[floor((y - this.y0) / this.C) * this.w + floor((x - this.x0) / this.C)]; let r = -1, d = m; if (L) for (const b of L) { if (this.B[b + 13]) continue; this._doe(b, x, y); if (this._s <= d) { d = this._s; r = b; } } return r; }
  /** midden van de rijstroken van stuk b, op de hoogte van dit punt langs de weg */
  midden(b, x, y) { const B = this.B, l = B[b + 4], s = clamp((x - B[b]) * B[b + 2] + (y - B[b + 1]) * B[b + 3], 0, l), u = s / l, la = (B[b + 16] + (B[b + 17] - B[b + 16]) * u + B[b + 18] + (B[b + 19] - B[b + 18]) * u) / 2; return [B[b] + B[b + 2] * s + B[b + 3] * la, B[b + 1] + B[b + 3] * s - B[b + 2] * la]; }
  /** dichtstbijzijnde weg op de grond: plaats in B, of -1 */
  stuk(x, y) { const L = this.c[floor((y - this.y0) / this.C) * this.w + floor((x - this.x0) / this.C)]; let r = -1, d = 13; if (L) for (const b of L) { if (this.B[b + 13]) continue; this._doe(b, x, y); if (this._o + .01 * this._s < d) { d = this._o + .01 * this._s; r = b; } } return r; }
  /** meters dwars op en langs de weg van stuk b; zo loopt een steenpatroon met de weg mee */
  langs(b, x, y) {
    const B = this.B, e = B[b + 15], L = this.c[floor((y - this.y0) / this.C) * this.w + floor((x - this.x0) / this.C)]; let r = b, d = 1e9; if (L) for (const q of L) { if (B[q + 15] !== e) continue; const l = B[q + 4], ex = x - B[q], ey = y - B[q + 1], s = clamp(ex * B[q + 2] + ey * B[q + 3], 0, l), D = hypot(ex - B[q + 2] * s, ey - B[q + 3] * s); if (D < d) { d = D; r = q; } }
    const ex = x - B[r], ey = y - B[r + 1], s = ex * B[r + 2] + ey * B[r + 3], eerst = B[r + 20] === 0, laatst = B[r + BS + 15] !== e; return [ex * B[r + 3] - ey * B[r + 2], B[r + 20] + clamp(s, eerst ? -99 : 0, laatst ? 99 : B[r + 4])];
  }
  /** hoogte van het wegvlak dat het dichtst bij z0 ligt, ook op bruggen en in tunnels */
  bij(x, y, z0, marge = 1.2) { const L = this.c[floor((y - this.y0) / this.C) * this.w + floor((x - this.x0) / this.C)]; let best = this.z(x, y), v = abs(best - z0); this.f = 0; if (L) for (const b of L) { const f = this.B[b + 13]; if (!f) continue; const z = this._doe(b, x, y); if (this._o < marge && abs(z - z0) < v) { v = abs(z - z0); best = z; this.f = f; } } return best; }
}

// ---------- driehoeken ----------
const M = 100000;
/** draairichting van een vierhoek: 1 = tegen de klok in */
const draai = Q => Math.sign((Q[1][0] - Q[0][0]) * (Q[2][1] - Q[1][1]) - (Q[1][1] - Q[0][1]) * (Q[2][0] - Q[1][0]));
/** v = inhoud van een vak (lees), H = Hoogte, F = veld. Geeft het net waar beeld en wielen allebei op rusten */
export function net(v, H, F, X0, Y0, lod = 0) {
  const x = [], y = [], z = [], A = v?.A, E = [], vak = (b, [u0, u1, v0, v1]) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([u, w]) => [(b.x + b.tx * u + b.rx * w - X0) * 100, (b.y + b.ty * u + b.ry * w - Y0) * 100]), hier = L => L.filter(Q => Q.some(q => q[0] > 0 && q[1] > 0 && q[0] < M && q[1] < M)), erf = hier(H.erf.map(b => vak(b, b.yard))), knik = [...erf, ...hier(H.erf.filter(b => b.hal).flatMap(b => { const [a, c, d, e] = b.hal; return [vak(b, b.hal), vak(b, [a + 1, c - 1, d + 1, e - 1])]; }))]; /* lijnen waar de grond knikt: rand van het terrein en de kuil onder een hal */ const punt = (a, b, h) => { x.push(a); y.push(b); z.push(h ?? H.z(X0 + a / 100, Y0 + b / 100)); return x.length - 1; };
  if (A && !lod) {
    for (let i = 0; i < A.nn; i++) punt(clamp(A.x[i] * 2, 0, M), clamp(A.y[i] * 2, 0, M)); let k = 0;
    // lange rechte randen extra punten geven waar de weg of de grond bol of hol loopt
    const rand = (a, b, l, r) => { const L = hypot(x[a] - x[b], y[a] - y[b]); for (const Q of knik) for (let i = 0; i < 4; i++) { const [px, py] = Q[i], [qx, qy] = Q[(i + 1) % 4], dx = x[b] - x[a], dy = y[b] - y[a], ex = qx - px, ey = qy - py, D = dx * ey - dy * ex; if (abs(D) < 1) continue; const f = ((px - x[a]) * ey - (py - y[a]) * ex) / D, g = ((px - x[a]) * dy - (py - y[a]) * dx) / D; if (f * L < 12 || (1 - f) * L < 12 || g <= 0 || g >= 1) continue; const m = punt(Math.round(x[a] + dx * f), Math.round(y[a] + dy * f)); rand(a, m, l, r); rand(m, b, l, r); return; } if (L > 700) { const p = Math.round((x[a] + x[b]) / 2), q = Math.round((y[a] + y[b]) / 2), h = H.z(X0 + p / 100, Y0 + q / 100); if (L > 3600 || abs(h - (z[a] + z[b]) / 2) > .015) { const m = punt(p, q, h); rand(a, m, l, r); rand(m, b, l, r); return; } } E.push(a, b, l, r); };
    for (let i = 0; i < A.n; i++) { const l = A.l[i] === 255 ? K.buiten : A.l[i] || K.gras, r = A.r[i] === 255 ? K.buiten : A.r[i] || K.gras; let p = A.a[i], X = A.x[p] * 2, Y = A.y[p] * 2; for (let j = 0; j < A.c[i]; j++, k++) { X += A.dx[k] * 2; Y += A.dy[k] * 2; const q = punt(clamp(X, 0, M), clamp(Y, 0, M)); if (l !== r) rand(p, q, l, r); p = q; } if (l !== r) rand(p, A.b[i], l, r); }
  }
  // maaiveld: grof waar het vlak is, fijn waar het hobbelt
  const q = F.q, st = lod ? 50 : 40, gr = lod ? .25 : .05; const hz = new Float32Array(101 * 101); for (let j = 0, k = 0; j <= 100; j++) for (let i = 0; i <= 100; i++, k++) { hz[k] = q[k] || !lod ? H.z(X0 + i * 10, Y0 + j * 10) : F.h[k]; if (lod && (q[k] || !lod) && H.ov < .5) hz[k] -= .45; }
  const n = st / 10; for (let j = 0, k = 0; j <= 100; j++) for (let i = 0; i <= 100; i++, k++) {
    const rnd = i === 0 || j === 0 || i === 100 || j === 100; let ja = i % n === 0 && j % n === 0 || rnd && (!lod || i % 5 === 0 && j % 5 === 0); if (!ja && (!lod || i % 2 === 0 && j % 2 === 0)) { const a = min(floor(i / n) * n, 100 - n), b = min(floor(j / n) * n, 100 - n), f = (i - a) / n, g = (j - b) / n, p = b * 101 + a; ja = abs(hz[k] - ((hz[p] * (1 - f) + hz[p + n] * f) * (1 - g) + (hz[p + n * 101] * (1 - f) + hz[p + n * 102] * f) * g)) > gr; }
    if (ja) punt(i * 1000, j * 1000, hz[k]);
  }
  // rand van elk bedrijfsterrein: om de paar meter een punt, dan steekt de grond ernaast nergens door de bestrating of in de put
  for (const Q of knik) for (let i = 0; i < 4; i++) { const [px, py] = Q[i], [qx, qy] = Q[(i + 1) % 4], n = Math.ceil(hypot(qx - px, qy - py) / (lod ? 800 : 200)); for (let j = 0; j < n; j++) { const a = Math.round(px + (qx - px) * j / n), b = Math.round(py + (qy - py) * j / n); if (a > 0 && b > 0 && a < M && b < M) punt(a, b); } }
  // voet van het talud en, op afstand, de rand van het asfalt
  const B = H.B; for (let b = 0; b < B.length; b += BS) { if (B[b + 13]) continue; const l = B[b + 4], m = max(1, Math.round(l / (lod ? 40 : 14))); for (let i = 0; i < m; i++) { const u = (i + .5) / m, s = u * l, lo = B[b + 9] + (B[b + 10] - B[b + 9]) * u, hi = B[b + 11] + (B[b + 12] - B[b + 11]) * u; for (const t of lod ? [lo, hi, lo - 5, hi + 5] : B[b + 14] ? [lo - .7, hi + .7] : [lo - 1.6, hi + 1.6, lo - 4, hi + 4]) { const px = B[b] + B[b + 2] * s + B[b + 3] * t - X0, py = B[b + 1] + B[b + 3] * s - B[b + 2] * t - Y0; if (px <= .5 || py <= .5 || px >= 999.5 || py >= 999.5) continue; const h = H.z(X0 + px, Y0 + py); if (!lod && !B[b + 14] && (H.ov < abs(t > 0 ? t - hi : lo - t) - .3 || abs(h - F0(F, px, py)) < .10 && abs(H.zr - h) < .10)) continue; punt(Math.round(px * 100), Math.round(py * 100), lod && H.ov < .5 ? h - .45 : h); } } }
  const W = v?.W, w0 = x.length; if (W && !lod) for (let i = 0; i < W.n; i++) punt(clamp(W.x[i] * 2, 1, M - 1), clamp(W.y[i] * 2, 1, M - 1), W.z[i] * .05);
  const bouw = () => { const c = new CDT(x, y, M); for (let i = 0; i < E.length; i += 4) c.rand(E[i], E[i + 1], E[i + 2], E[i + 3]); const S = lod || !A ? new Uint8Array(c.nt).fill(K.buiten) : c.soorten(); if (!lod && A) dicht({ c, S }); if (erf.length) terrein({ c, S }); const Z = new Float32Array(c.nv); for (let i = 0; i < x.length; i++) if (c.id[i] === i) Z[i] = z[i]; const hk = [[0, 0], [M, 0], [M, M], [0, M]]; for (let i = 0; i < 4; i++) Z[c.n + i] = H.z(X0 + hk[i][0] / 100, Y0 + hk[i][1] / 100); const N = { c, S, Z, Zs: Z, n: x.length, O: null }; if (!lod && A) hoogtes(N, H, X0, Y0); return N; };
  // een gat in de kaart (tunnel eronder) waar volgens het wegennet gewoon een weg ligt: asfalt
  const dicht = N => { const { c, S } = N; for (let q = 0; q < c.nt; q++) if (S[q] === K.gat) { const a = c.v[3 * q], b = c.v[3 * q + 1], d = c.v[3 * q + 2]; if (H.grondweg(X0 + (c.X[a] + c.X[b] + c.X[d]) / 300, Y0 + (c.Y[a] + c.Y[b] + c.Y[d]) / 300)) S[q] = K.asfalt; } };
  // onder een bedrijfsterrein groeit niets
  const terrein = ({ c, S }) => { for (let q = 0; q < c.nt; q++) { if (S[q] === K.terrein || S[q] === K.gat) continue; const a = c.v[3 * q], b = c.v[3 * q + 1], d = c.v[3 * q + 2], mx = (c.X[a] + c.X[b] + c.X[d]) / 3, my = (c.Y[a] + c.Y[b] + c.Y[d]) / 3; if (erf.some(Q => Q.every(([px, py], i) => { const [qx, qy] = Q[(i + 1) % 4]; return ((qx - px) * (my - py) - (qy - py) * (mx - px)) * draai(Q) > 0; })) && !H.grondweg(X0 + mx / 100, Y0 + my / 100)) S[q] = K.terrein; } };
  const klaar = () => { const N = bouw(); if (!lod && A) { verhard(N, H, X0, Y0); water(N, W, w0); } hoogte(N); return N; };
  let N = klaar(); if (!lod) for (let ronde = 0; ronde < 4; ronde++) { const nw = naast(N, H, X0, Y0, ronde); if (!nw.length) break; for (let i = 0; i < nw.length; i += 3) { x.push(nw[i]); y.push(nw[i + 1]); z.push(nw[i + 2]); } N = klaar(); } return N;
}
/** hoogte van een punt van het net, gezien vanuit een soort: stoep hoger dan de rijbaan, zachte grond sluit aan op de hoogste buur, water bepaalt de oever */
function hoogte(N) {
  const { c, S, Z, O, Zs } = N, op = new Float32Array(c.nv); for (let q = 0; q < c.nt; q++) { const o = OP[S[q]]; if (o > .05 && !RIJ[S[q]]) for (let i = 0; i < 3; i++) op[c.v[3 * q + i]] = max(op[c.v[3 * q + i]], o); }
  N.hoog = (p, k) => { if (O && O[p] === O[p]) { if (k === K.water) return O[p]; if (ZACHT[k]) return min(Zs[p], O[p] + .05); } return ZACHT[k] ? Zs[p] + (Zs[p] - Z[p] < .3 ? op[p] : 0) : Z[p] + OP[k]; };
}
/** onder een rijstrook ligt altijd verharding: waar de officiële kaart gras of een slootje heeft, loopt het wegdek gewoon door */
function verhard(N, H, X0, Y0) {
  const { c, S } = N; let V = null; N.oud = S.slice(); for (let q = 0; q < c.nt; q++) {
    const k = S[q]; if (!ZACHT[k] && k !== K.water || k === K.zandweg) continue; const a = c.v[3 * q], b = c.v[3 * q + 1], d = c.v[3 * q + 2], x = (c.X[a] + c.X[b] + c.X[d]) / 300, y = (c.Y[a] + c.Y[b] + c.Y[d]) / 300, r = H.strook(X0 + x, Y0 + y, .15); if (r < 0) continue;
    V ||= new Vloer({ X: c.X, Y: c.Y, v: c.v, t: c.t, S: N.oud, Z: null }); const [mx, my] = H.midden(r, X0 + x, Y0 + y), u = mx - X0, w = my - Y0, m = u > 0 && w > 0 && u < 1000 && w < 1000 ? V.zoek(u, w) : -1, km = m >= 0 ? V.S[m] : 0; S[q] = km && RIJ[km] && km !== K.zandweg ? km : K.asfalt;
  }
}
/** plekken op het asfalt waar het net meer dan een paar centimeter naast de weg ligt; de eerste ronde ook de randen van rijstroken die op zachte grond liggen */
function naast(N, H, X0, Y0, ronde) {
  const B = H.B, uit = [], { c, S, Z } = N, V = new Vloer({ X: c.X, Y: c.Y, v: c.v, t: c.t, S, Z: null }), gehad = new Set();
  const zet = (px, py, z) => { const X = Math.round(px * 100), Y = Math.round(py * 100), k = Math.round(X / 60) * 4096 + Math.round(Y / 60); if (gehad.has(k)) return; gehad.add(k); uit.push(X, Y, z); };
  const toon = new Float32Array(3), hoog = (q, px, py) => { const k = S[q], o = OP[k]; for (let i = 0; i < 3; i++) { const p = c.v[3 * q + i]; toon[i] = N.hoog(p, k) - o; } const a = c.v[3 * q], b = c.v[3 * q + 1], d = c.v[3 * q + 2], x = px * 100, y = py * 100, D = (c.X[b] - c.X[a]) * (c.Y[d] - c.Y[a]) - (c.Y[b] - c.Y[a]) * (c.X[d] - c.X[a]), u = ((x - c.X[a]) * (c.Y[d] - c.Y[a]) - (y - c.Y[a]) * (c.X[d] - c.X[a])) / D, w = ((c.X[b] - c.X[a]) * (y - c.Y[a]) - (c.Y[b] - c.Y[a]) * (x - c.X[a])) / D; return toon[0] * (1 - u - w) + toon[1] * u + toon[2] * w; };
  // naast een veel lagere of hogere weg staan driehoeken bijna rechtop: daar krijgt de rand van elke rijstrook om de meter een eigen punt, zodat de helling er buiten blijft
  let steil = null; for (let q = 0; q < c.nt; q++) { const k = S[q]; if (k === K.water || k === K.gat) continue; const a = c.v[3 * q], b = c.v[3 * q + 1], d = c.v[3 * q + 2], h = max(Z[a], Z[b], Z[d]) - min(Z[a], Z[b], Z[d]); if (h < .35) continue; const x0 = min(c.X[a], c.X[b], c.X[d]) / 400, x1 = max(c.X[a], c.X[b], c.X[d]) / 400, y0 = min(c.Y[a], c.Y[b], c.Y[d]) / 400, y1 = max(c.Y[a], c.Y[b], c.Y[d]) / 400; if (h < (ZACHT[k] ? .22 : .07) * 4 * max(x1 - x0, y1 - y0)) continue; steil ||= new Uint8Array(62500); for (let j = floor(y0); j <= min(249, floor(y1)); j++) for (let i = floor(x0); i <= min(249, floor(x1)); i++) steil[j * 250 + i] = 1; }
  for (let b = 0; b < B.length; b += BS) {
    if (B[b + 13]) continue; const l = B[b + 4], m = max(1, Math.round(l / 7)); for (let i = 0; i <= m; i++) { const u = i / m, s = u * l, lo = B[b + 9] + (B[b + 10] - B[b + 9]) * u, hi = B[b + 11] + (B[b + 12] - B[b + 11]) * u; for (const f of [.02, .5, .98]) { const la = lo + (hi - lo) * f, px = B[b] + B[b + 2] * s + B[b + 3] * la - X0, py = B[b + 1] + B[b + 3] * s - B[b + 2] * la - Y0; if (px < .3 || py < .3 || px > 999.7 || py > 999.7) continue; const q = V.zoek(px, py); if (q < 0 || S[q] === K.gat || S[q] === K.water) continue; const z = H.z(X0 + px, Y0 + py, true); if (abs(hoog(q, px, py) - z) < .05) continue; zet(px, py, z); } }
    if (steil) for (let s = .1 + (ronde & 1) * .5; s < l; s += 1) { const u = s / l, lo = B[b + 9] + (B[b + 10] - B[b + 9]) * u, hi = B[b + 11] + (B[b + 12] - B[b + 11]) * u; const l0 = B[b + 16] + (B[b + 17] - B[b + 16]) * u, l1 = B[b + 18] + (B[b + 19] - B[b + 18]) * u; for (const la of [l0 - .25, l0, l0 * .75 + l1 * .25, (l0 + l1) / 2, l0 * .25 + l1 * .75, l1, l1 + .25]) { const px = B[b] + B[b + 2] * s + B[b + 3] * la - X0, py = B[b + 1] + B[b + 3] * s - B[b + 2] * la - Y0; if (px < .3 || py < .3 || px > 999.7 || py > 999.7 || !steil[floor(py / 4) * 250 + floor(px / 4)]) continue; const q = V.zoek(px, py); if (q < 0 || S[q] === K.gat || S[q] === K.water) continue; let z = H.z(X0 + px, Y0 + py, true); const zb = H._doe(b, X0 + px, Y0 + py); if (zb < z - .5) z = zb; if (abs(hoog(q, px, py) - z) >= .05) zet(px, py, z); } }
    if (ronde || !N.oud) continue; const n = max(1, Math.round(l / 2.5)); for (let i = 0; i <= n; i++) { const u = i / n, s = u * l; for (const la of [B[b + 16] + (B[b + 17] - B[b + 16]) * u - .3, B[b + 18] + (B[b + 19] - B[b + 18]) * u + .3]) { const px = B[b] + B[b + 2] * s + B[b + 3] * la - X0, py = B[b + 1] + B[b + 3] * s - B[b + 2] * la - Y0; if (px < .3 || py < .3 || px > 999.7 || py > 999.7) continue; const q = V.zoek(px, py), k = q < 0 ? 0 : N.oud[q]; if (!k || !ZACHT[k] && k !== K.water || k === K.zandweg) continue; zet(px, py, H.z(X0 + px, Y0 + py, true)); } }
  } return uit;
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
/** steenpatronen lopen met de weg mee */
const RICHTING = vlag('tuin', 'steen', 'klinker', 'beton', 'drempelsteen', 'fietstegel', 'fietsbeton', 'tegel', 'stoepsteen', 'parkeer', 'parkeerklinker', 'inrit', 'eilandsteen', 'grasbeton', 'parkeergras', 'overweg');
/** deze soorten krijgen het uiterlijk van het landschap eromheen (gewassen, weiland) */
export const VELD = vlag('buiten', 'weiland', 'akker');
/** vloeiende normaal per punt van het net */
export function normalen(N) {
  const { c, Z } = N, { v, X, Y, nt, nv } = c, n = N.nor = new Float32Array(3 * nv); for (let q = 0; q < nt; q++) { const a = v[3 * q], b = v[3 * q + 1], d = v[3 * q + 2], x1 = (X[b] - X[a]) / 100, y1 = (Y[b] - Y[a]) / 100, z1 = Z[b] - Z[a], x2 = (X[d] - X[a]) / 100, y2 = (Y[d] - Y[a]) / 100, z2 = Z[d] - Z[a], p = y1 * z2 - z1 * y2, r = z1 * x2 - x1 * z2, s = x1 * y2 - y1 * x2, l = sqrt(p * p + r * r + s * s) || 1, w = min(1, s) / l; for (const i of [a, b, d]) { n[3 * i] += p * w; n[3 * i + 1] += r * w; n[3 * i + 2] += s * w; } }
  for (let i = 0; i < nv; i++) { const l = hypot(n[3 * i], n[3 * i + 1], n[3 * i + 2]) || 1; n[3 * i] /= l; n[3 * i + 1] /= l; n[3 * i + 2] = l === 1 && !n[3 * i + 2] ? 1 : n[3 * i + 2] / l; } return n;
}
/** vlakken: 'vlak' (verharding en berm), 'land' (akkers en alles buiten de officiële kaart) en 'water'; S3 krijgt stoepranden en keermuren */
export function beeld(N, H, X0, Y0, S3, lod = 0) {
  const { c, S } = N, { v, t, X, Y, nt } = c, nor = N.nor || normalen(N), hoog = N.hoog, diep = lod ? 6 : 3.5;
  const maak = (keus, uv) => {
    const ix = new Map(), P = [], C = [], Q = [], I = [], T = []; const zet = (x, y, z, p, k, a, b) => { P.push(x, z, -y); Q.push(nor[3 * p] * 127, nor[3 * p + 2] * 127, -nor[3 * p + 1] * 127, 0); C.push(k); if (uv) T.push(a, b); return C.length - 1; };
    const pt = (p, k, st) => { const s = (p * 64 + k) * 1048576 + (st < 0 ? 0 : H.B[st + 15] + 1); let i = ix.get(s); if (i === undefined) { const x = X[p] / 100, y = Y[p] / 100, [a, b] = st < 0 ? [x, y] : H.langs(st, X0 + x, Y0 + y); ix.set(s, i = zet(x, y, hoog(p, k), p, k, a, b)); } return i; };
    for (let q = 0; q < nt; q++) {
      const k = S[q]; if (!keus(k)) continue; const a = v[3 * q], b = v[3 * q + 1], d = v[3 * q + 2], st = uv && RICHTING[k] ? H.stuk(X0 + (X[a] + X[b] + X[d]) / 300, Y0 + (Y[a] + Y[b] + Y[d]) / 300) : -1; const o = [pt(a, k, st), pt(b, k, st), pt(d, k, st)]; I.push(...o);
      // aan de rand van het vak een schort naar beneden, dan zie je geen kier als de buren een andere versie hebben
      if (k !== K.water) for (let i = 0; i < 3; i++) if (t[3 * q + i] < 0) { const p = o[i], r = o[(i + 1) % 3], m = [p, r].map(w => zet(P[3 * w], -P[3 * w + 2], P[3 * w + 1] - diep, v[3 * q + (w === p ? i : (i + 1) % 3)], k, uv ? T[2 * w] : 0, uv ? T[2 * w + 1] : 0)); I.push(r, p, m[0], r, m[0], m[1]); }
    }
    return C.length ? { pos: new Float32Array(P), nor: new Int8Array(Q), k: new Uint8Array(C), ...(uv ? { uv: new Float32Array(T) } : {}), idx: C.length > 65535 ? new Uint32Array(I) : new Uint16Array(I) } : null;
  };
  const R = { vlak: maak(k => k !== K.water && k !== K.gat && !VELD[k], true), water: maak(k => k === K.water), land: maak(k => VELD[k]) };
  // hoogteverschil tussen twee soorten: stoeprand, kademuur of wand
  if (S3) for (let h = 0; h < 3 * nt; h++) {
    const g = t[h]; if (g < 0) continue; const k = S[floor(h / 3)], m = S[floor(g / 3)]; if (k === m || k === K.water || k === K.gat || m === K.gat) continue; const a = v[h], b = v[h % 3 === 2 ? h - 2 : h + 1], ha = hoog(a, k), hb = hoog(b, k), la = hoog(a, m), lb = hoog(b, m); if (ha - la < .012 && hb - lb < .012) continue;
    // k (links van a -> b) ligt hoger: vlak naar rechts gericht
    const A = [X[a] / 100, 0, -Y[a] / 100], B = [X[b] / 100, 0, -Y[b] / 100], d = max(ha - la, hb - lb), onder = m === K.water ? .6 : .03; S3.rand(A, B, min(la, ha) - onder, min(lb, hb) - onder, ha, hb, d, k, m);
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

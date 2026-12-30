// Waar kun je lopen en fietsen? Een raster van een halve meter over de echte stoepen, pleinen, paden en fietspaden,
// met muren, bomen, palen en geparkeerde auto's als hindernis. Daaruit volgen looppunten, om de vier meter een.
// Alles wordt pas uitgerekend waar iemand komt.
import { K } from './vlak.js';
import { stam } from './bomen.js';
import { WAGENS } from './wagens.js';
import { MODEL, ST } from './straat.js';
const { min, max, floor, ceil, hypot, abs, cos, sin, atan2, PI } = Math, KM = 1000, N = 125, C = .5, TEG = 62.5;
const set = (...l) => { const a = new Uint8Array(256); for (const k of l) a[k] = 1; return a; };
export const LOOP = set(K.tegel, K.stoepsteen, K.stoepasfalt, K.pad, K.plein, K.inrit, K.inritasfalt, K.inritpad, K.eilandsteen, K.trap), FIETS = set(K.fietsrood, K.fietstegel, K.fietsbeton), WEG = set(K.zoab, K.asfalt, K.steen, K.klinker, K.beton, K.drempel, K.drempelsteen, K.busbaan, K.fietsrood, K.fietstegel, K.fietsbeton, K.parkeer, K.parkeerklinker, K.parkeerasfalt, K.inrit, K.inritasfalt, K.overweg), RIJ = set(K.zoab, K.asfalt, K.steen, K.klinker, K.beton, K.drempel, K.drempelsteen, K.busbaan, K.overweg);
const NUT = new Uint8Array(256); for (let i = 0; i < 256; i++) NUT[i] = LOOP[i] | FIETS[i] | WEG[i];
const hs = (a, b) => { let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 7, 0xc2b2ae35); h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); return ((h ^ h >>> 15) >>> 0) / 4294967296; };

export class Stoep {
  /** ch: kaartblokken op nummer cx * 4096 + cy */
  constructor(ch) { this.ch = ch; this.P = new Map(); this.F = new Map(); this.n = 0; }
  /** driehoeken en muren van een blok verdelen over 16 x 16 tegels */
  _blok(c) {
    if (c.stoep) return c.stoep; const V = c.vloer, S = c.stoep = { t: new Array(256), L: Array.from({ length: 256 }, () => []), M: Array.from({ length: 256 }, () => []) }, { X, Y, v, S: s } = V, m = 100 * TEG;
    for (let q = 0; q < s.length; q++) { if (!NUT[s[q]]) continue; const a = v[3 * q], b = v[3 * q + 1], d = v[3 * q + 2], x0 = max(0, floor(min(X[a], X[b], X[d]) / m)), x1 = min(15, floor(max(X[a], X[b], X[d]) / m)), y0 = max(0, floor(min(Y[a], Y[b], Y[d]) / m)), y1 = min(15, floor(max(Y[a], Y[b], Y[d]) / m)); for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) S.L[j * 16 + i].push(q); }
    const W = c.o.muren; if (W) for (let i = 0; i < W.length; i += 7) { const x0 = min(W[i], W[i + 2]) - 1, x1 = max(W[i], W[i + 2]) + 1, y0 = min(-W[i + 1], -W[i + 3]) - 1, y1 = max(-W[i + 1], -W[i + 3]) + 1; for (let b = max(0, floor(y0 / TEG)); b <= min(15, floor(y1 / TEG)); b++) for (let a = max(0, floor(x0 / TEG)); a <= min(15, floor(x1 / TEG)); a++) S.M[b * 16 + a].push(i); } return S;
  }
  _tegel(c, i, j) {
    const S = this._blok(c), n = j * 16 + i; if (S.t[n]) return S.t[n]; const T = S.t[n] = new Uint8Array(N * N), { X, Y, v, S: s } = c.vloer, x0 = i * TEG * 100, y0 = j * TEG * 100; this.n++;
    for (const q of S.L[n]) { const a = v[3 * q], b = v[3 * q + 1], d = v[3 * q + 2], ax = (X[a] - x0) / 50, ay = (Y[a] - y0) / 50, bx = (X[b] - x0) / 50, by = (Y[b] - y0) / 50, dx = (X[d] - x0) / 50, dy = (Y[d] - y0) / 50, o = (bx - ax) * (dy - ay) - (by - ay) * (dx - ax), g = o < 0 ? -1 : 1, u0 = max(0, ceil(min(ax, bx, dx) - .5)), u1 = min(N - 1, floor(max(ax, bx, dx) - .5)), w0 = max(0, ceil(min(ay, by, dy) - .5)), w1 = min(N - 1, floor(max(ay, by, dy) - .5)); for (let w = w0; w <= w1; w++) for (let u = u0; u <= u1; u++) { const px = u + .5, py = w + .5; if (g * ((bx - ax) * (py - ay) - (by - ay) * (px - ax)) >= 0 && g * ((dx - bx) * (py - by) - (dy - by) * (px - bx)) >= 0 && g * ((ax - dx) * (py - dy) - (ay - dy) * (px - dx)) >= 0) T[w * N + u] = s[q]; } }
    const X0 = i * TEG, Y0 = j * TEG, dicht = (x, y, r) => { const a = (x - X0) / C, b = (y - Y0) / C, q = r / C; for (let w = max(0, floor(b - q)); w <= min(N - 1, floor(b + q)); w++) for (let u = max(0, floor(a - q)); u <= min(N - 1, floor(a + q)); u++) if (hypot(u + .5 - a, w + .5 - b) <= q + .2) T[w * N + u] = 0; };
    const W = c.o.muren; for (const k of S.M[n]) { const l = hypot(W[k + 2] - W[k], W[k + 3] - W[k + 1]), m = max(1, ceil(l / .3)); for (let q = 0; q <= m; q++) dicht(W[k] + (W[k + 2] - W[k]) * q / m, -(W[k + 1] + (W[k + 3] - W[k + 1]) * q / m), .3); }
    const B = c.o.trees, E = c.o.treeCells; if (B && E) for (let a = max(0, floor((X0 - 1) / 125)); a <= min(7, floor((X0 + TEG + 1) / 125)); a++) for (let b = max(0, floor((Y0 - 1) / 125)); b <= min(7, floor((Y0 + TEG + 1) / 125)); b++) for (let k = E[b * 8 + a]; k < E[b * 8 + a + 1]; k++) { const d = stam(B[k * 6 + 3], B[k * 6 + 4]), x = B[k * 6], y = -B[k * 6 + 2]; if (x > X0 - 1 && y > Y0 - 1 && x < X0 + TEG + 1 && y < Y0 + TEG + 1) dicht(x, y, max(.3, d * .6 + .22)); }
    const Q = c.o.palen; if (Q) for (let k = 0; k < Q.length; k += 7) { const x = Q[k], y = -Q[k + 2]; if (x > X0 - 1 && y > Y0 - 1 && x < X0 + TEG + 1 && y < Y0 + TEG + 1) dicht(x, y, .32); }
    const U = c.o.straat; if (U) for (let k = 0; k < U.length; k += ST) { const x = U[k + 1], y = -U[k + 3], q = MODEL[U[k]]; if (!q.F || x < X0 - 3 || y < Y0 - 3 || x > X0 + TEG + 3 || y > Y0 + TEG + 3) continue; const cs = cos(U[k + 4]), sn = sin(U[k + 4]), a = q.hl + .12, b = q.hw + .12, na = ceil(a / .2), nb = ceil(b / .2); for (let i = -na; i <= na; i++) for (let j = -nb; j <= nb; j++) { const u = a * i / na, v = b * j / nb; dicht(x + cs * u - sn * v, y + sn * u + cs * v, .16); } }
    for (const p of c.o.park || []) { const x = p.x, y = -p.z; if (x < X0 - 9 || y < Y0 - 9 || x > X0 + TEG + 9 || y > Y0 + TEG + 9) continue; const w = WAGENS[p.m], f = w ? w.f : 2.4, b = w ? w.b : 2.4, h = (w ? w.w / 2 : 1) + .25, cs = cos(p.a), sn = sin(p.a); for (let u = -b; u <= f; u += .4) for (let z = -h; z <= h; z += .4) dicht(x + cs * u - sn * z, y + sn * u + cs * z, .2); }
    return T;
  }
  /** soort grond op dit punt (0 = kan hier niet lopen of nog niet geladen) */
  op(x, y) { const cx = floor(x / KM), cy = floor(y / KM), c = this.ch.get(cx * 4096 + cy); if (!c || c.lod || !c.vloer || !c.o) return 0; const lx = x - cx * KM, ly = y - cy * KM, i = min(15, floor(lx / TEG)), j = min(15, floor(ly / TEG)), T = c.stoep?.t[j * 16 + i] || this._tegel(c, i, j); return T[min(N - 1, floor((ly - j * TEG) / C)) * N + min(N - 1, floor((lx - i * TEG) / C))]; }
  /** kun je recht van a naar b? s = toegestane soorten; r = halve breedte */
  recht(x0, y0, x1, y1, s, r = .25) { const l = hypot(x1 - x0, y1 - y0), n = max(1, ceil(l / .45)), nx = -(y1 - y0) / (l || 1) * r, ny = (x1 - x0) / (l || 1) * r; for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n; if (!s[this.op(x + nx, y + ny)] || !s[this.op(x - nx, y - ny)]) return false; } return true; }
  /** looppunt in vak (i, j) van g meter: de plek met de meeste ruimte om zich heen; null als hier geen stoep is */
  punt(i, j, fiets = false) {
    const M = fiets ? this.F : this.P, g = fiets ? 5 : 4, k = i * 1048576 + j, o = M.get(k); if (o !== undefined) return o; const s = fiets ? FIETS : LOOP; let best = null, bs = .24, n = 0; const x0 = i * g, y0 = j * g, cx = floor((x0 + g / 2) / KM), cy = floor((y0 + g / 2) / KM), c = this.ch.get(cx * 4096 + cy); if (!c || c.lod || !c.vloer) return null;
    for (let b = C / 2; b < g; b += C) for (let a = C / 2; a < g; a += C) { const x = x0 + a, y = y0 + b; if (!s[this.op(x, y)]) continue; n++; let r = 1.9; for (let q = 0; q < 12; q++) { const h = q * PI / 6, cs = cos(h), sn = sin(h); for (let d = .5; d < r; d += .5) if (!s[this.op(x + cs * d, y + sn * d)]) { r = d - .25; break; } } const w = r + hs(floor(x * 2), floor(y * 2)) * (r > 1.2 ? .5 : .12) - hypot(a - g / 2, b - g / 2) * .05; if (w > bs) { bs = w; best = { x, y, r, i, j, f: fiets, b: null, k: this.op(x, y) }; } }
    M.set(k, best); return best;
  }
  /** punten waar je vanaf hier rechtstreeks heen kunt */
  buren(p) {
    if (p.b) return p.b; const L = [], s = p.f ? FIETS : LOOP, R = p.f ? 11 : 8.6; for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { if (!a && !b) continue; const q = this.punt(p.i + a, p.j + b, p.f); if (!q) continue; const d = hypot(q.x - p.x, q.y - p.y); if (d < 1.2 || d > R || !this.recht(p.x, p.y, q.x, q.y, s, min(.25, p.r - .05, q.r - .05))) continue; L.push({ p: q, d, h: atan2(q.y - p.y, q.x - p.x) }); }
    // een punt dat vlak achter een ander ligt, hoeft niet nog eens
    L.sort((a, b) => a.d - b.d); const uit = []; for (const e of L) if (!uit.some(o => abs(wrap(o.h - e.h)) < .30 && o.d < e.d)) uit.push(e); return p.b = uit;
  }
  /** vanaf hier oversteken in richting h: eerst rijbaan, daarna weer stoep. Geeft { p, d, x0, y0 (stoeprand), x1, y1 (overkant) } of null */
  over(p, h, mx = 15) {
    const s = p.f ? FIETS : LOOP; let best = null; for (const dh of [0, .22, -.22, .45, -.45, .7, -.7]) { const cs = cos(h + dh), sn = sin(h + dh); let d = .5, a = 0; while (d < 5 && s[this.op(p.x + cs * d, p.y + sn * d)]) d += .4; if (d >= 5) continue; a = d; let weg = 0; while (d < a + mx) { const k = this.op(p.x + cs * d, p.y + sn * d); if (!k || !(WEG[k] || s[k])) { weg = -1; break; } if (s[k] && !RIJ[k] && weg > 1.5) break; if (RIJ[k]) weg += .4; d += .4; } if (weg <= 1.5 || d >= a + mx) continue; const x = p.x + cs * (d + .5), y = p.y + sn * (d + .5), g = p.f ? 5 : 4; let q = null, qd = 5; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const t = this.punt(floor(x / g) + i, floor(y / g) + j, p.f); if (!t) continue; const e = hypot(t.x - x, t.y - y); if (e < qd && this.recht(x, y, t.x, t.y, s, .1)) { qd = e; q = t; } } if (!q) continue; const w = d - a + abs(dh) * 6; if (!best || w < best.w) best = { p: q, w, d: hypot(q.x - p.x, q.y - p.y), h: h + dh, x0: p.x + cs * (a - .45), y0: p.y + sn * (a - .45), x1: p.x + cs * (d + .3), y1: p.y + sn * (d + .3) }; } return best;
  }
  /** kaartblok weg of vernieuwd: punten in de buurt vergeten */
  fris(c) { c.stoep = null; const x0 = c.cx * KM - 12, y0 = c.cy * KM - 12, x1 = x0 + KM + 24, y1 = y0 + KM + 24; for (const M of [this.P, this.F]) for (const [k, p] of M) { const g = M === this.F ? 5 : 4, i = floor(k / 1048576), j = k - i * 1048576, x = i * g, y = j * g; if (x > x0 && y > y0 && x < x1 && y < y1) M.delete(k); else if (p) p.b = null; } }
}
const wrap = a => a - 2 * PI * Math.round(a / (2 * PI));

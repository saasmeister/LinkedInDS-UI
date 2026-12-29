// Eén vierkante kilometer ondergrond in de wereldbouwer: het net uit vlak.js, de hoogte op elke plek en de kleuren.
import { parkeren } from './parkeer.js';
import { K, HARD, ZACHT, VELD, veld, inVeld, Hoogte, net, beeld, normalen, Vloer, vloer } from './vlak.js';
const { floor, min, max, abs, round, ceil } = Math, KM = 1000;

/** asfalt en alles wat er net zo uitziet: daar komt een laag met wielsporen en naden overheen */
export const ASFALT = new Uint8Array(64); for (const k of ['zoab', 'asfalt', 'busbaan', 'parkeerasfalt', 'inritasfalt', 'drempel', 'vliegveld']) ASFALT[K[k]] = 1;

export class Grond {
  /** v = inhoud van het vak (lees) of null waar geen officiële kaart is; erven = terreinen in en rond dit vak */
  constructor(G, v, X0, Y0, lod, erven, panden) {
    Object.assign(this, { G, v, X0, Y0, lod }); const F = this.F = veld(G, X0, Y0, v?.H); this.H = new Hoogte(G, X0, Y0, X0 + KM, Y0 + KM, (x, y) => inVeld(F.h, x - X0, y - Y0), erven);
    this.N = net(v, this.H, F, X0, Y0, lod); if (v && !lod) { this.auto = parkeren(this.N, (x, y) => !this.H.raak(X0 + x, Y0 + y, -90, 400, -.6, true) && !(erven || []).some(B => { const dx = X0 + x - B.x, dy = Y0 + y - B.y, u = dx * B.tx + dy * B.ty, v = dx * B.rx + dy * B.ry; return u > B.site[0] - 3 && u < B.site[1] + 3 && v > B.site[2] - 3 && v < B.site[3] + 3; })); this._erven(panden || []); } normalen(this.N); this.V = new Vloer(vloer(this.N)); this.q = {};
  }
  /** de kaart kent maar één soort erf. Rond huizen maken we er tuin van, rond grote panden bestrating. panden: [[x, y, m2, soort], ...], soort 0 huis, 1 bedrijf, 2 flat of school */
  _erven(panden) {
    const { c, S } = this.N, nt = c.nt, g = new Int32Array(nt).fill(-1), W = []; for (let q0 = 0; q0 < nt; q0++) { if (S[q0] !== K.erf || g[q0] >= 0) continue; const r = W.length, rij = [q0]; W.push([0, 0, 0]); g[q0] = r; while (rij.length) { const q = rij.pop(); for (let i = 0; i < 3; i++) { const j = c.t[3 * q + i]; if (j < 0) continue; const u = floor(j / 3); if (S[u] === K.erf && g[u] < 0) { g[u] = r; rij.push(u); } } } }
    if (!W.length) return; const V = new Vloer({ X: c.X, Y: c.Y, v: c.v, t: c.t, S, Z: null }); for (const [x, y, m, soort] of panden) { const a = x - this.X0, b = y - this.Y0; if (a <= 0 || b <= 0 || a >= KM || b >= KM) continue; const q = V.zoek(a, b); if (q >= 0 && g[q] >= 0) W[g[q]][soort] += m; }
    const soort = W.map(([h, p, f], r) => f + h + p === 0 || f > h + p ? K.gras : p > h * 1.2 ? (n => n < .55 ? K.parkeerklinker : n < .82 ? K.parkeerasfalt : K.beton)(((r * 7919 + this.X0 * .013 + this.Y0 * .007) % 97 + 97) % 97 / 97) : K.tuin); for (let q = 0; q < nt; q++) if (g[q] >= 0) S[q] = soort[g[q]];
  }
  beeld(rand) { return beeld(this.N, this.H, this.X0, this.Y0, rand ? { rand } : null, this.lod); }
  /** hoogte van de grond op een plek (meters binnen het vak); soort staat daarna in k */
  z(x, y) { const V = this.V, h = V.hoogte(min(999.99, max(.01, x)), min(999.99, max(.01, y))); this.k = h === h ? V.k : K.buiten; return h === h ? h : inVeld(this.F.h, x, y); }
  /** hoogte, soort en richting van het vlak */
  punt(x, y, o = {}) {
    x = min(999.99, max(.01, x)); y = min(999.99, max(.01, y)); const V = this.V, q = V.zoek(x, y); o.k = K.gat; o.nx = o.ny = 0; o.nz = 1; o.z = NaN; if (q < 0) return o; o.k = V.S[q]; if (o.k === K.gat || o.k === K.water) return o; const { X, Y, v, Z } = V, i = 3 * q, a = v[i], b = v[i + 1], c = v[i + 2], px = x * 100, py = y * 100, D = (X[b] - X[a]) * (Y[c] - Y[a]) - (Y[b] - Y[a]) * (X[c] - X[a]), u = ((px - X[a]) * (Y[c] - Y[a]) - (py - Y[a]) * (X[c] - X[a])) / D, w = ((X[b] - X[a]) * (py - Y[a]) - (Y[b] - Y[a]) * (px - X[a])) / D, n = this.N.nor, m = 1 - u - w;
    o.z = Z[i] * m + Z[i + 1] * u + Z[i + 2] * w; o.nx = n[3 * a] * m + n[3 * b] * u + n[3 * c] * w; o.ny = n[3 * a + 1] * m + n[3 * b + 1] * u + n[3 * c + 1] * w; o.nz = n[3 * a + 2] * m + n[3 * b + 2] * u + n[3 * c + 2] * w; return o;
  }
  /** kaartje van n x n vakjes met de soort ondergrond (rij 0 = noord), voor planten en het wissen van grof water */
  kaart(n) {
    const { X, Y, v, S } = this.V, R = new Uint8Array(n * n).fill(K.buiten), f = n / (KM * 100); for (let q = 0; q < S.length; q++) {
      const k = S[q]; if (k === K.buiten) continue; const a = v[3 * q], b = v[3 * q + 1], c = v[3 * q + 2], ax = X[a] * f, ay = n - Y[a] * f, bx = X[b] * f, by = n - Y[b] * f, cx = X[c] * f, cy = n - Y[c] * f, j1 = min(n - 1, ceil(max(ay, by, cy) - .5) - 1);
      for (let j = max(0, ceil(min(ay, by, cy) - .5)); j <= j1; j++) { const y = j + .5; let l = 1e9, r = -1e9; const kant = (x0, y0, x1, y1) => { if (y0 === y1 || y < min(y0, y1) || y > max(y0, y1)) return; const x = x0 + (x1 - x0) * (y - y0) / (y1 - y0); if (x < l) l = x; if (x > r) r = x; }; kant(ax, ay, bx, by); kant(bx, by, cx, cy); kant(cx, cy, ax, ay); for (let i = max(0, ceil(l - .5)), e = min(n - 1, ceil(r - .5) - 1); i <= e; i++) R[j * n + i] = k; }
    } return R;
  }
}
export { K, HARD, ZACHT, VELD };

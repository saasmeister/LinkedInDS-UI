// Driehoeken tussen punten, waarbij opgegeven lijnen altijd randen van driehoeken zijn (Delaunay met vaste lijnen).
// Punten zijn hele getallen (centimeters) binnen het vierkant 0..M: dan is 'links of rechts van een lijn' altijd precies goed.
const nx = h => h % 3 === 2 ? h - 2 : h + 1, pv = h => h % 3 === 0 ? h + 2 : h - 1;

export class CDT {
  /** x, y: Int32Array of Float64Array met hele getallen; M: zijde van het vierkant */
  constructor(x, y, M) {
    const n = x.length; this.n = n; this.X = new Float64Array(n + 4); this.Y = new Float64Array(n + 4); this.X.set(x); this.Y.set(y); this.M = M;
    const c = [[0, 0], [M, 0], [M, M], [0, M]]; for (let i = 0; i < 4; i++) { this.X[n + i] = c[i][0]; this.Y[n + i] = c[i][1]; }
    const m = 2 * (n + 4) + 8; this.v = new Int32Array(3 * m); this.t = new Int32Array(3 * m).fill(-1); this.nt = 0; this.id = new Int32Array(n + 4); this.st = [];
    this._tri(n, n + 1, n + 2); this._tri(n, n + 2, n + 3); this.t[2] = 3; this.t[3] = 2; for (let i = 0; i < 4; i++) this.id[n + i] = n + i;
    // punten in slingerende volgorde, dan is het volgende punt altijd dichtbij
    const g = Math.max(1, Math.round(Math.sqrt(n / 3))), k = g / (M + 1), key = new Float64Array(n); for (let i = 0; i < n; i++) { const a = Math.floor(x[i] * k), b = Math.floor(y[i] * k); key[i] = (b * g + (b & 1 ? g - 1 - a : a)) * 4194304 + i; } key.sort();
    this.at = 0; for (let i = 0; i < n; i++) this._punt(key[i] % 4194304);
    this.nv = n + 4; this.e = new Int32Array(this.nv).fill(-1); for (let h = 0; h < 3 * this.nt; h++) this.e[this.v[h]] = h;
    this.k = new Uint8Array(3 * m); this.mis = 0;   // k: soort links van een vaste rand (0 = geen vaste rand)
  }
  _tri(a, b, c) { const h = 3 * this.nt++; this.v[h] = a; this.v[h + 1] = b; this.v[h + 2] = c; return h; }
  /** > 0: c ligt links van a -> b */
  o(a, b, c) { const X = this.X, Y = this.Y; return (X[b] - X[a]) * (Y[c] - Y[a]) - (Y[b] - Y[a]) * (X[c] - X[a]); }
  _in(a, b, c, d) {
    const X = this.X, Y = this.Y, ax = X[a] - X[d], ay = Y[a] - Y[d], bx = X[b] - X[d], by = Y[b] - Y[d], cx = X[c] - X[d], cy = Y[c] - Y[d], A = ax * ax + ay * ay, B = bx * bx + by * by, C = cx * cx + cy * cy, p = A * (bx * cy - by * cx), q = B * (cx * ay - cy * ax), r = C * (ax * by - ay * bx);
    return p + q + r > 1e-11 * (Math.abs(p) + Math.abs(q) + Math.abs(r));
  }
  _lnk(a, b) { this.t[a] = b; if (b >= 0) this.t[b] = a; }
  _punt(p) {
    const { v, t } = this; let q = this.at, op = -1;
    for (let stap = 0; stap < 100000; stap++) {
      const h = 3 * q, a = v[h], b = v[h + 1], c = v[h + 2], A = this.o(a, b, p), B = this.o(b, c, p), C = this.o(c, a, p); let w = -1; if (A < 0) w = h; if (B < 0 && (w < 0 || B < A)) w = h + 1; if (C < 0 && (w < 0 || C < Math.min(A, B))) w = h + 2;
      if (w >= 0) { const g = t[w]; if (g < 0) { op = w; break; } q = (g / 3) | 0; continue; }
      const z = (A === 0) + (B === 0) + (C === 0); if (z > 1) { this.id[p] = A === 0 && C === 0 ? a : A === 0 ? b : c; this.at = q; return; } op = A === 0 ? h : B === 0 ? h + 1 : C === 0 ? h + 2 : -1; break;
    }
    this.id[p] = p; this.at = q; const S = this.st;
    if (op < 0) {   // midden in een driehoek
      const h = 3 * q, a = v[h], b = v[h + 1], c = v[h + 2], tb = t[h + 1], tc = t[h + 2]; v[h + 2] = p; const g = this._tri(b, c, p), f = this._tri(c, a, p); this._lnk(g, tb); this._lnk(f, tc); this._lnk(h + 1, g + 2); this._lnk(g + 1, f + 2); this._lnk(f + 1, h + 2); S.push(h, g, f);
    } else {        // op een rand
      const h = op, a = v[h], b = v[nx(h)], c = v[pv(h)], g = t[h], h1 = nx(h), h2 = pv(h), bc = t[h1]; v[h1] = p; const f = this._tri(p, b, c); this._lnk(f + 1, bc); this._lnk(f + 2, h1); S.push(f + 1, h2);
      if (g >= 0) { const g1 = nx(g), g2 = pv(g), d = v[g2], ad = t[g1]; v[g1] = p; const k = this._tri(p, a, d); this._lnk(k + 1, ad); this._lnk(k + 2, g1); this._lnk(h, k); this._lnk(f, g); S.push(k + 1, g2); } else { t[h] = -1; t[f] = -1; }
    }
    while (S.length) {
      const h = S.pop(), g = t[h]; if (g < 0) continue; const h1 = nx(h), h2 = pv(h), g1 = nx(g), g2 = pv(g), a = v[h], b = v[h1], c = v[h2], d = v[g2]; if (!this._in(a, b, c, d)) continue;
      // a-b vervangen door c-d
      const bc = t[h1], ad = t[g1]; v[h1] = d; v[g1] = c; this._lnk(h, ad); this._lnk(g, bc); this._lnk(h1, g1); S.push(...(c === p ? [h, g2] : [h2, g]));
    }
  }
  /** vaste rand van a naar b, met soort l links en r rechts */
  rand(a, b, l, r) {
    a = this.id[a]; b = this.id[b]; for (let i = 0; i < 400 && a !== b; i++) { const w = this._stuk(a, b, l, r); if (w < 0) { this.mis++; return false; } a = w; } return true;
  }
  _stuk(a, b, l, r) {
    const { v, t, e, k, X, Y } = this; let h = e[a], s = h, keer = false, g = -1;
    for (;;) {   // rond punt a zoeken
      const p = v[nx(h)], q = v[pv(h)]; if (p === b) { k[h] = l; if (t[h] >= 0) k[t[h]] = r; return b; } if (q === b) { const j = pv(h); k[j] = r; if (t[j] >= 0) k[t[j]] = l; return b; }
      const P = this.o(a, b, p), Q = this.o(a, b, q), dp = (X[p] - X[a]) * (X[b] - X[a]) + (Y[p] - Y[a]) * (Y[b] - Y[a]); if (P === 0 && dp > 0) { this._stuk(a, p, l, r); return p; }
      if (P < 0 && Q > 0) { g = nx(h); break; } if (Q === 0) { const dq = (X[q] - X[a]) * (X[b] - X[a]) + (Y[q] - Y[a]) * (Y[b] - Y[a]); if (dq > 0) { this._stuk(a, q, l, r); return q; } }
      if (!keer) { const j = t[pv(h)]; if (j < 0) { keer = true; h = s; } else { h = j; if (h === s) return -1; continue; } } { const j = t[h]; if (j < 0) return -1; h = nx(j); if (h === s) return -1; }
    }
    // alle driehoeken die de lijn snijdt; L en R zijn de punten links en rechts
    const T = [(g / 3) | 0], L = [v[nx(g)]], R = [v[g]]; let w = -1;
    for (let i = 0; i < 20000; i++) { if (k[g]) return -1; const j = t[g]; if (j < 0) return -1; T.push((j / 3) | 0); w = v[pv(j)]; if (w === b) break; const s = this.o(a, b, w); if (s === 0) break; if (s > 0) { L.push(w); g = nx(j); } else { R.push(w); g = pv(j); } }
    const map = new Map(), soort = new Map(), N = this.nv, inn = new Set(T);
    for (const q of T) for (let i = 0; i < 3; i++) { const h = 3 * q + i, j = t[h]; if (j >= 0 && inn.has((j / 3) | 0)) continue; const p = v[h], u = v[nx(h)]; map.set(u * N + p, j); if (k[h]) soort.set(p * N + u, k[h]); }
    let vrij = 0; const maak = (p, q, u) => { const h = 3 * T[vrij++]; v[h] = p; v[h + 1] = q; v[h + 2] = u; for (let i = 0; i < 3; i++) { const x = v[h + i], y = v[h + (i + 1) % 3], m = map.get(y * N + x); e[x] = h + i; k[h + i] = soort.get(x * N + y) || 0; if (m === undefined) map.set(x * N + y, h + i); else { t[h + i] = m; if (m >= 0) t[m] = h + i; } } };
    const vul = (C, i, j, p, q) => {   // C[i..j) ligt links van p -> q
      if (i >= j) return; let c = i; for (let m = i + 1; m < j; m++) if (this._in(p, q, C[c], C[m])) c = m; vul(C, i, c, p, C[c]); vul(C, c + 1, j, C[c], q); maak(p, q, C[c]);
    };
    vul(L, 0, L.length, a, w); R.reverse(); vul(R, 0, R.length, w, a); const h1 = map.get(a * N + w); k[h1] = l; if (t[h1] >= 0) k[t[h1]] = r; return w;
  }
  /** soort van elke driehoek: vanaf de vaste randen naar binnen vullen */
  soorten() {
    const { v, t, k, nt } = this, S = new Uint8Array(nt); let rij = []; for (let q = 0; q < nt; q++) { const h = 3 * q; S[q] = k[h] || k[h + 1] || k[h + 2]; if (S[q]) rij.push(q); }
    while (rij.length) { const nw = []; for (const q of rij) for (let i = 0; i < 3; i++) { const h = 3 * q + i, j = t[h]; if (k[h] || j < 0) continue; const u = (j / 3) | 0; if (!S[u]) { S[u] = S[q]; nw.push(u); } } rij = nw; } return S;
  }
}

// snelste route voor een vrachtwagen (A*, op reistijd). Zoekt over weg plus rijrichting, zodat een combinatie liever even omrijdt dan op een
// smalle weg te keren. Alles staat in vaste rijen getallen: dat laat geen geheugen achter en kan in stukjes, zodat het beeld niet hapert.
const BAN = 262144, INF = 1e12, { min, abs, sqrt } = Math;

export class Zoek {
  /** van A {e,s,d} naar B {e,s,d}; d = 0: beide richtingen goed. marge: zoveel seconden mag het langer duren om aan de goede kant uit te komen.
      nr: werkruimte (0 voor direct, 1 voor een zoektocht in stukjes) */
  constructor(G, A, B, marge = -1, nr = 0) {
    this.G = G; const N = 2 * G.E, w = this.w = (G._zk ||= [])[nr] ||= { g: new Float64Array(N), h: new Float64Array(N), p: new Int32Array(N), s: new Uint32Array(N), run: 0, hf: new Float64Array(1 << 15), hn: new Int32Array(1 << 15) };
    if (!G._du) { const D = G._du = new Float32Array(2 * G.E), R = G._ri = new Float32Array(4 * G.E); for (let e = 0; e < G.E; e++) { D[2 * e] = this._deel(e, G.len[e], -1); D[2 * e + 1] = this._deel(e, G.len[e], 1); R[4 * e] = 9; R[4 * e + 2] = 9; } }   // wegen waar vrachtverkeer niet mag alleen als het echt niet anders kan
    const b = G.pos(B.e, B.s, 0, {}); Object.assign(this, { A, B, gx: b.x, gy: b.y, run: ++w.run, n: 0, marge, T: INF, last: -1, dE: 1, T0: INF, last0: -1, dE0: 1, klaar: false, ends: [], ex: 0 });
    const direct = (A.d >= 0 && B.s > A.s + 5 ? 1 : 0) || (A.d <= 0 && !G.ow[A.e] && B.s < A.s - 5 ? -1 : 0); if (A.e === B.e && direct) { const t = abs(B.s - A.s) / G.speed(A.e), goed = direct * B.d >= 0; if (goed) { this.T = t; this.last = -2; this.dE = direct; this.klaar = true; return; } if (marge >= 0) { this.T0 = t; this.last0 = -2; this.dE0 = direct; } }
    // [knoop, meters over de laatste weg, richting, einde, goede kant]
    if (B.d >= 0 || marge >= 0) this.ends.push([G.node(B.e, 0), B.s, 1, 0, B.d >= 0]); if (!G.ow[B.e] && (B.d <= 0 || marge >= 0)) this.ends.push([G.node(B.e, 1), G.len[B.e] - B.s, -1, 1, B.d <= 0]);
    // toestand k = 2 * weg + 1 als je van a naar b rijdt; g[k] = tijd tot het einde van die weg
    if (A.d >= 0) this._bij(A.e * 2 + 1, this._deel(A.e, G.len[A.e] - A.s, 1), -1); if (A.d <= 0 && !G.ow[A.e]) this._bij(A.e * 2, this._deel(A.e, A.s, -1), -1);
  }
  /** reistijd over m meter weg in richting d; waar een bord vrachtwagens weert telt elke meter vier keer */
  _deel(e, m, d) { const G = this.G; return m / G.speed(e) * (G.hgv[e] || G.vb?.[2 * e + (d > 0 ? 1 : 0)] ? 4 : 1); }
  _bij(k, g, p) {
    const w = this.w; if (w.s[k] !== this.run) { const G = this.G, e = k >> 1, i = k & 1 ? G.first[e + 1] - 1 : G.first[e], dx = G.X[i] - this.gx, dy = G.Y[i] - this.gy; w.s[k] = this.run; w.g[k] = INF; w.h[k] = sqrt(dx * dx + dy * dy) / 24.5; }
    if (g >= w.g[k]) return; w.g[k] = g; w.p[k] = p; const f = g + w.h[k]; let i = this.n++; if (i >= w.hf.length) { const F = new Float64Array(2 * i), H = new Int32Array(2 * i); F.set(w.hf); H.set(w.hn); w.hf = F; w.hn = H; } const F = w.hf, H = w.hn;
    while (i) { const p = i - 1 >> 1; if (F[p] <= f) break; F[i] = F[p]; H[i] = H[p]; i = p; } F[i] = f; H[i] = k;
  }
  /** richting van een uiteinde de weg in, één keer berekend; dat kost zoveel tijd als acht kruisingen */
  _ri(e, end) { const R = this.G._ri, i = 4 * e + 2 * end; if (R[i] === 9) { const q = this.G.outDir(e, end); R[i] = q[0]; R[i + 1] = q[1]; this.ex += 8; } return i; }
  _bocht(e0, i0, e1, i1) { const R = this.G._ri, a = this._ri(e0, i0), b = this._ri(e1, i1), t = R[a] * R[b] + R[a + 1] * R[b + 1]; return t > .5 ? t > .85 ? 420 : 60 : t > -.5 ? 6 : 0; }
  /** hooguit n kruisingen verder zoeken; geeft true als de zoektocht klaar is */
  stap(n = Infinity) {
    const { G, w, B, ends } = this; if (this.klaar) return true; if (w.run !== this.run) { this.last = this.last0 = -1; return this.klaar = true; } const D = G._du, { adj, adj0, ow, bn, ban, cls } = G;
    for (; n > 0; n -= 1 + this.ex) {
      this.ex = 0;
      if (!this.n) return this.klaar = true; const F = w.hf, H = w.hn, f = F[0], k = H[0]; if (f >= min(this.T, this.T0 + this.marge)) return this.klaar = true;
      { const m = --this.n, lf = F[m], lk = H[m]; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= m) break; if (c + 1 < m && F[c + 1] < F[c]) c++; if (lf <= F[c]) break; F[i] = F[c]; H[i] = H[c]; i = c; } F[i] = lf; H[i] = lk; }
      const g = w.g[k]; if (f > g + w.h[k] + 1e-6) continue; const e = k >> 1, i = k & 1, q = G.ab[2 * e + i], a0 = adj0[q], a1 = adj0[q + 1], dood = a1 - a0 === 1, twee = a1 - a0 === 2, v = bn[q];
      for (const [m, r, d, j, goed] of ends) { if (m !== q || e === B.e && j === i && !dood || v && ban.has(k * BAN + 2 * B.e + (j ? 0 : 1))) continue; const t = g + this._deel(B.e, r, d) + this._bocht(e, i, B.e, j); if (goed) { if (t < this.T) { this.T = t; this.last = k; this.dE = d; } } else if (t < this.T0) { this.T0 = t; this.last0 = k; this.dE0 = d; } }
      for (let c = a0; c < a1; c++) { const z = adj[c], u = z >> 1, j = z & 1; if (j && ow[u] || u === e && j === i && !dood || v && ban.has(k * BAN + 2 * u + (j ? 0 : 1))) continue; this._bij(u * 2 + (j ? 0 : 1), g + D[2 * u + (j ? 0 : 1)] + (twee ? 0 : (cls[u] > 1 ? 1.5 : .3) + this._bocht(e, i, u, j)), k); }
    }
    return false;
  }
  /** de gevonden route als lijst {e,d,s0,s1}, of null */
  uit() {
    const { G, A, B, w } = this, om = this.T0 + this.marge < this.T, last = om ? this.last0 : this.last, dE = om ? this.dE0 : this.dE; if (last === -1 || last >= 0 && w.run !== this.run) return null; let r;
    if (last === -2) r = [{ e: A.e, d: dE, s0: A.s, s1: B.s }]; else { r = [{ e: B.e, d: dE, s0: dE > 0 ? 0 : G.len[B.e], s1: B.s }]; for (let k = last; k >= 0; k = w.p[k]) { const e = k >> 1, d = k & 1 ? 1 : -1, eerst = w.p[k] < 0; r.push({ e, d, s0: eerst ? A.s : d > 0 ? 0 : G.len[e], s1: d > 0 ? G.len[e] : 0 }); } r.reverse(); }
    r.time = om ? this.T0 : this.T; return r;
  }
}

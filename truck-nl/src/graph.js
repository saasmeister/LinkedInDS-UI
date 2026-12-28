// Het Nederlandse wegennet. Wordt zowel door het spel als door de wereldbouwer (worker) gebruikt,
// zodat het asfalt dat je ziet precies het asfalt is waarop gereden wordt.
// Coördinaten: RD (EPSG:28992) in meters. x = oost, y = noord, z = hoogte.
export const LIFT = .32;                       // wegen liggen iets boven het maaiveld
export const LANE_W = [3.5, 3.35, 3.1, 3.1];
const SH = [3.2, 1.2, .6, .6];

export async function gunzip(buf) {
  const u = new Uint8Array(buf);
  if (u[0] !== 0x1f || u[1] !== 0x8b) return u;  // server heeft al uitgepakt
  return new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}
export async function loadGraph(base) {
  const get = async (f, t = 'arrayBuffer') => { const r = await fetch(base + f); if (!r.ok) throw new Error(`Kaartbestand ${f} ontbreekt (${r.status})`); return r[t](); };
  const [meta, g, d] = await Promise.all([get('graph.json', 'json'), get('graph.bin'), get('dem.bin')]);
  return new Graph(meta, await gunzip(g), await gunzip(d));
}
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

export class Graph {
  constructor(meta, bytes, dem) {
    Object.assign(this, { meta, strings: meta.strings, N: meta.nodes, E: meta.edges });
    const E = meta.edges, P = meta.points, F = meta.feats; let o = bytes.byteOffset; const B = bytes.buffer;
    const take = (T, n) => { const a = new T(B, o, n); o += a.byteLength; return a; };
    this.ab = take(Uint32Array, 2 * E); const st = take(Uint32Array, 3 * E), s0 = take(Int32Array, 2 * E), fe = take(Uint32Array, F), fs = take(Uint32Array, F), npt = take(Uint16Array, E);
    const dx = take(Int16Array, P), dy = take(Int16Array, P), dz = take(Int16Array, P), at = take(Uint8Array, 4 * E); this.flag = take(Uint8Array, P); const ft = take(Uint8Array, F);
    this.ref = i => this.strings[st[3 * i]]; this.name = i => this.strings[st[3 * i + 1]]; this.dest = i => this.strings[st[3 * i + 2]]; this.refId = i => st[3 * i];
    this.first = new Uint32Array(E + 1); this.X = new Float64Array(P); this.Y = new Float64Array(P); this.Z = new Float32Array(P); this.S = new Float32Array(P); this.len = new Float32Array(E);
    this.cls = new Uint8Array(E); this.link = new Uint8Array(E); this.ow = new Uint8Array(E); this.lanes = new Uint8Array(E); this.lim = new Uint8Array(E); this.limN = new Uint8Array(E);
    for (let e = 0, i = 0; e < E; e++) {
      this.first[e] = i; let x = s0[2 * e], y = s0[2 * e + 1], s = 0;
      for (let k = 0; k < npt[e]; k++, i++) { x += dx[i]; y += dy[i]; this.X[i] = x / 10 + meta.x0; this.Y[i] = y / 10 + meta.y0; this.Z[i] = dz[i] / 40; if (k) s += Math.hypot(this.X[i] - this.X[i - 1], this.Y[i] - this.Y[i - 1]); this.S[i] = s; }
      this.len[e] = Math.max(s, .1); this.cls[e] = at[4 * e] & 3; this.link[e] = at[4 * e] >> 2 & 1; this.ow[e] = at[4 * e] >> 3 & 1; this.lanes[e] = at[4 * e + 1]; this.lim[e] = at[4 * e + 2]; this.limN[e] = at[4 * e + 3] || at[4 * e + 2];   // 0 in de kaart = 's avonds hetzelfde als overdag
    }
    this.first[E] = P;
    // knopen -> wegen (e*2 + einde)
    const c = new Uint32Array(this.N + 1); for (let i = 0; i < 2 * E; i++) c[this.ab[i] + 1]++; for (let i = 0; i < this.N; i++) c[i + 1] += c[i];
    this.adj0 = c.slice(); this.adj = new Uint32Array(2 * E); for (let i = 0; i < 2 * E; i++) this.adj[c[this.ab[i]]++] = i;
    // borden en lichten per weg
    this.feats = new Map(); for (let i = 0; i < F; i++) { const f = { e: fe[i], s: Math.min(fs[i] / 10, this.len[fe[i]]), type: ft[i] >> 1, dir: ft[i] & 1 ? 1 : -1 }; let a = this.feats.get(f.e); if (!a) this.feats.set(f.e, a = []); a.push(f); }
    [this.dx0, this.dy0, this.ds, this.dw, this.dh] = meta.dem; this.dem = new Uint16Array(dem.buffer, dem.byteOffset, this.dw * this.dh);
    this.cache = new Map(); this.aux = new Map(); this.shift = new Map(); this.join = new Map(); this.gores = []; this._c = new Int32Array(2 * E).fill(-9); this._index(); this._aux();
  }
  // --- maaiveld: vloeiend oppervlak door het hoogteraster ---
  ground(x, y) {
    const w = this.dw, h = this.dh, u = clamp((x - this.dx0) / this.ds, 1, w - 3), v = clamp((y - this.dy0) / this.ds, 1, h - 3), i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, D = this.dem;
    const a0 = (1 - f) ** 3, a1 = 3 * f * f * f - 6 * f * f + 4, a2 = -3 * f * f * f + 3 * f * f + 3 * f + 1, a3 = f * f * f, b0 = (1 - g) ** 3, b1 = 3 * g * g * g - 6 * g * g + 4, b2 = -3 * g * g * g + 3 * g * g + 3 * g + 1, b3 = g * g * g;
    let r = 0, k = (j - 1) * w + i - 1; r += b0 * (a0 * D[k] + a1 * D[k + 1] + a2 * D[k + 2] + a3 * D[k + 3]); k += w; r += b1 * (a0 * D[k] + a1 * D[k + 1] + a2 * D[k + 2] + a3 * D[k + 3]); k += w; r += b2 * (a0 * D[k] + a1 * D[k + 1] + a2 * D[k + 2] + a3 * D[k + 3]); k += w; r += b3 * (a0 * D[k] + a1 * D[k + 1] + a2 * D[k + 2] + a3 * D[k + 3]);
    return r / 720;
  }
  laneW(e) { return this.link[e] && this.cls[e] < 2 ? 3.6 : LANE_W[this.cls[e]]; }
  half(e) { return this.lanes[e] * this.laneW(e) / 2; }                       // halve breedte van de rijstroken
  shoulder(e) { return this.link[e] ? (this.cls[e] < 2 ? 2.2 : 1) : this.cls[e] > 1 && this.ow[e] && this.lanes[e] < 2 ? 1 : SH[this.cls[e]]; }
  hw(e) { return this.half(e) + this.shoulder(e) + .3; }
  node(e, end) { return this.ab[2 * e + end]; }
  *at(n) { for (let k = this.adj0[n]; k < this.adj0[n + 1]; k++) yield this.adj[k]; }  // e*2+einde
  degree(n) { return this.adj0[n + 1] - this.adj0[n]; }
  outDir(e, end, d = 14) {                                                      // richting van knoop de weg in
    const a = this.first[e], b = this.first[e + 1] - 1; let i = end ? b : a; const x = this.X[i], y = this.Y[i], st = end ? -1 : 1; let j = i + st; while ((end ? j > a : j < b) && Math.hypot(this.X[j] - x, this.Y[j] - y) < d) j += st;
    const ex = this.X[j] - x, ey = this.Y[j] - y, l = Math.hypot(ex, ey) || 1; return [ex / l, ey / l];
  }
  /** meest logische voortzetting aan dit uiteinde (e*2+einde) of -1 */
  cont(e, end, flow = false) {
    const [ax, ay] = this.outDir(e, end); let best = -1, bs = .35;
    for (const q of this.at(this.node(e, end))) {
      const f = q >> 1, g = q & 1; if (f === e) continue; if (flow && this.ow[f] && (end ? g : !g)) continue;
      const [bx, by] = this.outDir(f, g); let s = -(ax * bx + ay * by); if (s < .35) continue; if (this.link[f] === this.link[e]) s += .12; if (this.refId(f) === this.refId(e) && this.refId(e)) s += .10; if (this.cls[f] === this.cls[e]) s += .04; if (this.ow[e] && this.ow[f] && (end ? g : !g)) s -= .3;
      if (s > bs) { bs = s; best = q; }
    }
    return best;
  }
  // --- vloeiende hartlijn, dicht genoeg bemonsterd om op te rijden ---
  line(e) {
    let L = this.cache.get(e); if (L) return L;
    const a = this.first[e], b = this.first[e + 1]; const x = [], y = [], z = [], s = [], fl = [];
    for (let i = a; i < b; i++) { if (x.length && i < b - 1 && this.S[i] - s[s.length - 1] < .3) continue; if (i === b - 1 && x.length > 1 && this.S[i] - s[s.length - 1] < .3) { x.pop(); y.pop(); z.pop(); s.pop(); fl.pop(); } x.push(this.X[i]); y.push(this.Y[i]); z.push(this.Z[i]); s.push(this.S[i]); fl.push(this.flag[i]); }
    const n = x.length, ph = end => { const q = this.cont(e, end), k = end ? n - 1 : 0, m = end ? n - 2 : 1; if (q < 0) return [2 * x[k] - x[m], 2 * y[k] - y[m], z[k]]; const f = q >> 1, st = q & 1 ? -1 : 1; let i = q & 1 ? this.first[f + 1] - 1 : this.first[f]; const lo = this.first[f], hi = this.first[f + 1] - 1; do i += st; while (i > lo && i < hi && Math.hypot(this.X[i] - x[k], this.Y[i] - y[k]) < 2); return [this.X[i], this.Y[i], this.Z[i]]; };
    const p = ph(0), q = ph(1), X = [p[0], ...x, q[0]], Y = [p[1], ...y, q[1]], Z = [p[2], ...z, q[2]]; const mx = [], my = [], mz = [], H = [];
    for (let i = 0; i < n + 1; i++) H.push(Math.max(.3, Math.hypot(X[i + 1] - X[i], Y[i + 1] - Y[i])));
    for (let i = 1; i <= n; i++) { const h0 = H[i - 1], h1 = H[i], w = h0 + h1; mx.push(((X[i] - X[i - 1]) / h0 * h1 + (X[i + 1] - X[i]) / h1 * h0) / w); my.push(((Y[i] - Y[i - 1]) / h0 * h1 + (Y[i + 1] - Y[i]) / h1 * h0) / w); const d0 = (Z[i] - Z[i - 1]) / h0, d1 = (Z[i + 1] - Z[i]) / h1; mz.push(d0 * d1 <= 0 ? 0 : 2 * d0 * d1 / (d0 + d1)); }
    const ox = [], oy = [], oz = [], os = [], tx = [], ty = [], of = [];
    const put = (X, Y, zr, S, dx, dy, f) => { const l = Math.hypot(dx, dy) || 1; ox.push(X); oy.push(Y); oz.push(this.ground(X, Y) + zr + LIFT); os.push(S); tx.push(dx / l); ty.push(dy / l); of.push(f); };
    for (let i = 0; i < n - 1; i++) {
      const h = H[i + 1], cx = (x[i + 1] - x[i]) / h, cy = (y[i + 1] - y[i]) / h; const ang = (ux, uy, vx, vy) => Math.acos(clamp((ux * vx + uy * vy) / ((Math.hypot(ux, uy) * Math.hypot(vx, vy)) || 1), -1, 1)), t = ang(mx[i], my[i], cx, cy) + ang(mx[i + 1], my[i + 1], cx, cy); const m = clamp(Math.max(Math.ceil(h / 24), Math.ceil(t / .07)), 1, Math.max(1, Math.ceil(h / 1.5)));
      for (let k = 0; k < m; k++) { const u = k / m, u2 = u * u, u3 = u2 * u, a0 = 2 * u3 - 3 * u2 + 1, a1 = (u3 - 2 * u2 + u) * h, b0 = 1 - a0, b1 = (u3 - u2) * h, d0 = (6 * u2 - 6 * u) / h, d1 = 3 * u2 - 4 * u + 1, d3 = 3 * u2 - 2 * u; put(a0 * x[i] + a1 * mx[i] + b0 * x[i + 1] + b1 * mx[i + 1], a0 * y[i] + a1 * my[i] + b0 * y[i + 1] + b1 * my[i + 1], a0 * z[i] + a1 * mz[i] + b0 * z[i + 1] + b1 * mz[i + 1], s[i] + u * h, d0 * (x[i] - x[i + 1]) + d1 * mx[i] + d3 * mx[i + 1], d0 * (y[i] - y[i + 1]) + d1 * my[i] + d3 * my[i + 1], fl[i] && fl[i + 1] ? fl[i] : k ? 0 : fl[i]); }
    }
    put(x[n - 1], y[n - 1], z[n - 1], s[n - 1], mx[n - 1], my[n - 1], fl[n - 1]);
    const sh = this.shift.get(e); if (sh) for (let i = 0; i < os.length; i++) for (const q of sh) oz[i] += this._tab(q.t, os[i], 2) || 0;
    const k = new Float32Array(ox.length); for (let i = 0; i < k.length; i++) { const u = Math.max(0, i - 1), v = Math.min(k.length - 1, i + 1), d = os[v] - os[u] || 1; k[i] = Math.asin(clamp(tx[u] * ty[v] - ty[u] * tx[v], -1, 1)) / d; }
    L = { n: ox.length, x: Float64Array.from(ox), y: Float64Array.from(oy), z: Float32Array.from(oz), s: Float32Array.from(os), tx: Float32Array.from(tx), ty: Float32Array.from(ty), f: Uint8Array.from(of), k };
    if (this.cache.size > 5000) { let c = 1500; for (const q of this.cache.keys()) { this.cache.delete(q); if (!--c) break; } }
    this.cache.set(e, L); return L;
  }
  /** punt op weg e bij afstand s; lat = meters rechts van de hartlijn (a->b) */
  pos(e, s, lat = 0, o = {}) {
    const L = this.line(e), S = L.s; let a = 0, b = L.n - 1; s = clamp(s, 0, S[b]); while (b - a > 1) { const m = a + b >> 1; if (S[m] <= s) a = m; else b = m; }
    const h = S[b] - S[a] || 1, t = (s - S[a]) / h, u = 1 - t; let tx = L.tx[a] * u + L.tx[b] * t, ty = L.ty[a] * u + L.ty[b] * t; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
    o.tx = tx; o.ty = ty; o.x = L.x[a] * u + L.x[b] * t + ty * lat; o.y = L.y[a] * u + L.y[b] * t - tx * lat; o.z = L.z[a] * u + L.z[b] * t; o.slope = (L.z[b] - L.z[a]) / h; o.k = L.k[a] * u + L.k[b] * t; o.f = t < .5 ? L.f[a] : L.f[b]; return o;
  }
  // --- ruimtelijke index ---
  _index() {
    const C = this.IC = 200, x0 = this.ix0 = this.meta.x0 - 1000, y0 = this.iy0 = this.meta.y0 - 1000, W = this.iw = Math.ceil(292000 / C), H = this.ih = Math.ceil(327000 / C), cnt = new Uint32Array(W * H + 1), last = new Int32Array(W * H).fill(-1); const cells = [], eds = [];
    const mark = (x, y, e) => { const c = Math.floor((y - y0) / C) * W + Math.floor((x - x0) / C); if (c >= 0 && c < W * H && last[c] !== e) { last[c] = e; cells.push(c); eds.push(e); cnt[c + 1]++; } };
    for (let e = 0; e < this.E; e++) for (let i = this.first[e], b = this.first[e + 1] - 1; i <= b; i++) { const x = this.X[i], y = this.Y[i]; mark(x, y, e); if (i < b) { const X = this.X[i + 1], Y = this.Y[i + 1], n = Math.floor(Math.hypot(X - x, Y - y) / 70); for (let k = 1; k <= n; k++) mark(x + (X - x) * k / (n + 1), y + (Y - y) * k / (n + 1), e); } }
    for (let i = 0; i < W * H; i++) cnt[i + 1] += cnt[i]; this.ic = cnt.slice(); this.ie = new Uint32Array(cells.length); for (let i = 0; i < cells.length; i++) this.ie[cnt[cells[i]]++] = eds[i];
  }
  edgesIn(x0, y0, x1, y1, out = new Set()) {
    const C = this.IC, W = this.iw, i0 = clamp(Math.floor((x0 - this.ix0) / C), 0, W - 1), i1 = clamp(Math.floor((x1 - this.ix0) / C), 0, W - 1), j0 = clamp(Math.floor((y0 - this.iy0) / C), 0, this.ih - 1), j1 = clamp(Math.floor((y1 - this.iy0) / C), 0, this.ih - 1);
    for (let j = j0; j <= j1; j++) for (let k = this.ic[j * W + i0], e = this.ic[j * W + i1 + 1]; k < e; k++) out.add(this.ie[k]); return out;
  }
  /** alle wegen binnen r meter: [{e, s, lat, d, z, tx, ty, slope}] */
  near(x, y, r, out = []) {
    out.length = 0;
    for (const e of this.edgesIn(x - r, y - r, x + r, y + r)) {
      const L = this.line(e); let bd = r * r, bi = -1, bt = 0;
      for (let i = 0; i < L.n - 1; i++) { const ax = L.x[i], ay = L.y[i], dx = L.x[i + 1] - ax, dy = L.y[i + 1] - ay, l = dx * dx + dy * dy; if (!l) continue; const t = clamp(((x - ax) * dx + (y - ay) * dy) / l, 0, 1), ex = x - ax - dx * t, ey = y - ay - dy * t, d = ex * ex + ey * ey; if (d < bd) { bd = d; bi = i; bt = t; } }
      if (bi < 0) continue; const s = L.s[bi] + (L.s[bi + 1] - L.s[bi]) * bt, p = this.pos(e, s, 0, {}); const lat = (x - p.x) * p.ty - (y - p.y) * p.tx, o = s < .05 || s > this.len[e] - .05 ? Math.sqrt(Math.max(0, bd - lat * lat)) : 0; out.push({ e, s, lat, o, d: Math.sqrt(bd), z: p.z, tx: p.tx, ty: p.ty, slope: p.slope, f: p.f, k: p.k });
    }
    return out;
  }
  // --- uit- en invoegstroken ---
  flowOut(n) { const r = []; for (const q of this.at(n)) { const e = q >> 1, g = q & 1; if (!g || !this.ow[e]) r.push(q); } return r; }   // wegen die hier beginnen (rijrichting)
  _aux() {
    const reg = (e, s0, s1, t0, t1, side, kind) => { s0 = Math.max(0, s0); s1 = Math.min(this.len[e], s1); if (s1 - s0 < 1) return; let a = this.aux.get(e); if (!a) this.aux.set(e, a = []); a.push({ s0, s1, t0, t1, side, kind }); };
    const chain = (e, fwd, dist) => { const r = [[e, 0]]; let d = this.len[e]; while (d < dist && r.length < 40) { const q = this.cont(e, fwd ? 1 : 0, true); if (q < 0) break; const f = q >> 1; if (!this.ow[f] || (q & 1) === (fwd ? 1 : 0)) break; r.push([f, d]); d += this.len[f]; e = f; } return r; };
    const sample = (c, fwd, d) => { for (const [e, o] of c) if (d <= o + this.len[e] || e === c[c.length - 1][0]) return this.pos(e, fwd ? Math.min(d - o, this.len[e]) : Math.max(0, this.len[e] - (d - o)), 0, {}); };
    for (let n = 0; n < this.N; n++) {
      if (this.degree(n) !== 3) continue; const q = [...this.at(n)]; if (!q.every(k => this.ow[k >> 1])) continue; if (!q.some(k => this.cls[k >> 1] < 2)) continue;
      const out = q.filter(k => !(k & 1)), inn = q.filter(k => k & 1);
      for (const [two, one, fwd] of [[out, inn, true], [inn, out, false]]) {
        if (two.length !== 2 || one.length !== 1) continue; const I = one[0] >> 1; if (this.link[I] || this.cls[I] > 1) continue;
        let [M, K] = two.map(k => k >> 1); const sc = e => (this.link[e] ? 0 : 4) + (this.refId(e) === this.refId(I) ? 2 : 0) + this.lanes[e] * .5; if (sc(K) > sc(M)) [M, K] = [K, M]; if (this.link[M]) continue;
const cm = chain(M, fwd, 620), ck = chain(K, fwd, 620), h = this.half(M), w = this.laneW(M), hk = this.lanes[K] > 1 ? this.half(K) : w / 2, need = h + hk + .5, clear = this.hw(M) + this.hw(K) + .4; let g = -1, g2 = 480, D = 0; const off = [];
        for (let d = 0; d <= 480; d += 5) { const p = sample(ck, fwd, d); let bd = 1e9, bl = 0, bz = 0; for (let u = Math.max(0, d - 15); u <= d + 15; u += 2.5) { const m = sample(cm, fwd, u), ex = p.x - m.x, ey = p.y - m.y, dd = ex * ex + ey * ey; if (dd < bd) { bd = dd; bl = ex * m.ty - ey * m.tx; bz = m.z; } } if (bd > 1600) { g2 = d; break; } D = bl; off.push([D, bz - p.z]); if (g < 0 && Math.abs(D) > need) g = d; if (Math.abs(D) > clear) { g2 = d; break; } }
        const side = D >= 0 ? 1 : -1; if (g < 0) g = Math.min(g2, 480); if (Math.abs(D) < 2 || off.length < 2) continue; const kind = fwd ? 1 : 2, long = this.cls[M] ? 150 : 250;
        const jn = (e, s0, s1, sd) => { s0 = Math.max(0, s0); s1 = Math.min(this.len[e], s1); if (s1 <= s0) return; let a = this.join.get(e); if (!a) this.join.set(e, a = []); a.push([s0, s1, sd]); };
        for (const [e, o] of cm) if (o < g2 + 4) jn(e, fwd ? 0 : this.len[e] - (g2 + 4 - o), fwd ? g2 + 4 - o : this.len[e], side); for (const [e, o] of ck) if (o < g2 + 4) jn(e, fwd ? 0 : this.len[e] - (g2 + 4 - o), fwd ? g2 + 4 - o : this.len[e], -side);
        this.gores.push({ main: M, link: K, node: n, fwd, side, g, from: I });
        for (const [e, o] of cm) if (o < g) reg(e, fwd ? 0 : this.len[e] - (g - o), fwd ? g - o : this.len[e], 0, 0, side, kind);
        for (const [e, o] of chain(I, !fwd, long)) { if (o >= long || this.link[e]) break; const r = long - o; if (fwd) reg(e, this.len[e] - r, this.len[e], r <= this.len[e] ? 60 : 0, 0, side, kind); else reg(e, 0, r, 0, r <= this.len[e] ? 80 : 0, side, kind); }
        // de verbindingsweg begint in het hart van de hoofdrijbaan: hij komt er pas onderuit als de wegen gescheiden zijn, op dezelfde hoogte
        let free = 0; for (const [e] of ck) { free += this.len[e]; if (this.degree(this.node(e, fwd ? 1 : 0)) !== 2) break; }
        // hoogte volgt de hoofdrijbaan tot de rijstroken los zijn en loopt daarna met hooguit ~3% extra terug naar de eigen helling
        const ig = Math.min(off.length - 1, Math.round(g / 5)), dzg = off[ig][1], last = off[off.length - 1], R = Math.max(10, Math.min(free - g, Math.max(g2 - g, 30, Math.abs(dzg) * 34))), total = Math.max(g2, g + R);
        for (const [e, o] of ck) { if (o > total) break; const t = []; for (let d = 0; d <= total + 4.9; d += 5) { const q = d - o; if (q < -5 || q > this.len[e] + 5) continue; const i = Math.min(Math.round(d / 5), off.length - 1), v = off[i], past = d / 5 >= off.length, u = clamp((d - g) / R, 0, 1), want = side * (h + hk) - v[0], fade = 1 - u * u * (3 - 2 * u); t.push([fwd ? q : this.len[e] - q, d > g || past ? 0 : side > 0 ? Math.max(0, want) : Math.min(0, want), (d > g ? dzg : v[1]) * fade, past ? -99 * side : d < g - .1 ? 99 * side : side * (h + .22) - v[0]]); } if (t.length > 1) { if (!fwd) t.reverse(); const u = this.shift.get(e) || []; u.push({ side, t }); this.shift.set(e, u); this.cache.delete(e); } }
      }
    }
    for (const [e, a] of this.aux) { a.sort((p, q) => p.side - q.side || p.s0 - q.s0); const r = []; for (const q of a) { const l = r[r.length - 1]; if (l && l.side === q.side && q.s0 < l.s1 + 60) { if (q.s1 > l.s1) { l.s1 = q.s1; l.t1 = q.t1; } l.kind |= q.kind; } else r.push(q); } this.aux.set(e, r); }
  }
  /** breedtefactor (0..1) van de extra strook links/rechts */
  auxAt(e, s, side) { const a = this.aux.get(e); let r = 0; if (a) for (const q of a) if (q.side === side && s >= q.s0 && s <= q.s1) { let v = 1; if (q.t0) v = Math.min(v, (s - q.s0) / q.t0); if (q.t1) v = Math.min(v, (q.s1 - s) / q.t1); r = Math.max(r, clamp(v, 0, 1)); } return r; }
  _tab(t, s, k) { if (s <= t[0][0]) return s < t[0][0] - 5.1 ? null : t[0][k]; const n = t.length; if (s >= t[n - 1][0]) return s > t[n - 1][0] + 5.1 ? null : t[n - 1][k]; let i = Math.min(n - 2, Math.max(0, Math.floor((s - t[0][0]) / 5))); while (i && t[i][0] > s) i--; while (i < n - 2 && t[i + 1][0] < s) i++; const f = (s - t[i][0]) / (t[i + 1][0] - t[i][0] || 1); return t[i][k] * (1 - f) + t[i + 1][k] * f; }
  shiftAt(e, s) { const a = this.shift.get(e); let r = 0; if (a) for (const q of a) r += this._tab(q.t, s, 1) || 0; return r; }
  /** grenzen waarbinnen dit wegdek zichtbaar mag zijn (naast de hoofdrijbaan) */
  clipAt(e, s) { const a = this.shift.get(e); let lo = -99, hi = 99; if (a) for (const q of a) { const c = this._tab(q.t, s, 3); if (c === null) continue; if (q.side > 0) lo = Math.max(lo, c); else hi = Math.min(hi, c); } return [lo, hi]; }
  contC(e, end) { const k = 2 * e + end; return this._c[k] === -9 ? this._c[k] = this.cont(e, end) : this._c[k]; }
  /** halve breedte op afstand s, met vloeiende overgang als het aantal stroken verandert */
  halfAt(e, s) {
    const h = this.half(e); let r = h; const L = this.len[e], T = Math.min(60, L / 2);
    for (let end = 0; end < 2; end++) { const d = end ? L - s : s; if (d >= T) continue; const q = this.contC(e, end); if (q < 0) continue; const f = q >> 1; if (this.ow[f] !== this.ow[e] || this.link[f] !== this.link[e]) continue; const H = this.half(f); if (Math.abs(H - h) < .1) continue; const u = clamp(d / T, 0, 1); r += (H - h) / 2 * (1 - u * u * (3 - 2 * u)); }
    return r;
  }
  /** dwarsdoorsnede: l/r = kantstrepen, aL/aR = breedte extra strook, lo/hi = rand van het asfalt */
  section(e, s, o = {}) {
    const h = this.halfAt(e, s), w = this.laneW(e), a = this.auxAt(e, s, -1), b = this.auxAt(e, s, 1), sr = this.shoulder(e), sl = this.ow[e] ? this.link[e] ? .9 : this.cls[e] === 0 ? 1.25 : this.cls[e] === 1 ? .8 : this.lanes[e] === 1 ? .9 : .5 : sr;
    o.l = -h; o.r = h; o.aL = a * w; o.aR = b * w; o.lo = -h - o.aL - (a ? Math.min(sl, 1) : sl) - .3; o.hi = h + o.aR + sr + (Math.min(sr, 1.1) - sr) * b + .3;
    if (this.ow[e]) { const m = this.mixAt(e, s); if (m) { o.l += m; o.r += m; o.lo += m; o.hi += m; } const t = this.duw(e); if (t && t.m) o.lo = Math.max(o.lo, Math.min(o.l - .02, -this._lees(t, t.m, s))); }
    if (this.shift.has(e)) { const c = this.clipAt(e, s); o.lo = Math.max(o.lo, c[0]); o.hi = Math.min(o.hi, c[1]); o.cl = c[0] > -90 ? 1 : 0; o.cr = c[1] < 90 ? 1 : 0; } else o.cl = o.cr = 0;
    return o;
  }
  joined(e, s, side) { const a = this.join.get(e); if (a) for (const q of a) if (q[2] === side && s >= q[0] && s <= q[1]) return true; return false; }
  /** wat er langs de rand staat: 0 niets, 1 vangrail, 2 muur of brugleuning (a, b: doorsneden als die al bekend zijn) */
  barrier(e, s, side, a, b) {
    if (this.joined(e, s, side)) return 0; if (side < 0 && this.ow[e]) { const t = this.duw(e); if (t && t.m && this._lees(t, t.m, s) - this.halfAt(e, s) + this._lees(t, t.p, s) < .4) return 0; } if (this.cls[e] > 1 && this.len[e] < 80 && this.degree(this.node(e, 0)) > 2 && this.degree(this.node(e, 1)) > 2) return 0; if (this.cls[e] > 0 || this.link[e]) for (let end = 0; end < 2; end++) { const d = end ? this.len[e] - s : s; if (d < 52 && this.degree(this.node(e, end)) > 2 && d < this.trimC(e, end) + 19) return 0; } let h, f;   // bij kruispunten is de berm open
    if (a) { if (a.h < .06 || b.h < .06) return 2; h = (a.h + b.h) / 2; f = a.f === b.f ? a.f : 0; } else { const p = this.pos(e, s, 0, this._q ||= {}); h = p.z - this.ground(p.x, p.y); f = p.f; if (h < .06) return 2; }
    if (f) return 2; if (h > 2.2) return 1; return side < 0 && this.ow[e] && !this.link[e] && this.cls[e] <= 1 && this.len[e] > 40 ? 1 : 0;
  }
  /** plek van de stopstreep voor verkeer in richting d dat het einde van de weg nadert */
  stopS(e, d) { const t = Math.max(3, this.trimC(e, d > 0 ? 1 : 0) + 1.2); return d > 0 ? Math.max(0, this.len[e] - t) : Math.min(this.len[e], t); }
  /** plek van een licht of bord: dicht bij het kruispunt altijd op de stopstreep */
  featS(e, f) { const st = this.stopS(e, f.dir), nr = f.dir > 0 ? f.s > this.len[e] - 28 : f.s < 28; return nr ? st : clamp(f.s, 2, this.len[e] - 2); }
  trimC(e, end) { this._t ||= new Float32Array(2 * this.E).fill(-1); const k = 2 * e + end; return this._t[k] < 0 ? this._t[k] = this.trim(e, end) : this._t[k]; }
  /** aantal rijstroken in rijrichting d (1 = a->b) */
  nl(e, d = 1) { return this.ow[e] ? this.lanes[e] : Math.max(1, this.lanes[e] >> 1); }
  /** zijwaartse plek (rechts van a->b) van strook i (0 = rechterstrook, -1 = uitvoegstrook) voor rijrichting d */
  laneLat(e, i, s, d = 1) { const w = this.laneW(e), r = this.halfAt(e, s); if (this.ow[e]) return r - (i + .5) * w + this.shiftAt(e, s) + this.mixAt(e, s); return d * (r - (i + .5) * w); }
  /** eenrichtingsweg die overgaat in een tweerichtingsweg: de strook schuift naar de rechterweghelft */
  mixAt(e, s) {
    let m = (this._m ||= new Map()).get(e); if (m === undefined) { m = null; for (let end = 0; end < 2; end++) { const q = this.contC(e, end); if (q < 0) continue; const f = q >> 1; if (this.ow[f]) continue; const v = this.half(f) - this.laneW(f) / 2 - (this.half(e) - this.laneW(e) / 2); if (v > .2) (m ||= [0, 0])[end] = v; } this._m.set(e, m); }
    let r = 0; if (m) { const L = this.len[e], T = Math.min(60, L * .6); for (let end = 0; end < 2; end++) { if (!m[end]) continue; const u = clamp((end ? L - s : s) / T, 0, 1); r += m[end] * (1 - u * u * (3 - 2 * u)); } }
    const t = this.duw(e); if (t) r = Math.max(r, this._lees(t, t.p, s)); return r;
  }
  // --- rijbanen van twee richtingen die op de kaart te dicht op elkaar liggen ---
  _lees(t, a, s) { const q = clamp(s / t.st, 0, t.n - 1), i = Math.min(t.n - 2, Math.floor(q)), f = q - i; return a[i] * (1 - f) + a[i + 1] * f; }
  /** per 10 m: ruw tekort (p) en de grens halverwege beide rijbanen (m), of null als er geen tegenrichting vlakbij ligt */
  _naast(e) {
    let t = (this._nb ||= new Map()).get(e); if (t !== undefined) return t; t = null; const L = this.line(e), len = L.s[L.n - 1]; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (let i = 0; i < L.n; i++) { x0 = Math.min(x0, L.x[i]); x1 = Math.max(x1, L.x[i]); y0 = Math.min(y0, L.y[i]); y1 = Math.max(y1, L.y[i]); }
    const K = []; for (const f of this.edgesIn(x0 - 22, y0 - 22, x1 + 22, y1 + 22)) if (f !== e && this.ow[f] && this.link[f] === this.link[e]) K.push([f, this.line(f), -1]); if (!K.length || len < 1) { this._nb.set(e, null); return null; }
    const n = Math.max(2, Math.ceil(len / 10) + 1), st = len / (n - 1), p = new Float32Array(n), m = new Float32Array(n).fill(30), o = {}; let iets = false;
    for (let i = 0; i < n; i++) {
      const s = i * st; this.pos(e, s, 0, o); let b = 22, bf = -1, bs = 0; for (const q of K) { const [f, F, w] = q, j0 = w < 0 ? 0 : Math.max(0, w - 14), j1 = w < 0 ? F.n - 1 : Math.min(F.n - 1, w + 14); q[2] = -1; for (let j = j0; j < j1; j++) {
        const ax = F.x[j], ay = F.y[j], dx = F.x[j + 1] - ax, dy = F.y[j + 1] - ay; if (Math.abs(ax - o.x) > 90 || Math.abs(ay - o.y) > 90) continue; const l = Math.hypot(dx, dy) || 1; if ((dx * o.tx + dy * o.ty) / l > -.9) continue; const u = clamp(((o.x - ax) * dx + (o.y - ay) * dy) / (l * l), 0, 1), ex = ax + dx * u - o.x, ey = ay + dy * u - o.y, lang = Math.abs(ex * o.tx + ey * o.ty); if (lang > 3) continue; const links = ey * o.tx - ex * o.ty; if (links < -3 || links > b || Math.abs(F.z[j] + (F.z[j + 1] - F.z[j]) * u - o.z) > 1.8) continue; q[2] = j; b = links; bf = f; bs = F.s[j] + (F.s[j + 1] - F.s[j]) * u;
      } }
      if (bf < 0) continue; const he = this.halfAt(e, s) + this.auxAt(e, s, -1) * this.laneW(e), hf = this.halfAt(bf, bs) + this.auxAt(bf, bs, -1) * this.laneW(bf), d = b + Math.max(0, this.shiftAt(e, s)) + Math.max(0, this.shiftAt(bf, bs)); m[i] = (d + he - hf) / 2; p[i] = clamp((he + hf + Math.min(.4, Math.min(s, len - s) * .01) - d) / 2, 0, 5); iets = true;
    }
    if (iets) t = { n, st, p, m }; this._nb.set(e, t); return t;
  }
  /** zijwaartse duw naar rechts, vloeiend en doorlopend over de weg ervoor en erna: {n, st, p, m} of null */
  duw(e) {
    let t = (this._dw ||= new Map()).get(e); if (t !== undefined) return t; const q = this._naast(e), len = this.len[e], n = q ? q.n : Math.max(2, Math.ceil(len / 10) + 1), st = q ? q.st : len / (n - 1), p = new Float32Array(n), H = .045; if (q) p.set(q.p);
    // wat er vlak voor en na deze weg nodig is telt mee, zodat er op de knoop geen sprong zit
    for (let end = 0; end < 2; end++) { let c = this.contC(e, end), D = 0; for (let k = 0; k < 6 && c >= 0 && D < 90; k++) { const f = c >> 1, g = c & 1; if (!this.ow[f] || g === end) break; const F = this._naast(f); if (F) for (let i = 0; i < F.n; i++) { const a = g ? this.len[f] - i * F.st : i * F.st, v = F.p[i] - (D + a) * H, j = end ? n - 1 : 0; if (v > p[j]) p[j] = v; } D += this.len[f]; c = this.contC(f, 1 - g); } }
    for (let i = 1; i < n; i++) p[i] = Math.max(p[i], p[i - 1] - st * H); for (let i = n - 2; i >= 0; i--) p[i] = Math.max(p[i], p[i + 1] - st * H);
    let iets = false; for (let i = 0; i < n; i++) if (p[i] > .01 || q && q.m[i] < 12) iets = true; t = iets ? { n, st, p, m: q ? q.m : null } : null; this._dw.set(e, t); return t;
  }
  /** afstand vanaf de knoop waar het kruisingsvlak ophoudt */
  trim(e, end) {
    const n = this.node(e, end); if (this.degree(n) < 3) return 0; const [ax, ay] = this.outDir(e, end, 20), h = this.hw(e); let r = 0;
    for (const q of this.at(n)) { const f = q >> 1; if (f === e) continue; const [bx, by] = this.outDir(f, q & 1, 20), c = ax * bx + ay * by, s = Math.abs(ax * by - ay * bx); if (s < .42) continue; r = Math.max(r, (this.hw(f) + h * Math.abs(c)) / s); }
    return r ? Math.min(r + .8, 32, this.len[e] * .45) : 0;
  }
  // --- routeplanning (A*, op reistijd voor een vrachtwagen) ---
  speed(e) { const v = this.lim[e]; return (this.cls[e] === 0 && !this.link[e] ? Math.min(v, 84) : this.link[e] ? Math.min(v, 62) : Math.min(v * .86, 78)) / 3.6; }
  /** van {e,s,d} naar {e,s,d}: lijst {e,d,s0,s1} of null. d = 0: beide richtingen toegestaan.
      Zoekt over weg plus rijrichting, zodat een combinatie liever even omrijdt dan op een smalle weg te keren. */
  route(A, B) {
    const N = 2 * this.E, INF = 1e12, G = this._g ||= new Float64Array(N), prev = this._p ||= new Int32Array(N), seen = this._s ||= new Uint32Array(N), run = this._run = (this._run || 0) + 1, b = this.pos(B.e, B.s, 0, {}), gx = b.x, gy = b.y, hq = [];
    const push = (f, n) => { let i = hq.length; hq.push([f, n]); while (i) { const p = i - 1 >> 1; if (hq[p][0] <= hq[i][0]) break; [hq[p], hq[i]] = [hq[i], hq[p]]; i = p; } }, pop = () => { const t = hq[0], l = hq.pop(); if (hq.length) { hq[0] = l; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= hq.length) break; if (c + 1 < hq.length && hq[c + 1][0] < hq[c][0]) c++; if (hq[i][0] <= hq[c][0]) break; [hq[c], hq[i]] = [hq[i], hq[c]]; i = c; } } return t; };
    if (A.e === B.e && (A.d >= 0 && B.s > A.s + 5 && B.d >= 0 || A.d <= 0 && !this.ow[A.e] && B.s < A.s - 5 && B.d <= 0)) { const d = B.s > A.s ? 1 : -1, r = [{ e: A.e, d, s0: A.s, s1: B.s }]; r.time = Math.abs(B.s - A.s) / this.speed(A.e); return r; }
    // toestand k = 2 * weg + 1 als je van a naar b rijdt; G[k] = tijd tot het einde van die weg
    const H = k => { const e = k >> 1, i = k & 1 ? this.first[e + 1] - 1 : this.first[e]; return Math.hypot(this.X[i] - gx, this.Y[i] - gy) / 24.5; }, add = (k, g, p) => { if (seen[k] !== run) { seen[k] = run; G[k] = INF; } if (g < G[k]) { G[k] = g; prev[k] = p; push(g + H(k), k); } };
    const bocht = (e0, i0, e1, i1) => { const [ax, ay] = this.outDir(e0, i0), [bx, by] = this.outDir(e1, i1), t = ax * bx + ay * by; return t > .5 ? t > .85 ? 420 : 60 : t > -.5 ? 6 : 0; };
    if (A.d >= 0) add(A.e * 2 + 1, (this.len[A.e] - A.s) / this.speed(A.e), -1); if (A.d <= 0 && !this.ow[A.e]) add(A.e * 2, A.s / this.speed(A.e), -1);
    const ends = []; if (B.d >= 0) ends.push([this.node(B.e, 0), B.s, 1, 0]); if (B.d <= 0 && !this.ow[B.e]) ends.push([this.node(B.e, 1), this.len[B.e] - B.s, -1, 1]); let T = INF, last = -1, dE = 1;
    while (hq.length) {
      const [f, k] = pop(); if (f >= T) break; const g = G[k]; if (f > g + H(k) + 1e-6) continue; const e = k >> 1, i = k & 1, n = this.node(e, i), dood = this.degree(n) === 1;
      for (const [m, r, d, j] of ends) { if (m !== n || e === B.e && j === i && !dood) continue; const t = g + r / this.speed(B.e) + bocht(e, i, B.e, j); if (t < T) { T = t; last = k; dE = d; } }
      for (const q of this.at(n)) { const w = q >> 1, j = q & 1; if (j && this.ow[w] || w === e && j === i && !dood) continue; add(w * 2 + (j ? 0 : 1), g + this.len[w] / this.speed(w) + (this.cls[w] > 1 ? 1.5 : .3) + bocht(e, i, w, j), k); }
    }
    if (last < 0) return null; const r = [{ e: B.e, d: dE, s0: dE > 0 ? 0 : this.len[B.e], s1: B.s }]; for (let k = last; k >= 0; k = prev[k]) { const e = k >> 1, d = k & 1 ? 1 : -1, eerst = prev[k] < 0; r.push({ e, d, s0: eerst ? A.s : d > 0 ? 0 : this.len[e], s1: d > 0 ? this.len[e] : 0 }); } r.reverse(); r.time = T; return r;
  }
}
export const routeLen = r => r ? r.reduce((a, q) => a + Math.abs(q.s1 - q.s0), 0) : 0;

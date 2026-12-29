// Het Nederlandse wegennet. Wordt zowel door het spel als door de wereldbouwer (worker) gebruikt,
// zodat het asfalt dat je ziet precies het asfalt is waarop gereden wordt.
// Coördinaten: RD (EPSG:28992) in meters. x = oost, y = noord, z = hoogte (NAP). Gemaakt door tools/wegen.
// Een weg heeft een vast aantal stroken per richting; dwarsmaten zijn meters rechts van de lijn (gezien van a naar b).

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
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, { hypot, abs, min, max, floor, ceil, acos, asin, sqrt } = Math;
const BAN = 262144;

export class Graph {
  constructor(meta, bytes, dem) {
    if (meta.v !== 2) throw new Error('De kaartbestanden horen bij een andere versie van het spel');
    Object.assign(this, { meta, strings: meta.strings, N: meta.nodes, E: meta.edges });
    const E = meta.edges, P = meta.points, F = meta.feats; let u8 = bytes; if (u8.byteOffset & 3) u8 = u8.slice(); let o = u8.byteOffset; const B = u8.buffer;
    const take = (T, n) => { const a = new T(B, o, n); o += a.byteLength; return a; };
    this.ab = take(Uint32Array, 2 * E); const sx = take(Int32Array, E), sy = take(Int32Array, E), fe = take(Uint32Array, F), fs = take(Uint32Array, F), ban = take(Uint32Array, 2 * meta.ban);
    const st = take(Uint16Array, 5 * E); this._tu = take(Uint16Array, 2 * E); const npt = take(Uint16Array, E), V = []; for (let k = 0; k < 9; k++) V.push(take(Uint8Array, 2 * P)); this.bk = take(Int8Array, P); this.flag = take(Uint8Array, P);
    const at = take(Uint8Array, 5 * E), tr = take(Uint8Array, 2 * E), so = take(Uint8Array, 2 * E), ft = take(Uint8Array, F); this.tk = take(Uint8Array, 4 * E); this.tt = take(Uint8Array, 2 * E);
    this.ref = i => this.strings[st[i]]; this.name = i => this.strings[st[E + i]]; this.dest = i => this.strings[st[2 * E + i]]; this.destRef = i => this.strings[st[3 * E + i]]; this.exitRef = i => this.strings[st[4 * E + i]]; this.refId = i => st[i];
    this.first = new Uint32Array(E + 1); this.X = new Float64Array(P); this.Y = new Float64Array(P); this.Z = new Float32Array(P); this.S = new Float32Array(P); this.lat = new Int16Array(6 * P); this.len = new Float32Array(E); this.hwE = new Float32Array(E);
    for (const k of ['cls', 'link', 'ow', 'auto', 'ro', 'kom', 'lit', 'nF', 'nB', 'lanes', 'lim', 'limN', 'hgv', 'los', 'lok']) this[k] = new Uint8Array(E); this.nxt = new Int32Array(E).fill(-1); this.prv = new Int32Array(E).fill(-1); let keten = 0;
    const [DX, DY, DZ] = V, L = this.lat, d16 = (a, i) => (a[i] | a[i + P] << 8) << 16 >> 16, q = new Int32Array(6);
    for (let e = 0, i = 0; e < E; e++) {
      this.first[e] = i; let x = sx[e], y = sy[e], z = 0, s = 0, w = 0; q.fill(0);
      for (let k = 0; k < npt[e]; k++, i++) {
        x += d16(DX, i); y += d16(DY, i); z += d16(DZ, i); this.X[i] = x / 100 + meta.x0; this.Y[i] = y / 100 + meta.y0; this.Z[i] = z / 100; if (k) s += hypot(this.X[i] - this.X[i - 1], this.Y[i] - this.Y[i - 1]); this.S[i] = s;
        for (let j = 0; j < 6; j++) L[6 * i + j] = q[j] += d16(V[3 + j], i); w = max(w, -q[4], q[5]);
      }
      this.len[e] = max(s, .1); this.hwE[e] = w / 100; const a = at[e], n = at[E + e], v = at[4 * E + e];
      this.cls[e] = a & 3; this.link[e] = a >> 2 & 1; this.ow[e] = a >> 3 & 1; this.auto[e] = a >> 4 & 1; this.ro[e] = a >> 5 & 1; this.kom[e] = a >> 6 & 1; this.lit[e] = a >> 7; this.nF[e] = n & 15; this.nB[e] = n >> 4; this.lanes[e] = (n & 15) + (n >> 4);
      this.lim[e] = at[2 * E + e]; this.limN[e] = at[3 * E + e] || at[2 * E + e]; this.hgv[e] = v >> 3 & 1; this.los[e] = v >> 6 & 1; this.lok[e] = v >> 7;   // avondlimiet 0 = zelfde als overdag
      if ((v & 3) === 1) { this.nxt[e] = e + 1; this.prv[e + 1] = e; } else { if ((v & 3) === 2) { this.nxt[e] = keten; this.prv[keten] = e; } keten = e + 1; }
    }
    this.first[E] = P; this.tr = tr; this.so = so;
    // knopen -> wegen (e*2 + einde)
    const c = new Uint32Array(this.N + 1); for (let i = 0; i < 2 * E; i++) c[this.ab[i] + 1]++; for (let i = 0; i < this.N; i++) c[i + 1] += c[i];
    this.adj0 = c.slice(); this.adj = new Uint32Array(2 * E); for (let i = 0; i < 2 * E; i++) this.adj[c[this.ab[i]]++] = i;
    this.ban = new Set(); this.bn = new Uint8Array(this.N); for (let i = 0; i < ban.length; i += 2) { this.ban.add(ban[i] * BAN + ban[i + 1]); this.bn[this.node(ban[i] >> 1, ban[i] & 1)] = 1; }
    // langs de weg. type: 0 verkeerslicht, 1 voorrang verlenen, 3 zebra, 4 oversteek, 5 overweg, 6 plateau, 7 drempel
    this.feats = new Map(); this.extra = new Map(); for (let i = 0; i < F; i++) { const f = { e: fe[i], s: min(fs[i] / 10, this.len[fe[i]]), type: ft[i] >> 1, dir: ft[i] & 1 ? 1 : -1 }, M = f.type < 2 ? this.feats : this.extra; let a = M.get(f.e); if (!a) M.set(f.e, a = []); a.push(f); }
    let dz, d0; [this.dx0, this.dy0, this.ds, this.dw, this.dh, dz, d0] = meta.dem; this.dk = 1 / (36 * dz); this.d0 = d0; const n = this.dw * this.dh, D = this.dem = new Uint16Array(n); for (let j = 0, i = 0; j < this.dh; j++) for (let k = 0; k < this.dw; k++, i++) D[i] = (dem[i] | dem[i + n] << 8) + (k ? D[i - 1] : j ? D[i - this.dw] : 0);
    this.wis = new Uint8Array(E); for (let i = 0; i < 4 * E; i++) if (this.tk[i]) this.wis[i >> 2] |= i & 1 ? 2 : 1; this.cache = new Map(); this._index();
  }
  // --- maaiveld in het groot: vloeiend oppervlak door het hoogteraster ---
  ground(x, y) {
    const w = this.dw, h = this.dh, u = clamp((x - this.dx0) / this.ds, 1, w - 3), v = clamp((y - this.dy0) / this.ds, 1, h - 3), i = floor(u), j = floor(v), f = u - i, g = v - j, D = this.dem;
    const a0 = (1 - f) ** 3, a1 = 3 * f * f * f - 6 * f * f + 4, a2 = -3 * f * f * f + 3 * f * f + 3 * f + 1, a3 = f * f * f, b0 = (1 - g) ** 3, b1 = 3 * g * g * g - 6 * g * g + 4, b2 = -3 * g * g * g + 3 * g * g + 3 * g + 1, b3 = g * g * g;
    let r = 0, k = (j - 1) * w + i - 1; r += b0 * (a0 * D[k] + a1 * D[k + 1] + a2 * D[k + 2] + a3 * D[k + 3]); k += w; r += b1 * (a0 * D[k] + a1 * D[k + 1] + a2 * D[k + 2] + a3 * D[k + 3]); k += w; r += b2 * (a0 * D[k] + a1 * D[k + 1] + a2 * D[k + 2] + a3 * D[k + 3]); k += w; r += b3 * (a0 * D[k] + a1 * D[k + 1] + a2 * D[k + 2] + a3 * D[k + 3]);
    return r * this.dk - this.d0;
  }
  node(e, end) { return this.ab[2 * e + end]; }
  *at(n) { for (let k = this.adj0[n]; k < this.adj0[n + 1]; k++) yield this.adj[k]; }  // e*2+einde
  degree(n) { return this.adj0[n + 1] - this.adj0[n]; }
  /** richting van knoop de weg in, over d meter */
  outDir(e, end, d = 14) {
    const p = this._q0 ||= {}, q = this._q1 ||= {}, L = this.len[e], m = min(d, L); this.pos(e, end ? L : 0, 0, p); this.pos(e, end ? L - m : m, 0, q); const ex = q.x - p.x, ey = q.y - p.y, l = hypot(ex, ey) || 1; return [ex / l, ey / l];
  }
  /** voortzetting aan dit uiteinde (e*2+einde) of -1: eerst de weg waar de lijn vloeiend in doorloopt, anders de meest rechte */
  cont(e, end, flow = false) {
    const k = end ? this.nxt[e] : this.prv[e]; if (k >= 0 && k !== e) return 2 * k + (end ? 0 : 1);
    const [ax, ay] = this.outDir(e, end); let best = -1, bs = .35;
    for (const q of this.at(this.node(e, end))) {
      const f = q >> 1, g = q & 1; if (f === e) continue; if (flow && this.ow[f] && (end ? g : !g)) continue;
      const [bx, by] = this.outDir(f, g); let s = -(ax * bx + ay * by); if (s < .35) continue; if (this.link[f] === this.link[e]) s += .12; if (this.refId(f) === this.refId(e) && this.refId(e)) s += .10; if (this.cls[f] === this.cls[e]) s += .04; if (this.ow[e] && this.ow[f] && (end ? g : !g)) s -= .3;
      if (s > bs) { bs = s; best = q; }
    }
    return best;
  }
  contC(e, end) { const c = this._c ||= new Int32Array(2 * this.E).fill(-9), k = 2 * e + end; return c[k] === -9 ? c[k] = this.cont(e, end) : c[k]; }
  // --- vloeiende hartlijn, dicht genoeg bemonsterd om op te rijden ---
  /** raaklijn (mx, my) en helling mz bij punt i van weg e, over de naad met de volgende weg heen */
  _raak(e, i, o) {
    const a = this.first[e], b = this.first[e + 1] - 1, { X, Y, Z } = this; let x0, y0, z0, x1, y1, z1;
    if (i > a) { x0 = X[i - 1]; y0 = Y[i - 1]; z0 = Z[i - 1]; } else { const p = this.prv[e]; if (p >= 0) { const k = this.first[p + 1] - 2; x0 = X[k]; y0 = Y[k]; z0 = Z[k]; } else { x0 = 2 * X[a] - X[a + 1]; y0 = 2 * Y[a] - Y[a + 1]; z0 = Z[a]; } }
    if (i < b) { x1 = X[i + 1]; y1 = Y[i + 1]; z1 = Z[i + 1]; } else { const p = this.nxt[e]; if (p >= 0) { const k = this.first[p] + 1; x1 = X[k]; y1 = Y[k]; z1 = Z[k]; } else { x1 = 2 * X[b] - X[b - 1]; y1 = 2 * Y[b] - Y[b - 1]; z1 = Z[b]; } }
    const x = X[i], y = Y[i], z = Z[i], h0 = max(.3, hypot(x - x0, y - y0)), h1 = max(.3, hypot(x1 - x, y1 - y)), w = h0 + h1, d0 = (z - z0) / h0, d1 = (z1 - z) / h1; o.x = ((x - x0) / h0 * h1 + (x1 - x) / h1 * h0) / w; o.y = ((y - y0) / h0 * h1 + (y1 - y) / h1 * h0) / w; o.z = d0 * d1 <= 0 ? 0 : 2 * d0 * d1 / (d0 + d1); return o;
  }
  line(e) {
    let L = this.cache.get(e); if (L) return L; const a = this.first[e], b = this.first[e + 1] - 1, { X, Y, Z, S, flag } = this, x = [], y = [], z = [], s = [], tx = [], ty = [], f = [], hoek = (ux, uy, vx, vy) => acos(clamp((ux * vx + uy * vy) / ((hypot(ux, uy) * hypot(vx, vy)) || 1), -1, 1));
    const put = (px, py, pz, ps, dx, dy, pf) => { const l = hypot(dx, dy) || 1; x.push(px); y.push(py); z.push(pz); s.push(ps); tx.push(dx / l); ty.push(dy / l); f.push(pf & 3); };
    let p = this._raak(e, a, {}), q;
    for (let i = a; i < b; i++, p = q) {
      q = this._raak(e, i + 1, {}); const h = max(.3, hypot(X[i + 1] - X[i], Y[i + 1] - Y[i])), cx = (X[i + 1] - X[i]) / h, cy = (Y[i + 1] - Y[i]) / h, t = hoek(p.x, p.y, cx, cy) + hoek(q.x, q.y, cx, cy), m = clamp(max(ceil(h / 24), ceil(t / .06)), 1, max(1, ceil(h / 1.5)));
      for (let k = 0; k < m; k++) { const u = k / m, u2 = u * u, u3 = u2 * u, a0 = 2 * u3 - 3 * u2 + 1, a1 = (u3 - 2 * u2 + u) * h, b0 = 1 - a0, b1 = (u3 - u2) * h, d0 = (6 * u2 - 6 * u) / h, d1 = 3 * u2 - 4 * u + 1, d3 = 3 * u2 - 2 * u; put(a0 * X[i] + a1 * p.x + b0 * X[i + 1] + b1 * q.x, a0 * Y[i] + a1 * p.y + b0 * Y[i + 1] + b1 * q.y, a0 * Z[i] + a1 * p.z + b0 * Z[i + 1] + b1 * q.z, S[i] + u * (S[i + 1] - S[i]), d0 * (X[i] - X[i + 1]) + d1 * p.x + d3 * q.x, d0 * (Y[i] - Y[i + 1]) + d1 * p.y + d3 * q.y, flag[i]); }
    }
    put(X[b], Y[b], Z[b], S[b], p.x, p.y, flag[b]); const n = x.length, k = new Float32Array(n); for (let i = 0; i < n; i++) { const u = max(0, i - 1), v = min(n - 1, i + 1), d = s[v] - s[u] || 1; k[i] = asin(clamp(tx[u] * ty[v] - ty[u] * tx[v], -1, 1)) / d; }
    L = { n, x: Float64Array.from(x), y: Float64Array.from(y), z: Float32Array.from(z), s: Float32Array.from(s), tx: Float32Array.from(tx), ty: Float32Array.from(ty), f: Uint8Array.from(f), k };
    if (this.cache.size > 6000) { let c = 2000; for (const q of this.cache.keys()) { this.cache.delete(q); if (!--c) break; } }
    this.cache.set(e, L); return L;
  }
  /** punt op weg e bij afstand s; lat = meters rechts van de lijn (a->b). z is de hoogte van de lijn; met bank erbij: z + lat * bank */
  pos(e, s, lat = 0, o = {}) {
    const L = this.line(e), S = L.s; let a = 0, b = L.n - 1; s = clamp(s, 0, S[b]); while (b - a > 1) { const m = a + b >> 1; if (S[m] <= s) a = m; else b = m; }
    const h = S[b] - S[a] || 1, t = (s - S[a]) / h, u = 1 - t; let tx = L.tx[a] * u + L.tx[b] * t, ty = L.ty[a] * u + L.ty[b] * t; const l = hypot(tx, ty) || 1; tx /= l; ty /= l;
    o.tx = tx; o.ty = ty; o.x = L.x[a] * u + L.x[b] * t + ty * lat; o.y = L.y[a] * u + L.y[b] * t - tx * lat; o.z = L.z[a] * u + L.z[b] * t; if (lat) o.z += lat * this.bank(e, s); o.slope = (L.z[b] - L.z[a]) / h; o.k = L.k[a] * u + L.k[b] * t; o.f = L.f[a]; return o;
  }
  _stuk(e, s) { const S = this.S; let a = this.first[e], b = this.first[e + 1] - 1; while (b - a > 1) { const m = a + b >> 1; if (S[m] <= s) a = m; else b = m; } this._u = clamp((s - S[a]) / (S[b] - S[a] || 1), 0, 1); return a; }
  /** dwarshelling: omhoog naar rechts is positief */
  bank(e, s) { const i = this._stuk(e, s), u = this._u; return (this.bk[i] * (1 - u) + this.bk[i + 1] * u) / 400; }
  /** dwarsdoorsnede in meters: l..ml stroken terug, mr..r stroken vooruit, lo/hi rand van het asfalt */
  section(e, s, o = {}) {
    const i = 6 * this._stuk(e, s), u = this._u / 100, v = .01 - u, L = this.lat; o.l = L[i] * v + L[i + 6] * u; o.ml = L[i + 1] * v + L[i + 7] * u; o.mr = L[i + 2] * v + L[i + 8] * u; o.r = L[i + 3] * v + L[i + 9] * u; o.lo = L[i + 4] * v + L[i + 10] * u; o.hi = L[i + 5] * v + L[i + 11] * u; return o;
  }
  /** aantal rijstroken in rijrichting d (1 = a->b) */
  nl(e, d = 1) { return d > 0 ? this.nF[e] : this.nB[e]; }
  /** Een strook die erbij komt of afvalt, begint of eindigt met breedte nul. tk[4e + 2 * uiteinde + (0 heen, 1 terug)] = nieuwe stroken aan de buitenkant | binnenkant << 3,
      tt[2e + uiteinde] = lengte in halve meters. Dit is het deel van de volle breedte dat strook i op plek s heeft. */
  deel(e, s, d, i) {
    if (!(this.wis[e] & (d > 0 ? 1 : 2))) return 1; const n = this.nl(e, d); let w = 1; for (let c = 0; c < 2; c++) { const k = this.tk[4 * e + 2 * c + (d > 0 ? 0 : 1)]; if (!k || i >= (k & 7) && i < n - (k >> 3)) continue; const u = (c ? this.len[e] - s : s) * 2 / (this.tt[2 * e + c] || 1); if (u < 1) w = min(w, u <= 0 ? 0 : u * u * (3 - 2 * u)); } return w;
  }
  /** aantal stroken op deze plek, met een smalle strook naar verhouding */
  aantal(e, s, d = 1) { const n = this.nl(e, d); if (!(this.wis[e] & (d > 0 ? 1 : 2))) return n; let w = 0; for (let i = 0; i < n; i++) w += this.deel(e, s, d, i); return w; }
  /** bij welk uiteinde loopt strook i van nul op of naar nul af, en over hoeveel meter? 0 = loopt door */
  taps(e, d, i, eind) { const c = (eind ? 1 : 0) ^ (d > 0 ? 0 : 1), k = this.tk[4 * e + 2 * c + (d > 0 ? 0 : 1)]; return k && (i < (k & 7) || i >= this.nl(e, d) - (k >> 3)) ? this.tt[2 * e + c] / 2 : 0; }
  /** nieuwe stroken aan de buitenkant op de naad van e naar f (beide in rijrichting d), of -1 als er op die naad geen strook begint of ophoudt */
  wissel(e, d, f) { if ((d > 0 ? this.nxt[e] : this.prv[e]) !== f) return -1; const a = this.nl(e, d), b = this.nl(f, d), w = d > 0 ? 0 : 1, k = a > b ? this.tk[4 * e + 2 * (1 - w) + w] : a < b ? this.tk[4 * f + 2 * w + w] : 0; return k ? k & 7 : -1; }
  /** grens k van de stroken in rijrichting d, geteld vanaf de buitenkant (0 = rand van de rijbaan) */
  grens(e, s, k, d = 1) { const q = this.section(e, s, this._q2 ||= {}), n = this.nl(e, d) || 1, b = d > 0 ? q.r : q.l, m = d > 0 ? q.mr : q.ml; if (!(this.wis[e] & (d > 0 ? 1 : 2))) return b + (m - b) * k / n; let W = 0, K = 0; for (let j = 0; j < n; j++) { const w = this.deel(e, s, d, j); W += w; if (j < k) K += w; } return b + (m - b) * K / (W || 1); }
  /** zijwaartse plek (rechts van a->b) van strook i (0 = rechterstrook) voor rijrichting d */
  laneLat(e, i, s, d = 1) { if (this.wis[e] & (d > 0 ? 1 : 2) && i >= 0 && i < this.nl(e, d)) return (this.grens(e, s, i, d) + this.grens(e, s, i + 1, d)) / 2; const q = this.section(e, s, this._q2 ||= {}); return d > 0 ? q.r - (i + .5) * (q.r - q.mr) / (this.nF[e] || 1) : q.l + (i + .5) * (q.ml - q.l) / (this.nB[e] || 1); }
  /** strookbreedte op deze plek */
  laneW(e, s = this.len[e] / 2, d = 1) { const q = this.section(e, s, this._q2 ||= {}); return (d > 0 ? q.r - q.mr : q.ml - q.l) / (this.aantal(e, s, d) || 1); }
  /** rechterkant van de rijstroken, in meters rechts van de lijn gezien in rijrichting d */
  rand(e, s, d = 1) { const q = this.section(e, s, this._q2 ||= {}); return d > 0 ? q.r : -q.l; }
  /** breedte van het asfalt rechts van de rijstroken (vluchtstrook) */
  berm(e, s, d = 1) { const q = this.section(e, s, this._q2 ||= {}); return d > 0 ? q.hi - q.r : q.l - q.lo; }
  half(e) { const q = this.section(e, this.len[e] / 2, this._q2 ||= {}); return (q.r - q.l) / 2; }   // halve breedte van de rijstroken halverwege
  hw(e) { return this.hwE[e]; }                                                // verste rand van het asfalt
  shoulder(e) { const q = this.section(e, this.len[e] / 2, this._q2 ||= {}); return q.hi - q.r; }
  /** pijlen op het wegdek, van rechts naar links: bits 1 links, 2 rechtdoor, 4 rechts, 8/16 invoegen naar links/rechts, 32 keren; null = onbekend */
  turns(e, d = 1) { const k = this._tu[d > 0 ? e : this.E + e]; return k ? this.meta.turns[k] : null; }
  // --- ruimtelijke index ---
  _index() {
    const C = this.IC = 200, x0 = this.ix0 = this.meta.x0 - 1000, y0 = this.iy0 = this.meta.y0 - 1000, W = this.iw = ceil(292000 / C), H = this.ih = ceil(327000 / C), cnt = new Uint32Array(W * H + 1), last = new Int32Array(W * H).fill(-1); const cells = [], eds = [];
    const mark = (x, y, e) => { const c = floor((y - y0) / C) * W + floor((x - x0) / C); if (c >= 0 && c < W * H && last[c] !== e) { last[c] = e; cells.push(c); eds.push(e); cnt[c + 1]++; } };
    for (let e = 0; e < this.E; e++) for (let i = this.first[e], b = this.first[e + 1] - 1; i <= b; i++) { const x = this.X[i], y = this.Y[i]; mark(x, y, e); if (i < b) { const X = this.X[i + 1], Y = this.Y[i + 1], n = floor(hypot(X - x, Y - y) / 70); for (let k = 1; k <= n; k++) mark(x + (X - x) * k / (n + 1), y + (Y - y) * k / (n + 1), e); } }
    for (let i = 0; i < W * H; i++) cnt[i + 1] += cnt[i]; this.ic = cnt.slice(); this.ie = new Uint32Array(cells.length); for (let i = 0; i < cells.length; i++) this.ie[cnt[cells[i]]++] = eds[i];
  }
  edgesIn(x0, y0, x1, y1, out = new Set()) {
    const C = this.IC, W = this.iw, i0 = clamp(floor((x0 - this.ix0) / C), 0, W - 1), i1 = clamp(floor((x1 - this.ix0) / C), 0, W - 1), j0 = clamp(floor((y0 - this.iy0) / C), 0, this.ih - 1), j1 = clamp(floor((y1 - this.iy0) / C), 0, this.ih - 1);
    for (let j = j0; j <= j1; j++) for (let k = this.ic[j * W + i0], e = this.ic[j * W + i1 + 1]; k < e; k++) out.add(this.ie[k]); return out;
  }
  /** alle wegen binnen r meter: [{e, s, lat, o, d, z, tx, ty, slope, f, k}]; z is de hoogte van het wegvlak recht onder het punt, o = meters voorbij het uiteinde */
  near(x, y, r, out = []) {
    out.length = 0;
    for (const e of this.edgesIn(x - r - 6, y - r - 6, x + r + 6, y + r + 6)) {
      const L = this.line(e); let bd = r * r, bi = -1, bt = 0;
      for (let i = 0; i < L.n - 1; i++) { const ax = L.x[i], ay = L.y[i], dx = L.x[i + 1] - ax, dy = L.y[i + 1] - ay, l = dx * dx + dy * dy; if (!l) continue; const t = clamp(((x - ax) * dx + (y - ay) * dy) / l, 0, 1), ex = x - ax - dx * t, ey = y - ay - dy * t, d = ex * ex + ey * ey; if (d < bd) { bd = d; bi = i; bt = t; } }
      if (bi < 0) continue; const s = L.s[bi] + (L.s[bi + 1] - L.s[bi]) * bt, p = this.pos(e, s, 0, {}); const lat = (x - p.x) * p.ty - (y - p.y) * p.tx, o = s < .05 || s > this.len[e] - .05 ? sqrt(max(0, bd - lat * lat)) : 0; out.push({ e, s, lat, o, d: sqrt(bd), z: p.z + clamp(lat, -14, 14) * this.bank(e, s), tx: p.tx, ty: p.ty, slope: p.slope, f: p.f, k: p.k });
    }
    return out;
  }
  flowOut(n) { const r = []; for (const q of this.at(n)) { const e = q >> 1, g = q & 1; if (!g || !this.ow[e]) r.push(q); } return r; }   // wegen die hier beginnen (rijrichting)
  // --- kruispunten ---
  /** afstand vanaf de knoop waar het kruisingsvlak ophoudt */
  trimC(e, end) { return this.tr[2 * e + end] / 4; }
  /** plek van de stopstreep voor verkeer in richting d dat het einde van de weg nadert */
  stopS(e, d) { const k = 2 * e + (d > 0 ? 1 : 0), t = this.so[k] / 4 || max(2, this.tr[k] / 4 + 1); return d > 0 ? max(0, this.len[e] - t) : min(this.len[e], t); }
  featS(e, f) { return f.s; }
  /** splitsingen en samenvoegingen op snelwegen en autowegen: {from, main, link, node, fwd, side, g}; g = afstand tot het puntstuk */
  get gores() {
    if (this._go) return this._go; const R = this._go = [], P = {}, Q = {};
    for (let n = 0; n < this.N; n++) {
      if (this.degree(n) !== 3) continue; const q = [...this.at(n)]; if (!q.every(k => this.ow[k >> 1]) || !q.some(k => this.cls[k >> 1] < 2)) continue; const uit = q.filter(k => !(k & 1)), inn = q.filter(k => k & 1);
      for (const [twee, een, fwd] of [[uit, inn, true], [inn, uit, false]]) {
        if (twee.length !== 2 || een.length !== 1) continue; const I = een[0] >> 1; if (this.link[I]) continue; let [M, K] = twee.map(k => k >> 1); const sc = e => (this.link[e] ? 0 : 4) + (this.refId(e) === this.refId(I) ? 2 : 0) + this.lanes[e] * .5; if (sc(K) > sc(M)) [M, K] = [K, M]; if (this.link[M]) continue;
        const op = (e, d, o) => { while (d > this.len[e]) { const k = fwd ? this.nxt[e] : this.prv[e]; if (k < 0) return null; d -= this.len[e]; e = k; } const s = fwd ? d : this.len[e] - d; this.pos(e, s, 0, o); this.section(e, s, o); return o; }; let g = 0, side = 1;
        for (let d = 10; d <= 460; d += 10) { const a = op(M, d, P), b = op(K, d, Q); if (!a || !b) break; const v = (b.x - a.x) * a.ty - (b.y - a.y) * a.tx; side = v >= 0 ? 1 : -1; g = d; if (v > 0 ? v + b.l > a.r + .4 : v + b.r < a.l - .4) break; }
        R.push({ main: M, link: K, node: n, fwd, side, g, from: I });
      }
    }
    return R;
  }
  /** wat er langs de rand staat: 0 niets, 2 muur of brugleuning. Echte vangrails staan als lijnen in de kaart (zie vlak.js) */
  barrier(e, s) { const p = this.pos(e, s, 0, this._q3 ||= {}); return p.f === 2 || p.f === 1 && p.z - this.ground(p.x, p.y) > 2 ? 2 : 0; }
  // --- routeplanning (A*, op reistijd voor een vrachtwagen) ---
  speed(e) { const v = this.lim[e]; return (this.cls[e] === 0 && !this.link[e] ? min(v, 84) : this.link[e] ? min(v, 62) : min(v * .86, 78)) / 3.6; }
  mag(e, d, f, df) { const k = this.node(e, d > 0 ? 1 : 0); return !this.bn[k] || !this.ban.has((2 * e + (d > 0 ? 1 : 0)) * BAN + 2 * f + (df > 0 ? 1 : 0)); }
  /** van {e,s,d} naar {e,s,d}: lijst {e,d,s0,s1} of null. d = 0: beide richtingen toegestaan.
      Zoekt over weg plus rijrichting, zodat een combinatie liever even omrijdt dan op een smalle weg te keren. */
  route(A, B) {
    const N = 2 * this.E, INF = 1e12, G = this._g ||= new Float64Array(N), prev = this._p ||= new Int32Array(N), seen = this._s ||= new Uint32Array(N), run = this._run = (this._run || 0) + 1, b = this.pos(B.e, B.s, 0, {}), gx = b.x, gy = b.y, hq = [];
    const push = (f, n) => { let i = hq.length; hq.push([f, n]); while (i) { const p = i - 1 >> 1; if (hq[p][0] <= hq[i][0]) break; [hq[p], hq[i]] = [hq[i], hq[p]]; i = p; } }, pop = () => { const t = hq[0], l = hq.pop(); if (hq.length) { hq[0] = l; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= hq.length) break; if (c + 1 < hq.length && hq[c + 1][0] < hq[c][0]) c++; if (hq[i][0] <= hq[c][0]) break; [hq[c], hq[i]] = [hq[i], hq[c]]; i = c; } } return t; };
    if (A.e === B.e && (A.d >= 0 && B.s > A.s + 5 && B.d >= 0 || A.d <= 0 && !this.ow[A.e] && B.s < A.s - 5 && B.d <= 0)) { const d = B.s > A.s ? 1 : -1, r = [{ e: A.e, d, s0: A.s, s1: B.s }]; r.time = abs(B.s - A.s) / this.speed(A.e); return r; }
    // toestand k = 2 * weg + 1 als je van a naar b rijdt; G[k] = tijd tot het einde van die weg
    const H = k => { const e = k >> 1, i = k & 1 ? this.first[e + 1] - 1 : this.first[e]; return hypot(this.X[i] - gx, this.Y[i] - gy) / 24.5; }, add = (k, g, p) => { if (seen[k] !== run) { seen[k] = run; G[k] = INF; } if (g < G[k]) { G[k] = g; prev[k] = p; push(g + H(k), k); } };
    const bocht = (e0, i0, e1, i1) => { const [ax, ay] = this.outDir(e0, i0), [bx, by] = this.outDir(e1, i1), t = ax * bx + ay * by; return t > .5 ? t > .85 ? 420 : 60 : t > -.5 ? 6 : 0; }, duur = (e, m) => m / this.speed(e) * (this.hgv[e] ? 4 : 1);   // wegen waar vrachtverkeer niet mag alleen als het echt niet anders kan
    if (A.d >= 0) add(A.e * 2 + 1, duur(A.e, this.len[A.e] - A.s), -1); if (A.d <= 0 && !this.ow[A.e]) add(A.e * 2, duur(A.e, A.s), -1);
    const ends = []; if (B.d >= 0) ends.push([this.node(B.e, 0), B.s, 1, 0]); if (B.d <= 0 && !this.ow[B.e]) ends.push([this.node(B.e, 1), this.len[B.e] - B.s, -1, 1]); let T = INF, last = -1, dE = 1;
    while (hq.length) {
      const [f, k] = pop(); if (f >= T) break; const g = G[k]; if (f > g + H(k) + 1e-6) continue; const e = k >> 1, i = k & 1, n = this.node(e, i), dood = this.degree(n) === 1, v = this.bn[n], twee = this.degree(n) === 2;
      for (const [m, r, d, j] of ends) { if (m !== n || e === B.e && j === i && !dood || v && this.ban.has(k * BAN + 2 * B.e + (j ? 0 : 1))) continue; const t = g + duur(B.e, r) + bocht(e, i, B.e, j); if (t < T) { T = t; last = k; dE = d; } }
      for (let c = this.adj0[n]; c < this.adj0[n + 1]; c++) { const q = this.adj[c], w = q >> 1, j = q & 1; if (j && this.ow[w] || w === e && j === i && !dood || v && this.ban.has(k * BAN + 2 * w + (j ? 0 : 1))) continue; add(w * 2 + (j ? 0 : 1), g + duur(w, this.len[w]) + (twee ? 0 : (this.cls[w] > 1 ? 1.5 : .3) + bocht(e, i, w, j)), k); }
    }
    if (last < 0) return null; const r = [{ e: B.e, d: dE, s0: dE > 0 ? 0 : this.len[B.e], s1: B.s }]; for (let k = last; k >= 0; k = prev[k]) { const e = k >> 1, d = k & 1 ? 1 : -1, eerst = prev[k] < 0; r.push({ e, d, s0: eerst ? A.s : d > 0 ? 0 : this.len[e], s1: d > 0 ? this.len[e] : 0 }); } r.reverse(); r.time = T; return r;
  }
}
export const routeLen = r => r ? r.reduce((a, q) => a + abs(q.s1 - q.s0), 0) : 0;

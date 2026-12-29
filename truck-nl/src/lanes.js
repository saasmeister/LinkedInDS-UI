// Welke rijstrook sluit op welke aan, de route per rijstrook, en de aanwijzingen van de navigatie.
const { hypot, abs, min, max, atan2, sin, cos, PI, round } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v, wrap = a => atan2(sin(a), cos(a));
const A = {}, B = {}, PC = new Map();

export const endS = (G, e, d) => d > 0 ? G.len[e] : 0;
export const startS = (G, e, d) => d > 0 ? 0 : G.len[e];
/** knik tussen einde van weg e en begin van weg f, links positief */
export function turnAngle(G, e, d, f, df) { const [ax, ay] = G.outDir(e, d > 0 ? 1 : 0, 18), [bx, by] = G.outDir(f, df > 0 ? 0 : 1, 18); return atan2(-ax * by + ay * bx, -ax * bx - ay * by); }
/** kleinste en grootste stroknummer (0 = rechterstrook) */
export const laneRange = (G, e, d) => [0, max(0, G.nl(e, d) - 1)];
/** kort stuk weg midden op een groot kruispunt */
export const middenstuk = (G, e) => G.len[e] < 45 && !G.ro[e] && !G.link[e] && G.cls[e] > 0 && G.degree(G.node(e, 0)) > 2 && G.degree(G.node(e, 1)) > 2;
const LINKS = 1, DOOR = 2, RECHTS = 4, KEER = 32, pijlen = t => t < -.45 ? RECHTS : t > 2.6 ? KEER | LINKS : t > .45 ? LINKS : DOOR;
/** paren [strook op e, strook op f, afstand] die op elkaar aansluiten */
export function pairs(G, e, d, f, df) {
  const key = (e * 2 + (d > 0 ? 1 : 0)) * 262144 + f * 2 + (df > 0 ? 1 : 0); let r = PC.get(key); if (r) return r; r = []; const t = turnAngle(G, e, d, f, df), sE = endS(G, e, d), sF = startS(G, f, df), nE = max(1, G.nl(e, d)), nF = max(1, G.nl(f, df)), M = G.turns(e, d);
  const kb = d === df ? G.wissel(e, d, f) : -1; if (kb >= 0) { for (let j = 0; j < min(nE, nF); j++) r.push(nE > nF ? [j + kb, j, 0] : [j, j + kb, 0]); PC.set(key, r); return r; }   // er komt een strook bij of er valt er een af: de andere lopen door
  if (abs(t) < .5) { // rechtdoor, invoegen of uitvoegen: stroken die in elkaars verlengde liggen
    const x = [], y = []; for (let j = 0; j < nF; j++) { G.pos(f, sF, G.laneLat(f, j, sF, df), B); x.push(B.x); y.push(B.y); } const tx = B.tx * df, ty = B.ty * df, D = []; let best = null;
    for (let i = 0; i < nE; i++) { G.pos(e, sE, G.laneLat(e, i, sE, d), A); const w = x.map((_, j) => abs((x[j] - A.x) * ty - (y[j] - A.y) * tx)); let k = 0; for (let j = 1; j < nF; j++) if (w[j] < w[k]) k = j; D.push([i, k, w[k]]); if (!best || w[k] < best[2]) best = D[i]; }
    // op een kruispunt telt ook de pijl op het wegdek
    let mag = null; if (M && G.degree(G.node(e, d > 0 ? 1 : 0)) > 2 && !G.link[f] && !G.link[e] && G.cls[e] > 0 && !middenstuk(G, f)) { const q = D.filter(p => M[p[0]] & DOOR || !M[p[0]]); if (q.length && q.length < nE) mag = q; }
    if (mag) { const o = mag.length <= nF ? mag.map((p, k) => [p[0], mag.length === nF ? k : p[1], p[2]]) : mag; for (const p of o) if (p[2] < 4.5) r.push(p); } if (!r.length) for (const p of D) if (p[2] < 2.1) r.push(p); if (!r.length) r.push(best);
    if (r.length > 1) for (let i = 1; i < r.length; i++) if (r[i][1] < r[i - 1][1]) r[i][1] = r[i - 1][1];
  } else {
    const b = pijlen(t); let L = M ? M.map((m, i) => m & b ? i : -1).filter(i => i >= 0) : []; if (!L.length) L = t < 0 ? [0] : nE > 2 && nF > 1 ? [nE - 2, nE - 1] : [nE - 1]; const n = L.length; L.forEach((i, k) => r.push([i, t < 0 ? min(k, nF - 1) : max(0, nF - n + k), 0]));
  }
  PC.set(key, r); return r;
}
/** stroken waarop je aan het eind van weg k moet zitten volgens de pijlen, over de middenstukken van een kruispunt heen; null = geen voorkeur */
export function voorsorteer(G, P, k) {
  const a = P[k], M = G.turns(a.e, a.d); if (!M || !P[k + 1] || G.degree(G.node(a.e, a.d > 0 ? 1 : 0)) < 3 || G.cls[a.e] === 0 && !G.link[a.e]) return null; let j = k + 1, D = 0; while (j < P.length - 1 && middenstuk(G, P[j].e) && D < 90) D += G.len[P[j++].e]; if (G.ro[P[j].e]) return null;
  const b = pijlen(turnAngle(G, a.e, a.d, P[j].e, P[j].d)), L = []; M.forEach((m, i) => { if (m & b || b === DOOR && !m) L.push(i); }); return L.length && L.length < M.length ? L : null;
}
/** van achter naar voren: op welke stroken moet je aan het eind van elke weg van pad P zitten? into = welke strook je daarna hebt */
export function strokenplan(G, P, bereik = 120) {
  const n = P.length, ok = new Array(n).fill(null), into = new Array(n).fill(null); for (let i = n - 2; i >= 0; i--) {
    const a = P[i], b = P[i + 1], pr = pairs(G, a.e, a.d, b.e, b.d), L = G.len[b.e]; let q = pr; const v = voorsorteer(G, P, i); if (v) { const z = pr.filter(p => v.includes(p[0])); q = z.length ? z : v.map(x => { let m = pr[0]; for (const p of pr) if (abs(p[0] - x) < abs(m[0] - x)) m = p; return [x, m[1], 9]; }); }
    if (ok[i + 1] && L < 900) { const w = L / bereik, z = q.filter(p => ok[i + 1].some(x => abs(x - p[1]) <= w)); if (z.length) q = z; } ok[i] = [...new Set(q.map(p => p[0]))]; into[i + 1] = q;
  } return { ok, into };
}
/** hoe ver voor en na de knoop een bocht begint en eindigt: [a, b] in meters */
export function boog(G, e, d, f, df, t = turnAngle(G, e, d, f, df)) {
  const ie = d > 0 ? 1 : 0, jf = df > 0 ? 0 : 1, w = clamp(10 * Math.tan(min(abs(t), 2.3) / 2), 4, 13), vrij = (e, i) => G.len[e] * (G.degree(G.node(e, 1 - i)) > 2 ? .48 : .9); return [min(max(G.trimC(e, ie), w), vrij(e, ie)), min(max(G.trimC(f, jf), w), vrij(f, jf))];
}
const DIRS = ['noord', 'noordoost', 'oost', 'zuidoost', 'zuid', 'zuidwest', 'west', 'noordwest'];
export const isRound = (G, e) => G.ro[e] === 1;

export class Route {
  /** r: lijst uit Graph.route */
  constructor(G, r, dest) {
    this.G = G; this.r = r; this.dest = dest; this.i = 0; let L = 0; for (const q of r) { q.L = abs(q.s1 - q.s0); q.at = L; L += q.L; } this.len = L; this.time = r.time || L / 20; this.T = r.map(q => q.L / G.speed(q.e)); let t = 0; this.t0 = []; for (const x of this.T) { this.t0.push(t); t += x; } this.time = t;
    // van achter naar voren: op welke stroken moet je aan het eind van elke weg zitten
    const S = strokenplan(G, r, 130); this.ok = S.ok; this.into = S.into;
    this.man = this._man();
  }
  /** voortgang bijwerken; geeft false als je van de route bent */
  track(e, s, d) { for (let k = max(0, this.i - 1); k < min(this.r.length, this.i + 12); k++) { const q = this.r[k]; if (q.e !== e) continue; if (d && q.d !== d) continue; const u = q.d > 0 ? s - q.s0 : q.s0 - s; if (u < -25 || u > q.L + 25) continue; this.i = k; this.u = clamp(u, 0, q.L); return true; } return false; }
  /** meteen naar een plek op de route, bv. na het overslaan van een stuk */
  zet(at) { let k = 0; while (k < this.r.length - 1 && this.r[k + 1].at <= at) k++; this.i = k; this.u = clamp(at - this.r[k].at, 0, this.r[k].L); }
  /** de wegen die je de komende D meter volgt, na de weg waar je nu op zit */
  vooruit(D) { const L = []; let q = this.r[this.i].L - (this.u || 0); for (let k = this.i + 1; k < this.r.length && q < D; k++) { L.push(this.r[k]); q += this.r[k].L; } return L; }
  get done() { return this.r[this.i].at + (this.u || 0); }
  get left() { return this.len - this.done; }
  get eta() { const q = this.r[this.i]; return this.time - this.t0[this.i] - this.T[this.i] * (q.L ? (this.u || 0) / q.L : 0); }
  /** strook die nodig is: [stroken, afstand tot dat punt] */
  need() { let D = this.r[this.i].L - (this.u || 0); for (let k = this.i; k < this.r.length - 1 && D < 2500; k++) { const q = this.r[k], n = this.G.nl(q.e, q.d), o = this.ok[k]; if (o && (o.length < n || o.some(x => x < 0 || x >= n))) return { lanes: o, dist: D, n, e: q.e, d: q.d, k }; D += this.r[k + 1].L; } return null; }
  /** lijst met aanwijzingen: {at, t: type, txt, ref} */
  _man() {
    const G = this.G, R = this.r, out = []; let rb = 0, rbAt = 0, rbN = 0; const nm = e => G.ref(e) || G.name(e) || '';
    for (let i = 0; i < R.length - 1; i++) {
      const a = R[i], b = R[i + 1], at = b.at, n = G.node(a.e, a.d > 0 ? 1 : 0), t = turnAngle(G, a.e, a.d, b.e, b.d), ra = isRound(G, a.e), rr = isRound(G, b.e); if (!ra && rr) { rb = 1; rbAt = at; rbN = 0; continue; } if (ra) { let ex = 0; for (const c of G.at(n)) { const f = c >> 1; if (f === a.e || isRound(G, f)) continue; if (c & 1 && G.ow[f]) continue; ex++; } if (rr) { rbN += ex ? 1 : 0; continue; } rbN += 1; const [ix, iy] = this._head(rbAt - 12), [ox, oy] = this._head(at + 14), tt = wrap(atan2(oy, ox) - atan2(iy, ix)); out.push({ at: rbAt, t: 'rotonde', n: rbN, a: tt, txt: `Neem op de rotonde de ${['', 'eerste', 'tweede', 'derde', 'vierde', 'vijfde', 'zesde'][min(6, rbN)]} afslag`, ref: nm(b.e) }); rb = 0; continue; }
      const alt = [...G.at(n)].filter(c => (c >> 1) !== a.e && (c >> 1) !== b.e && !(c & 1 && G.ow[c >> 1])); const D = (G.dest?.(b.e) || '').split('|').filter(Boolean).slice(0, 3).join(', ');
      if (G.link[b.e] && !G.link[a.e] && G.cls[a.e] < 2 && G.ow[a.e]) { const j = G.meta.junctions?.[n]; const knoop = j && !/^\d/.test(j[0] || '') ? j[1] : null; const nr = j?.[0]; let ref = '', k = i + 1; while (k < R.length && G.link[R[k].e]) k++; if (R[k]) ref = nm(R[k].e); const mot = R[k] && G.cls[R[k].e] === 0; out.push({ at, t: 'afrit', a: t < 0 ? -.5 : .5, nr, txt: mot ? `Houd ${t > .12 ? 'links' : 'rechts'} aan richting de ${ref}` : nr ? `Neem afrit ${nr}${j[1] ? ', ' + j[1] : ''}` : `Neem de afrit${ref ? ' naar de ' + ref : ''}`, ref, naar: D, knoop }); continue; }
      if (G.link[a.e] && G.cls[b.e] < 2 && !G.link[b.e] && G.ow[b.e] && abs(t) < .5) { out.push({ at, t: 'invoeg', a: .3, txt: `Voeg in op de ${nm(b.e) || 'snelweg'}`, ref: nm(b.e), naar: D }); continue; }
      if (!alt.length) continue; if (!G.link[a.e] && !G.link[b.e] && abs(t) < .5 && alt.every(c => G.link[c >> 1]) && G.cls[a.e] < 3) continue; const other = alt.map(c => turnAngle(G, a.e, a.d, c >> 1, c & 1 ? -1 : 1)); if (abs(t) < .42 && !other.some(x => abs(x) < .55)) continue; if (abs(t) < .42) { const o = other.filter(x => abs(x) < .55); if (G.cls[a.e] > 1 && !G.link[b.e]) { if (o.every(x => abs(x) > abs(t) + .12)) continue; } out.push({ at, t: 'aanhouden', a: o[0] > t ? -.3 : .3, txt: `Houd ${o[0] > t ? 'rechts' : 'links'} aan`, ref: nm(b.e), naar: D }); continue; }
      const sharp = abs(t) > 2.7 ? 'Keer om' : abs(t) > 1.0 ? `Ga ${t > 0 ? 'linksaf' : 'rechtsaf'}` : `Ga schuin ${t > 0 ? 'links' : 'rechts'}`; out.push({ at, t: 'afslag', a: t, txt: sharp, ref: nm(b.e), naar: D });
    }
    // kruispunten die uit meerdere stukjes bestaan zijn voor de chauffeur één afslag
    for (let i = 0; i < out.length; i++) { const a = out[i]; if (a.t !== 'afslag' && a.t !== 'aanhouden') continue; let j = i; while (j + 1 < out.length && (out[j + 1].t === 'afslag' || out[j + 1].t === 'aanhouden') && out[j + 1].at - out[j].at < 55) j++; if (j === i) continue; const b = out[j], [ix, iy] = this._head(a.at - 18), [ox, oy] = this._head(b.at + 18), tt = wrap(atan2(oy, ox) - atan2(iy, ix)); const m = { ...b, at: a.at, a: tt, t: 'afslag', txt: abs(tt) > 2.7 ? 'Keer om' : abs(tt) > 1.0 ? `Ga ${tt > 0 ? 'linksaf' : 'rechtsaf'}` : abs(tt) > .42 ? `Ga schuin ${tt > 0 ? 'links' : 'rechts'}` : null }; out.splice(i, j - i + 1, ...(m.txt ? [m] : [])); if (!m.txt) i--; }
    out.push({ at: this.len, t: 'doel', a: 0, txt: 'Bestemming bereikt', ref: this.dest?.n || '' }); return out;
  }
  _head(at) { const p = this.point(clamp(at, 0, this.len)); return [p.tx, p.ty]; }
  /** punt op de route op afstand at (m vanaf begin) */
  point(at, o = {}) { const R = this.r; let a = 0, b = R.length - 1; while (a < b) { const m = a + b + 1 >> 1; if (R[m].at <= at) a = m; else b = m - 1; } const q = R[a], s = q.d > 0 ? q.s0 + (at - q.at) : q.s0 - (at - q.at); this.G.pos(q.e, s, 0, o); o.e = q.e; o.s = s; o.d = q.d; o.i = a; if (q.d < 0) { o.tx = -o.tx; o.ty = -o.ty; } return o; }
  next(at = this.done) { for (const m of this.man) if (m.at > at + 2) return m; return null; }
}

/** Volgt een weg of route per rijstrook. Geeft het punt waar je heen moet sturen. */
export class Follower {
  constructor(G) { this.G = G; this.lane = 0; this.p = {}; }
  /** lijst met volgende wegen tot D meter ver: de route als die er is, anders rechtdoor */
  chain(e, d, route, D = 300) {
    const G = this.G, r = [[e, d, null]]; let L = 0; if (route) { const i = route.i; if (route.r[i]?.e === e) { for (let k = i + 1; k < route.r.length && (L < D || r.length < 3) && r.length < 40; k++) { const q = route.r[k]; r.push([q.e, q.d, k]); L += G.len[q.e]; } return r; } }
    let E = e, S = d; for (let k = 0; k < 24 && L < D; k++) { const c = G.cont(E, S > 0 ? 1 : 0, true); if (c < 0) break; E = c >> 1; S = c & 1 ? -1 : 1; r.push([E, S, null]); L += G.len[E]; } return r;
  }
  lat(e, d, s, lane) { return this.G.laneLat(e, clamp(lane, 0, max(0, this.G.nl(e, d) - 1)), s, d); }
  /** doelpunt op afstand look vooruit, rekening houdend met de strook die de route vraagt */
  target(e, s, d, look, lane, route, out = {}) {
    const G = this.G, C = this.chain(e, d, route, look + 40); let L = lane, D = look, S = s, k = 0, L0 = lane; for (; k < C.length; k++) { const [E, dd] = C[k], end = endS(G, E, dd), rem = abs(end - S); if (D <= rem || k === C.length - 1) { S = clamp(S + dd * D, 0, G.len[E]); break; } const nx = C[k + 1], P = pairs(G, E, dd, nx[0], nx[1]); let b = null; for (const p of P) if (!b || abs(p[0] - L) < abs(b[0] - L)) b = p; L0 = L; L = b ? b[1] : L; D -= rem; S = startS(G, nx[0], nx[1]); }
    const [E, dd] = C[k], lt = this.lat(E, dd, S, L); G.pos(E, S, lt, out); out.e = E; out.s = S; out.d = dd; out.lane = L; if (dd < 0) { out.tx = -out.tx; out.ty = -out.ty; }
    // over een kruising: vloeiende bocht van de ene strook naar de andere
    if (k > 0 && this._bocht(C[k - 1], C[k], L0, L, abs(S - startS(G, E, dd)), out)) return out; if (C[k + 1]) { const nx = C[k + 1], P = pairs(G, E, dd, nx[0], nx[1]); let b = P[0]; for (const p of P) if (abs(p[0] - L) < abs(b[0] - L)) b = p; this._bocht(C[k], nx, L, b[1], -abs(endS(G, E, dd) - S), out); } return out;
  }
  /** x = meters voorbij de knoop (negatief ervoor) */
  _bocht([e, d], [f, g], i, j, x, out) {
    const G = this.G, t = turnAngle(G, e, d, f, g); if (abs(t) < .45) return false; const [a, b] = boog(G, e, d, f, g, t); if (x > b || x < -a) return false;
    const se = d > 0 ? G.len[e] - a : a, sb = g > 0 ? b : G.len[f] - b; G.pos(e, se, this.lat(e, d, se, i), P0); G.pos(f, sb, this.lat(f, g, sb, j), P1); bend(P0, P1, d, g, (a + x) / (a + b || 1), out); return true;
  }
}
const P0 = {}, P1 = {};
export function bend(a, b, da, db, t, o) { const D = hypot(b.x - a.x, b.y - a.y) * .42, ax = a.tx * da, ay = a.ty * da, bx = b.tx * db, by = b.ty * db, u = 1 - t, x1 = a.x + ax * D, y1 = a.y + ay * D, x2 = b.x - bx * D, y2 = b.y - by * D, c0 = u * u * u, c1 = 3 * u * u * t, c2 = 3 * u * t * t, c3 = t * t * t; o.x = c0 * a.x + c1 * x1 + c2 * x2 + c3 * b.x; o.y = c0 * a.y + c1 * y1 + c2 * y2 + c3 * b.y; const tx = 3 * (u * u * (x1 - a.x) + 2 * u * t * (x2 - x1) + t * t * (b.x - x2)), ty = 3 * (u * u * (y1 - a.y) + 2 * u * t * (y2 - y1) + t * t * (b.y - y2)), l = hypot(tx, ty) || 1; o.tx = tx / l; o.ty = ty / l; o.z = a.z + (b.z - a.z) * t; return o; }
export { DIRS, wrap, round, PI };

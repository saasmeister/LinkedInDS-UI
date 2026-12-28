// Welke rijstrook sluit op welke aan, de route per rijstrook, en de aanwijzingen van de navigatie.
const { hypot, abs, min, max, atan2, sin, cos, PI, round } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v, wrap = a => atan2(sin(a), cos(a));
const A = {}, B = {}, PC = new Map();

export const endS = (G, e, d) => d > 0 ? G.len[e] : 0;
export const startS = (G, e, d) => d > 0 ? 0 : G.len[e];
/** knik tussen einde van weg e en begin van weg f, links positief */
export function turnAngle(G, e, d, f, df) { const [ax, ay] = G.outDir(e, d > 0 ? 1 : 0, 18), [bx, by] = G.outDir(f, df > 0 ? 0 : 1, 18); return atan2(-ax * by + ay * bx, -ax * bx - ay * by); }
/** kleinste en grootste stroknummer op deze plek (-1 = extra strook rechts, nl = extra strook links) */
export function laneRange(G, e, d, s) { const n = G.nl(e, d); return [d > 0 && G.auxAt(e, s, 1) > .6 ? -1 : 0, d > 0 && G.auxAt(e, s, -1) > .6 ? n : n - 1]; }
/** paren [strook op e, strook op f] die in elkaars verlengde liggen */
export function pairs(G, e, d, f, df) {
  const key = (e * 2 + (d > 0 ? 1 : 0)) * 200000 + f * 2 + (df > 0 ? 1 : 0); let r = PC.get(key); if (r) return r; r = []; const t = turnAngle(G, e, d, f, df), sE = endS(G, e, d), sF = startS(G, f, df), nE = G.nl(e, d), nF = G.nl(f, df);
  if (abs(t) < .5) {
    const se = clamp(sE - d * 1, 0, G.len[e]), sf = clamp(sF + df * 1, 0, G.len[f]), [a0, a1] = laneRange(G, e, d, se), [b0, b1] = laneRange(G, f, df, sf); let best = null; for (let i = a0; i <= a1; i++) { G.pos(e, sE, G.laneLat(e, i, sE, d), A); const ax = A.x, ay = A.y; let bj = null; for (let j = b0; j <= b1; j++) { G.pos(f, sF, G.laneLat(f, j, sF, df), B); const q = hypot(B.x - ax, B.y - ay); if (!bj || q < bj[2]) bj = [i, j, q]; } if (bj && bj[2] < 2.1) r.push(bj); if (bj && (!best || bj[2] < best[2])) best = bj; } if (!r.length && best) r.push(best);
  } else if (t < 0) r.push([0, 0, 0]); else { r.push([nE - 1, max(0, nF - 1), 0]); if (nE > 2 && nF > 1) r.push([nE - 2, nF - 2, 0]); }
  PC.set(key, r); return r;
}
const DIRS = ['noord', 'noordoost', 'oost', 'zuidoost', 'zuid', 'zuidwest', 'west', 'noordwest'];
/** rotonde: korte eenrichtingswegen die binnen 260 m weer bij het begin uitkomen */
const RB = new Map();
export function isRound(G, e) { let r = RB.get(e); if (r !== undefined) return r; r = false; if (G.ow[e] && !G.link[e] && G.len[e] < 110 && G.cls[e] > 0) { const n0 = G.node(e, 0); let q = e, L = 0, turn = 0; for (let k = 0; k < 14; k++) { L += G.len[q]; if (L > 300) break; const n = G.node(q, 1); if (n === n0) { r = abs(turn) > 3.5 || k > 1; break; } let b = -1, bt = 9; for (const c of G.at(n)) { const f = c >> 1; if (f === q || c & 1 || !G.ow[f] || G.link[f] !== G.link[e]) continue; const t = turnAngle(G, q, 1, f, 1); if (abs(t) < 1.5 && -t < bt) { bt = -t; b = f; } } if (b < 0) break; turn += turnAngle(G, q, 1, b, 1); q = b; } } RB.set(e, r); return r; }

export class Route {
  /** r: lijst uit Graph.route */
  constructor(G, r, dest) {
    this.G = G; this.r = r; this.dest = dest; this.i = 0; let L = 0; for (const q of r) { q.L = abs(q.s1 - q.s0); q.at = L; L += q.L; } this.len = L; this.time = r.time || L / 20; this.T = r.map(q => q.L / G.speed(q.e)); let t = 0; this.t0 = []; for (const x of this.T) { this.t0.push(t); t += x; } this.time = t;
    // van achter naar voren: op welke stroken moet je aan het eind van elke weg zitten
    const n = r.length; this.ok = new Array(n).fill(null); this.into = new Array(n).fill(null); for (let i = n - 2; i >= 0; i--) { const a = r[i], b = r[i + 1], P = pairs(G, a.e, a.d, b.e, b.d); let q = P; if (this.ok[i + 1] && b.L < 700) { const k = P.filter(p => { const need = this.ok[i + 1]; const reach = b.L / 130; return need.some(x => abs(x - p[1]) <= reach); }); if (k.length) q = k; } this.ok[i] = [...new Set(q.map(p => p[0]))]; this.into[i + 1] = q; }
    this.man = this._man();
  }
  /** voortgang bijwerken; geeft false als je van de route bent */
  track(e, s, d) { for (let k = max(0, this.i - 1); k < min(this.r.length, this.i + 7); k++) { const q = this.r[k]; if (q.e !== e) continue; if (d && q.d !== d) continue; const u = q.d > 0 ? s - q.s0 : q.s0 - s; if (u < -25 || u > q.L + 25) continue; this.i = k; this.u = clamp(u, 0, q.L); return true; } return false; }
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
      const alt = [...G.at(n)].filter(c => (c >> 1) !== a.e && (c >> 1) !== b.e && !(c & 1 && G.ow[c >> 1])); const dest = G.dest?.(b.e) || ''; const D = typeof dest === 'string' ? dest : (dest || []).join(', ');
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
  /** lijst met volgende wegen: route als die er is, anders rechtdoor */
  chain(e, d, route) { const G = this.G, r = [[e, d, null]]; if (route) { const i = route.i; if (route.r[i]?.e === e) { for (let k = i + 1; k < min(route.r.length, i + 6); k++) r.push([route.r[k].e, route.r[k].d, k]); return r; } } let E = e, D = d; for (let k = 0; k < 4; k++) { const c = G.cont(E, D > 0 ? 1 : 0, true); if (c < 0) break; E = c >> 1; D = c & 1 ? -1 : 1; r.push([E, D, null]); } return r; }
  /** zijwaartse plek van een strook die kan verbreden of verdwijnen */
  lat(e, d, s, lane) { const [a, b] = laneRange(this.G, e, d, s); return this.G.laneLat(e, clamp(lane, a, b), s, d); }
  /** doelpunt op afstand look vooruit, rekening houdend met de strook die de route vraagt */
  target(e, s, d, look, lane, route, out = {}) {
    const G = this.G, C = this.chain(e, d, route); let L = lane, D = look, S = s, k = 0; for (; k < C.length; k++) { const [E, dd] = C[k], end = endS(G, E, dd), rem = abs(end - S); if (D <= rem || k === C.length - 1) { S = clamp(S + dd * D, 0, G.len[E]); break; } const nx = C[k + 1]; const P = pairs(G, E, dd, nx[0], nx[1]); let b = null; for (const p of P) if (!b || abs(p[0] - L) < abs(b[0] - L)) b = p; L = b ? b[1] : L; D -= rem; S = startS(G, nx[0], nx[1]); }
    const [E, dd] = C[k], lt = this.lat(E, dd, S, L); G.pos(E, S, lt, out); out.e = E; out.s = S; out.d = dd; out.lane = L; if (dd < 0) { out.tx = -out.tx; out.ty = -out.ty; }
    // over een kruising: vloeiende bocht van de ene stopstreep naar de andere
    if (k > 0) { const [e0, d0] = C[k - 1], t = turnAngle(G, e0, d0, E, dd); if (abs(t) > .45) { const a = G.trimC(e0, d0 > 0 ? 1 : 0), b = G.trimC(E, dd > 0 ? 0 : 1), u0 = abs(S - startS(G, E, dd)); const P0 = {}, P1 = {}, se = d0 > 0 ? G.len[e0] - a : a, sb = dd > 0 ? b : G.len[E] - b; const pr = pairs(G, e0, d0, E, dd)[0]; G.pos(e0, se, this.lat(e0, d0, se, pr[0]), P0); G.pos(E, sb, this.lat(E, dd, sb, pr[1]), P1); if (u0 < b) { bend(P0, P1, d0, dd, (a + u0) / (a + b || 1), out); } } }
    else { const C1 = C[1]; if (C1) { const t = turnAngle(G, e, d, C1[0], C1[1]), a = G.trimC(e, d > 0 ? 1 : 0), rem = abs(endS(G, e, d) - S); if (abs(t) > .45 && rem < a) { const b = G.trimC(C1[0], C1[1] > 0 ? 0 : 1), P0 = {}, P1 = {}, se = d > 0 ? G.len[e] - a : a, sb = C1[1] > 0 ? b : G.len[C1[0]] - b, pr = pairs(G, e, d, C1[0], C1[1])[0]; G.pos(e, se, this.lat(e, d, se, pr[0]), P0); G.pos(C1[0], sb, this.lat(C1[0], C1[1], sb, pr[1]), P1); bend(P0, P1, d, C1[1], (a - rem) / (a + b || 1), out); } } }
    return out;
  }
}
export function bend(a, b, da, db, t, o) { const D = hypot(b.x - a.x, b.y - a.y) * .42, ax = a.tx * da, ay = a.ty * da, bx = b.tx * db, by = b.ty * db, u = 1 - t, x1 = a.x + ax * D, y1 = a.y + ay * D, x2 = b.x - bx * D, y2 = b.y - by * D, c0 = u * u * u, c1 = 3 * u * u * t, c2 = 3 * u * t * t, c3 = t * t * t; o.x = c0 * a.x + c1 * x1 + c2 * x2 + c3 * b.x; o.y = c0 * a.y + c1 * y1 + c2 * y2 + c3 * b.y; const tx = 3 * (u * u * (x1 - a.x) + 2 * u * t * (x2 - x1) + t * t * (b.x - x2)), ty = 3 * (u * u * (y1 - a.y) + 2 * u * t * (y2 - y1) + t * t * (b.y - y2)), l = hypot(tx, ty) || 1; o.tx = tx / l; o.ty = ty / l; o.z = a.z + (b.z - a.z) * t; return o; }
export { DIRS, wrap, round, PI };

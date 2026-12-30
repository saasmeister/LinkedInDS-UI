// Straatspullen in beeld. Elk model staat één keer in het geheugen en wordt overal in de buurt herhaald: dichtbij fijn, verderop
// eenvoudig. Wat je omver rijdt, wordt een los blok dat echt valt en rolt (stuiter.js) of een paal die ombuigt.
import * as T from 'three';
import { MODEL, ST, stof } from './straat.js';
import { stukMat, stukGlas, posterMat } from './materials.js';
import { BASIS } from './grondmat.js';
import { OVERAL } from './zon.js';
import { Stuiter, schop } from './stuiter.js';
import { affiches, KOL, RIJ } from './affiche.js';
import { WAGENS } from './wagens.js';
import { DIM } from './drive.js';
const { sin, cos, abs, min, max, hypot, PI, floor, random, exp } = Math, KM = 1000, FIJN = 26, R = (a, b) => a + (b - a) * random(), _m = new T.Matrix4(), _b = new T.Matrix4(), _q = new T.Matrix4(), _k = new T.Vector3();
/** affiches per model: draaiing en plek in het model, en hun maat */
const plaat = (ry, x, y, z, b = 1.17, h = 1.755) => new T.Matrix4().makeRotationY(ry).setPosition(x, y, z).multiply(new T.Matrix4().makeScale(b, h, 1)), AFF = { abri: [plaat(PI / 2, 1.9875, 1.25, -.02), plaat(-PI / 2, 1.7925, 1.25, -.02)], mupi: [plaat(PI, 0, 1.58, -.1025), plaat(0, 0, 1.58, .1025)] };
/** model uit een bestand van tools/blender (straat.py, hal.py): b = bestand, o = begin van de gegevens, h = kopregel, I = soort van de driehoeklijst */
export function leesModel(b, o, h, I = Uint16Array) { const g = new T.BufferGeometry(), N = h.n, P = new Int16Array(b, o + h.p, 3 * N), Q = new Int8Array(b, o + h.nr, 3 * N), S = new Uint8Array(b, o + h.m, N), V = new Uint8Array(b, o + h.k, N), pos = new Float32Array(3 * N), nor = new Int8Array(4 * N), mk = new Uint8Array(4 * N); for (let i = 0; i < N; i++) { pos[3 * i] = P[3 * i] / 1000; pos[3 * i + 1] = P[3 * i + 2] / 1000; pos[3 * i + 2] = -P[3 * i + 1] / 1000; nor[4 * i] = Q[3 * i]; nor[4 * i + 1] = Q[3 * i + 2]; nor[4 * i + 2] = -Q[3 * i + 1]; mk[4 * i] = S[i]; mk[4 * i + 1] = V[i]; } g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('normal', new T.BufferAttribute(nor, 4, true)); g.setAttribute('col', new T.BufferAttribute(new Uint8Array(b, o + h.c, 4 * N), 4, true)); g.setAttribute('mk', new T.BufferAttribute(mk, 4)); g.setIndex(new T.BufferAttribute(new I(b, o + h.i, h.t), 1)); return g; }
const lot = (x, z, k) => { const s = sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453; return s - floor(s); };

/** veel exemplaren van één model, elk met drie eigen kleuren */
export function inst(g, mat, n) { const m = new T.InstancedMesh(g, mat, n); m.instanceMatrix.setUsage(T.DynamicDrawUsage); for (const k of ['iK1', 'iK2', 'iK3']) g.setAttribute(k, new T.InstancedBufferAttribute(new Uint8Array(4 * n), 4, true).setUsage(T.DynamicDrawUsage)); m.count = 0; m.n0 = 0; m.boundingSphere = OVERAL; m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; m.visible = false; return m; }
/** ruimte voor nog een exemplaar; geeft zijn nummer */
export function plek(m) { const i = m.count++, A = m.instanceMatrix; if (i < A.count) return i; const n = A.count * 2, B = new Float32Array(16 * n); B.set(A.array); m.instanceMatrix = new T.InstancedBufferAttribute(B, 16).setUsage(T.DynamicDrawUsage); const G = m.geometry.attributes; for (const k of ['iK1', 'iK2', 'iK3', 'iP']) if (G[k]) { const o = G[k], b = new o.array.constructor(o.itemSize * n); b.set(o.array); m.geometry.setAttribute(k, new T.InstancedBufferAttribute(b, o.itemSize, o.normalized).setUsage(T.DynamicDrawUsage)); } return i; }
export const kleur = (A, i, k, a) => { A[4 * i] = k >> 16 & 255; A[4 * i + 1] = k >> 8 & 255; A[4 * i + 2] = k & 255; A[4 * i + 3] = a; };
/** draaiing om de lengteas: het model kijkt naar -Z, a = hoek van de voorkant in RD */
const stand = (x, y, z, a, s) => { const c = sin(a) * s, q = -cos(a) * s; return _m.set(c, 0, q, x, 0, s, 0, y, -q, 0, c, z, 0, 0, 0, 1); };

export class StraatBeeld {
  constructor(scene, w, q) { Object.assign(this, { scene, w, q, S: [], los: [], x: 1e9, z: 1e9, vuil: true, dag: 0, n: 0 }); this.mat = stukMat(BASIS); this.glas = stukGlas(); this.pm = posterMat(KOL, RIJ); w.onShift(() => { this.vuil = true; }); }
  async laad(url, assets, pj) {
    const [b, vel] = await Promise.all([fetch(url).then(r => { if (!r.ok) throw new Error(`Bestand straat.bin ontbreekt (${r.status})`); return r.arrayBuffer(); }), affiches(assets, pj)]), n = new DataView(b).getUint32(4, true), kop = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 8, n))), o = 8 + n;
    const geo = h => leesModel(b, o, h);
    for (const M of MODEL) { const h = kop[M.k]; if (!h) throw new Error('straat.bin mist ' + M.k); const f = inst(geo(h.v), this.mat, 32), v = inst(geo(h.w), this.mat, 128), g = h.g ? inst(geo(h.g), this.glas, 32) : null; f.zonT = 1; v.zonV = 1; if (g) { g.castShadow = false; g.renderOrder = 2; } this.S.push({ M, f, v, g }); for (const m of [f, v, g]) if (m) this.scene.add(m); }
    const pg = new T.PlaneGeometry(1, 1), t = new T.CanvasTexture(vel); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; t.flipY = false; this.pm.userData.u.uMap.value = t; const p = this.p = inst(pg, this.pm, 64); for (const k of ['iK1', 'iK2', 'iK3']) pg.deleteAttribute(k); pg.setAttribute('iP', new T.InstancedBufferAttribute(new Float32Array(64), 1).setUsage(T.DynamicDrawUsage)); p.castShadow = false; this.scene.add(p); return this;
  }
  koppel(sim, wrak) { this.sim = sim; this.wrak = wrak; this.los.length = 0; this.vuil = true; }
  get alle() { return [...this.S.flatMap(s => [s.f, s.v, s.g].filter(Boolean)), this.p]; }
  /** exemplaar erbij: matrix M, kleuren k (3 x 0xrrggbb), loting l (0-255) */
  _bij(m, M, k, l) { const i = plek(m), G = m.geometry.attributes; M.toArray(m.instanceMatrix.array, 16 * i); kleur(G.iK1.array, i, k[0], l); kleur(G.iK2.array, i, k[1], l); kleur(G.iK3.array, i, k[2], l); }
  _affiche(k, M, x, z) { const L = AFF[k]; if (L) L.forEach((q, j) => { const i = plek(this.p); _q.multiplyMatrices(M, q).toArray(this.p.instanceMatrix.array, 16 * i); this.p.geometry.attributes.iP.array[i] = floor(lot(x, z, j) * KOL * RIJ); }); }
  /** alles in de buurt opnieuw op een rij zetten */
  _verzamel(c) {
    const w = this.w, K = this.q.klein / 320; for (const m of this.alle) m.count = 0; this.n = 0; const kl = [0, 0, 0];
    for (const b of w.ch.values()) { const Q = b.o?.straat; if (b.lod || !Q || hypot(max(b.ox - c.x, 0, c.x - b.ox - KM), max(b.oz - KM - c.z, 0, c.z - b.oz)) > 700) continue; for (let i = 0; i < Q.length; i += ST) { const x = Q[i + 1] + b.ox, z = Q[i + 3] + b.oz, d = hypot(x - c.x, z - c.z), s = this.S[Q[i]], ver = s.M.ver * 1.25 * K; if (d > ver || b.sw?.has(i) || Q[i + 8] && Q[i + 8] !== this.dag) continue; const gr = min(1, (ver - d) / (ver * .14)), a = Q[i + 4], M = stand(x, Q[i + 2], z, a, gr), l = floor(lot(Q[i + 1], Q[i + 3], 7) * 255.99); kl[0] = Q[i + 5]; kl[1] = Q[i + 6]; kl[2] = Q[i + 7]; this._bij(d < FIJN + 6 * max(s.M.hl, s.M.hw) ? s.f : s.v, M, kl, l); if (s.g && d < 260) this._bij(s.g, M, kl, l); if (AFF[s.M.k]) this._affiche(s.M.k, M, Q[i + 1], Q[i + 3]); this.n++; } }
    for (const m of this.alle) m.n0 = m.count;
  }
  /** na een klap: e = {b hindernis, a richting, v snelheid (m/s)} */
  raak(e) {
    const r = e.b.ref, Q = r.c.o.straat, i = r.s, M = MODEL[Q[i]], c = r.c, x = c.cx * KM + Q[i + 1], y = c.cy * KM - Q[i + 3], z = Q[i + 2], a = Q[i + 4], v = max(1, e.v), st = stof(M.k), o = { M, x, y, z, a, k: [Q[i + 5], Q[i + 6], Q[i + 7]], l: floor(lot(Q[i + 1], Q[i + 3], 7) * 255.99), t: 0, px: Q[i + 1], pz: Q[i + 3], heel: M.k !== 'abri' }; this.vuil = true;
    if (M.buigt && !(v > 13 && M.m < 30 && random() < .45)) { o.th = 0; o.w = min(16, v / M.h * 1.3); o.ba = e.a + R(-.22, .22); o.eind = min(1.53, R(1.05, 1.35) + v * .02); } else { o.b = schop(new Stuiter({ ...M, x, y, z, a }), min(v, 24), e.a, min(1, 260 / M.m + .55)); }
    this.los.push(o); if (this.los.length > 40) this.los.shift(); const W = this.wrak, dx = cos(e.a), dy = sin(e.a); if (!W) return;
    const f = min(1, v / 12), stuk = (k, n, h = .03) => { for (let j = 0; j < n; j++) W.stuk(k, x + R(-M.hl, M.hl), y + R(-M.hw, M.hw), z + R(.2, M.h * .8), dx * v * R(.3, 1.1) + R(-1.6, 1.6), dy * v * R(.3, 1.1) + R(-1.6, 1.6), R(.4, 2.4), null, h); };
    if (st === 'hout') stuk('s_splint', 3 + 7 * f, .02); if (st === 'plastic') stuk('s_zwart2', 1 + 3 * f, .012); if (st === 'glas') { stuk('s_glas0', 7 + 8 * f, .006); stuk('s_glas1', 7 + 8 * f, .006); stuk('s_zwart2', 4, .012); } if (/^(bak_|kliko)/.test(M.k)) stuk('s_afval', 4 + 8 * f, .01);
    if (st === 'blik' && v > 3) for (let j = 0; j < 16 * f; j++) W.vonk(x + R(-.1, .1), y + R(-.1, .1), z + R(.05, .4), dx * R(1, v) + R(-2, 2), dy * R(1, v) + R(-2, 2), R(0, 3), R(.2, .55), 1); if (v > 2) for (let j = 0; j < 4 + 6 * f; j++) W.rook(0, x + R(-.3, .3), y + R(-.3, .3), z + R(.05, .4), dx * R(0, 2) + R(-.7, .7), dy * R(0, 2) + R(-.7, .7), R(.1, .7), R(.5, 1), R(.6, 1.5), .16);
  }
  /** wagens die losse dingen wegduwen: je eigen truck en het verkeer eromheen */
  _wagens() {
    const s = this.sim, P = s.P, L = [], W = s.W, E = W?.mee && W.eigen; if (E) { for (const l of [E.A, E.B]) if (l) L.push([l.ox, l.oy, l.a, l.r0, l.r1, l.hb, l.zg ?? l.z, l.vx, l.vy, l.w]); } else { L.push([P.x, P.y, P.a, -DIM.back, DIM.front, DIM.w, P.z, cos(P.a) * P.v, sin(P.a) * P.v, P.r]); if (P.tr) { const t = P.tr; L.push([t.x, t.y, t.a, -DIM.tBack, DIM.tFront, DIM.w, t.z, cos(t.a) * P.v, sin(t.a) * P.v, t.r || 0]); } }
    for (const v of s.T.V) { if (v.rf || v.wr) continue; const x = v.x, y = v.y; if (!this.los.some(o => { const b = o.b; return b && abs(b.x - x) < 14 && abs(b.y - y) < 14; })) continue; for (const b of s.T.obbs(v)) L.push([b[0], b[1], b[2], b[3], b[4], b[5] ?? WAGENS[v.k]?.w / 2 ?? .9, v.z, cos(v.h) * v.v, sin(v.h) * v.v, 0]); } return L;
  }
  /** losse dingen een stap verder (ook zonder beeld, voor proeven) */
  stap(dt) {
    if (!this.los.length || !this.sim) return; const w = this.w, grond = (x, y, z) => { const g = w.grond(x, y); return g === null || g === undefined || abs(g - z) > 5 ? z : g; }, W = dt > 0 ? this._wagens() : [], P = this.sim.P;
    for (let i = this.los.length - 1; i >= 0; i--) { const o = this.los[i]; o.t += dt; if (hypot((o.b || o).x - P.x, (o.b || o).y - P.y) > 520) { this.los.splice(i, 1); continue; } if (o.b) o.b.stap(dt, grond, W); else if (o.w || o.th < o.eind) { o.w += ((o.eind - o.th) * 260 * (o.th > o.eind ? 1 : 0) - (o.th > o.eind ? 14 : 1.5) * o.w) * dt; o.th += o.w * dt; if (o.th > 1.55) { o.th = 1.55; o.w *= -.2; } if (abs(o.w) < .02 && o.t > .4) { o.w = 0; o.eind = min(o.eind, o.th); } } }
  }
  /** elk beeld. c: plek van de camera, dag: dag van de week, 0 = 's nachts */
  draw(dt, c, dag) {
    if (!this.p || !this.sim) return; const sn = this.sim.obst?.sn || 0; if (this.vuil || dag !== this.dag || sn !== this.sn || hypot(c.x - this.x, c.z - this.z) > 2.5) { this.x = c.x; this.z = c.z; this.dag = dag; this.sn = sn; this.vuil = false; this._verzamel(c); this.nieuw = true; } if (dt > 0) this.stap(dt); if (!this.nieuw && !this.los.length && !this.had) return; this.had = this.los.length > 0; const w = this.w; for (const m of this.alle) m.count = m.n0;
    for (const o of this.los) { const s = this.S[o.M.i]; if (o.b) { const [x, y, z] = o.b.voet(), Q = o.b.R; _b.set(-Q[3], Q[6], -Q[0], w.sx(x), -Q[5], Q[8], -Q[2], z, Q[4], -Q[7], Q[1], w.sz(y), 0, 0, 0, 1); } else { _k.set(-sin(o.ba), 0, -cos(o.ba)); _b.makeRotationAxis(_k, o.th).multiply(stand(0, 0, 0, o.a, 1)).setPosition(w.sx(o.x), o.z, w.sz(o.y)); } const d = hypot(_b.elements[12] - c.x, _b.elements[14] - c.z); if (d > 420) continue; this._bij(d < 60 ? s.f : s.v, _b, o.k, o.l); if (s.g && o.heel) this._bij(s.g, _b, o.k, o.l); if (AFF[o.M.k]) this._affiche(o.M.k, _b, o.px, o.pz); }
    for (const m of this.alle) { const van = this.nieuw ? 0 : m.n0; m.visible = m.count > 0; if (m.count <= van) continue; const G = m.geometry.attributes; for (const a of [m.instanceMatrix, G.iK1, G.iK2, G.iK3, G.iP]) if (a) { a.clearUpdateRanges(); a.addUpdateRange(van * a.itemSize, (m.count - van) * a.itemSize); a.needsUpdate = true; } } this.nieuw = false;
  }
}

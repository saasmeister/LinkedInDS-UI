// Zet het verkeer in beeld: voertuigen, verkeerslichten, matrixborden boven de weg en alles wat op of langs de weg staat.
import * as T from 'three';
import { Kit } from './kit.js';
import { U } from './materials.js';
import { glasStuk } from './deuk.js';
import { geparkeerd } from './wagens.js';
import { gestald, FIETS } from './fietsen.js';
import { SF } from './straat.js';
import { ZONE, VORM } from './wrak.js';
const { cos, sin, hypot, abs, max, PI, tan } = Math, ZN = new Map(Object.entries(ZONE).map(([k, z]) => [z, k])), zoneVan = l => ZN.get(l.zone) || 'auto';

// ---------- losse voorwerpen ----------
const ROOD = [.55, .02, .015], WIT = [.72, .72, .70], ORJ = [.80, .13, .01], HOUT = [.34, .22, .11], GEEL = [.80, .52, .02], ZW = [.015, .015, .017];
const vorm = (pts, z = 0) => { const s = new T.Shape(pts.map(p => new T.Vector2(p[0], p[1]))), g = new T.ShapeGeometry(s); g.rotateY(PI); g.translate(0, 0, -z); return g; }; // voorkant naar -z
const rond = (r, z) => { const g = new T.CircleGeometry(r, 28); g.rotateY(PI); g.translate(0, 0, -z); return g; };
const dri = (r, z) => vorm([[0, r], [-r * .866, -r * .5], [r * .866, -r * .5]], z);
function paal(k, h = 1.55) { k.cyl(.03, h, [0, h / 2, .02], 'METAL', { seg: 8 }); k.box([.62, .06, .42], [0, .03, .02], 'VCOL', { col: ZW }); return k; }
function waarschuwing(k, y = 1.95) { k.geo(dri(.56, .0), [0, y, 0], 'VCOL', { col: ROOD }); k.geo(dri(.41, .006), [0, y, 0], 'VCOL', { col: GEEL }); k.geo(dri(.56, -.012), [0, y, 0], 'METAL'); return k; }
const cijfer = (k, t, x, y, s, z) => { const w = .15 * s, h = .30 * s, d = .055 * s, P = (a, b, c, e) => k.box([a, b, .004], [x + c, y + e, -z], 'VCOL', { col: ZW }); const seg = { 0: 'abcdef', 5: 'afgcd', 7: 'abc', 8: 'abcdefg' }[t]; for (const c of seg) ({ a: () => P(w, d, 0, h / 2), g: () => P(w, d, 0, 0), d: () => P(w, d, 0, -h / 2), f: () => P(d, h / 2 + d, w / 2, h / 4), b: () => P(d, h / 2 + d, -w / 2, h / 4), e: () => P(d, h / 2 + d, w / 2, -h / 4), c: () => P(d, h / 2 + d, -w / 2, -h / 4) })[c](); };
const MAAK = {
  kegel: () => { const k = new Kit(); k.box([.40, .04, .40], [0, .02, 0], 'VCOL', { col: ZW }); k.cyl(.155, .24, [0, .16, 0], 'VCOL', { r2: .115, col: ORJ }); k.cyl(.115, .14, [0, .35, 0], 'REFL', { r2: .092, col: WIT }); k.cyl(.092, .12, [0, .48, 0], 'VCOL', { r2: .072, col: ORJ }); k.cyl(.072, .10, [0, .59, 0], 'REFL', { r2: .055, col: WIT }); k.cyl(.055, .12, [0, .70, 0], 'VCOL', { r2: .035, col: ORJ }); return k; },
  driehoek: () => { const k = new Kit(); k.geo(dri(.27, 0), [0, .19, 0], 'TAIL', { col: ROOD }); k.geo(dri(.15, .006), [0, .19, 0], 'VCOL', { col: ZW }); k.box([.4, .015, .22], [0, .02, .03], 'METAL'); return k; },
  band: () => { const k = new Kit(), g = new T.TorusGeometry(.38, .135, 9, 22); g.rotateX(PI / 2); k.geo(g, [0, .14, 0], 'RUBBER'); return k; },
  pallet: () => { const k = new Kit(); for (let i = 0; i < 7; i++) k.box([.10, .022, 1.2], [-.35 + i * .117, .133, 0], 'VCOL', { col: HOUT }); for (const x of [-.35, 0, .35]) { for (const z of [-.5, 0, .5]) k.box([.10, .09, .14], [x, .067, z], 'VCOL', { col: HOUT.map(c => c * .8) }); k.box([.10, .02, 1.2], [x, .012, 0], 'VCOL', { col: HOUT }); } return k; },
  doos: () => { const k = new Kit(); k.box([.62, .46, .48], [0, .23, 0], 'VCOL', { col: [.36, .22, .10] }); k.box([.63, .465, .06], [0, .23, 0], 'VCOL', { col: [.50, .40, .24] }); return k; },
  ladder: () => { const k = new Kit(); for (const x of [-.2, .2]) k.box([.03, .07, 2.8], [x, .05, 0], 'ALU'); for (let i = 0; i < 10; i++) k.cyl(.016, .4, [0, .05, -1.3 + i * .285], 'ALU', { seg: 6, rot: [0, 0, PI / 2] }); return k; },
  werk: () => { const k = waarschuwing(paal(new Kit())), y = 1.93; k.geo(rond(.042, .012), [.045, y + .13, 0], 'VCOL', { col: ZW }); k.geo(vorm([[-.06, .09], [.02, .10], [.05, .0], [.0, -.03], [.05, -.13], [.0, -.13], [-.06, -.02]], .012), [0, y, 0], 'VCOL', { col: ZW }); k.geo(vorm([[-.09, .02], [-.19, -.13], [-.17, -.14], [-.06, .0]], .012), [0, y, 0], 'VCOL', { col: ZW }); k.geo(vorm([[-.12, -.13], [-.26, -.13], [-.19, -.07]], .012), [0, y, 0], 'VCOL', { col: ZW }); return k; },
  b70: () => { const k = paal(new Kit()); k.geo(rond(.42, 0), [0, 1.95, 0], 'VCOL', { col: ROOD }); k.geo(rond(.33, .005), [0, 1.95, 0], 'REFL', { col: WIT }); k.geo(rond(.42, -.012), [0, 1.95, 0], 'METAL'); cijfer(k, '7', .115, 1.95, 1.05, .012); cijfer(k, '0', -.115, 1.95, 1.05, .012); return k; },
  smalr: () => { const k = waarschuwing(paal(new Kit())), y = 1.9; k.geo(vorm([[.10, .2], [.065, .2], [.065, -.16], [.10, -.16]], .012), [0, y, 0], 'VCOL', { col: ZW }); k.geo(vorm([[-.015, .2], [-.05, .2], [-.05, .06], [-.13, -.05], [-.13, -.16], [-.095, -.16], [-.095, -.06], [-.015, .05]], .012), [0, y, 0], 'VCOL', { col: ZW }); return k; },
  small: () => { const k = waarschuwing(paal(new Kit())), y = 1.9; k.geo(vorm([[-.10, .2], [-.065, .2], [-.065, -.16], [-.10, -.16]].reverse(), .012), [0, y, 0], 'VCOL', { col: ZW }); k.geo(vorm([[.015, .2], [.05, .2], [.05, .06], [.13, -.05], [.13, -.16], [.095, -.16], [.095, -.06], [.015, .05]].reverse(), .012), [0, y, 0], 'VCOL', { col: ZW }); return k; },
  pijlwagen: () => { const k = new Kit(); k.box([1.7, .16, 2.3], [0, .62, 0], 'VCOL', { col: ZW }); for (const s of [1, -1]) k.cyl(.31, .2, [s * .92, .31, .1], 'RUBBER', { rot: [0, 0, PI / 2], seg: 18 }); k.box([.1, .1, 1.3], [0, .55, -1.7], 'METAL'); k.box([2.1, 2.5, .08], [0, 2.15, .9], 'VCOL', { col: GEEL }); for (let i = 0; i < 7; i++) k.box([.3, .22, .01], [-.9 + i * .3, 1.02, .946], 'REFL', { col: i % 2 ? WIT : ROOD }); k.box([1.7, 1.5, .02], [0, 2.32, .945], 'VCOL', { col: ZW }); for (const s of [1, -1]) k.cyl(.07, .12, [s * .85, 3.48, .9], 'ORANGE', { seg: 12 }); return k; },
};
const PIJL = []; for (let i = 0; i < 6; i++) PIJL.push([-.55 + i * .22, 0]); for (let i = 1; i < 4; i++) for (const q of [1, -1]) PIJL.push([-.55 + i * .17, q * i * .17]); // naar links; rechts = gespiegeld

// ---------- matrixborden ----------
const TEG = ['leeg', '50', '70', '80', '90', '100', 'kruis', 'links', 'rechts', 'einde'];
function tegels() {
  const S = 128, c = new OffscreenCanvas(S * TEG.length, S), x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, c.width, S); x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineCap = 'round';
  TEG.forEach((t, i) => { const X = i * S + S / 2, Y = S / 2; x.save(); if (+t) { x.strokeStyle = '#ff2210'; x.lineWidth = 9; x.beginPath(); x.arc(X, Y, 52, 0, 7); x.stroke(); x.fillStyle = '#fff6d8'; x.font = `700 ${t.length > 2 ? 46 : 62}px "Overpass", sans-serif`; x.fillText(t, X, Y + 5); } else if (t === 'kruis') { x.strokeStyle = '#ff1c0c'; x.lineWidth = 15; x.beginPath(); x.moveTo(X - 38, Y - 38); x.lineTo(X + 38, Y + 38); x.moveTo(X + 38, Y - 38); x.lineTo(X - 38, Y + 38); x.stroke(); } else if (t === 'links' || t === 'rechts') { const d = t === 'links' ? -1 : 1; x.strokeStyle = '#fff6d8'; x.lineWidth = 13; x.beginPath(); x.moveTo(X - d * 34, Y - 34); x.lineTo(X + d * 32, Y + 32); x.moveTo(X + d * 34, Y - 12); x.lineTo(X + d * 34, Y + 34); x.lineTo(X - d * 12, Y + 34); x.stroke(); } else if (t === 'einde') { x.strokeStyle = '#fff6d8'; x.lineWidth = 8; x.beginPath(); x.arc(X, Y, 50, 0, 7); for (let k = -1; k < 2; k++) { x.moveTo(X + 30 + k * 13, Y - 30 + k * 13); x.lineTo(X - 30 + k * 13, Y + 30 + k * 13); } x.stroke(); } x.restore(); });
  const d = x.getImageData(0, 0, c.width, S); for (let y = 0; y < S; y++) for (let q = 0; q < c.width; q++) { const k = (y * c.width + q) * 4, r = hypot(q % 4 - 1.5, y % 4 - 1.5) < 1.9 ? 1 : .12; for (let j = 0; j < 3; j++) d.data[k + j] *= r; } x.putImageData(d, 0, 0); const tx = new T.CanvasTexture(c); tx.colorSpace = T.SRGBColorSpace; tx.anisotropy = 8; tx.generateMipmaps = true; tx.minFilter = T.LinearMipmapLinearFilter; return tx;
}

export class View {
  constructor(scene, world, G, traffic, fleet, glows) {
    Object.assign(this, { w: world, G, T: traffic, f: fleet, g: glows }); for (const k in MAAK) { const p = MAAK[k]().part(k); fleet._def(k, p, p, 6, k === 'kegel' ? 130 : 24); }
    const g = new T.InstancedBufferGeometry(), q = new T.PlaneGeometry(1.06, 1.06); g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv); g.setIndex(q.index); this.cap = 160; this.mP = new T.InstancedBufferAttribute(new Float32Array(this.cap * 4), 4).setUsage(T.DynamicDrawUsage); this.mK = new T.InstancedBufferAttribute(new Float32Array(this.cap), 1).setUsage(T.DynamicDrawUsage); g.setAttribute('iP', this.mP); g.setAttribute('iK', this.mK); g.instanceCount = 0;
    this.mu = { uM: { value: tegels() }, uB: { value: 4 } }; const m = new T.ShaderMaterial({ uniforms: this.mu, vertexShader: `attribute vec4 iP; attribute float iK; varying vec2 vU; void main() { vU = vec2((uv.x * .98 + .01 + iK) / ${TEG.length}., uv.y); float c = cos(iP.w), s = sin(iP.w); vec3 p = iP.xyz + vec3(s * position.x, position.y, c * position.x); vec4 v = viewMatrix * vec4(p, 1.); v.xyz *= .9985; gl_Position = projectionMatrix * v; }`, fragmentShader: 'uniform sampler2D uM; uniform float uB; varying vec2 vU; void main() { gl_FragColor = vec4(texture2D(uM, vU).rgb * uB, 0.); }', side: T.DoubleSide });
    this.mm = new T.Mesh(g, m); this.mm.frustumCulled = false; this.mm.renderOrder = 4; scene.add(this.mm); this.mt = 0; this.li = new Map(); this.kop = null;
  }
  /** nieuw blok geladen of weggehaald */
  chunk(c, on) { if (!on) { this.li.delete(c); return; } const L = []; for (const l of c.o.lights || []) { const F = this.G.feats.get(l.e) || []; let b = null; for (const f of F) if (f.type === 0 && f.dir === l.d && (!b || abs(f.s - l.s) < abs(b.s - l.s))) b = f; if (b) L.push([l, b]); } if (L.length) this.li.set(c, L); this.mt = 0; }
  /** wat staat er op een matrixbord op weg e, meter s, strook i? */
  _bord(e, s, i, n) {
    const T0 = this.T, G = this.G; let k = 0; const D = 1500; let ee = e, ss = s, L = 0; if (T0.spook && T0.spook.e === e && T0.spook.s > s) return i >= n - 1 ? 6 : 1;
    for (let q = 0; q < 24 && L < D; q++) { const X = T0.dicht.get(ee), Z = T0.zones.get(ee); if (X) for (const x of X) { const a = L + x.s0 - ss; if (x.s1 > ss && a < 700) { if (x.lanes.includes(i)) return a < 160 ? 6 : x.dir > 0 ? 7 : 8; k = max(k, a < 330 ? 20 : 10); } } if (Z) for (const z of Z) { if (z.d < 0 || z.s1 < ss) continue; const a = L + z.s0 - ss, v = z.v * 3.6; if (a < 0) k = max(k, z.golf ? 30 : 20); else if (a < 500) k = max(k, z.golf ? 25 : 20); else if (a < 1100) k = max(k, v < 60 ? 20 : 10); } L += G.len[ee] - ss; const c = G.cont(ee, 1, true); if (c < 0 || c & 1) break; ee = c >> 1; ss = 0; } return k >= 25 ? 1 : k >= 20 ? 2 : k >= 10 ? 4 : 0;
  }
  _matrix() { const w = this.w; let n = 0; const Pp = this.mP.array, K = this.mK.array; for (const c of w.ch.values()) for (const g of c.o.gantries || []) for (let i = 0; i < g.p.length && n < this.cap; i++) { const k = this._bord(g.e, g.s, i, g.p.length); if (!k) continue; const p = g.p[i]; Pp.set([p[0] + c.ox, p[1], p[2] + c.oz, g.a], n * 4); K[n++] = k; } this.mm.geometry.instanceCount = n; this.mm.visible = n > 0; this.mP.needsUpdate = this.mK.needsUpdate = true; }
  /** opleggers aan het dok, showtrucks bij de dealer en losse opleggers van de speler */
  _park(cam, los) {
    const w = this.w, f = this.f, V = this.voor, ver = w.q.stil;
    for (const c of w.ch.values()) { const L = c.o.park; if (c.lod || !L?.length) continue; if (hypot(max(c.ox - cam.x, 0, cam.x - c.ox - 1000), max(c.oz - 1000 - cam.z, 0, cam.z - c.oz)) > 420) continue; for (const q of L) { if (q.weg) continue; const x = q.x + c.ox, z = q.z + c.oz; const dx = x - cam.x, dz = z - cam.z, af = hypot(dx, dz); if (af > (q.dicht ? ver : 480) || q.dicht && V && dx * V[0] + dz * V[1] < -70) continue; const G = q.b_ ||= geparkeerd(q); f.add({ k: G.k, x: x + cos(q.a) * G.u, y: q.y + .02, z: z - sin(q.a) * G.u, a: q.a, p: q.p || 0, stil: q.dicht, c: G.c, seed: G.seed, liv: G.liv, li: 0 }); } }
    for (const l of los || []) f.add({ k: l.k, x: l.x - w.o.x, y: l.z + .01, z: w.o.y - l.y, a: l.a, p: l.p, c: [.35, .36, .38], seed: l.seed ?? .9, liv: l.liv ?? 0, li: 0 });
  }
  /** geparkeerde fietsen, tot zo'n tachtig meter */
  _stalling(cam) {
    const w = this.w, f = this.f, V = this.voor, ver = 60 + 40 * w.q.klein / 320; for (const c of w.ch.values()) { const Q = c.o.fiets; if (c.lod || !Q || hypot(max(c.ox - cam.x, 0, cam.x - c.ox - 1000), max(c.oz - 1000 - cam.z, 0, cam.z - c.oz)) > ver) continue; const B = c.stal ||= []; for (let i = 0, j = 0; i < Q.length; i += SF, j++) { const x = Q[i] + c.ox, z = Q[i + 2] + c.oz, dx = x - cam.x, dz = z - cam.z, d = hypot(dx, dz); if (d > ver || c.fw?.has(i) || V && dx * V[0] + dz * V[1] < -26) continue; const b = B[j] ||= gestald(Q[i + 5]), los = !Q[i + 4]; f.add({ k: b.fm, x, y: Q[i + 1], z, a: Q[i + 3], r: los ? .07 : Q[i + 4], c: b.kl, seed: b.seed, liv: FIETS[b.fm].vast ? 0 : b.lift, ind: b.sp | (los ? 4 : 0), li: 0, d: 0, st: los ? b.st : b.st * .4, bl: b.bl }); } }
  }
  /** een aangereden wagen: gedeukt, scheef of op zijn kant. Lampen knipperen als hij stilstaat */
  _wrak(v) {
    const w = this.w, zet = (l, b, k, liv, seed, id) => this.f.add({ id, v: v.v, k, x: b.x - w.o.x, y: b.z, z: w.o.y - b.y, a: b.a, p: b.p, r: b.r, c: v.c, seed, liv, br: l.rem > .5 && l.snel > .5 ? 1 : 0, ind: 3, li: l.om || l.dv > 14 ? 0 : v.li, d: v.dd, st: v.mt ? 0 : v.st, dirt: v.dirt, D: l.deuk, zone: zoneVan(l), glas: glasStuk(l.deuk, l.dv, l.om) }); if (v.wb) zet(v.wr, v.wb, v.k, v.liv, v.seed, v); if (v.wr2 && v.wb2) zet(v.wr2, v.wb2, v.tk, v.liv, v.art ? v.tseed : v.seed, v.ta_ ||= {});
  }
  /** alles toevoegen voor dit beeld; tussen fleet.begin() en fleet.end() aanroepen */
  draw(dt, cam, licht, los) {
    this._park(cam, los); this._stalling(cam);
    const w = this.w, f = this.f, g = this.g, t = this.T, sx = x => x - w.o.x, sz = y => w.o.y - y;
    for (const v of t.W?.gp || []) this._wrak(v); for (const v of t.V) { if (v.rf) continue; /* fietsers: volkbeeld.js */ const bl = v.zw === 1 ? 1 : v.zw === 2 ? -1 : 0, tow = v.tk && !v.art; if (v.wr) { this._wrak(v); continue; } f.add({ D: v.deuk, zone: v.deuk ? (VORM[v.k] || VORM.hatch)[4] : '', k: v.k, x: sx(v.x), y: v.z, z: sz(v.y), a: v.h, p: v.p, r: v.rl, c: v.c, seed: v.seed, liv: v.liv, br: v.br, ind: v.ind, li: v.li, d: v.dd, st: v.mt ? 0 : v.st, dirt: v.dirt, bl, id: v, v: v.v }); if (v.art) f.add({ bl: v.tk === 'berg' ? -1 : 0, id: v.ta_ ||= {}, v: v.v, k: v.tk, x: sx(v.x + cos(v.h) * v.KP), y: v.z + tan(v.p) * v.KP, z: sz(v.y + sin(v.h) * v.KP), a: v.ta, p: v.tp, c: v.c, seed: v.tseed, liv: v.liv, br: v.br, ind: v.ind, li: v.li, d: v.dd, dirt: v.dirt }); else if (tow) f.add({ id: v.ta_ ||= {}, v: v.v, k: v.tk, x: sx(v.ax), y: v.z, z: sz(v.ay), a: v.ta, p: v.tp, br: v.br, ind: v.ind, li: v.li, d: v.dd, seed: v.seed }); }
    const E = t.E; if (E) for (const p of E.props) { if (p.weg) continue; f.add({ k: p.k, x: sx(p.x), y: p.z, z: sz(p.y), a: p.a, r: p.om || 0, li: p.k === 'pijlwagen' ? 1 : 0, bl: p.k === 'pijlwagen' ? -1 : 0 }); if (p.k === 'pijlwagen' && (U.uT.value * 1.3) % 1 < .62) { const m = p.dir === 2 ? 1 : -1, c = cos(p.a), s = sin(p.a), B = licht * 3.2; for (const [u, h] of PIJL) { const lat = -m * u * -1, X = p.x - c * .97 + s * lat, Y = p.y - s * .97 - c * lat; g.add(sx(X), p.z + 2.32 + h, sz(Y), .075, B * 1.5, B * .72, B * .04, 1); } } }
    // verkeerslichten
    const B = licht * 2.3 + .35; this.kop = null; for (const [c, L] of this.li) { if (c.lod) continue; if (hypot(max(c.ox - cam.x, 0, cam.x - c.ox - 1000), max(c.oz - 1000 - cam.z, 0, cam.z - c.oz)) > 750) continue; for (const [l, q] of L) { const st = t.li.state(q, t.t)[0], x = l.x + c.ox, z = l.z + c.oz, d = hypot(x - cam.x, z - cam.z); if (d > 900) continue; const fc = (cam.x - x) * -cos(l.a) + (cam.z - z) * sin(l.a); if (fc < 0) continue; const y = l.y + [.16, .49, .82][st], C = [[.05, 1, .42], [1.2, .52, .02], [1.3, .05, .02]][st]; g.add(x, y, z, .105, C[0] * B, C[1] * B, C[2] * B, 1); if (d > 25) g.add(x, y, z, .30, C[0] * B * .5, C[1] * B * .5, C[2] * B * .5, 0); } }
    this.mu.uB.value = licht * 1.6 + .25; if ((this.mt -= dt) <= 0) { this.mt = 1.2; this._matrix(); }
  }
  /** het nulpunt van de wereld is verschoven */
  shift() { this._matrix(); }
}

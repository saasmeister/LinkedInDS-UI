// De garage, het bandencentrum en de wasstraat in beeld. De hal waar je bij in de buurt bent is tot in de hoeken uitgewerkt, met licht
// dat vooraf is uitgerekend (tools/blender/hallicht.py). Alle andere hallen in de verte zijn een eenvoudige doos.
import * as T from 'three';
import { U, halMat, stukMat, stukGlas } from './materials.js';
import { BASIS } from './grondmat.js';
import { spiegelt } from './omring.js';
import { inst, plek, kleur, leesModel } from './straatbeeld.js';
import { HAL, brandOf, servBrand } from './poi.js';
const { min, max, abs, sin, cos, hypot, PI, round } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v, glad = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const rgb = ([r, g, b]) => r << 16 | g << 8 | b, hex = s => { const n = parseInt(s.length === 4 ? s[1] + s[1] + s[2] + s[2] + s[3] + s[3] : s.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; }, licht = c => c[0] * .3 + c[1] * .59 + c[2] * .11;
/** hart van de rijbaan en de geleiders van een deur, in de assen van de hal (x van de weg af, y vooruit, z omhoog) */
export const BX = HAL.BAAN - HAL.V;
const YR = 15.94, ZR = 4.88, R = .33, BOOG = R * PI / 2, P = .6, OPEN = 4.92, VER = 3200;
const _m = new T.Matrix4(), _x = new T.Vector3(), _y = new T.Vector3(), _z = new T.Vector3(), _p = new T.Vector3();
/** plek op de geleider, p meter vanaf de vloer: [hoe ver naar binnen, hoogte] */
const rail = p => p <= ZR ? [0, p] : p < ZR + BOOG ? [R * (1 - cos((p - ZR) / R)), ZR + R * sin((p - ZR) / R)] : [R + p - ZR - BOOG, ZR + R];

export class HalBeeld {
  constructor(scene, w, q) { Object.assign(this, { scene, w, q, ver: [], tik: 0, q0: null }); this.groep = new T.Group(); this.groep.matrixAutoUpdate = false; this.groep.visible = false; scene.add(this.groep); w.onShift(() => { this.tik = 0; }); }
  async laad(url) {
    const b = await fetch(url).then(r => { if (!r.ok) throw new Error(`Bestand hal.bin ontbreekt (${r.status})`); return r.arrayBuffer(); }), n = new DataView(b).getUint32(4, true), kop = this.kop = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 8, n))), o = 8 + n, geo = (k, z = 'v') => leesModel(b, o, kop[k][z] || kop[k].v, Uint32Array), mat = this.mat = stukMat(BASIS, true); this.glas = stukGlas();
    // de twee gebouwen: elk met zijn eigen licht
    this.H = {}; for (const k of ['garage', 'was']) {
      const h = kop[k].v, g = geo(k), mk = g.attributes.mk.array, B = new Uint8Array(b, o + h.b, h.n); for (let i = 0; i < h.n; i++) mk[4 * i + 2] = B[i] > 127 ? 1 : 0; g.setAttribute('li', new T.BufferAttribute(new Uint8Array(b, o + h.l, 4 * h.n), 4, true));
      const u = { uLiS: { value: new T.Vector4(...h.schaal) }, uK1: { value: new T.Color() }, uK2: { value: new T.Color() } }, m = spiegelt(new T.Mesh(g, halMat(BASIS, u))); m.receiveShadow = true; m.matrixAutoUpdate = false; m.visible = false; this.groep.add(m);
      const z = new T.Mesh(geo(k + '_zon'), this.zm ||= new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: T.DoubleSide })); z.castShadow = true; z.matrixAutoUpdate = false; z.visible = false; this.groep.add(z); this.H[k] = { m, z, u, led: h.led, T: h.tabel };
    }
    const los = (k, n, mt = mat, z = 'v') => { const m = inst(geo(k, z), mt, n); this.groep.add(m); return m; }; this.D = { ruit: los('garage_ruit', 1, this.glas), paneel: los('paneel', 14), paneelr: los('paneelr', 2), portaal: los('portaal', 1), zijborstel: los('zijborstel', 2), dakborstel: los('dakborstel', 1), dakarm: los('dakarm', 1), droogbalk: los('droogbalk', 1), seinlamp: los('seinlamp', 2), looplamp: los('looplamp', 2), slagmoer: los('slagmoer', 1), klembord: los('klembord', 1), vulpistool: los('vulpistool', 1) }; this.D.ruit.castShadow = false; this.D.ruit.renderOrder = 2; for (const k of ['paneel', 'paneelr', 'portaal']) spiegelt(this.D[k]);
    this.V = { garage: inst(geo('garage_ver'), mat, 16), was: inst(geo('was_ver'), mat, 16) }; for (const m of Object.values(this.V)) { spiegelt(m); this.scene.add(m); } this._bord(); return this;
  }
  /** lichtkrant naast de uitrit: hoe ver nog, stop, of rijden */
  _bord() { const c = this.bc = document.createElement('canvas'); c.width = 512; c.height = 160; const t = this.bt = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; const m = this.bm = new T.Mesh(new T.PlaneGeometry(1.44, .45), new T.MeshBasicMaterial({ map: t, transparent: true, blending: T.NoBlending, opacity: 0, toneMapped: false, fog: false })); m.matrixAutoUpdate = false; m.renderOrder = -1; this.groep.add(m); this.bs = null; }
  _krant(a, b, k) { const s = a + '|' + b + k; if (s === this.bs) return; this.bs = s; const c = this.bc, x = c.getContext('2d'), kl = { r: '#ff3a1c', g: '#46ff63', a: '#ffb12b' }[k]; x.fillStyle = '#060606'; x.fillRect(0, 0, 512, 160); x.fillStyle = kl; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '800 78px Overpass, sans-serif'; x.fillText(a, 256, b ? 56 : 86, 490); if (b) { x.font = '600 46px Overpass, sans-serif'; x.fillText(b, 256, 122, 490); } x.fillStyle = '#060606'; for (let i = 0; i < 512; i += 5) x.fillRect(i, 0, 1.6, 160); for (let i = 0; i < 160; i += 5) x.fillRect(0, i, 512, 1.6); this.bt.needsUpdate = true; }
  koppel(sim) { this.sim = sim; this.tik = 0; this.q0 = null; }
  /** kleuren van gevel en band: de band in de huiskleur, of de letterkleur als de huiskleur bijna wit is */
  _kleur(q) { const [bg, fg] = brandOf(servBrand(q.t, q.p)), C = hex(bg), F = hex(fg); return [q.t === 'm' ? [92, 97, 102] : [206, 210, 213], licht(C) > 205 ? licht(F) > 205 ? [60, 66, 72] : F : C]; }
  /** stand van de hal in de wereld van het beeld */
  _stand(q, m) { const B = this.sim.pk.bay(q), w = this.w, u = HAL.U, v = HAL.V; return m.set(B.rx, 0, -B.tx, w.sx(B.x + B.tx * u + B.rx * v), 0, 1, -B.su, B.z + B.su * u - .02, -B.ry, 0, B.ty, w.sz(B.y + B.ty * u + B.ry * v), 0, 0, 0, 1); }
  /** alle hallen in de verte */
  _alle(c) {
    const V = this.V, w = this.w, H = this.sim.hal.q; for (const m of Object.values(V)) m.count = 0; for (const q of this.sim.pk.S) { if (q.t === 'v' || q === H) continue; const d = hypot(w.sx(q.x) - c.x, w.sz(q.y) - c.z); if (d > VER) continue; const m = V[q.t === 'w' ? 'was' : 'garage'], i = plek(m), G = m.geometry.attributes, [a, b] = this._kleur(q); this._stand(q, _m).toArray(m.instanceMatrix.array, 16 * i); kleur(G.iK1.array, i, rgb(a), 99); kleur(G.iK2.array, i, rgb(b), 99); kleur(G.iK3.array, i, rgb(b), 99); }
    for (const m of Object.values(V)) { m.visible = m.count > 0; m.instanceMatrix.needsUpdate = true; for (const k of ['iK1', 'iK2', 'iK3']) m.geometry.attributes[k].needsUpdate = true; }
  }
  /** los deel op zijn plek, in de assen van de hal; a = draaiing om de staande as */
  _zet(k, i, x, y, z, a = 0, kl = null) { const m = this.D[k]; m.count = max(m.count, i + 1); m.visible = true; _m.makeRotationY(a).setPosition(x, z, -y); this._los(m, i, _m, kl); }
  _los(m, i, M, kl) { M.toArray(m.instanceMatrix.array, 16 * i); m.instanceMatrix.needsUpdate = true; const G = m.geometry.attributes, K = kl || this.kl; for (const [j, k] of [[0, 'iK1'], [1, 'iK2'], [2, 'iK3']]) { const c = K[j] ?? K[1]; if ((G[k].array[4 * i] << 16 | G[k].array[4 * i + 1] << 8 | G[k].array[4 * i + 2]) !== c || !G[k].array[4 * i + 3]) { kleur(G[k].array, i, c, 128); G[k].needsUpdate = true; } } }
  /** een deur: acht panelen op de geleiders. k = 1 uitrit, -1 inrit; o = 0 dicht, 1 open */
  _deur(k, o) {
    const s = o * OPEN; for (let i = 0; i < 8; i++) { const [a0, h0] = rail(i * P + s), [a1, h1] = rail(i * P + s + .597); _p.set(BX, h0, -k * (YR - a0)); _y.set(0, h1 - h0, k * (a1 - a0)).normalize(); _x.set(k, 0, 0); _z.crossVectors(_x, _y); _m.makeBasis(_x, _y, _z).setPosition(_p); const m = i === 2 ? this.D.paneelr : this.D.paneel, n = (k > 0 ? 0 : 1) * (i === 2 ? 1 : 7) + (i === 2 ? 0 : i > 2 ? i - 1 : i); m.count = max(m.count, n + 1); m.visible = true; this._los(m, n, _m); }
  }
  /** 0-1: is deze plek (wereld van het beeld) binnen in de hal waar je bij bent? */
  binnen(x, y, z) { if (!this.groep.visible) return 0; const e = this.inv.elements, X = e[0] * x + e[4] * y + e[8] * z + e[12], Y = e[1] * x + e[5] * y + e[9] * z + e[13], Z = e[2] * x + e[6] * y + e[10] * z + e[14]; return glad(16.4, 14.6, abs(Z)) * glad(9.2, 8.8, abs(X)) * glad(7.4, 6.9, Y); }
  /** elk beeld. cam: plek van de camera, sky: voor het daglicht */
  draw(dt, cam, sky) {
    const sim = this.sim, H = sim?.hal, L = U.uHalL.value; if (!this.H || !H) { L.w = 0; return; } if ((this.tik -= dt) <= 0 || H.q !== this.q0) { this.tik = 1; if (H.q !== this.q0) { this.q0 = H.q; this._nieuw(H.q); } this._alle(cam); } const G = this.groep; G.visible = !!H.q; if (!H.q) { L.w = 0; return; }
    this._stand(H.q, G.matrix); G.matrixWorld.copy(G.matrix); G.matrixWorldNeedsUpdate = true; const inv = this.inv ||= new T.Matrix4(); inv.copy(G.matrix).invert(); U.uHalM.value.copy(inv);
    for (const m of Object.values(this.D)) { m.count = 0; m.visible = false; } const was = H.q.t === 'w', h = this.H[was ? 'was' : 'garage']; this._deur(-1, H.deur[0]); this._deur(1, H.deur[1]); if (!was) this._zet('ruit', 0, 0, 0, 0);
    const Z = (i, k) => H.licht[i] ? k ? 0x2bff5a : 0x220303 : k ? 0x04210a : 0xff2412; this._zet('seinlamp', 0, BX - 2.86, -16.36, 2.55, PI, [Z(0, 0), Z(0, 1)]); this._zet('seinlamp', 1, BX - 2.75, 15.72, 3.05, PI, [Z(1, 0), Z(1, 1)]); this.bm.matrix.makeTranslation(BX - 3.72, 3.05, -15.80); this.bm.matrixWorldNeedsUpdate = true;
    const r = H.rest; if (H.werk) this._krant(H.werk.krant || 'WACHT', H.werk.sub || '', 'r'); else if (H.klaar) this._krant('RIJ DOOR', 'goede reis', 'g'); else if (!H.in) this._krant('RIJ DOOR', '', 'g'); else if (r > .45) this._krant('RIJ DOOR', `nog ${r < 10 ? (round(r * 2) / 2).toFixed(1).replace('.', ',') : round(r)} m`, r < 2.5 ? 'a' : 'g'); else if (r > -1.4) this._krant('STOP', 'handrem erop', 'r'); else this._krant('TERUG', `${round(-r)} m`, 'a');
    if (was) this._was(H.was);
    // licht: lampen van binnen, daglicht door de ramen en de open deuren. Allebei lichter dan in het echt (zo'n 5000 lux in plaats van 900), want naast het daglicht buiten zou je binnen anders bijna niets zien
    const E = sky.Ed, k = max(sky.dir.y, 0) * sky.sun.intensity, hl = 1 - min(1, sky.w.cov), b = E / PI; L.set(.330, .318, .294, 1); U.uHalB.value.set(was ? -7.8 : -9, was ? -1.2 : 9, was ? 5.9 : 7, was ? 2 : 1); U.uHalD.value.set(H.deur[0], H.deur[1], 1.9 + .66 * min(6, k / max(E, 1e-4)), h.led * .36); U.uHalS.value.set(b * (.95 - .25 * hl), b, b * (1.06 + .5 * hl));
  }
  _nieuw(q) {
    const w = q?.t === 'w'; for (const [k, h] of Object.entries(this.H)) h.m.visible = h.z.visible = !!q && (k === 'was') === !!w; if (!q) return; const [a, b] = this._kleur(q), h = this.H[w ? 'was' : 'garage']; this.kl = [rgb(a), rgb(b), rgb(b)]; h.u.uK1.value.setRGB(...a.map(v => v / 255)); h.u.uK2.value.setRGB(...b.map(v => v / 255)); const t = U.uHalT.value; for (let i = 0; i < 30; i++) t[i].fromArray(h.T, i * 4 < h.T.length ? i * 4 : 0);
  }
  /** vulpistool in de tank bij de pomp. B: assen van de truck, O: plek, f: richting van de tuit, u: bovenkant */
  pistool(B, O, f, u) { const m = this.pi ||= (() => { const p = inst(this.D.vulpistool.geometry.clone(), this.mat, 1); this.scene.add(p); return p; })(), s = [f[1] * u[2] - f[2] * u[1], f[2] * u[0] - f[0] * u[2], f[0] * u[1] - f[1] * u[0]]; _m.set(s[0], u[0], -f[0], O[0], s[2], u[2], -f[2], O[2], -s[1], -u[1], f[1], -O[1], 0, 0, 0, 1).premultiply(B); this.kl ||= [0x2b2d30, 0xc8102e, 0xc8102e]; this._los(m, 0, _m); m.count = 1; m.visible = true; if (this.sl) { this.sl.matrix.copy(B); this.sl.matrixWorldNeedsUpdate = true; this.sl.visible = true; } }
  /** rubberen slang door de punten P (assen van de truck), of null om hem en het pistool weg te halen */
  slang(P) {
    if (this.sl) { this.scene.remove(this.sl); this.sl.geometry.dispose(); this.sl = null; } if (!P) { if (this.pi) this.pi.visible = false; return; }
    const g = new T.TubeGeometry(new T.CatmullRomCurve3(P.map(p => new T.Vector3(p[0], p[2], -p[1])), false, 'centripetal'), 60, .0155, 9), n = g.attributes.position.count, N = g.attributes.normal, D = this.D.vulpistool.geometry.attributes, nor = new Int8Array(4 * n), col = new Uint8Array(4 * n), mk = new Uint8Array(4 * n); for (let i = 0; i < n; i++) { nor[4 * i] = N.getX(i) * 127; nor[4 * i + 1] = N.getY(i) * 127; nor[4 * i + 2] = N.getZ(i) * 127; for (let k = 0; k < 4; k++) { col[4 * i + k] = D.col.array[k]; mk[4 * i + k] = D.mk.array[k]; } } g.setAttribute('normal', new T.BufferAttribute(nor, 4, true)); g.setAttribute('col', new T.BufferAttribute(col, 4, true)); g.setAttribute('mk', new T.BufferAttribute(mk, 4)); g.deleteAttribute('uv'); const m = this.sl = inst(g, this.mat, 1); this._los(m, 0, new T.Matrix4()); m.count = 1; m.visible = true; this.scene.add(m);
  }
  /** wasportaal: y = plek langs de baan, zij = hoe ver de staande borstels naar het midden komen, dak = hoogte van de liggende borstel, rol = draaiing */
  _was(s) { const { y = 8.9, zij = 0, dak = 4.62, rol = 0, balk = 4.4 } = s || {}; this._zet('portaal', 0, BX, y, 0); for (const k of [-1, 1]) this._zet('zijborstel', k > 0 ? 1 : 0, BX + k * (2.15 - zij), y + k * .42, .12, k * rol); this._zet('dakarm', 0, BX, y, dak); _m.makeRotationX(rol * .8).setPosition(BX, dak, -y); this.D.dakborstel.count = 1; this.D.dakborstel.visible = true; this._los(this.D.dakborstel, 0, _m); this._zet('droogbalk', 0, BX, y + .6, balk); }
}

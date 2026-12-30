// Laadt Nederland in blokken van 1 km rond de truck. Dichtbij alle details, verder weg een eenvoudige versie.
// Het nulpunt schuift mee, zodat de grafische kaart nooit met grote getallen hoeft te rekenen.
import * as T from 'three';
import { spiegelt } from './omring.js';
import { solidMat, glasMat, signMat, wireMat, rotorGeo, rotorMat, surface } from './materials.js';
import { grondMat, landMat, waterMat, roadMat, streepMat, BASIS } from './grondmat.js';
import { gevelMat } from './gevel.js';
import { haagGeo, haagKernMat, haagBladMat } from './haagmat.js';
import { Vloer } from './vlak.js';
import { Trees, farTreeGeo } from './trees.js';
import { Bodem, Gras } from './gras.js';

const KM = 1000, key = (x, y) => x * 4096 + y;
const at = (a, n, norm = false) => new T.BufferAttribute(a, n, norm);

/** gevels en daken: elke hoek van een muurvak weet welke opening erin zit. Het vierde getal van de normaal (ex) zegt welk metselwerk en welke raamdorpels een huis heeft */
const gevelGeo = s => { const g = new T.BufferGeometry(), nb = new T.InterleavedBuffer(s.nor, 4); g.setAttribute('normal', new T.InterleavedBufferAttribute(nb, 3, 0, true)); g.setAttribute('ex', new T.InterleavedBufferAttribute(nb, 1, 3, true)); for (const [n, a, k, norm] of [['position', s.pos, 3], ['u', s.u, 2], ['op', s.op, 4], ['rp', s.rp, 2], ['st', s.st, 4], ['kl', s.kl, 4, true]]) g.setAttribute(n, at(a, k, norm)); g.setIndex(at(s.idx, 1)); return g; };

export class World {
  constructor({ renderer, scene, base, q, firm, graph, overview, onCams }) {
    Object.assign(this, { r: renderer, scene, base, q, g: graph, ov: overview }); this.o = { x: 0, y: 0 }; this.ch = new Map(); this.job = new Map(); this.wait = new Set(); this.inbox = []; this.id = 0; this.shiftCb = []; this.dirty = true; this.pool = { land: [], water: [], sign: [] }; this.none = new Set(); this.w = [];
    this.m = { grond: grondMat(), meer: waterMat(false), road: roadMat(), streep: streepMat(), solid: solidMat(BASIS), glas: glasMat(), gevel: gevelMat(), haag: haagKernMat(), haagblad: haagBladMat(), wire: wireMat(), rotor: rotorMat(), bord: signMat() }; this.rg = rotorGeo(); this.trees = new Trees(renderer, scene, q); this.gras = new Gras(scene, q); this.bodem = new Bodem(renderer); this.bodem.gras = this.gras.aan;
    this.ready = Promise.all([0, 1].map(i => new Promise((ok, no) => { const w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }); this.w.push(w); w.busy = 0; w.onerror = e => no(new Error('Wereldbouwer start niet: ' + (e.message || 'onbekende fout'))); w.onmessage = ({ data: d }) => { if (d.t === 'ready') { if (d.vel) { const t = this._tex(d.vel); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; this.m.bord.userData.u.uMap.value = t; } if (d.cams) onCams?.(d.cams, d.traj); ok(); } else if (d.t === 'err' && !d.id) no(new Error(d.m)); else this._got(w, d); }; w.postMessage({ t: 'init', base, firm, cams: i === 0 }); })));
    this.far = this._far();
  }
  setQuality(q) { this.q = q; this.trees.setQuality(q); this.gras.setQuality(q); this.bodem.gras = this.gras.aan; this.bodem.vuil = true; }
  firm(n) { for (const w of this.w) w.postMessage({ t: 'firm', firm: n }); for (const c of this.ch.values()) c.old = true; }
  sx(x) { return x - this.o.x; } sz(y) { return this.o.y - y; }
  onShift(f) { this.shiftCb.push(f); }
  /** nulpunt verplaatsen in stappen van 1 km */
  recenter(x, y, force) { if (!force && Math.abs(x - this.o.x) < 1400 && Math.abs(y - this.o.y) < 1400) return false; const n = { x: Math.round(x / KM) * KM, y: Math.round(y / KM) * KM }, dx = this.o.x - n.x, dz = n.y - this.o.y; this.o = n; for (const c of this.ch.values()) this._place(c); this.dirty = true; for (const f of this.shiftCb) f(dx, dz); this.far.t = 1e9; return true; }
  _place(c) { c.ox = c.cx * KM - this.o.x; c.oz = this.o.y - c.cy * KM; c.g.position.set(c.ox, 0, c.oz); c.g.updateMatrixWorld(true); }
  _got(w, d) { w.busy--; const j = this.job.get(d.id); this.job.delete(d.id); if (!j) return; if (d.t === 'err') { if (!/ontbreekt/.test(d.m)) console.warn('blok', j.cx, j.cy, d.m); this.none.add(key(j.cx, j.cy)); this.wait.delete(key(j.cx, j.cy)); return; } this.inbox.push({ ...j, o: d.o }); }
  /** x,y in RD; vx,vy om vooruit te kijken */
  update(x, y, vx, vy, camS, instant) {
    this.recenter(x, y); const R0 = this.q.lod0, R1 = this.q.lod1, px = x + vx * 9, py = y + vy * 9; const dist = (cx, cy, X, Y) => Math.hypot(Math.max(cx * KM - X, 0, X - cx * KM - KM), Math.max(cy * KM - Y, 0, Y - cy * KM - KM));
    // binnengekomen blokken plaatsen: hooguit één per beeld
    for (let n = instant ? 99 : 1; n > 0 && this.inbox.length; n--) { const j = this.inbox.shift(), k = key(j.cx, j.cy); this.wait.delete(k); this._drop(this.ch.get(k)); this._make(j); }
    if ((this.tick = (this.tick || 0) + 1) % 6 === 1 || instant) { const need = [], cx0 = Math.floor(x / KM), cy0 = Math.floor(y / KM), n = Math.ceil(R1 / KM); for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) { const cx = cx0 + i, cy = cy0 + j, k = key(cx, cy), d = Math.min(dist(cx, cy, x, y), dist(cx, cy, px, py)); if (d > R1 || this.none.has(k)) continue; const c = this.ch.get(k), lod = d < R0 ? 0 : c && c.lod === 0 && d < R0 + 350 ? 0 : 1; if (c && c.lod === lod && !c.old) continue; if (this.wait.has(k)) continue; need.push({ cx, cy, lod, d: d + (c ? 700 : 0) - (lod ? 0 : 900) }); }
      need.sort((a, b) => a.d - b.d); this.need = need.length; for (const q of need) { const w = this.w[0].busy <= this.w[1].busy ? this.w[0] : this.w[1]; if (w.busy > (instant ? 3 : 1)) break; w.busy++; const id = ++this.id; this.job.set(id, q); this.wait.add(key(q.cx, q.cy)); w.postMessage({ t: 'chunk', id, cx: q.cx, cy: q.cy, lod: q.lod }); }
      for (const [k, c] of this.ch) if (dist(c.cx, c.cy, x, y) > R1 + 900) { this._drop(c); this.ch.delete(k); } }
    // goten, pijpen en schoorstenen alleen dichtbij tekenen
    if (this.tick % 10 === 1 || instant) { const X = this.sx(x), Z = this.sz(y); for (const c of this.ch.values()) for (const [L, R] of [[c.klein, this.q.klein], [c.blad, this.q.klein * .4]]) if (L) for (const m of L) { const b = m.geometry.boundingSphere; m.visible = Math.hypot(b.center.x + c.ox - X, b.center.z + c.oz - Z) - b.radius < R; }
      for (const c of this.ch.values()) for (const m of c.vast || []) { const g = m.geometry, b = g.boundingSphere; g.drawRange.count = m.userData.n[Math.hypot(b.center.x + c.ox - X, b.center.z + c.oz - Z) - b.radius < this.q.klein * .6 ? 1 : 0]; }
      for (const c of this.ch.values()) for (const m of c.gevels || []) { const b = m.geometry.boundingSphere; if (Math.hypot(b.center.x + c.ox - X, b.center.z + c.oz - Z) - b.radius < (c.lod ? 0 : 70)) spiegelt(m); else m.layers.set(0); } let st = 0; for (const c of this.ch.values()) if (!c.lod) for (const m of c.gevels || []) st += m.geometry.index.count; this.stad = Math.min(1, st / 1.8e6); }
    this.trees.update(camS, this._near(), this.dirty); this.bodem.update(camS, this.gras.vx, this.gras.vz, this.dirty); this.dirty = false; if ((this.far.t += 1) > 40 && Math.hypot(x - this.far.x, y - this.far.y) > 2500 || this.far.t > 1e8) this._farUpdate(x, y);
  }
  /** hoogte en soort van de grond (RD, meters) uit het geladen net; null als dat stuk er niet is */
  grond(x, y) { const c = this.ch.get(key(Math.floor(x / KM), Math.floor(y / KM))), V = c?.vloer; if (!V) return null; const z = V.hoogte(x - c.cx * KM, y - c.cy * KM); if (z !== z) return null; this.gk = V.k; return z; }
  /** vangrails en muren bij een plek: f(x0, y0, x1, y1, z, soort) in RD */
  *vangrails(x, y, r) { const c = this.ch.get(key(Math.floor(x / KM), Math.floor(y / KM))), R = c?.o.rails; if (!R) return; const X = x - c.cx * KM, Y = y - c.cy * KM; if (!c.rk) { c.rk = new Map(); for (let i = 0; i < R.length; i += 6) { const i0 = Math.floor((Math.min(R[i], R[i + 2]) - 8) / 25), i1 = Math.floor((Math.max(R[i], R[i + 2]) + 8) / 25), j0 = Math.floor((Math.min(R[i + 1], R[i + 3]) - 8) / 25), j1 = Math.floor((Math.max(R[i + 1], R[i + 3]) + 8) / 25); for (let a = i0; a <= i1; a++) for (let b = j0; b <= j1; b++) { const k = a * 64 + b; let L = c.rk.get(k); if (!L) c.rk.set(k, L = []); L.push(i); } } } for (const i of c.rk.get(Math.floor(X / 25) * 64 + Math.floor(Y / 25)) || []) yield [R[i] + c.cx * KM, R[i + 1] + c.cy * KM, R[i + 2] + c.cx * KM, R[i + 3] + c.cy * KM, R[i + 4], R[i + 5]]; }
  *_near() { for (const c of this.ch.values()) if (c.lod === 0) yield c; }
  busy() { return this.job.size + this.inbox.length + (this.need || 0); }
  _mesh(c, geo, mat, o = {}) { const m = new T.Mesh(geo, mat); m.matrixAutoUpdate = false; m.receiveShadow = true; const s = this._sph(c); geo.boundingSphere = s; if (!c.lod && o.cast) m.castShadow = true; m.renderOrder = o.ro || 0; if (o.sp) spiegelt(m); if (o.depth) m.customDepthMaterial = o.depth; c.g.add(m); c.geo.push(geo); return m; }
  /** vaste objecten: alle vakken delen dezelfde punten, en elk vak is een eigen stuk dat buiten beeld kan vallen */
  _vakken(c, g, V) { c.vast = []; for (let i = 0; i < V.length; i += 7) { const q = new T.BufferGeometry(); for (const k in g.attributes) q.setAttribute(k, g.attributes[k]); q.setIndex(g.index); const m = this._mesh(c, q, this.m.solid, { cast: true }); q.boundingSphere = new T.Sphere(new T.Vector3(V[i + 3], V[i + 4], V[i + 5]), V[i + 6]); q.setDrawRange(V[i], V[i + 2]); m.userData.n = [V[i + 1], V[i + 2]]; c.vast.push(m); } }
  _sph(c) { const a = c.o.y0 - 3, b = c.o.y1 + 3; return new T.Sphere(new T.Vector3(500, (a + b) / 2, -500), Math.hypot(740, (b - a) / 2)); }
  _take(k, f) { const p = this.pool[k]; return p.length ? p.pop() : f(); }
  _tex(img, mip = true) { const t = new T.Texture(img); t.flipY = false; t.generateMipmaps = mip; t.minFilter = mip ? T.LinearMipmapLinearFilter : T.LinearFilter; t.anisotropy = mip ? 4 : 1; t.needsUpdate = true; return t; }
  _make({ cx, cy, lod, o }) {
    const c = { cx, cy, lod, o, g: new T.Group(), geo: [], tex: [], mats: [] }, B = {}; c.g.matrixAutoUpdate = true; const S = o.splat; if (S) c.tex = S.map(i => this._tex(i));
    const net = (s, L) => { const g = new T.BufferGeometry(); g.setAttribute('position', at(s.pos, 3)); g.setAttribute('normal', s.nor ? at(s.nor, 4, true) : at(new Int8Array(s.pos.length / 3 * 4).map((_, i) => i % 4 === 1 ? 127 : 0), 4, true)); for (const [n, a, k, norm] of L) g.setAttribute(n, at(a, k, norm)); g.setIndex(at(s.idx, 1)); return g; };
    if (o.vlak) this._mesh(c, B.vlak = net(o.vlak, [['k', o.vlak.k, 1], ['uv2', o.vlak.uv, 2]]), this.m.grond, { ro: 8, sp: 1 });
    if (o.land) { const m = this._take('land', landMat); m.userData.u.uS0.value = c.tex[0]; m.userData.u.uS1.value = c.tex[1]; c.mats.push(['land', m]); this._mesh(c, B.land = net(o.land, []), m, { ro: 10, sp: 1 }); }
    if (o.water) { const m = this._take('water', () => waterMat(true)); m.userData.u.uS1.value = c.tex[1]; c.mats.push(['water', m]); this._mesh(c, net(o.water, []), m, { ro: 12, sp: 1 }); }
    if (o.meer) this._mesh(c, net(o.meer, []), this.m.meer, { ro: 12, sp: 1 });
    if (o.road) this._mesh(c, B.road = net(o.road, [['r', o.road.r, 4], ['q', o.road.q, 4], ['c', o.road.c, 4]]), this.m.road, { ro: 5, sp: 1 });
    if (o.streep) { const m = this._mesh(c, net(o.streep, [['o', o.streep.o, 4, true], ['u', o.streep.u, 4], ['d', o.streep.d, 2]]), this.m.streep, { ro: -5 }); m.receiveShadow = true; }
    if (o.vloer) c.vloer = new Vloer(o.vloer);
    const vast = s => { const g = new T.BufferGeometry(); g.setAttribute('position', at(s.pos, 3)); g.setAttribute('normal', at(s.nor, 4, true)); g.setAttribute('col', at(s.col, 4, true)); g.setAttribute('m', at(s.m, 1)); g.setIndex(at(s.idx, 1)); return g; };
    if (o.solid?.pos?.length) this._vakken(c, vast(o.solid), o.solid.vak); if (o.glas) this._mesh(c, vast(o.glas), this.m.glas, { ro: 9 });
    const los = (s, geo, mat, k) => { const m = this._mesh(c, geo(s), mat, k); m.geometry.boundingSphere = new T.Sphere(new T.Vector3(s.bol[0], s.bol[1], s.bol[2]), s.bol[3]); return m; };
    if (o.gevel) c.gevels = o.gevel.map(s => los(s, gevelGeo, this.m.gevel, { cast: true, ro: 1 }));
    if (o.gevelklein) c.klein = o.gevelklein.map(s => { const m = los(s, gevelGeo, this.m.gevel, { cast: true, ro: 1 }); m.visible = false; return m; });
    if (o.haag) this._mesh(c, haagGeo(o.haag), this.m.haag, { cast: true, ro: 1 });
    if (o.haagblad) c.blad = o.haagblad.map(s => { const m = los(s, haagGeo, this.m.haagblad, { ro: 3 }); m.visible = false; return m; });
    if (o.trees?.length) this._mesh(c, B.trees = farTreeGeo(o.trees), this.trees.farM, { cast: true, ro: 3, depth: this.trees.farD });
    const plat = s => { const g = new T.BufferGeometry(); g.setAttribute('position', at(s.pos, 3)); g.setAttribute('normal', at(s.nor, 4, true)); g.setAttribute('suv', at(s.uv, 3)); g.setIndex(at(s.idx, 1)); return g; }; c.borden = [];
    if (o.bord) c.borden.push([this._mesh(c, plat(o.bord), this.m.bord, { cast: true, ro: 2 }), o.bord.bij]);
    if (o.sign) { const s = o.sign, g = plat(s), t = this._tex(s.img); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; c.tex.push(t); const m = this._take('sign', signMat); m.userData.u.uMap.value = t; c.mats.push(['sign', m]); c.borden.push([this._mesh(c, g, m, { cast: true, ro: 2 }), s.bij]); }
    if (o.wires) { const g = new T.BufferGeometry(); g.setAttribute('position', at(o.wires, 3)); g.boundingSphere = this._sph(c); const l = new T.LineSegments(g, this.m.wire); l.matrixAutoUpdate = false; c.g.add(l); c.geo.push(g); }
    if (o.turbines) { const g = new T.InstancedBufferGeometry(); g.setAttribute('position', this.rg.attributes.position); g.setAttribute('normal', this.rg.attributes.normal); g.setIndex(this.rg.index); const b = new T.InstancedInterleavedBuffer(o.turbines, 6); g.setAttribute('tP', new T.InterleavedBufferAttribute(b, 3, 0)); g.setAttribute('tQ', new T.InterleavedBufferAttribute(b, 3, 3)); g.instanceCount = o.turbines.length / 6; this._mesh(c, g, this.m.rotor, { ro: 1 }); }
    this._place(c); this.bodem.blok(c, B); this.scene.add(c.g); this.ch.set(key(cx, cy), c); if (!lod) this.dirty = true; this.onChunk?.(c, true); return c;
  }
  _drop(c) { if (!c) return; this.onChunk?.(c, false); this.bodem.weg(c); this.scene.remove(c.g); for (const g of c.geo) { if (g.isInstancedBufferGeometry) { for (const n of ['position', 'normal']) if (g.attributes[n] === this.rg.attributes[n]) g.deleteAttribute(n); g.setIndex(null); } g.dispose(); } for (const [k, m] of c.mats) this.pool[k].push(m); for (const t of c.tex) { t.dispose(); t.image?.close?.(); } if (!c.lod) this.dirty = true; }
  // ---------- verre horizon ----------
  _far() { const n = 72, g = new T.PlaneGeometry(1, 1, n, n); g.rotateX(-Math.PI / 2); this.fc = new OffscreenCanvas(512, 512); const t = new T.CanvasTexture(this.fc); t.colorSpace = T.SRGBColorSpace; t.flipY = false; const m = surface({ key: 'verte', u: { uF: { value: t } }, vh: 'varying vec2 vU2;', v: 'vU2 = uv;', vn: 'objectNormal = vec3(0., 1., 0.);', fh: 'uniform sampler2D uF; varying vec2 vU2;', f: 'if (length(vWP.xz - cameraPosition.xz) < 1200.) discard; vec4 l = texture2D(uF, vU2); vec2 p = vWP.xz; float a = texture2D(uNoise, p / 2600.).g, b = texture2D(uNoise, p / 700.).b; vec3 c = l.rgb * l.rgb * mix(.62, 1.35, a) * mix(.7, 1.2, b); gRough = .95; diffuseColor.rgb = c;' }); const me = new T.Mesh(g, m); me.frustumCulled = false; me.renderOrder = 40; me.matrixAutoUpdate = false; this.scene.add(spiegelt(me)); return { g, n, t, me, x: 1e9, y: 1e9, T: 1e9, tx: t, S: 44000, t: 1e9 }; }
  _farUpdate(x, y) {
    const F = this.far, S = F.S, c = this.fc.getContext('2d'), k = 512 / S; F.x = Math.round(x / 500) * 500; F.y = Math.round(y / 500) * 500; F.t = 0; const X = v => (v - F.x) * k + 256, Y = v => 256 - (v - F.y) * k; c.fillStyle = '#4b6574'; c.fillRect(0, 0, 512, 512);
    const poly = (P, col) => { c.fillStyle = col; for (const r of P || []) { let a = 1e9, b = -1e9, d = 1e9, e = -1e9; for (let i = 0; i < r.length; i += 2) { a = Math.min(a, r[i]); b = Math.max(b, r[i]); d = Math.min(d, r[i + 1]); e = Math.max(e, r[i + 1]); } if (b < F.x - S / 2 || a > F.x + S / 2 || e < F.y - S / 2 || d > F.y + S / 2) continue; c.beginPath(); for (let i = 0; i < r.length; i += 2) i ? c.lineTo(X(r[i]), Y(r[i + 1])) : c.moveTo(X(r[i]), Y(r[i + 1])); c.closePath(); c.fill(); } };
    if (this.ov) { poly(this.ov.land, '#5f7a3c'); for (const [, cx, cy, pop] of this.ov.cities) { const r = Math.sqrt(pop) * 7.5 * k; if (r < 1) continue; const g = c.createRadialGradient(X(cx), Y(cy), 0, X(cx), Y(cy), r); g.addColorStop(0, 'rgba(128,116,106,.85)'); g.addColorStop(.7, 'rgba(120,114,100,.6)'); g.addColorStop(1, 'rgba(110,116,90,0)'); c.fillStyle = g; c.fillRect(X(cx) - r, Y(cy) - r, 2 * r, 2 * r); } poly(this.ov.water, '#4b6574'); }
    F.tx.needsUpdate = true; const p = F.g.attributes.position, n = F.n; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const q = j * (n + 1) + i, u = i / n - .5, v = j / n - .5, X1 = F.x + u * S, Y1 = F.y - v * S; p.setXYZ(q, X1 - this.o.x, this.g.ground(X1, Y1) - 4.5, this.o.y - Y1); } p.needsUpdate = true; F.g.attributes.uv.needsUpdate = true; const uv = F.g.attributes.uv; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) uv.setXY(j * (n + 1) + i, i / n, j / n);
  }
}

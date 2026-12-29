// De eigen truck in beeld: cabine met draaiend stuur, levende schermen, spiegels, wissers en alle camera's.
import * as T from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { vehicleMat, glassMat, loadModel, inst, V, place, MATERIAL as M } from './models.js';
import { Kit } from './kit.js';
import { Cockpit } from './cockpit.js';
import { Cabine } from './cabine.js';
import { U } from './materials.js';
const { PI, sin, cos, min, max, abs, exp } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v, wrap = a => Math.atan2(sin(a), cos(a));
export const CAMS = ['cabine', 'achter', 'motorkap', 'wiel', 'langs'];
const _a = new T.Matrix4(), _b = new T.Matrix4(), _v = new T.Vector3(), _q = new T.Quaternion(), _e = new T.Euler(0, 0, 0, 'YXZ'), _1 = new T.Vector3(1, 1, 1), _X = new T.Vector3(1, 0, 0), _wA = new T.Vector3(), _wB = new T.Vector3(), _wC = new T.Vector3(), _wD = new T.Vector3();
const VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';

export class Rig {
  constructor(renderer, scene, world, base, fleet, glows, cabins, q) {
    Object.assign(this, { r: renderer, scene, w: world, base, fleet, glows, cabins, q }); this.mat = vehicleMat(true); this.gm = glassMat(); this.g = []; this.tg = []; this.paint = [.02, .09, .22]; this.cam = 'cabine'; this.look = { y: 0, p: 0, ty: 0, tp: 0 }; this.orb = { y: 0, p: .24, d: 22 }; this.sw = 0; this.ca = null; this.M = new T.Matrix4(); this.Mt = new T.Matrix4(); this.wipT = 0; this.eye = new T.Vector3(); this.trk = null; this.dirt = 0; this.shake = 0; this.n = 0;
    // spiegels: twee helften in één beeld, om en om getekend
    const W = 384, H = 640; this.mw = W; this.mh = H; const d = new T.DepthTexture(W, H, T.UnsignedIntType); d.minFilter = d.magFilter = T.NearestFilter; this.mrt = new T.WebGLRenderTarget(W, H, { type: T.HalfFloatType, depthTexture: d }); this.mrt.texture.generateMipmaps = false; this.mout = new T.WebGLRenderTarget(W * 2, H, { type: T.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter }); this.mout.texture.anisotropy = 4; V.uMir.value = this.mout.texture; this.mc = new T.PerspectiveCamera(36, W / H, .4, 420); this.mc.matrixAutoUpdate = false;
    this.mq = new FullScreenQuad(new T.ShaderMaterial({ vertexShader: VS, fragmentShader: 'varying vec2 vUv; uniform sampler2D tC, tD; uniform vec4 uF; uniform vec2 uN; uniform float uH; void main() { vec2 u = vec2(vUv.x, vUv.y * uH); vec3 c = min(texture2D(tC, u).rgb, vec3(80.)); float d = texture2D(tD, u).r, z = uN.x * uN.y / (uN.y - d * (uN.y - uN.x)); if (d < .99999) c = mix(uF.rgb, c, exp(-max(0., z - 30.) * uF.a)); gl_FragColor = vec4(c, 1.); }', uniforms: { tC: { value: this.mrt.texture }, tD: { value: d }, uF: { value: new T.Vector4() }, uN: { value: new T.Vector2(.4, 420) }, uH: { value: 1 } }, depthTest: false, depthWrite: false, toneMapped: false, blending: T.NoBlending }));
    // wissers
    const k = new Kit(); k.box([.72, .022, .020], [.52, 0, 0], 'BLACK').box([.72, .010, .030], [.52, 0, .012], 'RUBBER').box([.50, .016, .014], [.25, -.028, -.022], 'MATT').cyl(.026, .05, [0, 0, -.01], 'BLACK', { rot: [PI / 2, 0, 0] }); const p = k.part('wisser'); this.wip = [0, 1].map(() => this._add(p, this.mat, null)); for (const m of this.wip) m.visible = false;
  }
  _add(p, mat, list, idx) { const m = inst(p, mat, 1, idx); m.count = 1; m.iA.array.set([...this.paint, 0]); m.userData.p = p; this.scene.add(m); list?.push(m); return m; }
  _clear(l) { for (const m of l) { this.scene.remove(m); m.dispose(); } l.length = 0; }
  /** kiest een truck; laadt model en cockpit */
  async truck(k, paint) {
    const cf = this.cabins[k], [f, bi] = await Promise.all([loadModel(this.base + 't_' + k).then(m => m.full), cf.binnen ? Cabine.maak(this.scene, this.base, cf.binnen) : null]); this._clear(this.g); this.bi?.weg(); this.bi = bi; this.k = k; if (paint) this.paint = paint; V.uD.value.set(...cf.D); V.uL.value.set(...cf.L); V.uS.value.set(...cf.S); this.ck?.gt.dispose(); this.ck?.nt.dispose(); this.ck = bi ? bi.ck : new Cockpit(cf, k); V.uGa.value = this.ck.gt; V.uNa.value = this.ck.nt; this.P = {};
    for (const p of f) { if (bi && (p.n === 'int' || p.n === 'steer')) continue; const m = this._add(p, this.mat, this.g, p.glass ? p.body : p.idx); this.P[p.n] = m; if (p.n === 'int' || p.n === 'steer') m.castShadow = false; if (p.glass) { const q = this._add(p, this.gm, this.g, p.glass); q.castShadow = false; q.renderOrder = 60; this.P[p.n + 'G'] = q; } }
    this.cf = cf; this.eye0 = new T.Vector3(...cf.oog); for (const m of this.wip) m.visible = true; const h = this.P.body.userData.p.L.HEAD; this.hp = [0, h.length ? h.reduce((a, q) => a + q[1], 0) / h.length : .85, cf.lamp]; this._paint();
  }
  _paint() { for (const m of [...this.g, ...this.wip]) { m.iA.array.set([...this.paint, 0]); m.iA.needsUpdate = true; } }
  color(c) { this.paint = c; this._paint(); }
  trailer(k) { if (this.tk === k) return; this._clear(this.tg); this.tk = k; if (!k) return; for (const p of this.fleet.trailers[k]) { const m = this._add(p, this.mat, this.tg); m.iA.array.set([.35, .36, .38, .99]); } }
  _st(m, o) { const b = m.iB.array, c = m.iC.array; b[0] = o.liv; b[1] = o.br; b[2] = o.ind; b[3] = o.li; c[0] = 0; c[1] = 0; c[2] = o.dirt; c[3] = 0; m.iB.needsUpdate = m.iC.needsUpdate = true; }
  _put(m, M4, loc, rx = 0, ry = 0) { _a.makeTranslation(loc.x, loc.y, loc.z); if (rx || ry) { _e.set(rx, ry, 0, 'YXZ'); _a.multiply(_b.makeRotationFromEuler(_e)); } m.matrixWorld.multiplyMatrices(M4, _a); m.matrix.copy(m.matrixWorld); m.matrixWorldNeedsUpdate = false; m.setMatrixAt(0, _b.identity()); }
  /** stand van een wisser op de gebogen voorruit; an = 0 ligt plat naar rechts */
  _wisser(M4, px, an) {
    const [ga, gb, gy] = this.cf.ruit, k = this.cf.bol, L = .88, y0 = gy - .012, G = (v, x, y) => v.set(x, y, ga * y + gb + k * x * x), A = G(_wA, px, y0), B = G(_wB, px + L * cos(an), y0 + L * sin(an) * cos(Math.atan(ga))), X = B.sub(A).normalize(), Z = _wC.set(-2 * k * (px + L * .5 * cos(an)), -ga, 1).normalize(), Y = _wD.crossVectors(Z, X).normalize(); Z.crossVectors(X, Y); M4.makeBasis(X, Y, Z).setPosition(A.addScaledVector(Z, -.020));
  }
  /** t: Truck, o: {li, ind, dirt, wis (periode of 0), liv, dirtT} */
  update(dt, t, o) {
    if (!this.P) return; const w = this.w, X = w.sx(t.x), Z = w.sz(t.y); place(this.M, X, t.z + .012 + t.heave, Z, t.a, t.pitch, t.roll); const M0 = this.Mr ||= new T.Matrix4(); place(M0, X, t.z + .012, Z, t.a, t.p0, 0); const st = { liv: 0, br: t.rev && t.on ? -1 : t.rem ? 1 : 0, ind: o.ind, li: o.li, dirt: o.dirt }; for (const m of this.g) this._st(m, st); this.sw += (t.st - this.sw) * min(1, dt * 14);
    const P = this.P, O = this._o0 ||= new T.Vector3(); for (const n of ['body', 'bodyG', 'int', 'intG']) if (P[n]) this._put(P[n], this.M, O); if (P.steer) { this._put(P.steer, this.M, P.steer.userData.p.loc, .576, 0); _a.makeRotationY(-this.sw * 7.6); P.steer.matrixWorld.multiply(_a); P.steer.matrix.copy(P.steer.matrixWorld); } this.bi?.zet(this.M, -this.sw * 7.6, this.paint); const rol = -t.d / .505; for (const n of ['wFR', 'wFL', 'wRR', 'wRL']) if (P[n]) this._put(P[n], M0, P[n].userData.p.loc, rol, n[1] === 'F' ? t.del : 0);
    // wissers: zelfde beweging als de druppels in de nabewerking
    const T0 = U.uT.value, per = o.wis; let q = 0; if (per) { const ph = T0 % per; q = ph < .55 ? ph / .55 : ph < 1.1 ? 2 - ph / .55 : 0; this.wq = q; } else { this.wq = max(0, (this.wq || 0) - dt * 1.8); q = this.wq; } const an = (.03 + .77 * q) * PI; [-.86, .10].forEach((px, i) => { this._wisser(_a, px, an); const m = this.wip[i]; m.matrixWorld.multiplyMatrices(this.M, _a); m.matrix.copy(m.matrixWorld); this._st(m, st); });
    // oplegger
    if (t.tr) { this.trailer(t.tr.k); place(this.Mt, w.sx(t.tr.x), t.tr.z + .01, w.sz(t.tr.y), t.tr.a, t.tr.p, t.roll * 1.1); const s2 = { ...st, liv: o.liv ?? 0, dirt: o.dirtT ?? o.dirt }; for (const m of this.tg) { this._st(m, s2); const p = m.userData.p; this._put(m, this.Mt, p.loc, p.n.startsWith('ax') ? rol : 0); } } else this.trailer(null);
    const f = this.fleet, B = P.body.userData.p.box; f.sh.add(this.M, 1.3, (B.z1 - B.z0) / 2 + .1, (B.z0 + B.z1) / 2, .7); if (t.tr) f.sh.add(this.Mt, 1.35, 6.9, 5.4, .7);
    // eigen truck en oplegger voor de bewegingsonscherpte
    if (f.film) { const F = f.film, W = (this.wh ||= {})[this.k] ||= ['wFR', 'wFL', 'wRR', 'wRL'].filter(n => P[n]).map(n => { const q = P[n].userData.p, b = q.box; return [q.loc.x, q.loc.y, q.loc.z, .515, b.x + .02]; }), om = -t.v / .505; F.ding(this, this.M, 0, B.y / 2 + .125, (B.z0 + B.z1) / 2, B.x + .12, B.y / 2 - .025, (B.z1 - B.z0) / 2 + .15, t.v > .5 ? W : null, om); if (t.tr && this.tg.length) { const b = this.tg[0].userData.p.box, A = (this.wt ||= {})[this.tk] ||= this.tg.map(m => m.userData.p).filter(p => p.n.startsWith('ax')).flatMap(p => [-1, 1].map(s => [p.loc.x + s * (p.box.x - .17), p.loc.y, p.loc.z, .515, .20])); F.ding(this.tg, this.Mt, 0, b.y / 2 + .145, (b.z0 + b.z1) / 2, b.x + .08, b.y / 2 - .055, (b.z1 - b.z0) / 2 + .1, t.v > .5 ? A : null, om); } }
    // koplampen voor de wereld
    const e = this.M.elements; _v.set(...this.hp).applyMatrix4(this.M); U.uHP.value.copy(_v); U.uHD.value.set(-e[8], -e[9] - .012, -e[10]).normalize(); const k = (o.li > 1 ? (o.li > 2 ? 1.55 : 1) : 0) * (this.donker ?? 1); U.uHC.value.set(5.2 * k, 5.0 * k, 4.6 * k, o.li > 2 ? 1 : 0);
  }
  /** plaatst de camera. mode uit CAMS */
  camera(cam, dt, t, G) {
    V.uIn.value = this.cam === 'cabine' ? 1 : 0;
    const L = this.look, k = 1 - exp(-dt * 9); L.y += (L.ty - L.y) * k; L.p += (L.tp - L.p) * k; const w = this.w; if (this.cam === 'cabine') {
      const lean = max(0, abs(L.y) - 1.0) * .22; this.eye.copy(this.eye0); this.eye.z += clamp(t.acc * .012, -.05, .05); this.eye.x += clamp(-t.latG * .10, -.05, .05) - Math.sign(L.y) * lean * (L.y > 0 ? 1 : -.4); _a.makeTranslation(this.eye.x, this.eye.y, this.eye.z); _e.set(L.p - .165, L.y, 0, 'YXZ'); _a.multiply(_b.makeRotationFromEuler(_e)); cam.matrixWorld.multiplyMatrices(this.M, _a); cam.fov = this.fov || 62; cam.near = .10; this.ca = null;
    } else if (this.cam === 'motorkap') { _a.makeTranslation(...this.cf.neus); _e.set(L.p - .06, L.y, 0, 'YXZ'); _a.multiply(_b.makeRotationFromEuler(_e)); cam.matrixWorld.multiplyMatrices(this.M, _a); cam.fov = 64; cam.near = .12; }
    else if (this.cam === 'wiel') { _a.makeTranslation(-2.35, 1.25, 1.2); _e.set(-.09, -.12 + L.y, 0, 'YXZ'); _a.multiply(_b.makeRotationFromEuler(_e)); cam.matrixWorld.multiplyMatrices(this.M, _a); cam.fov = 58; cam.near = .15; }
    else if (this.cam === 'langs') { // camera langs de weg die je voorbij ziet rijden
      const c = this.lc; const dx = c ? c[0] - t.x : 1e9, dy = c ? c[1] - t.y : 0; if (!c || Math.hypot(dx, dy) > 75) { const f = 48, s = (this.lcs = -(this.lcs || 1)) * 8.5, x = t.x + cos(t.a) * f + sin(t.a) * s, y = t.y + sin(t.a) * f - cos(t.a) * s; this.lc = [x, y, max(w.grond(x, y) ?? G.ground(x, y), t.z + t.pitch * f) + 2.1]; } const [x, y, z] = this.lc; cam.position.set(w.sx(x), z, w.sz(y)); _v.set(w.sx(t.x), t.z + 2.2, w.sz(t.y)); cam.up.set(0, 1, 0); cam.lookAt(_v); cam.fov = clamp(2 * Math.atan(7.5 / Math.hypot(x - t.x, y - t.y)) * 57.3, 16, 62); cam.near = .2; cam.updateMatrix(); cam.matrixWorld.copy(cam.matrix);
    } else { const o = this.orb, tgt = t.a; this.ca = this.ca === null ? tgt : wrap(this.ca + wrap(tgt - this.ca) * (1 - exp(-dt * 2.6))); const yaw = this.ca + L.y * 1.3 + o.y, p = clamp(o.p - L.p, .03, 1.3), d = o.d * (t.tr ? 1 : .72), back = t.tr ? 3.2 : 0, cx = t.x - cos(t.a) * back, cy = t.y - sin(t.a) * back, x = cx - cos(yaw) * d * cos(p), y = cy - sin(yaw) * d * cos(p); let z = t.z + 2.1 + d * sin(p); z = max(z, (w.grond(x, y) ?? G.ground(x, y)) + 1.1); cam.position.set(w.sx(x), z, w.sz(y)); _v.set(w.sx(cx), t.z + 2.4, w.sz(cy)); cam.up.set(0, 1, 0); cam.lookAt(_v); cam.fov = 52; cam.near = .3; cam.updateMatrix(); cam.matrixWorld.copy(cam.matrix); }
    cam.matrixWorld.decompose(cam.position, cam.quaternion, cam.scale); cam.matrixWorldInverse.copy(cam.matrixWorld).invert(); cam.updateProjectionMatrix();
  }
  /** druppels en wissers doorgeven aan de nabewerking */
  glass(post, regen, wis) { const X = post.X, on = this.cam === 'cabine'; post.expK = on ? .80 : 1; post.cabine = on; X.uDrop.value.set(regen, on && (regen > .01 || this.wetG > .02) ? 1 : 0, 2.1, .012); if (!on) return; this.wetG = max(regen, (this.wetG || 0) * .995); X.uDrop.value.x = max(regen, this.wetG * .6); X.uCab.value.copy(this.M).invert().multiply(this._cm); X.uEye.value.copy(this.eye); const [a, b, y] = this.cf.ruit; X.uGl.value.set(a * 2.4 + b, y, this.cf.breed + .06, 0); X.uWip.value.set(wis || 0, 0, 0, 0); }
  /** spiegelbeeld: elke beurt één kant. Bij camera's in plaats van spiegels: bovenin het hoofdbeeld, om de beurt ook de groothoek eronder */
  mirror(sky) {
    this.n++; if (this.cam !== 'cabine' || (!this.q.spiegel && this.n % 3)) return; const s = this.ms = -(this.ms || 1), W = this.mw, H = this.mh, k = this.cf.spiegelcam;
    if (!k) { this._spiegel(sky, s, [1.47, 2.46, -4.45], -.055, .108, 36, 0, H); return; }
    const h = Math.round(H * .58), d = _a.copy(this.M).invert().multiply(this.Mt).elements, kn = this.tg.length ? Math.atan2(-d[8], d[10]) : 0, pan = min(.6, max(0, kn * s)) * .7;   // in een bocht kijkt de camera met de oplegger mee
    this._spiegel(sky, s, k, -.112, .135 + pan, 25, H - h, h); if (this.n % 4 < 2) this._spiegel(sky, s, k, -.40, .42 + pan * .5, 54, 0, H - h);
  }
  _spiegel(sky, s, [x, y, z], hel, uit, hoek, y0, h) {
    const r = this.r, c = this.mc, W = this.mw, t = this.mrt; _a.makeTranslation(s * x, y, z); _e.set(hel, PI + s * uit, 0, 'YXZ'); _a.multiply(_b.makeRotationFromEuler(_e)); c.fov = hoek; c.aspect = W / h; c.updateProjectionMatrix(); c.matrixWorld.multiplyMatrices(this.M, _a); c.matrixWorldInverse.copy(c.matrixWorld).invert(); c.matrixWorldAutoUpdate = false; const au = r.shadowMap.autoUpdate, need = r.shadowMap.needsUpdate, old = r.getRenderTarget(); r.shadowMap.autoUpdate = false; r.shadowMap.needsUpdate = false; V.uIn.value = 0; this.bi?.zicht(false); t.viewport.set(0, 0, W, h); t.scissor.copy(t.viewport); t.scissorTest = true; r.setRenderTarget(t); r.clear(); r.render(this.scene, c); V.uIn.value = 1; this.bi?.zicht(true); r.shadowMap.autoUpdate = au; r.shadowMap.needsUpdate = need;
    const U_ = this.mq.material.uniforms, F = U_.uF.value, g = sky.eu.uGround.value; U_.uH.value = h / this.mh; F.set(g.x * 7, g.y * 7.4, g.z * 10, 3.912 / sky.w.vis + (sky.w.mist > .3 ? .008 : 0)); const o = this.mout; o.viewport.set(s > 0 ? W : 0, y0, W, h); o.scissor.copy(o.viewport); o.scissorTest = true; r.setRenderTarget(o); this.mq.render(r); r.setRenderTarget(old);
  }
  /** maakt de camera-matrix bekend voor de ruit */
  sync(cam) { this._cm = cam.matrixWorld; }
}
export { abs, _X, _q, M };

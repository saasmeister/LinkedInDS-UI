// Filmische nabewerking: bewegingsonscherpte (per pixel, met de eigen beweging van elk voertuig en draaiende wielen)
// en scherptediepte voor de filmcamera's. Werkt met de sluitertijd van een filmcamera: 1/48 seconde.
import * as T from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
const { min, max, hypot, ceil, tan, PI } = Math;
const VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
export const SLUITER = 1 / 48;

const VKOP = /* glsl */`uniform sampler2D tD; uniform vec2 uTan, uNF, uPx, uTanP; uniform float uKs, uMx;
float lz(vec2 u) { float d = texture2D(tD, u).r; return uNF.x * uNF.y / (uNF.y - d * (uNF.y - uNF.x)); }
vec3 vp(vec2 u, float z) { return vec3((u * 2. - 1.) * uTan * z, -z); }
vec2 pp(vec3 p) { return p.xy / (max(-p.z, .04) * uTanP) * .5 + .5; }
// halve streep in pixels, begrensd
vec4 uit(vec2 v, float z) { v *= .5 / uPx; float l = length(v); return vec4(v * min(1., uMx / max(l, 1e-4)), z, l); }
`;
const VEL = `varying vec2 vUv; ${VKOP} uniform mat4 uPm; void main() { float z = lz(vUv); vec3 p = vp(vUv, z); gl_FragColor = uit((vUv - pp((uPm * vec4(p, 1.)).xyz)) * uKs, z); }`;
// een doos om elk bewegend ding: pixels die er echt in liggen krijgen de snelheid van dat ding
const DOOS_V = /* glsl */`attribute vec4 a0, a1, a2, b0, b1, b2, cS, hT; uniform vec2 uTan; flat varying vec4 vA0, vA1, vA2, vB0, vB1, vB2, vC, vH;
void main() { vA0 = a0; vA1 = a1; vA2 = a2; vB0 = b0; vB1 = b1; vB2 = b2; vC = cS; vH = hT; vec3 c = cS.xyz + position * hT.xyz - vec3(a0.w, a1.w, a2.w); vec3 p = a0.xyz * c.x + a1.xyz * c.y + a2.xyz * c.z; gl_Position = projectionMatrix * vec4(p, 1.); }`;
const DOOS_F = /* glsl */`${VKOP} flat varying vec4 vA0, vA1, vA2, vB0, vB1, vB2, vC, vH;
vec3 naar(vec3 q) { vec4 h = vec4(q, 1.); return vec3(dot(vB0, h), dot(vB1, h), dot(vB2, h)); }
void main() { vec2 u = gl_FragCoord.xy * uPx; float z = lz(u); vec4 h = vec4(vp(u, z), 1.); vec3 q = vec3(dot(vA0, h), dot(vA1, h), dot(vA2, h)), d = q - vC.xyz, e = abs(d); if (vH.w > .5 ? (e.x > vH.x || dot(d.yz, d.yz) > vH.y * vH.y) : any(greaterThan(e, vH.xyz))) discard;
  vec2 b = pp(naar(q)), v = (u - b) * uKs; if (vH.w > .5) { float s = sin(vC.w), c = cos(vC.w); v += b - pp(naar(vC.xyz + vec3(d.x, c * d.y + s * d.z, c * d.z - s * d.y))); } gl_FragColor = uit(v, z); }`;
const TEGEL = /* glsl */`varying vec2 vUv; uniform sampler2D tC; uniform vec2 uSt; uniform float uN; void main() { vec2 b = vec2(0.); float m = -1.; for (int i = 0; i < 64; i++) { if (float(i) >= uN) break; vec2 v = texture2D(tC, vUv + uSt * (float(i) + .5 - uN * .5)).xy; float l = dot(v, v); if (l > m) { m = l; b = v; } } gl_FragColor = vec4(b, 0., 1.); }`;
const BUUR = /* glsl */`varying vec2 vUv; uniform sampler2D tC; uniform vec2 uSt; void main() { vec2 b = vec2(0.); float m = -1.; for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 v = texture2D(tC, vUv + vec2(x, y) * uSt).xy; float l = dot(v, v) * (x != 0 && y != 0 ? .8 : 1.); if (l > m) { m = l; b = v; } } gl_FragColor = vec4(b, 0., 1.); }`;
const VEEG = /* glsl */`varying vec2 vUv; uniform sampler2D tC, tV, tN; uniform vec2 uPx, uTl; uniform float uFr;
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p + 5.588238 * mod(uFr, 64.), vec2(.06711056, .00583715)))); }
void main() { vec4 C = texture2D(tC, vUv); float j = ign(gl_FragCoord.xy); vec2 vn = texture2D(tN, vUv + (vec2(j, fract(j * 7.31)) - .5) * uTl * .6).xy; float ln = length(vn); if (ln < .5) { gl_FragColor = C; return; }
  vec4 V = texture2D(tV, vUv); vec2 vc = V.xy; float lc = max(length(vc), .5), Z = V.z, zk = .02 + Z * .035; if (lc < 1.) vc = vn; float w = 1. / (.6 + lc * .5); float lk = dot(min(C.rgb, vec3(400.)), vec3(.3, .5, .2)); vec3 s = min(C.rgb, vec3(400.)) * w;
  for (int i = 0; i < __N__; i++) { float t = (float(i) + .15 + .7 * j) / float(__N__) * 2. - 1.; vec2 d = (i & 1) == 1 ? vc : vn, o = d * t; vec2 u = vUv + o * uPx; if (u.x < 0. || u.x > 1. || u.y < 0. || u.y > 1.) continue; vec4 Y = texture2D(tV, u); float r = length(o), ly = max(length(Y.xy), .5), f = clamp(1. - (Y.z - Z) / zk, 0., 1.), b = clamp(1. - (Z - Y.z) / zk, 0., 1.);
    float a = f * clamp(1. - r / ly, 0., 1.) + b * clamp(1. - r / lc, 0., 1.) + 2. * (1. - smoothstep(.95 * ly, 1.05 * ly, r)) * (1. - smoothstep(.95 * lc, 1.05 * lc, r)); a *= 2. / float(__N__) * 1.6; vec3 x = min(texture2D(tC, u).rgb, vec3(400.)); if (ly < 1. && Y.z < Z - zk * .5) a = 0.;
    // fel punt: hoort het bij de rand van iets dat stilstaat in beeld (de eigen koplamp), dan niet meesmeren
    float fel = dot(x, vec3(.3, .5, .2)) - lk * 4. - 1.; if (fel > 0.) { for (int k = 0; k < 4; k++) { vec4 y = texture2D(tV, u + vec2(k < 2 ? float(k * 2 - 1) : 0., k < 2 ? 0. : float(k * 2 - 5)) * uPx * 1.5); if (length(y.xy) < 1. && y.z < Z - zk * .5) a = 0.; } a /= 1. + fel * .3; }
    w += a; s += x * a; }
  gl_FragColor = vec4(s / w, .5); }`; // alfa .5: hier is uitgesmeerd, de eindbewerking strijkt dat glad
// scherptediepte: elk punt smeert uit tot een rondje dat groeit met de afstand tot het scherpstelvlak
const DIEP = /* glsl */`varying vec2 vUv; uniform sampler2D tC, tD; uniform vec2 uNF, uPx; uniform vec4 uF; uniform float uFr;
float lz(vec2 u) { float d = texture2D(tD, u).r; return uNF.x * uNF.y / (uNF.y - d * (uNF.y - uNF.x)); }
float coc(float z) { float a = max(0., abs(z - uF.x) - uF.w); return min(uF.y * a / max(z, .1), uF.z); }
void main() { vec4 C = texture2D(tC, vUv); float z = lz(vUv), r0 = coc(z); vec3 s = min(C.rgb, vec3(300.)); float w = 1., j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 6.2831;
  for (int i = 0; i < 30; i++) { float k = float(i), r = sqrt((k + .5) / 30.) * uF.z, a = k * 2.399963 + j; vec2 u = vUv + vec2(cos(a), sin(a)) * r * uPx; float q = lz(u), c = coc(q); if (q > z) c = min(c, r0 * 1.6); float m = smoothstep(r - 1., r + .6, c); vec3 x = min(texture2D(tC, u).rgb, vec3(300.)); m *= 1. + min(dot(x, vec3(.3, .5, .2)), 30.) * .05; s += x * m; w += m; }
  gl_FragColor = vec4(s / w, C.a); }`;

// tweede ronde: kleine rondjes middelen de ruis van de eerste weg, zodat lampen egale schijfjes worden
const DIEP2 = DIEP.slice(0, DIEP.indexOf('void main()')) + /* glsl */`void main() { float z = lz(vUv), r0 = coc(z); vec4 C = texture2D(tC, vUv); vec3 s = C.rgb; float w = 1., j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.00583715, .06711056)))) * 6.2831;
  for (int i = 0; i < 14; i++) { float k = float(i), r = sqrt((k + .5) / 14.), a = k * 2.399963 + j; vec2 e = vec2(cos(a), sin(a)) * r; float R = max(r0, 0.) * .34; vec2 u = vUv + e * R * uPx; float q = lz(u), c = coc(q), m = smoothstep(.4, 1.6, min(c, r0)) * (1. - smoothstep(.0, .55, abs(c - r0) / (r0 + 1.))); s += texture2D(tC, u).rgb * m; w += m; }
  gl_FragColor = vec4(s / w, C.a); }`;

const _a = new T.Matrix4(), _b = new T.Matrix4();
/** rotatie + plaats in wereldmeters, zodat het verschuivende nulpunt niet als beweging telt */
class Oud { constructor() { this.m = new T.Matrix4(); this.x = this.y = this.z = 0; this.ok = false; } zet(m, o) { this.m.copy(m); const e = m.elements; this.x = e[12] + o.x; this.y = e[13]; this.z = e[14] - o.y; this.ok = true; } naar(o, uit) { uit.copy(this.m); const e = uit.elements; e[12] = this.x - o.x; e[13] = this.y; e[14] = this.z + o.y; return uit; } }

export class Film {
  constructor(renderer) {
    this.r = renderer; this.quad = new FullScreenQuad(); this.cap = 220; const v = x => ({ value: x }), n = this.cap; this.k = 1; this.fr = 0;
    this.S = { tD: v(null), uTan: v(new T.Vector2()), uNF: v(new T.Vector2()), uPx: v(new T.Vector2()), uTanP: v(new T.Vector2()), uKs: v(0), uMx: v(24) };
    const M = (f, u) => new T.ShaderMaterial({ vertexShader: VS, fragmentShader: f, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false, blending: T.NoBlending }); this.Mk = M;
    this.mV = M(VEL, { ...this.S, uPm: v(new T.Matrix4()) }); this.mT = M(TEGEL, { tC: v(null), uSt: v(new T.Vector2()), uN: v(16) }); this.mB = M(BUUR, { tC: v(null), uSt: v(new T.Vector2()) }); this.mD = M(DIEP, { tC: v(null), tD: this.S.tD, uNF: this.S.uNF, uPx: this.S.uPx, uF: v(new T.Vector4()), uFr: v(0) }); this.mD2 = M(DIEP2, this.mD.uniforms); this.uG = { tC: v(null), tV: v(null), tN: v(null), uPx: this.S.uPx, uTl: v(new T.Vector2()), uFr: v(0) };
    const g = new T.InstancedBufferGeometry(), q = new T.BoxGeometry(2, 2, 2); g.setAttribute('position', q.attributes.position); g.setIndex(q.index); this.A = {}; for (const k of ['a0', 'a1', 'a2', 'b0', 'b1', 'b2', 'cS', 'hT']) { this.A[k] = new T.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(T.DynamicDrawUsage); g.setAttribute(k, this.A[k]); } g.instanceCount = 0;
    this.box = new T.Mesh(g, new T.ShaderMaterial({ vertexShader: DOOS_V, fragmentShader: DOOS_F, uniforms: this.S, side: T.BackSide, depthTest: false, depthWrite: false, toneMapped: false, blending: T.NoBlending })); this.box.frustumCulled = false; this.box.matrixAutoUpdate = false; this.sc = new T.Scene(); this.sc.add(this.box); this.sc.matrixWorldAutoUpdate = false;
    this.oc = new Oud(); this.ot = new T.Vector2(); this.vm = new Map(); this.L = []; this.n = 0;
  }
  setQuality(q) { this.q = q; this.mG?.dispose(); this.mG = q.veeg ? this.Mk(VEEG.replaceAll('__N__', String(q.veeg)), this.uG) : null; this.size = null; }
  weg() { for (const t of [this.vel, this.t1, this.t2, this.t3, this.uit, this.uit2]) t?.dispose(); this.vel = this.t1 = this.t2 = this.t3 = this.uit = this.uit2 = null; }
  resize(W, H) {
    this.weg(); this.W = W; this.H = H; this.size = `${W}x${H}`; const rt = (a, b, f = T.NearestFilter) => { const t = new T.WebGLRenderTarget(a, b, { type: T.HalfFloatType, depthBuffer: false, minFilter: f, magFilter: f }); t.texture.generateMipmaps = false; return t; };
    this.K = min(60, max(12, Math.round(H / 26))); const a = ceil(W / this.K), b = ceil(H / this.K); this.vel = rt(W, H); this.t1 = rt(a, H); this.t2 = rt(a, b); this.t3 = rt(a, b, T.LinearFilter); this.uit = rt(W, H, T.LinearFilter);
  }
  /** begin van een beeld: lijst van bewegende dingen leegmaken */
  begin(o, dt) { this.o = o; this.dt = dt; this.L.length = 0; this.fr++; }
  /** ding dat zelf beweegt. id: sleutel, M: stand (scène), c: midden, h: halve maten; wielen: [[x, y, z, straal, halve breedte]], rol: rad/s */
  ding(id, M, cx, cy, cz, hx, hy, hz, wielen, rol = 0) { this.L.push({ id, M: (this.vm.get(id) || this._nw(id)).nu.copy(M), c: [cx, cy, cz], h: [hx, hy, hz], w: wielen, rol }); }
  _nw(id) { const e = { oud: new Oud(), nu: new T.Matrix4(), fr: 0 }; this.vm.set(id, e); return e; }
  _p(m, t) { this.quad.material = m; this.r.setRenderTarget(t); this.quad.render(this.r); }
  /** rijen van een 3x4-matrix op plek i zetten */
  _rij(m, k, i) { const e = m.elements, A = this.A; for (let r = 0; r < 3; r++) { const a = A[k + r].array, j = i * 4; a[j] = e[r]; a[j + 1] = e[4 + r]; a[j + 2] = e[8 + r]; a[j + 3] = e[12 + r]; } }
  _dozen(cam, Vp) {
    // eerst alle voertuigen, dan pas de wielen: de doos van een oplegger valt over de achterwielen van de trekker
    let n = 0; const C = this.A.cS.array, H = this.A.hT.array, o = this.o, sl = SLUITER * this.k, na = []; for (const q of this.L) { if (n > this.cap * .7) break; const e = this.vm.get(q.id), vers = e.oud.ok && e.fr === this.fr - 1; _a.copy(e.nu).invert().multiply(cam.matrixWorld); if (vers) { e.oud.naar(o, _b); const d = hypot(_b.elements[12] - e.nu.elements[12], _b.elements[14] - e.nu.elements[14]); if (d > 3 + this.dt * 70) _b.copy(e.nu); } else _b.copy(e.nu); _b.premultiply(Vp);
      const zet = (c, h, s, t) => { this._rij(_a, 'a', n); this._rij(_b, 'b', n); C.set([c[0], c[1], c[2], s], n * 4); H.set([h[0], h[1], h[2], t], n * 4); n++; }; zet(q.c, q.h, 0, 0); if (q.w && q.rol) na.push([q, _a.clone(), _b.clone()]); }
    for (const [q, a, b] of na) for (const w of q.w) if (n < this.cap) { this._rij(a, 'a', n); this._rij(b, 'b', n); C.set([w[0], w[1], w[2], max(-.8, min(.8, q.rol * sl))], n * 4); H.set([w[4], w[3], w[3], 1], n * 4); n++; }
    this.box.geometry.instanceCount = n; for (const k in this.A) { const a = this.A[k]; a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; } return n;
  }
  /** past de film-effecten toe op het beeld src en geeft het resultaat terug. o: {cam, dt, veeg 0-1, diep: null | {ver, sterkte}} */
  toe(src, main, cam, o) {
    const S = this.S, q = this.q, org = this.o || { x: 0, y: 0 }, t = tan(cam.fov * PI / 360); let uit = src; S.tD.value = main.depthTexture; S.uTan.value.set(t * cam.aspect, t); S.uNF.value.set(cam.near, cam.far); if (this.size !== `${main.width}x${main.height}`) this.resize(main.width, main.height); S.uPx.value.set(1 / this.W, 1 / this.H);
    const dt = o.dt, oud = this.oc, e = cam.matrixWorld.elements, sprong = !oud.ok || this.sleutel !== o.sleutel || hypot(e[12] + org.x - oud.x, e[14] - org.y - oud.z) > 4 + dt * 80; this.sleutel = o.sleutel; const aan = this.mG && o.veeg > 0 && dt > .0005 && dt < .26 && !sprong;
    if (o.diep) { const f = this.mD.uniforms; f.tC.value = src.texture; f.uF.value.set(o.diep.ver, o.diep.sterkte * this.H, this.H * .011, o.diep.ver * .10 + 1.2); this._p(this.mD, this.uit); f.tC.value = this.uit.texture; this._p(this.mD2, this.uit2 ||= this.uit.clone()); uit = this.uit2; }
    if (aan) { this.k = o.veeg; const Vp = (this._Vp ||= new T.Matrix4()); oud.naar(org, _a); Vp.copy(_a).invert(); this.mV.uniforms.uPm.value.multiplyMatrices(Vp, cam.matrixWorld); S.uTanP.value.copy(this.ot); S.uKs.value = SLUITER * o.veeg / dt; S.uMx.value = this.K * .98; this._p(this.mV, this.vel); if (this._dozen(cam, Vp)) { const a = this.r.autoClear; this.r.autoClear = false; this.r.setRenderTarget(this.vel); this.r.render(this.sc, cam); this.r.autoClear = a; }
      const T1 = this.mT.uniforms; T1.uN.value = this.K; T1.tC.value = this.vel.texture; T1.uSt.value.set(1 / this.W, 0); this._p(this.mT, this.t1); T1.tC.value = this.t1.texture; T1.uSt.value.set(0, 1 / this.H); this._p(this.mT, this.t2); const B = this.mB.uniforms; B.tC.value = this.t2.texture; B.uSt.value.set(1 / this.t2.width, 1 / this.t2.height); this._p(this.mB, this.t3);
      const G = this.uG; G.tC.value = uit.texture; G.tV.value = this.vel.texture; G.tN.value = this.t3.texture; G.uTl.value.set(1 / this.t3.width, 1 / this.t3.height); G.uFr.value = this.fr; const doel = this.uit; this._p(this.mG, doel); uit = doel; }
    oud.zet(cam.matrixWorld, org); this.ot.copy(S.uTan.value); for (const x of this.L) { const v = this.vm.get(x.id); v.oud.zet(v.nu, org); v.fr = this.fr; } if (this.vm.size > 400) for (const [k, v] of this.vm) if (v.fr < this.fr - 5) this.vm.delete(k); return uit;
  }
}

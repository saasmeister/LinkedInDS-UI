// Water in de wasstraat: stralen uit het portaal, druppels die van de borstels vliegen, nevel eromheen en water dat van je truck geblazen
// wordt. Alles beweegt in de shader; per beeld veranderen alleen de standen van het portaal.
import * as T from 'three';
import { U } from './materials.js';
import { BX } from './halbeeld.js';
const { random, max, min } = Math;
const ALPHA = m => { m.transparent = true; m.depthWrite = false; m.blending = T.CustomBlending; m.blendSrc = T.OneFactor; m.blendDst = T.OneMinusSrcAlphaFactor; m.blendSrcAlpha = T.ZeroFactor; m.blendDstAlpha = T.OneFactor; return m; };
/** plek van een druppel op tijd f (0-1): in de assen van de hal, y = hoogte, z = achteruit */
const PLEK = /* glsl */`
uniform float uT; uniform vec4 uS; /* z van het portaal, hoogte dakborstel, plek zijborstels, hoogte droogbalk */ uniform vec4 uA; /* borstelen, spoelen, blazen, draaiing */
float ks(float n) { return fract(sin(n * 91.17) * 43758.5453); }
vec3 plek(vec4 r, float s, float f, out float a) {
  float k = r.x > .5 ? 1. : -1., h = r.y; a = 0.;
  if (s < .5) { a = max(uA.y, uA.x * .45); vec3 o = vec3(k * 2.52, .35 + h * 4.1, uS.x - .62 + (r.z - .5) * .10), d = vec3(-k * 7.2, (r.w - .5) * 2.4, (r.z - .5) * 1.8); return o + d * f * .19 + vec3(0., -2.2 * f * f * .036, 0.); }
  if (s < 1.5) { a = max(uA.y, uA.x * .35); vec3 o = vec3((h - .5) * 2.7, 4.72, uS.x - .62 + (r.z - .5) * .10), d = vec3((h - .5) * 1.6, -7.5, (r.w - .5) * 1.8); return o + d * f * .16; }
  if (s < 2.5) { a = uA.x; float w = h * 6.2832, t = f * .42; vec2 u = vec2(cos(w), sin(w)), v = vec2(-u.y, u.x) * k * (2.4 + r.w * 3.4) + u * 1.3; vec2 q = u * .5 + v * t; return vec3(k * uS.z + q.x, r.z * 4.2 + .1 - 4.4 * t * t, uS.x + k * .42 * -1. + q.y); }
  if (s < 3.5) { a = uA.x; float w = h * 6.2832, t = f * .40; vec2 u = vec2(cos(w), sin(w)), v = vec2(-u.y, u.x) * (2.4 + r.w * 3.4) + u * 1.3; vec2 q = u * .46 + v * t; return vec3((r.z - .5) * 2.5, uS.y + q.x - 4.4 * t * t, uS.x + q.y); }
  a = uA.z; float t = f * .55; return vec3((h - .5) * 2.6, uS.w - .38 + (.5 + 3.4 * r.w) * t - 4.6 * t * t, uS.x - .6 + (r.z - .35) * 9. * t);
}`;
export class Sproei {
  constructor(scene, n = 5200) {
    const g = new T.BufferGeometry(), A = new Float32Array(8 * n), S = new Float32Array(4 * n), K = [.27, .15, .30, .16, .12]; let q = 0, m = 0; for (let i = 0; i < n; i++) { if (i >= (m + K[q]) * n && q < 4) m += K[q++]; const r = [random(), random(), random(), random()]; A.set([...r, ...r], 8 * i); const f = random(); S.set([q, f, q, f + 2], 4 * i); } g.setAttribute('position', new T.BufferAttribute(new Float32Array(6 * n), 3)); g.setAttribute('aR', new T.BufferAttribute(A, 4)); g.setAttribute('aS', new T.BufferAttribute(S, 2));
    const u = this.u = { uT: { value: 0 }, uS: { value: new T.Vector4() }, uA: { value: new T.Vector4() }, uC: { value: new T.Vector3(.5, .5, .5) }, uNoise: U.uNoise }; this.m = new T.Group(); this.m.matrixAutoUpdate = false;
    this.l = new T.LineSegments(g, ALPHA(new T.ShaderMaterial({ uniforms: u, vertexShader: PLEK + /* glsl */`attribute vec4 aR; attribute vec2 aS; varying float vA; void main() { float e = step(1.5, aS.y), f0 = aS.y - 2. * e, sn = aS.x < 1.5 ? 5.2 : 2.3, t = uT * sn + f0, n = floor(t), f = fract(t), a; vec4 r = fract(aR + vec4(ks(n), ks(n + 1.7), ks(n + 3.1), ks(n + 4.3)) * step(1.5, aS.x)); vec3 p = plek(r, aS.x, min(1., f + e * (aS.x < 1.5 ? .16 : .055)), a); vA = a * (aS.x < 1.5 ? .20 : .26 * (1. - f)) * (1. - .7 * e); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`, fragmentShader: 'uniform vec3 uC; varying float vA; void main() { gl_FragColor = vec4(uC * vA, vA); }' })));
    // nevel: zachte wolkjes rond de borstels en onder de sproeiers
    const M = 150, pl = new T.PlaneGeometry(1, 1), w = new T.InstancedBufferGeometry(), R = new Float32Array(4 * M), Z = new Float32Array(2 * M); w.setAttribute('position', pl.attributes.position); w.setIndex(pl.index); for (let i = 0; i < M; i++) { R.set([random(), random(), random(), random()], 4 * i); Z.set([i % 5, random()], 2 * i); } w.setAttribute('aR', new T.InstancedBufferAttribute(R, 4)); w.setAttribute('aS', new T.InstancedBufferAttribute(Z, 2)); w.instanceCount = M;
    this.w = new T.Mesh(w, ALPHA(new T.ShaderMaterial({ uniforms: u, vertexShader: PLEK + /* glsl */`attribute vec4 aR; attribute vec2 aS; varying vec2 vU; varying float vA, vS; void main() { float t = uT * .55 + aS.y, n = floor(t), f = fract(t), a; vec4 r = fract(aR + vec4(ks(n), ks(n + 1.7), ks(n + 3.1), ks(n + 4.3))); vec3 p = plek(r, aS.x, .35 + .4 * r.w, a); p.xz += (r.zw - .5) * f * .9; p.y += (.25 - r.y * .5) * f; vU = position.xy; vS = aS.y * 3. + n * .31; vA = a * .16 * sin(3.1416 * f); vec4 v = modelViewMatrix * vec4(p, 1.); vA *= smoothstep(.5, 2.4, -v.z); v.xy += position.xy * (.9 + 1.5 * f); gl_Position = projectionMatrix * v; }`, fragmentShader: 'uniform vec3 uC; uniform sampler2D uNoise; varying vec2 vU; varying float vA, vS; void main() { float n = texture2D(uNoise, vU * .30 + vec2(vS, vS * 1.7)).g, a = vA * smoothstep(.5, .05, length(vU)) * (.3 + 1.2 * n); gl_FragColor = vec4(uC * a, a); }' })));
    for (const x of [this.l, this.w]) { x.frustumCulled = false; x.matrixAutoUpdate = false; x.renderOrder = 27; this.m.add(x); } this.m.visible = false; scene.add(this.m);
  }
  /** B: assen van de hal; s: {y, dak, zij, borstel, spoel, balk, blaas} zoals het portaal nu staat */
  zet(dt, B, s, sky) { const u = this.u; u.uT.value += dt; this.m.matrix.copy(B).multiply(_t.makeTranslation(BX, 0, 0)); this.m.matrixWorldNeedsUpdate = true; u.uS.value.set(-s.y, s.dak, 2.15 - (s.zij || 0), s.balk); u.uA.value.set(s.borstel, s.spoel, s.blaas, 0); const L = U.uHalL.value, dag = min(1, max(0, sky.real.y + .06) * 2.4); u.uC.value.set(L.x * 1.5 + .25 * dag, L.y * 1.5 + .28 * dag, L.z * 1.5 + .32 * dag); this.m.visible = s.borstel + s.spoel + s.blaas > .01; }
}
const _t = new T.Matrix4();

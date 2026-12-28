// Nevel als echt volume: opspattend water achter auto's en vrachtwagens, stof uit de berm, en lichtbundels van koplampen
// en lantaarns in mist en regen. Elke wolk is een doos waar per pixel doorheen gelopen wordt, op halve resolutie en
// over de gewone mist heen. Achterlichten, koplampen, zon en lucht verlichten de nevel van binnenuit.
import * as T from 'three';
const { cos, sin, max, min, hypot, PI } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const SPAT = 0, KOPLAMP = 1, LANTAARN = 2;

// maten van de doos in het eigen assenstelsel van het voertuig: x rechts, y omhoog, z naar achteren
const DOOS = /* glsl */`void doos(float k, vec4 s, out vec3 a, out vec3 b) {
  if (k < .5) { float r = s.x + 1.2 + s.z * .035; a = vec3(-r, -.15, -s.w); b = vec3(r, s.y * 1.35, s.z); }
  else if (k < 1.5) { a = vec3(-11., -1.2, -s.z); b = vec3(11., 4.2, .2); }
  else { a = vec3(-s.x, -s.y, -s.x); b = vec3(s.x, .4, s.x); } }
`;
const VS = /* glsl */`attribute vec4 iP, iS, iT, iK; varying vec2 vUv; flat varying vec4 gP, gS, gT, gK; ${DOOS}
void main() { vUv = vec2(0.); gP = iP; gS = iS; gT = iT; gK = iK; float c = cos(iP.w), s = sin(iP.w); vec3 a, b; doos(iT.x, iS, a, b); vec3 q = mix(a, b, position + .5); gl_Position = projectionMatrix * viewMatrix * vec4(vec3(c * q.x + s * q.z, q.y, c * q.z - s * q.x) + iP.xyz, 1.); }`;
const FS = (kop, n) => /* glsl */`${kop}
precision highp sampler3D; uniform sampler3D uVol; uniform vec2 uPh; flat varying vec4 gP, gS, gT, gK; ${DOOS}
// dichtheid van het spatwater: pluimen langs de wielen en een wervelend zog achter de wagen
float dicht(vec3 q) {
  float hw = gS.x, lz = gS.w, ax = abs(q.x), y = max(q.y, 0.), g = clamp((q.z + lz) / lz, 0., 1.), zz = max(q.z, 0.);
  float d = (ax - hw - .10 - .22 * g) / (.30 + .28 * g), pluim = step(q.z, 1.5) * smoothstep(0., .16, g) * exp(-d * d) * exp(-y / (.22 + .50 * g * min(1., gS.y / 2.4))) * (.25 + .55 * g);
  float w = hw + .20 + .040 * zz, h = gS.y * (.36 + .64 * (1. - exp(-zz / 8.))), zog = smoothstep(-.2, 1.2, q.z) * smoothstep(gS.z, gS.z * .55, q.z) * exp(-zz / gS.z * 1.7) * smoothstep(w + .8, w - .9, ax) * exp(-y * y / (h * h) * 1.7);
  float v = max(pluim, zog); if (v < .012) return 0.;
  vec3 p = vec3(q.x, q.y - .35 * gT.z * .05, q.z - gT.z); float a = texture(uVol, p / vec3(6.3, 5.1, 7.9)).r, b = texture(uVol, p.zyx / 2.3 + .37).g;
  return v * smoothstep(.16, .92, a * .62 + b * .38 + v * .30) * 1.7; }
float lamp(vec3 q) { float f = max(.35, -q.z), ax = abs(abs(q.x) - gS.x * (1. - smoothstep(6., 22., f))) / (f + .6), ay = (q.y) / (f + .3); return (smoothstep(.03, -.05, ay) * exp(-ax * ax * 6.) + gT.w * exp(-ax * ax * 9. - ay * ay * 50.)) * smoothstep(-.6, -.12, ay) * 300. / (f * f + 60.); }
void main() {
  vec2 u = gl_FragCoord.xy * uPh; float z = lz(u); vec3 p = vp(u, 1.); float len = length(p); vec3 dir = (uVi * vec4(p / len, 0.)).xyz, o = uCam - gP.xyz; float c = cos(gP.w), s = sin(gP.w);
  vec3 ro = vec3(c * o.x - s * o.z, o.y, s * o.x + c * o.z), rd = vec3(c * dir.x - s * dir.z, dir.y, s * dir.x + c * dir.z), a, b; rd += vec3(equal(rd, vec3(0.))) * 1e-5; doos(gT.x, gS, a, b); vec3 ta = (a - ro) / rd, tb = (b - ro) / rd, tn = min(ta, tb), tf = max(ta, tb);
  float t0 = max(max(tn.x, tn.y), max(tn.z, .2)), t1 = min(min(tf.x, tf.y), min(tf.z, z * len)); if (t1 <= t0) discard; float ds = (t1 - t0) / ${n}., t = t0 + ds * ign(gl_FragCoord.xy), Tr = 1.; vec3 S = vec3(0.);
  if (gT.x < .5) { float mu = dot(dir, uSunD), g = .76, ph = (1. - g * g) / (12.566 * pow(1. + g * g - 2. * g * mu, 1.5)) * .85 + .045; vec3 am = mix(verte(dir), skyTex(vec3(dir.x * .3, 1., dir.z * .3)).rgb, .45), zon = uSunC * ph * sh(uCam + dir * mix(t0, t1, .5), mix(t0, t1, .5) / len);
    for (int i = 0; i < ${n}; i++, t += ds) { vec3 q = ro + rd * t; float de = dicht(q) * gT.y * smoothstep(1., 8., t); if (de < 2e-4) continue; float e = exp(-de * ds); vec3 r1 = q - vec3(gS.x * .82, gK.a, .1), r2 = q - vec3(-gS.x * .82, gK.a, .1);
      vec3 L = am * (.50 + .55 * smoothstep(0., gS.y, q.y)) + zon * (.5 + .5 * smoothstep(0., gS.y * .6, q.y)) + vec3(1., .035, .015) * gT.w * (1. / (dot(r1, r1) + .10) + 1. / (dot(r2, r2) + .10)) + uHC.rgb * beam(uCam + dir * t) * .10 + LAMP * uLamp * .012; S += Tr * (1. - e) * L * gK.rgb; Tr *= e; } }
  else if (gT.x < 1.5) { for (int i = 0; i < ${n}; i++, t += ds) { vec3 q = ro + rd * t; float de = uFog.x * exp(-max(0., q.y + gP.y - uGrd) / uFog.y); vec3 l = normalize(vec3(q.x * .8, q.y, q.z)); float mu = -dot(l, rd), k = 1.5625 - 1.5 * mu, ph = .0348 / (k * sqrt(k)); S += de * ds * lamp(q) * ph; } S *= gK.rgb * gT.y; }
  else { for (int i = 0; i < ${n}; i++, t += ds) { vec3 q = ro + rd * t; float f = max(.05, -q.y), r = length(q.xz) / f, de = uFog.x * exp(-max(0., q.y + gP.y - uGrd) / uFog.y); S += de * ds * smoothstep(1.7, .3, r) / (dot(q, q) + .5); } S *= gK.rgb * gT.y; }
  gl_FragColor = vec4(S, Tr); }`;

export class Nevel {
  /** kop: gedeelde shadercode, u: uniforms van de gewone mist */
  constructor(renderer, kop, u, sky) {
    this.r = renderer; this.kop = kop; const n = this.cap = 56, g = this.g = new T.InstancedBufferGeometry(), b = new T.BoxGeometry(1, 1, 1); g.setAttribute('position', b.attributes.position); g.setIndex(b.index); this.A = {}; for (const k of ['iP', 'iS', 'iT', 'iK']) { this.A[k] = new T.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(T.DynamicDrawUsage); g.setAttribute(k, this.A[k]); } g.instanceCount = 0;
    this.u = { ...u, uVol: sky.u.uVol, uPh: { value: new T.Vector2() } }; this.sc = new T.Scene(); this.sc.matrixWorldAutoUpdate = false; this.m = new T.Mesh(g, null); this.m.frustumCulled = false; this.sc.add(this.m); this.L = []; this.n = 0; this.max = 0; this.rol = new Map();
  }
  setQuality(q) { this.max = q.nevel || 0; this.m.material?.dispose(); const M = new T.ShaderMaterial({ vertexShader: VS, fragmentShader: FS(this.kop, q.nevelS || 8), uniforms: this.u, side: T.BackSide, transparent: true, depthTest: false, depthWrite: false, toneMapped: false }); M.blending = T.CustomBlending; M.blendSrc = T.OneFactor; M.blendDst = T.SrcAlphaFactor; M.blendSrcAlpha = T.ZeroFactor; M.blendDstAlpha = T.SrcAlphaFactor; this.m.material = M; }
  begin(cam) { this.L.length = 0; this.cam = cam; }
  _bij(d, P, S, K, C) { this.L.push({ d, P, S, K, C }); }
  /** spatwater of stof. x,y,z: achterkant op de weg, a: hoek van het model, hw: halve breedte, h: hoogte, l: lengte tot de vooras, v: m/s, k: sterkte, rem: achterlichten 0-1-6 */
  spat(id, x, y, z, a, hw, h, l, v, k, dt, rem = 0, kleur = null) {
    const d = hypot(x - this.cam.x, z - this.cam.z); let e = this.rol.get(id); if (!e) this.rol.set(id, e = { s: (this.rol.size * 7.3) % 40 }); e.s += v * .62 * dt; e.f = 0; if (d > 170 || k < .02 || !this.max) return; const c = kleur || [1, 1, 1], L = (h > 2 ? 7 : 3.5) + v * (h > 2 ? .95 : .42);
    this._bij(d, [x, y, z, a], [hw, h, L, l], [SPAT, k * clamp(1 - (d - 110) / 60, 0, 1), e.s % 497.7, rem * .034], [...c, h > 2 ? 1. : .8]);
  }
  /** lichtbundel vóór een voertuig. x,y,z: tussen de koplampen, a: hoek van het model, hw: halve afstand tussen de lampen */
  koplamp(x, y, z, a, hw, k, groot = 0) { const d = hypot(x - this.cam.x, z - this.cam.z); if (d > 230 || !this.max) return; this._bij(d, [x, y, z, a], [hw, 0, 34, 0], [KOPLAMP, k * clamp(1 - (d - 170) / 60, 0, 1), 0, groot], [5.2, 5.0, 4.6, 0]); }
  lantaarn(x, y, z, h, k) { const d = hypot(x - this.cam.x, z - this.cam.z); if (d > 150 || !this.max) return; this._bij(d + 25, [x, y, z, 0], [min(9, h * .95), h + .3, 0, 0], [LANTAARN, k * clamp(1 - (d - 100) / 50, 0, 1), 0, 0], [.98, .80, .56, 0]); }
  end() {
    const L = this.L, m = min(this.max, this.cap); if (L.length > m) { L.sort((a, b) => a.d - b.d); L.length = m; } L.sort((a, b) => b.d - a.d); this.n = L.length; for (const [k, e] of this.rol) if (++e.f > 90) this.rol.delete(k);
    L.forEach((q, i) => { this.A.iP.array.set(q.P, i * 4); this.A.iS.array.set(q.S, i * 4); this.A.iT.array.set(q.K, i * 4); this.A.iK.array.set(q.C, i * 4); }); this.g.instanceCount = this.n; for (const k in this.A) { const a = this.A[k]; a.clearUpdateRanges(); a.addUpdateRange(0, this.n * 4); a.needsUpdate = true; }
  }
  /** over de gewone mist heen tekenen */
  teken(doel, cam) { if (!this.n) return; const r = this.r, a = r.autoClear; this.u.uPh.value.set(1 / doel.width, 1 / doel.height); r.autoClear = false; r.setRenderTarget(doel); r.render(this.sc, cam); r.autoClear = a; }
}

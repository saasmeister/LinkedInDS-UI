// Echt gras: elke pol staat op een vast rooster rond de camera en zoekt zelf op hoe hoog de grond is en wat er groeit.
// De pollen, kruiden en bloemen zijn opgebouwd uit gescande sprieten en bladeren (zie tools/groen/gras.py).
// Daarvoor tekent de grafische kaart af en toe een luchtfoto van de omgeving: hoogte, soort begroeiing en afstand tot het asfalt.
// Dezelfde truc geeft een kaart van de boomkronen, zodat het onder de bomen echt donkerder is.
import * as T from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { surface, U } from './materials.js';
import { DEK, DOOR, foliage, NB } from './trees.js';
import { BOMEN } from './bomen.js';
import { GRAS as VEL } from './grasdata.js';
import { K } from './vlak.js';
const { hypot, round, ceil } = Math;
const C = Object.fromEntries(VEL.map((e, i) => [e.naam, i]));
export const GV = { uGs: { value: null }, uGsn: { value: null }, uCe: { value: VEL.map(e => new T.Vector4(...e.uv)) }, uCm: { value: VEL.map(e => new T.Vector2(e.b, e.h)) } };
/** het vel met alle pollen inladen */
export async function laadGras(base, renderer, tick = () => {}) {
  const tex = async (f, srgb) => { const a = await fetch(`${base}groen/${f}`); if (!a.ok) throw new Error(`Bestand ${f} ontbreekt (${a.status})`); const t = new T.Texture(await createImageBitmap(await a.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })); t.flipY = false; t.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy()); t.minFilter = T.LinearMipmapLinearFilter; if (srgb) t.colorSpace = T.SRGBColorSpace; t.needsUpdate = true; tick(); return t; };
  [GV.uGs.value, GV.uGsn.value] = await Promise.all([tex('gras_c.webp', true), tex('gras_n.webp')]);
}
const VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const VORM = f => `varying vec3 vL; varying float vK, vY; void main() { vL = position; vK = ${f}; vec4 w = modelMatrix * vec4(position, 1.); vY = w.y; gl_Position = projectionMatrix * viewMatrix * w; }`;
// r hoogte, g soort (0 niets, 1 berm, 2 oever, 3 weiland, 4 tulpen, 5 heide, 6 ruigte, 7 gazon, 8 perk, 9 duin, 10 loofbos, 11 naaldbos), b asfalt, a richting van de tulpenbedden
const LAND = /* glsl */`uniform sampler2D uS0, uS1; uniform float uY; varying vec3 vL; varying float vK, vY;
void main() { vec2 su = vec2(vL.x, vL.z + 1000.) / 1000.; float s = 1., an = 0.; { vec4 a = texture2D(uS0, su), b = texture2D(uS1, su); if (b.r > .5) discard; ivec2 z = textureSize(uS1, 0); float gi = floor(texelFetch(uS1, clamp(ivec2(su * vec2(z)), ivec2(0), z - 1), 0).g * 255. + .5), id = floor(gi / 16.); an = mod(gi, 16.);
    s = b.r > .16 ? 2. : a.b > .45 ? 0. : a.g > .5 ? (id > .5 && id < 1.5 ? 11. : 10.) : a.r > .5 ? (id < 1.5 ? 3. : id > 4.5 && id < 5.5 ? 4. : id > 6.5 && id < 7.5 ? 5. : id > 7.5 && id < 8.5 ? 6. : id > 8.5 && id < 9.5 ? 9. : id > 9.5 && id < 10.5 ? 7. : 0.) : 1.; } gl_FragColor = vec4(vY - uY, s, 0., an); }`;
const WEG = 'uniform float uY; varying float vY; varying vec3 vL; varying float vK; void main() { gl_FragColor = vec4(vY - uY, 0., 1., 1.); }';
// officiële kaart: k = soort ondergrond; 20 = groen zonder pollen (akker, zand), 0 = verharding
const SOORT = new Float32Array(64); for (const [n, s] of Object.entries({ berm: 1, gras: 7, perk: 8, erf: 0, tuin: 20, oever: 2, ruig: 6, bos: 10, naaldbos: 11, weiland: 3, akker: 20, zand: 20, zandweg: 20, pad: 20 })) SOORT[K[n]] = s;
const VLAK_V = `attribute float k; uniform float uSo[64]; varying float vS, vY; void main() { vS = uSo[int(k + .5)]; vec4 w = modelMatrix * vec4(position, 1.); vY = w.y; gl_Position = projectionMatrix * viewMatrix * w; }`;
const VLAK_F = 'uniform float uY; varying float vS, vY; void main() { gl_FragColor = vec4(vY - uY, vS > 15.5 ? 0. : vS, vS < .5 ? 1. : 0., 0.); }';
const RAND = /* glsl */`varying vec2 vUv; uniform sampler2D tC; uniform float uPm; void main() { vec4 c = texture2D(tC, vUv); float n = c.b * 9.; if (n < 1.) for (int i = 0; i < 24; i++) { float a = float(i) * .7854 + (i > 7 ? .39 : 0.), r = i < 8 ? .45 : i < 16 ? 1.1 : 2.0; if (texture2D(tC, vUv + vec2(cos(a), sin(a)) * r * uPm).b > .5) { n = max(n, i < 8 ? 9. : i < 16 ? 5.5 : 2.5); } } gl_FragColor = vec4(c.rg, min(n / 9., 1.), c.a); }`;
const KROON_V = `attribute vec3 bP, bQ; varying vec2 vU; uniform float uHW[${NB}]; void main() { int k = int(bQ.x + .5); float r = uHW[k] * bQ.y * 1.35 + .5; vU = vec2(position.x * 2., position.y * 2. - 1.); vec4 w = modelMatrix * vec4(bP + vec3(vU.x * r, 0., vU.y * r), 1.); gl_Position = projectionMatrix * viewMatrix * w; }`;
const KROON_F = 'varying vec2 vU; void main() { float d = length(vU); gl_FragColor = vec4(smoothstep(1., .25, d) * .62, 0., 0., 0.); }';

// lantaarn: lichtvlek op de grond, het felst vlak naast de voet van de paal
const LAMP_V = 'attribute vec4 iL; varying vec2 vU; void main() { vU = vec2(position.x * 2., position.y * 2. - 1.) * 3.; vec4 w = modelMatrix * vec4(iL.xyz + vec3(vU.x, 0., vU.y) * iL.w, 1.); gl_Position = projectionMatrix * viewMatrix * w; }';
// g = licht op de grond, ba = licht van opzij: wijst naar de paal en is langer naarmate het licht schuiner invalt
const LAMP_F = 'varying vec2 vU; void main() { float r = length(vU), k = pow(1. + r * r, -1.5) * (1. + 1.1 * min(r, 1.)) * smoothstep(3., 1.8, r); gl_FragColor = vec4(0., k, vU * -k); }';

export class Bodem {
  constructor(renderer) {
    this.r = renderer; this.N = 1024; this.S = 176; const f = (n, o) => { const t = new T.WebGLRenderTarget(n, n, o); t.texture.generateMipmaps = false; return t; }, near = { type: T.HalfFloatType, minFilter: T.NearestFilter, magFilter: T.NearestFilter };
    this.a = f(this.N, { ...near, depthBuffer: true }); this.b = f(this.N, { ...near, depthBuffer: false }); this.k = f(512, { type: T.HalfFloatType, depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter }); this.KS = 720;
    const v = x => ({ value: x }), M = (vs, fs, u, o = {}) => new T.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, uniforms: u, side: T.DoubleSide, toneMapped: false, blending: T.NoBlending, ...o }); this.uY = v(0);
    this.mL = M(VORM('0.'), LAND, { uS0: v(null), uS1: v(null), uY: this.uY }); this.mW = M(VORM('0.'), WEG, { uY: this.uY }); this.mV = M(VLAK_V, VLAK_F, { uY: this.uY, uSo: v(SOORT) }); this.mR = M(VS, RAND, { tC: v(this.a.texture), uPm: v(1 / this.S) }, { depthTest: false, depthWrite: false }); this.mK = M(KROON_V, KROON_F, { uHW: v(BOMEN.map(b => b.kr * 1.45)) }, { depthTest: false, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcColorFactor }); this.mP = M(LAMP_V, LAMP_F, {}, { depthTest: false, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor });
    this.sc = new T.Scene(); this.sk = new T.Scene(); this.sc.matrixWorldAutoUpdate = this.sk.matrixWorldAutoUpdate = false; this.cam = new T.OrthographicCamera(-1, 1, 1, -1, 1, 900); this.cam.up.set(0, 0, -1); this.quad = new FullScreenQuad(this.mR); this.m = new Map(); this.x = this.z = this.kx = this.kz = 1e9; U.uBod.value = this.b.texture; U.uKr.value = this.k.texture; this.gras = false;
  }
  /** blok erbij of weg */
  blok(c, geo) { const L = []; const mk = (g, mat, sc) => { const m = new T.Mesh(g, mat); m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false; m.userData.c = c; sc.add(m); L.push(m); return m; }; if (geo.land && !c.lod) mk(geo.land, this.mL, this.sc).onBeforeRender = () => { const u = this.mL.uniforms; u.uS0.value = c.tex[0]; u.uS1.value = c.tex[1]; this.mL.uniformsNeedUpdate = true; }; if (geo.vlak && !c.lod) mk(geo.vlak, this.mV, this.sc); if (geo.road && !c.lod) mk(geo.road, this.mW, this.sc); if (c.o.erf?.length && !c.lod) { const I = [], n = c.o.erf.length / 12; for (let i = 0; i < n; i++) I.push(4 * i, 4 * i + 1, 4 * i + 2, 4 * i, 4 * i + 2, 4 * i + 3); const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(c.o.erf, 3)); g.setIndex(I); g.boundingSphere = new T.Sphere(new T.Vector3(500, 10, -500), 780); mk(g, this.mW, this.sc).userData.los = true; } if (geo.trees && !c.lod) mk(geo.trees, this.mK, this.sk); if (c.o.lamps?.length && !c.lod) { const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-.5, 0, 0, .5, 0, 0, .5, 1, 0, -.5, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('iL', new T.InstancedBufferAttribute(c.o.lamps, 4)); g.instanceCount = c.o.lamps.length / 4; g.boundingSphere = new T.Sphere(new T.Vector3(500, 10, -500), 780); mk(g, this.mP, this.sk).userData.los = true; } if (L.length) this.m.set(c, L); this.vuil = true; }
  weg(c) { const L = this.m.get(c); if (!L) return; for (const m of L) { m.removeFromParent(); if (m.userData.los) m.geometry.dispose(); } this.m.delete(c); this.vuil = true; }
  _teken(sc, doel, x, z, S, y) { const c = this.cam, h = S / 2, r = this.r, al = r.getClearAlpha(), cl = r.getClearColor(this._c ||= new T.Color()), au = r.shadowMap.autoUpdate, nd = r.shadowMap.needsUpdate, old = r.getRenderTarget(), ac = r.autoClear; c.left = -h; c.right = h; c.top = h; c.bottom = -h; c.position.set(x, y + 420, z); c.lookAt(x, y, z); c.updateProjectionMatrix(); c.updateMatrixWorld(true); for (const o of sc.children) { o.matrixWorld.copy(o.userData.c.g.matrixWorld); o.modelViewMatrix.identity(); } r.shadowMap.autoUpdate = false; r.shadowMap.needsUpdate = false; r.autoClear = false; r.setClearColor(0, 0); r.setRenderTarget(doel); r.clear(); r.render(sc, c); r.setClearColor(cl, al); r.setRenderTarget(old); r.shadowMap.autoUpdate = au; r.shadowMap.needsUpdate = nd; r.autoClear = ac; }
  /** cam: plaats; vx,vz: vooruit verschoven midden van het gras */
  update(cam, vx, vz, dirty) {
    const d = dirty || this.vuil; if (this.gras) { const X = cam.x + vx, Z = cam.z + vz; if (d || hypot(X - this.x, Z - this.z) > 14) { const p = this.S / this.N; this.x = round(X / p) * p; this.z = round(Z / p) * p; this.uY.value = round(cam.y); this._teken(this.sc, this.a, this.x, this.z, this.S, cam.y); const old = this.r.getRenderTarget(); this.r.setRenderTarget(this.b); this.quad.render(this.r); this.r.setRenderTarget(old); U.uBo.value.set(this.x, this.z, 1 / this.S, this.uY.value); } } else U.uBo.value.z = 0;
    if (d || hypot(cam.x - this.kx, cam.z - this.kz) > 60) { const p = this.KS / 512; this.kx = round(cam.x / p) * p; this.kz = round(cam.z / p) * p; this._teken(this.sk, this.k, this.kx, this.kz, this.KS, cam.y); U.uKm.value.set(this.kx, this.kz, 1 / this.KS, 0); } this.vuil = false;
  }
}

function pol(n) { const P = [], Q = [], I = []; let k = 0; for (let i = 0; i < n; i++) { const a = i * Math.PI / n + .3, c = Math.cos(a), s = Math.sin(a), o = n > 2 ? (i - 1) * .16 : 0; for (const [u, v] of [[-.5, 0], [.5, 0], [.5, 1], [-.5, 1]]) { P.push(c * u - s * o, v, s * u + c * o); Q.push(u + .5, v); } I.push(k, k + 1, k + 2, k, k + 2, k + 3); k += 4; } const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(P.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setAttribute('uv', new T.Float32BufferAttribute(Q, 2)); g.setIndex(I); return g; }
// Wat groeit waar: langs het asfalt gemaaid, verderop langer, met plekken fluitenkruid, paardenbloemen, brandnetels en dor gras.
const KIES = /* glsl */`
    if (s < 1.5) {
      if (wg > .5) { k = ${C.kort1} + int(h.z * 2.99); hg *= 1.5; br = wg > .9 ? .6 : .9; }
      else if (wg < .1 && kies < .22 * smoothstep(.57, .68, pl)) { k = ${C.fluit}; hg = .70 + .35 * h2.y; br = .85; }
      else if (wg < .1 && kies > 1. - .12 * smoothstep(.56, .67, n1 * .7 + n0 * .3)) { k = ${C.margriet}; hg = .75 + .40 * h2.y; br = .9; }
      else if (wg < .1 && kies > .42 && kies < .42 + .16 * smoothstep(.56, .67, 1. - n1 * .7 - n0 * .3)) { k = ${C.kruis}; hg = .8 + .45 * h2.y; br = .9; }
      else if (wg < .1 && kies < .60 * ho) { k = h2.z < .5 ? ${C.lang1} : ${C.lang2}; hg = .45 + .40 * h2.y; br = .9; }
      else if (kies > 1. - .09 * smoothstep(.57, .68, 1. - pl)) { k = ${C.paardenbloem}; hg = .9 + .4 * h2.y; }
      else if (kies > .98 - .38 * smoothstep(.50, .68, n0 * .5 + n2 * .5)) { k = ${C.dor}; hg *= .85; }
      else k = int(h.z * 2.99); }
    else if (s < 2.5) { if (n1 > .47 && wg < .1) { k = ${C.riet}; hg = .85 + .40 * h2.y; keep = 2.6; } else if (kies < .35 * smoothstep(.50, .62, pl)) { k = ${C.netel}; hg = .75 + .4 * h2.y; } else { k = h2.z < .5 ? ${C.lang1} : ${C.lang2}; hg = .55 + .45 * h2.y; } }
    else if (s < 3.5) { if (kies > 1. - .16 * smoothstep(.55, .68, pl)) k = ${C.paardenbloem}; else k = kies < .15 ? ${C.berm3} : ${C.weide}; hg = (.50 + .50 * h2.z) * mix(.7, 1.15, n1); ti *= vec3(.94, 1.03, .94); }
    else if (s < 4.5) { // zelfde bedden en kleuren als het veld in de verte (grondmat.js)
      float a = b.a / 16. * 3.14159, c = dot(mod(p, 1000.), vec2(-sin(a), cos(a))), n = floor(c / 9.), f = fract(c / 9.), v = h21v(vec2(n, b.a + 3.)); k = ${C.tulp}; hg = .85 + .25 * h2.y; tulp = 1.; if (abs(fract(c / 1.8) - .5) * 2. < .16 || f < .05 || f > .95) keep = 0.;
      ti = v < .2 ? vec3(.62, .02, .025) : v < .38 ? vec3(.80, .52, .02) : v < .54 ? vec3(.72, .10, .26) : v < .68 ? vec3(.25, .03, .26) : v < .8 ? vec3(.78, .74, .66) : v < .92 ? vec3(.80, .18, .015) : vec3(.30, .34, .62); }
    else if (s < 5.5) { if (kies < .78) { k = ${C.heide}; hg = .7 + .6 * h2.y; } else { k = ${C.dor}; hg *= .9; } }
    else if (s < 6.5) { if (kies < .75 * smoothstep(.56, .64, pl)) { k = ${C.netel}; hg = .7 + .5 * h2.y; } else if (kies < .45 * smoothstep(.54, .66, 1. - pl)) { k = ${C.fluit}; hg = .8 + .4 * h2.y; } else if (kies < .80) { k = h2.z < .5 ? ${C.lang1} : ${C.lang2}; hg = .55 + .45 * h2.y; } else k = ${C.berm1}; if (wg > .5) hg *= .6; }
    else if (s < 7.5) {
      if (wg < .7 && ho > .75) { k = int(h.z * 2.99); hg *= .75; } else if (wg < .9 && kies > 1. - .07 * smoothstep(.60, .72, pl)) { k = ${C.madelief}; hg = .9 + .4 * h2.y; } else if (kies > 1. - .022 * smoothstep(.57, .70, 1. - pl)) { k = ${C.paardenbloem}; hg = .75 + .4 * h2.y; } else k = ${C.kort1} + int(h.z * 2.99);
      if (wg > .9) br = .5; }
    else if (s < 8.5) { vec2 pv = p + (h2.xy - .5) * 1.6; float v = h21v(floor((pv + 1.7 * sin(pv.yx * .37)) / 7.5)); // plantvakken met een rafelige rand
      k = ${C.struik}; keep = wg > .9 ? 1.4 : 3.4; hg = .7 + .7 * v + .3 * h2.y; br = wg > .9 ? .6 : 1.1; ti = (v < .62 ? vec3(1.) : v < .80 ? vec3(1.42, 1.22, .8) : v < .97 ? vec3(.85, 1.02, 1.15) : vec3(1.55, .92, .86)) * (.8 + .4 * h2.z); }
    else if (s < 9.5) { k = ${C.dor}; hg = 1.0 + .6 * h2.y; keep = 5.5; ti *= vec3(1.08, 1.06, 1.05); }
    else { // bosgrond: plekken met bramen en varens, bosgras waar licht valt en daartussen kaal blad; onder dennen vooral smele en bosbes
      float nd = step(10.5, s), br1 = smoothstep(.52, .60, pl), va = smoothstep(.53, .61, n1 * .65 + n2 * .35), li = smoothstep(.44, .60, n0 * .45 + n2 * .55), z = h2.z;
      if (kies < .62 * br1 * (1. - .75 * nd)) { k = ${C.braam}; hg = .60 + .70 * h2.y; keep = 2.6; ti *= vec3(.92, .96, .9); }
      else if (kies < .62 * br1 * nd + .02) { k = ${C.bosbes}; hg = .70 + .50 * h2.y; keep = 6.; br = 1.1; }
      else if (kies > 1. - .55 * va) { k = z < .55 ? ${C.varen} : ${C.varen2}; hg = .65 + .50 * h2.y; keep = 1.5; ti *= z < .2 ? vec3(1.25, 1.02, .8) : vec3(1.); }
      else { k = z < mix(.45, .85, nd) ? ${C.smele} : z < .8 ? ${C.lang2} : ${C.netel}; hg = (k == ${C.smele} ? .75 : .45) + .45 * h2.y; keep = mix(.35, mix(3.4, 7., nd), li); ti *= mix(vec3(.90, .95, .90), vec3(1.05, 1.02, .92), nd); }
      if (wg > .5) hg *= .7; }`;
const mat = u => foliage(surface({ key: 'pol', def: { THRU: 1, BLAD: 1 }, u: { ...u, ...GV }, vh: /* glsl */`attribute vec2 iC; uniform sampler2D uBod, uNoise; uniform vec4 uBo, uGr, uRi, uZog[4], uCe[${VEL.length}]; uniform vec3 uMi; uniform vec2 uCm[${VEL.length}]; varying vec4 vG; varying vec3 vTi; varying vec2 vU2;
float h21v(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 h3(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }`, vn: 'objectNormal = vec3(0., 1., 0.);', v: /* glsl */`{ vec2 ce = floor((uMi.xz + uRi.zw) / uGr.x) + iC; vec3 h = h3(mod(ce, uGr.y)), h2 = h3(mod(ce, uGr.y) + 71.7); vec2 xz = (ce + h.xy) * uGr.x, bu = (xz - uBo.xy) * uBo.z; vec4 b = textureLod(uBod, vec2(bu.x + .5, .5 - bu.y), 0.); float d = length(vec3(xz.x - uMi.x, (b.r + uBo.w - uMi.y) * .6, xz.y - uMi.z)), s = floor(b.g + .5), fd = (1. - smoothstep(uRi.y * .72, uRi.y, d)) * smoothstep(uRi.x - 5., uRi.x, d + step(uRi.x, .1) * 9.);
  transformed = vec3(0., -1e4, 0.); vG = vec4(0.); vTi = vec3(0.); vU2 = vec2(0.); if (abs(bu.x) < .495 && abs(bu.y) < .495 && s > .5 && fd > .02) {
    vec2 p = vec2(xz.x, -xz.y); float n0 = textureLod(uNoise, p / 250., 0.).r, n1 = textureLod(uNoise, p / 40., 0.).g, n2 = textureLod(uNoise, p / 8., 0.).b, pl = textureLod(uNoise, p / 23. + .37, 0.).r, ho = smoothstep(.46, .62, n1 * .5 + n2 * .5), wg = b.b, kies = h2.x, br = 1., hg = .72 + .56 * h2.z, keep = 99., tulp = 0.; int k = 0; // keep = pollen per vierkante meter
    vec3 ti = mix(vec3(.88, .95, .90), vec3(1.12, 1.05, 1.), n0) * (.84 + .32 * n1) * (.90 + .20 * h2.z);${KIES}
    if (fract(h2.y * 37.1) < keep * uGr.x * uGr.x) {
    vec2 sz = uCm[k] * vec2(br * uGr.z, hg); float a = h.z * 40., ca = cos(a), sa = sin(a), f = smoothstep(.0, .5, fd); vec3 q = vec3(ca * position.x + sa * position.z, position.y, -sa * position.x + ca * position.z); q.xz *= sz.x; q.y *= sz.y * f; float w = position.y * position.y * sz.y; q.xz += (h2.xy - .5) * w * .5; q.xz += uWind * w * (.13 + .13 * sin(uT * 2.1 + xz.x * .35 + xz.y * .27) + .06 * sin(uT * 5.3 + xz.x * 1.7));
    for (int i = 0; i < 4; i++) { vec4 z = uZog[i]; if (z.w <= 0.) continue; vec2 o = xz - z.xy, r = vec2(cos(z.z), -sin(z.z)); float l = dot(o, r), t = dot(o, vec2(-r.y, r.x)), kr = z.w * exp(-t * t * .035) * smoothstep(7., 3., l) * smoothstep(-34., -4., l); q.xz += (r * .8 + vec2(-r.y, r.x) * sign(t) * .7) * w * kr * (.75 + .55 * sin(uT * 17. + xz.x * 2.1 + xz.y * 1.7)); q.y *= 1. - .30 * kr * position.y; }
    transformed = vec3(xz.x, b.r + uBo.w - .012, xz.y) + q; vec4 v = uCe[k]; vU2 = v.xy + v.zw * vec2(clamp(h2.y < .5 ? uv.x : 1. - uv.x, .004, .996), 1. - clamp(uv.y, .004, .996)); vG = vec4(uv.y, tulp, d, wg); vTi = ti; } } }`, fh: `uniform float uA2; uniform sampler2D uGs, uGsn; varying vec4 vG; varying vec3 vTi; varying vec2 vU2;\n${DEK}`, f: /* glsl */`
  vec2 du = dFdx(vU2), dv = dFdy(vU2); vec4 l = texture2D(uGs, vU2); vec3 k = texture2D(uGsn, vU2).xyz, dx = dFdx(vWP), dy = dFdy(vWP), V = normalize(cameraPosition - vWP);
  float s = du.x * dv.y - du.y * dv.x < 0. ? -1. : 1.; vec3 t = normalize((dx * dv.y - dy * du.y) * s * 1e5 + 1e-9), b = normalize((dy * du.x - dx * dv.x) * s * 1e5 + 1e-9), n = normalize(cross(dx, dy) * 1e4 + 1e-9); if (dot(n, V) < 0.) n = -n; float al = dek(l.a, du * 2048., dv * 3072., .38) * smoothstep(.10, .42, dot(n, V)); if (al < uA2) discard; k.xy = k.xy * 2. - 1.; vec3 nl = normalize(t * k.x - b * k.y + n * sqrt(max(.06, 1. - dot(k.xy, k.xy))));
  vec3 c = vG.y > .5 ? mix(l.rgb, vTi * l.r * 1.45, clamp((l.r - l.g * 2.) * 5., 0., 1.)) : l.rgb * vTi; c *= mix(1., .80, uWx.x);
  gAO = k.z; gZon = mix(.22, 1., k.z); gRough = .62; gSpec = .32; gDoor = c * ${DOOR} * .85; gBl = (viewMatrix * vec4(nl, 0.)).xyz; gN = normalize(vec3(uSunW.x * .30, .72, uSunW.z * .30) + nl * .62); gRefl = al; diffuseColor.rgb = c;` }, { side: T.DoubleSide }));

export class Gras {
  constructor(scene, q) {
    this.scene = scene; this.u = { uMi: { value: new T.Vector3() }, uZog: { value: [0, 1, 2, 3].map(() => new T.Vector4()) } }; this.R = []; this.vx = this.vz = 0;
    for (const n of [3, 2]) { const u = { ...this.u, uGr: { value: new T.Vector4(.3, 1, 1, 0) }, uRi: { value: new T.Vector4() }, uBod: U.uBod, uBo: U.uBo }, g = pol(n), m = new T.Mesh(g, mat(u)); m.frustumCulled = false; m.receiveShadow = true; m.visible = false; m.layers.set(2); m.renderOrder = 4; scene.add(m); this.R.push({ u, g, m }); } this.setQuality(q);
  }
  /** per km: aantal cellen, deelbaar door 4, anders verspringt het gras als het nulpunt verschuift */
  _ring(r, per, bin, buit, breed) { const cel = 1000 / per, H = buit * .80, n = ceil(H / cel), P = []; for (let j = -n; j < n; j++) for (let i = -n; i < n; i++) P.push(i, j); r.g.setAttribute('iC', new T.InstancedBufferAttribute(new Float32Array(P), 2)); r.g.instanceCount = P.length / 2; r.u.uGr.value.set(cel, per / 4, breed, 0); r.u.uRi.value.set(bin, buit, 0, 0); r.voor = buit * .42; }
  setQuality(q) { this.q = q; this.aan = !!q.pol; U.uGrR.value = 0; for (const r of this.R) r.m.visible = this.aan; if (!this.aan) return; const [a, b, Ri, Ro] = q.pol; this._ring(this.R[0], a, 0, Ri, 1); this._ring(this.R[1], b, Ri - 3, Ro, a / b * .72); this.Ro = Ro; U.uGrR.value = Ro; }
  /** na het plaatsen van de camera. zog: [[x, z, hoek, kracht]] van langsrijdende trucks */
  richt(cam, zog) {
    if (!this.aan) return; const e = cam.matrixWorld.elements, l = hypot(e[8], e[10]) || 1, fx = -e[8] / l, fz = -e[10] / l; this.u.uMi.value.copy(cam.position); for (const r of this.R) { r.u.uRi.value.z = fx * r.voor; r.u.uRi.value.w = fz * r.voor; } this.vx = fx * this.R[1].voor; this.vz = fz * this.R[1].voor; for (let i = 0; i < 4; i++) { const z = zog?.[i], t = this.u.uZog.value[i]; z ? t.set(...z) : t.set(0, 0, 0, 0); }
  }
}

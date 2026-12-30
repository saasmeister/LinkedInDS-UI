// Lucht boven Nederland: 360-gradenfoto's van echte luchten, meegedraaid met de zonnestand van het spel.
// Dezelfde foto is ook de HDRI die alles in de wereld belicht. Zon, maan, sterren en bliksem komen er los bij.
import * as T from 'three';
import { SunLight } from 'three/addons/lights/SunLight.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { U } from './materials.js';

const { PI, sin, cos, asin, atan2, sqrt, exp, max, min, pow, abs } = Math, D = PI / 180, clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, smooth = (v, a, b) => { const x = clamp((v - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
export const E0 = 21;                                                         // kracht van de zon in het spel

/** weersoorten; alles loopt vloeiend in elkaar over */
export const WEER = {
  helder: { naam: 'Helder', cov: .10, dens: .035, base: 1500, dik: 700, cir: .35, vis: 24000, regen: 0, nat: 0, wind: 3, mist: 0, storm: 0 },
  halfbewolkt: { naam: 'Half bewolkt', cov: .44, dens: .045, base: 1100, dik: 1300, cir: .25, vis: 19000, regen: 0, nat: 0, wind: 6, mist: 0, storm: 0 },
  bewolkt: { naam: 'Bewolkt', cov: .82, dens: .022, base: 900, dik: 1100, cir: 0, vis: 13000, regen: 0, nat: 0, wind: 7, mist: .02, storm: 0 },
  motregen: { naam: 'Motregen', cov: .92, dens: .024, base: 600, dik: 1300, cir: 0, vis: 5200, regen: .28, nat: .75, wind: 6, mist: .10, storm: 0 },
  regen: { naam: 'Regen', cov: .90, dens: .030, base: 750, dik: 2200, cir: 0, vis: 4200, regen: .65, nat: 1, wind: 10, mist: .08, storm: .25 },
  onweer: { naam: 'Onweer', cov: .74, dens: .050, base: 800, dik: 4200, cir: 0, vis: 5200, regen: 1, nat: 1, wind: 14, mist: .06, storm: 1 },
  mist: { naam: 'Mist', cov: .97, dens: .020, base: 500, dik: 700, cir: 0, vis: 380, regen: 0, nat: .35, wind: 1, mist: 1, storm: 0 },
};

/** zonnestand; dag = dag van het jaar, uur = lokale zomertijd. Assen: x oost, y omhoog, z zuid */
export function sunDirection(dag, uur, zone = 2, lat = 52.1, lon = 5.3) {
  const g = 2 * PI / 365 * (dag - 1 + (uur - zone - 12) / 24), dec = .006918 - .399912 * cos(g) + .070257 * sin(g) - .006758 * cos(2 * g) + .000907 * sin(2 * g), eq = 229.18 * (.000075 + .001868 * cos(g) - .032077 * sin(g) - .014615 * cos(2 * g) - .040849 * sin(2 * g));
  const h = ((uur - zone) * 60 + eq + 4 * lon) / 4 - 180, H = h * D, L = lat * D, s = sin(L) * sin(dec) + cos(L) * cos(dec) * cos(H), e = asin(s), az = atan2(-sin(H) * cos(dec), sin(dec) * cos(L) - cos(dec) * sin(L) * cos(H)); return new T.Vector3(cos(e) * sin(az), s, -cos(e) * cos(az));
}
const bR = [5.8e-6, 13.5e-6, 33.1e-6], bO = [.65e-6, 1.88e-6, .085e-6];
/** kleur van het zonlicht na de reis door de dampkring */
function sunColor(sy, mie, h = 0) { const e = asin(clamp(sy, -1, 1)) / D, m = 1 / (max(sin(max(e, -1.5) * D), 0) + .15 * pow(max(e, -1.5) + 3.885, -1.253)), k = exp(-h / 8000), km = exp(-h / 1200), low = clamp((e + 1.2) / 1.6, 0, 1); return bR.map((r, i) => exp(-(r * 8000 * k + mie * 1.1 * 1200 * km + bO[i] * 15000) * min(m, 38)) * low); }


const VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 1., 1.); }';
// De foto's: bovenste helft van een bolfoto, zon op het midden, x/(1+x) met sRGB-kromme, strooilicht op een vlak = 1.
export const SKYSAMPLE = /* glsl */`
uniform sampler2D uSkyA, uSkyB; uniform vec4 uSkA, uSkB; uniform vec3 uTiA, uTiB, uNb, uStad; uniform float uMixS, uZonZ, uNw;
vec2 skyUV(vec3 d, vec4 k) { float e = asin(clamp(d.y, 0., 1.)) * .63661977; e = e * k.y / (1. + (k.y - 1.) * e); return vec2(atan(d.z, d.x) * .15915494 + k.x, 1. - e); }
vec3 skyF(sampler2D t, vec2 u, float l) { vec3 c = textureLod(t, u, l).rgb; return c / max(2.2 - 2.2 * c, vec3(.03)); }
/** rgb = lucht in richting d, a = patroon van de wolken (gemiddeld 1); l = hoe wazig */
vec4 skyL(vec3 d, float l) { vec3 c = vec3(0.), p = vec3(0.); if (uMixS < .999) { vec3 a = skyF(uSkyA, skyUV(d, uSkA), l) * (1. - uMixS); p += a; c += a * uTiA; } if (uMixS > .001) { vec3 b = skyF(uSkyB, skyUV(d, uSkB), l) * uMixS; p += b; c += b * uTiB; } float q = dot(p, vec3(.668, 2.247, .227)); float cy = max(min(c.g, c.b) - c.r, 0.); c += vec3(.20, 0., .20) * cy; /* de foto's zijn wat groenig blauw: terug naar het blauw van een heldere dag */ return vec4(c + uNb + uStad * (exp(-max(d.y, 0.) * 7.) + uNw * q), q); }
vec4 skyTex(vec3 d) { return vec4(skyL(d, 5.).rgb, uZonZ); }
`;
const VOL = /* glsl */`varying vec2 vUv; uniform float uZ; uniform float uN;
vec3 h3(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float wor(vec3 p, float f) { p *= f; vec3 i = floor(p), q = fract(p); float d = 1.; for (int x = -1; x < 2; x++) for (int y = -1; y < 2; y++) for (int z = -1; z < 2; z++) { vec3 g = vec3(x, y, z), o = h3(mod(i + g, f) + 7.1); vec3 r = g + o - q; d = min(d, dot(r, r)); } return 1. - sqrt(d); }
float gr(vec3 i, vec3 f, vec3 p) { vec3 g = h3(mod(i, f) + 3.3) * 2. - 1.; return dot(g, p); }
float per(vec3 p, float F) { p *= F; vec3 i = floor(p), f = fract(p), u = f * f * f * (f * (f * 6. - 15.) + 10.), M = vec3(F); return mix(mix(mix(gr(i, M, f), gr(i + vec3(1, 0, 0), M, f - vec3(1, 0, 0)), u.x), mix(gr(i + vec3(0, 1, 0), M, f - vec3(0, 1, 0)), gr(i + vec3(1, 1, 0), M, f - vec3(1, 1, 0)), u.x), u.y), mix(mix(gr(i + vec3(0, 0, 1), M, f - vec3(0, 0, 1)), gr(i + vec3(1, 0, 1), M, f - vec3(1, 0, 1)), u.x), mix(gr(i + vec3(0, 1, 1), M, f - vec3(0, 1, 1)), gr(i + vec3(1), M, f - vec3(1)), u.x), u.y), u.z); }
void main() { vec3 p = vec3(vUv, uZ); float pf = clamp((per(p, 4.) + per(p, 8.) * .5 + per(p, 16.) * .25 + per(p, 32.) * .12) * .75 + .5, 0., 1.), w1 = wor(p, 4.) * .6 + wor(p, 8.) * .28 + wor(p, 16.) * .12, w2 = wor(p, 6.) * .55 + wor(p, 12.) * .3 + wor(p, 24.) * .15; float pw = clamp((pf - (w1 - 1.) * .55) / 1.42, 0., 1.); gl_FragColor = vec4(clamp((pw - .30) * 1.75, 0., 1.), clamp(1. - w2, 0., 1.), pf, 1.); }`;

const DOME_V = 'varying vec3 vD; void main() { vD = (modelMatrix * vec4(position, 0.)).xyz; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * vD, 1.); gl_Position = p.xyww; }';
const DOME_F = /* glsl */`varying vec3 vD; uniform vec3 uSun, uSunDisc, uMoon, uMoonC; uniform float uNight, uT, uFlash, uLodS, uDicht; uniform vec3 uFlashD; ${SKYSAMPLE}
float h1(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
void main() { vec3 d = normalize(vD); vec4 s = skyL(d, uLodS); vec3 c = s.rgb; float up = smoothstep(-.004, .006, d.y);
  float m = dot(d, uSun); c += uSunDisc * smoothstep(.99996, .999985, m) * uZonZ * up; float mm = dot(d, uMoon); if (mm > .9999) { float r = sqrt(max(0., 1. - mm)) / .0045; c += uMoonC * 30. * smoothstep(1.05, .95, r) * (.7 + .3 * h1(floor(d * 900.))) * (1. - uDicht) * up; }
  if (uNight > .01 && d.y > 0. && uDicht < .9) { vec3 q = d * 210., i = floor(q); float r = h1(i); if (r > .985) { vec3 f = fract(q) - .5; float b = smoothstep(.22, .0, length(f)) * pow((r - .985) / .015, 3.) ; c += vec3(.85, .92, 1.) * b * .10 * uNight * (1. - uDicht) * smoothstep(1.5, .9, s.a) * smoothstep(.02, .25, d.y) * (.8 + .2 * sin(uT * 7. + r * 900.)); } }
  if (uFlash > 0.) c += uFlash * s.a * vec3(.75, .82, 1.) * (.25 + 3. * exp((dot(d, uFlashD) - 1.) * 9.)); gl_FragColor = vec4(c, 0.); }`;
const ENV_F = /* glsl */`varying vec3 vD; uniform vec3 uGround; ${SKYSAMPLE} void main() { vec3 d = normalize(vD); vec3 h = skyL(vec3(d.x, max(d.y, .0), d.z), 4.).rgb; gl_FragColor = vec4(min(mix(uGround, h, smoothstep(-.03, .015, d.y)), vec3(60.)), 1.); }`;

export class Sky {
  /** info: luchten.json, bron: map met de foto's */
  constructor(renderer, scene, info, bron, q = {}) {
    this.r = renderer; this.scene = scene; this.info = info; this.bron = bron; this.w = { ...WEER.halfbewolkt }; this.to = WEER.halfbewolkt; this.dag = 118; this.uur = 9; this.off = new T.Vector2(); this.cam = new T.Vector2(); this.t = 0; this.nat = 0; this.flash = 0; this.tile = 0; this.live = false; this.kind = 'halfbewolkt'; this.Ed = 1;
    const V3 = () => ({ value: new T.Vector3() }), V4 = (...a) => ({ value: new T.Vector4(...a) });
    const N = 64; this.vol = new T.WebGL3DRenderTarget(N, N, N, { depthBuffer: false, magFilter: T.LinearFilter, minFilter: T.LinearFilter }); const vt = this.vol.texture; vt.wrapS = vt.wrapT = vt.wrapR = T.RepeatWrapping; vt.generateMipmaps = false; const quad = new FullScreenQuad(), vm = new T.ShaderMaterial({ vertexShader: VS, fragmentShader: VOL, uniforms: { uZ: { value: 0 }, uN: { value: N } }, depthTest: false, depthWrite: false }); quad.material = vm; for (let z = 0; z < N; z++) { vm.uniforms.uZ.value = (z + .5) / N; renderer.setRenderTarget(this.vol, z); quad.render(renderer); } renderer.setRenderTarget(null); vm.dispose(); quad.dispose();
    this.u = { uSun: V3(), uVol: { value: vt }, uMoon: V3(), uMoonC: V3() };
    const leeg = new T.DataTexture(new Uint8Array([90, 100, 120, 255]), 1, 1); leeg.colorSpace = T.SRGBColorSpace; leeg.needsUpdate = true; this.slot = [0, 1].map(() => ({ tex: leeg, naam: null, el: 40 })); this.aan = 0; this.fade = 0; this.bezig = null; this.leeg = leeg;
    this.su = { uSkyA: { value: leeg }, uSkyB: { value: leeg }, uSkA: V4(0, 1, 0, 0), uSkB: V4(0, 1, 0, 0), uTiA: V3(), uTiB: V3(), uNb: V3(), uStad: V3(), uMixS: { value: 0 }, uZonZ: { value: 1 }, uNw: { value: 0 } }; // gedeeld met de nabewerking
    this.du = { ...this.su, uLodS: { value: 0 }, uDicht: { value: 0 }, uSun: V3(), uSunDisc: V3(), uMoon: this.u.uMoon, uMoonC: this.u.uMoonC, uNight: { value: 0 }, uT: U.uT, uFlash: { value: 0 }, uFlashD: { value: new T.Vector3(1, .1, 0).normalize() } };
    this.dome = new T.Mesh(new T.SphereGeometry(1, 32, 24), new T.ShaderMaterial({ vertexShader: DOME_V, fragmentShader: DOME_F, uniforms: this.du, side: T.BackSide, depthWrite: false, depthFunc: T.LessEqualDepth })); this.dome.frustumCulled = false; this.dome.renderOrder = 900; scene.add(this.dome);
    this.sun = new SunLight(0xffffff, 0); scene.add(this.sun); this.sunCol = new T.Color(); this.dir = new T.Vector3(0, 1, 0); this.real = new T.Vector3(0, 1, 0);
    // omgevingslicht: eigen, gespreide versie van PMREM (één niveau per beeld)
    this.pm = new T.PMREMGenerator(renderer); this.pm._setSize(256); this.env = this.pm._allocateTarget(); this.envS = new T.Scene(); this.eu = { ...this.su, uGround: V3() }; this.envS.add(new T.Mesh(new T.SphereGeometry(5, 32, 24), new T.ShaderMaterial({ vertexShader: DOME_V, fragmentShader: ENV_F, uniforms: this.eu, side: T.BackSide, depthWrite: false, depthTest: false }))); this.envS.children[0].frustumCulled = false; this.envS.background = null; this.lod = 99; scene.environment = this.env.texture; this.setQuality(q);
  }
  setQuality(q) { const b = min(q.lucht || 8192, this.r.capabilities.maxTextureSize >= 8192 ? 8192 : 4096); if (b === this.breed) return; this.breed = b; if (this.live) this.rebuild(); }
  setWeather(k, now) { this.kind = k; this.to = WEER[k]; if (now) { this.w = { ...this.to }; this.nat = this.to.nat; } }
  /** licht en kleuren bij tijd en weer */
  light() {
    const w = this.w, s = this.real.copy(sunDirection(this.dag, this.uur)), mie = clamp(3.912 / w.vis, 1.2e-5, 6e-5) * .22, u = this.u, night = clamp((-s.y - .04) / .12, 0, 1); this.night = night; u.uSun.value.copy(s);
    const c = sunColor(s.y, mie), over = this.over = clamp((w.cov - .62) / .3, 0, 1); { const l = c[0] * .3 + c[1] * .5 + c[2] * .2, g = over * .9; [.92, .99, 1.07].forEach((q, i) => { c[i] = c[i] * (1 - g) + l * q * g; }); } u.uMoon.value.set(-s.x, Math.max(.35, -s.y), -s.z).normalize(); u.uMoonC.value.set(.62, .72, 1).multiplyScalar(.035 * night);
    const moon = s.y < -.05, I = moon ? .035 * night : E0 * (1 - .93 * over) * (1 - .85 * w.mist); this.dir.copy(moon ? u.uMoon.value : s); if (this.dir.y < .035) this.dir.y = .035; this.dir.normalize(); this.sun.position.copy(this.dir).multiplyScalar(500); this.sun.color.setRGB(...(moon ? [.62, .72, 1] : c)); this.sun.intensity = I; this.sun.castShadow = I > .02 && over < .97; this.sunCol.setRGB(...(moon ? [.62, .72, 1] : c)).multiplyScalar(I);
    // strooilicht van de hemel in klux (CIE): helder, dicht wolkendek, schemer; E0 hoort bij 105 klux
    const el = asin(s.y) / D, h = max(s.y, 0), wit = 1 + .9 * clamp(1 - abs(w.cov - .5) / .3, 0, 1), dag = lerp(.45 + 14.5 * sqrt(h) * wit, .30 + 20 * h, over) * (1 - .30 * w.storm) * (1 - .18 * w.regen), Ed = this.Ed = dag * (el < 0 ? pow(10, el * .36) : 1) * E0 / 105;
    const U_ = this.su; U_.uTiA.value.setScalar(Ed); U_.uTiB.value.setScalar(Ed); const st = this.stad ||= 0; U_.uNb.value.set(.0026, .0034, .0054).multiplyScalar(night * (1 - .6 * over) * (1 + 2.2 * st)); U_.uStad.value.set(.0105, .0078, .0058).multiplyScalar(night * (.5 + w.cov) * (.6 + 2.6 * st)); /* boven een stad gloeit de nachthemel van alle lampen */ U_.uNw.value = .55 * smooth(w.cov, .3, .9); U_.uZonZ.value = 1 - over; this._draai();
    this.du.uSun.value.copy(s); this.du.uSunDisc.value.set(...c).multiplyScalar(E0 * 700); this.du.uNight.value = night; this.du.uDicht.value = over; U.uSunW.value.copy(this.dir); U.uCl.value.set(this.off.x, this.off.y, 5200, over > .9 ? 0 : w.cov);
    U.uWx.value.set(this.nat, clamp(this.nat * 1.6 - .6, 0, 1) * (.35 + .65 * clamp(w.regen * 1.6, 0, 1)), w.regen, night); this.lampOn = s.y < .05 || (w.vis < 1200 && s.y < .25); U.uLamp.value = lerp(U.uLamp.value, this.lampOn ? 1 : 0, .02); const a = this.wa ?? .6; U.uWind.value.set(cos(a), sin(a)).multiplyScalar(w.wind / 8);
  }
  /** de foto's zo draaien en rekken dat de zon erop staat waar hij in het spel staat */
  _draai() { const s = this.real, az = .5 - atan2(s.z, s.x) / (2 * PI), xg = clamp(asin(s.y) / D / 90, .012, .95); for (const [o, k] of [[this.slot[0], this.su.uSkA.value], [this.slot[1], this.su.uSkB.value]]) { const xp = clamp(o.el / 90, .012, .95); k.x = az; k.y = clamp(xp * (1 - xg) / (xg * (1 - xp)), .6, 1.7); } }
  /** welke foto past bij dit weer en deze zonshoogte */
  _kies() {
    const L = this.info.soort[this.kind], el = asin(this.real.y) / D, f = this.info.foto, d = L.find(n => n[0] === 'd'), nu = this.slot[this.aan].naam; if (el < -1.4 && d) return d.slice(2); if (el < .4 && d && nu === d.slice(2)) return nu;
    const sc = n => abs(Math.log((f[n].el + 5) / (max(el, 0) + 5))); let b = null; for (const n of L) if (n[0] !== 'd' && f[n] && (!b || sc(n) < sc(b))) b = n; return nu && nu !== b && L.includes(nu) && sc(nu) - sc(b) < .10 ? nu : b || d?.slice(2);
  }
  async _foto(naam) { const a = await fetch(`${this.bron}${naam}.webp`); if (!a.ok) throw new Error(`Lucht ${naam} ontbreekt (${a.status})`); const b = await a.blob(), o = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }; if (this.breed < 8192) Object.assign(o, { resizeWidth: this.breed, resizeHeight: this.breed / 4, resizeQuality: 'high' }); return createImageBitmap(b, o); }
  /** foto in strookjes naar de videokaart, zodat het beeld niet hapert */
  async _in(j, naam, snel) {
    const b = await this._foto(naam), W = b.width, H = b.height, s = this.slot[j]; let t = s.tex; if (t === this.leeg || t.image.width !== W) { if (t !== this.leeg) t.dispose(); t = new T.DataTexture(null, W, H, T.RGBAFormat, T.UnsignedByteType); t.colorSpace = T.SRGBColorSpace; t.wrapS = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.source.dataReady = false; t.needsUpdate = true; this.r.initTexture(t); }
    const src = new T.Texture(b); src.colorSpace = T.SRGBColorSpace; src.flipY = false; src.premultiplyAlpha = false; const n = snel ? 1 : 16, h = H / n, box = new T.Box2(), p = new T.Vector2(); for (let i = 0; i < n; i++) { t.generateMipmaps = i === n - 1; box.min.set(0, i * h); box.max.set(W, (i + 1) * h); p.set(0, i * h); this.r.copyTextureToTexture(src, t, box, p); if (!snel) await new Promise(k => requestAnimationFrame(k)); } b.close(); s.tex = t; s.naam = naam; s.el = this.info.foto[naam].el; (j ? this.su.uSkyB : this.su.uSkyA).value = t; this._draai();
  }
  _env(l) { const P = this.pm; if (l === 0) { const src = P._getSourceTarget(true); if (!this.cube) this.cube = new T.CubeCamera(.1, 20, src); const b = this.r.autoClear; this.r.autoClear = true; this.cube.update(this.r, this.envS); this.r.autoClear = b; if (!P._ggxMaterial) { P._applyPMREM(this.env); P._ggxMaterial.fragmentShader = P._ggxMaterial.fragmentShader.replace('GGX_SAMPLES 256u', 'GGX_SAMPLES 40u'); P._ggxMaterial.needsUpdate = true; } }
    const n = this.env.texture.mipmaps.length - 1; if (l > n) return false; const ro = T.PMREMGenerator.lodToRoughness(l, n), G = P._ggxMaterial.uniforms, J = P._integrationMaterial.uniforms; G.envMap.value = J.envMap.value = P._sourceTarget.texture; if (l > n - 3) { J.sourceLod.value = 4; J.roughness.value = ro; P._cubeMapGenerator.render(this.env, l, P._integrationMaterial); } else { G.roughness.value = ro; G.lodBias.value = ro > 0 ? 8 + .5 * Math.log2(6 / (40 * ro ** 4)) + .5 : 0; P._cubeMapGenerator.render(this.env, l, P._ggxMaterial); } return true; }
  /** alles in één keer opnieuw (bij laden of een tijdsprong); de belofte is klaar als de foto er staat */
  rebuild() { const k = this.volg = (this.volg || 0) + 1; return this.klaar = (async () => { this.light(); const n = this._kies(), s = this.slot[this.aan]; if (n && (s.naam !== n || s.tex.image.width !== this.breed)) { const j = 1 - this.aan; await this.bezig?.catch(() => { }); if (k !== this.volg) return; await this._in(j, n, true); if (k !== this.volg) return; this.aan = j; } this.fade = 0; this.su.uMixS.value = this.aan; this.light(); this._ground(); const rt = this.r.getRenderTarget(); for (let l = 0; this._env(l); l++); this.r.setRenderTarget(rt); this.lod = 99; this.tile = 0; this.live = true; })(); }
  _ground() { const s = this.sunCol, k = max(this.dir.y, 0) * (1 - .4 * this.w.cov), e = this.Ed, h = 1 - min(1, this.w.cov), [a, b, c] = this.vloer || [.048, .051, .044]; this.eu.uGround.value.set((s.r * k + e * (.95 - .25 * h)) * a, (s.g * k + e) * b, (s.b * k + e * (1.06 + .5 * h)) * c).addScalar(.0008); }
  /** cam: plaats in de scène, org: verschoven nulpunt (in scène-assen) */
  update(dt, cam, org) {
    this.t += dt; const w = this.w, k = 1 - exp(-dt / 45); for (const n of ['cov', 'dens', 'base', 'dik', 'cir', 'regen', 'wind', 'mist', 'storm']) w[n] = lerp(w[n], this.to[n], k); w.vis = exp(lerp(Math.log(w.vis), Math.log(this.to.vis), k)); this.nat = clamp(this.nat + dt * (w.regen > .04 ? .010 + w.regen * .03 : -.0016 * (1 + 2 * max(0, this.real.y))), this.to.nat > .1 && this.to.regen === 0 ? this.to.nat * .8 : 0, 1);
    const a = this.wa ?? .6; this.off.x = org.x + (this.dx = (this.dx || 0) - cos(a) * w.wind * 1.4 * dt); this.off.y = org.z + (this.dz = (this.dz || 0) - sin(a) * w.wind * 1.4 * dt); this.cam.set(cam.x, cam.z); this.light();
    if (this.live) {
      // andere lucht nodig: laden in het vrije vak en dan rustig overvloeien
      if (this.fade > 0) { this.fade = max(0, this.fade - dt / 40); const f = 1 - this.fade, m = f * f * (3 - 2 * f); this.su.uMixS.value = this.aan ? m : 1 - m; } else if (!this.bezig && (this.tk = (this.tk || 0) - dt) <= 0) { this.tk = 2; const n = this._kies(), j = 1 - this.aan; if (n && n !== this.slot[this.aan].naam) { const v = this.volg; this.bezig = this._in(j, n).then(() => { if (v === this.volg) { this.aan = j; this.fade = 1; } }).catch(e => { console.warn(e); this.tk = 60; }).finally(() => { this.bezig = null; }); } }
      if (++this.tile > 90) { this.tile = 0; this.lod = 0; this._ground(); } if (this.lod < 90) { const rt = this.r.getRenderTarget(); if (!this._env(this.lod++)) this.lod = 99; this.r.setRenderTarget(rt); }
    }
    // bliksem
    if (w.storm > .6 && Math.random() < dt * .10) { this.flash = 1; this.fl = [0, .09, .2].map(q => q + Math.random() * .05); this.ft = 0; const q = Math.random() * 6.28; this.du.uFlashD.value.set(cos(q), .12, sin(q)).normalize(); this.thunder?.(1500 + Math.random() * 5000); }
    if (this.flash) { this.ft += dt; let f = 0; for (const q of this.fl) if (this.ft > q) f = max(f, exp(-(this.ft - q) * 16)); if (this.ft > .8) this.flash = 0; this.du.uFlash.value = f * 9; this.fl_ = f; } else { this.du.uFlash.value = 0; this.fl_ = 0; }
  }
}

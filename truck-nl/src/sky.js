// Lucht boven Nederland: echte zonnestand, dampkring, driedimensionale wolken (raymarching), onweer, sterren.
// De lucht wordt stukje bij beetje in een kaart getekend; die kaart is ook de HDRI die alles in de wereld belicht.
import * as T from 'three';
import { SunLight } from 'three/addons/lights/SunLight.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { U } from './materials.js';

const { PI, sin, cos, asin, atan2, sqrt, exp, max, min, pow, abs } = Math, D = PI / 180, clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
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

const ATM = /* glsl */`
#define PI 3.14159265
uniform vec3 uSun, uSunC; uniform float uMie; 
const float RE = 6360e3, RA = 6420e3; const vec3 BR = vec3(5.8e-6, 13.5e-6, 33.1e-6), BO = vec3(.65e-6, 1.88e-6, .085e-6);
float ray(vec3 o, vec3 d, float R) { float b = dot(o, d), c = dot(o, o) - R * R, q = b * b - c; return q < 0. ? -1. : -b + sqrt(q); }
vec3 od(vec3 o, vec3 d) { float L = ray(o, d, RA), s = L / 6.; vec3 r = vec3(0.); for (int i = 0; i < 6; i++) { float h = length(o + d * s * (float(i) + .5)) - RE; r += vec3(exp(-h / 8000.), exp(-h / 1200.), max(0., 1. - abs(h - 25e3) / 15e3)) * s; } return r; }
vec3 ext(vec3 o) { return exp(-(BR * o.x + uMie * 1.1 * o.y + BO * o.z)); }
bool earth(vec3 o, vec3 d) { float b = dot(o, d), c = dot(o, o) - (RE - 600.) * (RE - 600.); return b < 0. && b * b - c > 0.; }
`;
const VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 1., 1.); }';
const LUT = ATM + /* glsl */`varying vec2 vUv;
void main() {
  float az = vUv.x * 2. * PI, s = vUv.y * vUv.y, c = sqrt(max(0., 1. - s * s)); vec3 d = vec3(cos(az) * c, s, sin(az) * c), o = vec3(0., RE + 40., 0.); float L = ray(o, d, RA), t = 0.; vec3 R = vec3(0.), M = vec3(0.), A = vec3(0.), sum = vec3(0.); float mu = dot(d, uSun);
  for (int i = 0; i < 24; i++) { float a = pow(float(i + 1) / 24., 2.2) * L, st = a - t, tm = t + st * .5; t = a; vec3 p = o + d * tm; float h = length(p) - RE; vec3 dn = vec3(exp(-h / 8000.), exp(-h / 1200.), max(0., 1. - abs(h - 25e3) / 15e3)) * st; sum += dn * .5; vec3 Tv = ext(sum); sum += dn * .5; vec3 up = normalize(p); float sh = smoothstep(-.02, .02, dot(up, uSun) + sqrt(max(0., 2. * h / RE)) + .004); vec3 Ts = sh > 0. ? ext(od(p, uSun)) * sh : vec3(0.); vec3 ms = Ts * .10 + vec3(.0006, .0010, .0020) * smoothstep(-.28, .05, uSun.y); R += Tv * dn.x * Ts; M += Tv * dn.y * Ts; A += Tv * (dn.x * BR * 1.35 + dn.y * uMie) * ms; }
  float g = .76, pr = 3. / (16. * PI) * (1. + mu * mu), pm = 3. / (8. * PI) * (1. - g * g) * (1. + mu * mu) / ((2. + g * g) * pow(1. + g * g - 2. * g * mu, 1.5)); vec3 col = R * BR * pr + M * uMie * min(pm, 6.) + A * .8;
  gl_FragColor = vec4(col * ${E0.toFixed(1)}, 1.);
}`;
export const COVER = /* glsl */`
float cloudN(vec2 m) { vec2 q = m / 5200.; return texture2D(uNoise, q).r * .55 + texture2D(uNoise, q * 3.1 + .37).g * .27 + texture2D(uNoise, q * .137 + .11).r * .18; }
float cloudC(vec2 m, float w) { float th = mix(.92, .10, w); return smoothstep(th - .04, th + .15, cloudN(m)); }
`;
export const SKYUV = /* glsl */`vec2 skyUV(vec3 d) { return vec2(atan(d.z, d.x) / 6.2831853, sqrt(max(d.y, 0.))); }\n`;
const CLOUD = ATM + SKYUV + /* glsl */`
precision highp sampler3D;
varying vec2 vUv; uniform sampler2D uLut, uNoise; uniform sampler3D uVol; uniform vec4 uC, uS; uniform vec2 uOff; uniform vec3 uCloudSun, uMoon, uMoonC, uCity; uniform float uCir, uJit, uHaze; uniform vec2 uRes;
#define STEPS_ __STEPS__
${COVER}
float dens(vec3 p, float h, float fine) { // uC: bedekking, dichtheid, basis, dikte
  vec2 m = p.xz + uOff + h * vec2(260., 90.); float th = mix(.92, .10, uC.x), x = (cloudN(m) - th + .03) / .20; if (x <= -.25) return 0.;
  float st = smoothstep(.70, .95, uC.x), dome = mix(1.25, .30, st) * pow(h, mix(1.15, 2.5, st)); vec3 q = vec3(p.x + uOff.x, p.y, p.z + uOff.y); vec4 v = texture(uVol, q / 3100.); float d = min(x, 1.25) - dome + (v.r - .52) * mix(1.15, .75, st) - .10; if (d <= -.12) return 0.;
  if (fine > .5) { vec4 w = texture(uVol, q / 820. + .3), e = texture(uVol, q / 235. + .7); d -= ((w.g - .30) * .42 + (e.g - .35) * .20) * mix(1., .55, h); }
  return smoothstep(0., .30, d) * smoothstep(0., .05, h) * (1. - smoothstep(.9, 1., h));
}
float hg(float m, float g) { return (1. - g * g) / (4. * PI * pow(1. + g * g - 2. * g * m, 1.5)); }
void main() {
  float az = vUv.x * 2. * PI, s = max(vUv.y * vUv.y, .0004), cc = sqrt(max(0., 1. - s * s)); vec3 d = vec3(cos(az) * cc, s, sin(az) * cc); vec3 bg = texture2D(uLut, skyUV(d)).rgb, zen = texture2D(uLut, vec2(.5, .9)).rgb, hor = texture2D(uLut, vec2(vUv.x, .16)).rgb;
  // dicht wolkendek: geen avondrood aan de horizon, wel grijsblauw schemerlicht
  { float ov = clamp((uC.x - .62) / .3, 0., 1.), lg = smoothstep(.24, .02, uSun.y); hor = mix(hor, dot(hor, vec3(.3, .5, .2)) * vec3(.90, .98, 1.10) * mix(1., .55, lg), ov * mix(.2, .95, lg)); }
  float night = smoothstep(-.03, -.16, uSun.y); bg += uCity * exp(-s * 7.) * (.6 + .8 * texture2D(uNoise, vec2(vUv.x * 2., .3)).r) + vec3(.0011, .0016, .0030) * night;
  // sluierwolken
  float Tc = 1.; if (uCir > 0.) { float t = 9000. / (s + .06); vec2 m = (d.xz * t + uOff * .7); float a = texture2D(uNoise, m / vec2(52000., 17000.)).r, b = texture2D(uNoise, m.yx / vec2(9000., 21000.)).g, e = texture2D(uNoise, m / vec2(2600., 1300.) + b * .4).b; float ci = smoothstep(.50, .95, a * .8 + b * .3) * (.45 + .75 * e) * uCir * smoothstep(.02, .16, s); vec3 l = uCloudSun * (.055 + .55 * hg(dot(d, uSun), .7)) + zen * .5; bg = mix(bg, l, ci); Tc *= 1. - ci * .7; }
  vec3 o = vec3(0., RE + 20., 0.); float R0 = RE + uC.z, R1 = R0 + uC.w, t0 = ray(o, d, R0), t1 = ray(o, d, R1), L = min(t1 - t0, uC.w * 5. + 1500.); vec3 col = vec3(0.); float Tr = 1., mu = dot(d, uSun), tA = 0., wA = 0.; float ph = mix(hg(mu, .78), hg(mu, -.22), .55) + .22 * hg(mu, .93); vec3 mAmb = uMoonC * .3;
  float Es = max(uSun.y, 0.) ; vec3 top = uCloudSun * Es + zen * PI * .9 + uMoonC;
  if (t0 < 90000.) { float ds = L / float(STEPS_), j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))) + uJit); float t = t0 + ds * j;
    for (int i = 0; i < STEPS_; i++) { vec3 p = o + d * t; float h = (length(p) - R0) / uC.w; vec3 q = vec3(p.x, p.y - RE, p.z); float de = t < t0 + 30000. ? dens(q, h, 1.) : 0.;
      if (de > .004) { float sg = de * uC.y; float od_ = 0., st = uC.w * .055, a = 0.; for (int k = 0; k < 5; k++) { a += st; vec3 r = q + uSun * a; float hh = h + uSun.y * a / uC.w; if (hh > 1.) break; od_ += dens(r, max(hh, 0.), k < 2 ? 1. : 0.) * st * uC.y * (k > 2 ? 1.4 : 1.); st *= 1.75; }
        float Tsun = exp(-od_) + .20 * exp(-od_ * .24); float cv = cloudC(q.xz + uOff, uC.x), ta = cv * (1. - h) * uC.w * uC.y * .42, Tms = 1. / (1. + .13 * ta); vec3 amb = top / PI * mix(.50, .85, h) * Tms + hor * .16 * (1. - h) + uCity * 1.6 * (1. - h) + mAmb * hg(dot(d, uMoon), .5); vec3 S = uCloudSun * (Tsun * ph * (1. - .35 * exp(-de * 8.)) + .150 * exp(-od_ * .32) + .045 * exp(-od_ * .09)) + amb; float e = exp(-sg * ds); col += Tr * (1. - e) * S; tA += t * Tr * (1. - e); wA += Tr * (1. - e); Tr *= e; if (Tr < .012) { Tr = 0.; break; } }
      t += ds; } }
  if (wA > 0.) { float far = exp(-tA / wA / uHaze); col = mix(hor * wA, col, far); }
  gl_FragColor = vec4(min(col + bg * Tr, vec3(400.)), Tr * Tc);
}`;
const BLUR = 'varying vec2 vUv; uniform sampler2D tC; uniform vec2 uPx; void main() { vec4 s = vec4(0.); float w = 0.; for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) { float k = exp(-float(x * x + y * y) * .75); vec2 u = vUv + vec2(x, y) * uPx; u.y = clamp(u.y, uPx.y * .5, 1. - uPx.y * .5); s += texture2D(tC, u) * k; w += k; } gl_FragColor = s / w; }';
const VOL = /* glsl */`varying vec2 vUv; uniform float uZ; uniform float uN;
vec3 h3(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float wor(vec3 p, float f) { p *= f; vec3 i = floor(p), q = fract(p); float d = 1.; for (int x = -1; x < 2; x++) for (int y = -1; y < 2; y++) for (int z = -1; z < 2; z++) { vec3 g = vec3(x, y, z), o = h3(mod(i + g, f) + 7.1); vec3 r = g + o - q; d = min(d, dot(r, r)); } return 1. - sqrt(d); }
float gr(vec3 i, vec3 f, vec3 p) { vec3 g = h3(mod(i, f) + 3.3) * 2. - 1.; return dot(g, p); }
float per(vec3 p, float F) { p *= F; vec3 i = floor(p), f = fract(p), u = f * f * f * (f * (f * 6. - 15.) + 10.), M = vec3(F); return mix(mix(mix(gr(i, M, f), gr(i + vec3(1, 0, 0), M, f - vec3(1, 0, 0)), u.x), mix(gr(i + vec3(0, 1, 0), M, f - vec3(0, 1, 0)), gr(i + vec3(1, 1, 0), M, f - vec3(1, 1, 0)), u.x), u.y), mix(mix(gr(i + vec3(0, 0, 1), M, f - vec3(0, 0, 1)), gr(i + vec3(1, 0, 1), M, f - vec3(1, 0, 1)), u.x), mix(gr(i + vec3(0, 1, 1), M, f - vec3(0, 1, 1)), gr(i + vec3(1), M, f - vec3(1)), u.x), u.y), u.z); }
void main() { vec3 p = vec3(vUv, uZ); float pf = clamp((per(p, 4.) + per(p, 8.) * .5 + per(p, 16.) * .25 + per(p, 32.) * .12) * .75 + .5, 0., 1.), w1 = wor(p, 4.) * .6 + wor(p, 8.) * .28 + wor(p, 16.) * .12, w2 = wor(p, 6.) * .55 + wor(p, 12.) * .3 + wor(p, 24.) * .15; float pw = clamp((pf - (w1 - 1.) * .55) / 1.42, 0., 1.); gl_FragColor = vec4(clamp((pw - .30) * 1.75, 0., 1.), clamp(1. - w2, 0., 1.), pf, 1.); }`;

const DOME_V = 'varying vec3 vD; void main() { vD = (modelMatrix * vec4(position, 0.)).xyz; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * vD, 1.); gl_Position = p.xyww; }';
export const SKYSAMPLE = SKYUV + /* glsl */`
uniform sampler2D uSkyA, uSkyB; uniform vec4 uShift; uniform float uMixS, uBaseH;
vec4 skyTex(vec3 d) { d.y = max(d.y, .0004); float k = uBaseH / (d.y + .035); vec3 a = normalize(vec3(d.x + uShift.x / k, d.y, d.z + uShift.y / k)), b = normalize(vec3(d.x + uShift.z / k, d.y, d.z + uShift.w / k)); return mix(textureLod(uSkyA, skyUV(a), 0.), textureLod(uSkyB, skyUV(b), 0.), uMixS); }
`;
const DOME_F = /* glsl */`varying vec3 vD; uniform vec3 uSun, uSunDisc, uMoon, uMoonC; uniform float uNight, uT, uFlash; uniform vec3 uFlashD; uniform sampler2D uNoise; uniform vec2 uOffN; uniform float uDicht; ${SKYSAMPLE}
float h1(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
// wolkenranden uitrafelen met fijne ruis die met de wolken meedrijft: scherper dan de luchtkaart zelf is
vec2 rafel(vec3 d) { float k = uBaseH / (d.y + .035); vec2 m = d.xz * k + uOffN; float f = smoothstep(.02, .16, d.y); vec2 a = texture2D(uNoise, m / 900.).gb, b = texture2D(uNoise, m.yx / 330. + .31).gb, e = texture2D(uNoise, m / 130. + .7).rb; return ((a - .5) * 62. + (b - .5) * 34. + (e - .5) * 13.) / k * f; }
void main() { vec3 d = normalize(vD); vec2 rf = rafel(d); vec4 s = skyTex(normalize(vec3(d.x + rf.x, d.y, d.z + rf.y))); vec3 c = s.rgb; float up = smoothstep(-.004, .006, d.y); if (uDicht > .01 && d.y > 0.) { float k = uBaseH * .62 / (d.y + .05); vec2 m = d.xz * k + uOffN * 1.3; float a = texture2D(uNoise, m / 2600.).r, b = texture2D(uNoise, m.yx / 900. + .2).g, e = texture2D(uNoise, m / 310. + .6).b, w = a * .5 + b * .34 + e * .16; c *= mix(1., mix(.60, 1.34, smoothstep(.30, .72, w)), uDicht * smoothstep(.015, .13, d.y)); } // laaghangende wolkenflarden bij een dicht wolkendek
  float m = dot(d, uSun); c += uSunDisc * smoothstep(.99996, .999985, m) * s.a * up; float mm = dot(d, uMoon); if (mm > .9999) { float r = sqrt(max(0., 1. - mm)) / .0045; c += uMoonC * 30. * smoothstep(1.05, .95, r) * (.7 + .3 * h1(floor(d * 900.))) * s.a * up; }
  if (uNight > .01 && d.y > 0.) { vec3 q = d * 210., i = floor(q); float r = h1(i); if (r > .985) { vec3 f = fract(q) - .5; float b = smoothstep(.22, .0, length(f)) * pow((r - .985) / .015, 3.) ; c += vec3(.85, .92, 1.) * b * .10 * uNight * s.a * smoothstep(.02, .25, d.y) * (.8 + .2 * sin(uT * 7. + r * 900.)); } }
  if (uFlash > 0.) c += (1. - s.a) * uFlash * vec3(.75, .82, 1.) * (.25 + 3. * exp((dot(d, uFlashD) - 1.) * 9.)); gl_FragColor = vec4(c, 0.); }`;
const ENV_F = /* glsl */`varying vec3 vD; uniform vec3 uGround; ${SKYSAMPLE} void main() { vec3 d = normalize(vD); vec3 h = skyTex(vec3(d.x, max(d.y, .0), d.z)).rgb; gl_FragColor = vec4(min(mix(uGround, h, smoothstep(-.03, .015, d.y)), vec3(60.)), 1.); }`;

export class Sky {
  constructor(renderer, scene, q = {}) {
    this.r = renderer; this.scene = scene; this.q = { w: 2048, h: 512, steps: 36, tiles: 64, ...q }; this.w = { ...WEER.halfbewolkt }; this.to = WEER.halfbewolkt; this.dag = 118; this.uur = 9; this.off = new T.Vector2(); this.cam = new T.Vector2(); this.t = 0; this.nat = 0; this.flash = 0; this.tile = 0; this.live = false;
    const rt = (w, h, type = T.HalfFloatType) => { const t = new T.WebGLRenderTarget(w, h, { type, depthBuffer: false, magFilter: T.LinearFilter, minFilter: T.LinearFilter }); t.texture.wrapS = T.RepeatWrapping; t.texture.generateMipmaps = false; return t; };
    this.lut = rt(256, 128); this.maps = [0, 1, 2].map(() => rt(this.q.w, this.q.h)); this.raw = rt(this.q.w, this.q.h); this.mBl = new T.ShaderMaterial({ vertexShader: VS, fragmentShader: BLUR, uniforms: { tC: { value: this.raw.texture }, uPx: { value: new T.Vector2(1 / this.q.w, 1 / this.q.h) } }, depthTest: false, depthWrite: false }); this.mo = this.maps.map(() => new T.Vector2()); this.quad = new FullScreenQuad();
    const N = 64; this.vol = new T.WebGL3DRenderTarget(N, N, N, { depthBuffer: false, magFilter: T.LinearFilter, minFilter: T.LinearFilter }); const vt = this.vol.texture; vt.wrapS = vt.wrapT = vt.wrapR = T.RepeatWrapping; vt.generateMipmaps = false; const vm = new T.ShaderMaterial({ vertexShader: VS, fragmentShader: VOL, uniforms: { uZ: { value: 0 }, uN: { value: N } }, depthTest: false, depthWrite: false }); this.quad.material = vm; for (let z = 0; z < N; z++) { vm.uniforms.uZ.value = (z + .5) / N; renderer.setRenderTarget(this.vol, z); this.quad.render(renderer); } renderer.setRenderTarget(null); vm.dispose();
    const V3 = () => ({ value: new T.Vector3() }); this.u = { uSun: V3(), uSunC: V3(), uMie: { value: 8e-6 }, uLut: { value: this.lut.texture }, uNoise: U.uNoise, uVol: { value: vt }, uC: { value: new T.Vector4() }, uS: { value: new T.Vector4() }, uOff: { value: new T.Vector2() }, uCloudSun: V3(), uMoon: V3(), uMoonC: V3(), uCity: V3(), uCir: { value: 0 }, uJit: { value: 0 }, uHaze: { value: 30000 }, uRes: { value: new T.Vector2() } };
    this.mLut = new T.ShaderMaterial({ vertexShader: VS, fragmentShader: LUT, uniforms: this.u, depthTest: false, depthWrite: false }); this.mCl = new T.ShaderMaterial({ vertexShader: VS, fragmentShader: CLOUD.replace('__STEPS__', this.q.steps), uniforms: this.u, depthTest: false, depthWrite: false });
    this.su = { uSkyA: { value: this.maps[0].texture }, uSkyB: { value: this.maps[1].texture }, uShift: { value: new T.Vector4() }, uMixS: { value: 0 }, uBaseH: { value: 1500 } }; // gedeeld met de nabewerking
    this.du = { ...this.su, uNoise: U.uNoise, uOffN: { value: new T.Vector2() }, uDicht: { value: 0 }, uSun: { value: new T.Vector3() }, uSunDisc: V3(), uMoon: this.u.uMoon, uMoonC: this.u.uMoonC, uNight: { value: 0 }, uT: U.uT, uFlash: { value: 0 }, uFlashD: { value: new T.Vector3(1, .1, 0).normalize() } };
    this.dome = new T.Mesh(new T.SphereGeometry(1, 32, 24), new T.ShaderMaterial({ vertexShader: DOME_V, fragmentShader: DOME_F, uniforms: this.du, side: T.BackSide, depthWrite: false, depthFunc: T.LessEqualDepth })); this.dome.frustumCulled = false; this.dome.renderOrder = 900; scene.add(this.dome);
    this.sun = new SunLight(0xffffff, 0); scene.add(this.sun); this.sunCol = new T.Color(); this.dir = new T.Vector3(0, 1, 0); this.real = new T.Vector3(0, 1, 0);
    // omgevingslicht: eigen, gespreide versie van PMREM (één niveau per beeld)
    this.pm = new T.PMREMGenerator(renderer); this.pm._setSize(256); this.env = this.pm._allocateTarget(); this.envS = new T.Scene(); this.eu = { ...this.su, uGround: V3() }; this.envS.add(new T.Mesh(new T.SphereGeometry(5, 32, 24), new T.ShaderMaterial({ vertexShader: DOME_V, fragmentShader: ENV_F, uniforms: this.eu, side: T.BackSide, depthWrite: false, depthTest: false }))); this.envS.children[0].frustumCulled = false; this.envS.background = null; this.lod = 99; scene.environment = this.env.texture;
  }
  setWeather(k, now) { this.kind = k; this.to = WEER[k]; if (now) { this.w = { ...this.to }; this.nat = this.to.nat; } }
  /** licht en kleuren bij tijd en weer */
  light() {
    const w = this.w, s = this.real.copy(sunDirection(this.dag, this.uur)), mie = clamp(3.912 / w.vis, 1.2e-5, 6e-5) * .22, u = this.u, night = clamp((-s.y - .04) / .12, 0, 1); this.night = night; u.uSun.value.copy(s); u.uMie.value = mie;
    const c = sunColor(s.y, mie), cc = sunColor(s.y + .018, mie * .6, 1500), over = clamp((w.cov - .62) / .3, 0, 1); this.over = over; { const l = cc[0] * .3 + cc[1] * .5 + cc[2] * .2, g = over * .88; [.90, .98, 1.10].forEach((q, i) => { cc[i] = cc[i] * (1 - g) + l * q * g; }); } { const l = c[0] * .3 + c[1] * .5 + c[2] * .2, g = over * .9; [.92, .99, 1.07].forEach((q, i) => { c[i] = c[i] * (1 - g) + l * q * g; }); } u.uCloudSun.value.set(...cc).multiplyScalar(E0); u.uMoon.value.set(-s.x, Math.max(.35, -s.y), -s.z).normalize(); u.uMoonC.value.set(.62, .72, 1).multiplyScalar(.035 * night); u.uCity.value.set(.0062, .0044, .0031).multiplyScalar(night * (.5 + w.cov)); u.uC.value.set(w.cov, w.dens, w.base, w.dik); u.uCir.value = w.cir; u.uHaze.value = max(9000, w.vis * 1.5); u.uRes.value.set(this.q.w, this.q.h);
    const moon = s.y < -.05, I = moon ? .035 * night : E0 * (1 - .93 * over) * (1 - .85 * w.mist); this.dir.copy(moon ? u.uMoon.value : s); if (this.dir.y < .035) this.dir.y = .035; this.dir.normalize(); this.sun.position.copy(this.dir).multiplyScalar(500); this.sun.color.setRGB(...(moon ? [.62, .72, 1] : c)); this.sun.intensity = I; this.sun.castShadow = I > .02 && over < .97; this.sunCol.setRGB(...(moon ? [.62, .72, 1] : c)).multiplyScalar(I);
    this.du.uSun.value.copy(s); this.du.uSunDisc.value.set(...c).multiplyScalar(E0 * 700); this.du.uNight.value = night; this.du.uDicht.value = over * (1 - w.mist); U.uSunW.value.copy(this.dir); U.uCl.value.set(this.off.x, this.off.y, 5200, over > .9 ? 0 : w.cov); this.su.uBaseH.value = w.base + w.dik * .35;
    U.uWx.value.set(this.nat, clamp(this.nat * 1.6 - .6, 0, 1) * (.35 + .65 * clamp(w.regen * 1.6, 0, 1)), w.regen, night); this.lampOn = s.y < .05 || (w.vis < 1200 && s.y < .25); U.uLamp.value = lerp(U.uLamp.value, this.lampOn ? 1 : 0, .02); const a = this.wa ?? .6; U.uWind.value.set(cos(a), sin(a)).multiplyScalar(w.wind / 8);
  }
  _lut() { this.quad.material = this.mLut; this.r.setRenderTarget(this.lut); this.quad.render(this.r); }
  _tile(i, n) { const m = this.raw, w = this.q.w / n; this.quad.material = this.mCl; m.scissorTest = true; m.scissor.set(Math.floor(i * w), 0, Math.ceil(w), this.q.h); m.viewport.set(0, 0, this.q.w, this.q.h); this.r.setRenderTarget(m); this.quad.render(this.r); m.scissorTest = false; }
  _swap() { this.quad.material = this.mBl; this.r.setRenderTarget(this.maps[2]); this.quad.render(this.r); const [a, b, c] = this.maps, [p, q, s] = this.mo; this.maps = [b, c, a]; this.mo = [q, s, p]; this.su.uSkyA.value = b.texture; this.su.uSkyB.value = c.texture; this.su.uMixS.value = 0; }
  _env(l) { const P = this.pm; if (l === 0) { const src = P._getSourceTarget(true); if (!this.cube) this.cube = new T.CubeCamera(.1, 20, src); const b = this.r.autoClear; this.r.autoClear = true; this.cube.update(this.r, this.envS); this.r.autoClear = b; if (!P._ggxMaterial) { P._applyPMREM(this.env); P._ggxMaterial.fragmentShader = P._ggxMaterial.fragmentShader.replace('GGX_SAMPLES 256u', 'GGX_SAMPLES 40u'); P._ggxMaterial.needsUpdate = true; } }
    const n = this.env.texture.mipmaps.length - 1; if (l > n) return false; const ro = T.PMREMGenerator.lodToRoughness(l, n), G = P._ggxMaterial.uniforms, J = P._integrationMaterial.uniforms; G.envMap.value = J.envMap.value = P._sourceTarget.texture; if (l > n - 3) { J.sourceLod.value = 4; J.roughness.value = ro; P._cubeMapGenerator.render(this.env, l, P._integrationMaterial); } else { G.roughness.value = ro; G.lodBias.value = ro > 0 ? 8 + .5 * Math.log2(6 / (40 * ro ** 4)) + .5 : 0; P._cubeMapGenerator.render(this.env, l, P._ggxMaterial); } return true; }
  _start() { this.u.uOff.value.copy(this.off).add(this.cam); this.mo[2].copy(this.u.uOff.value); this.u.uJit.value = (this.u.uJit.value + .618) % 1; }
  _shift() { const o = this.off.x + this.cam.x, p = this.off.y + this.cam.y; this.su.uShift.value.set(o - this.mo[0].x, p - this.mo[0].y, o - this.mo[1].x, p - this.mo[1].y); this.du.uOffN.value.set(o, p); }
  /** alles in één keer opnieuw (bij laden of een tijdsprong) */
  rebuild() { const rt = this.r.getRenderTarget(); this.light(); this._lut(); for (let k = 0; k < 2; k++) { this._start(); if (!k) { const n = 16; for (let i = 0; i < n; i++) this._tile(i, n); } else { this.quad.material = this.mCl; for (let i = 0; i < 16; i++) this._tile(i, 16); } this._swap(); } this.su.uMixS.value = 1; this._shift(); this._ground(); for (let l = 0; this._env(l); l++); this.lod = 99; this.tile = 0; this.cyc = 0; this._start(); this.live = true; this.r.setRenderTarget(rt); }
  _ground() { const s = this.sunCol, k = max(this.dir.y, 0) * (1 - .4 * this.w.cov), h = max(this.real.y, 0); this.eu.uGround.value.set((s.r * k + 1.6 * h) * .045, (s.g * k + 1.9 * h) * .050, (s.b * k + 2.3 * h) * .036).addScalar(.0008); }
  /** cam: plaats in de scène, org: verschoven nulpunt (in scène-assen) */
  update(dt, cam, org) {
    this.t += dt; const w = this.w, k = 1 - exp(-dt / 45); for (const n of ['cov', 'dens', 'base', 'dik', 'cir', 'regen', 'wind', 'mist', 'storm']) w[n] = lerp(w[n], this.to[n], k); w.vis = exp(lerp(Math.log(w.vis), Math.log(this.to.vis), k)); this.nat = clamp(this.nat + dt * (w.regen > .04 ? .010 + w.regen * .03 : -.0016 * (1 + 2 * max(0, this.real.y))), this.to.nat > .1 && this.to.regen === 0 ? this.to.nat * .8 : 0, 1);
    const a = this.wa ?? .6; this.off.x = org.x + (this.dx = (this.dx || 0) - cos(a) * w.wind * 1.4 * dt); this.off.y = org.z + (this.dz = (this.dz || 0) - sin(a) * w.wind * 1.4 * dt); this.cam.set(cam.x, cam.z); this.light();
    if (this.live) { const n = this.q.tiles, rt = this.r.getRenderTarget(); if (this.tile < n) { if (!this.tile) { this._lut(); this._start(); } this._tile(this.tile++, n); } else { this._swap(); this.tile = 0; this.lod = 0; this._ground(); } this.su.uMixS.value = min(1, this.su.uMixS.value + 1 / n); if (this.lod < 90) { if (!this._env(this.lod++)) this.lod = 99; } this.r.setRenderTarget(rt); this._shift(); }
    // bliksem
    if (w.storm > .6 && Math.random() < dt * .10) { this.flash = 1; this.fl = [0, .09, .2].map(q => q + Math.random() * .05); this.ft = 0; const q = Math.random() * 6.28; this.du.uFlashD.value.set(cos(q), .12, sin(q)).normalize(); this.thunder?.(1500 + Math.random() * 5000); }
    if (this.flash) { this.ft += dt; let f = 0; for (const q of this.fl) if (this.ft > q) f = max(f, exp(-(this.ft - q) * 16)); if (this.ft > .8) this.flash = 0; this.du.uFlash.value = f * 9; this.fl_ = f; } else { this.du.uFlash.value = 0; this.fl_ = 0; }
  }
}

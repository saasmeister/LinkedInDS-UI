// Interieur van de eigen truck. Het licht van buiten is per punt vooraf berekend (tools/blender/licht.py): hoeveel er door de voorruit,
// de zijramen en van de grond binnenkomt en uit welke richting. Hier wordt dat vermenigvuldigd met de lucht van dit moment, dus het
// klopt bij zon, regen en schemer. Direct zonlicht met schaduw komt er in het spel zelf bij.
import * as T from 'three';
import { surface } from './materials.js';
import { V } from './models.js';
import { DU, DEUK, schuif } from './deuk.js';
import { Schermen } from './daf.js';
import { Airbag, leesBag } from './airbag.js';
import { lin } from './econ.js';
const { PI, floor, min, max } = Math;

// per materiaal: kleur + ruwheid, en metaal, laag van de korrel, herhalingen per meter, diepte van de korrel
const LAGEN = { leernerf: 0, leer: 1, kunststof: 2, stof: 3, rubber: 4, weefsel: 5 }, S = [
  ['KAP', .056, .058, .062, .62, 0, 'leernerf', 13, .85], ['ZWART', .019, .019, .020, .54, 0, 'kunststof', 20, .40], ['GLANS', .0035, .0035, .004, .07, 0, '', 0, 0], ['CHROOM', .80, .81, .83, .17, .86, '', 0, 0], ['SATIJN', .56, .57, .59, .40, .45, '', 0, 0],
  ['BEIGE', .35, .285, .215, .62, 0, 'leernerf', 13, .75], ['HEMEL', .245, .222, .192, .97, 0, 'stof', 26, .30], ['LEER', .024, .024, .025, .50, 0, 'leer', 10, .85], ['PERF', .026, .026, .027, .56, 0, 'leer', 12, .45], ['LEERS', .032, .032, .033, .46, 0, 'leer', 11, .75],
  ['STOF', .036, .036, .038, .97, 0, 'weefsel', 26, .55], ['GORDIJN', .285, .255, .220, .97, 0, 'stof', 24, .45], ['RUBBER', .022, .022, .023, .82, 0, 'rubber', 11, .8], ['MAT', .026, .026, .027, .90, 0, 'kunststof', 18, .6], ['INZET', .155, .155, .158, .50, 0, 'kunststof', 20, .3],
  ['KNOP', .024, .024, .025, .48, 0, 'kunststof', 24, .25], ['ICOON', .024, .024, .025, .48, 0, 'kunststof', 24, .25], ['KLOK', .002, .002, .003, .11, 0, '', 0, 0], ['SCHERM', .002, .002, .003, .13, 0, '', 0, 0], ['SPIEGEL', .002, .002, .003, .13, 0, '', 0, 0], ['BEELD', .002, .002, .002, .16, 0, '', 0, 0],
  ['ROOD', .55, .02, .015, .33, 0, '', 0, 0], ['STAAL', .50, .50, .51, .28, 1, '', 0, 0], ['STIK', .40, .33, .25, .85, 0, '', 0, 0], ['BIES', .42, .34, .26, .58, 0, 'leer', 9, .6], ['GORDEL', .028, .028, .029, .84, 0, 'weefsel', 40, .6], ['LAMP', .70, .70, .68, .40, 0, '', 0, 0], ['DONKER', .003, .003, .003, .85, 0, '', 0, 0],
  ['MATRAS', .30, .275, .245, .97, 0, 'weefsel', 20, .5], ['TAFEL', .215, .156, .112, .58, 0, 'leernerf', 15, .60], ['LAK', .5, .5, .5, .28, 0, '', 0, 0], ['RIBBEL', .240, .176, .128, .60, 0, 'kunststof', 22, .25],
  ['AIRBAG', .66, .645, .60, .94, 0, 'weefsel', 52, .40]];
const g1 = v => Number(v).toFixed(5), K = Object.fromEntries(S.map((s, i) => [s[0], i]));

const VHC = stuur => /* glsl */`
attribute vec4 aC, l0, r0, aS; attribute vec2 aU;
${stuur === 2 ? 'uniform mat4 uSM;' : stuur ? 'attribute vec4 l1, l2, l3, r1, r2, r3; uniform vec4 uSt; uniform mat4 uSM;' : DEUK}
uniform vec2 uDe; varying vec3 vK; flat varying float vM; varying vec2 vU; varying vec3 vP, vO, vN1, vN0, vR; varying vec4 vL; varying vec2 vS;
`;
const VBC = stuur => /* glsl */`vK = aC.rgb; vM = aC.a * 255.; vU = aU; vO = position; vN0 = objectNormal; vS = aS.rg;
${stuur === 2 ? 'vP = (uSM * vec4(position, 1.)).xyz; vN1 = mat3(uSM) * objectNormal; vL = l0; vR = r0.xyz;' : stuur ? 'vP = (uSM * vec4(position, 1.)).xyz; vN1 = mat3(uSM) * objectNormal; vL = l0 * uSt.x + l1 * uSt.y + l2 * uSt.z + l3 * uSt.w; vR = r0.xyz * uSt.x + r1.xyz * uSt.y + r2.xyz * uSt.z + r3.xyz * uSt.w;' : 'vP = position; vN1 = objectNormal; vL = l0; vR = r0.xyz; if (uDe.x > .5) { vec3 d_; transformed = deuk(transformed, uDe.x, uDe.y, d_); }'}`;
const FHC = stuur => /* glsl */`
uniform mat4 uKM; uniform highp sampler2DArray uKor; uniform samplerCube uKub; uniform sampler2D uIco, uKlo, uSch, uBee, uMir, uLm; uniform vec3 uLak; uniform float uScr, uCab, uSpK; uniform vec4 uExp; uniform vec4 uGloed, uEi[3], uSf;
${stuur ? 'uniform mat4 uSM;' : ''}
varying vec3 vK; flat varying float vM; varying vec2 vU; varying vec3 vP, vO, vN1, vN0, vR; varying vec4 vL; varying vec2 vS;
const vec4 MC[${S.length}] = vec4[${S.length}](${S.map(s => `vec4(${s.slice(1, 5).map(g1)})`)});
const vec4 MD[${S.length}] = vec4[${S.length}](${S.map(s => `vec4(${g1(s[5])}, ${g1(LAGEN[s[6]] ?? 0)}, ${g1(s[7])}, ${g1(s[8])})`)});
// licht uit een richting (wereld), uitgesmeerd over een halve bol
// een camera (en je oog) in een donkere cabine haalt de schaduwen op: weinig licht telt zwaarder mee
#define VUL(x) (pow(x, vec4(.52)) * .80)
vec3 wit(vec3 c) { return mix(vec3(dot(c, vec3(.25, .60, .15))), c, .55); }
#define LUCHT(d) wit(textureLod(envMap, envMapRotation * (d), ENVMAP_MAX_LOD).rgb * envMapIntensity)
/** gaatjes in geperforeerd leer: x = binnen een gaatje, yz = helling van de rand */
vec3 gaatjes(vec2 u, float fw) { vec2 q = u / vec2(1., .8660254), g = vec2(q.x - .5 * mod(floor(q.y), 2.), q.y); vec2 b = vec2(9.); for (int i = 0; i < 4; i ++) { vec2 c = floor(g) + vec2(float(i & 1), float(i >> 1)); float r = mod(floor(q.y) + float(i >> 1), 2.); vec2 m = vec2(c.x + .5 * mod(floor(q.y), 2.) + (float(i >> 1) > .5 ? .5 * r - .5 * mod(floor(q.y), 2.) : 0.), c.y * .8660254), d = u - m; if (dot(d, d) < dot(b, b)) b = d; } float r = length(b), k = smoothstep(.27 + fw, .27 - fw, r); return vec3(k, b / max(r, 1e-3) * smoothstep(.16, .27, r) * smoothstep(.42, .27, r)); }
`;
const FC = stuur => /* glsl */`
int id = int(vM + .5); vec4 a = MC[id], b = MD[id]; vec3 c = a.rgb, N0 = normalize(vN0) * (gl_FrontFacing ? 1. : -1.), N1 = normalize(vN1) * (gl_FrontFacing ? 1. : -1.), nd = vec3(0.), em = vec3(0.); float ru = a.a, ver = 1.; gMetal = b.x;
if (id == ${K.LAK}) c = uLak; else if (id != ${K.ICOON}) c *= vK * vK;
if (uEi[0].w > .5) { if (id == ${K.LEER} || id == ${K.PERF} || id == ${K.LEERS} || id == ${K.STOF}) { c = uEi[0].rgb * vK * vK * (id == ${K.LEERS} ? .80 : 1.); ru = min(ru, .56); } else if (id == ${K.STIK} || id == ${K.BIES}) c = uEi[2].rgb; }
if (uEi[1].w > .5) { if (id == ${K.KAP}) c = uEi[1].rgb * vK * vK * .60; else if (id == ${K.BEIGE}) c = uEi[1].rgb * vK * vK; }
if (b.w > 0.) { // korrel uit een scan, langs drie assen geplakt zodat er geen naden in zitten
  vec3 w = N0 * N0; w *= w; w *= w; w /= w.x + w.y + w.z; vec3 p = vO * b.z, dx = dFdx(p), dy = dFdy(p); vec4 g = vec4(0.), t; float hp = b.y > 1.5 ? .92 : 0.; /* kunststof en stof: alleen de fijne korrel, anders zie je de scan zich herhalen */
  if (w.x > .03) { t = textureGrad(uKor, vec3(p.zy, b.y), dx.zy, dy.zy) - mix(vec4(.5), textureLod(uKor, vec3(p.zy, b.y), 4.6), hp); nd += w.x * vec3(0., t.g, t.r); g += w.x * t; }
  if (w.y > .03) { t = textureGrad(uKor, vec3(p.xz, b.y), dx.xz, dy.xz) - mix(vec4(.5), textureLod(uKor, vec3(p.xz, b.y), 4.6), hp); nd += w.y * vec3(t.r, 0., t.g); g += w.y * t; }
  if (w.z > .03) { t = textureGrad(uKor, vec3(p.xy, b.y), dx.xy, dy.xy) - mix(vec4(.5), textureLod(uKor, vec3(p.xy, b.y), 4.6), hp); nd += w.z * vec3(t.r, t.g, 0.); g += w.z * t; }
  nd *= b.w; float fijn = smoothstep(.7, 3.5, 512. * max(length(dx), length(dy))) * min(1., b.w); ru = clamp(ru + g.b * .55 * (1. - fijn), .05, 1.); ru = mix(ru, max(ru, .74), fijn); c *= clamp(1. + g.a * .55, .6, 1.5); }
if (id == ${K.PERF}) { vec2 u = vU / .0034; float fw = max(length(fwidth(u)) * .5, .02); if (fw < .7) { vec3 h = gaatjes(u, fw); float z = smoothstep(.7, .25, fw); c *= 1. - .85 * h.x * z; ru = mix(ru, .95, h.x * z); vec3 tu = normalize(cross(N0, vec3(.0, .2, 1.)) + 1e-4), tv = cross(N0, tu); nd += (tu * h.y + tv * h.z) * .5 * z; } else c *= .80; }
if (id == ${K.RIBBEL}) { float u = vU.y / .0031, fw = max(length(vec2(dFdx(u), dFdy(u))), .001), z = smoothstep(.75, .22, fw), h = fract(u) - .5, sl = smoothstep(.10, .30, abs(h)) * smoothstep(.5, .40, abs(h)) * sign(h); nd += normalize(vec3(0., .0, 1.) + 1e-4) * sl * -.55 * z; c *= 1. - .34 * smoothstep(.36, .5, abs(h)) * z - .10 * (1. - z); }
vec3 N2 = normalize(N0 - nd); ${stuur ? 'N2 = normalize(mat3(uSM) * N2);' : ''} float dun; { vec3 u = dFdx(N2), v = dFdy(N2); float k = .5 * (dot(u, u) + dot(v, v)); dun = smoothstep(.03, .5, k); k = min(k, .22); float q = ru * ru; ru = pow(min(1., q * q + k), .25); } mat3 KM = mat3(uKM); gN = normalize(KM * N2);
if (id == ${K.ICOON}) { vec4 t = texture2D(uIco, vU); vec3 k = t.rgb * vK * vK; c = mix(c, k * .72, t.a); em += k * t.a * (uWx.w * .055 + .004); }
else if (id == ${K.KLOK}) em += texture2D(uKlo, vU).rgb * uScr; else if (id == ${K.SCHERM}) em += texture2D(uSch, vU).rgb * uScr; else if (id == ${K.BEELD}) em += texture2D(uBee, vU).rgb * uScr;
else if (id == ${K.SPIEGEL}) { // een spiegelscherm hoort zo licht te zijn als buiten; het beeld maakt donkere dingen in de cabine lichter (post.js), dus dat rekenen we hier terug
  vec3 v = texture2D(uMir, vec2((vP.x > 0. ? .5 : 0.) + (1. - vU.x) * .5, vU.y)).rgb * .85 * (1. + .8 * uWx.w) * smoothstep(.0035, .006, abs(vU.y - .42)); float ex = exp2(clamp(uExp.x - texture2D(uLm, vec2(.5)).r, uExp.y, uExp.z)) * uExp.w, V_ = dot(v, vec3(.2126, .7152, .0722)) * ex; em += v / max(1., 1. + uSpK * (1. - V_ / .55)); }
gRough = ru; gAO = 0.;
{ // licht van buiten via de ramen, met alle kaatsingen binnen
  vec3 op = vec3(0., 1., 0.), vo = -KM[2], re = KM[0], og = omg(uKM[3].xyz), kr = mix(vec3(1.), vec3(.34, .40, .31), min(1., og.x)), la = LAMP * og.y * uLamp * .16;
  vec3 S0 = LUCHT(normalize(vo + op * .45)) * kr + la, S1 = LUCHT(normalize(op * .45 - re)) * kr + la, S2 = LUCHT(normalize(op * .45 + re)) * kr + la, S3 = LUCHT(normalize(vo * .3 - op)) * kr + la * .4; vec4 l = VUL(vL * vL);
  vec3 E = l.x * S0 + l.y * S1 + l.z * S2 + l.w * S3; float som = l.x + l.y + l.z + l.w, d0 = max(dot(N1, vR), .16), f = clamp(dot(N2, vR) / d0, .2, 2.4); E *= f;
  float gl = vS.x * vS.x * .25, lm = vS.y * vS.y / 90.; E += gl * uScr * uGloed.rgb + uSf.rgb * uCab * (.10 + 60. * lm + uSf.w * (.35 + 2.4 * smoothstep(2.75, 1.55, vP.y)));
  // spiegeling: het interieur zelf uit een kubus, buiten de ramen de echte lucht
  vec3 W = normalize(cameraPosition - vWP), Vk = W * KM, Rk = reflect(-Vk, N2); vec3 mn = vec3(-1.2, 1.47, -5.2), mx = vec3(1.2, 3.65, -2.96), rb = (mix(mn, mx, step(0., Rk)) - vP) / (Rk + sign(Rk) * 1e-5); vec3 q = vP + Rk * max(0., min(min(rb.x, rb.y), rb.z)) - vec3(0., 2.62, -4.05);
  vec4 k = textureLod(uKub, q, clamp(sqrt(ru) * 6.4 - .6, 0., 6.)); vec3 kk = VUL(vec4(k.rgb * k.rgb, 0.)).rgb, bin = kk.r * S0 + kk.g * (S1 + S2) + kk.b * S3 + .35 * gl * uScr * uGloed.rgb; vec3 bu = getIBLRadiance(normalize((viewMatrix * vec4(W, 0.)).xyz), normalize((viewMatrix * vec4(gN, 0.)).xyz), ru) * kr + la;
  vec3 F0 = mix(vec3(.04), c, gMetal); float nv = clamp(dot(N2, Vk), .02, 1.); vec4 r4 = ru * vec4(-1., -.0275, -.572, .022) + vec4(1., .0425, 1.04, -.04); float a4 = min(r4.x * r4.x, exp2(-9.28 * nv)) * r4.x + r4.y; vec2 ab = vec2(-1.04, 1.04) * a4 + r4.zw;
  float vrij = smoothstep(0., .035, som + gl); vec3 sp = (bin * (1. - k.a) + bu * k.a * .80) * (F0 * ab.x + ab.y) * vrij * (1. - .6 * dun);
  gEm = c * (1. - gMetal) * E + sp + em; }
diffuseColor.rgb = c;`;

/** de donkere binnenschil achteraan zetten, zodat hij van buitenaf niet getekend hoeft te worden, en stukken buiten de cabine weglaten */
function schik(I, q, g) { if (!q.huid) return I; const n = I.length / 3, s = new Uint8Array(n), o = new Uint32Array(I.length); let k = 0; for (const [L, v] of [[q.huid, 1], [q.weg, 2]]) for (let i = 0; i < L.length; i += 2) s.fill(v, L[i], L[i] + L[i + 1]); for (const v of [0, 1]) { for (let i = 0; i < n; i++) if (s[i] === v) { o[k++] = I[i * 3]; o[k++] = I[i * 3 + 1]; o[k++] = I[i * 3 + 2]; } if (!v) g.userData.buiten = k; } g.userData.binnen = k; return o.subarray(0, k); }
const cache = new Map();
const haal = (u, soort) => fetch(u).then(r => { if (!r.ok) throw Error(u); return r[soort](); });
/** laadt het interieur één keer en bewaart het */
function laad(base, naam) {
  if (cache.has(naam)) return cache.get(naam); const D = base + 'int/', p = (async () => {
    const plaat = f => haal(D + f, 'blob').then(b => createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })), letter = new FontFace('Michroma', `url(${D}michroma.woff2)`).load().then(f => (self.document?.fonts ?? self.fonts).add(f)).catch(() => {});
    const [h, b, ico, kor] = await Promise.all([haal(D + naam + '.json', 'json'), haal(D + naam + '.bin', 'arrayBuffer'), plaat('iconen.png'), plaat('korrel.webp'), letter]), bag = leesBag(await haal(D + 'airbag.bin', 'arrayBuffer').catch(() => null));
    const A = (a, n, nm) => new T.BufferAttribute(a, n, !!nm), deel = q => { const g = new T.BufferGeometry(), n = q.n, u8 = o => A(new Uint8Array(b, o, n * 4), 4, true); g.setAttribute('position', A(new Float32Array(b, q.p, n * 3), 3)); g.setAttribute('normal', A(new Int16Array(b, q.nr, n * 4), 4, true)); const uv = new Int16Array(b, q.uv, n * 2), U_ = new Float32Array(n * 2); for (let i = 0; i < n * 2; i++) U_[i] = uv[i] / 8191; g.setAttribute('aU', A(U_, 2)); g.setAttribute('aC', u8(q.c)); g.setAttribute('aS', u8(q.s)); q.l.forEach((o, i) => g.setAttribute('l' + i, u8(o))); q.r.forEach((o, i) => g.setAttribute('r' + i, A(new Int8Array(b, o, n * 4), 4, true))); g.setIndex(A(schik(new Uint32Array(b, q.ix, q.t), q, g), 1)); return g; };
    const N = h.kubus.n, vl = N * N * 4, ku = new T.CubeTexture([0, 1, 2, 3, 4, 5].map(i => new T.DataTexture(new Uint8Array(b, h.kubus.o + i * vl, vl), N, N))); Object.assign(ku, { generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, needsUpdate: true });
    const L = 512, n = kor.height / L, cv = new OffscreenCanvas(L, L * n), x = cv.getContext('2d', { willReadFrequently: true }); x.globalCompositeOperation = 'copy'; x.drawImage(kor, 0, 0); const kt = new T.DataArrayTexture(new Uint8Array(x.getImageData(0, 0, L, L * n).data.buffer), L, L, n); Object.assign(kt, { format: T.RGBAFormat, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, generateMipmaps: true, anisotropy: 4, needsUpdate: true });
    const it = new T.Texture(ico); Object.assign(it, { flipY: false, premultiplyAlpha: false, colorSpace: T.SRGBColorSpace, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, anisotropy: 8, needsUpdate: true }); const sch = (h.schaduw || []).map(q => { const g = new T.BufferGeometry(); g.setAttribute('position', A(new Float32Array(b, q.p, q.n * 3), 3)); g.setIndex(A(new Uint32Array(b, q.ix, q.t), 1)); return g; }); return { h, bag, cabine: deel(h.cabine), stuur: deel(h.stuur), sch, ku, kt, it };
  })(); cache.set(naam, p); p.catch(() => cache.delete(naam)); return p;
}
const _a = new T.Matrix4(), _b = new T.Matrix4();
export class Cabine {
  static async maak(scene, base, naam) { return new Cabine(scene, await laad(base, naam)); }
  constructor(scene, d) {
    this.scene = scene; this.d = d; this.ck = new Schermen(T); const v = x => ({ value: x }); this.u = { uKM: v(new T.Matrix4()), uSM: v(new T.Matrix4()), uSt: v(new T.Vector4(1, 0, 0, 0)), uSpK: v(0), uLm: v(null), uExp: v(new T.Vector4(-2.4, -6, 6, 1)), uKor: v(d.kt), uKub: v(d.ku), uIco: v(d.it), uKlo: v(this.ck.gt), uSch: v(this.ck.nt), uBee: v(this.ck.kt), uLak: v(new T.Color(.02, .09, .22)), uDk: DU.uDk, uDe: v(new T.Vector2()), uGloed: v(new T.Vector4(.05, .085, .14, 0)), uScr: V.uScr, uCab: V.uCab, uMir: V.uMir, uEi: v([new T.Vector4(), new T.Vector4(), new T.Vector4()]), uSf: v(new T.Vector4(.80, .88, 1, 0)) };
    const mat = this.mat = s => surface({ key: 'cabine' + ['', 'S', 'B'][+s], randen: 1, u: this.u, vh: VHC(s), v: VBC(s), fh: FHC(s), f: FC(s) }, { side: T.DoubleSide }), mk = (g, m) => { const q = new T.Mesh(g, m); q.matrixAutoUpdate = q.matrixWorldAutoUpdate = false; q.frustumCulled = false; q.castShadow = false; q.receiveShadow = true; scene.add(q); return q; };
    this.cab = mk(d.cabine, mat(false)); this.st = mk(d.stuur, mat(true)); this.st.renderOrder = -2; this.cab.renderOrder = -1; // grove dubbelganger die alleen schaduw geeft, anders schijnt de zon dwars door het dashboard
    const sm = this.sm = new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: T.DoubleSide }); this.sch = d.sch.map(g => { const q = new T.Mesh(g, sm); q.matrixAutoUpdate = q.matrixWorldAutoUpdate = false; q.frustumCulled = false; q.castShadow = true; q.renderOrder = -3; scene.add(q); return q; }); this.plek = new T.Vector3(...d.h.stuur.plek); this.hoek = d.h.stuur.hoek;
  }
  /** M: cabine in de wereld, draai: stand van het stuur in radialen */
  zet(M, draai, lak, dr = 0, ds = 1, D = null) {
    const D_ = this.cab.geometry.userData; if (D_.buiten) this.cab.geometry.setDrawRange(0, V.uIn.value > .5 ? D_.binnen : D_.buiten); // de binnenschil steekt van buiten gezien door het dak
    const u = this.u; u.uKM.value.copy(M); u.uLak.value.setRGB(...lak); _a.makeRotationX(this.hoek).multiply(_b.makeRotationY(draai)).setPosition(this.plek); u.uSM.value.copy(_a); u.uDe.value.set(dr, ds); if (D) { const p = this.plek, [dx, dz] = schuif(D, p.x, p.y, p.z, ds); _a.elements[12] += dx; _a.elements[14] += dz; } for (const m of this.sch) if (m) m.castShadow = V.uIn.value > .5 && (!dr || ds < 1); /* van buiten zou deze schaduw dwars door de deur heen op de lak vallen */ const f = ((draai / (PI / 2)) % 4 + 4) % 4, i = floor(f) % 4, t = f - floor(f), w = [0, 0, 0, 0]; w[i] = 1 - t; w[(i + 1) % 4] += t; u.uSt.value.set(...w);
    _b.multiplyMatrices(M, _a); for (const [m, X] of [[this.cab, M], [this.st, _b], [this.sch[0], M], [this.sch[1], _b]]) { if (!m) continue; m.matrix.copy(X); m.matrixWorld.copy(X); }
  }
  /** airbag uit het stuur (nu: op dit moment) of weer weg */
  airbag(aan, nu) { if (!aan) { this.bag?.weg(); this.bag = null; return; } if (!this.d.bag) return; if (!this.bag) { const m = this.mb ||= this.mat(2); m.userData.stof = K.AIRBAG; this.bag = new Airbag(this.d.bag, m); this.scene.add(this.bag.m); } if (nu) this.bag.klap(); }
  /** eigen leer, bekleding van het dashboard en kleur van de sfeerverlichting (p: zie pimpdata.js) */
  eigen(p) { const [L, D, N] = this.u.uEi.value, q = p?.int || {}, S = this.u.uSf.value, zet = (v, h) => h ? v.set(...lin(h), 1) : v.set(0, 0, 0, 0); zet(L, q.leer); zet(D, q.dash); const l = L.x * .25 + L.y * .6 + L.z * .15, k = l > .22 ? .30 : l > .05 ? 2.6 : 0; N.set(k ? min(1, L.x * k) : .42, k ? min(1, L.y * k) : .38, k ? min(1, L.z * k) : .33, 1); if (q.sfeer) { const c = lin(q.sfeer), m = max(...c, .001); S.set(...c.map(x => .06 + 1.5 * x / m), 1); } else S.set(.80, .88, 1, 0); }
  zicht(aan) { this.cab.visible = this.st.visible = aan; }
  weg() { this.airbag(false); this.mb?.dispose(); for (const m of [this.cab, this.st, ...this.sch]) { this.scene.remove(m); m.material.dispose(); } this.ck.weg(); }
}

// Voertuigen: laadt de Blender-modellen en tekent ze met één gedeeld materiaal.
// Per onderdeel van een model staat er een materiaalnummer in het model; lampen, kentekens, schermen en bedrijfskleuren komen daaruit.
import * as T from 'three';
import { surface, glassy, U } from './materials.js';
import { DU, DEUK, DEUKN, Deuken, schuif } from './deuk.js';
import { brandOf } from './poi.js';
import { RUIT } from './ruit.js';
import { WAGENS, isMoto, isFiets } from './wagens.js';
import { OVERAL } from './zon.js';

export const TRUCKS = ['daf_xf'];
export const TRAILERS = ['curtain', 'reefer', 'container', 'tanker', 'tipper', 'steel', 'bricks', 'low'];
const M = Object.fromEntries('PAINT PAINT2 GLASS BLACK RUBBER CHROME ALU HEAD TAIL IND_L IND_R DRL PLATE INT_D INT_L CHASSIS GAUGE NAV TARP LIVERY BLUE ORANGE REFL MIRROR VCOL WHITE METAL LEATHER GRILLE REVERSE LOGO MATT GLANS LENS STOF PLAATM TRAAN SPOT PLET BORD WIT_L LEER2 STOF2'.split(' ').map((n, i) => [n, i]));
const NL = 24, LW = 1024, LH = 256; // bedrijfskleuren op opleggers
/** gedeelde uniforms van alle voertuigen */
export const V = { uD: { value: new T.Vector3(.03, .03, .034) }, uL: { value: new T.Vector3(.24, .22, .2) }, uS: { value: new T.Vector3(.09, .035, .015) }, uTarp: { value: null }, uLiv: { value: null }, uPl: { value: null }, uGa: { value: null }, uNa: { value: null }, uMir: { value: null }, uScr: { value: 1 }, uIn: { value: 0 }, uCab: { value: 0 }, uKl: { value: Array.from({ length: 24 }, () => new T.Vector4()) }, uAf: { value: new T.Vector4() }, uPimp: { value: null }, uSti: { value: 0 }, ...DU };
V.uPimp.value = Object.assign(new T.DataArrayTexture(new Uint8Array(16), 1, 1, 4), { needsUpdate: true });

const VH = /* glsl */`
attribute vec4 col, mi, wc, iA, iB, iC, iD; attribute vec2 muv; flat varying vec2 fD; varying vec3 vD; flat varying mat3 fMw; varying vec4 vC; varying vec2 vU; varying vec3 vNo, vP; flat varying vec4 fA, fB, fC; flat varying float fM;
vec3 wrx(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x, c * p.y - s * p.z, s * p.y + c * p.z); }
vec3 wry(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z); }
#define HOEKPUNT
${DEUK}
/* fiets: mi.z = 2 trapas, 3 en 4 pedalen, 5 stuur, 6 voorwiel, 7 zadel, 8 tassen, 9 krat, 10 standaard, 11 kinderzitje. iB.x = zadel hoger, iB.z = spullen, iC.w = stand van de trappers */
vec3 omAs(vec3 p, float a) { const vec3 k = vec3(0., .9238795, .3826834); float c = cos(a), s = sin(a); return p * c + cross(k, p) * s + k * dot(k, p) * (1. - c); }
bool erop(float b) { return mod(floor(iB.z / b + .01), 2.) > .5; }
vec3 fietsP(vec3 p) { vec3 o = vec3(0., wc.y, wc.x); float k = mi.z; if (k < 2.5) return o + wrx(p - o, -iC.w); if (k < 4.5) { vec3 a = vec3(0., 0., k < 3.5 ? -.17 : .17); return p + wrx(a, -iC.w) - a; } if (k < 5.5) return o + omAs(p - o, iC.y); if (k < 6.5) { p = o + wrx(p - o, -iC.x / wc.y); o += vec3(0., -.021047, .050813); return o + omAs(p - o, iC.y); } if (k < 7.5) return p + vec3(0., iB.x, iB.x * .4); if (k > 9.5 && k < 10.5) return erop(4.) ? o + wrx(p - o, 1.72) : p; return erop(k < 8.5 ? 1. : k < 9.5 ? 2. : 8.) ? p : vec3(0., .5, 0.); }
vec3 fietsN(vec3 n) { float k = mi.z; if (k < 2.5) return wrx(n, -iC.w); if (k > 4.5 && k < 5.5) return omAs(n, iC.y); if (k > 5.5 && k < 6.5) return omAs(wrx(n, -iC.x / wc.y), iC.y); if (k > 9.5 && k < 10.5 && erop(4.)) return wrx(n, 1.72); return n; }
`;
const VD = /* glsl */`fD = iD.xy; vD = vec3(0.); if (iD.x > .5) { vec3 d_; if (wc.y > .01) { vec3 a_ = vec3(wc.z, wc.y, wc.x), b_ = deuk(a_, iD.x, iD.y, d_); transformed.xz += (b_ - a_).xz * .9; } else { transformed = deuk(transformed, iD.x, iD.y, d_); vD = vec3(1.); } }`;
const VN = /* glsl */`if (mi.z > 1.5) objectNormal = fietsN(objectNormal); else if (wc.y > .01) objectNormal = wry(wrx(objectNormal, -iC.x / wc.y), iC.y * wc.w);`;
const VB = /* glsl */`if (mi.z > 1.5) transformed = fietsP(transformed); else if (wc.y > .01) { vec3 o_ = vec3(wc.z, wc.y, wc.x); transformed = o_ + wry(wrx(transformed - o_, -iC.x / wc.y), iC.y * wc.w); }
vC = col; vU = muv / 4095.; vP = transformed; ${VD} fM = mi.x + 64. * mi.y; fA = iA; fB = iB; fC = iC; fMw = mat3(modelMatrix); { vec3 n_ = objectNormal;
#ifdef USE_INSTANCING
n_ = mat3(instanceMatrix) * n_; fMw = fMw * mat3(instanceMatrix);
#endif
vNo = mat3(modelMatrix) * n_; }`;
const FH = /* glsl */`
uniform highp sampler2DArray uTarp, uLiv; uniform sampler2D uPl, uGa, uNa, uMir; uniform vec3 uD, uL, uS; uniform float uScr, uIn, uCab; flat varying vec2 fD; varying vec3 vD; flat varying mat3 fMw; varying vec4 vC; varying vec2 vU; varying vec3 vNo, vP; flat varying vec4 fA, fB, fC; flat varying float fM;
const vec4 MT[43] = vec4[43](vec4(.5,.5,.5,.20), vec4(.70,.70,.67,.32), vec4(.012,.016,.020,.04), vec4(.018,.018,.020,.55), vec4(.014,.014,.015,.85), vec4(.80,.81,.83,.10), vec4(.58,.59,.61,.32), vec4(.62,.66,.70,.05),
  vec4(.34,.012,.012,.15), vec4(.72,.22,.01,.2), vec4(.72,.22,.01,.2), vec4(.78,.80,.84,.10), vec4(.85,.56,.02,.45), vec4(.03,.03,.034,.62), vec4(.24,.22,.20,.8), vec4(.032,.034,.037,.55),
  vec4(.008,.009,.011,.20), vec4(.008,.009,.011,.14), vec4(.70,.70,.68,.5), vec4(.85,.85,.86,.28), vec4(.01,.05,.55,.1), vec4(.85,.28,.01,.15), vec4(.80,.75,.28,.3), vec4(.85,.86,.87,.03),
  vec4(.5,.5,.5,.7), vec4(.78,.78,.77,.38), vec4(.30,.31,.33,.42), vec4(.09,.035,.015,.5), vec4(.012,.012,.014,.35), vec4(.78,.78,.78,.2), vec4(.78,.78,.80,.12), vec4(.08,.08,.085,.9), vec4(.010,.011,.013,.07), vec4(.80,.82,.85,.10), vec4(.5,.5,.5,.90), vec4(.85,.56,.02,.45), vec4(.56,.57,.59,.34), vec4(.80,.82,.85,.06), vec4(.60,.60,.60,.16), vec4(.8,.8,.8,.4), vec4(.80,.80,.78,.2), vec4(.09,.035,.015,.5), vec4(.26,.010,.012,.95));
const float MM[43] = float[43](0.,0.,.2,0.,0.,1.,.9,.1, 0.,0.,0.,0.,0.,0.,0.,.25, 0.,0.,0.,0.,0.,0.,0.,1., 0.,0.,.85,0.,.3,0.,1.,0., 0.,.55,0.,0., .92,.1,0.,0.,0.,0.,0.);
#ifdef EIGEN
uniform vec4 uKl[24], uAf; uniform highp sampler2DArray uPimp; uniform float uSti;
#endif
${DEUK}${DEUKN}
`;
const KORREL = /* glsl */`
#ifdef EIGEN
/** fijne korrel als oppervlak: maakt van glad plastic soft-touch kunststof, stof of leer. sch: herhalingen per meter, a: diepte in m */
vec3 korrel(vec3 n, float sch, float a, out float h) {
  vec3 z = -uHD, x = normalize(vec3(z.z, 0., -z.x)); mat3 M = mat3(x, cross(z, x), z); vec3 w = abs(n * M); // de assen van de truck zelf, zodat de korrel vastzit aan het paneel
  int as = w.y > max(w.x, w.z) ? 1 : w.x > w.z ? 0 : 2; vec2 q = (as == 1 ? vP.xz : as == 0 ? vP.zy : vP.xy) * sch; const float e = 1. / 150.;
  h = texture2D(uNoise, q).b; float hx = texture2D(uNoise, q + vec2(e, 0.)).b - h, hy = texture2D(uNoise, q + vec2(0., e)).b - h;
  return normalize(n - M * (as == 1 ? vec3(hx, 0., hy) : as == 0 ? vec3(0., hy, hx) : vec3(hx, hy, 0.)) * (a * sch / e)); }
#endif
`;
/** lak. metallic spiegelt met vlokjes in de kleur zelf; zwart, wit en rood zijn effen: daar glanst alleen de blanke lak erboven. af: 0 naar de kleur, 1 effen, 2 metallic, 3 parelmoer, 4 zijdemat, 9 mat onderdeel. st: hoeveel sticker eroverheen */
const LAK = /* glsl */`
void lak(vec3 c, float af, float st) {
  float li = dot(c, vec3(.30, .59, .11)), vz = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b)), vl = smoothstep(.016, .06, li) * smoothstep(.80, .66, li) * smoothstep(.55, .30, vz); if (af > .5) vl = af > 1.5 && af < 3.5 ? 1. : 0.; vl *= 1. - st;
  gLak = 1.; gRough = mix(.50, .36, vl); gMetal = mix(.0, .62, vl); gSpec = mix(.22, 1., vl); if (af > 3.5) { gLak = 0.; gRough = .56; gMetal = 0.; gSpec = .75; } }
#ifdef EIGEN
/** wat er op de lak geplakt of gespoten is. vier platen van 5,12 bij 3,84 m: linkerkant, rechterkant, voor + achter, dak + teksten (src/pimp.js) */
vec4 sticker(vec3 p, vec3 no) {
  vec3 a = abs(no), X = dFdx(p), Y = dFdy(p), q; vec2 gx = X.xy, gy = Y.xy; float v = (3.99 - p.y) / 3.84; bool plat = p.z < -4.96 && abs(p.x) < .98 && p.y < 3. || p.z > -3.04 && abs(p.x) < 1.08 && p.y < 3.6; bool vv = no.z < 0. && (p.z < -4.3 || p.y > 2.9), va = no.z > 0. && p.z > -3.04 && p.z < -2.2; /* randjes op de neus en de achterwand horen bij het vlak waar ze op zitten; smalle kanten langs de zijkant (bumper, wielkast, treeplank) horen bij de zijkant */ if (!plat && (a.x > .62 || a.x > a.z && a.x > a.y || !vv && !va && a.y < a.z * 1.6)) { q = (a.x > .3 ? no.x : p.x) < 0. ? vec3((p.z + 5.32) / 5.12, v, 0.) : vec3((-.20 - p.z) / 5.12, v, 1.); gx = X.zy; gy = Y.zy; } else if (!plat && a.y > a.z * 1.6) { q = vec3(.25 + p.x / 5.12, (p.z + 5.40) / 3.84, 3.); gx = X.xz; gy = Y.xz; } else q = (plat ? p.z < -4. : no.z < 0.) ? vec3(.25 - p.x / 5.12, v, 2.) : vec3(.75 + p.x / 5.12, v, 2.);
  const vec2 k = 1. / vec2(5.12, 3.84); vec4 s = textureGrad(uPimp, q, gx * k, gy * k); return q.y < .002 || q.y > .998 || q.x < .001 || q.x > .999 ? vec4(0.) : s; }
/** goud- en zilverfolie: een sticker in precies die kleur glanst als metaal */
float folie(vec4 s) { if (s.a < .05) return 0.; vec3 k = s.rgb / s.a; float d = min(distance(k, vec3(.5776, .3515, .0704)), distance(k, vec3(.4851, .5089, .5333))); return smoothstep(.045, .02, d) * s.a; }
#endif
`;
const LAMP = /* glsl */`
/** lamp: glad glas met daarachter geslepen kussentjes voor een spiegel. s: 0 helder, 1 rood, 2 oranje; m = maat van een kussentje; geeft het patroon voor als de lamp brandt */
float lamp(inout vec3 c, vec3 n, int s, vec2 m) {
  vec3 o = normalize(vNo * fMw), e = normalize((cameraPosition - vWP) * fMw), a = abs(o); bool zij = a.x > a.z * 1.3; float fw = max(length(dFdx(vP)), length(dFdy(vP))), ver = smoothstep(.55, .16, fw / m.x);
  vec2 q = zij ? vP.zy - e.zy / max(abs(e.x), .35) * .016 : vP.xy - e.xy / max(abs(e.z), .35) * .016; if (!zij) q.x = abs(q.x); vec2 u = q / m; u.y += u.x * .22; vec2 f = fract(u) - .5; float h = h21(floor(u) + 3.);
  vec2 k = (f * vec2(1.5, 1.2) + (h - .5) * .35) * ver; vec3 t = zij ? fMw[2] : fMw[0] * (vP.x < 0. ? -1. : 1.), w = fMw[1]; gGl = n; gLak = 1.; gN = normalize(n + t * k.x + w * (k.y + .06)); gMetal = .92; gRough = mix(.46, .15, ver); gSpec = 1.;
  float r = length(f), l = mix(1., .30 + 1.9 * smoothstep(.55, .0, r), ver), rand_ = mix(1., .45 + .55 * smoothstep(.50, .38, max(abs(f.x), abs(f.y))), ver); c = (s == 0 ? vec3(.80, .82, .85) : s == 1 ? vec3(.40, .010, .012) : vec3(.62, .20, .02)) * rand_ * vC.rgb; return l; }
`;
const F = /* glsl */`
int q_ = int(fM + .5), id = q_ & 63;
#ifdef EIGEN
int vak = q_ >> 6; bool mijn = fA.a < .5; vec4 kl = mijn ? uKl[vak] : vec4(0.); vec3 no = normalize(vNo * fMw);
#endif
vec4 mt = MT[id]; bool stuk = fD.x > .5; vec3 dk = vec3(0.); if (stuk && vD.x > .5) deuk(vP, fD.x, fD.y, dk); vec3 c = mt.rgb * vC.rgb * vC.rgb, n = (dk.x > .004 ? deukN(vNo, vP, fD, fMw) : normalize(vNo)) * (gl_FrontFacing ? 1. : -1.); if (stuk) { vec3 kz = normalize(cameraPosition - vWP); float q = dot(n, kz); if (q < .05) n = normalize(n + kz * (.05 - q)); } gRough = mt.a; gMetal = MM[id]; gAO = vC.a; gN = n; float nt = uWx.w, ls = mix(1., .10, nt), dirtOk = 1.; float seed = fA.a;
if (id == ${M.PAINT}) { vec3 b_ = fA.rgb; float af = 0., st = 0.;
#ifdef EIGEN
  float me = 0.; if (kl.w > .5) { b_ = kl.rgb; af = kl.w < 1.5 ? 0. : 9.; } else if (mijn) { af = uAf.w; if (uSti > .5) { vec4 s = sticker(vP, no); b_ = b_ * (1. - s.a) + s.rgb; st = s.a; me = folie(s); } }
  if (af > 2.5 && af < 3.5) b_ = mix(b_, uAf.rgb, (1. - st) * smoothstep(.15, .85, 1. - abs(dot(n, normalize(cameraPosition - vWP)))));
#endif
  c = b_ * vC.rgb * vC.rgb; lak(b_, af, st); /* de soort lak volgt uit de kleur zelf, niet uit de schaduw eroverheen */
#ifdef EIGEN
  if (me > .01) { gMetal = mix(gMetal, .95, me); gRough = mix(gRough, .27, me); gSpec = mix(gSpec, 1., me); }
#endif
}
else if (id == ${M.HEAD}) { if (fB.w > 1.5) gEm = vec3(1., .95, .86) * (fB.w > 2.5 ? 70. : 46.) * ls; dirtOk = .3; }
else if (id == ${M.DRL}) { if (fB.w > .5) gEm = vec3(.92, .97, 1.) * 26. * ls; gLak = 1.; gGl = n; dirtOk = .3; }
else if (id == ${M.TAIL}) { float l = lamp(c, n, 1, vec2(.013, .010)); gEm = vec3(1., .028, .012) * ((fB.w > 1.5 ? 2.2 : 0.) + (fB.y > .5 ? 22. : 0.)) * mix(1., .28, nt) * l; dirtOk = .4; }
else if (id == ${M.REVERSE}) { lamp(c, n, 0, vec2(.012, .009)); if (fB.y < -.5) gEm = vec3(1., .95, .88) * 18. * ls; }
else if (id == ${M.IND_L} || id == ${M.IND_R}) { lamp(c, n, 2, vec2(.010)); float s = id == ${M.IND_L} ? 1. : 2.; if ((abs(fB.z - s) < .1 || fB.z > 2.5) && fract(uT * 1.45 + seed) < .52) gEm = vec3(1., .36, .02) * 26. * mix(1., .3, nt); }
else if (id == ${M.BLUE}) { if (vC.b < .7) { c = vec3(.50, .53, .58); gRough = .16; } if (fC.w > .5) { float f = fract(uT * 1.9 + step(0., vP.x) * .5); gEm = vec3(.04, .16, 1.) * 90. * step(f, .5) * step(.35, fract(f * 6.)) * mix(1., .35, nt); } }
else if (id == ${M.ORANGE}) { if (fC.w < -.5) { float a = uT * 9. + step(0., vP.x) * 3.; gEm = vec3(1., .34, .01) * 60. * pow(max(0., sin(a)), 6.) * mix(1., .35, nt); } else if (fB.w > 1.5) gEm = vec3(1., .34, .01) * .9; }
else if (id == ${M.PLATE} || id == ${M.PLAATM}) { float k = floor(fA.a * 31.99); vec2 g = vec2(mod(k, 4.), floor(k / 4.) + (id == ${M.PLAATM} ? 8. : 0.)); c = texture2D(uPl, (g + vec2(vU.x, 1. - vU.y)) / vec2(4., 16.)).rgb; gEm = fB.w > 1.5 ? c * .25 : vec3(0.); dirtOk = .6; }
else if (id == ${M.TARP}) { if (fB.x > -.5) c = texture(uTarp, vec3(vU.x, 1. - vU.y, fB.x)).rgb * vC.rgb * vC.rgb; float vk = step(abs(n.y), .5) * step(1.1, vP.y); vec2 gq = vec2(vP.z + vP.x, vP.y), wv = (texture2D(uNoise, gq / vec2(5.5, 14.)).gb - .5) + (texture2D(uNoise, gq / vec2(1.7, 6.)).gb - .5) * .35; // platen en zeilen zijn nooit helemaal vlak: dat zie je in de spiegeling
  gN = normalize(n + (cross(vec3(0., 1., 0.), n) * wv.x * .16 + vec3(0., wv.y * .07, 0.)) * vk); gLak = .6 * vk; float nd = abs(fract(vP.z / 1.36 + .5) - .5) * 1.36, fw = max(fwidth(vP.z), .002); c *= 1. - .16 * vk * step(1.2, abs(vP.x)) * (1. - smoothstep(.003, .003 + fw * 1.5, nd)) * smoothstep(.03, .008, fw); }
else if (id == ${M.LIVERY}) { c = texture(uLiv, vec3(vU.x, 1. - vU.y, max(fB.x, 0.))).rgb; gLak = .9; gRough = .4; }
else if (id == ${M.STOF}) { vec2 q = abs(n.y) > .7 ? vP.xz : vec2(vP.x + vP.z, vP.y); c *= .84 + .32 * texture2D(uNoise, q * 7.).b; gSpec = .35; dirtOk = .4; }
else if (id == ${M.WHITE}) { float vk = step(abs(n.y), .5) * step(1.1, vP.y); gN = normalize(n + cross(vec3(0., 1., 0.), n) * (texture2D(uNoise, vec2(vP.x + vP.z, vP.y) / vec2(2.3, 7.)).g - .5) * .10 * vk); gLak = .5 * vk; }
else if (id == ${M.LENS}) lamp(c, n, 0, vec2(.016, .011));
#ifndef EIGEN
else if (id == ${M.CHROME}) { if (abs(n.y) < .6) { gN = normalize(n + vec3(0., .22, 0.)); gRough = .26; } } /* letters en sierlijsten zijn bol: ze vangen de lucht */
#endif
else if (id == ${M.REFL}) { vec3 v = normalize(vWP - uHP); gEm = c * uHC.x * .10 * smoothstep(.5, .95, dot(v, uHD)); }
else if (id == ${M.GLASS}) { c = vec3(.010, .014, .017); dirtOk = .35;
#ifndef EIGEN
  if (vU.y > .5) { c = vec3(.003); vec3 kr = vWP - cameraPosition; float kv = length(kr); gEm = binnen(kr / kv, seed, kv); }
#endif
}
#ifdef EIGEN
else if (id == ${M.INT_D}) { gAO = .30 + .70 * vC.a; c = uD * 1.5 * vC.rgb * vC.rgb; float g; gN = korrel(n, 3.6, .0013, g); gRough = .50 + .22 * g; c *= .80 + .4 * g; gLak = .10; dirtOk = 0.; gEm = c * vec3(.75, .85, 1.) * uCab * (.35 + .65 * vC.a); }
else if (id == ${M.INT_L}) { gAO = .30 + .70 * vC.a; c = uL * vC.rgb * vC.rgb; float g; gN = korrel(n, 5.3, .0005, g); c *= .84 + .32 * g; gRough = .92; dirtOk = 0.; gEm = c * vec3(.75, .85, 1.) * uCab * (.35 + .65 * vC.a) * .6; }
else if (id == ${M.LEATHER}) { gAO = .30 + .70 * vC.a; c = uS * vC.rgb * vC.rgb; float g; gN = korrel(n, 4.4, .0020, g); c *= .78 + .44 * g; gRough = .44 + .2 * g; gLak = .16; dirtOk = 0.; }
else if (id == ${M.GAUGE}) { vec3 t = texture2D(uGa, vec2(vU.x, vU.y)).rgb; c = vec3(.006); gEm = t * uScr; dirtOk = 0.; }
else if (id == ${M.NAV}) { vec3 t = texture2D(uNa, vec2(vU.x, vU.y)).rgb; c = vec3(.006); gEm = t * uScr; dirtOk = 0.; }
else if (id == ${M.MIRROR}) { c = vec3(0.); gMetal = 0.; gRough = .5; gEm = texture2D(uMir, vec2((vP.x > 0. ? .5 : 0.) + (1. - vU.x) * .5, vU.y)).rgb * .9; gAO = 0.; dirtOk = 0.; }
else if (id == ${M.TRAAN}) { vec3 a = abs(no); vec2 p = (a.y > .5 ? vP.xz : a.x > .5 ? vP.zy : vP.xy) / .030, g = floor(p), f = fract(p) - .5; float s = mod(g.x + g.y, 2.) * 2. - 1.; vec2 d = vec2(f.x + s * f.y, f.y - s * f.x) * .7071 / vec2(.46, .13); float r2 = dot(d, d), z = smoothstep(.55, .12, max(fwidth(p.x), fwidth(p.y))), h = smoothstep(1.15, .55, r2) * z; vec2 hd = h * (1. - h) * 4. * d / vec2(.46, .13), hg = vec2(hd.x - s * hd.y, s * hd.x + hd.y) * .7071; vec3 dn = a.y > .5 ? vec3(hg.x, 0., hg.y) : a.x > .5 ? vec3(0., hg.y, hg.x) : vec3(hg.x, hg.y, 0.); gN = normalize(n + fMw * dn * .10); c *= .80 + .28 * h + .16 * texture2D(uNoise, p * .013).r; gRough = .40 - .12 * h; }
else if (id == ${M.SPOT}) { if (fB.w > 2.5) gEm = vec3(1., .97, .92) * 80. * ls; dirtOk = .3; }
else if (id == ${M.PLET}) { if (fB.w > 1.5) gEm = vC.rgb * vC.rgb * 15. * ls; c *= .75; gLak = .5; dirtOk = .3; }
else if (id == ${M.WIT_L}) { if (fB.w > 1.5) gEm = vec3(1., .96, .90) * 9. * ls; }
else if (id == ${M.BORD}) { vec4 t = texture(uPimp, vec3(vU.x, 1. - vU.y, 3.)); if (vC.g < .75 && t.a < .5) discard; c = t.rgb / max(t.a, .02); gRough = .45; gLak = .4; dirtOk = .25; if (vU.y > .815 && vU.x > .5) { gEm = c * (fB.w > 1.5 ? 1.5 : .10) * mix(1., .55, nt); gRough = .25; } }
else if (id == ${M.STOF2}) { vec3 k = kl.w > .5 ? kl.rgb : mt.rgb; float g = texture2D(uNoise, (vP.xy + vP.zz) * 9.).b, r = 1. - abs(dot(n, normalize(cameraPosition - vWP))); c = k * vC.rgb * vC.rgb * (.55 + .7 * g) * (1. + 1.4 * r * r); gRough = 1.; gSpec = .2; dirtOk = 0.; gAO = .45 + .55 * vC.a; }
if (kl.w > .5 && id != ${M.PAINT} && id != ${M.STOF2} && id != ${M.BORD} && id != ${M.PLET} && id != ${M.SPOT}) { // onderdeel in een eigen kleur: 1 lak, 2 gepolijst, 3 mat, 4 geborsteld
  vec3 k = kl.rgb; if (kl.w < 1.5) { c = k * vC.rgb * vC.rgb; lak(c, 0., 0.); } else if (kl.w < 2.5) { c = k; gMetal = 1.; gRough = .085; gSpec = 1.; gLak = 0.; } else if (kl.w < 3.5) { c = k * vC.rgb * vC.rgb; gMetal = 0.; gRough = .60; gSpec = .8; gLak = 0.; } else { c = k; gMetal = .95; gRough = .31; gSpec = 1.; gLak = 0.; } }
if (uIn > .5 && id != ${M.STOF2} && id != ${M.BORD} && vP.z < -4.5 && vP.y > 2.06 && vP.y < 2.96 && abs(vP.x) > .96 && abs(vP.x) < 1.205) discard;
if (uIn > .5 && vak != 10 && abs(vP.x) < 1.27 && vP.z < -2.9 && (id == ${M.PAINT} || id == ${M.PAINT2})) { c = uD * 1.4; gRough = .7; gAO = .4; gMetal = 0.; dirtOk = 0.; }
#endif
if (stuk) { // kapot: lampen uit, ruiten vol barsten, lak eraf waar het blik geraakt is
  vec2 uv = abs(normalize(vNo * fMw).y) > .6 ? vP.xz : vec2(vP.x + vP.z, vP.y); float k = dk.x, ra = dk.y;
  if (id == ${M.GLASS}) { float g = min(1., dk.z + k * .8); if (g > .05) { vec3 nm = normalize(vNo * fMw); float zij = step(.75, abs(nm.x)), weg_ = zij * step(.45, g) * smoothstep(.46, .5, texture2D(uNoise, floor(vec2(vP.z * .9, 3.)) * .37 + fD.x * .13).r + (g - .6) * .5); vec2 w = barst(vP, nm, g * 1.15, texelFetch(uDk, ivec2(1, int(fD.x + .5)), 0).xy); c = mix(c + vec3(.05, .055, .055) * w.y * g, vec3(.46, .49, .48), w.x * .85); gRough = mix(gRough, .55, w.x); gN = normalize(n + fMw * vec3(w.y - .4, .4 - w.y, 0.) * .06 * g); if (weg_ > .5) { c = vec3(.004); gRough = 1.; gSpec = 0.; } } }
  else if (id == ${M.HEAD} || id == ${M.DRL} || id == ${M.TAIL} || id == ${M.IND_L} || id == ${M.IND_R} || id == ${M.LENS}) { if (k > .13 || ra > .5) { float s = texture2D(uNoise, uv * 5.).g; gEm = vec3(0.); c = mix(c * .30, vec3(.010), step(.55, s)); gRough = .35 + .5 * s; gMetal *= .5; } }
  else if (k > .01 || ra > .01) {
    float a1 = texture2D(uNoise, uv * .29 + fD.x * .37).r * .62 + texture2D(uNoise, uv.yx * 1.13 + fD.x * .21).r * .38, a2 = texture2D(uNoise, uv * vec2(.8, 6.5)).g, a3 = texture2D(uNoise, uv * 9.).b, dicht_ = smoothstep(.04, .40, max(k * .8, ra)), kr = smoothstep(.40, .58, ra * .20 + k * .10 + (a1 - .5) * 1.7 + (a3 - .5) * .30) * dicht_, st = smoothstep(.62, .74, a2 + ra * .07) * dicht_ * smoothstep(.05, .5, ra), nerf = .75 + .5 * a3; bool blik = id == ${M.PAINT} || id == ${M.PAINT2} || id == ${M.LIVERY} || id == ${M.WHITE} || id == ${M.VCOL};
    if (blik) { vec3 pl = mix(vec3(.13, .13, .135), vec3(.36, .37, .38), smoothstep(.35, .75, a3)) * nerf; c = mix(c, pl, max(kr * .72, st * .55)); gLak *= 1. - max(kr, st) * .9; gRough = mix(gRough, .55, max(kr, st)); gMetal = mix(gMetal, .5, st * .8); } else { c = mix(c, vec3(.045) * nerf, max(kr, st) * .55); gRough = mix(gRough, .8, kr); }
    gAO *= 1. - .42 * k; c *= 1. - .22 * k * a1; } }
{ // vuil: spatwerk onderaan, strepen op de zijkant, een dun laagje hogerop en op liggende vlakken
float d = abs(fC.z) * dirtOk; if (d > .01) { float h = vP.y * (fC.z < 0. ? 2.2 : 1.) /* personenauto (negatief): alleen onderlangs vuil */, q = vP.x + vP.z, up = smoothstep(.5, .9, abs(normalize(vNo).y)); float vlek = texture2D(uNoise, vec2(q, h * 1.5) / 5.1).r, streep = texture2D(uNoise, vec2(q / 1.9, h * .07)).r, korrel = texture2D(uNoise, vec2(q, h + vP.x * .6) * 1.9).a, film = texture2D(uNoise, vP.xz / 6.3).r;
float zij = smoothstep(1.15, .1, h) * (.62 + .55 * vlek) + (.12 + .34 * smoothstep(3.3, .5, h)) * (.55 + .7 * streep) * (.6 + .6 * vlek), k = clamp(d * mix(zij, .13 + .16 * film, up) * (.86 + .28 * korrel), 0., .9); gLak *= max(0., 1. - k * 1.7); c = mix(c, vec3(.135, .115, .09), k); gRough = mix(gRough, .92, min(1., k * 1.3)); gMetal *= 1. - k; } }
if (uWx.x > 0. && dirtOk > .05) { gRough = mix(gRough, gRough * .55 + .03, uWx.x); c *= mix(1., .86, uWx.x); }
diffuseColor.rgb = c;`;
const G = /* glsl */`vec3 n = normalize(vNo); gN = n; gRough = .035; gMetal = 0.; gAO = 1.; float al = .20; vec3 c = vec3(.008, .013, .014); float d = fC.z; if (!gl_FrontFacing || uIn > .5) { al = .05; gRough = 1.; gAO = 0.; gSpec = 0.; }
  if (fD.x > .5 && vD.x > .5) { vec3 dk; deuk(vP, fD.x, fD.y, dk); float gk = min(1., dk.z + dk.x * .6); if (gk > .04) { vec2 w = barst(vP, normalize(vNo * fMw), gk * 1.2, texelFetch(uDk, ivec2(1, int(fD.x + .5)), 0).xy); vec3 zn = normalize(fMw * vec3(0., .35, -1.)); float li_ = .5 + .5 * abs(dot(n, zn)); c = mix(c, vec3(.60, .64, .64) * li_, min(1., w.x * 1.1)); al = min(1., al + w.x * .80 + w.y * .10 * gk); gRough = mix(gRough, .5, w.x); gAO = max(gAO, w.x); gN = normalize(n + fMw * vec3(w.y - .4, .4 - w.y, 0.) * .05); } }
  if (d > .02) { float a = texture2D(uNoise, vec2(vP.x + vP.z, vP.y) / 1.7).r, wipe = vP.z < -4.2 ? smoothstep(1.05, 1.25, length(vec2(abs(vP.x) - .45, vP.y - 1.75))) : 1.; float k = clamp(d * .42 * (.3 + a) * wipe, 0., .4); c = mix(c, vec3(.20, .18, .15), k * 1.5); al = min(1., al + k); gRough = mix(gRough, .9, k); }
  diffuseColor = vec4(c * al, al);`;

export function vehicleMat(own) { const m = surface({ key: 'voertuig' + (own ? 'E' : ''), def: own ? { EIGEN: 1, LAKLAAG: 1 } : { LAKLAAG: 1 }, randen: 1, u: V, vh: VH, vn: VN, v: VB, fh: FH + KORREL + LAK + LAMP, fl: RUIT, f: F }, { side: T.DoubleSide }); return m; }
let _diep = null;
/** schaduw van een gedeukte wagen: zelfde vervorming, anders ligt de deuk in de schaduw van zijn oude vorm */
let _fd = null; const fietsDiepte = () => { if (_fd) return _fd; const m = _fd = new T.MeshDepthMaterial({ side: T.DoubleSide }), H = VH.slice(VH.indexOf('vec3 wrx'), VH.indexOf('#define HOEKPUNT')), F = VH.slice(VH.indexOf('vec3 omAs')); m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 mi, wc, iB, iC;\n' + H + F).replace('#include <begin_vertex>', '#include <begin_vertex>\nif (mi.z > 1.5) transformed = fietsP(transformed);'); }; m.customProgramCacheKey = () => 'fietsD'; return m; };
export const diepte = () => { if (_diep) return _diep; const m = _diep = new T.MeshDepthMaterial({ side: T.DoubleSide }); m.onBeforeCompile = s => { s.uniforms.uDk = DU.uDk; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 wc, iD;\n#define HOEKPUNT\n' + DEUK).replace('#include <begin_vertex>', '#include <begin_vertex>\nif (iD.x > .5) { vec3 d_; if (wc.y > .01) { vec3 a_ = vec3(wc.z, wc.y, wc.x), b_ = deuk(a_, iD.x, iD.y, d_); transformed.xz += (b_ - a_).xz * .9; } else transformed = deuk(transformed, iD.x, iD.y, d_); }'); }; m.customProgramCacheKey = () => 'voertuigD'; return m; };
/** ramen van de eigen truck: je kijkt erdoorheen, aan de buitenkant spiegelt de lucht */
export function glassMat(eigen = true) { const m = glassy(surface({ key: eigen ? 'ruit' : 'ruitM', hal: 1, u: V, vh: VH, vn: VN, v: VB, fh: FH, f: eigen ? G : G.replace('uIn > .5', 'false').replace('float al = .20', 'float al = .13'), blend: true }, { side: T.DoubleSide })); m.blendSrc = T.OneFactor; return m; }

// ---------- laden ----------
const cache = new Map();
export function loadModel(url) {
  if (cache.has(url)) return cache.get(url); const p = (async () => { const [h, b] = await Promise.all([fetch(url + '.json').then(r => r.json()), fetch(url + '.bin').then(r => r.arrayBuffer())]), o = {}; for (const k in h) o[k] = h[k].map(q => part(q, b)); return o; })(); cache.set(url, p); return p;
}
function part(p, b) {
  const n = p.c, A = (a, s, nm) => new T.BufferAttribute(a, s, !!nm), pos = new Float32Array(b, p.p, n * 3), mi = new Uint8Array(b, p.m, n * 4), idx = p.i32 ? new Uint32Array(b, p.ix, p.t) : new Uint16Array(b, p.ix, p.t), wc = new Float32Array(n * 4);
  const wh = []; if (p.w >= 0) { const w = new Float32Array(b, p.w, n * 2), S = new Map(); let zf = 1e9, br = 0; const los = i => mi[i * 4 + 2] > 1 && mi[i * 4 + 2] !== 6 /* trappers, stuur en zadel van een fiets zijn geen wiel */; for (let i = 0; i < n; i++) if (w[i * 2 + 1] > .01 && !los(i)) br = Math.max(br, Math.abs(pos[i * 3])); const kant = i => br > .2 && pos[i * 3] > 0 ? 1 : 0 /* een motor heeft smalle wielen in het midden */; for (let i = 0; i < n; i++) if (w[i * 2 + 1] > .01 && !los(i)) { const k = Math.round(w[i * 2] * 100) * 2 + kant(i); let q = S.get(k); if (!q) S.set(k, q = [0, 0, w[i * 2], w[i * 2 + 1], 1e9, -1e9]); q[0] += pos[i * 3]; q[1]++; q[4] = Math.min(q[4], pos[i * 3]); q[5] = Math.max(q[5], pos[i * 3]); zf = Math.min(zf, w[i * 2]); }
    for (let i = 0; i < n; i++) if (los(i)) wc.set([w[i * 2], w[i * 2 + 1], 0, 0], i * 4); else if (w[i * 2 + 1] > .01) { const q = S.get(Math.round(w[i * 2] * 100) * 2 + kant(i)); wc.set([w[i * 2], w[i * 2 + 1], q[0] / q[1], w[i * 2] < zf + .05 && zf < -.3 ? 1 : 0], i * 4); } for (const q of S.values()) wh.push([(q[4] + q[5]) / 2, q[3], q[2], q[3] * 1.02, (q[5] - q[4]) / 2 + .02]); }
  // plek van de lampen: gemiddelde per kant
  const L = {}; for (const m of ['HEAD', 'TAIL', 'BLUE', 'MIRROR', 'IND_L', 'IND_R', 'ORANGE']) { const s = [[0, 0, 0, 0], [0, 0, 0, 0]]; for (let i = 0; i < n; i++) if (mi[i * 4] === M[m]) { const q = s[pos[i * 3] > 0 ? 1 : 0]; q[0] += pos[i * 3]; q[1] += pos[i * 3 + 1]; q[2] += pos[i * 3 + 2]; q[3]++; } L[m] = s.filter(q => q[3]).map(q => [q[0] / q[3], q[1] / q[3], q[2] / q[3]]); }
  let z0 = 1e9, z1 = -1e9, x1 = 0, y1 = 0; for (let i = 0; i < n; i++) { z0 = Math.min(z0, pos[i * 3 + 2]); z1 = Math.max(z1, pos[i * 3 + 2]); x1 = Math.max(x1, Math.abs(pos[i * 3])); y1 = Math.max(y1, pos[i * 3 + 1]); }
  const gl = [], op = []; for (let i = 0; i < idx.length; i += 3) (mi[idx[i] * 4] === M.GLASS ? gl : op).push(idx[i], idx[i + 1], idx[i + 2]);
  return { n: p.n, wh, loc: new T.Vector3(...p.loc), box: { z0, z1, x: x1, y: y1 }, L, at: { position: A(pos, 3), normal: A(new Int8Array(b, p.nr, n * 4), 4, true), muv: A(new Int16Array(b, p.uv, n * 2), 2), col: A(new Uint8Array(b, p.col, n * 4), 4, true), mi: A(mi, 4), wc: A(wc, 4) }, idx: A(idx, 1), glass: gl.length ? A(n > 65535 ? new Uint32Array(gl) : new Uint16Array(gl), 1) : null, body: gl.length ? A(n > 65535 ? new Uint32Array(op) : new Uint16Array(op), 1) : A(idx, 1), licht: p.t2 ? licht(new Uint16Array(b, p.ix2, p.t2), mi) : null };
}
/** driehoeken van de lichtste versie (tools/ver.mjs): alles, en zonder glas voor een motor */
const licht = (ix, mi) => { const op = []; for (let i = 0; i < ix.length; i += 3) if (mi[ix[i] * 4] !== M.GLASS) op.push(ix[i], ix[i + 1], ix[i + 2]); return { idx: new T.BufferAttribute(ix, 1), body: new T.BufferAttribute(new Uint16Array(op), 1) }; };
/** InstancedMesh van een onderdeel; elk exemplaar heeft lak, lampen en stand van de wielen */
export function inst(p, mat, cap = 1, idx = p.idx) {
  const g = new T.BufferGeometry(); for (const k in p.at) g.setAttribute(k, p.at[k]); g.setIndex(idx); const m = new T.InstancedMesh(g, mat, cap); for (const k of ['iA', 'iB', 'iC', 'iD']) g.setAttribute(k, m[k] = new T.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(T.DynamicDrawUsage)); m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.boundingSphere = OVERAL; m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; return m;
}

/** doorzichtig deel van hetzelfde onderdeel: deelt alle gegevens met m, zodat het vanzelf meebeweegt */
function ruitbij(m, p, mat) { const g = new T.BufferGeometry(); for (const k in p.at) g.setAttribute(k, p.at[k]); for (const k of ['iA', 'iB', 'iC', 'iD']) g.setAttribute(k, m[k]); g.setIndex(p.glass); const q = new T.InstancedMesh(g, mat, 1); q.instanceMatrix = m.instanceMatrix; q.count = 0; q.frustumCulled = false; q.matrixAutoUpdate = false; q.receiveShadow = true; q.renderOrder = 50; return q; }

// ---------- bedrijfskleuren, kentekens ----------
const css = c => '#' + c.map(v => Math.round(Math.pow(Math.min(1, Math.max(0, v)), 1 / 2.2) * 255).toString(16).padStart(2, '0')).join('');
const cv = (w, h) => { const c = new OffscreenCanvas(w, h); return [c, c.getContext('2d', { willReadFrequently: true })]; };
const FONT = '"Overpass", "Arial", sans-serif';
export const PLATE_CH = 'BDFGHJKLNPRSTVXZ';
export const randomPlate = r => { const L = () => PLATE_CH[Math.floor(r() * PLATE_CH.length)], D = () => Math.floor(r() * 10); return `${D()}${D()}-B${L()}${L()}-${D()}`; };
export class Liveries {
  constructor() {
    this.names = new Array(NL).fill(null); this.d = new Uint8Array(LW * LH * 4 * NL); this.t = new T.DataArrayTexture(this.d, LW, LH, NL); Object.assign(this.t, { format: T.RGBAFormat, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, generateMipmaps: true, anisotropy: 8, colorSpace: T.SRGBColorSpace }); V.uTarp.value = this.t; [this.c, this.x] = cv(LW, LH);
    this.plates = cv(1024, 2048); this.pt = new T.CanvasTexture(this.plates[0]); Object.assign(this.pt, { flipY: false, colorSpace: T.SRGBColorSpace, anisotropy: 4 }); V.uPl.value = this.pt; let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; this.pl = Array.from({ length: 32 }, () => randomPlate(r)); this.pl.forEach((p, i) => { this.plate(i, p); this.plaatM(i, r); });
    const S = 512, a = new Uint8Array(S * S * 4 * 3), [, x] = cv(S, S); [polis, rws, ambu].forEach((f, i) => { f(x, S); a.set(x.getImageData(0, 0, S, S).data, i * S * S * 4); }); const l = new T.DataArrayTexture(a, S, S, 3); Object.assign(l, { format: T.RGBAFormat, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, generateMipmaps: true, anisotropy: 4, colorSpace: T.SRGBColorSpace, needsUpdate: true }); V.uLiv.value = l; this.set(0, 'Eigen bedrijf', { bg: '#1c4f8f', fg: '#ffffff' }); for (let i = 1; i < NL; i++) this.set(i, '');
  }
  plate(i, txt) { const x = this.plates[1], w = 256, h = 128, X = (i % 4) * w, Y = Math.floor(i / 4) * h; x.fillStyle = '#f5b400'; x.fillRect(X, Y, w, h); x.strokeStyle = '#1a1a1a'; x.lineWidth = 5; x.strokeRect(X + 5, Y + 9, w - 10, h - 18); x.fillStyle = '#1d3f94'; x.fillRect(X + 7, Y + 11, 27, h - 22); x.fillStyle = '#fff'; x.font = `700 22px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.fillText('NL', X + 20.5, Y + h - 22); x.fillStyle = '#ffd400'; for (let k = 0; k < 12; k++) x.fillRect(X + 19.5 + Math.cos(k * .5236) * 8, Y + 34 + Math.sin(k * .5236) * 8, 2, 2); x.fillStyle = '#141414'; x.font = `800 62px ${FONT}`; x.save(); x.translate(X + w / 2 + 16, Y + h / 2 + 23); x.scale(Math.min(1, 200 / x.measureText(txt).width), 1.12); x.fillText(txt, 0, 0); x.restore(); this.pt.needsUpdate = true; }
  /** motorplaat: 21 bij 14,3 cm, twee regels; in de breedte uitgerekt zodat hij het vak vult */
  plaatM(i, r) { const x = this.plates[1], X = (i % 4) * 256, Y = 1024 + Math.floor(i / 4) * 128, L = s => s[Math.floor(r() * s.length)]; x.save(); x.translate(X, Y); x.scale(256 / 210, 128 / 143); x.fillStyle = '#f5b400'; x.fillRect(0, 0, 210, 143); x.strokeStyle = '#1a1a1a'; x.lineWidth = 3; x.strokeRect(4, 4, 202, 135); x.fillStyle = '#1d3f94'; x.fillRect(6, 6, 25, 62); x.fillStyle = '#fff'; x.font = `700 17px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.fillText('NL', 18.5, 61); x.fillStyle = '#ffd400'; for (let k = 0; k < 12; k++) x.fillRect(17.5 + Math.cos(k * .5236) * 8, 25 + Math.sin(k * .5236) * 8, 2, 2); x.fillStyle = '#141414'; x.font = `800 70px ${FONT}`; x.fillText(`${Math.floor(r() * 10)}${Math.floor(r() * 10)}`, 118, 64); x.save(); x.translate(105, 130); x.scale(.93, 1); x.fillText(`M${L('FGHJKKKLN')}-${L(PLATE_CH)}${L(PLATE_CH)}`, 0, 0); x.restore(); x.restore(); }
  /** zijkant van een oplegger beschilderen */
  set(i, name, o = {}) {
    const x = this.x, [b0, f0] = name ? brandOf(name) : ['#dcdcd8', '#444'], bg = o.bg || b0, fg = o.fg || f0; this.names[i] = name; const W = LW, H = LH, light = !name; x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = bg; x.fillRect(0, 0, W, H); if (name) {
      const st = o.style ?? [...name].reduce((a, c) => a + c.charCodeAt(0), 0) % 4; x.globalAlpha = .16; x.fillStyle = fg; if (st === 0) { x.beginPath(); x.moveTo(W * .70, 0); x.lineTo(W * .82, 0); x.lineTo(W * .74, H); x.lineTo(W * .62, H); x.fill(); x.beginPath(); x.moveTo(W * .86, 0); x.lineTo(W * .90, 0); x.lineTo(W * .82, H); x.lineTo(W * .78, H); x.fill(); } else if (st === 1) x.fillRect(0, H * .80, W, H * .1); else if (st === 2) { x.beginPath(); x.ellipse(W * .97, H * 1.05, W * .24, H * .95, 0, 0, 7); x.fill(); } else { x.fillRect(0, H * .08, W, H * .035); x.fillRect(0, H * .885, W, H * .035); } x.globalAlpha = 1;
      x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle'; let s = 128; x.font = `900 ${s}px ${FONT}`; const k = 4 / 5.15, w = x.measureText(name).width * k; s = Math.min(s, s * W * .84 / w); x.save(); x.translate(W / 2, H * (o.sub ? .44 : .52)); x.scale(k, 1); x.font = `900 ${s}px ${FONT}`; x.fillText(name, 0, 0); x.restore(); if (o.sub) { x.save(); x.translate(W / 2, H * .77); x.scale(k, 1); x.font = `600 34px ${FONT}`; x.fillText(o.sub, 0, 0); x.restore(); } }
    x.fillStyle = bg; x.fillRect(0, H - 6, 8, 6); x.fillRect(0, 0, 4, H); this.d.set(x.getImageData(0, 0, W, H).data, i * W * H * 4); this.t.needsUpdate = true; void light;
  }
}
/** u langs de wagen, v onderste helft = zijkant, bovenste helft = voor/achter/dak (canvas staat op z'n kop t.o.v. v) */
function strepen(x, x0, x1, y0, y1, st, cols, slant = .9) { x.save(); x.beginPath(); x.rect(x0, y0, x1 - x0, y1 - y0); x.clip(); let i = 0; for (let X = x0 - (y1 - y0) * slant - st; X < x1 + st; X += st) { x.fillStyle = cols[i++ % cols.length]; x.beginPath(); x.moveTo(X, y1); x.lineTo(X + st, y1); x.lineTo(X + st + (y1 - y0) * slant, y0); x.lineTo(X + (y1 - y0) * slant, y0); x.fill(); } x.restore(); }
function tekst(x, t, X, Y, s, c, w = 800) { x.fillStyle = c; x.font = `${w} ${s}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, X, Y); }
function polis(x, S) { x.fillStyle = '#f4f5f6'; x.fillRect(0, 0, S, S); const y = S * .5; strepen(x, S * .04, S * .96, y + S * .185, y + S * .305, S * .055, ['#e4572e', '#f4f5f6', '#17479e', '#f4f5f6'], 1.1); tekst(x, 'POLITIE', S * .5, y + S * .345, S * .062, '#17479e', 900); strepen(x, S * .82, S, 0, S * .5, S * .05, ['#e4572e', '#f4f5f6', '#17479e', '#f4f5f6'], .6); x.save(); x.translate(S * .55, S * .25); x.rotate(Math.PI / 2); tekst(x, 'POLITIE', 0, 0, S * .075, '#17479e', 900); x.restore(); }
function rws(x, S) { x.fillStyle = '#ffc917'; x.fillRect(0, 0, S, S); const y = S * .5; strepen(x, S * .03, S * .97, y + S * .20, y + S * .275, S * .05, ['#154273', '#ffffff'], 1); tekst(x, 'Rijkswaterstaat', S * .5, y + S * .335, S * .052, '#154273', 800); strepen(x, 0, S * .14, 0, S * .5, S * .05, ['#d52b1e', '#ffffff'], .8); }
function ambu(x, S) { x.fillStyle = '#ffd400'; x.fillRect(0, 0, S, S); const y = S * .5; strepen(x, S * .02, S * .98, y + S * .235, y + S * .30, S * .045, ['#d5202a', '#ffffff', '#1d4f9e', '#ffffff'], 1); tekst(x, 'AMBULANCE', S * .5, y + S * .355, S * .055, '#d5202a', 900); x.save(); x.translate(S * .17, y + S * .14); x.strokeStyle = '#1d4f9e'; x.lineWidth = S * .018; for (let i = 0; i < 3; i++) { x.rotate(Math.PI / 3); x.beginPath(); x.moveTo(-S * .04, 0); x.lineTo(S * .04, 0); x.stroke(); } x.restore(); }

// ---------- contactschaduw + lichtvlek + gloed ----------
const PLANE = () => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-1, 0, 1, 1, 0, 1, 1, 0, -1, -1, 0, -1], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };
class Quads { // vlakken op de weg: zachte schaduw onder voertuigen of licht ervoor
  constructor(scene, frag, add, cap = 160) { const g = PLANE(); const m = new T.ShaderMaterial({ uniforms: { uFade: { value: 1 } }, vertexShader: 'attribute vec4 iS; varying vec2 vP; varying vec4 vS; void main() { vP = position.xz; vS = iS; vec4 p = instanceMatrix * vec4(position.x * iS.x, 0., position.z * iS.y + iS.z, 1.); vec4 mv = viewMatrix * p; mv.xyz *= 1. - clamp(.07 / max(cameraPosition.y - p.y, .3), .0065, .09); gl_Position = projectionMatrix * mv; }', fragmentShader: frag }); m.transparent = true; m.depthWrite = false; m.blending = T.CustomBlending; m.blendSrc = add ? T.OneFactor : T.ZeroFactor; m.blendDst = add ? T.OneFactor : T.OneMinusSrcAlphaFactor; m.blendSrcAlpha = T.ZeroFactor; m.blendDstAlpha = T.OneFactor; this.m = new T.InstancedMesh(g, m, cap); this.s = new T.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(T.DynamicDrawUsage); g.setAttribute('iS', this.s); this.m.frustumCulled = false; this.m.matrixAutoUpdate = false; this.m.renderOrder = add ? 8 : 7; this.m.count = 0; this.cap = cap; scene.add(this.m); }
  begin() { this.m.count = 0; }
  add(mx, w, l, dz, k) { const i = this.m.count; if (i >= this.cap) return; this.m.instanceMatrix.array.set(mx.elements, i * 16); this.s.array.set([w, l, dz, k], i * 4); this.m.count++; }
  end() { this.m.instanceMatrix.needsUpdate = this.s.needsUpdate = true; }
}
const SHADOW = 'varying vec2 vP; varying vec4 vS; void main() { vec2 h = vS.xy, d = max(abs(vP) * h - (h - vec2(.55)), 0.) / .55; float a = 1. - smoothstep(0., 1., length(d)); gl_FragColor = vec4(0., 0., 0., a * vS.w); }';
const POOL = 'varying vec2 vP; varying vec4 vS; void main() { float y = 1. - (vP.y * .5 + .5), x = abs(vP.x); float b = abs(x - .17 * smoothstep(.5, .05, y)); float a = smoothstep(.0, .10, y) * exp(-y * 3.4) * (exp(-b * b * (22. - 17. * min(1., y * 1.6))) + .22 * exp(-x * x * 3.)); a *= smoothstep(1., .6, x) * smoothstep(1., .6, y); gl_FragColor = vec4(vec3(1., .93, .80) * a * vS.w, 1.); }';

/** lichtpunten: koplampen, achterlichten, straatlantaarns, verkeerslichten. Blijven zichtbaar op afstand */
export class Glows {
  constructor(scene, cap = 2400) {
    this.scene = scene; this.cap = cap; this.u = { uPx: { value: .001 }, uK: { value: 1 }, uF: { value: 0 } }; const vs = /* glsl */`attribute vec4 iP, iQ; uniform float uPx; varying vec2 vU; varying vec3 vC; varying float vW; void main() { vU = position.xy; vec4 mv = viewMatrix * modelMatrix * vec4(iP.xyz, 1.); float d = max(-mv.z, .5), r = iP.w, m = d * uPx * 2.2, R = max(r, m); vC = iQ.rgb * (r * r) / (R * R) * smoothstep(3500., 1800., d); vW = clamp(iQ.w, 0., 1.); mv.xyz *= 1. - min(.5 / d, .2); mv.xy += position.xy * R * (1. - min(.5 / d, .2)) * step(.0001, dot(iQ.rgb, vec3(1.))); gl_Position = projectionMatrix * mv; }`;
    const fs = /* glsl */`varying vec2 vU; varying vec3 vC; varying float vW; uniform float uK; void main() { float d = length(vU); if (d > 1.) discard; float a = mix(exp(-d * d * 11.) * .16 + exp(-d * d * 130.) * 2.2, smoothstep(1., .82, d), vW); gl_FragColor = vec4(vC * a * uK * (1. - d * (1. - vW)), 1.); }`;
    this.mat = new T.ShaderMaterial({ uniforms: this.u, vertexShader: vs, fragmentShader: fs, transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor }); this.q = new T.PlaneGeometry(2, 2); const g = this.g = this._geo(new Float32Array(cap * 4), new Float32Array(cap * 4), true); this.m = new T.Mesh(g, this.mat); this.m.frustumCulled = false; this.m.renderOrder = 30; scene.add(this.m); this.n = 0; this.ch = new Map();
  }
  _geo(p, q, dyn) { const g = new T.InstancedBufferGeometry(); g.setAttribute('position', this.q.attributes.position); g.setIndex(this.q.index); const a = new T.InstancedBufferAttribute(p, 4), b = new T.InstancedBufferAttribute(q, 4); if (dyn) { a.setUsage(T.DynamicDrawUsage); b.setUsage(T.DynamicDrawUsage); } g.setAttribute('iP', a); g.setAttribute('iQ', b); g.instanceCount = dyn ? 0 : p.length / 4; return g; }
  begin() { this.n = 0; }
  /** solid 0 = gloed, 1 = scherpe schijf (verkeerslicht) */
  add(x, y, z, r, cr, cg, cb, solid = 0) { const i = this.n; if (i >= this.cap) return; const a = this.g.attributes; a.iP.array.set([x, y, z, r], i * 4); a.iQ.array.set([cr, cg, cb, solid], i * 4); this.n++; }
  end(px) { const a = this.g.attributes; this.g.instanceCount = this.n; a.iP.clearUpdateRanges(); a.iQ.clearUpdateRanges(); a.iP.addUpdateRange(0, this.n * 4); a.iQ.addUpdateRange(0, this.n * 4); a.iP.needsUpdate = a.iQ.needsUpdate = true; this.u.uPx.value = px; }
  /** vaste lampen van een blok */
  chunk(c, on) { const old = this.ch.get(c); if (old) { c.g.remove(old); old.geometry.dispose(); this.ch.delete(c); } const L = c.o.lamps; if (!on || !L?.length) return; const n = L.length / 4, p = new Float32Array(n * 4), q = new Float32Array(n * 4); for (let i = 0; i < n; i++) { p.set([L[i * 4], L[i * 4 + 1] - .03, L[i * 4 + 2], .62], i * 4); q.set([16, 13.2, 9.2, 0], i * 4); } const m = new T.Mesh(this._geo(p, q), this.mat); m.geometry.boundingSphere = new T.Sphere(new T.Vector3(500, 10, -500), 760); m.renderOrder = 30; m.matrixAutoUpdate = false; m.visible = U.uLamp.value > 0; c.g.add(m); m.updateMatrixWorld(true); this.ch.set(c, m); }
  night(on) { for (const m of this.ch.values()) m.visible = on; }
}

// ---------- alle andere voertuigen ----------
const _m = new T.Matrix4(), _e = new T.Euler(0, 0, 0, 'YXZ'), _q = new T.Quaternion(), _p = new T.Vector3(), _1 = new T.Vector3(1, 1, 1), _v = new T.Vector3();
export const place = (m, x, y, z, a, pitch = 0, roll = 0) => m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(pitch, a - Math.PI / 2, roll)), _1);
export class Fleet {
  constructor(scene, base, glows, q) { this.scene = scene; this.base = base; this.gl = glows; this.k = new Map(); this.mat = vehicleMat(false); this.sh = new Quads(scene, SHADOW, false, 420); this.li = new Quads(scene, POOL, true, 90); this.q = q; this.sets = {}; }
  async load() { const N = Object.keys(WAGENS), [c, t, bg, ...A] = await Promise.all([loadModel(this.base + 'cars'), loadModel(this.base + 'trailers'), loadModel(this.base + 'trailers_berg'), ...N.map(k => loadModel(this.base + 'auto/' + k))]); N.forEach((k, i) => isFiets(k) ? this._def(k, A[i].mid[0], A[i].ver[0], 40, 120) : this._def(k, A[i].mid[0], A[i].ver[0], 24, 70)); for (const k in c) if (k.endsWith('_0')) this._def(k.slice(0, -2), c[k][0], c[k.slice(0, -1) + '1'][0], 14, 70); for (const k of TRAILERS) this._def(k, t[k + '_0'][0], t[k + '_1'][0], 10, 60); this._def('berg', bg.berg_0[0], bg.berg_1[0], 2, 2); this.trailers = t; }
  /** InstancedMesh voor een detailniveau; bij een motor is de ruit echt doorzichtig */
  _mesh(k, p, cap) { const moto = isMoto(k) && p.glass, m = inst(p, this.mat, cap, moto ? p.body : p.idx); m.count = 0; m.layers.enable(1); this.scene.add(m); if (moto) { m.ruit = ruitbij(m, p, this.ruit ||= glassMat(false)); this.scene.add(m.ruit); } return m; }
  /** het fijne model van een auto ophalen zodra er een in de buurt komt */
  fijn(k) { const s = this.sets[k]; if (s.fijn) return; s.fijn = 1; loadModel(this.base + 'auto/' + k + '_f').then(m => { const fi = isFiets(k); s.lod.unshift(this._mesh(k, m.dicht[0], fi ? 12 : 6)); s.lod[0].zonT = 1; s.R = fi ? [11, 32, 72] : [30, 85, 130]; }, () => { s.fijn = 0; }); }
  /** truck pas laden als hij in beeld komt */
  truck(k) { if (this.sets[k]) return; this.sets[k] = 'bezig'; loadModel(this.base + 't_' + k).then(m => this._def(k, m.npc0[0], m.npc1[0], 10, 40, m.npc[0], 5)); }
  /** a: dichtbij, b: ver weg, f: van heel dichtbij (alleen vrachtwagens) */
  _def(k, a, b, na, nb, f = null, nf = 0) { const s = this.sets[k] = { box: a.box, L: a.L, wh: a.wh, R: f ? [34, 80] : isFiets(k) ? [32] : [60], lod: [...(f ? [this._mesh(k, f, nf)] : []), this._mesh(k, a, na), this._mesh(k, b, nb)] }; if (f) s.lod[0].zonT = 1; s.lod[s.lod.length - 1].zonV = 1; if (b.licht) { const m = inst(b, this.mat, isFiets(k) ? 300 : 200, isMoto(k) ? b.licht.body : b.licht.idx); m.count = 0; m.castShadow = false; m.layers.enable(1); this.scene.add(m); s.lod.push(m); s.R.push(isFiets(k) ? 72 : 110); } }
  dims(k) { return this.sets[k]?.box; }
  begin(cam, night) { this.cam = cam; this.nt = night; for (const k in this.sets) if (this.sets[k].lod) for (const m of this.sets[k].lod) { m.count = 0; m.stuk = false; } this.sh.begin(); this.li.begin(); }
  /** v: {k model, x, y, z, a hoek, p helling, r rol, c kleur, seed, liv, br rem, ind, li lampen, d afgelegd, st stuur, dirt, bl zwaailicht, id sleutel en v snelheid voor de bewegingsonscherpte} */
  add(v) {
    const s = this.sets[v.k]; if (!s) { if (TRUCKS.includes(v.k)) this.truck(v.k); return; } if (!s.lod) return; const d = Math.hypot(v.x - this.cam.x, v.z - this.cam.z, v.y - this.cam.y); if (d > 1150) return; const dl = v.stil ? d * 1.8 : d; if (WAGENS[v.k] && dl < (s.R[0] < 40 && isFiets(v.k) ? 40 : 90)) this.fijn(v.k); let l = 0; while (l < s.R.length && (dl > s.R[l] || s.lod[l].count >= s.lod[l].instanceMatrix.count)) l++; const m = s.lod[l], i = m.count; if (i >= m.instanceMatrix.count) return; place(_m, v.x, v.y, v.z, v.a, v.p || 0, v.r || 0); _m.toArray(m.instanceMatrix.array, i * 16); const A = m.iA.array, B = m.iB.array, C = m.iC.array, j = i * 4, c = v.c || [.6, .6, .6];
    A[j] = c[0]; A[j + 1] = c[1]; A[j + 2] = c[2]; A[j + 3] = v.seed || 0; B[j] = v.liv ?? -1; B[j + 1] = v.br || 0; B[j + 2] = v.ind || 0; B[j + 3] = v.li || 0; C[j] = (v.d || 0) % 4000; C[j + 1] = v.st || 0; C[j + 2] = WAGENS[v.k] ? -.7 * (v.dirt || 0) : v.dirt || 0; C[j + 3] = v.bl || 0; const dr = v.D || v.glas ? Deuken.rij(v.D, v.zone, v.glas) : 0; m.iD.array[j] = dr; m.iD.array[j + 1] = 1; if (dr) m.stuk = true; m.count++;
    const b = s.box; if (v.id && d < 260 && this.film) this.film.ding(v.id, _m, 0, b.y / 2 + .09, (b.z0 + b.z1) / 2, b.x + .10, b.y / 2 - .01, (b.z1 - b.z0) / 2 + .10, d < 48 && v.v > 1 ? s.wh : null, s.wh[0] ? -(v.v || 0) / s.wh[0][1] : 0);
    if (d < 240 && !v.ns && !(Math.abs(v.r || 0) > .35)) { const fi = isFiets(v.k); this.sh.add(_m, b.x + (fi ? .05 : .25), (b.z1 - b.z0) / 2 + (fi ? .1 : .3), (b.z0 + b.z1) / 2, fi ? .30 : .62); } this._lights(v, s, _m, d);
  }
  _lights(v, s, mx, d) { if (!this.gl || !v.li && !v.br && !v.bl && !v.ind) return; if (isFiets(v.k)) { if (v.li > 1) this._fietslicht(v, s, mx); return; } const e = mx.elements, fx = -e[8], fz = -e[10], dx = this.cam.x - v.x, dz = this.cam.z - v.z, f = (dx * fx + dz * fz) / (Math.hypot(dx, dz) + .01), nt = this.nt, g = this.gl, P = q => _v.set(q[0], q[1], q[2]).applyMatrix4(mx), heel = q => { if (!v.D?.length) return true; const [x, z] = schuif(v.D, q[0], q[1], q[2]); return Math.hypot(x, z) < .10; };
    if (v.li > 1 && f > .05) for (const q of s.L.HEAD) { if (!heel(q)) continue; P(q); const k = Math.pow(f, 3) * (v.li > 2 ? 2.6 : 1) * (nt > .3 ? 34 : 26); g.add(_v.x, _v.y, _v.z, .34, k, k * .94, k * .84); }
    if (f < -.05 && (v.li > 1 || v.br > .5)) for (const q of s.L.TAIL) { if (!heel(q)) continue; P(q); const k = -f * ((v.li > 1 ? 1.3 : 0) + (v.br > .5 ? 7 : 0)); g.add(_v.x, _v.y, _v.z, .24, k, k * .04, k * .02); }
    if (v.ind && (U.uT.value * 1.45 + (v.seed || 0)) % 1 < .52) for (const [n, b] of [['IND_L', 1], ['IND_R', 2]]) if (v.ind & b) for (const q of s.L[n]) { if (!heel(q)) continue; P(q); g.add(_v.x, _v.y, _v.z, .2, 7, 2.6, .15); }
    if (v.bl > .5) for (const q of s.L.BLUE) { P(q); const h = (U.uT.value * 1.9 + (q[0] > 0 ? .5 : 0)) % 1; if (h < .5 && (h * 6) % 1 > .35) g.add(_v.x, _v.y + .05, _v.z, .7, 3, 10, 60); } else if (v.bl < -.5) for (const q of s.L.ORANGE) { if (v.k === 'berg' && q[1] < 1.6) continue; P(q); const k = Math.pow(Math.max(0, Math.sin(U.uT.value * 9 + (q[0] > 0 ? 3 : 0))), 6) * 30; if (k > .5) g.add(_v.x, _v.y + .05, _v.z, .55, k, k * .34, 0); }
    if (nt > .25 && v.li > 1 && d < 420) this.li.add(mx, 5.2, 19, s.box.z0 - 18, (v.li > 2 ? .105 : .066) * nt); }
  _fietslicht(v, s, mx) { const e = mx.elements, dx = this.cam.x - v.x, dz = this.cam.z - v.z, f = -(dx * e[8] + dz * e[10]) / (Math.hypot(dx, dz) + .01), q = s.L[f > 0 ? 'HEAD' : 'TAIL'][0]; if (!q || Math.abs(f) < .08) return; _v.set(q[0], q[1], q[2]).applyMatrix4(mx); if (f > 0) { const k = f * f * 5; this.gl.add(_v.x, _v.y, _v.z, .10, k, k * .95, k * .86); } else this.gl.add(_v.x, _v.y, _v.z, .07, -f * 1.6, -f * .06, -f * .03); }
  end() { for (const k in this.sets) if (this.sets[k].lod) for (const m of this.sets[k].lod) { m.visible = m.count > 0; if (m.ruit) { m.ruit.count = m.count; m.ruit.visible = m.visible; } if (!m.count) continue; m.customDepthMaterial = m.stuk ? diepte() : isFiets(k) ? fietsDiepte() : undefined; for (const a of [m.instanceMatrix, m.iA, m.iB, m.iC, m.iD]) { a.clearUpdateRanges(); a.addUpdateRange(0, m.count * a.itemSize); a.needsUpdate = true; } } this.sh.end(); this.li.end(); }
}
export { M as MATERIAL, css };

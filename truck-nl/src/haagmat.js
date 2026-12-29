// Hoe een haag eruitziet: dezelfde gescande bladeren als het struikgewas in gras.js. De vorm komt uit haag.js.
import * as T from 'three';
import { surface } from './materials.js';
import { DEK, DOOR, foliage } from './trees.js';
import { GRAS } from './grasdata.js';
import { GV } from './gras.js';
export const haagGeo = s => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(s.pos, 3)); g.setAttribute('normal', new T.BufferAttribute(s.nor, 4, true)); g.setAttribute('uv', new T.BufferAttribute(s.uv, 2)); g.setAttribute('kl', new T.BufferAttribute(s.kl, 4)); g.setIndex(new T.BufferAttribute(s.idx, 1)); return g; };

const cel = GRAS.find(q => q.naam === 'struik');
const VH = 'attribute vec4 kl; varying vec3 vNo; varying vec2 vU2; flat varying vec4 vC; varying float vS;', V = 'vNo = objectNormal; vU2 = uv; vC = kl; vS = kl.y / 255.;';
const FH = /* glsl */`uniform float uA2; uniform sampler2D uGs, uGsn; varying vec3 vNo; varying vec2 vU2; flat varying vec4 vC; varying float vS;
const vec3 HA[4] = vec3[4](vec3(1.32, 1.22, .92), vec3(1.10, 1.12, 1.05), vec3(.82, .98, .88), vec3(.62, .76, .80)); // haagbeuk, liguster, laurier, taxus
${DEK}`;
/** kern: hetzelfde blad, maar dicht en donker in de kieren */
export const haagKernMat = () => surface({ key: 'haagkern', u: { uGs: GV.uGs, uGsn: GV.uGsn }, def: { THRU: 1, BLAD: 1 }, vh: VH, v: V, fh: FH, f: /* glsl */`
  vec3 N = normalize(vNo); vec2 m = vU2 / vec2(${(cel.b * .60).toFixed(4)}, ${(cel.h * .56).toFixed(4)}), t = abs(fract(m * .5) * 2. - 1.), r = vec2(${cel.uv[2]}, ${cel.uv[3]}), q = vec2(${cel.uv[0]}, ${cel.uv[1]}) + r * (vec2(.20, .14) + t * vec2(.60, .56)), s = r * vec2(.60, .56); vec4 l = textureGrad(uGs, q, dFdx(m) * s, dFdy(m) * s); { vec2 m2 = m.yx * vec2(.83, .91) + .37, t2 = abs(fract(m2 * .5) * 2. - 1.); vec4 l2 = textureGrad(uGs, vec2(${cel.uv[0]}, ${cel.uv[1]}) + r * (vec2(.20, .14) + t2 * vec2(.60, .56)), dFdx(m2) * s, dFdy(m2) * s); l = mix(vec4(l2.rgb * .62, l2.a), l, smoothstep(.3, .6, l.a)); } /* een tweede laag blad erachter */ vec3 k = textureGrad(uGsn, q, dFdx(m) * s, dFdy(m) * s).xyz; k.xy = k.xy * 2. - 1.;
  float d = smoothstep(.25, .65, l.a), gr = texture2D(uNoise, vU2 / 3.1).g; vec3 ti = HA[int(vC.x + .5)] * (.80 + .40 * gr), c = mix(vec3(.020, .027, .011), l.rgb * ti, d * .94); vec3 nl = normalize(N + vec3(N.z, .2, -N.x) * k.x * .7 + vec3(0., 1., 0.) * k.y * .7);
  gN = normalize(N * .8 + vec3(0., .35, 0.) + nl * .5); gAO = vS * mix(.55, 1., k.z * d); gZon = mix(.30, 1., k.z); gRough = .62; gSpec = .32; gDoor = c * ${DOOR} * .35; gBl = (viewMatrix * vec4(nl, 0.)).xyz; c *= mix(1., .80, uWx.x); gRefl = 0.; diffuseColor.rgb = c;` });
export const haagBladMat = () => foliage(surface({ key: 'haagblad', u: { uGs: GV.uGs, uGsn: GV.uGsn }, def: { THRU: 1, BLAD: 1 }, vh: VH, v: V + ' transformed.xz += uWind * .010 * sin(uT * 3.1 + position.x * 2.3 + position.z * 1.9);', fh: FH, f: /* glsl */`
  vec2 du = dFdx(vU2), dv = dFdy(vU2); vec4 l = texture2D(uGs, vU2); vec3 k = texture2D(uGsn, vU2).xyz, dx = dFdx(vWP), dy = dFdy(vWP), V = normalize(cameraPosition - vWP);
  float s = du.x * dv.y - du.y * dv.x < 0. ? -1. : 1.; vec3 t = normalize((dx * dv.y - dy * du.y) * s * 1e5 + 1e-9), b = normalize((dy * du.x - dx * dv.x) * s * 1e5 + 1e-9), n = normalize(cross(dx, dy) * 1e4 + 1e-9); if (dot(n, V) < 0.) n = -n; float al = dek(l.a, du * 2048., dv * 3072., .40) * smoothstep(.04, .24, dot(n, V)); if (al < uA2) discard; k.xy = k.xy * 2. - 1.; vec3 nl = normalize(t * k.x - b * k.y + n * sqrt(max(.06, 1. - dot(k.xy, k.xy))));
  float gr = texture2D(uNoise, (vWP.xz + vWP.y) / 3.1).g; vec3 c = l.rgb * HA[int(vC.x + .5)] * (.78 + .30 * gr + .24 * vC.z / 255.); c *= mix(1., .80, uWx.x);
  gAO = k.z * vS; gZon = mix(.25, 1., k.z); gRough = .56; gSpec = .42; gDoor = c * ${DOOR} * .8; gBl = (viewMatrix * vec4(nl, 0.)).xyz; gN = normalize(normalize(vNo) * .75 + nl * .6); gRefl = al; diffuseColor.rgb = c;` }, { side: T.DoubleSide }));

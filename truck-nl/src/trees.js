// Bomen en struiken. Elke boom is gegroeid: een stam, takken die zich splitsen en takjes met gescand blad (zie tools/groen).
// Dichtbij zie je de hele boom, verderop dezelfde boom met grotere takken, ver weg een plaatje dat van acht kanten is gemaakt.
// Alles met geometry instancing: één boom in het geheugen, duizenden in beeld.
import * as T from 'three';
import { surface, U, LAYER } from './materials.js';
import { spiegelt } from './omring.js';
import { BOMEN, NV } from './bomendata.js';

export const NB = BOMEN.length, KOL = 16, RIJ = Math.ceil(NB * 8 / KOL), uCamP = { value: new T.Vector3() }, uR = { value: new T.Vector4(45, 160, 60, 0) }; // einde van de hele boom, begin van het plaatje
const SCH = LAYER.schors_linde, UG = { uGc: { value: null }, uGn: { value: null } }, UV = { uVc: { value: null }, uVn: { value: null } }; let D = null;
/** blad, plaatjes en vormen van alle bomen */
export async function laadBomen(base, renderer, tick = () => {}) {
  const haal = async f => { const a = await fetch(`${base}groen/${f}`); if (!a.ok) throw new Error(`Bestand ${f} ontbreekt (${a.status})`); return a; }, an = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  const tex = async (f, srgb) => { const t = new T.Texture(await createImageBitmap(await (await haal(f)).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })); t.flipY = false; t.anisotropy = an; t.minFilter = T.LinearMipmapLinearFilter; if (srgb) t.colorSpace = T.SRGBColorSpace; t.needsUpdate = true; tick(); return t; };
  const [gc, gn, vc, vn, b] = await Promise.all([tex('groen_c.webp', true), tex('groen_n.webp'), tex('bomen_c.webp', true), tex('bomen_n.webp'), haal('bomen.bin').then(a => a.arrayBuffer()).then(b => (tick(), b))]); UG.uGc.value = gc; UG.uGn.value = gn; UV.uVc.value = vc; UV.uVn.value = vn;
  D = { p: new Int16Array(b, 0, NV * 4), n: new Int8Array(b, NV * 8, NV * 4), u: new Uint16Array(b, NV * 12, NV * 2), q: new Uint8Array(b, NV * 16, NV * 4), a: new Int8Array(b, NV * 20, NV * 4), i: new Uint16Array(b, NV * 24) };
}
/** een boom als vorm met plaats voor veel exemplaren; l: 0 = dichtbij, 1 = verderop. Van de ene naar de andere wisselt takje voor takje, dan zie je er niets van */
function vorm(v, l) { const [v0, nv, i0, ni] = BOMEN[v].lod[l], g = new T.InstancedBufferGeometry(), a = (k, s) => new T.BufferAttribute(D[k].subarray(v0 * s, (v0 + nv) * s), s, true); const pb = new T.InterleavedBuffer(D.p.subarray(v0 * 4, (v0 + nv) * 4), 4); g.setAttribute('position', new T.InterleavedBufferAttribute(pb, 3, 0, true)); g.setAttribute('zij', new T.InterleavedBufferAttribute(pb, 1, 3, true)); g.setAttribute('normal', a('n', 4)); g.setAttribute('uv', a('u', 2)); g.setAttribute('q', a('q', 4)); g.setAttribute('ax', a('a', 4)); g.setIndex(new T.BufferAttribute(D.i.subarray(i0, i0 + ni), 1)); return g; }

const SWAY = /* glsl */`vec3 sway(vec3 p, vec3 o, float h, float los, float ph) {
  float g = .6 + .4 * sin(uT * .7 + (o.x + o.z) * .013), t = uT * 1.5 + o.x * .11 + o.z * .07; p.xz += uWind * p.y * p.y * h * .00144 * g * (1. + .55 * sin(t)); // de stam buigt mee
  float a = los * (.35 + .65 * length(uWind)) * g / h, s = t * 1.25 + p.x * 5. + p.z * 4. + ph * 2.2; p += vec3(sin(s), .55 * sin(s * 1.31 + p.y * 9.), cos(s * .87 + p.x * 3.)) * .055 * a; // takken deinen
  return p + vec3(sin(t * 5.3 + ph * 37. + p.y * 40.), cos(t * 4.7 + ph * 23.), sin(t * 6.1 + ph * 51.)) * .007 * a; }\n`; // takjes trillen
const DRAAI = 'float cr = cos(iR * 6.2832), sr = sin(iR * 6.2832);';
// Elk takje is een plat vel. Het draait een stuk om zijn eigen as naar je toe (nooit meer dan 40 graden), dan zie je er geen precies van opzij.
const NAAR = /* glsl */`vec3 naar(vec3 A, vec4 s, float zij, vec3 v) { if (zij == 0. && s.w == 0.) return A; vec3 d = vec3(s.xy, 1. - abs(s.x) - abs(s.y)); float w = max(-d.z, 0.); d.xy += vec2(d.x >= 0. ? -w : w, d.y >= 0. ? -w : w); d = normalize(d);
  vec3 e1 = normalize(cross(abs(d.y) < .95 ? vec3(0., 1., 0.) : vec3(1., 0., 0.), d)), e2 = cross(d, e1); v = normalize(v); float a = dot(v, e1), b = dot(v, e2), f = s.z * 3.14159265, h = mod(atan(b, a) - f + 1.5707963, 3.14159265) - 1.5707963, k = abs(h) / 1.5707963; w = smoothstep(.12, .42, length(vec2(a, b))); f += h * (1. - k * k * k) * w;
  float c = cos(f), q = sin(f); return A + (c * e2 - q * e1) * zij + (c * e1 + q * e2) * s.w * .15625; }\n`;
const TV = 'attribute vec4 q; attribute vec4 ax; attribute float zij; attribute vec4 iP; attribute float iR; varying vec3 vT, vNw; varying vec2 vU2; varying float vD, vRn; uniform vec3 uCamP; uniform vec4 uFa;\n' + SWAY + NAAR;
const TVB = weg => `{ ${DRAAI} vec3 kijk = (uCamP - iP.xyz) / iP.w; kijk = vec3(cr * kijk.x - sr * kijk.z, kijk.y, sr * kijk.x + cr * kijk.z) / 1.6 - position; vec3 p = sway(naar(position, ax, zij, kijk) * 1.6, iP.xyz, iP.w, q.z, q.w); p.xz = vec2(cr * p.x + sr * p.z, -sr * p.x + cr * p.z) * (.86 + .3 * fract(iR * 7.31)); transformed = iP.xyz + p * iP.w; vD = length(iP.xyz - uCamP); ${weg ? 'float fk = fract(q.w * 11.7 + iR * 5.3); if (vD > uFa.w || vD < uFa.x || (q.x > .99 && (fk >= smoothstep(uFa.x, uFa.y, vD) || fk < smoothstep(uFa.z, uFa.w, vD)))) transformed = vec3(0., -9e3, 0.);' : ''} } vT = q.xyw; vU2 = uv; vRn = iR;`;
const IGN = 'float ig(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }\n';
/** elke boom net een andere kleur groen, elk takje een beetje lichter of donkerder */
const TINT = 'vec3 tint(float r, float k) { return mix(vec3(.70, .78, .74), vec3(1.06, .98, .88), fract(r * 13.7)) * (.90 + .20 * k); }\n';
/** licht dat door het blad heen komt is geler dan het blad zelf */
export const DOOR = 'vec3(.92, 1.02, .34)';
/** de scans zijn wat te koel: blad in de zon is op foto's olijfgroen (gemeten aan een bosrand in de zomer) */
export const GROEN = 'vec3(1.27, 1.03, .78)';
/** berkenbast: warm wit met fijne liggende streepjes, onderaan de stam ruw en donker, hier en daar een zwarte plek */
const BERK = `vec3 berk(vec2 u) { float n = texture2D(uNoise, u * vec2(.5, .13) + .71, -1.).r, voet = smoothstep(2.2, .2, u.y + n); vec3 c = mix(vec3(.50, .47, .42), vec3(.36, .34, .29), smoothstep(.35, .75, n)); float st = smoothstep(.60, .70, texture2D(uNoise, u * vec2(.25, 1.7) + .37, -2.).g), vl = smoothstep(.66, .74, texture2D(uNoise, u * vec2(.5, .30), -2.5).b); return mix(c, vec3(.060, .055, .048), max(max(vl * .9, st * .45), voet * smoothstep(.30, .55, texture2D(uNoise, u * vec2(1., .22) + .13, -2.).r))); }\n`;
/** dekking van een plaatje met blad: verder weg niet dunner laten worden door het verkleinen */
export const DEK = /* glsl */`float dek(float a, vec2 du, vec2 dv, float dr) { a *= 1. + .13 * max(0., .5 * log2(max(dot(du, du), dot(dv, dv)))); return clamp((a - dr) / max(fwidth(a), 1e-3) + .5, 0., 1.); }\n`;
function boomMat(uFa, los) {
  return foliage(surface({ key: 'boom' + (los ? 'L' : ''), def: { THRU: 1, BLAD: 1, GEENKR: 1 }, vh: TV, vn: `{ ${DRAAI} objectNormal = vec3(cr * normal.x + sr * normal.z, normal.y, -sr * normal.x + cr * normal.z); vNw = ${los ? 'mat3(modelMatrix) * ' : ''}objectNormal; }`, v: TVB(!los), u: { uCamP: los ? LOS.uCamP : uCamP, uFa, ...UG },
    fh: `uniform float uA2; uniform sampler2D uGc, uGn; uniform highp sampler2DArray uC, uN; uniform vec4 uFa; varying vec3 vT, vNw; varying vec2 vU2; varying float vD, vRn; ${IGN}${TINT}${DEK}${BERK}`, f: /* glsl */`
    vec3 c, nb = normalize(vNw), dx = dFdx(vWP), dy = dFdy(vWP), V = normalize(cameraPosition - vWP); vec2 du = dFdx(vU2), dv = dFdy(vU2); float al = 1.;
    // raakvlak uit de helling van het plaatje: t naar rechts, b naar beneden, n naar de kijker
    float s = du.x * dv.y - du.y * dv.x < 0. ? -1. : 1.; vec3 t = normalize((dx * dv.y - dy * du.y) * s * 1e5 + 1e-9), b = normalize((dy * du.x - dx * dv.x) * s * 1e5 + 1e-9), n = normalize(cross(dx, dy) * 1e4 + 1e-9); if (dot(n, V) < 0.) n = -n;
    if (vT.x > .5) {
      float vb = smoothstep(.8, 3.2, length(vViewPosition)); if (uA2 > .3 && ig(gl_FragCoord.xy) >= vb) discard; // takken vlak voor de camera houden de truck niet uit beeld
      const vec2 W = vec2(2048., 6144.); vec4 l = texture2D(uGc, vU2); vec2 d1 = du * W, d2 = dv * W; al = dek(l.a, d1, d2, .45) * smoothstep(.10, .34, abs(dot(n, V))) * (uA2 > .3 ? 1. : vb); if (al < uA2) discard; // een takje precies van opzij is een streep: weg
      vec3 k = texture2D(uGn, vU2).xyz; k.xy = (k.xy * 2. - 1.) * 1.6; if (dot(cross(b, t), V) < 0.) k.xy = -k.xy; vec3 nl = normalize(t * k.x - b * k.y + n * sqrt(max(.06, 1. - dot(k.xy, k.xy))));
      float bn = texture2D(uNoise, vU2 * vec2(16., 48.) + vT.z * 3.7).g; c = l.rgb * ${GROEN} * tint(vRn, vT.z) * (.74 + .52 * bn); gZon = mix(.42, 1., k.z); gDoor = c * ${DOOR}; gBl = (viewMatrix * vec4(normalize(nl + nb * .35), 0.)).xyz; gN = normalize(nb * .42 + nl); gRough = mix(.50, .80, clamp(.17 * log2(max(dot(d1, d1), dot(d2, d2)) + 1e-6), 0., 1.)); gSpec = .6; gAO = (.10 + .90 * vT.y) * mix(1., k.z, .7); c *= mix(1., .80, uWx.x); }
    else {
      float lg = floor(vT.x * 255. + .5); vec2 u = vU2 * 32.; vec4 h = vec4(1.); vec3 k = vec3(.5, .5, .85); if (lg > 6.5) h.rgb = berk(u * .5); else { h = texture(uC, vec3(u, ${SCH}. + lg)); k = texture(uN, vec3(u, ${SCH}. + lg)).xyz; } c = h.rgb; if (lg > 3.5 && lg < 4.5) c *= mix(vec3(.60, .60, .66), vec3(1.22, .90, .66), smoothstep(5., 13., u.y + 5. * texture2D(uNoise, u * .11).r)) * mix(.55, 1.12, smoothstep(.35, .85, h.a)); /* den: onderaan grijze platen, hogerop oranje */ k.xy = k.xy * 2. - 1.; gN = normalize(nb + (t * k.x - b * k.y) * 1.1); gRough = k.z; gAO = vT.y * h.a;
      float mos = smoothstep(.52, .80, texture2D(uNoise, u * .09 + vRn).g) * smoothstep(-.2, .8, nb.z * -.8 + nb.x * -.4 + .3); c = mix(c, c * vec3(.72, .92, .48), mos * .7); c *= mix(1., .55, uWx.x); } // groene aanslag aan de natte kant
    gRefl = al; diffuseColor.rgb = c;` }, { side: T.DoubleSide }));
}
const BLAD = [], LOS = { uCamP: { value: new T.Vector3() }, uFa: { value: new T.Vector4(-2, -1, 1e6, 2e6) } };
let los_ = null;
/** één boom die je kunt verplaatsen en kantelen, met de voet in het nulpunt; v = nummer in BOMEN */
export function losseBoom(trees, v, h, r) { const g = vorm(v, 0); g.setAttribute('iP', new T.InstancedBufferAttribute(new Float32Array([0, 0, 0, h]), 4)); g.setAttribute('iR', new T.InstancedBufferAttribute(new Float32Array([r % 1]), 1)); g.instanceCount = 1; const M = los_ ||= [boomMat(LOS.uFa, true), boomDiep({ ...LOS, ...UG }, 'boomDL')], m = new T.Mesh(g, M[0]); m.customDepthMaterial = M[1]; m.matrixAutoUpdate = false; m.frustumCulled = false; m.castShadow = m.receiveShadow = true; return m; }
/** blad en gras: zachte randen als het beeld meervoudig bemonsterd wordt, en nooit spiegelend (alfa in het beeld blijft 0) */
export const foliage = m => { m.alphaToCoverage = U.uA2.value < .3; m.blending = T.CustomBlending; m.blendSrc = T.OneFactor; m.blendDst = T.ZeroFactor; m.blendSrcAlpha = T.ZeroFactor; m.blendDstAlpha = T.ZeroFactor; BLAD.push(m); return m; };
/** bij het wisselen van beeldkwaliteit */
export const bladAA = aan => { U.uA2.value = aan ? .06 : .5; for (const m of BLAD) m.alphaToCoverage = aan; };
const depthMat = (vh, vb, fh, fb, u, key) => { const m = new T.MeshDepthMaterial({ side: T.DoubleSide }); m.onBeforeCompile = s => { for (const k in U) s.uniforms[k] = U[k]; Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT; uniform vec2 uWind;\n' + vh).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + vb); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + fh).replace('#include <map_fragment>', fb); }; m.customProgramCacheKey = () => key; return m; };
const boomDiep = (u, key) => depthMat(TV, TVB(false), 'uniform sampler2D uGc; varying vec3 vT; varying vec2 vU2;', 'if (vT.x > .5 && texture2D(uGc, vU2).a < .4) discard;', u, key);

// ---------- verre plaatjes ----------
const BV = `attribute vec3 bP; attribute vec3 bQ; varying vec4 vI; varying vec3 vR2, vF2; flat varying vec2 vK; uniform vec3 uCamP; uniform vec4 uR; uniform float uHW[${NB}];`;
// zl = de kant van de boom waar je tegenaan kijkt, gemeten vanuit de boom zelf (die staat gedraaid)
const BB = /* glsl */`{ int k = int(bQ.x + .5); float h = bQ.y, rn = fract(bQ.z), far = step(5., bQ.z), w = uHW[k] * h * (.86 + .3 * fract(rn * 7.31)) * mix(1., 1.5, far), d = length(bP + modelMatrix[3].xyz - uCamP) + far * 1e5; vec3 r; if (projectionMatrix[3][3] > .5) r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]); else { vec3 t = cameraPosition - bP - modelMatrix[3].xyz; r = vec3(t.z, 0., -t.x); } r.y = 0.; r = normalize(r); vec2 z = vec2(-r.z, r.x); float cr = cos(rn * 6.2832), sr = sin(rn * 6.2832); vec2 zl = vec2(cr * z.x - sr * z.y, sr * z.x + cr * z.y);
  vK = vec2(float(k * 8), atan(zl.y, zl.x) * 1.2732395 + 8.); transformed = d < uR.y - 21. ? vec3(0., -9e3, 0.) : bP + r * position.x * w * 2. + vec3(0., position.y * h, 0.); vI = vec4(position.x + .5, 1. - position.y, d, rn); vR2 = r; vF2 = vec3(z.x, 0., z.y); }`;
const PLAAT = `vec4 plaat(sampler2D s, float v) { float i = vK.x + mod(v, 8.); vec2 m = vec2(${KOL}., ${RIJ}.); return textureGrad(s, (vec2(mod(i, ${KOL}.), floor(i / ${KOL}.)) + clamp(vI.xy, .003, .997)) / m, dFdx(vI.xy) / m, dFdy(vI.xy) / m); }\n`;
function farTreeMat() {
  const u = { uCamP, uR, uHW: { value: BOMEN.map(b => b.hw) }, ...UV }, m = surface({ key: 'far', def: { THRU: 1, BLAD: 1, GEENKR: 1 }, u, vh: BV + ' uniform vec3 uSunW;', v: BB,
    // de schaduw van zijn eigen plaatje niet meetellen: iets naar de zon toe schuiven bij het opzoeken
    sv: '#ifdef USE_SHADOWMAP\nif (bQ.y > 0.) worldPosition.xyz += normalize(vec3(uSunW.x, 0., uSunW.z) + 1e-5) * uHW[int(bQ.x + .5)] * bQ.y * 1.25;\n#endif',
    fh: `uniform float uA2; uniform sampler2D uVc, uVn; uniform vec4 uR; varying vec4 vI; varying vec3 vR2, vF2; flat varying vec2 vK; ${IGN}${TINT}${DEK}${PLAAT}`, f: /* glsl */`
    float g = ig(gl_FragCoord.xy), vb = smoothstep(uR.y - 20., uR.y - 9., vI.z); if (uA2 > .3 && g >= vb) discard; float v = floor(vK.y + fract(g * 7.13)); vec4 l = plaat(uVc, v); vec2 M = vec2(160., 256.); float al = dek(l.a, dFdx(vI.xy) * M, dFdy(vI.xy) * M, .42) * (uA2 > .3 ? 1. : vb); if (al < uA2) discard;
    vec3 k = plaat(uVn, v).xyz, r = normalize(vR2), f = normalize(vF2); k.xy = k.xy * 2. - 1.; vec3 wn = normalize(r * k.x + vec3(0., 1., 0.) * k.y + f * sqrt(max(.05, 1. - dot(k.xy, k.xy)))); gN = wn; vec3 c = l.rgb * ${GROEN} * tint(vI.w, .5); gDoor = c * ${DOOR}; gBl = (viewMatrix * vec4(wn, 0.)).xyz; gRough = .85; gSpec = .4; gAO = k.z;
    gZon = mix(.30, 1., smoothstep(-.35, .75, dot(wn, uSunW))) * mix(.45, 1., k.z); c *= mix(1., .80, uWx.x); gRefl = al; diffuseColor.rgb = c;` }, { side: T.DoubleSide });
  return [foliage(m), depthMat(BV, BB, `uniform sampler2D uVc; varying vec4 vI; flat varying vec2 vK; ${PLAAT}`, 'if (plaat(uVc, floor(vK.y + .5)).a < .4) discard;', u, 'farD')];
}
export function farTreeGeo(tr) { const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-.5, 0, 0, .5, 0, 0, .5, 1, 0, -.5, 1, 0], 3)); g.setAttribute('normal', new T.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const b = new T.InstancedInterleavedBuffer(tr, 6); g.setAttribute('bP', new T.InterleavedBufferAttribute(b, 3, 0)); g.setAttribute('bQ', new T.InterleavedBufferAttribute(b, 3, 3)); g.instanceCount = tr.length / 6; return g; }

// ---------- in beeld brengen ----------
const RAND = 18; // zoveel eerder klaarzetten: de lijst wordt pas ververst als de camera 9 meter verder is
export class Trees {
  constructor(renderer, scene, q) {
    this.scene = scene; [this.farM, this.farD] = farTreeMat(); this.sets = []; this.uNa = { value: new T.Vector4() }; this.uMi = { value: new T.Vector4() }; const M = [boomMat(this.uNa), boomMat(this.uMi)], diep = boomDiep({ uCamP, uFa: this.uMi, ...UG }, 'boomD'), dyn = (n, s) => new T.InstancedBufferAttribute(new Float32Array(n * s), s).setUsage(T.DynamicDrawUsage);
    for (let l = 0; l < 2; l++) for (let v = 0; v < NB; v++) {
      const n = l ? 1500 : 260, g = vorm(v, l), P = dyn(n, 4), R = dyn(n, 1), m = new T.Mesh(g, M[l]), e = { l, v, n, P, R, g, m, n0: 0, n1: 0 }; g.setAttribute('iP', P); g.setAttribute('iR', R); g.instanceCount = 0; m.frustumCulled = false; m.receiveShadow = true; m.castShadow = l > 0; m.visible = false;
      // schaduw komt altijd van de eenvoudige boom, ook onder de hele bomen dichtbij: die staan achteraan in de lijst en doen alleen mee voor de schaduw
      if (l) { m.customDepthMaterial = diep; m.onBeforeShadow = () => { g.instanceCount = e.n1; }; m.onAfterShadow = () => { g.instanceCount = e.n0; }; } scene.add(spiegelt(m)); this.sets.push(e);
    }
    this.last = new T.Vector3(1e9, 0, 0); this.setQuality(q);
  }
  setQuality(q) { bladAA(!!q.msaa); const a = q.boom * .32, b = q.boom; uR.value.set(a, b, 0, 0); this.uNa.value.set(-2, -1, a, a + 8); this.uMi.value.set(a - 8, a, b - 9, b); this.last.x = 1e9; }
  /** chunks: iterable van {ox, oz (scène), o: {trees, treeCells}} */
  update(cam, chunks, dirty) {
    uCamP.value.copy(cam); if (!dirty && Math.hypot(cam.x - this.last.x, cam.z - this.last.z) < 9) return; this.last.copy(cam); const R = uR.value.y + 10, Rn = uR.value.x + RAND, Rm = uR.value.x - RAND, S = this.sets, sch = [];
    for (const e of S) e.n0 = e.n1 = 0; const zet = (e, x, y, z, h, r) => { const n = e.n1; if (n >= e.n) return; const P = e.P.array; P[n * 4] = x; P[n * 4 + 1] = y; P[n * 4 + 2] = z; P[n * 4 + 3] = h; e.R.array[n] = r; e.n1++; };
    for (const c of chunks) { const lx = cam.x - c.ox, lz = cam.z - c.oz; if (lx < -R || lx > 1000 + R || lz > R || lz < -1000 - R) continue; const o = c.o, T6 = o.trees, C = o.treeCells;
      for (let j = Math.max(0, Math.floor((-lz - R) / 125)); j <= Math.min(7, Math.floor((-lz + R) / 125)); j++) for (let i = Math.max(0, Math.floor((lx - R) / 125)); i <= Math.min(7, Math.floor((lx + R) / 125)); i++) { const q = j * 8 + i;
        if (T6) for (let a = C[q]; a < C[q + 1]; a++) { const b = a * 6, x = T6[b], z = T6[b + 2], h = T6[b + 4], d = Math.hypot(x - lx, z - lz); if (d > R || h <= 0) continue; const v = T6[b + 3], t = [x + c.ox, T6[b + 1], z + c.oz, h, T6[b + 5] % 1]; if (d < Rn) zet(S[v], ...t); if (d > Rm) zet(S[NB + v], ...t); else sch.push([S[NB + v], t]); } } }
    for (const e of S) e.n0 = e.n1; for (const [e, t] of sch) zet(e, ...t);
    for (const e of S) { e.g.instanceCount = e.n0; e.m.visible = e.n1 > 0; if (e.n1) { e.P.clearUpdateRanges(); e.P.addUpdateRange(0, e.n1 * 4); e.P.needsUpdate = true; e.R.clearUpdateRanges(); e.R.addUpdateRange(0, e.n1); e.R.needsUpdate = true; } }
  }
}

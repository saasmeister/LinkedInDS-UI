// Uiterlijk van alles waar je op rijdt of naast rijdt: asfalt, klinkers, tegels, bermen, akkers, water en strepen.
// De basis zijn foto-scans van echte oppervlakken (public/assets/grond). Elke soort wordt twee keer op een andere maat en
// draaiing gelezen en door elkaar gemengd, zodat je geen herhaling ziet.
import * as T from 'three';
import { surface, own, U } from './materials.js';
import { K } from './vlak.js';

/** volgorde van de lagen, gelijk aan tools/foto/grond.py */
export const SCAN = ['zoab', 'asfalt', 'beton', 'klinker', 'steen', 'tegel', 'gras', 'kaal', 'weide', 'aarde', 'grind', 'blad', 'naald', 'zand', 'grasbeton', 'akker'];
const S = Object.fromEntries(SCAN.map((n, i) => [n, i + '.']));
U.uG = { value: null }; U.uGn = { value: null };

/** foto-scans inladen; maat = pixels per tegel */
export async function laadGrond(base, renderer, maat, tick = () => {}) {
  const N = maat, n = SCAN.length, an = Math.min(16, renderer.capabilities.getMaxAnisotropy()), cv = new OffscreenCanvas(N, N), cx = cv.getContext('2d', { willReadFrequently: true });
  const arr = async (s, srgb) => { const d = new Uint8Array(N * N * 4 * n); await Promise.all(SCAN.map(async (k, i) => { const b = await createImageBitmap(await (await fetch(`${base}grond/${k}_${s}.webp`)).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); cx.globalCompositeOperation = 'copy'; cx.drawImage(b, 0, 0, N, N); b.close(); d.set(cx.getImageData(0, 0, N, N).data, i * N * N * 4); tick(); })); const t = new T.DataArrayTexture(d, N, N, n); t.format = T.RGBAFormat; t.wrapS = t.wrapT = T.RepeatWrapping; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.generateMipmaps = true; t.anisotropy = an; if (srgb) t.colorSpace = T.SRGBColorSpace; t.needsUpdate = true; t.onUpdate = () => { t.image.data = null; t.onUpdate = null; }; return t; };
  const [c, m] = await Promise.all([arr('c', true), arr('n', false)]); U.uG.value?.dispose(); U.uGn.value?.dispose(); U.uG.value = c; U.uGn.value = m;
}

export const BASIS = /* glsl */`
uniform highp sampler2DArray uG, uGn; uniform float uGrR;
struct Mat { vec3 c; vec2 n; float r, h; };
Mat haal(float l, vec2 u) { vec4 a = texture(uG, vec3(u, l)), b = texture(uGn, vec3(u, l)); return Mat(a.rgb, b.xy * 2. - 1., b.z, a.a); }
/** mengen waarbij de hoge delen van de ene soort door de andere heen steken */
Mat meng(Mat a, Mat b, float t) { float k = smoothstep(.36, .64, t + (b.h - a.h) * .5 * (1. - abs(t * 2. - 1.))); return Mat(mix(a.c, b.c, k), mix(a.n, b.n, k), mix(a.r, b.r, k), mix(a.h, b.h, k)); }
/** natuurlijke grond zonder zichtbare herhaling: twee lezingen, gedraaid en op een andere maat */
Mat los(float l, vec2 p, float t) { vec4 q = texture2D(uNoise, p / 11.); Mat a = haal(l, p / t), b = haal(l, vec2(p.x * .7986 - p.y * .6018, p.x * .6018 + p.y * .7986) / (t * 1.37) + .37); b.n = vec2(b.n.x * .7986 - b.n.y * .6018, b.n.x * .6018 + b.n.y * .7986); return meng(a, b, q.g); }
/** basis van elk asfalt; ondergrond en rijstrooklaag gebruiken dezelfde functie, dus je ziet geen rand */
Mat asfalt(vec2 p, float z) {
  vec4 N0 = texture2D(uNoise, p / 50.), N1 = texture2D(uNoise, p / 12.5); Mat m = haal(z > .5 ? ${S.zoab} : ${S.asfalt}, p / 2.5), k = haal(z > .5 ? ${S.zoab} : ${S.asfalt}, p.yx / 3.125 + .41); m = meng(m, k, smoothstep(.3, .7, N1.a));
  // de scans zijn van droog, uitgebleekt asfalt en overbelicht: terug naar 5 tot 8 % weerkaatsing met rustigere steentjes; elke streek heeft een andere leeftijd
  float g = dot(m.c, vec3(.30, .59, .11)), gm = z > .5 ? .181 : .198, oud = texture2D(uNoise, p / 780. + .17).g; m.c = mix(vec3(g), m.c, .22) / max(g, 1e-3) * mix(gm, g, z > .5 ? .50 : .42) * (z > .5 ? vec3(.352, .352, .358) : vec3(.352, .347, .345)) * mix(.80, 1.28, smoothstep(.25, .75, oud));
  m.c *= .82 + .36 * N0.r; m.c *= 1. - .12 * smoothstep(.55, .80, N1.r) - .12 * smoothstep(.55, .85, N0.g); m.r = clamp(m.r * .8 + .24, .4, 1.);
  if (z < .5) { float fw = max(length(fwidth(p)), 1e-3);
    // oude reparaties: rechte vakken, per buurt in dezelfde richting als de straten
    vec2 bl = floor(p / 210.); float hb = h21(bl + 3.), an = hb * 3.14159; vec2 q = vec2(p.x * cos(an) + p.y * sin(an), p.y * cos(an) - p.x * sin(an)) / vec2(17., 11.), id = floor(q); float h = h21(id + 11.);
    if (h < .20) { float h2 = h21(id + 47.), h3 = h21(id + 83.); vec2 e = vec2(.9 + 5.2 * h2 * h2, .6 + 1.5 * h3), o = (q - id - .5) * vec2(17., 11.) - (vec2(h3, h2) - .5) * vec2(5., 5.), d = e - abs(o); float in_ = smoothstep(-fw, fw, d.x) * smoothstep(-fw, fw, d.y), ra = in_ * (1. - smoothstep(.025, .05 + fw, min(d.x, d.y))) * min(1., .08 / fw); m.c *= 1. - in_ * mix(.42, -.16, step(.72, h2) * h3); m.c *= 1. - .45 * ra; m.r = mix(m.r, .5, ra); }
  } return m;
}
/** berm en gazon: gras op drie schalen, met kale en dorre plekken */
Mat gazon(vec2 p, float af, float droog, float ruig) {
  float n0 = texture2D(uNoise, p / 250.).r, n1 = texture2D(uNoise, p / 40.).g, n2 = texture2D(uNoise, p / 9.).b; Mat g = los(${S.gras}, p, 2.), w = los(${S.weide}, p.yx + 3., 2.5), k = los(${S.kaal}, p, 2.5);
  g.c *= vec3(.58, .64, 1.04); w.c *= vec3(1.10, .94, 1.42); k.c *= vec3(.60, .62, .96); // de scans zijn feller dan gras buiten: terug naar gemeten kleuren
  g = meng(g, w, clamp(.18 + ruig * .5 + (n1 - .5) * 1.5, 0., 1.)); g = meng(g, k, clamp(droog + (n2 - .5) * .8 + (n0 - .5) * .7, 0., 1.)); g.c *= mix(vec3(.88, .95, .90), vec3(1.12, 1.05, 1.), n0) * (.84 + .32 * n1); return g;
}
/** richting van rechts (x) en langs (y) in de wereld, uit de verandering per pixel */
vec4 assen(vec2 u) { vec2 px = dFdx(vWP.xz), py = dFdy(vWP.xz), ax = vec2(dFdx(u.x) * py.y - dFdy(u.x) * px.y, dFdy(u.x) * px.x - dFdx(u.x) * py.x) * sign(px.x * py.y - px.y * py.x); ax = dot(ax, ax) > 1e-14 ? normalize(ax) : vec2(1., 0.); return vec4(ax, ax.y, -ax.x); }
vec3 bult(vec3 N, vec2 n, vec4 as, float s) { vec2 b = as.xy * n.x - as.zw * n.y; return normalize(N + vec3(b.x, 0., b.y) * s); }
`;
const VN = 'varying vec3 vNo;', NV = 'vNo = objectNormal;';

// ---------- verharding en berm van de officiële kaart ----------
const R = (...n) => n.map(k => `k == ${K[k]}`).join(' || ');
export const grondMat = () => surface({ key: 'grond', def: { GRASLICHT: 1 }, vh: `attribute float k; attribute vec2 uv2; varying vec2 vU; varying vec3 vL; flat varying int vK; ${VN}`, v: `vU = uv2; vL = position; vK = int(k + .5); ${NV}`, fh: BASIS + `varying vec2 vU; varying vec3 vL; flat varying int vK; ${VN}`, f: /* glsl */`
  int k = vK; vec2 p = vec2(vL.x, -vL.z); float af = length(vWP - cameraPosition), n0 = texture2D(uNoise, p / 50.).r, n1 = texture2D(uNoise, p / 12.5).g, n2 = texture2D(uNoise, p / 3.1).b, por = .7, bs = 1.; Mat m; vec4 as = vec4(1., 0., 0., -1.); bool groen = false; vec3 N = normalize(vNo);
  // steile hellingen: van opzij bekleden, anders rekt het patroon uit
  vec3 NG = normalize(cross(dFdx(vWP), dFdy(vWP))); if (NG.y < 0.) NG = -NG; bool steil = NG.y < .80, opz = abs(NG.x) > abs(NG.z); vec2 zij = vec2(opz ? vL.z : vL.x, vL.y * 1.08); if (steil) p = zij;
  if (${R('zoab', 'asfalt', 'busbaan', 'drempel', 'vliegveld', 'inritasfalt', 'parkeerasfalt', 'stoepasfalt', 'plein')}) { m = asfalt(p, k == ${K.zoab} ? 1. : 0.); if (${R('inritasfalt', 'parkeerasfalt', 'stoepasfalt', 'plein')}) m.c *= .88 + .25 * n1; por = k == ${K.zoab} ? .55 : .8; bs = .8; }
  else if (k == ${K.fietsrood}) { m = asfalt(p, 0.); m.c = m.c * vec3(1.55, .62, .50); por = .8; bs = .7; }
  else if (${R('steen', 'klinker', 'beton', 'drempelsteen', 'fietstegel', 'fietsbeton', 'tegel', 'stoepsteen', 'parkeer', 'parkeerklinker', 'inrit', 'eilandsteen', 'grasbeton', 'parkeergras', 'overweg')}) {
    as = assen(vU); vec2 u = vU; float vuil = smoothstep(.55, .8, n1) * .5; por = .6;
    if (${R('klinker', 'parkeerklinker', 'drempelsteen', 'inrit')}) { m = haal(${S.klinker}, u / 1.6); m.c *= (k == ${K.klinker} ? vec3(.98, 1., 1.04) : vec3(.86, .92, 1.)) * (.80 + .40 * n0); }
    else if (${R('steen', 'parkeer', 'eilandsteen')}) { m = haal(${S.steen}, u / 2.); m.c *= vec3(.92, .90, .88) * (.80 + .36 * n0); }
    else if (${R('tegel', 'stoepsteen')}) { m = haal(${S.tegel}, u / 1.5); m.c *= vec3(1.06, 1.02, .97) * (.78 + .40 * n0) * (1. - .16 * smoothstep(.5, .8, n1)); { vec2 gq = floor(p * 2.6); float gh = h21(gq + 5.); m.c *= 1. - .38 * step(gh, .11) * smoothstep(.034, .022, length((fract(p * 2.6) - .3 - .4 * vec2(fract(gh * 71.), fract(gh * 137.))) / 2.6)) * smoothstep(26., 8., af); } }
    else if (k == ${K.fietstegel}) { m = haal(${S.tegel}, u / 1.5); m.c *= vec3(1.75, .84, .66) * (.82 + .32 * n0); }
    else if (${R('grasbeton', 'parkeergras')}) m = haal(${S.grasbeton}, u / 2.4);
    else { m = haal(${S.beton}, u / 4.); float vg = abs(fract(u.y / 5.) - .5) * 5.; m.c *= (.62 + .25 * n0) * (1. - .4 * smoothstep(2.47, 2.49, vg) * smoothstep(60., 20., af)); }
    // mos en vuil in de voegen en langs de randen
    m.c = mix(m.c, m.c * vec3(.62, .66, .52), vuil * (1. - smoothstep(.55, .95, m.h)) + vuil * .25); }
  else if (${R('eilandbeton', 'kunstwerk', 'trap', 'terrein', 'spoor')}) { m = haal(k == ${K.spoor} ? ${S.grind} : ${S.beton}, p / (k == ${K.spoor} ? 2. : 4.)); m.c *= k == ${K.spoor} ? vec3(.80, .72, .66) : vec3(.415, .400, .375) * (.72 + .5 * n0) * (1. - .30 * smoothstep(.45, .80, n1)) * (1. - .18 * smoothstep(.5, .8, n2)); }
  else if (${R('grind', 'pad', 'inritpad', 'zandweg', 'zand')}) { Mat g = los(${S.grind}, p, 2.), z = los(${S.zand}, p, 2.5), a = los(${S.aarde}, p, 2.5); if (k == ${K.grind}) m = g; else if (k == ${K.zand}) m = z; else m = meng(meng(a, g, .35 + (n1 - .5) * .8), z, .25 + (n0 - .5) * .8); m.c *= .86; por = 1.; bs = 1.2; if (k == ${K.zandweg} || k == ${K.pad}) { Mat gr = gazon(p, af, .4, .3); m = meng(m, gr, smoothstep(.60, .80, n2) * .8); } }
  else if (${R('bos', 'naaldbos')}) { m = los(k == ${K.bos} ? ${S.blad} : ${S.naald}, p, 2.5); Mat a = los(${S.aarde}, p, 2.5); m = meng(m, a, .25 + (n1 - .5)); m.c *= .72; groen = true; bs = 1.3; }
  else if (k == ${K.perk}) { m = los(${S.aarde}, p, 2.5); m = meng(m, los(${S.blad}, p, 2.5), .45 + (n1 - .5)); m = meng(m, gazon(p, af, .2, .8), .4 + (n0 - .5) * 1.4); m.c *= .85; groen = true; bs = 1.2; }
  else if (${R('oever')}) { m = gazon(p, af, .05, 1.); m = meng(m, los(${S.aarde}, p, 2.5), smoothstep(.55, .75, n1)); m.c *= .8; groen = true; }
  else if (${R('ruig')}) { m = gazon(p, af, .45, 1.); m.c *= vec3(.98, .92, .80); groen = true; bs = 1.2; }
  else if (k == ${K.tuin}) { // tuinen: vakken die met de straat meelopen, met gazon, terras, border of oprit
    as = assen(vU); float rj = floor(vU.x / 8.); vec2 q = vec2(vU.x / 8., vU.y / 6.5 + h21(vec2(rj, 3.)) * .7), id = floor(q), f_ = abs(fract(q) - .5) * vec2(8., 6.5); float h = h21(id + 17.), rnd_ = max(f_.x - 3.86, f_.y - 3.11);
    if (h < .50) { m = gazon(p, af, .03, .15); groen = true; } else if (h < .66) { m = haal(${S.tegel}, vU / 1.5); m.c *= vec3(1.15, 1.10, 1.02) * (.82 + .32 * n0); as = assen(vU); } else if (h < .80) { m = haal(${S.klinker}, vU / 1.6); m.c *= vec3(.92, .90, .90) * (.80 + .40 * n0); } else { m = meng(los(${S.aarde}, p, 2.5), gazon(p, af, .1, .9), .45 + (n1 - .5) * 1.5); m.c *= .80; groen = true; }
    if (h >= .50) { Mat g_ = gazon(p, af, .1, .5); m = meng(m, g_, smoothstep(-.25, .12, rnd_ + (n2 - .5) * .3)); } por = .7; }
  else if (${R('erf')}) { as = assen(vU); m = haal(${S.klinker}, vU / 1.6); m.c *= .80 + .40 * n0; }
  else { m = gazon(p, af, k == ${K.gras} ? .02 : .14, k == ${K.gras} ? .1 : .4); groen = true; }
  if (steil && !groen) { float vg = min(abs(fract(zij.x / 2.5) - .5) * 2.5, abs(fract(zij.y / 1.25) - .5) * 1.25); m = haal(${S.beton}, zij / 3.); m.c *= vec3(.64, .63, .60) * (.74 + .42 * n0) * (1. - .45 * smoothstep(.030, .012, vg) * smoothstep(60., 18., af)); m.c = mix(m.c, m.c * vec3(.62, .68, .50), smoothstep(.45, .8, n1) * .6); por = .8; }
  gWeg = groen ? .45 : 1.; vec3 c = m.c; gAO = mix(1., .55 + .45 * m.h, groen ? .8 : .6); gRough = clamp(m.r * .9 + .12, .35, 1.); gN = steil ? normalize(NG + (opz ? vec3(0., m.n.y, m.n.x) : vec3(m.n.x, m.n.y, 0.)) * .8 * smoothstep(110., 12., af)) : bult(N, m.n, as, (groen ? 1.1 : .85) * bs * smoothstep(110., 12., af));
  if (groen) { float veld = max(step(uGrR, 1.), smoothstep(uGrR * .55, uGrR, af)); c *= mix(k == ${K.gras} || k == ${K.tuin} ? .70 : .52, .80, veld); gRough = .95; gSpec = .22; gThru = (${R('bos', 'naaldbos', 'perk')}) ? .05 : .30; gN = normalize(gN + vec3(uSunW.x, 0., uSunW.z) * .4 * gThru * 3.); wetgras(c, smoothstep(.72, .84, n1) * .3); }
  else wetten(c, por, smoothstep(.60, .80, texture2D(uNoise, p / 26.).g * .8 + .2 * n1));
  diffuseColor.rgb = c;` });

// ---------- landschap buiten de officiële kaart: akkers, weiland, bos ----------
const GEWAS = /* glsl */`
uniform sampler2D uS0, uS1; varying vec3 vL;
Mat gewas(float id, float an, vec2 p, float n0, float n1, float af) {
  float a = an / 16. * 3.14159, c = dot(p, vec2(-sin(a), cos(a))), al = dot(p, vec2(cos(a), sin(a))), fw = fwidth(c); Mat so = los(${S.akker}, vec2(al, c), 2.5); so.c *= .9; float tram = smoothstep(.25 + fw, .05, abs(abs(mod(c, 24.) - 12.) - .9)), fijn = smoothstep(.3, .08, fw);
  if (id < 1.5) { Mat g = haal(${S.weide}, vec2(al, c) / 1.25), h = haal(${S.weide}, vec2(c, al) / 3.125 + .3); g = meng(g, h, .5 + (n1 - .5)); float r = mix(.6, smoothstep(.15, .85, abs(fract(c / .25) - .5) * 2.), smoothstep(.12, .03, fw)); g.c *= mix(vec3(.98, .90, 1.25), vec3(1.22, 1.00, 1.50), n0) * (.8 + .4 * r); return meng(g, so, tram * .85); }
  if (id < 2.5) { float r = smoothstep(.16, .02, abs(fract(c / .75) - .5)) * step(.35, h21(floor(vec2(c / .75, al / .16)))); so.c = mix(so.c * (.8 + .4 * n0), vec3(.07, .14, .03), mix(.16, r, fijn) * .75); return so; }
  if (id < 3.5) { float r = abs(fract(c / .75) - .5) * 2.; so.c *= mix(.85, .5 + .75 * r, smoothstep(.4, .1, fw)); float g = smoothstep(.42, .9, r) * smoothstep(.35, .6, n1); so.c = mix(so.c, vec3(.065, .125, .028), g * .8 * smoothstep(.4, .1, fw) + .12 * step(.4, fw)); return so; }
  if (id < 4.5) { so.c *= .78 + .5 * n0; return so; }
  if (id < 5.5) { // tulpen: stroken in kleur
    float w = 9., k = floor(c / w), h = h21(vec2(k, an + 3.)); vec3 t = h < .2 ? vec3(.62, .02, .025) : h < .38 ? vec3(.80, .52, .02) : h < .54 ? vec3(.72, .10, .26) : h < .68 ? vec3(.25, .03, .26) : h < .8 ? vec3(.78, .74, .66) : h < .92 ? vec3(.80, .18, .015) : vec3(.30, .34, .62); float bed = abs(fract(c / 1.8) - .5) * 2., q = smoothstep(.06, .16, bed), path = smoothstep(.02, .06, abs(fract(c / w) - .0) * step(fract(c / w), .5) + (1. - fract(c / w)) * step(.5, fract(c / w))); float n = texture2D(uNoise, p / 2.3).g; vec3 f = mix(vec3(.055, .125, .03), t, smoothstep(.30, .55, n + .18 * n0)); so.c = mix(so.c * .8, f, q * path); return so; }
  if (id < 6.5) { Mat z = los(${S.zand}, p, 3.125); z.c *= .85 + .3 * n0; return z; }
  if (id < 7.5) { Mat g = los(${S.kaal}, p, 2.5), h = los(${S.weide}, p, 2.); h.c *= vec3(1.5, 1.05, .9); g = meng(g, h, smoothstep(.35, .65, n0)); g.c *= .8; return g; }
  if (id < 8.5) { Mat g = gazon(p, af, .1, 1.), b = los(${S.blad}, p, 2.5); g = meng(g, b, n0 * .7); g.c *= .8; return g; }
  if (id < 9.5) return meng(los(${S.kaal}, p, 2.5), gazon(p, af, .2, 1.), smoothstep(.3, .7, n0));
  if (id < 10.5) return meng(gazon(p, af, .15, 1.), so, smoothstep(.60, .82, n0) * .45);
  if (id < 11.5) { Mat t = haal(${S.asfalt}, p / 2.5); t.c *= .85; return meng(gazon(p, af, .1, .2), t, smoothstep(.30, .70, n1 * .5 + texture2D(uNoise, p / 9.).b * .5) * .8); }
  if (id < 12.5) return meng(gazon(p, af, .1, .4), so, smoothstep(.18, .1, abs(fract(c / 4.4 + .02) - .15)) * .7);
  if (id < 13.5) { Mat t = haal(${S.steen}, p / 2.); return meng(t, gazon(p, af, .1, .2), smoothstep(.5, .6, n1) * .6); }
  if (id < 14.5) { Mat t = haal(${S.beton}, p / 4.); t.c *= .5; return meng(t, gazon(p, af, .4, .6), smoothstep(.45, .6, n0) * .8); }
  Mat t = haal(${S.beton}, p / 5.); t.c *= .62; return t;
}
`;
export const landMat = () => own({ uS0: { value: null }, uS1: { value: null } }, u => surface({ key: 'land', def: { GRASLICHT: 1 }, u, vh: `varying vec3 vL; ${VN}`, v: `vL = position; ${NV}`, fh: BASIS + GEWAS + VN, f: /* glsl */`
  vec2 sp = vec2(vL.x, vL.z + 1000.), su = sp / 1000.; vec4 b = texture2D(uS1, su); if (b.r > .5) discard;
  vec2 p = vec2(vL.x, -vL.z); float n0 = texture2D(uNoise, p / 250.).r, n1 = texture2D(uNoise, p / 40.).g, n2 = texture2D(uNoise, p / 8.).b; vec2 rw = (vec2(n2, texture2D(uNoise, p.yx / 20. + .4).b) - .5) * .0062; vec4 a = texture2D(uS0, su + rw); float af = length(vWP - cameraPosition);
  ivec2 sz = textureSize(uS1, 0); vec4 q = texelFetch(uS1, clamp(ivec2(su * vec2(sz)), ivec2(0), sz - 1), 0); float gi = floor(q.g * 255. + .5), id = floor(gi / 16.), an = mod(gi, 16.), wob = (n2 - .5) * .35, cov = smoothstep(.40, .60, a.r + wob * (1. - abs(a.r * 2. - 1.))), fo = smoothstep(.30, .72, a.g + wob * 1.5) * mix(1., smoothstep(.25, .6, n1 + n2 * .5), .55 * (1. - smoothstep(.75, 1., a.g))), ya = smoothstep(.4, .6, a.b), bank = smoothstep(.12, .5, b.r);
  Mat m; if (cov < .999) { m = gazon(p, af, .02, .85); m.c *= vec3(.98, 1.04, .92); } if (cov > .003) { Mat f = gewas(max(id, 1.), an, p, n0, n1, af); if (cov > .999) m = f; else m = meng(m, f, cov); }
  if (fo > .003) { Mat f = los(id > .5 ? ${S.naald} : ${S.blad}, p, 2.5); f.c *= .66 + .3 * n1; m = meng(m, f, fo); } if (ya > .003) { Mat t = haal(${S.beton}, p / 5.); t.c *= .55; m = meng(m, t, ya); }
  if (bank > .003) { Mat t = los(${S.aarde}, p, 2.5); t.c *= mix(vec3(.5, .5, .42), vec3(.7, .85, .5), n2); m = meng(m, t, bank * .9); }
  vec3 c = m.c; gAO = mix(1., .55 + .45 * m.h, .8); gSpec = mix(.7, .2, (1. - cov * .7) * (1. - ya)); gThru = .30 * (1. - cov * .6) * (1. - ya) * (1. - fo) * (1. - bank); gRough = mix(.95, clamp(m.r * .9 + .12, .35, 1.), max(cov, ya)); c *= mix(.52, .80, max(step(uGrR, 1.), smoothstep(uGrR * .55, uGrR, af))) * mix(1., 1.25, max(cov * step(1.5, id), ya));
  float pud = smoothstep(.70, .82, texture2D(uNoise, p / 26.).g * .85 + .16 * n1) * (1. - fo) * (1. - bank); gN = bult(normalize(vNo), m.n, vec4(1., 0., 0., -1.), 1.1 * smoothstep(110., 12., af)); gN = normalize(gN + vec3(uSunW.x, 0., uSunW.z) * .45 * (1. - ya) * (1. - fo)); if (ya > .5) wetten(c, 1., pud); else wetgras(c, pud * mix(.15, .8, cov * step(1.5, id)));
  diffuseColor.rgb = c;` }));

/** water: 'grof' = vlak onder het landschap (alleen zichtbaar waar de kaart water heeft), anders de echte waterkant */
export const waterMat = grof => own({ uS1: { value: null } }, u => surface({ key: grof ? 'water' : 'water2', u, vh: 'varying vec3 vL;', vn: 'objectNormal = vec3(0., 1., 0.);', v: 'vL = position;', fh: `uniform sampler2D uWaN, uS1; uniform vec2 uWind; varying vec3 vL;`, f: /* glsl */`
  ${grof ? 'float w = texture2D(uS1, vec2(vL.x, vL.z + 1000.) / 1000.).r; if (w < .2) discard;' : 'float w = 1.;'} vec2 p = vL.xz; float d = length(vWP - cameraPosition);
  vec2 t = uWind * uT; vec3 a = texture2D(uWaN, p / 5. + t * .035).xyz - .5, b = texture2D(uWaN, p.yx / 12.5 - t.yx * .021).xyz - .5, e = texture2D(uWaN, p / 40. + t * .006).xyz - .5; float k = (.10 + .16 * uWx.z) * smoothstep(260., 8., d) + .018; vec2 n = (a.xy + b.xy * 1.2 + e.xy * 1.5) * k + ripples(p * 2.4) * .18; gN = normalize(vec3(n.x, 1., n.y)); gRough = .05 + .17 * smoothstep(12., 260., d); gRefl = 1.; float ed = smoothstep(.9, .5, w); diffuseColor.rgb = mix(vec3(.012, .020, .016), vec3(.035, .040, .020), ed);` }));

// ---------- rijstroken ----------
const STREEP = /* glsl */`
float ln(float x, float x0, float w, float f) { return clamp((w * .5 + f * .5 - abs(x - x0)) / f, 0., min(1., w / f)); }
float dsh(float s, float on, float per, float f) { f = max(f, 1e-3); float a = s - f * .5, b = s + f * .5; return clamp((floor(b / per) * on + min(mod(b, per), on) - floor(a / per) * on - min(mod(a, per), on)) / f, 0., 1.); }
`;
const VERWEG = /* glsl */`
float marks(float lat, float s, float fx, float fs, float st) { // strepen op afstand
  float L = vR.z, R = vR.w, mL = vQ.x, mR = vQ.y, nF = abs(vC.y), nB = abs(vC.z), m = 0.; if (s < vQ.z || s > vQ.w) return 0.; float w = st < .5 ? .17 : st > 4.5 ? .15 : .12; bool snel = st < 1.5 || st > 4.5;
  if (st < 3.5 || st > 4.5) m = max(ln(lat, R, w, fx), ln(lat, L, w, fx)) * (snel ? 1. : st < 2.5 ? dsh(s, 3., 6., fs) : dsh(s, 1., 4., fs));
  float ds = st > 3.5 && st < 4.5 ? dsh(s, 1., 4., fs) : dsh(s, 3., 12., fs); if (nF > 1.5) for (float i = 1.; i < min(nF, 7.); i++) m = max(m, ln(lat, vC.y < 0. ? mR + i * (R - mR) / nF : R - i * (R - mR) / nF, .14, fx) * ds); if (nB > 1.5) for (float i = 1.; i < min(nB, 5.); i++) m = max(m, ln(lat, vC.z < 0. ? mL - i * (mL - L) / nB : L + i * (mL - L) / nB, .14, fx) * ds);
  if (nF > .5 && nB > .5 && (st < 2.5 || st > 3.5) && mR - mL < .5) { float c = (mL + mR) * .5; m = max(m, st > 3.5 && st < 4.5 ? ln(lat, c, .1, fx) * dsh(s, 3., 6., fs) : max(ln(lat, c - .2, .12, fx), ln(lat, c + .2, .12, fx))); } return m;
}
`;
/** r = dwars, langs, linker- en rechterkant van de rijbaan; q = middenberm links/rechts, begin en eind; c = stijl, stroken heen, stroken terug, soort */
export const roadMat = () => surface({ key: 'road', def: { WEGDEK: 1 }, vh: `attribute vec4 r, q, c; varying vec4 vR, vQ, vC; varying vec3 vL; ${VN}`, v: `vR = r; vQ = q; vC = c; vL = position; ${NV}`, pull: 'c.w < -.5 ? .0040 : .0030', fh: BASIS + STREEP + `varying vec4 vR, vQ, vC; varying vec3 vL; ${VN}\n` + VERWEG, f: /* glsl */`
  vec2 p = vec2(vL.x, -vL.z); float lat = vR.x, s = vR.y, st = floor(mod(vC.x + .25, 16.)) /* precies heel: h21 maakt van het kleinste verschil iets heel anders */, lit = step(15.5, mod(vC.x, 32.)), af = length(vWP - cameraPosition), fx = max(fwidth(lat), 1e-3), fs = max(fwidth(s), 1e-3); bool dicht = vC.x > 31.5, los_ = vC.w < -.5, mw = st < 1.5 || st > 4.5; float zo = los_ ? step(-1.5, vC.w) : mw ? 1. : 0.;
  Mat m = asfalt(p, zo); vec3 c = m.c; vec4 N0 = texture2D(uNoise, p / 50.), N1 = texture2D(uNoise, p / 12.5); float n2 = texture2D(uNoise, vec2(lat * .06, s / 90.)).b;
  // rijstroken: heen rechts van het midden, terug links
  bool heen = lat >= (vQ.x + vQ.y) * .5 || abs(vC.z) < .5; float nT = heen ? vC.y : vC.z, nS = max(1., abs(nT)), van = heen ? vQ.y : vR.z, tot = heen ? vR.w : vQ.x, W = max(2., (tot - van) / nS), nH = ceil(nS - .01), l0 = nT < 0. ? nH - nS : 0., li = l0 + (heen ? tot - lat : lat - van) / W, rij = floor(li), tr = fract(li), inr = step(l0, li) * step(li, l0 + nS); float rand = smoothstep(-.1, .9, min(lat - van, tot - lat)), ver = smoothstep(vQ.z, vQ.z + 6., s) * smoothstep(vQ.w, vQ.w - 6., s); inr *= ver; float zin = rij + (heen ? 0. : 8.);
  // elke rijstrook is apart gelegd: eigen kleur, een langsnaad naast de streep en af en toe een dwarsnaad
  float vak = s / 260. + h21(vec2(zin, nH + st)) * 9., vk = floor(vak); c *= mix(1., mix(.90, 1.08, h21(vec2(vk, zin + 3.))), inr * rand);
  c *= 1. - inr * rand * (.34 * (1. - smoothstep(.010, .010 + fx, abs(tr * W - .24 - (N1.r - .5) * .05))) * min(1., .04 / fx) * step(.3, h21(vec2(vk, zin))) + .38 * (1. - smoothstep(.02, .02 + fs, (vak - vk) * 260.)) * min(1., .08 / fs));
  // ingereden wielsporen: gladder, iets donkerder en echt ingedrukt, met een oliespoor in het midden
  float ta = (tr - .24) * 8., tb = (tr - .76) * 8., ea = exp(-ta * ta), eb = exp(-tb * tb), tk = (ea + eb) * inr, kuil = -(ta * ea + tb * eb) * inr * (.10 + .22 * n2) * (mw ? 1. : .6);
  { float zw = mw ? (rij < .5 ? 1.35 : rij < 1.5 ? 1. : .7) : 1.; c *= 1. - tk * .19 * zw * (.35 + n2); c *= 1. - .22 * zw * exp(-pow((tr - .5) * 6., 2.)) * inr * (.25 + N0.r); } gRough = clamp(m.r - tk * .14, .28, 1.);
  // reparatievakken met een randje bitumen
  { float cl = mw ? 130. : 34., pc = h21(vec2(floor(s / cl), zin + 3.)); if (inr > .5 && pc < (mw ? .07 : .10)) { vec2 q = vec2((tr - .5) * W, mod(s, cl) - 4. - pc * 60.); float le = 3. + pc * (mw ? 260. : 90.); vec2 e = vec2(W * .43 - abs(q.x), min(q.y, le - q.y)); float in_ = smoothstep(-fx, fx, e.x) * smoothstep(-fs, fs, e.y), ra = in_ * (1. - smoothstep(.02, .05 + fx, min(e.x, e.y))) * min(1., .08 / fx); c = mix(c, c * mix(.74, .88, fract(pc * 91.)), in_); c *= 1. - .5 * ra; gRough = mix(gRough, .45, ra); } }
  // remsporen
  { float rs = floor(s / 90.), hk = h21(vec2(rs * 1.7 + st, zin * 3.1 + nH)); if (hk < .10 && inr > .5) { float q = (s - rs * 90. - 10. - hk * 200.) / (12. + hk * 230.), x = (tr - .5) * W - (hk * 15. - 1.) * .6 * q * q, rm = (1. - smoothstep(.09, .13 + fx, abs(abs(x) - .95))) * smoothstep(0., .3, q) * smoothstep(1., .96, q) * (.40 + .60 * smoothstep(.25, .75, texture2D(uNoise, vec2(x * 1.9, s / 31.)).b)); c *= 1. - .42 * rm; gRough = mix(gRough, .55, rm); } }
  // scheuren die met bitumen zijn dichtgegoten: lang naast de streep of kronkelend dwars over de rijstrook, alleen op versleten stukken
  if (!mw && inr > .5) { float zs = smoothstep(.50, .62, texture2D(uNoise, vec2(s / 330. + zin * .13, st * .21 + nH * .37)).r); if (zs > .01) { float ww = (textureLod(uNoise, vec2(s / 41., zin * .17 + .3), 3.).g - .5) * 1.0 + (textureLod(uNoise, vec2(s / 6.3, zin * .31), 2.).b - .5) * .13, l1 = abs((tr - .30 - .42 * h21(vec2(zin, floor(s / 330.)))) * W - ww), on1 = smoothstep(.40, .46, texture2D(uNoise, vec2(s / 71., zin * .23 + .6)).b);
    float ds = floor(s / 13.), dh = h21(vec2(ds, zin + 21.)), dw = (textureLod(uNoise, vec2(lat / 23., ds * .37), 3.).g - .5) * 1.3 + (textureLod(uNoise, vec2(lat / 3.7, ds * .71), 2.).b - .5) * .14, l2 = dh < .42 ? abs(s - (ds + .5) * 13. - (dh - .2) * 14. - dw) : 9., b_ = max((1. - smoothstep(.026, .042 + fx, l1)) * on1 * min(1., .07 / fx), (1. - smoothstep(.026, .042 + fs, l2)) * min(1., .07 / fs)) * zs; c *= 1. - .58 * b_; gRough = mix(gRough, .70, b_); gSpec *= 1. - .5 * b_; m.n *= 1. - .7 * b_; } }
  // voor een kruispunt: rubber in de sporen en olie van wachtend verkeer
  { float w_ = heen ? smoothstep(34., 3., vQ.w - s) : smoothstep(34., 3., s - vQ.z); if (w_ > 0. && inr > 0.) { float vl = smoothstep(.40, .75, texture2D(uNoise, vec2(lat * .9, s * .23)).b); c *= 1. - w_ * inr * (.24 * min(1., tk) + (.16 + .34 * vl) * exp(-pow((tr - .5) * 5., 2.))); gRough = mix(gRough, .48, w_ * inr * .35 * exp(-pow((tr - .5) * 5., 2.))); } }
  // putdeksels in de bebouwde kom
  if (st > 3.5 && st < 4.5 && af < 90.) { float pc = floor(s / 41.), ph = h21(vec2(pc, 7. + nH)); vec2 pq = vec2(lat - ((heen ? 1. : -1.) * (.35 + .5 * ph) * W * .5 + (vQ.x + vQ.y) * .5), s - (pc + .2 + .6 * ph) * 41.); if ((ph < .5) == heen && ph > .12 && ph < .88) { float r_ = length(pq), fr = max(fwidth(r_), 1e-3), kr = smoothstep(.44 + fr, .44 - fr, r_), de = smoothstep(.315 + fr, .315 - fr, r_), sp_ = smoothstep(.012 + fr, .0, abs(r_ - .322)) * min(1., .02 / fr), na = smoothstep(.030, .012, abs(length(fract(pq * 11.) - .5) - .22) / 11. * 3.) * smoothstep(.03, .004, fr); c = mix(c, c * .80, kr); c = mix(c, vec3(.040, .037, .034) * (1. + .9 * na), de); c *= 1. - .75 * sp_; gRough = mix(gRough, .42, de); m.n *= 1. - .8 * de; } }
  // op een brug of op afstand: zand en stof langs de rand
  float zoom = 9.; if (!los_) { float kb = clamp(fx / max(fwidth(vC.w), 1e-6), 2., 60.); zoom = min(vC.w, 1. - vC.w) * kb; c = mix(c, vec3(.105, .098, .082) * (.7 + .6 * N0.r), clamp(smoothstep(.6, -.1, zoom + (N1.g - .5) * .6) * .6, 0., .7)); }
  vec4 as = assen(vec2(lat, s)); gN = bult(normalize(vNo), m.n, vec4(1., 0., 0., -1.), .8 * smoothstep(110., 12., af) * mix(1., smoothstep(42., 5., af) * .8, step(.001, uHC.x) * uWx.w)); gN = normalize(gN + vec3(as.x, 0., as.y) * kuil * .20); gAO = .7 + .3 * m.h;
  if (!dicht) { float w = marks(lat, s, fx, fs, st) * mix(1., smoothstep(.15, .45, texture2D(uNoise, p / 1.6).g + .3), .5); c = mix(c, vec3(.66, .67, .65), w); gRough = mix(gRough, .55, w); }
  float pw = texture2D(uNoise, vec2(lat * .035, s * .0046)).g * .56 + texture2D(uNoise, vec2(lat * .17, s * .0125)).g * .26; wetten(c, zo > .5 ? .55 : .8, smoothstep(.56, .84, pw + tk * .30 + smoothstep(.4, -.3, zoom) * .18) * mix(.35, 1., rand));
  if (uLamp > 0. && lit > .5) { float vv = 1. - omg(vWP).z; if (vv > .01) { float per = st < .5 ? 55. : 36., q = mod(s, per) - per * .5, o = mw ? vR.w + 1. - lat : abs(lat) - 2.; gEm += c * LAMP * uLamp * (exp(-q * q / 190. - o * o / 110.) * .8 + .06) * vv; } }
  diffuseColor.rgb = c;` });

// ---------- strepen, pijlen en haaientanden ----------
/** elke streep is een dun lint dat op afstand minstens een pixel breed blijft en dan evenveel lichter wordt: geen gekartel */
export const streepMat = () => { const m = surface({ key: 'streep', blend: true, vh: `attribute vec4 o, u; attribute vec2 d; uniform float uPx; varying vec4 vU; varying vec2 vD; varying vec3 vL; ${VN}`, v: /* glsl */`vD = d; vU = u; vNo = vec3(0., 1., 0.); if (u.w < 1.5) { vec3 P = (modelMatrix * vec4(position, 1.)).xyz, V = cameraPosition - P; float l = length(V), si = sqrt(max(.0, 1. - pow(dot(V / l, o.xyz), 2.))), pad = min(l * uPx / max(si, .06) * .75 + .004, .8); transformed = position + o.xyz * (u.z * .5 + pad); vU.x = u.x * (u.z * .5 + pad); } vL = transformed;`, vn: 'objectNormal = vec3(0., 1., 0.);', pull: '.010', u: { uPx: U.uPx }, fh: STREEP + /* glsl */`varying vec4 vU; varying vec2 vD; varying vec3 vL; ${VN}
float vorm(vec2 u, float t, float w, float l, vec2 f) { // pijlen en haaientanden
  if (t > 6.5) { float c = abs(fract(u.x / .62) - .5) * .62, h = clamp(u.y / l, 0., 1.); return smoothstep(f.x, -f.x, c - .25 * h) * step(.31, min(u.x, w - u.x) + .3); }
  float x = u.x - w * .5, y = u.y, a = l * .02, k = 0.; bool rd = t < 2.5 || t > 4.5, li = t > 2.5 && t < 3.5 || t > 4.5 && t < 5.5, re = t > 3.5 && t < 4.5 || t > 5.5; float sx = rd && (li || re) ? (li ? .18 : -.18) : (li ? .22 : re ? -.22 : 0.); x -= sx;
  #define KAP(v, g) clamp(.5 - (v) / max(g, 1e-4), 0., 1.)
  float top = rd ? l * .72 : l * .58; k = KAP(abs(x) - .075, f.x) * KAP(a - y, f.y) * KAP(y - top, f.y); if (rd) k = max(k, KAP(abs(x) - (l - a - y) * .11, f.x) * KAP(l * .70 - y, f.y));
  if (li || re) { float q = li ? -x : x, y0 = rd ? l * .34 : l * .56, yy = y - y0 - q * .9; k = max(k, KAP(abs(yy) - .16, f.y) * KAP(-q - .07, f.x) * KAP(q - .34, f.x)); float r = .80 - q, my = y - y0 - .34; k = max(k, KAP(abs(my) - r * 1.75, f.y) * KAP(.30 - q, f.x)); } return k; }`, f: /* glsl */`
  vec2 p = vec2(vL.x, -vL.z); float t = vU.w, k; vec2 f = max(vec2(fwidth(vU.x), fwidth(vU.y)), vec2(1e-3)); if (t > 7.5) k = t < 8.5 ? 1. : t < 9.5 ? smoothstep(-.5, .5, (.55 - abs(fract((vU.x + vU.y) / 3.4) - .5) * 3.4) / max(fwidth(vU.x + vU.y), .01)) : (t < 10.5 || vU.z - abs(vU.y) < .5) ? smoothstep(-.5, .5, (.25 - abs(fract(vU.x) - .5)) / max(f.x, .01)) : 0.; else if (t < 1.5) { k = ln(vU.x, 0., vU.z, f.x); if (vD.y > 0.) k *= dsh(vU.y, vD.x, vD.y, f.y); } else k = vorm(vU.xy, t, vU.z, vD.x, f);
  float af = length(vWP - cameraPosition), sl = texture2D(uNoise, p / 1.7).g, sf = texture2D(uNoise, p / .23).b; k *= mix(1., smoothstep(.12, .42, sl + .14) * smoothstep(.10, .38, sf + .12 + smoothstep(8., 40., af)), .75); if (k < .004) discard;
  vec3 c = t > .5 && t < 1.5 ? vec3(.030, .22, .10) : vec3(.62, .625, .60) * (.86 + .22 * texture2D(uNoise, p / 9.).r); gRough = .62; gN = vec3(0., 1., 0.); wetten(c, .3, 0.); gRefl = 0.; diffuseColor = vec4(c, k);` }); m.transparent = true; m.depthWrite = false; m.blending = T.CustomBlending; m.blendSrc = T.SrcAlphaFactor; m.blendDst = T.OneMinusSrcAlphaFactor; m.blendSrcAlpha = T.ZeroFactor; m.blendDstAlpha = T.OneFactor; m.side = T.DoubleSide; return m; };

// Oppervlakken in de garage en de wasstraat (soort 40 en hoger, zie KL in tools/blender/hal.py). Wordt in de shader van vaste dingen
// geplakt (VAST in materials.js): p = plek op het vlak, vL = plek in de hal (x van de weg af, y omhoog, z achteruit), c = kleur.
export const HALVAST = /* glsl */`
#ifdef HALDEEL
#define STREEP(d, w) (1. - smoothstep((w) - max(fwidth(d), .0015), (w) + max(fwidth(d), .0015), d))
  if (m > 39.5) {
  if (m < 40.5) { // gietvloer: lichtgrijs en glanzend, met bandensporen, geveegde plekken en geschilderde lijnen
    vec2 h = vec2(vL.x, -vL.z); float a = abs(h.x + 4.5), n1 = texture2D(uNoise, h / 9.).r, n2 = texture2D(uNoise, h / 1.9).g, n3 = texture2D(uNoise, vec2(h.x / .8, h.y / 21.)).b, n4 = texture2D(uNoise, h.yx / vec2(3.1, 6.7)).r;
    c *= .80 + .16 * n1 + .05 * n2; float sp = (smoothstep(.40, .10, abs(a - 1.04)) * smoothstep(.30, .72, n3) * .42 + smoothstep(.62, .84, n4) * .10); c = mix(c, c * vec3(.40, .39, .38), sp); gRough = .15 + .13 * n2 + .32 * sp; gRefl = .60 - .5 * sp;
    float slijt = smoothstep(.78, .58, n2 * .6 + n4 * .5), in_ = smoothstep(9.75, 9.70, abs(h.y - .95)), rood = max(STREEP(abs(a - 2.02), .05), max(STREEP(abs(h.x - .35), .05), STREEP(abs(h.x - 4.85), .05))) * smoothstep(15.6, 15.55, abs(h.y)), geel = STREEP(abs(h.x - 5.62), .05) * smoothstep(15.6, 15.55, abs(h.y)), rand = STREEP(abs(a - .66), .075) * in_, stop_ = STREEP(abs(h.y - 7.42), .06) * smoothstep(1.98, 1.93, a) * smoothstep(.75, .80, a);
    c = mix(c, vec3(.40, .030, .028), rood * mix(.72, 1., slijt)); c = mix(c, vec3(.74, .47, .015), geel * mix(.7, 1., slijt)); float d = fract((h.x + h.y) / .24), fw = max(fwidth((h.x + h.y) / .24), .01), zw = smoothstep(.5 - fw, .5 + fw, abs(d - .5) * 2.); c = mix(c, mix(vec3(.78, .50, .012), vec3(.022), mix(zw, .5, smoothstep(.3, .8, fw))), rand * mix(.75, 1., slijt)); c = mix(c, vec3(.70, .70, .68), stop_);
  } else if (m < 41.5) { // sandwichpaneel: naad om de meter, fijne lijnen en onderaan wat vuil
    float q = abs(fract(p.x) - .5), f = max(fwidth(p.x), .0012), ver = smoothstep(.05, .012, f), l = abs(fract(p.x / .1) - .5) * .1; c *= .95 + .06 * dt; c *= 1. - .55 * (1. - smoothstep(.004, .004 + f, .5 - q)) * smoothstep(.16, .02, f); c *= 1. - .10 * (1. - smoothstep(.003, .003 + f, .05 - l)) * ver; c *= 1. - .16 * smoothstep(2.6, .1, vL.y) * (.4 + .6 * fi); gRough = .42; gSpec = .7;
  } else if (m < 42.5) { // stalen dakplaat met golven in de lengte van de hal
    float u = fract(p.x / .28), f = fwidth(p.x / .28), ver = smoothstep(.45, .12, f), hel = (smoothstep(.16, .20, u) - smoothstep(.30, .34, u)) - (smoothstep(.66, .70, u) - smoothstep(.80, .84, u)); gN = normalize(n + vec3(hel * .85 * ver, 0., 0.)); c *= mix(.90, (u > .32 && u < .68 ? .80 : 1.) * (1. - .22 * abs(hel)), ver) * (.94 + .1 * dt); gRough = .46; gMetal = .15;
  } else if (m < 43.5) { gEm = c * uHalL.rgb * uHalD.w; c = vec3(.5); gRough = .3; }
  else if (m < 44.5) { gEm = c * c * uHalS * .67 * uHalD.z; c *= .55; gRough = .25; }
  else if (m < 45.5) { float d = fract((p.x + p.y) / .30), f = max(fwidth((p.x + p.y) / .30), .01), z = smoothstep(.5 - f, .5 + f, abs(d - .5) * 2.); c = mix(c, vec3(.022), mix(z, .5, smoothstep(.3, .8, f))) * (.80 + .25 * fi); gRough = .42; }
  else if (m < 46.5) { vec2 g = abs(fract(p / vec2(.034, .034)) - .5) * .034, f = max(fwidth(p), vec2(.0008)); float s = max(1. - smoothstep(.0022, .0022 + f.x, g.x), 1. - smoothstep(.0022, .0022 + f.y, g.y)), ver = smoothstep(.016, .005, max(f.x, f.y)); c *= mix(.24, mix(.030, .95, s), ver); gMetal = .55; gRough = .42 + .2 * fi; gSpec = mix(.3, s, ver); }
  else if (m < 47.5) { vec2 g = fract(p / .038) - .5; float f = max(fwidth(p.x), fwidth(p.y)) / .038, ver = smoothstep(.45, .15, f); c *= 1. - .78 * (1. - smoothstep(.14, .14 + f, length(g))) * ver; gRough = .45; }
  else if (m < 48.5) { vec3 t = tC(p / 3.1, 5.); c *= .70 + 1.15 * t.r; c *= 1. - .28 * smoothstep(.55, .02, vL.y) * (.3 + .7 * fi); float nd = abs(fract(p.x / 5.28) - .5) * 5.28; c *= 1. - .5 * (1. - smoothstep(.006, .012 + fwidth(p.x), nd)); gRough = .72; }
  else if (m < 49.5) { // pvc-schroten, nat en glimmend, met strepen van het water
    float q = abs(fract(p.x / .25) - .5), f = max(fwidth(p.x / .25), .004), s = texture2D(uNoise, vec2(p.x * 1.9, p.y / 5. + uT * .004)).g, v = texture2D(uNoise, vec2(p.x / 2.3, p.y / 7.)).b; c *= (1. - .40 * (1. - smoothstep(.014, .014 + f, .5 - q)) * smoothstep(.5, .1, f)) * (.95 + .07 * dt); c *= 1. - .16 * smoothstep(.55, .85, v) * smoothstep(4.6, .2, vL.y); gRough = .13 + .20 * s; gN = normalize(n + vec3(n.z, 0., - n.x) * (s - .5) * .05); gSpec = 1.2; }
  else if (m < 50.5) { // natte betonvloer met plassen
    vec3 t = tC(p / 3.7, 5.); float pl = texture2D(uNoise, p / 6.3).r * .6 + texture2D(uNoise, p / 1.7).g * .4, nat_ = smoothstep(.44, .56, pl); c *= (.55 + 1.05 * t.r) * mix(.70, .46, nat_); gRough = mix(.34, .045, nat_); gRefl = mix(.35, .92, nat_); vec2 r = vec2(texture2D(uNoise, p / .7 + uT * .011).r, texture2D(uNoise, p / .7 - uT * .013).g) - .5; gN = normalize(n + vec3(r.x, 0., r.y) * .018 * nat_); }
  else if (m < 51.5) { // borstelharen: plukjes, naar het hart toe donker
    float h1 = texture2D(uNoise, p * vec2(7.3, 2.1)).r, h2 = texture2D(uNoise, p.yx * vec2(9.1, 3.3) + .37).g; c *= (.25 + 1.5 * h1 * h2 * 1.4) * mix(.55, 1.05, vCo.a); gRough = .80; gSpec = .6; gAO = .55 + .45 * vCo.a; }
  else if (m < 52.5) { gEm = c * uHalL.rgb * uHalD.w * .8; c = vec3(.5); gRough = .3; }
  else if (m < 53.5) { float v = texture2D(uNoise, vec2(p.x / 1.7, p.y / 4.)).b; c *= mix(.52, 1., smoothstep(- 1.62, - .95, vL.y + (v - .5) * .5)) * (.92 + .10 * fi); c *= 1. - .35 * smoothstep(.72, .86, v); gRough = .38; }
  else if (m < 54.5) { c *= .82 + .28 * texture2D(uNoise, p * 1.3).r + .06 * sin(p.x * 900.) * smoothstep(.002, .0005, fwidth(p.x)); gRough = .92; gSpec = .3; }
  else { gEm = c * c * (uHalL.rgb * 6. + .02); c *= .1; gRough = .12; }
  } else
#endif
`;
/** de hal zelf: licht dat vooraf is uitgerekend (li: lampen, daglicht, voordeur, achterdeur), mk = soort, kleurvak, binnen */
export const HV = 'attribute vec4 col, li; attribute vec3 mk; uniform vec4 uLiS; uniform vec3 uK1, uK2; varying vec4 vCo, vLi; varying vec3 vNo, vL; flat varying float vM; varying float vBi;';
export const HVV = 'vCo = col; if (mk.y > .5) vCo.rgb *= 1.275 * (mk.y < 1.5 ? uK1 : uK2); vNo = objectNormal; vL = position; vM = mk.x; vBi = mk.z; vLi = li * li * uLiS;';
export const HVF = 'varying vec4 vCo, vLi; varying vec3 vNo, vL; flat varying float vM; varying float vBi; vec3 gHalE = vec3(0.); float gBin = 0.;\n';
export const HVN = 'if (vBi > 0.) { gBin = vBi; gHalE = halLaag(vLi); gSpec *= mix(1., vCo.a, gBin); gAO = mix(gAO, 1., gBin); }\n';

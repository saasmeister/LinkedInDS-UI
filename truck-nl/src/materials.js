// Alle oppervlakken van de wereld: PBR-texturen, natte weg, wolkenschaduw, koplampen, gevels.
// Alfa van het beeld bevat hoe sterk een pixel spiegelt (nat asfalt, water); de nabewerking leest dat.
import * as T from 'three';

export const U = {
  uT: { value: 0 }, uWx: { value: new T.Vector4(0, 0, 0, 0) },              // nat, plassen, regen, nacht
  uNoise: { value: null }, uCl: { value: new T.Vector4(0, 0, 5200, 0) },    // wolkschaduw: verschuiving x/z, schaal, hoeveelheid
  uSunW: { value: new T.Vector3(0, 1, 0) }, uHP: { value: new T.Vector3() }, uHD: { value: new T.Vector3(0, 0, -1) }, uHC: { value: new T.Vector4(0, 0, 0, 0) }, // koplampen, w = groot licht
  uC: { value: null }, uN: { value: null }, uAsC: { value: null }, uAsN: { value: null }, uWaN: { value: null }, uLamp: { value: 0 }, uAmb: { value: new T.Vector3(.2, .24, .3) }, uWind: { value: new T.Vector2(1, .3) }, uLeaf: { value: null },
  uSpr: { value: 0 },
  uBod: { value: null }, uBo: { value: new T.Vector4(0, 0, 0, 0) },         // luchtfoto van de grond: hoogte, begroeiing (zie gras.js)
  uZa: { value: 0 },                                                        // aantal metingen voor zachte schaduw (0 = gewoon)
  uA2: { value: .5 },                                                       // drempel voor bladranden
  uGrR: { value: 0 },                                                       // tot hoe ver er echte graspollen staan
  uKr: { value: null }, uKm: { value: new T.Vector4(0, 0, 0, 0) },          // boomkronen (r) en licht van straatlantaarns (g) rond de camera
};
export const LAYER = { grass: 0, soil: 1, sand: 2, forest: 3, klinker: 4, concrete: 5, brick: 6, tiles: 7, bark: 8 };

export async function loadTextures(base, renderer, tick = () => {}) {
  const img = async (f, o) => createImageBitmap(await (await fetch(`${base}tex/${f}`)).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none', ...o }), an = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const names = Object.keys(LAYER), N = 512, cv = new OffscreenCanvas(N, N), cx = cv.getContext('2d', { willReadFrequently: true }), arr = async (s, srgb) => { const d = new Uint8Array(N * N * 4 * names.length); await Promise.all(names.map(async (n, i) => { const b = await img(`${n}_${s}.webp`); cx.globalCompositeOperation = 'copy'; cx.drawImage(b, 0, 0, N, N); d.set(cx.getImageData(0, 0, N, N).data, i * N * N * 4); tick(); })); const t = new T.DataArrayTexture(d, N, N, names.length); t.format = T.RGBAFormat; t.wrapS = t.wrapT = T.RepeatWrapping; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.generateMipmaps = true; t.anisotropy = an; if (srgb) t.colorSpace = T.SRGBColorSpace; t.needsUpdate = true; return t; };
  const tex = async (f, srgb, a = an) => { const t = new T.Texture(await img(f)); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = a; t.flipY = false; if (srgb) t.colorSpace = T.SRGBColorSpace; t.needsUpdate = true; tick(); return t; };
  const [c, n, ac, as, w, no, le] = await Promise.all([arr('c', true), arr('n', false), tex('asphalt_c.webp', true, 16), tex('asphalt_n.webp', false, 16), tex('water_n.webp', false), tex('noise.png', false, 1), tex('leaves.webp', true, 4)]);
  U.uC.value = c; U.uN.value = n; U.uAsC.value = ac; U.uAsN.value = as; U.uWaN.value = w; U.uNoise.value = no; le.wrapS = le.wrapT = T.ClampToEdgeWrapping; U.uLeaf.value = le;
}

const HEAD = /* glsl */`
#define LAMP vec3(.98, .80, .56)
uniform vec4 uWx, uCl; uniform float uT, uLamp; uniform sampler2D uNoise; uniform vec3 uSunW, uHP, uHD; uniform vec4 uHC; varying vec3 vWP;
float gRough = .8, gMetal = 0., gAO = 1., gRefl = 0., gThru = 0., gSpec = 1., gLak = 0.; vec3 gN = vec3(0., 1., 0.), gEm = vec3(0.);
float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 ripples(vec2 u) { vec2 n = vec2(0.); for (int i = 0; i < 2; i++) { vec2 g = floor(u), f = fract(u) - .5; float h = h21(g + float(i) * 17.), t = fract(uT * 1.1 + h); vec2 d = f - (vec2(h21(g + 3.7), h21(g + 9.1)) - .5) * .5; float r = length(d), k = r - t * .42; n += d / (r + .02) * sin(k * 55.) * smoothstep(.085, 0., abs(k)) * (1. - t); u = u * 1.43 + 7.3; } return n * uWx.z; }
float cloudN(vec2 m) { vec2 q = m / 5200.; return texture2D(uNoise, q).r * .55 + texture2D(uNoise, q * 3.1 + .37).g * .27 + texture2D(uNoise, q * .137 + .11).r * .18; }
float cloudSh(vec3 p) { if (uCl.w <= 0.) return 1.; vec2 q = p.xz + uSunW.xz / max(uSunW.y, .12) * 1400. + uCl.xy; float th = mix(.92, .10, uCl.w); return mix(1., .13, smoothstep(th - .02, th + .13, cloudN(q))); }
vec3 beamLight(vec3 p, out vec3 l) { vec3 L = uHP - p; float d2 = dot(L, L), d = sqrt(d2); l = L / d; vec3 v = -l, r = normalize(vec3(-uHD.z, 0., uHD.x)); float f = dot(v, uHD); if (f < .02) return vec3(0.); float ax = dot(v, r) / f, ay = v.y / f - uHD.y / max(.2, length(uHD.xz)); float lo = smoothstep(.004 + max(0., ax) * .16, -.035, ay) * (exp(-ax * ax * 3.2) + .17 * exp(-ax * ax * .9)), hi = exp(-ax * ax * 9. - ay * ay * 60.) * 1.8 * uHC.w; return uHC.rgb * (lo + hi) * smoothstep(-.9, -.12, ay + .02) * 520. / (d2 + 60.); }
/** water op een vlak: donkerder, gladder, plassen met regenkringen. por = zuigend vermogen, pud = 0..1 plas */
/** x = boomkroon erboven, y = licht van straatlantaarns, z = binnen de kaart */
uniform sampler2D uKr; uniform vec4 uKm;
vec3 omg(vec3 p) { vec2 u = (p.xz - uKm.xy) * uKm.z, q = abs(u); float e = max(q.x, q.y); if (uKm.z <= 0. || e > .5) return vec3(0.); float k = smoothstep(.5, .44, e); return vec3(texture2D(uKr, vec2(u.x + .5, .5 - u.y)).rg * k, k); }
void wetgras(inout vec3 c, float pud) { float w = uWx.x, q = clamp(pud * uWx.y, 0., 1.); c *= mix(1., .74, w); gRough = mix(gRough, .78, w); if (q > 0.) { c = mix(c, c * .5, q); gRough = mix(gRough, .05, q); vec2 r = ripples(vWP.xz * 3.2); gN = normalize(mix(gN, vec3(r.x * .2, 1., r.y * .2), q)); gRefl = q * .7; } }
void wetten(inout vec3 c, float por, float pud) { float w = uWx.x; if (w <= .001) return; float q = clamp(pud * uWx.y, 0., 1.); c *= mix(1., mix(.62, .42, por), w); c = mix(c, c * .6 + vec3(.004), q); float gz = pow(1. - abs(normalize(cameraPosition - vWP).y), 6.); gRough = mix(gRough, mix(mix(gRough * .55, .20, .6), .13, gz * .8), w); gRough = mix(gRough, mix(.045, .08, gz), q); vec2 r = uWx.z > .01 ? ripples(vWP.xz * 3.2) * (.35 + .65 * q) : vec2(0.); gN = normalize(mix(gN, vec3(r.x * .22, 1., r.y * .22), max(q, w * .35))); gRefl = clamp(w * mix(.42, .74, gz) + q * mix(.58, .22, gz), 0., 1.); }
`;
const LB = T.ShaderChunk.lights_fragment_begin.replace('getSunShadow( sunShadowMap[ i ], sunLightShadow, UNROLLED_LOOP_INDEX ) : 1.0;', m => m + '\n\t\tdirectLight.color *= cloudSh( vWP );\n\t\t#if defined( THRU ) || defined( GRASLICHT )\n\t\treflectedLight.directDiffuse += directLight.color * material.diffuseColor * pow( saturate( dot( - geometryViewDir, directLight.direction ) * .5 + .5 ), 2. ) * gThru;\n\t\t#endif\n\t\t#ifdef LAKLAAG\n\t\tif ( gLak > 0. ) { vec3 dn_ = fwidth( geometryNormal ); float k_ = ( 1. - smoothstep( .02, .2, max( max( dn_.x, dn_.y ), dn_.z ) ) ) * saturate( dot( reflect( - geometryViewDir, geometryNormal ), directLight.direction ) ); reflectedLight.directSpecular += directLight.color * gLak * ( .04 + .5 * pow( 1. - saturate( dot( geometryNormal, geometryViewDir ) ), 5. ) ) * ( pow( k_, 2600. ) * 90. + pow( k_, 160. ) * 1.2 ); }\n\t\t#endif');
/** omgevingslicht: onder bomen donkerder en groener, onder lantaarns warm verlicht */
const AO = `{ vec3 og = omg( vWP );\n#ifdef GEENKR\nog.x = 0.; og.y *= .30;\n#endif\nvec3 ao_ = gAO * mix( vec3( 1. ), vec3( .30, .36, .27 ), min( 1., og.x ) ); reflectedLight.indirectDiffuse *= ao_; reflectedLight.indirectSpecular *= ao_ * gSpec; reflectedLight.directSpecular *= gSpec;\n#ifdef WEGDEK\n// berm en bomen kaatsen ook licht op de weg: schaduw is minder blauw dan de lucht alleen\n{ float dr_ = .62 * ( 1. - .5 * uWx.x ); reflectedLight.indirectDiffuse = mix( reflectedLight.indirectDiffuse, dot( reflectedLight.indirectDiffuse, vec3( .30, .59, .11 ) ) * vec3( 1.06, 1., .92 ), dr_ ); reflectedLight.indirectSpecular = mix( reflectedLight.indirectSpecular, dot( reflectedLight.indirectSpecular, vec3( .30, .59, .11 ) ) * vec3( 1.04, 1., .94 ), dr_ * ( 1. - uWx.x ) ); }\n#endif\n#ifdef LAKLAAG\nif ( gLak > 0. ) { vec3 dn_ = max( abs( dFdx( geometryNormal ) ), abs( dFdy( geometryNormal ) ) ); float gr_ = max( max( dn_.x, dn_.y ), dn_.z ), fl_ = gLak * mix( .04 + .96 * pow( 1. - saturate( dot( geometryNormal, geometryViewDir ) ), 5. ), .08, smoothstep( .015, .20, gr_ ) ); reflectedLight.indirectDiffuse *= 1. - fl_; reflectedLight.directDiffuse *= 1. - fl_; reflectedLight.indirectSpecular = reflectedLight.indirectSpecular * ( 1. - fl_ ) + getIBLRadiance( geometryViewDir, geometryNormal, min( .6, .04 + gr_ * 1.5 ) ) * fl_ * ao_; }\n#endif\nif ( uLamp > 0. && og.y > .001 ) reflectedLight.directDiffuse += ( .28 + .72 * saturate( dot( geometryNormal, viewMatrix[ 1 ].xyz ) ) ) * material.diffuseColor * LAMP * og.y * uLamp * ( .30 + .70 * max( 0., dot( nonPerturbedNormal, ( viewMatrix * vec4( 0., 1., 0., 0. ) ).xyz ) ) ) * gAO; }`;
const BEAM = `#if NUM_SUN_LIGHTS > 0\nif ( uHC.x > 0. ) { vec3 hl; directLight.color = beamLight( vWP, hl ); directLight.visible = true; directLight.direction = normalize( ( viewMatrix * vec4( hl, 0. ) ).xyz );\n#ifdef THRU\nvec3 dc_ = material.diffuseContribution; material.diffuseContribution = mix( vec3( dot( dc_, vec3( .30, .59, .11 ) ) ) * vec3( 1.06, 1., .84 ), dc_, .74 ) * .40; RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight ); material.diffuseContribution = dc_;\n#else\nRE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );\n#endif\n}\n#endif`;

// ---------- zachte zonneschaduw ----------
// Hoe verder het ding dat de schaduw werpt, hoe breder de zachte rand, net als buiten. Eerst zes metingen om die afstand te
// schatten, daarna het eigenlijke uitsmeren. De metingen volgen het vlak waar de schaduw op valt, anders ontstaan er strepen.
const ZACHT = /* glsl */`
#if defined( SHADOWMAP_TYPE_PCF ) && ! defined( THRU )
#define ZACHT_
uniform float uZa;
const float ZD[7] = float[7]( 0., .8, 2.5, 6., 14., 32., 75. );
float zonTap( sampler2DShadow m, vec3 c, vec2 o, vec2 sc, vec2 g, float dz, float mz, vec2 rand ) { vec2 u = c.xy + o * sc; u.x = clamp( u.x, rand.x, rand.y ); return texture( m, vec3( u, c.z + ( dot( g, o ) - dz ) * mz ) ); }
float zachteZon( sampler2DShadow m, vec2 maat, float bias, mat4 M, vec4 wp ) {
	vec3 ex = vec3( M[0][0], M[1][0], M[2][0] ), ey = vec3( M[0][1], M[1][1], M[2][1] ), ez = vec3( M[0][2], M[1][2], M[2][2] ), c = ( M * wp ).xyz, N = normalize( vSunShadowWorldNormal ); float mz = length( ez ); vec2 sc = vec2( length( ex ), length( ey ) ); c.z += bias;
	if ( c.z > 1. || c.z < 0. || c.x < 0. || c.x > 1. || c.y < 0. || c.y > 1. ) return 1.; float nl = - dot( N, ez ) / mz, nz = min( - nl, -.10 ), sch = smoothstep( .18, .09, nl ), h0 = step( .5, c.x ) * .5; vec2 g = - vec2( dot( N, ex ) / sc.x, dot( N, ey ) / sc.y ) / nz, rand = vec2( h0 + 1. / maat.x, h0 + .5 - 1. / maat.x );
	#ifdef LAKLAAG
	sch = smoothstep( .45, .22, nl );   // voertuig: veel delen vlak bij elkaar, dus eerder smal
	#endif
	float ig = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) ), a0 = ig * 6.2831853, af = 0., tm = 1. / ( maat.y * sc.y );
	for ( int j = 0; j < 6; j ++ ) { float r = max( .017 * ZD[ j + 1 ], tm * 1.4 ) * sqrt( fract( ig * 5.3 + float( j ) * .618 ) ); r = mix( r, min( r, tm * 1.5 ), sch ); float a = a0 + float( j ) * 2.39996; af += ( 1. - zonTap( m, c, vec2( cos( a ), sin( a ) ) * r, sc, g, ZD[ j ] + r * .4, mz, rand ) ) * ( ZD[ j + 1 ] - ZD[ j ] ); }
	// buurpixels zoeken met een andere draai: vond er een iets, dan rekenen ze alle vier; daarna het gemiddelde. Zo geen losse stipjes in licht dat door bladeren valt
	af = max( af, max( abs( dFdx( af ) ), abs( dFdy( af ) ) ) ); float uit = 1.;
	if ( af >= .002 ) { float R = max( .017 * min( af, 45. ), tm * 1.15 ), s = 0., n = 0.; R = mix( R, min( R, tm * 1.5 ), sch );   // de zon scheert langs het vlak: smal houden
	for ( int k = 0; k < 20; k ++ ) { if ( float( k ) >= uZa ) break; float r = R * sqrt( ( float( k ) + .5 ) / uZa ), a = a0 + float( k ) * 2.39996; s += zonTap( m, c, vec2( cos( a ), sin( a ) ) * r, sc, g, r * .15, mz, rand ); n += 1.; }
	uit = s / n; }
	vec2 q = 1. - 2. * mod( floor( gl_FragCoord.xy ), 2. ); uit += .5 * dFdx( uit ) * q.x; uit += .5 * dFdy( uit ) * q.y; return clamp( uit, 0., 1. ); }
#endif
`;
const ZON = T.ShaderChunk.shadowmap_pars_fragment.replace('float getSunShadow(', ZACHT + '\n\t\tfloat getSunShadow(').replace('float cascadeShadow = getShadow(', `float cascadeShadow;
					#ifdef ZACHT_
					if ( uZa > .5 ) cascadeShadow = mix( 1., zachteZon( shadowMap, sunLightShadow.shadowMapSize, sunLightShadow.shadowBias, sunShadowMatrix[ cascadeOffset + i ], shadowWorldPosition ), sunLightShadow.shadowIntensity ); else
					#endif
					cascadeShadow = getShadow(`);

/** MeshStandardMaterial met eigen oppervlak. o: vh/v/vn (vertex), fh/f (fragment), u (uniforms), pull (naar de camera trekken) */
export function surface(o, params = {}) {
  const m = new T.MeshStandardMaterial({ roughness: 1, metalness: 0, ...params }); m.defines = { ...(m.defines || {}), ...(o.def || {}) };
  m.onBeforeCompile = s => {
    for (const k in U) s.uniforms[k] = U[k]; for (const k in o.u || {}) s.uniforms[k] = o.u[k]; m.userData.shader = s;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vWP; uniform float uT; uniform vec2 uWind;\n${o.vh || ''}`).replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${o.vn || ''}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${o.v || ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n{ vec4 q = vec4( transformed, 1. );\n#ifdef USE_INSTANCING\nq = instanceMatrix * q;\n#endif\nvWP = ( modelMatrix * q ).xyz; }\n${o.pull ? `mvPosition.xyz *= 1. - ( ${o.pull} ); gl_Position = projectionMatrix * mvPosition;` : ''}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${HEAD}\n${o.fh || ''}`).replace('#include <map_fragment>', o.f || '').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = gMetal;')
      .replace('#include <normal_fragment_maps>', o.keepN ? '' : 'normal = normalize( ( viewMatrix * vec4( gN, 0. ) ).xyz ); nonPerturbedNormal = normal;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += gEm;').replace('#include <lights_fragment_begin>', LB + '\n' + BEAM).replace('#include <shadowmap_pars_fragment>', ZON)
      .replace('#include <aomap_fragment>', AO).replace('#include <opaque_fragment>', o.blend ? 'gl_FragColor = vec4( outgoingLight, diffuseColor.a );' : 'gl_FragColor = vec4( min( outgoingLight, vec3( 900. ) ), gRefl );');
    // smalle randjes: waarden aflezen binnen het vlak zelf en niet ernaast, anders glinsteren naden en kieren
    if (o.randen) { const vol = t => t.replace(/^[ \t]*#include +<([\w./]+)>/gm, (m, k) => T.ShaderChunk[k] === undefined ? m : vol(T.ShaderChunk[k])); for (const k of ['vertexShader', 'fragmentShader']) s[k] = vol(s[k]).replace(/\bvarying\s+/g, 'centroid varying '); }
  };
  m.customProgramCacheKey = () => o.key; return m;
}
/** doorzichtig, zonder de spiegelkaart in de alfa te overschrijven */
export const glassy = m => { m.transparent = true; m.blending = T.CustomBlending; m.blendSrc = T.SrcAlphaFactor; m.blendDst = T.OneMinusSrcAlphaFactor; m.blendSrcAlpha = T.ZeroFactor; m.blendDstAlpha = T.OneFactor; m.depthWrite = false; return m; };
export const additive = m => { m.transparent = true; m.blending = T.CustomBlending; m.blendSrc = T.SrcAlphaFactor; m.blendDst = T.OneFactor; m.blendSrcAlpha = T.ZeroFactor; m.blendDstAlpha = T.OneFactor; m.depthWrite = false; return m; };

const ARR = `uniform highp sampler2DArray uC, uN;\nvec3 tC(vec2 u, float l) { return texture(uC, vec3(u, l)).rgb; }\nvec3 tN(vec2 u, float l) { return texture(uN, vec3(u, l)).rgb; }\n`;
// ---------- maaiveld ----------
const LAND = /* glsl */`
uniform sampler2D uS0, uS1; varying vec3 vL; varying float vK;
vec3 crop(float id, float an, vec2 p, float n0, float n1, out float rough) {
  float a = an / 16. * 3.14159, c = dot(p, vec2(-sin(a), cos(a))), al = dot(p, vec2(cos(a), sin(a))), fw = fwidth(c); vec3 so = tC(p / 4., 1.), gr = tC(p / 4., 0.); rough = .95;
  float tram = smoothstep(.25 + fw, .05, abs(abs(mod(c, 24.) - 12.) - .9));
  if (id < 1.5) { float r = mix(.5, smoothstep(.2, .8, abs(fract(c / .25) - .5) * 2.), smoothstep(.12, .03, fw)); vec3 g = mix(vec3(.085, .170, .028), vec3(.130, .225, .040), n0) * (.75 + .5 * r) * (.8 + .5 * gr.g * 2.); return mix(g, so * .9, tram * .8); }
  if (id < 2.5) { float r = smoothstep(.16, .02, abs(fract(c / .75) - .5)) * step(.35, h21(floor(vec2(c / .75, al / .16)))); return mix(so * (.8 + .4 * n0), vec3(.07, .16, .03), mix(.16, r, smoothstep(.3, .08, fw)) * .75); }
  if (id < 3.5) { float r = abs(fract(c / .75) - .5) * 2.; vec3 b = so * mix(.85, .5 + .75 * r, smoothstep(.4, .1, fw)); float g = smoothstep(.42, .9, r) * smoothstep(.35, .6, n1); return mix(b, vec3(.07, .15, .03), g * .8 * smoothstep(.4, .1, fw) + .12 * step(.4, fw)); }
  if (id < 4.5) return so * (.75 + .55 * n0);
  if (id < 5.5) { // tulpen: stroken in kleur
    float w = 9., k = floor(c / w), h = h21(vec2(k, an + 3.)); vec3 t = h < .2 ? vec3(.62, .02, .025) : h < .38 ? vec3(.80, .52, .02) : h < .54 ? vec3(.72, .10, .26) : h < .68 ? vec3(.25, .03, .26) : h < .8 ? vec3(.78, .74, .66) : h < .92 ? vec3(.80, .18, .015) : vec3(.30, .34, .62); float bed = abs(fract(c / 1.8) - .5) * 2., q = smoothstep(.06, .16, bed), path = smoothstep(.02, .06, abs(fract(c / w) - .0) * step(fract(c / w), .5) + (1. - fract(c / w)) * step(.5, fract(c / w))); float n = texture2D(uNoise, p / 2.3).g;
    vec3 f = mix(vec3(.055, .125, .03), t, smoothstep(.30, .55, n + .18 * n0)); return mix(so * .8, f, q * path); }
  if (id < 6.5) return tC(p / 5., 2.) * (.85 + .3 * n0);
  if (id < 7.5) return mix(vec3(.085, .062, .045), mix(vec3(.13, .10, .055), vec3(.10, .125, .04), n1), smoothstep(.35, .65, n0)) * (.7 + gr.g * 1.6);
  if (id < 8.5) return mix(gr * .72, tC(p / 4., 3.), n0 * .6);
  if (id < 9.5) return mix(vec3(.17, .145, .075), vec3(.085, .125, .03), smoothstep(.3, .7, n0)) * (.6 + gr.g * 2.2);
  if (id < 10.5) { float t = smoothstep(.47, .53, n1); rough = mix(.95, .8, t); return mix(gr * .95, tC(p / 2., 4.) * vec3(.95, .88, .84), t); }
  if (id < 11.5) { float t = smoothstep(.36, .42, n0); rough = mix(.95, .82, t); return mix(gr, mix(tC(p / 5., 5.) * .62, tC(p / 2., 4.) * .8, step(.55, n1)), t); }
  if (id < 12.5) return mix(gr * .95, so * .9, smoothstep(.18, .1, abs(fract(c / 4.4 + .02) - .15)) * .7);
  if (id < 13.5) return mix(tC(p / 5., 5.) * .75, gr, smoothstep(.5, .6, n1) * .6);
  if (id < 14.5) { rough = .85; return mix(tC(p / 4., 5.) * .8, mix(so, gr, .4), smoothstep(.45, .6, n0) * .8); }
  rough = .85; return tC(p / 5., 5.) * .95;
}
`;
const own = (u, f) => { const m = f(u); m.userData.u = u; return m; };
export const landMat = () => own({ uS0: { value: null }, uS1: { value: null } }, u => surface({ key: 'land', def: { GRASLICHT: 1 }, u, vh: 'attribute float k; varying vec3 vL; varying float vK;', vn: 'objectNormal = vec3(0., 1., 0.);', v: 'vL = position; vK = k;', fh: 'uniform float uGrR;\n' + ARR + LAND, f: /* glsl */`
  vec2 sp = vec2(vL.x, vL.z + 1000.), su = sp / 1000.; vec4 b = texture2D(uS1, su); if (vK < .5 && (b.r > .5 || b.b > .5)) discard;
  vec2 p = vec2(vL.x, -vL.z); float n0 = texture2D(uNoise, p / 250.).r, n1 = texture2D(uNoise, p / 40.).g, n2 = texture2D(uNoise, p / 8.).b; vec2 rw = (vec2(n2, texture2D(uNoise, p.yx / 20. + .4).b) - .5) * .0062; vec4 a = texture2D(uS0, su + rw); float af = length(vWP - cameraPosition), far = smoothstep(60., 500., af);
  vec3 g1 = tC(p / 4., 0.), g2 = tC(p.yx / 12.5, 0.), gr = mix(g1, g2, .45) * mix(vec3(.80, .92, .70), vec3(1.14, 1.10, .92), n0) * (.80 + .42 * n1); float mow = sin(p.x * .5 + p.y * .23) * .5 + .5; gr *= mix(1., .93 + .1 * mow, .5) * vec3(1.36, 1.35, 1.32); gr = mix(gr, gr * vec3(1.32, 1.12, .92), smoothstep(.52, .78, texture2D(uNoise, p / 97.).b) * .7); gr *= mix(.78, 1., max(step(uGrR, 1.), smoothstep(uGrR * .55, uGrR, af)));
  vec3 nt = tN(p / 4., 0.); vec3 c = gr; float rough = .95; gRough = .95; vec2 bump = (nt.xy - .5) * 1.3;
  if (vK < .5) {
    ivec2 sz = textureSize(uS1, 0); vec4 q = texelFetch(uS1, clamp(ivec2(su * vec2(sz)), ivec2(0), sz - 1), 0); float gi = floor(q.g * 255. + .5), id = floor(gi / 16.), an = mod(gi, 16.); float wob = (n2 - .5) * .35, cov = smoothstep(.40, .60, a.r + wob * (1. - abs(a.r * 2. - 1.)));
    if (cov > .003) { float r2; vec3 f = crop(max(id, 1.), an, p, n0, n1, r2); c = mix(c, f, cov); rough = mix(rough, r2, cov); if (id > 1.5 && id < 6.5) bump = mix(bump, (tN(p / 4., id > 5.5 ? 2. : 1.).xy - .5) * 2., cov); }
    float fo = smoothstep(.30, .72, a.g + wob * 1.5) * mix(1., smoothstep(.25, .6, n1 + n2 * .5), .55 * (1. - smoothstep(.75, 1., a.g))); if (fo > .003) { c = mix(c, tC(p / 4., 3.) * mix(vec3(1.), vec3(.85, .72, .6), id) * (.95 + .7 * n1), fo); gAO = mix(1., .88, fo); }
    float ya = smoothstep(.4, .6, a.b); if (ya > .003) { c = mix(c, tC(p / 5., 5.) * .8, ya); rough = mix(rough, .85, ya); }
    gSpec = mix(.7, .18, (1. - cov * .7) * (1. - ya)); gThru = .34 * (1. - cov * .6) * (1. - ya) * (1. - fo); float bank = smoothstep(.12, .5, b.r); c = mix(c, mix(vec3(.055, .05, .026), vec3(.07, .10, .03), n2), bank * .85);
    float pud = smoothstep(.70, .82, texture2D(uNoise, p / 26.).g * .85 + .16 * n1) * (1. - fo) * (1. - bank); gRough = rough; gN = normalize(vec3(bump.x, 1., -bump.y) + vec3(uSunW.x, 0., uSunW.z) * .55 * (1. - ya) * (1. - fo)); if (ya > .5) wetten(c, 1., pud); else wetgras(c, pud * mix(.15, .8, cov * step(1.5, id)));
  } else { vec3 fn = normalize(cross(dFdx(vWP), dFdy(vWP))); if (fn.y < 0.) fn = -fn; gN = normalize(fn + vec3(bump.x, 0., -bump.y) * .8); c *= .92; gSpec = .2; gThru = .34; wetgras(c, 0.); }
  diffuseColor.rgb = c;` }, { side: T.FrontSide }));

export const waterMat = () => own({ uS1: { value: null } }, u => surface({ key: 'water', u, vh: 'varying vec3 vL;', vn: 'objectNormal = vec3(0., 1., 0.);', v: 'vL = position;', fh: `uniform sampler2D uWaN, uS1; uniform vec2 uWind; varying vec3 vL;`, f: /* glsl */`
  vec2 su = vec2(vL.x, vL.z + 1000.) / 1000.; float w = texture2D(uS1, su).r; vec2 p = vL.xz; float d = length(vWP - cameraPosition);
  if (w < .42) { diffuseColor.rgb = vec3(.035, .032, .02) * (.6 + texture2D(uNoise, p / 5.).g); gRough = .9; }
  else { vec2 t = uWind * uT; vec3 a = texture2D(uWaN, p / 5. + t * .035).xyz - .5, b = texture2D(uWaN, p.yx / 12.5 - t.yx * .021).xyz - .5, e = texture2D(uWaN, p / 40. + t * .006).xyz - .5; float k = (.10 + .16 * uWx.z) * smoothstep(260., 8., d) + .018; vec2 n = (a.xy + b.xy * 1.2 + e.xy * 1.5) * k + ripples(p * 2.4) * .18; gN = normalize(vec3(n.x, 1., n.y)); gRough = .05 + .17 * smoothstep(12., 260., d); gRefl = 1.; float ed = smoothstep(.9, .5, w); diffuseColor.rgb = mix(vec3(.012, .020, .016), vec3(.035, .040, .020), ed); }` }));

// ---------- wegdek met Nederlandse belijning ----------
const LINE = /* glsl */`
varying vec4 vR, vQ, vC;
float ln(float x, float x0, float w, float f) { return clamp((w * .5 + f * .5 - abs(x - x0)) / f, 0., min(1., w / f)); }
float dsh(float s, float on, float per, float f) { f = max(f, 1e-3); float a = s - f * .5, b = s + f * .5; return clamp((floor(b / per) * on + min(mod(b, per), on) - floor(a / per) * on - min(mod(a, per), on)) / f, 0., 1.); }
vec2 marks(float lat, float s, float fx, float fs, out float green) { // x = wit
  float st = mod(vC.x, 16.), L = vR.z, R = vR.w, aL = vQ.x, aR = vQ.y, n = vC.y, W = vC.w, one = vC.z, m = 0.; green = 0.; if (s < vQ.z || s > vQ.w) return vec2(0.);
  float w = st < .5 ? .17 : st > 4.5 ? .15 : .12, blk = dsh(s, 3., 6., fs);
  if (st < 1.5 || st > 4.5) { // snelweg, autoweg, verbindingsweg
    float eR = ln(lat, R, w, fx), eL = ln(lat, L, w, fx); m = max(m, aR > .4 ? max(ln(lat, R, .32, fx) * blk, ln(lat, R + aR, w, fx)) : eR); m = max(m, aL > .4 ? max(ln(lat, L, .32, fx) * blk, ln(lat, L - aL, w, fx)) : eL);
    if (one > .5) { for (float i = 1.; i < min(n, 7.); i++) m = max(m, ln(lat, R - i * W, .14, fx) * dsh(s, 3., 12., fs)); }
    else { float h = max(1., floor(n * .5)); m = max(m, max(ln(lat, -.28, .14, fx), ln(lat, .28, .14, fx))); green = ln(lat, 0., .30, fx) * step(st, 1.5); for (float i = 1.; i < h; i++) m = max(m, max(ln(lat, R - i * W, .14, fx), ln(lat, L + i * W, .14, fx)) * dsh(s, 3., 12., fs)); }
  } else if (st < 2.5) { // 80-weg: onderbroken kantstreep, dubbele as
    m = max(ln(lat, R + aR - .08, w, fx), ln(lat, L - aL + .08, w, fx)) * dsh(s, 3., 6., fs); if (one > .5) { for (float i = 1.; i < min(n, 6.); i++) m = max(m, ln(lat, R - i * W, .12, fx) * dsh(s, 3., 12., fs)); } else { float h = max(1., floor(n * .5)), dk = step(.45, h21(vec2(floor(s / 260.), n))); m = max(m, max(ln(lat, -.17, .11, fx), ln(lat, .17, .11, fx)) * mix(dsh(s, 3., 6., fs), 1., dk)); for (float i = 1.; i < h; i++) m = max(m, max(ln(lat, R - i * W, .12, fx), ln(lat, L + i * W, .12, fx)) * dsh(s, 3., 12., fs)); }
  } else if (st < 3.5) m = max(ln(lat, R - .12, .1, fx), ln(lat, L + .12, .1, fx)) * dsh(s, 1., 4., fs); // 60-weg
  else if (one > .5) { for (float i = 1.; i < min(n, 5.); i++) m = max(m, ln(lat, R - i * W, .1, fx) * dsh(s, 1., 4., fs)); } else { float h = max(1., floor(n * .5)); m = ln(lat, 0., .1, fx) * (h > 1.5 ? 1. : dsh(s, 3., 6., fs)); for (float i = 1.; i < h; i++) m = max(m, max(ln(lat, R - i * W, .1, fx), ln(lat, L + i * W, .1, fx)) * dsh(s, 1., 4., fs)); }
  return vec2(m, 0.);
}
`;
export const roadMat = () => surface({ key: 'road', def: { WEGDEK: 1 }, vh: 'attribute vec4 r, q, c; varying vec4 vR, vQ, vC; varying vec3 vL;', vn: 'objectNormal = vec3(0., 1., 0.);', v: 'vR = r; vQ = q; vC = c; vL = position;', pull: '.0030 + (mod(c.x, 16.) > 4.5 ? .0010 : c.y < 2.5 ? .0 : .0005)', fh: `uniform sampler2D uAsC, uAsN; varying vec3 vL;\n` + LINE, f: /* glsl */`
  vec2 p = vL.xz; float lat = vR.x, s = vR.y, st = mod(vC.x, 16.), lit = step(15.5, vC.x), W = vC.w, d = length(vWP - cameraPosition), fx = max(fwidth(lat), 1e-3), fs = max(fwidth(s), 1e-3); vec2 up = s > 0. || vQ.w < 1e5 ? vec2(lat, s) / 4. : p / 4.;
  vec3 a = texture2D(uAsC, up).rgb, nt = texture2D(uAsN, up).rgb; vec4 N0 = texture2D(uNoise, p / 50.), N1 = texture2D(uNoise, p / 12.5); float n0 = N0.r, n1 = N1.g, n2 = texture2D(uNoise, vec2(lat * .06, s / 90.)).b; bool mw = st < 1.5 || st > 4.5;
  float seg = floor(s / 180. + h21(vec2(vC.w, vC.y)) * 7.), tone = mix(.82, 1.12, h21(vec2(seg, st))), li = (vR.w - lat) / W, tr = fract(li), rij = floor(li), inr = step(vR.z, lat) * step(lat, vR.w);
  // elke rijstrook is apart gelegd: eigen kleur, een langsnaad naast de streep en af en toe een dwarsnaad
  float vak = s / 260. + h21(vec2(rij, vC.y + st)) * 9., vk = floor(vak); tone *= mix(1., mix(.88, 1.08, h21(vec2(vk, rij + 3.))), inr); vec3 c = a * vec3(1.06, 1., .89) * (mw ? .76 : .98) * tone * (.86 + .28 * n0);
  c *= 1. - inr * (.34 * (1. - smoothstep(.010, .010 + fx, abs(tr * W - .24 - (N1.r - .5) * .05))) * min(1., .04 / fx) * step(.3, h21(vec2(vk, rij))) + .38 * (1. - smoothstep(.02, .02 + fs, (vak - vk) * 260.)) * min(1., .08 / fs));
  // ingereden wielsporen: gladder, iets donkerder en echt ingedrukt, met een oliespoor in het midden
  float ta = (tr - .24) * 8., tb = (tr - .76) * 8., ea = exp(-ta * ta), eb = exp(-tb * tb), tk = (ea + eb) * inr, kuil = -(ta * ea + tb * eb) * inr * (.10 + .22 * n2) * (st > 4.5 ? .5 : 1.);
  c *= 1. - tk * .15 * (.4 + n2); c *= 1. - .15 * exp(-pow((tr - .5) * 6., 2.)) * inr * (.3 + n0); gRough = clamp(nt.b * .55 + .42 - tk * .13, .28, 1.);
  c *= 1. - .20 * smoothstep(.58, .74, N1.r) * (.4 + .6 * inr) + .10 * smoothstep(.60, .80, N0.g); // vlekken
  // reparatievakken met een randje bitumen
  { float cl = mw ? 130. : 34., pc = h21(vec2(floor(s / cl), rij + 3.)); if (inr > .5 && pc < (mw ? .09 : .10)) { vec2 q = vec2((tr - .5) * W, mod(s, cl) - 4. - pc * 60.); float le = 3. + pc * (mw ? 260. : 90.); vec2 e = vec2(W * .43 - abs(q.x), min(q.y, le - q.y)); float in_ = smoothstep(-fx, fx, e.x) * smoothstep(-fs, fs, e.y), ra = in_ * (1. - smoothstep(.02, .05 + fx, min(e.x, e.y))) * min(1., .08 / fx); c = mix(c, c * mix(.70, .86, fract(pc * 91.)), in_); c *= 1. - .5 * ra; gRough = mix(gRough, .45, ra); } }
  // remsporen
  { float rs = floor(s / 90.), hk = h21(vec2(rs * 1.7 + st, rij * 3.1 + vC.y)); if (hk < .13 && inr > .5) { float q = (s - rs * 90. - 10. - hk * 200.) / (12. + hk * 230.), x = (tr - .5) * W - (hk * 15. - 1.) * .6 * q * q, rm = (1. - smoothstep(.09, .13 + fx, abs(abs(x) - .95))) * smoothstep(0., .3, q) * smoothstep(1., .96, q) * (.35 + .65 * N1.a); c *= 1. - .55 * rm; gRough = mix(gRough, .55, rm); } }
  float cr = texture2D(uNoise, p / 34. + .3).b; c *= 1. - .30 * smoothstep(.010, .0, abs(cr - .5)) * smoothstep(120., 20., d) * (mw ? .25 : 1.);
  // zand en stof langs de rand en op de vluchtstrook
  float ku = abs(vC.z) - 1., kb = clamp(fx / max(fwidth(ku), 1e-6), 2., 60.), edge = ku < -.5 ? 9. : min(ku, 1. - ku) * kb; c *= 1. + .10 * (1. - inr) * (1. - n1); c = mix(c, vec3(.128, .113, .090) * (.7 + .6 * n0), clamp(smoothstep(.55, -.15, edge + (n1 - .5) * .7) * .75 + (1. - inr) * .07 * n1, 0., .8)); if (d < 60. && edge < .10 * N1.b) discard; // rafelige rand
  // steenslag: het patroon volgt de rijrichting, zodat het licht er vanaf elke kant goed op valt
  vec2 px = dFdx(vWP.xz), py = dFdy(vWP.xz), ax = vec2(dFdx(lat) * py.y - dFdy(lat) * px.y, dFdy(lat) * px.x - dFdx(lat) * py.x) * sign(px.x * py.y - px.y * py.x); ax = dot(ax, ax) > 1e-14 ? normalize(ax) : vec2(1., 0.);
  vec2 bump = (nt.xy - .5) * 1.5 * smoothstep(90., 8., d) * mix(1., smoothstep(42., 5., d) * .8, step(.001, uHC.x) * uWx.w); bump.x += kuil * .22; bump = ax * bump.x + vec2(-ax.y, ax.x) * bump.y; gN = normalize(vec3(bump.x, 1., bump.y)); float gr, m = marks(lat, s, fx, fs, gr).x; float worn = smoothstep(.15, .45, texture2D(uNoise, p / 1.6).g + .22 + (1. - tk) * .2); m *= mix(1., worn, .55);
  c = mix(c, vec3(.02, .26, .10), gr * .9); c = mix(c, vec3(.74, .75, .73) * (.86 + .2 * n1), m); gRough = mix(gRough, .55, m);
  float pw = texture2D(uNoise, vec2(lat * .035, s * .0046)).g * .56 + texture2D(uNoise, vec2(lat * .17, s * .0125)).g * .26; float pud = smoothstep(.56, .84, pw + tk * .30 + smoothstep(.4, -.3, edge) * .18); wetten(c, mw ? .55 : .8, pud);
  if (uLamp > 0. && lit > .5) { float ver = 1. - omg(vWP).z; if (ver > .01) { float per = st < .5 ? 55. : 36., q = mod(s, per) - per * .5, o = st < .5 || st > 4.5 ? vR.w + 1. - lat : abs(lat) - 2.; gEm += c * LAMP * uLamp * (exp(-q * q / 190. - o * o / 110.) * .8 + .06) * ver; } }
  diffuseColor.rgb = c;` });

export const decalMat = () => surface({ key: 'decal', vh: 'attribute vec4 u; varying vec4 vU;', vn: 'objectNormal = vec3(0., 1., 0.);', v: 'vU = u;', pull: '.0052', fh: 'varying vec4 vU;\nfloat arr(vec2 p, float w) { return 1. - smoothstep(-w, w, p.x); }', f: /* glsl */`
  vec2 u = vU.xy; float t = vU.z, k = 1., f = max(fwidth(u.x), 1e-3), g = max(fwidth(u.y), 1e-3);
  if (t > .5 && t < 1.5) { float c = abs(fract(u.x / .62) - .5) * .62, h = clamp(1. - u.y / .72, 0., 1.) ; k = smoothstep(f, -f, c - .25 * (1. - h)); }
  else if (t > 1.5) { float x = u.x - .72, y = u.y, L = 5.; if (t > 3.5) x = -x; float tip = L - .1; float sh, hd; if (t < 2.5) { sh = step(abs(x), .08) * step(.2, y) * step(y, 3.4); hd = step(3.2, y) * step(abs(x), (tip - y) * .24); } else { sh = step(abs(x + .15), .08) * step(.2, y) * step(y, 3.3); float bx = x + .15; hd = step(3.0, y) * step(y, 3.35) * step(-.08, bx) * step(bx, .35) + step(.28, bx) * step(abs(y - 3.18), (.80 - bx) * 1.35); } k = clamp(sh + hd, 0., 1.); }
  k *= .82 + .3 * texture2D(uNoise, vWP.xz / 2.).g; if (k < .35) discard; vec3 c = vec3(.72, .73, .71); gRough = .6; wetten(c, .3, 0.); diffuseColor.rgb = c;` });

// ---------- beton, staal, borden en overige vaste dingen ----------
const TRI = `vec2 tri(vec3 p, vec3 n) { vec3 a = abs(n); return a.y > .6 ? p.xz : a.x > a.z ? vec2(p.z, p.y) : vec2(p.x, p.y); }\n`;
export const solidMat = () => surface({ key: 'solid', vh: 'attribute vec4 col; attribute float m; varying vec4 vCo; varying vec3 vNo; varying vec3 vL; flat varying float vM;', v: 'vCo = col; vNo = objectNormal; vL = position; vM = m;', fh: ARR + TRI + 'varying vec4 vCo; varying vec3 vNo; varying vec3 vL; flat varying float vM;', f: /* glsl */`
  vec3 n = normalize(vNo), c = vCo.rgb * vCo.rgb; vec2 p = tri(vL, n); float m = floor(vM + .5), dt = texture2D(uNoise, p / 8.).r, fi = texture2D(uNoise, p / 2.).g; gAO = vCo.a; gN = n; gRough = .85; float drip = texture2D(uNoise, vec2(p.x / 3., p.y / 26.)).b; bool top = n.y > .6; float wet = top ? 1. : .55;
  if (m < .5) { vec3 t = tC(p / 4., 5.); c *= t * 2.1 * mix(1., .72 + .4 * drip, top ? 0. : .8); vec3 b = tN(p / 4., 5.); gN = normalize(n + (b.x - .5) * .3 * vec3(n.z, 0., -n.x)); }
  else if (m < 1.5) { c *= .82 + .3 * dt; gMetal = .75; gRough = .42 + .2 * fi; }
  else if (m < 2.5) { gEm = c * uLamp * 26.; gRough = .3; }
  else if (m < 3.5) { gMetal = .55; gRough = .07; c = mix(vec3(.10, .13, .15), c, .5); }
  else if (m < 4.5) { gEm = c * 5.; }
  else if (m < 5.5) { c *= tC(p / 2., 7.) * 1.6; gRough = .7; }
  else if (m < 6.5) { c *= .75 + .5 * tC(p / 3., 5.).r * 1.6; gRough = .9; }
  else if (m < 7.5) { vec2 q = fract(p / vec2(.6, .3)); float j = step(.03, q.x) * step(.05, q.y); c *= mix(.75, 1., mix(1., j, smoothstep(.2, .04, fwidth(p.x)))) * (.8 + .3 * dt); gRough = .35; gEm = c * .045; wet = 0.; }
  else if (m < 8.5) { c *= tC(p / 4., 1.).r * 5.; }
  else if (m < 9.5) { float w = top ? 1. : .86 + .14 * sin(p.x * 6.283 / .28) * smoothstep(.16, .03, fwidth(p.x)); c *= w * (.88 + .18 * drip); gRough = .5; gMetal = .15; }
  else if (m < 10.5) { gRough = .4; gEm = c * uHC.x * .12; }
  else if (m < 11.5) { c = tC(p / 4., 5.) * .34; gRough = .88; }
  else if (m < 12.5) { vec2 q = abs(fract(p / 5.) - .5) * 5.; float j = smoothstep(2.46, 2.49, max(q.x, q.y)); c *= tC(p / 5., 5.) * 1.75 * (1. - .35 * j) * (.8 + .3 * dt); float oil = smoothstep(.70, .88, texture2D(uNoise, p / 14.).g); c *= 1. - oil * .35; }
  else if (m < 13.5) { float w = top ? .9 : .82 + .18 * sign(sin(p.x * 6.283 / .28)) * smoothstep(.16, .03, fwidth(p.x)); c *= w * (.8 + .3 * drip); gRough = .55; gMetal = .1; }
  else { float a = atan(n.z, n.x); c *= .55 + .7 * h21(vec2(floor(a * 24.), floor(vL.y * 16. + uT * 3.))); gRough = 1.; }
  if (top && m > 10.5 && m < 12.5) { float pd = smoothstep(.62, .76, texture2D(uNoise, p / 31.).g + .1 * dt); wetten(c, .8, pd); } else if (wet > 0.) { c *= mix(1., top ? .62 : .80, uWx.x * (1. - gMetal)); gRough = mix(gRough, gRough * .6, uWx.x); }
  diffuseColor.rgb = c;` });

// ---------- gevels en daken ----------
const FAC = /* glsl */`
float bx(float x, float a, float b, float f) { f = max(f, 1e-4); return clamp((x - a) / f + .5, 0., 1.) * clamp((b - x) / f + .5, 0., 1.); }
void gevel(float t, float sd, vec2 uv, float h, inout vec3 c) {
  float u = uv.x, v = uv.y, fu = fwidth(u), fv = fwidth(v), r1 = h21(vec2(sd * 91.7, 1.3)), r2 = h21(vec2(sd * 57.1, 4.7)), far = smoothstep(.35, 1.2, max(fu, fv)); vec3 br = tC(uv / .95, 6.); float dirt = .82 + .3 * texture2D(uNoise, uv / 14.).r;
  vec3 BR = r1 < .28 ? vec3(.33, .15, .10) : r1 < .5 ? vec3(.42, .24, .15) : r1 < .68 ? vec3(.22, .11, .085) : r1 < .84 ? vec3(.55, .43, .29) : vec3(.68, .66, .60); vec3 wall = BR * br.r * 1.75; float cw = 2.7, sh = 2.75, x0 = .20, x1 = .80, y0 = .34, y1 = .84, metal = .0, fr = .055, base = 0.; bool curtain = false; gRough = .9; gMetal = 0.;
  if (t < 1.5) { cw = 2.5 + r2 * .8; } else if (t < 2.5) { cw = 3.1; sh = 2.85; x0 = .12; x1 = .88; y0 = .22; y1 = .88; if (r2 < .4) wall = mix(vec3(.62), BR, .3) * (.8 + .3 * br.r); }
  else if (t < 3.5) { wall = (r1 < .35 ? vec3(.55, .57, .58) : r1 < .6 ? vec3(.16, .18, .20) : r1 < .8 ? vec3(.66, .65, .61) : r1 < .92 ? vec3(.10, .20, .33) : vec3(.36, .08, .06)) * (.88 + .12 * sin(u * 6.283 / .3) * smoothstep(.16, .04, fu)); gRough = .5; cw = 6.; sh = max(6., h); x0 = .1; x1 = .9; y0 = .66; y1 = .80; base = 1.; }
  else if (t < 4.5) { curtain = true; cw = 1.5; sh = 3.4; x0 = .04; x1 = .96; y0 = r2 < .5 ? .28 : .06; y1 = .96; wall = r1 < .4 ? vec3(.42, .44, .45) : r1 < .7 ? vec3(.10, .11, .12) : BR * 1.1; gRough = .5; fr = .03; }
  else if (t < 5.5) { cw = 4.; sh = 4.; x0 = .04; x1 = .96; y0 = v < 4. ? .06 : .55; y1 = .78; wall = mix(BR * br.r * 1.6, vec3(.55), step(.5, r2)); }
  else if (t < 6.5) { cw = 3.6; sh = 2.9; x0 = .3; x1 = .7; y0 = .35; y1 = .78; wall = mix(vec3(.30, .14, .09), vec3(.10, .15, .10), step(.7, r1)) * br.r * 1.7; }
  else if (t < 7.5) { vec2 q = fract(uv / vec2(1.25, 4.4)); float bar = 1. - bx(q.x, .03, .97, fu / 1.25) * bx(q.y, .01, .99, fv / 4.4); c = mix(vec3(.16, .22, .20), vec3(.62, .64, .63), bar * .85); gRough = .09; gMetal = .35 * (1. - bar); if (uWx.w > .3 && r1 < .55) gEm = vec3(1., .62, .34) * .9 * (1. - bar * .6) * uWx.w; return; }
  else if (t < 8.5) { cw = 4.4; sh = max(7., h * .7); x0 = .36; x1 = .64; y0 = .25; y1 = .80; wall = vec3(.29, .14, .10) * br.r * 1.8; }
  else if (t < 9.5) { cw = 50.; x0 = .5; x1 = .501; wall = mix(vec3(.11, .13, .09), BR * br.r * 1.6, step(.5, r2)); } else if (t < 10.5) { cw = 3.; sh = 3.5; x0 = .1; x1 = .9; y0 = .28; y1 = .85; } else { cw = 5.; sh = 3.; x0 = .02; x1 = .98; y0 = .38; y1 = .95; wall = vec3(.55, .54, .52); }
  vec2 g = vec2(u / cw, v / sh), id = floor(g), q = fract(g), f = vec2(fu / cw, fv / sh); float in_ = step(v, h - (t < 3.5 && t > 2.5 ? .5 : .35)); float o = bx(q.x, x0, x1, f.x) * bx(q.y, y0, y1, f.y) * in_, i = bx(q.x, x0 + fr / cw * 2.7, x1 - fr / cw * 2.7, f.x) * bx(q.y, y0 + fr, y1 - fr, f.y) * in_; if (t < 1.5 && h21(id + sd * 7.) < .16) { o = i = 0.; }
  float mid = t < 5.5 && !curtain ? bx(q.x, .485, .515, f.x) : 0.; float door = 0.; if ((t < 1.5 || t > 5.5 && t < 6.5) && v < 2.3 && h21(vec2(id.x, sd * 31.)) < .22) { door = bx(q.x, .34, .70, f.x) * step(v, 2.15); o = i = 0.; } if (base > .5 && v < 4.4 && h21(vec2(id.x, sd * 13.)) < .38) { door = bx(q.x, .14, .86, f.x) * step(v, 4.2); }
  c = wall * dirt * (.82 + .18 * smoothstep(0., 1.2, v)); vec3 FR = r2 < .62 ? vec3(.80) : r2 < .8 ? vec3(.05, .10, .07) : vec3(.10); c = mix(c, FR, clamp(o - i, 0., 1.) + i * mid); c = mix(c, base > .5 ? vec3(.62, .64, .65) * (.9 + .1 * sin(v * 12.)) : vec3(.05, .09, .07) + r1 * .1, door);
  float gl = i * (1. - mid); vec3 G = vec3(.045, .058, .068) + .05 * h21(id + sd); float cur = step(.55, h21(id * 1.7 + sd * 3.)) * step(t, 2.5); G = mix(G, vec3(.45, .43, .40), cur * step(.5, abs(q.x - .5) * 2.) * .7); c = mix(c, G, gl); gRough = mix(gRough, .06, gl); gMetal = mix(gMetal, curtain ? .65 : .30, gl); if (curtain) c = mix(c, vec3(.26, .32, .36), gl * .55);
  float on = h21(id * 3.1 + sd * 17.), pr = t < 2.5 ? .34 : t < 3.5 ? .25 : t < 4.5 ? .30 : t < 5.5 ? .8 : .2; if (uWx.w > .05) gEm += gl * step(on, pr) * mix(vec3(1., .60, .28), vec3(1., .86, .66), step(3.5, t) * step(t, 4.5)) * (.12 + .75 * h21(id + 3.)) * (.65 + .35 * smoothstep(.0, .8, q.y)) * uWx.w * (t < 5.5 && t > 4.5 ? 1.1 : .5);
}
void dak(float t, float sd, vec2 p, float steep, inout vec3 c) { float r = h21(vec2(sd * 33.1, 8.)); float n = texture2D(uNoise, p / 12.).r; gMetal = 0.;
  if (steep > .5) { vec3 k = t > 5.5 && t < 6.5 && r < .4 ? vec3(.17, .125, .07) : t > 6.5 && t < 7.5 ? vec3(.2, .26, .25) : r < .45 ? vec3(.055, .055, .06) : r < .8 ? vec3(.30, .11, .06) : vec3(.12, .08, .065); if (t > 6.5 && t < 7.5) { vec2 q = fract(p / vec2(1.25, 1.6)); float b = 1. - step(.03, q.x) * step(.03, q.y); c = mix(k, vec3(.65), b * .8); gRough = .08; gMetal = .4 * (1. - b); if (uWx.w > .3 && h21(vec2(sd * 91.7, 1.3)) < .55) gEm = vec3(1., .62, .34) * 1.1 * uWx.w; return; } float row = fract(p.y / .33), fy = fwidth(p.y); c = k * (.75 + .45 * n) * mix(1., .72 + .4 * row, smoothstep(.35, .08, fy)) * mix(1., .86 + .14 * sin(p.x * 6.283 / .3), smoothstep(.2, .05, fwidth(p.x))); gRough = .75;
    if (t < 1.5 && r > .30 && r < .62) { vec2 q = p / vec2(1.05, 1.7); vec2 g = floor(q); if (abs(g.x) < 3. && g.y > -.5 && g.y < 2.) { vec2 f = fract(q); float e = step(.02, f.x) * step(f.x, .98) * step(.015, f.y) * step(f.y, .985); c = mix(c, vec3(.010, .013, .025), e); gRough = mix(gRough, .08, e); gMetal = .3 * e; } } }
  else { c = mix(vec3(.13, .13, .135), vec3(.30, .29, .27), step(.6, r)) * (.75 + .5 * n); gRough = .95; if (t > 2.5 && t < 3.5 && r < .35) { vec2 q = fract(p / vec2(2.2, 1.6)); float e = step(.08, q.x) * step(.25, q.y); c = mix(c, vec3(.010, .013, .025), e); gRough = mix(.95, .08, e); } } }
`;
const BV = 'attribute vec4 bA, bB; varying vec3 vNo; varying vec4 vF; varying vec3 vB; flat varying vec2 vTS;\n';
const BX = /* glsl */`
  float bt = floor(bB.w), bs = fract(bB.w), gab = (bt > .5 && bt < 1.5 && bs < .86) || (bt > 5.5 && bt < 6.5) || (bt > 7.5 && bt < 9.5) || (bt > 6.5 && bt < 7.5) ? 1. : 0.; float bw = bB.x, bd = bB.y, bh = bB.z, al = bw > bd ? 1. : 0.; float sl = min(bw, bd) * .5, rh = gab > .5 ? min(bh * .52, sl * (bt > 7.5 && bt < 8.5 ? 1.7 : bt > 6.5 && bt < 7.5 ? .25 : .95)) : 0., eh = bh - rh;
  vec3 q = position; float yy = q.y > 1.5 ? bh : q.y * eh; vec2 hp = q.y > 1.5 ? (al > .5 ? vec2(q.x, 0.) : vec2(0., q.z)) : q.xz; vec2 pl = hp * vec2(bw, bd); float ca = cos(bA.w), sa = sin(bA.w);
  transformed = vec3(bA.x + ca * pl.x + sa * pl.y, bA.y + yy, bA.z - sa * pl.x + ca * pl.y);`;
const BN = /* glsl */`
  { float bt = floor(bB.w), bs = fract(bB.w), al = bB.x > bB.y ? 1. : 0.; bool gab = (bt > .5 && bt < 1.5 && bs < .86) || (bt > 5.5 && bt < 6.5) || (bt > 7.5 && bt < 9.5) || (bt > 6.5 && bt < 7.5); vec3 n = normal; if (n.y > .5) { float sl = min(bB.x, bB.y) * .5, rh = gab ? min(bB.z * .52, sl * (bt > 7.5 && bt < 8.5 ? 1.7 : bt > 6.5 && bt < 7.5 ? .25 : .95)) : 0.; vec2 dir = al > .5 ? vec2(0., sign(position.z + n.z * .001)) : vec2(sign(position.x + n.x * .001), 0.); n = vec3(0., 1., 0.); if (gab) { bool gable = al > .5 ? abs(normal.x) > .1 : abs(normal.z) > .1; n = gable ? vec3(sign(normal.x), 0., sign(normal.z)) * vec3(al, 0., 1. - al) : normalize(vec3(sign(normal.x) * (1. - al) * rh, sl, sign(normal.z) * al * rh)); } } float ca = cos(bA.w), sa = sin(bA.w); vB = n; objectNormal = vec3(ca * n.x + sa * n.z, n.y, -sa * n.x + ca * n.z); vNo = objectNormal; vTS = vec2(bt, bs); }`;
export const houseMat = () => surface({ key: 'house', vh: BV, vn: BN, v: BX + `\n  { vec3 n = vB; float u = abs(n.x) > abs(n.z) ? pl.y * sign(n.x) + bd * .5 : pl.x * -sign(n.z) + bw * .5; vec2 rf = al > .5 ? vec2(pl.x, (sl - abs(pl.y)) * length(vec2(sl, rh)) / sl) : vec2(pl.y, (sl - abs(pl.x)) * length(vec2(sl, rh)) / sl); vF = vec4(n.y > .2 ? (gab > .5 ? rf : pl) : vec2(u, yy), n.y > .2 ? (gab > .5 ? 1. : .5) : 0., eh); }`, fh: ARR + FAC + 'varying vec3 vNo; varying vec4 vF; varying vec3 vB; flat varying vec2 vTS;', f: /* glsl */`
  vec3 c = vec3(.5); gN = normalize(vNo); if (vF.z > .2) dak(vTS.x, vTS.y, vF.xy, vF.z > .7 ? 1. : 0., c); else gevel(vTS.x, vTS.y, vF.xy, vF.w, c); gAO = vF.z > .2 ? 1. : .55 + .45 * smoothstep(0., 3.5, vF.y); c *= mix(1., .74, uWx.x * step(gMetal, .2)); gRough = mix(gRough, gRough * .6, uWx.x); diffuseColor.rgb = c;` });
export const prismMat = () => surface({ key: 'prism', vh: 'attribute vec2 u; attribute vec4 b; varying vec3 vNo; varying vec2 vU; flat varying vec3 vT;', v: 'vNo = objectNormal; vU = u; vT = b.xyz;', fh: ARR + FAC + 'varying vec3 vNo; varying vec2 vU; flat varying vec3 vT;', f: /* glsl */`
  vec3 c = vec3(.5); gN = normalize(vNo); if (vT.x > 31.5) dak(vT.x - 32., vT.y, vU, 0., c); else { gevel(vT.x, vT.y, vU, vT.z, c); gAO = .55 + .45 * smoothstep(0., 3.5, vU.y); } c *= mix(1., .74, uWx.x * step(gMetal, .2)); gRough = mix(gRough, gRough * .6, uWx.x); diffuseColor.rgb = c;` });
export const houseDepth = () => { const m = new T.MeshDepthMaterial(); m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 bA, bB;').replace('#include <begin_vertex>', '#include <begin_vertex>\n' + BX); }; m.customProgramCacheKey = () => 'houseD'; return m; };
/** doos met zadeldak: y 0 = grond, 1 = goot, 2 = nok */
export function houseGeo() {
  const P = [], N = [], I = []; const q = (pts, n) => { const k = P.length / 3; pts.forEach((p, i) => { P.push(...p); N.push(...(Array.isArray(n[0]) ? n[i] : n)); }); for (let i = 1; i + 1 < pts.length; i++) I.push(k, k + i, k + i + 1); }, h = .5;
  q([[-h, 0, h], [h, 0, h], [h, 1, h], [-h, 1, h]], [0, 0, 1]); q([[h, 0, -h], [-h, 0, -h], [-h, 1, -h], [h, 1, -h]], [0, 0, -1]); q([[h, 0, h], [h, 0, -h], [h, 1, -h], [h, 1, h]], [1, 0, 0]); q([[-h, 0, -h], [-h, 0, h], [-h, 1, h], [-h, 1, -h]], [-1, 0, 0]);
  // vier dakvlakken naar de nok; bij een plat dak vallen ze samen tot een vlak dak
  q([[-h, 1, h], [h, 1, h], [h, 2, h], [-h, 2, h]], [0, .9, .5]); q([[h, 1, -h], [-h, 1, -h], [-h, 2, -h], [h, 2, -h]], [0, .9, -.5]); q([[h, 1, h], [h, 1, -h], [h, 2, -h], [h, 2, h]], [.5, .9, 0]); q([[-h, 1, -h], [-h, 1, h], [-h, 2, h], [-h, 2, -h]], [-.5, .9, 0]);
  const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setIndex(I); return g;
}
// ---------- borden ----------
export const signMat = () => own({ uMap: { value: null } }, u => surface({ key: 'sign', u, vh: 'attribute vec3 suv; varying vec3 vS;', v: 'vS = suv;', fh: 'uniform sampler2D uMap; varying vec3 vS;', keepN: true, f: /* glsl */`
  vec4 c = texture2D(uMap, vS.xy); if (c.a < .5) discard; diffuseColor.rgb = c.rgb; gRough = .45; gMetal = 0.; if (vS.z > .5) gEm = c.rgb * uWx.w * .85; else if (vS.z > -.5) { float d = length(uHP - vWP); vec3 v = normalize(vWP - uHP); gEm = c.rgb * (uHC.x * .5 * smoothstep(.5, .95, dot(v, uHD)) * 60. / (60. + d) + uLamp * .12); }` }));
// ---------- draden ----------
export const wireMat = () => { const m = new T.LineBasicMaterial({ color: 0x101214 }); glassy(m); m.opacity = .55; return m; };
// ---------- windmolenrotor ----------
export function rotorGeo() { const P = [], N = [], I = []; for (let b = 0; b < 3; b++) { const a = b * Math.PI * 2 / 3, c = Math.cos(a), s = Math.sin(a), R = (x, y, z) => [x * c - y * s, x * s + y * c, z]; const S = [[.0, .035, .035], [.08, .055, .02], [.22, .075, .012], [.55, .045, .006], [1, .008, .002]]; for (let i = 0; i < 4; i++) for (const f of [1, -1]) { const [y0, w0, t0] = S[i], [y1, w1, t1] = S[i + 1], k = P.length / 3; const v = [[-w0 * .35, y0, 0], [0, y0, f * t0], [w0 * .65, y0, 0], [-w1 * .35, y1, 0], [0, y1, f * t1], [w1 * .65, y1, 0]]; for (const p of v) { P.push(...R(...p)); N.push(...R(0, 0, f)); } for (const [p, q, r, t] of [[0, 1, 4, 3], [1, 2, 5, 4]]) f > 0 ? I.push(k + p, k + q, k + r, k + p, k + r, k + t) : I.push(k + p, k + r, k + q, k + p, k + t, k + r); } }
  const g = new T.InstancedBufferGeometry(), box = new T.CylinderGeometry(.045, .05, .22, 10).rotateX(Math.PI / 2).translate(0, 0, -.09), o = P.length / 3; P.push(...box.attributes.position.array); N.push(...box.attributes.normal.array); for (const i of box.index.array) I.push(i + o); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setIndex(I); return g; }
export const rotorMat = () => surface({ key: 'rotor', vh: 'attribute vec3 tP; attribute vec3 tQ; varying vec3 vNo;', vn: `float ro_ = uT * (14. / (tQ.x + 8.)) * 1.5 + tQ.y * 9., cr = cos(ro_), sr = sin(ro_), ya = atan(uWind.x, uWind.y), cy = cos(ya), sy = sin(ya); bool nac = length(position.xy) < .062 && position.z < .05; { vec3 n = normal; if (!nac) n.xy = mat2(cr, sr, -sr, cr) * n.xy; objectNormal = vec3(cy * n.x + sy * n.z, n.y, -sy * n.x + cy * n.z); vNo = objectNormal; }`, v: `{ vec3 p = position; if (!nac) p.xy = mat2(cr, sr, -sr, cr) * p.xy; p *= tQ.x; p.z += tQ.x * .06; transformed = tP + vec3(cy * p.x + sy * p.z, p.y, -sy * p.x + cy * p.z); }`, fh: 'varying vec3 vNo;', f: 'gN = normalize(vNo); if (!gl_FrontFacing) gN = -gN; gRough = .5; diffuseColor.rgb = vec3(.72, .73, .73);' }, { side: T.DoubleSide });

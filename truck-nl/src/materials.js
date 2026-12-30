// Alle oppervlakken van de wereld: PBR-texturen, natte weg, wolkenschaduw, koplampen, gevels.
// Alfa van het beeld bevat hoe sterk een pixel spiegelt (nat asfalt, water); de nabewerking leest dat.
import * as T from 'three';
import { ZONES } from './zon.js';
import { HALVAST, HV, HVF, HVN, HVV } from './halglsl.js';

export const U = {
  uT: { value: 0 }, uWx: { value: new T.Vector4(0, 0, 0, 0) },              // nat, plassen, regen, nacht
  uNoise: { value: null }, uCl: { value: new T.Vector4(0, 0, 5200, 0) },    // wolkschaduw: verschuiving x/z, schaal, hoeveelheid
  uSunW: { value: new T.Vector3(0, 1, 0) }, uHP: { value: new T.Vector3() }, uHD: { value: new T.Vector3(0, 0, -1) }, uHC: { value: new T.Vector4(0, 0, 0, 0) }, // koplampen, w = groot licht
  uC: { value: null }, uN: { value: null }, uWaN: { value: null }, uLamp: { value: 0 }, uAmb: { value: new T.Vector3(.2, .24, .3) }, uWind: { value: new T.Vector2(1, .3) },
  uSpr: { value: 0 },
  uOmr: { value: null }, uOmQ: { value: Array.from({ length: 6 }, () => new T.Vector3()) }, uOmP: { value: new T.Vector3() }, // spiegelbeeld van de omgeving: kubus, plek van opname per kant, sterkte/hoogte van de weg/maat (zie omring.js)
  uBod: { value: null }, uBo: { value: new T.Vector4(0, 0, 0, 0) },         // luchtfoto van de grond: hoogte, begroeiing (zie gras.js)
  uZonR: { value: 0 },                                                      // 1 = ander oogpunt (spiegel, spiegelbeeld van de omgeving): kies de schaduwzone op plek in plaats van op afstand
  uZa: { value: 0 },                                                        // aantal metingen voor zachte schaduw (0 = gewoon)
  uA2: { value: .5 },                                                       // drempel voor bladranden
  uGrR: { value: 0 },                                                       // tot hoe ver er echte graspollen staan
  uPx: { value: .001 },                                                     // meters per beeldpunt op een meter afstand
  uKr: { value: null }, uKm: { value: new T.Vector4(0, 0, 0, 0) },          // boomkronen (r) en licht van straatlantaarns (g) rond de camera
  uHalM: { value: new T.Matrix4() }, uHalB: { value: new T.Vector4(-9, 9, 7, 1) }, uHalL: { value: new T.Vector4(0, 0, 0, 0) }, uHalD: { value: new T.Vector4(0, 0, 1, 1) }, uHalS: { value: new T.Vector3() }, uHalT: { value: Array.from({ length: 30 }, () => new T.Vector4()) }, // licht in de garage of wasstraat waar je bent (zie hal.js)
};
export const LAYER = { grass: 0, soil: 1, sand: 2, forest: 3, klinker: 4, concrete: 5, brick: 6, tiles: 7, schors_linde: 8, schors_esdoorn: 9, schors_eik: 10, schors_populier: 11, schors_den: 12, schors_spar: 13, schors_wilg: 14, puin: 15 };

export async function loadTextures(base, renderer, tick = () => {}) {
  const img = async (f, o) => createImageBitmap(await (await fetch(`${base}tex/${f}`)).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none', ...o }), an = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const names = Object.keys(LAYER), N = 512, cv = new OffscreenCanvas(N, N), cx = cv.getContext('2d', { willReadFrequently: true }), arr = async (s, srgb) => { const d = new Uint8Array(N * N * 4 * names.length); await Promise.all(names.map(async (n, i) => { const b = await img(`${n}_${s}.webp`); cx.globalCompositeOperation = 'copy'; cx.drawImage(b, 0, 0, N, N); d.set(cx.getImageData(0, 0, N, N).data, i * N * N * 4); tick(); })); const t = new T.DataArrayTexture(d, N, N, names.length); t.format = T.RGBAFormat; t.wrapS = t.wrapT = T.RepeatWrapping; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.generateMipmaps = true; t.anisotropy = an; if (srgb) t.colorSpace = T.SRGBColorSpace; t.needsUpdate = true; return t; };
  const tex = async (f, srgb, a = an) => { const t = new T.Texture(await img(f)); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = a; t.flipY = false; if (srgb) t.colorSpace = T.SRGBColorSpace; t.needsUpdate = true; tick(); return t; };
  const [c, n, w, no] = await Promise.all([arr('c', true), arr('n', false), tex('water_n.webp', false), tex('noise.png', false, 1)]);
  U.uC.value = c; U.uN.value = n; U.uWaN.value = w; U.uNoise.value = no;
}

const HEAD = /* glsl */`
#define LAMP vec3(.98, .80, .56)
uniform vec4 uWx, uCl; uniform float uT, uLamp; uniform sampler2D uNoise; uniform vec3 uSunW, uHP, uHD; uniform vec4 uHC; varying vec3 vWP;
float gRough = .8, gMetal = 0., gAO = 1., gRefl = 0., gThru = 0., gSpec = 1., gLak = 0., gWeg = 1., gHo = 1.; vec3 gN = vec3(0., 1., 0.), gEm = vec3(0.), gDoor = vec3(0.), gBl = vec3(0., 1., 0.), gGl = vec3(0.); float gZon = 1.; /* gGl: vlak van de laklaag of het lampglas als dat anders ligt dan wat eronder zit */
float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 ripples(vec2 u) { vec2 n = vec2(0.); for (int i = 0; i < 2; i++) { vec2 g = floor(u), f = fract(u) - .5; float h = h21(g + float(i) * 17.), t = fract(uT * 1.1 + h); vec2 d = f - (vec2(h21(g + 3.7), h21(g + 9.1)) - .5) * .5; float r = length(d), k = r - t * .42; n += d / (r + .02) * sin(k * 55.) * smoothstep(.085, 0., abs(k)) * (1. - t); u = u * 1.43 + 7.3; } return n * uWx.z; }
float cloudN(vec2 m) { vec2 q = m / 5200.; return texture2D(uNoise, q).r * .55 + texture2D(uNoise, q * 3.1 + .37).g * .27 + texture2D(uNoise, q * .137 + .11).r * .18; }
float cloudSh(vec3 p) { if (uCl.w <= 0.) return 1.; vec2 q = p.xz + uSunW.xz / max(uSunW.y, .12) * 1400. + uCl.xy; float th = mix(.92, .10, uCl.w); return mix(1., .13, smoothstep(th - .02, th + .13, cloudN(q))); }
vec3 beamLight(vec3 p, out vec3 l) { vec3 L = uHP - p; float d2 = dot(L, L), d = sqrt(d2); l = L / d; vec3 v = -l, r = normalize(vec3(-uHD.z, 0., uHD.x)); float f = dot(v, uHD); if (f < .02) return vec3(0.); float ax = dot(v, r) / f, ay = v.y / f - uHD.y / max(.2, length(uHD.xz)); float lo = smoothstep(.004 + max(0., ax) * .16, -.035, ay) * (exp(-ax * ax * 3.2) + .17 * exp(-ax * ax * .9)), hi = exp(-ax * ax * 9. - ay * ay * 60.) * 1.8 * uHC.w; return uHC.rgb * (lo + hi) * smoothstep(-.9, -.12, ay + .02) * 520. / (d2 + 60.); }
/** water op een vlak: donkerder, gladder, plassen met regenkringen. por = zuigend vermogen, pud = 0..1 plas */
/** x = boomkroon erboven, y = licht van straatlantaarns, z = binnen de kaart */
uniform sampler2D uKr; uniform vec4 uKm;
vec3 omg(vec3 p) { vec2 u = (p.xz - uKm.xy) * uKm.z, q = abs(u); float e = max(q.x, q.y); if (uKm.z <= 0. || e > .5) return vec3(0.); float k = smoothstep(.5, .44, e); return vec3(texture2D(uKr, vec2(u.x + .5, .5 - u.y)).rg * k, k); }
/** idem, met in zw de richting naar de lantaarns: licht dat van opzij op een muur valt */
vec4 omgR(vec3 p) { vec2 u = (p.xz - uKm.xy) * uKm.z, q = abs(u); float e = max(q.x, q.y); return uKm.z <= 0. || e > .5 ? vec4(0.) : texture2D(uKr, vec2(u.x + .5, .5 - u.y)) * smoothstep(.5, .44, e); }
void wetgras(inout vec3 c, float pud) { float w = uWx.x, q = clamp(pud * uWx.y, 0., 1.); c *= mix(1., .74, w); gRough = mix(gRough, .78, w); if (q > 0.) { c = mix(c, c * .5, q); gRough = mix(gRough, .05, q); vec2 r = ripples(vWP.xz * 3.2); gN = normalize(mix(gN, vec3(r.x * .2, 1., r.y * .2), q)); gRefl = q * .7; } }
void wetten(inout vec3 c, float por, float pud) { float w = uWx.x; if (w <= .001) return; float q = clamp(pud * uWx.y, 0., 1.); c *= mix(1., mix(.62, .42, por), w); c = mix(c, c * .6 + vec3(.004), q); float gz = pow(1. - abs(normalize(cameraPosition - vWP).y), 6.); gRough = mix(gRough, mix(mix(gRough * .55, .20, .6), .13, gz * .8), w); gRough = mix(gRough, mix(.045, .08, gz), q); vec2 r = uWx.z > .01 ? ripples(vWP.xz * 3.2) * (.35 + .65 * q) : vec2(0.); gN = normalize(mix(gN, vec3(r.x * .22, 1., r.y * .22), max(q, w * .35))); gRefl = clamp(w * mix(.42, .74, gz) + q * mix(.58, .22, gz), 0., 1.); }
`;
const LB = T.ShaderChunk.lights_fragment_begin.replace('getSunShadow( sunShadowMap[ i ], sunLightShadow, UNROLLED_LOOP_INDEX ) : 1.0;', m => m + '\n\t\tdirectLight.color *= cloudSh( vWP );\n\t\t#ifdef GEVEL\n\t\tdirectLight.color *= gZon;\n\t\t#endif\n\t\t#if defined( BLAD )\n\t\t// licht door het blad heen: gDoor = kleur daarvan, gBl = richting van het blad zelf\n\t\tdirectLight.color *= gZon; reflectedLight.directDiffuse += directLight.color * RECIPROCAL_PI * gDoor * ( saturate( - dot( gBl, directLight.direction ) ) + .30 * pow( saturate( - dot( geometryViewDir, directLight.direction ) ), 4. ) );\n\t\t#elif defined( THRU ) || defined( GRASLICHT )\n\t\treflectedLight.directDiffuse += directLight.color * material.diffuseColor * pow( saturate( dot( - geometryViewDir, directLight.direction ) * .5 + .5 ), 2. ) * gThru;\n\t\t#endif\n\t\t#ifdef HUIDL\n\t\t// huid laat een beetje rood licht door: zachte overgang van licht naar schaduw\n\t\t{ float nl_ = dot( geometryNormal, directLight.direction ); reflectedLight.directDiffuse += directLight.color * RECIPROCAL_PI * gDoor * ( saturate( ( nl_ + .28 ) / 1.28 ) - saturate( nl_ ) ) * .9; }\n\t\t#endif\n\t\t#ifdef LAKLAAG\n\t\tif ( gLak > 0. ) { vec3 gn_ = dot( gGl, gGl ) > .5 ? normalize( ( viewMatrix * vec4( gGl, 0. ) ).xyz ) : geometryNormal; vec3 dn_ = fwidth( gn_ ); float k_ = ( 1. - smoothstep( .02, .2, max( max( dn_.x, dn_.y ), dn_.z ) ) ) * saturate( dot( reflect( - geometryViewDir, gn_ ), directLight.direction ) ); reflectedLight.directSpecular += directLight.color * gLak / max( gSpec, .05 ) * ( .04 + .5 * pow( 1. - saturate( dot( gn_, geometryViewDir ) ), 5. ) ) * ( pow( k_, 2600. ) * 90. + pow( k_, 160. ) * 1.2 ); }\n\t\t#endif');
/** omgevingslicht: onder bomen donkerder en groener, onder lantaarns warm verlicht */
const AO = `{ vec4 og = omgR( vWP );\n#ifdef HALZELF\nog *= 1. - gBin;\n#elif defined( HALLICHT )\nog *= 1. - halIn( vWP );\n#endif\n#ifdef GEENKR\nog.x = 0.; og.yzw *= .30;\n#endif\nfloat zk_ = smoothstep( .05, .35, uSunW.y ) * ( 1. - uCl.w );   // schijnt de zon, dan kaatst er ook licht tussen de bladeren\nvec3 ao_ = gAO * mix( vec3( 1. ), vec3( .30, .36, .27 ) * ( 1. + vec3( .60, .72, .45 ) * zk_ ), min( 1., og.x ) );\n#ifdef BLAD\nao_ *= 1. + vec3( .85, 1.05, .60 ) * zk_;\n#endif\n reflectedLight.indirectDiffuse *= ao_; reflectedLight.indirectSpecular *= ao_ * gSpec; reflectedLight.directSpecular *= gSpec;\n#if defined( WEGDEK ) || defined( GRASLICHT )\n// berm en bomen kaatsen ook licht op de weg: schaduw is minder blauw dan de lucht alleen\n{ float dr_ = gWeg * .62 * ( 1. - .5 * uWx.x ); reflectedLight.indirectDiffuse = mix( reflectedLight.indirectDiffuse, dot( reflectedLight.indirectDiffuse, vec3( .30, .59, .11 ) ) * vec3( 1.06, 1., .92 ), dr_ ); reflectedLight.indirectSpecular = mix( reflectedLight.indirectSpecular, dot( reflectedLight.indirectSpecular, vec3( .30, .59, .11 ) ) * vec3( 1.04, 1., .94 ), dr_ * ( 1. - uWx.x ) ); }\n#endif\n#ifdef LAKLAAG\nif ( gLak > 0. ) { vec3 gn_ = dot( gGl, gGl ) > .5 ? normalize( ( viewMatrix * vec4( gGl, 0. ) ).xyz ) : geometryNormal; vec3 dn_ = max( abs( dFdx( gn_ ) ), abs( dFdy( gn_ ) ) ); float gr_ = max( max( dn_.x, dn_.y ), dn_.z ), fl_ = gLak * mix( .04 + .96 * pow( 1. - saturate( dot( gn_, geometryViewDir ) ), 5. ), .08, smoothstep( .015, .20, gr_ ) ); reflectedLight.indirectDiffuse *= 1. - fl_; reflectedLight.directDiffuse *= 1. - fl_; reflectedLight.indirectSpecular = reflectedLight.indirectSpecular * ( 1. - fl_ ) + getIBLRadiance( geometryViewDir, gn_, min( .6, .04 + gr_ * 1.5 ) ) * fl_ * ao_; }\n#endif\n\n#if defined( WEGDEK ) || defined( GRASLICHT ) || defined( BLAD )\nif ( uLamp > 0. && og.y > .001 ) reflectedLight.directDiffuse += ( .28 + .72 * saturate( dot( geometryNormal, viewMatrix[ 1 ].xyz ) ) ) * material.diffuseColor * LAMP * og.y * uLamp * ( .30 + .70 * max( 0., dot( nonPerturbedNormal, ( viewMatrix * vec4( 0., 1., 0., 0. ) ).xyz ) ) ) * gAO;\n#else\nif ( uLamp > 0. && og.y > .001 ) { vec3 wn_ = ( vec4( geometryNormal, 0. ) * viewMatrix ).xyz; reflectedLight.directDiffuse += material.diffuseColor * LAMP * uLamp * gAO * ( og.y * ( .07 + .80 * max( 0., wn_.y ) * gHo ) + .55 * max( 0., dot( wn_.xz, og.zw ) ) * gHo ); }\n#endif\n}`;
const BEAM = `#if NUM_SUN_LIGHTS > 0\nif ( uHC.x > 0. ) { vec3 hl; directLight.color = beamLight( vWP, hl ); directLight.visible = true; directLight.direction = normalize( ( viewMatrix * vec4( hl, 0. ) ).xyz );\n#ifdef THRU\nvec3 dc_ = material.diffuseContribution; material.diffuseContribution = mix( vec3( dot( dc_, vec3( .30, .59, .11 ) ) ) * vec3( 1.06, 1., .84 ), dc_, .74 ) * .40; RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight ); material.diffuseContribution = dc_;\n#else\nRE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );\n#endif\n}\n#endif`;

// ---------- zachte zonneschaduw ----------
// Hoe verder het ding dat de schaduw werpt, hoe breder de zachte rand, net als buiten. Eerst zes metingen om die afstand te
// schatten, daarna het eigenlijke uitsmeren. De metingen volgen het vlak waar de schaduw op valt, anders ontstaan er strepen.
const ZACHT = /* glsl */`
#ifdef HALZELF
#define BINNENWAND ( .24 * vBi ) // een binnenwand zoekt de schaduw een stukje de hal in, anders lekt de zon door de dunne schil die de schaduw geeft
#else
#define BINNENWAND 0.
#endif
#if defined( SHADOWMAP_TYPE_PCF ) && ! defined( THRU )
#define ZACHT_
#define NZ ${ZONES}.
uniform float uZa;
const float ZD[7] = float[7]( 0., .8, 2.5, 6., 14., 32., 75. );
float zonTap( sampler2DShadow m, vec3 c, vec2 o, vec2 sc, vec2 g, float dz, float mz, vec2 rand ) { vec2 u = c.xy + o * sc; u.x = clamp( u.x, rand.x, rand.y ); return texture( m, vec3( u, c.z + ( dot( g, o ) - dz ) * mz ) ); }
float zachteZon( sampler2DShadow m, vec2 maat, float bias, mat4 M, vec4 wp ) {
	vec3 ex = vec3( M[0][0], M[1][0], M[2][0] ), ey = vec3( M[0][1], M[1][1], M[2][1] ), ez = vec3( M[0][2], M[1][2], M[2][2] ), c = ( M * wp ).xyz, N = normalize( vSunShadowWorldNormal ); float mz = length( ez ); vec2 sc = vec2( length( ex ), length( ey ) ); float tm = 1. / ( maat.y * sc.y ); c.z -= ( .012 + .55 * tm ) * mz;
	if ( c.z > 1. || c.z < 0. || c.x < 0. || c.x > 1. || c.y < 0. || c.y > 1. ) return 1.; float nl = - dot( N, ez ) / mz, nz = min( - nl, -.10 ), sch = smoothstep( .18, .09, nl ), h0 = floor( c.x * NZ ) / NZ; vec2 g = - vec2( dot( N, ex ) / sc.x, dot( N, ey ) / sc.y ) / nz, rand = vec2( h0 + 2. / ( NZ * maat.x ), h0 + 1. / NZ - 2. / ( NZ * maat.x ) );
	#ifdef LAKLAAG
	sch = smoothstep( .45, .22, nl );   // voertuig: veel delen vlak bij elkaar, dus eerder smal
	#endif
	float ig = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) ), a0 = ig * 6.2831853, af = 0.;
	for ( int j = 0; j < 6; j ++ ) { float r = max( .017 * ZD[ j + 1 ], tm * 1.4 ) * sqrt( fract( ig * 5.3 + float( j ) * .618 ) ); r = mix( r, min( r, tm * 1.5 ), sch ); float a = a0 + float( j ) * 2.39996; af += ( 1. - zonTap( m, c, vec2( cos( a ), sin( a ) ) * r, sc, g, ZD[ j ] + r * .4, mz, rand ) ) * ( ZD[ j + 1 ] - ZD[ j ] ); }
	// buurpixels zoeken met een andere draai: vond er een iets, dan rekenen ze alle vier; daarna het gemiddelde. Zo geen losse stipjes in licht dat door bladeren valt
	af = max( af, max( abs( dFdx( af ) ), abs( dFdy( af ) ) ) ); float uit = 1.;
	if ( af >= .002 ) { float R = max( .017 * min( af, 45. ), tm * 1.15 ), s = 0., n = 0.; R = mix( R, min( R, tm * 1.5 ), sch );   // de zon scheert langs het vlak: smal houden
	for ( int k = 0; k < 20; k ++ ) { if ( float( k ) >= uZa ) break; float r = R * sqrt( ( float( k ) + .5 ) / uZa ), a = a0 + float( k ) * 2.39996; s += zonTap( m, c, vec2( cos( a ), sin( a ) ) * r, sc, g, r * .15, mz, rand ); n += 1.; }
	uit = s / n; }
	vec2 q = 1. - 2. * mod( floor( gl_FragCoord.xy ), 2. ); uit += .5 * dFdx( uit ) * q.x; uit += .5 * dFdy( uit ) * q.y; return clamp( uit, 0., 1. ); }
#endif
`;
const RONDOM = [['if ( viewDepth >= cascade.x && viewDepth < cascade.y ) {', `float rn = 0.; if ( uZonR > .5 ) { vec3 zq = ( sunShadowMatrix[ cascadeOffset + i ] * shadowWorldPosition ).xyz; float zu = zq.x * float( SUN_LIGHT_CASCADES ) - float( i ); rn = zq.z > 0. && zq.z < 1. ? min( min( zu, 1. - zu ), min( zq.y, 1. - zq.y ) ) : - 1.; }
				if ( uZonR > .5 ? rn > .012 : viewDepth >= cascade.x && viewDepth < cascade.y ) {`], ['smoothstep( cascade.z, cascade.y, viewDepth ) );', 'uZonR > .5 ? smoothstep( .06, .012, rn ) : smoothstep( cascade.z, cascade.y, viewDepth ) );']];
for (const [a] of RONDOM) if (!T.ShaderChunk.shadowmap_pars_fragment.includes(a)) throw new Error('schaduwzones: shader van three is veranderd');
const ZON = RONDOM.reduce((s, [a, b]) => s.replace(a, b), T.ShaderChunk.shadowmap_pars_fragment).replace('float getSunShadow(', 'uniform float uZonR;\n' + ZACHT + '\n\t\tfloat getSunShadow(').replace('vSunShadowWorldNormal * sunLightShadow.shadowNormalBias', 'vSunShadowWorldNormal * ( sunLightShadow.shadowNormalBias + BINNENWAND )').replace('float cascadeShadow = getShadow(', `float cascadeShadow;
					#ifdef ZACHT_
					if ( uZa > .5 ) cascadeShadow = mix( 1., zachteZon( shadowMap, sunLightShadow.shadowMapSize, sunLightShadow.shadowBias, sunShadowMatrix[ cascadeOffset + i ], shadowWorldPosition ), sunLightShadow.shadowIntensity ); else
					#endif
					cascadeShadow = getShadow(`);

/** Licht in een garage of wasstraat, voor alles wat erin rijdt of loopt. uHalM: wereld -> hal (x van de weg af, y omhoog, z achteruit), uHalB: wanden links en rechts, plafond, soort (1 garage, 2 wasstraat),
    uHalL: licht van de lampen en in w of er een hal in de buurt is, uHalD: voordeur en achterdeur open, daglicht, helderheid van een lamp, uHalS: daglicht, uHalT: licht uit zes richtingen op vier plekken langs de rijbaan en in de put */
const HAL = /* glsl */`
uniform mat4 uHalM; uniform vec4 uHalB, uHalL, uHalD, uHalT[ 30 ]; uniform vec3 uHalS;
float halIn( vec3 P ) { if ( uHalL.w <= 0. ) return 0.; vec3 p = ( uHalM * vec4( P, 1. ) ).xyz; return uHalL.w * smoothstep( 16.6, 14.9, abs( p.z ) ) * smoothstep( uHalB.x - .25, uHalB.x + .05, p.x ) * smoothstep( uHalB.y + .25, uHalB.y - .05, p.x ) * smoothstep( uHalB.z + .4, uHalB.z, p.y ); }
vec3 halLaag( vec4 e ) { return uHalL.rgb * e.x + uHalS * ( e.y * uHalD.z + e.z * uHalD.x + e.w * uHalD.y ); }
vec4 halRij( int i, vec3 q, ivec3 s ) { i *= 6; return q.x * uHalT[ i + s.x ] + q.y * uHalT[ i + s.y ] + q.z * uHalT[ i + s.z ]; }
/** licht van alle kanten op een punt met normaal N, gedeeld door pi */
vec3 halE( vec3 P, vec3 N ) { vec3 p = ( uHalM * vec4( P, 1. ) ).xyz, n = normalize( mat3( uHalM ) * N ), q = n * n; ivec3 s = ivec3( n.x > 0. ? 0 : 1, n.y > 0. ? 2 : 3, n.z < 0. ? 4 : 5 ); if ( p.y < - .06 && uHalB.w < 1.5 ) return halLaag( halRij( 4, q, s ) ); float h = clamp( ( 12. - p.z ) / 8., 0., 2.999 ), pt = uHalB.w > 1.5 ? 0. : smoothstep( 1.55, .35, abs( p.x + 4.5 ) ) * smoothstep( 1.9, .25, p.y ) * smoothstep( - 8.1, - 6.6, p.z ) * smoothstep( 8.8, 7.2, p.z ) * max( 0., .2 - .8 * n.y ); /* licht uit de put tegen de onderkant */ int i = int( h ); return halLaag( mix( halRij( i, q, s ), halRij( i + 1, q, s ), h - float( i ) ) ) + uHalL.rgb * 2.2 * pt; }
/** hoe ver een straal in de hal gaat */
float halT( vec3 p, vec3 d ) { vec3 lo = vec3( uHalB.x, p.y < - .06 ? - 1.55 : 0., - 16. ), hi = vec3( uHalB.y, uHalB.z, 16. ), e = mix( vec3( - 1e-4 ), vec3( 1e-4 ), step( 0., d ) ), t = ( mix( lo, hi, step( 0., d ) ) - p ) / ( abs( d.x ) < 1e-4 || abs( d.y ) < 1e-4 || abs( d.z ) < 1e-4 ? d + e : d ); return max( min( t.x, min( t.y, t.z ) ), 0. ); }
float halStreep( float x, float w, float b ) { float r = max( w, b ); return min( 1., w / b ) * smoothstep( r * 1.35, r * .55, abs( x ) ); }
/** wat je in de hal weerspiegeld ziet: lampen, ramen, open deuren, wanden en vloer. ro = ruwheid, buiten = wat de lucht in die richting geeft */
vec3 halR( vec3 P, vec3 D, float ro, vec3 buiten ) {
	vec3 p = ( uHalM * vec4( P, 1. ) ).xyz, d = normalize( mat3( uHalM ) * D ); float t = halT( p, d ), b = .02 + t * ro * ro * .8; vec3 q = p + d * t, c; bool was = uHalB.w > 1.5; float led = uHalD.w;
	if ( q.y > uHalB.z - .02 ) { c = halLaag( vec4( .32, .022, .01, .01 ) ) * .66;
		if ( ! was ) { float tl = ( 6.25 - p.y ) / max( d.y, 1e-3 ); vec3 k = p + d * max( tl, 0. ); vec4 l = abs( k.x - vec4( - 7.35, - 2.2, 3., 7. ) ); float g = abs( fract( ( - k.z + 14.6 ) / 2.655 + .5 ) - .5 ) * 2.655; c += uHalL.rgb * led * halStreep( min( min( l.x, l.y ), min( l.z, l.w ) ), .0675, b ) * mix( smoothstep( .74 + b, .74 - b, g ), .557, smoothstep( .4, 1.4, b ) ); c = mix( c, uHalS * .42 * uHalD.z * 1.6, smoothstep( 1. + b, max( 1. - b, 0. ), abs( q.x ) ) * smoothstep( 12.4 + b, 12.4 - b, abs( q.z ) ) ); } }
	else if ( q.y < .02 ) c = halLaag( vec4( 1., .062, .05, .05 ) ) * ( was ? .20 : .40 );
	else if ( abs( q.z ) > 15.98 ) { float o = d.z < 0. ? uHalD.x : uHalD.y; c = halLaag( vec4( .41, .024, .02, .02 ) ) * .74; c = mix( c, buiten, smoothstep( 2.5 + b, max( 2.5 - b, 0. ), abs( q.x + 4.5 ) ) * smoothstep( 4.8 * o + b, 4.8 * o - b, q.y ) * step( .01, o ) ); }
	else { c = halLaag( vec4( .41, .024, .02, .02 ) ) * .74; if ( was ) { float g = abs( fract( ( - q.z + 13.6 ) / 2.72 + .5 ) - .5 ) * 2.72; c += uHalL.rgb * led * ( halStreep( q.y - 2.35, .0375, b ) + halStreep( q.y - 5.45, .0375, b ) ) * mix( smoothstep( .76 + b, .76 - b, g ), .559, smoothstep( .4, 1.4, b ) ); } else if ( d.x < 0. ) { float u = abs( abs( abs( q.z ) - 5.28 ) - 2.64 ); c = mix( c, buiten * .85, smoothstep( 2.09 + b, 2.09 - b, u ) * smoothstep( 1.6 + b, 1.6 - b, abs( q.y - 2.75 ) ) * uHalD.z ); } }
	return c; }
/** licht uit een richting, uitgesmeerd over een halve bol: buiten de lucht, binnen de hal */
vec3 halLucht( vec3 P, vec3 d ) { vec3 a = textureLod( envMap, envMapRotation * d, ENVMAP_MAX_LOD ).rgb * envMapIntensity; float h = halIn( P ); return h > 0. ? mix( a, halE( P, d ), h ) : a; }
`;
const IBL = T.ShaderChunk.envmap_physical_pars_fragment.replace('return PI * envMapColor.rgb * envMapIntensity;', `vec3 I_ = PI * envMapColor.rgb * envMapIntensity;
			#ifdef HALZELF
			return mix( I_, PI * gHalE, gBin );
			#else
			float h_ = halIn( vWP ); return h_ > 0. ? mix( I_, PI * halE( vWP, worldNormal ), h_ ) : I_;
			#endif`).replace(/(vec4 envMapColor = textureLod\( envMap, envMapRotation \* reflectVec, roughnessToMip\( roughness \) \);\s*)return envMapColor\.rgb \* envMapIntensity;/, `$1vec3 R_ = envMapColor.rgb * envMapIntensity;
			#ifdef HALZELF
			float h_ = gBin;
			#else
			float h_ = halIn( vWP );
			#endif
			if ( h_ > 0. ) R_ = mix( R_, halR( vWP, reflectVec, roughness, R_ ), h_ ); return R_;`);
if (!IBL.includes('gHalE') || !IBL.includes('halR( vWP')) throw new Error('hallicht: shader van three is veranderd');
/** spiegeling van de echte omgeving in lak en ruiten. De straal stopt op de weg of bij een bol van 30 meter, zo klopt het beeld ook naast de plek waar het is opgenomen */
const SPIEGEL = /* glsl */`
uniform samplerCube uOmr; uniform vec3 uOmQ[ 6 ], uOmP;
vec3 omring( vec3 d, float ro, vec3 lucht ) {
	if ( uOmP.x <= 0. ) return lucht; vec3 a = abs( d ); int z = a.x > a.y && a.x > a.z ? ( d.x > 0. ? 0 : 1 ) : a.y > a.z ? ( d.y > 0. ? 2 : 3 ) : ( d.z > 0. ? 4 : 5 );
	vec3 p = vWP - uOmQ[ z ]; float l = length( p ), k = uOmP.x * smoothstep( .70, .40, ro ) * smoothstep( 85., 50., l ); if ( k <= .002 ) return lucht;
	float R = max( 30., l + 14. ), b = dot( p, d ), t = sqrt( max( b * b - l * l + R * R, 1. ) ) - b; if ( d.y < -.001 ) t = min( t, max( vWP.y - uOmP.y, .04 ) / - d.y ); if ( halIn( vWP ) > .5 ) t = halT( ( uHalM * vec4( vWP, 1. ) ).xyz, normalize( mat3( uHalM ) * d ) );
	return mix( lucht, textureLod( uOmr, p + d * t, log2( max( 1., 1.3 * uOmP.z * ro * ro ) ) ).rgb, k );
}
` + IBL.replace('return R_;', 'return omring( reflectVec, roughness, R_ );');
if (!SPIEGEL.includes('return omring(')) throw new Error('spiegeling: shader van three is veranderd');

/** MeshStandardMaterial met eigen oppervlak. o: vh/v/vn (vertex), fh/f (fragment), fl (functies die het licht nodig hebben), u (uniforms), hal (kan binnen in de garage komen), pull (naar de camera trekken) */
export function surface(o, params = {}) {
  const m = new T.MeshStandardMaterial({ roughness: 1, metalness: 0, ...params }); m.defines = { ...(m.defines || {}), ...(o.def || {}), ...(o.hal || o.def?.LAKLAAG ? { HALLICHT: 1 } : {}) };
  m.onBeforeCompile = s => {
    for (const k in U) s.uniforms[k] = U[k]; for (const k in o.u || {}) s.uniforms[k] = o.u[k]; m.userData.shader = s;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vWP; uniform float uT; uniform vec2 uWind;\n${o.vh || ''}`).replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${o.vn || ''}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${o.v || ''}`)
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n' + (o.sv || '')).replace('#include <project_vertex>', `#include <project_vertex>\n{ vec4 q = vec4( transformed, 1. );\n#ifdef USE_INSTANCING\nq = instanceMatrix * q;\n#endif\n#ifdef USE_BATCHING\nq = batchingMatrix * q;\n#endif\nvWP = ( modelMatrix * q ).xyz; }\n${o.pull ? `mvPosition.xyz *= 1. - ( ${o.pull} ); gl_Position = projectionMatrix * mvPosition;` : ''}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${HEAD}\n${o.fh || ''}`).replace('#include <map_fragment>', o.f || '').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = gMetal;')
      .replace('#include <normal_fragment_maps>', o.keepN ? '' : 'normal = normalize( ( viewMatrix * vec4( gN, 0. ) ).xyz ); nonPerturbedNormal = normal;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += gEm;').replace('#include <lights_fragment_begin>', LB + '\n' + BEAM).replace('#include <shadowmap_pars_fragment>', ZON + (o.fl ? '\n' + o.fl : ''))
      .replace('#include <aomap_fragment>', AO).replace('#include <opaque_fragment>', o.blend ? 'gl_FragColor = vec4( outgoingLight, diffuseColor.a );' : 'gl_FragColor = vec4( min( outgoingLight, vec3( 900. ) ), gRefl );');
    if (m.defines.HALLICHT) s.fragmentShader = s.fragmentShader.replace('#include <envmap_physical_pars_fragment>', HAL + (m.defines.LAKLAAG ? SPIEGEL : IBL));
    // smalle randjes: waarden aflezen binnen het vlak zelf en niet ernaast, anders glinsteren naden en kieren
    if (o.randen) { const vol = t => t.replace(/^[ \t]*#include +<([\w./]+)>/gm, (m, k) => T.ShaderChunk[k] === undefined ? m : vol(T.ShaderChunk[k])); for (const k of ['vertexShader', 'fragmentShader']) s[k] = vol(s[k]).replace(/\bvarying\s+/g, 'centroid varying '); }
  };
  m.customProgramCacheKey = () => o.key; return m;
}
/** doorzichtig, zonder de spiegelkaart in de alfa te overschrijven */
export const glassy = m => { m.transparent = true; m.blending = T.CustomBlending; m.blendSrc = T.SrcAlphaFactor; m.blendDst = T.OneMinusSrcAlphaFactor; m.blendSrcAlpha = T.ZeroFactor; m.blendDstAlpha = T.OneFactor; m.depthWrite = false; return m; };
export const additive = m => { m.transparent = true; m.blending = T.CustomBlending; m.blendSrc = T.SrcAlphaFactor; m.blendDst = T.OneFactor; m.blendSrcAlpha = T.ZeroFactor; m.blendDstAlpha = T.OneFactor; m.depthWrite = false; return m; };

export const ARR = `uniform highp sampler2DArray uC, uN;\nvec3 tC(vec2 u, float l) { return texture(uC, vec3(u, l)).rgb; }\nvec3 tN(vec2 u, float l) { return texture(uN, vec3(u, l)).rgb; }\n`;
export const own = (u, f) => { const m = f(u); m.userData.u = u; return m; };
// ---------- beton, staal, borden en overige vaste dingen ----------
const TRI = `vec2 tri(vec3 p, vec3 n) { vec3 a = abs(n); return a.y > .6 ? p.xz : a.x > a.z ? vec2(p.z, p.y) : vec2(p.x, p.y); }\n`;
// ---------- beton, staal, borden en overige vaste dingen: de soort staat in m ----------
const VAST = /* glsl */`
  vec3 n = normalize(vNo), c = vCo.rgb * vCo.rgb; 
#ifdef LOSSTUK
  vec2 p = tri(vL, normalize(vNl)) + vZa;
#else
  vec2 p = tri(vL, n);
#endif
  float m = floor(vM + .5), dt = texture2D(uNoise, p / 8.).r, fi = texture2D(uNoise, p / 2.).g; gAO = vCo.a; gN = n; gRough = .85; float drip = texture2D(uNoise, vec2(p.x / 3., p.y / 26.)).b; bool top = n.y > .6; float wet = top ? 1. : .55;
#ifdef HALZELF
  wet *= 1. - vBi;
#endif

${HALVAST}  if (m < .5) { vec3 t = tC(p / 4., 5.); c *= t * 2.1 * mix(1., .72 + .4 * drip, top ? 0. : .8); vec3 b = tN(p / 4., 5.); gN = normalize(n + (b.x - .5) * .3 * vec3(n.z, 0., -n.x)); }
  else if (m < 1.5) { c *= .60 + .22 * dt; gMetal = .55; gRough = .48 + .2 * fi; } // verzinkt staal, dof geworden
  else if (m < 2.5) { gEm = c * uLamp * 26.; gRough = .3; }
  else if (m < 3.5) { gMetal = .55; gRough = .07; c = mix(vec3(.10, .13, .15), c, .5); }
  else if (m < 4.5) { gEm = c * 5.; }
  else if (m < 5.5) { c *= tC(p / 2., 7.) * 1.6; gRough = .7; }
  else if (m < 6.5) { c *= .75 + .5 * tC(p / 3., 5.).r * 1.6; gRough = .9; }
  else if (m < 7.5) { vec2 q = fract(p / vec2(.6, .3)); float j = step(.03, q.x) * step(.05, q.y); c *= mix(.75, 1., mix(1., j, smoothstep(.2, .04, fwidth(p.x)))) * (.8 + .3 * dt); gRough = .35; gEm = c * .045; wet = 0.; }
  else if (m < 8.5) { c *= tC(p / 4., 1.).r * 5.; }
  else if (m < 9.5) { float w = top ? 1. : .86 + .14 * sin(p.x * 6.283 / .28) * smoothstep(.16, .03, fwidth(p.x)); c *= w * (.88 + .18 * drip); gRough = .5; gMetal = .15; }
  else if (m < 10.5) { gRough = .4; gEm = c * uHC.x * .12; }
  else if (m < 11.5) { Mat t = asfalt(vec2(p.x, -p.y), 0.); c = t.c; gRough = t.r; gN = normalize(n + vec3(t.n.x, 0., t.n.y) * .7); }
  else if (m < 12.5) { // stelconplaten: betonplaten van twee bij twee meter met een stalen rand
    vec2 g = floor(p / 2.), q = abs(fract(p / 2.) - .5) * 2.; float h1 = h21(g), h2 = h21(g + 17.), e = max(q.x, q.y), fw = max(fwidth(e), .004), ver = smoothstep(.12, .02, fwidth(p.x)); vec2 r = h1 < .25 ? p : h1 < .5 ? vec2(-p.y, p.x) : h1 < .75 ? -p : vec2(p.y, -p.x); Mat t = haal(2., r / 2.6 + h2 * 7.); { vec3 g_ = texture(uC, vec3(r / 2.6, 2.), 9.).rgb; t.c = g_ * pow(t.c / g_, vec3(.55)); t.c = mix(vec3(dot(t.c, vec3(.34))), t.c, .35); } float vuil = texture2D(uNoise, p / 19.).g, vl = texture2D(uNoise, p / 5.3).r;
    c = t.c * mix(vec3(.50, .49, .465), vec3(.66, .645, .61), h2 * .6 + dt * .4) * (1. - .20 * smoothstep(.55, .85, vuil)) * (1. - .10 * smoothstep(.62, .78, vl)); float rand = smoothstep(.965 - fw, .965 + fw, e), voeg = smoothstep(.985 - fw, .985 + fw, e); c = mix(c, c * vec3(.62, .50, .42), rand * .75 * max(ver, .3)); c = mix(c, vec3(.035, .032, .028), voeg * max(ver, .25)); c *= 1. - .16 * smoothstep(.80, .97, e); gRough = mix(t.r * .5 + .42, .62, rand); gN = normalize(n + vec3(t.n.x, 0., t.n.y) * .55 * ver); }
  else if (m < 13.5) { float w = top ? .9 : .82 + .18 * sign(sin(p.x * 6.283 / .28)) * smoothstep(.16, .03, fwidth(p.x)); c *= w * (.8 + .3 * drip); gRough = .55; gMetal = .1; }
  else if (m < 14.5) { float a = atan(n.z, n.x); c *= .55 + .7 * h21(vec2(floor(a * 24.), floor(vL.y * 16. + uT * 3.))); gRough = 1.; }
  else if (m < 16.5) { float q = fract(p.x / 1.25), nw = fwidth(p.x) / 1.25, naad = m > 15.5 || top ? 0. : (1. - smoothstep(.004, .006 + nw * 1.5, min(q, 1. - q))) * smoothstep(.22, .04, nw); c *= (.965 + .07 * dt) * (1. - .45 * naad) * (top ? 1. : .93 + .10 * drip); gRough = .34; } // gelakt plaatwerk, 15 met naden
  else if (m < 17.5) { float a = abs(n.y) < .5 ? smoothstep(.30, .10, abs(fract(p.y / .047) - .5)) * smoothstep(.02, .006, fwidth(p.y)) : 0.; c *= (.85 + .4 * fi) * (1. - .55 * a); gRough = .82; gSpec = .5; } // rubber met groeven
  else if (m < 18.5) { // cassettes van een geluidsscherm: liggende ribben, om de halve meter een naad en van dichtbij gaatjes
    float fy = fwidth(p.y), fx = fwidth(p.x), r = fract(p.y / .125), ver = smoothstep(.07, .02, fy), rij = floor(p.y / .5), nd = abs(p.y - .5 * floor(p.y / .5 + .5)), dg = smoothstep(.0042, .0014, max(fx, fy)); float gat = 1. - smoothstep(.20, .30, length(fract(p / .012) - .5));
    c *= (.92 + .13 * h21(vec2(rij, 3.))) * mix(.80, 1. - .72 * gat, dg) * (.84 + .24 * drip) * (.94 + .10 * dt); c *= 1. - .34 * ver * smoothstep(.12, 0., min(r, 1. - r)); c *= 1. - .55 * (1. - smoothstep(.005, .009 + fy, nd)) * smoothstep(.20, .05, fy); gN = normalize(n + vec3(0., (r - .5) * .85 * ver, 0.)); gRough = .52; }
  else if (m > 21.5 && m < 22.5) { c *= .93 + .12 * dt; gRough = .42 + .14 * fi; gSpec = .8; } // kunststof
  else if (m > 20.5) { // hout, met de nerf langs y (21), x (32) of z (33)
#ifdef LOSSTUK
    vec3 q = m < 21.5 ? vL.yxz : m < 32.5 ? vL.xyz : vL.zyx; float s = q.y + q.z * 1.3 + vZa * 3.; float n1 = texture2D(uNoise, vec2(q.x * .22 + vZa, s * 2.6)).r, n2 = texture2D(uNoise, vec2(q.x * .6 + vZa * 2., s * 9.)).g, n3 = texture2D(uNoise, vec2(q.x * .35, s * 1.1 + vZa)).b, ver = smoothstep(.02, .004, fwidth(s)), grijs = smoothstep(.35, .75, n3) * (top ? .85 : .45);
    c *= mix(1., (.55 + .65 * n1) * (.72 + .5 * n2), .35 + .65 * ver); c = mix(c, vec3(dot(c, vec3(.36, .42, .16))) * vec3(1.06, 1.03, .98) * 1.12, grijs); c *= 1. - .5 * smoothstep(.80, .92, n2) * ver; gRough = .80; gSpec = .55;
#endif
  }
  else if (m > 19.5) { vec2 g = fract(p / .012) - .5; float ver = smoothstep(.006, .0015, fwidth(p.x) + fwidth(p.y)); gN = normalize(n + (vec3(n.z, 0., -n.x) * g.x + vec3(0., g.y, 0.)) * .7 * ver); c *= mix(1., .55 + 1.1 * smoothstep(.5, .1, length(g)), ver); gRough = .13; } // lens van een verkeerslicht: gekleurd glas met fijne ribbels
  else { // houtvezelbeton met staande golven
    float fx = fwidth(p.x), ver = smoothstep(.07, .02, fx), a = p.x * 6.283 / .16; vec3 zij = vec3(n.z, 0., -n.x); c *= (1. + .20 * sin(a) * ver) * (.62 + .75 * fi) * (.82 + .28 * drip) * (.9 + .2 * dt); gN = normalize(n - zij * cos(a) * .45 * ver * (top ? 0. : 1.)); gRough = .96; gSpec = .3; }
  if (top && m > 10.5 && m < 12.5) { float pd = smoothstep(.62, .76, texture2D(uNoise, p / 31.).g + .1 * dt); wetten(c, .8, pd); } else if (wet > 0.) { c *= mix(1., m > 14.5 ? .92 : top ? .62 : .80, uWx.x * (1. - gMetal)); gRough = mix(gRough, gRough * .6, uWx.x); }
  diffuseColor.rgb = c;`;
/** BASIS = foto-scans van de ondergrond, uit grondmat.js */
export const solidMat = BASIS => surface({ key: 'solid', vh: 'attribute vec4 col; attribute float m; varying vec4 vCo; varying vec3 vNo; varying vec3 vL; flat varying float vM;', v: 'vCo = col; vNo = objectNormal; vL = position; vM = m;', fh: ARR + TRI + BASIS + 'varying vec4 vCo; varying vec3 vNo; varying vec3 vL; flat varying float vM;', f: VAST });
/** losse straatspullen: veel exemplaren van hetzelfde model. mk = soort en kleurvak, iK1-3 = de kleuren van dit exemplaar (de alfa van iK1 is een loting) */
const STUK = 'attribute vec4 col; attribute vec2 mk; attribute vec4 iK1, iK2, iK3; varying vec4 vCo; varying vec3 vNo, vNl, vL; flat varying float vM, vZa;', STUKV = 'vCo = col; if (mk.y > .5) vCo.rgb *= 1.275 * (mk.y < 1.5 ? iK1.rgb : mk.y < 2.5 ? iK2.rgb : iK3.rgb); vNl = objectNormal; vNo = mat3(instanceMatrix) * objectNormal; vL = position; vM = mk.x; vZa = iK1.a * 7.;', STUKF = 'varying vec4 vCo; varying vec3 vNo, vNl, vL; flat varying float vM, vZa;';
export const stukMat = (BASIS, hal) => surface({ key: 'stuk' + (hal ? 'H' : ''), hal: 1, def: { LOSSTUK: 1, ...(hal ? { HALDEEL: 1 } : {}) }, vh: STUK, v: STUKV, fh: ARR + TRI + BASIS + STUKF, f: VAST });
/** garage of wasstraat: vast gebouw met licht dat vooraf is uitgerekend. u: uLiS (schaal van dat licht), uK1 en uK2 (kleur van de gevel en de band) */
export const halMat = (BASIS, u) => surface({ key: 'hal', u, hal: 1, def: { HALDEEL: 1, HALZELF: 1 }, vh: HV, v: HVV, fh: ARR + TRI + BASIS + HVF, f: VAST + HVN });
/** ruit van een bushokje: een beetje groen, met krassen en vuil onderaan */
export const stukGlas = () => { const m = glassy(surface({ key: 'stukglas', def: { LOSSTUK: 1 }, vh: STUK, v: STUKV, fh: STUKF, blend: true, f: /* glsl */`
  vec3 n = normalize(vNo); gN = gl_FrontFacing ? n : -n; vec2 q = vec2(vL.x + vL.z, vL.y); float st = texture2D(uNoise, q / 2.3 + vZa).r * .5 + texture2D(uNoise, vec2(q.x * 1.7, q.y / 7.)).b * .5, vuil = smoothstep(.75, .10, q.y) * .07; gRough = .035 + .07 * st * st; gAO = vCo.a;
  float al = .06 + .07 * st * st + vuil; diffuseColor = vec4(vCo.rgb * vCo.rgb * (.006 + .022 * st * st + vuil * .22), al);` }, { side: T.DoubleSide })); m.blendSrc = T.OneFactor; return m; };
/** affiches achter glas, 's avonds van binnenuit verlicht. iP = nummer van de affiche */
export const posterMat = (kolom, rijen) => own({ uMap: { value: null } }, u => surface({ key: 'poster', u, vh: 'attribute float iP; varying vec2 vS;', v: `vS = (vec2(mod(iP, ${kolom}.), floor(iP / ${kolom}.)) + vec2(uv.x, 1. - uv.y)) / vec2(${kolom}., ${rijen}.);`, fh: 'uniform sampler2D uMap; varying vec2 vS;', keepN: true, f: 'vec3 c = texture2D(uMap, vS).rgb; diffuseColor.rgb = c * .72; gRough = .10; gEm = c * uWx.w * 1.15;' }));

/** ruiten in geluidsschermen: doorzichtig, met dunne liggende draden zodat vogels ze zien */
export const glasMat = () => { const m = glassy(surface({ key: 'glas', vh: 'attribute vec4 col; varying vec4 vCo; varying vec3 vNo; varying vec3 vL;', v: 'vCo = col; vNo = objectNormal; vL = position;', fh: 'varying vec4 vCo; varying vec3 vNo; varying vec3 vL;', blend: true, f: /* glsl */`
  vec3 n = normalize(vNo); gN = gl_FrontFacing ? n : -n; float fy = fwidth(vL.y), dr = mix(.07, 1. - smoothstep(.0011, .0018 + fy, abs(fract(vL.y / .03) - .5) * .03), smoothstep(.012, .004, fy)), st = texture2D(uNoise, vec2(vL.x + vL.z, vL.y) / 3.).r * .5 + texture2D(uNoise, vec2((vL.x + vL.z) / 2., vL.y / 19.)).b * .5; gRough = .05; gAO = vCo.a;
  float al = mix(.09 + .10 * st * st, .92, dr); diffuseColor = vec4(mix(vCo.rgb * vCo.rgb * (.03 + .10 * st * st), vec3(.012), dr), al);` }, { side: T.DoubleSide })); m.blendSrc = T.OneFactor; return m; };
// ---------- borden ----------
export const signMat = () => own({ uMap: { value: null } }, u => surface({ key: 'sign', u, vh: 'attribute vec3 suv; varying vec3 vS;', v: 'vS = suv;', fh: 'uniform sampler2D uMap; varying vec3 vS;', keepN: true, f: /* glsl */`
  vec4 c = texture2D(uMap, vS.xy); if (c.a < .5) discard; diffuseColor.rgb = c.rgb; gRough = .45; gMetal = 0.; if (vS.z > .5) gEm = c.rgb * uWx.w * .85; else if (vS.z > -.5) { float d = length(uHP - vWP); vec3 v = normalize(vWP - uHP); gEm = c.rgb * (uHC.x * .5 * smoothstep(.5, .95, dot(v, uHD)) * 60. / (60. + d) + uLamp * .12); }` }));
// ---------- draden ----------
export const wireMat = () => { const m = new T.LineBasicMaterial({ color: 0x101214 }); glassy(m); m.opacity = .55; return m; };
// ---------- windmolenrotor ----------
export function rotorGeo() { const P = [], N = [], I = []; for (let b = 0; b < 3; b++) { const a = b * Math.PI * 2 / 3, c = Math.cos(a), s = Math.sin(a), R = (x, y, z) => [x * c - y * s, x * s + y * c, z]; const S = [[.0, .035, .035], [.08, .055, .02], [.22, .075, .012], [.55, .045, .006], [1, .008, .002]]; for (let i = 0; i < 4; i++) for (const f of [1, -1]) { const [y0, w0, t0] = S[i], [y1, w1, t1] = S[i + 1], k = P.length / 3; const v = [[-w0 * .35, y0, 0], [0, y0, f * t0], [w0 * .65, y0, 0], [-w1 * .35, y1, 0], [0, y1, f * t1], [w1 * .65, y1, 0]]; for (const p of v) { P.push(...R(...p)); N.push(...R(0, 0, f)); } for (const [p, q, r, t] of [[0, 1, 4, 3], [1, 2, 5, 4]]) f > 0 ? I.push(k + p, k + q, k + r, k + p, k + r, k + t) : I.push(k + p, k + r, k + q, k + p, k + t, k + r); } }
  const g = new T.InstancedBufferGeometry(), box = new T.CylinderGeometry(.045, .05, .22, 10).rotateX(Math.PI / 2).translate(0, 0, -.09), o = P.length / 3; P.push(...box.attributes.position.array); N.push(...box.attributes.normal.array); for (const i of box.index.array) I.push(i + o); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setIndex(I); return g; }
export const rotorMat = () => surface({ key: 'rotor', vh: 'attribute vec3 tP; attribute vec3 tQ; varying vec3 vNo;', vn: `float ro_ = uT * (14. / (tQ.x + 8.)) * 1.5 + tQ.y * 9., cr = cos(ro_), sr = sin(ro_), ya = atan(uWind.x, uWind.y), cy = cos(ya), sy = sin(ya); bool nac = length(position.xy) < .062 && position.z < .05; { vec3 n = normal; if (!nac) n.xy = mat2(cr, sr, -sr, cr) * n.xy; objectNormal = vec3(cy * n.x + sy * n.z, n.y, -sy * n.x + cy * n.z); vNo = objectNormal; }`, v: `{ vec3 p = position; if (!nac) p.xy = mat2(cr, sr, -sr, cr) * p.xy; p *= tQ.x; p.z += tQ.x * .06; transformed = tP + vec3(cy * p.x + sy * p.z, p.y, -sy * p.x + cy * p.z); }`, fh: 'varying vec3 vNo;', f: 'gN = normalize(vNo); if (!gl_FrontFacing) gN = -gN; gRough = .5; diffuseColor.rgb = vec3(.72, .73, .73);' }, { side: T.DoubleSide });

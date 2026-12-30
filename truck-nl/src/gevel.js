// Gevels en daken. Metselwerk en dakpannen worden steen voor steen uitgerekend op echte maten (waalformaat, lagen van 6,25 cm,
// kruis-, halfsteens- en wildverband), zodat elke laag en elke voeg op elke afstand scherp blijft. Stuc, hout, beton en riet komen uit scans.
// Ramen, deuren en balkons worden per beeldpunt uitgerekend: het kozijn ligt echt dieper in de muur, de zon werpt schaduw in de
// dagkant en achter het glas zit een kamer.
import * as T from 'three';
import { surface } from './materials.js';
import { G } from './huis.js';
import { letter, LETTER } from './stickers.js';

/** lagen die uit een scan komen, met breedte en hoogte in meters */
const SCAN = ['stuc', 'hout', 'beton', 'riet'], MAAT = [[3, 1.5], [4.64, 2.32], [4, 2], [2.5, 1.721]];
const TX = { uGc: { value: null }, uGn: { value: null }, uNaam: { value: null } };
/** baksteen per soort: gewone, donkere en lichte steen */
export const ST = [[.300, .112, .066], [.185, .070, .050], [.385, .170, .098], [.415, .172, .088], [.310, .120, .066], [.480, .235, .130], [.245, .118, .084], [.140, .078, .068], [.325, .172, .118], [.470, .345, .200], [.375, .262, .148], [.555, .435, .275], [.165, .098, .064], [.102, .064, .046], [.225, .138, .088], [.078, .060, .057], [.045, .038, .040], [.122, .090, .078], [.275, .218, .166], [.165, .128, .102], [.372, .306, .238]];
// ---------- gaten ----------
const { floor, sin, max, min } = Math, mod = (a, b) => a - b * floor(a / b), fr = v => v - floor(v), h21 = (x, y) => { let a = fr(x * .1031), b = fr(y * .1030), c = fr(x * .0973); const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33); a += d; b += d; c += d; return fr((a + b) * c); };
/** gaten in muren, voor het beeld: midden en halve breedte; richting langs de muur, hoogte en zaad; diepte */
export const MAXGAT = 6, GAT = { uGk: { value: 0 }, uGa: { value: Array.from({ length: MAXGAT }, () => new T.Vector4()) }, uGb: { value: Array.from({ length: MAXGAT }, () => new T.Vector4()) }, uGd: { value: Array.from({ length: MAXGAT }, () => new T.Vector4()) } };
/** Rand van een gat: onder 1 is de muur weg. t = langs de muur vanaf het midden, y = hoogte, l = halve breedte, H = hoogte van het gat, z = zaad */
export const gatrand = (t, y, l, H, z) => { y = max(y, 0); const f = min(y / H, 1), e = l * (1.04 - .12 * f) + .09 * sin(y * 2.3 + z) + .06 * sin(y * 5.1 + z * 2.7), h = H * (1 - .10 * t * t / (l * l)) + .11 * sin(t * 2.9 + z * 1.3) + .07 * sin(t * 6.3 + z * 3.1), a = (t / e) ** 2, b = (y / max(h, .1)) ** 2; return a * a * a + b * b * b; };
/** hetzelfde in de grafische kaart */
export const GATRAND = 'float gatrand(float t, float y, float l, float H, float z) { y = max(y, 0.); float f = min(y / H, 1.), e = l * (1.04 - .12 * f) + .09 * sin(y * 2.3 + z) + .06 * sin(y * 5.1 + z * 2.7), h = H * (1. - .10 * t * t / (l * l)) + .11 * sin(t * 2.9 + z * 1.3) + .07 * sin(t * 6.3 + z * 3.1), a = t / e, b = y / max(h, .1); a *= a; b *= b; return a * a * a + b * b * b; }\n';
/** de stenen van een laag tussen a en b, in hetzelfde verband als metsel(): [begin, eind, nummer] */
export function laagstenen(rij, vb, a, b) { const L = []; if (vb === 2) { const o = floor(h21(rij, 7) * 10) * .055; for (let c = floor((a + o) / .55); c * .55 - o < b; c++) { const r = h21(c, rij), m = r < .34 ? .11 : .22, n = r < .67 ? .33 : .44; [[0, m], [m, n], [n, .55]].forEach(([p, q], i) => L.push([c * .55 + p - o, c * .55 + q - o, c * 3 + i])); } } else { const kop = vb === 0 && mod(rij, 2) > .5, s = kop ? .11 : vb === 3 ? .30 : .22, o = kop ? .055 : vb === 0 ? (mod(rij, 4) < 1 ? 0 : .11) : vb === 3 ? .05 * mod(rij * 2, 6) : .11 * mod(rij, 2); for (let i = floor((a + o) / s); i * s - o < b; i++) L.push([i * s - o, (i + 1) * s - o, i]); } return L; }
/** wat er op de winkels staat: acht namen per soort (kleding, dozen en apparaten, schappen, eten en drinken) */
const NAMEN = [['Mode', 'smal'], ['Schoenen', 'strak'], ['De Jurkenkast', 'penseel'], ['Herenmode', 'blok'], ['Tweedehands', 'snel'], ['Kapsalon', 'rond'], ['Stoffenhuis', 'strak'], ['Kinderkleding', 'rond'], ['Avondwinkel', 'smal'], ['Speelgoed', 'rond'], ['Huishoudwinkel', 'strak'], ['Dierenwinkel', 'blok'], ['Elektro', 'snel'], ['Drogisterij', 'strak'], ['Verf en behang', 'smal'], ['Fietsenmaker', 'blok'],
  ['Boekhandel', 'blok'], ['Apotheek', 'strak'], ['Opticien', 'strak'], ['Reisbureau', 'snel'], ['Makelaar', 'smal'], ['Bloemen en planten', 'penseel'], ['Slijterij', 'blok'], ['Telefoonwinkel', 'strak'], ['Eetcafé', 'penseel'], ['Lunchroom', 'rond'], ['Pizzeria', 'penseel'], ['Cafetaria', 'smal'], ['Bakkerij', 'rond'], ['Grillroom', 'blok'], ['IJssalon', 'rond'], ['Koffie en taart', 'penseel']];
/** naamborden: 32 teksten van 1024 bij 128 beeldpunten, twee naast elkaar. Alleen de vorm van de letters; de kleur komt van het bord */
async function naamborden(base) {
  await Promise.all([...new Set(NAMEN.map(n => n[1]))].map(f => letter(f, base).catch(() => {}))); const cv = new OffscreenCanvas(2048, 2048), x = cv.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#000'; x.fillRect(0, 0, 2048, 2048); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'alphabetic';
  NAMEN.forEach(([s, f], i) => { const L = LETTER[f], k = 84 / L[4]; x.save(); x.translate(512 + 1024 * (i % 2), 128 * (i >> 1) + 102); x.font = `${L[2]} ${k}px "${L[1]}", "Overpass", sans-serif`; const b = x.measureText(s).width; if (b > 1000) x.scale(1000 / b, 1000 / b); x.fillText(s, 0, 0); x.restore(); });
  const d = x.getImageData(0, 0, 2048, 2048).data, u = new Uint8Array(2048 * 2048); for (let i = 0; i < u.length; i++) u[i] = d[i * 4]; const t = new T.DataTexture(u, 2048, 2048, T.RedFormat); t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
export async function laadGevels(base, renderer, tick = () => {}) {
  const an = Math.min(8, renderer.capabilities.getMaxAnisotropy()), n = SCAN.length; const arr = async (s, N, srgb) => { const d = new Uint8Array(N * N * 4 * n), cv = new OffscreenCanvas(N, N), cx = cv.getContext('2d', { willReadFrequently: true }); await Promise.all(SCAN.map(async (k, i) => { const b = await createImageBitmap(await (await fetch(`${base}gevel/${k}_${s}.webp`)).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), g = renderer.getContext(), t = g.createTexture(), f = g.createFramebuffer();
    // via de grafische kaart uitlezen: een gewoon canvas maakt donkere hoeken met weinig dekking onnauwkeurig
    g.bindTexture(g.TEXTURE_2D, t); g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, false); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); g.pixelStorei(g.UNPACK_COLORSPACE_CONVERSION_WEBGL, g.NONE); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, b); g.bindFramebuffer(g.FRAMEBUFFER, f); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, t, 0); g.readPixels(0, 0, N, N, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array(d.buffer, i * N * N * 4, N * N * 4)); g.bindFramebuffer(g.FRAMEBUFFER, null); g.deleteFramebuffer(f); g.deleteTexture(t); b.close(); tick(); }));
    renderer.resetState(); const t = new T.DataArrayTexture(d, N, N, n); t.format = T.RGBAFormat; t.wrapS = t.wrapT = T.RepeatWrapping; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.generateMipmaps = true; t.anisotropy = an; if (srgb) t.colorSpace = T.SRGBColorSpace; t.needsUpdate = true; return t; };
  [TX.uGc.value, TX.uGn.value, TX.uNaam.value] = await Promise.all([arr('c', 1024, true), arr('n', 512, false), naamborden(base)]);
}

const VH = 'attribute vec2 u; attribute vec4 op; attribute vec2 rp; attribute vec4 st; attribute vec4 kl; attribute float ex; varying vec3 vNo; varying vec2 vU; flat varying vec4 vO; flat varying vec2 vR; flat varying vec4 vS; flat varying vec4 vC; flat varying float vX;';
const FH = /* glsl */`
uniform highp sampler2DArray uGc, uGn; uniform sampler2D uNaam; varying vec3 vNo; varying vec2 vU; flat varying vec4 vO; flat varying vec2 vR; flat varying vec4 vS; flat varying vec4 vC; flat varying float vX;
const vec2 GM[4] = vec2[4](${MAAT.map(m => `vec2(${m.map(v => v.toFixed(4)).join(', ')})`).join(', ')});
const vec3 KOZ[9] = vec3[9](vec3(.78, .78, .75), vec3(.72, .66, .50), vec3(.022, .055, .038), vec3(.040, .045, .050), vec3(.17, .078, .034), vec3(.36, .37, .37), vec3(.018), vec3(.045, .09, .20), vec3(.50, .51, .52));
const vec3 DORP[4] = vec3[4](vec3(.30, .12, .07), vec3(.42, .41, .39), vec3(.030, .031, .034), vec3(.150, .048, .030)); // raamdorpel: baksteen, natuursteen of beton, zwart en roodbruin geglazuurd
const vec3 DEU[10] = vec3[10](vec3(.018, .055, .034), vec3(.018, .036, .095), vec3(.038, .042, .048), vec3(.70, .70, .67), vec3(.23, .10, .040), vec3(.20, .018, .016), vec3(.24, .25, .26), vec3(.40, .225, .10), vec3(.013), vec3(.16, .22, .18));
float gD(float a, float b, float x) { return clamp((x - a) / max(b - a, 1e-5), 0., 1.); }
float bak(float x, float a, float b, float f) { f = max(f, 1e-4); return clamp((x - a) / f + .5, 0., 1.) * clamp((b - x) / f + .5, 0., 1.); }
struct Stof { vec3 c; vec3 n; float ao; float r; };
Stof stof(vec2 p, float l, vec2 dx, vec2 dy) { l -= 7.; vec2 m = vec2(1., -1.) / GM[int(l)]; vec4 a = textureGrad(uGc, vec3(p * m, l), dx * m, dy * m); vec3 b = textureGrad(uGn, vec3(p * m, l), dx * m, dy * m).rgb; vec2 q = b.xy * 2. - 1.; return Stof(a.rgb, vec3(q, sqrt(max(.05, 1. - dot(q, q)))), a.a, b.b); }
/** welk deel van een beeldpunt van f breed valt op een blok van b breed dat zich om de w herhaalt */
float blok(float x, float w, float b, float f) { f = max(f, 1e-4); float a = x - .5 * f, c = x + .5 * f; return clamp((floor(c / w) * b + min(mod(c, w), b) - floor(a / w) * b - min(mod(a, w), b)) / f, 0., 1.); }
// ---------- metselwerk ----------
const float LH = .0625; // een laag: steen van 5 cm en voeg
const vec3 ST[21] = vec3[21](${ST.map(c => `vec3(${c.map(v => v.toFixed(3)).join(', ')})`).join(', ')});
const vec3 VG[4] = vec3[4](vec3(.50, .455, .385), vec3(.335, .315, .285), vec3(.120, .114, .108), vec3(.46, .39, .29)); // voeg: licht, grijs, donker en diep, zandkleurig
struct Stn { vec3 c; vec2 t; float ao; float zon; };
/** welke steen ligt hier? id = nummer en laag, x en y = plek in de steen, a en b = waar hij begint en ophoudt */
struct Pl { vec2 id; float x; float y; float a; float b; float laag; };
Pl plek(vec2 p, int vb) {
  float laag = vb == 3 ? .05 : LH, rij = floor(p.y / laag), y = p.y - rij * laag, a = 0., b = .22, x; vec2 id;
  if (vb == 2) { float u = p.x + floor(h21(vec2(rij, 7.)) * 10.) * .055, c = floor(u / .55), r = h21(vec2(c, rij)), m = r < .34 ? .11 : .22, n = r < .67 ? .33 : .44; x = u - c * .55; float i = x < m ? 0. : x < n ? 1. : 2.; a = i < .5 ? 0. : i < 1.5 ? m : n; b = i < .5 ? m : i < 1.5 ? n : .55; id = vec2(c * 3. + i, rij); }
  else { bool kop = vb == 0 && mod(rij, 2.) > .5; b = kop ? .11 : vb == 3 ? .30 : .22; float u = p.x + (kop ? .055 : vb == 0 ? (mod(rij, 4.) < 1. ? 0. : .11) : vb == 3 ? .05 * mod(rij * 2., 6.) : .11 * mod(rij, 2.)), i = floor(u / b); x = u - i * b; id = vec2(i, rij); }
  return Pl(id, x, y, a, b, laag); }
vec3 baksteen(vec2 id, int l, float k) { float h = h21(id), g = h21(id + 31.5); vec3 a = ST[l * 3], b = ST[l * 3 + 1], c = ST[l * 3 + 2]; return mix(a * .68 + b * .18 + c * .14, (h < .18 ? b : h > .86 ? c : a) * (.84 + .32 * g), k); }
/** muur in verband vb (0 kruis, 1 halfsteens, 2 wild, 3 lange dunne stenen). f = beeldpunt in meters langs beide assen, s = richting van de zon */
Stn metsel(vec2 p, vec2 f, int l, int vb, int vo, vec3 s) {
  float pix = max(f.x, f.y), g = vb == 3 ? .007 : .011; if (pix < .008) p += (texture2D(uNoise, p * 2.3).rg - .5) * .007 * smoothstep(.008, .003, pix);
  Pl q = plek(p, vb); float laag = q.laag, y = q.y, a = q.a, b = q.b, x = q.x; vec2 id = q.id;
  float ex = clamp((min(x - a, b - x) - g * .5) / f.x + .5, 0., 1.), ey = blok(p.y - g * .5, laag, laag - g, f.y); ex = mix(ex, 1. - g / .17, smoothstep(.25, .8, max(f.x / .16, f.y / laag))); float st = ex * ey, k = 1. - smoothstep(.35, 1.3, max(f.x / .20, f.y / laag));
  float n = texture2D(uNoise, p * 4.7).g, dv = vo == 2 ? .010 : .0035; vec3 ks = baksteen(id, l, k) * mix(1., .78 + .44 * n, smoothstep(.025, .004, pix)), kv = VG[vo] * (.86 + .28 * n);
  // de voeg ligt iets terug: de steen erboven en ernaast geeft schaduw
  float sb = clamp(dv * max(s.y, 0.) / max(s.z, .06) / g, 0., 1.), ss = clamp(dv * abs(s.x) / max(s.z, .06) / g, 0., 1.), ry = (y - laag * .5) / (laag * .5 - g * .5); vec2 t = (vec2(h21(id + 3.5), h21(id + 5.5)) - .5) * .075 * k * st; t.y += sign(ry) * smoothstep(.72, 1., abs(ry)) * .45 * st * smoothstep(.012, .004, pix);
  return Stn(mix(kv, ks, st), t, 1. - (1. - st) * (vo == 2 ? .55 : .16), 1. - (1. - ey) * sb - ey * (1. - ex) * ss);
}
/** rij staande stenen (rollaag): x langs de rij, y = 0..h */
Stn rollaag(float x, float y, float h, vec2 f, int l, int vo) { float g = .011, i = floor(x / LH), ex = blok(x - g * .5, LH, LH - g, f.x), ey = clamp((min(y, h - y) - g * .35) / f.y + .5, 0., 1.), st = ex * ey, k = 1. - smoothstep(.35, 1.3, f.x / LH); vec2 id = vec2(i, 91.); return Stn(mix(VG[vo], baksteen(id, l, k), st), vec2(h21(id) - .5, h21(id + 5.5) - .5) * .08 * k, 1. - (1. - st) * (vo == 2 ? .5 : .16), 1.); }
// ---------- dakpannen ----------
float bobbel(float u, float b) { return u < b ? sin(3.14159 * u / b) : 0.; }
struct Pan { float c; vec2 t; float ao; float zon; vec2 id; float rand; };
/** p.x langs de goot, p.y omhoog langs het dak, d = kijkrichting, s = zon. Soort: 11 betonpan met twee golven, 12 Hollandse pan, 13 vlakke pan */
Pan pannen(vec2 p, vec2 f, float L, vec3 d, vec3 s) {
  bool vlak = L > 12.5, golf = L < 11.5; float w = vlak ? .25 : golf ? .30 : .205, l = vlak ? .345 : golf ? .335 : .325, dik = vlak ? .017 : .025; vec2 k = d.xy / max(-d.z, .20);
  #define PROFIEL(u) (vlak ? 0. : golf ? .027 * bobbel(fract((u) * 2.), .47) : .031 * bobbel(u, .34) - .006 * bobbel(1. - (u), .60))
  float kx = 1. - smoothstep(.22, .62, f.x / (golf ? w * .5 : w)); p -= k * PROFIEL(fract(p.x / w)) * kx; float rij = floor(p.y / l), xx = p.x / w + (vlak ? .5 * mod(rij, 2.) : 0.), u = fract(xx), h = PROFIEL(u); vec2 id = vec2(floor(xx), rij);
  float hx = kx > 0. ? (PROFIEL(min(u + .02, .999)) - PROFIEL(max(u - .02, 0.))) / (.04 * w) : 0., kop = blok(p.y, l, min(dik * max(k.y, 0.) + .004, l * .6), f.y), sch = 1. - blok(p.y, l, l - min(dik * max(s.y, 0.) / max(s.z, .10) + .012, l * .5), f.y), kv = 1. - smoothstep(.4, 1.2, max(f.x / w, f.y / l)), naad = blok(p.x + (vlak ? .5 * w * mod(rij, 2.) : 0.), w, .009, f.x);
  if (golf && kx > 0.) naad = max(naad, .5 * blok(p.x + w * .5, w, .009, f.x));
  float c = 1. + (h21(id) - .5) * .20 * kv; c *= 1. - .58 * kop; c *= 1. - naad * .45; return Pan(c, vec2(-hx * kx * .9, dik / l), 1. - .45 * max(kop, sch) - .25 * naad, 1. - sch, id, max(kop, sch)); }
`;

/** De kern: van een punt op de muur naar wat je daar ziet. Rechte assen van de muur: x langs, y omhoog, z naar buiten */
const F = /* glsl */`
  vec3 N = normalize(vNo), Ta = abs(N.y) > .985 ? vec3(1., 0., 0.) : normalize(vec3(N.z, 0., -N.x)), Ba = cross(N, Ta), V = vWP - cameraPosition; float ver = length(V); V /= ver; vec3 d = vec3(dot(V, Ta), dot(V, Ba), min(dot(V, N), -.02)), so = vec3(dot(uSunW, Ta), dot(uSunW, Ba), dot(uSunW, N));
  vec2 p = vU, dx = dFdx(vU), dy = dFdy(vU); float px = max(length(vec2(dx.x, dy.x)), 1e-4), py = max(length(vec2(dx.y, dy.y)), 1e-4), pix = max(px, py); int vl = int(vS.w + .5), so_ = int(vS.y + .5); bool dak = (vl & 1) != 0, latei = (vl & 6) == 2, tras = (vl & 6) == 4, rol = (vl & 6) != 6; float L = vS.x, sd = vS.z / 255.; vec3 ti = vC.rgb * vC.rgb * 2.; int ki = int(vC.w * 255. + .5), kk = ki & 15, dk = ki >> 4;
  float dt = texture2D(uNoise, p / 9.).r, dg = texture2D(uNoise, p / 31. + sd).g, fi = texture2D(uNoise, p / 1.7).b; vec3 c; gMetal = 0.; gRough = .9; gN = N; gAO = 1.; float nat = 1.;
  vec3 kz = KOZ[min(kk, 8)], de = DEU[min(dk, 9)];
  // ---- de muur of het dak zelf ----
  int xb = int(vX * 127. + .5), vb = xb & 3, vo = (xb >> 2) & 3, dor = (xb >> 4) & 3, li = int(L + .5); vec2 fp = vec2(px, py); float zonw = 1.; bool steen = L < 6.5, verf = (vl & 64) != 0, dakpan = L > 10.5 && L < 13.5;
#ifdef GAT
  bool weg = false; float kier = 0., gruis = 0., ruw_ = 0.; vec3 dw_ = vWP;
  /* een raam of deur dat door de klap is geraakt, ligt er helemaal uit: alleen het kozijn en wat scherven blijven staan */
  vec2 s_ = vO.zw, q_ = p - vO.xy; if (vR.x > 0.) q_.x -= floor((q_.x + (vR.x - s_.x) * .5) / vR.x) * vR.x; if (vR.y > 0.) q_.y -= floor((q_.y + (vR.y - s_.y) * .5) / vR.y) * vR.y; bool gat_ = so_ > 0 && so_ < ${G.KAS} && so_ != ${G.BALKON} && so_ != ${G.GALERIJ} && so_ != ${G.PARKEER} && q_.x > 0. && q_.y > 0. && q_.x < s_.x && q_.y < s_.y || so_ == ${G.LOOPDEUR}, plat_ = so_ == ${G.DEUR} || so_ == ${G.GARAGE} || so_ == ${G.ROLDEUR} || so_ == ${G.DOK} || so_ == ${G.LOOPDEUR};
  if (gat_) { float br_ = so_ == ${G.STROOK} ? 1.35 : so_ == ${G.WINKEL} ? 2.1 : so_ == ${G.RAMEN} ? .95 : 99.; s_.x /= max(1., floor(s_.x / br_ + .5)); q_.x -= floor(q_.x / s_.x) * s_.x; }
  for (int i = 0; i < ${MAXGAT}; i++) { if (i >= uGk) break; vec4 A = uGa[i], G_ = uGb[i], D_ = uGd[i]; vec2 r_ = vec2(-G_.y, G_.x), w_ = dw_.xz - A.xz; float t = dot(w_, G_.xy), q = dot(w_, r_), y = dw_.y - A.y; bool dun = D_.y > 0.; if (abs(dun ? (q + D_.y * .5) * 4. : q) > .9 || abs(t) > A.w + 5. || y > G_.z + 3.6) continue;
    bool vlak = (abs(q) < .07 || dun && abs(q + D_.y) < .07) && abs(dot(N.xz, r_)) > .9; vec2 k = vec2(t, y); float j = 0.; if (vlak && gat_) j = .10 * sin(p.x * 31. + p.y * 23.); else if (vlak && steen && !dak) { Pl s = plek(max(px, py) < .008 ? p + (texture2D(uNoise, p * 2.3).rg - .5) * .007 * smoothstep(.008, .003, max(px, py)) : p, vb); k += vec2((s.a + s.b) * .5 - s.x, s.laag * .5 - s.y); j = (dun ? .80 : .30) * sin(s.id.x * 2.4 + s.id.y * 1.7 + G_.w); } else if (vlak) { if (L < 13.5) j = .55 * (h21(floor(p / .13) + floor(G_.w)) - .5); if (L > 6.5 && L < 13.5) j += .9 * (texture2D(uNoise, p / 1.1).g - .5); }
    float r = gatrand(k.x, k.y, A.w, G_.z, G_.w) + j; if (D_.x > .12 && r < (vlak ? 1. : .92)) weg = true; if (!vlak) continue;
    if (gat_) { vec2 lo = k - q_, nb = clamp(vec2(0., G_.z * .4), lo, lo + s_); if (D_.x > .12 && gatrand(nb.x, nb.y, A.w, G_.z, G_.w) < 1.) { vec2 e = min(q_, s_ - q_); float rn = min(e.x, e.y), u = (e.x < e.y ? q_.y : q_.x) / .17 + (e.x < e.y ? 3. : 0.), h = h21(vec2(floor(u), vS.z + floor(G_.w))), f = fract(u), sc = plat_ ? 0. : (h < .45 ? .03 : .34 * (h - .40)) * min(f / (.2 + .6 * h), (1. - f) / (.8 - .6 * h)); if (rn > .072 + sc) weg = true; } continue; }
    float af = max(0., pow(max(r, 1e-3), .16667) - 1.) * A.w; gruis = max(gruis, (1. - smoothstep(0., .55, af)) * min(1., D_.x * 4.)); if (D_.x > .12 && r < 1.45) ruw_ = max(ruw_, 1. - (r - 1.) / .45);
    float ver_ = min(1., .35 + D_.x * 1.4), wd = mix(.0025, .0085, min(1., D_.x * 2.)); vec2 o = vec2(p.x - t, 0.); if (L < 13.5) for (int c = 0; c < 4; c++) { float f = float(c), z = fract(sin(G_.w * 3.1 + f * 7.7) * 43.7), s = c % 2 == 0 ? -1. : 1.; vec2 b = c < 2 ? vec2(s * A.w * (.86 - .2 * z), G_.z * (.90 + .08 * z)) : vec2(s * A.w, G_.z * (.30 + .30 * z)); kier = max(kier, scheur(p, o + b, s, (c < 2 ? 20. + 20. * z : 7. + 12. * z) * ver_, wd * (.5 + .7 * z), steen ? vb : -1, vec2(px, py), G_.w + f * 2.3)); } }
#endif
  if (dakpan) {
    if (so_ == ${G.VORST}) { // nokvorst: halfronde pannen die over elkaar vallen
      float q = fract(p.x / .40) * .40, kr = blok(p.x, .40, .035, px), nd = blok(p.x - .035, .40, .012, px); c = ti * .5 * (.90 + .2 * h21(vec2(floor(p.x / .40), 3.)) * smoothstep(.5, .1, px / .4)) * (1. + .10 * kr) * (1. - .55 * nd); gRough = .72; gN = normalize(N + Ta * (q < .035 ? .0 : -.05)); gAO = 1. - .3 * nd;
    } else { Pan s = pannen(p, fp, L, d, so); bool nieuw = vC.w > .3; c = ti * .5 * s.c; gN = normalize(N + Ta * s.t.x + Ba * s.t.y); gAO = s.ao; zonw = s.zon; gRough = nieuw ? .50 : .74; gSpec = nieuw ? 1.2 : .8;
      // oud dak: hier en daar een vervangen pan, korstmos op de onderrand en aanslag in de geul
      float oud = 1. - vC.w, fw = max(px, py), h = h21(s.id + 9.5); if (h > .965) c *= mix(1., .72, oud * smoothstep(.3, .1, fw)); float n8 = texture2D(uNoise, p * 1.9).g, n9 = texture2D(uNoise, p * 6.3).b, noord = clamp(-N.z * 1.6, -.5, 1.), kor = smoothstep(.60, .74, dg * .42 + n8 * .38 + n9 * .22 + noord * .05 + s.rand * .05) * oud;
      c = mix(c, vec3(.150, .150, .085) * (.55 + .7 * n9), kor * .42); c *= mix(1., .80 + .36 * dt, .35 + .5 * oud); c = mix(c, c * vec3(.70, .72, .66), oud * .35 * smoothstep(.45, .75, fi)); gRough = mix(gRough, .92, kor); }
  } else if (steen) { Stn s = metsel(p, fp, li, vb, vo, so); c = verf ? ti * .5 * (.90 + .10 * s.ao) : s.c * ti; gN = normalize(N + Ta * s.t.x + Ba * s.t.y); gAO = s.ao; zonw = verf ? 1. : s.zon; gRough = verf ? .58 : .88; gSpec = .7;
    if (verf) { float slijt = smoothstep(.76, .82, dg * .55 + fi * .45) * step(.55, fract(sd * 5.3)); c = mix(c, s.c * .8, slijt * .40); }
    else { float n7 = texture2D(uNoise, p / vec2(5.5, 1.3)).r; c *= .90 + .20 * n7; c = mix(c, vec3(.42, .40, .37), .16 * smoothstep(.66, .80, fi * .55 + dg * .45)); } // witte uitslag van kalk
  } else if (L < 13.5) { Stof s = stof(p, L, dx, dy); c = s.c * ti; float k = dak ? .9 : 1.; gN = normalize(N * s.n.z + Ta * s.n.x * k + Ba * s.n.y * k); gRough = clamp(s.r, .35, 1.); gAO = mix(1., s.ao, .85);
    if (dak) { if (L > 9.5) c *= .80 + .40 * dt; else { c *= .62 + .7 * dg; c = mix(c, c * 1.5, smoothstep(.6, .8, fi) * .4); gRough = .95; } }
  } else { // stalen beplating: verticaal geprofileerd of liggende sandwichpanelen
    float w = (vl & 8) != 0 ? p.y / 1.05 : p.x / .30, fw = (vl & 8) != 0 ? py / 1.05 : px / .30, q = fract(w), zicht = smoothstep(.35, .08, fw); c = ti * .5; gRough = .46; gMetal = .12;
    if ((vl & 8) != 0) { float naad = bak(q, 0., .022, fw) + bak(q, .978, 1., fw); float ril = sin(p.y * 6.283 / .105) * smoothstep(.05, .015, py); gN = normalize(N + Ba * ril * .10); c *= mix(1., .35, clamp(naad, 0., 1.) * zicht); float st = fract(p.x / 6.), sn = bak(st, 0., .003, px / 6.); c *= 1. - .5 * sn; }
    else { float hl = bak(q, .02, .16, fw) - bak(q, .50, .64, fw); gN = normalize(N + Ta * hl * .75 * zicht); c *= mix(.93, 1. - .16 * bak(q, .16, .50, fw), zicht); }
    float str = texture2D(uNoise, vec2(p.x / 1.1, p.y / 34.)).b; c *= .955 + .07 * str; } // regen laat smalle strepen achter
  float gl = L < 13.5 ? 1. : .28;
  if (!dak) { c *= mix(1., .84 + .26 * dt, gl); float laag = p.y; // vuil en opspattend water onderaan
    c *= mix(.72, 1., smoothstep(-.05, .55 + .5 * dg, laag)); if (tras && steen && !verf) { float tr = 1. - smoothstep(LH * 7. - py, LH * 7. + py, laag); c = mix(c, c * vec3(.42, .40, .42), tr); gRough = mix(gRough, .55, tr); } c = mix(c, c * vec3(.80, .86, .70), smoothstep(.55, .0, laag) * smoothstep(.45, .7, dg) * .7); gAO *= .62 + .38 * smoothstep(0., 2.4, laag); }
  // ---- opening ----
  if (so_ == ${G.DORPEL}) { // uitstekende raamdorpel
    if (dor == 0 && steen) { Stn w_ = rollaag(p.x, .05, .10, fp, li, vo); c = w_.c * ti; gN = normalize(N + Ta * w_.t.x); gAO = w_.ao; gRough = .85; } else { float tg = dor > 1 ? blok(p.x, .15, .006, px) : 0.; c = DORP[dor] * (.88 + .24 * h21(vec2(floor(p.x / .15), 5.)) * step(1.5, float(dor))) * (1. - .6 * tg); gRough = dor > 1 ? .30 : .62; gN = N; gAO = 1.; } zonw = 1.;
  } else if (so_ == ${G.LAMP}) { bool aan = fract(sd * 7.7) < .7; c = vec3(.62, .60, .55); gRough = .35; gN = N; gAO = 1.; if (aan) gEm = vec3(1., .74, .45) * 3.2 * uWx.w; }
  else if (so_ == ${G.ONDER}) { zonw = 0.; gAO = .75; gN = N; }
  else if (so_ == ${G.NAAM}) { // naambord: de letters zo groot als het bord toelaat
    vec2 s = vO.zw, q = p - vO.xy; float k = min(s.y * .80, (s.x - .20) * .125), i = floor(vS.z + .5), m = 0.; vec2 e = vec2((q.x - s.x * .5) / (k * 8.) + .5, .5 - (q.y - s.y * .5) / k), g = vec2(.5 / (k * 8.), -.0625 / k); if (e.x > 0. && e.x < 1. && e.y > 0. && e.y < 1.) m = textureGrad(uNaam, (vec2(mod(i, 2.), floor(i * .5)) + e) * vec2(.5, .0625), dx * g, dy * g).r;
    vec3 tk = dot(c, vec3(.3, .6, .1)) > .16 ? (dk < 8 ? vec3(.025) : dk < 12 ? vec3(.28, .02, .02) : vec3(.02, .05, .16)) : dk < 11 ? vec3(.78, .77, .74) : vec3(.62, .43, .12); c = mix(c, tk, m); gN = N; gRough = .38; gAO = 1.; if (fract(vS.z * .37 + float(dk) * .13) < .62) gEm = (c * .30 + tk * m * .55) * uWx.w; }
  else if (so_ == ${G.DOEK}) { if (fract(sd * 9.3) < .55) c = mix(c, vec3(.66, .65, .61), blok(p.x, .30, .15, px)); gN = N; gRough = .92; gAO = 1.; gSpec = .5; }
  if (so_ > 0 && so_ < ${G.VORST}) {
    vec2 s = vO.zw, q = p - vO.xy, id = vec2(0.); if (vR.x > 0.) { float m = (vR.x - s.x) * .5; id.x = floor((q.x + m) / vR.x); q.x -= id.x * vR.x; } if (vR.y > 0.) { float m = (vR.y - s.y) * .5; id.y = floor((q.y + m) / vR.y); q.y -= id.y * vR.y; }
    float r1 = h21(id + sd * 97.), r2 = h21(id * 1.7 + sd * 53. + 3.1), r3 = h21(id * 2.3 + sd * 31. + 7.7); bool werk = (vl & 16) != 0, grond = (vl & 32) != 0;
    if (so_ == ${G.PV}) { // zonnepanelen
      vec2 g = q, e = min(g, s - g); float rand = 1. - bak(min(e.x, e.y), .032, 9., pix), open = bak(q.x, 0., s.x, px) * bak(q.y, 0., s.y, py); vec2 ce = fract(g / vec2(s.x / 6., s.y / 10.)); float lijn = 1. - bak(ce.x, .03, .97, px * 6. / s.x) * bak(ce.y, .03, .97, py * 10. / s.y); vec3 pc = mix(vec3(.007, .009, .018), vec3(.022, .026, .040), lijn * .55 * smoothstep(.03, .006, pix)); pc = mix(pc, r1 < 2. && kk == 8 ? vec3(.42) : vec3(.014), rand); c = mix(vec3(.01), pc, open); gN = N; gRough = mix(.16, .45, rand); gSpec = 1.6; gAO = 1.; nat = 0.;
    } else if (so_ == ${G.KAS}) { vec2 g = q / vR, f = fract(g); float bar = 1. - bak(f.x, .025, .975, px / vR.x) * bak(f.y, .012, .988, py / vR.y); vec3 bin = mix(vec3(.05, .085, .035), vec3(.16, .19, .15), fi) * (dak ? .7 : 1.); c = mix(bin, vec3(.62, .64, .64), bar); gRough = mix(.07, .5, bar); gSpec = mix(3., 1., bar); gN = N; gAO = 1.; if (uWx.w > .3 && sd < .5) gEm = vec3(1., .55, .22) * (.35 + .6 * fi) * uWx.w * (1. - bar * .5); nat = bar;
    } else {
    // diepte van het kozijn achter de buitenkant van de muur
    float D = so_ == ${G.BALKON} ? 1.35 : so_ == ${G.GALERIJ} ? 1.45 : so_ == ${G.PARKEER} ? 4. : so_ == ${G.DEUR} ? .16 : so_ == ${G.RAMEN} || so_ == ${G.DAKRAAM} ? .035 : so_ == ${G.STROOK} || so_ == ${G.WINKEL} ? .09 : so_ == ${G.ROLDEUR} || so_ == ${G.GARAGE} ? .14 : so_ == ${G.DOK} ? .55 : .11; float ruis = smoothstep(.16, .05, pix);
    float open = bak(q.x, 0., s.x, px) * bak(q.y, 0., s.y, py); if (so_ == ${G.KERK}) { float y1 = s.y - s.x * .86, bo = min(length(vec2(q.x, max(0., q.y - y1))), 9.), b2 = length(vec2(s.x - q.x, max(0., q.y - y1))); if (q.y > y1) open *= clamp((s.x - max(bo, b2)) / pix + .5, 0., 1.); }
    // rollaag of betonlatei boven, raamdorpel onder
    if (so_ < ${G.GARAGE} || so_ == ${G.KLEIN} || so_ == ${G.STAL} || so_ == ${G.KERK}) {
      float lh = latei ? .1875 : .21, la = bak(q.y, s.y, s.y + lh, py) * bak(q.x, latei ? -.11 : -.005, s.x + (latei ? .11 : .005), px);
      if (la > 0. && rol && so_ != ${G.KERK}) { if (latei) { if (steen) { c = mix(c, stof(p, 9., dx, dy).c * 1.02, la); gN = normalize(mix(gN, N, la)); zonw = mix(zonw, 1., la); } } else if (steen && !verf) { float yy = q.y - s.y, mx = s.x * .5, xr = tras ? (q.x - mx) * (1. - yy * min(.9, .35 / mx)) : q.x - mx; Stn w_ = rollaag(xr + 20. * LH, yy, lh, fp, li, vo); c = mix(c, w_.c * ti * (.92 + .16 * dt), la); gN = normalize(mix(gN, N + Ta * w_.t.x, la)); gAO = mix(gAO, w_.ao, la); zonw = mix(zonw, w_.zon, la); } }
      // onderdorpel, met schaduw eronder en de sporen van regenwater ernaast
      float dh = so_ == ${G.DEUR} || so_ == ${G.DEUREN} && grond ? 0. : dor == 0 && steen ? .105 : .062, dl = bak(q.y, -dh, 0., py) * bak(q.x, -.055, s.x + .055, px); if (dh > 0.) { if (dor == 0 && steen) { Stn w_ = rollaag(q.x + 20. * LH, q.y + dh, dh, fp, li, vo); c = mix(c, w_.c * ti, dl); gAO = mix(gAO, w_.ao, dl); } else c = mix(c, DORP[dor] * (.85 + .25 * dt), dl); gRough = mix(gRough, dor > 1 ? .34 : .6, dl); zonw = mix(zonw, 1., dl);
        float sch = bak(q.y, -dh - .045, -dh, py) * bak(q.x, -.05, s.x + .05, px), lek = (1. - smoothstep(.0, 1.1, -dh - q.y)) * step(q.y, -dh) * (bak(q.x, -.10, .03, .07) + bak(q.x, s.x - .03, s.x + .10, .07)); c *= (1. - .5 * sch * ruis) * (1. - .20 * lek); } }
    if (open > 0.) {
      vec3 oc = vec3(0.), on = N, oe = vec3(0.); float orr = .5, osp = 1., oz = 1., oa = 1., om = 0.; vec2 h = q; float z = 0.; bool klaar = false;
      // straal naar binnen: raakt hij eerst de dagkant of het kozijn?
      vec2 vr = -d.xy / d.z; float tt = D; vec2 te = vec2(abs(vr.x) > 1e-4 ? ((vr.x > 0. ? s.x : 0.) - q.x) / vr.x : 99., abs(vr.y) > 1e-4 ? ((vr.y > 0. ? s.y : 0.) - q.y) / vr.y : 99.); if (so_ == ${G.GALERIJ} || so_ == ${G.PARKEER}) te.x = 99.; float ts = min(te.x, te.y); bool zij = ts < D && pix < .12; float wijd = 1. - smoothstep(.06, .14, pix);
      // hek of borstwering aan de voorkant van balkon en galerij
      if (so_ == ${G.BALKON} || so_ == ${G.GALERIJ}) { float slab = 1. - bak(q.y, .17, 99., py), hoog = 1.12, hek = bak(q.y, .17, hoog, py), st_ = fract(sd * 7.3); vec3 hc = kz; float dicht = 0.;
        if (st_ < .34) { float b = fract(q.x / .11), leun = bak(q.y, hoog - .05, hoog, py) + bak(q.y, .24, .28, py), sp = mix(.17, bak(b, .42, .58, px / .11), smoothstep(.09, .03, px)); dicht = max(clamp(leun, 0., 1.), sp); hc = kk == 0 ? vec3(.55) : kz; } else if (st_ < .58) { float leun = bak(q.y, hoog - .045, hoog, py), paal = bak(fract(q.x / 1.2), 0., .035, px / 1.2); dicht = max(max(leun, paal), .58); hc = mix(vec3(.30, .36, .36), vec3(.42), max(leun, paal)); } else if (st_ < .82) { dicht = 1.; hc = (sd < .5 ? vec3(.62, .62, .59) : de * 1.2 + .03) * (.92 + .08 * sin(q.x * 6.283 / .2) * smoothstep(.09, .03, px)); } else { dicht = 1.; hc = stof(p, 9., dx, dy).c * .9; }
        float k = max(slab, hek * dicht); if (k > .5) { klaar = true; oc = slab > .5 ? stof(p, 9., dx, dy).c * .92 : hc; orr = .6; oa = .95; } }
      if (!klaar && zij && D < 3.) { klaar = true; vec2 a = q + vr * ts; bool hz = te.y < te.x; vec3 bn = hz ? (vr.y > 0. ? -Ba : Ba) : (vr.x > 0. ? -Ta : Ta); vec2 mp = hz ? vec2(p.x + vr.x * ts, ts) : vec2(ts + .03, p.y + vr.y * ts); bool groot = D > 1.; if (hz && vr.y < 0. && !groot) { oc = DORP[dor]; orr = .4; } else if (steen && !groot) { Stn w_ = metsel(mp, vec2(pix), li, 1, vo, vec3(0., 0., 1.)); oc = verf ? ti * .45 : w_.c * ti * .95; orr = .9; } else oc = groot ? (hz && vr.y < 0. ? vec3(.30, .29, .28) : vec3(.60, .60, .58)) : c * .9; on = bn; z = ts; h = a; oa = mix(.72, .38, ts / D); }
      if (!klaar) { h = q + vr * D; z = D; vec2 e = min(h, s - h); oa = D > 1. ? .42 + .25 * gD(0., 1.2, min(h.y, s.y - h.y)) : mix(1., .55 + .45 * smoothstep(0., .13, min(e.x, h.y < e.y + .01 ? 9. : e.y)), wijd);
        if (so_ == ${G.PARKEER}) { oc = vec3(.10) * (.6 + .5 * fi); orr = .9; oa = .10; klaar = true; if (uWx.w > .1) oe = vec3(.9, .95, 1.) * .10 * uWx.w * (.5 + .5 * step(.5, fract(h.x / 6.))); }
        else if (so_ == ${G.GARAGE} || so_ == ${G.ROLDEUR} || so_ == ${G.DOK}) { bool dok = so_ == ${G.DOK}; vec2 i0 = dok ? vec2(.42, 0.) : vec2(.06, 0.), i1 = s - (dok ? vec2(.42, .75) : vec2(.06, .06)); float bl = bak(h.x, i0.x, i1.x, px) * bak(h.y, i0.y, i1.y, py), sh = so_ == ${G.GARAGE} ? (fract(sd * 9.1) < .55 ? .50 : .12) : .60, f = fract(h.y / sh), gr = bak(f, .0, .035 * .5 / sh * 1.2, py / sh); vec3 dc = so_ == ${G.GARAGE} ? de : dok ? vec3(.55, .56, .56) : fract(sd * 5.7) < .5 ? vec3(.58, .59, .59) : ti * .5 * .8; float rl = so_ == ${G.GARAGE} && dk == 4 || dk == 7 ? .1 : 0.; oc = dc * (.94 + .1 * dt) * (1. - .55 * gr * ruis) * (1. - rl * step(.5, fract(h.x / .12)));
          if (so_ == ${G.ROLDEUR} && s.y > 3.) { float ry = bak(h.y, 1.45, 1.95, py) * bak(fract((h.x - .3) / 1.05), .10, .90, px / 1.05) * bak(h.x, .35, s.x - .35, px); oc = mix(oc, vec3(.03, .035, .04), ry); orr = mix(.45, .08, ry); } vec3 om_ = dok ? vec3(.018) : so_ == ${G.ROLDEUR} ? vec3(.03) : kz; if (dok) { float gl = bak(abs(h.x - s.x * .5), s.x * .5 - .36, s.x * .5 - .28, px) * step(h.y, s.y - .8); om_ = mix(om_, vec3(.55, .36, .01), gl); } oc = mix(om_, oc, bl); orr = max(orr, .42); klaar = true; }
        else if (so_ == ${G.LOOPDEUR}) { float bl = bak(h.x, .05, s.x - .05, px) * bak(h.y, 0., s.y - .05, py), kr = bak(h.x, s.x - .16, s.x - .11, px) * bak(h.y, 1., 1.06, py); oc = mix(kz, de * (.92 + .12 * dt), bl); oc = mix(oc, vec3(.5), kr); orr = .45; klaar = true; }
      }
      if (!klaar) { // ---- kozijn met glas ----
        vec2 w = s, g = h; bool deur = so_ == ${G.DEUR}; float blad = 0.; vec2 dl = vec2(0.);
        if (so_ == ${G.BALKON}) { w = vec2(s.x - .5, s.y - .42); g = h - vec2(.25, .17); } else if (so_ == ${G.GALERIJ}) { float u = mod(h.x, 6.6); deur = u > .5 && u < 1.5; w = deur ? vec2(1., 2.3) : vec2(1.9, 1.35); g = vec2(deur ? u - .5 : u > 4.2 ? u - 4.35 : u - 2., h.y - (deur ? .17 : 1.)); }
        bool mk = g.x > 0. && g.y > 0. && g.x < w.x && g.y < w.y;
        if (!mk) { oc = so_ == ${G.BALKON} || so_ == ${G.GALERIJ} ? (steen ? metsel(p, fp, li, vb, vo, so).c * ti : vec3(.55)) : kz; orr = .8; }
        else {
          // verdeling: n ruiten naast elkaar, bovenlicht vanaf hoogte ty, smalle ruit opzij vanaf x = sx
          float n = 1., ty = 99., sx = 99., fw = so_ == ${G.STROOK} ? .035 : so_ == ${G.WINKEL} ? .05 : tras ? .080 : .064; bool draai = true; float nb = 1.;
          if (so_ == ${G.DUBBEL}) n = 2.; else if (so_ == ${G.KALF}) { ty = w.y * .70; nb = w.x > 1.3 ? 2. : 1.; if (w.x > 1.9) nb = 3.; } else if (so_ == ${G.ZIJ}) { sx = w.x * (r2 < .5 ? .66 : .34); } else if (so_ == ${G.DEUREN} || so_ == ${G.BALKON}) n = max(2., floor(w.x / 1.05 + .5)); else if (so_ == ${G.STROOK}) { n = max(1., floor(w.x / 1.35 + .5)); draai = false; } else if (so_ == ${G.WINKEL}) { n = max(1., floor(w.x / 2.1 + .5)); draai = false; if (w.y > 2.7) ty = w.y - .55; } else if (so_ == ${G.RAMEN}) n = max(1., floor(w.x / .95 + .5)); else if (so_ == ${G.KERK}) { n = max(2., floor(w.x / .55)); fw = .05; draai = false; } else if (so_ == ${G.STAL}) { n = 3.; fw = .03; } else if (so_ == ${G.VAST}) draai = false;
          if (deur) { ty = w.y > 2.36 ? 2.18 : 99.; float zl = w.x > 1.22 ? w.x - 1.0 : 0.; sx = zl > 0. ? (r2 < .5 ? zl : w.x - zl) : 99.; dl = zl > 0. ? (r2 < .5 ? vec2(zl, w.x) : vec2(0., w.x - zl)) : vec2(0., w.x); blad = step(dl.x, g.x) * step(g.x, dl.y) * step(g.y, ty); }
          int roe = (vl & 8) == 0 || L > 13.5 ? 0 : so_ == ${G.KALF} && g.y > ty ? 2 : so_ == ${G.KALF} ? 0 : 1; float fr = draai && !deur && so_ != ${G.KLEIN} ? .050 : 0.;
          #define RAAM(P) raam(P, w, n, nb, ty, sx, fw, fr, fp, roe)
          Rm m1 = RAAM(g); vec2 g2 = g + vr * .050; float la = m1.h, l2 = pix < .05 ? RAAM(g2).h : la;
          if (blad > .5) { // de voordeur zelf
            vec2 b = vec2(g.x - dl.x, g.y), bw = vec2(dl.y - dl.x, min(ty, w.y)); float rnd = 1. - bak(b.x, .055, bw.x - .055, px) * bak(b.y, .01, bw.y - .05, py), t5 = fract(sd * 13.7 + r3); vec2 a0, a1; if (t5 < .35) { a0 = vec2(.22, 1.05); a1 = vec2(bw.x - .22, bw.y - .22); } else if (t5 < .60) { a0 = vec2(bw.x * .5 - .10, .35); a1 = vec2(bw.x * .5 + .10, bw.y - .25); } else if (t5 < .85) { a0 = vec2(.24, 1.45); a1 = vec2(bw.x - .24, bw.y - .25); } else { a0 = vec2(9.); a1 = vec2(9.); }
            float gl = bak(b.x, a0.x, a1.x, px) * bak(b.y, a0.y, a1.y, py), li = (bak(b.x, a0.x - .04, a1.x + .04, px) * bak(b.y, a0.y - .04, a1.y + .04, py) - gl) * ruis, pan = t5 < .35 ? (bak(b.x, .2, bw.x - .2, px) * bak(b.y, .22, .85, py) - bak(b.x, .235, bw.x - .235, px) * bak(b.y, .255, .815, py)) * ruis : 0.; bool li_ = r2 < .5; float gx = li_ ? bw.x - .12 : .12, kr = bak(b.x, gx - .02, gx + .02, px) * bak(b.y, .98, 1.16, py) + bak(b.x, bw.x * .5 - .15, bw.x * .5 + .15, px) * bak(b.y, .92, .985, py) * step(t5, .35);
            oc = de * (.93 + .1 * dt) * (1. - .35 * (li + pan)); orr = .34; oc = mix(oc, vec3(.55, .54, .5), clamp(kr, 0., 1.)); om = 0.; oc = mix(oc, vec3(.045, .05, .055), gl); osp = mix(1., 2.4, gl); orr = mix(orr, .08, gl); oc = mix(oc, kz, rnd); if (uWx.w > .1 && r1 < .5) oe = vec3(1., .72, .42) * .28 * gl * uWx.w; on = N;
          } else {
            vec3 ko = mix(kz, dk > 9 ? kz : de, m1.d) * (.92 + .1 * dt) * (1. - .55 * m1.g); // glas met de kamer erachter
            float na = smoothstep(120., 60., ver); vec2 gg = g2; vec3 gc = vec3(.030, .034, .038), ge = vec3(0.); float dicht_ = 0., r4 = h21(id * 3.1 + sd * 71. + 1.3), r5 = h21(id * 4.7 + sd * 23. + 9.); vec3 gk = r4 < .54 ? vec3(.82, .81, .77) : r4 < .66 ? vec3(.46, .43, .39) : r4 < .76 ? vec3(.17, .18, .20) : r4 < .86 ? vec3(.38, .29, .19) : r4 < .93 ? vec3(.12, .17, .23) : vec3(.34, .11, .08); bool mat = so_ == ${G.KLEIN} || deur || so_ == ${G.KERK};
            if (na > 0. && !mat) { // kamer: achterwand, zijwanden, vloer en plafond
              float zw = werk ? 30. : .7, vloer = so_ == ${G.DEUREN} || so_ == ${G.BALKON} ? 0. : so_ == ${G.WINKEL} ? .35 : .85, pl = w.y + (so_ == ${G.WINKEL} ? .3 : .25), di = so_ == ${G.WINKEL} ? 8. : 4.6; vec3 rd = vec3(vr, 1.); float ax = ((rd.x > 0. ? w.x + zw : -zw) - gg.x) / (abs(rd.x) < 1e-4 ? 1e-4 : rd.x), ay = ((rd.y > 0. ? pl : -vloer) - gg.y) / (abs(rd.y) < 1e-4 ? 1e-4 : rd.y), a = min(min(ax, ay), di); vec3 b = vec3(gg, 0.) + rd * a; float wk = float(dk); vec3 wc = r3 < .6 ? vec3(.62, .60, .56) : r3 < .8 ? vec3(.34, .36, .37) : vec3(.46, .40, .32), kc; float licht = 1. / (1. + a * a * .16);
              if (a >= di - .001) { vec2 m = floor(b.xy / vec2(.9, .7) + sd * 9.); float me = h21(m), kast = step(b.y + vloer, 1.25 + me * .7) * step(.42, h21(vec2(m.x, 3.))); kc = mix(wc, mix(vec3(.09, .06, .04), vec3(.30, .28, .25), me), kast); vec2 sc = abs(fract(b.xy / vec2(1.9, 1.6) + .3) - .5); if (b.y > .6 && sc.x < .20 && sc.y < .17 && h21(floor(b.xy / vec2(1.9, 1.6) + .3) + sd) < .45) kc = mix(vec3(.12, .15, .2), vec3(.5, .35, .2), h21(m + 4.));
                if (so_ == ${G.WINKEL}) { // achterwand van de winkel: 0 kledingrekken, 1 en 2 schappen, 3 eetcafé met een bar
                  vec2 sv = b.xy + vec2(0., vloer); float hs = h21(vec2(sd * 13., 8.)); vec3 huis_ = .5 + .5 * cos(6.283 * (hs + vec3(0., .33, .67))), wand = mix(vec3(.46, .45, .42), huis_, .16) * (wk > 2.5 ? .42 : .9); kc = wand;
                  if (wk < .5) { float rek = floor(sv.y / 1.25), st = floor(sv.x / .055), y = fract(sv.y / 1.25) * 1.25, lg = .30 + .5 * h21(vec2(floor(sv.x / .8), rek + sd * 5.)); if (sv.y < 2.5 && y < 1.08 && y > 1.08 - lg && h21(vec2(floor(sv.x / 1.6), rek + sd)) < .8) kc = mix(vec3(.30), .5 + .5 * cos(6.283 * (h21(vec2(floor(sv.x / .5), rek)) + vec3(0., .33, .67))), .22) * (.10 + 1.1 * h21(vec2(floor(sv.x / .5), rek + 2.))) * (.75 + .5 * h21(vec2(st, rek))); else if (abs(y - 1.10) < .015 && sv.y < 2.5) kc = vec3(.10); }
                  else if (sv.y < 2.1 && (wk < 2.5 || sv.y > 1.1 && abs(fract(sv.x / 4.2) - .5) < .36)) { float vak = floor(sv.x / 1.25), rij = floor(sv.y / .42), fy = fract(sv.y / .42) * .42, br = wk > 2.5 ? .085 : .07 + .16 * h21(vec2(vak, rij + sd)), it = floor(sv.x / br); vec3 tint = .5 + .5 * cos(6.283 * (hs + .22 * h21(vec2(vak + sd * 9., rij)) + vec3(0., .33, .67))); kc = fy < .03 ? wand * 1.1 : fy < (.5 + .5 * h21(vec2(it, rij * 3. + sd))) * .34 && fract(sv.x / br) > .06 ? mix(vec3(.40, .37, .33), tint, .24) * (.15 + 1.1 * pow(h21(vec2(it, rij + 7.)), 1.5)) : vec3(.07); }
                  else if (wk > 2.5 && sv.y < 1.1) kc = vec3(.16, .09, .045) * (.8 + .4 * step(.04, fract(sv.x / .6))); } }
              else if (ay < ax) kc = rd.y > 0. ? vec3(.66) : (r2 < .5 ? vec3(.24, .15, .09) : vec3(.30, .29, .27)) ; else kc = wc * .85;
              if (werk && so_ != ${G.WINKEL} && rd.y > 0. && a < di) kc += vec3(.5) * step(.72, fract(b.x / 1.8)) * step(.5, fract(b.z / 1.2)) * .6; gc = mix(gc, kc * (so_ == ${G.WINKEL} ? .07 + .36 / (1. + .5 * b.z * b.z) : max(licht, .13) * .16) + .004, na); float aan = so_ == ${G.WINKEL} ? step(h21(vec2(sd * 7., 2.)), .72) : werk ? step(r5, uWx.w > .5 ? .45 : .8) : step(r5, .52); vec3 lk = werk ? vec3(1., .93, .80) : mix(vec3(1., .56, .24), vec3(1., .76, .50), r3) * mix(.45, 1.15, h21(id * 5.1 + sd * 17.)), la = b - vec3(w.x * (.25 + .5 * r1), w.y * .82, di * (.35 + .4 * r2)); float lr = dot(la, la); ge = kc * lk * aan * (werk ? .30 + .9 / (1. + .25 * lr) : .10 + 1.5 / (1. + .9 * lr)) * (so_ == ${G.WINKEL} ? 1.5 : .85);
              if (!werk) { vec3 lo = vec3(w.x * (.25 + .5 * r1), w.y * .82, di * (.35 + .4 * r2)) - vec3(gg, 0.); float lt = clamp(dot(lo, rd) / dot(rd, rd), 0., a), ld = length(lo - rd * lt); ge += lk * aan * (r2 < .55 ? 2.6 * smoothstep(.15, .12, ld) + .10 / (1. + 60. * ld * ld) : .16 / (1. + 30. * ld * ld)); }
              if (so_ == ${G.WINKEL}) { // spots aan het plafond en iets in de etalage
                if (rd.y > 0. && ay < ax && a < di) { vec2 sp = (fract(b.xz / vec2(1.3, 1.6)) - .5) * vec2(1.3, 1.6); gc *= .6; ge = ge * .4 + vec3(1., .90, .74) * aan * 3. * smoothstep(.09, .06, length(sp)); }
                float em = 0.; vec3 ek = vec3(0.), f = vec3(gg, 0.) + rd * .8; if (f.x > 0. && f.x < w.x && f.y > 0.) {
                  float vk = floor(f.x / (wk < .5 ? 1.05 : wk < 1.5 ? .42 : 1.5)), hv = h21(vec2(vk, sd * 37.)), hw = fract(hv * 17.3); vec3 kl = mix(vec3(.36), .5 + .5 * cos(6.283 * (hw + vec3(0., .33, .67))), .28) * (.12 + .9 * fract(hv * 41.));
                  if (wk < .5) { vec2 k = vec2(f.x - (vk + .5) * 1.05, f.y); if (hv < .62) { // paspop: wit, met kleding aan
                    float jurk = step(.5, hw), hf = length((k - vec2(0., 1.60)) / vec2(.078, .115)), br = k.y > 1.30 ? .205 - .13 * smoothstep(1.36, 1.47, k.y) : jurk > .5 && k.y < 1.05 ? .15 + .11 * (1.05 - k.y) / .5 : .150 + .05 * smoothstep(1.02, 1.30, k.y), x = abs(k.x) / br; vec3 pop = vec3(.60, .58, .55);
                    if (hf < 1.) { em = 1.; ek = pop * (.45 + .55 * sqrt(1. - hf * hf)); } else if (k.y > 1.42 && k.y < 1.52 && abs(k.x) < .042) { em = 1.; ek = pop * .6; }
                    else if (k.y > (jurk > .5 ? .55 : .90) && k.y <= 1.45 && x < 1.) { em = 1.; ek = kl * (.35 + .65 * sqrt(1. - x * x)) * (.86 + .22 * sin(k.x * 70. + k.y * 6.) * smoothstep(1.2, .7, k.y)) * (abs(k.y - 1.02) < .018 ? .4 : 1.); }
                    else if (k.y > .06 && k.y < .92) { float bx = abs(abs(k.x) - .072 - .01 * (.9 - k.y)), bw = jurk > .5 ? .045 : .062; if (bx < bw) { em = 1.; ek = (jurk > .5 ? pop : kl.zxy * .45 + .02) * (.35 + .65 * sqrt(1. - bx * bx / (bw * bw))); } } } else if (hv > .80 && k.y < .5 && abs(k.x) < .30) { em = 1.; ek = vec3(.50, .48, .44) * (k.y > .46 ? 1.1 : .75); } }
                  else if (wk < 1.5) { float ho = floor(hv * 4.) * .24, bo = f.y / .24; if (f.y < ho) { em = 1.; vec2 e = abs(vec2(fract(f.x / .42), fract(bo)) - .5); ek = mix(kl, kl.yzx, step(.5, h21(vec2(vk, floor(bo))))) * (max(e.x, e.y) > .46 ? .35 : 1.) ; if (e.x < .28 && e.y < .16) ek = mix(ek, vec3(.75), .7); } }
                  else if (wk < 2.5) { vec2 k = abs(vec2(f.x - (vk + .5) * 1.5, f.y - 1.25)) - vec2(.32, .45); if (hv < .7 && max(k.x, k.y) < 0.) { em = 1.; ek = max(k.x, k.y) > -.03 ? vec3(.8) : f.y > 1.36 ? kl : hw < .5 ? vec3(.62, .03, .03) : vec3(.70, .42, .02); if (abs(f.y - 1.12) < .05 && k.x < -.09) ek = vec3(.82); } }
                  else { vec2 k = vec2(f.x - (vk + .5) * 1.5, f.y); if (k.y < .46 && k.y > .42 && abs(k.x) < .38) { em = 1.; ek = vec3(.26, .15, .07); } else if (k.y < .42 && abs(k.x) < .025) { em = 1.; ek = vec3(.03); } else if (abs(abs(k.x) - .52) < .16 && k.y < .52 && (k.y > .10 && k.y < .15 || abs(abs(k.x) - .66) < .015)) { em = 1.; ek = vec3(.05, .045, .04); } float hl = w.y - .75, pl_ = length((k - vec2(0., hl)) / vec2(.17, .11)); if (pl_ < 1. && k.y > hl - .02) { em = 1.; ek = vec3(.06); } else if (abs(k.x) < .006 && k.y > hl) { em = 1.; ek = vec3(.03); } ge += vec3(1., .62, .30) * aan * (1. - em) * .9 * smoothstep(1.4, .0, pl_) * step(k.y, hl); } }
                gc = mix(gc, ek * .46, em); ge = mix(ge, ek * lk * aan * 1.1, em); }
              // gordijnen, rolgordijn, vitrage of jaloezie vlak achter het glas
              vec2 v = gg + vr * .10; float cv = 0., so4 = fract(r1 * 7.31 + sd); vec3 cc = gk; float plooi = .78 + .30 * sin(v.x * 52. + 3. * sin(v.x * 9. + r1 * 9.)) * smoothstep(.05, .012, px);
              if (werk) { if (so_ != ${G.WINKEL}) { float hb = w.y * (r4 < .45 ? 0. : r4 * .7); cv = step(w.y - hb, v.y); cc = vec3(.52, .52, .50) * (.85 + .15 * sin(v.y * 6.283 / .06) * smoothstep(.03, .01, py)); } }
              else if (so4 < .40) { float cw = w.x * (.10 + .13 * r2); cv = max(step(v.x, cw), step(w.x - cw, v.x)); cc = gk * plooi; } else if (so4 < .52) { cv = .62 * step(v.y, w.y * (r2 < .5 ? .55 : 1.)); cc = vec3(.80, .80, .78) * (.86 + .14 * plooi); } else if (so4 < .68) { cv = step(w.y * (1. - .15 - .7 * r2 * r2), v.y); cc = mix(gk, vec3(.78, .77, .74), .6); } else if (so4 < .78) { cv = step(w.y * (.2 * r2), v.y) * (.80 + .20 * step(.5, fract(v.y / .05))); cc = vec3(.78, .77, .74) * (.80 + .25 * fract(v.y / .05)); } else if (so4 < .84) { cv = 1.; cc = gk * plooi; }
              // planten en vazen in de vensterbank
              if (!werk && so_ != ${G.DEUREN} && so_ != ${G.BALKON} && ver < 55.) for (int i = 0; i < 3; i++) { float ri = h21(vec2(float(i) * 3.7 + r1 * 13., sd * 41.)); if (ri < .58) continue; float sr = fract(ri * 13.7), ho = .10 + .07 * fract(ri * 7.); vec2 k = v - vec2(w.x * (.18 + .32 * float(i)) + (sr - .5) * .2, 0.);
                if (k.y > 0. && k.y < ho && abs(k.x) < .046 + .016 * k.y / ho) { cv = 1.; cc = sr < .3 ? vec3(.5, .49, .46) : sr < .6 ? vec3(.24, .10, .05) : vec3(.05, .06, .07); }
                k.y -= ho; if (k.y < 0. || k.y > .5 || abs(k.x) > .26) continue; float n2 = texture2D(uNoise, k * 7. + ri).g;
                if (sr < .34) { float b = k.x * 34. - k.x * k.y * 26., hb = .20 + .22 * h21(vec2(floor(b), ri)); if (abs(b) < 2.6 && abs(fract(b) - .5) < .46 * sqrt(max(0., 1. - k.y / hb))) { cv = 1.; cc = vec3(.040, .085, .035) * (.5 + n2); } } // vrouwentong
                else if (sr < .62) { float ri = fract(sr * 37.) < .5 ? -1. : 1., q0 = clamp(k.y / .42, 0., 1.); if (k.y < .42 && abs(k.x - ri * .15 * q0 * q0) < .0035 + .002 * q0) { cv = 1.; cc = vec3(.05, .09, .03); }
                  for (int i = 0; i < 5; i++) { float g = float(i), q = .54 + .115 * g; vec2 e = vec2(k.x, k.y) - vec2(ri * .15 * q * q + (i % 2 == 0 ? .017 : -.015), .42 * q + .010 * sin(g * 2.4)); float r = length(e); if (r < .034 * (.70 + .30 * abs(cos(2.5 * atan(e.y, e.x) + .6 + g)))) { cv = 1.; cc = (sr < .5 ? vec3(.74, .71, .69) : vec3(.46, .12, .30)) * (.62 + .42 * smoothstep(.034, .004, r) + .15 * n2); if (r < .007) cc = vec3(.45, .20, .05); } }
                  if (abs(k.x) < .12 && abs(k.y - abs(k.x) * .5) < .020 * (1. - abs(k.x) / .13)) { cv = 1.; cc = vec3(.03, .08, .025); } } // orchidee
                else if (length((k - vec2(0., .15)) / vec2(.15, .17)) + (texture2D(uNoise, k * 2.6 + ri).r - .5) * 1.1 + (n2 - .5) * .8 < .80) { cv = 1.; cc = vec3(.035, .080, .022) * (.3 + 1.6 * n2); } }
              gc = mix(gc, cc * .74, cv * na); ge = mix(ge, cc * lk * aan * .34, cv); dicht_ = cv; }
            else if (mat) { gc = so_ == ${G.KERK} ? vec3(.035, .040, .045) * (.7 + .8 * h21(floor(g * vec2(9., 7.)))) : vec3(.16, .17, .17); ge = so_ == ${G.KERK} ? vec3(.5, .3, .12) * .10 : vec3(1., .76, .48) * .26 * step(r5, .35); }
            else ge = vec3(1., .70, .40) * .20 * step(r5, werk ? .45 : .5);
            // wat het glas weerkaatst: onderin de overkant van de straat, daarboven lucht
            vec3 R = reflect(V, N); float az = atan(R.x, R.z), kim = .10 + .16 * texture2D(uNoise, vec2(az * .9 + sd * .02, .3)).r + .05 * texture2D(uNoise, vec2(az * 5., .7)).g, lucht = smoothstep(kim - .012, kim + .012, R.y), cs = clamp(-dot(V, N), 0., 1.), gs = mix(3.4, 1., pow(1. - cs, 3.)) * mix(.36, 1., lucht);
            float scherm = (vl & 128) != 0 && !werk && fract(r2 * 5.) < .8 ? step(w.y * (1. - .25 - .75 * r3), q.y) : 0.;
            oc = gc; oe = ge * max(uWx.w * 1.5, so_ == ${G.WINKEL} ? .24 : 0.); orr = .035; osp = gs; vec3 sn = texture2D(uNoise, p / 2.6 + sd).rgb - .5; { vec2 pt = vec2(h21(vec2(m1.v + id.x * 41., vS.z + id.y * 7.)), h21(vec2(m1.v + id.x * 41. + 3., vS.z + id.y * 7. + 90.))) - .5; on = normalize(N + Ta * (sn.x * .012 + pt.x * .022) + Ba * (sn.y * .012 + pt.y * .022)); }
            if (roe == 2 && la < .5) { float hc = h21(m1.c + vS.z); vec3 kl = hc < .50 ? vec3(.10, .11, .10) : hc < .68 ? vec3(.26, .19, .04) : hc < .80 ? vec3(.17, .020, .014) : hc < .91 ? vec3(.035, .11, .045) : vec3(.025, .060, .15); float kn = smoothstep(.10, .03, pix); oc = mix(vec3(.085, .08, .06), kl, kn) * .8; oe = mix(vec3(.25, .20, .11), kl * 2.2, kn) * step(r5, .52) * uWx.w * 1.3; oc = mix(oc, vec3(.07, .072, .076), m1.r * .9); oe *= 1. - m1.r; osp = 1.5; orr = .12; on = normalize(on + (Ta * (fract(hc * 7.) - .5) + Ba * (fract(hc * 13.) - .5)) * .05); } if (scherm > .5) { oc = vec3(.055, .057, .06) * (.85 + .2 * fi); oe *= .15; orr = .8; osp = 1.; on = N; }
            float zijk = max(0., l2 - la); oc = mix(oc, ko * .55, zijk); osp = mix(osp, 1., max(la, zijk)); orr = mix(orr, .42, max(la, zijk)); oe *= 1. - max(la, zijk); oc = mix(oc, ko, la); if (la > .5) on = normalize(N + Ta * m1.n.x + Ba * m1.n.y);
          } } }
      // zon in de opening: loopt de straal vanaf dit punt vrij naar buiten?
      if (z > 0.) { if (so.z > .01) { vec2 a = h + so.xy / so.z * z; float zf = pix + .012 + z * .02; oz = so_ == ${G.GALERIJ} || so_ == ${G.PARKEER} ? bak(a.y, 0., s.y, zf) : bak(a.x, 0., s.x, zf) * bak(a.y, 0., s.y, zf); } else oz = dot(on, N) > .5 ? 1. : 0.; oz = mix(1., oz, max(wijd, step(1., D))); }
      if (dot(on, N) < .5) oz *= step(0., dot(on, uSunW));
      c = mix(c, oc, open); gN = normalize(mix(gN, on, step(.5, open))); gRough = mix(gRough, orr, open); gSpec = mix(1., osp, open); gMetal = mix(gMetal, om, open); gAO = mix(gAO, oa, open); gZon = mix(zonw, oz, open); gEm = oe * open; nat = 1. - open * .8; } } }
  if (so_ == 0) gZon = zonw;
  gHo = dak ? 0. : 1. - smoothstep(4.6, 8.2, vU.y); c *= mix(1., dak ? .62 : .78, uWx.x * nat); gRough = mix(gRough, gRough * (dak ? .45 : .7), uWx.x * nat); 
#ifdef GAT
  if (weg) discard;
  if (L > 13.5 && ruw_ > 0. && !gat_) { float e = ruw_ * ruw_; gN = normalize(gN + Ta * (.75 * sin(p.y * 4.7 + p.x * 1.9) + .35 * sin(p.y * 11.3)) * e + Ba * .55 * sin(p.x * 5.3 + p.y * 3.1) * e); gRough = mix(gRough, .62, e); }
  if (ruw_ > 0. && !gat_ && L < 13.5) { float h = h21(floor(p / .031) + 5.); if (h < ruw_ * .55) { c = mix(c, c * 1.35 + .05, .6); gRough = .97; gAO *= .8; } } /* afgesprongen hoekjes */
  if (kier > 0. && !gat_) { c *= 1. - .82 * kier; gAO *= 1. - .7 * kier; gZon *= 1. - kier; gSpec *= 1. - kier; }
  if (gruis > 0. && !gat_) { float g = gruis * smoothstep(.42, .80, fi * .35 + texture2D(uNoise, p * 1.3).r * .35 + texture2D(uNoise, p * 6.1).g * .30 + gruis * .12); c = mix(c, vec3(.33, .295, .255), g * .30); gRough = mix(gRough, .95, g); }
#endif
  diffuseColor.rgb = c;`;

/** Scheur in een muur. In metselwerk loopt hij als een trapje door de voegen, in stucwerk grillig. o = begin, s = kant op, n = aantal lagen omhoog, w = wijdte onderaan */
const SCHEUR = /* glsl */`
float scheur(vec2 p, vec2 o, float s, float n, float w, int vb, vec2 f, float z) {
  float laag = vb == 3 ? .05 : LH, j0 = floor(o.y / laag), j = floor(p.y / laag), d = j - j0; if (d < 0. || d > n || abs(p.x - o.x) > n * .14 + .6) return 0.; w = w * (1. - d / n) * (.75 + .5 * sin(d * 1.3 + z)) + .0012;
  if (vb < 0) { float y = p.y - o.y, x = o.x + s * y * .62 + .09 * sin(y * 6.1 + z) + .035 * sin(y * 17. + z * 3.) + .02 * sin(y * 41. + z); return clamp((w * .5 - abs(p.x - x) * .8) / f.x + .5, 0., 1.) * min(1., w / f.x); }
  float k = floor(o.x / .11 + .5); k += mod(k + j0, 2.); /* meestal een halve steen opzij per laag, soms recht omhoog door een steen */
  #define SX(d, j) (.11 * (k + s * floor((d) * (.62 + .30 * sin(z * 5.)) + .9 * sin((d) * .47 + z) + .6 * sin((d) * 1.21 + z * 2.) - .9 * sin(z) - .6 * sin(z * 2.) + .5)) - (vb == 0 && mod(j, 2.) > .5 ? .055 : 0.))
  float x = SX(d, j), v = clamp((w * .5 - abs(p.x - x)) / f.x + .5, 0., 1.) * min(1., w / f.x), y = p.y - j * laag; bool op = y > laag * .5; float e = op ? 1. : -1., x1 = SX(d + e, j + e), h = clamp((w * .5 - (op ? laag - y : y)) / f.y + .5, 0., 1.) * min(1., w / f.y) * step(min(x, x1) - w * .5, p.x) * step(p.x, max(x, x1) + w * .5); return d + e < 0. ? v : max(v, h); }
`;
const RAAM = /* glsl */`
struct Rm { float h; float d; vec2 n; float v; float g; float r; vec2 c; };
/** raam in een kozijn. w = maat, n en nb = ruiten naast elkaar onder en boven, ty = hoogte van het bovenlicht, sx = plek van een smalle ruit opzij, fk = breedte van het kozijn, fr = breedte van het draaiende deel, roe = 1 roeden, 2 glas in lood.
 *  Geeft h = hout, d = hout van het draaiende deel, n = helling van het profiel, v = nummer van de ruit, g = naad, r = roede of lood, c = ruitje in het lood */
Rm raam(vec2 g, vec2 w, float n, float nb, float ty, float sx, float fk, float fr, vec2 f, int roe) {
  bool bo = g.y > ty; float k = bo ? nb : n, b = w.x / k, i = clamp(floor(g.x / b), 0., k - 1.), x = g.x - i * b, m = fk * .62, l = x - (i < .5 ? fk : m), r = b - x - (i > k - 1.5 ? fk : m), o = g.y - (bo ? ty + m : fk), t = (bo || ty > 90. ? w.y - fk : ty - m) - g.y;
  if (sx < 90. && !bo) { if (g.x < sx) r = min(r, sx - m - g.x); else { l = min(l, g.x - sx - m); i += 5.; } }
  float z = min(min(l, r), min(o, t)), pix = max(f.x, f.y), hor = z == l || z == r ? 1. : 0., e = max(mix(f.y, f.x, hor), 1e-4), h = 1. - clamp((z - fr) / e + .5, 0., 1.), d = fr > 0. ? clamp(z / e + .5, 0., 1.) : 0., nabij = smoothstep(.020, .006, pix), ro = 0.; vec2 dir = z == l ? vec2(1., 0.) : z == r ? vec2(-1., 0.) : z == o ? vec2(0., 1.) : vec2(0., -1.), c = vec2(0.);
  if (roe > 0) { vec2 a = vec2(l, o) - fr, s = max(vec2(l + r, o + t) - 2. * fr, vec2(.05)), q = max(floor(s / (roe == 2 ? vec2(.15, .19) : vec2(.34, .42)) + .5), vec2(1.)), v = a / s * q, y = abs(fract(v + .5) - .5) * s / q; float br = roe == 2 ? .004 : .012; ro = 1. - clamp((y.x - br) / max(f.x, 1e-4) + .5, 0., 1.) * clamp((y.y - br) / max(f.y, 1e-4) + .5, 0., 1.); c = floor(v); if (roe == 1) { d = max(d * h, ro * (1. - h)) / max(max(h, ro), 1e-3); h = max(h, ro); } }
  return Rm(h, d, dir * nabij * (bak(z, fr - .015, fr, e) * .75 + bak(z, -.008, 0., e) * .55 - (fr > 0. ? bak(z, .006, .015, e) * .45 : 0.)), i + (bo ? 20. : 0.), fr > 0. ? bak(z, 0., .006, e) * smoothstep(.030, .008, pix) : 0., ro, c);
}
`;
/** gat: versie die stenen kan weglaten; alleen voor stukken gevel waar een gat in zit, want dat kost overal tijd */
export const gevelMat = (gat = false) => surface({ key: gat ? 'gevelgat' : 'gevel', u: gat ? { ...TX, ...GAT } : TX, def: gat ? { GEVEL: 1, GAT: 1 } : { GEVEL: 1 }, vh: VH, v: 'vNo = objectNormal; vU = u * .01 - vec2(0., 1.); vO = vec4(op.xy * .01 - vec2(0., 1.), op.zw * .01); vR = rp * .01; vS = st; vC = kl; vX = ex;', fh: FH + RAAM + (gat ? `uniform int uGk; uniform vec4 uGa[${MAXGAT}], uGb[${MAXGAT}], uGd[${MAXGAT}];\n` + GATRAND + SCHEUR : ''), f: F });

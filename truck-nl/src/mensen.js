// Mensen op straat. Alle figuren staan in één groep punten en worden met één opdracht getekend; elk mens heeft een
// eigen rij in de bottentextuur (houding, kledingkleur) en een eigen laag in de fototextuur.
// De modellen, foto's en bewegingen komen uit Microsoft Rocketbox (MIT-licentie, zie README).
import * as T from 'three';
import { surface, own } from './materials.js';
import { OVERAL } from './zon.js';
import { pak, kolom, Skelet, Bewegingen, NB, RIJ } from './skelet.js';
const { min, max, cos, sin, hypot, PI } = Math, MAX = 256, LOD = 4;
export const ZONE = { huid: 0, haar: 1, boven: 2, broek: 3, schoen: 4, oog: 5, vast: 6, bril: 7 };

const HUID = /* glsl */`attribute vec4 b4, w4; attribute vec2 oc, tuv, za; uniform highp sampler2D uBot;
void huid(float rij, inout vec3 p, inout vec3 n) { ivec4 b = ivec4(b4 + .5) * 3; int r = int(rij); vec4 k = texelFetch(uBot, ivec2(${NB * 3}, r), 0); float z = za.x * 255.; if (z > 1.5 && z < 3.5) p += n * k.y; vec4 a0 = vec4(0.), a1 = a0, a2 = a0;
  for (int i = 0; i < 4; i++) { float w = w4[i]; if (w <= 0.) break; a0 += texelFetch(uBot, ivec2(b[i], r), 0) * w; a1 += texelFetch(uBot, ivec2(b[i] + 1, r), 0) * w; a2 += texelFetch(uBot, ivec2(b[i] + 2, r), 0) * w; } vec4 q = vec4(p, 1.); p = vec3(dot(a0, q), dot(a1, q), dot(a2, q)); n = normalize(vec3(dot(a0.xyz, n), dot(a1.xyz, n), dot(a2.xyz, n))); }
vec3 uitOct(vec2 e) { vec3 v = vec3(e, 1. - abs(e.x) - abs(e.y)); if (v.z < 0.) v.xy = (1. - abs(v.yx)) * vec2(v.x >= 0. ? 1. : -1., v.y >= 0. ? 1. : -1.); return normalize(v); }
`, SCH = (32767 / 16000).toFixed(7);
const mensMat = u => surface({ key: 'mens', u, def: { HUIDL: 1 }, vh: HUID + 'varying vec2 vTu; varying vec3 vNw; varying vec2 vZa; flat varying vec4 vKl, vBo, vBr;',
  vn: `float rij_ = getIndirectIndex(gl_DrawID); vec3 pm_ = position * ${SCH}; objectNormal = uitOct(oc); huid(rij_, pm_, objectNormal); vNw = mat3(modelMatrix) * mat3(batchingMatrix) * objectNormal; { int r = int(rij_); vKl = texelFetch(uBot, ivec2(${NB * 3}, r), 0); vBo = texelFetch(uBot, ivec2(${NB * 3 + 1}, r), 0); vBr = texelFetch(uBot, ivec2(${NB * 3 + 2}, r), 0); } vTu = tuv; vZa = za;`, v: 'transformed = pm_;',
  fh: 'uniform highp sampler2DArray uMk, uMn; varying vec2 vTu; varying vec3 vNw; varying vec2 vZa; flat varying vec4 vKl, vBo, vBr;', f: /* glsl */`
  float z = floor(vZa.x * 255. + .5); vec3 tu = vec3(vTu, vKl.x); vec4 t = texture(uMk, tu); if ((z == 1. || z == 7.) && t.a < .5) discard; vec3 c = t.rgb; vec3 n = normalize(vNw) * (gl_FrontFacing ? 1. : -1.);
  { vec2 m = texture(uMn, tu).rg * 2. - 1.; m *= z == 0. ? .8 : 1.15; vec3 q0 = dFdx(vWP), q1 = dFdy(vWP), a = cross(q1, n), b = cross(n, q0); vec2 s0 = dFdx(vTu) * vec2(1., 1.5), s1 = dFdy(vTu) * vec2(1., 1.5); vec3 tx = a * s0.x + b * s1.x, ty = a * s0.y + b * s1.y; float d = max(dot(tx, tx), dot(ty, ty)); if (d > 0.) { d = inversesqrt(d); n = normalize(n * sqrt(max(.05, 1. - dot(m, m))) + tx * d * m.x + ty * d * m.y); } }
  gN = n; gAO = .35 + .65 * vZa.y; float l = dot(c, vec3(.2126, .7152, .0722)), nat = uWx.x; gRough = .86; gSpec = .55;
  if (z == 0.) { gRough = .47; gSpec = .8; gDoor = c * vec3(1., .30, .16); }
  else if (z == 1.) { c *= vKl.z; gRough = .52; gSpec = .7; }
  else if (z == 2.) { c = mix(c, vBo.rgb * l, vBo.a); }
  else if (z == 3.) { c = mix(c, vBr.rgb * l, vBr.a); gRough = .9; }
  else if (z == 4.) { c *= vKl.w; gRough = .48; gSpec = .9; }
  else if (z == 5.) { gRough = .10; gSpec = 1.; }
  else if (z == 7.) { gRough = .15; gSpec = 1.; }
  if (nat > 0. && z > .5 && z < 4.5) { c *= 1. - .30 * nat * smoothstep(-.2, .8, n.y); gRough = mix(gRough, gRough * .72, nat); }
  diffuseColor.rgb = c;` }, { side: T.DoubleSide });
const diepMat = u => { const m = new T.MeshDepthMaterial({ side: T.DoubleSide }); m.onBeforeCompile = s => { Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTz; flat varying float vHa;\n' + HUID).replace('#include <begin_vertex>', `float rij_ = getIndirectIndex(gl_DrawID); vec3 transformed = position * ${SCH}, no_ = uitOct(oc); huid(rij_, transformed, no_); vTz = vec3(tuv, texelFetch(uBot, ivec2(${NB * 3}, int(rij_)), 0).x); { float z = za.x * 255.; vHa = z > .5 && z < 1.5 || z > 6.5 ? 1. : 0.; }`); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform highp sampler2DArray uMk; varying vec3 vTz; flat varying float vHa;').replace('#include <map_fragment>', 'if (vHa > .5 && texture(uMk, vTz).a < .5) discard;'); }; m.customProgramCacheKey = () => 'mensD'; return m; };

const _f = new T.Frustum(), _m = new T.Matrix4(), _b = new T.Sphere();
/** de groep: per camera een eigen lijst van wie er in beeld is en in welk detail */
class Groep extends T.Mesh {
  constructor(geo, mat, D) { super(geo, mat); this.isBatchedMesh = true; this.D = D; this.boundingSphere = OVERAL; this.zonT = 1; this.matrixAutoUpdate = this.matrixWorldAutoUpdate = false; this.castShadow = this.receiveShadow = true; const w = 64, h = MAX * 4 / w; this._matricesTexture = new T.DataTexture(new Float32Array(w * h * 4), w, h, T.RGBAFormat, T.FloatType); this._indirectTexture = new T.DataTexture(new Uint32Array(MAX), MAX, 1, T.RedIntegerFormat, T.UnsignedIntType); this._colorsTexture = null; this._multiDrawInstances = null; this._multiDrawStarts = new Int32Array(MAX); this._multiDrawCounts = new Int32Array(MAX); this._multiDrawCount = 0; this.n = 0; this.lod = new Uint8Array(MAX); this.wie = new Uint8Array(MAX); }
  _lijst(cam, extra) { const e = this._matricesTexture.image.data, I = this._indirectTexture.image.data; _f.setFromProjectionMatrix(_m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); let k = 0; for (let i = 0; i < this.n; i++) { const o = 16 * i; _b.center.set(e[o + 12], e[o + 13] + .9, e[o + 14]); _b.radius = 1.35; if (!_f.intersectsSphere(_b)) continue; const [s, c] = this.D[this.wie[i]].i[min(LOD - 1, this.lod[i] + extra)]; this._multiDrawStarts[k] = s * 4; this._multiDrawCounts[k] = c; I[k++] = i; } this._multiDrawCount = k; if (k) this._indirectTexture.needsUpdate = true; }
  onBeforeRender(r, sc, cam) { this._lijst(cam, cam === this.hoofd ? 0 : 1); }
  onBeforeShadow(r, o, cam, licht) { this._lijst(licht, 1); }
}

export class Mensen {
  /** basis: map met de bestanden; klein: 1 = foto's op halve maat */
  constructor(scene, renderer, basis, klein = 0) { this.scene = scene; this.r = renderer; this.basis = basis; this.klein = klein; this.M = []; this.af = []; this.g = null; }
  /** bestanden ophalen; de foto's komen daarna een voor een binnen (klaar[i]) */
  async laad() {
    const [a, l] = await Promise.all([pak(this.basis + 'mens.bin'), pak(this.basis + 'loop.bin')]); this.bew = new Bewegingen(l); const { kop, u } = a, N = kop.mens.length, V = kop.mens.reduce((s, m) => s + m.v, 0), J = kop.mens.reduce((s, m) => s + m.i.reduce((a, b) => a + b, 0), 0), pos = new Int16Array(V * 4), oc = new Int8Array(V * 2), uv = new Uint16Array(V * 2), b4 = new Uint8Array(V * 4), w4 = new Uint8Array(V * 4), za = new Uint8Array(V * 2), ix = new Uint32Array(J); let v0 = 0, i0 = 0;
    for (const m of kop.mens) {
      const sk = new Skelet(m, kop.ouder, u, this.bew.stand), n = m.v; let o = m.op + (NB * 15 + 12) * 4; for (let c = 0; c < 3; c++) o = kolom(u, o, n, Int16Array, pos, 4, v0 * 4 + c); for (let c = 0; c < 2; c++) o = kolom(u, o, n, Int8Array, oc, 2, v0 * 2 + c); for (let c = 0; c < 2; c++) o = kolom(u, o, n, Uint16Array, uv, 2, v0 * 2 + c); for (let c = 0; c < 4; c++) o = kolom(u, o, n, Uint8Array, b4, 4, v0 * 4 + c); for (let c = 0; c < 4; c++, o += n) for (let i = 0; i < n; i++) w4[(v0 + i) * 4 + c] = u[o + i]; for (let c = 0; c < 2; c++) o = kolom(u, o, n, Uint8Array, za, 2, v0 * 2 + c);
      const L = []; for (const k of m.i) { o = kolom(u, o, k, Uint16Array, ix, 1, i0); for (let i = 0; i < k; i++) ix[i0 + i] += v0; L.push([i0, k]); i0 += k; } this.M.push({ ...m, sk, i: L, vrouw: m.naam[0] === 'F' || m.naam.includes('Female'), klaar: false }); v0 += n;
    }
    const g = new T.BufferGeometry(), at = (k, a, s, nm) => g.setAttribute(k, new T.BufferAttribute(a, s, nm)); g.setAttribute('position', new T.InterleavedBufferAttribute(new T.InterleavedBuffer(pos, 4), 3, 0, true)); at('oc', oc, 2, true); at('tuv', uv, 2, true); at('b4', b4, 4, false); at('w4', w4, 4, true); at('za', za, 2, true); g.setIndex(new T.BufferAttribute(ix, 1)); g.boundingSphere = new T.Sphere(new T.Vector3(), 1e6);
    const bot = this.bot = new T.DataTexture(new Float32Array(RIJ * MAX * 4), RIJ, MAX, T.RGBAFormat, T.FloatType); this._foto(N); const u_ = this.u = { uBot: { value: bot }, uMk: { value: this.tk }, uMn: { value: this.tn } }; this.mat = own(u_, mensMat); const G = this.g = new Groep(g, this.mat, this.M); G.customDepthMaterial = diepMat(u_); G.layers.enable(1); G.visible = false; this.scene.add(G); return this;
  }
  /** lege lagen klaarzetten en de foto's op de achtergrond laten samenpersen */
  _foto(N) {
    const r = this.r, gl = r.getContext(), bc = this.bc = !!(r.extensions.get('WEBGL_compressed_texture_s3tc') && r.extensions.get('WEBGL_compressed_texture_s3tc_srgb') && r.extensions.get('EXT_texture_compression_rgtc')), k = this.klein + (bc ? 0 : 1), an = min(8, r.capabilities.getMaxAnisotropy()); const mk = (w, h, fmt, kleur, kan) => { const L = []; for (let a = w, b = h; ; a = max(1, a >> 1), b = max(1, b >> 1)) { L.push({ width: a, height: b, data: null }); if (a <= 4 && b <= 4 || a === 1 || b === 1) break; } const t = bc ? new T.CompressedArrayTexture(L, w, h, N, fmt, T.UnsignedByteType) : new T.DataArrayTexture(null, w, h, N); if (!bc) { t.format = kan === 4 ? T.RGBAFormat : T.RGFormat; t.mipmaps = L; } if (kleur) t.colorSpace = T.SRGBColorSpace; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.anisotropy = an; t.generateMipmaps = false; t.flipY = false; t.source.dataReady = false; t.needsUpdate = true; r.initTexture(t); return t; };
    const W = 1024 >> k, H = 1536 >> k; this.tk = mk(W, H, T.RGBA_S3TC_DXT5_Format, true, 4); this.tn = mk(W >> 1, H >> 1, T.RED_GREEN_RGTC2_Format, false, 2); this.wk = new Worker(new URL('./bc.js', import.meta.url), { type: 'module' }); this.wacht = [];
    const zet = (t, L, w, h, id, f, soort) => { r.state.bindTexture(gl.TEXTURE_2D_ARRAY, r.properties.get(t).__webglTexture); if (!bc) { r.state.pixelStorei(gl.UNPACK_ALIGNMENT, 1); r.state.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); r.state.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); } L.forEach((d, s) => { const a = max(1, w >> s), b = max(1, h >> s); if (bc) gl.compressedTexSubImage3D(gl.TEXTURE_2D_ARRAY, s, 0, 0, id, a, b, 1, f, d); else gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, s, 0, 0, id, a, b, 1, soort, gl.UNSIGNED_BYTE, d); }); };
    this.wk.onmessage = ({ data: d }) => { const m = this.M[d.id]; if (d.fout) { console.warn('mens', m.naam, d.fout); } else { zet(this.tk, d.k, d.w, d.h, d.id, 0x8C4F, gl.RGBA); zet(this.tn, d.n, d.nw, d.nh, d.id, 0x8DBD, gl.RG); m.klaar = true; } this.bezig = false; this._volgende(); };
  }
  /** foto's van deze mensen ophalen, in deze volgorde */
  haal(lijst) { for (const i of lijst) if (!this.M[i].vraag) { this.M[i].vraag = true; this.wacht.push(i); } this._volgende(); }
  _volgende() { if (this.bezig || !this.wacht.length) return; const id = this.wacht.shift(), n = this.M[id].naam, a = new URL(this.basis, location.href).href; this.bezig = true; this.wk.postMessage({ id, kleur: `${a}${n}_k.webp`, normaal: `${a}${n}_n.webp`, bc: this.bc, klein: this.klein + (this.bc ? 0 : 1) }); }
  begin(cam, hoogte) { this.cam = cam; this.n = 0; this.pxm = cam.projectionMatrix.elements[5] * hoogte / 2; if (this.g) this.g.hoofd = cam; }
  /** o: { m nummer, x, y, z voeten in de scène, a richting, s schaal, rol, hel, Q + P houding, na(sk, gq, gp) nabewerking, vrij = niet op de grond zetten, dik, haar, schoen, bo + br kledingkleur [r, g, b, mate] } */
  zet(o) {
    const m = this.M[o.m], G = this.g; if (!G || !m.klaar || this.n >= MAX) return false; const i = this.n++, D = this.bot.image.data, k = i * RIJ * 4, s = o.s || 1, sk = m.sk; sk.bouw(o.Q, o.P, _gq, _gp); if (o.na) o.na(sk, _gq, _gp); let dy = 0; if (!o.vrij) { dy = -sk.laag(_gq, _gp); if (o.ren) dy = max(0, dy); } sk.uit(_gq, _gp, D, k); const q = k + NB * 12;
    D[q] = o.m; D[q + 1] = o.dik || 0; D[q + 2] = o.haar ?? 1; D[q + 3] = o.schoen ?? 1; for (let c = 0; c < 4; c++) { D[q + 4 + c] = o.bo ? o.bo[c] : 0; D[q + 8 + c] = o.br ? o.br[c] : 0; }
    const e = G._matricesTexture.image.data, f = 16 * i, h = o.a - PI / 2, c = cos(h), n = sin(h); if (o.rol || o.hel) { _m.makeRotationY(h).multiply(_r.makeRotationX(o.hel || 0)).multiply(_r2.makeRotationZ(o.rol || 0)).multiply(_C); const t = _m.elements; for (let j = 0; j < 12; j++) e[f + j] = t[j] * s; } else { e[f] = -c * s; e[f + 1] = 0; e[f + 2] = n * s; e[f + 3] = 0; e[f + 4] = n * s; e[f + 5] = 0; e[f + 6] = c * s; e[f + 7] = 0; e[f + 8] = 0; e[f + 9] = s; e[f + 10] = 0; e[f + 11] = 0; } e[f + 12] = o.x; e[f + 13] = o.y + dy * s; e[f + 14] = o.z; e[f + 15] = 1;
    const p = this.cam.position, d = hypot(o.x - p.x, o.y + 1 - p.y, o.z - p.z), px = 1.8 * this.pxm / max(.5, d); G.lod[i] = px > 150 ? 0 : px > 62 ? 1 : px > 22 ? 2 : 3; G.wie[i] = o.m; return true;
  }
  end() { const G = this.g; if (!G) return; G.n = this.n; G.visible = this.n > 0; if (!this.n) return; this.bot.needsUpdate = true; G._matricesTexture.needsUpdate = true; }
}
const _gq = new Float64Array(NB * 4), _gp = new Float64Array(NB * 3), _r = new T.Matrix4(), _r2 = new T.Matrix4(), _C = new T.Matrix4().set(-1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 1);

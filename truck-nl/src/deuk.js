// Deuken in het blik. Elke beschadigde wagen krijgt een rij in een kleine tabel met zijn deuken; de videokaart buigt daarmee
// de platen: het voorste deel wordt platgedrukt, daarachter kreukt het blik in vouwen, en de motorkap klapt omhoog.
// Dezelfde rekensom staat hieronder ook in gewone code, voor alles wat meebeweegt: stuur, wissers, lampen.
import * as T from 'three';
const { max, min, abs, sin, cos, PI, hypot } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v, stap = (x, a, b) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const KOL = 14, RIJ = 40, data = new Float32Array(KOL * RIJ * 4), tafel = new T.DataTexture(data, KOL, RIJ, T.RGBAFormat, T.FloatType); tafel.needsUpdate = true;

/** barsten in een voorruit: R = de barsten, G = elk stukje glas staat net anders */
function spinnenweb() {
  const S = 1024, c = new OffscreenCanvas(S, S), x = c.getContext('2d', { willReadFrequently: true }); let z = 11; const r = () => (z = (z * 16807) % 2147483647) / 2147483647, n = 30, R = [], m = S / 2; let a = 0; const H = []; for (let i = 0; i < n; i++) H.push(a += .5 + r()); for (let i = 0; i < n; i++) { const h = H[i] / a * PI * 2, P = []; let q = h; for (let k = 0; k < 17; k++) { const d = 7 + (k / 16) ** 1.55 * (S * .47) * (.92 + .16 * r()); q += (r() - .5) * .07; P.push([m + cos(q) * d, m + sin(q) * d]); } R.push(P); }
  x.fillStyle = '#000'; x.fillRect(0, 0, S, S); for (let i = 0; i < n; i++) for (let k = 0; k < 16; k++) { const A = R[i], B = R[(i + 1) % n]; x.fillStyle = `rgb(0,${(r() * 255) | 0},0)`; x.beginPath(); x.moveTo(...A[k]); x.lineTo(...A[k + 1]); x.lineTo(...B[k + 1]); x.lineTo(...B[k]); x.fill(); }
  x.globalCompositeOperation = 'lighter'; x.lineCap = 'round'; const lijn = (P, w, k) => { x.strokeStyle = `rgba(255,0,0,${k})`; x.lineWidth = w; x.beginPath(); x.moveTo(...P[0]); for (const p of P.slice(1)) x.lineTo(...p); x.stroke(); };
  for (let i = 0; i < n; i++) { const len = 6 + ((r() * 12) | 0); lijn(R[i].slice(0, len), 2.6, .5); lijn(R[i].slice(0, len), 1.2, .9); if (r() < .6) lijn(R[i].slice(len - 1), 1, .55); } for (let i = 0; i < n; i++) for (let k = 1; k < 16; k++) { if (r() < .12 + k * .036) continue; const A = R[i][k], B = R[(i + 1) % n][k], j = [(A[0] + B[0]) / 2 + (r() - .5) * 9, (A[1] + B[1]) / 2 + (r() - .5) * 9]; lijn([A, j, B], 1 + r() * 1.3, .30 + .6 * r()); }
  for (let i = 0; i < 420; i++) { const d = r() ** 2.2 * 95, h = r() * PI * 2, l = 3 + r() * 13, q = r() * PI; x.strokeStyle = `rgba(255,0,0,${.25 + r() * .5})`; x.lineWidth = .8 + r() * 1.5; x.beginPath(); x.moveTo(m + cos(h) * d, m + sin(h) * d); x.lineTo(m + cos(h) * d + cos(q) * l, m + sin(h) * d + sin(q) * l); x.stroke(); }
  const t = new T.CanvasTexture(c); t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.anisotropy = 8; return t;
}
const kaal = new T.DataTexture(new Uint8Array(4), 1, 1); kaal.needsUpdate = true;
/** gedeelde uniforms: tabel met deuken en de barsten */
export const DU = { uDk: { value: tafel }, uBar: { value: kaal } };

export const DEUK = /* glsl */`
uniform highp sampler2D uDk;
float vouw(float x) { return abs(fract(x) - .5) * 4. - 1.; }
/** p: punt op het model, rij: rij in de tabel, sch: hoe sterk (1 = echt). d: x = gekreukt, y = raakvlak, z = glas stuk */
vec3 deuk(vec3 p, float rij, float sch, out vec3 d) {
  int R = int(rij + .5); vec4 h = texelFetch(uDk, ivec2(0, R), 0); vec3 u = vec3(0.); d = vec3(0., 0., h.w); vec2 rh = vec2(0., 1.);
  for (int i = 0; i < 6; i ++) { if (float(i) > h.x - .5) break;
    vec4 a = texelFetch(uDk, ivec2(2 + i * 2, R), 0), b = texelFetch(uDk, ivec2(3 + i * 2, R), 0); vec2 r = -a.wz, q = p.xz + a.yx; float c = b.x * sch, t = dot(q, r), s = abs(q.x * r.y - q.y * r.x), D = 2.2 * c + .30;
    float w = (1. - smoothstep(b.y, b.y + .20 + c * .55, s)) * smoothstep(b.z - .15 - c * .30, b.z + .05, p.y) * (1. - smoothstep(b.w - .05, b.w + .20 + c * .45, p.y)), g = clamp(1. - t / D, 0., 1.), v = c * g * g * w;
    u.xz += r * max(0., v - max(0., dot(u.xz, r))); float k = clamp(2.2 * c / D * g * w * smoothstep(.03, .22, c), 0., 1.); if (k > d.x) { d.x = k; rh = r; } d.y = max(d.y, w * smoothstep(.30 + c * .35, .0, t) * smoothstep(.02, .10, c));
    u.y += h.z * c * .46 * w * step(.7, abs(r.y)) * smoothstep(.52, .80, p.y) * sin(3.1416 * clamp(t / 1.1, 0., 1.)); }
  if (d.x > .002) { vec4 h2 = texelFetch(uDk, ivec2(1, R), 0); float z = h2.x, hf = h2.w, A = h.y * d.x * min(1., .25 + sch), l = dot(p.xz, rh), m = p.x * rh.y - p.z * rh.x; vec3 q = vec3(l, p.y, m) + z * vec3(3.1, 1.7, 2.3); // verfrommeld blik: vouwen in willekeurige richtingen, die elkaar ombuigen
    float s1 = vouw(dot(q, vec3(.62, .35, .70)) * 1.05), s2 = vouw(dot(q, vec3(.30, -.78, .55)) * 1.70 + s1 * .24), s3 = vouw(dot(q, vec3(-.71, .44, .55)) * 2.7 + s2 * .26 + s1 * .11), s4 = vouw(dot(q, vec3(.55, .63, -.55)) * 4.4 + s1 * .31 + s3 * .12), s5 = vouw(dot(q, vec3(-.42, -.50, .76)) * 7.3 + s3 * .34 + s2 * .17);
    vec3 k = vec3(0., s2 * .46 + s3 * .30 * hf + s5 * .10 * hf, 0.); k.xz = vec2(rh.y, -rh.x) * (s3 * .42 * hf + s1 * .30 + s4 * .12 * hf) + rh * (s1 * .62 + s2 * .34 + s4 * .17 * hf + s5 * .09 * hf);
#ifdef HOEKPUNT
    A *= h2.z; // grote platen hebben te weinig hoekpunten voor de vouwen: daar doet alleen de spiegeling het werk
#endif
    u += k * A; }
  return p + u;
}`;
/** in de fragmentshader: vPo = punt op het onbeschadigde model, fMw = draaiing van het model in de wereld */
export const DEUKN = /* glsl */`
vec3 deukN(vec3 N, vec3 p, vec2 f, mat3 M) { vec3 n = normalize(N * M), t = normalize(cross(n, abs(n.y) < .9 ? vec3(0., 1., 0.) : vec3(1., 0., 0.))), b = cross(n, t), d; const float e = .007; vec3 a = deuk(p, f.x, f.y, d), m = cross(deuk(p + t * e, f.x, f.y, d) - a, deuk(p + b * e, f.x, f.y, d) - a); return dot(m, m) > 1e-13 ? M * normalize(m) : normalize(N); }
uniform sampler2D uBar;
/** x = barst, y = stukje glas; q: plek op de ruit in meters, m: middelpunt van de klap, k: hoe stuk (0-1) */
vec2 web(vec2 q, vec2 m, float S, float a, float k) { vec2 u = (q - m) / S; float r = length(u); if (r > .5) return vec2(0.); u = mat2(cos(a), sin(a), -sin(a), cos(a)) * u; return texture2D(uBar, u + .5).rg * vec2(1., .8) * smoothstep(k * .62, k * .40, r); }
vec2 barst(vec3 p, vec3 n, float k, vec2 z) { vec2 q = abs(n.x) > .75 ? vec2(p.z * 1.3 + 3.7 * z.x, p.y) : p.xy, m = vec2(z.y, abs(n.x) > .75 ? p.y - fract(p.y + .5) + .5 : 0.); return max(max(web(q, vec2(z.y, 1.15 + 1.2 * step(1.9, p.y)), 2.3, z.x * 6., k), web(q, vec2(z.y + .75, .92 + 1.3 * step(1.9, p.y)), 1.7, z.x * 17., k * .9 - .15)), web(q, vec2(z.y - .82, 1.22 + 1.25 * step(1.9, p.y)), 1.5, z.x * 31., k * .9 - .25)); }`;

// hoeveel het blik golft (m), of er een motorkap is die opklapt, hoeveel de vorm zelf meedoet, hoe fijn de kreukels zijn
const SOORT = { auto: [.075, 1, 1, 1], bus: [.055, 0, .4, .5], trekker: [.050, 0, 1, 1], bak: [.036, 0, .22, .35], licht: [.03, 0, 1, 1] };
export const Deuken = {
  n: 1, oud: 1, begin() { this.n = 1; if (DU.uBar.value === kaal && this.nodig) DU.uBar.value = spinnenweb(); },
  /** D: deuken, soort: kreukzone, glas: 0-1; geeft het rijnummer, 0 = onbeschadigd */
  rij(D, soort, glas = 0) {
    if (!D?.length && glas < .02 || this.n >= RIJ) return 0; this.nodig = true; const j = this.n++, o = j * KOL * 4, S = SOORT[soort] || SOORT.auto; let n = 0, z = 0, m = 0, l = 0; for (const d of D || []) { if (n >= 6 || d.c < .012) continue; const k = o + 8 + n * 8; data[k] = d.f; data[k + 1] = d.l; data[k + 2] = d.rf; data[k + 3] = d.rl; data[k + 4] = d.c; data[k + 5] = d.hw; data[k + 6] = d.y0; data[k + 7] = d.y1; if (d.c > m) { m = d.c; z = d.zaad; l = d.l; } n++; } data[o] = n; data[o + 1] = S[0]; data[o + 2] = S[1]; data[o + 3] = glas; data[o + 4] = z || 1.7; data[o + 5] = clamp(-l, -.7, .7); data[o + 6] = S[2]; data[o + 7] = S[3]; return j;
  },
  end() { if (this.n > 1 || this.oud > 1) tafel.needsUpdate = true; this.oud = this.n; },
};
/** hoe ver schuift een punt van het model op (zonder vouwen): [x, z] */
export function schuif(D, x, y, z, sch = 1) { let ux = 0, uz = 0; for (const d of D || []) { const rx = -d.rl, rz = -d.rf, qx = x + d.l, qz = z + d.f, c = d.c * sch, t = qx * rx + qz * rz, s = abs(qx * rz - qz * rx), Dd = 2.2 * c + .30, w = (1 - stap(s, d.hw, d.hw + .20 + c * .55)) * stap(y, d.y0 - .15 - c * .30, d.y0 + .05) * (1 - stap(y, d.y1 - .05, d.y1 + .20 + c * .45)), g = clamp(1 - t / Dd, 0, 1), v = c * g * g * w, k = max(0, v - max(0, ux * rx + uz * rz)); ux += rx * k; uz += rz * k; } return [ux, uz]; }
/** hoe kapot is het glas na deze deuken? */
export const glasStuk = (D, dv = 0, om = false) => { let k = om ? .8 : dv > 5 ? min(.6, (dv - 5) * .08) : 0; for (const d of D || []) k = max(k, clamp((d.c - .16) * 1.9, 0, 1) * (d.y1 > .9 ? 1 : .5) * (abs(d.rf) > .7 ? 1 : .8)); return clamp(k, 0, 1); };
void hypot;

// Worker: foto's van mensen uitpakken en samenpersen tot blokken die de videokaart zelf leest (BC3 voor kleur
// met doorzichtigheid, BC5 voor de normaal). Dat scheelt een factor vier in videogeheugen.
const { min, max, sqrt, abs, round } = Math;
/** kleurblok van 4 x 4 (BC1): eindpunten langs de hoofdrichting, daarna eenmaal bijgesteld met kleinste kwadraten */
const R = new Float64Array(16), G = new Float64Array(16), B = new Float64Array(16), K = new Uint8Array(16), VOLG = [0, 2, 3, 1];
const p565 = (r, g, b) => (max(0, min(31, round(r * 31 / 255))) << 11) | (max(0, min(63, round(g * 63 / 255))) << 5) | max(0, min(31, round(b * 31 / 255)));
function kleur(uit, o) {
  let mr = 0, mg = 0, mb = 0; for (let i = 0; i < 16; i++) { mr += R[i]; mg += G[i]; mb += B[i]; } mr /= 16; mg /= 16; mb /= 16; let a = 0, b = 0, c = 0, d = 0, e = 0, f = 0; for (let i = 0; i < 16; i++) { const x = R[i] - mr, y = G[i] - mg, z = B[i] - mb; a += x * x; b += x * y; c += x * z; d += y * y; e += y * z; f += z * z; }
  let x = 1, y = 1.2, z = .8; for (let k = 0; k < 4; k++) { const u = a * x + b * y + c * z, v = b * x + d * y + e * z, w = c * x + e * y + f * z, l = max(abs(u), abs(v), abs(w)); if (l < 1e-6) break; x = u / l; y = v / l; z = w / l; } const l = sqrt(x * x + y * y + z * z); x /= l; y /= l; z /= l;
  let lo = 1e9, hi = -1e9; for (let i = 0; i < 16; i++) { const t = (R[i] - mr) * x + (G[i] - mg) * y + (B[i] - mb) * z; if (t < lo) lo = t; if (t > hi) hi = t; } let r0 = mr + x * hi, g0 = mg + y * hi, b0 = mb + z * hi, r1 = mr + x * lo, g1 = mg + y * lo, b1 = mb + z * lo, c0 = 0, c1 = 0, m = 0;
  for (let k = 0; k < 2; k++) {
    c0 = p565(r0, g0, b0); c1 = p565(r1, g1, b1); if (c0 === c1) break; const X0 = (c0 >> 11) * 255 / 31, Y0 = (c0 >> 5 & 63) * 255 / 63, Z0 = (c0 & 31) * 255 / 31, dx = (c1 >> 11) * 255 / 31 - X0, dy = (c1 >> 5 & 63) * 255 / 63 - Y0, dz = (c1 & 31) * 255 / 31 - Z0, s = 3 / (dx * dx + dy * dy + dz * dz); let aa = 0, ab = 0, bb = 0, ar = 0, ag = 0, ab_ = 0, br = 0, bg = 0, bb_ = 0;
    for (let i = 0; i < 16; i++) { const t = max(0, min(3, round(((R[i] - X0) * dx + (G[i] - Y0) * dy + (B[i] - Z0) * dz) * s))); K[i] = t; const v = t / 3, u = 1 - v; aa += u * u; ab += u * v; bb += v * v; ar += u * R[i]; ag += u * G[i]; ab_ += u * B[i]; br += v * R[i]; bg += v * G[i]; bb_ += v * B[i]; }
    if (k) break; const D = aa * bb - ab * ab; if (D < 1e-3) break; r0 = (ar * bb - br * ab) / D; g0 = (ag * bb - bg * ab) / D; b0 = (ab_ * bb - bb_ * ab) / D; r1 = (br * aa - ar * ab) / D; g1 = (bg * aa - ag * ab) / D; b1 = (bb_ * aa - ab_ * ab) / D;
  }
  if (c0 !== c1) { const om = c0 < c1; for (let i = 15; i >= 0; i--) m = m << 2 | VOLG[om ? 3 - K[i] : K[i]]; if (om) [c0, c1] = [c1, c0]; } uit[o] = c0 & 255; uit[o + 1] = c0 >> 8; uit[o + 2] = c1 & 255; uit[o + 3] = c1 >> 8; uit[o + 4] = m & 255; uit[o + 5] = m >> 8 & 255; uit[o + 6] = m >> 16 & 255; uit[o + 7] = m >>> 24;
}
/** blok met één waarde per punt (BC4), acht tussenstappen */
const V8 = [0, 2, 3, 4, 5, 6, 7, 1];
function los(A, uit, o) { let lo = 255, hi = 0; for (let i = 0; i < 16; i++) { if (A[i] < lo) lo = A[i]; if (A[i] > hi) hi = A[i]; } uit[o] = hi; uit[o + 1] = lo; if (hi === lo) { uit.fill(0, o + 2, o + 8); return; } const s = 7 / (hi - lo); let w = 0, n = 0, p = o + 2; for (let i = 0; i < 16; i++) { w |= V8[round((hi - A[i]) * s)] << n; n += 3; while (n >= 8) { uit[p++] = w & 255; w >>= 8; n -= 8; } } }
const A4 = new Uint8Array(16), B4 = new Uint8Array(16);
/** rgba (4 per punt) of xy (2 per punt) naar blokken van 16 bytes */
function pers(P, w, h, rgba) {
  const bw = max(1, w + 3 >> 2), bh = max(1, h + 3 >> 2), uit = new Uint8Array(bw * bh * 16); let o = 0; for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++, o += 16) {
    if (rgba) { let vol = true; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const q = (min(h - 1, 4 * y + j) * w + min(w - 1, 4 * x + i)) * 4, k = 4 * j + i; R[k] = P[q]; G[k] = P[q + 1]; B[k] = P[q + 2]; A4[k] = P[q + 3]; if (A4[k] !== 255) vol = false; } if (vol) { uit[o] = uit[o + 1] = 255; } else los(A4, uit, o); kleur(uit, o + 8); }
    else { for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const q = (min(h - 1, 4 * y + j) * w + min(w - 1, 4 * x + i)) * 2, k = 4 * j + i; A4[k] = P[q]; B4[k] = P[q + 1]; } los(A4, uit, o); los(B4, uit, o + 8); } } return uit;
}
/** halve maat: gemiddelde van vier punten */
function half(P, w, h, n) { const W = max(1, w >> 1), H = max(1, h >> 1), u = new Uint8ClampedArray(W * H * n); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const a = (min(h - 1, 2 * y) * w + min(w - 1, 2 * x)) * n, b = (min(h - 1, 2 * y) * w + min(w - 1, 2 * x + 1)) * n, c = (min(h - 1, 2 * y + 1) * w + min(w - 1, 2 * x)) * n, d = (min(h - 1, 2 * y + 1) * w + min(w - 1, 2 * x + 1)) * n; for (let k = 0; k < n; k++) u[(y * W + x) * n + k] = (P[a + k] + P[b + k] + P[c + k] + P[d + k] + 2) >> 2; } return [u, W, H]; }
/** haren houden in de verte evenveel dekking: doorzichtigheid per verkleining bijstellen */
function dek(P, doel) { const H = new Uint32Array(256); let n = 0; for (let i = 3; i < P.length; i += 4) { H[P[i]]++; n++; } let k = n * doel, s = 255; while (s > 1 && k > H[s]) { k -= H[s]; s--; } const f = 128 / max(24, s); if (f > 1.01 || f < .99) for (let i = 3; i < P.length; i += 4) P[i] = min(255, P[i] * f); }
async function punten(url, klein) { const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status); const b = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), w = b.width >> klein, h = b.height >> klein, c = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true }); c.imageSmoothingQuality = 'high'; c.drawImage(b, 0, 0, w, h); b.close(); return [c.getImageData(0, 0, w, h).data, w, h]; }
/** alle verkleiningen; bc = blokken, anders gewone punten */
function reeks(P, w, h, n, bc) { const L = []; let dekking = 0; if (n === 4) { let a = 0; for (let i = 3; i < P.length; i += 4) if (P[i] > 127) a++; dekking = a / (P.length / 4); } for (let s = 0; ; s++) { if (n === 4 && s) dek(P, dekking); L.push(bc ? pers(P, w, h, n === 4) : new Uint8Array(P)); if (w <= 4 && h <= 4 || w === 1 || h === 1) break; [P, w, h] = half(P, w, h, n); } return L; }
self.onmessage = async ({ data: { id, kleur: u, normaal: v, bc, klein } }) => {
  try {
    const [p, w, H] = await punten(u, klein), h = H * 3 / 4, K4 = new Uint8ClampedArray(w * h * 4); K4.set(p.subarray(0, w * h * 4)); for (let y = 0, van = h * 2 / 3; y < h / 3; y++) for (let x = 0; x < w; x++) K4[((van + y) * w + x) * 4 + 3] = p[((h + y) * w + x) * 4]; const k = reeks(K4, w, h, 4, bc);
    const [q, nw, nh] = await punten(v, klein), m = nw >> 1, N2 = new Uint8ClampedArray(m * nh * 2); for (let y = 0; y < nh; y++) for (let x = 0; x < m; x++) { N2[(y * m + x) * 2] = q[(y * nw + x) * 4]; N2[(y * m + x) * 2 + 1] = q[(y * nw + x + m) * 4]; } const n = reeks(N2, m, nh, 2, bc); self.postMessage({ id, k, n, w, h, nw: m, nh }, [...k, ...n].map(a => a.buffer));
  } catch (e) { self.postMessage({ id, fout: String(e) }); }
};

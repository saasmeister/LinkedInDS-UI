// Airbag van de bestuurder. De vorm is als echte stof doorgerekend (tools/blender/airbag.py): opblazen, leeglopen en slap over het stuur vallen.
import * as T from 'three';
const { min, max, hypot } = Math;

/** leest de standen: {n, t: [seconden], P: [punten per stand], ix} */
export function leesBag(b) {
  if (!b || b.byteLength < 12 || new TextDecoder().decode(new Uint8Array(b, 0, 4)) !== 'BAG1') return null; const v = new DataView(b), n = v.getUint16(4, true), k = v.getUint16(6, true), m = v.getUint32(8, true), t = [...new Float32Array(b, 12, k)], o = 12 + k * 4, w = n * 6; return { n, t, P: t.map((_, i) => new Int16Array(b, o + i * w, n * 3)), ix: new Uint16Array(b, o + k * w, m) };
}
// ramen gezien vanaf het stuur: richting in de cabine (x rechts, y op, z naar achteren) en hoeveel licht er vandaan komt
const RAAM = [[0, .33, -.944, .20], [-.96, .28, 0, .42], [.97, .24, 0, .09], [0, -.55, -.835, .07]];
export class Airbag {
  constructor(d, mat) {
    const g = this.g = new T.BufferGeometry(), n = d.n, dyn = (k, s) => new T.BufferAttribute(new Float32Array(n * s), s).setUsage(T.DynamicDrawUsage), vast = (...c) => { const a = new Uint8Array(n * 4); for (let i = 0; i < a.length; i++) a[i] = c[i % 4]; return new T.BufferAttribute(a, 4, true); }; this.d = d; g.setAttribute('position', dyn('p', 3)); g.setAttribute('normal', dyn('n', 3)); g.setAttribute('l0', dyn('l', 4)); g.setAttribute('r0', dyn('r', 4)); g.setAttribute('aU', new T.BufferAttribute(new Float32Array(n * 2), 2)); g.setAttribute('aS', vast(20, 120, 0, 0)); g.setIndex(new T.BufferAttribute(d.ix, 1));
    const m = this.m = new T.Mesh(g, mat); m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false; m.frustumCulled = false; m.castShadow = false; m.receiveShadow = true; m.renderOrder = -1; g.setAttribute('aC', vast(255, 255, 255, mat.userData.stof)); this.t = 1e3; this.s = -1;
  }
  klap() { this.t = 0; this.s = -1; }
  /** M: cabine in de wereld, S: stuur in de cabine */
  zet(dt, M, S) {
    this.m.matrix.copy(M); this.m.matrixWorld.copy(M); const { d, g } = this, e = S.elements, eind = d.t[d.t.length - 1]; this.t = min(this.t + dt, 1e3); const t = min(this.t, eind), hoek = e[0] + e[2] * 7; if (t === this.s && abs_(hoek - this.h) < 1e-3) return; this.s = t; this.h = hoek;
    let i = 0; while (i < d.t.length - 1 && d.t[i + 1] < t) i++; const A = d.P[i], B = d.P[min(i + 1, d.t.length - 1)], k = i + 1 < d.t.length ? min(1, max(0, (t - d.t[i]) / (d.t[i + 1] - d.t[i]))) : 0, u = min(1, .25 + t / d.t[0] * .75), P = g.attributes.position.array, N = g.attributes.normal.array, L = g.attributes.l0.array, R = g.attributes.r0.array, n = d.n; for (let q = 0; q < n * 3; q++) P[q] = (A[q] + (B[q] - A[q]) * k) / 20000 * u;
    N.fill(0); const I = d.ix; for (let q = 0; q < I.length; q += 3) { const a = I[q] * 3, b = I[q + 1] * 3, c = I[q + 2] * 3, x1 = P[b] - P[a], y1 = P[b + 1] - P[a + 1], z1 = P[b + 2] - P[a + 2], x2 = P[c] - P[a], y2 = P[c + 1] - P[a + 1], z2 = P[c + 2] - P[a + 2], x = y1 * z2 - z1 * y2, y = z1 * x2 - x1 * z2, z = x1 * y2 - y1 * x2; for (const w of [a, b, c]) { N[w] += x; N[w + 1] += y; N[w + 2] += z; } }
    for (let q = 0, j = 0; q < n * 3; q += 3, j += 4) { const h = hypot(N[q], N[q + 1], N[q + 2]) || 1, x = N[q] /= h, y = N[q + 1] /= h, z = N[q + 2] /= h, nx = e[0] * x + e[4] * y + e[8] * z, ny = e[1] * x + e[5] * y + e[9] * z, nz = e[2] * x + e[6] * y + e[10] * z, diep = min(1, .45 + max(0, P[q + 1] + .02) * 4.2); let rx = 0, ry = .001, rz = 0; for (let w = 0; w < 4; w++) { const r = RAAM[w], c = max(0, (nx * r[0] + ny * r[1] + nz * r[2]) * .72 + .28), l = r[3] * (.20 + .80 * c * c) * diep; L[j + w] = Math.sqrt(min(1, l)); rx += r[0] * l; ry += r[1] * l; rz += r[2] * l; } const s = hypot(rx, ry, rz) * 1.4, a = rx / s + nx, b = ry / s + ny, c = rz / s + nz, o = hypot(a, b, c); R[j] = a / o; R[j + 1] = b / o; R[j + 2] = c / o; }
    for (const a of ['position', 'normal', 'l0', 'r0']) g.attributes[a].needsUpdate = true;
  }
  weg() { this.m.removeFromParent(); this.g.dispose(); }
}
const abs_ = Math.abs;

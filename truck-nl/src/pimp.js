// De eigen truck opbouwen zoals de speler hem in de werkplaats heeft samengesteld: kleuren per onderdeel,
// stickers en airbrush op de lak, en alle accessoires als één model dat met de truck meebeweegt.
import * as T from 'three';
import { loadModel, V, MATERIAL as M } from './models.js';
import { Stickers } from './stickers.js';
import { kleuren, onderdelen } from './pimpdata.js';
const { PI, sin, cos, max, min, abs } = Math, ORDE = ['HEAD', 'TAIL', 'BLUE', 'MIRROR', 'IND_L', 'IND_R', 'ORANGE'];

/** voegt onderdelen samen tot één model in de assen van de truck. lijst: [onderdeel, [x, y, z, graden]] */
export function samen(naam, lijst) {
  let n = 0, a = 0, b = 0; for (const [p] of lijst) { n += p.at.position.count; a += p.body.count; b += p.glass?.count || 0; } if (!n) return null;
  const P = new Float32Array(n * 3), N = new Int8Array(n * 4), uv = new Int16Array(n * 2), col = new Uint8Array(n * 4), mi = new Uint8Array(n * 4), wc = new Float32Array(n * 4), I = n > 65535 ? Uint32Array : Uint16Array, op = new I(a), gl = b ? new I(b) : null, box = { z0: 1e9, z1: -1e9, x: 0, y: 0 }; let o = 0, io = 0, ig = 0;
  for (const [p, m] of lijst) { const q = p.at, c = q.position.count, A = q.position.array, B = q.normal.array, [X, Y, Z, g] = m || [0, 0, 0, 0], s = sin(g * PI / 180), k = cos(g * PI / 180); for (let i = 0; i < c; i++) { const x = A[i * 3], z = A[i * 3 + 2], j = o + i, px = P[j * 3] = X + k * x + s * z, py = P[j * 3 + 1] = Y + A[i * 3 + 1], pz = P[j * 3 + 2] = Z - s * x + k * z, nx = B[i * 4], nz = B[i * 4 + 2]; N[j * 4] = k * nx + s * nz; N[j * 4 + 1] = B[i * 4 + 1]; N[j * 4 + 2] = -s * nx + k * nz; box.z0 = min(box.z0, pz); box.z1 = max(box.z1, pz); box.x = max(box.x, abs(px)); box.y = max(box.y, py); }
    uv.set(q.muv.array, o * 2); col.set(q.col.array, o * 4); mi.set(q.mi.array, o * 4); for (let i = 0; i < p.body.count; i++) op[io++] = p.body.array[i] + o; if (p.glass) for (let i = 0; i < p.glass.count; i++) gl[ig++] = p.glass.array[i] + o; o += c; }
  const at = (d, s, nm) => new T.BufferAttribute(d, s, !!nm), body = at(op, 1); return { n: naam, wh: [], loc: new T.Vector3(), box, L: Object.fromEntries(ORDE.map(k => [k, []])), at: { position: at(P, 3), normal: at(N, 4, true), muv: at(uv, 2), col: at(col, 4, true), mi: at(mi, 4), wc: at(wc, 4) }, idx: body, body, glass: gl ? at(gl, 1) : null };
}

export class Pimp {
  constructor(r, base) { this.r = r; this.base = base; this.S = new Stickers(r, base); this.nr = 0; this.leeg_ = V.uPimp.value; }
  /** modellen met alle accessoires; de eerste keer laden */
  laad() { return this.m ||= loadModel(this.base + 'pimp').then(o => Object.fromEntries(o.pimp.map(p => [p.n, p]))).catch(e => { this.m = null; throw e; }); }
  /** model met alles wat erop zit, of null. plek: plaatsen voor de lampen uit cabins.json */
  async model(p, plek) { const [D, L] = onderdelen(p), s = JSON.stringify([D, L]); if (s === this.sig) return this.deel; const n = ++this.nr; if (!D.length && !L.length) { this.sig = s; return this.deel = null; } const m = await this.laad(); if (n !== this.nr) return this.deel; const lijst = D.filter(k => m[k]).map(k => [m[k], p.acc.achterbumper && k === 'klepbord' ? [0, 0, .17, 0] : null]); for (const [w, k] of L) for (const q of plek?.[w] || []) if (m[k]) lijst.push([m[k], q]); this.sig = s; return this.deel = samen('acc', lijst); }
  /** kleuren en stickers naar het materiaal. kleur: lak in lineair rgb, k: beeldpunten per meter */
  kleur(p, kleur) { const [K, af] = kleuren(p, kleur); K.forEach((q, i) => V.uKl.value[i].set(...q)); V.uAf.value.set(...af); }
  async stickers(p, k) { const t = await this.S.zet(p, k); V.uPimp.value = t || this.leeg_; V.uSti.value = t ? 1 : 0; }
  /** feller grootlicht door verstralers */
  static fel(p) { return p?.acc?.dak || p?.acc?.grille ? 1.45 : 1; }
}
export { M };

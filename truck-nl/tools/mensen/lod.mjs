// lod.mjs <map met node_modules/meshoptimizer>: leest punten + driehoeken van stdin, geeft volgorde van de punten en de detailniveaus
import { createRequire } from 'node:module'; import { readFileSync, writeSync } from 'node:fs';
const { MeshoptSimplifier: S, MeshoptEncoder: E } = createRequire(process.argv[2] + '/x.js')('meshoptimizer'); await S.ready; await E.ready; S.useExperimentalFeatures = true;
const b = readFileSync(0), k = b.readUInt32LE(0), o = JSON.parse(b.subarray(4, 4 + k)), q = b.buffer.slice(b.byteOffset + 4 + k, b.byteOffset + b.length), F = new Float32Array(q, 0, o.n * 9), T = new Uint32Array(q, o.n * 36, o.t), P = new Float32Array(o.n * 3), A = new Float32Array(o.n * 6);
for (let i = 0; i < o.n; i++) { for (let c = 0; c < 3; c++) P[3 * i + c] = F[9 * i + c]; for (let c = 0; c < 6; c++) A[6 * i + c] = F[9 * i + 3 + c]; }
const L = [T]; for (const d of o.doel) { const [r] = S.simplifyWithAttributes(T, P, 3, A, 6, d < 900 ? [.10, .10, .10, .25, .25, .2] : [.35, .35, .35, 1, 1, .5], null, d * 3, 1, d < 900 ? ['Permissive', 'Prune'] : ['Prune']); L.push(r); }
const [map] = E.reorderMesh(new Uint32Array(T), true, true); const uit = new Uint32Array(L.length + o.n + L.reduce((s, l) => s + l.length, 0)); let p = 0; for (const l of L) uit[p++] = l.length; uit.set(map, p); p += o.n;
for (const l of L) { const r = l.map(i => map[i]); uit.set(E.reorderMesh === undefined ? r : volg(r), p); p += l.length; } const u = Buffer.from(uit.buffer); for (let i = 0; i < u.length;) i += writeSync(1, u, i);
/** driehoeken op volgorde van hun laagste punt: buren blijven dan dicht bij elkaar */
function volg(r) { const n = r.length / 3, t = Array.from({ length: n }, (_, i) => i), m = i => Math.min(r[3 * i], r[3 * i + 1], r[3 * i + 2]); t.sort((a, b) => m(a) - m(b)); const u = new Uint32Array(r.length); t.forEach((i, j) => { u[3 * j] = r[3 * i]; u[3 * j + 1] = r[3 * i + 1]; u[3 * j + 2] = r[3 * i + 2]; }); return u; }

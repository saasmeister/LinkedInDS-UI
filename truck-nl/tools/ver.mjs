// Lichtste versie van de wagens voor ver weg: dezelfde punten, veel minder driehoeken.
//   node tools/ver.mjs <map met node_modules waar meshoptimizer in staat> [doel]
// Schrijft per model een extra lijst (t2, ix2) in public/assets/auto/<naam>.json en .bin. Opnieuw draaien na export_all.py.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
const [van, doel = '900'] = process.argv.slice(2), { MeshoptSimplifier: M } = await import(pathToFileURL(createRequire(van + '/x.js').resolve('meshoptimizer')).href); await M.ready;
const map = fileURLToPath(new URL('../public/assets/auto/', import.meta.url));
for (const f of readdirSync(map).filter(f => f.endsWith('.json') && !f.endsWith('_f.json'))) {
  const J = JSON.parse(readFileSync(map + f)), p = J.ver[0]; let B = readFileSync(map + f.replace('.json', '.bin')); if (p.ix2) B = B.subarray(0, p.ix2);
  const b = B.buffer.slice(B.byteOffset, B.byteOffset + B.length), n = p.c, pos = new Float32Array(b, p.p, n * 3), nor = new Int8Array(b, p.nr, n * 4), mi = new Uint8Array(b, p.m, n * 4), ix = p.i32 ? new Uint32Array(b, p.ix, p.t) : Uint32Array.from(new Uint16Array(b, p.ix, p.t));
  // vlakken met dezelfde stof bij elkaar houden: de stof telt mee als eigenschap van een punt
  const soort = [...new Set(Array.from({ length: n }, (_, i) => mi[i * 4]))], k = Math.min(16, soort.length), at = new Float32Array(n * (3 + k)), w = [.25, .25, .25, ...new Array(k).fill(1.2)];
  for (let i = 0; i < n; i++) { for (let j = 0; j < 3; j++) at[i * (3 + k) + j] = nor[i * 4 + j] / 127; const s = soort.indexOf(mi[i * 4]); if (s < k) at[i * (3 + k) + 3 + s] = 1; }
  let [r, fout] = M.simplifyWithAttributes(ix, pos, 3, at, 3 + k, w, null, Math.min(doel, Math.round(p.t / 3 * .35)) * 3, .06, ['Permissive', 'Prune']); const t = r.length / 3;
  const u = Uint16Array.from(r), o = Math.ceil(B.length / 4) * 4, uit = Buffer.alloc(o + u.byteLength); B.copy(uit); Buffer.from(u.buffer).copy(uit, o); p.t2 = u.length; p.ix2 = o; writeFileSync(map + f.replace('.json', '.bin'), uit); writeFileSync(map + f, JSON.stringify(J)); console.log(f, p.t / 3, '->', t, 'afwijking', fout.toFixed(4));
}

// Flitspalen en trajectcontroles. Posities staan niet in de open kaartbron; ze worden steeds op dezelfde logische plekken gezet
// (bij kruispunten met lichten en op 80-wegen). De trajectcontroles liggen op de echte stukken weg.
import { hash } from './build.js';
export const rd = (lat, lon) => { const f = .36 * (lat - 52.1551744), l = .36 * (lon - 5.38720621); return [155000 + 190094.945 * l - 11832.228 * f * l - 114.221 * f * f * l - 32.391 * l ** 3 - .705 * f - 2.34 * f ** 3 * l - .608 * f * l ** 3 - .008 * l * l + .148 * f * f * l ** 3, 463000 + 309056.544 * f + 3638.893 * l * l + 73.077 * f * f - 157.984 * f * l * l + 59.788 * f ** 3 + .433 * l - 6.439 * f * f * l * l - .032 * f * l + .092 * l ** 4 - .054 * f * l ** 4]; };
// naam, weg, begin, einde (lat, lon)
const TRAJ = [['A2 Holendrecht - Maarssen', 'A2', [52.2700, 4.9620], [52.1500, 5.0180]], ['A4 Leidschendam - Zoeterwoude', 'A4', [52.0800, 4.4170], [52.1200, 4.5010]], ['A12 Voorburg - Zoetermeer', 'A12', [52.0730, 4.3900], [52.0480, 4.4700]], ['A12 De Meern - Lunetten', 'A12', [52.0730, 5.0350], [52.0640, 5.1300]], ['A13 Overschie', 'A13', [51.9420, 4.4330], [51.9700, 4.4020]], ['A20 Rotterdam-Noord', 'A20', [51.9370, 4.4400], [51.9470, 4.4950]], ['N256 Zeelandbrug', 'N256', [51.5900, 3.9020], [51.6270, 3.9200]], ['N62 Westerscheldetunnel', 'N62', [51.3560, 3.8330], [51.3990, 3.8000]], ['A58 Bergen op Zoom', 'A58', [51.4830, 4.2600], [51.4500, 4.2300]]];
export function trajects(G) {
  const near = (p, ref, out) => { const [x, y] = rd(...p); let b = null; for (const r of [250, 900, 2500]) { for (const q of G.near(x, y, r)) { if (G.link[q.e] || !(G.ref(q.e) || '').split(/[;/ ]+/).includes(ref)) continue; if (out && q.e === out) continue; if (!b || q.d < b.d) b = { ...q }; } if (b) return b; } return null; };
  const T = [];
  for (const [n, ref, a, b] of TRAJ) for (const [p, q] of [[a, b], [b, a]]) {
    const A0 = near(p, ref), B0 = near(q, ref); if (!A0 || !B0) continue; const D = Math.hypot(...rd(...p).map((v, i) => v - rd(...q)[i])); let best = null; // beide rijbanen proberen, de kortste echte route telt
    const cand = (o, P) => { const [x, y] = rd(...P), r = []; for (const w of G.near(x, y, o.d + 60)) if (!G.link[w.e] && (G.ref(w.e) || '').split(/[;/ ]+/).includes(ref)) r.push({ e: w.e, s: w.s, d: G.ow[w.e] ? 1 : 0 }); return r; };
    for (const s of cand(A0, p)) for (const e of cand(B0, q)) { const r = G.route(s, e); if (!r) continue; const L = r.reduce((v, w) => v + Math.abs(w.s1 - w.s0), 0); if (L < D * 1.35 && L > D * .9 && (!best || L < best.L)) best = { r, L }; }
    if (best) T.push({ n, ref, len: best.L, path: best.r.map(w => ({ e: w.e, d: w.d, s0: w.s0, s1: w.s1 })) });
  }
  return T;
}
export function cameras(G) {
  const C = [], TJ = trajects(G); C.traj = TJ; for (const t of TJ) { const a = t.path[0], b = t.path[t.path.length - 1]; for (const [q, s] of [[a, a.s0], [b, b.s1]]) { const p = G.pos(q.e, s, 0, {}); C.push({ k: 'traject', e: q.e, s, d: q.d, x: p.x, y: p.y }); } }
  const add = (e, s, d, rl) => { const p = G.pos(e, s, 0, {}); if (p.f) return; C.push({ k: 'paal', e, s, d, x: p.x, y: p.y, rl }); };
  for (let e = 0; e < G.E; e++) { if (G.cls[e] === 0 || G.link[e]) continue; const L = G.len[e], lights = (G.feats.get(e) || []).filter(f => f.type === 0);
    if (lights.length && hash(e, 71) < .075) { const f = lights[Math.floor(hash(e, 72) * lights.length)], s = Math.max(4, Math.min(L - 4, f.s + (f.dir > 0 ? 3 : -3))); add(e, s, f.dir, 1); }
    else if (L > 500 && G.lim[e] >= 60 && G.lim[e] <= 80 && hash(e, 73) < Math.min(.2, L / 1000 * .028)) add(e, L * (.3 + .4 * hash(e, 74)), G.ow[e] || hash(e, 75) < .5 ? 1 : -1, 0); }
  return C;
}

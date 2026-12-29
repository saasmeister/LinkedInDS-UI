// Echte flitspalen, roodlichtcamera's en trajectcontroles uit OpenStreetMap (public/map/flits.json, gemaakt door tools/wegen/uitvoer.py).
export const rd = (lat, lon) => { const f = .36 * (lat - 52.1551744), l = .36 * (lon - 5.38720621); return [155000 + 190094.945 * l - 11832.228 * f * l - 114.221 * f * f * l - 32.391 * l ** 3 - .705 * f - 2.34 * f ** 3 * l - .608 * f * l ** 3 - .008 * l * l + .148 * f * f * l ** 3, 463000 + 309056.544 * f + 3638.893 * l * l + 73.077 * f * f - 157.984 * f * l * l + 59.788 * f ** 3 + .433 * l - 6.439 * f * f * l * l - .032 * f * l + .092 * l ** 4 - .054 * f * l ** 4]; };
/** palen: {k: 'paal', e, s, d, x, y, v (limiet of 0), rl roodlicht, sn snelheid}; trajectcontroles staan in .traj en krijgen aan begin en eind een camerapoort */
export function cameras(G, F) {
  const C = F.cam.map(c => ({ ...c })), P = {}; C.traj = F.traj.map(t => ({ n: t.n, len: t.len, v: t.v, path: t.path.map(([e, d, s0, s1]) => ({ e, d, s0, s1 })) }));
  for (const t of C.traj) { const a = t.path[0], b = t.path[t.path.length - 1]; for (const [q, s] of [[a, a.s0], [b, b.s1]]) { G.pos(q.e, s, 0, P); C.push({ k: 'traject', e: q.e, s, d: q.d, x: P.x, y: P.y }); } }
  return C;
}

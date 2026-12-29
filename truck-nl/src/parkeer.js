// Geparkeerde auto's: de officiële kaart kent elk parkeervak. Langs de kant van de rijbaan zetten we er auto's in,
// achter elkaar waar het vak smal is en naast elkaar waar het diep genoeg is.
import { K, RIJ } from './vlak.js';
import { kies, BUSJES, WAGENS } from './wagens.js';

const { min, max, abs, hypot, floor, cos, sin, atan2, PI } = Math, VAK = new Uint8Array(64); for (const k of ['parkeer', 'parkeerklinker', 'parkeerasfalt', 'parkeergras']) VAK[K[k]] = 1;
const ruis = (x, y, k) => { let t = Math.imul(floor(x * 20) ^ 0x9E3779B9, 0x85EBCA6B) ^ Math.imul(floor(y * 20) + k * 7919 | 0, 0xC2B2AE35); t ^= t >>> 15; t = Math.imul(t, 0x2C1B3C6D); t ^= t >>> 12; t = Math.imul(t, 0x297A2D39); t ^= t >>> 15; return (t >>> 0) / 4294967296; };

/** staan twee auto's (x, y, hoek, halve lengte, halve breedte) in elkaar? */
function botst(p, q) {
  const dx = q.x - p.x, dy = q.y - p.y; if (hypot(dx, dy) > p.l + q.l + 1) return false;
  for (const [a, b] of [[p, q], [q, p]]) { const c = cos(a.a), s = sin(a.a), d = b.a - a.a, u = abs(cos(d)) * b.l + abs(sin(d)) * b.w, v = abs(sin(d)) * b.l + abs(cos(d)) * b.w; if (abs(dx * c + dy * s) > a.l + u || abs(-dx * s + dy * c) > a.w + v) return false; }
  return true;
}

/** c = net van driehoeken (CDT, centimeters), S = soort per driehoek, vrij(x, y) = mag hier een auto staan? Geeft [{ m, x, y, a, c }] in meters binnen het vak */
export function parkeren({ c, S }, vrij) {
  const nt = c.nt, g = new Uint8Array(nt), uit = [], nx = h => h % 3 === 2 ? h - 2 : h + 1, px = h => c.X[c.v[h]] / 100, py = h => c.Y[c.v[h]] / 100;
  for (let q0 = 0; q0 < nt; q0++) {
    if (!VAK[S[q0]] || g[q0]) continue; const soort = S[q0], D = [q0], R = new Map(); g[q0] = 1; let m2 = 0;
    // het hele vak bij elkaar zoeken, met de randen eromheen (binnenkant links)
    while (D.length) { const q = D.pop(), h = 3 * q; m2 += (px(h + 1) - px(h)) * (py(h + 2) - py(h)) - (py(h + 1) - py(h)) * (px(h + 2) - px(h)); for (let i = 0; i < 3; i++) { const t = c.t[h + i], u = t < 0 ? -1 : floor(t / 3); if (u >= 0 && S[u] === soort) { if (!g[u]) { g[u] = 1; D.push(u); } } else { const a = h + i, r = { x: px(a), y: py(a), X: px(nx(a)), Y: py(nx(a)), weg: u >= 0 && RIJ[S[u]] && !VAK[S[u]], naar: c.v[nx(a)] }; r.L = hypot(r.X - r.x, r.Y - r.y); if (r.L > 0) { const k = c.v[a]; if (R.has(k)) R.get(k).push(r); else R.set(k, [r]); } } } }
    if (m2 / 2 < 8) continue; const alle = [...R.values()].flat(), wegkant = alle.some(r => r.weg);
    // hoe diep is het vak vanaf een punt op de rand, recht naar binnen?
    const diep = (x, y, ux, uy) => { let d = 99; for (const r of alle) { const ex = r.X - r.x, ey = r.Y - r.y, n = ux * ey - uy * ex; if (abs(n) < 1e-6) continue; const t = ((r.x - x) * ey - (r.y - y) * ex) / n, s = ((r.x - x) * uy - (r.y - y) * ux) / n; if (t > .25 && t < d && s >= -1e-4 && s <= 1.0001) d = t; } return d; };
    // stukken rand langs de rijbaan achter elkaar leggen zolang ze ongeveer rechtdoor gaan
    const mee = wegkant ? r => r.weg : r => r.L > 2, los = new Set(alle.filter(mee)), rijen = [], volgende = r => { for (const q of R.get(r.naar) || []) if (los.has(q) && (q.X - q.x) * (r.X - r.x) + (q.Y - q.y) * (r.Y - r.y) > .92 * q.L * r.L) return q; return null; };
    const komt = new Set(); for (const r of los) { const v = volgende(r); if (v) komt.add(v); }
    for (const start of [...los].filter(r => !komt.has(r)).concat([...los])) { if (!los.has(start)) continue; const k = []; let L = 0; for (let r = start; r && los.has(r); ) { los.delete(r); k.push(r); L += r.L; r = volgende(r); } if (L > 2.1) rijen.push({ k, L }); }
    rijen.sort((a, b) => b.L - a.L); if (!wegkant) rijen.length = min(1, rijen.length); const staat = [], druk = .42 + .42 * ruis(px(3 * q0), py(3 * q0), 1);
    for (const { k, L } of rijen) {
      const op = s => { let i = 0; while (i < k.length - 1 && s > k[i].L) s -= k[i++].L; const r = k[i], tx = (r.X - r.x) / r.L, ty = (r.Y - r.y) / r.L; return { x: r.x + tx * s, y: r.y + ty * s, tx, ty }; }, d_ = s => { const p = op(s); return diep(p.x, p.y, -p.ty, p.tx); };
      const w = [.2, .35, .5, .65, .8].map(f => d_(f * L)).sort((a, b) => a - b)[2], dwars = w >= 4.1 && w < 90, vak = dwars ? 2.5 : 6; if (w < 1.65) continue; const n = floor((L + (dwars ? .3 : .6)) / vak); if (n < 1) continue; const s0 = (L - n * vak) / 2;
      for (let i = 0; i < n; i++) {
        const s = s0 + (i + .5) * vak, p = op(s), r = j => ruis(p.x, p.y, j); if (r(2) > druk) continue; const d = min(d_(max(.05, s - vak * .4)), d_(s), d_(min(L - .05, s + vak * .4))); if (dwars ? d < 3.9 : d < 1.6) continue;
        const bus = r(3) < .07 && (!dwars || d > 5), m = kies(r(4), 0, bus ? BUSJES.filter(b => WAGENS[b].f + WAGENS[b].b < 5.2) : undefined), W = WAGENS[m], l = (W.f + W.b) / 2, nxi = -p.ty, nyi = p.tx, in_ = dwars ? max(l + .15, min(d, 5.3) / 2 + (r(5) - .5) * .3) : min(d / 2, W.w / 2 + .22) + (r(5) - .5) * .12;
        let a = dwars ? atan2(nyi, nxi) + (r(6) < .27 ? PI : 0) : atan2(-p.ty, -p.tx) + (r(6) < .13 ? PI : 0); a += (r(7) - .5) * (dwars ? .05 : .03); const sch = (r(8) - .5) * (dwars ? .25 : .9), mx = p.x + nxi * in_ + p.tx * sch, my = p.y + nyi * in_ + p.ty * sch, q = { x: mx, y: my, a, l: l + .1, w: W.w / 2 + .12 };
        if (mx < 1 || my < 1 || mx > 999 || my > 999 || staat.some(o => botst(o, q)) || !vrij(mx, my)) continue; staat.push(q); const o = (W.f - W.b) / 2; uit.push({ m, x: mx - cos(a) * o, y: my - sin(a) * o, a, c: r(9) });
      }
    }
  }
  return uit;
}

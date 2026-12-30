// Straatspullen: paaltjes, fietsenrekken, banken, bakken, kasten, bushokjes en straatnaamborden. De plekken komen uit de officiële kaart
// (tools/wegen/straat.py). Welk model er staat, in welke kleur en met de voorkant welke kant op, volgt hier uit de omgeving.
import { K, RIJ } from './vlak.js';
import { losBord } from './borden.js';
const { floor, hypot, cos, sin, atan2, PI, min, max, abs, round } = Math, KM = 1000;

/** per model uit straat.bin: naam in meldingen, herstel (euro), kracht (N) en werk (J) waarbij het meegeeft, massa (kg), buigt om bij de grond (1) of schuift weg (0), zichtbaar tot (m), halve lengte, halve breedte, hoogte */
export const SPUL = Object.fromEntries(Object.entries({
  paal_band: ['een paaltje', 240, 9.5e3, 6e3, 14, 1, 190, .045, .045, .99], paal_glad: ['een paaltje', 240, 9.5e3, 6e3, 14, 1, 190, .045, .045, .99], paal_kegel: ['een paaltje', 280, 1.2e4, 5e3, 20, 1, 190, .068, .068, .96], paal_rvs: ['een paaltje', 420, 1.5e4, 1.2e4, 16, 1, 190, .057, .057, .90], paal_hout: ['een houten paal', 150, 1.1e4, 4e3, 14, 1, 190, .073, .073, .95], paal_adam: ['een Amsterdammertje', 390, 3e4, 6e3, 58, 1, 190, .09, .09, 1.10],
  bolder: ['een bolder', 900, 2e5, 4e4, 90, 1, 130, .16, .16, .4], nietje: ['een fietsenrek', 220, 5e3, 2.4e3, 9, 1, 130, .44, .024, .82], klemrek: ['een fietsenrek', 160, 1.6e3, 300, 11, 0, 110, .28, .25, .41], kluis: ['een fietskluis', 1400, 8e3, 3e3, 120, 0, 220, .95, .40, 1.3],
  bank_leuning: ['een bankje', 980, 6e3, 1.6e3, 90, 0, 190, .30, .90, .85], bank_beton: ['een bankje', 1150, 1.6e4, 4e3, 420, 0, 190, .29, 1.0, .86], bank_plat: ['een bankje', 1250, 1.6e4, 4e3, 380, 0, 190, .26, 1.1, .48], picknick: ['een picknicktafel', 890, 3e3, 1e3, 130, 0, 190, .80, .90, .76],
  bak_kap: ['een afvalbak', 480, 5e3, 2.2e3, 34, 0, 170, .18, .20, 1.26], bak_zuil: ['een afvalbak', 1100, 6e3, 2e3, 95, 0, 190, .21, .25, 1.24], bak_rond: ['een afvalbak', 1300, 7e3, 2.2e3, 120, 0, 190, .25, .25, 1.10], ondergronds: ['een ondergrondse container', 3800, 5.5e4, 1.4e4, 180, 0, 230, .30, .32, 1.27], onderplaat: [null, 0, 0, 0, 0, 0, 120, .95, .95, .03], kliko: ['een kliko', 45, 350, 60, 18, 0, 170, .39, .29, 1.04], zoutbak: ['een zoutbak', 260, 2e3, 500, 60, 0, 170, .42, .60, .84],
  kast_klein: ['een schakelkast', 2100, 8e3, 2e3, 60, 0, 190, .17, .33, 1.02], kast_groot: ['een schakelkast', 4800, 1.5e4, 4e3, 140, 0, 220, .21, .60, 1.26], kast_licht: ['de kast van de verkeerslichten', 9500, 2e4, 6e3, 220, 0, 240, .27, .67, 1.58], abri: ['een bushokje', 8900, 4e4, 1.4e4, 800, 0, 420, .82, 2.06, 2.43], brievenbus: ['een brievenbus', 1200, 1.2e4, 3e3, 110, 0, 190, .24, .26, 1.28], parkeerautomaat: ['een parkeerautomaat', 5200, 1.5e4, 5e3, 120, 0, 220, .15, .18, 1.70], mupi: ['een reclamezuil', 5600, 3e4, 1e4, 350, 0, 360, .11, .71, 2.64],
  vlaggenmast: ['een vlaggenmast', 620, 8e3, 4e3, 40, 1, 520, .06, .06, 7.5], slagboom: ['een slagboom', 3400, 1.2e4, 3e3, 90, 0, 300, .17, .17, 1.05], schommel: ['een schommel', 2300, 6e3, 2e3, 180, 0, 260, .90, 1.72, 2.29], glijbaan: ['een glijbaan', 6900, 9e3, 4e3, 260, 0, 300, 1.99, .68, 2.58], wipkip: ['een wipkip', 1100, 4e3, 1.1e3, 40, 0, 170, .45, .24, 1.05], duikelrek: ['een duikelrek', 780, 6e3, 2e3, 50, 0, 190, .04, 1.18, 1.44], bloembak: ['een bloembak', 900, 1.2e4, 2e3, 600, 0, 190, .57, .57, .50]
}).map(([k, [n, eur, F, E, m, buigt, ver, hl, hw, h]], i) => [k, { k, i, n, eur, F, E, m, buigt, ver, hl, hw, h }]));
export const MODEL = Object.values(SPUL);
/** waar het van gemaakt is: bepaalt het geluid en de stukken die eraf vliegen */
const STOF = { bank_leuning: 'hout', bank_beton: 'hout', bank_plat: 'hout', picknick: 'hout', paal_hout: 'hout', schommel: 'hout', kliko: 'plastic', zoutbak: 'plastic', wipkip: 'plastic', bloembak: 'plastic', abri: 'glas', mupi: 'glas' };
export const stof = k => STOF[k] || 'blik';
/** getallen per ding: model, x, hoogte, z, hoek van de voorkant (RD), kleur 1-3 (0xrrggbb), dag dat het buiten staat (0 = altijd) */
export const ST = 9;
/** getallen per geparkeerde fiets: x, hoogte, z, hoek, scheef, loting */
export const SF = 6;

// ---------- bestanden ----------
export function straatGebied(buf) { const h = new Uint32Array(buf, 0, 102); if (h[0] !== 0x54525453) throw new Error('straatspullen onleesbaar'); return { vak: i => h[i + 2] > h[i + 1] ? new Uint8Array(buf, h[i + 1], h[i + 2] - h[i + 1]) : null }; }
/** u: uitgepakt blok -> [{ x, y (meters in het blok), k soort, a (hoek van de straat bij een naam), nm }] */
export function leesStraat(u) { const d = new DataView(u.buffer, u.byteOffset, u.byteLength), n = d.getUint16(0, true), g = o => i => d.getUint16(2 + 2 * (o * n + i), true), X = g(0), Y = g(1), N = g(2), t = 2 + 6 * n, nm = ['', ...new TextDecoder().decode(u.subarray(t + 2 * n)).split('\n')], L = []; for (let i = 0; i < n; i++) L.push({ x: X(i) / 50, y: Y(i) / 50, k: u[t + i], a: u[t + n + i] / 256 * PI * 2, nm: nm[N(i)] || '' }); return L; }

// ---------- hoe het eruitziet ----------
const lot = (a, b = 0, c = 0) => { let h = Math.imul(floor(a) ^ 0x3c6ef372, 0x85ebca6b) ^ Math.imul(floor(b) + 0x51ed270b, 0xc2b2ae35) ^ Math.imul(c + 11, 0x27d4eb2f); h ^= h >>> 15; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 13; h = Math.imul(h, 0x2c1b3c6d); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
const rgb = ([r, g, b], f = 1) => min(255, round(r * f)) << 16 | min(255, round(g * f)) << 8 | min(255, round(b * f)), uit = (L, r) => { let t = 0; for (const [, w] of L) t += w; r *= t; for (const [v, w] of L) if ((r -= w) <= 0) return v; return L[0][0]; };
const C = { ant: [66, 70, 74], zwart: [38, 40, 42], groen: [32, 60, 46], grijs: [132, 138, 140], licht: [186, 190, 188], blauw: [30, 62, 116], bruin: [78, 60, 48], rood: [182, 28, 30], wit: [234, 234, 230], geel: [238, 190, 34], oranje: [234, 108, 26], appel: [92, 146, 54], adam: [92, 46, 38] };
const HOUT = [[176, 136, 96], [158, 124, 92], [150, 134, 114], [166, 120, 78], [138, 128, 114]];
/** uiterlijk per streek van een paar kilometer, zoals elke gemeente zijn eigen spullen heeft */
function smaak(X, Y) {
  const a = floor(X / 4300), b = floor(Y / 4300), q = i => lot(a, b, i), lak = C[uit([['ant', 5], ['zwart', 2], ['groen', 3], ['grijs', 1.5], ['blauw', 1]], q(1))], adam = X > 116e3 && X < 128.5e3 && Y > 481e3 && Y < 492e3;
  return { lak, adam, hout: HOUT[floor(q(2) * HOUT.length)], paal: uit([['paal_band', 4], ['paal_glad', 3], ['paal_kegel', 2], ['paal_hout', 1]], q(3)), paalk: C[uit([['rood', 4], ['ant', 3], ['zwart', 2], ['blauw', .7], ['groen', 1]], q(4))], bank: uit([['bank_leuning', 5], ['bank_beton', 3], ['bank_plat', 2]], q(5)), bak: uit([['bak_kap', 5], ['bak_zuil', 3], ['bak_rond', 1.4]], q(6)), kast: [[150, 156, 154], [50, 68, 58], [96, 102, 104], [172, 176, 172]][floor(q(7) * 4)], onder: C[uit([['ant', 4], ['licht', 2], ['grijs', 2]], q(8))], meter: C[uit([['ant', 3], ['blauw', 2], ['groen', 1]], q(9))], hoofd: q(10) < .28, rek: q(11) < .24 };
}
/** kliko's: kleur van de bak en van het deksel (rest, gft, papier, plastic), en hoe vaak er een fiets tegen een gevel staat, per soort pand (volgorde van SOORT in huis.js) */
const KLIKO = [[[74, 80, 82], [74, 80, 82]], [[74, 80, 82], [52, 116, 58]], [[74, 80, 82], [36, 84, 158]], [[74, 80, 82], [226, 116, 30]]], BIJ = [0, .13, .28, .04, .12, .26, .05, 0, .05, 0, .34, 0];
const set = (...l) => { const a = new Uint8Array(64); for (const k of l) a[k] = 1; return a; };
const FIETS = set(K.fietsrood, K.fietstegel, K.fietsbeton), PAD = set(K.tegel, K.stoepsteen, K.stoepasfalt, K.pad, K.plein, K.inritpad, K.eilandsteen, K.trap), WEG = RIJ.map((v, i) => v && i !== K.inrit && i !== K.inritasfalt ? 1 : 0), HARD = WEG.map((v, i) => v | FIETS[i] | PAD[i] | (i === K.inrit || i === K.inritasfalt || i === K.erf ? 1 : 0)), LOOP = HARD.map((v, i) => WEG[i] ? 0 : v), GROEN = set(K.berm, K.gras, K.perk, K.bos, K.naaldbos, K.weiland, K.ruig, K.tuin, K.grasbeton, K.oever, K.akker), WEGFIETS = WEG.map((v, i) => v | FIETS[i]);

// ---------- op zijn plek ----------
/** c: blok in opbouw, L: lijst van leesStraat, o: { G, S, staat, zetPaal, erf(x, y), zijn: borden die er al staan } */
export function zetStraat(c, L, { G, S, staat, zetPaal, erf, zijn, gevel = [] }) {
  const { X0, Y0 } = c, V = c.g, H = V.H, U = [], F = [], signs = c.out.signs, soort = (x, n) => { V.z(x, n); return V.k; }, W = c.out.muren || new Float32Array(0), mv = new Map(), MC = 16;
  for (let i = 0; i < W.length; i += 7) { const x0 = min(W[i], W[i + 2]) - 3, x1 = max(W[i], W[i + 2]) + 3, y0 = min(-W[i + 1], -W[i + 3]) - 3, y1 = max(-W[i + 1], -W[i + 3]) + 3; for (let a = floor(x0 / MC); a <= floor(x1 / MC); a++) for (let b = floor(y0 / MC); b <= floor(y1 / MC); b++) { const k = a * 128 + b; let l = mv.get(k); if (!l) mv.set(k, l = []); l.push(i); } }
  /** dichtstbijzijnde buitenmuur binnen r meter (hooguit 3): afstand (min = binnen), voetpunt en richting naar buiten */
  const wand = (x, n, r = 3) => { let b = null, bd = r; for (const i of mv.get(floor(x / MC) * 128 + floor(n / MC)) || []) { const ax = W[i], ay = -W[i + 1], ex = W[i + 2] - ax, ey = -W[i + 3] - ay, l = hypot(ex, ey); if (l < .3) continue; const t = max(0, min(1, ((x - ax) * ex + (n - ay) * ey) / (l * l))), fx = ax + ex * t, fy = ay + ey * t, d = hypot(x - fx, n - fy); if (d < bd) { bd = d; const nx = ey / l, ny = -ex / l; b = { d: (x - fx) * nx + (n - fy) * ny < 0 ? -d : d, x: fx, y: fy, a: atan2(ny, nx), y0: W[i + 4], top: W[i + 5], rest: min(t, 1 - t) * l, s: W[i + 6] % 16 }; } } return b; };
  /** waar ligt grond uit verzameling Q het dichtst bij? [hoek, afstand] */
  const naar = (x, n, Q, m = 9) => { for (let r = .7; r <= m; r *= 1.4) { let bx = 0, by = 0, t = 0; for (let i = 0; i < 16; i++) { const a = i * PI / 8, u = cos(a), v = sin(a); if (Q[soort(x + u * r, n + v * r)]) { bx += u; by += v; t++; } } if (t && hypot(bx, by) > .15 * t) return [atan2(by, bx), r]; if (t) return null; } return null; };
  const tot = (x, n, a, Q, m) => { const u = cos(a), v = sin(a); let r = 0; while (!Q[soort(x + u * r, n + v * r)]) { r += .35; if (r > m) return null; } if (!r) return 0; let l = r - .35; for (let i = 0; i < 5; i++) { const h = (l + r) / 2; if (Q[soort(x + u * h, n + v * h)]) r = h; else l = h; } return r; };
  /** richting precies haaks op de rand van Q */
  const haaks = (x, n, a, Q, m = 12) => { for (let k = 0; k < 2; k++) { const px = -sin(a) * .9, py = cos(a) * .9, p = tot(x + px, n + py, a, Q, m), q = tot(x - px, n - py, a, Q, m); if (p === null || q === null || !p || !q) break; const h = atan2(p - q, 1.8); if (abs(h) > .8) break; a -= h; } return a; };
  const weg = (X, Y, r = 26) => { let b = null, bd = 1e9; for (const q of G.near(X, Y, r, [])) { const d = abs(q.lat) + q.o * 2; if (q.f !== 2 && d < bd) { bd = d; b = q; } } return b; };
  /** hoek naar de rijbaan toe */
  const naarWeg = (x, n, m = 10, Q = WEG) => { const q = naar(x, n, Q, m); if (q) return haaks(x, n, q[0], Q, m + 3); const w = weg(x + X0, n + Y0); if (w) { const s = w.lat > 0 ? -1 : 1; return atan2(-w.tx * s, w.ty * s); } return lot(x * 10, n * 10, 4) * PI * 2; };
  const buur = new Map(), vk = (x, n) => floor(x / 4) * 512 + floor(n / 4); for (const p of L) { const k = vk(p.x, p.y); let l = buur.get(k); if (!l) buur.set(k, l = []); l.push(p); }
  const naast = (p, r) => { const o = []; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const q of buur.get(vk(p.x + a * 4, p.y + b * 4)) || []) if (q !== p && q.k === p.k && hypot(q.x - p.x, q.y - p.y) < r) o.push(q); return o; };
  /** loopt er een rij? hoek van de rij, of null */
  const rij = (p, r) => { const N = naast(p, r); if (!N.length) return null; let xx = 0, xy = 0, yy = 0; for (const q of N) { const u = q.x - p.x, v = q.y - p.y; xx += u * u; xy += u * v; yy += v * v; } return atan2(2 * xy, xx - yy) / 2; };
  /** staat het ding met al zijn hoeken naast de rijstroken en buiten de panden? */
  const vrij = (X, Y, a, l, w, z) => { const u = cos(a), v = sin(a); for (const [p, q] of [[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const x = X + u * l * p - v * w * q, y = Y + v * l * p + u * w * q; if (H.rijstrook(x, y, z, -.05)) return false; if (l > .2 || w > .2) { const m = wand(x - X0, y - Y0, 1.5); if (m && m.d < -.05) return false; } } return true; };
  const zet = (k, x, n, a, k1 = 0, k2 = 0, k3 = 0, dag = 0) => { const M = SPUL[k], z = V.z(x, n); if (!vrij(x + X0, n + Y0, a, M.hl, M.hw, z)) return false; U.push(M.i, x, z, -n, a, k1, k2, k3, dag); return true; };
  /** straatnaambord op een eigen paal of aan de gevel */
  const naam = (p, x, n, eerst) => {
    const m = wand(x, n, 1.5), st = smaak(x + X0, n + Y0), w = min(1.4, max(.45, (st.hoofd ? .054 : .046) * p.nm.length + .13)), b = { k: 'straat', tx: st.hoofd ? p.nm.toUpperCase() : p.nm, w, h: .17, n: -1 };
    if (m && m.top - m.y0 > 2.9 && m.rest > w * .5) { const z = V.z(m.x + cos(m.a) * .3, m.y + sin(m.a) * .3) + 2.62 + (eerst ? 0 : .24); signs.push({ ...b, x: m.x + cos(m.a) * .02, y: z, z: -(m.y + sin(m.a) * .02), a: m.a, muur: 1 }); return; }
    const z = V.z(x, n); if (H.rijstrook(x + X0, n + Y0, z, -.1) || c.pand(x, n) && m && m.d < 0) return; const k = p.x + '_' + p.y; let q = eerst ? null : palen.get(k); if (!q) palen.set(eerst && palen.has(k) ? k + '_' + n : k, q = { x, n, z, L: [] }); q.L.push([b, p.a]);
  }, palen = new Map(), paalMetNamen = ({ x, n, z, L }) => { const i0 = S.i.length, n0 = c.pl.length; S.cyl(x, z - .3, -n, .034, .034, 2.98, 10, [168, 174, 178], 1, true); L.forEach(([b, a], i) => { const h = z + 2.46 - .23 * i; S.box(x, h, -n, a, b.w, .034, b.h, [24, 62, 132], 16, true); for (const s of [1, -1]) signs.push({ ...b, x, y: h, z: -n, a: a + s * PI / 2, n: n0 }); }); staat(x, z, -n, 1, 2.7, i0); };

  /** kant waar je voor een automaat, brievenbus of prullenbak staat: van de muur af, naar de stoep, of anders van de weg af */
  const bediening = (x, n, m) => { const w = wand(x, n, m); if (w && w.d > 0) return w.a; const r = LOOP[soort(x, n)] ? null : naar(x, n, LOOP, 5); return r ? haaks(x, n, r[0], LOOP, 6) : naarWeg(x, n) + PI; };
  const gehad = new Set(); for (const p of L) {
    const { x, y: n } = p; if (x < .1 || n < .1 || x > KM - .1 || n > KM - .1) continue; const X = x + X0, Y = n + Y0, g = soort(x, n); if (erf(X, Y) || g === K.water && p.k !== 22) continue; const s = smaak(X, Y), q = i => lot(X * 10, Y * 10, i), wijk = (m, i) => lot(X / m, Y / m, i), hout = rgb(s.hout, .92 + .16 * q(1));
    switch (p.k) {
      case 1: { const zacht = GROEN[g], h = wijk(150, 2), k = s.adam && !zacht ? 'paal_adam' : zacht && q(2) < .85 ? 'paal_hout' : h < .72 ? s.paal : h < .80 ? 'paal_rvs' : h < .90 ? 'paal_kegel' : 'paal_glad'; zet(k, x, n, naarWeg(x, n, 5), rgb(k === 'paal_adam' ? C.adam : k === 'paal_kegel' && s.paalk === C.rood ? s.lak : s.paalk), 0, hout); break; }
      case 2: zet('bolder', x, n, 0, rgb(C.zwart)); break;
      case 3: { const r = rij(p, 3.4), N = naast(p, 1.6), af = N.length ? min(...N.map(b => hypot(b.x - x, b.y - n))) : 9, m = wand(x, n, 3); let a = r === null ? m ? m.a + PI : naarWeg(x, n) : r + PI / 2; if (r !== null && cos(a - (m ? m.a + PI : wijk(60, 3) * PI * 2)) < 0) a += PI; const klem = af < .62 || s.rek && af < 1.1, k = klem ? 'klemrek' : 'nietje'; if (!zet(k, x, n, a, 0, 0, 0)) break;
        const vol = .16 + .74 * wijk(55, 4) * (m || wijk(400, 5) > .5 ? 1 : .6); for (const kant of klem ? [0] : [1, -1]) { if (q(6 + kant) > vol || klem && af < .5 && (round(x * 3) + round(n * 3)) % 2) continue; const om = !klem && q(9 + kant) < .16 ? PI : 0, h = a + om, u = klem ? -.50 : (q(12 + kant) - .5) * .3 - .05 * cos(om), v = kant * (.21 + .07 * q(15 + kant)); const fx = x + cos(a) * u - sin(a) * v, fn = n + sin(a) * u + cos(a) * v; if (!H.rijstrook(fx + X0, fn + Y0, V.z(fx, fn), .3)) F.push(fx, V.z(fx, fn), -fn, h + (q(18 + kant) - .5) * .10, (om ? -1 : 1) * kant * (.05 + .05 * q(21 + kant)), lot(X * 10, Y * 10, 24 + kant)); } break; }
      case 4: { const r = rij(p, 2.4); zet('kluis', x, n, r === null ? naarWeg(x, n) : r + PI / 2 + (cos(r + PI / 2 - wijk(80, 3) * 6.28) < 0 ? PI : 0), rgb(s.lak)); break; }
      case 5: { const m = wand(x, n, 2.6); let a, k = GROEN[g] && q(2) < .45 ? 'bank_beton' : s.bank; if (m && m.d > 0) a = m.a; else if (!HARD[g]) { const r = naar(x, n, HARD, 8); a = r ? haaks(x, n, r[0], HARD, 9) : naarWeg(x, n); } else { const r = naar(x, n, GROEN, 2.6); a = r ? haaks(x, n, r[0], GROEN, 4) + PI : naarWeg(x, n, 12) + (q(3) < .4 ? PI : 0); if (!r && k !== 'bank_plat' && q(4) < .5) k = 'bank_plat'; } zet(k, x, n, a, 0, 0, hout); break; }
      case 6: zet('picknick', x, n, naarWeg(x, n) + (q(2) - .5) * .5, 0, 0, hout); break;
      case 7: zet(s.bak, x, n, bediening(x, n, 1.6), rgb(s.lak)); break;
      case 8: { const r = rij(p, 3.4), w = naarWeg(x, n); let a = r === null ? w + PI : r + PI / 2; if (r !== null && cos(a - w) > 0) a += PI; if (!zet('ondergronds', x, n, a, rgb(s.onder), rgb(uit([[[92, 96, 100], 4], [[34, 86, 164], 2.4], [C.geel, 1.4], [C.oranje, 1.6], [[38, 122, 72], .8]], q(2))))) break; U.push(SPUL.onderplaat.i, x, V.z(x, n), -n, a, 0, 0, 0, 0); break; }
      case 9: if (zet('bloembak', x, n, 0, rgb(uit([[s.lak, 3], [C.licht, 2], [C.bruin, 1]], wijk(200, 2))))) (c.struik ||= []).push([x, V.z(x, n) + .40, -n, .75 + .5 * q(3)]); break;
      case 10: zet('zoutbak', x, n, naarWeg(x, n), rgb([214, 172, 44]), rgb([232, 192, 58])); break;
      case 11: case 12: case 13: { const m = wand(x, n, 1.3), r = naarWeg(x, n, 12), k = p.k === 11 ? 'kast_klein' : p.k === 12 ? 'kast_groot' : 'kast_licht'; zet(k, x, n, m && m.d > 0 ? m.a : r, rgb(s.kast, .94 + .12 * q(2))); break; }
      case 14: { const w = weg(X, Y, 30), o = w && {}; if (w) G.section(w.e, w.s, o); const bij = w && max(w.lat - o.hi, o.lo - w.lat) < 9; let a = bij ? atan2(w.lat > 0 ? w.tx : -w.tx, w.lat > 0 ? -w.ty : w.ty) : naarWeg(x, n, 12); const d = tot(x, n, a, WEGFIETS, 5), t = d === null ? 0 : max(0, 1.3 - d); if (t > 1.3) break; zet('abri', x - cos(a) * t, n - sin(a) * t, a); break; }
      case 15: { if (zijn.some(b => /^L3/.test(b[3]) && hypot(b[0] - X, b[1] - Y) < 14)) break; const w = weg(X, Y, 20); if (!w || H.rijstrook(X, Y, V.z(x, n), .1)) break; const z = V.z(x, n), a = atan2(w.ty, w.tx) + (w.lat > 0 || G.ow[w.e] ? 0 : PI), i0 = S.i.length, d = a - PI / 2; S.box(x + cos(d) * .05, z + 1.12, -(n + sin(d) * .05), d, .035, .32, .48, [62, 66, 70], 16, true); S.box(x + cos(d) * .07, z + 1.15, -(n + sin(d) * .07), d, .006, .27, .42, [240, 240, 236], 16); zetPaal(losBord('L3', a, z, 1, 2.3), x, -n, i0); break; }
      case 16: zet('brievenbus', x, n, bediening(x, n, 2)); break;
      case 17: { const a = bediening(x, n, 1.4), i = U.length / ST; if (!zet('parkeerautomaat', x, n, a, rgb(s.meter))) break; const z = V.z(x, n) + 2.13; signs.push({ k: 'rv', bord: 'E4', x: x - cos(a) * .10, y: z, z: -(n - sin(a) * .10), a: a + PI, w: .3, h: .3, P: [[-.15, -.15], [.15, -.15], [.15, .15], [-.15, .15]], n: -2 - i }); break; }
      case 18: { const w = weg(X, Y, 30); zet('mupi', x, n, w ? atan2(w.ty, w.tx) : naarWeg(x, n) + PI / 2); break; }
      case 19: zet('vlaggenmast', x, n, 0); break;
      case 20: zet('slagboom', x, n, naarWeg(x, n) + PI / 2, rgb(uit([[C.licht, 2], [s.lak, 2], [C.geel, 1]], q(2)))); break;
      case 21: { const N = naast(p, 4), d = N.length ? min(...N.map(b => hypot(b.x - x, b.y - n))) : 9, r = q(2), k = d > 3.6 && r < .34 ? 'schommel' : d > 3.6 && r < .62 ? 'glijbaan' : r < .84 ? 'wipkip' : 'duikelrek', a = q(3) * PI * 2, kl = [C.rood, C.blauw, C.geel, C.appel], i = floor(q(4) * 4); if (d > 1) zet(k, x, n, a, rgb(kl[i]), rgb(kl[(i + 1 + floor(q(5) * 3)) % 4]), hout); break; }
      case 22: { const e = x + '_' + n; naam(p, x, n, !gehad.has(e)); gehad.add(e); break; }
      case 25: { // naam van een zijstraat: op de hoek, net naast de rijbaan
        for (const kant of q(2) < .5 ? [1, -1] : [-1, 1]) { const u = -sin(p.a) * kant, v = cos(p.a) * kant; let t = 0; for (let d = 1.2; d < 10; d += .4) { const a = x + u * d, b = n + v * d; if (a < .2 || b < .2 || a > KM - .2 || b > KM - .2) break; const w = wand(a, b, .7), f = soort(a, b); if (w) { naam(p, a, b, true); t = 1; break; } if (f === K.water || c.pand(a, b)) break; if (WEGFIETS[f]) continue; const e = a + u * .45, h = b + v * .45; if (WEGFIETS[soort(e, h)] || erf(e + X0, h + Y0)) continue; let g1 = e, g2 = h;
          if (q(5) < .72) zoek: for (const s of [0, 2.4, 4.8, 7.2]) for (let k = .4; k < 5.4; k += .5) { const c1 = a + u * k + cos(p.a) * s, c2 = b + v * k + sin(p.a) * s, m = wand(c1, c2, .7); if (m && m.d > -.3 && m.top - m.y0 > 2.9 && m.rest > .5 && abs(cos(m.a - p.a)) < .35) { g1 = c1; g2 = c2; break zoek; } } // aan de zijgevel van het hoekhuis
          naam(p, g1, g2, true); t = 1; break; } if (t) break; } break; }
    }
  }
  for (const q of palen.values()) paalMetNamen(q);
  // ---------- fietsen en kliko's langs de gevels ----------
  const fiets = (x, n, a, rol, r) => { const z = V.z(x, n); if (H.rijstrook(x + X0, n + Y0, z, .35)) return; F.push(x, z, -n, a, rol, r); }, bakken = (X, Y) => KLIKO[floor(lot(X / 900, Y / 900, 31) * KLIKO.length)];
  for (const [x, n, nx, ny, l, s] of gevel) {
    if (x < 1 || n < 1 || x > KM - 1 || n > KM - 1 || c.dw(x, n) > 42) continue; const X = x + X0, Y = n + Y0, g = soort(x + nx * .5, n + ny * .5), q = i => lot(X * 10, Y * 10, i), ta = atan2(nx, -ny); if (erf(X + nx, Y + ny)) continue;
    if (!l) { // op de ophaaldag staat de kliko aan de rand van de stoep
      if (s !== 1 || q(40) > .72) continue; const d = tot(x + nx * .5, n + ny * .5, atan2(ny, nx), WEG, 14); if (d === null || d < 1.3) continue; const u = .5 + d - .42, v = .7 + .5 * q(41), kx = x + nx * u - ny * v, kn = n + ny * u + nx * v, k = soort(kx, kn); if (!PAD[k] && !GROEN[k] && k !== K.inrit) continue; const [, dek] = bakken(X, Y); zet('kliko', kx, kn, atan2(ny, nx) + (q(42) - .5) * .5, rgb([72, 78, 80]), rgb(dek), 0, 1 + floor(lot(X / 900, Y / 900, 32) * 5)); continue; }
    if (PAD[g] || g === K.erf) { const kans = BIJ[s] || 0, m = Math.min(5, floor(l / 1.95)), druk = .35 + 1.3 * lot(X / 70, Y / 70, 33); for (let i = 0; i < m; i++) { if (q(50 + i) > kans * druk) continue; const o = (i + .5 - m / 2) * 1.95 + (q(60 + i) - .5) * .1, om = q(70 + i) < .5 ? 1 : -1; for (let j = 0; j < (q(80 + i) < .24 ? 2 : 1); j++) { const w = .42 + .46 * j; fiets(x + nx * w - ny * (o + .22 * j), n + ny * w + nx * (o + .22 * j), ta + (om < 0 ? PI : 0) + (q(90 + i) - .5) * .06, om * .13, lot(X * 10, Y * 10, 100 + i * 2 + j)); } } }
    else if ((s === 1 || s === 6) && l < 3.6 && q(43) < .20 && (g === K.tuin || GROEN[g])) { const m = 1 + floor(q(44) * Math.min(3, l / .64)); for (let i = 0; i < m; i++) { const o = (i + .5 - m / 2) * .64, [lijf, dek] = KLIKO[(i + floor(q(45) * 4)) % 4]; zet('kliko', x + nx * .40 - ny * o, n + ny * .40 + nx * o, atan2(ny, nx) + (q(46 + i) - .5) * .12, rgb(lijf), rgb(dek)); } } }
  // een fiets op slot aan een lantaarnpaal
  for (let i = 0, P = c.pl; i < P.length; i += 7) { if (P[i + 3]) continue; const x = P[i], n = -P[i + 2]; if (x < 1 || n < 1 || x > KM - 1 || n > KM - 1 || lot(x * 10, n * 10, 34) > .13 || !PAD[soort(x, n)]) continue; const w = weg(x + X0, n + Y0, 14); if (!w) continue; const a = atan2(w.ty, w.tx), kant = w.lat > 0 ? 1 : -1, u = w.ty * kant * .33, v = -w.tx * kant * .33; if (PAD[soort(x + u, n + v)]) fiets(x + u, n + v, a + (lot(x * 10, n * 10, 35) < .5 ? PI : 0), 0, lot(x * 10, n * 10, 36)); }
  return { spul: U.length ? new Float32Array(U) : null, fiets: F.length ? new Float32Array(F) : null };
}

// Schermen van de nieuwe DAF XF: klokkenscherm (12 inch), middenscherm met navigatie en de kleine schermpjes. Eigen tekening in de indeling van de echte truck.
import { drawMap, arrow, dist, klok, duur } from './mapview.js';
const { cos, sin, PI, min, max, round, floor, abs, hypot, atan2 } = Math, TAU = PI * 2, M = '"Michroma", "Overpass", sans-serif', F = '"Overpass", "Arial", sans-serif';
const WIT = '#f4f8fb', GRIJS = '#8b98a6', BLAUW = '#2d9bff', DIEP = '#0b3f92', GROEN = '#3fe07a', GEEL = '#ffb21f', ROOD = '#ff3a30';
export const KLOK = [1360, 512], SCHERM = [1232, 700], KLEIN = [512, 512];
const clamp = (v, a, b) => max(a, min(b, v)), mix = (a, b, t) => a + (b - a) * t;
/** punt op een gebogen schaal: P = [waarde, x, y] oplopend */
const op = (P, v) => { let i = 1; while (i < P.length - 1 && v > P[i][0]) i++; const a = P[i - 1], b = P[i], t = clamp((v - a[0]) / (b[0] - a[0]), 0, 1); return [mix(a[1], b[1], t), mix(a[2], b[2], t)]; };
// buiten- en binnenrand van de twee schalen, in mm vanaf het midden van het scherm
const KM_B = [[0, -40, -32.5], [20, -60, -32.5], [40, -82, -32.5], [58, -107, -32.5], [64, -114, -31.2], [70, -119.5, -27], [80, -126, -16.5], [100, -135.3, -1.2], [120, -143.6, 12.6]], KM_I = [[0, -38, -25], [20, -57, -25], [40, -76, -25], [58, -96, -24.4], [64, -101, -23], [70, -105.5, -19.5], [80, -111.5, -10.5], [100, -121, 2.6], [120, -129.5, 14.2]];
const TOER_B = [[0, 40, -32.5], [5, 58, -32.5], [10, 90, -32.5], [12.4, 107, -32.5], [13.4, 114, -31.2], [14.4, 119.5, -27], [16.6, 126, -16.5], [20, 135.3, -1.2], [25, 143.6, 12.6]], TOER_I = [[0, 38, -25], [5, 55, -25], [10, 80, -25], [12.4, 96, -24.4], [13.4, 101, -23], [14.4, 105.5, -19.5], [16.6, 111.5, -10.5], [20, 121, 2.6], [25, 129.5, 14.2]];
const KM_N = [[120, -119, 12], [100, -110.5, 3.4], [80, -101.5, -6.2], [60, -90, -15.2], [40, -72, -19.4], [20, -55, -19.4], [0, -41, -19.4]], TOER_N = [[0, 41, -19.4], [5, 55, -19.4], [10, 79, -19.4], [15, 100, -12.2], [20, 112.5, 1.4], [25, 119.6, 12.6]];
let W = 1360, H = 512, k = 4, c = null;
const X = x => W / 2 + x * k, Y = y => H / 2 - y * k;
/** tekst in mm; schuin zoals op het echte scherm */
function tx(s, x, y, h, col = WIT, al = 'center', font = M, w = 400, schuin = .18) { c.save(); c.translate(X(x), Y(y)); c.transform(1, 0, -schuin, 1, 0, 0); c.font = `${w} ${h * k * 1.36}px ${font}`; c.fillStyle = col; c.textAlign = al; c.textBaseline = 'alphabetic'; c.fillText(s, 0, h * k * .5); c.restore(); }
function pad(P, dicht) { c.beginPath(); P.forEach(([x, y], i) => i ? c.lineTo(X(x), Y(y)) : c.moveTo(X(x), Y(y))); if (dicht) c.closePath(); }
const lijn = (P, b, col, gloed) => { c.strokeStyle = col; c.lineWidth = b * k; c.lineJoin = c.lineCap = 'round'; if (gloed) { c.shadowColor = gloed; c.shadowBlur = 3.2 * k; } pad(P); c.stroke(); c.shadowBlur = 0; };
/** gebogen blauwe band van nul tot de waarde */
function band(B, I, v, vmax, col = [DIEP, BLAUW, '#bfe6ff']) {
  v = clamp(v, 0, vmax); if (v < vmax * .004) return; const A = [[...op(B, 0)]], D = [[...op(I, 0)]]; for (const [t] of B) if (t > 0 && t < v) A.push(op(B, t)); for (const [t] of I) if (t > 0 && t < v) D.push(op(I, t)); const a = op(B, v), b = op(I, v); A.push(a); D.push(b); const g = c.createLinearGradient(0, Y(-33), 0, Y(16)); g.addColorStop(0, col[0]); g.addColorStop(.16, col[1]); g.addColorStop(1, col[1]); c.fillStyle = g; pad([...A, ...D.reverse()], true); c.fill();
  const q = op(B, max(0, v - vmax * .03)), r = op(I, max(0, v - vmax * .03)); c.fillStyle = col[2]; c.globalAlpha = .75; pad([a, b, r, [mix(q[0], a[0], .7), mix(q[1], a[1], .7)]], true); c.fill(); c.globalAlpha = 1;
}
function schaal(B, I, N, st, groot, v, rood) {
  for (let t = 0; t <= groot * 100; t += st) { if (t > B[B.length - 1][0] + 1e-6) break; const a = op(B, t), b = op(I, t), gr = abs(t / groot - round(t / groot)) < 1e-6, f = gr ? .95 : .4; c.strokeStyle = rood && t >= rood ? ROOD : gr ? 'rgba(196,212,226,.62)' : 'rgba(150,170,190,.30)'; c.lineWidth = (gr ? .34 : .22) * k; c.beginPath(); c.moveTo(X(a[0]), Y(a[1])); c.lineTo(X(mix(a[0], b[0], f)), Y(mix(a[1], b[1], f))); c.stroke(); }
  for (const [t, x, y] of N) tx(String(t), x, y, 4.1, rood && t >= rood ? '#8d6a6e' : WIT);
}
const rand = s => [[s * 145.6, 15], [s * 137.4, 1], [s * 128.2, -14.4], [s * 121.6, -26.6], [s * 119, -30], [s * 114.6, -33], [s * 108, -34], [s * 38, -34]];
/** controlelampjes op (x, y) mm, maat s mm */
function lamp(n, x, y, s, aan = true) {
  const C = { l: GROEN, r: GROEN, dim: GROEN, groot: '#3d8dff', park: ROOD, lucht: ROOD, motor: GEEL, band: GEEL, brand: GEEL, adb: GEEL, rust: GEEL, abs: GEEL, ret: GROEN, cc: GROEN, gordel: ROOD, lade: GEEL }[n] || GEEL; if (!aan) return; c.save(); c.translate(X(x), Y(y)); const q = s * k; c.lineWidth = q * .10; c.lineJoin = c.lineCap = 'round'; c.strokeStyle = c.fillStyle = C; c.shadowColor = C; c.shadowBlur = q * .22; const l = (...P) => { c.beginPath(); P.forEach(([a, b], i) => i ? c.lineTo(a * q, b * q) : c.moveTo(a * q, b * q)); };
  if (n === 'l' || n === 'r') { c.scale(n === 'l' ? 1 : -1, 1); l([-.56, 0], [0, -.5], [0, -.22], [.52, -.22], [.52, .22], [0, .22], [0, .5]); c.closePath(); c.fill(); }
  else if (n === 'dim' || n === 'groot') { c.beginPath(); c.arc(q * .08, 0, q * .36, -PI / 2, PI / 2); c.closePath(); c.stroke(); for (let i = -1; i < 2; i++) { l([-.10, i * .22], [-.5, i * .22 + (n === 'dim' ? .12 : 0)]); c.stroke(); } }
  else if (n === 'park' || n === 'lucht' || n === 'abs' || n === 'ret') { c.beginPath(); c.arc(0, 0, q * .34, 0, TAU); c.stroke(); for (const r of [0, PI]) { c.beginPath(); c.arc(0, 0, q * .5, r - .7, r + .7); c.stroke(); } c.font = `800 ${q * (n === 'abs' ? .26 : .46)}px ${F}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText({ park: 'P', lucht: '!', abs: 'ABS', ret: 'R' }[n], 0, q * .04); }
  else if (n === 'brand') { c.strokeRect(-q * .34, -q * .42, q * .44, q * .84); l([.10, -.1], [.34, 0], [.34, .3]); c.stroke(); c.fillRect(-q * .24, -q * .32, q * .24, q * .2); } else if (n === 'motor') { l([-.4, -.14], [-.2, -.14], [-.08, -.3], [.22, -.3], [.22, -.12], [.42, -.12], [.42, .28], [-.4, .28]); c.closePath(); c.stroke(); }
  else if (n === 'band') { c.beginPath(); c.arc(0, -q * .02, q * .36, PI * .72, PI * 2.28); c.stroke(); l([-.34, .34], [.34, .34]); c.stroke(); l([0, -.2], [0, .06]); c.stroke(); l([0, .2], [0, .21]); c.stroke(); } else if (n === 'rust') { c.beginPath(); c.arc(0, 0, q * .4, 0, TAU); c.stroke(); l([0, -.22], [0, 0], [.18, .1]); c.stroke(); } else if (n === 'adb') { c.beginPath(); c.moveTo(0, -q * .42); c.quadraticCurveTo(q * .42, q * .1, 0, q * .4); c.quadraticCurveTo(-q * .42, q * .1, 0, -q * .42); c.stroke(); } else if (n === 'cc') { c.beginPath(); c.arc(0, q * .08, q * .36, PI, 0); c.stroke(); l([0, .08], [.2, -.2]); c.stroke(); } c.restore();
}
const LAMPEN = ['groot', 'dim', 'ret', 'park', 'lucht', 'motor', 'band', 'brand', 'adb', 'rust', 'abs'];
/** brandstof- of AdBlueboog bovenin; s = -1 links, 1 rechts */
function boog(s, v, laag) { const P = []; for (let i = 0; i <= 24; i++) { const t = i / 24, x = mix(131, 71, t), y = 40.2 + 11.2 * sin(PI / 2 * min(1, t * 1.18)); P.push([s * x, y]); } c.lineCap = 'butt'; const vol = P.slice(0, max(2, round(v * 24) + 1)); const g = c.createLinearGradient(X(s * 131), 0, X(s * 71), 0); g.addColorStop(0, laag ? '#ff5a2a' : '#0f56b4'); g.addColorStop(.75, laag ? '#ffb21f' : '#1e8df5'); g.addColorStop(1, '#8fd0ff'); lijn(P, 3.6, 'rgba(120,150,180,.13)'); c.lineCap = 'butt'; c.strokeStyle = g; c.lineWidth = 3.6 * k; pad(vol); c.stroke(); lijn([[s * 137, 38], ...P.map(([x, y]) => [x + s * .8, y + 3.2]), [s * 64, 54.6], [s * 60, 54.2], [s * 51, 46.8]], .5, 'rgba(206,220,232,.75)'); lijn([[s * 66, 52.4], [s * 66, 49.2]], .5, 'rgba(206,220,232,.8)'); }

/** het klokkenscherm; d = alle meetwaarden (zie Rig) */
export function klokken(ctx, d) {
  c = ctx; [W, H] = KLOK; k = W / 340; c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.shadowBlur = 0; c.fillStyle = '#010204'; c.fillRect(0, 0, W, H); if (!d.on && !d.contact) return; const kn = d.t * 1.45 % 1 < .52, v = abs(d.kmh);
  let g = c.createRadialGradient(X(0), Y(44), 0, X(0), Y(44), 66 * k); g.addColorStop(0, 'rgba(22,66,140,.40)'); g.addColorStop(1, 'rgba(6,18,44,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H);
  for (const s of [-1, 1]) { g = c.createLinearGradient(0, Y(-34), 0, Y(20)); g.addColorStop(0, 'rgba(30,58,96,.34)'); g.addColorStop(1, 'rgba(10,18,30,0)'); c.fillStyle = g; pad([...rand(s), [s * 30, -10], [s * 38, 16], [s * 140, 22]], true); c.fill(); }
  band(KM_B, KM_I, v, 120); band(TOER_B, TOER_I, d.on ? d.rpm / 100 : 0, 25, d.rpm > 2000 ? ['#7a1411', '#ff4a30', '#ffd0c2'] : d.rpm > 850 && d.rpm < 1400 ? ['#0b5a4a', '#25c79a', '#c8ffe9'] : undefined); schaal(KM_B, KM_I, KM_N, 5, 20); schaal(TOER_B, TOER_I, TOER_N, 1, 5, 0, 20);
  for (const s of [-1, 1]) lijn(rand(s), .9, '#cfe6f6', 'rgba(110,180,240,.55)'); lijn([[-38, -34], [-30, -10]], .3, 'rgba(160,190,215,.35)'); lijn([[38, -34], [30, -10]], .3, 'rgba(160,190,215,.35)');
  if (d.cc) { const a = op(KM_B, d.cc), b = op(KM_I, d.cc), e = hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / e, uy = (b[1] - a[1]) / e; c.fillStyle = GROEN; pad([[a[0] + ux * 3, a[1] + uy * 3], [a[0] - ux * 2.4 + uy * 2.6, a[1] - uy * 2.4 - ux * 2.6], [a[0] - ux * 2.4 - uy * 2.6, a[1] - uy * 2.4 + ux * 2.6]], true); c.fill(); }
  tx(v < 9.5 ? '0' + round(v) : String(round(v)), -76, 14, 10.4, WIT); tx('KM/H', -77, 3.6, 2.7, GRIJS); tx('x100', 66, -29.2, 2.1, 'rgba(210,228,240,.7)');
  // midden: klok, versnelling en de weg voor je met de voorligger
  lijn([[-51, 46.8], [51, 46.8]], .5, 'rgba(206,220,232,.75)'); tx(klok(d.uur), 0, 53.6, 4.4, WIT); boog(-1, d.fuel, d.fuel < .13); boog(1, d.adb, d.adb < .1); lamp('brand', -140.5, 33.4, 6.4, d.fuel >= .12); lamp('adb', 140.5, 33.4, 6.4, d.adb >= .1); if (d.fuel >= .12) tint('brand', -140.5, 33.4); if (d.adb >= .1) tint('adb', 140.5, 33.4);
  lamp('l', -42, 39, 8.6, (d.ind & 1) && kn); lamp('r', 42, 39, 8.6, (d.ind & 2) && kn); tx(d.gear, 0, 38, 7.2, WIT);
  for (const s of [-1, 1]) { g = c.createLinearGradient(0, Y(-33), 0, Y(22)); g.addColorStop(0, 'rgba(190,214,234,.95)'); g.addColorStop(1, 'rgba(120,160,200,.05)'); c.fillStyle = g; pad([[s * 24, -34], [s * 26, -34], [s * 7.1, 22], [s * 6.7, 22]], true); c.fill(); }
  if (d.lead) { const t = clamp(d.lead.gap / 110, 0, 1), y = mix(-8, 20, t ** .7), b = mix(9.4, 3, t ** .7), dicht = d.lead.gap < max(18, v / 3.6 * 1.4); c.fillStyle = dicht ? 'rgba(255,160,30,.35)' : 'rgba(45,155,255,.28)'; pad([[-18.6, -30], [18.6, -30], [b * 1.05, y - b * .6], [-b * 1.05, y - b * .6]], true); c.fill(); auto(0, y, b, dicht ? GEEL : '#d6e6f2'); tx(`${round(d.lead.gap)} m`, 25, y, 2.9, dicht ? GEEL : WIT, 'left', F, 700, 0); }
  truck(0, -21, 11);
  if (d.cc) { lamp('cc', -36, 4, 7); tx(String(d.cc), -36, -4, 4.2, GROEN); } if (d.ret) { lamp('ret', 36, 4, 7); tx(String(d.ret), 36, -4, 4.2, GROEN); }
  // rechts: rijtijd, verbruik en lading
  tx(d.rij, 69, 21, 6.2, d.rust ? GEEL : WIT); tx('RIJTIJD OVER', 69, 12.4, 2.2, GRIJS); tx(`${d.l100 ? d.l100.toFixed(1).replace('.', ',') : '--'} L/100 KM`, 70, 4.4, 2.5, '#c6d4e0'); tx(d.last ? `${(d.last / 1000).toFixed(1).replace('.', ',')} T LADING` : 'GEEN LADING', 71, -3.2, 2.5, '#c6d4e0');
  const aan = { dim: d.li === 2, groot: d.li === 3, park: d.park, lucht: d.air < 5.5, motor: d.sch > .55, band: d.band < .2, brand: d.fuel < .12, adb: d.adb < .1, rust: d.rust, abs: d.skid }, L = LAMPEN.filter(n => aan[n]); L.forEach((n, i) => lamp(n, (i - (L.length - 1) / 2) * 9.6, 27.2, 7));
  // onderste regel
  tx(floor(d.km).toLocaleString('nl-NL') + ' KM', -98, -45.6, 2.9, '#c6d4e0'); tx(`${round(d.temp)}°C`, -50, -45.6, 2.9, '#c6d4e0'); tx(`${d.air.toFixed(1).replace('.', ',')} BAR`, 0, -45.6, 2.9, d.air < 5.5 ? ROOD : '#c6d4e0'); tx(`${round(d.fuel * 100)}%`, 50, -45.6, 2.9, '#c6d4e0'); tx(`TRIP ${d.trip.toFixed(1).replace('.', ',')}`, 98, -45.6, 2.9, '#c6d4e0');
}
/** pictogram in grijs over het lampje heen (niet als waarschuwing) */
function tint(n, x, y) { const r = 5 * k; c.save(); c.globalCompositeOperation = 'source-atop'; c.beginPath(); c.arc(X(x), Y(y), r, 0, TAU); c.clip(); c.globalCompositeOperation = 'saturation'; c.fillStyle = '#808080'; c.fillRect(X(x) - r, Y(y) - r, 2 * r, 2 * r); c.restore(); }
/** achterkant van een voorligger */
function auto(x, y, b, col) { const q = (a, e) => [x + a * b, y + e * b]; c.fillStyle = '#0a121b'; c.strokeStyle = col; c.lineWidth = .45 * k; c.lineJoin = 'round'; pad([q(-.9, -.55), q(.9, -.55), q(.92, .05), q(.66, .55), q(-.66, .55), q(-.92, .05)], true); c.fill(); c.stroke(); pad([q(-.72, .06), q(.72, .06), q(.54, .43), q(-.54, .43)], true); c.fillStyle = 'rgba(150,190,220,.35)'; c.fill(); c.fillStyle = ROOD; for (const s of [-1, 1]) { pad([q(s * .84, -.02), q(s * .52, -.02), q(s * .52, -.2), q(s * .84, -.2)], true); c.fill(); } }
/** achterkant van de eigen truck */
function truck(x, y, b) { const g = c.createLinearGradient(0, Y(y + b), 0, Y(y - b)); g.addColorStop(0, '#dfeaf3'); g.addColorStop(1, '#7f95a8'); c.fillStyle = g; pad([[x - b * .62, y - b * .62], [x + b * .62, y - b * .62], [x + b * .62, y + b * .82], [x - b * .62, y + b * .82]], true); c.fill(); c.fillStyle = '#1a2733'; pad([[x - b * .52, y - b * .5], [x + b * .52, y - b * .5], [x + b * .52, y + b * .72], [x - b * .52, y + b * .72]], true); c.fill(); lijn([[x, y - b * .5], [x, y + b * .72]], .3, '#7f95a8'); c.fillStyle = ROOD; for (const s of [-1, 1]) { pad([[x + s * b * .6, y - b * .64], [x + s * b * .34, y - b * .64], [x + s * b * .34, y - b * .8], [x + s * b * .6, y - b * .8]], true); c.fill(); } }

// ---------- middenscherm ----------
/** pictogrammen onderin */
function menu(n, x, y, r, col) {
  c.save(); c.translate(x, y); c.strokeStyle = c.fillStyle = col; c.lineWidth = r * .15; c.lineJoin = c.lineCap = 'round'; const l = (...P) => { c.beginPath(); P.forEach(([a, b], i) => i ? c.lineTo(a * r, b * r) : c.moveTo(a * r, b * r)); };
  if (n === 'bel') { c.beginPath(); c.arc(r * .75, -r * .75, r * 1.18, PI * .56, PI * .94); c.lineWidth = r * .24; c.stroke(); l([-.44, -.58], [-.30, -.32]); c.lineWidth = r * .36; c.stroke(); l([.52, .44], [.30, .30]); c.stroke(); } else if (n === 'radio') { c.strokeRect(-r * .8, -r * .25, r * 1.6, r * .95); c.beginPath(); c.arc(-r * .32, r * .22, r * .26, 0, TAU); c.stroke(); l([-.5, -.25], [.5, -.86]); c.stroke(); l([.24, .05], [.56, .05]); c.stroke(); l([.24, .36], [.56, .36]); c.stroke(); }
  else if (n === 'muziek') { for (const [a, b] of [[-.42, .52], [.46, .36]]) { c.beginPath(); c.ellipse(a * r, b * r, r * .26, r * .2, -.4, 0, TAU); c.fill(); } l([-.18, .5], [-.18, -.52], [.70, -.72], [.70, .34]); c.stroke(); } else if (n === 'toestel') { c.strokeRect(-r * .42, -r * .8, r * .84, r * 1.6); for (let i = 0; i < 3; i++) { l([-.18, -.42 + i * .3], [.18, -.42 + i * .3]); c.stroke(); } } else if (n === 'route') { l([-.5, .8], [-.5, .2], [.3, .2], [.3, -.5]); c.stroke(); l([.02, -.36], [.3, -.8], [.58, -.36]); c.closePath(); c.fill(); l([-.72, -.62], [-.2, -.62], [-.2, -.24], [-.72, -.24]); c.closePath(); c.fill(); }
  else if (n === 'vak') { c.beginPath(); c.roundRect(-r * .62, -r * .62, r * 1.24, r * 1.24, r * .18); c.stroke(); l([0, -.26], [0, .26]); c.stroke(); l([-.26, 0], [.26, 0]); c.stroke(); } else { for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) c.fillRect((i * .5 - .15) * r, (j * .5 - .15) * r, r * .3, r * .3); } c.restore();
}

export function midden(ctx, d, G) {
  c = ctx; const [w, h] = SCHERM; c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.shadowBlur = 0; if (!d.on && !d.contact) { c.fillStyle = '#010203'; c.fillRect(0, 0, w, h); return; } const top = 58, bot = 92, pw = 356, t = (s, x, y, z, col = WIT, al = 'center', q = 600) => { c.font = `${q} ${z}px ${F}`; c.fillStyle = col; c.textAlign = al; c.textBaseline = 'alphabetic'; c.fillText(s, x, y + z * .35); }, past = (s, z, b, q = 600) => { c.font = `${q} ${z}px ${F}`; return min(z, z * b / c.measureText(s).width); };
  c.fillStyle = '#05080b'; c.fillRect(0, 0, w, h); c.save(); c.beginPath(); c.rect(0, top, w - pw, h - top - bot); c.clip(); c.translate(0, top); drawMap(c, G, w - pw, h - top - bot, { x: d.x, y: d.y, a: d.a, mpp: d.kmh > 60 ? 1.7 : d.kmh > 30 ? 1.1 : .7, route: d.route, theme: 'nacht', cy: (h - top - bot) * .74, k: 1.5 }); c.restore();
  // bovenbalk
  let g = c.createLinearGradient(0, 0, 0, top); g.addColorStop(0, '#06090c'); g.addColorStop(1, '#18222b'); c.fillStyle = g; c.fillRect(0, 0, w, top); t(d.datum || '', 26, top / 2, 25, '#d5dee6', 'left', 500); t(klok(d.uur), w / 2, top / 2, 29, WIT, 'center', 600); t(`${round(d.temp)}°C`, w - 26, top / 2, 25, '#d5dee6', 'right', 500);
  // rechterpaneel met de aanwijzing
  g = c.createLinearGradient(w - pw, 0, w, 0); g.addColorStop(0, '#222c35'); g.addColorStop(1, '#151d24'); c.fillStyle = g; c.fillRect(w - pw, top, pw, h - top - bot); c.fillStyle = 'rgba(200,218,232,.35)'; c.fillRect(w - pw, top, 2, h - top - bot); c.fillRect(0, top, w, 1.5); const x = w - pw / 2, m = d.man, y0 = top;
  if (m) { const dd = max(0, m.at - d.done), s = m.ref || m.txt || ''; c.fillStyle = 'rgba(0,0,0,.28)'; c.beginPath(); c.roundRect(w - pw + 22, y0 + 20, pw - 44, 262, 10); c.fill(); arrow(c, x, y0 + 106, 134, m); t(dist(dd), x, y0 + 232, 58, WIT, 'center', 700); t(s, x, y0 + 318, past(s, 32, pw - 44), '#dbe6ee', 'center', 600); c.fillStyle = 'rgba(200,218,232,.22)'; c.fillRect(w - pw + 22, y0 + 352, pw - 44, 1.5); t('Aankomst', w - pw + 26, y0 + 384, 23, GRIJS, 'left', 500); t(klok((d.uur + (d.eta || 0) / 3600) % 24), w - 26, y0 + 384, 29, WIT, 'right', 700); t('Nog', w - pw + 26, y0 + 428, 23, GRIJS, 'left', 500); t(`${dist(d.left)}  ·  ${duur(d.eta)}`, w - 26, y0 + 428, 25, WIT, 'right', 600); t('Rijtijd', w - pw + 26, y0 + 472, 23, GRIJS, 'left', 500); t(d.rij, w - 26, y0 + 472, 27, d.rust ? GEEL : WIT, 'right', 700); if (d.waar) t(d.waar, x, y0 + 520, past(d.waar, 24, pw - 44, 500), '#b9c7d3', 'center', 500); }
  else { t('Geen bestemming', x, y0 + 150, 30, '#dbe6ee', 'center', 600); t('Kies een vracht op kantoor', x, y0 + 196, 22, GRIJS, 'center', 500); }
  // onderbalk
  g = c.createLinearGradient(0, h - bot, 0, h); g.addColorStop(0, '#10171d'); g.addColorStop(1, '#070a0d'); c.fillStyle = g; c.fillRect(0, h - bot, w, bot); c.fillStyle = 'rgba(200,218,232,.35)'; c.fillRect(0, h - bot, w, 1.5); const N = ['bel', 'radio', 'muziek', 'toestel', 'route', 'vak', 'vak', 'raster'], st = w / 8; N.forEach((n, i) => menu(n, st * (i + .5), h - bot / 2 + 3, 22, i === 4 ? '#39b6ff' : '#e6eef4')); c.fillStyle = '#39b6ff'; c.fillRect(st * 4 + 22, h - bot, st - 44, 5);
}
/** klimaatbediening (linksboven) en tachograaf (rechtsboven); de afbeelding wordt met v omhoog gelezen */
export function klein(ctx, d) {
  c = ctx; const [w, h] = KLEIN; c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.shadowBlur = 0; c.fillStyle = '#020303'; c.fillRect(0, 0, w, h); if (!d.on && !d.contact) return; const t = (s, x, y, z, col, al = 'left', q = 600, f = F) => { c.font = `${q} ${z}px ${f}`; c.fillStyle = col; c.textAlign = al; c.textBaseline = 'alphabetic'; c.fillText(s, x, y + z * .35); };
  const y0 = h * .375, b = h * .125; t('21,5', w * .25, y0 + b * .54, 42, WIT, 'right', 500); t('°C', w * .265, y0 + b * .44, 25, WIT, 'left', 500);
  const Y0 = h * (1 - .697), HB = h * .197; c.fillStyle = '#160302'; c.fillRect(w / 2, Y0, w / 2, HB); const R = '#ff4a2e', s = d.rijNu || '00h00'; t(klok(d.uur), w / 2 + 10, Y0 + 26, 34, R, 'left', 600, '"Overpass Mono", monospace'); t(`${round(abs(d.kmh))} km/h`, w - 10, Y0 + 26, 26, R, 'right', 600, '"Overpass Mono", monospace'); c.strokeStyle = c.fillStyle = R; c.lineWidth = 3; c.beginPath(); c.arc(w / 2 + 21, Y0 + 70, 9, 0, TAU); c.stroke(); if (abs(d.kmh) > .5) { c.beginPath(); c.arc(w / 2 + 21, Y0 + 70, 3.4, 0, TAU); c.fill(); } t(s, w / 2 + 38, Y0 + 70, 27, R, 'left', 600, '"Overpass Mono", monospace'); t(`${floor(d.km)}`, w - 10, Y0 + 70, 22, R, 'right', 600, '"Overpass Mono", monospace');
}

// ---------- de schermen als levende afbeeldingen ----------
/** gt = klokken, nt = middenscherm, kt = klimaat en tachograaf */
export class Schermen {
  constructor(T) {
    const mk = ([w, h]) => { const cv = new OffscreenCanvas(w, h), t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.anisotropy = 8; return [cv.getContext('2d'), t]; };
    [this.g, this.gt] = mk(KLOK); [this.n, this.nt] = mk(SCHERM); [this.s, this.kt] = mk(KLEIN); this.i = 0;
  }
  /** wisselt de schermen af om tijd te sparen */
  draw(d, G) { const i = this.i++; if (i % 3 === 0) { klokken(this.g, d); this.gt.needsUpdate = true; } else if (i % 9 === 1) { midden(this.n, d, G); this.nt.needsUpdate = true; } else if (i % 30 === 2) { klein(this.s, d); this.kt.needsUpdate = true; } }
  weg() { this.gt.dispose(); this.nt.dispose(); this.kt.dispose(); }
}

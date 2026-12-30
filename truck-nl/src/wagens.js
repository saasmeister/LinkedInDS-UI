// Echte modellen in het verkeer. Maten in meters uit de fabrieksgegevens; f en b lopen vanaf het midden tussen de assen
// naar de voor- en achterkant. n = hoeveel er ongeveer rondrijden (duizenden, RDW), sn = hoeveel vaker je hem op de snelweg ziet.
export const WAGENS = {
  enyaq: { naam: 'Škoda Enyaq', f: 2.27, b: 2.41, w: 1.88, a: 2.6, kg: 2210, H: 1.62, n: 24, sn: 1.4, haak: 1 },
  picanto: { naam: 'Kia Picanto', f: 1.90, b: 1.77, w: 1.60, a: 2.4, kg: 1030, H: 1.49, n: 171, sn: .7 },
  yaris: { naam: 'Toyota Yaris', f: 2.09, b: 1.85, w: 1.75, a: 2.6, kg: 1140, H: 1.50, n: 206, sn: .9 },
  corolla: { naam: 'Toyota Corolla Touring Sports', f: 2.28, b: 2.37, w: 1.79, a: 2.7, kg: 1400, H: 1.46, n: 116, sn: 1.3, haak: 1 },
  ycross: { naam: 'Toyota Yaris Cross', f: 2.10, b: 2.08, w: 1.77, a: 2.6, kg: 1210, H: 1.60, n: 47, sn: 1, haak: 1 },
  proace: { naam: 'Toyota Proace', f: 2.55, b: 2.44, w: 1.92, a: 2.2, kg: 2050, H: 1.88, n: 60, sn: 1.2, haak: 1, bus: 1 },
  proacemax: { naam: 'Toyota Proace Max', f: 2.98, b: 3.05, w: 2.05, a: 1.9, kg: 2600, H: 2.46, n: 45, sn: 1.4, bus: 1 },   // zelfde bus als Fiat Ducato, Peugeot Boxer, Citroën Jumper en Opel Movano
  pol_enyaq: { naam: 'Škoda Enyaq politie', f: 2.27, b: 2.41, w: 1.88, a: 3.4, kg: 2380, H: 1.62, pol: 1 },
  // motoren: gewicht en hoogte zijn met berijder
  r1250rt: { naam: 'BMW R 1250 RT', f: 1.04, b: 1.18, w: .98, a: 3.9, kg: 370, H: 1.72, n: 9, sn: 1.4, moto: 1 },
  r1250gs: { naam: 'BMW R 1250 GS', f: 1.09, b: 1.17, w: .97, a: 4.1, kg: 345, H: 1.86, n: 25, sn: 1.2, moto: 1 },
  z900: { naam: 'Kawasaki Z900', f: 1.03, b: 1.09, w: .88, a: 5, kg: 295, H: 1.62, n: 6, sn: 1, moto: 1 },
  pol_r1250rt: { naam: 'BMW R 1250 RT politie', f: 1.04, b: 1.22, w: .98, a: 4.4, kg: 415, H: 1.78, pol: 1, moto: 1 },
  // fietsen: hoe je erop zit staat in fietsen.js, de berijder komt uit mensen.js
  ...Object.fromEntries(Object.entries({ fopa: ['opafiets', .93, 19], foma: ['omafiets', .93, 19], fstad: ['stadsfiets', .94, 18], febike: ['elektrische fiets', .94, 25], fsport: ['fiets', .91, 16], fbak: ['bakfiets', 1.23, 48], ffat: ['fatbike', .84, 34] }).map(([k, [naam, f, kg]]) => [k, { naam, f, b: f, w: .62, a: .9, kg, H: 1.1, fiets: 1 }])),
};
const groep = f => Object.keys(WAGENS).filter(k => f(WAGENS[k]));
/** gewone auto's, bestelbussen, motoren, politieauto's en politiemotoren */
export const BURGER = groep(w => w.n && !w.bus && !w.moto), BUSJES = groep(w => w.n && w.bus), MOTOREN = groep(w => w.n && w.moto), POLITIE = groep(w => w.pol && !w.moto), POLMOTOR = groep(w => w.pol && w.moto);
export const isPol = k => k === 'politie' || !!WAGENS[k]?.pol, isBus = k => k === 'van' || k === 'bigvan' || !!WAGENS[k]?.bus, isMoto = k => k === 'moto' || !!WAGENS[k]?.moto, isFiets = k => k === 'fiets' || !!WAGENS[k]?.fiets;
/** r = 0..1; snel = op de snelweg */
export function kies(r, snel = 0, L = BURGER) { const g = k => WAGENS[k].n ** .75 * (snel ? WAGENS[k].sn || 1 : 1); let t = 0; for (const k of L) t += g(k); let q = r * t; for (const k of L) if ((q -= g(k)) <= 0) return k; return L[L.length - 1]; }
// Kleuren met hun aandeel: personenauto's vanaf 2017 volgens de RDW (grijs 33%, zwart 25%, wit 18%, blauw 12%, rood 5%, groen 3%); bestelbussen zijn vooral wit
const LAK = [[.44, .45, .46, 8], [.20, .21, .22, 9], [.075, .080, .086, 12.4], [.165, .175, .18, 4], [.012, .012, .014, 20], [.022, .024, .029, 5.4], [.80, .80, .79, 14], [.70, .69, .66, 4.2], [.015, .034, .11, 6], [.028, .085, .25, 3.4], [.12, .19, .26, 2.4], [.31, .012, .014, 3], [.14, .010, .012, 2], [.024, .058, .040, 2], [.10, .135, .085, 1.2], [.15, .105, .072, .8], [.35, .31, .24, .5], [.50, .13, .012, .8], [.58, .40, .02, .7]];
const LAKBUS = [[.80, .80, .79, 62], [.40, .41, .42, 9], [.085, .09, .095, 9], [.012, .012, .014, 8], [.02, .05, .17, 6], [.31, .012, .014, 3], [.58, .38, .02, 2], [.03, .10, .05, 1]];
const LAKMOTO = { r1250rt: [[.030, .075, .19, 30], [.80, .80, .79, 24], [.014, .014, .016, 26], [.33, .33, .32, 12], [.26, .012, .014, 8]], r1250gs: [[.80, .80, .79, 28], [.014, .014, .016, 32], [.024, .095, .36, 14], [.36, .37, .38, 14], [.075, .080, .085, 12]], z900: [[.040, .042, .046, 60], [.15, .155, .16, 25], [.012, .012, .014, 15]] };
export function lak(r, k) { if (isPol(k)) return [.85, .85, .85]; const L = LAKMOTO[k] || (isBus(k) ? LAKBUS : LAK); let t = 0; for (const c of L) t += c[3]; let q = r * t; for (const c of L) if ((q -= c[3]) <= 0) return c.slice(0, 3); return L[0].slice(0, 3); }
const SHOW = [[.62, .64, .63], [.02, .05, .16], [.30, .02, .02], [.02, .10, .06], [.05, .05, .055]];
/** een geparkeerde wagen uit de kaart: model, kleur en u = hoe ver zijn nulpunt voor het midden ligt. solo: een trekker of oplegger die los staat */
export function geparkeerd(q) { const tr = q.m.startsWith('t:'), wg = q.m in WAGENS, los = !tr && !wg && q.m !== 'van', n = Math.floor(q.c * 997); return { k: tr ? q.m.slice(2) : q.m, u: tr ? -2.05 : los ? 5.39 : 0, c: tr ? SHOW[n % 5] : lak(q.c, q.m), seed: (1 + n % 30) / 31.99, liv: wg ? -1 : q.liv ?? 1 + n % 21, solo: tr ? 'trekker' : los ? 'oplegger' : '' }; }

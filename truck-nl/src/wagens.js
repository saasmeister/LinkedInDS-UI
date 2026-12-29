// Echte modellen in het verkeer. Maten in meters uit de fabrieksgegevens; f en b lopen vanaf het midden tussen de assen
// naar de voor- en achterkant. n = hoeveel er ongeveer rondrijden (duizenden, RDW), sn = hoeveel vaker je hem op de snelweg ziet.
export const WAGENS = {
  enyaq: { naam: 'Škoda Enyaq', f: 2.27, b: 2.41, w: 1.88, a: 2.6, kg: 2210, H: 1.62, n: 24, sn: 1.4, haak: 1 },
  picanto: { naam: 'Kia Picanto', f: 1.90, b: 1.77, w: 1.60, a: 2.4, kg: 1030, H: 1.49, n: 171, sn: .7 },
  yaris: { naam: 'Toyota Yaris', f: 2.09, b: 1.85, w: 1.75, a: 2.6, kg: 1140, H: 1.50, n: 206, sn: .9 },
  corolla: { naam: 'Toyota Corolla Touring Sports', f: 2.28, b: 2.37, w: 1.79, a: 2.7, kg: 1400, H: 1.46, n: 116, sn: 1.3, haak: 1 },
  pol_enyaq: { naam: 'Škoda Enyaq politie', f: 2.27, b: 2.41, w: 1.88, a: 3.4, kg: 2380, H: 1.62, pol: 1 },
};
/** modellen die gewone mensen rijden */
export const BURGER = Object.keys(WAGENS).filter(k => WAGENS[k].n);
export const POLITIE = Object.keys(WAGENS).filter(k => WAGENS[k].pol);
export const isPol = k => !!WAGENS[k]?.pol;
/** een willekeurige gewone auto; snel = op de snelweg */
export function kies(r, snel = 0, L = BURGER) { const g = k => WAGENS[k].n ** .75 * (snel ? WAGENS[k].sn || 1 : 1); let t = 0; for (const k of L) t += g(k); let q = r * t; for (const k of L) if ((q -= g(k)) <= 0) return k; return L[L.length - 1]; }

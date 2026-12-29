// Welke boom staat waar: kiest bij een soort en een hoogte een passende boom uit de tabel met gegroeide bomen.
import { BOMEN } from './bomendata.js';
export { BOMEN };
export const LOOF = 0, POPULIER = 1, BERK = 2, EIK = 3, DEN = 4, SPAR = 5, STRUIK = 6, KNOTWILG = 7, BEUK = 8, BOS = 9, BRAAM = 10; // BOS = slanke eik, beuk en berk die tussen andere bomen zijn opgegroeid

// per soort en per hele meter hoogte: de bomen die daar voor gemaakt zijn
const PER = []; BOMEN.forEach((b, i) => (PER[b.k] ||= []).push(i));
const KEUS = PER.map(L => Array.from({ length: 41 }, (_, h) => { const q = L.filter(i => h >= BOMEN[i].van && (!BOMEN[i].tot || h < BOMEN[i].tot)); return q.length ? q : L; }));
/** k = soort, h = hoogte in meters, r = getal van 0 tot 1 dat binnen de soort kiest; geeft het nummer in BOMEN */
export function boomsoort(k, h, r) { const L = KEUS[k][Math.max(0, Math.min(40, Math.round(h)))]; return L[Math.min(L.length - 1, Math.floor(r * L.length))]; }
/** straal van de stam in meters (0 = struik: daar rijd je doorheen) */
export const stam = (v, h) => BOMEN[v].st * h;

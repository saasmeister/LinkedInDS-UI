// Keuzes voor je eigen chauffeur: wat kan er, wat is de standaard, en een opgeslagen chauffeur veilig inlezen.
import { lin } from './econ.js';
const { min, max, round, floor } = Math, klem = (v, a, b, s = a) => Number.isFinite(+v) && v !== null && v !== '' ? min(b, max(a, +v)) : s;
export const MENSZONE = { HUID: 0, HAAR: 1, BOVEN: 2, BROEK: 3, SCHOEN: 4, OOG: 5, VAST: 6, BRIL: 7, HALS: 8 };
/** huid van licht naar donker */
export const HUID = ['#f3d3bf', '#edc3a8', '#e6b596', '#dca67f', '#cd9469', '#bd8156', '#a86c44', '#925a38', '#7a482c', '#623823', '#4c2b1c', '#3a2117'];
export const HAARKL = ['#14100e', '#2a1f19', '#3b2c21', '#523d2b', '#6a5038', '#8a6b48', '#ab8c5e', '#c9ae7e', '#e0cda3', '#7a3417', '#a54a1c', '#8b8780', '#c9c6bf', '#e9e7e2', '#24324f', '#7b2445'];
export const OOGKL = ['#5d86a8', '#7fa3b8', '#5f7d56', '#7d7a4a', '#8a5a2c', '#5b3318', '#2f1a0e', '#8d9498'];
export const STOFKL = ['#15171a', '#3b4046', '#8c9298', '#e9e8e3', '#1d3557', '#0a56a3', '#3f7fb5', '#00703c', '#4c6b3a', '#8a1c22', '#c8102e', '#ff7a1a', '#ffc81f', '#6b4a2f', '#c5a97f', '#5a2f63'];
/** stelschuiven voor het gezicht: [sleutel, naam, wat links en rechts betekent] */
export const SCHUIF = [['neusbreed', 'Neusbreedte', 'smal', 'breed'], ['neuslang', 'Neuslengte', 'kort', 'lang'], ['neusbrug', 'Neusrug', 'vlak', 'hoog'], ['neuspunt', 'Neuspunt', 'laag', 'omhoog'], ['kaak', 'Kaak', 'smal', 'breed'], ['kin', 'Kin', 'terug', 'naar voren'], ['kinlang', 'Kinlengte', 'kort', 'lang'], ['juk', 'Jukbeenderen', 'vlak', 'sterk'], ['wang', 'Wangen', 'slank', 'vol'], ['mondbreed', 'Mond', 'smal', 'breed'], ['lippen', 'Lippen', 'dun', 'vol'], ['brauw', 'Wenkbrauwen', 'laag', 'hoog'], ['oren', 'Oren', 'plat', 'uitstaand'], ['voorhoofd', 'Voorhoofd', 'schuin', 'bol'], ['nek', 'Nek', 'smal', 'breed']];
export const GEZ = { m: 16, v: 13 };
export const HAARST = { m: ['', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'h7', 'h8', 'h9', 'h10', 'h11', 'h12', 'h13', 'h14', 'h15', 'h16', 'h17'], v: ['', 'k1', 'k2', 'k3', 'k4', 'k6', 'k7', 'k8', 'k10', 'k11', 'k13', 'k14'] };
export const BAARDEN = ['', 'b1', 'b2', 'b3', 'b4', 'b5', 'b6', 'b7'];
export const KLEREN = { m: ['t8', 't2', 't3', 't4', 't5', 't6', 't1', 't7', 't9', 't10', 't11', 't12', 't16', 't14', 't15'], v: ['d8', 'd1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7', 'd9', 'd10', 'd11'] };
export const BRIL = [['', 'Geen'], ['zon', 'Zonnebril'], ['piloot', 'Pilotenbril'], ['bril', 'Bril']];
const hex = (h, s) => /^#[0-9a-f]{6}$/i.test(h || '') ? h.toLowerCase() : s, uit = (l, v, s) => l.includes(v) ? v : s;
/** standaard chauffeur, ook voor spelen van voor de maker */
export const STAND = { g: 'm', a: 'm1', b: 'm4', k: .25, s: {}, huid: '', oog: '#5d86a8', wd: 1, h: 'h5', hk: '#3b2c21', gr: 0, bd: 'b1', bk: '', bdik: .8, rim: .5, blos: .2, spr: 0, lip: 0, lang: 0, breed: 0, buik: .15, kl: 't8', kb: '', kbr: '', ks: '', nm: 1, bril: '', hs: 0 };
/** maakt van alles wat binnenkomt een geldige chauffeur */
export function schoonMens(p) {
  p = p && typeof p === 'object' ? p : {}; const g = p.g === 'v' ? 'v' : 'm', S = STAND, gz = (v, s) => new RegExp(`^${g}([1-9]|1\\d)$`).test(v || '') && +v.slice(1) <= GEZ[g] ? v : s, s = {}; for (const [k] of SCHUIF) { const w = round(klem(p.s?.[k], -1, 1, 0) * 100) / 100; if (w) s[k] = w; } const r2 = v => round(v * 100) / 100;
  return { g, a: gz(p.a, g + '1'), b: gz(p.b, g + (g === 'm' ? '4' : '2')), k: r2(klem(p.k, 0, 1, S.k)), s, huid: hex(p.huid, ''), oog: hex(p.oog, S.oog), wd: r2(klem(p.wd, 0, 1.4, 1)), wk: hex(p.wk, ''), h: uit(HAARST[g], p.h, g === 'm' ? S.h : 'k1'), hk: hex(p.hk, S.hk), gr: r2(klem(p.gr, 0, 1, 0)), bd: g === 'm' ? uit(BAARDEN, p.bd, '') : '', bk: hex(p.bk, ''), bdik: r2(klem(p.bdik, .2, 1, .8)), rim: r2(klem(p.rim, 0, 1, .5)), blos: r2(klem(p.blos, 0, 1, .2)), spr: r2(klem(p.spr, 0, 1, 0)), lip: r2(klem(p.lip, 0, 1, 0)), lang: r2(klem(p.lang, -1, 1, 0)), breed: r2(klem(p.breed, -1, 1, 0)), buik: r2(klem(p.buik, 0, 1, .1)), kl: uit(KLEREN[g], p.kl, KLEREN[g][0]), kb: hex(p.kb, ''), kbr: hex(p.kbr, ''), ks: hex(p.ks, ''), nm: floor(klem(p.nm, 0, 2, 1)), bril: BRIL.some(q => q[0] === p.bril) ? p.bril : '' };
}
/** zoals persoon.js hem nodig heeft: kleuren in lineair licht en losse groepen */
export function vorm(p, naam = '') { const L = h => h ? lin(h) : null; return { g: p.g, a: p.a, b: p.b, k: p.k, s: p.s, toon: L(p.huid), oog: L(p.oog), wd: p.wd, wk: L(p.wk), h: p.h, hk: L(p.hk), gr: p.gr, bd: p.bd, bk: L(p.bk), bdik: p.bdik, rim: p.rim, blos: p.blos, spr: p.spr, lip: p.lip, l: { lang: p.lang, breed: p.breed, buik: p.buik }, kl: p.kl, kb: L(p.kb), kbr: L(p.kbr), ks: L(p.ks), nm: p.nm, naam, bril: p.bril }; }
/** willekeurige chauffeur */
export function verras(r = Math.random) {
  const kies = l => l[floor(r() * l.length)], g = r() < .62 ? 'm' : 'v', f = () => g + (1 + floor(r() * GEZ[g])), s = {}; for (const [k] of SCHUIF) if (r() < .7) s[k] = (r() + r() - 1) * .75; const nat = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10], hk = HAARKL[kies(nat)], oud = r() < .25;
  return schoonMens({ g, a: f(), b: f(), k: r(), s, huid: '', oog: kies(OOGKL), h: kies(HAARST[g].slice(g === 'm' && r() < .1 ? 0 : 1)), hk, gr: oud ? .3 + r() * .7 : 0, bd: g === 'm' && r() < .6 ? kies(BAARDEN.slice(1)) : '', bdik: .5 + r() * .5, rim: oud ? .9 : .2 + r() * .5, blos: r() * .5, spr: r() < .2 ? r() : 0, lip: g === 'v' && r() < .4 ? r() * .7 : 0, lang: r() * 1.4 - .7, breed: r() * 1.4 - .6, buik: r() ** 2, kl: kies(KLEREN[g]), kb: r() < .5 ? kies(STOFKL) : '', nm: 1 });
}

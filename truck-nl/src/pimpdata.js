// Alles wat je aan je eigen truck kunt veranderen, met spelprijzen. Alleen gegevens en rekenwerk:
// het tekenen van striping, teksten en airbrush staat in stickers.js, de onderdelen op het model in pimp.js.
import { lin } from './econ.js';

/** kleurvakken op het model, gelijk aan VAK in tools/blender/lib.py */
export const VAK = { spat: 1, velg: 2, naaf: 3, moer: 4, lat: 5, chassis: 6, tank: 7, arm: 8, schort: 9, klep: 10, bumper: 11, beugel: 12, bak: 13, dek: 14, hoorn: 18, rand: 19, kader: 21, koord: 22, vaan: 23 };
export const GOUD = '#c8a04b', ZILVER = '#b9bdc1';
/** kleuren die vaak op trucks zitten */
export const PALET = [['Wit', '#f2f2ee'], ['Zwart', '#0c0d0f'], ['Goud', GOUD], ['Zilver', ZILVER], ['Rood', '#c01019'], ['Donkerrood', '#6b0f1a'], ['Oranje', '#e8650d'], ['Geel', '#f0b90a'], ['Groen', '#157a3f'], ['Donkergroen', '#0c3b2a'], ['Lichtblauw', '#4da3d9'], ['Blauw', '#1450a0'], ['Donkerblauw', '#0d1f45'], ['Paars', '#5a2d91'], ['Roze', '#d9468f'], ['Grijs', '#7c8287']];
export const LAK = [['', 'Fabriekslak'], ['effen', 'Effen hoogglans'], ['metallic', 'Metallic'], ['parel', 'Parelmoer'], ['mat', 'Zijdemat']];
const AF = { '': 0, effen: 1, metallic: 2, parel: 3, mat: 4 };

/** losse delen die een eigen afwerking kunnen krijgen: naam, prijs, waar te vinden, alleen met dit accessoire */
export const DEEL = {
  bumper: ['Bumper', 640, 'lak'], schort: ['Zijschermen', 590, 'lak'], spat: ['Spatborden achter', 310, 'lak'], lat: ['Strips in de grille', 240, 'lak'], arm: ['Armen van de camera’s', 160, 'lak'], chassis: ['Chassis', 890, 'lak'], tank: ['Brandstoftanks', 450, 'lak'],
  velg: ['Velgen', 980, 'velg'], naaf: ['Naven', 190, 'velg'], moer: ['Wielmoeren', 85, 'velg'],
  klep: ['Zonneklep', 210, 'bouw', 'klep'], beugel: ['Buizen en beugels', 330, 'bouw', 'dak grille onder:buis zij ladder rek watertank torpedo klepbord'], hoorn: ['Luchthoorns', 60, 'bouw', 'toeters'], bak: ['Achterbumper en balken', 380, 'bouw', 'achterbumper dakbalk rek'],
};
/** afwerkingen: naam en [kleur, soort] voor het materiaal: 1 lak, 2 gepolijst, 3 mat, 4 geborsteld */
export const AFW = { cab: ['Kleur van de cabine'], chroom: ['Chroom', [.80, .81, .83], 2], rvs: ['Geborsteld rvs', [.60, .61, .63], 4], goud: ['Goud', [.72, .47, .17], 2], zwart: ['Matzwart', [.012, .012, .014], 3] };
export const afwerking = (v, kleur) => !v ? [0, 0, 0, 0] : v === 'cab' ? [...kleur, 1] : AFW[v] ? [...AFW[v][1], AFW[v][2]] : [...lin(v), 1];

/** accessoires. g: groep in de werkplaats, d: onderdelen uit het model, l: lampen als [plek, model], tx: heeft een eigen tekst, bij: alleen samen met */
export const ACC = {
  dak: { g: 'licht', n: 'Verstralers op het dak', u: 'Op een rvs beugel. Branden mee met je grootlicht.', d: ['beugel_dak'], k: { '4led': ['4 led', 1190], '6led': ['6 led', 1590], '4rond': ['4 klassiek', 990], '6rond': ['6 klassiek', 1290] } },
  grille: { g: 'licht', n: 'Verstralers in de grille', u: 'Vier lampen voor de grille.', d: ['grillebeugel'], k: { '4vier': ['Rechthoekig', 760], '4led': ['Rond, led', 990], '4rond': ['Klassiek', 820] } },
  naambak: { g: 'licht', n: 'Verlichte naambak', u: 'Tussen de daklampen, met je eigen tekst.', p: 640, d: ['bak_dak'], tx: 'bak' },
  zwaai: { g: 'licht', n: 'Zwaailampen', u: 'Twee stuks op het dak. Alleen voor de sier: je mag ze niet zomaar aanzetten.', p: 260, d: [], l: [['zwaai', 'zwaailamp']] },
  dakbalk: { g: 'licht', n: 'Balk met vijf rode lampen', u: 'Achter, onder de dakspoiler.', p: 540, d: ['dakbalk'] },
  torpedo: { g: 'licht', n: 'Deense lampjes', u: 'Vijf torpedolampjes onder de bumper.', p: 175, d: [], l: [['torpedos', 'torpedo']] },
  breedte: { g: 'licht', n: 'Breedtelampen', u: 'Twee oranje blokken in de bumper.', p: 90, d: [], l: [['markeer', 'markeer']] },
  schortled: { g: 'licht', n: 'Ledlampjes langs de zijkant', u: 'Vijf per kant, onder de zijschermen.', p: 220, d: ['schortled'] },
  klep: { g: 'bouw', n: 'Diepe zonneklep', u: 'Met of zonder ledstreepjes.', d: ['klep'], k: { kaal: ['Zonder led', 780], led: ['Met led', 970] } },
  onder: { g: 'bouw', n: 'Onder de bumper', u: 'Laat de voorkant lager lijken.', d: [], k: { spoiler: ['Bumperspoiler', 1150], buis: ['Rvs buis', 690] } },
  toeters: { g: 'bouw', n: 'Luchthoorns', u: 'Twee lange hoorns op het dak.', p: 340, d: [], l: [['toeters', 'toeter']] },
  wind: { g: 'bouw', n: 'Windschermen bij de deurramen', u: 'Donker getint.', p: 95, d: ['windscherm'] },
  zij: { g: 'bouw', n: 'Rvs sidebars', u: 'Buis onder de zijschermen.', p: 980, d: ['sidebar'] },
  boog: { g: 'bouw', n: 'Sierranden om de wielkasten', u: 'Gepolijst rvs.', p: 260, d: ['spatrand'] },
  ladder: { g: 'bouw', n: 'Ladder op de achterwand', u: 'Aluminium.', p: 320, d: ['ladder'] },
  rek: { g: 'bouw', n: 'Slangenrek met naambord', u: 'Beugel achter de cabine, met je eigen tekst.', p: 760, d: ['slangenrek'], tx: 'rek' },
  traandek: { g: 'bouw', n: 'Dicht dek van tranenplaat', u: 'Rond de koppelschotel.', p: 690, d: ['traandek'] },
  watertank: { g: 'bouw', n: 'Watertank met kraantje', u: 'Staand model van rvs.', p: 540, d: ['watertank'] },
  achterbumper: { g: 'bouw', n: 'Achterbumper op maat', u: 'Acht lampen per kant en een kist met je kentekenplaat.', p: 4200, d: ['achterbumper'] },
  klepbord: { g: 'bouw', n: 'Brede spatlap', u: 'Over de hele breedte, met je eigen tekst.', p: 380, d: ['klepbord'], tx: 'klepbord' },
  franje: { g: 'ruit', n: 'Schulprand met draadjes', u: 'Boven langs de voorruit.', p: 85, d: ['franje'] },
  gordijn: { g: 'ruit', n: 'Pluche gordijnen', u: 'In de hoeken van de voorruit.', p: 140, d: ['gordijn'] },
  dobbel: { g: 'ruit', n: 'Pluche dobbelstenen', u: 'Een klassieker.', p: 15, d: ['dobbel'] },
};
const LAMP = { led: 'spot_led', rond: 'spot_klassiek', vier: 'spot_vier' };
/** welke modellen en lampen horen bij deze accessoires: [[onderdelen], [[plek, lampmodel]]] */
export function onderdelen(p) {
  const D = [], L = []; for (const [k, v] of Object.entries(p?.acc || {})) { const a = ACC[k]; if (!a || !v) continue; D.push(...a.d); L.push(...(a.l || [])); if (k === 'dak' || k === 'grille') L.push([k + v[0], LAMP[v.slice(1)]]); if (k === 'klep' && v === 'led') D.push('klep_led'); if (k === 'onder') D.push(v === 'buis' ? 'lobar' : 'bumperspoiler'); }
  (p?.pl || []).forEach((q, i) => { if (q?.t) D.push('plaat' + (i + 1)); }); (p?.va || []).forEach((q, i) => { if (q) D.push('vaan' + (i + 1)); }); return [D, L];
}

export const ONTWERP = { zwier: ['Zwieren', 1650, 2], banen: ['Klassieke banen', 1150, 2], twee: ['Tweekleurig', 1950, 2], midden: ['Middenbaan', 890, 2], vlam: ['Vlammen', 2250, 2], krul: ['Deense krullen', 2450, 2], blok: ['Schuine blokken', 1250, 2], facet: ['Facetten', 2100, 2], verloop: ['Kleurverloop', 1750, 2], vlag: ['Rood-wit-blauw', 1650, 0] };
export const VLAK = [['l', 'Linkerkant'], ['r', 'Rechterkant'], ['v', 'Voorkant'], ['a', 'Achterwand'], ['d', 'Dak']];
export const PLAATSOORT = { nl: 'Nederland, geel', oud: 'Nederland, donkerblauw', be: 'België', de: 'Duitsland', dk: 'Denemarken' };
export const VAAN = { nl: 'Nederland', fr: 'Fryslân', nb: 'Noord-Brabant', be: 'België', de: 'Duitsland', dk: 'Denemarken', no: 'Noorwegen', se: 'Zweden', pl: 'Polen', rw: 'Rood-wit', gz: 'Geel-zwart', gw: 'Groen-wit', bw: 'Blauw-wit' };
export const STICKER = { vlag_nl: 'Vlag Nederland', vlag_fr: 'Vlag Fryslân', vlag_nb: 'Vlag Noord-Brabant', vlag_be: 'Vlag België', vlag_de: 'Vlag Duitsland', vlag_dk: 'Vlag Denemarken', molen: 'Molen', tulp: 'Tulp', ster: 'Ster', kompas: 'Kompasroos', hart: 'Hart', anker: 'Anker', blokjes: 'Finishvlag', kroon: 'Kroon', bliksem: 'Bliksem', vleugels: 'Vleugels' };
const PST = { tekst: 60, vorm: 45, beeld: 1450 }, SOORT = { tekst: 'Tekst', vorm: 'Sticker', beeld: 'Airbrush' };
export const INT = { leer: ['Leren stoelen in eigen kleur', 2400], dash: ['Dashboard en deuren bekleed', 1850], sfeer: ['Sfeerverlichting', 390] };

/** zit het onderdeel waar deze afwerking bij hoort er wel op? */
export const past = (p, k) => { const n = DEEL[k]?.[3]; return !n || n.split(' ').some(q => { const [a, v] = q.split(':'); return v ? p.acc?.[a] === v : !!p.acc?.[a]; }); };
/** alles wat op de truck zit als lijst met [sleutel, naam, prijs]. Wat je al eens kocht, betaal je niet nog een keer */
export function inventaris(p, kleur) {
  const L = []; if (!p) return kleur ? [['lak:' + kleur + ':', 'Lak', 0]] : L; const zet = (k, n, e) => L.push([k, n, e]); zet(`lak:${kleur}:${p.af || ''}${p.af === 'parel' ? p.k2 || '' : ''}`, 'Nieuwe lak', 1900 + ({ metallic: 350, parel: 1100, mat: 700 }[p.af] || 0));
  for (const [k, v] of Object.entries(p.dl || {})) if (v && DEEL[k] && past(p, k)) zet(`deel:${k}:${v}`, DEEL[k][0], DEEL[k][1]); for (const [k, v] of Object.entries(p.acc || {})) { const a = ACC[k]; if (a && v) zet(`acc:${k}:${a.k ? v : 1}`, a.n + (a.k?.[v] ? `, ${a.k[v][0].toLowerCase()}` : ''), a.k ? a.k[v]?.[1] || 0 : a.p); }
  if (ONTWERP[p.ont?.s]) zet('ont:' + p.ont.s, 'Striping: ' + ONTWERP[p.ont.s][0].toLowerCase(), ONTWERP[p.ont.s][1]); if (p.ont?.raam) zet('raam', 'Lijn om de zijramen', 290);
  const n = {}; for (const q of p.st || []) { const e = PST[q.k]; if (!e || q.k === 'tekst' && !q.t) continue; const m = q.b && 'lr'.includes(q.p) ? 1.6 : 1, i = n[q.k + m] = (n[q.k + m] || 0) + 1; zet(`${q.k}:${m}:${i}`, SOORT[q.k] + (m > 1 ? ', beide kanten' : ''), Math.round(e * m)); }
  (p.pl || []).filter(q => q?.t).forEach((q, i) => zet('plaat:' + i, 'Naamplaat achter de ruit', 18)); (p.va || []).filter(Boolean).forEach((q, i) => zet('vaan:' + i, 'Vaantje', 12)); for (const k in INT) if (p.int?.[k]) zet('int:' + k + (k === 'sfeer' ? '' : ':' + p.int[k]), ...INT[k]); return L;
}
/** wat er bij moet komen: {regels, totaal}. kast: sleutels die al van deze truck zijn */
export function rekening(p, kleur, kast) { const K = new Set(kast), R = inventaris(p, kleur).filter(([k, , e]) => e && !K.has(k)); return { regels: R, totaal: R.reduce((n, r) => n + r[2], 0) }; }

/** wat alles op de truck nieuw heeft gekost, zonder de lak: telt deels mee in de waarde */
export const inbouw = t => t.pimp ? Math.max(0, inventaris(schoon(t.pimp), t.kleur).reduce((n, r) => n + r[2], 0) - 1900) : 0;

const HEX = /^#[0-9a-f]{6}$/i, kort = (v, n) => typeof v === 'string' ? v.slice(0, n) : '', klem = (v, a, b, d) => Number.isFinite(+v) ? Math.min(b, Math.max(a, +v)) : d, kl = v => HEX.test(v) ? v : '';
/** maakt van opgeslagen of zelfbedachte gegevens altijd iets dat het spel aankan */
export function schoon(p) {
  if (!p || typeof p !== 'object') return null; const u = { af: AF[p.af] ? p.af : '', k2: kl(p.k2) || '#5a2d91', dl: {}, acc: {}, ont: { s: ONTWERP[p.ont?.s] ? p.ont.s : '', k: [kl(p.ont?.k?.[0]) || '#f2f2ee', kl(p.ont?.k?.[1]) || GOUD], raam: kl(p.ont?.raam) }, st: [], tx: {}, pl: [], va: [], int: {} };
  for (const k in DEEL) { const v = p.dl?.[k]; if (v && (AFW[v] || kl(v))) u.dl[k] = v; } for (const k in ACC) { const v = p.acc?.[k], a = ACC[k]; if (v && (!a.k || a.k[v])) u.acc[k] = a.k ? v : 1; }
  for (const q of (Array.isArray(p.st) ? p.st : []).slice(0, 24)) { if (!q || !PST[q.k] || !VLAK.some(v => v[0] === q.p)) continue; const s = { k: q.k, p: q.p, x: klem(q.x, -1.3, 5.2, 1), y: klem(q.y, 0, 4, 2), h: klem(q.h, .03, 3, .3), r: klem(q.r, -180, 180, 0), b: q.b ? 1 : 0 }; if (q.k === 'tekst') Object.assign(s, { t: kort(q.t, 40), f: kort(q.f, 12) || 'strak', c: kl(q.c) || '#f2f2ee', o: kl(q.o) }); else if (q.k === 'vorm') { if (!STICKER[q.id]) continue; Object.assign(s, { id: q.id, c: kl(q.c) || '#f2f2ee' }); } else Object.assign(s, { id: kort(q.id, 12), z: q.z === 0 ? 0 : 1, m: q.m ? 1 : 0 }); u.st.push(s); }
  for (const k of ['bak', 'rek', 'klepbord']) { const q = p.tx?.[k] || {}; u.tx[k] = { t: kort(q.t, 40), f: kort(q.f, 12) || (k === 'bak' ? 'blok' : 'penseel'), c: kl(q.c) || (k === 'bak' ? '#c01019' : '#f2f2ee'), a: kl(q.a) || '#fbf3dc' }; }
  for (let i = 0; i < 3; i++) { const q = p.pl?.[i]; u.pl.push(q?.t ? { t: kort(q.t, 14), s: PLAATSOORT[q.s] ? q.s : 'nl' } : null); const v = p.va?.[i]; u.va.push(VAAN[v] ? v : ''); }
  for (const k in INT) if (kl(p.int?.[k])) u.int[k] = p.int[k]; u.int.pluche = kl(p.int?.pluche) || '#8e0f18'; return u;
}
export const leeg = () => schoon({});
/** kleur per vak voor het materiaal, en de afwerking van de lak */
export function kleuren(p, kleur) { const K = Array.from({ length: 24 }, () => [0, 0, 0, 0]); if (!p) return [K, [0, 0, 0, 0]]; for (const k in p.dl) K[VAK[k]] = afwerking(p.dl[k], kleur); const pl = lin(p.int?.pluche || '#8e0f18'); K[VAK.koord] = [...pl, 3]; K[VAK.vaan] = [...pl, 3]; return [K, [...lin(p.k2 || '#5a2d91'), AF[p.af] || 0]]; }

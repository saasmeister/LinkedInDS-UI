import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import { inflateRawSync } from 'node:zlib';
import { schoonMens, vorm, verras, STAND, HAARST, BAARDEN, KLEREN, GEZ, SCHUIF, HUID, HAARKL, OOGKL, STOFKL } from '../src/mensdata.js'; import { Lijf } from '../src/lijf.js'; import { Bewegingen } from '../src/skelet.js'; import { Rijder } from '../src/rijder.js'; import { Staander } from '../src/staan.js'; import { Game } from '../src/game.js'; import { KLEUR } from '../src/econ.js';
const pad = f => new URL('../public/' + f, import.meta.url), lees = f => JSON.parse(fs.readFileSync(pad(f))), pak = f => { const u = inflateRawSync(fs.readFileSync(pad(f))), n = u.readUInt32LE(4); return { kop: JSON.parse(u.subarray(8, 8 + n)), u: new Uint8Array(u.subarray(8 + n)) }; };
const boek = pak('assets/ch/ch.bin').kop, bew = new Bewegingen(pak('assets/mens/loop.bin')), persoon = (g, lang) => ({ L: new Lijf(boek.skelet[g]), p: { g }, schaal: .985 + .075 * lang });
const loting = z => () => (z = (z * 16807) % 2147483647) / 2147483647, heel = L => { for (const l of [L.gp, L.gq]) for (let i = 0; i < l.length; i++) if (!Number.isFinite(l[i])) return false; return true; };
const RUST = { eerst: false, sw: 0, v: 12, gas: .3, rem: 0, latG: 0, acc: 0, ind: 0, klap: 0, kijk: null, praat: 0, dicht: false }, wezen = l => Object.fromEntries(l.map(k => [k, 1]));

test('schoonMens maakt van rommel altijd een geldige chauffeur', () => {
  for (const p of [null, 5, {}, { g: 'x', a: 'v3', b: 'm99', k: 'NaN', s: 7, h: 'k3', hk: 'red', bd: 'b1', kl: 'd4', nm: 9 }, { g: 'v', a: 'm1', b: 'v14', bd: 'b3', h: 'h4', kl: 't8', s: { kin: 1e9, onzin: 1 } }]) {
    const u = schoonMens(p); assert.deepEqual(schoonMens(u), u); assert.ok(HAARST[u.g].includes(u.h)); assert.ok(KLEREN[u.g].includes(u.kl)); assert.ok(+u.a.slice(1) <= GEZ[u.g] && u.a[0] === u.g && u.b[0] === u.g); assert.ok(u.k >= 0 && u.k <= 1); if (u.g === 'v') assert.equal(u.bd, ''); for (const k in u.s) assert.ok(SCHUIF.some(q => q[0] === k) && Math.abs(u.s[k]) <= 1);
    for (const q of Object.values(vorm(u, 'Test')).flat()) assert.ok(typeof q !== 'number' || Number.isFinite(q));
  } assert.deepEqual(schoonMens({ ...STAND }).kl, STAND.kl); for (const l of [HUID, HAARKL, OOGKL, STOFKL]) for (const h of l) assert.match(h, /^#[0-9a-f]{6}$/);
});
test('Verras me geeft steeds een andere, geldige chauffeur', () => { const r = loting(77), S = new Set(); for (let i = 0; i < 300; i++) { const p = verras(r); assert.deepEqual(schoonMens(p), p); S.add(JSON.stringify(p)); } assert.ok(S.size > 295); });
test('van elke keuze bestaan het model, de foto en het plaatje', () => {
  const N = { gezicht: wezen(boek.gezicht.map(q => q.id)), haar: wezen(boek.haar.map(q => q.id)), baard: wezen(boek.baard.map(q => q.id)), kleed: wezen(boek.kleed.map(q => q.id)) }, er = (soort, id, plaat = true) => { assert.ok(N[soort][id], `${soort} ${id} ontbreekt`); for (const f of [`${id}_k`, ...(plaat ? [`kiek/${id}`] : [])]) assert.ok(fs.existsSync(pad(`assets/ch/${f}.webp`)), `${f}.webp ontbreekt`); };
  for (const g of 'mv') { for (let i = 1; i <= GEZ[g]; i++) er('gezicht', g + i); for (const h of HAARST[g]) if (h) er('haar', h); for (const k of KLEREN[g]) er('kleed', k); } for (const b of BAARDEN) if (b) er('baard', b);
});
test('je handen blijven aan het stuur, ook bij overpakken, voor elke lengte en vanuit elke camera', () => {
  for (const [g, lang] of [['m', -1], ['m', 0], ['m', 1], ['v', -1], ['v', 0], ['v', 1]]) for (const eerst of [false, true]) {
    const P = persoon(g, lang), R = new Rijder(P, bew), L = P.L; R.t = 3; R.meet(); const los = z => { const p = [0, 0, 0], a = L.plek(L.B[z + 'Hand']), b = L.plek(L.B[z + 'Finger2']), S = R.S; for (let i = 0; i < 3; i++) p[i] = (a[i] + 2 * b[i]) / 3 - S.C[i]; const s = q => p[0] * q[0] + p[1] * q[1] + p[2] * q[2]; return Math.hypot(Math.hypot(s(S.X), s(S.Y)) - S.R, s(S.N)); };
    let ergst = 0, beide = 0, n = 0; for (let i = 0; i < 1200; i++) { const sw = 6.5 * Math.sin(i / 130); R.stap(1 / 60, { ...RUST, eerst, sw }); assert.ok(heel(L), `${g} ${lang}: ongeldige stand`); if (i < 30) continue; const a = los('L'), b = los('R'); ergst = Math.max(ergst, Math.min(a, b)); beide += a < .065 && b < .065; n++; }
    /* .041 is het midden van een gesloten hand om de rand */ assert.ok(ergst < .085, `${g} ${lang} ${eerst ? 'cabine' : 'buiten'}: geen hand aan het stuur (${ergst.toFixed(3)} m)`); assert.ok(beide / n > .6, `${g} ${lang}: te vaak maar één hand aan het stuur (${(beide / n).toFixed(2)})`);
  }
});
test('elke handeling begint, eindigt vanzelf en daarna zijn beide handen weer terug', () => {
  const P = persoon('m', 0), R = new Rijder(P, bew); R.meet(); for (let i = 0; i < 60; i++) R.stap(1 / 60, RUST); for (const k of ['richting', 'toeter', 'start', 'handrem', 'licht', 'scherm', 'groet', 'zender']) {
    R.doe(k); let weg = 0; for (let i = 0; i < 40; i++) { R.stap(1 / 60, RUST); weg += R.hand.L.st !== 'stuur' || R.hand.R.st !== 'stuur'; } assert.ok(weg > 10, `${k}: er beweegt geen hand`); R.klaar(k); for (let i = 0; i < 240; i++) R.stap(1 / 60, RUST); assert.equal(R.hand.L.st + R.hand.R.st, 'stuurstuur', `${k}: hand komt niet terug`); assert.ok(heel(P.L));
  }
});
test('buiten de truck sta je met je voeten op de grond en kijk je de camera aan', () => {
  for (const g of 'mv') { const P = persoon(g, 0), S = new Staander(P, bew), R = new Rijder(P, bew), L = P.L; R.meet(); R.stap(1 / 60, RUST); const neus = () => { const a = L.plek(L.B.MNose), b = L.plek(L.B.Head); return Math.atan2(a[0] - b[0], -(a[1] - b[1])); }; let laag = 0; for (let i = 0; i < 200; i++) { laag = S.stap(1 / 60, { kijk: [0, 0] }); assert.ok(heel(L)); } const recht = neus(), hoog = L.plek(L.B.Head)[2] - laag; assert.ok(hoog > 1.4 && hoog < 1.75, `${g}: hoofd op ${hoog.toFixed(2)} m`); assert.ok(Math.abs(laag) < .06); for (let i = 0; i < 200; i++) S.stap(1 / 60, { kijk: [.8, 0] }); assert.ok(Math.abs(neus() - recht) > .35, `${g}: het hoofd draait niet mee`);
    /* terug achter het stuur past alles weer */ R.gesl = ''; R.meet(); R.stap(1 / 60, RUST); assert.ok(heel(L)); }
});
test('je chauffeur wordt bewaard, en een ouder spel zonder chauffeur werkt gewoon', () => {
  const m = new Map(), nieuw = () => new Game({ poi: lees('map/poi.json'), partners: lees('partners.json'), store: { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k) } }), g = nieuw(), ik = verras(loting(5)); g.nieuw({ bedrijf: 'Test', truck: 'daf_xf', kleur: KLEUR[0][1], mens: ik }); assert.ok(g.bewaar()); const h = nieuw(); assert.ok(h.laad_()); assert.deepEqual(schoonMens(h.s.mens), ik);
  delete h.s.mens; h.bewaar(); const o = nieuw(); assert.ok(o.laad_()); assert.equal(o.s.mens, undefined); assert.deepEqual(schoonMens(o.s.mens || STAND), schoonMens(STAND));
});

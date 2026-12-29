import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { schoon, leeg, past, rekening, inventaris, inbouw, kleuren, DEEL, ACC, ONTWERP, VAAN, PLAATSOORT, STICKER, VAK } from '../src/pimpdata.js';
import { STIJL, HUISSTIJL } from '../src/stijlen.js'; import { LETTER } from '../src/stickers.js'; import { Game } from '../src/game.js'; import { KLEUR, lin } from '../src/econ.js';
const pad = f => new URL('../public/' + f, import.meta.url), lees = f => JSON.parse(fs.readFileSync(pad(f)));
const maak = () => { const m = new Map(), g = new Game({ poi: lees('map/poi.json'), partners: lees('partners.json'), store: { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k) } }); g.nieuw({ naam: 'Test', bedrijf: 'Testtrans', truck: 'daf_xf', kleur: KLEUR[0][1], vest: 0, mode: 'vlot' }); return g; };

test('schoon maakt van rommel altijd een bruikbaar ontwerp', () => {
  for (const p of [{}, { st: 5, pl: 'x', va: null, int: 3, dl: { velg: 'onzin', bestaatniet: 'goud' }, acc: { dak: 'raar', klep: 'led' } }, { st: Array.from({ length: 60 }, () => ({ k: 'tekst', p: 'l', t: 'a'.repeat(900), x: 'NaN', h: 1e9, c: 'red' })) }]) {
    const u = schoon(p); assert.deepEqual(schoon(u), u); assert.ok(u.st.length <= 24); for (const q of u.st) { assert.ok(q.t.length <= 40); assert.ok(q.h <= 3 && Number.isFinite(q.x)); } assert.equal(u.dl.velg, undefined); assert.equal(u.acc.dak, undefined); } assert.equal(schoon(null), null);
});
test('elke stijl gebruikt alleen dingen die bestaan', () => {
  const foto = lees('assets/kunst/kunst.json'); for (const q of [...STIJL, { n: 'huis', kleur: '#000000', p: () => HUISSTIJL }]) {
    const r = q.p('Van der Berg Transport', 'Sam'), u = schoon(r); assert.match(q.kleur, /^#[0-9a-f]{6}$/); assert.equal(u.st.length, r.st.length, q.n); assert.deepEqual(Object.keys(u.dl).sort(), Object.keys(r.dl).sort(), q.n); assert.deepEqual(Object.keys(u.acc).sort(), Object.keys(r.acc).sort(), q.n); assert.equal(u.ont.s, r.ont?.s || '');
    for (const s of u.st) { if (s.k === 'tekst') assert.ok(LETTER[s.f], s.f); if (s.k === 'beeld') { assert.ok(foto[s.id], s.id); assert.ok(fs.existsSync(pad(`assets/kunst/${s.id}.webp`))); } } for (const k in u.tx) assert.ok(LETTER[u.tx[k].f]); for (const v of r.va || []) assert.ok(!v || VAAN[v], v); for (const p of r.pl || []) assert.ok(!p || PLAATSOORT[p.s]);
    for (const k in r.dl) assert.ok(past(u, k), `${q.n}: ${k} heeft ${DEEL[k][3]} nodig`); assert.ok(rekening(u, q.kleur, []).totaal > 1500);
  }
});
test('je betaalt alles maar één keer en weghalen kost niets', () => {
  const p = schoon(STIJL[2].p('Test', 'Sam')), kl = STIJL[2].kleur, nu = inventaris(leeg(), KLEUR[0][1]).map(q => q[0]), a = rekening(p, kl, nu); assert.ok(a.totaal > 10000); const kast = new Set([...nu, ...inventaris(p, kl).map(q => q[0])]); assert.equal(rekening(p, kl, kast).totaal, 0); assert.equal(rekening(leeg(), KLEUR[0][1], kast).totaal, 0);
  const m = structuredClone(p); m.pl[1] = { t: 'RIA', s: 'nl' }; m.pl[2] = { t: 'PIM', s: 'nl' }; assert.equal(rekening(m, kl, kast).totaal, 36); assert.equal(rekening(leeg(), KLEUR[0][1], nu).totaal, 0); assert.ok(rekening(leeg(), KLEUR[1][1], nu).totaal >= 1900);
});
test('wat je erop zet telt voor een deel mee in de waarde van de truck', () => { const g = maak(), t = g.truck, v = g.waarde(t); t.pimp = schoon(STIJL[1].p('Test', 'Sam')); t.kleur = STIJL[1].kleur; assert.ok(inbouw(t) > 5000); const w = g.waarde(t); assert.ok(w > v + 1500 && w < v + inbouw(t), `${v} -> ${w}`); });
test('elk kleurvak past in het materiaal en elk onderdeel heeft een naam en prijs', () => { for (const k in VAK) assert.ok(VAK[k] < 24); const [K, af] = kleuren(schoon(STIJL[1].p('a', 'b')), lin('#0c3b2a')); assert.equal(K.length, 24); assert.ok([...K.flat(), ...af].every(Number.isFinite)); for (const k in ACC) { const a = ACC[k]; assert.ok(a.n && a.u && (a.p > 0 || Object.values(a.k).every(q => q[1] > 0)), k); } for (const k in ONTWERP) assert.ok(ONTWERP[k][1] > 0); assert.ok(Object.keys(STICKER).length >= 16); });

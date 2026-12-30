// Vaste gegevens van het spel: ladingen, niveaus, boetes, kosten. Alle bedragen zijn spelbedragen, geen offertes.
const { floor, round, min, max, abs } = Math;
/** t = uren sinds 1 januari 2027, 0:00 */
export const dagVan = t => floor(t / 24) + 1, uurVan = t => ((t % 24) + 24) % 24, weekdag = t => (4 + dagVan(t)) % 7;
const DN = ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag'], MN = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];
export const datum = (t, kort) => { const d = new Date(Date.UTC(2027, 0, dagVan(t))), n = DN[d.getUTCDay()], m = MN[d.getUTCMonth()]; return kort ? `${n.slice(0, 2)} ${d.getUTCDate()} ${m.slice(0, 3)}` : `${n} ${d.getUTCDate()} ${m}`; };
export const eur = (n, c = 0) => (n < 0 ? '−' : '') + '€ ' + abs(c ? n : round(n)).toLocaleString('nl-NL', { minimumFractionDigits: c, maximumFractionDigits: c });
export const kma = n => round(n).toLocaleString('nl-NL');
/** vaste 'toevalsgetallen': zelfde dag, zelfde aanbod */
export const h01 = (a, b = 0, c = 0) => { let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x7f4a7c15, 0xc2b2ae35) ^ Math.imul(c + 0x165667b1, 0x27d4eb2f); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); return ((h ^ h >>> 15) >>> 0) / 4294967296; };

// tr = soort oplegger, kg = ton van-tot, f = tarief, lv = niveau, w = waarde per kg, breek = hoe snel lading stuk gaat
export const CARGO = {
  pallets: { n: 'Pallets', tr: 'curtain', kg: [8, 22], f: 1, lv: 1, w: 1.5, breek: .8 }, supermarkt: { n: 'Supermarktlading', tr: 'reefer', kg: [9, 19], f: 1.04, lv: 1, w: 2.2, breek: 1, koel: 1 }, pakketten: { n: 'Pakketten', tr: 'curtain', kg: [5, 12], f: 1.05, lv: 1, w: 9, breek: 1 }, meubels: { n: 'Meubels', tr: 'curtain', kg: [6, 14], f: 1.02, lv: 1, w: 5, breek: 1 }, papier: { n: 'Papierrollen', tr: 'curtain', kg: [18, 24], f: 1.03, lv: 1, w: .8, breek: .6 }, bouw: { n: 'Stenen en bouwmateriaal', tr: 'bricks', kg: [18, 26], f: 1.06, lv: 1, w: .4, breek: .9 }, aardappelen: { n: 'Aardappelen', tr: 'tipper', kg: [20, 27], f: 1.02, lv: 1, w: .3, breek: .4 }, bieten: { n: 'Suikerbieten', tr: 'tipper', kg: [22, 27], f: 1.02, lv: 1, w: .1, breek: .2 },
  bier: { n: 'Bier', tr: 'curtain', kg: [18, 25], f: 1.08, lv: 2, w: 1.2, breek: 1.5 }, groente: { n: 'Groente en fruit', tr: 'reefer', kg: [10, 21], f: 1.10, lv: 2, w: 1.7, breek: 1.1, koel: 1 }, graan: { n: 'Graan', tr: 'tipper', kg: [22, 27], f: 1.07, lv: 2, w: .3, breek: .2 }, veevoer: { n: 'Veevoer', tr: 'tipper', kg: [22, 27], f: 1.07, lv: 2, w: .4, breek: .2 }, zand: { n: 'Zand en grind', tr: 'tipper', kg: [24, 28], f: 1.06, lv: 2, w: .03, breek: .1 }, zuivel: { n: 'Zuivel', tr: 'reefer', kg: [12, 22], f: 1.10, lv: 2, w: 2, breek: 1.1, koel: 1 },
  bloemen: { n: 'Bloemen en planten', tr: 'reefer', kg: [4, 10], f: 1.2, lv: 3, w: 7, breek: 1.4, koel: 1, haast: .4 }, container: { n: 'Zeecontainer', tr: 'container', kg: [10, 26], f: 1.14, lv: 3, w: 3, breek: .6 }, diepvries: { n: 'Diepvries', tr: 'reefer', kg: [14, 22], f: 1.14, lv: 3, w: 2.6, breek: .8, koel: 1 }, vlees: { n: 'Vlees', tr: 'reefer', kg: [12, 20], f: 1.16, lv: 3, w: 6, breek: .9, koel: 1 }, vis: { n: 'Verse vis', tr: 'reefer', kg: [6, 15], f: 1.2, lv: 3, w: 8, breek: .9, koel: 1, haast: .4 }, onderdelen: { n: 'Auto-onderdelen', tr: 'curtain', kg: [8, 18], f: 1.12, lv: 3, w: 8, breek: 1 }, beton: { n: 'Betonelementen', tr: 'bricks', kg: [22, 27], f: 1.13, lv: 3, w: .2, breek: .8 },
  bulk: { n: 'Bulkgoed', tr: 'tipper', kg: [22, 27], f: 1.16, lv: 4, w: .5, breek: .2 }, kunstmest: { n: 'Kunstmest', tr: 'tipper', kg: [22, 27], f: 1.18, lv: 4, w: .5, breek: .2 }, staal: { n: 'Staalrollen', tr: 'steel', kg: [22, 27], f: 1.22, lv: 4, w: .9, breek: .3 }, elektronica: { n: 'Elektronica', tr: 'curtain', kg: [4, 11], f: 1.26, lv: 4, w: 38, breek: 1.6 }, evenement: { n: 'Podium en techniek', tr: 'curtain', kg: [8, 16], f: 1.25, lv: 4, w: 24, breek: 1.3, haast: .3 },
  melk: { n: 'Melk', tr: 'tanker', kg: [20, 26], f: 1.22, lv: 5, w: .5, breek: .2, koel: 1 }, machines: { n: 'Machines', tr: 'low', kg: [12, 26], f: 1.36, lv: 5, w: 9, breek: 1 }, hightech: { n: 'Hightech-machine', tr: 'curtain', kg: [6, 14], f: 1.5, lv: 6, w: 140, breek: 2.2 }, brandstof: { n: 'Brandstof', tr: 'tanker', kg: [22, 27], f: 1.5, lv: 6, w: 1.4, breek: .3, adr: 1 }, chemie: { n: 'Chemicaliën', tr: 'tanker', kg: [20, 26], f: 1.55, lv: 6, w: 2, breek: .3, adr: 1 }, windmolen: { n: 'Windmolendeel', tr: 'low', kg: [22, 34], f: 2.1, lv: 8, w: 12, breek: 1 },
};
export const NIVEAU = [0, 0, 420, 1100, 2100, 3500, 5400, 7900, 11200, 15500, 21000];
export const niveau = xp => { let n = 1; while (n < 10 && xp >= NIVEAU[n + 1]) n++; return n; };
export const PLAATS = { huur: 3, koop: 6 };   // trucks per standplaats
export const LEEN = n => 40000 + 45000 * (n - 1); // wat de bank uitleent per niveau

// ---------- boetes: richtbedragen 2026, administratiekosten komen er nog bij ----------
const SNEL = { snelweg: [[3, 24], [4, 28], [8, 56], [10, 84], [20, 229], [30, 369], [40, 540], [60, 900]], buiten: [[3, 28], [4, 33], [8, 68], [10, 89], [20, 243], [30, 424], [40, 610], [60, 1000]], binnen: [[3, 31], [4, 37], [8, 73], [10, 95], [20, 255], [30, 446], [40, 650], [60, 1100]] };
export const snelBoete = (over, soort, werk) => { const L = SNEL[soort] || SNEL.buiten; let i = 0; while (i < L.length - 2 && over > L[i + 1][0]) i++; const [a, x] = L[i], [b, y] = L[i + 1]; return round((x + (y - x) * min(1, max(0, (over - a) / (b - a)))) * (werk ? 1.35 : 1)); };
export const ADMIN = 9;
export const BOETE = {
  rood: ['Door rood gereden', 320], kruis: ['Rood kruis genegeerd', 320], voorrang: ['Voorrangsvoertuig gehinderd', 320], doorrijden: ['Doorgereden na een aanrijding', 650], spook: ['Tegen het verkeer in gereden', 450], strook: ['Over de vluchtstrook gereden', 320], stop: ['Stopteken van de politie genegeerd', 550], stil: ['Gevaarlijk stilgestaan', 190], verz: ['Rijden zonder verzekering', 650], rijtijd: ['Rijtijd overschreden', 250], apk: ['Geen geldige APK', 190], licht: ['Zonder verlichting gereden', 180], technisch: ['Truck technisch niet in orde', 280],
};
// ---------- huismerk: werkt altijd, ook zonder partners ----------
export const NEUTRAAL = {
  wa: { id: 'basis-wa', naam: 'Basisverzekering WA', voor: 'truck', werking: 'wa', premie: 118, eigenrisico: 0, dekt: ['Schade aan anderen'], uitleg: 'Verplicht als je de weg op gaat. Schade aan je eigen truck betaal je zelf.' },
  band: { id: 'basis-band', naam: 'Universele band', werking: 'band', prijs: 2300, grip: 1, nat: 1, rol: 1, km: 3200, uitleg: 'Gewone set zonder bijzonderheden.' },
  was: { id: 'basis-was', naam: 'Alleen spoelen', werking: 'was', prijs: 38, vuil: .6, laag: 0, min: 12, zonder: true, uitleg: 'Water onder hoge druk, zonder borstels.' },
};
/** wat een kapotte truck kost, als deel van de nieuwprijs */
export const HERSTEL = { cabine: .20, chassis: .17, motor: .28 };
export const SLIJT = { motor: .10, rem: .035, chassis: .05 };
export const NAMEN = ['Sam de Vries', 'Robin Jansen', 'Noor Bakker', 'Daan Visser', 'Fatima El Amrani', 'Jesse Smit', 'Lotte Meijer', 'Mehmet Yildiz', 'Kim de Boer', 'Bram Mulder', 'Sanne Peters', 'Tomasz Kowalski', 'Iris van Dijk', 'Youssef Bouali', 'Anouk Hendriks', 'Stijn Dekker', 'Eva Willems', 'Rik Hoekstra', 'Naomi Koster', 'Milan Prins', 'Femke Postma', 'Ayoub Haddad', 'Lisa Veenstra', 'Teun Kuipers', 'Marit Schouten', 'Andrei Popescu', 'Jill Verbeek', 'Koen Hofman', 'Yara Pinas', 'Wout van Leeuwen', 'Sofie Timmer', 'Ruben Maas', 'Elif Demir', 'Gijs Brouwer', 'Roos Kramer', 'Luuk Bosma', 'Dewi Tan', 'Hidde Zijlstra', 'Maud Evers', 'Sjors Janssen'];
/** kleuren om uit te kiezen */
export const KLEUR = [['Jeansblauw', '#1f4e86'], ['Signaalrood', '#b3151b'], ['Wit', '#e9ebea'], ['Antraciet', '#33383d'], ['Diepgroen', '#0f5a3c'], ['Oranje', '#e2620c'], ['Geel', '#e9b200'], ['Zwart', '#101214'], ['Zilver', '#a7adb2'], ['Bordeaux', '#5c1020'], ['Petrol', '#0e6473'], ['Paars', '#4c2a78']];
export const lin = h => { const n = parseInt(h.slice(1), 16), f = v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; return [f(n >> 16), f(n >> 8 & 255), f(n & 255)]; };

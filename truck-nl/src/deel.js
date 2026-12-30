// Bouwstenen die op meer schermen terugkomen: balkjes, partnerkaarten, producten, dialogen.
import { h, zet, ikoon, knop, getal } from './dom.js';
import { SPEC } from './drive.js';
import { eur, kma, CARGO } from './econ.js';
import { BEURTUUR, BANDUUR } from './game.js';
import { klok } from './mapview.js';
import { duurTekst } from './klusbord.js';
const { min, max, round } = Math;
export const pct = v => round(v * 100) + '%';
/** staafje 0-1; o.om: hoog is slecht */
export const balk = (v, o = {}) => { v = min(1, max(0, v)); const s = o.om ? 1 - v : v, k = o.k || (s < .2 ? 'op' : s < .45 ? 'krap' : ''); return h('span.balk', { class: k, role: 'img', 'aria-label': (o.label || '') + ' ' + pct(v) }, h('i', { style: { transform: `scaleX(${v.toFixed(3)})` } })); };
export const rij = (a, b, k = '') => h('div.regel', { class: k }, h('span', a), h('b', b));
export const foto = (app, k, klas = '') => h('img.truckfoto', { class: klas, src: `${app.base}assets/foto/${k}.webp`, alt: SPEC[k].naam, width: 640, height: 440, loading: 'lazy', decoding: 'async' });
/** zichtbaar label zolang er nog geen afspraak met een partner is */
export const concept = app => h('span.concept', { title: app.partners.tekst_demo }, app.partners.label_demo);
export const partnerKop = (app, p, o = {}) => h('header.pk', { style: { '--pb': p.kleur[0], '--pf': p.kleur[1] } }, h('div', h('b', p.naam), h('span', o.sub || p.kop)), p.status === 'demo' ? concept(app) : null);
const SOORT = { wa: 'WA', beperkt: 'Beperkt casco', casco: 'Volledig casco', rechtsbijstand: 'Rechtsbijstand', inzittenden: 'Inzittenden', sos: 'Pechhulp', ondernemer: 'Bedrijf', lading: 'Lading', rechtsbijstand_bedrijf: 'Rechtsbijstand', onderhoud: 'Onderhoud' };
export const soort = p => SOORT[p.werking] || p.naam;
export const perWeek = n => `${eur(n)} per week`;
/** wat deze polis voor deze truck of het bedrijf per week kost */
export function premieVan(app, p, t) { const g = app.game, s = g.s, basis = ['wa', 'beperkt', 'casco'].includes(p.werking); return p.premie * (basis ? s.malus : 1) * (p.partner && s.korting[p.partner] ? .9 : 1) * (p.werking === 'casco' && t ? .55 + SPEC[t.k].prijs / 130000 * .6 : 1) * (p.voor === 'bedrijf' ? 1 + .3 * (s.trucks.length - 1) : 1); }
export const heeftPolis = (app, p, t) => p.voor === 'bedrijf' ? app.game.s.polis.includes(p.id) : !!t?.polis.includes(p.id);

/** verzekeringen en contracten van een partner. t = truck waarvoor je kiest */
export function polissen(app, p, t, klaar) {
  const g = app.game, L = p.producten.map(q => g.prod.get(q.id)).filter(q => q && q.premie !== undefined), groep = (titel, M, sub) => M.length ? h('section.pg', h('h3', titel), sub ? h('p.dof', sub) : null, h('div.producten', M.map(q => { const aan = heeftPolis(app, q, t); return h('article.product', { class: aan ? 'aan' : '' }, h('div.product-k', h('h4', q.naam.replace(/^Vrachtwagenverzekering: /, '')), h('b', perWeek(premieVan(app, q, t)))), h('p', q.uitleg), q.dekt ? h('ul.dekt', q.dekt.map(d => h('li', d))) : null, q.eigenrisico ? h('p.dof', `Eigen risico ${eur(q.eigenrisico)}`) : null, aan ? h('div.rijtje', h('span.actief', ikoon('polis'), 'Actief'), q.werking === 'wa' ? null : knop('Opzeggen', () => { g.zegop(t, q.id); app.bewaar(); klaar?.(); }, { k: 'stil' })) : knop('Kies deze', () => { const r = g.verzeker(t, q.id); if (typeof r === 'string') app.fout(r); else { app.geluid.speel('papier'); app.hud.meld('goed', `${q.naam} loopt vanaf nu`); app.bewaar(); klaar?.(); } }, { k: 'blauw' })); }))) : null;
  return [groep(t ? `Voor je ${SPEC[t.k].naam}` : 'Voor je truck', L.filter(q => q.voor === 'truck'), 'De premie hangt af van de waarde van je truck en je schadeverleden.'), groep('Voor je bedrijf', L.filter(q => q.voor === 'bedrijf'), 'Geldt voor al je trucks en chauffeurs samen.')];
}
/** banden vergelijken en laten monteren. plek: {band: true} bij de bandenpartner */
export function banden(app, plek, klaar) {
  const g = app.game, t = g.truck, L = [...g.prod.values()].filter(q => q.werking === 'band'), kan = plek?.band || plek?.depot, f = g.fak ** .3 * (plek?.band ? .88 : 1), m = max(...L.map(q => q.km));
  return h('div.producten', L.map(q => { const aan = t.band.id === q.id; return h('article.product', { class: aan ? 'aan' : '' }, h('div.product-k', h('h4', q.naam), h('b', eur(q.prijs * f))), h('p', q.uitleg), h('dl.maten', h('dt', 'Grip'), h('dd', balk((q.grip - .85) / .3, { k: 'n', label: 'Grip' })), h('dt', 'Grip in regen'), h('dd', balk((q.nat - .8) / .4, { k: 'n', label: 'Grip in regen' })), h('dt', 'Zuinig'), h('dd', balk((1.12 - q.rol) / .32, { k: 'n', label: 'Zuinig' })), h('dt', 'Gaat mee'), h('dd', balk(q.km / m, { k: 'n', label: 'Levensduur' }), h('small', `${kma(q.km)} km`))), aan ? h('span.actief', ikoon('band'), `Ligt eronder, ${pct(1 - t.band.sl)} over`) : null, kan ? knop(aan ? 'Nieuwe set' : 'Monteren', () => { if (plek.q) { app.klus({ soort: 'band', titel: 'Banden wisselen', plek: plek.q.n, werk: [{ id: 'band', naam: q.naam, uren: BANDUUR, prijs: round(q.prijs * f), doe: () => g.banden(q.id, plek) }] }); return; } const r = g.banden(q.id, plek); if (typeof r === 'string') app.fout(r); else { app.geluid.speel('munt'); app.hud.meld('geld', `${q.naam} gemonteerd`); app.naTijd(); klaar?.(); } }, { k: 'blauw', uit: plek.q && !app.sim.hal.goed }) : null); }));
}
export function wassen(app, q0, binnen) {
  const g = app.game, L = [...g.prod.values()].filter(q => q.werking === 'was'); return h('div.producten', L.map(q => h('article.product', h('div.product-k', h('h4', q.naam), h('b', eur(q.prijs * g.fak ** .3))), h('p', q.uitleg), h('ul.dekt', h('li', `${pct(q.vuil)} van het vuil eraf`), h('li', `Duurt ${q.min} minuten`), q.laag ? h('li', `Waslaag voor ${kma(q.laag)} km`) : null), knop('Wassen', () => app.klus({ soort: 'was', titel: 'Truckwash', plek: q0.n, werk: [{ id: 'was', naam: q.naam, uren: q.min / 60, prijs: round(q.prijs * g.fak ** .3), schoon: q.vuil, zonder: q.zonder, doe: () => g.was(q.id) }] }), { k: 'blauw', uit: !binnen }))));
}
/** onderhoud en schadeherstel. plek: {merk} bij een dealer of {depot} op je vestiging */
export function onderhoud(app, plek, klaar) {
  const g = app.game, t = g.truck, d = g.herstel(t, plek), nu = g.s.t / 24 + 1, doe = f => { const r = f(); if (typeof r === 'string') { app.fout(r); return; } app.geluid.speel('munt'); app.naTijd(); klaar?.(); }, R = (n, ico, b, uitleg, k, prijs) => h('div.werk', ikoon(ico), h('div', h('b', n), h('span', uitleg)), b, h('span.prijs', prijs ? eur(prijs) : 'In je contract'), knop('Doen', () => doe(() => g.beurt(k, plek)), { k: 'blauw', label: n + ' laten doen' }));
  return h('div.werken', d.totaal ? h('div.werk.schade', ikoon('moer'), h('div', h('b', 'Schade herstellen'), h('span', d.zelf < d.totaal ? `Kost ${eur(d.totaal)}. ${d.polis ? d.polis.naam : 'Je verzekering'} betaalt ${eur(d.totaal - d.zelf)}` : `Duurt ${getal(d.uren, 1)} uur`)), balk(max(t.schade.cabine + t.schade.dcabine, t.schade.chassis + t.schade.dchassis, t.schade.motor), { om: 1, label: 'Schade' }), h('span.prijs', eur(d.zelf)), knop('Herstellen', () => doe(() => g.repareer(plek)), { k: 'blauw' })) : null,
    R('Grote beurt', 'moer', balk(1 - t.sl.motor, { label: 'Motor' }), `Motor ${pct(1 - t.sl.motor)}, ${kma(t.beurt)} km sinds de vorige beurt`, 'beurt', g.beurtPrijs('beurt', t, plek)), R('Remmen', 'min', balk(1 - t.sl.rem, { label: 'Remmen' }), `Nog ${pct(1 - t.sl.rem)} over`, 'rem', g.beurtPrijs('rem', t, plek)), R('Vering en ophanging', 'truck', balk(1 - t.sl.chassis, { label: 'Vering' }), `Nog ${pct(1 - t.sl.chassis)} over`, 'chassis', g.beurtPrijs('chassis', t, plek)), R('APK-keuring', 'doc', balk((t.apk - nu) / 365, { label: 'APK' }), t.apk > nu ? `Geldig, nog ${round(t.apk - nu)} dagen` : 'Verlopen: kans op een boete', 'apk', g.beurtPrijs('apk', t, plek)));
}
/** een truck in de verkoop */
export function koopTruck(app, k, klaar) {
  const p = SPEC[k], g = app.game, d = g.dealer(p.merk), tekort = p.prijs - g.s.geld; return h('article.tk', foto(app, k), h('div.tk-t', h('h4', p.naam), h('span.dof', p.occ ? `Tweedehands uit ${p.occ[0]}, ${kma(p.occ[1])} km` : 'Nieuw'), h('p', p.info), h('dl.spec', h('dt', 'Vermogen'), h('dd', `${p.pk} pk`), h('dt', 'Koppel'), h('dd', `${kma(p.nm)} Nm`), h('dt', 'Tank'), h('dd', `${p.tank} liter`), h('dt', 'Verbruik'), h('dd', `± ${getal(21.5 + p.pk * .0085, 1)} l per 100 km`)), h('div.rijtje', h('b.prijs', eur(p.prijs)), knop(tekort > 0 ? `${eur(tekort)} tekort` : 'Kopen', () => app.koopDialoog(k, klaar), { k: 'blauw', uit: tekort > 0 }), d?.status === 'demo' ? concept(app) : null)));
}
export const ladingZin = r => `${CARGO[r.c].n}, ${getal(r.kg / 1000, 1)} ton`;
export { h, zet, ikoon, knop, getal, eur, kma, CARGO, SPEC };

/** je staat nog niet op de streep: rijd zelf naar binnen, of laat het doen */
export function buiten(app, q, zin) { const H = app.sim.hal; if (H.q === q && H.goed) return null; return h('div.buiten', ikoon('pijl'), h('div', h('b', 'Rijd eerst naar binnen'), h('span', zin)), knop('Laat hem binnenzetten', () => app.binnen(q), { k: 'stil' })); }
/** werkbon van de garage: kies wat er moet gebeuren en zie vooraf wat het kost en hoe lang het duurt */
export function werkbon(app, q) {
  const g = app.game, t = g.truck, plek = { merk: q.p.b }, d = g.herstel(t, plek), nu = g.s.t / 24 + 1, H = app.sim.hal, L = [], bij = (id, naam, uren, prijs, uitleg, b, kies, doe) => L.push({ id, naam, uren, prijs, uitleg, b, kies, doe }), R = (id, naam, uitleg, b, kies) => bij(id, naam, BEURTUUR[id], round(g.beurtPrijs(id, t, plek)), uitleg, b, kies, () => g.beurt(id, plek));
  if (d.totaal) bij('schade', 'Schade herstellen', d.uren, d.zelf, d.zelf < d.totaal ? `Kost ${eur(d.totaal)}. ${d.polis ? d.polis.naam : 'Je verzekering'} betaalt ${eur(d.totaal - d.zelf)}` : 'Plaatwerk, lak en techniek', balk(max(t.schade.cabine + t.schade.dcabine, t.schade.chassis + t.schade.dchassis, t.schade.motor), { om: 1, label: 'Schade' }), true, () => g.repareer(plek));
  R('beurt', 'Grote beurt', `Motor ${pct(1 - t.sl.motor)}, ${kma(t.beurt)} km sinds de vorige beurt`, balk(1 - t.sl.motor, { label: 'Motor' }), t.sl.motor > .4); R('rem', 'Remmen', `Nog ${pct(1 - t.sl.rem)} over`, balk(1 - t.sl.rem, { label: 'Remmen' }), t.sl.rem > .5); R('chassis', 'Vering en ophanging', `Nog ${pct(1 - t.sl.chassis)} over`, balk(1 - t.sl.chassis, { label: 'Vering' }), t.sl.chassis > .5); R('apk', 'APK-keuring', t.apk > nu ? `Geldig, nog ${round(t.apk - nu)} dagen` : 'Verlopen: kans op een boete', balk((t.apk - nu) / 365, { label: 'APK' }), t.apk - nu < 30);
  const som = h('b'), tijd = h('span'), start = knop('Laat de monteur beginnen', () => app.klus({ soort: 'garage', titel: 'Werkplaats', plek: q.n, werk: L.filter(w => w.kies) }), { k: 'groen', ik: 'moer', focus: true }), zie = () => { const M = L.filter(w => w.kies), p = M.reduce((a, w) => a + w.prijs, 0), u = M.reduce((a, w) => a + w.uren, 0), arm = !g.kan(p); som.textContent = eur(p); tijd.textContent = !M.length ? 'Kies wat er moet gebeuren' : arm ? `Je komt ${eur(p - g.s.geld)} tekort` : `Klaar om ${klok(g.s.t + u)}, het duurt ${duurTekst(u)}`; start.disabled = !M.length || arm || !(H.q === q && H.goed); };
  zie(); return h('div.werkbon', h('ul', L.map(w => h('li', h('label', h('input', { type: 'checkbox', checked: w.kies, onchange: e => { w.kies = e.target.checked; zie(); } }), h('div', h('b', w.naam), h('span', w.uitleg)), w.b, h('span.uur', duurTekst(w.uren)), h('span.prijs', w.prijs ? eur(w.prijs) : 'In je contract'))))), h('footer', h('div', { 'aria-live': 'polite' }, som, tijd), start));
}

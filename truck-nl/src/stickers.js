// Striping, teksten, plaatjes, airbrush en naamplaten voor de eigen truck. Alles wordt op ware grootte getekend
// op vier platen van 5,12 bij 3,84 meter: linkerkant, rechterkant, voor + achter, dak + teksten van de accessoires.
import * as T from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { GOUD } from './pimpdata.js';
const { PI, sin, cos, min, max, abs, hypot, exp } = Math, W = 5.12, H = 3.84, TOP = 3.99;

/** lettertypen: naam in het spel, naam in de browser, dikte, bestand, hoogte van een hoofdletter t.o.v. de lettermaat */
export const LETTER = {
  strak: ['Strak', 'Overpass', 900, null, .70], blok: ['Blok', 'Alfa Slab One', 400, 'alfa-slab-one', .72], penseel: ['Penseel', 'Kaushan Script', 400, 'kaushan-script', .74], rond: ['Rond', 'Pacifico', 400, 'pacifico', .86], sier: ['Sierlijk', 'Great Vibes', 400, 'great-vibes', .74],
  snel: ['Snel', 'Racing Sans One', 400, 'racing-sans-one', .70], western: ['Western', 'Rye', 400, 'rye', .74], gotisch: ['Gotisch', 'UnifrakturCook', 700, 'unifrakturcook', .72], smal: ['Smal', 'Anton', 400, 'anton', .86],
};
const geladen = new Map();
/** lettertype klaarzetten; geeft een belofte */
export function letter(f, base) { const L = LETTER[f] || LETTER.strak; if (!L[3]) return document.fonts.load('900 20px Overpass'); if (!geladen.has(f)) { const q = new FontFace(L[1], `url(${base}letters/${L[3]}.woff2)`, { weight: String(L[2]) }); geladen.set(f, q.load().then(q => document.fonts.add(q)).catch(() => geladen.delete(f))); } return geladen.get(f); }
const zetLetter = (x, f, h) => { const L = LETTER[f] || LETTER.strak; x.font = `${L[2]} 100px "${L[1]}", "Overpass", sans-serif`; return h / (100 * L[4]); };

// ---------- lijnen en kwasten ----------
/** vloeiende lijn door punten */
export function lijn(P, n = 14) { const U = [], N = P.length, g = i => P[max(0, min(N - 1, i))]; for (let i = 0; i < N - 1; i++) { const a = g(i - 1), b = g(i), c = g(i + 1), d = g(i + 2); for (let j = 0; j < n; j++) { const t = j / n, t2 = t * t, t3 = t2 * t; U.push([0, 1].map(k => .5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t2 + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t3))); } } U.push(P[N - 1]); return U; }
/** band langs een lijn. b(t): halve breedte, v(t): verschuiving opzij */
function kwast(x, L, b, v = () => 0) { const N = L.length, A = [], B = []; let s = 0; const S = L.map((p, i) => i ? s += hypot(p[0] - L[i - 1][0], p[1] - L[i - 1][1]) : 0); for (let i = 0; i < N; i++) { const p = L[max(0, i - 1)], q = L[min(N - 1, i + 1)], l = hypot(q[0] - p[0], q[1] - p[1]) || 1, nx = -(q[1] - p[1]) / l, ny = (q[0] - p[0]) / l, t = S[i] / (s || 1), w = b(t), o = v(t); A.push([L[i][0] + nx * (o + w), L[i][1] + ny * (o + w)]); B.push([L[i][0] + nx * (o - w), L[i][1] + ny * (o - w)]); } x.beginPath(); A.forEach((p, i) => i ? x.lineTo(...p) : x.moveTo(...p)); for (const p of B.reverse()) x.lineTo(...p); x.closePath(); }
const verf = (x, L, b, kl, v) => { kwast(x, L, b, v); x.fillStyle = kl; x.fill(); };
const vlak = (x, P, kl) => { x.beginPath(); P.forEach((p, i) => i ? x.lineTo(...p) : x.moveTo(...p)); x.closePath(); x.fillStyle = kl; x.fill(); };
const punt = (a, b, m) => t => m * min(1, t / a, (1 - t) / b) ** .75, dun = w => () => w, groei = (a, b) => t => a + (b - a) * t ** 1.4;
const rgba = (h, a) => { const n = parseInt(h.slice(1), 16); return `rgba(${n >> 16},${n >> 8 & 255},${n & 255},${a})`; };
const mengsel = (a, b, t) => { const p = parseInt(a.slice(1), 16), q = parseInt(b.slice(1), 16), m = s => Math.round((p >> s & 255) * (1 - t) + (q >> s & 255) * t); return `#${[16, 8, 0].map(s => m(s).toString(16).padStart(2, '0')).join('')}`; };
const zaad = n => () => (n = (n * 16807) % 2147483647) / 2147483647;
/** rand van de zijruiten: afstand tot de voorkant, hoogte */
const RUIT = [[.440, 2.040], [.588, 1.975], [.690, 1.968], [1.330, 2.115], [1.620, 2.228], [2.095, 2.415], [2.143, 2.485], [1.972, 3.028], [1.561, 3.012], [.500, 2.958]];

// ---------- ontwerpen ----------
// zij: in meters vanaf de voorkant en omhoog, voor links en gespiegeld voor rechts. voor/achter: vanaf het midden. dak: vanaf het midden, meters naar achteren
/** lijn over de neus: van de hoek, over de oren van de grille, naar het midden */
const NEUS = [[1.30, 1.585], [1.13, 1.590], [1.02, 1.665], [.92, 1.795], [.66, 1.862], [.36, 1.885], [.06, 1.892]];
const ONT = {
  zwier: {
    zij(x, a, b) {
      const L = lijn([[-.10, 1.585], [.18, 1.585], [.60, 1.52], [1.25, 1.58], [1.85, 1.86], [2.30, 2.42], [2.58, 3.06], [2.78, 3.90]]), g = x.createLinearGradient(-.05, 0, 1.3, 0); g.addColorStop(0, rgba(a, 0)); g.addColorStop(1, a); verf(x, L, t => .012 + .150 * t ** 1.25, g);
      verf(x, L, t => .006 + .010 * t, b, t => .040 + .175 * t ** 1.25); verf(x, L, t => .010 + .052 * t ** 1.5, b, t => -.045 - .235 * t ** 1.25); verf(x, L, t => .004 + .010 * t, a, t => -.075 - .325 * t ** 1.25);
      const M = lijn([[2.34, .40], [2.9, .52], [3.7, .84], [4.94, 1.02]]); verf(x, M, t => .012 + .085 * t, a); verf(x, M, dun(.009), b, t => .035 + .095 * t); verf(x, M, t => .006 + .030 * t, b, t => -.030 - .135 * t);
    },
    voor(x, a, b) { for (const s of [-1, 1]) { x.save(); x.scale(s, 1); const L = lijn(NEUS); verf(x, L, t => .008 + .038 * sin(PI * t ** .8), a); verf(x, L, t => .006 * (1 - t) + .002, b, t => -.040 - .012 * sin(PI * t)); verf(x, L, t => .010 * (1 - t) + .001, b, t => .045 * (1 - t) + .014 + .018 * sin(PI * t)); const M = lijn([[1.28, .72], [1.02, .60], [.66, .47], [.25, .42]]); verf(x, M, t => .050 * (1 - t) + .004, a); verf(x, M, t => .010 * (1 - t) + .003, b, t => .070 * (1 - t) + .008); x.restore(); } },
    achter(x, a, b) { const L = lijn([[-1.25, .9], [-.5, 1.35], [.3, 2.1], [.85, 3.0], [1.15, 3.95]]); verf(x, L, t => .02 + .17 * t, a); verf(x, L, t => .008 + .045 * t, b, t => -.05 - .24 * t); verf(x, L, t => .006 + .008 * t, b, t => .05 + .19 * t); },
    dak(x, a, b) { for (const s of [-1, 1]) { const L = lijn([[s * .55, .4], [s * .62, 1.3], [s * .85, 2.2], [s * 1.2, 3.1]]); verf(x, L, t => .01 + .10 * t, a); verf(x, L, dun(.010), b, t => s * (.03 + .12 * t)); } },
  },
  banen: {
    zij(x, a, b) { const L = lijn([[-.1, 1.745], [.4, 1.745], [.9, 1.745], [1.35, 1.745], [1.62, 1.775], [1.86, 1.90], [2.16, 2.22], [2.55, 2.72], [3.2, 3.55], [3.6, 4.06]], 18); verf(x, L, dun(.075), a); verf(x, L, dun(.024), b, dun(-.128)); verf(x, L, dun(.024), a, dun(-.205)); const M = [[2.3, .80], [5, .80]]; verf(x, M, dun(.075), a); verf(x, M, dun(.024), b, dun(-.128)); verf(x, M, dun(.024), a, dun(-.205)); },
    voor(x, a, b) { for (const s of [-1, 1]) { const q = (h, d, kl) => vlak(x, [[s * 1.29, h - d], [s * 1.29, h + d], [s * (.52 + (1.745 - h) * .7 - d * .7), h + d], [s * (.52 + (1.745 - h) * .7 + d * .7), h - d]], kl); q(1.745, .075, a); q(1.617, .024, b); q(1.540, .024, a); } },
    achter(x, a, b) { for (const [h, d, k] of [[.80, .075, a], [.672, .024, b], [.595, .024, a]]) vlak(x, [[-1.3, h - d], [1.3, h - d], [1.3, h + d], [-1.3, h + d]], k); },
    dak(x, a, b) { for (const s of [-1, 1]) for (const [u, d, k] of [[.80, .075, a], [.672, .024, b], [.595, .024, a]]) vlak(x, [[s * (u - d), 0], [s * (u + d), 0], [s * (u + d), 3.8], [s * (u - d), 3.8]], k); },
  },
  twee: {
    zij(x, a, b) { const L = lijn([[-.2, 1.36], [.35, 1.34], [.95, 1.44], [1.5, 1.60], [2.02, 1.94], [2.42, 2.52], [2.70, 3.05], [3.1, 3.42]]); vlak(x, [...L, [5.2, 3.42], [5.2, 0], [-.2, 0]], a); verf(x, L, dun(.017), b, dun(.050)); verf(x, L, dun(.006), b, dun(.084)); },
    voor(x, a, b) { const L = [[-1.3, 1.36], [1.3, 1.36]]; vlak(x, [...L, [1.3, 0], [-1.3, 0]], a); verf(x, L, dun(.017), b, dun(.050)); verf(x, L, dun(.006), b, dun(.084)); },
    achter(x, a, b) { const L = [[-1.3, 3.25], [1.3, 3.25]]; vlak(x, [...L, [1.3, 0], [-1.3, 0]], a); verf(x, L, dun(.017), b, dun(.050)); },
  },
  midden: {
    zij(x, a, b) { const M = [[2.3, .36], [5, .36]]; verf(x, M, dun(.055), a); verf(x, M, dun(.010), b, dun(.090)); const L = [[-.1, 1.235], [1.02, 1.235]]; verf(x, L, dun(.055), a); verf(x, L, dun(.010), b, dun(.090)); },
    voor(x, a, b) { vlak(x, [[-.30, 0], [.30, 0], [.30, 4], [-.30, 4]], a); for (const s of [-1, 1]) { vlak(x, [[s * .345, 0], [s * .372, 0], [s * .372, 4], [s * .345, 4]], b); vlak(x, [[s * .395, 0], [s * .405, 0], [s * .405, 4], [s * .395, 4]], a); vlak(x, [[s * .7, 1.18], [s * 1.3, 1.18], [s * 1.3, 1.29], [s * .7, 1.29]], a); vlak(x, [[s * .7, 1.315], [s * 1.3, 1.315], [s * 1.3, 1.335], [s * .7, 1.335]], b); } },
    achter(x, a, b) { ONT.midden.voor(x, a, b); }, dak(x, a, b) { vlak(x, [[-.30, 0], [.30, 0], [.30, 4], [-.30, 4]], a); for (const s of [-1, 1]) { vlak(x, [[s * .345, 0], [s * .372, 0], [s * .372, 4], [s * .345, 4]], b); vlak(x, [[s * .395, 0], [s * .405, 0], [s * .405, 4], [s * .395, 4]], a); } },
  },
  vlam: {
    /** tongen van voren naar achteren: [hoogte bij de wortel, lengte, hoogte van de punt] van boven naar beneden */
    tong(x, x0, top, bot, T, a, b) {
      const pad = () => { x.beginPath(); x.moveTo(x0, top); let px = x0, py = top; T.forEach(([ex, ey, nx, ny], i) => { x.bezierCurveTo(px + (ex - px) * .45, py + (i ? .015 : .10), ex - (ex - px) * .38, ey - .085, ex, ey); if (nx === undefined) { x.bezierCurveTo(ex - (ex - x0) * .30, ey - .135, x0 + (ex - x0) * .40, bot - .02, x0, bot); return; } x.bezierCurveTo(ex - (ex - nx) * .34, ey - .115, nx + (ex - nx) * .30, ny + .058, nx, ny + .030); x.bezierCurveTo(nx - .070, ny + .010, nx - .062, ny - .052, nx + .012, ny - .040); px = nx + .012; py = ny - .040; }); x.closePath(); };
      const g = x.createLinearGradient(x0, 0, max(...T.map(t => t[0])), 0); g.addColorStop(0, a); g.addColorStop(.42, a); g.addColorStop(1, b); pad(); x.fillStyle = g; x.fill(); x.lineWidth = .013; x.strokeStyle = mengsel(b, '#ffffff', .25); x.stroke();
    },
    zij(x, a, b) { this.tong(x, -.15, 1.93, 1.13, [[1.30, 1.985, .52, 1.80], [2.30, 2.06, .92, 1.62], [1.62, 1.55, .66, 1.475], [2.74, 1.80, 1.10, 1.36], [1.50, 1.23]], a, b); this.tong(x, 2.30, 1.02, .20, [[3.35, 1.03, 2.72, .88], [4.35, .93, 3.02, .72], [3.55, .62, 2.80, .55], [4.80, .54, 3.0, .39], [3.7, .24]], a, b); },
    voor(x, a, b) { vlak(x, [[-1.3, 0], [1.3, 0], [1.3, 1.93], [-1.3, 1.93]], a); const g = x.createLinearGradient(0, .2, 0, 1.2); g.addColorStop(0, rgba(b, .85)); g.addColorStop(1, rgba(b, 0)); vlak(x, [[-1.3, 0], [1.3, 0], [1.3, 1.2], [-1.3, 1.2]], g); },
    dak(x, a, b) { x.save(); x.rotate(PI / 2); x.scale(1, -1); this.tong(x, .2, .95, -.95, [[1.5, .98, .75, .72], [2.5, .70, 1.05, .40], [1.8, .18, .85, .06], [2.7, -.18, 1.05, -.36], [2.3, -.70, .80, -.72], [1.5, -.93]], a, b); x.restore(); },
  },
  krul: {
    /** spiraal die dun begint, dik wordt en eindigt in een bolletje, met blaadjes aan de buitenkant */
    spiraal(x, X, Y, R, a0, d, w, kl, bl = [.10, .24, .40]) { const f = t => { const a = a0 + d * t * 3.5 * PI, r = R * ((1 - t) ** 1.1 * .90 + .10); return [X + cos(a) * r, Y + sin(a) * r]; }, L = Array.from({ length: 91 }, (_, i) => f(i / 90)); for (const t of bl) { const p = f(t), q = f(t + .01), a = Math.atan2(q[1] - p[1], q[0] - p[0]); for (const [h, l, b] of [[-.62, 1, 1], [-1.15, .62, .8]]) this.blad(x, p[0], p[1], a + d * h, R * .46 * l * (1 - t), w * 1.9 * b, kl, -d); } verf(x, L, t => w * min(1, t / .16 + .10) * (.62 + .62 * sin(PI * min(1, t * 1.25))) * (1 - .55 * t), kl); x.beginPath(); x.arc(L[90][0], L[90][1], w * 1.35, 0, 7); x.fillStyle = kl; x.fill(); },
    blad(x, X, Y, a, l, w, kl, s = 1) { const c = cos(a), n = sin(a), P = (u, v) => [X + c * u - n * v * s, Y + n * u + c * v * s]; x.beginPath(); x.moveTo(X, Y); x.bezierCurveTo(...P(l * .22, w * 1.1), ...P(l * .66, w * 1.15), ...P(l, w * .30)); x.bezierCurveTo(...P(l * .74, w * .20), ...P(l * .35, -w * .30), X, Y); x.fillStyle = kl; x.fill(); },
    /** rank van x0 naar x1: golvende steel met in elke bocht een krul en waaiers van blad in de hoeken */
    rank(x, x0, x1, y, h, n, w, kl, kant = 1) { const l = (x1 - x0) / n, S = []; for (let i = 0; i <= n * 24; i++) { const t = i / 24; S.push([x0 + t * l, y + kant * sin(t * PI) * h * .47]); } for (let i = 0; i < n; i++) { const s = (i % 2 ? -1 : 1) * kant, X = x0 + (i + .54) * l; this.spiraal(x, X, y - s * h * .05, min(h * .37, l * .42), s * PI * 1.02, -s, w * .92, kl, [.16, .30, .46]); for (const [u, a, g] of [[.20, 2.25, .24], [.17, 1.70, .20], [.82, .62, .24], [.86, .10, .20]]) { const X1 = x0 + (i + u) * l, Y1 = y + s * sin(u * PI) * h * .47; this.blad(x, X1, Y1, s * a, h * g, w * 2.3, kl, u < .5 ? -s : s); } } verf(x, S, t => w * (.35 + .65 * min(1, t * 7, (1 - t) * 7)), kl); },
    /** lijst met ingetrokken hoeken */
    lijst(x, x0, y0, x1, y1, r, kl) { for (const [o, w] of [[0, .009], [.026, .0035]]) { const a = x0 + o, b = y0 + o, c = x1 - o, d = y1 - o; x.beginPath(); x.moveTo(a + r, b); x.lineTo(c - r, b); x.arc(c, b, r, PI, PI / 2, true); x.lineTo(c, d - r); x.arc(c, d, r, 1.5 * PI, PI, true); x.lineTo(a + r, d); x.arc(a, d, r, 0, 1.5 * PI, true); x.lineTo(a, b + r); x.arc(a, b, r, PI / 2, 0, true); x.closePath(); x.lineWidth = w * 2; x.strokeStyle = kl; x.stroke(); } },
    /** geschilderd: eerst een donkere schaduw, dan de kleur, dan een licht randje */
    verfd(x, a, f) { for (const [d, k] of [[.013, mengsel(a, '#000000', .78)], [-.0045, mengsel(a, '#ffffff', .62)], [0, a]]) { x.save(); x.translate(d, -d); f(k); x.restore(); } },
    zij(x, a, b) { this.verfd(x, a, k => { this.rank(x, .10, 2.88, 1.665, .335, 8, .0125, k); this.rank(x, 2.50, 4.82, .63, .53, 5, .0165, k); this.spiraal(x, 2.60, 3.37, .235, -PI * .62, 1, .017, k); this.spiraal(x, 2.60, 2.67, .235, PI * .62, -1, .017, k); for (const [h, l] of [[0, .40], [.42, .30], [-.42, .30], [.85, .20], [-.85, .20]]) this.blad(x, 2.44, 3.02, h, l, .036, k, h < 0 ? -1 : 1); }); this.lijst(x, 2.40, .28, 4.90, .98, .07, b); for (const h of [1.468, 1.862]) verf(x, [[-.1, h], [2.95, h]], dun(.0065), b); },
    voor(x, a, b) { for (const s of [-1, 1]) { x.save(); x.scale(s, 1); this.verfd(x, a, k => { this.spiraal(x, 1.085, 1.665, .125, PI * .5, 1, .0115, k); this.rank(x, .10, .84, 1.862, .115, 5, .0062, k); this.rank(x, .55, 1.18, .50, .17, 4, .0085, k); }); for (const h of [1.468, 1.862]) verf(x, [[.945, h], [1.3, h]], dun(.0065), b); x.restore(); } },
    achter(x, a, b) { this.lijst(x, -1.10, 1.35, 1.10, 3.40, .12, b); this.verfd(x, a, k => { for (const s of [-1, 1]) for (const [y, d] of [[3.05, 1], [1.70, -1]]) { x.save(); x.translate(s * .78, y); x.scale(s, d); this.spiraal(x, .02, .06, .20, PI * 1.05, 1, .015, k); this.spiraal(x, -.36, .15, .13, PI * .2, 1, .011, k); this.spiraal(x, .11, -.33, .13, PI * 1.3, -1, .011, k); for (const h of [-2.1, -2.5, -1.7]) this.blad(x, -.10, -.08, h, .24, .036, k); x.restore(); } }); },
    dak(x, a, b) { this.lijst(x, -.95, .55, .95, 2.35, .12, b); this.verfd(x, a, k => this.rank(x, -.80, .80, 1.45, .50, 4, .0155, k)); },
  },
  blok: {
    zij(x, a, b) { const bar = (X, w, y0, y1, k) => { const q = .32; vlak(x, [[X + y0 * q, y0], [X + w + y0 * q, y0], [X + w + y1 * q, y1], [X + y1 * q, y1]], k); }; bar(1.70, .40, .9, 4, a); bar(1.55, .09, .9, 4, b); bar(1.42, .06, .9, 4, a); bar(1.33, .03, .9, 4, b); for (const [X, w, k] of [[4.02, .42, a], [3.86, .10, b], [3.74, .06, a], [3.66, .03, b]]) bar(X, w, .1, 1.15, k); },
    voor(x, a, b) { for (const s of [-1, 1]) for (const [X, w, k] of [[.92, .16, a], [.86, .035, b], [.82, .018, a]]) vlak(x, [[s * (X - .10), .3], [s * (X + w - .10), .3], [s * (X + w + .10), .92], [s * (X + .10), .92]], k); },
    achter(x, a, b) { vlak(x, [[-1.3, .4], [-.4, .4], [.6, 3.99], [-1.3, 3.99]], a); vlak(x, [[-.34, .4], [-.18, .4], [.82, 3.99], [.66, 3.99]], b); vlak(x, [[-.12, .4], [-.04, .4], [.96, 3.99], [.88, 3.99]], a); },
  },
  facet: {
    net(x, x0, x1, y0, y1, s, a, b, dicht, n) { const r = zaad(n), nx = Math.ceil((x1 - x0) / s), ny = Math.ceil((y1 - y0) / s), P = []; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) P.push([x0 + (i + (j % 2) * .5 + (r() - .5) * .55) * s, y0 + (j + (r() - .5) * .55) * s]); const q = (i, j) => P[j * (nx + 1) + i], D = (...t) => { const X = (t[0][0] + t[1][0] + t[2][0]) / 3, Y = (t[0][1] + t[1][1] + t[2][1]) / 3, d = dicht(X, Y), v = r(); if (v > d) return; const m = mengsel(a, b, r() ** 2.2), k = mengsel(m, r() > .5 ? '#ffffff' : '#000000', r() * .22); x.globalAlpha = min(1, .35 + d * .9); vlak(x, t, k); x.globalAlpha = 1; }; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (j % 2) { D(q(i, j), q(i + 1, j + 1), q(i, j + 1)); D(q(i, j), q(i + 1, j), q(i + 1, j + 1)); } else { D(q(i, j), q(i + 1, j), q(i, j + 1)); D(q(i + 1, j), q(i + 1, j + 1), q(i, j + 1)); } },
    zij(x, a, b) { this.net(x, .2, 5.3, 0, 4.1, .235, a, b, (X, Y) => X > 2.95 ? min(1, .25 + (X - 2.9) * .55) : max(0, (X - .75) * .62 + (Y > 2.4 ? -.15 : .0)), 41); },
    voor(x, a, b) { this.net(x, -1.35, 1.35, .2, 2.1, .20, a, b, (X, Y) => max(0, (abs(X) - .72) * 1.1) * (Y < 1.3 ? 1 : .5), 17); }, achter(x, a, b) { this.net(x, -1.4, 1.4, .3, 4.1, .30, a, b, () => .97, 23); }, dak(x, a, b) { this.net(x, -1.4, 1.4, 0, 3.8, .24, a, b, (X, Y) => (Y - 1.0) * .6, 29); },
  },
  verloop: {
    alle(x, a, b) { let g = x.createLinearGradient(0, 2.75, 0, .75); g.addColorStop(0, rgba(a, 0)); g.addColorStop(.35, rgba(a, .22)); g.addColorStop(.75, rgba(a, .82)); g.addColorStop(1, a); vlak(x, [[-2.6, 0], [5.3, 0], [5.3, 2.75], [-2.6, 2.75]], g); g = x.createLinearGradient(0, 1.0, 0, .22); g.addColorStop(0, rgba(b, 0)); g.addColorStop(1, b); vlak(x, [[-2.6, 0], [5.3, 0], [5.3, 1.0], [-2.6, 1.0]], g); },
    zij(x, a, b) { this.alle(x, a, b); }, voor(x, a, b) { this.alle(x, a, b); }, achter(x, a, b) { this.alle(x, a, b); },
  },
  vlag: {
    zij(x) { const L = lijn([[-.1, 1.585], [.18, 1.585], [.55, 1.555], [1.0, 1.60], [1.55, 1.70], [2.02, 2.00], [2.40, 2.56], [2.70, 3.05], [3.05, 3.30]]), w = t => .034 + .042 * t; [['#ae1c28', 1], ['#f4f4f0', 0], ['#21468b', -1]].forEach(([k, i]) => verf(x, L, t => w(t) + .002, k, t => i * w(t) * 2)); const M = lijn([[2.3, .62], [3.0, .70], [3.8, .60], [4.94, .70]]); [['#ae1c28', 1], ['#f4f4f0', 0], ['#21468b', -1]].forEach(([k, i]) => verf(x, M, dun(.057), k, dun(i * .11))); },
    voor(x) { for (const s of [-1, 1]) { x.save(); x.scale(s, 1); const L = lijn(NEUS), w = t => .034 * (1 - t) ** .6 + .004; [['#ae1c28', -1], ['#f4f4f0', 0], ['#21468b', 1]].forEach(([k, i]) => verf(x, L, t => w(t) + .001, k, t => i * w(t) * 2)); x.restore(); } },
    achter(x) { [['#ae1c28', 2.36], ['#f4f4f0', 2.24], ['#21468b', 2.12]].forEach(([k, h]) => vlak(x, [[-1.3, h - .061], [1.3, h - .061], [1.3, h + .061], [-1.3, h + .061]], k)); },
  },
};

// ---------- plaatjes: in een vak van 1 bij 1, midden op 0, y naar beneden ----------
const veelhoek = (x, n, r0, r1, a = -PI / 2) => { x.beginPath(); for (let i = 0; i < n * 2; i++) { const r = i % 2 ? r1 : r0, q = a + i * PI / n; i ? x.lineTo(cos(q) * r, sin(q) * r) : x.moveTo(cos(q) * r, sin(q) * r); } x.closePath(); };
const baan = (x, k, b = 1.5) => k.forEach((c, i) => { x.fillStyle = c; x.fillRect(-b / 2, -.5 + i / k.length, b, 1 / k.length + .004); });
/** vlaggen, 3 bij 2 */
export const VLAG = {
  nl: x => baan(x, ['#ae1c28', '#ffffff', '#21468b']), be: x => { ['#000000', '#fdda24', '#ef3340'].forEach((c, i) => { x.fillStyle = c; x.fillRect(-.75 + i * .5, -.5, .504, 1); }); }, de: x => baan(x, ['#000000', '#dd0000', '#ffcc00']), pl: x => baan(x, ['#ffffff', '#dc143c']), rw: x => baan(x, ['#d4121b', '#ffffff', '#d4121b', '#ffffff']), gz: x => baan(x, ['#ffd400', '#111111', '#ffd400', '#111111']), gw: x => baan(x, ['#0a7a3b', '#ffffff', '#0a7a3b', '#ffffff']), bw: x => baan(x, ['#0b3f91', '#ffffff', '#0b3f91', '#ffffff']),
  fr(x) { x.save(); x.beginPath(); x.rect(-.75, -.5, 1.5, 1); x.clip(); x.fillStyle = '#1f4fa3'; x.fillRect(-.75, -.5, 1.5, 1); x.rotate(-.62); for (let i = -3; i <= 3; i++) if (i % 2) { x.fillStyle = '#fff'; x.fillRect(-1.2, i * .165 - .083, 2.4, .166); } x.fillStyle = '#d4121b'; for (const [r, n] of [[-1, 2], [1, 3], [3, 2], [-3, 0]]) for (let k = 0; k < n; k++) { x.save(); x.translate((k - (n - 1) / 2) * .42 + (r === 1 ? 0 : r * .02), r * .165); x.scale(.135, .135); x.beginPath(); x.moveTo(0, .52); x.bezierCurveTo(-.75, .10, -.55, -.55, -.22, -.44); x.quadraticCurveTo(-.05, -.40, 0, -.22); x.quadraticCurveTo(.05, -.40, .22, -.44); x.bezierCurveTo(.55, -.55, .75, .10, 0, .52); x.fill(); x.restore(); } x.restore(); },
  nb(x) { for (let j = 0; j < 4; j++) for (let i = 0; i < 6; i++) { x.fillStyle = (i + j) % 2 ? '#ffffff' : '#c8102e'; x.fillRect(-.75 + i * .25, -.5 + j * .25, .252, .252); } },
  dk(x) { x.fillStyle = '#c8102e'; x.fillRect(-.75, -.5, 1.5, 1); x.fillStyle = '#fff'; x.fillRect(-.30, -.5, .15, 1); x.fillRect(-.75, -.075, 1.5, .15); }, no(x) { x.fillStyle = '#ba0c2f'; x.fillRect(-.75, -.5, 1.5, 1); x.fillStyle = '#fff'; x.fillRect(-.36, -.5, .24, 1); x.fillRect(-.75, -.12, 1.5, .24); x.fillStyle = '#00205b'; x.fillRect(-.30, -.5, .12, 1); x.fillRect(-.75, -.06, 1.5, .12); }, se(x) { x.fillStyle = '#006aa7'; x.fillRect(-.75, -.5, 1.5, 1); x.fillStyle = '#fecc00'; x.fillRect(-.30, -.5, .18, 1); x.fillRect(-.75, -.09, 1.5, .18); },
};
const VORM = {
  ster(x) { veelhoek(x, 5, .5, .205); x.fill(); }, hart(x) { x.beginPath(); x.moveTo(0, .46); x.bezierCurveTo(-.30, .20, -.52, .02, -.50, -.20); x.bezierCurveTo(-.48, -.46, -.12, -.52, 0, -.24); x.bezierCurveTo(.12, -.52, .48, -.46, .50, -.20); x.bezierCurveTo(.52, .02, .30, .20, 0, .46); x.fill(); }, bliksem(x) { vlak(x, [[.10, -.5], [-.28, .06], [-.03, .06], [-.13, .5], [.28, -.12], [.03, -.12]], x.fillStyle); },
  blokjes(x) { const k = x.fillStyle; for (let j = 0; j < 5; j++) for (let i = 0; i < 9; i++) { const w = v => sin((v + .9) * 3.2) * .05, a = -.9 + i * .2, b = a + .201, t = -.45 + j * .18; if ((i + j) % 2) continue; vlak(x, [[a, t + w(a)], [b, t + w(b)], [b, t + .181 + w(b)], [a, t + .181 + w(a)]], k); } },
  kompas(x) { const k = x.fillStyle; x.lineWidth = .014; x.strokeStyle = k; for (const r of [.36, .325]) { x.beginPath(); x.arc(0, 0, r, 0, 7); x.stroke(); } for (let i = 0; i < 8; i++) { x.save(); x.rotate(i * PI / 4); const l = i % 2 ? .30 : .5, w = i % 2 ? .055 : .085; vlak(x, [[0, -l], [w, -w], [0, 0]], k); x.beginPath(); x.moveTo(0, -l); x.lineTo(-w, -w); x.lineTo(0, 0); x.closePath(); x.lineWidth = .010; x.stroke(); x.restore(); } for (let i = 0; i < 48; i++) { const a = i * PI / 24; x.beginPath(); x.moveTo(cos(a) * .335, sin(a) * .335); x.lineTo(cos(a) * .355, sin(a) * .355); x.stroke(); } },
  anker(x) { const k = x.fillStyle; x.strokeStyle = k; x.lineCap = 'round'; x.lineWidth = .085; x.beginPath(); x.arc(0, -.385, .080, 0, 7); x.lineWidth = .060; x.stroke(); x.lineWidth = .085; x.beginPath(); x.moveTo(0, -.29); x.lineTo(0, .40); x.stroke(); x.beginPath(); x.moveTo(-.19, -.17); x.lineTo(.19, -.17); x.stroke(); x.beginPath(); x.arc(0, .06, .355, .10 * PI, .90 * PI); x.stroke(); for (const s of [-1, 1]) vlak(x, [[s * .43, .02], [s * .24, .19], [s * .46, .27]], k); },
  tulp(x) { const k = x.fillStyle; x.fillStyle = '#2f7d3a'; x.fillRect(-.018, -.05, .036, .55); for (const s of [-1, 1]) { x.beginPath(); x.moveTo(0, .48); x.bezierCurveTo(s * .10, .34, s * .24, .20, s * .27, -.02); x.bezierCurveTo(s * .12, .10, s * .02, .26, 0, .48); x.fill(); } x.fillStyle = k; x.beginPath(); x.moveTo(0, .02); x.bezierCurveTo(-.27, .0, -.23, -.28, -.20, -.48); x.quadraticCurveTo(-.13, -.40, -.085, -.33); x.quadraticCurveTo(-.05, -.44, 0, -.5); x.quadraticCurveTo(.05, -.44, .085, -.33); x.quadraticCurveTo(.13, -.40, .20, -.48); x.bezierCurveTo(.23, -.28, .27, .0, 0, .02); x.fill(); x.strokeStyle = 'rgba(0,0,0,.28)'; x.lineWidth = .012; for (const s of [-1, 1]) { x.beginPath(); x.moveTo(s * .085, -.33); x.quadraticCurveTo(s * .13, -.14, 0, .02); x.stroke(); } },
  molen(x) { const k = x.fillStyle; vlak(x, [[-.115, -.08], [.115, -.08], [.185, .42], [-.185, .42]], k); x.beginPath(); x.moveTo(-.125, -.08); x.quadraticCurveTo(-.11, -.225, 0, -.235); x.quadraticCurveTo(.11, -.225, .125, -.08); x.fill(); x.fillRect(-.27, .19, .54, .030); for (const s of [-1, 1]) vlak(x, [[s * .25, .20], [s * .27, .20], [s * .185, .34], [s * .165, .34]], k); x.fillRect(-.42, .42, .84, .045); x.save(); x.globalCompositeOperation = 'destination-out'; x.fillRect(-.045, .29, .09, .13); x.fillRect(-.030, .02, .06, .075); x.restore(); x.strokeStyle = k; x.save(); x.translate(0, -.12); x.rotate(.30); for (let i = 0; i < 4; i++) { x.rotate(PI / 2); x.lineWidth = .020; x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -.50); x.stroke(); x.lineWidth = .009; for (let j = 0; j <= 8; j++) { x.beginPath(); x.moveTo(0, -.13 - j * .0455); x.lineTo(.088, -.13 - j * .0455); x.stroke(); } for (const q of [.044, .088]) { x.beginPath(); x.moveTo(q, -.13); x.lineTo(q, -.494); x.stroke(); } } x.beginPath(); x.arc(0, 0, .030, 0, 7); x.fill(); x.restore(); },
  kroon(x) { const k = x.fillStyle; x.beginPath(); x.moveTo(-.36, .20); x.lineTo(-.48, -.22); x.lineTo(-.23, .0); x.lineTo(0, -.34); x.lineTo(.23, .0); x.lineTo(.48, -.22); x.lineTo(.36, .20); x.closePath(); x.fill(); x.fillRect(-.37, .245, .74, .085); for (const [a, b, r] of [[-.48, -.26, .045], [0, -.385, .055], [.48, -.26, .045]]) { x.beginPath(); x.arc(a, b, r, 0, 7); x.fill(); } void k; },
  vleugels(x) { const k = x.fillStyle; for (const s of [-1, 1]) { x.save(); x.scale(s, 1); for (let i = 0; i < 6; i++) { const l = 1.02 - i * .135, y = -.16 + i * .066; x.beginPath(); x.moveTo(.13, y - .034); x.bezierCurveTo(.40, y - .16 + i * .016, l * .8, y - .17 + i * .02, l, y - .22 + i * .026); x.bezierCurveTo(l * .86, y - .03, l * .55, y + .022, .13, y + .022); x.closePath(); x.fill(); } x.restore(); } x.beginPath(); x.arc(0, .0, .115, 0, 7); x.lineWidth = .035; x.strokeStyle = k; x.stroke(); x.save(); x.scale(.17, .17); veelhoek(x, 5, .5, .21); x.fill(); x.restore(); },
};
/** hoe breed een plaatje is ten opzichte van de hoogte */
export const breedte = id => id.startsWith('vlag_') ? 1.5 : { blokjes: 1.8, vleugels: 2.04 }[id] || 1;
export function teken(x, id, kl) { x.save(); if (id.startsWith('vlag_')) { VLAG[id.slice(5)]?.(x); x.lineWidth = .02; x.strokeStyle = 'rgba(255,255,255,.85)'; x.strokeRect(-.75, -.5, 1.5, 1); } else { x.fillStyle = kl; VORM[id]?.(x); } x.restore(); }

/** tekst rond 0,0 op hoogte h (hoofdletters). mx: grootste breedte in meters */
function schrijf(x, t, f, h, c, o, mx = 1e9) { x.save(); const s = zetLetter(x, f, h), b = x.measureText(t).width * s, k = b > mx ? mx / b : 1; x.scale(s * k, s); x.textAlign = 'center'; x.textBaseline = 'alphabetic'; const L = LETTER[f] || LETTER.strak, y = 50 * L[4]; if (o) { x.lineJoin = 'round'; x.lineWidth = 13; x.strokeStyle = o; x.strokeText(t, 0, y); } x.fillStyle = c; x.fillText(t, 0, y); x.restore(); return min(b, mx); }
const meet = (() => { let x; return (t, f, h) => { x ||= new OffscreenCanvas(8, 8).getContext('2d'); const s = zetLetter(x, f, h); return x.measureText(t).width * s; }; })();

/** naamplaat in de maat van een kenteken, 52 bij 11 cm */
const PLAAT = { nl: ['#f5b400', '#141414', 'NL'], oud: ['#142a5c', '#eef0ee', ''], be: ['#f4f4f0', '#a3182a', 'B'], de: ['#f4f4f0', '#141414', 'D'], dk: ['#f4f4f0', '#141414', 'DK'] };
function naamplaat(x, t, s) { const [bg, fg, land] = PLAAT[s] || PLAAT.nl; x.fillStyle = bg; x.fillRect(-.26, -.055, .52, .11); x.lineWidth = .003; x.strokeStyle = s === 'dk' || s === 'be' ? '#a3182a' : fg; x.strokeRect(-.2555, -.0505, .511, .101); let l = -.250; if (land) { x.fillStyle = '#1d3f94'; x.fillRect(-.254, -.049, .038, .098); x.save(); x.translate(-.235, .032); schrijf(x, land, 'strak', .013, '#fff'); x.restore(); x.fillStyle = '#ffd400'; for (let i = 0; i < 12; i++) x.fillRect(-.2365 + cos(i * PI / 6) * .0125, -.022 + sin(i * PI / 6) * .0125, .003, .003); l = -.212; } x.save(); x.translate((l + .250) / 2, 0); schrijf(x, t.toUpperCase(), 'strak', .064, fg, null, .250 - l - .012); x.restore(); }
function vaantje(x, id) { const v = () => { x.beginPath(); x.moveTo(-.047, -.072); x.lineTo(.047, -.072); x.lineTo(.047, .030); x.lineTo(0, .073); x.lineTo(-.047, .030); x.closePath(); }; x.save(); v(); x.fillStyle = '#ffffff'; x.fill(); x.clip(); x.save(); x.translate(0, -.008); x.scale(.135, .135); VLAG[id]?.(x); x.restore(); x.restore(); v(); x.lineWidth = .006; x.lineJoin = 'round'; x.strokeStyle = '#c9a227'; x.stroke(); }
/** vakken op de tekstplaat (tools/blender/pimp.py): plek, en de echte maat in meters */
const VAKKEN = { bak: [.5, 0, .5, .18, 1.224, .295], klepbord: [.5, .185, .5, .11, 2.476, .276], plaat1: [.5, .30, .165, .058, .52, .11], plaat2: [.6675, .30, .165, .058, .52, .11], plaat3: [.835, .30, .165, .058, .52, .11], rek: [.5, .365, .33, .16, .90, .245], vaan1: [.84, .365, .05, .16, .10, .15], vaan2: [.893, .365, .05, .16, .10, .15], vaan3: [.946, .365, .05, .16, .10, .15] };

// ---------- airbrush ----------
const beelden = new Map();
/** beeld voor airbrush laden: id uit assets/kunst of een eigen foto (data-url) */
export function beeld(id, base, eigen) { const s = id.startsWith('eigen') ? eigen?.(id) : `${base}kunst/${id}.webp`; if (!s) return Promise.resolve(null); const k = id + s.length + s.slice(-24); if (!beelden.has(k)) beelden.set(k, fetch(s).then(r => r.blob()).then(b => createImageBitmap(b)).catch(() => (beelden.delete(k), null))); return beelden.get(k); }
const spuit = new Map();
/** foto met zachte randen, eventueel ton-op-ton: dan alleen licht en donker op de kleur van de truck */
function airbrush(im, px, zacht, ton) { const k = [im.nr ||= ++teller, Math.round(px / 8), +!!zacht, +!!ton].join(); let c = spuit.get(k); if (!c) { c = spuiten(im, Math.round(px / 8) * 8, zacht, ton); if (spuit.size > 7) spuit.delete(spuit.keys().next().value); spuit.set(k, c); } return c; }
let teller = 0;
function spuiten(im, px, zacht, ton) {
  const h = max(8, min(1024, Math.round(px))), w = Math.round(h * im.width / im.height), c = new OffscreenCanvas(w, h), x = c.getContext('2d', { willReadFrequently: !!ton }); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, w, h);
  if (ton) { const D = x.getImageData(0, 0, w, h), d = D.data; for (let i = 0; i < d.length; i += 4) { const l = (d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11) / 255, u = (l - .42) * 1.5, a = min(1, abs(u)); d[i] = d[i + 1] = d[i + 2] = u > 0 ? 255 : 0; d[i + 3] = 255 * a * (u > 0 ? .62 : .80); } x.putImageData(D, 0, 0); }
  if (zacht) { x.globalCompositeOperation = 'destination-in'; for (const [a, b, e] of [[w, 0, w], [0, h, h]]) { const g = x.createLinearGradient(0, 0, a, b), n = 8, m = .22; void e; for (let i = 0; i <= n; i++) { const t = i / n, s = t * t * (3 - 2 * t); g.addColorStop(t * m, `rgba(0,0,0,${s})`); g.addColorStop(1 - t * m, `rgba(0,0,0,${s})`); } x.fillStyle = g; x.fillRect(0, 0, w, h); } }
  return c;
}

// ---------- platen ----------
const FS = 'uniform sampler2D tC; void main() { vec4 c = texelFetch(tC, ivec2(gl_FragCoord.xy), 0); gl_FragColor = vec4(c.rgb * c.a, c.a); }';
export class Stickers {
  constructor(r, base) { this.r = r; this.base = base; this.rt = null; this.k = 0; this.sig = []; this.eigen = null; /** nummer van de sticker die in de werkplaats is aangewezen */ this.kies = -1; }
  weg() { this.rt?.dispose(); this.tex?.dispose(); this.rt = this.tex = null; this.sig = []; }
  /** is er iets te tekenen? */
  static nodig(p) { return !!p && (!!p.ont?.s || !!p.ont?.raam || p.st?.length > 0 || p.pl?.some(Boolean) || p.va?.some(Boolean) || !!p.acc?.naambak || !!p.acc?.rek || !!p.acc?.klepbord); }
  /** tekent wat veranderd is. k: beeldpunten per meter. Geeft de plaatjes voor het materiaal, of null */
  async zet(p, k = 400) {
    const n = this.nr = (this.nr || 0) + 1; if (!Stickers.nodig(p)) { this.weg(); return null; } const F = new Set(), B = {}; for (const q of p.st) { if (q.k === 'tekst') F.add(q.f); if (q.k === 'beeld') B[q.id] = null; } for (const q of ['bak', 'rek', 'klepbord']) if (p.tx?.[q]?.t) F.add(p.tx[q].f); F.add('strak'); await Promise.all([...[...F].map(f => letter(f, this.base)), ...Object.keys(B).map(async id => { B[id] = await beeld(id, this.base, this.eigen); })]); if (n !== this.nr) return this.rt?.texture || null;
    if (this.k !== k) { this.weg(); this.k = k; } const w = W * k, h = H * k; this.rt ||= new T.WebGLArrayRenderTarget(w, h, 4, { depthBuffer: false, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, anisotropy: 8, colorSpace: T.SRGBColorSpace }); if (!this.c || this.c.width !== w) { this.c = new OffscreenCanvas(w, h); this.x = this.c.getContext('2d'); } this.fq ||= new FullScreenQuad(new T.ShaderMaterial({ vertexShader: 'void main() { gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: FS, uniforms: { tC: { value: null } }, depthTest: false, depthWrite: false, toneMapped: false, blending: T.NoBlending }));
    if (!this.tex) { this.tex = new T.CanvasTexture(this.c); Object.assign(this.tex, { flipY: false, generateMipmaps: false, minFilter: T.NearestFilter, magFilter: T.NearestFilter, colorSpace: T.SRGBColorSpace }); } this.fq.material.uniforms.tC.value = this.tex;
    for (let i = 0; i < 4; i++) { const vl = ['l', 'r', 'va', 'd'][i], s = JSON.stringify([p.ont, p.st.filter(q => vl.includes(q.p) || q.b && 'lr'.includes(vl) && 'lr'.includes(q.p)), this.kies, i === 3 && [p.tx, p.pl, p.va, p.acc.naambak, p.acc.rek, p.acc.klepbord], Object.entries(B).map(([a, b]) => [a, b?.width])]); if (s === this.sig[i]) continue; this.sig[i] = s; this.x.setTransform(1, 0, 0, 1, 0, 0); this.x.clearRect(0, 0, w, h); this.plaat(this.x, i, p, k, B); this.tex.needsUpdate = true; const r = this.r, old = r.getRenderTarget(), al = r.getActiveCubeFace(); r.setRenderTarget(this.rt, i); this.fq.render(r); r.setRenderTarget(old, al); }
    return this.rt.texture;
  }
  /** één plaat tekenen op een canvas van 5,12 bij 3,84 m */
  plaat(x, i, p, k, B) {
    const O = ONT[p.ont?.s], [a, b] = p.ont?.k || [], vak = (x0, x1, M, f) => { x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.beginPath(); x.rect(x0 * k, 0, (x1 - x0) * k, H * k); x.clip(); x.setTransform(...M.map(v => v * k)); f(); x.restore(); };
    if (i < 2) vak(0, W, i ? [-1, 0, 0, -1, W, TOP] : [1, 0, 0, -1, 0, TOP], () => { O?.zij?.(x, a, b); if (p.ont?.raam) this.raam(x, p.ont.raam); }); else if (i === 2) { vak(0, W / 2, [1, 0, 0, -1, W / 4, TOP], () => O?.voor?.(x, a, b)); vak(W / 2, W, [1, 0, 0, -1, W * .75, TOP], () => O?.achter?.(x, a, b)); } else { vak(0, W / 2, [1, 0, 0, 1, W / 4, 0], () => O?.dak?.(x, a, b)); this.teksten(x, p, k); }
    for (const [nr, q] of p.st.entries()) for (const v of q.b && 'lr'.includes(q.p) ? ['l', 'r'] : [q.p]) { if (['l', 'r', 'va', 'd'].findIndex(s => s.includes(v)) !== i) continue; const s = v === 'r' && q.b ? -1 : 1; x.save(); x.setTransform(1, 0, 0, 1, 0, 0); if (i > 1) { x.beginPath(); x.rect(v === 'a' ? W / 2 * k : 0, 0, W / 2 * k, H * k); x.clip(); } const X = v === 'l' ? q.x : v === 'r' ? W - q.x : v === 'a' ? W * .75 + q.x : W / 4 + q.x, Y = v === 'd' ? q.y : TOP - q.y; x.setTransform(k, 0, 0, k, X * k, Y * k); x.rotate(s * q.r * PI / 180); this.een(x, q, k, B, s); if (nr === this.kies) { x.setTransform(k, 0, 0, k, X * k, Y * k); x.rotate(s * q.r * PI / 180); const [w, l] = omvang(q, B[q.id]), g = .03; for (const [c, d] of [['#0c0d0f', 0], ['#ffc81f', .03]]) { x.lineWidth = .010; x.strokeStyle = c; x.setLineDash([.03, .03]); x.lineDashOffset = d; x.strokeRect(-w / 2 - g, -l / 2 - g, w + g * 2, l + g * 2); } x.setLineDash([]); } x.restore(); }
  }
  een(x, q, k, B, s = 1) { if (q.k === 'tekst') schrijf(x, q.t, q.f, q.h, q.c, q.o); else if (q.k === 'vorm') { x.scale(q.h, q.h); teken(x, q.id, q.c); } else if (B[q.id]) { const im = B[q.id], c = airbrush(im, q.h * k, q.z, q.m), w = q.h * im.width / im.height; if (s < 0 && !q.id.startsWith('eigen')) x.scale(-1, 1); x.drawImage(c, -w / 2, -q.h / 2, w, q.h); } }
  raam(x, kl) { const P = RUIT, n = P.length; x.beginPath(); x.moveTo((P[0][0] + P[n - 1][0]) / 2, (P[0][1] + P[n - 1][1]) / 2); for (let i = 0; i < n; i++) x.arcTo(...P[i], ...P[(i + 1) % n], [.10, .05, .05, .20, .30, .05, .05, .06, .10, .05][i]); x.closePath(); x.lineJoin = 'round'; x.lineWidth = .017; x.strokeStyle = kl; x.stroke(); }
  /** teksten voor de naambak, het slangenrek, de spatlap, de platen en de vaantjes */
  teksten(x, p, k) {
    const in_ = (n, f) => { const [X, Y, w, h, b, d] = VAKKEN[n]; x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.beginPath(); x.rect(X * W * k, Y * H * k, w * W * k, h * H * k); x.clip(); x.setTransform(w * W * k / b, 0, 0, h * H * k / d, (X + w / 2) * W * k, (Y + h / 2) * H * k); f(b, d); x.restore(); }, tx = p.tx || {};
    if (p.acc?.naambak) in_('bak', (b, d) => { const q = tx.bak; x.fillStyle = q.a; x.fillRect(-b / 2, -d / 2, b, d); x.lineWidth = .010; x.strokeStyle = q.c; x.strokeRect(-b / 2 + .020, -d / 2 + .020, b - .04, d - .04); if (q.t) schrijf(x, q.t, q.f, .135, q.c, null, b - .16); });
    if (p.acc?.rek) in_('rek', b => { const q = tx.rek; if (q.t) schrijf(x, q.t, q.f, .125, q.c, null, b - .06); }); if (p.acc?.klepbord) in_('klepbord', b => { const q = tx.klepbord; if (q.t) schrijf(x, q.t, q.f, .15, q.c, null, b - .30); });
    (p.pl || []).forEach((q, i) => { if (q?.t) in_('plaat' + (i + 1), () => naamplaat(x, q.t, q.s)); }); (p.va || []).forEach((v, i) => { if (v) in_('vaan' + (i + 1), () => vaantje(x, v)); });
  }
}
const omvang = (q, im) => q.k === 'tekst' ? [meet(q.t || ' ', q.f, q.h), q.h * 1.5] : q.k === 'vorm' ? [q.h * breedte(q.id), q.h] : [q.h * (im ? im.width / im.height : 1.5), q.h];
/** omtrek van een sticker in meters, voor het aanwijzen in de werkplaats: [breedte, hoogte] */
export async function maat(q, base, eigen) { if (q.k === 'tekst') await letter(q.f, base); return omvang(q, q.k === 'beeld' ? await beeld(q.id, base, eigen) : null); }

// ---------- voorbeeldjes voor de knoppen ----------
/** zijkant van de truck met een ontwerp erop */
export function voorbeeld(c, s, lak, a, b) {
  const x = c.getContext('2d'), k = c.width / 6.25; x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, c.width, c.height); x.setTransform(k, 0, 0, -k, .12 * k, c.height - .16 * k); const cab = () => { x.beginPath(); x.moveTo(.06, .36); x.lineTo(.04, 1.30); x.lineTo(.10, 2.0); x.lineTo(.36, 2.98); x.quadraticCurveTo(.60, 3.50, 1.30, 3.68); x.lineTo(2.88, 3.98); x.lineTo(2.88, 1.05); x.lineTo(2.35, 1.05); x.lineTo(2.35, .30); x.closePath(); }, rok = () => { x.beginPath(); x.rect(2.38, .20, 2.52, .88); };
  x.fillStyle = '#2a2f33'; x.fillRect(2.3, .55, 3.55, .42); x.fillStyle = '#14171a'; x.fillRect(2.3, .35, 2.6, .85); for (const f of [cab, rok]) { f(); x.fillStyle = lak; x.fill(); x.save(); f(); x.clip(); ONT[s]?.zij?.(x, a, b); x.restore(); } x.beginPath(); RUIT.forEach((p, i) => i ? x.lineTo(...p) : x.moveTo(...p)); x.closePath(); x.fillStyle = '#0a0d10'; x.fill(); for (const [X, r] of [[1.62, .505], [5.32, .505]]) { x.beginPath(); x.arc(X, .50, r + .10, 0, 7); x.fillStyle = '#0c0e10'; x.fill(); x.beginPath(); x.arc(X, .50, r, 0, 7); x.fillStyle = '#1b1e21'; x.fill(); x.beginPath(); x.arc(X, .50, r * .56, 0, 7); x.fillStyle = '#8b9095'; x.fill(); }
}
export { GOUD, exp };

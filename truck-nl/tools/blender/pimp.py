"""Accessoires waarmee een chauffeur zijn truck eigen maakt: lampen, hoorns, lichtbak, zonneklep, spoiler, bumpers, platen, franje.
Elk onderdeel is een los object met zijn eigen naam. Lampen en toeters staan rond de oorsprong; het spel zet ze op hun plek (src/pimp.js).
Teksten komen uit een plaat (BORD): de uv wijst naar een vak in die plaat, zie VAKKEN."""
from cabine import *
from vorm import raster, veeg, buis, draai, kromme, afgerond, kubus, Plat, cirkel
from lib import VAK
import achter as A
AMBER, ROOD, HELDER = (1., .60, .14), (1., .17, .10), (.96, .98, 1.)
# vakken in de tekstplaat (x, y, breedte, hoogte in delen van de plaat; y vanaf boven), gelijk aan src/pimp.js
VAKKEN = {'bak': (.5, 0., .5, .18), 'klepbord': (.5, .185, .5, .11), 'plaat1': (.5, .30, .165, .058), 'plaat2': (.6675, .30, .165, .058), 'plaat3': (.835, .30, .165, .058), 'rek': (.5, .365, .33, .16), 'vaan1': (.84, .365, .05, .16), 'vaan2': (.893, .365, .05, .16), 'vaan3': (.946, .365, .05, .16), 'naam': (.5, .53, .33, .11)}
def bord(vak, x0, x1, z0, z1, om=False):
    """uv-functie: (u, v) op het vlak -> plek in de tekstplaat. om: spiegelen, voor vlakken waar u voor de kijker naar links loopt"""
    X, Y, W, H_ = VAKKEN[vak]
    def f(q): a = (q[:, 0] - x0) / (x1 - x0); a = 1 - a if om else a; b = (q[:, 1] - z0) / (z1 - z0); return np.column_stack([X + a * W, 1 - (Y + (1 - b) * H_)])
    return f
def erin(m, N, vak='-'): A.erin(m, N, vak)
def bol(N, O, r, mat, n=12, **k): a = np.linspace(-math.pi / 2, math.pi / 2, n); draai(N, np.column_stack([np.cos(a) * r, np.sin(a) * r]).clip(1e-5 if False else -9), O, (0, 1, 0), mat, n * 2, **k)
def punt(S, u, z, o=0.): q = np.array([[u, z]]); return (S.P(q) + S.H(q) * o)[0]

# ---------- losse lampen (kijken naar voren, +y; hart op de oorsprong) ----------
VOOR = (0, 1, 0)
def huis(N, r, d, mat=BLACK, n=40): draai(N, [(.0001, -d), (r * .45, -d), (r * .62, -d * .94), (r * .86, -d * .55), (r * .97, -d * .18), (r, 0.)][::-1], (0, 0, 0), VOOR, mat, n)
def voet(m, r, h=.05): m.box((.028, .030, h + .03), (0, -.020, -r - h / 2 + .005), BLACK, bevel=.005); m.box((r * 1.1, .034, .010), (0, -.020, -r - .004), BLACK, bevel=.003); m.box((.060, .060, .008), (0, -.020, -r - h - .008), BLACK, bevel=.003)
def spot_led():
    """ronde ledverstraler van 9 inch: donkere reflector, drie rijen modules, amberkleurige lichtring"""
    m = M('spot_led'); r = .112; N = Net(); huis(N, r, .075); draai(N, [(r, 0.), (r + .003, .006), (r + .001, .018), (r - .006, .022), (r - .010, .019), (r - .011, .004)], (0, 0, 0), VOOR, BLACK, 48); draai(N, [(r - .011, .004), (.0001, .002)], (0, 0, 0), VOOR, GLANS, 48); erin(m, N); S = Voor(lambda x, z: np.full(np.shape(x), .004)); c = Cabine(S); K = Point(0, 0).buffer(r - .013, quad_segs=16)
    ring = K.difference(Point(0, 0).buffer(r - .021, quad_segs=16)); ring = ring.difference(sbox(-.034, -1, .034, 1)); c.v(ring, PLET, .006, diep=.006, rnd=.002, col=AMBER, stap=(.05, .05))
    for z in (.020, -.020): c.v(sbox(-.070, z - .0024, .070, z + .0024), PLET, .006, diep=.006, rnd=.001, col=AMBER, stap=(.05, .05))
    binnen = K.buffer(-.012)
    for z, n in ((.052, 3), (.0, 5), (-.052, 3)):
        w = .031 if n == 5 else .040; h = .026 if n == 5 else .042
        for i in range(n): x = (i - (n - 1) / 2) * (w + .004); q = rond(sbox(x - w / 2, z - h / 2, x + w / 2, z + h / 2), .005).intersection(binnen); c.v(q, LENS, .0015, wanden=False); c.v(krimp(q, .004), SPOT, .004, diep=.004, rnd=.0025, stap=(.05, .05))
    c.klaar(m); voet(m, r); m.lathe([(.0, 0), (r - .012, 0)], (0, .0215, 0), GLASS, 40, 'Y', cap=False); return m.object()
def spot_klassiek():
    """klassieke chromen verstraler met geribbeld glas"""
    m = M('spot_klassiek'); r = .108; N = Net(); draai(N, [(.0001, -.105), (.018, -.104), (.050, -.092), (.080, -.066), (.098, -.034), (.104, -.006), (r, .0), (r + .003, .008), (r + .001, .020), (r - .006, .025), (r - .012, .021), (r - .012, .010)][::-1], (0, 0, 0), VOOR, CHROME, 48); erin(m, N, 'beugel'); N = Net(); draai(N, [(r - .012, .012), (.070, .020), (.035, .0245), (.0001, .026)], (0, 0, 0), VOOR, SPOT, 40); erin(m, N)
    S = Voor(lambda x, z: .0262 - .012 * ((x * x + z * z) / .0092)); c = Cabine(S); K = Point(0, 0).buffer(r - .016, quad_segs=14)
    for i in range(-7, 8): c.v(sbox(i * .0125 - .0014, -1, i * .0125 + .0014, 1).intersection(K), LENS, .0012, diep=.0018, stap=(.05, .03))
    c.klaar(m); voet(m, r, .045); return m.object()
def spot_vier():
    """rechthoekige verstraler"""
    m = M('spot_vier'); b, h = .235, .135; N = Net(); kubus(N, Plat((0, -.062, 0), (-1, 0, 0), (0, 0, 1)), b - .02, h - .02, .062, .012, BLACK, rc=.025); kubus(N, Plat((0, -.010, 0), (-1, 0, 0), (0, 0, 1)), b, h, .026, .010, CHROME, rc=.024); erin(m, N); c = Cabine(Voor(.0162)); K = rr(b - .030, h - .030, .014); c.v(K, GLANS, .0, wanden=False); c.v(rand(K, .004), PLET, .003, diep=.004, rnd=.001, col=HELDER, stap=(.05, .05))
    for i in range(4):
        for z in (-.024, .024): q = rr(.040, .038, .004); c.v(zet(q, (i - 1.5) * .0455, z), LENS, .0005, wanden=False); c.v(zet(krimp(q, .004), (i - 1.5) * .0455, z), SPOT, .0025, diep=.003, rnd=.002)
    c.klaar(m); voet(m, h / 2, .045); return m.object()
def toeter():
    """luchthoorn: lange trompet, wijst naar voren; hart van de beker op de oorsprong"""
    m = M('toeter'); L_ = .62; t = np.linspace(0, 1, 34); r = .017 + .078 * np.clip((t - .25) / .75, 0, 1) ** 3.0 + .010 * t; P = [(q, -L_ * (1 - s)) for q, s in zip(r, t)]; N = Net(); draai(N, (P + [(r[-1] + .005, .003), (r[-1] + .004, .008), (r[-1] - .001, .006)])[::-1], (0, 0, 0), VOOR, CHROME, 40, 50); erin(m, N, 'hoorn'); N = Net(); draai(N, [(r[-1] - .001, .006)] + [(max(q - .004, .001), y) for q, y in P[::-1]], (0, 0, 0), VOOR, CHROME, 40, 60, col=(.93, .93, .93)); erin(m, N, 'hoorn')
    m.lathe([(.001, -L_ - .060), (.030, -L_ - .058), (.034, -L_ - .050), (.034, -L_ - .010), (.026, -L_), (.018, -L_ + .004)], (0, 0, 0), CHROME, 24, 'Y', cap=False)
    for y in (-.52, -.20): m.box((.022, .030, .085), (0, y, -.060), CHROME, bevel=.004); m.box((.050, .050, .008), (0, y, -.104), CHROME, bevel=.002)
    return m.object()
def torpedo():
    """Deens lampje: kegelvormig, met een lens voor en achter"""
    m = M('torpedo'); N = Net(); draai(N, [(.0001, -.085), (.010, -.082), (.021, -.060), (.029, -.030), (.032, 0.), (.032, .010), (.029, .012)][::-1], (0, 0, 0), VOOR, CHROME, 28); erin(m, N, 'beugel'); N = Net(); draai(N, [(.029, .010), (.027, .026), (.018, .038), (.0001, .043)][::-1][::-1], (0, 0, 0), VOOR, PLET, 28, col=AMBER); erin(m, N); m.box((.014, .030, .034), (0, -.020, .044), BLACK, bevel=.004); return m.object()
def markeer():
    """vierkante breedtelamp in een zwarte lijst"""
    m = M('markeer'); N = Net(); kubus(N, Plat((0, -.004, 0), (-1, 0, 0), (0, 0, 1)), .098, .068, .022, .006, BLACK, rc=.010); kubus(N, Plat((0, .016, 0), (-1, 0, 0), (0, 0, 1)), .086, .056, .012, .005, PLET, rc=.008, col=AMBER); erin(m, N); return m.object()
def blok(N, S, u, v, kl, b=.092, h=.092, o=0.):
    """vierkante achterlamp met schroefjes en een kern van leds"""
    kubus(N, S, b, h, .012, .004, BLACK, u, v, o, rc=.010); kubus(N, S, b - .010, h - .010, .010, .004, TAIL if kl == 'r' else PLET if kl == 'a' else IND_R, u, v, o + .010, rc=.010, col=(.85, .85, .85) if kl == 'r' else AMBER if kl == 'a' else None); kubus(N, S, b * .46, h * .46, .003, .0015, TAIL if kl == 'r' else PLET if kl == 'a' else IND_R, u, v, o + .0195, rc=.003, col=(1., .72, .30) if kl == 'a' else None)
def zwaailamp():
    """amberkleurig zwaailicht op een steel"""
    m = M('zwaailamp'); m.cyl(.014, .13, (0, 0, .065), CHROME, 'Z', 12); m.cyl(.060, .024, (0, 0, .142), BLACK, 'Z', 28, bevel=.006); N = Net(); draai(N, [(.056, .154), (.056, .225), (.050, .246), (.030, .258), (.0001, .261)][::-1], (0, 0, 0), (0, 0, 1), ORANGE, 32, op=(0, 1, 0)); erin(m, N); return m.object()

# ---------- vaste onderdelen aan de cabine ----------
def beugel_dak(g):
    """buis over de voorkant van het dak, op vier voetjes"""
    m = M('beugel_dak'); S = g['S']; f = g['dak']; h = lambda x, y: float(f(np.array([x]), np.array([y]))[0]); P = [(1.00, 3.62, h(1.0, 3.62) + .055), (1.045, 3.95, h(1.04, 3.95) + .080), (1.055, 4.30, h(1.05, 4.30) + .075), (1.00, 4.58, 3.555), (.84, 4.745, 3.505), (.50, 4.800, 3.500), (0, 4.818, 3.500)]; P = P + [(-x, y, z) for x, y, z in P[:-1][::-1]]; C = kromme(P)(np.linspace(0, 1, 120)); N = Net(); buis(N, C, .030, CHROME, 18); [bol(N, C[i], .030, CHROME, 8) for i in (0, -1)]; erin(m, N, 'beugel')
    for sg in (1, -1):
        for x, y, z in ((1.045, 3.80, 0), (1.03, 4.42, 0), (.50, 4.76, 3.40)): t = h(x, y) if not z else z; b = C[np.argmin(np.linalg.norm(C[:, :2] - [x, y], axis=1))]; m.vak = VAK['beugel']; m.tube([(sg * x, y - .0, t - .02), (sg * x, y, float(b[2]) - .005)] if not z else [(sg * x, y - .085, 3.435), (sg * x, y + .02, 3.492)], .013, CHROME, 10); m.box((.075, .055, .010), (sg * x, y if not z else y - .09, t + .012 if not z else 3.440), BLACK, bevel=.003); m.vak = 0
    return m.object()
def bak_dak(g):
    """verlichte naambak tussen de daklampen"""
    m = M('bak_dak'); O, T_ = np.array([0, 5.062, 3.203]), np.array([0, 4.872, 3.462]); V = T_ - O; hh = float(np.linalg.norm(V)); P = Plat((O + T_) / 2, (-1, 0, 0), V); vorm_ = rond(vh([(-.545, -hh / 2), (.545, -hh / 2), (.625, hh / 2 - .05), (.605, hh / 2), (-.605, hh / 2), (-.625, hh / 2 - .05)]), .012)
    c = Cabine(P); c.v(vorm_, BLACK, .0, S=P, diep=.16, rnd=.006, stap=(.2, .2)); A.klaar(c, m, 'kader'); c = Cabine(P); R = krimp(vorm_, .013); c.v(R, BORD, .003, S=P, diep=.004, stap=(.2, .2), uv=bord('bak', -.612, .612, -hh / 2 + .013, hh / 2 - .013)); c.klaar(m); return m.object()
def _klep(g, dz=0.):
    S = g['S']; zb = 3.090; ond = lambda u: 2.846 + .075 * gl((np.abs(u) - .93) / .24)
    def K(u, v): z = zb - v * (zb - ond(u)); q = np.column_stack([u, np.clip(z, 2.80, 3.09)]); o = .028 + .088 * np.clip(v, 0, 1.2) ** 1.1; P = S.P(q) + S.H(q) * o[:, None] if hasattr(o, '__len__') else None; P[:, 2] = z; return P
    return S, K
def klep(g):
    """diepe zonneklep in de kleur van de cabine, met opgebogen hoeken"""
    m = M('klep'); S, K = _klep(g); U = float(S.u_y(4.905, 3.0)); L_ = Lap(lambda u, v: K(np.asarray(u, float), 1 - np.asarray(v, float)), -1.); P = rond(vh([(-U, .10), (-U + .015, .0), (U - .015, .0), (U, .10), (U, 1.), (-U, 1.)]), .008); V = Net(); plaat(V, L_, P, PAINT, 0., diep=.016, rnd=.0045, stap=(.04, .12)); erin(m, V, 'klep'); V = Net(); plaat(V, Achter(L_, -.016), P, BLACK, 0., wanden=False, stap=(.06, .2)); erin(m, V); N = Net()
    for sg in (1, -1): kubus(N, Plat(K(np.array([sg * .55]), np.array([.02]))[0] - [0, .02, 0], (-1, 0, 0), (0, 0, 1)), .05, .035, .02, .004, BLACK)
    erin(m, N); return m.object()
def klep_led(g):
    """ledstreepjes in de zonneklep: dubbel aan de buitenkant, drie in het midden"""
    m = M('klep_led'); S, K = _klep(g); L_ = Lap(lambda u, v: K(np.asarray(u, float), 1 - np.asarray(v, float)), -1.); N = Net(); w = .013
    for u, v in ((.985, .78), (.985, .60), (.0, .38), (.205, .38)):
        for s_ in ((1, -1) if u else (1,)): r_ = rond(sbox(s_ * u - .058, v - .042, s_ * u + .058, v + .042), .008); plaat(N, L_, r_, BLACK, .0012, diep=.003, stap=(.03, .1)); plaat(N, L_, rond(sbox(s_ * u - .054, v - .030, s_ * u + .054, v + .030), .006), PLET, .0045, diep=.004, rnd=.001, stap=(.03, .1), col=AMBER)
    erin(m, N); return m.object()
def bumperspoiler(g):
    """verlaging onder de bumper, loopt door tot de wielkast"""
    m = M('bumperspoiler'); S = g['S']; U = float(S.u_y(4.50, .36)); of = lambda v: .024 + .034 * np.clip((.412 - v) / .20, 0, 1); K = Lap(lambda u, v: (lambda q, w: np.column_stack([(S.P(q) + S.H(q) * of(w)[:, None])[:, :2], w]))(np.column_stack([u, np.full(np.shape(u), .37)]), np.asarray(v, float)), -1.); P = rond(vh([(-U, .405), (-U, .195), (-1.02, .170), (-.55, .185), (.55, .185), (1.02, .170), (U, .195), (U, .405), (1.45, .412), (.42, .418), (-.42, .418), (-1.45, .412)]), .006); R = Relief(rug([(-9, .315), (-1.0, .300), (-.45, .285), (.45, .285), (1.0, .300), (9, .315)], .012, .030, .070)); N = Net(); plaat(N, K, P, PAINT, R, diep=.03, rnd=.005, stap=(.05, .05)); plaat(N, Achter(K, -.028), P, BLACK, 0., wanden=False, stap=(.08, .1)); erin(m, N, 'bumper'); N = Net()
    for u in (.60, .86): [plaat(N, K, rond(sbox(s_ * u - .055, .345, s_ * u + .055, .360), .004), PLET, lambda a, b: R(a, b) + .004, diep=.006, rnd=.001, col=HELDER) for s_ in (1, -1)]
    erin(m, N); return m.object()
def lobar(g):
    """rvs buis onder de bumper langs, met steunen"""
    m = M('lobar'); S = g['S']; z = .190; U = float(S.u_y(4.62, .30)); u = np.linspace(-U, U, 90); q = np.column_stack([u, np.full(90, .33)]); C = S.P(q) + S.H(q) * .045; C[:, 2] = z; N = Net(); buis(N, C, .030, CHROME, 18); [bol(N, C[i], .030, CHROME, 8) for i in (0, -1)]; erin(m, N, 'beugel'); m.vak = VAK['beugel']
    for x in (-.95, -.40, .40, .95): p = punt(S, x, .33, .045); m.tube([(x, p[1], z), (x, p[1] - .12, z + .03), (x, p[1] - .16, z + .12)], .014, CHROME, 10)
    m.vak = 0; return m.object()
def grillebeugel(g):
    """steun voor vier verstralers voor de grille"""
    m = M('grillebeugel'); S = g['S']; y = float(S.y0(.9)); m.vak = VAK['beugel']; m.tube([(-.55, y + .055, .865), (0, y + .075, .865), (.55, y + .055, .865)], .016, CHROME, 12); [m.tube([(x, y + .068, .865), (x, y - .05, .865)], .011, CHROME, 8) for x in (-.40, .40)]; m.vak = 0; return m.object()
def windscherm(g):
    """donkere windgeleiders boven en voor het deurraam"""
    m = M('windscherm'); S = g['S']; L = lambda P: [(float(S.u_y(y, z)), z) for y, z in P]; buiten = vh(L([(4.80, 2.18), (4.755, 2.895), (3.83, 2.935), (3.83, 2.835), (4.60, 2.795), (4.665, 2.18)])); c = Cabine(S); c.z(rond(buiten, .015), GLASS, .030, diep=.004, rnd=.002, stap=(.05, .08)); c.z(rand(rond(buiten, .015), .010), GLANS, .031, diep=.034, rnd=.002, stap=(.05, .08)); c.klaar(m); return m.object()
def sidebar(g):
    """rvs buis onder het zijscherm"""
    m = M('sidebar'); x = 1.285; z = .165
    for sg in (1, -1):
        C = kromme([(sg * (x - .07), .52, z + .10), (sg * (x - .01), .60, z + .02), (sg * x, .72, z), (sg * x, 1.7, z), (sg * x, 2.72, z), (sg * (x - .01), 2.84, z + .02), (sg * (x - .07), 2.92, z + .10)])(np.linspace(0, 1, 60)); N = Net(); buis(N, C, .027, CHROME, 16); erin(m, N, 'beugel'); m.vak = VAK['beugel']; [m.tube([(sg * x, y, z), (sg * (x - .10), y, z + .06)], .012, CHROME, 8) for y in (.95, 1.75, 2.55)]; m.vak = 0
    return m.object()
def schortled(g):
    """ledlampjes langs de onderrand van het zijscherm"""
    m = M('schortled'); ry = lambda y: y if y > 2.4 else 2.4 - (2.4 - y) * (2.4 - .60) / (2.4 - .227)
    for sg in (1, -1):
        for i in range(5): y = .84 + i * .47; N = Net(); kubus(N, Plat((sg * 1.236, y, .232 + .02 * i / 5), (0, sg, 0), (0, 0, 1)), .110, .026, .016, .005, PLET, rc=.010, col=AMBER); erin(m, N)
    return m.object()
def spatrand(g):
    """gepolijste sierranden om de voorste wielkasten"""
    import daf
    m = M('spatrand'); S = g['S']; L = lambda P: np.array([(float(S.u_y(y, z)), z) for y, z in P]); f = kromme([(4.325, .600), (4.305, .815), (4.180, 1.080), (4.115, 1.145), (4.050, 1.176), (3.850, 1.198), (3.652, 1.212), (3.548, 1.207), (3.468, 1.187), (3.270, 1.088), (3.098, .905), (3.055, .800), (3.035, .560)]); C = L(f(np.linspace(0, 1, 90))); P = LineString(C).buffer(.020, cap_style=2); c = Cabine(S); c.z(P, CHROME, .022, diep=.020, rnd=.006, stap=(.06, .06)); A.klaar(c, m, 'rand'); return m.object()

# ---------- achterkant ----------
def ladder(g):
    m = M('ladder'); ya = g['ya']; x0, x1 = -.99, -.67; y = ya - .075; N = Net()
    for x in (x0, x1): kubus(N, Plat((x, y + .015, 2.35), (1, 0, 0), (0, 0, 1)), .030, 2.35, .040, .006, ALU, rc=.007)
    for z in np.arange(1.32, 3.5, .29): buis(N, [(x0, y - .004, z), (x1, y - .004, z)], .0135, ALU, 12)
    erin(m, N, 'beugel'); [m.box((.05, .07, .03), (x, ya - .035, z), BLACK, bevel=.005) for x in (x0, x1) for z in (1.45, 2.4, 3.35)]; return m.object()
def dakbalk(g):
    """balk onder de dakspoiler met vijf rode lampen"""
    m = M('dakbalk'); r = g['r']; y = 2.485; z = 3.690 + r; P = Plat((0, y, z), (1, 0, 0), (0, -.10, 1)); N = Net(); kubus(N, P, 2.13, .150, .055, .012, PAINT, 0, 0, -.045, rc=.02); erin(m, N, 'bak'); N = Net(); [blok(N, P, u, 0., 'r', .088, .088, .010) for u in (-.93, -.115, 0., .115, .93)]; erin(m, N); return m.object()
def traandek(g):
    """gesloten dek van tranenplaat achter en naast de koppelschotel"""
    m = M('traandek'); c = Cabine(A.vlakB(1.076)); pl = rond(vh([(-.470, -.985), (.470, -.985), (.470, .055), (.30, .085), (-.30, .085), (-.470, .055)]), .010); c.v(pl, TRAAN, 0., diep=.012, rnd=.003, stap=(.3, .3)); c.v(rond(sbox(-.470, .905, .470, 1.17), .01), TRAAN, 0., diep=.012, rnd=.003, stap=(.3, .3)); c.v(rond(sbox(-.470, .895, .470, 1.076), .01), TRAAN, 0., S=A.vlakA(-.985), diep=.012, rnd=.003, stap=(.3, .3)); A.klaar(c, m, 'dek')
    for x in (-.40, 0, .40):
        for y in (-.93, -.45, .0): m.cyl(.010, .006, (x, y, 1.078), CHROME, 'Z', 10, bevel=.002)
    return m.object()
def watertank(g):
    """verticale rvs watertank met kraantje"""
    m = M('watertank'); x, y = .905, g['ya'] - .135; N = Net(); r = .085; draai(N, [(.0001, 1.690), (.050, 1.694), (.075, 1.708), (r, 1.735), (r, 2.865), (.075, 2.892), (.050, 2.906), (.0001, 2.910)][::-1], (x, y, 0), (0, 0, 1), CHROME, 40, op=(0, 1, 0)); erin(m, N, 'beugel')
    for z in (1.86, 2.74): m.lathe([(r + .001, -.018), (r + .004, -.018), (r + .004, .018), (r + .001, .018)], (x, y, z), BLACK, 32, 'Z', cap=False); m.box((.06, .08, .035), (x, y + .10, z), BLACK, bevel=.004)
    m.cyl(.018, .05, (x, y, 2.93), METAL, 'Z', 14); m.tube([(x, y, 1.70), (x, y, 1.645), (x, y - .03, 1.630), (x, y - .065, 1.628), (x, y - .072, 1.600)], .009, METAL, 10); m.box((.040, .010, .010), (x, y - .03, 1.652), VCOL, col=(.55, .05, .04)); return m.object()
def slangenrek(g):
    """rvs beugel met naambord waar de spiraalkabels doorheen lopen"""
    m = M('slangenrek'); y = 2.605; C = afgerond([(-.52, y, 1.09), (-.52, y, 2.02), (.52, y, 2.02), (.52, y, 1.09)], .16, 14); N = Net(); buis(N, C, .024, CHROME, 16); erin(m, N, 'beugel'); P = Plat((0, y - .020, 1.845), (1, 0, 0), (0, 0, 1)); N = Net(); kubus(N, P, .94, .285, .016, .005, PAINT, 0, 0, 0, rc=.030); erin(m, N, 'bak'); c = Cabine(P); R = rr(.90, .245, .020); c.v(R, BORD, .0175, S=P, diep=.002, stap=(.2, .2), uv=bord('rek', -.45, .45, -.1225, .1225), col=(1, .5, 1)); c.v(sbox(-.45, -.12, .45, .12), BLACK, 0., S=A.Lap(lambda u, v: np.column_stack([u, np.full(np.shape(u), y - .018), v + 1.845]), -1.), wanden=False); c.klaar(m); m.box((1.00, .05, .012), (0, y, 1.700), CHROME, bevel=.003); return m.object()
def klepbord(g, y=-.80):
    """spatlap over de hele breedte met eigen tekst en lampjes erboven"""
    m = M('klepbord'); P = A.vlakA(y - .012); c = Cabine(P); V = rond(sbox(-1.25, .045, 1.25, .345), .008); c.v(V, RUBBER, 0., diep=.010, rnd=.002, stap=(.3, .2)); c.v(krimp(V, .012), BORD, .0012, diep=.001, stap=(.3, .3), uv=bord('klepbord', -1.238, 1.238, .057, .333), col=(1, .5, 1)); c.klaar(m); m.vak = VAK['beugel']; m.box((2.52, .030, .030), (0, y - .004, .352), CHROME, bevel=.005); m.vak = 0
    for i in range(7): x = (i - 3) * .375; m.box((.050, .018, .010), (x, y - .026, .345), PLET, bevel=.003, col=ROOD)
    return m.object()
def achterbumper(g):
    """Noorse achterbumper: twee lampenbakken met 2x4 blokken, in het midden een kist met de kentekenplaat"""
    m = M('achterbumper'); y1 = -1.020
    for sg in (1, -1):
        prof = [(-.600, .900), (-.800, .872), (-.990, .800), (y1, .775), (y1, .400), (-.985, .372), (-.560, .372), (-.560, .40)]; N = Net(); x0, x1 = .475, 1.262; q = afgerond(prof + prof[:1], .014, 4)[:-1]; X = [x0, x0 + .004, x1 - .030, x1 - .014, x1 - .004, x1]; I = np.array([0, 0, 0, .004, .014, .030]); c_ = np.array([-.80, .62])
        G = np.array([np.column_stack([np.full(len(q), sg * x), q + (c_ - q) / np.linalg.norm(c_ - q, axis=1, keepdims=True) * i]) for x, i in zip(X, I)]); raster(N, G, PAINT, 40, rond_j=True, flip=sg > 0); raster(N, np.stack([G[-1], np.concatenate([G[-1].mean(0)[None]] * len(q))]), PAINT, 40, rond_j=True, flip=sg > 0); erin(m, N, 'bak')
        P = Plat((sg * .880, y1, .570), (1, 0, 0), (0, 0, 1)); N = Net(); kubus(N, P, .470, .262, .010, .004, BLACK, 0, 0, 0, rc=.018)
        for i in range(4):
            buiten = (i == 3) if sg > 0 else (i == 0); N2 = Net(); blok(N2, P, (i - 1.5) * .110, .058, 'k' if buiten else 'a', .100, .100, .008); blok(N2, P, (i - 1.5) * .110, -.058, 'r', .100, .100, .008)
            if sg < 0:
                for j in range(len(N2.m)): N2.m[j] = np.where(N2.m[j] == IND_R, IND_L, N2.m[j])
            for a_ in ('p', 'n', 'm', 'c', 't', 'k'): getattr(N, a_).extend(getattr(N2, a_))
        erin(m, N); m.box((.010, .062, .036), (sg * (x1 + .004), -.700, .700), PLET, bevel=.004, col=AMBER); m.tube([(sg * (x1 - .02), -.985, .430), (sg * (x1 + .045), -.985, .425), (sg * (x1 + .050), -.985, .455)], .011, BLACK, 8); m.lathe([(.001, -.052), (.026, -.046), (.033, -.030), (.033, -.006), (.030, 0)], (sg * (x1 + .050), -.985, .480), PLET, 20, 'Y', cap=False, col=ROOD); m.lathe([(.030, 0), (.033, .006), (.033, .030), (.026, .046), (.001, .052)], (sg * (x1 + .050), -.985, .480), PLET, 20, 'Y', cap=False, col=HELDER)
    N = Net(); K = Plat((0, -.985, .700), (1, 0, 0), (0, 0, 1)); kubus(N, K, .935, .640, .115, .008, PAINT, 0, 0, 0, rc=.012, n=4); erin(m, N, 'bak'); y2 = -1.100; c = Cabine(A.vlakA(y2)); d = rond(vh([(-.420, .425), (.420, .425), (.420, .800), (-.420, .800)]), .012); c.v(rand(d.buffer(.004), .008), BLACK, .0006, wanden=False); A.klaar(c, m); c = Cabine(A.vlakA(y2)); c.v(krimp(d, .004), PAINT, .004, diep=.006, rnd=.003, stap=(.3, .3)); A.klaar(c, m, 'bak')
    c = Cabine(A.vlakB(1.0205)); c.v(rond(sbox(-.460, -1.092, .460, -.50), .008), TRAAN, 0., diep=.008, rnd=.002, stap=(.3, .3)); A.klaar(c, m, 'dek'); m.box((.56, .010, .150), (0, y2 - .006, .635), GLANS, bevel=.004); m.quad((0, y2 - .0125, .625), .52, .11, PLATE); [m.box((.060, .016, .012), (x, y2 - .016, .702), BLACK, bevel=.003) for x in (-.14, .14)]; [m.box((.046, .012, .003), (x, y2 - .018, .6945), WIT_L) for x in (-.14, .14)]
    for sg in (1, -1):   # rvs sluitingen
        P = Plat((sg * .352, y2 - .003, .640), (1, 0, 0), (0, 0, 1)); N = Net(); kubus(N, P, .088, .155, .008, .004, CHROME, 0, 0, 0, rc=.014); kubus(N, P, .062, .122, .003, .0015, METAL, 0, 0, .007, rc=.010); kubus(N, P, .046, .070, .010, .004, CHROME, 0, -.018, .008, rc=.008); draai(N, [(.012, 0), (.012, .010), (.008, .012), (.0001, .012)], (sg * .352, y2 - .011, .685), (0, -1, 0), CHROME, 20); erin(m, N)
    return m.object()

# ---------- achter de voorruit ----------
def platen(g):
    """drie naamplaten onderaan de voorruit"""
    S = g['S']; uit = []
    for i, x in ((1, 0.), (2, .62), (3, -.62)):
        m = M(f'plaat{i}'); z = 2.212; y = float(S.P([[abs(x), z]])[0][1]) - .058; h = math.atan(2 * .11 * x); U = np.array([-math.cos(h), math.sin(h), 0]); P = Plat((x, y, z), U, (0, -.20, 1)); c = Cabine(P); R = rr(.52, .11, .008); c.v(R, BORD, .001, S=P, diep=.002, stap=(.3, .3), uv=bord(f'plaat{i}', -.26, .26, -.055, .055)); c.v(R, WHITE, -.001, S=Achter(P, -.001), wanden=False, stap=(.3, .3)); c.klaar(m); uit.append(m.object())
    return uit
def franje(g):
    """schulprand van pluche met draadjes, boven in de ruiten"""
    m = M('franje'); S = g['S']; zt = 2.945; U = float(S.u_x(1.02, 2.9)); n = 9; u = np.linspace(-U, U, n * 14 + 1); t = (u + U) / (2 * U) * n; b = np.sin(np.pi * (t % 1)); b[-1] = 0; V = np.linspace(0, 1, 7); rij = []
    for v in V: z = zt - v * (.058 + .050 * b); q = np.column_stack([u, np.clip(z, 2.6, 3.0)]); rij.append(np.column_stack([(S.P(q) - S.H(q) * (.060 + .010 * np.sin(t * 2 * np.pi * 3)[:, None] * v))[:, :2], z]))
    N = Net(); raster(N, np.array(rij), STOF2, 60); L_ = rij[-1]; k = 6; a = np.repeat(np.arange(len(u) - 1), k); w = np.tile((np.arange(k) + .5) / k, len(u) - 1)[:, None]; A_ = L_[a] * (1 - w) + L_[a + 1] * w; dx = (L_[a + 1] - L_[a]) / k * .34; T_ = np.stack([A_ - dx, A_ + dx, A_ + [0, 0, -.024]], 1); nn = np.repeat(norm(np.cross(T_[:, 1] - T_[:, 0], T_[:, 2] - T_[:, 0]))[:, None], 3, 1); N.bij(T_, nn, STOF2, (1.18, 1.18, 1.18) if False else (1., 1., 1.)); q = rij[-1] + [0, 0, .004]; veeg(N, q, cirkel(.0045, 5), STOF2, prof_dicht=True, col=(.8, .8, .8)); erin(m, N, 'koord'); return m.object()
def gordijn(g):
    """opengeschoven gordijnen in de hoeken van de voorruit"""
    m = M('gordijn'); S = g['S']; N = Net()
    for sg in (1, -1):
        n = 90; t = np.linspace(0, 1, n); Z = np.linspace(2.945, 2.06, 26); rij = []
        for z in Z:
            taille = 1 - .42 * math.exp(-((z - 2.36) / .16) ** 2); u0, u1 = float(S.u_y(4.60, z)), float(S.u_y(4.60, z)) - .30 * taille; u = u0 + (u1 - u0) * t; q = np.column_stack([sg * u, np.full(n, z)]); rij.append(np.column_stack([(S.P(q) - S.H(q) * (.085 + .026 * np.sin(t * 2 * np.pi * 7 + .4 * math.sin(z * 6)))[:, None])[:, :2], np.full(n, z)]))
        raster(N, np.array(rij), STOF2, 70, flip=sg < 0); i = np.argmin(np.abs(Z - 2.36)); R = rij[i]; veeg(N, R[::3], [(-.004, -.016), (.004, -.016), (.004, .016), (-.004, .016)], STOF2, op=(0, 0, 1), prof_dicht=True, col=(.55, .55, .55))
    erin(m, N, 'koord'); return m.object()
def vaantjes(g):
    """drie puntvaantjes aan een koordje boven in de voorruit"""
    uit = []; S = g['S']
    for i, x in ((1, .62), (2, .80), (3, -.80)):
        m = M(f'vaan{i}'); z = 2.735; y = float(S.P([[abs(x), z]])[0][1]) - .085; P = Plat((x, y, z), (-1, .1 * np.sign(x), 0), (0, 0, 1)); w, h = .100, .150; V = vh([(-w / 2, h / 2), (-w / 2, -h * .22), (0, -h / 2), (w / 2, -h * .22), (w / 2, h / 2)]); c = Cabine(P); c.v(V, BORD, .001, S=P, wanden=False, stap=(.2, .2), uv=bord(f'vaan{i}', -w / 2, w / 2, -h / 2, h / 2), col=(1, .5, 1)); c.v(V, BORD, .001, S=Achter(P, -.001), wanden=False, stap=(.2, .2), uv=bord(f'vaan{i}', -w / 2, w / 2, -h / 2, h / 2, True), col=(1, .5, 1)); c.klaar(m); m.tube([(x - w / 2, y, z + h / 2), (x, y, z + h / 2 + .065), (x + w / 2, y, z + h / 2)], .0022, VCOL, 5, col=(.75, .60, .15)); m.tube([(x - w / 2 - .006, y, z + h / 2), (x + w / 2 + .006, y, z + h / 2)], .0035, VCOL, 6, col=(.75, .60, .15)); uit.append(m.object())
    return uit
def dobbel(g):
    """pluche dobbelstenen"""
    m = M('dobbel'); S = g['S']; x, zt = .40, 2.93; y = float(S.P([[x, 2.7]])[0][1]) - .13
    for i, (dx, z, rz, rx) in enumerate(((-.045, 2.700, .5, .15), (.045, 2.655, -.35, -.10))):
        a = .036; m.vak = VAK['vaan']; m.box((2 * a, 2 * a, 2 * a), (x + dx, y, z), STOF2, rot=(rx, .08, rz), bevel=.012, seg=4); m.vak = 0; Rm = (Matrix.Translation((x + dx, y, z)) @ Matrix.Rotation(rz, 4, 'Z') @ Matrix.Rotation(.08, 4, 'Y') @ Matrix.Rotation(rx, 4, 'X')); St = {1: [(0, 0)], 2: [(-1, -1), (1, 1)], 3: [(-1, -1), (0, 0), (1, 1)], 4: [(-1, -1), (1, 1), (-1, 1), (1, -1)], 5: [(-1, -1), (1, 1), (-1, 1), (1, -1), (0, 0)], 6: [(-1, -1), (-1, 0), (-1, 1), (1, -1), (1, 0), (1, 1)]}
        for as_, sg, k in ((0, 1, 1), (0, -1, 6), (1, 1, 3 + i), (1, -1, 4 - i), (2, 1, 5), (2, -1, 2)):
            for u, v in St[k]: p = [0, 0, 0]; p[as_] = sg * (a + .0008); p[(as_ + 1) % 3] = u * .017; p[(as_ + 2) % 3] = v * .017; e = [0, 0, 0]; e[as_] = sg; N = Net(); W = Rm @ Vector(p); D = (Rm.to_3x3() @ Vector(e)); draai(N, [(.0065, -.002), (.0055, .0010), (.0001, .0016)], tuple(W), tuple(D), WHITE, 12); erin(m, N)
        m.tube([(x + dx, y, z + a), (x + dx * .3, y, zt - .03), (x, y, zt)], .0024, STOF2, 5)
    return m.object()

BINNEN_ = ('platen', 'franje', 'gordijn', 'vaantjes', 'dobbel')   # achter glas
LAMPEN = dict(spot_led=spot_led, spot_klassiek=spot_klassiek, spot_vier=spot_vier, toeter=toeter, torpedo=torpedo, markeer=markeer, zwaailamp=zwaailamp)
VAST = dict(beugel_dak=beugel_dak, bak_dak=bak_dak, klep=klep, klep_led=klep_led, bumperspoiler=bumperspoiler, lobar=lobar, grillebeugel=grillebeugel, windscherm=windscherm, sidebar=sidebar, schortled=schortled, spatrand=spatrand, ladder=ladder, dakbalk=dakbalk, traandek=traandek, watertank=watertank, slangenrek=slangenrek, klepbord=klepbord, achterbumper=achterbumper, platen=platen, franje=franje, gordijn=gordijn, vaantjes=vaantjes, dobbel=dobbel)
def maten():
    """cabine van de XF, alleen de vlakken"""
    import trekker as T; st = T.MODELS['daf_xf']; return st['bouw'](M('x'), st)
def onderdelen(namen=None):
    """alle accessoires (of alleen de genoemde) als objecten"""
    g = maten(); uit = []
    for k, f in LAMPEN.items():
        if not namen or k in namen: uit.append(f())
    for k, f in VAST.items():
        if not namen or k in namen: o = f(g); uit += o if isinstance(o, list) else [o]
    return uit
def plekken(g):
    """waar de losse lampen en toeters komen: naam -> [[model, x, y, z, draai om z in graden], ...] (Blender-assen)"""
    S = g['S']; f = g['dak']; h = lambda x, y: float(f(np.array([x]), np.array([y]))[0]); yb = lambda x: float(np.interp(abs(x), [0, .5, .84, 1.0], [4.818, 4.800, 4.745, 4.58])); rij = lambda X, y, z, k: [[round(x, 4), round(y(x), 4), round(z, 4), round(-math.degrees(math.atan(k * x)), 2)] for x in X]; vf = lambda x, z, o: float(S.P([[x, z]])[0][1]) + o
    return dict(dak4=rij((-.66, -.22, .22, .66), lambda x: yb(x) + .012, 3.704, .10), dak6=rij((-.80, -.48, -.16, .16, .48, .80), lambda x: yb(x) + .012, 3.704, .10), grille4=rij((-.42, -.14, .14, .42), lambda x: 5.283 + .092 - .11 * x * x, 1.043, .14), toeters=[[sg * .90, 4.40, round(h(.90, 4.20) + .106, 4), 0.] for sg in (-1, 1)], torpedos=rij((-.88, -.44, 0, .44, .88), lambda x: vf(x, .36, -.035), .182, .2),
        markeer=[[sg * x, round(vf(x, .455, .040), 4), .440, round(-sg * math.degrees(math.atan(.25 * x)), 2)] for x in (.60,) for sg in (-1, 1)], zwaai=[[sg * .98, 3.98, round(h(.98, 3.98) - .004, 4), 0.] for sg in (-1, 1)])

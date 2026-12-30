"""Werkplaats met put waar je met een hele combinatie doorheen rijdt.
Assen: x = rechts (van de weg af), y = rijrichting, z = omhoog, meters. Het nulpunt ligt op de vloer, midden in de hal.
Maten: put 1,55 m diep (de RDW vraagt minstens 1,35 m), deuren 5 x 4,8 m. De wasstraat staat in wasstraat.py, het licht en de uitvoer in hallicht.py."""
from lib import *
import straat
from straat import St, KL

KL.update(vloer=(40, 0, (196, 198, 195)), wand=(41, 0, (228, 230, 228)), dakplaat=(42, 0, (216, 218, 218)), led=(43, 0, (255, 250, 242)), daglicht=(44, 0, (246, 250, 252)), streep=(45, 0, (250, 196, 0)), rooster=(46, 0, (150, 154, 158)), gaatjes=(47, 0, (84, 92, 100)), plint=(48, 0, (176, 176, 171)),
  pvc=(49, 0, (222, 229, 232)), wasvloer=(50, 0, (156, 158, 156)), haar=(51, 0, (24, 60, 128)), haar2=(51, 0, (30, 32, 36)), putled=(52, 0, (255, 250, 242)), putwand=(53, 0, (226, 228, 226)), gevel=(15, 1, None), band=(16, 2, None), bandkl=(16, 2, None), staalgr=(16, 0, (122, 131, 140)), kraan=(16, 0, (246, 186, 14)), leid=(16, 0, (190, 26, 30)), alu=(1, 0, (226, 228, 230)),
  dak=(6, 0, (120, 120, 118)), sein1=(4, 1, None), sein2=(4, 2, None), kart=(54, 0, (182, 142, 98)), blad=(32, 0, (190, 152, 104)), scherm2=(55, 0, (70, 130, 200)), stof=(16, 0, (120, 34, 34)), kastbl=(16, 0, (34, 92, 156)), licht=(16, 0, (206, 209, 211)), oranje2=(16, 0, (236, 96, 20)), slang=(17, 0, (40, 41, 43)), bandp=(10, 0, (236, 236, 230)), wielr=(1, 0, (204, 206, 208)))
straat.PROEF.update({1: (206, 210, 213), 2: (24, 78, 146)})
HL, HB, HH, DIK = 16., 9., 7., .15                                       # halve lengte, halve breedte, hoogte van de garage, dikte van de wand
LX, DB, DH = -4.5, 2.5, 4.8                                             # hart van de rijbaan, halve breedte en hoogte van de deur
PW, PD, PY0, PY1, TR = .475, 1.55, -8.2, 7.5, 2.6                       # put: halve breedte, diepte, begin, eind en lengte van de trap
KOLOM = [-15.84 + k * 31.68 / 6 for k in range(7)]
RAMEN = [(a + .55, b - .55, 1.15, 4.35) for a, b in list(zip(KOLOM, KOLOM[1:]))[1:5]]   # begin, eind, onder- en bovenkant van de ramen aan de wegkant

class H(St):
    def vlak(s, kl, o, u, v, stap=.5, gaten=(), extra_u=(), extra_v=(), f=1.):
        """rechthoek vanaf o langs u en v (vectoren in meters), normaal = u x v, met gaten [(u0, u1, v0, v1)] en een fijn raster zodat licht en schaduw er netjes op vallen"""
        o, u, v = map(np.array, (o, u, v)); lu, lv = np.linalg.norm(u), np.linalg.norm(v); eu, ev = u / lu, v / lv
        def lijst(l, G, ex):
            K = sorted({0., float(l), *[min(l, max(0., g)) for g in G], *[e for e in ex if 0 < e < l]}); R = []
            for a, b in zip(K, K[1:]):
                n = max(1, math.ceil((b - a) / stap - 1e-6)); R += [a + (b - a) * i / n for i in range(n)]
            return R + [float(l)]
        U = lijst(lu, [g for q in gaten for g in q[:2]], extra_u); V = lijst(lv, [g for q in gaten for g in q[2:]], extra_v); rows = [[tuple(o + eu * a + ev * b) for a in U] for b in V]; m = VCOL; c = s.kl(kl, f)
        def soort(i, j): a, b = (U[j] + U[j + 1]) / 2, (V[i] + V[i + 1]) / 2; return None if any(q[0] < a < q[1] and q[2] < b < q[3] for q in gaten) else m
        return s.grid(rows, soort, col=c)
    def wand(s, binnen, buiten, vast, as_, a0, a1, z0, z1, kant, gaten=(), dik=DIK, zb=None, stap=.5, dag=None):
        """muur op x = vast (as_ 'x') of y = vast ('y'), van a0 tot a1 en z0 tot z1; kant = +1 of -1: waar de binnenkant heen wijst. gaten: [(a, a, z, z)]. zb: hoogte van de buitenkant"""
        P = (lambda a, z, d: (vast - kant * d, a, z)) if as_ == 'x' else (lambda a, z, d: (a, vast - kant * d, z)); e = lambda: (0, 1, 0) if as_ == 'x' else (1, 0, 0); voor = (kant > 0) == (as_ == 'x')   # u x v wijst naar binnen
        for kl, d, om, top in ((binnen, 0, False, z1), (buiten, dik, True, zb or z1)):
            if not kl: continue
            r = voor != om; L = a1 - a0; ax = np.array(e(), float)
            if r: s.vlak(kl, P(a0, z0, d), ax * L, (0, 0, top - z0), stap if not om else 2., [(g[0] - a0, g[1] - a0, g[2] - z0, g[3] - z0) for g in gaten])
            else: s.vlak(kl, P(a1, z0, d), -ax * L, (0, 0, top - z0), stap if not om else 2., [(a1 - g[1], a1 - g[0], g[2] - z0, g[3] - z0) for g in gaten])
        for a, b, c, d in gaten:                                          # dagkanten
            k = dag or 'licht'; ring = [(a, c), (b, c), (b, d), (a, d)]
            for (p, q), (r_, t) in zip(ring, ring[1:] + ring[:1]):
                if q <= z0 + .01 and t <= z0 + .01: continue
                Q4 = [P(p, q, 0), P(r_, t, 0), P(r_, t, dik), P(p, q, dik)]; s.poly(Q4 if not voor else Q4[::-1], VCOL, s.kl(k))
    def ibalk(s, kl, a, b, h, w, tf=.014, tw=.010, om=0):
        """stalen H- of I-balk van a naar b langs een van de assen; h = hoogte, w = breedte van de flens; om = 1: een kwartslag gedraaid"""
        d = [abs(q - p) for p, q in zip(a, b)]; ax = d.index(max(d)); pr = [(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, -h / 2 + tf), (tw / 2, -h / 2 + tf), (tw / 2, h / 2 - tf), (w / 2, h / 2 - tf), (w / 2, h / 2), (-w / 2, h / 2), (-w / 2, h / 2 - tf), (-tw / 2, h / 2 - tf), (-tw / 2, -h / 2 + tf), (-w / 2, -h / 2 + tf)]
        if om: pr = [(q, p) for p, q in pr]
        n = max(1, round(max(d) / 1.2)); lo, hi = sorted((a[ax], b[ax]))
        for i in range(n):
            x0, x1 = lo + (hi - lo) * i / n, lo + (hi - lo) * (i + 1) / n
            if ax == 0: s.extrude([(a[1] + p, a[2] + q) for p, q in pr], x0, x1, VCOL, s.kl(kl), 'X')
            elif ax == 1: s.extrude([(a[0] + p, a[2] + q) for p, q in pr], x0, x1, VCOL, s.kl(kl), 'Y')
            else: s.extrude([(a[0] + p, a[1] + q) for p, q in pr], x0, x1, VCOL, s.kl(kl), 'Z')
    def zet(s, f, x, y, z=0., hoek=0., sch=1., spiegel=False):
        """onderdeel f(s) maken rond het nulpunt en dan op zijn plek draaien (hoek in graden, tegen de klok in; 0 = voorkant naar +y)"""
        n = len(s.b.verts); f(s); s.b.verts.ensure_lookup_table(); mx = Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(hoek), 4, 'Z') @ Matrix.Diagonal((-sch if spiegel else sch, sch, sch, 1))
        V = s.b.verts[n:]; [setattr(v, 'co', mx @ v.co) for v in V]
        if spiegel: bmesh.ops.reverse_faces(s.b, faces=list({q for v in V for q in v.link_faces}))

# ---------- gereedschap en inrichting (nulpunt op de vloer, voorkant naar +y) ----------
def ladeblok(m, b, d, h, z0, n, kl='rood', greep='alu'):
    m.blok(kl, (b, d, h), (0, 0, z0 + h / 2), bevel=.006); hs = [1.] * (n - 2) + [1.5, 1.7]; t = sum(hs); z = z0 + h - .012; y = d / 2
    for q in hs:
        w = (h - .024) * q / t; m.blok(kl, (b - .03, .010, w - .010), (0, y + .004, z - w / 2), bevel=.003, f=1.08); m.blok(greep, (b - .10, .016, .014), (0, y + .013, z - .014), bevel=.004); z -= w
def wieltje(m, x, y, r=.055, vork='staal'):
    m.draai('rubber', [(r * .35, -.016), (r * .92, -.016), (r, -.010), (r, .010), (r * .92, .016), (r * .35, .016)], (x, y, r), 14, 'X', cap=True); m.blok(vork, (.044, .050, .012), (x, y, r * 2 + .012), bevel=0)
    for q in (-1, 1): m.blok(vork, (.004, .040, r * 1.2), (x + q * .022, y, r * 1.5), bevel=0)
def gereedschapswagen(m, kl='rood'):
    ladeblok(m, .76, .46, .78, .15, 7, kl); [wieltje(m, x, y) for x in (-.30, .30) for y in (-.16, .16)]; m.blok('zwart', (.80, .50, .035), (0, 0, .948), bevel=.010); m.blok('rubber', (.72, .42, .006), (0, 0, .967), bevel=0)
    m.buis('staal', [(-.38, -.15, .86), (-.47, -.15, .88), (-.47, .15, .88), (-.38, .15, .86)], .012, 8); steek(m, -.18, .04, .972, 20); steek(m, -.05, -.02, .972, -35); dopsleutel(m, .16, .02, .972, 60); m.draai('oranje', [(.030, 0), (.030, .13), (.012, .15), (.012, .19)], (.28, -.12, .97), 12)
def steek(m, x, y, z, hoek, l=.22, kl='rvs'):
    """steeksleutel, plat neergelegd"""
    c, s = math.cos(math.radians(hoek)), math.sin(math.radians(hoek)); m.blok(kl, (l * .8, .013, .006), (x, y, z + .004), (0, 0, math.radians(hoek)), .002)
    for q, r in ((-1, .017), (1, .020)): m.draai(kl, [(r * .55, 0), (r, 0), (r, .008), (r * .55, .008)], (x + c * q * l * .44, y + s * q * l * .44, z), 12)
def dopsleutel(m, x, y, z, hoek):
    c, s = math.cos(math.radians(hoek)), math.sin(math.radians(hoek)); m.buis('rvs', [(x - c * .10, y - s * .10, z + .012), (x + c * .10, y + s * .10, z + .012)], .007, 8); m.buis('zwart', [(x - c * .11, y - s * .11, z + .012), (x - c * .04, y - s * .04, z + .012)], .013, 8); m.draai('rvs', [(.020, 0), (.020, .034), (.012, .036)], (x + c * .10, y + s * .10, z), 12)
def bankschroef(m, x, y, z):
    m.blok('kastbl', (.16, .20, .03), (x, y, z + .015), bevel=.006); m.blok('kastbl', (.09, .16, .09), (x, y, z + .07), bevel=.012); m.blok('kastbl', (.13, .055, .07), (x, y + .045, z + .135), bevel=.008); m.blok('kastbl', (.13, .055, .07), (x, y + .125, z + .135), bevel=.008); m.blok('staal', (.12, .010, .035), (x, y + .076, z + .155), bevel=0); m.blok('staal', (.12, .010, .035), (x, y + .092, z + .155), bevel=0)
    m.buis('staal', [(x, y + .10, z + .085), (x, y + .26, z + .085)], .012, 8); m.buis('staal', [(x - .10, y + .25, z + .085), (x + .10, y + .25, z + .085)], .006, 6)
def remschijf(m, x, y, z): m.draai('staal', [(.10, 0), (.215, 0), (.215, .016), (.100, .016), (.100, .052), (.085, .060), (.060, .060), (.060, .020)], (x, y, z), 24)
def doos(m, x, y, z, b, d, h, hoek=0., kl='kart', f=1.): m.blok(kl, (b, d, h), (x, y, z + h / 2), (0, 0, math.radians(hoek)), .004, f=f); kl == 'kart' and m.blok('papier', (b * .9, .002, .001 + h * .001), (x, y, z + h), (0, 0, math.radians(hoek)), 0)
def filter_(m, x, y, z, r=.055, h=.20, kl='wit'): m.draai(kl, [(r * .9, 0), (r, .008), (r, h * .80), (r * .82, h * .93), (r * .5, h)], (x, y, z), 16, cap=True); m.draai('kastbl', [(r + .001, h * .30), (r + .001, h * .62)], (x, y, z), 16)
def kan(m, x, y, z, kl='zwart', hoek=0): c = math.radians(hoek); m.blok(kl, (.19, .13, .25), (x, y, z + .125), (0, 0, c), .022, 2); m.blok(kl, (.10, .03, .03), (x, y, z + .275), (0, 0, c), .010); m.draai('rood', [(.024, 0), (.024, .03), (0, .03)], (x + math.cos(c) * .065, y + math.sin(c) * .065, z + .25), 10)
def werkbank(m, l=3., spul=1):
    m.blok('blad', (l, .76, .048), (0, 0, .886), bevel=.004)
    for x in (-l / 2 + .05, l / 2 - .05): m.blok('kastbl', (.05, .70, .84), (x, 0, .44), bevel=.004)
    m.blok('kastbl', (l - .1, .03, .10), (0, -.33, .80), bevel=0); m.blok('kastbl', (l - .1, .60, .025), (0, -.02, .20), bevel=0); m.zet(lambda q: ladeblok(q, .58, .62, .62, .22, 5, 'kastbl'), l / 2 - .40, .02)
    m.zet(lambda q: ladeblok(q, .58, .62, .62, .22, 4, 'kastbl'), -l / 2 + .40, .02)
    for x, f, k in ((-.30, 1, 'kart'), (.05, .9, 'kart'), (.34, 1.1, 'grijs')): doos(m, x, -.05, .215, .30, .36, .22 + .1 * (f < 1), 4 * f, 'kart' if k == 'kart' else 'antra', f)
    z = .912; bankschroef(m, -l / 2 + .34, .20, z); remschijf(m, -.42, -.05, z); filter_(m, .02, .10, z); filter_(m, .14, .16, z); filter_(m, .10, .02, z, .048, .16, 'geel'); kan(m, .52, -.18, z, 'zwart', 12); kan(m, .76, -.20, z, 'blauw', -8); steek(m, .42, .20, z, 15, .30); steek(m, .50, .13, z, -8, .24); dopsleutel(m, .80, .16, z, 100); doos(m, 1.12, -.12, z, .32, .24, .15, 6); m.blok('stof', (.26, .20, .012), (-.12, .24, z + .006), (0, 0, .5), .004)
    if spul: m.draai('rood', [(.13, 0), (.13, .02), (.02, .05), (.02, .30), (.05, .33), (.10, .36), (.10, .39), (0, .42)], (l / 2 - .30, .12, z), 16)
def gaatjesbord(m, l=2.8):
    """gereedschapsbord aan de muur; y = 0 is het bord, voorkant naar +y"""
    m.blok('gaatjes', (l, .018, 1.05), (0, .009, 0), bevel=0); m.blok('licht', (l + .05, .024, .03), (0, .012, .54), bevel=0); m.blok('licht', (l + .05, .024, .03), (0, .012, -.54), bevel=0); y = .034; x = -l / 2 + .14
    for i in range(9):                                                   # ringsleutels van groot naar klein
        h = .40 - i * .028; m.blok('rvs', (.016, .006, h), (x, y, .46 - h / 2), bevel=.002); [m.draai('rvs', [(r * .55, -.004), (r, -.004), (r, .004), (r * .55, .004)], (x, y, .46 - q), 12, 'Y') for q, r in ((0, .021 - i * .001), (h, .023 - i * .0012))]; x += .088
    for i, k in enumerate(('rood', 'rood', 'geel', 'geel', 'rood', 'zwart')): m.draai(k, [(.006, 0), (.015, .006), (.017, .05), (.014, .10), (.008, .115)], (x + .02, y + .012, .30), 10); m.buis('rvs', [(x + .02, y + .012, .30), (x + .02, y + .012, .14 - i * .012)], .0045, 6); x += .075
    for i in range(3): m.buis('blad', [(x + .07, y + .012, .34), (x + .07, y + .012, .02)], .013, 8); m.blok('staal', (.13 - .02 * i, .040, .042), (x + .07, y + .012, .36), bevel=.006); x += .19
    for i in range(4): m.zet(lambda q: (q.blok('rvs', (.010, .010, .17), (-.012, 0, .02), (0, .16, 0), .002), q.blok('rvs', (.010, .010, .17), (.012, 0, .02), (0, -.16, 0), .002), q.blok('rood', (.018, .018, .10), (-.030, 0, -.11), (0, .16, 0), .006), q.blok('rood', (.018, .018, .10), (.030, 0, -.11), (0, -.16, 0), .006)), -l / 2 + .22 + i * .17, y + .010, -.20)
    m.draai('zwart', [(.10, -.02), (.115, -.02), (.115, .02), (.10, .02)], (.30, y + .02, -.22), 20, 'Y'); m.draai('oranje', [(.075, -.015), (.092, -.015), (.092, .015), (.075, .015)], (.56, y + .02, -.24), 18, 'Y'); m.blok('geel', (.20, .05, .14), (.90, y + .02, -.22), bevel=.012); m.blok('zwart', (.24, .012, .30), (1.18, y, -.26), bevel=.004)
def vat(m, kl='kastbl', z=0.): m.draai(kl, [(.265, 0), (.290, .012), (.290, .28), (.300, .292), (.300, .306), (.290, .318), (.290, .57), (.300, .582), (.300, .596), (.290, .608), (.290, .868), (.284, .880), (.268, .880), (.268, .862), (0, .862)], (0, 0, z), 28); m.draai('staal', [(.028, 0), (.028, .018), (0, .018)], (.17, .06, z + .862), 10); m.blok('papier', (.24, .001, .18), (0, .2905, z + .45), bevel=0)
def vatpomp(m): m.buis('staal', [(0, 0, .86), (0, 0, 1.25)], .022, 8); m.draai('leid', [(.05, 0), (.06, .02), (.06, .22), (.04, .25)], (0, 0, 1.22), 14, cap=True); m.buis('slang', [(.05, 0, 1.36), (.20, .05, 1.40), (.32, .08, 1.10), (.31, .10, .60), (.22, .14, .90)], .013, 7)
def haspel(m, kl='rood'):
    """slanghaspel aan de muur; y = 0 is de muur"""
    m.blok('zwart', (.10, .02, .34), (0, .01, 0), bevel=.004); m.blok(kl, (.05, .30, .05), (0, .16, .12), bevel=.006); m.draai(kl, [(0, -.105), (.235, -.105), (.245, -.098), (.235, -.092), (.10, -.092), (.10, .092), (.235, .092), (.245, .098), (.235, .105), (0, .105)], (0, .24, 0), 26, 'X'); [m.draai('slang', [(.13 + .025 * k, -.088 + i * .0252), (.155 + .025 * k, -.0754 + i * .0252), (.13 + .025 * k, -.0628 + i * .0252)], (0, .24, 0), 22, 'X') for k in (2,) for i in range(7)]
    m.buis('slang', [(0, .42, -.03), (0, .435, -.30), (.01, .43, -.75), (0, .43, -1.02)], .013, 7); m.blok('zwart', (.035, .05, .14), (0, .43, -1.09), bevel=.008); m.buis('rvs', [(0, .43, -1.16), (0, .45, -1.24)], .008, 6)
def blusser(m): m.draai('leid', [(.05, 0), (.078, .012), (.080, .40), (.066, .455), (.030, .485), (.022, .52)], (0, .10, 0), 18); m.blok('zwart', (.035, .15, .025), (0, .13, .55), bevel=.006); m.buis('slang', [(.03, .11, .53), (.095, .12, .50), (.10, .12, .20)], .010, 7); m.blok('leid', (.20, .004, .20), (0, .004, 1.05), bevel=0); m.blok('papier', (.05, .006, .12), (0, .005, 1.05), bevel=0); m.draai('papier', [(.078, .16), (.0785, .16), (.0808, .16), (.0808, .32)], (0, .10, 0), 18)
def kast(m, b, h, d, kl='licht'): m.blok(kl, (b, d, h), (0, d / 2, h / 2), bevel=.006); [m.blok(kl, (b / 2 - .012, .008, h - .03), (q * b / 4, d + .003, h / 2), bevel=.003, f=1.05) for q in (-1, 1)]; m.blok('zwart', (.02, .02, .12), (.04, d + .014, h * .55), bevel=.004)
def stelling(m, l=2.7, d=1.05, h=4.0):
    """palletstelling met dozen en vaten"""
    for x in (-l / 2, l / 2):
        for y in (-d / 2 + .05, d / 2 - .05): m.blok('kastbl', (.09, .075, h), (x, y, h / 2), bevel=.004); m.blok('kastbl', (.13, .11, .008), (x, y, .004), bevel=0)
        for k in range(5): z = .25 + k * .75; m.staaf('kastbl', (x, -d / 2 + .06, z), (x, d / 2 - .06, z + .62), .03, .03, 0)
    r = np.random.default_rng(7)
    for i, z in enumerate((1.45, 2.65, 3.85)):
        for y in (-d / 2 + .05, d / 2 - .05): m.blok('oranje2', (l - .09, .045, .11), (0, y, z - .06), bevel=.006)
        m.blok('rooster', (l - .1, d - .12, .02), (0, 0, z + .004), bevel=0)
        if i == 2: continue
        for k in range(3):
            x = -l / 2 + .48 + k * .86; m.blok('blad', (.80, .98, .10), (x, 0, z + .066), bevel=0, f=.8); zz = z + .118; n = 2 + int(r.integers(0, 2))
            for q in range(n):
                hh = .20 + .10 * r.random()
                for a in (-.2, .2):
                    for b in (-.24, .24): doos(m, x + a, b, zz, .37, .45, hh - .006, float(r.normal(0, 1.5)), 'kart', .86 + .28 * r.random())
                zz += hh
    for k, c in enumerate(('kastbl', 'zwart', 'leid')): m.zet(lambda q: vat(q, c), -l / 2 + .50 + k * .84, .02, .10); m.blok('blad', (.78, .92, .10), (-l / 2 + .50 + k * .84, .02, .05), bevel=0, f=.8)
def kolomlift(m):
    """verrijdbare kolom waarmee je een truck aan zijn wielen optilt; vork naar +y"""
    m.blok('kraan', (.34, .30, 2.55), (0, -.30, 1.35), bevel=.014, seg=2); m.blok('zwart', (.18, .012, 2.35), (0, -.148, 1.38), bevel=0); [m.blok('kraan', (.12, 1.15, .12), (q * .36, .12, .10), bevel=.010) for q in (-1, 1)]; m.blok('kraan', (.90, .34, .16), (0, -.34, .10), bevel=.010); [wieltje(m, q * .36, .62, .06) for q in (-1, 1)]; m.draai('rubber', [(.05, -.03), (.115, -.03), (.125, 0), (.115, .03), (.05, .03)], (0, -.62, .125), 16, 'X', cap=True)
    m.blok('antra', (.30, .20, .42), (0, -.54, 1.15), bevel=.012); m.blok('scherm2', (.12, .006, .08), (0, -.643, 1.27), bevel=0); m.draai('leid', [(.026, 0), (.026, .02), (0, .024)], (.09, -.64, 1.12), 12, 'Y'); m.buis('staal', [(-.16, -.46, 1.55), (-.16, -.66, 1.58), (.16, -.66, 1.58), (.16, -.46, 1.55)], .015, 8); [m.blok('streep', (.35, .005, .12), (0, -.452, z), bevel=0) for z in (.34, 2.45)]
def vork(m): [m.blok('kraan', (.10, .62, .07), (q * .27, .18, 0), bevel=.008) for q in (-1, 1)]; m.blok('kraan', (.66, .05, .30), (0, -.13, .08), bevel=.008)
def krik(m):
    m.blok('leid', (.30, .86, .10), (0, 0, .12), bevel=.02, seg=2); [m.blok('leid', (.03, .90, .16), (q * .165, 0, .13), bevel=.008) for q in (-1, 1)]; m.staaf('leid', (0, -.20, .16), (0, .30, .30), .12, .08, .012); m.draai('zwart', [(.07, 0), (.075, .02), (.06, .035)], (0, .33, .30), 16, cap=True); [m.draai('staal', [(.03, -.03), (.06, -.03), (.06, .03), (.03, .03)], (q * .20, y, .06), 14, 'X', cap=True) for q in (-1, 1) for y in (-.36, .38)]; m.buis('staal', [(0, -.36, .20), (0, -.98, .92)], .018, 8); m.buis('rubber', [(0, -.92, .85), (0, -1.02, .965)], .024, 8)
def bok(m):
    for a in (45, 135, 225, 315): c, s = math.cos(math.radians(a)), math.sin(math.radians(a)); m.buis('leid', [(c * .20, s * .20, .01), (c * .05, s * .05, .36)], .016, 7); m.blok('leid', (.07, .07, .008), (c * .20, s * .20, .006), (0, 0, math.radians(a)), 0)
    m.buis('leid', [(0, 0, .30), (0, 0, .42)], .040, 12); m.buis('staal', [(0, 0, .30), (0, 0, .54)], .026, 12); m.blok('staal', (.12, .06, .03), (0, 0, .55), bevel=.008)
def truckwiel(m):
    """los wiel, plat op zijn kant"""
    m.draai('rubber', [(.30, .02), (.40, 0), (.49, .025), (.522, .06), (.522, .225), (.49, .26), (.40, .285), (.30, .265)], seg=36); m.draai('wielr', [(.30, .02), (.292, .06), (.272, .10), (.262, .235), (.300, .265)], seg=30); m.draai('wielr', [(.268, .12), (.20, .150), (.165, .160), (.142, .160), (.142, .10)], seg=30)
    for i in range(10): a = i * math.pi / 5; m.draai('staal', [(.015, 0), (.015, .022), (.010, .026), (0, .026)], (math.cos(a) * .168, math.sin(a) * .168, .158), 6)
def kegel(m): m.blok('zwart', (.36, .36, .03), (0, 0, .015), bevel=.010); m.draai('oranje', [(.135, .03), (.105, .19)], seg=20); m.draai('bandp', [(.106, .19), (.075, .34)], seg=20); m.draai('oranje', [(.075, .34), (.030, .56), (.022, .57)], seg=20)
def meetkar(m):
    """kar met uitleescomputer"""
    m.blok('antra', (.62, .50, .05), (0, 0, .16), bevel=.01); [wieltje(m, x, y, .05) for x in (-.24, .24) for y in (-.18, .18)]; [m.blok('licht', (.04, .04, .90), (x, -.20, .62), bevel=.004) for x in (-.26, .26)]; m.blok('licht', (.60, .46, .03), (0, 0, .62), bevel=.006); m.blok('licht', (.64, .50, .035), (0, 0, 1.04), bevel=.008); m.blok('zwart', (.36, .25, .018), (0, .02, 1.066), bevel=.005); m.staaf('zwart', (0, -.10, 1.075), (0, -.18, 1.30), .36, .012, .003); m.staaf('scherm2', (0, -.093, 1.088), (0, -.168, 1.292), .33, .004, 0); m.buis('slang', [(.12, .10, .64), (.30, .28, .55), (.50, .45, .20), (.85, .80, .012), (1.5, 1.0, .012)], .010, 6); doos(m, -.08, 0, .635, .34, .28, .16, 3, 'oranje2')
def slangkop(m):
    """afzuigslang voor uitlaatgas met een ring om hem vast te pakken; nulpunt bij de rail, hangt naar beneden"""
    P = [(0, 0, 0), (.02, .02, -.5), (.03, .10, -1.5), (.02, .22, -2.4), (.0, .42, -2.72), (0, .66, -2.55), (0, .74, -2.1), (0, .76, -1.75)]; Q_ = []
    for i in range(len(P) - 1):
        for k in range(6): t = k / 6; p0, p1, p2, p3 = (np.array(P[max(0, min(len(P) - 1, i + d))]) for d in (-1, 0, 1, 2)); Q_.append(tuple(.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3)))
    m.buis('slang', Q_, .078, 14); [m.draai('slang', [(.078, -.012), (.088, 0), (.078, .012)], (Q_[i][0], Q_[i][1], Q_[i][2]), 14) for i in range(1, 20)]; m.draai('kraan', [(.082, 0), (.095, .02), (.150, .30), (.158, .32), (.150, .32), (.09, .03)], (0, .76, -1.80), 18); m.buis('staal', [(0, .76, -1.48), (0, .60, -.10)], .006, 5)
def bordes(m):
    """verrijdbaar trapje om bij de cabine te komen"""
    for x in (-.30, .30): m.staaf('alu', (x, .46, 0), (x, -.06, .96), .030, .07, .004); m.staaf('alu', (x, -.42, 0), (x, -.42, 1.90), .030, .05, .004); m.staaf('alu', (x, -.06, .96), (x, -.06, 1.90), .03, .04, .004); m.staaf('alu', (x, -.42, 1.90), (x, -.06, 1.90), .03, .04, .004)
    for i in range(4): m.blok('rooster', (.58, .20, .035), (0, .40 - i * .125, .21 + i * .22), bevel=0)
    m.blok('rooster', (.60, .40, .035), (0, -.24, .96), bevel=0)

# ---------- garage ----------
def deurkader(m, x0, x1, y, h, kant):
    """geleiders van een sectionaaldeur: staand langs de opening en daarna onder het dak door"""
    for x in (x0 - .07, x1 + .07): m.blok('staal', (.10, .07, h + .15), (x, y - kant * .06, (h + .15) / 2), bevel=0); m.blok('staal', (.06, h - .3, .07), (x, y - kant * (h / 2 + .2), h + .42), bevel=0); m.buis('staal', [(x, y - kant * .06, h + .08), (x, y - kant * .12, h + .28), (x, y - kant * .30, h + .42)], .030, 6)
    m.draai('staal', [(.035, x0 - .1), (.035, x1 + .1)], (0, y - kant * .16, h + .62), 10, 'X'); [m.draai('staalgr', [(.075, x), (.075, x + .55)], (0, y - kant * .16, h + .62), 14, 'X', cap=True) for x in (x0 + .7, x1 - 1.2)]; m.blok('kraan', (.24, .20, .34), (x1 + .26, y - kant * .16, h + .50), bevel=.01)
def schil(m, was=False):
    """wanden van buiten en binnen, deuren, dak en dakrand; de garage en de wasstraat delen deze schil"""
    ram = [] if was else RAMEN; deur = [(LX - DB, LX + DB, 0, DH), (.1, 5.1, 0, DH)]; los = [(-1.05, -.05, 0, 2.18)]; bi = None if was else 'wand'
    [m.vlak('beton', (x, y, -.004), (2 * DB, 0, 0), (0, .16, 0), 1.) for x in (LX - DB, .1) for y in (-HL - .16, HL)]
    m.wand(bi, 'gevel', -HB, 'x', -HL, HL, 1.15, HH + .1, 1, ram, zb=7.0); m.wand(None if was else 'plint', 'antra', -HB, 'x', -HL, HL, 0, 1.15, 1); m.wand(bi, 'gevel', HB, 'x', -HL, HL, 0, HH + .1, -1, [], zb=7.0)
    for k in (-1, 1): m.wand(bi, 'gevel', k * HL, 'y', -HB, HB, 0, HH + .1, -k, deur + los, zb=7.0)
    for k in (-1, 1):
        m.blok('licht', (.96, .05, 2.14), (-.55, k * (HL + .05), 1.08), bevel=.004); m.blok('rvs', (.14, .05, .03), (-.20, k * (HL + .09), 1.04), bevel=.006)
        for i in range(8): z = .30 + i * .60; m.blok('licht', (4.98, .045, .585), (2.6, k * (HL + .06), z), bevel=.006, f=.96 + .02 * (i % 2)); i == 2 and [m.blok('scherm', (.66, .052, .30), (2.6 + q * 1.0, k * (HL + .06), z), bevel=.03, seg=2) for q in (-2, -1, 0, 1, 2)]
        for x in (LX - DB - .32, LX + DB + .32): m.draai('kraan', [(.075, 0), (.075, .95), (.068, .99), (0, 1.0)], (x, k * (HL + .55), 0), 18); [m.draai('zwart', [(.076, z), (.076, z + .14)], (x, k * (HL + .55), 0), 18) for z in (.30, .58)]
    m.vlak('dak', (-HB - .1, -HL - .1, 7.32), (2 * HB + .2, 0, 0), (0, 2 * HL + .2, 0), 4.); m.blok('wit', (2.3, 25.1, .20), (0, 0, 7.42), bevel=.02); m.blok('papier', (2.2, 25.0, .10), (0, 0, 7.55), bevel=.04)
    for y, d in ((-HL - .19, 1), (HL + .19, -1)): m.blok('band', (2 * HB + .46, .08, .95), (0, y, 7.42), bevel=.008); m.blok('licht', (2 * HB + .52, .30, .05), (0, y + d * .08, 7.92), bevel=.006)
    for x, d in ((-HB - .19, 1), (HB + .19, -1)): m.blok('band', (.08, 2 * HL + .30, .95), (x, 0, 7.42), bevel=.008); m.blok('licht', (.30, 2 * HL + .52, .05), (x + d * .08, 0, 7.92), bevel=.006)
    m.blok('licht', (2.4, 1.6, 1.1), (5.5, -6, 7.9), bevel=.03); [m.draai('zwart', [(.42, 0), (.42, .06), (.05, .08)], (x, -6, 8.45), 20) for x in (5.0, 6.0)]
def garage():
    m = H('garage'); r = np.random.default_rng(3); gat = (LX - PW + HB, LX + PW + HB, PY0 + HL, PY1 + TR + HL)
    # vloer en put
    m.vlak('vloer', (-HB, -HL, 0), (2 * HB, 0, 0), (0, 2 * HL, 0), .40, [gat], [LX - 1.3 + HB, LX + 1.3 + HB, LX - .75 + HB, LX + .75 + HB], [PY0 + HL - .25, PY1 + TR + HL + .25])
    zb = lambda y: -PD if y <= PY1 else -PD + (y - PY1) / TR * PD; Y = np.linspace(PY0, PY1 + TR, 47)
    for k in (-1, 1):
        x = LX + k * PW
        for a, b in zip(Y, Y[1:]):                                       # wanden van de put in plakjes, onder de trap schuin afgesneden
            for z0, z1 in ((-.07, -.24), (-.24, -.62), (-.62, -1.10), (-1.10, -PD)):
                za, zc = max(z1, zb(a) - .25), max(z1, zb(b) - .25)
                if za >= z0 and zc >= z0: continue
                P = [(x, a, min(z0, za)), (x, b, min(z0, zc)), (x, b, z0), (x, a, z0)]; m.poly(P[::-k], VCOL, m.kl('putwand'))
        m.blok('streep', (.09, PY1 + TR - PY0 + .18, .075), (x + k * .045, (PY0 + PY1 + TR) / 2, -.0335), bevel=.004); m.blok('staal', (.035, PY1 - PY0, .06), (x - k * .018, (PY0 + PY1) / 2, -.17), bevel=0); m.buis('staal', [(x - k * .03, PY0 + .1, -.78), (x - k * .03, PY1 - .1, -.78)], .012, 6)
        for i in range(6): y = PY0 + 1.35 + i * 2.55; m.blok('zwart', (.03, 1.62, .17), (x - k * .012, y, -.42), bevel=0); m.blok('putled', (.012, 1.50, .10), (x - k * .030, y, -.42), bevel=0)
    for y in (PY0 - .045, PY1 + TR + .045): m.blok('streep', (2 * PW + .18, .09, .075), (LX, y, -.0335), bevel=.004)
    m.vlak('putwand', (LX + PW, PY0, -PD), (-2 * PW, 0, 0), (0, 0, PD - .07), .4); m.vlak('rooster', (LX - PW, PY0, -PD), (2 * PW, 0, 0), (0, PY1 - PY0 + .2, 0), .4)
    n = 8; h = PD / n; t = TR / n
    for i in range(n): z = -PD + (i + 1) * h; y = PY1 + i * t + t / 2; zak = .004 * (i == n - 1); m.blok('rooster', (2 * PW - .02, t + .03, .035), (LX, y, z - .0175 - zak), bevel=0); m.blok('streep', (2 * PW - .02, .035, .038), (LX, y - t / 2 + .004, z - .018 - zak), bevel=0)
    m.vlak('putwand', (LX - PW, PY1 + .15, -PD), (2 * PW, 0, 0), (0, TR - .15, PD - .25), .5, f=.55)
    # rode putkrik en opvangbak voor olie
    m.zet(lambda q: (q.blok('leid', (.90, .30, .20), (0, 0, -.18), bevel=.02, seg=2), [q.blok('leid', (.10, .36, .16), (s * .43, 0, -.14), bevel=.01) for s in (-1, 1)], [q.draai('zwart', [(.055, 0), (.060, .02), (.060, .05), (.045, .07)], (s * .20, 0, -.085), 16, cap=True) for s in (-1, 1)], q.blok('papier', (.30, .003, .10), (.05, .152, -.19), bevel=0), q.buis('leid', [(.10 + .03 * math.sin(i * 1.3), .20 + .035 * math.cos(i * 1.3), -.10 - i * .016) for i in range(28)], .007, 5)), LX, -2.6)
    m.zet(lambda q: (q.blok('antra', (.50, .62, .34), (0, 0, .24), bevel=.02), [wieltje(q, x, y, .035) for x in (-.19, .19) for y in (-.24, .24)], q.buis('staal', [(0, 0, .40), (0, 0, .86)], .030, 10), q.draai('staal', [(.035, .84), (.30, .98), (.31, 1.01), (.29, 1.00), (.03, .86)], seg=24)), LX + .06, -6.9, -PD)
    schil(m)
    y0, y1, z1 = 6.25, 7.25, 2.18; m.blok('licht', (.05, y1 - y0, z1), (HB - .02, (y0 + y1) / 2, z1 / 2), bevel=.004); m.blok('staalgr', (.07, y1 - y0 + .16, z1 + .06), (HB - .005, (y0 + y1) / 2, (z1 + .06) / 2), bevel=0); m.blok('rvs', (.06, .14, .03), (HB - .09, y0 + .14, 1.03), bevel=.008)
    y0, y1, z0, z1 = 8.2, 12.8, 1.0, 2.35; m.blok('staalgr', (.09, y1 - y0 + .14, z1 - z0 + .14), (HB - .02, (y0 + y1) / 2, (z0 + z1) / 2), bevel=.006); m.vlak('daglicht', (HB - .068, y1, z0), (0, y0 - y1, 0), (0, 0, z1 - z0), 1., f=.42); [m.blok('staalgr', (.04, .05, z1 - z0), (HB - .075, y0 + (y1 - y0) * q, (z0 + z1) / 2), bevel=0) for q in (.333, .667)]
    for a, b, c, d in RAMEN:                                             # kozijnen
        for y in (a, a + (b - a) / 3, a + (b - a) * 2 / 3, b): m.blok('antra', (.16, .06, d - c), (-HB - DIK / 2, y, (c + d) / 2), bevel=.004)
        for z in (c, c + 1.05, d): m.blok('antra', (.16, b - a, .06), (-HB - DIK / 2, (a + b) / 2, z), bevel=.004)
    for k in (-1, 1): deurkader(m, LX - DB, LX + DB, k * HL, DH, k); deurkader(m, .1, 5.1, k * HL, DH, k); m.blok('groen', (.42, .02, .20), (-.55, k * (HL - .012), 2.42), bevel=.004); m.blok('papier', (.14, .024, .10), (-.61, k * (HL - .012), 2.42), bevel=0)
    # dak van binnen, met een lichtstraat
    m.vlak('dakplaat', (-HB, HL, HH), (2 * HB, 0, 0), (0, -2 * HL, 0), 1.0, [(HB - 1.0, HB + 1.0, 3.6, 28.4)]); m.vlak('daglicht', (-1.0, 12.4, HH + .28), (2.0, 0, 0), (0, -24.8, 0), 1.2)
    for x, d in ((-1.0, 1), (1.0, -1)): m.vlak('wit', (x, -12.4 * d, HH), (0, 24.8 * d, 0), (0, 0, .28), 1.2); m.vlak('wit', (-x, x * 12.4, HH), (2 * x, 0, 0), (0, 0, .28), 1.2)
    for k in range(9): m.blok('alu', (2.0, .05, .06), (0, -12.4 + k * 3.1, HH + .25), bevel=0)
    # staal: kolommen, spanten en kraanbaan
    for y in KOLOM:
        for k in (-1, 1): x = k * 8.80; m.ibalk('staalgr', (x, y, 0), (x, y, 6.98), .22, .30, .015, .010, 1); m.blok('staalgr', (.42, .34, .02), (x, y, .01), bevel=0); m.blok('staalgr', (.34, .20, .02), (k * 8.50, y, 5.30), bevel=0); m.staaf('staalgr', (k * 8.6, y, 5.0), (k * 8.6, y + .001, 5.29), .24, .012, 0)
        m.ibalk('staalgr', (-8.7, y, 6.72), (8.7, y, 6.72), .45, .19, .015, .010)
        for k in (-1, 1): m.extrude([(k * 8.65, 6.50), (k * 7.45, 6.50), (k * 8.65, 5.95)], y - .006, y + .006, VCOL, m.kl('staalgr'), 'Y')
    for k in (-1, 1): m.ibalk('kraan', (k * 8.38, -15.6, 5.45), (k * 8.38, 15.6, 5.45), .27, .16); m.blok('staal', (.05, 31.0, .04), (k * 8.38, 0, 5.605), bevel=0)
    yb = 11.6; m.blok('kraan', (16.6, .34, .52), (0, yb, 5.98), bevel=.012); [m.blok('kraan', (.24, 2.2, .26), (k * 8.38, yb, 5.75), bevel=.012) for k in (-1, 1)]; m.blok('zwart', (1.2, .006, .30), (-3.0, yb - .173, 5.98), bevel=0); m.blok('papier', (.5, .008, .22), (-3.0, yb - .174, 5.98), bevel=0)
    m.zet(lambda q: (q.blok('leid', (.75, .55, .36), (0, 0, 0), bevel=.03, seg=2), q.draai('staal', [(.16, -.34), (.16, .34)], (0, 0, -.02), 18, 'X', cap=True), [q.buis('staal', [(x, 0, -.16), (x, 0, -2.05)], .006, 5) for x in (-.07, .07)], q.blok('kraan', (.24, .16, .30), (0, 0, -2.18), bevel=.03, seg=2), q.blok('streep', (.245, .165, .08), (0, 0, -2.12), bevel=0), q.buis('zwart', [(0, 0, -2.32), (0, 0, -2.42), (.05, 0, -2.50), (.06, 0, -2.58), (.0, 0, -2.65), (-.07, 0, -2.60), (-.075, 0, -2.52)], .018, 8), q.buis('slang', [(.32, 0, -.10), (.36, 0, -1.6), (.36, 0, -3.3)], .010, 6), q.blok('kraan', (.07, .06, .24), (.36, 0, -3.42), bevel=.012)), 6.2, yb, 5.55)
    # ledlampen in lijnen, luchtkanaal, leidingen, heater
    for x in (-7.35, -2.2, 3.0, 7.0):
        m.blok('licht', (.07, 31.0, .05), (x, 0, 6.33), bevel=0); [m.buis('staal', [(x, y, 6.36), (x, y, 6.52)], .004, 4) for y in KOLOM]
        for i in range(12): y = -14.6 + i * 2.655; m.blok('licht', (.17, 1.56, .055), (x, y, 6.285), bevel=.012); m.blok('led', (.135, 1.48, .012), (x, y, 6.253), bevel=0)
    m.draai('alu', [(.26, -15.2), (.26, 15.2)], (5.55, 0, 6.10), 22, 'Y', cap=True); [m.draai('alu', [(.262, y), (.275, y + .02), (.262, y + .04)], (5.55, 0, 6.10), 22, 'Y') for y in np.arange(-14.6, 15, 1.22)]; [m.blok('zwart', (.34, .60, .10), (5.55, y, 5.83), bevel=.01) for y in (-11, -4, 3, 9)]
    m.buis('leid', [(-8.30, -15.6, 6.22), (-8.30, 15.6, 6.22)], .038, 10); [m.buis('leid', [(-8.30, y, 6.22), (-5.6, y, 6.22), (-5.6, y, 6.10)], .017, 7) for y in np.arange(-13.5, 14, 4.5)]; m.buis('blauw', [(8.62, -15.6, 4.7), (8.62, 15.6, 4.7)], .022, 8); m.blok('staal', (.20, 31.0, .06), (8.55, 0, 5.05), bevel=0)
    m.zet(lambda q: (q.blok('licht', (.95, .60, .85), (0, 0, 0), bevel=.02), q.blok('zwart', (.80, .02, .70), (0, .305, 0), bevel=0), [q.blok('licht', (.80, .03, .02), (0, .32, -.30 + i * .10), (.5, 0, 0), 0) for i in range(7)], [q.buis('staal', [(s * .4, 0, .42), (s * .4, 0, 1.4)], .008, 5) for s in (-1, 1)]), 8.0, -4.5, 5.1, 60)
    # afzuiging van uitlaatgas boven de rijbaan
    m.blok('alu', (.16, 28.0, .22), (-1.95, 0, 5.05), bevel=.01); [m.staaf('staal', (-1.95, y, 5.15), (-1.95, y + .001, 6.5), .04, .04, 0) for y in KOLOM[1:-1]]; m.zet(slangkop, -1.95, -3.2, 4.94); m.zet(slangkop, -1.95, 11.4, 4.94, 180)
    # werkplekken langs de achterwand
    x = HB - .15
    m.zet(stelling, x - .62, -13.2, 0, 90); m.zet(lambda q: werkbank(q, 3.0), x - .42, -5.0, 0, 90); m.zet(gaatjesbord, x + .14, -5.0, 1.72, 90); m.zet(lambda q: werkbank(q, 2.6, 0), x - .42, 2.2, 0, 90); m.zet(gaatjesbord, x + .14, 2.2, 1.72, 90)
    m.blok('antra', (1.1, 2.7, .16), (x - .45, -9.4, .08), bevel=.01); m.blok('rooster', (1.0, 2.6, .02), (x - .45, -9.4, .165), bevel=0)
    for i, k in enumerate(('kastbl', 'zwart', 'groen', 'leid')): m.zet(lambda q: (vat(q, k), vatpomp(q)), x - .42, -10.35 + i * .64, .175, 80 + i * 9); m.zet(lambda q: haspel(q, ('kastbl', 'antra', 'groen', 'leid')[i]), x + .13, -10.35 + i * .64, 3.05, 90)
    m.zet(lambda q: kast(q, .9, 1.9, .45, 'licht'), x + .13, -1.6, 0, 90); m.zet(blusser, x + .13, -.62, 0, 90); m.zet(lambda q: (q.blok('groen', (.36, .16, .42), (0, .08, 0), bevel=.01), q.blok('papier', (.05, .164, .20), (0, .08, 0), bevel=0), q.blok('papier', (.20, .164, .05), (0, .08, 0), bevel=0)), x + .13, -.05, 1.5, 90)
    m.zet(lambda q: kast(q, 1.8, .85, .5, 'kastbl'), x + .13, 10.5, 0, 90); m.zet(lambda q: (q.draai('zwart', [(0, .0), (.19, 0), (.19, .035), (.172, .035)], seg=28, axis='Y'), q.draai('papier', [(.172, .028), (0, .028)], seg=28, axis='Y'), q.blok('zwart', (.012, .004, .11), (0, .032, .05), bevel=0), q.blok('zwart', (.012, .004, .14), (.05, .032, -.04), (0, 2.2, 0), 0)), x + .14, 6.75, 2.75, 90)
    m.blok('papier', (.012, 1.7, 1.1), (x + .14, 14.35, 1.75), bevel=0); m.blok('licht', (.02, 1.78, 1.18), (x + .147, 14.35, 1.75), bevel=0); [m.blok(('blauw', 'rood', 'zwart', 'groen')[i % 4], (.004, .30 + .5 * r.random(), .018), (x + .132, 14.35 + .4 * (r.random() - .5), 2.16 - i * .085), bevel=0) for i in range(10)]
    # los spul op de vloer, buiten de rijbaan
    m.zet(gereedschapswagen, -.45, 4.2, 0, 90); m.zet(lambda q: gereedschapswagen(q, 'kastbl'), 6.35, -3.0, 0, 200); m.zet(gereedschapswagen, 6.2, 3.4, 0, -20); m.zet(meetkar, -7.75, 8.0, 0, -60); m.zet(krik, -7.7, -4.4, 0, 75); m.zet(bok, -8.0, -3.2, 0, 12); m.zet(bok, -7.45, -3.1, 0, 40); m.zet(bordes, -7.8, 3.2, 0, -90); m.zet(blusser, -8.62, 0, 0, -90)
    [m.zet(truckwiel, -.62, -6.6, i * .292, i * 17) for i in range(3)]; m.zet(truckwiel, -.55, -8.0, 0, 5); m.zet(truckwiel, -.55, -8.0, .292, 31); m.zet(kegel, -7.9, 12.9); m.zet(kegel, -1.35, 13.2); m.zet(kegel, -1.4, -13.6)
    m.draai('leid', [(.20, 0), (.21, .02), (.21, .55), (.20, .57), (.20, .60), (.05, .66), (0, .66)], (5.9, 5.6, 0), 24); m.buis('blad', [(8.55, 5.55, .10), (8.80, 5.62, 1.45)], .014, 8); m.blok('rood', (.08, .42, .10), (8.52, 5.55, .06), (0, .15, 0), .01)
    # hefkolommen bij de tweede baan (hart x = 2.6); de truck erop zet het spel er zelf bij
    for s in (-1, 1):
        for y in (3.75, .05): m.zet(kolomlift, 2.6 + s * 1.62, y, 0, 90 * s); m.zet(vork, 2.6 + s * 1.62, y, 1.08, 90 * s)
    return m.object(38)
def garage_ruit():
    """glas in de ramen, apart omdat je erdoorheen kijkt"""
    m = H('garage_ruit')
    for a, b, c, d in RAMEN: m.poly([(-HB - DIK / 2, b, c), (-HB - DIK / 2, a, c), (-HB - DIK / 2, a, d), (-HB - DIK / 2, b, d)], VCOL, m.kl('glas'))
    return m.object(38)
def garage_ver(naam='garage_ver', ram=RAMEN):
    """eenvoudige buitenkant voor veraf"""
    m = H(naam)
    for k in (-1, 1): m.wand(None, 'gevel', k * HL, 'y', -HB, HB, 0, 7.85, -k, [], zb=7.85); m.blok('licht', (5.0, .06, 4.8), (LX, k * (HL + .16), 2.4), bevel=0); m.blok('licht', (5.0, .06, 4.8), (2.6, k * (HL + .16), 2.4), bevel=0)
    m.wand(None, 'gevel', -HB, 'x', -HL, HL, 0, 7.85, 1, [], zb=7.85); m.wand(None, 'gevel', HB, 'x', -HL, HL, 0, 7.85, -1, [], zb=7.85); m.vlak('dak', (-HB - .1, -HL - .1, 7.5), (2 * HB + .2, 0, 0), (0, 2 * HL + .2, 0), 9.)
    for a, b, c, e in ram: m.blok('scherm', (.06, b - a, e - c), (-HB - .16, (a + b) / 2, (c + e) / 2), bevel=0)
    for y in (-HL - .19, HL + .19): m.blok('band', (2 * HB + .46, .08, .95), (0, y, 7.42), bevel=0)
    for x in (-HB - .19, HB + .19): m.blok('band', (.08, 2 * HL + .30, .95), (x, 0, 7.42), bevel=0)
    return m.object(38)
def paneel(raam=False):
    """een van de acht liggende panelen van een deur; nulpunt midden onder"""
    m = H('paneel' + ('r' if raam else '')); m.blok('licht', (4.98, .045, .592), (0, 0, .30), bevel=.007, seg=2); [m.blok('licht', (4.96, .050, .010), (0, 0, .30 + q * .13), bevel=.003, f=.94) for q in (-1, 0, 1)]
    if raam: [(m.blok('zwart', (.72, .058, .34), (q * 1.0, 0, .30), bevel=.045, seg=3), m.blok('scherm', (.64, .062, .26), (q * 1.0, 0, .30), bevel=.035, seg=3)) for q in (-2, -1, 0, 1, 2)]
    [m.blok('staal', (.05, .062, .10), (q * 2.40, 0, .02), bevel=.004) for q in (-1, 1)]; return m.object(38)

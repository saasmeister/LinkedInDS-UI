"""Nederlandse fietsen: opafiets, omafiets, stadsfiets, e-bike, sportieve herenfiets, bakfiets en fatbike.
Alleen maten afgelezen van productfoto's recht van opzij; merknamen staan er niet op.
x = afstand vóór de achteras, z = hoogte boven de weg, l = naar rechts (meters).
Delen die bewegen dragen een nummer mee in laag 'w'; src/models.js draait ze:
1 achterwiel, 2 trapas, 3 en 4 pedaal rechts en links, 5 stuur en vork, 6 voorwiel, 7 zadel en zadelpen, 8 fietstassen, 9 krat met voordrager, 10 standaard, 11 kinderzitje."""
import math
import numpy as np
from shapely.geometry import Polygon, Point
from lib import *
from huid import Q

HOEK = math.radians(67.5)                        # stand van de stuuras, voor alle fietsen gelijk (staat ook in src/models.js)
NAUIT = .055                                     # hoe ver de voorste as voor de stuuras ligt
KRUK = .17                                       # lengte van een trapper
kl = lambda r, g=None, b=None: tuple(math.sqrt(min(1., q)) for q in ((r, r, r) if g is None else (r, g, b)))
ver = lambda r, g=None, b=None: kl(*(2 * q for q in ((r, r, r) if g is None else (r, g, b))))    # op VCOL en STOF, die staan op half
keus = lambda a, b, c: (c, b, a)[Q.fijn]          # a van dichtbij, b op afstand, c ver weg
CREME, BRUIN = ver(.60, .53, .38), (1.5, 1.35, 1.2)


def precies(f):
    """bouwen zonder dat lib onderdelen weglaat of vereenvoudigt; hier kiezen we dat zelf"""
    q = Q.fijn; Q.fijn = 2
    try: return f()
    finally: Q.fijn = q


def kromme(P, n):
    """vloeiende lijn door punten; elke kolom loopt mee"""
    P = np.asarray(P, float)
    if n < 2 or len(P) < 3: return P
    E = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]]); R = []
    for i in range(1, len(E) - 2):
        p0, p1, p2, p3 = E[i - 1:i + 3]; d = [max(np.linalg.norm((b - a)[:3]), 1e-6) ** .5 for a, b in ((p0, p1), (p1, p2), (p2, p3))]
        m1 = ((p1 - p0) / d[0] - (p2 - p0) / (d[0] + d[1]) + (p2 - p1) / d[1]) * d[1]; m2 = ((p2 - p1) / d[1] - (p3 - p1) / (d[1] + d[2]) + (p3 - p2) / d[2]) * d[1]
        for t in np.arange(n) / n: R.append((2 * t ** 3 - 3 * t * t + 1) * p1 + (t ** 3 - 2 * t * t + t) * m1 + (3 * t * t - 2 * t ** 3) * p2 + (t ** 3 - t * t) * m2)
    return np.array(R + [P[-1]])


class Rijwiel:
    def __init__(s, WB, r, voor=None):
        s.m = M('body'); s.WB, s.h, s.r, s.rv = WB, WB / 2, r, voor or r; s.as_ = (WB - NAUIT * math.sin(HOEK), s.rv - NAUIT * math.cos(HOEK))
    def deel(s, code=0, x=0., z=0.): s.m.wheel = (code, x - s.h, z) if code else (0, 0, 0)
    def vork(s): s.deel(5, *s.as_)
    def buis(s, P, r, mat, col=None, krom=0, zij=None, lo=0, kap=True):
        """staaf door punten (x, z, l). r: straal, of per punt een straal of (half breed, half hoog); lo: laagste detailniveau waarop hij meedoet"""
        if Q.fijn < lo: return
        R = r if isinstance(r, list) else [r] * len(P); G = np.array([[*(*p, 0.)[:3], *((q, q) if np.isscalar(q) else q)] for p, q in zip(P, R)], float)
        if krom: G = kromme(G, max(1, round(krom * keus(1, .5, .2))))
        C = np.column_stack([G[:, 2], G[:, 0] - s.h, G[:, 1]]); T = np.gradient(C, axis=0) if len(C) > 2 else np.repeat(C[1:] - C[:1], 2, 0); T /= np.linalg.norm(T, axis=1, keepdims=True).clip(1e-9); d = G[:, 3:].max()
        n = zij or (keus(16, 9, 5) if d > .018 else keus(12, 7, 4) if d > .0095 else keus(8, 5, 3) if d > .004 else keus(6, 4, 3)); a = np.arange(n) * 2 * math.pi / n; rij = []; A = None; X = np.array([1., 0, 0])
        for c, t, g in zip(C, T, G):
            u = X - t * t[0] if np.abs(T[:, 0]).max() < .75 else (np.array([0, 0, 1.]) if A is None else A) - t * (t[2] if A is None else A @ t); A = u / max(np.linalg.norm(u), 1e-9); B = np.cross(t, A); rij.append([tuple(c + A * math.cos(q) * g[3] + B * math.sin(q) * g[4]) for q in a])
        s.m.grid(rij, mat, closed=True, col=col)
        if kap and Q.fijn: s.m.poly(rij[0][::-1], mat, col); s.m.poly(rij[-1], mat, col)
    def rol(s, prof, x, z, mat, l=0., as_='X', seg=24, col=None, lo=0, kap=True):
        """omwentelingslichaam: prof [(straal, plek langs de as)]"""
        if Q.fijn < lo: return
        n = max(5, round(seg * keus(1, .55, .32))); precies(lambda: s.m.lathe(prof, (l, x - s.h, z), mat, n, as_, col, cap=kap))
    def doos(s, maat, x, z, l, mat, col=None, rot=(0, 0, 0), rnd=0., lo=0, mir=False):
        """maat = (breed, lang, hoog)"""
        b = rnd if Q.fijn == 2 else 0
        if Q.fijn >= lo: precies(lambda: s.m.box(maat, (l, x - s.h, z), mat, rot, b, 2, col, mir=mir))
    def schijf(s, G, l0, l1, mat, col=None, rnd=.008, lo=0, n=(48, 22, 12)):
        """plat lichaam met omtrek G (bol figuur in x, z) tussen l0 en l1, met ronde randen"""
        if Q.fijn < lo: return
        L = (G if hasattr(G, 'exterior') else Polygon(G)).exterior; k = keus(*n); P = np.array([L.interpolate(i / k, True).coords[0] for i in range(k)]); T = np.roll(P, -1, 0) - np.roll(P, 1, 0); N = np.column_stack([T[:, 1], -T[:, 0]]); N /= np.linalg.norm(N, axis=1, keepdims=True); N *= np.sign(((P - P.mean(0)) * N).sum())
        ring = [(rnd, l0), (rnd * .3, l0 + rnd * .3), (0, l0 + rnd), (0, l1 - rnd), (rnd * .3, l1 - rnd * .3), (rnd, l1)] if Q.fijn == 2 else [(0, l0), (0, l1)]; rij = [[(l, x - s.h, z) for x, z in P - N * q] for q, l in ring]; s.m.grid(rij, mat, closed=True, col=col); s.m.poly(rij[0][::-1], mat, col); s.m.poly(rij[-1], mat, col)
    def vel(s, x, z, R, a0, a1, prof, mat, col=None, n=(40, 18, 11), lo=0):
        """gebogen plaat rond een as: hoek a in graden (0 = vooruit, 90 = omhoog, 180 = achteruit); prof [(l, afstand tot R)]"""
        if Q.fijn < lo: return
        s.m.grid([[(l, x + math.cos(a) * (R + d) - s.h, z + math.sin(a) * (R + d)) for l, d in prof] for a in np.radians(np.linspace(a0, a1, keus(*n)))], mat, col=col)
    # ---------- onderdelen ----------
    def wiel(s, voor, b, velg, naaf=(.026, .034), rem=0., kleur=(RUBBER, None), spaken=36, vel_=(ALU, None), lijn=True):
        """band met reflectielijn, velg, naaf en gekruiste spaken; b = dikte van de band, velg = straal van de velgrand"""
        x, r = (s.WB, s.rv) if voor else (0., s.r); s.deel(6 if voor else 1, x, r); rc = r - b / 2; h = min(b / 2, r - velg - .004); k = keus(13, 7, 4)
        s.rol([(rc + math.cos(a) * b / 2, math.sin(a) * b / 2) for a in np.radians(np.linspace(-128, 128, k))], x, r, kleur[0], seg=64, col=kleur[1], kap=False)
        if lijn and Q.fijn: [s.rol([(rc + math.cos(a) * (b / 2 + .0006), math.sin(a) * (b / 2 + .0006) * g) for a in np.radians((98, 108))], x, r, REFL, seg=64, col=(1, 1, 1), kap=False) for g in (1, -1)]
        w = min(.0125, b * .30); s.rol([(velg, -w), (velg - .016, -w), (velg - .023, -w * .45), (velg - .023, w * .45), (velg - .016, w), (velg, w)] if Q.fijn else [(velg, -w), (velg - .024, 0), (velg, w)], x, r, vel_[0], seg=64, col=vel_[1], kap=False)
        f, q = naaf; s.rol([(.006, -.052), (.007, -q - .006), (f, -q - .004), (f, -q + .001), (f * .62, -q + .006), (f * .62, q - .006), (f, q - .001), (f, q + .004), (.007, q + .006), (.006, .052)], x, r, ALU, seg=22, lo=1)
        if rem: s.rol([(rem - .016, -q - .012), (rem, -q - .012), (rem, -q - .0104), (rem - .016, -q - .0104), (rem - .016, -q - .012)], x, r, METAL, seg=48, lo=1, kap=False); [s.buis([(x + math.cos(a) * .022, r + math.sin(a) * .022, -q - .011), (x + math.cos(a + .5) * (rem - .012), r + math.sin(a + .5) * (rem - .012), -q - .011)], .0035, METAL, lo=2) for a in np.arange(5) * 2 * math.pi / 5]
        n = keus(spaken, spaken // 2, 0)
        for i in range(n): g = 1 if i % 2 else -1; a = 2 * math.pi * i / n; c = a + (1.15 if (i // 2) % 2 else -1.15); s.buis([(x + math.cos(c) * (f - .003), r + math.sin(c) * (f - .003), g * q), (x + math.cos(a) * (velg - .021), r + math.sin(a) * (velg - .021), g * .003)], keus(.00115, .0016, 0), METAL, zij=3, kap=False)
        s.deel()
    def spatbord(s, voor, a0, a1, b, mat, col=None, ruim=.018, staart=None, flap=False):
        """spatbord van a0 (voor) tot a1 (achter); staart = (hoek, kleur) voor een ander uiteinde"""
        x, r = (s.WB, s.rv) if voor else (0., s.r); R = r + ruim; voor and s.vork(); P = [(-.5 * b, -.015), (-.45 * b, -.005), (-.27 * b, .003), (0, .006), (.27 * b, .003), (.45 * b, -.005), (.5 * b, -.015)]; P = P if Q.fijn == 2 else P[::2]
        c = staart[0] if staart else a1; s.vel(x, r, R, a0, c, P, mat, col)
        if staart: s.vel(x, r, R + .0004, c, a1, P, VCOL, staart[1], (12, 5, 3))
        if flap: g = math.radians(a1); t = np.array([-math.sin(g), math.cos(g)]); o = np.array([x, r]) + np.array([math.cos(g), math.sin(g)]) * R; Q.fijn and s.m.grid([[(l, *(o + t * u + [-s.h, 0] + np.array([math.cos(g), math.sin(g)]) * (.004 if abs(l) < .01 else -.006))) for l in (-.42 * b, 0, .42 * b)] for u in (-.012, .05, .085)], BLACK)
        for a in (((a1 - 14, a1 - 26) if voor else (a1 - 12, a1 - 40))): [s.buis([(x, r, g * .058), (x + math.cos(math.radians(a)) * (R - .008), r + math.sin(math.radians(a)) * (R - .008), g * .46 * b)], .0021, METAL, lo=1, kap=False) for g in (1, -1)]
        s.deel()
    def trapas(s, x, z, l=.052, blad=0., arm=ALU, col=None):
        """krukken staan plat: rechts naar voren, links naar achteren"""
        s.deel(2, x, z); s.rol([(.006, -l - .012), (.013, -l - .010), (.013, l + .010), (.006, l + .012)], x, z, METAL, seg=14, lo=1)
        for g in (1, -1): s.buis([(x - g * .012, z, g * l), (x + g * .03, z, g * (l + .003)), (x + g * (KRUK - .02), z, g * (l + .014)), (x + g * (KRUK + .010), z, g * (l + .015))], [(.007, .015), (.0065, .013), (.006, .010), (.006, .011)], arm, col)
        if blad: s.rol([(blad - .013, l - .012), (blad, l - .012), (blad, l - .009), (blad - .013, l - .009), (blad - .013, l - .012)], x, z, BLACK, seg=44, kap=False); [s.buis([(x, z, l - .010), (x + math.cos(a) * (blad - .010), z + math.sin(a) * (blad - .010), l - .010)], [(.003, .012), (.0025, .007)], BLACK, lo=1) for a in np.arange(5) * 2 * math.pi / 5]
        for g, c in ((1, 3), (-1, 4)):
            s.deel(c, x, z); q = x + g * KRUK; w = l + .066
            if Q.fijn == 2: s.buis([(q, z, g * (l + .012)), (q, z, g * (l + .112))], .0075, METAL); [s.doos((.092, .018, .021), q + k * .036, z, g * w, BLACK, rnd=.005) for k in (1, -1)]; [s.doos((.012, .074, .017), q, z, g * (w + k * .042), BLACK, rnd=.004) for k in (1, -1)]; [s.doos((.060, .003, .012), q + k * .0455, z, g * w, REFL, col=(1, .62, .05)) for k in (1, -1)]
            else: s.doos((.094, .086, .022), q, z, g * w, BLACK)
        s.deel()
    def zadel(s, x0, x1, z, b, pen, mat=BLACK, col=None, veren=False, penkl=(ALU, None)):
        """zadel van achterkant x0 tot neus x1, bovenkant op z; pen = (x, z, x', z'): bovenkant van de zadelbuis en een punt lager op die buis"""
        s.deel(7, 0, 1); T = np.linspace(0, 1, keus(18, 9, 5)); f = lambda *K: np.interp(T, *zip(*K)); w = f((0, .42), (.05, .80), (.15, .98), (.26, 1), (.40, .84), (.55, .50), (.70, .30), (.85, .23), (.96, .19), (1, .10)) * b / 2
        t = z + f((0, -.013), (.08, .002), (.25, 0), (.55, -.007), (.85, -.003), (.96, -.006), (1, -.017)); d = f((0, .038), (.12, .058), (.4, .052), (.6, .040), (.9, .032), (1, .018)); a = np.arange(keus(16, 9, 6)) * 2 * math.pi / keus(16, 9, 6); k = lambda q: np.sign(q) * np.abs(q) ** .78; rij = []
        for i, u in enumerate(T): zz = t[i] - .020; rij.append([(w[i] * k(math.cos(q)), x0 + (x1 - x0) * u - s.h, zz + (.020 if math.sin(q) > 0 else d[i] - .020) * k(math.sin(q))) for q in a])
        s.m.grid(rij, mat, closed=True, col=col); s.m.poly(rij[0][::-1], mat, col); s.m.poly(rij[-1], mat, col); L = x1 - x0; px, pz, qx, qz = pen; mx = px + (px - qx) / (pz - qz) * (z - .066 - pz)
        [s.buis([(x0 + L * .16, z - .045, g * .030), (x0 + L * .30, z - .066, g * .022), (x0 + L * .62, z - .062, g * .020), (x0 + L * .92, z - .030, g * .008)], .0035, METAL, krom=4, lo=2) for g in (1, -1)]
        if veren: [s.rol([(.018 if j % 2 else .010, -.036 + j * .0072) for j in range(11)], x0 + L * .15, z - .072, CHROME, g * .048, 'Z', 14, lo=1) for g in (1, -1)]
        s.buis([(mx, z - .062), (px + (qx - px) * .1, pz + (qz - pz) * .1)], .0135, *penkl); s.rol([(.012, -.026), (.018, -.022), (.018, .022), (.012, .026)], mx, z - .068, BLACK, seg=12, lo=1); s.deel()
    def drager(s, x0, x1, z, b=.064, mat=BLACK, col=None, as_=None, lamp=True, riem=True, poot=(.0, -.07)):
        """bagagedrager met poten naar de achteras, snelbinders en achterlicht"""
        P = [(x1, z, .020), (x1 - .05, z, b * .92), (x0 + .05, z, b), (x0, z, b * .72), (x0, z, -b * .72), (x0 + .05, z, -b), (x1 - .05, z, -b * .92), (x1, z, -.020), (x1, z, .020)]; s.buis(P, .0055, mat, col, krom=5, kap=False); [s.buis([(x, z, -b), (x, z, b)], .0036, mat, col, lo=1) for x in np.linspace(x0 + .06, x1 - .06, 5)]; s.buis([(x0, z + .002), (x1, z + .002)], (.011, .003), mat, col, lo=1)
        [s.buis([(x0 + (x1 - x0) * t, z, g * b), ((x0 + (x1 - x0) * t) * .55 + q * .45, (z + s.r) / 2, g * (b + .012)), (q * .2, s.r + .015, g * .068)], .0052, mat, col, krom=4) for g in (1, -1) for t, q in zip((.36, .66), poot)]
        if riem: [s.buis([(x, z + .009, -b - .003), (x, z + .009, b + .003)], (.0085, .0022), RUBBER, (.8, .8, .8), lo=1) for x in (x1 - .155, x1 - .125, x1 - .095)]; [s.buis([(x, z + .008, g * (b + .003)), (x * .4 - .01, s.r + .10, g * (b + .014))], (.0022, .0085), RUBBER, (.8, .8, .8), lo=1) for g in (1, -1) for x in (x1 - .155, x1 - .125, x1 - .095)]
        if lamp: s.doos((.105, .034, .036), x0 + .012, z - .030, 0, BLACK, rnd=.008, lo=1); s.doos((.088, .010, .026), x0 - .008, z - .030, 0, TAIL, rnd=.003); s.doos((.05, .004, .018), x0 - .008, z - .062, 0, REFL, (1, .06, .04), lo=1)
    def standaard(s, x, z, L=.28, l=-.066): s.deel(10, x, z); s.buis([(x + .01, z, l), (x - .03, z + .002, l - .012), (x - L + .02, z, l - .034), (x - L, z - .004, l - .036)], [.0085, .0085, .0075, .011], BLACK, lo=1); s.deel()
    def lamp(s, x, z, soort='led', r=.028):
        if soort == 'chroom': s.rol([(.004, -.092), (r * .55, -.082), (r * .92, -.050), (r * 1.06, -.012), (r * 1.12, -.002), (r * 1.02, .003)], x, z, CHROME, as_='Y', seg=26, kap=False); s.rol([(r * 1.02, .002), (r * .7, .009), (.001, .013)], x, z, HEAD, as_='Y', seg=24, kap=False)
        else: s.doos((r * 1.9, .050, r * 1.45), x - .026, z, 0, BLACK, rnd=.010); s.doos((r * 1.55, .004, r * 1.1), x, z, 0, HEAD, rnd=.0015)
    def greep(s, P, r=.0165, mat=RUBBER, col=(.9, .9, .9)):
        """handvat langs P (van binnen naar buiten), aan beide kanten"""
        for g in (1, -1): p = [(x, z, l * g) for x, z, l in P]; s.buis(p, [r * .92] + [r] * (len(p) - 2) + [r * 1.08], mat, col, krom=3)
    def remhendel(s, a, b, c, mat=BLACK):
        [s.buis([(x, z, l * g) for x, z, l in (a, b, c)], [.0055, .0045, .004], mat, krom=4, lo=2) for g in (1, -1)]
    def slot(s, x, z, b=.046):
        """ringslot om het achterwiel"""
        a = np.linspace(-.35, math.pi + .35, keus(18, 9, 4)); s.buis([(x + .42 * (math.sin(q) * .055), z + math.sin(q) * .052, math.cos(q) * b) for q in a], (.010, .013), BLACK, lo=1)
    def extra(s, drz, drx0, kopx, kopz, tas=True, krat=True, zit=True):
        """fietstassen, krat op een voordrager en kinderzitje: staan in het model, maar zijn alleen te zien als de fiets ze heeft"""
        hoofd, s.m = s.m, M('extra')
        if tas:
            s.deel(8)
            for g in (1, -1): s.doos((.135, .35, .31), drx0 + .19, drz - .155, g * .142, STOF, ver(.032, .034, .040), rnd=.035); s.doos((.142, .356, .11), drx0 + .19, drz - .045, g * .143, STOF, ver(.026, .028, .034), rnd=.03); s.doos((.004, .03, .20), drx0 + .11, drz - .15, g * .213, BLACK, lo=2); s.doos((.004, .03, .20), drx0 + .27, drz - .15, g * .213, BLACK, lo=2); s.doos((.004, .25, .012), drx0 + .19, drz - .105, g * .2155, REFL, (1, 1, 1), lo=1)
            s.doos((.27, .30, .006), drx0 + .19, drz + .010, 0, STOF, ver(.026, .028, .034))
        if krat:
            s.deel(9); x0, z0 = kopx + .055, kopz; w, d, h = .43, .33, .24; b = 1, 1, 1
            for g in (1, -1): s.buis([(x0, z0, g * .13), (x0 + d, z0, g * .13)], .007, BLACK, lo=1); s.buis([(x0 + d * .55, z0, g * .13), (s.WB, s.rv + .02, g * .066)], .006, BLACK)
            s.doos((w, d, .012), x0 + d / 2, z0 + .016, 0, BLACK, b)
            for k in range(keus(4, 4, 1)): q = z0 + .045 + k * .058 if Q.fijn else z0 + .13; t = .038 if Q.fijn else .22; [s.doos((.010, d, t), x0 + d / 2, q, g * (w / 2 - .005), BLACK, b) for g in (1, -1)]; [s.doos((w, .010, t), x0 + d / 2 + g * (d / 2 - .005), q, 0, BLACK, b) for g in (1, -1)]
            if Q.fijn: [s.doos((.020, .020, h), x0 + d / 2 + k * (d / 2 - .010), z0 + .016 + h / 2, g * (w / 2 - .010), BLACK, b) for g in (1, -1) for k in (1, -1)]
        if zit:
            s.deel(11); x0 = drx0 + .17; z0 = drz + .012; G = ver(.090, .094, .10); s.doos((.27, .25, .05), x0, z0 + .02, 0, VCOL, G, rnd=.02); s.doos((.27, .036, .41), x0 - .130, z0 + .215, 0, VCOL, G, (.16, 0, 0), rnd=.016); s.doos((.22, .02, .34), x0 - .108, z0 + .225, 0, STOF, ver(.028), (.16, 0, 0), rnd=.008, lo=1); s.doos((.22, .21, .02), x0 + .01, z0 + .05, 0, STOF, ver(.028), rnd=.008, lo=1)
            for g in (1, -1): s.doos((.045, .20, .15), x0 + .01, z0 + .08, g * .14, VCOL, G, rnd=.02); s.doos((.10, .13, .34), x0 + .13, z0 - .19, g * .165, VCOL, G, (-.12, 0, 0), rnd=.025); s.doos((.10, .16, .02), x0 + .165, z0 - .36, g * .165, VCOL, G, rnd=.008, lo=1)
        s.los, s.m = s.m, hoofd
    def klaar(s): return [m.object(62) for m in (s.m, getattr(s, 'los', None)) if m]


def druppel(a, ra, b, rb): return Point(*a).buffer(ra, 24).union(Point(*b).buffer(rb, 24)).convex_hull


# ---------- opafiets en omafiets ----------
def _klassiek(dame=False):
    F = Rijwiel(1.136, .355); K = (.480, .299); band = (VCOL, CREME) if dame else (RUBBER, None)
    F.wiel(False, .040, .322, (.034, .036), kleur=band, vel_=(CHROME, None), lijn=not dame); F.wiel(True, .040, .322, (.026, .036), kleur=band, vel_=(CHROME, None), lijn=not dame)
    kop = [(.818, .905), (.891, .714)]; F.buis(kop, .0175, PAINT); [F.buis([(x, z), (x + .006, z - .015)], .0195, PAINT, lo=1) for x, z in ((.8200, .900), (.883, .735))]
    F.buis([(.222, .868), (K[0], K[1])], .0145, PAINT); F.buis([(.873, .738), (K[0], K[1])], .0155, PAINT) if not dame else (F.buis([(.836, .865), (.790, .765), (.700, .640), (.585, .562), (.470, .530), (.366, .540)], .0145, PAINT, krom=6), F.buis([(.880, .735), (.838, .640), (.740, .500), (.620, .385), (.520, .322), (K[0], K[1])], .0155, PAINT, krom=6))
    if not dame: F.buis([(.846, .842), (.232, .838)], .0135, PAINT)
    F.rol([(.018, -.040), (.024, -.038), (.024, .038), (.018, .040)], *K, PAINT, seg=20, lo=1)
    for g in (1, -1): F.buis([(.240, .825, g * .016), (.13, .60, g * .046), (.0, .355, g * .060)], .0082, PAINT, krom=4); F.buis([(K[0] - .02, K[1], g * .030), (.34, .312, g * .044), (.0, .355, g * .060)], .0095, PAINT, krom=4)
    F.schijf(druppel(K, .098, (0, .355), .060), .036, .084, GLANS, rnd=.012); F.schijf(Point(*K).buffer(.040), .084, .087, METAL, lo=2, rnd=.001) if not dame else None
    a = np.radians(np.linspace(24, 132, 16)); R = .362    # jasbeschermer: zwart doek van het spatbord tot de naaf
    for g in (1, -1): Q.fijn and F.m.grid([[(g * l, x - F.h, z) for x, z, l in ((math.cos(q) * R, .355 + math.sin(q) * R, .030), (math.cos(q) * R * .55, .355 + math.sin(q) * R * .55, .040), (math.cos(q) * .062, .355 + math.sin(q) * .062, .050))] for q in a[::1 if Q.fijn == 2 else 3]], BLACK, col=(1.15, 1.15, 1.15))
    F.spatbord(False, 30, 203, .062, PAINT, staart=(172, ver(.42, .41, .38))); F.spatbord(True, 24, 217, .060, PAINT)
    F.vork(); F.rol([(.010, -.056), (.0125, -.052), (.0125, .052), (.010, .056)], .893, .706, PAINT, seg=12)
    for g in (1, -1): F.buis([(.895, .712, g * .050), (.932, .622, g * .052), (.985, .500, g * .054), (1.055, .405, g * .055), (1.136, .355, g * .057)], [.0125, .012, .0105, .009, .008], PAINT, krom=5)
    st = CHROME; F.buis([(.818, .905), (.797, .958), (.790, .988), (.812, 1.012)], [.0135, .0125, .0125, .0140], st, krom=4)
    B = [(.812, 1.014, 0), (.822, 1.018, .055), (.812, 1.034, .130), (.765, 1.046, .205), (.700, 1.040, .250), (.625, 1.030, .268), (.530, 1.022, .274)]; F.buis([(x, z, -l) for x, z, l in B[:0:-1]] + B, .0112, st, krom=5); F.greep([(.655, 1.034, .263), (.600, 1.028, .270), (.525, 1.021, .2745)], .0165, LEATHER if dame else RUBBER, BRUIN if dame else (.8, .8, .8))
    F.rol([(.029, 0), (.029, .006), (.027, .016), (.018, .025), (.006, .029), (.001, .030)], .715, 1.062, CHROME, .235, 'Z', 24, lo=1); F.remhendel((.79, 1.032, .175), (.71, 1.012, .238), (.60, 1.004, .262), CHROME)
    F.buis([(.826, .888), (.862, .902), (.880, .925)], (.008, .004), CHROME, lo=1); F.lamp(.942, .932, 'chroom', .034); F.deel()
    F.zadel(.066, .316, 1.000, .215, (.222, .868, .480, .299), LEATHER, BRUIN, True, (CHROME, None)); F.drager(-.300, .215, .772, .060, PAINT if not dame else BLACK, poot=(.03, -.05)); F.standaard(.345, .268)
    F.trapas(*K, .088, arm=CHROME); F.slot(.175, .690); F.extra(.772, -.300, .915, .805); return F.klaar()
def fopa(): return _klassiek()
def foma(): return _klassiek(True)


# ---------- stadsfiets met lage instap, en de e-bike met middenmotor ----------
def _stad(accu=False):
    F = Rijwiel(1.147 if accu else 1.140, .357); K = (.490, .289) if accu else (.467, .300); V = F.WB; rem = .082 if accu else 0
    F.wiel(False, .045, .320, (.040, .036), rem, vel_=(BLACK, None)); F.wiel(True, .045, .320, (.036, .036), rem or .045, vel_=(BLACK, None)); kop = [(.838, .952), (.915, .772)]; F.buis(kop, [.0235, .0265], PAINT)
    if accu: F.buis([(.300, .845), (.385, .600), (.452, .395), (K[0], K[1])], [.0175, .0185, .022, .028], PAINT, krom=4); F.buis([(.864, .846), (.780, .700), (.655, .492), (.560, .345), (.520, .300)], [(.027, .040), (.034, .053), (.036, .056), (.036, .050), (.034, .040)], PAINT, krom=5); F.buis([(.440, .425), (.500, .372), (.575, .372)], [.018, .026, .024], PAINT, krom=5); F.rol([(.072, -.066), (.090, -.058), (.094, -.040), (.094, .046), (.088, .060), (.066, .068)], *K, BLACK, seg=40); F.buis([(.845, .82, .0275), (.70, .583, .0365), (.60, .42, .0375)], (.001, .022), GLANS, lo=2)
    else: F.buis([(.262, .848), (.330, .672), (.392, .505), (.438, .432), (.505, .408), (.575, .425)], [.0165, .0170, .0190, .0210, .0215, .020], PAINT, krom=6); F.buis([(.866, .848), (.775, .700), (.672, .528), (.590, .420), (.520, .345), (K[0], K[1])], [(.025, .034), (.028, .042), (.027, .040), (.025, .034), (.024, .030), (.022, .024)], PAINT, krom=5); F.rol([(.018, -.040), (.024, -.038), (.024, .038), (.018, .040)], *K, PAINT, seg=20, lo=1)
    for g in (1, -1): F.buis([(.285, .800, g * .016), (.150, .590, g * .050), (.0, .357, g * .062)], [.0095, .010, .010], PAINT, krom=4); F.buis([(K[0] - .03, K[1] + .01, g * .034), (.30, .318, g * .050), (.0, .357, g * .062)], .0105, PAINT, krom=4)
    F.schijf(druppel(K, .070 if accu else .100, (0, .357), .042 if accu else .052), .044 if not accu else .062, .082, BLACK, (1.2, 1.2, 1.2), rnd=.012)
    if not accu: F.rol([(.082, .082), (.080, .0855), (.030, .0855), (.028, .082)], *K, METAL, seg=40, lo=1, kap=False, col=(.6, .6, .6))
    F.spatbord(False, 24, 178, .060, BLACK, flap=True); F.spatbord(True, 88, 200, .058, BLACK, flap=True)
    F.vork(); F.buis([(.905, .765, .070), (.905, .765, -.070)], (.017, .020), BLACK); F.buis([(.914, .775), (.905, .748)], .030, BLACK, lo=1)
    for g in (1, -1): F.buis([(.920, .762, g * .060), (.985, .635, g * .060)], .0135, ALU if not accu else BLACK, col=None if not accu else (.7, .7, .7)); F.buis([(.965, .672, g * .060), (1.040, .505, g * .061), (V - .035, .385, g * .062), (V, .357, g * .062)], [.0185, .0175, .0150, .0125], BLACK, krom=4)
    u = .012 if accu else 0; F.buis([(.838, .952), (.816, 1.010), (.801, 1.055), (.803, 1.118 + u)], [.0185, .0160, .0160, .0180], BLACK, krom=4); F.buis([(.804, 1.120 + u, .030), (.804, 1.120 + u, -.030)], .0185, BLACK, krom=0)
    B = [(.804, 1.120 + u, 0), (.822, 1.136 + u, .070), (.812, 1.158 + u, .160), (.782, 1.150 + u, .235), (.735, 1.120 + u, .282), (.676, 1.082 + u, .305)]; F.buis([(x, z, -l) for x, z, l in B[:0:-1]] + B, .0112, BLACK, krom=5); F.greep([(.777, 1.147 + u, .240), (.735, 1.120 + u, .282), (.672, 1.080 + u, .3065)], .0172, RUBBER)
    F.remhendel((.800, 1.145 + u, .195), (.790, 1.118 + u, .275), (.735, 1.078 + u, .318)); F.rol([(.022, 0), (.022, .008), (.016, .018), (.001, .021)], .800, 1.170 + u, BLACK, .150, 'Z', 18, lo=2)
    if accu: F.buis([(.806, 1.140, 0), (.812, 1.166, 0)], .0105, BLACK, lo=1); F.doos((.074, .056, .013), .813, 1.172, 0, BLACK, rot=(-.5, 0, 0), rnd=.004, lo=1); F.doos((.062, .044, .004), .8105, 1.1795, 0, GLANS, rot=(-.5, 0, 0), rnd=.002, lo=2)
    for g, q in ((1, 0), (-1, .02)): F.buis([(.812, 1.150, g * .165), (.905, 1.120 + q, g * .115), (.950, 1.000, g * .045), (.925, .880, g * .026), (.930, .765, g * .035)], .0026, BLACK, krom=6, lo=2)
    F.buis([(.935, .745), (.985, .765), (1.005, .785)], .006, BLACK, lo=1); F.lamp(1.036, .790, r=.027); F.deel()
    F.zadel(.072, .340, 1.016, .205, (.300, .845, .385, .600) if accu else (.262, .848, .330, .672), penkl=(BLACK, None)); F.drager(-.275, .120, .766, .064, poot=(.0, -.06)); F.standaard(.330, .262); F.trapas(*K, .086 if not accu else .088, arm=BLACK if accu else ALU); F.slot(.165, .665); F.extra(.766, -.275, .945, .820); return F.klaar()
def fstad(): return _stad()
def febike(): return _stad(True)


# ---------- sportieve herenfiets ----------
def fsport():
    F = Rijwiel(1.087, .355); K = (.443, .298); F.wiel(False, .038, .320, (.034, .036), vel_=(BLACK, None)); F.wiel(True, .038, .320, (.030, .036), vel_=(BLACK, None))
    F.buis([(.784, .935), (.862, .757)], .0215, PAINT); F.buis([(.796, .890), (.290, .796)], [(.0165, .0190), (.0150, .0165)], PAINT); F.buis([(.846, .800), (K[0] + .01, K[1] + .012)], [(.021, .025), (.020, .024)], PAINT); F.buis([(.248, .905), (K[0], K[1])], .0162, PAINT); F.rol([(.018, -.038), (.0235, -.036), (.0235, .036), (.018, .038)], *K, PAINT, seg=20, lo=1)
    for g in (1, -1): F.buis([(.292, .790, g * .016), (.150, .575, g * .048), (.0, .355, g * .061)], .0088, PAINT, krom=4); F.buis([(K[0] - .02, K[1], g * .032), (.28, .315, g * .048), (.0, .355, g * .061)], .0105, PAINT, krom=4)
    F.schijf(druppel(K, .090, (0, .355), .046), .044, .078, BLACK, (1.2, 1.2, 1.2), rnd=.010); F.spatbord(False, 40, 176, .052, BLACK, flap=True); F.spatbord(True, 62, 196, .050, BLACK, flap=True)
    F.vork(); F.buis([(.866, .748, .060), (.866, .748, -.060)], (.016, .016), PAINT)
    for g in (1, -1): F.buis([(.868, .752, g * .056), (.950, .575, g * .058), (1.050, .390, g * .060), (1.087, .355, g * .060)], [(.012, .018), (.012, .016), (.010, .012), (.010, .010)], PAINT, krom=4)
    F.buis([(.784, .935), (.762, .985), (.793, 1.046)], [.0175, .0165, .0175], BLACK, krom=3); F.buis([(.795, 1.048, .028), (.795, 1.048, -.028)], .0185, BLACK, krom=0); B = [(.795, 1.048, 0), (.790, 1.054, .090), (.765, 1.066, .190), (.722, 1.070, .270), (.690, 1.070, .312)]; F.buis([(x, z, -l) for x, z, l in B[:0:-1]] + B, .0112, BLACK, krom=5); F.greep([(.750, 1.068, .215), (.722, 1.070, .270), (.686, 1.070, .3165)], .0168, RUBBER)
    F.remhendel((.775, 1.056, .185), (.782, 1.036, .245), (.752, 1.026, .305)); F.rol([(.020, 0), (.020, .008), (.014, .017), (.001, .019)], .785, 1.075, BLACK, .130, 'Z', 18, lo=2)
    for g in (1, -1): F.buis([(.772, 1.058, g * .175), (.880, 1.050, g * .110), (.915, .955, g * .040), (.880, .860, g * .024)], .0026, BLACK, krom=6, lo=2)
    F.buis([(.845, .82), (.885, .826)], .006, BLACK, lo=1); F.lamp(.925, .828, r=.026); F.deel(); F.zadel(.092, .354, .966, .160, (.248, .905, .443, .298), penkl=(BLACK, None)); F.drager(-.226, .130, .757, .060, poot=(.0, -.05)); F.standaard(.310, .262); F.trapas(*K, .080); F.slot(.165, .660); F.extra(.757, -.255, .895, .800); return F.klaar()


# ---------- bakfiets ----------
def fbak():
    F = Rijwiel(1.925, .338, .255); K = (.466, .304); F.wiel(False, .056, .286, (.052, .038), .085, vel_=(BLACK, None)); F.wiel(True, .054, .205, (.032, .040), .082, vel_=(BLACK, None), spaken=28)
    F.buis([(.258, .735), (.295, .630), (.352, .530), (.455, .480), (.620, .474), (.812, .474)], [.027, .030, .031, .029, .027, .026], PAINT, krom=6); F.buis([(.822, .285), (.752, .620), (.688, .945)], [.030, .030, .027], PAINT)
    for g in (1, -1):
        F.buis([(.250, .715, g * .028), (.150, .655, g * .058), (.040, .560, g * .076), (-.012, .455, g * .078), (-.004, .345, g * .074), (.080, .262, g * .070), (.230, .222, g * .062), (.520, .208, g * .060), (.860, .226, g * .070)], .0165, PAINT, krom=5); F.buis([(.010, .360, g * .070), (.220, .385, g * .052), (.420, .400, g * .034), (.500, .470, g * .020)], .013, PAINT, krom=4)
    F.rol([(.080, -.075), (.106, -.066), (.112, -.045), (.112, .050), (.104, .066), (.074, .076)], *K, BLACK, seg=40); F.schijf(druppel(K, .062, (0, .338), .048), .064, .084, BLACK, (1.2, 1.2, 1.2), rnd=.008)
    # de bak: van boven gezien afgerond, naar onderen smaller; dikke schuimwand met een bank erin
    H = lambda t: np.interp(t, (0, .25, .55, .82, 1), (.804, .812, .782, .708, .652)); n = keus(44, 22, 12)
    def ring(k, d=0., z=None):
        """omtrek op hoogte k (0 = onder, 1 = boven), d naar binnen"""
        x0, x1 = (1 - k) * .848 + k * .742 + d, (1 - k) * 1.622 + k * 1.918 - d; w0, w1 = (1 - k) * .200 + k * .310 - d, (1 - k) * .165 + k * .235 - d; P = []
        for i in range(n):
            a = 2 * math.pi * (i + .5) / n; c, q = math.cos(a), math.sin(a); f = lambda v: math.copysign(abs(v) ** (.42 if c > 0 else .28), v); t = (f(c) + 1) / 2; x = x0 + (x1 - x0) * t; w = (w0 + (w1 - w0) * t ** 2.2) * (1 + .10 * math.sin(math.pi * min(1, t * 1.15))); P.append((f(q) * w, x - F.h, (.352 * (1 - k) + H(t) * k) if z is None else z))
        return P
    F.m.grid([ring(k) for k in keus((0, .25, .5, .75, .97), (0, .5, .97), (0, .97))], BLACK, closed=True, col=(1.35, 1.35, 1.4)); F.m.grid([ring(.97), ring(1.0, .008), ring(1.0, .036), ring(.96, .042)], PAINT, closed=True); F.m.grid([ring(.96, .042), ring(.5, .040), ring(.06, .036)], BLACK, closed=True, col=(1.7, 1.7, 1.75)); F.m.poly(ring(.06, .036), BLACK, (1.5, 1.5, 1.5)); F.doos((.40, .27, .075), .985, .575, 0, STOF, ver(.060, .062, .066), rnd=.02, lo=1); F.doos((.42, .06, .26), .880, .70, 0, STOF, ver(.060, .062, .066), (-.14, 0, 0), rnd=.02, lo=1)
    F.schijf(Polygon([(.842, .360), (.868, .236), (.905, .222), (1.575, .222), (1.612, .236), (1.655, .360)]), -.186, .186, PAINT, rnd=.012, n=(60, 30, 12)); F.buis([(.90, .205, .03), (1.35, .195, .05), (1.72, .240, .055)], .009, BLACK, krom=3, lo=1); F.buis([(1.60, .30), (1.70, .420), (1.795, .600), (1.815, .660)], [.030, .032, .030, .030], PAINT, krom=4)
    F.spatbord(False, 32, 186, .072, BLACK, flap=True); F.spatbord(True, 38, 196, .070, BLACK, flap=True)
    F.vork(); F.buis([(1.838, .590, .072), (1.838, .590, -.072)], (.018, .018), BLACK); [F.buis([(1.838, .592, g * .064), (1.882, .430, g * .066), (1.925, .255, g * .066)], [.018, .017, .013], BLACK) for g in (1, -1)]; F.lamp(1.990, .612, r=.027); F.buis([(1.86, .585), (1.965, .600)], .007, BLACK, lo=1)
    F.deel(5, .750, .620); F.buis([(.688, .945), (.668, 1.010), (.698, 1.088)], [.020, .017, .017], BLACK, krom=3); F.buis([(.700, 1.090, .030), (.700, 1.090, -.030)], .0185, BLACK, krom=0); B = [(.700, 1.090, 0), (.720, 1.104, .080), (.708, 1.124, .170), (.665, 1.108, .245), (.545, 1.052, .300)]; F.buis([(x, z, -l) for x, z, l in B[:0:-1]] + B, .0112, BLACK, krom=5); F.greep([(.655, 1.105, .250), (.600, 1.080, .280), (.540, 1.050, .302)], .0172, RUBBER); F.remhendel((.700, 1.112, .200), (.680, 1.082, .275), (.610, 1.045, .318)); F.doos((.075, .055, .015), .735, 1.130, 0, GLANS, rot=(-.4, 0, 0), rnd=.004, lo=1); [F.buis([(.710, 1.115, g * .150), (.800, 1.080, g * .090), (.835, .960, g * .040), (.760, .800, g * .032)], .0028, BLACK, krom=6, lo=2) for g in (1, -1)]; F.deel()
    F.zadel(-.022, .246, .990, .205, (.258, .735, .400, .480), penkl=(BLACK, None)); F.doos((.085, .012, .032), -.092, .690, 0, TAIL, rnd=.003); F.buis([(-.085, .69), (.02, .70), (.10, .64)], .006, BLACK, lo=1)
    F.deel(10, 1.075, .205); [F.buis([(1.08, .205, g * .05), (.90, .200, g * .13), (.845, .200, g * .15)], .012, BLACK, lo=1) for g in (1, -1)]; F.deel(); F.trapas(*K, .092, arm=BLACK); return F.klaar()


# ---------- fatbike ----------
def ffat():
    F = Rijwiel(1.155, .254); K = (.462, .238); F.wiel(False, .098, .192, (.062, .052), vel_=(BLACK, None), lijn=True); F.wiel(True, .098, .192, (.036, .052), .082, vel_=(BLACK, None))
    F.buis([(.848, .800), (.915, .640)], .0255, BLACK); L = [(-.135, .690, 0), (-.110, .690, .060), (-.02, .690, .078), (.250, .692, .078), (.460, .694, .070)]; F.buis([(x, z, -l) for x, z, l in L[:0:-1]] + L, .0165, PAINT, krom=5); F.buis([(.440, .694, .070), (.560, .696, .030), (.680, .700, 0), (.868, .715, 0)], .0165, PAINT, krom=4); F.buis([(.440, .694, -.070), (.560, .696, -.030), (.680, .700, 0)], .0165, PAINT, krom=4)
    for g in (1, -1): F.buis([(.060, .690, g * .078), (.022, .540, g * .084), (-.004, .380, g * .084), (.000, .254, g * .082), (.090, .222, g * .080), (.270, .198, g * .066), (.440, .190, g * .050), (.560, .205, g * .030)], .0155, PAINT, krom=5); F.buis([(.360, .692, g * .075), (.330, .560, g * .078), (.262, .440, g * .080), (.150, .330, g * .082), (.03, .262, g * .082)], .0125, PAINT, krom=4)
    F.rol([(.020, -.052), (.030, -.050), (.030, .050), (.020, .052)], *K, PAINT, seg=20, lo=1); G = [(.505, .205), (.600, .170), (.655, .200), (.900, .665), (.860, .700), (.800, .690)]; F.schijf(Polygon(G), -.047, .047, BLACK, (1.15, 1.15, 1.15), rnd=.010, n=(56, 26, 12)); F.schijf(Polygon([(.02, .60), (.33, .60), (.40, .672), (.02, .672)]), -.055, .055, BLACK, rnd=.012, n=(40, 20, 8))
    T = np.linspace(0, 1, keus(16, 9, 5)); a = np.arange(keus(16, 10, 6)) * 2 * math.pi / keus(16, 10, 6); k = lambda q, e: math.copysign(abs(q) ** e, q); rij = []    # lange bank
    F.deel(7, 0, 1)
    for t in T: w = np.interp(t, (0, .06, .2, .7, .93, 1), (.075, .108, .122, .108, .090, .055)); h = np.interp(t, (0, .06, .5, .94, 1), (.040, .078, .082, .074, .035)); rij.append([(w * k(math.cos(q), .5), -.095 + .575 * t - F.h, .712 + h * (.5 + .5 * k(math.sin(q), .6))) for q in a])
    F.m.grid(rij, LEER2, closed=True, col=(.30, 1.0, 1.0)); F.m.poly(rij[0][::-1], LEER2, (.30, 1.0, 1.0)); F.m.poly(rij[-1], LEER2, (.30, 1.0, 1.0)); F.deel()
    F.spatbord(False, 42, 168, .118, BLACK, ruim=.026); F.spatbord(True, 58, 176, .116, BLACK, ruim=.026)
    F.vork(); [F.buis([(x, z, .098), (x, z, -.098)], (.022, .016), BLACK) for x, z in ((.846, .806), (.914, .642))]
    for g in (1, -1): F.buis([(.843, .815, g * .084), (.985, .520, g * .084)], .0175, BLACK, (1.3, 1.3, 1.3)); F.buis([(.965, .565, g * .084), (1.075, .335, g * .084), (1.155, .254, g * .078)], [.0235, .0225, .017], BLACK, krom=3); F.buis([(.835, .835, g * .035), (.800, .925, g * .060), (.775, 1.030, g * .115), (.765, 1.066, g * .165), (.725, 1.062, g * .260), (.690, 1.056, g * .345)], .0112, BLACK, krom=5)
    F.buis([(.796, .940, .070), (.796, .940, -.070)], .008, BLACK, lo=1); F.greep([(.731, 1.063, .240), (.710, 1.060, .295), (.687, 1.055, .350)], .0172, RUBBER); F.remhendel((.752, 1.060, .200), (.765, 1.040, .260), (.735, 1.025, .330)); [F.buis([(.755, 1.066, g * .190), (.860, 1.040, g * .150), (.905, .930, g * .060), (.900, .820, g * .030)], .0028, BLACK, krom=6, lo=2) for g in (1, -1)]
    F.doos((.140, .034, .225), .914, .738, 0, BLACK, rot=(.43, 0, 0), rnd=.010); F.doos((.100, .006, .135), .9335, .752, 0, WHITE, rot=(.43, 0, 0), rnd=.002, lo=1); F.doos((.082, .008, .116), .9345, .752, 0, GLANS, rot=(.43, 0, 0), rnd=.002, lo=1); F.doos((.050, .010, .042), .944, .775, 0, HEAD, rot=(.43, 0, 0), rnd=.002); F.deel()
    F.doos((.080, .012, .030), -.152, .672, 0, TAIL, rnd=.003); F.standaard(.36, .188, .21, -.080); F.trapas(*K, .074, blad=.086, arm=BLACK); return F.klaar()


ALL = {k: globals()[k] for k in ('fopa', 'foma', 'fstad', 'febike', 'fsport', 'fbak', 'ffat')}

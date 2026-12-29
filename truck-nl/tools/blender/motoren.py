"""Motorfietsen met berijder: BMW R 1250 RT (ook als politiemotor). Maten in meters, opgemeten uit foto's van opzij en van voren.
In de lijsten hieronder is x de afstand vóór de achteras en z de hoogte boven de weg; een derde getal maakt van een punt een hoek."""
from lib import *
import klei as K
from klei import zacht, zij, bol, doos, buis, rol, helft, rbf, breed, draai, smin, Vorm, pchip, krom
from auto import letters, politietekst, vlam, pas, BLAUW, ROOD
from shapely.geometry import Polygon, Point, box as vak
from shapely import affinity
from shapely.ops import unary_union

lin = lambda r, g=None, b=None: tuple(math.sqrt(min(1., q)) for q in ((r, r, r) if g is None else (r, g, b)))   # gewone kleur naar puntkleur
ver = lambda r, g=None, b=None: lin(*(2 * q for q in ((r, r, r) if g is None else (r, g, b))))                     # idem op VCOL en STOF (die staan op half)
ZWART, KUNST, GRIJS, GOUD, ZILVER = ver(.012), ver(.022), ver(.11, .115, .12), ver(.17, .105, .045), ver(.40, .41, .42)
OP = lambda: (.005, .003, .0016)[Q.fijn]

class Fiets:
    """model in opbouw; WB = afstand tussen de assen"""
    def __init__(s, WB): s.m = M('body'); s.h = WB / 2; s.WB = WB
    def U(s, P): return [(p[0] - s.h, *p[1:]) for p in P]
    def p(s, x, z, l=0.): return (l, x - s.h, z)
    def zij(s, P, w, r=.01, x0=0., hoek=False): return zij(s.U(P), w, r, x0, hoek)
    def w(s, P, glad=1e-6):
        """halve breedte door punten (x, z, w)"""
        return rbf([(x - s.h, z, w) for x, z, w in P], glad)
    def v(s, P, E=()):
        """idem, maar met scherpe vouwen"""
        return K.vouw([(x - s.h, z, w) for x, z, w in P], E)
    def buis(s, P, r, k=0., plat=None): return buis([s.p(*q) for q in P], r, k, plat)
    def zet(s, V, mat, tri=(3000, 800, 200), col=(1, 1, 1), beide=False, **k):
        """beide: ook het spiegelbeeld"""
        tri = [round(q * f) for q, f in zip(tri, (.56, .42, .50))]
        if not beide: return K.zet(s.m, V, mat, tri, col, **k)
        K.zet(s.m, V, mat, tri, col, spiegel=True, **k)
    def druk(s, V, G, mat, col=(1, 1, 1), kant='r', o=None, stap=.03):
        """figuur op een vorm. kant r/l: G in (x, z) van opzij, op de rechter- of linkerkant; v/a: G in (x links-rechts, z) van voren of achteren; b: G in (x links-rechts, x langs) van boven"""
        if Q.fijn == 0 and G.area < .004: return
        if Q.fijn < 2: G = G.simplify(.004 if Q.fijn else .008); stap = max(stap, .05 if Q.fijn else .12)
        if G.is_empty: return
        o = (o or 0.) + OP(); d = 1.
        if kant in 'rl': S = 1 if kant == 'r' else -1; K.opdruk(s.m, V, affinity.translate(G, -s.h, 0) if S > 0 else affinity.scale(affinity.translate(G, -s.h, 0), -1, 1, origin=(0, 0)), (S * d, 0, 0), (0, S, 0), (0, 0, 1), mat, col, o, stap, 0.)
        elif kant == 'v': K.opdruk(s.m, V, affinity.scale(G, -1, 1, origin=(0, 0)), (0, 2., 0), (-1, 0, 0), (0, 0, 1), mat, col, o, stap, 0.)
        elif kant == 'a': K.opdruk(s.m, V, G, (0, -2., 0), (1, 0, 0), (0, 0, 1), mat, col, o, stap, 0.)
        else: K.opdruk(s.m, V, affinity.translate(G, 0, -s.h), (0, 0, 2.2), (1, 0, 0), (0, 1, 0), mat, col, o, stap, 0.)
    def vlek(s, P, kant, mat, col=(1, 1, 1), extra=None):
        """kleurvlak met strakke rand voor zet(gebied=...); kanten als bij druk, x = van opzij door en door"""
        G = P if hasattr(P, 'exterior') else Polygon(P)
        if kant != 'v' and kant != 'a': G = affinity.translate(G, *((0, -s.h) if kant == 'b' else (-s.h, 0)))
        return K.vlek(G, kant, mat, col, extra)
    def facet(s, V, G, nx, nz, mat, col=(1, 1, 1), o=.001, bol=(.30, .12)):
        """reflector van een koplamp, van voren gezien"""
        if Q.fijn == 2: K.facetten(s.m, V, affinity.scale(G, -1, 1, origin=(0, 0)), (0, 0., 0), (-1, 0, 0), (0, 0, 1), nx, nz, mat, col, o, bol)
        else: s.druk(V, G, mat, col, 'v', o, .05)
    def tekst(s, V, G, x, z, mat, col, kant, o=0.): s.druk(V, affinity.translate(affinity.scale(G, -1, 1, origin=(0, 0)) if kant in 'lv' else G, x, z), mat, col, kant, o, .02)
    def polis(s, V, h, w, x, z, kant, o):
        """P(vlam)LITIE in blauw met een goudkleurige vlam"""
        G = politietekst(h); k = w / (G.bounds[2] - G.bounds[0]); G = affinity.scale(G, k, k, origin=(0, 0)); v = affinity.scale(affinity.translate(vlam(), -.1535 / .073, 0), h * k, h * k, origin=(0, 0)).buffer(.0005); s.tekst(V, G.difference(v), x, z, PAINT, BLAUW, kant, o); s.tekst(V, v, x, z, VCOL, ver(.42, .24, .02), kant, o)
    def rand(s, rij, r):
        """lichte snijkant rond een kunststof ruit"""
        n = len(rij[0]) - 1; s.m.tube(rij[0] + [q[n] for q in rij[1:]] + rij[-1][::-1][1:] + [q[0] for q in rij[::-1][1:]], r, VCOL, 6, ver(.42, .46, .46))
    def plaat(s, G, d, mat, col=(1, 1, 1), l=0., beide=False):
        """vlakke plaat van dikte d uit figuur G (x, z), staand in de lengte op l meter uit het midden"""
        if Q.fijn < 2: G = G.simplify(.005); G = G if Q.fijn else Polygon(G.exterior) if G.geom_type == 'Polygon' else G
        for S in ((1, -1) if beide else (1,)): K.plaat3(s.m, affinity.translate(G, -s.h, 0), (l * S, 0, 0), (0, 1, 0), (0, 0, 1), d, mat, col)
    def balk(s, a, b, wa, wb, ha, hb, mat, col=None, up=(1, 0, 0)):
        """rechthoekige staaf van a naar b; w = dikte langs up, h = dwars daarop"""
        a, b, up = Vector(a), Vector(b), Vector(up); d = (b - a).normalized(); up = (up - d * up.dot(d)).normalized(); q = d.cross(up); v = [s.m.b.verts.new(p + up * (i * w / 2) + q * (j * h / 2)) for p, w, h in ((a, wa, ha), (b, wb, hb)) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; s.m._f([s.m.b.faces.new([v[i] for i in f]) for f in ((3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7))], mat, col)
    def wiel(s, x, r, b, velg, mat=ALU, col=None, spaken=5, hoek=(6, 17), schijven=(), schijf=(.160, .118), dik=(.032, .022)):
        """band, velg met dubbele spaken en remschijven; draait mee"""
        m, y = s.m, x - s.h; m.wheel = (1, y, r); c = (0, y, r); h = [(velg + .008, -.76), (velg + .014, -.88), (velg + .034, -.985), (velg + .056, -1.), (r - .030, -.88), (r - .012, -.58), (r - .003, -.26)]; h = h if Q.fijn == 2 else [h[0], h[2], h[4], h[6]] if Q.fijn else [h[1], h[4]]; m.lathe([(q, k * b) for q, k in h] + [(r, 0)] * (Q.fijn != 1) + [(q, -k * b) for q, k in h[::-1]], c, RUBBER, 56, 'X', cap=False)
        v = [(velg + .010, -.76), (velg + .008, -.82), (velg - .003, -.80), (velg - .012, -.66), (velg - .021, -.42), (velg - .023, 0)]; v = v if Q.fijn == 2 else [v[1], v[3], v[5]] if Q.fijn else [v[0], v[5]]; m.lathe([(q, k * b) for q, k in v] + [(q, -k * b) for q, k in v[-2::-1]], c, mat, 56, 'X', col, cap=False)
        a_ = lambda a, q, X=0.: (X, y + math.sin(a) * q, r + math.cos(a) * q)
        for i in range(spaken):
            for k in ((-1, 1) if hoek[1] else (0,)): a = 2 * math.pi * i / spaken; s.balk(a_(a + math.radians(k * hoek[0]), .036), a_(a + math.radians(k * hoek[1]), velg - .018), dik[0], dik[1], .022, .016, mat, col)
        m.lathe([(.012, -b * .9), (.030, -b * .88), (.043, -b * .55), (.043, b * .55), (.030, b * .88), (.012, b * .9)], c, mat, 28, 'X', col)
        for X in schijven:
            nb = (0, 5, 16)[Q.fijn]; G = Point(0, 0).buffer(schijf[0], nb).difference(Point(0, 0).buffer(schijf[1], nb)) if nb else None
            if Q.fijn == 2: G = G.difference(unary_union([Point(math.cos(q) * R, math.sin(q) * R).buffer(.0046, 1) for j, R in enumerate(np.linspace(schijf[1] + .010, schijf[0] - .009, 3)) for q in np.arange(18) * 2 * math.pi / 18 + j * .13]))
            if Q.fijn: K.plaat3(m, G, (X, y, r), (0, 1, 0), (0, 0, 1), .005, METAL, None, X)
            if Q.fijn == 2: st = unary_union([Point(0, 0).buffer(schijf[1] + .002, 16).difference(Point(0, 0).buffer(schijf[1] - .010, 16)), Point(0, 0).buffer(.056, 12).difference(Point(0, 0).buffer(.03, 8))] + [affinity.rotate(vak(.05, -.009, schijf[1] - .004, .009), 36 * i, origin=(0, 0)) for i in range(10)]); K.plaat3(m, st, (X, y, r), (0, 1, 0), (0, 0, 1), .008, BLACK, (1.2, 1.2, 1.2), X)
        m.wheel = (0, 0, 0)
    def roundel(s, V, x, z, r, kant):
        """BMW-embleem"""
        c = Point(x, z); k = r * .60; s.druk(V, c.buffer(r, 12), CHROME, kant=kant, o=.001); s.druk(V, c.buffer(r * .93, 12), GLANS, kant=kant, o=.002)
        for i in range(4): s.druk(V, c.buffer(k, 8).intersection(vak(x, z, x + 1, z + 1) if i == 0 else vak(x - 1, z, x, z + 1) if i == 1 else vak(x - 1, z - 1, x, z) if i == 2 else vak(x, z - 1, x + 1, z)), VCOL, ver(.02, .16, .42) if i % 2 else ver(.5), kant=kant, o=.003)
        if Q.fijn == 2:
            for t, a in (('B', 42), ('M', 0), ('W', -42)): s.tekst(V, affinity.rotate(affinity.translate(letters(t, r * .20, 'overpass-latin-800'), 0, r * .765), a, origin=(0, 0)), x, z, VCOL, ver(.5), kant, .003)
    def klaar(s): return [s.m.object(40)]

# ---------- de berijder ----------
def boog(P, n=6):
    """vloeiende lijn door ruimtelijke punten"""
    P = [np.array(q, float) for q in P]; R = []
    for i in range(len(P) - 1):
        a, b, c, d = P[max(i - 1, 0)], P[i], P[i + 1], P[min(i + 2, len(P) - 1)]
        for t in np.arange(n) / n: R.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return R + [P[-1]]
def _plooi(P, o, d, bij, a=.0045, gl=.052, br=.13):
    """dwarse plooien rond een gewricht op afstand `bij` langs een ledemaat"""
    t = (P - o) @ d; return a * np.exp(-((t - bij) / br) ** 2) * np.sin(2 * math.pi * t / gl + 2.6 * K.ruis(P, .06, 3.))
def rijder(F, J, S):
    """J: gewrichten in (x, z, l); S: stijl. Bovenlijf met armen is een geheel, onderlijf met benen ook; plooien bij elleboog, knie en middel"""
    p = lambda k: np.array(F.p(*J[k])); jas, broek = S['jas'], S['broek']; hf, sch, elb, pols, knie, enk, teen, ho = (p(k) for k in ('heup', 'schouder', 'elleboog', 'pols', 'knie', 'enkel', 'teen', 'hoofd')); vl = np.array([0., 1, 1]); E = lambda v: v / np.linalg.norm(v)
    as_ = E((sch - hf) * vl); L = np.linalg.norm((sch - hf) * vl); vo = np.array([0, as_[2], -as_[1]]); k = L / .51; R = np.column_stack([[1, 0, 0], vo, as_]); o = hf * vl; mid = lambda s, u=0., l=0.: o + as_ * s * k + vo * u + np.array([l, 0, 0]); f = S.get('dik', 1.)
    # romp in het eigen assenstelsel: u naar voren, s langs de rug omhoog
    P = [(-.140, .070), (-.158, .16), (-.166, .28), (-.170, .39), (-.155, .49), (-.115, .575), (-.070, .612), (.045, .605), (.100, .54), (.136, .45), (.156, .33), (.168, .22), (.170, .15), (.160, .095), (.10, .070), (0, .062)]
    bw = pchip([(.05, .176), (.14, .168), (.24, .170), (.34, .188), (.43, .204), (.50, .200), (.565, .160), (.62, .085)]); romp = zij([(u * f, s * k) for u, s in P], lambda y, z: bw(z / k) * f, .088).zet(R, o)
    X = [np.array([sg, 1., 1.]) for sg in (1, -1)]; arm = [(sch * x, elb * x, pols * x) for x in X]; lijf = romp
    for a, b, c in arm: lijf = lijf.plus(buis([a + as_ * .012, a + (b - a) * .55, b, b + (c - b) * .5, c], [.080 * f, .073 * f, .066 * f, .060 * f, .053], .02), k=.055)
    lijf = lijf.plus(rol(mid(.612, .006), .070, .075, 'z', .02, R), k=.03)
    for x in X: lijf = lijf.plus(Vorm(lambda P, d=buis([hf * x, hf * x + (knie * x - hf * x) * .5], [.110 * f, .104 * f]): np.maximum.reduce([d(P), .088 * k - (P - o) @ as_, (P - o) @ vo - .125 * f]), lijf.lo, lijf.hi), k=.025)
    basis = lijf.min(Vorm(lambda P: (P - o) @ as_ - S.get('zoom', .080) * k + .006 * K.ruis(P, .09, 5.), lijf.lo, lijf.hi), r=.010)
    def kleed(P):
        d = basis.f(P) - .0045 * K.ruis(P / np.array([1.5, 1, .6]), .105, 3.) - .0022 * K.ruis(P, .045, 9.) - _plooi(P, o, as_, .135 * k, .0050, .046, .050) * (np.abs(P[:, 0]) < .23)
        for x, (a, b, c) in zip(X, arm): z_ = P[:, 0] * x[0] > .16; g = E(b - a); h = E(c - b); la, lb = np.linalg.norm(b - a), np.linalg.norm(c - b); d = d - np.where(z_, _plooi(P, a, g, la, .0055, .050, .075) + _plooi(P, b, h, lb * .86, .0040, .036, .060), 0)
        return d
    jasv = Vorm(kleed, basis.lo - .012, basis.hi + .012); bd = S.get('banden', ()); alles = lambda C, N: np.ones(len(C), bool); hoogte = lambda P: (P - o) @ as_ / k
    def armaf(P):
        """afstand tot de armen; negatief = mouw"""
        d = np.full(len(P), 9.)
        for a, b, c in arm:
            a2 = a + (b - a) * .10
            for q, e in ((a2, b), (b, c)): w = np.clip((P - q) @ (e - q) / ((e - q) @ (e - q)), 0, 1); d = np.minimum(d, np.linalg.norm(P - q - w[:, None] * (e - q), axis=1))
        return d - .100
    romp_ = lambda g: lambda P: np.maximum(g(P), -armaf(P)); GZ = []
    if 'schouders' in S: GZ.append((lambda P: np.maximum(.47 - hoogte(P), (P - o) @ vo - .4), alles, STOF, S['schouders']))
    for i in range(0, len(bd), 2): GZ.append((romp_(lambda P, a=bd[i], b=bd[i + 1]: np.maximum(a - hoogte(P), hoogte(P) - b) * k), alles, STOF, S['band']))
    for a, b, c in arm:
        for deel, t0, t1 in S.get('armbanden', ()):
            q, e = (a, b) if deel == 0 else (b, c); l = np.linalg.norm(e - q); d_ = (e - q) / l; GZ.append((lambda P, q=q, d_=d_, l=l, t0=t0, t1=t1: np.maximum.reduce([t0 * l - (P - q) @ d_, (P - q) @ d_ - t1 * l, np.linalg.norm(P - q - ((P - q) @ d_)[:, None] * d_, axis=1) - .110]), alles, STOF, S['band']))
    F.zet(jasv, STOF, S.get('tri', (6400, 1900, 480)), jas, gebied=GZ if Q.fijn else GZ[-1:])
    # onderlijf
    been = [(hf * x, knie * x, enk * x) for x in X]; bek = bol(mid(.040, -.012), (.166 * f, .142 * f, .112), R); lijf2 = bek
    for a, b, c in been: lijf2 = lijf2.plus(buis([a, a + (b - a) * .5, b, b + (c - b) * .45, c], [.098 * f, .092 * f, .076, .068, .058], .02).plus(bol(b + E(b - (a + c) / 2) * .020, (.060, .050, .066)), k=.03), k=.05)
    bb = S.get('beenbanden', ()); basis2 = lijf2
    def kleed2(P):
        d = basis2.f(P) - .0055 * K.ruis(P / np.array([1.2, 1, .8]), .11, 13.) - .0022 * K.ruis(P, .05, 4.)
        for x, (a, b, c) in zip(X, been): z_ = P[:, 0] * x[0] > .05; g = E(b - a); h = E(c - b); la, lb = np.linalg.norm(b - a), np.linalg.norm(c - b); d = d - np.where(z_, _plooi(P, a, g, .12, .0025, .060, .070) + _plooi(P, b, h, .07, .0050, .048, .050) + _plooi(P, b, h, lb * .92, .0045, .040, .060), 0)
        return d
    brv = Vorm(kleed2, basis2.lo - .012, basis2.hi + .012); BZ = []
    for x, (a, b, c) in zip(X, been):
        l = np.linalg.norm(c - b); d_ = (c - b) / l
        for i in range(0, len(bb), 2): BZ.append((lambda P, b=b, d_=d_, l=l, t0=bb[i], t1=bb[i + 1]: np.maximum.reduce([t0 * l - (P - b) @ d_, (P - b) @ d_ - t1 * l, np.linalg.norm(P - b - ((P - b) @ d_)[:, None] * d_, axis=1) - .115]), alles, STOF, S['band']))
        if 'bies' in S: n_ = np.array([x[0], 0, 0]); u_ = E(b - a); w_ = E(np.cross(n_, u_)) ; BZ.append((lambda P, a=a, b=b, u_=u_, w_=w_, x=x: np.maximum.reduce([np.abs((P - a) @ w_ + .012) - .016, .10 - (P - a) @ u_, (P - a) @ u_ - np.linalg.norm(b - a) * .82, .05 - (P[:, 0] - a[0]) * x[0]]), alles, STOF, S['band']))
    F.zet(brv, STOF, S.get('trib', (4200, 1250, 330)), broek, gebied=BZ)
    # laarzen, handschoenen met vingers om de greep
    for x, (a, b, c), (d_, e_, w_) in zip(X, been, arm):
        t2 = teen * x; hak = c + np.array([0, -.050, -.090]); v = E(t2 - hak); nz = np.array([0, -v[2], v[1]]); schacht = buis([c + (b - c) * .30, c, c + np.array([0, -.010, -.045])], S.get('schacht', (.068, .062, .056)), .02); voet = buis([hak + v * .020 + nz * .030, hak + v * .12 + nz * .036, t2 - v * .03 + nz * .010, t2], [.044, .046, .038, .030], .03); laars = schacht.plus(voet, k=.035).min(Vorm(lambda P, q=hak - nz * .004, n=nz: (P - q) @ n, (-9, -9, -9), (9, 9, 9)), r=.006); F.zet(laars.ruw(.0016, .04), BLACK, (1100, 300, 80), S.get('laars', (1.1, 1.1, 1.1)))
        zool = Vorm(lambda P, q=hak - nz * .004, n=nz: np.abs((P - q) @ n + .006) - .008, (-9, -9, -9), (9, 9, 9)); vz = voet.dik(.004); F.zet(vz.en(zool, r=.002), RUBBER, (300, 80, 0)) if Q.fijn else None
        ga, gb = np.array(F.p(*J['greep0'])) * x, np.array(F.p(*J['greep1'])) * x; gd = E(gb - ga); g = ga + (gb - ga) * .46; ar = E(e_ - w_); up = E(np.cross(gd, np.cross(E(g - w_), gd))); bo = E(np.cross(gd, up)) * (1 if np.cross(gd, up)[2] > 0 else -1); hand = buis([w_ - E(w_ - e_) * .015, w_ + (g - w_) * .45 + bo * .018, g + bo * .032 - up * .004], [.040, .038, .030], .02).plus(buis([g + bo * .032 - gd * .030, g + bo * .032 + gd * .030], .022), k=.02)
        if Q.fijn == 2:
            for i in range(4): q = g + gd * (-.036 + i * .024); hand = hand.plus(buis([q + bo * .034, q + up * .030 + bo * .018, q + up * .034 - bo * .010, q + up * .012 - bo * .030], [.0125, .012, .011, .010], .004), k=.006)
            hand = hand.plus(buis([g - gd * .045 * np.sign(gd[0] * x[0]) + bo * .02 - up * .01, g - gd * .050 * np.sign(gd[0] * x[0]) - bo * .026 + up * .004], [.013, .011]), k=.01)
        else: hand = hand.plus(buis([g - gd * .035, g + gd * .035], .036), k=.01)
        F.zet(hand, STOF, (1500, 260, 60), S['handschoen'])
    # helm: schaal, kinstuk, vizier, sierstroken
    Rh = draai(J.get('knik', 0.)); q = lambda x, y, z: ho + Rh @ np.array([x, y, z]); schaal = bol(ho, (.127, .156, .147), Rh).plus(bol(q(0, .058, -.082), (.100, .108, .098), Rh), k=.05); schaal = schaal.min(bol(q(0, -.004, -.215), (.098, .118, .118), Rh), r=.012)
    lo = lambda P: (P - ho) @ Rh; ooghoek = K.veelhoek(krom([(.060, .046), (.120, .056), (.21, .050), (.21, -.046), (.130, -.060), (.085, -.044), (.050, -.004)])); kijk = lambda P: ooghoek(lo(P)[:, 1], lo(P)[:, 2]); alles = lambda C, N: np.ones(len(C), bool)
    HZ = [(lambda P, g=g: g(lo(P)), alles, mt, kl) for g, mt, kl in S.get('helmstroken', ())] + [(lambda P: kijk(P) - .004, alles, VCOL, ver(.010)), (kijk, alles, S.get('vizier', GLANS), (1., 1., 1.))]; F.zet(schaal, S['helmmat'], (2600, 760, 190), S['helm'], gebied=HZ if Q.fijn else HZ[-1:])
    F.zet(buis([mid(.60, .0), q(0, -.006, -.10)], .064), STOF, (150, 40, 0), ver(.01)); return dict(romp=jasv, mid=mid, as_=as_, vo=vo)

# ---------- BMW R 1250 RT ----------
RT = dict(WB=1.485)
def rt(politie=False):
    F = Fiets(1.485); m = F.m; Z = F.zij; P1 = PAINT; W = lambda *a, **k: F.zet(*a, **k)
    F.wiel(1.485, .300, .060, .216, schijven=(.068, -.068)); F.wiel(0., .315, .090, .216, hoek=(7, 16), schijven=(-.072,), schijf=(.138, .095), dik=(.055, .035))
    # ---- zijkuip: bovenste afschuining, middenband, onderkant die naar binnen loopt
    wb = F.w([(.87, .83, .335), (1.05, .80, .372), (1.10, .90, .372), (1.20, .885, .368), (1.35, .835, .330), (1.50, .775, .262), (1.57, .73, .222)], 1e-4); wo = F.w([(.88, .80, .345), (1.05, .79, .376), (1.30, .745, .350), (1.52, .70, .262), (1.0, .62, .322), (1.15, .53, .262), (1.24, .56, .275), (1.38, .65, .292), (1.20, .66, .338)], 1e-4); rug = pchip(F.U([(.84, .815), (.95, .865), (1.10, .905), (1.20, .888), (1.35, .838), (1.50, .778), (1.60, .74)]))
    def wk(y, z): return np.maximum(smin(wb(y, z), wo(y, z), .012) - zacht(z - rug(y), .010) * .75, .02)
    KUIP = [(.868, .828, 1), (.93, .878), (1.0, .926), (1.083, .972, 1), (1.20, .925), (1.35, .862), (1.45, .815), (1.53, .778), (1.565, .738), (1.572, .700, 1), (1.45, .690, 1), (1.38, .652), (1.30, .602), (1.245, .572, 1), (1.240, .55), (1.228, .532), (1.15, .528, 1), (1.128, .62), (1.05, .708), (.95, .77)]
    vol = Z(KUIP, wk, .011); kuip = vol if not Q.fijn else vol.min(Z([(.945, .79), (1.03, .875), (1.10, .918), (1.22, .872), (1.40, .785), (1.62, .72), (1.62, .60), (1.40, .55), (1.0, .45), (.80, .55), (.82, .69)], lambda y, z: wk(y, z) - .025, .004)); W(kuip, P1, (6000, 1300, 260), gebied=_strepen(F, KUIPSTREEP) if politie else ())
    # luchtuitlaat achter de kuip: grijze rand, zwart gat
    UIT = [(.868, .815, 1), (.95, .765), (1.05, .702), (1.13, .612), (1.155, .528, 1), (1.09, .535), (1.02, .558), (.955, .620), (.905, .700)]; uit = Z(UIT, lambda y, z: wk(y, z) - .010, .006); W(uit, VCOL, (1100, 320, 90), GRIJS, gebied=[F.vlek(krom([(.890, .775, 1), (.96, .735), (1.05, .672), (1.11, .600), (1.125, .553, 1), (1.05, .568), (.985, .620), (.930, .690)]), 'x', GRILLE, (.8, .8, .8))])
    W(Z([(.90, .79), (1.10, .78), (1.30, .74), (1.42, .72), (1.36, .64), (1.22, .56), (1.12, .535), (1.0, .56), (.92, .66)], lambda y, z: wk(y, z) - .050, .02), BLACK, (700, 240, 80), (.7, .7, .7))
    # ---- neus met koplamp
    wn = F.w([(1.15, 1.07, .325), (1.15, .95, .368), (1.25, 1.08, .300), (1.25, .97, .350), (1.35, 1.06, .262), (1.35, .95, .318), (1.35, .85, .322), (1.45, 1.01, .225), (1.45, .90, .272), (1.45, .78, .282), (1.52, .98, .182), (1.52, .88, .228), (1.52, .75, .240), (1.58, .95, .135), (1.58, .85, .182), (1.58, .73, .194), (1.63, .90, .075), (1.63, .82, .118), (1.63, .72, .138), (1.665, .80, .030), (1.668, .72, .060)], 2e-4)
    NEUS = [(1.185, 1.112, 1), (1.25, 1.085), (1.32, 1.085), (1.42, 1.055), (1.52, 1.005), (1.60, .950), (1.640, .885), (1.664, .800), (1.672, .735), (1.664, .700, 1), (1.60, .690), (1.535, .706, 1), (1.50, .765), (1.45, .835), (1.40, .868), (1.32, .915), (1.22, .990), (1.18, 1.05)]
    sp = lambda P: P + [(-q[0], *q[1:]) for q in P[::-1] if q[0] > 0]   # van voren: rechterhelft plus spiegelbeeld
    neus = Z(NEUS, wn, .014).en(K.voor(sp([(0, .698, 1), (.030, .694), (.047, .672, 1), (.100, .699), (.160, .742), (.220, .800), (.272, .862), (.40, .93, 1), (.40, 1.2, 1), (0, 1.2, 1)])), r=.007)
    GLS = Polygon(krom(F.U([(1.446, 1.006, 1), (1.460, .940), (1.483, .884), (1.515, .840), (1.560, .803), (1.612, .762), (1.640, .728), (1.648, .690, 1), (1.76, .69, 1), (1.76, 1.03, 1), (1.60, 1.03, 1)]))); GLV = sp([(0, .960, 1), (.060, .957), (.082, .949), (.100, .935, 1), (.172, .982), (.236, 1.006, 1), (.32, 1.02, 1), (.32, .80, 1), (.195, .800, 1), (.150, .794), (.110, .778), (.088, .748), (.074, .715), (.070, .69, 1), (0, .69, 1)])
    g1, g2 = K.veelhoek(np.array(GLS.exterior.coords)[:-1]), K.veelhoek(krom(GLV)); glas = lambda X: np.maximum(g1(X[:, 1], X[:, 2]), g2(X[:, 0], X[:, 2])); voor = lambda C, N: N[:, 1] > -.2
    ZN = (_strepen(F, NEUSSTREEP) + [F.vlek([(sg * a, b) for a, b in ((.090, .922), (.107, 1.020), (.122, 1.014), (.186, .982))], 'v', PAINT, k) for sg, k in ((1, BLAUW), (-1, ROOD))]) if politie else []
    ZN += [F.vlek([(-.098, .930), (.098, .930), (.114, 1.03), (-.114, 1.03)], 'v', BLACK, (.7, .7, .7), lambda X: 1.46 - F.h - X[:, 1]), F.vlek([(1.472, .860), (1.340, .980), (1.28, 1.026), (1.20, 1.01), (1.21, .92), (1.31, .895), (1.37, .872), (1.43, .856)], 'x', BLACK), F.vlek(krom([(1.285, 1.008, 1), (1.340, .967), (1.443, .886, 1), (1.395, .884), (1.335, .922), (1.292, .964)]), 'x', CHROME, (.74, .75, .78)), (lambda X: glas(X) - .0032, voor, BLACK, (.5, .5, .5)), (glas, voor, GLANS, (1.35, 1.38, 1.42))]
    W(neus, P1, (3400, 1000, 260), gebied=ZN[-1:] if Q.fijn == 0 else ZN)
    mod = Polygon(krom(sp([(0, .766), (.045, .771), (.058, .787), (.068, .83), (.077, .925), (.069, .949), (0, .954)]))); F.druk(neus, mod, CHROME, (.30, .30, .32), 'v', .0005, .02); F.facet(neus, mod.buffer(-.004), 9, 4, CHROME, (.92, .92, .95), .0034); F.facet(neus, vak(-.044, .868, .044, .912), 6, 1, HEAD, (1, 1, 1), .0046)
    for sg in (1, -1):
        c = Point(sg * .153, .893); F.druk(neus, c.buffer(.041, 12).difference(c.buffer(.036, 12)), DRL, (1, 1, 1), 'v', .0012, .015); F.druk(neus, c.buffer(.036, 12).difference(c.buffer(.029, 12)), CHROME, (.50, .51, .53), 'v', .0012, .015); F.facet(neus, c.buffer(.029, 12), 1, 1, HEAD, (1, 1, 1), .0032, (.5, .5))
        F.druk(neus, Polygon([(sg * .205, .900), (sg * .226, .935), (sg * .224, .982), (sg * .206, .972), (sg * .194, .930)]), CHROME, (.34, .35, .37), 'v', .001, .02)
    # paneel onder de ruit: loopt met de bocht van de ruit mee; van voren een schild met twee zwarte vinnetjes
    PAN = [(1.590, .970, 1), (1.560, 1.000), (1.500, 1.065), (1.425, 1.145), (1.350, 1.227, 1), (1.10, 1.227, 1), (1.10, 1.05, 1), (1.45, .92, 1)]; vz = pchip([(z, x - F.h) for x, z in ((1.625, .930), (1.590, .970), (1.560, 1.0), (1.500, 1.065), (1.425, 1.145), (1.350, 1.227), (1.270, 1.320))]); buigvlak = Z([(1.590, .970, 1), (1.560, 1.000), (1.500, 1.065), (1.425, 1.145), (1.350, 1.227), (1.270, 1.320, 1), (1.0, 1.320, 1), (1.0, 1.05, 1), (1.45, .92, 1)], lambda y, z: .297 * np.sqrt(np.maximum(1e-4, (vz(z) - y) / .19)), .004); sch = sp([(0, .984), (.070, .989), (.114, 1.006), (.160, 1.052), (.205, 1.096), (.297, 1.166, 1), (.208, 1.192), (.130, 1.208), (0, 1.224)])
    pan = Z(PAN, lambda y, z: .297 * np.sqrt(np.maximum(1e-4, (vz(z) - y) / .19)), .004).en(K.voor(sch), r=.008); W(pan, P1 if politie else BLACK, (2600, 640, 150), gebied=[(lambda P: P[:, 1] - vz(P[:, 2]) + .19 * (P[:, 0] / .297) ** 2 + .011, lambda C, N: np.ones(len(C), bool), BLACK, (.8, .8, .8))] if politie and Q.fijn else ())
    for sg in (1, -1):
        V_ = [(.188, 1.234), (.206, 1.196), (.130, 1.063), (.074, 1.035), (.086, 1.078), (.136, 1.216)]
        if Q.fijn: K.plak(m, buigvlak, Polygon([(-sg * a, b) for a, b in V_]), (0, 0, 0), (-1, 0, 0), (0, 0, 1), .017, BLACK, (.8, .8, .8), .03); K.plak(m, buigvlak, Polygon([(-sg * a, b) for a, b in V_]).buffer(-.007), (0, 0, 0), (-1, 0, 0), (0, 0, 1), .0205, BLACK, (.8, .8, .8), .03)
    # ---- ruit
    mi, ra = ([(1.625, .975), (1.570, 1.060), (1.500, 1.155), (1.415, 1.270), (1.310, 1.400), (1.190, 1.538)], [(1.310, 1.165, .290), (1.265, 1.215, .262), (1.225, 1.280, .245), (1.160, 1.340, .244), (1.100, 1.395, .255), (1.050, 1.440, .275)]) if politie else ([(1.630, .957), (1.575, 1.045), (1.505, 1.135), (1.425, 1.232), (1.325, 1.325), (1.200, 1.402)], [(1.33, 1.150, .288), (1.285, 1.180, .262), (1.250, 1.215, .232), (1.192, 1.262, .216), (1.125, 1.320, .220), (1.066, 1.392, .236)]); nu = (3, 5, 9)[Q.fijn]; rij = []
    def cat(L, t): i = min(int(t * (len(L) - 1)), len(L) - 2); return [pchip([(j / (len(L) - 1), q[k]) for j, q in enumerate(L)])(np.array([t]))[0] for k in range(len(L[0]))]
    for t in np.linspace(0, 1, (4, 6, 11)[Q.fijn]):
        a, b = cat(mi, t), cat(ra, t); rij.append([(b[2] * math.sin(u * 1.35) / math.sin(1.35), a[0] + (b[0] - a[0]) * (1 - math.cos(u * 1.35)) / (1 - math.cos(1.35)) - F.h, a[1] + (b[1] - a[1]) * (1 - math.cos(u * 1.35)) / (1 - math.cos(1.35)) - (0 if t < .97 else .012 * abs(u) ** 6)) for u in np.linspace(-1, 1, 2 * nu + 1)])
    m.grid(rij, GLASS); F.rand(rij, .0032)
    # ---- spiegels met knipperlicht
    SP = [(1.090, .960, 1), (1.088, 1.078, 1), (1.150, 1.094), (1.200, 1.092), (1.245, 1.072), (1.305, 1.005), (1.350, .945), (1.30, .925), (1.20, .938)]; SV = [(.382, .955), (.384, 1.005), (.402, 1.058), (.440, 1.084, 1), (.520, 1.048, 1), (.529, 1.010), (.514, .966, 1), (.47, .950), (.42, .941)]
    s1 = Z(SP, 9., 0.).en(K.voor(SV), r=.011); arm = F.buis([(1.42, .866, .278), (1.35, .886, .306), (1.28, .914, .338), (1.21, .968, .400)], [.012, .023, .034, .046], .02); sv = K.voor(SV); W(s1.plus(arm, k=.03), BLACK, (1700, 460, 110), (1.2, 1.2, 1.2), beide=True, gebied=[(lambda P: np.maximum(sv(P) + .009, P[:, 1] - (1.100 - F.h)), lambda C, N: N[:, 1] < -.5, MIRROR, (1, 1, 1))] if Q.fijn else ())
    for s_, k in (('r', IND_R), ('l', IND_L)): F.druk(neus, Polygon([(1.312, .978), (1.350, .948), (1.405, .902), (1.388, .901), (1.336, .935)]), k, kant=s_, o=.001, stap=.02)
    # ---- tank, kniestukken, buddy, zijpanelen
    wt = F.w([(.60, .90, .115), (.70, .98, .135), (.70, .86, .150), (.80, 1.0, .165), (.80, .88, .200), (.92, .97, .205), (.92, .86, .235), (1.04, .95, .215), (1.08, .86, .225)], 1e-3); TANK = [(.605, .885), (.64, .945), (.70, .998), (.78, 1.026), (.87, 1.022), (.95, .998), (1.03, .982), (1.09, .97, 1), (1.09, .82, 1), (.90, .80), (.75, .80), (.63, .84)]; tank = Z(TANK, wt, .055); W(tank, P1, (1700, 480, 130), gebied=[F.vlek([(-.050, .55), (.050, .55), (.062, .75), (.055, 1.2), (-.055, 1.2), (-.062, .75)], 'b', BLACK, (1.1, 1.1, 1.1))])
    KNIE = [(.60, .855), (.655, .915), (.70, .928), (.80, .882), (.885, .838), (.925, .800), (.918, .72), (.90, .665), (.865, .625), (.78, .598), (.70, .618), (.635, .66), (.60, .73)]; wkn = F.w([(.60, .80, .150), (.60, .70, .150), (.72, .90, .175), (.72, .75, .185), (.72, .62, .172), (.86, .84, .262), (.86, .72, .262), (.88, .64, .225), (.92, .78, .290)], 1e-3); W(Z(KNIE, wkn, .016), VCOL, (1300, 380, 100), ver(.045, .047, .05) if not politie else ver(.03), beide=False)
    BUD = [(.185, .845), (.20, .790), (.235, .735), (.29, .692), (.36, .668), (.45, .664), (.54, .684), (.61, .735), (.655, .800), (.66, .765), (.63, .690), (.55, .640), (.42, .628), (.30, .640), (.21, .700), (.16, .78)]; wbd = lambda y, z: np.interp(y + F.h, [.15, .28, .42, .55, .66], [.150, .172, .165, .125, .085]); W(Z(BUD, wbd, .026), BLACK, (1300, 380, 110), (.92, .92, .92))
    PAS = [(-.135, .885), (-.05, .903), (.05, .903), (.145, .895), (.192, .868), (.212, .800), (.25, .730), (.29, .680), (.20, .685), (.08, .755), (-.05, .820), (-.13, .850)]; W(Z(PAS, lambda y, z: np.interp(y + F.h, [-.14, .05, .18, .30], [.118, .150, .160, .150]), .028), BLACK, (1000, 300, 90), (.92, .92, .92))
    ZIJP = [(-.20, .852), (-.02, .812), (.10, .742), (.18, .690), (.30, .662), (.42, .643), (.55, .650), (.66, .672), (.76, .655), (.80, .612), (.70, .598), (.50, .596), (.30, .598), (.14, .604), (.05, .66), (-.10, .75)]; W(Z(ZIJP, lambda y, z: np.interp(y + F.h, [-.20, .05, .20, .45, .62, .80], [.130, .158, .176, .178, .182, .205]), .012), P1, (1200, 340, 90))
    # ---- motorblok: carter, cilinders met koelribben, kleppendeksels
    W(doos(F.p(.86, .42), (.25, .34, .30), .05).plus(doos(F.p(1.06, .40), (.20, .16, .30), .04), doos(F.p(.62, .36), (.22, .30, .22), .05), k=.03), VCOL, (900, 300, 90), ver(.13, .135, .14)); W(doos(F.p(.62, .55), (.28, .40, .20), .05), BLACK, (300, 110, 50), (.8, .8, .8))
    KLEP = [(.712, .490), (.735, .535), (.775, .560), (.84, .567), (.92, .562), (.975, .538), (1.012, .490), (1.005, .440), (.975, .405), (.91, .388), (.82, .385), (.755, .398), (.720, .432)]
    for sg in (1, -1):
        dx = 0. if sg > 0 else .035; k = [(a + dx, b) for a, b in KLEP]; kd = zij(F.U(k), lambda y, z, dx=dx: .064 - np.maximum(0, np.hypot((y + F.h - .865 - dx) * .82, (z - .475) * 1.15) - .050) * .52, .012).zet(None, (sg * .335, 0, 0)); bl = zij(F.U([(.865 + dx + (a - .865 - dx) * .93, .475 + (b - .475) * .92) for a, b in k]), .075, .02).zet(None, (sg * .235, 0, 0)); s_ = 'r' if sg > 0 else 'l'; U_ = Polygon([(.765, .498), (.806, .551), (.838, .555), (.830, .523), (.905, .470), (.922, .462), (.925, .448), (.895, .432), (.862, .430), (.800, .455)] if sg > 0 else [(.856, .535), (.820, .528), (.771, .482), (.766, .456), (.791, .436), (.897, .415), (.938, .438), (.928, .450), (.815, .462), (.807, .479)]); W(kd, VCOL, (1300, 380, 90), ver(.38, .39, .40), gebied=[F.vlek(U_, s_, BLACK, (1.1, 1.1, 1.1))] + [F.vlek(Point(a + dx, b).buffer(.0085, 4), s_, VCOL, ver(.10)) for a, b in ((.742, .455), (.985, .495), (.78, .545 if sg > 0 else .40))]); W(bl, VCOL, (500, 160, 60), ver(.10, .105, .11))
        if Q.fijn == 2:
            for i in range(8): F.plaat(Polygon(krom([(.865 + dx + (a - .865 - dx) * 1.02, .475 + (b - .475) * 1.0) for a, b in k], 3)), .0024, VCOL, ver(.20, .205, .21), sg * (.170 + i * .0135))
    # radiateurhuizen, bodemplaat, voorpan
    W(doos(F.p(1.20, .60), (.40, .10, .24), .04), BLACK, (300, 110, 40), (.7, .7, .7)); W(Z([(1.02, .395), (1.08, .40), (1.15, .34), (1.185, .26), (1.18, .175), (1.02, .172), (.90, .185), (.70, .20), (.68, .235), (.90, .25), (.98, .30)], .155, .02), BLACK, (900, 260, 80))
    W(Z([(.70, .54), (.755, .50), (.72, .42), (.80, .345), (.90, .335), (.93, .27), (.86, .215), (.72, .215), (.665, .25), (.655, .38)], .205, .02), BLACK, (700, 200, 60))
    # uitlaat: bocht, demper rechts
    ch = ver(.36, .30, .24)
    for sg in (1, -1): W(F.buis([(.885, .40, sg * .285), (.925, .345, sg * .275), (.985, .285, sg * .235), (.985, .225, sg * .185), (.92, .192, sg * .155), (.78, .184, sg * .12), (.62, .186, sg * .08)], .0215, .02), CHROME, (620, 200, 60), (.85, .78, .68))
    W(doos(F.p(.50, .195), (.26, .30, .085), .03), BLACK, (200, 80, 40)); W(F.buis([(.52, .205, .10), (.44, .225, .155), (.34, .268, .185)], [.030, .032, .036], .02), CHROME, (420, 140, 40))
    dem = Z([(.36, .238, 1), (.30, .240), (.10, .262), (-.10, .290), (-.205, .318, 1), (-.245, .372), (-.255, .440, 1), (-.235, .472), (-.195, .474, 1), (.0, .428), (.20, .366), (.36, .312, 1)], .054, .022).zet(None, (.192, 0, 0)); W(dem.min(rol(F.p(-.262, .405, .192), .024, .10, 'y', 0.)), CHROME, (1100, 320, 90), (.80, .81, .83)); W(rol(F.p(-.215, .405, .192), .030, .02, 'y', 0.), BLACK, (120, 40, 0), (.3, .3, .3))
    # ---- achterframe, cardan en wielaandrijving links
    G = Polygon([(.055, .500), (.10, .545), (.20, .568), (.255, .568), (.455, .432), (.440, .400), (.36, .425), (.305, .408), (.255, .358), (.215, .352), (.200, .385), (.235, .440), (.185, .478), (.12, .492)]).difference(Polygon([(.118, .528), (.200, .548), (.258, .496), (.20, .500)])); F.plaat(G, .022, VCOL, ver(.36, .37, .38), .150, True)
    W(rol(F.p(.068, .468, .135), .030, .05, 'x', .004), VCOL, (160, 60, 0), ver(.30, .31, .32)); W(F.buis([(.52, .37, -.115), (.28, .345, -.128), (.02, .318, -.115)], [.050, .046, .062], .02), VCOL, (700, 220, 70), ver(.34, .35, .36)); W(rol(F.p(.0, .315, -.128), .078, .085, 'x', .02), VCOL, (400, 130, 40), ver(.34, .35, .36)); W(rol(F.p(.0, .315, -.172), .034, .012, 'x', .003), BLACK, (120, 40, 0)); W(F.buis([(.46, .27, -.13), (.05, .245, -.135)], .014), VCOL, (120, 50, 0), ver(.34))
    # voetsteunen, schakelpedaal, middenbok
    for sg in (1, -1): W(doos(F.p(.555, .252, sg * .215), (.085, .040, .022), .008), BLACK, (120, 40, 0)); W(F.buis([(.50, .33, sg * .150), (.555, .255, sg * .170)], .014), VCOL, (120, 40, 0), ver(.34))
    W(F.buis([(.58, .20, .14), (.44, .178, .155), (.33, .180, .15)], .011), BLACK, (140, 50, 0)); W(F.buis([(.58, .20, -.14), (.44, .178, -.155), (.33, .180, -.15)], .011), BLACK, (140, 50, 0))
    # ---- voorvork en spatbord
    for sg in (1, -1):
        W(F.buis([(1.335, .640, sg * .124), (1.432, .415, sg * .122)], .0205), VCOL, (180, 70, 30), GOUD); W(F.buis([(1.322, .665, sg * .124), (1.350, .592, sg * .124)], .030), VCOL, (140, 50, 0), ZILVER); W(F.buis([(1.418, .447, sg * .122), (1.468, .330, sg * .116), (1.490, .298, sg * .108)], [.026, .027, .030], .01), VCOL, (320, 100, 30), ver(.36, .37, .38)); W(rol(F.p(1.485, .300, sg * .118), .024, .03, 'x', .003), VCOL, (100, 30, 0), ver(.30))
        W(doos(F.p(1.395, .345, sg * .088), (.055, .066, .125), .014, draai(.42)), BLACK, (300, 90, 0), (1.1, 1.1, 1.1)); m.box((.006, .034, .058), F.p(1.366, .508, sg * .149), VCOL, rot=(.40, 0, 0), bevel=.003, col=ver(.5, .16, .01))
    ax = F.p(1.485, .300); SPB = [(1.325, .600, 1), (1.40, .640), (1.55, .640), (1.70, .585), (1.775, .500, 1), (1.70, .505), (1.60, .515), (1.50, .535), (1.42, .562), (1.335, .570, 1)]; spb = rol(ax, .334, .238, 'x', .060).en(Z(SPB, .2, .004), r=.004); spb = spb.min(rol(ax, .318, .208, 'x', .055)) if Q.fijn else spb; W(spb, P1, (1300, 380, 110)); W(rol(ax, .326, .246, 'x', .05).en(Z([(1.335, .590, 1), (1.42, .562), (1.50, .535), (1.585, .512, 1), (1.525, .440), (1.480, .365, 1), (1.438, .372), (1.395, .470)], .2, .004), r=.003).min(rol(ax, .312, .222, 'x', .045)), VCOL, (700, 200, 50), ver(.07, .073, .078))
    W(rol(ax, .328, .13, 'x', .03).en(Z([(1.335, .60), (1.26, .54), (1.175, .385), (1.185, .37), (1.25, .45), (1.36, .55)], .2, .004)).min(rol(ax, .314, .5, 'x')), BLACK, (260, 80, 0))
    # ---- stuur, dashboard
    W(Z([(1.02, 1.00), (1.06, 1.08), (1.15, 1.135), (1.28, 1.17), (1.34, 1.15), (1.36, 1.05), (1.20, .95), (1.04, .94)], lambda y, z: np.interp(y + F.h, [1.02, 1.15, 1.36], [.17, .235, .225]), .03), BLACK, (900, 260, 80), (1.1, 1.1, 1.1)); m.box((.20, .012, .085), F.p(1.085, 1.085), GLANS, rot=(-.62, 0, 0), bevel=.004)
    g0, g1 = np.array(F.p(.945, 1.092, .285)), np.array(F.p(.815, 1.082, .432))
    for sg in (1, -1):
        X = np.array([sg, 1, 1]); W(buis([np.array(F.p(1.02, 1.045, .05)) * X, np.array(F.p(1.02, 1.09, .17)) * X, g0 * X], .0145, .02), VCOL, (260, 90, 0), ver(.05)); m.tube([tuple(g0 * X), tuple(g1 * X)], .0175, RUBBER, 12); m.box((.052, .072, .046), F.p(.975, 1.102, sg * .245), BLACK, rot=(0, 0, sg * .5), bevel=.008); W(F.buis([(1.03, 1.085, sg * .245), (1.03, 1.075, sg * .30), (.955, 1.068, sg * .415)], .0065, .01), VCOL, (140, 50, 0), ver(.08)); m.box((.062, .058, .040), F.p(1.030, 1.132, sg * .215), VCOL, rot=(0, 0, sg * .3), bevel=.008, col=ver(.05))
    # ---- koffers
    KOF = [(-.392, .905, 1), (-.20, .878), (-.05, .846), (.06, .795), (.115, .745), (.158, .690, 1), (.135, .615), (.095, .550), (.045, .498), (-.02, .470), (-.075, .463), (-.22, .505), (-.425, .558), (-.436, .580), (-.418, .660), (-.392, .790)]; wkf = lambda y, z: .118 + 0 * y - np.maximum(0, y + F.h) ** 1.6 * .8 - np.maximum(0, .60 - z) * .28 - np.maximum(0, z - .80) * .22; kf = zij(F.U(KOF), wkf, .032).zet(None, (.352, 0, 0)); DEK = [(.052, .752 if politie else .712), (.046, .772), (.014, .808), (-.045, .842), (-.120, .872), (-.120, 1.05), (-.60, 1.05)] + ([(-.60, .752)] if politie else [(-.60, .60), (-.405, .598), (-.380, .636), (-.330, .650), (-.225, .722)])
    ZK = [F.vlek(DEK, 'x', P1, extra=None if politie else lambda X: .29 - X[:, 0])] + ([F.vlek([(-.372, .735), (.051, .735), (.052, .690), (.044, .632), (.026, .588), (.012, .575), (-.388, .575)], 'r', P1)] if politie else []); W(kf, BLACK, (1900, 560, 150), (1.15, 1.15, 1.15), beide=True, gebied=ZK)
    if not politie:
        for s_ in 'rl': F.druk(kf if s_ == 'r' else kf.spiegel(), vak(-.372, .705, -.285, .738), BLACK, kant=s_, o=.004); F.tekst(kf if s_ == 'r' else kf.spiegel(), letters('BMW', .018, 'overpass-latin-800'), -.328, .7215, VCOL, ver(.45), s_, .005)
    # rek, achterlicht, kentekenhouder
    for sg in (1, -1): W(F.buis([(.115, .775, sg * .172), (.060, .850, sg * .172), (.0, .904, sg * .165), (-.09, .922, sg * .150), (-.27, .932, sg * .125)], .0135, .02, ((1, 0, 0), .8)), VCOL, (360, 120, 40), ver(.40, .41, .42))
    W(Z([(-.13, .905), (-.13, .922), (-.27, .934), (-.41, .948), (-.415, .938), (-.28, .912)], .135, .006).min(doos(F.p(-.24, .92), (.14, .09, .1), .02)), BLACK, (320, 100, 40))
    W(Z([(-.05, .84), (-.20, .872), (-.32, .872), (-.352, .845), (-.330, .770), (-.27, .735), (-.10, .72), (.05, .70)], lambda y, z: np.interp(y + F.h, [-.35, -.2, .05], [.128, .140, .150]), .02), BLACK, (600, 180, 60))
    al = Z([(-.300, .858), (-.352, .850), (-.366, .815), (-.350, .782), (-.300, .775)], lambda y, z: .148 - np.maximum(0, .83 - z) * .9, .012); W(al, CHROME, (420, 130, 40), (.88, .89, .91)); F.druk(al, vak(-.075, .795, .075, .845), TAIL, kant='a', stap=.03); [F.druk(al, vak(min(a, b), .805, max(a, b), .846), k, kant='a', stap=.03) for a, b, k in ((.085, .130, IND_R), (-.130, -.085, IND_L))]
    W(Z([(-.25, .755), (-.33, .760), (-.400, .665), (-.475, .475), (-.478, .415), (-.440, .412), (-.405, .500), (-.335, .640), (-.25, .690)], .088, .008), BLACK, (420, 130, 50)); n = Vector((0, -1, .38)).normalized(); c = Vector(F.p(-.450, .560)); up = Vector((0, .38, 1)).normalized(); q = [c + Vector((a * .105, 0, 0)) + up * (b * .0715) + n * .010 for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; m.poly([tuple(v) for v in q], PLAATM, None, [(0, 0), (1, 0), (1, 1), (0, 1)]); q = [c + Vector((a * .110, 0, 0)) + up * (b * .0765 - .004) + n * .006 for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; m.poly([tuple(v) for v in q], BLACK); m.box((.055, .008, .022), F.p(-.402, .690), TAIL, rot=(-.36, 0, 0), bevel=.002)
    W(rol(F.p(0, .315), .345, .15, 'x', .03).en(Z([(-.40, .50), (-.30, .60), (0., .72), (.20, .66), (.30, .50), (.25, .45), (.10, .60), (-.10, .62), (-.30, .52)], .2)).min(rol(F.p(0, .315), .332, .5, 'x')), BLACK, (260, 80, 0))
    # ---- emblemen
    if Q.fijn:
        for s_ in 'rl': F.roundel(kuip, 1.050, .788, .036, s_); F.druk(kuip, Polygon([(1.092, .792), (1.270, .752), (1.262, .744), (1.092, .776)]), CHROME, (.9, .9, .92), s_, .001)
    if politie: _politie(F, kuip, neus, pan, kf, tank, spb)
    R = rijder(F, J_POL if politie else J_RT, POLITIEPAK if politie else TOERPAK); _rug(F, R, politie)
    return F.klaar()
# strepen van de politiemotor, geprojecteerd vanaf foto's van links voor en van voren: A = rood op de linkerkant en blauw op de rechterkant, B andersom
KUIPSTREEP = [('A', [(1.361, .686), (1.506, .786), (1.53, .86), (1.385, .90), (1.379, .837), (1.373, .775)]), ('B', [(1.506, .786), (1.361, .686), (1.273, .629), (1.17, .565), (1.10, .50), (1.30, .48), (1.62, .62), (1.62, .80), (1.53, .80)]), ('B', [(1.376, .841), (1.192, .861), (1.015, .746), (.98, .70), (1.06, .62), (1.104, .664)]), ('A', [(1.192, .861), (1.245, .900), (1.22, .96), (1.038, .99), (1.035, .930), (.917, .857), (.94, .76), (1.015, .745)]), ('B', [(.917, .857), (.88, .90), (.83, .88), (.83, .80), (.862, .812)])]
NEUSSTREEP = [('A', [(1.392, 1.075), (1.338, .969), (1.29, .99), (1.205, 1.040), (1.235, 1.095), (1.25, 1.14), (1.36, 1.14)]), ('A', [(1.475, .925), (1.432, .886), (1.38, .87), (1.42, .79), (1.50, .765), (1.506, .788), (1.556, .832), (1.50, .89)]), ('B', [(1.556, .832), (1.505, .787), (1.53, .73), (1.612, .757), (1.632, .797), (1.60, .84)])]
def _strepen(F, L): return [F.vlek(P, s, PAINT, (ROOD, BLAUW)[(k == 'B') != (s == 'r')]) for s in 'rl' for k, P in L]
J_RT = dict(heup=(.335, .835, .100), knie=(.752, .800, .225), enkel=(.515, .405, .215), teen=(.690, .278, .240), schouder=(.375, 1.345, .172), elleboog=(.555, 1.115, .318), pols=(.795, 1.112, .375), greep0=(.945, 1.092, .285), greep1=(.815, 1.082, .432), hoofd=(.512, 1.556, 0.), knik=0.)
# kleurvlakken op de helm, in het assenstelsel van de helm (x rechts, y naar voren, z omhoog)
_MIDBAAN = lambda P: np.abs(P[:, 0]) - .036 - .016 * np.clip(-P[:, 1] / .1, -1, 1)
STROKEN_POL = [(_MIDBAAN, VCOL, ver(.012)), (lambda P: np.maximum(np.abs(np.abs(P[:, 0]) - .036 - .016 * np.clip(-P[:, 1] / .1, -1, 1) - .010) - .004, -P[:, 2]), VCOL, ver(.32, .33, .34)), (lambda P: P[:, 2] + .100 + .35 * P[:, 1], VCOL, ver(.014))]
STROKEN_TOER = [(lambda P: np.maximum(np.abs(P[:, 2] + .062 + .42 * P[:, 1]) - .017, P[:, 1] - .062), VCOL, ver(.42)), (lambda P: np.maximum(np.abs(P[:, 2] + .062 + .42 * P[:, 1]) - .010, np.abs(P[:, 1] + .02) - .055), VCOL, ver(.36, .012, .015))]
J_POL = {**J_RT, 'heup': (.320, .850, .100), 'schouder': (.335, 1.385, .176), 'elleboog': (.560, 1.165, .335), 'hoofd': (.455, 1.612, 0.)}   # agent zit rechterop
NEON = ver(.46, .50, .010); BAND = ver(.30, .31, .32)
TOERPAK = dict(jas=ver(.018, .019, .022), schouders=ver(.026, .027, .031), broek=ver(.015, .016, .018), band=ver(.20, .205, .21), armbanden=((0, .42, .54),), handschoen=ver(.012), helmmat=GLANS, helm=(1.5, 1.5, 1.6), helmstroken=STROKEN_TOER)
POLITIEPAK = dict(jas=NEON, broek=ver(.013, .014, .018), band=BAND, handschoen=ver(.012), helmmat=VCOL, helm=ver(.46, .50, .010), helmstroken=STROKEN_POL, banden=(.150, .200, .300, .350), armbanden=((0, .40, .58), (1, .30, .50)), beenbanden=(.34, .46, .58, .70), bies=1)
def _rug(F, R, politie):
    """opschrift op de rug van de jas"""
    if not politie or Q.fijn < 1: return
    c = R['mid'](.425, 0); G = vak(-.130, -.032, .130, .032); u, v, n = np.array([1., 0, 0]), R['as_'], -R['vo']; K.opdruk(F.m, R['romp'], G, c + n * .45, u, v, STOF, BAND, .003, .03, 0.)
    if Q.fijn == 2: K.opdruk(F.m, R['romp'], pas(letters('POLITIE', .036, 'overpass-latin-800'), .215), c + n * .45, u, v, STOF, ver(.012, .035, .20), .0045, .03, 0.)

def _politie(F, kuip, neus, pan, kf, tank, spb):
    """R 1250 RT-P: striping (links rood, rechts blauw vooraan), flitsers, toeters, valbeugels, koffer achterop, zwaailicht op een mast"""
    m = F.m; W = F.zet
    for s in 'rl':
        F.tekst(kuip, affinity.rotate(pas(letters('9819', .040, 'overpass-latin-700'), .100), 32 if s == 'r' else -32, origin=(0, 0)), 1.290, .690, PAINT, BLAUW, s, .001)
        if Q.fijn: F.polis(kf if s == 'r' else kf.spiegel(), .046, .27, -.165, .632, s, .002)
    if Q.fijn: F.tekst(pan, pas(letters('POLITIE', .028, 'overpass-latin-800'), .182), 0, 1.168, PAINT, BLAUW, 'v', .001)
    # flitsers boven de spiegels en op de achterkoffer
    for sg in (1, -1):
        m.box((.148, .036, .036), F.p(1.280, 1.096, sg * .371), BLACK, bevel=.006, rot=(0, 0, -sg * .06)); m.box((.138, .012, .027), F.p(1.300, 1.096, sg * .371), BLUE, bevel=.003, col=(1, 1, .6), rot=(0, 0, -sg * .06)); m.box((.034, .026, .05), F.p(1.272, 1.062, sg * .350), BLACK, bevel=.005)
    # valbeugels en toeters
    st = ver(.20, .20, .205)
    for sg in (1, -1):
        W(F.buis(boog([(1.00, .325, sg * .22), (1.03, .338, sg * .36), (1.035, .400, sg * .455), (1.035, .500, sg * .488), (1.033, .600, sg * .480), (1.020, .650, sg * .420), (1.00, .635, sg * .345), (.985, .585, sg * .29)], (4, 5, 6)[Q.fijn]), .0125), VCOL, (520, 170, 60), st); W(rol(F.p(1.105, .528, sg * .384), .058, .085, 'y', .014), BLACK, (300, 90, 30), (.8, .8, .8)); m.cyl(.045, .004, F.p(1.149, .528, sg * .384), BLACK, 'Y', 20, col=(.35, .35, .35))
        W(F.buis(boog([(.115, .640, sg * .30), (.170, .690, sg * .43), (.150, .712, sg * .500), (.03, .715, sg * .512), (-.09, .700, sg * .512), (-.115, .620, sg * .510), (-.115, .520, sg * .500), (-.08, .475, sg * .44), (.02, .470, sg * .30)], (4, 4, 6)[Q.fijn]), .0105), VCOL, (520, 170, 0), st)
        m.box((.055, .008, .095), F.p(-.438, .66, sg * .385), VCOL, bevel=.002, col=ver(.01, .06, .45) if sg > 0 else ver(.5, .02, .015))
    # witte koffer achterop met lichtbalk
    KA = [(.035, .905, 1), (.055, .960), (.02, 1.045), (-.05, 1.075), (-.28, 1.105), (-.345, 1.100), (-.385, 1.035), (-.405, .945, 1), (-.30, .925)]; ka = F.zij(KA, lambda y, z: .150 - np.maximum(0, z - .98) * .35, .024); W(ka, PAINT, (900, 260, 80)); m.box((.265, .045, .052), F.p(-.375, 1.098), BLACK, rot=(-.10, 0, 0), bevel=.008); m.box((.245, .008, .036), F.p(-.399, 1.099), BLUE, rot=(-.10, 0, 0), bevel=.002, col=(1, 1, .6))
    if Q.fijn: F.tekst(ka, pas(letters('POLITIE', .040, 'overpass-latin-800'), .205), 0, 1.005, PAINT, BLAUW, 'a', .001)
    # zwaailicht op de mast
    m.tube([F.p(-.425, .55, .245), F.p(-.425, 1.15, .245)], .015, BLACK, 10); m.tube([F.p(-.425, .95, .245), F.p(-.425, 1.17, .245)], .022, BLACK, 10); m.cyl(.040, .055, F.p(-.425, 1.195, .245), BLACK, 'Z', 18, bevel=.006); m.lathe([(.034, 0), (.036, .02), (.033, .085), (.026, .095), (.001, .097)], F.p(-.425, 1.222, .245), BLUE, 18, 'Z', (1, 1, .6)); m.tube([F.p(-.415, .56, -.235), F.p(-.420, 1.28, -.245)], .0022, BLACK, 5)

def _los(n): return getattr(__import__('motor_' + n), n)()   # modellen met een eigen bestand
ALL = {'r1250rt': lambda: rt(False), 'pol_r1250rt': lambda: rt(True), 'z900': lambda: _los('z900'), 'r1250gs': lambda: _los('r1250gs')}

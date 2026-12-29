"""Bouwt een auto op een Koets (koets.py): plaatdelen langs de echte naden, ruiten, lampen, wielen, spiegels.
Lijnen worden getekend in aanzichten: 'z' zij (y, z), 'v' voor (x, z), 'a' achter (x, z), 'b' boven (x, y). Alleen de rechterhelft; links is het spiegelbeeld."""
from lib import *
from koets import *
from fontTools.ttLib import TTFont
from fontTools.pens.recordingPen import DecomposingRecordingPen
HIER = os.path.dirname(os.path.abspath(__file__)); _F = {}

# ---------- letters ----------
def _krom(p, n=3):
    """bezier van graad 2 of 3 in stukjes"""
    p = np.array(p, float); t = np.linspace(0, 1, n + 1)[1:, None]
    return (1 - t) ** 2 * p[0] + 2 * t * (1 - t) * p[1] + t * t * p[2] if len(p) == 3 else (1 - t) ** 3 * p[0] + 3 * t * (1 - t) ** 2 * p[1] + 3 * t * t * (1 - t) * p[2] + t ** 3 * p[3]
def letters(txt, h, font='archivo-black-latin-400', breed=1., sp=0.):
    """tekst als vorm: hoofdletters zijn h hoog, midden op (0, 0). sp = extra ruimte tussen letters (in h)"""
    if font not in _F: f = TTFont(f'{HIER}/fonts/{font}-normal.woff2'); _F[font] = (f, f.getGlyphSet(), f.getBestCmap())
    f, gs, cm = _F[font]; X = 0.; G = []; H = None
    for ch in txt:
        g = cm.get(ord(ch))
        if g is None: X += .3 * f['head'].unitsPerEm; continue
        pen = DecomposingRecordingPen(gs); gs[g].draw(pen); C = []; c = []
        for op, a in pen.value:
            if op == 'moveTo': c = [a[0]]
            elif op == 'lineTo': c.append(a[0])
            elif op == 'curveTo': c += [tuple(q) for q in _krom([c[-1], *a])]
            elif op == 'qCurveTo':
                a = list(a)
                for i in range(len(a) - 1): e = a[i + 1] if i == len(a) - 2 else ((a[i][0] + a[i + 1][0]) / 2, (a[i][1] + a[i + 1][1]) / 2); c += [tuple(q) for q in _krom([c[-1], a[i], e])]
            elif op in ('closePath', 'endPath') and len(c) > 2: C.append(vh(c))
        P = Polygon()
        for q in C: P = P.symmetric_difference(q)
        if not P.is_empty: G.append(affinity.translate(P, X, 0))
        X += gs[g].width
    G = unary_union(G) if G else Polygon(); H = getattr(f['OS/2'], 'sCapHeight', 0) or .7 * f['head'].unitsPerEm
    if sp: # letters uit elkaar zetten
        pass
    a, _, c, _ = G.bounds; return affinity.scale(affinity.translate(G, -(a + c) / 2, -H / 2), h / H * breed, h / H, origin=(0, 0))
def spatie(txt, h, stap, **k):
    """losse letters op vaste afstand, zoals een merknaam op een achterklep"""
    n = len(txt); return unary_union([affinity.translate(letters(c, h, **k), (i - (n - 1) / 2) * stap, 0) for i, c in enumerate(txt) if c != ' '])

# ---------- aanzichten ----------
def vooruit(L, ver=4.):
    """alles vóór een lijn in zijaanzicht (boven naar onder)"""
    L = [tuple(p) for p in L]; L = L if L[0][1] > L[-1][1] else L[::-1]; return vh([(L[0][0], ver), *L, (L[-1][0], -ver), (ver, -ver), (ver, ver)])
def boven(L, ver=4.):
    """alles boven een lijn (y of x oplopend of aflopend)"""
    L = [tuple(p) for p in L]; L = L if L[0][0] < L[-1][0] else L[::-1]; return vh([(-ver, L[0][1]), *L, (ver, L[-1][1]), (ver, ver), (-ver, ver)])
def cirkel(y, z, r, n=20): return Point(y, z).buffer(r, quad_segs=n)
def boogrug(A, y, z, r, h, b):
    """reliëf in zijaanzicht: vlakke band om de wielkuip met een lichte vouw op straal r"""
    def f(S): w = 1 if S is A.V else -1; u0 = S.u1 + S.cy; return (lambda u, v: h * gl((r - np.hypot((u0 - np.abs(u)) * w - y, v - z)) / b)), [LineString(shapely.get_coordinates(affinity.translate(affinity.scale(cirkel(0, 0, q, 12), w, 1, origin=(0, 0)), u0 - y * w, z).exterior)) for q in (r, r - b)]
    return f
def ykaart(S, u, v):
    """echte y van punten op vlak S (op de zijkant is dat bijna u, op de hoeken niet)"""
    return S.P(np.column_stack([np.ravel(u), np.ravel(v)]))[:, 1].reshape(np.shape(u))
def wielrand(r0, r1, h, voor=(42, 127), achter=(51, 129), over=11, echt=False):
    """bestelbus: vlakke schuine band boven de wielkuip, van straal r1 (hoogte 0) naar r0 (hoogte h), met scherpe randen; loopt aan de uiteinden weg (hoeken in graden, 90 = recht boven de as). echt = ook op de ronde hoeken van de carrosserie op maat"""
    def maak(A, y):
        z = A.rw; a0, a1 = map(math.radians, voor if y > 0 else achter); o = math.radians(over)
        def g(S):
            w = 1 if S is A.V else -1; u0 = S.u1 + S.cy; kf = lambda t: np.clip(np.minimum(t - a0, a1 - t) / o, 0, 1); Rf = lambda k: r0 + (r1 - r0) * np.sqrt(k)
            Y = (lambda u, v: ykaart(S, u, v)) if echt else (lambda u, v: (u0 - np.abs(u)) * w)
            def f(u, v): dy, dz = Y(u, v) - y, v - z; t = np.arctan2(dz, dy); k = np.where(dz > 0, kf(t), 0.); R = Rf(k); return h * k * np.clip((R - np.hypot(dy, dz)) / np.maximum(R - r0, 1e-6), 0, 1)
            t = np.linspace(a0, a1, 25); lijn = (lambda R: LineString(S.uv(A.K.zijde(np.column_stack([y + R * np.cos(t), z + R * np.sin(t)]), None)))) if echt else (lambda R: LineString(np.column_stack([u0 - (y + R * np.cos(t)) * w, z + R * np.sin(t)]))); return f, [lijn(np.full(25, r0)), lijn(Rf(kf(t)))]
        return g
    return maak
def kom(P, d):
    """uitholling, bijvoorbeeld achter een deurgreep"""
    a, b, c, e = P.bounds; x, y, rx, ry = (a + c) / 2, (b + e) / 2, (c - a) / 2, (e - b) / 2
    return (lambda u, v: -d * np.maximum(0, 1 - ((u - x) / rx) ** 2 - ((v - y) / ry) ** 2) ** 1.5), [affinity.scale(P, k, k, origin=(x, y)).exterior for k in (1., .5)]

class Auto:
    def __init__(s, K, wb, rw, kern=(.45, 1.55), kap=(.45, ((-2.1, 1.1), (1.0, .8), (1.4, .6), (2.0, .5))), kernR=.45, kerna=None, kernRa=None):
        s.K, s.wb, s.rw = K, wb, rw; s.V = Band(K, kern, kernR); s.A = Band(K, kerna or kern, kernRa or kernR, voor=False); s.T = Kap(K, *kap); s.D = Hoogte(K.Z); s.mi = Net(); s.re = Net(); s.m = M('body'); s.wielen = []; s.lagen = []; s.wissel = []; s.f = {'z': K.zijde, 'v': K.vooraan, 'a': K.achteraan, 'b': K.bovenop}
    # ----- tekenen
    def ring(s, S, *stuk):
        """veelhoek uit stukken lijn in verschillende aanzichten: ('z', [(y, z)...]), ('v', [(x, z)...])"""
        return S.vorm(np.concatenate([s.f[a](P, .025) for a, P in stuk]))
    def om(s, S, a, P, stap=.025):
        """vorm uit één aanzicht op vlak S"""
        g = _om(P, lambda q: S.uv(s.f[a](q, None)), stap); return g if g.is_valid else g.buffer(0)
    def bij(s, S, P, mat, **k):
        """legt een vorm neer: wat over het midden loopt één keer, wat rechts ligt ook gespiegeld"""
        k['rnd'] = 0. if k.get('rnd', 0) < .0045 or Q.fijn < 2 else k['rnd']
        if Q.fijn == 1: k['wanden'] = k.get('wanden', True) and k.get('diep', .02) > .04; k['stap'] = tuple(q * 1.35 for q in k.get('stap', (.05, .08)))
        for g in stuk(P.simplify(fijn(.0010, .004, .008))):
            a, _, c, _ = g.bounds
            if a < -1e-4 and c > 1e-4: plaat(s.mi, S, g, mat, **k)
            elif c > 1e-4: plaat(s.re, S, g, mat, **k)
    def verdeel(s, S, zone, delen, naad=.004, achter=.035, open_=()):
        """zone (rechterhelft of heel) verdelen in plaatdelen, met een donkere laag erachter"""
        Z = heel(zone); D = [(n, heel(P)) for n, P in delen]; uit = verdeel(Z, D, naad); dicht_ = Z.difference(unary_union([heel(P) for P in open_])) if open_ else Z
        if achter and Q.fijn: s.bij(S, krimp(dicht_, .006), BLACK, o=-achter, wanden=False, stap=(.14, .14), col=(.5, .5, .5))
        return uit
    def verf(s, S, P, o=0., mat=PAINT, col=None, **k):
        """gelakt paneel, plus de strepen en letters die eroverheen lopen"""
        s.bij(S, P, mat, o=o, col=col, **k); d = fijn(.0016, .004, .011); st = k.get('stap', (.05, .08))
        for as_, W, kl, m in s.lagen:
            if as_ != ('V' if S is s.V else 'A' if S is s.A else 'T'): continue
            r = Relief(basis=(lambda u, v: (o(u, v) if callable(o) else np.full(np.shape(u), float(o))) + d)); r.l = list(getattr(o, 'l', []))
            for g in stuk(P):
                a, _, c, _ = g.bounds; q = g.intersection(W)
                if q.is_empty or c <= 1e-4: continue
                if a < -1e-4: [plaat(s.mi, S, h, m, o=r, col=kl, wanden=False, stap=st) for h in stuk(q.simplify(fijn(.0010, .004, .008)))]   # kruist het midden: links en rechts mogen verschillen
                else: s.bij(S, q, m, o=r, col=kl, wanden=False, stap=st)
    # ----- onderdelen
    def ramen(s, dlo, stijlen=(), chroom=.013, mat=CHROME, in_=(0, 0, 0, 0, 0), S=None):
        """zijruiten: sierlijst, zwarte rand en glas; stijlen zijn vormen in zijaanzicht"""
        S = S or s.V; P = vh(dlo); I = krimp(P, chroom); q = lambda g: s.om(S, 'z', g)
        if chroom: s.bij(S, q(P.difference(I)), mat, o=.003, diep=.012, rnd=.0045, stap=(.10, .05))
        s.bij(S, q(I.buffer(.002)), BLACK, o=-.007, wanden=False, stap=(.12, .10)); st = unary_union(list(stijlen)) if stijlen else Polygon(); G = krimp(I, .012).difference(st)
        s.bij(S, q(st.intersection(I)), GLANS, o=-.002, diep=.008, stap=(.12, .12)); s.glas(S, unary_union([rond(g, .010) for g in stuk(G)]), 'z', in_)
    def glas(s, S, P, as_, in_, o=-.004, stap=(.10, .08)):
        """in_: (onderrand ruit, dak, stoel bestuurder y, dashboard y, achterkant interieur y); de shader tekent daarmee het interieur"""
        zb, zr, ys, yd, ya = in_; s.bij(S, s.om(S, as_, P) if as_ else P, GLASS, o=o, wanden=False, stap=stap, col=((ys + 3) / 6, (yd + 3) / 6, (ya + 3) / 6), uv=lambda q: np.tile([zb, zr], (len(q), 1)))
    def greep(s, S, y0, y1, z, h=.036, mat=PAINT, dik=.030, hoek=0.):
        """beugelgreep; geeft het reliëf van de kom terug"""
        P = s.om(S, 'z', affinity.rotate(rond(sbox(min(y0, y1), z - h / 2, max(y0, y1), z + h / 2), h * .42), hoek)); s.bij(S, P, mat, o=dik, diep=.016, rnd=.007, stap=(.03, .02))
        a, b, c, d = P.bounds
        for x in (a + .022, c - .022) if Q.fijn == 2 else (): s.bij(S, zet(rr(.022, h * .72, .008), x, (b + d) / 2), mat, o=dik - .004, diep=dik + .01, stap=(.03, .03))
        return kom(zet(affinity.scale(Point(0, 0).buffer(1, 10), (c - a) * .37, h * 1.15), (a + c) / 2, (b + d) / 2 - h * .1), .022)
    def spiegel(s, x0, x1, y, z0, z1, d=.17, kap=PAINT, onder=BLACK, voet=None, richting=True, k=1.1, taps=.34):
        """buitenspiegel: huis van x0 tot x1, achtervlak op y, naar voren d diep"""
        cx, cz, a, b = (x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2; e = 2 / 3.1
        def f(t, v):
            c, q = np.cos(t), np.sin(t); r = (1 - np.clip(v, 0, .99999) ** 2.3) ** (1 / 2.3); X = cx + a * np.sign(c) * np.abs(c) ** e * r; Z = cz + b * np.sign(q) * np.abs(q) ** e * r + .012 * v; w = np.clip((X - x0) / (x1 - x0), 0, 1); Z = cz + (Z - cz) * (1 - taps * w ** 1.5) - .10 * b * w; return np.column_stack([X, y + d * v * (1 - .25 * w) - k * np.maximum(X - cx, 0) ** 2, Z])
        S = Lap(f, 1.); st = fijn((.30, .16), (.45, .25), (.5, .4)); g = lambda a, b, c, d: sbox(a, b, c, d)
        s.bij(S, g(.0005, 0, math.pi, 1.), kap, wanden=False, stap=st); s.bij(S, g(math.pi, 0, 2 * math.pi, 1.), onder, wanden=False, stap=st)
        if richting: s.bij(S, g(.02, .30, .95, .37), IND_R, o=.002, wanden=False, stap=(.25, .1))
        t = np.linspace(0, 2 * math.pi, 33)[:-1]; R = Voor(lambda X, Z: y - k * np.maximum(X - cx, 0) ** 2 + .004); R.kant = 1.; O = Polygon(f(t, 0 * t)[:, [0, 2]]); s.bij(R, rand(O, .010), kap, wanden=False, stap=(.2, .2)); s.bij(R, krimp(O, .009), BLACK, o=-.012, wanden=False, stap=(.2, .2)); s.bij(R, krimp(O, .015), MIRROR if Q.fijn > 2 else GLANS, o=-.010, wanden=False, stap=(.2, .2))
        if voet:
            (xa, ya, za), w = voet; q = Net(); s.m.box((abs(x0 + .05 - xa) + .05, w, .035), ((xa + x0 + .05) / 2, (ya + y + d * .45) / 2, (za + z0 + .015) / 2), onder, rot=(0, -math.atan2(z0 + .015 - za, x0 + .05 - xa), 0), bevel=.012, mir=True)
    def kenteken(s, as_, z, kader=True, x=0., hoek=None, o=.012, b=.52, h=.11):
        """gele plaat op de voor- of achterkant; zonder hoek staat hij mee met de carrosserie (hooguit 20 graden) en raakt hij die nergens"""
        g = 1 if as_ == 'v' else -1; Y = lambda a, e: g * float(s.f[as_]([(x + a, z + e)], None)[0, 1])
        if hoek is None: hoek = max(0., min(.35, math.atan2(Y(0, -h / 2) - Y(0, h / 2), h)))
        c, q = math.cos(hoek), math.sin(hoek); y = g * (max(Y(a, e * c) + e * q for a in (0, b / 2) for e in (-h / 2, 0, h / 2)) + o)
        L = Lap(lambda u, v: np.column_stack([x + u, y - g * v * q, z + v * c]), -g)
        if kader: s.bij_vast(L, rr(b + .022, h + .022, .006), BLACK, o=-.004, diep=.02)
        s.bij_vast(L, rr(b, h, .004), PLATE, o=0., diep=.004, uv=lambda q: np.column_stack([.5 + g * -q[:, 0] / b, .5 + q[:, 1] / h]))
    def bij_vast(s, S, P, mat, **k): plaat(s.mi, S, P, mat, stap=(.6, .6), wanden=Q.fijn == 2, **k)
    def tekst(s, S, P, x, z, mat=CHROME, as_='a', d=.005, o=0., spiegel=None, col=None):
        """letters of logo op de voor- of achterkant; van voren gezien loopt x andersom"""
        sp = (as_ == 'v') if spiegel is None else spiegel; P = affinity.scale(P, -1, 1, origin=(0, 0)) if sp else P; k = dict(o=o + d, diep=d, stap=(.2, .2), col=col)
        for g in stuk(s.om(S, as_, zet(P, x, z))): plaat(s.mi, S, g, mat, **k)
    def zijtekst(s, P, y, z, col, S=None, mat=PAINT, o=None):
        """tekst op beide zijkanten, aan elke kant gewoon leesbaar; (y, z) = midden"""
        S = S or s.V; d = fijn(.0022, .005, .012) if o is None else o
        for kant in (1, -1):
            g = s.om(S, 'z', affinity.translate(affinity.scale(P, kant, 1, origin=(0, 0)), y, z)); g = g if kant > 0 else affinity.scale(g, -1, 1, origin=(0, 0))
            for q in stuk(g.simplify(fijn(.0006, .002, .006))): plaat(s.mi, S, q, mat, o=d, wanden=False, stap=(.2, .2), col=col)
    def kuip(s, y, r, x_in=.52, z=None, mat=CHASSIS, laag=.20):
        """binnenkant van de wielkuip"""
        z = s.rw if z is None else z; n = fijn(14, 9, 5); a0 = -math.asin(max(-.95, min(.95, (z - laag) / r))); t = np.linspace(a0, math.pi - a0, n + 1); P = np.column_stack([y + r * np.cos(t), z + r * np.sin(t)]); xb = s.K.zijde(np.column_stack([P[:, 0], np.maximum(P[:, 1], laag)]), None)[:, 0] - .012
        for g in (1, -1): s.m.grid([[(g * x_in, p[0], p[1]) for p in P], [(g * b, p[0], p[1]) for p, b in zip(P, xb)]], mat, flip=g < 0); s.m.poly([(g * x_in, *p) for p in P][::g], mat)
    def bodem(s, z=.23, y0=None, y1=None, x=.70):
        a = s.rw + .09; h = s.wb / 2; s.m.box((x * 2, 2 * h - 2 * a, .06), (0, 0, z + .03), CHASSIS); y0 = y0 or -h - .75; y1 = y1 or h + .62; s.m.box((1.04, 2 * a, .30), (0, h, z + .20), CHASSIS); s.m.box((1.04, 2 * a, .30), (0, -h, z + .20), CHASSIS); [s.m.box((min(1.30, x * 1.86), l, .05), (0, c, z + e), CHASSIS) for l, c, e in ((y1 - h - a + .02, (y1 + h + a) / 2, .045), (-h - a - y0 + .02, (y0 - h - a) / 2, .06)) if l > .05]
    def zwaailicht(s, y, z, b=1.24, d=.27, h=.075, mat=BLUE, midden=(.30, PAINT2, (.72, .035, .025))):
        """lichtbalk: heldere kappen met de lampen erin, met een rood middendeel"""
        s.m.box((b * .86, d * .72, .030), (0, y, z - .012), CHASSIS); s.m.box((b, d, .018), (0, y, z + .012), BLACK, bevel=.006); w = (b - midden[0]) / 2
        for g in (1, -1): s.m.box((w - .004, d, h - .02), (g * (midden[0] + w) / 2, y, z + .02 + h / 2 - .01), LENS, bevel=.016, seg=2, col=(.80, .82, .86)); [s.m.box((w * .80, .012, h * .34), (g * (midden[0] + w) / 2, y + q * (d / 2 + .001), z + .045), mat, bevel=.002, col=(.2, .2, .2)) for q in (1, -1)]; s.m.box((.012, d * .7, h * .34), (g * (b / 2 + .001), y, z + .045), mat, bevel=.002, col=(.2, .2, .2))
        s.m.box((midden[0], d + .002, h - .018), (0, y, z + .02 + h / 2 - .01), midden[1], bevel=.014, seg=2, col=midden[2])
    def reling(s, P, r=.011, mat=ALU, voeten=True, dicht=False):
        """dakreling door 3D-punten"""
        for g in (1, -1): s.m.tube([(g * x, y, z) for x, y, z in P], r, mat, fijn(8, 5, 3))
        if dicht:   # dichte reling, zonder kier boven het dak
            q = [(x, y, z, float(s.K.Z(np.array([x]), np.array([y]))[0]) - .01) for x, y, z in P]
            for g in (1, -1): [s.m.grid([[(g * (x + d), y, z) for x, y, z, _ in q], [(g * (x + d), y, b) for x, y, _, b in q]], mat, flip=(g > 0) != (d > 0)) for d in ((r * .8, -r * .8) if Q.fijn == 2 else (r * .8,))]
        if voeten and Q.fijn and not dicht:
            n = len(P)
            for i in (0, n - 1): x, y, z = P[i]; b = float(s.K.Z(np.array([x]), np.array([y]))[0]); s.m.box((.024, .10, max(.012, z - b + .012)), (x, y, (z + b) / 2 - .002), mat, bevel=.004, mir=True)
    def plank(s, P, x, d=.02, mat=GLANS, col=None):
        """staande plaat aan weerszijden (zijkant van een spoiler): P in zijaanzicht, x = functie van y voor de buitenkant"""
        c = np.array(vh(P).exterior.coords[:-1]) if not hasattr(P, 'geom_type') else np.array(P.exterior.coords[:-1]); ccw = Polygon(c).exterior.is_ccw; c = c if ccw else c[::-1]; X = np.array([x(y) for y in c[:, 0]])
        for g in (1, -1):
            a = [(g * u, y, z) for u, (y, z) in zip(X, c)]; b = [(g * (u - d), y, z) for u, (y, z) in zip(X, c)]; s.m.poly(a[::g], mat, col); s.m.poly(b[::-g], mat, col)
            if Q.fijn: [s.m.poly([a[i], b[i], b[(i + 1) % len(a)], a[(i + 1) % len(a)]][::g], mat, col) for i in range(len(a))]
    def vin(s, y, z, l=.17, h=.062, mat=PAINT): s.m.box((.050, l, h), (0, y, z + h / 2 - .006), mat, top=(.22, .20, 0, -l * .32), bevel=.010, seg=2)
    def wisser(s, a, b, S=None, r=.007):
        """wisserblad van a naar b (bovenaanzicht) op de voorruit"""
        n = 7; P = [(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n) for i in range(n + 1)]; q = s.K.bovenop(P, None); N = np.array([0, .45, .89]); s.m.tube([tuple(p + N * .009) for p in q], r, BLACK, 4)
    def wiel(s, y, x, w, velg, spaken, dis=None, op=(), mat=ALU, naaf=.034, schijf=.165, band=None, kleur=None, achter=BLACK, lip=.010, naafmat=None, logo=None, dik=.032, rond_=0., ringen=()):
        """x: buitenkant band, w: bandbreedte, velg: straal van de velg, spaken: vorm met straal 1 = velg, dis(r): hoe diep de velg ligt op relatieve straal r"""
        r = s.rw; dis = dis or (lambda q: .012 + .030 * (1 - q) ** 1.5); sg = fijn(40, 24, 14)
        for zij_ in (1, -1):
            m = M('w'); W = w / 2; sg = fijn(32, 22, 14); B = [(velg - .012, W * .55), (velg + .002, W * .80), (velg + .008, W * .90), (velg + (r - velg) * .42, W), (velg + (r - velg) * .74, W * .985), (r - .012, W * .90), (r - .003, W * .80), (r, W * .66)]; gr = [(r, W * .46), (r - .007, W * .44), (r - .007, W * .38), (r, W * .36), (r, W * .06), (r - .007, W * .04), (r - .007, -W * .04), (r, -W * .06), (r, -W * .36), (r - .007, -W * .38), (r - .007, -W * .44), (r, -W * .46)] if Q.fijn == 2 else []
            m.lathe(B + gr + [(a, -b) for a, b in B[::-1]][: 6 if Q.fijn else 2], (0, 0, 0), RUBBER, sg, 'X', cap=False); n = Net(); f = lambda y_, z_: W - .006 - dis(np.hypot(y_, z_) / velg); S = Zij(f)
            m.lathe([(velg + .003, W * .86), (velg - .004, W * .90), (velg - lip, W - .010 - dis(1.)), (velg - lip - .004, W * .30), (velg - .03, -W * .5), (.05, -W * .55)], (0, 0, 0), [mat, mat, mat, achter, achter], sg, 'X', cap=False)
            if Q.fijn:
                if schijf: m.lathe([(schijf, W * .02), (schijf, W * .10), (.075, W * .10), (.07, W * .30), (.001, W * .30)], (0, 0, 0), METAL, sg // 2, 'X', cap=False)
                rl = [Point(0, 0).buffer(q * velg, fijn(8, 5, 3)).exterior for q in ringen]; P = affinity.scale(spaken, velg - lip * .6, velg - lip * .6, origin=(0, 0)).buffer(0).simplify(fijn(.0008, .002, .01)); plaat(n, S, P, mat, diep=dik, stap=(.13, .13), col=kleur, lijnen=rl); plaat(n, S, Point(0, 0).buffer(naaf, 4), naafmat or (GLANS if mat != GLANS else ALU), o=.002, diep=.012, stap=(.2, .2))
                for g_, m_, o_ in op: plaat(n, S, affinity.scale(g_, velg - lip * .6, velg - lip * .6, origin=(0, 0)).buffer(0).simplify(fijn(.0008, .002, .01)), m_, o=o_, diep=.012, stap=(.13, .13), wanden=Q.fijn == 2, lijnen=rl)
                if logo is not None and Q.fijn == 2: plaat(n, S, affinity.scale(logo, naaf * 1.5, naaf * 1.5, origin=(0, 0)), CHROME, o=.0035, diep=.001, stap=(.05, .05))
            else: m.lathe([(velg - lip, W - .012), (.001, W - .030)], (0, 0, 0), mat, sg, 'X', cap=False, col=(.55, .55, .56))
            if n.p: m.net(n)
            ob = m.object(); ob.name = f'w{len(s.wielen)}'; ob.rotation_euler = (0, 0, 0 if zij_ > 0 else math.pi); ob.location = (zij_ * (x - W), y, r); s.wielen.append(ob)
    def klaar(s):
        s.re.spiegel(0, {IND_R: IND_L}, s.wissel); s.m.net(s.mi); s.m.net(s.re); b = s.m.object(); b.name = 'body'; bpy.context.view_layer.update(); return [b, *s.wielen]
from huid import _om
ROOD, BLAUW = (.94, .19, .16), (.10, .245, .80)                           # op witte lak
def _emb(P): P = np.array(P, float); return np.column_stack([-.0645 + .000838 * (P[:, 0] - 500) - .0000576 * (P[:, 1] - 815), .069 + .0000088 * (P[:, 0] - 500) - .000558 * (P[:, 1] - 815)]) / .073
def vlam():
    """embleem van de politie (vlam, wetboek, ring) in hoogten van een letter; nagemeten op de deur van een Enyaq"""
    boek = vh(_emb([(500, 815), (535, 778), (560, 800), (583, 850), (598, 800), (612, 768), (655, 828), (597, 913)])); a = vh(_emb([(552, 657), (568, 664), (583, 682), (574, 712), (558, 738), (553, 762), (560, 795), (583, 850), (560, 835), (540, 808), (530, 775), (531, 745), (545, 715), (563, 690), (568, 674)])); b = vh(_emb([(592, 705), (606, 745), (603, 770), (592, 795), (587, 822), (588, 848), (576, 815), (570, 785), (574, 755), (586, 730)]))
    q = [(math.cos(i / 24 * 2 * math.pi), math.sin(i / 24 * 2 * math.pi)) for i in range(24)]; ring = vh(_emb([(600 + 51 * x, 965 + 55 * y) for x, y in q])).difference(vh(_emb([(600 + 29 * x, 965 + 32 * y) for x, y in q]))); lijn = vh(_emb([(598, 936), (662, 850), (658, 844), (594, 930)])); return unary_union([boek, a, b, ring.difference(boek.buffer(.10)).difference(lijn.buffer(.05)), lijn])
def pas(P, w, x=0., y=0.):
    """tekst precies w breed maken, midden op x"""
    a, _, b, _ = P.bounds; return affinity.translate(affinity.scale(P, w / (b - a), 1, origin=((a + b) / 2, 0)), x - (a + b) / 2, y)
def politietekst(h):
    """P(vlam)LITIE zoals op de portieren; midden van de tekst op 0, onderkant letters op 0"""
    f = 'overpass-latin-800'; L = [affinity.scale(vlam(), h, h, origin=(0, 0))]
    for c, a, b in (('P', -.1335, -.0665), ('L', .0865, .1395), ('I', .1725, .1945), ('T', .2225, .2755), ('I', .3115, .3345), ('E', .3885, .4405)): L.append(pas(letters(c, h, f), (b - a) * h / .073, (a + b) / 2 * h / .073))
    return affinity.translate(unary_union(L), -.1535 * h / .073, 0)
def ster(n, spaak, draai=0.): """n keer dezelfde spaak rond het midden"""; return unary_union([affinity.rotate(spaak if hasattr(spaak, 'geom_type') else vh(spaak), draai + 360. * i / n, origin=(0, 0)) for i in range(n)])
def ringvorm(a, b, n=10): return Point(0, 0).buffer(a, n).difference(Point(0, 0).buffer(b, n if b > .3 else 5))

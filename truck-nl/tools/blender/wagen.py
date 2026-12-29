"""Auto uit opgemeten lijnen. maten/<naam>.json bevat de vorm (K, voor koets.py) en lijnen als 3D-punten op de carrosserie, alleen rechts (x >= 0).
Vaste lijnen: kap (rand motorkap, van midden voor naar de voorruit), dlo (zijruiten rondom: onderlangs naar achter, bovenlangs terug), dv/dm/da (deurnaden, van boven naar beneden; da begint op dlo),
dorp (onderkant deuren), bv (naad scherm/bumper), ruit (voorruit: midden onder -> zij -> midden boven), kapa (achterrand motorkap), dakr (van dlo over de achterrand van het dak naar het midden), bump (bovenrand achterbumper, midden -> wielkuip).
Bestelbussen hebben ook dakrand (van de voorstijl langs de dakgoot naar achteren); dakr begint dan aan het eind daarvan."""
from auto import *
from huid import _om
import json
def lees(n): return json.load(open(f'{HIER}/maten/{n}.json'))
class Wagen(Auto):
    def __init__(s, naam, wb, rw, onder=.20, boog=None, **k):
        J = lees(naam); super().__init__(Koets(**J['K']), wb, rw, **k); s.L = {n: np.array(P, float) for n, P in J['L'].items()}; s.ax, s.onder, s.boog = wb / 2, onder, boog or rw + .055
    # ----- lijnen en vormen
    def l(s, n): return s.L[n] if isinstance(n, str) else np.atleast_2d(np.asarray(n, float))
    def yz(s, n): return [tuple(p) for p in s.l(n)[:, 1:]]
    def op(s, q):
        """punten langs de loodlijn op de carrosserie leggen"""
        e = 1e-3; g = np.stack([s.K.F(q + np.eye(3)[h] * e) - s.K.F(q - np.eye(3)[h] * e) for h in range(3)], 1); g[:, 0] *= np.abs(q[:, 0]) > 1e-6; d = norm(g); o = q - d * .10; return o + d * s.K.tref(o, d)[:, None]
    def dicht(s, *n, stap=.03):
        """lijnen achter elkaar, met tussenpunten die op de carrosserie liggen"""
        P = np.concatenate([s.l(q) for q in n]); P = P[np.r_[True, np.abs(np.diff(P, axis=0)).sum(1) > 1e-6]]; uit = [P[:1]]
        for a, b in zip(P, P[1:]):
            m = max(1, math.ceil(np.linalg.norm(b - a) / stap)); q = a + (b - a) * (np.arange(1, m + 1) / m)[:, None]
            if m > 1: q[:-1] = s.op(q[:-1])
            uit.append(q)
        return np.concatenate(uit)
    def p(s, S, *n, r=0., stap=.03):
        """vorm op vlak S uit een of meer lijnen (samen rond); r = afgeronde hoeken"""
        g = S.vorm(s.dicht(*n, stap=stap)); g = g if g.geom_type == 'Polygon' else max(stuk(g), key=lambda q: q.area); g = heel(g) if g.bounds[0] < 1e-3 else g; return rond(g, r) if r else g
    def voorbij(s, S, n, achter=False):
        """alles voor (of achter) een naad, op de rechterhelft"""
        q = S.uv(s.dicht(n)); q = q if q[0, 1] > q[-1, 1] else q[::-1]; vol = achter == (S.kant < 0); ver = 9. if vol else 0.; return vh([(ver, 4.), (q[0, 0], 4.), *map(tuple, q), (q[-1, 0], -4.), (ver, -4.)])
    def los(s, S, P, mat, **k):
        """deel dat maar aan één kant zit (niet gespiegeld), bijvoorbeeld op een van de achterdeuren"""
        for g in stuk(P): plaat(s.mi, S, g, mat, **k)
    def onderlangs(s, S, n, boven=False):
        """alles onder (of boven) een lijn langs de zijkant"""
        q = S.uv(s.dicht(n)); q = q[np.argsort(q[:, 0], kind='stable')]; z = 4. if boven else -4.; return vh([(0., z), (0., q[0, 1]), *map(tuple, q), (9., q[-1, 1]), (9., z)])
    # ----- zones: zijkant met voorkant (V), bovenkant (T), achterkant (B)
    def zones(s):
        D, da, ta, K, z = s.l('dlo'), s.l('da'), s.l('dakr'), s.K, s.onder
        if 'dakrand' in s.L: R = s.l('dakrand'); j = int(np.argmin(np.linalg.norm(R - da[0], axis=1))); zij_, boven_, achter_ = R[:j + 1], R, R[j:]   # bestelbus: de zijkant loopt door tot de dakrand, dlo is alleen het portierraam
        else: j = int(np.argmin(np.linalg.norm(D - da[0], axis=1))); i = j + int(np.argmin(np.linalg.norm(D[j:] - ta[0], axis=1))); zij_, boven_, achter_ = D[::-1][:len(D) - j], D[::-1][:len(D) - i], D[j:i + 1]
        z, z1, z2 = z if isinstance(z, tuple) else (z, z, z); nv = float(K.neus(np.array([z1]))[0]) - .38; na = float(K.kont(np.array([z2]))[0]) + .30; ov = np.concatenate([K.zijde([(da[-1, 1], z), (s.ax, z), (s.ax, z1), (nv, z1)], .03), K.vooraan([(float(K.X(np.array([nv]), np.array([z1]))[0]) * .93, z1), (0, z1)], .03)]); oa = np.concatenate([K.achteraan([(0, z2), (float(K.X(np.array([na]), np.array([z2]))[0]) * .9, z2)], .03), K.zijde([(na, z2), (-s.ax, z2), (-s.ax, z), (da[-1, 1], z)], .03)])
        V = s.V.vorm(np.concatenate([s.dicht('kap', zij_, da), ov])); B = s.A.vorm(np.concatenate([s.dicht(da[::-1], achter_, ta), oa])); T = s.T.vorm(s.dicht('kap', boven_, ta)); return V, T, B
    def boogvorm(s, y, r=None): r = r or (s.boog[0 if y > 0 else 1] if isinstance(s.boog, tuple) else s.boog); return cirkel(y, s.rw, r).union(sbox(y - r, 0, y + r, s.rw))
    def delen(s, S, L):
        """L: (naam, vorm, materiaal, opties): vulling van gaten; materiaal None = alleen het gat"""
        for n, P, m, k in L:
            if m is not None: k = dict(k); f = k.pop('fijn', 0); Q.fijn >= f and s.bij(S, s.q[n], m, **k)
    def zijkant(s, zone, voor=(), flens=None, dorpel=None, bek=None, vouw=(), IN=None, stijlen=(), chroom=.013, sier=CHROME, grepen=(), greepmat=PAINT, naad=.004, dlo=None):
        """voor: delen op de neus en de flanken (zie delen()); bek: (lijn, materiaal, opties) = beplating onderlangs; vouw: reliëfs (functie, lijnen) op de zijkant; grepen: (y0, y1, z, hoogte)"""
        V, ax = s.V, s.ax; zy = lambda P: s.om(V, 'z', P); kv, ka = s.boogvorm(ax), s.boogvorm(-ax).intersection(sbox(-9, 0, 0, 2)); dv, dm = s.voorbij(V, 'dv'), s.voorbij(V, 'dm'); dl = vh(s.yz('dlo')); s.dl = dl
        D = [('kv', zy(kv)), ('ka', zy(ka)), ('dlo', zy(dl)), *[(n, P) for n, P, *_ in voor]]
        if bek: onder = s.onderlangs(V, bek[0]).intersection(s.voorbij(V, bek[3]).symmetric_difference(vh([(0, -4), (0, 4), (9, 4), (9, -4)])) if len(bek) > 3 else vh([(0, -4), (0, 4), (9, 4), (9, -4)])); D += [('bekv', onder.intersection(dv)), ('bekm', onder.intersection(dm).difference(dv)), ('beka', onder.difference(dm))]
        bmp = s.voorbij(V, 'bv'); D += [('dorpel', s.onderlangs(V, 'dorp').difference(bmp)), ('deurv', dm.difference(dv)), ('deura', s.voorbij(V, 'dm', achter=True)), ('scherm', dv.difference(bmp))]
        s.q = q = s.verdeel(V, zone, D, naad, open_=[zy(kv), zy(ka)]); fl = lambda S, y: [flens(s, y)(S) if callable(flens) else boogrug(s, y, s.rw, *flens)(S)] if flens else []; s.flens = fl; g = [s.greep(V, *a, mat=greepmat) for a in grepen]; vw = list(vouw)
        s.verf(V, q[''], stap=(.07, .07), o=Relief(*vw), diep=.03); s.verf(V, q['scherm'], o=Relief(*fl(V, ax), *vw), stap=(.09, .08), diep=.03); s.verf(V, q['deurv'], o=Relief(*g[:1], *vw), stap=(.10, .08), diep=.03); s.verf(V, q['deura'], o=Relief(*g[1:], *fl(V, -ax), *vw), stap=(.10, .08), diep=.03)
        m, k = dorpel or (PAINT, {}); (s.verf if m == PAINT else lambda S, P, **k: s.bij(S, P, m, **k))(V, q['dorpel'], **{**dict(stap=(.16, .06), diep=.04), **k})
        if bek: [s.bij(V, q[n], bek[1], **{**dict(stap=(.14, .06), rnd=.003), **bek[2]}) for n in ('bekv', 'bekm', 'beka')]
        s.delen(V, voor); s.ramen(s.yz('dlo'), stijlen, chroom, sier, IN)
    def boven(s, zone, IN, dak=None, ribben=(), ruitrand=.030, wissers=(), kapmat=PAINT, dakmat=PAINT, extra=(), dakvouw=()):
        """motorkap, voorruit, paravan en dak; dak = [(x, y)] zijrand van het dakpaneel"""
        T = s.T; ka, ru = s.l('kapa'), s.l('ruit'); n = int(np.argmax(ru[:, 0] + (ru[:, 1] > ru[:, 1].mean()) * .3)); kap = s.p(T, 'kap', ka[::-1]); ruit = s.p(T, 'ruit', r=.02); cowl = s.p(T, ka, ru[:n + 1][::-1]); D = [('kap', kap), ('ruit', ruit), ('cowl', cowl), *[(m, P) for m, P, *_ in extra]]
        if dak: D.append(('dak', s.om(T, 'b', dak)))
        s.q = q = s.verdeel(T, zone, D); s.verf(T, q['kap'], o=Relief(*ribben), stap=(.10, .10), diep=.03, mat=kapmat); s.bij(T, q['cowl'], BLACK, o=-.010, stap=(.2, .1)); s.verf(T, q[''], o=Relief(*dakvouw) if dakvouw else 0., stap=(fijn(.022, .045, .09), .09))
        if dak: s.verf(T, q['dak'], stap=(.16, .18), mat=dakmat)
        r_ = krimp(q['ruit'], ruitrand); s.bij(T, q['ruit'].difference(r_), GLANS, o=-.002, stap=(.1, .1)); s.glas(T, r_, None, IN, o=-.002, stap=(.12, .12)); s.delen(T, extra)
        if Q.fijn == 2: [s.wisser(a, b) for a, b in wissers]
    def achterkant(s, zone, delen_, IN, ruit='ruita', rand_=.022, diep=.0, klep='klep', bump='bump', vouw=(), klepvouw=(), kleprnd=.004, glasmat=GLANS, onder=None, duik=None, bumpmat=None):
        """delen_: lampen, balken, reflectoren enz. (gaan voor de klep); ruit = achterruit met zwarte rand; duik = (z, helling, meest): boven z ligt de ruit steeds dieper, onder de spoiler"""
        B, ax = s.A, s.ax; za = lambda P: s.om(B, 'z', P); ka = s.boogvorm(-ax); K = s.K; z = s.onder[2] if isinstance(s.onder, tuple) else s.onder; D = [('ka', za(ka)), ('dlo', za(s.dl)), *[(n, P) for n, P, *_ in delen_]]
        if ruit: D.append(('ruita', s.p(B, ruit, r=.012)))
        if klep: D.append(('klep', s.p(B, klep, r=.012)))
        if bump: b = s.l(bump); na = float(K.kont(np.array([z]))[0]) + .30; D.append(('bump', B.vorm(np.concatenate([s.dicht(b), K.zijde([(b[-1, 1], b[-1, 2]), (b[-1, 1], z), (na, z)], .03), K.achteraan([(float(K.X(np.array([na]), np.array([z]))[0]) * .9, z), (0, z)], .03)])).buffer(0)))
        s.q = q = s.verdeel(B, zone, D, open_=[za(ka)], achter=.055); fl = s.flens(B, -ax); s.verf(B, q[''], o=Relief(*fl, *vouw), stap=(.08, .08), **(dict(diep=duik[2] + .025, wand=GLANS) if duik else dict(diep=.03)))
        if klep: s.verf(B, q['klep'], o=Relief(*klepvouw), stap=(.08, .06), rnd=kleprnd, diep=.03)
        if bump: (s.verf(B, q['bump'], o=Relief(*fl, *vouw), stap=(.06, .06), rnd=.004, diep=.03) if bumpmat is None else s.bij(B, q['bump'], bumpmat[0], **{**dict(stap=(.07, .06), rnd=.004, diep=.04), **bumpmat[1]}))
        s.delen(B, delen_)
        if ruit: r_ = krimp(q['ruita'], rand_); dp = lambda e: (lambda u, v: -diep - e - np.clip((v - duik[0]) * duik[1], 0, duik[2])) if duik else -diep - e; s.bij(B, q['ruita'].difference(r_), glasmat, o=dp(0.), stap=(.08, .06), diep=.03); s.glas(B, r_, None, IN, o=dp(.001), stap=(.10, .06))
    def holte(s, boven, onder, d=.020, eind=(.30, .24), diepst=.32):
        """portieren hol tussen twee vouwlijnen: knik op de lijnen zelf, daartussen vloeiend, het diepst net boven de onderste; eind = uitloop naar achter en naar voren"""
        A, B = (np.array(sorted(s.yz(n))) for n in (boven, onder)); u0 = s.V.u1 + s.V.cy; y0, y1 = max(A[0, 0], B[0, 0]), min(A[-1, 0], B[-1, 0]); zb, zo = (lambda y, K=K: np.interp(y, K[:, 0], K[:, 1]) for K in (A, B))
        def f(u, v):
            y = u0 - np.abs(u); a, b = zo(y), zb(y); t = np.clip((v - a) / (b - a), 0, 1); q = np.where(t < diepst, t / diepst, (1 - t) / (1 - diepst)); return -d * q * (2 - q) * gl((y - y0) / eind[0]) * gl((y1 - y) / eind[1])
        Y = np.linspace(y0, y1, 13); return f, [LineString(np.column_stack([u0 - Y, zo(Y) + k * (zb(Y) - zo(Y))])) for k in (0, diepst * .45, diepst, diepst + (1 - diepst) * .4, 1)]
    def spoiler(s, voor, tip, onder, dik=.022, mat=PAINT, onderkant=GLANS, rem=None):
        """dakspoiler: voor = [(x, y)] waar hij op het dak begint, tip = [(x, y, z)] achterrand, onder = lijn waar de onderkant op de carrosserie uitkomt (naam of [(x, z)]); alle van midden naar buiten. rem = (halve breedte, hoogte) van het derde remlicht"""
        lo = lambda P: (lambda T: [pch([(a, b) for a, b in zip(np.linspace(0, 1, len(T)), T[:, h])]) for h in range(3)])(np.array(P, float)); K = s.K; S = np.array([[x, y, 0] for x, y in voor], float); S[:, 2] = K.bovenop(S[:, :2], None)[:, 2] + .0015
        T = np.array(tip, float); U = s.l(onder) if isinstance(onder, str) else K.achteraan(onder, None); U = U + [0, -.004, 0]; m = np.linspace(0, 1, 9); f1, f2, f3 = lo(S), lo(T), lo(U); c = lambda f, u: np.stack([q(np.abs(u)) for q in f], 1) * np.stack([np.where(u < 0, -1., 1.), 1 + 0 * u, 1 + 0 * u], 1)
        def h(y): e = .02; return (float(K.bovenop([(0, y)], None)[0, 2]) - float(K.bovenop([(0, y - e)], None)[0, 2])) / e
        g = h(S[0, 1]); L = lambda a, b: np.linalg.norm(a - b, axis=1)[:, None]
        def top(u, v): a, b = c(f1, u), c(f2, u); v = v[:, None]; d = L(a, b); ta = np.column_stack([(b - a)[:, 0], -d[:, 0], -g * d[:, 0]]); tb = (b - a) * 1.02; return (2 * v ** 3 - 3 * v ** 2 + 1) * a + (v ** 3 - 2 * v ** 2 + v) * ta + (3 * v ** 2 - 2 * v ** 3) * b + (v ** 3 - v ** 2) * tb
        kn = np.array([0, .004, -dik]); rand_ = lambda u, v: c(f2, u) + np.outer(v, kn) - np.outer(np.sin(v * np.pi) * dik * .28, [0, 1, 0]); bodem = lambda u, v: (lambda a, b: a + (b - a) * v[:, None])(c(f2, u) + kn, c(f3, u))
        A, B, C = Lap(top, 1.), Lap(rand_, 1.), Lap(bodem, 1.); st = (.11, .2)
        s.bij(A, sbox(-1, 0, 1, 1), mat, wanden=False, stap=st); s.bij(B, sbox(-1, 0, 1, 1), mat, wanden=False, stap=(.11, .34)); s.bij(C, sbox(-1, 0, 1, 1), onderkant, wanden=False, stap=(.14, .5))
        if rem: q = float(np.interp(rem[0], T[:, 0], np.linspace(0, 1, len(T)))); k = rem[1]; s.bij(Lap(lambda u, v: bodem(u, v) + [0, -.003, -.001], 1.), sbox(-q, k[0], q, k[1]), TAIL, wanden=False, stap=(.2, .5), col=(.8, .8, .8))
        e = np.ones(5); w = np.linspace(0, 1, 5); r = np.concatenate([top(e, w), (c(f2, e[:1]) + kn), c(f3, e[:1])])
        for z in (1, -1): s.m.poly([(z * p[0], p[1], p[2]) for p in r][::-z], mat)
    def wisser_a(s, a, b, o=.012, r=.006):
        """wisser op de achterruit van (x, z) naar (x, z), draaipunt eerst"""
        if Q.fijn == 2: q = s.K.achteraan([a, ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + .012), b], None) + np.array([0, -o * .75, o * .66]); s.m.tube([tuple(p) for p in q], r, BLACK, 5); s.m.box((.05, .03, .035), tuple(q[0]), BLACK, bevel=.010)
    def bodem(s, z=.23, x=.70): K = s.K; q = np.array([z + .03]); w = np.array([min(1.30, x * 1.86) / 2]); super().bodem(z, max(float(K.kont(q)[0]) + .12, float(K.A(w, q)[0]) + .05), min(float(K.neus(q)[0]) - .14, float(K.V(w, q)[0]) - .05), x)
    def licht(s, S, n, mat, o=.002, col=None, in_=None, r=0., fijn_=0, **k):
        """lampdeel zonder dikte; in_ = binnen deze vorm houden"""
        if Q.fijn < fijn_: return
        P = n if hasattr(n, 'geom_type') else s.p(S, *(n if isinstance(n, tuple) else (n,)), r=r); P = P.intersection(in_) if in_ is not None else P
        hoek = hasattr(S, 'u1') and not P.is_empty and P.bounds[2] > S.cx * .8 and P.bounds[0] < S.u1 + .05; s.bij(S, P, mat, **{**dict(o=o, wanden=False, stap=(.03 if hoek else .12, .06 if hoek else .10), col=col), **k})   # op een ronde hoek kleine stappen, anders zakt het deel in de lak

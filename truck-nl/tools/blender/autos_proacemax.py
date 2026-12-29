"""Toyota Proace Max bestelbus (2024-heden, lang en hoog: L3H2), lengte 6,0 m: opgemeten uit de 36 rondomfoto's van Toyota.
Dezelfde bus rijdt ook rond als Fiat Ducato, Peugeot Boxer, Citroën Jumper en Opel Movano."""
from wagen import *
from auto import ykaart
from merken import toyota
_gat = lambda n, r, a, b: [affinity.rotate(affinity.translate(affinity.scale(Point(0, 0).buffer(1, 6), a, b), r, 0), 90. + 360. * i / n, origin=(0, 0)) for i in range(n)]
VELG = Point(0, 0).buffer(1., 16).difference(unary_union(_gat(14, .722, .086, .086)))
c01 = lambda q: np.clip(q, 0, 1)
def proacemax():
    A = Wagen('proacemax', 4.035, .360, onder=(.335, .275, .33), boog=(.470, .418), kap=(.42, ((-3.0, 1.75), (.2, 1.75), (.9, 1.45), (1.5, 1.08), (2.1, .80), (3.0, .55))), kern=(.42, 2.25), kernR=.42, kerna=(.72, 2.70), kernRa=.28); V, B, T, K = A.V, A.A, A.T, A.K; IN = (1.26, 2.12, 1.15, 1.92, .74)
    g = lambda n, **k: A.p(V, n, **k); h = lambda n, **k: A.p(B, n, **k); z_ = lambda n: float(A.l(n)[0, 2]); x_ = lambda n: float(A.l(n)[0, 0]); Z = (.42, .42, .43); zy = lambda P, S=V: A.om(S, 'z', P); naad = lambda S, n, b=.0024: LineString(S.uv(A.dicht(n))).buffer(b, cap_style=2)
    zv, zt, zb = A.zones(); goot, rand_ = T.lijn(A.dicht('dakrand')), 'dakr'; zt = heel(unary_union([zt, goot.buffer(.0016), T.lijn(A.dicht(rand_)).buffer(.0026)])); zb = heel(zb.union(B.lijn(A.dicht(rand_)).buffer(.0026)))     # dakgoot: smalle naad; achterrand van het dak: geen naad
    # ---------- reliëf: verdiept vlak en twee ribben op de zijkant ----------
    yp = A.l('paneel')[:, 1]; y0, y1 = float(yp.min()), float(yp.max()); zp = float(A.l('paneel')[:, 2].max()); b1, o1 = 1.329, 1.293; b2, o2, r1 = float(A.l('rib2b')[1, 2]), float(A.l('rib2o')[1, 2]), float(A.l('rib2b')[-1, 1])
    def ribben(S):
        def f(u, v):
            y, z = ykaart(S, u, v), v; d = -.015 * np.minimum(np.minimum(c01((z - o1) / (b1 - o1)), c01((zp - z) / .012)), np.minimum(c01((y - y0) / .014), c01((y1 - y) / .022)))
            return d - .013 * c01((z - o2) / (b2 - o2)) * c01((y - y0) / .02) * c01((r1 + .05 - y) / .10) * c01((2.30 - z) / .10)
        L = lambda *P: S.lijn(K.zijde(P, .20)); return f, [L((y0, z), (e, z)) for z, e in ((b1, y1), (o1, y1), (zp, y1), (zp - .012, y1), (b2, r1), (o2, r1))] + [L((a, o1), (a, zp)) for a in (y0, y0 + .014, y1, y1 - .022)]
    RV, RB = ribben(V), ribben(B); fl = lambda A, y: wielrand(.612, .675, .030, voor=(38, 166), over=12, echt=True)(A, y) if y > 0 else wielrand(.528, .586, .030, achter=(34, 128), over=12, echt=True)(A, y)
    # ---------- zijkant en voorkant ----------
    hv = lambda n: A.l(n)[:, 1:].mean(0); gr = lambda n: zy(zet(rr(.128, .212, .052), *hv(n))); m_ = lambda **k: {**dict(rnd=.004, col=Z), **k}
    A.zijkant(zv, [('lampv', g('lampv', r=.004), GLANS, dict(o=-.012, stap=(.03, .04), diep=.02)), ('greepv', gr('greepv'), BLACK, dict(o=.003, stap=(.03, .03), diep=.02, rnd=.004)), ('greepa', gr('greepa'), BLACK, dict(o=.003, stap=(.03, .03), diep=.02, rnd=.004)), ('grille', g('grille', r=.006), GLANS, dict(o=-.045, stap=(.07, .06), diep=.06)),
        ('paneelv', g('paneelv', r=.004), MATT, m_(o=.020, stap=(.10, .06), diep=.07)), ('roost2', g('roost2', r=.008), GLANS, dict(o=-.040, stap=(.10, .05), diep=.06)), ('bmpz', g('bmpz'), MATT, m_(o=Relief(bult(g('zak', r=.03), -.016, .016), bult(g('band', r=.02), .022, .014), wielrand(.52, .83, .026, voor=(8, 166), over=14, echt=True)(A, 2.0175)(V)), stap=(.05, .05), diep=.05)),
        ('plint', g('plint', r=.006), MATT, m_(o=.010, stap=(.14, .05), diep=.03)), ('stijlb', zy(vh(A.yz('dm') + A.yz('db')[::-1])), PAINT, dict(o=Relief(RV), stap=(.08, .07), diep=.03))], flens=fl, IN=IN, vouw=[RV], chroom=.020, sier=BLACK, stijlen=[baan(A.yz('stijl'), .082), vooruit(A.yz('drieh'))])
    L = A.p(V, 'lampv'); A.licht(V, krimp(L, .012), LENS, -.0045, col=(.44, .45, .46)); L = L.buffer(-.004); [A.licht(V, g(n).buffer(.007, join_style=1), GLANS, -.0030, in_=L, stap=(.03, .06)) for n in ('kop1', 'kop2')]; [A.licht(V, g(n).buffer(-.003), HEAD, -.0010, in_=L, r=.008, col=(.74, .74, .74), stap=(.03, .06)) for n in ('kop1', 'kop2')]; A.licht(V, 'drl', DRL, -.0005, in_=L, stap=(.03, .06)); A.licht(V, g('knipv').buffer(-.006), IND_R, -.0015, in_=L, r=.004, col=(.72, .72, .72), stap=(.03, .04))
    mu = V.uv(A.l('mist'))[0]; A.licht(V, zet(rr(.118, .118, .058), *mu), GLANS, .003); A.licht(V, zet(rr(.080, .080, .039), *mu), LENS, .006, col=(.26, .27, .28)); A.licht(V, zet(rr(.046, .012, .005), *mu), BLACK, .008, fijn_=2)
    for n in ('greepv', 'greepa'):                                                                                                                                      # staande greep in een ovale kom
        y, z = hv(n); A.licht(V, zy(zet(rr(.080, .150, .038), y, z - .004)), GLANS, .0045, fijn_=1)
        if Q.fijn: A.bij(V, zy(zet(rr(.034, .196, .014), y, z)), BLACK, o=.030, diep=.028, rnd=.006, stap=(.03, .05))
    G = A.p(V, 'grille').buffer(-.004); a, b, c, d = G.bounds; zg = float(A.l('grille')[-1, 2]); zm = float(A.l('grille')[0, 2]); Z2 = (.55, .55, .56)
    for q in np.linspace(zg + .050, zm - .085, 5): A.licht(V, sbox(a, q - .008, c, q + .008), MATT, -.020, in_=G, col=Z2, fijn_=1)
    A.licht(V, sbox(a, zm - .060, c, zm - .046), MATT, -.010, in_=G, col=Z2, fijn_=1); [A.licht(V, sbox(q - .005, b, q + .005, zm - .062), MATT, -.026, in_=G, col=Z2, fijn_=2) for q in np.arange(-.45, .46, .10)]
    G2 = A.p(V, 'roost2').buffer(-.004); a, b, c, d = G2.bounds; [A.licht(V, sbox(a, b + (d - b) * q - .005, c, b + (d - b) * q + .005), MATT, -.022, in_=G2, col=Z2, fijn_=1) for q in (.33, .66)]; A.licht(V, naad(V, 'groef'), BLACK, .0012, fijn_=1)
    # ---------- motorkap, voorruit en dak ----------
    k_ = [tuple(q) for q in T.uv(A.dicht('kapk'))]; dk = np.array([(.335, -2.95), (.335, .60), (.339, 1.058), (.352, 1.217), (.341, 1.345), (.304, 1.452)]); bx_ = lambda d: [LineString(np.column_stack([q * (dk[:, 0] + d), dk[:, 1]])) for q in (1, -1)]; zij_ = lambda q: T.lijn(K.bovenop([(q * x, y) for x, y in ((.70, -2.8), (.70, .60), (.728, 1.0), (.748, 1.20))], .2) * [1, 1, 1])
    dak_ = (lambda u, v: (.007 - .014 * c01((np.abs(u) - np.interp(v, dk[:, 1], dk[:, 0])) / .030)) * c01((1.48 - v) / .30) * c01((v + 2.90) / .10), bx_(0.) + bx_(.030))
    A.boven(zt, IN, wissers=[((-.80, 2.17), (-.06, 2.30)), ((.02, 2.335), (.74, 2.215))], ribben=[rug(k_, .006, .10, .22), rug([(-a, b) for a, b in k_], .006, .22, .10)], dakvouw=[dak_] + [rug(np.array(zij_(q).coords), .009, .035, .035) for q in (1, -1)])
    # ---------- achterkant: twee deuren met ribben, kunststof hoeken, lampen ----------
    vlak = lambda u, v: np.minimum(0, K.kont(np.asarray(v, float)) + 2.992); rib = lambda b_, o_: ((lambda u, v: -.012 * c01((v - o_) / (b_ - o_))), [LineString([(-1.3, q), (1.3, q)]) for q in (b_, o_)]); kd = [vlak, rib(b1, o1), rib(b2, o2)]; D_ = lambda o: Relief(*kd, basis=o)
    A.achterkant(zb, [('lampa', h('lampa', r=.02), GLANS, dict(o=.004, stap=(.025, .05), diep=.03, rnd=.005)), ('zwartd', h('zwartd'), MATT, dict(o=Relief(vlak, basis=.004), stap=(.10, .05), diep=.03, col=Z)), ('plint', h('plint', r=.006), MATT, m_(o=.010, stap=(.14, .05), diep=.03))], IN, ruit=None, vouw=[RB], klepvouw=kd, bumpmat=(MATT, dict(o=.004, col=Z, diep=.07)))
    zk = z_('klep'); A.los(B, sbox(-.0032, z_('bump') + .004, .0032, zk - .002), BLACK, o=D_(.0052), wanden=False, stap=(.2, .04)); A.licht(B, naad(B, 'hoekn'), BLACK, .0012, fijn_=2); A.licht(B, naad(B, 'groef'), BLACK, .0012, fijn_=1); [A.licht(B, sbox(-q, float(A.l(n)[0, 2]) - e, q, float(A.l(n)[0, 2]) + e), BLACK, D_(.0015), in_=A.q['klep'], fijn_=1) for n, q, e in (('groefd', 1., .0022), ('groefd2', 1., .0035))]
    [A.licht(B, n, TAIL, .009, col=(.8, .8, .8), stap=(.025, .05)) for n in ('rood1', 'rood2')]; A.licht(B, 'lz', LENS, .009, col=(.60, .61, .63), stap=(.025, .05)); A.licht(B, 'lz2', LENS, .009, col=(.60, .61, .63), stap=(.025, .05)); q = h('lz'); a, b, c, d = q.bounds; A.licht(B, q.intersection(sbox(a, b, c, b + (d - b) * .48)).buffer(-.008), REVERSE, .0105, col=(.7, .7, .7)); A.licht(B, h('lz2').buffer(-.014), IND_R, .0105, col=(.85, .85, .85))
    A.licht(B, 'streepa', CHROME, .009, fijn_=2); A.licht(B, 'ribl', MATT, .0085, col=Z, fijn_=2); A.licht(B, 'refl', TAIL, .010, col=(.6, .6, .6)); A.licht(B, 'deksel', BLACK, .007, r=.01, fijn_=1); [A.bij(B, h(n, r=.010), BLACK, o=.020, diep=.03, rnd=.005, stap=(.05, .05)) for n in ('schar1', 'schar2')]
    ra = A.l('rail')[:, 1:]; za = float(ra[0, 1]); rh = .066; A.licht(B, zy(sbox(ra[0, 0], za - rh / 2, ra[-1, 0], za + rh / 2), B), BLACK, .003)                                                 # rail van de schuifdeur, met twee doppen
    if Q.fijn: A.bij(B, zy(sbox(ra[1, 0], za - rh * .42, ra[-2, 0], za + rh * .42), B), ALU, o=.012, diep=.014, rnd=.005, stap=(.20, .05), col=(.80, .81, .82)); A.licht(B, zy(sbox(ra[1, 0], za + .010, ra[-2, 0], za + .015), B), BLACK, .0128, fijn_=2)
    q = A.l('rem3b')[0]; w = abs(float(q[0])); y, z = float(A.l('rem3')[0, 1]), float(A.l('rem3')[0, 2]); A.m.box((w * 2, .15, .085), (0, y + .045, z + .012), BLACK, bevel=.018, seg=2); A.m.box((w * 1.18, .012, .034), (0, y - .029, z + .016), TAIL, col=(.8, .8, .8))       # derde remlicht
    gx, gz = x_('greepk'), z_('greepk'); m0 = -.012; A.los(B, zet(rr(.166, .262, .050), gx, gz), BLACK, o=m0 + .006, diep=.02, rnd=.005, stap=(.05, .05)); A.los(B, zet(rr(.108, .180, .034), gx, gz + .010), GLANS, o=m0 + .0075, wanden=False, stap=(.05, .05)); Q.fijn and A.los(B, zet(rr(.040, .215, .012), gx, gz - .008), BLACK, o=m0 + .034, diep=.030, rnd=.005, stap=(.05, .05))
    bx = x_('plaata'); A.los(B, zet(rr(.690, .172, .055), bx, z_('plaata')), PAINT, o=.007, diep=.02, rnd=.005, stap=(.10, .05)); A.los(B, zet(rr(.712, .058, .012), bx, z_('balk')), BLACK, o=.022, diep=.035, rnd=.006, stap=(.10, .04)); A.m.box((1.58, .075, .070), (0, float(K.kont(np.array([.415]))[0]) - .008, .417), MATT, bevel=.014, seg=2, col=Z); [A.m.cyl(.024, .010, (q, float(K.kont(np.array([.415]))[0]) - .044, .417), BLACK, 'Y', 14) for q in (-.68, -.26, .26, .68) if Q.fijn == 2]
    if Q.fijn:
        A.tekst(V, toyota(.168), 0, z_('merkv'), CHROME, as_='v', d=.006); A.tekst(B, toyota(.148), x_('merka'), z_('merka'), CHROME, d=.006, o=m0); t = letters('PROACE', .034, 'krona-one-latin-400'); A.tekst(B, pas(t, .228), x_('tekst1'), z_('tekst1'), CHROME, d=.004, o=m0); t = letters('MAX', .028, 'krona-one-latin-400'); A.tekst(B, pas(affinity.skew(t, 12, origin=(0, 0)), .104), x_('tekst2'), z_('tekst2') + .004, CHROME, d=.004, o=m0)
    A.kenteken('v', z_('plaatv') + .005, o=.026); A.kenteken('a', z_('plaata') - .004, x=bx, o=.011)
    # ---------- spiegels: hoog huis met een losse kap boven en onder, op twee armen ----------
    ys, x0, x1, zo, zb_ = 1.672, 1.045, 1.235, 1.245, 1.618
    for g_ in (1, -1):
        b_ = lambda x, y, z, dx, dy, dz, mat, bev, **k: A.m.box((dx, dy, dz), (g_ * x, y, z), mat, bevel=bev, seg=3 if Q.fijn == 2 else 1, **k); xm, w = (x0 + x1) / 2, x1 - x0
        b_(xm, ys + .100, (zo + zb_) / 2, w, .200, zb_ - zo - .02, MATT, .046, col=Z); b_(xm + .004, ys + .102, zb_ - .055, w + .010, .206, .110, BLACK, .046); b_(xm + .004, ys + .102, zo + .040, w + .010, .206, .080, BLACK, .036)                                    # huis en kappen
        b_(xm, ys + .001, zb_ - .128, w - .030, .010, .200, MIRROR if Q.fijn > 2 else GLANS, .004); b_(xm, ys + .001, zo + .064, w - .030, .010, .090, GLANS, .004); b_(x1 - .010, ys + .045, 1.430, .030, .060, .110, LENS, .008, col=(.80, .82, .84)); b_(x1 + .003, ys + .045, 1.430, .010, .034, .070, IND_R if g_ > 0 else IND_L, .003)
        b_(.985, 1.800, 1.515, .150, .080, .034, BLACK, .010); b_(.985, 1.800, 1.312, .150, .080, .034, BLACK, .010)
    a = A.l('antenne'); y, z = float(a[1, 1]), float(a[1, 2]); A.m.tube([(0, y, z), (0, y - .065, z + .175), (0, y - .130, z + .350)], .004, BLACK, 5); A.m.box((.045, .06, .03), (0, y, z), BLACK, bevel=.01)
    # ---------- wielen: stalen velg met veertien gaten ----------
    RG = (.385, .40, .55, .575, .60, .80, .87, .955); dis = lambda q: np.interp(q, [0, *RG, 1.], [.034, .034, .046, .020, .016, .020, .040, .043, .016, .010]); bout = unary_union([Point(.29 * math.cos(math.radians(a)), .29 * math.sin(math.radians(a))).buffer(.052, 5) for a in range(90, 450, 72)])
    for y in (2.0175, -2.0175): A.kuip(y, .478 if y > 0 else .424, x_in=.60, laag=.34); A.wiel(y, 1.0, .225, .2235, VELG, mat=ALU, kleur=(.80, .81, .82), dik=.012, op=[(Point(0, 0).buffer(.384, 14), BLACK, .003), (bout, CHROME, .012), (affinity.scale(toyota(1.), .27, .27, origin=(0, 0)), CHROME, .007)], naaf=.04, naafmat=BLACK, schijf=.0, dis=dis, ringen=RG)
    A.bodem(.27, x=.80); return A.klaar()

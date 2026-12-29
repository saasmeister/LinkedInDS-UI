"""Toyota Proace Electric bestelbus (2024-heden), lengte 4,98 m: opgemeten uit de 36 rondomfoto's van Toyota.
Dezelfde bus rijdt ook rond als Peugeot Expert, Citroën Jumpy, Opel Vivaro en Fiat Scudo."""
from wagen import *
from merken import toyota
_gat = lambda n, r, a, b: [affinity.rotate(affinity.translate(affinity.scale(Point(0, 0).buffer(1, 6), a, b), r, 0), 90. + 360. * i / n, origin=(0, 0)) for i in range(n)]
VELG = Point(0, 0).buffer(1., 16).difference(unary_union(_gat(15, .714, .098, .078)))
def proace():
    A = Wagen('proace', 3.275, .335, onder=.21, boog=.392, kap=(.36, ((-2.3, 1.25), (.3, 1.25), (.9, 1.05), (1.45, .80), (2.0, .62), (2.6, .45))), kern=(.34, 1.72), kernR=.42); V, B, T = A.V, A.A, A.T; zv, zt, zb = A.zones(); IN = (1.16, 1.78, .42, 1.34, .05); g = lambda n, **k: A.p(V, n, **k); h = lambda n, **k: A.p(B, n, **k); zij_ = lambda n: vh(A.yz(n)); z_ = lambda n: float(A.l(n)[0, 2]); x_ = lambda n: float(A.l(n)[0, 0])
    gb, ga = A.l('greepv'), A.l('greepa'); gr = [(q[:, 1].max(), q[:, 1].min(), q[:, 2].mean(), .036) for q in (gb, ga)]; Z = (.42, .42, .43); u0 = V.u1 + V.cy; uv = lambda n: [(u0 - y, z) for y, z in A.yz(n)]; k_ = uv('knikz'); p_ = uv('plooi')
    H = np.interp([a for a, _ in p_], [p_[-1][0], p_[-1][0] + .30, p_[0][0] - .30, p_[0][0]], [0, .030, .030, 0])
    rel = [rug(k_, .011, .05, .16), rug(p_, H, .26, .060), bult(g('paneel', r=.03), -.007, .014)]
    A.zijkant(zv, [('lampv', g('lampv', r=.004), GLANS, dict(o=-.003, stap=(.05, .05), diep=.02)), ('grille', g('grille', r=.006), GLANS, dict(o=-.040, stap=(.07, .06), diep=.05)), ('bmpz', g('bmpz'), MATT, dict(o=.003, stap=(.07, .06), diep=.05, rnd=.004, col=Z)), ('lijst', g('lijst'), MATT, dict(o=-.006, stap=(.12, .05), diep=.02, col=Z)), ('plint', g('plint', r=.01), MATT, dict(o=.012, stap=(.09, .05), diep=.03, rnd=.004, col=Z))],
        flens=wielrand(.485, .63, .034), IN=IN, vouw=rel, chroom=.022, sier=BLACK, grepen=gr, greepmat=BLACK)
    L = A.p(V, 'lampv').buffer(-.003); A.licht(V, 'drl', DRL, .001, in_=L); [A.licht(V, n, HEAD, .0005, in_=L, r=.004) for n in ('kop1', 'kop2')]; A.licht(V, 'knipz', IND_R, .0135, r=.004, col=(.6, .6, .6)); A.licht(V, 'mistl', HEAD, -.020, fijn_=1)
    G = A.p(V, 'grille').buffer(-.004); a, b, c, d = G.bounds;                                                                                                 # grille: acht lamellen, met het gesloten middendeel achter de plaat
    for q in (.795, .737, .679, .575, .513, .452, .392): A.licht(V, unary_union([sbox(a, q - .010, c, q + .010)]), MATT, -.022, in_=G, col=Z, fijn_=1)
    A.licht(V, 'steun', MATT, -.018, in_=G, col=Z, fijn_=1)
    A.boven(zt, IN, wissers=[((-.72, 1.69), (-.10, 1.76)), ((-.02, 1.765), (.62, 1.745))])
    pa = h('pana', r=.03); q = pa.bounds; pa = unary_union([pa, affinity.scale(pa, -1, 1, origin=(0, 0)).difference(sbox(-.03, 0, .5, 3))]); pa = unary_union([affinity.translate(p, 0, 0) for p in stuk(pa.difference(sbox(.03, 0, .115, 3)))])
    A.achterkant(zb, [('lampa', h('lampa', r=.02), GLANS, dict(o=.006, stap=(.05, .05), diep=.03, rnd=.006)), ('lijst', h('lijst'), MATT, dict(o=-.006, stap=(.12, .05), diep=.02, col=Z))], IN, ruit=None, vouw=[rug([(B.u1 - y - B.cy, z) for y, z in A.yz('knikz')], .011, .16, .05), bult(h('paneel', r=.03), -.007, .014)], klepvouw=[bult(p, -.006, .014) for p in stuk(pa)], bumpmat=(MATT, dict(o=.004, col=Z)))
    A.los(B, sbox(.066, .452, .073, 1.806), BLACK, o=.0025, wanden=False, stap=(.2, .02))                                                                                            # naad tussen de achterdeuren
    [A.licht(B, n, TAIL, .0085, col=(.8, .8, .8)) for n in ('rood1', 'rood2')]; lz = A.p(B, 'lz'); a, b, c, d = lz.bounds; A.licht(B, lz.intersection(sbox(a, b, (a + c) / 2, d)), REVERSE, .0085, col=(.6, .6, .6)); A.licht(B, lz.intersection(sbox((a + c) / 2, b, c, d)), IND_R, .0085); A.licht(B, 'refl', TAIL, .007, col=(.6, .6, .6))
    A.los(B, zet(rr(.296, .030, .012), -.132, 1.792), TAIL, o=.010, diep=.02, stap=(.1, .05), col=(.8, .8, .8))
    for n in ('schar1', 'schar2'): A.verf(B, h(n, r=.012), o=.012, diep=.02, rnd=.004, stap=(.05, .05))
    A.los(B, zet(rr(.200, .042, .018), x_('greepk'), z_('greepk')), BLACK, o=.028, diep=.035, rnd=.006, stap=(.05, .03)); A.los(B, zet(rr(.56, .062, .02), x_('plaatb'), z_('plaatb')), BLACK, o=.030, diep=.04, rnd=.008, stap=(.10, .04)); A.los(B, zet(rr(.58, .055, .02), x_('plaatb'), z_('plaata') - .115), PAINT, o=.018, diep=.03, rnd=.008, stap=(.10, .04))
    if Q.fijn:
        A.tekst(V, toyota(.165), 0, z_('merkv'), CHROME, as_='v', d=.007); A.tekst(B, toyota(.115), x_('merka'), z_('merka'), CHROME, d=.006); t = letters('PROACE', .036, 'krona-one-latin-400'); A.tekst(B, pas(t, .27), x_('tekst'), z_('tekst'), CHROME, d=.004)
    A.kenteken('v', z_('plaatv'), o=.020); A.kenteken('a', z_('plaata'), x=x_('plaatb'), o=.010)
    A.spiegel(1.005, 1.165, 1.04, 1.200, 1.415, d=.150, voet=((.93, 1.13, 1.225), .12), kap=BLACK, taps=.12); A.m.tube([(0, .815, 1.785), (0, .715, 1.880), (0, .621, 1.962)], .005, BLACK, 5); A.m.box((.05, .07, .03), (0, .815, 1.782), BLACK, bevel=.01)
    dis = lambda q: np.interp(q, [0, .50, .515, .585, .60, .72, .86, .94, 1.], [.010, .012, .004, .004, .030, .034, .046, .022, .010])
    bout = unary_union([Point(.372 * math.cos(math.radians(a)), .372 * math.sin(math.radians(a))).buffer(.075, 5) for a in range(90, 450, 72)])
    for y in (1.6375, -1.6375): A.kuip(y, .398, x_in=.55); A.wiel(y, .925, .215, .2205, VELG, mat=ALU, kleur=(.80, .81, .82), dik=.012, op=[(ringvorm(.585, .515, 14), CHROME, .002), (Point(0, 0).buffer(.512, 14), BLACK, .003), (bout, BLACK, .012)], naaf=.05, naafmat=BLACK, schijf=.0, dis=dis)
    A.bodem(.22, x=.72); return A.klaar()

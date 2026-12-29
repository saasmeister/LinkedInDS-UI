"""Kia Picanto (2024, GT-Line): opgemeten uit de draaischijffoto's van Kia"""
from wagen import *
OPEN = ster(4, [(.43, .757), (.657, .571), (.67, .357), (.443, .171), (.257, .157), (.07, .343), (.114, .43)]).union(ster(4, [(-.157, .97), (.057, .97), (.343, .73), (.014, .357), (-.03, .386), (-.143, .643)]))
SNEE = unary_union([ster(4, q) for q in ([(.071, .986), (.343, .757), (.43, .843), (.55, .835), (.38, .925)], [(.73, .683), (.73, .514), (.914, .343), (.86, .51)], [(.743, .414), (.97, .186), (.985, .243), (.77, .443)], [(.657, .371), (.371, .043), (.414, .028), (.686, .328)])])
def kia(h):
    """merknaam: vijf schuine balken"""
    w = [[(0, 0), (.32, 0), (.32, .42), (.95, 1), (1.4, 1), (.62, .30), (1.0, 0), (1.55, 0), (2.05, 1), (2.42, 1), (2.42, 0), (2.10, 0), (2.10, .52), (1.86, 0), (1.42, 0), (.98, 0)], [(2.42, 1), (2.42, .62), (3.35, 0), (3.72, 0), (3.72, 1), (3.40, 1), (3.40, .44), (2.62, 1)]]
    g = unary_union([vh([(0, 0), (.30, 0), (.30, 1), (0, 1)]), vh([(.30, .30), (1.02, 1), (1.42, 1), (.58, .22), (.30, 0)]), vh([(.46, .36), (1.02, 0), (1.52, 0), (.70, .55)]), vh([(1.30, 0), (1.62, 0), (2.10, 1), (1.78, 1)]), vh([(1.78, 1), (2.10, 1), (2.10, 0), (1.78, 0)]), vh([(1.92, 1), (2.24, 1), (3.02, 0), (2.62, 0)]), vh([(2.70, 0), (3.02, 0), (3.02, 1), (2.70, 1)])]); a, b, c, d = g.bounds
    return affinity.scale(affinity.translate(g, -(a + c) / 2, -(b + d) / 2), h, h, origin=(0, 0))
def picanto():
    A = Wagen('picanto', 2.400, .291, boog=.343, kap=(.40, ((-1.75, 1.0), (-1.2, 1.0), (.8, .78), (1.2, .62), (1.8, .45))), kern=(.38, 1.25), kernR=.40); V, B, T = A.V, A.A, A.T; zv, zt, zb = A.zones(); IN = (.985, 1.42, -.02, .74, -1.45); g = lambda n, **k: A.p(V, n, **k); h = lambda n, **k: A.p(B, n, **k)
    zij_ = lambda n: vh(A.yz(n)); st = [zij_('st_b'), zij_('st_c'), zij_('st_v')]
    gb, ga = A.l('greepv'), A.l('greepa'); gr = [(q[:, 1].max(), q[:, 1].min(), q[:, 2].mean(), .038) for q in (gb, ga)]
    A.zijkant(zv, [('balk', g('balk'), GLANS, dict(o=-.002, stap=(.08, .05))), ('lampv', g('lampv', r=.006), GLANS, dict(o=-.003, stap=(.05, .05), diep=.02)), ('gleuf', g('gleuf', r=.006), GLANS, dict(o=-.016, stap=(.08, .05))), ('beugel', g('beugel', r=.02), PAINT, dict(o=-.004, stap=(.05, .05), diep=.03, rnd=.005)), ('mond', g('mond', r=.008), GLANS, dict(o=-.018, stap=(.07, .06), diep=.03)), ('spleet', g('spleet', r=.008), BLACK, dict(o=-.020, stap=(.05, .08))), ('lip', g('lip'), MATT, dict(o=-.010, stap=(.10, .05), diep=.04))],
        flens=(.448, .0055, .10), IN=IN, stijlen=st, chroom=.010, grepen=gr)
    A.licht(V, 'skirt', GLANS, .002, fijn_=1)
    # voorlampen: L-vormige dagrijlichten, drie lampen, lichtbalk
    L = A.p(V, 'lampv').buffer(-.002); [A.licht(V, n, DRL, .001) for n in ('led', 'drl1', 'drl2')]; [A.licht(V, n, HEAD, .0005, in_=L, r=.004) for n in ('kop1', 'kop2', 'kop3')]
    if Q.fijn: A.licht(V, 'rooster2', GRILLE, .002, fijn_=1); r_ = A.p(V, np.array([(0, 1.9, .40), (.42, 1.87, .40), (.42, 1.87, .285), (0, 1.9, .285)])); A.bij(V, heel(r_), GRILLE, o=-.012, wanden=False, stap=(.08, .06))
    A.boven(zt, IN, wissers=[((-.52, 1.16), (.03, 1.13)), ((.02, 1.24), (.50, 1.08))])
    A.achterkant(zb, [('refl', h('refl', r=.006), GLANS, dict(o=-.008, stap=(.05, .08))), ('diff', h('diff', r=.012), GLANS, dict(o=-.020, stap=(.08, .06), diep=.04)), ('lampa', h('lampa', r=.010), TAIL, dict(o=.003, stap=(.05, .05), diep=.03, rnd=.005, col=(.38, .38, .38))), ('balka', h('balka'), GLANS, dict(o=-.004, stap=(.08, .05)))], IN, diep=.012, klepvouw=[bult(heel(h(np.array([(0, -1.7, .62), (0, -1.7, .895), (.50, -1.7, .895), (.57, -1.7, .85), (.57, -1.7, .62)]))), -.010, .03)])
    A.licht(B, 'leda', TAIL, .002); A.licht(B, 'reflr', TAIL, .001, col=(.6, .6, .6)); A.licht(B, 'reflw', REVERSE, .001); A.licht(B, 'mist', TAIL, -.012, col=(.5, .5, .5))
    for n in ('la1', 'la2', 'lr0', 'lr1', 'lr2', 'lr3'): A.licht(B, n, TAIL, .0045)
    for n in ('lo0', 'lo1', 'lo2'): A.licht(B, n, IND_R, .0045)
    if Q.fijn:
        A.tekst(V, kia(.030), 0, float(A.l('merkv')[0, 2]), CHROME, as_='v', d=.004); A.tekst(B, kia(.040), 0, .833, d=.004); A.tekst(B, letters('PICANTO', .018, 'michroma-latin-400', breed=1.1), -.44, .713, d=.003)
        if Q.fijn == 2: q_ = K_(A, [(0, 1.055), (.40, 1.068)]); A.m.tube([q_[0], q_[1]], .009, BLACK, 5)
    A.kenteken('v', .461); A.kenteken('a', .517, o=.006)
    A.spiegel(.735, .912, .630, .928, 1.076, d=.155, voet=((.70, .79, .955), .07)); A.vin(-1.03, 1.452, .15, .055)
    for y in (1.2, -1.2): A.kuip(y, .349, x_in=.46); A.wiel(y, .787, .195, .216, Point(0, 0).buffer(1., 12).difference(OPEN), mat=GLANS, dik=.03, op=[(SNEE, ALU, .003)], naaf=.030, naafmat=GLANS, schijf=.13, dis=lambda q: .010 + .020 * (1 - q))
    A.bodem(.185, x=.62); return A.klaar()
def K_(A, P): return [tuple(p + np.array([0, -.016, .004])) for p in A.K.achteraan(P, None)]

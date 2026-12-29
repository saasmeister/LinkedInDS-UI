"""Toyota Yaris (2024): opgemeten uit de 36 rondomfoto's van Toyota"""
from wagen import *
from merken import toyota
GAT = ster(5, [(.25, .885), (.41, .885), (.70, .69), (.845, .47), (.16, .15), (.11, .22), (.20, .56)])
VLAK = unary_union([ster(5, q) for q in ([(-.005, .17), (.035, .17), (-.05, .95), (-.125, .945)], [(-.05, .985), (.06, .985), (.36, .93), (.23, .885), (.14, .85), (.02, .70)])])
def yaris():
    A = Wagen('yaris', 2.560, .303, boog=.356, kap=(.40, ((-1.80, 1.0), (-1.3, 1.0), (.85, .80), (1.3, .62), (1.95, .45))), kern=(.36, 1.20), kernR=.42); V, B, T = A.V, A.A, A.T; zv, zt, zb = A.zones(); IN = (.985, 1.43, -.02, .80, -1.40); g = lambda n, **k: A.p(V, n, **k); h = lambda n, **k: A.p(B, n, **k); zij_ = lambda n: vh(A.yz(n))
    gb, ga = A.l('greepv'), A.l('greepa'); gr = [(q[:, 1].max(), q[:, 1].min(), q[:, 2].mean(), .036) for q in (gb, ga)]
    A.zijkant(zv, [('lampv', g('lampv', r=.004), GLANS, dict(o=-.003, stap=(.05, .05), diep=.02)), ('balkv', g('balkv', r=.004), GLANS, dict(o=.000, stap=(.07, .05), diep=.05, rnd=.006, col=(.42, .42, .43))), ('grille', g('grille', r=.006), GLANS, dict(o=-.022, stap=(.07, .06), diep=.04)), ('mist', g('mist', r=.006), GLANS, dict(o=-.022, stap=(.05, .06), diep=.03)), ('wig', g('wig'), PAINT, dict(o=-.014, stap=(.05, .05), diep=.03, rnd=.004))],
        flens=(.462, .010, .10), IN=IN, vouw=[A.holte('schouder', 'onderv', .022)], dorpel=(PAINT, dict(o=.010, rnd=.006, diep=.05)), stijlen=[zij_(n) for n in ('st_b', 'st_c', 'st_v')], chroom=.006, sier=GLANS, grepen=gr)
    L = A.p(V, 'lampv').buffer(-.003); A.licht(V, 'drl', DRL, .001, in_=L); [A.licht(V, n, HEAD, .0005, in_=L, r=.004) for n in ('kop1', 'kop2', 'kop3')]
    A.licht(V, 'rooster', GRILLE, -.012, fijn_=1); A.licht(V, 'boven1', GRILLE, -.014, fijn_=1); A.licht(V, 'lijst', ALU, -.004); A.licht(V, 'midden', MATT, -.006, fijn_=1); A.licht(V, 'mistl', HEAD, -.016, fijn_=1)
    A.boven(zt, IN, wissers=[((-.56, 1.19), (.05, 1.13)), ((.02, 1.25), (.56, 1.05))])
    A.achterkant(zb, [('zwart', h('zwart'), GLANS, dict(o=-.001, stap=(.08, .05))), ('lampa', h('lampa', r=.004), GLANS, dict(o=.002, stap=(.05, .05), diep=.03, rnd=.004)), ('boogz', h('boogz'), GLANS, dict(o=-.004, stap=(.06, .05), diep=.03, col=(.42, .42, .43))), ('diff', h('diff'), MATT, dict(o=-.018, stap=(.08, .06), diep=.04))], IN, diep=.010, duik=(1.215, .45, .055))
    A.licht(B, 'rood1', TAIL, .0045, col=(.8, .8, .8)); A.licht(B, 'rood2', TAIL, .0045, col=(.8, .8, .8)); A.licht(B, 'indr', IND_R, .0045); A.licht(B, 'rev', REVERSE, .0045); A.licht(B, 'reflr', TAIL, -.010, col=(.6, .6, .6)); A.licht(B, 'mes', ALU, -.012, col=(.5, .5, .5), fijn_=1); A.licht(B, 'mista', REVERSE, -.016, col=(.45, .45, .45), fijn_=1)
    if Q.fijn:
        A.tekst(V, toyota(.140), 0, float(A.l('merkv')[0, 2]), CHROME, as_='v', d=.006); A.tekst(B, toyota(.108), 0, float(A.l('merka')[0, 2]), CHROME, d=.005); A.tekst(B, letters('YARIS', .024, 'michroma-latin-400', breed=1.05), -.36, float(A.l('merka')[0, 2]) - .004, CHROME, d=.003); A.tekst(B, letters('HEV', .020, 'michroma-latin-400', breed=1.1), .42, float(A.l('merka')[0, 2]) - .004, CHROME, d=.003)
    A.kenteken('v', float(A.l('plaatv')[0, 2]), o=.012); A.kenteken('a', float(A.l('plaata')[0, 2]), o=.004)
    A.wisser_a((.02, 1.085), (-.43, 1.075)); A.spiegel(.785, .985, .655, .950, 1.092, d=.165, voet=((.74, .80, .975), .07)); A.vin(-1.05, 1.482, .15, .055)
    for y in (1.28, -1.28): A.kuip(y, .362, x_in=.50); A.wiel(y, .866, .205, .232, Point(0, 0).buffer(1., 12).difference(GAT), mat=GLANS, dik=.03, op=[(VLAK, ALU, .003)], naaf=.032, naafmat=GLANS, schijf=.14, dis=lambda q: .012 + .022 * (1 - q))
    A.bodem(.19, x=.68); return A.klaar()

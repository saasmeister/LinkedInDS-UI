"""Toyota Corolla Touring Sports (2023-heden): opgemeten uit de 36 rondomfoto's van Toyota"""
from wagen import *
from merken import toyota
_sp = lambda q: [(a, -b) for a, b in q[::-1]] + list(q)                        # helft -> hele spaak, spiegelbeeld om de as
HOOFD, TUSSEN = vh(_sp([(.08, .088), (.70, .088), (.955, .250), (.985, .250)])), vh(_sp([(.20, .070), (.80, .072), (.955, .125), (.985, .125)]))
SPAAK = unary_union([Point(0, 0).buffer(.27, 8), ringvorm(1., .945, 14), affinity.rotate(ster(5, HOOFD), 18, origin=(0, 0)), affinity.rotate(ster(5, TUSSEN), 54, origin=(0, 0))])
VLAK = unary_union([ringvorm(.998, .955, 14)] + [affinity.rotate(ster(5, vh([(a, k * b) for a, b in q])), d, origin=(0, 0)) for k in (1, -1) for d, q in ((18, [(.15, .030), (.76, .030), (.930, .150), (.96, .150), (.96, .238), (.93, .230), (.715, .080), (.15, .080)]), (54, [(.33, .014), (.93, .020), (.96, .020), (.96, .115), (.90, .098), (.80, .064), (.33, .058)]))])
def corolla():
    A = Wagen('corolla', 2.700, .314, boog=.366, kap=(.42, ((-1.95, 1.0), (-1.4, 1.05), (.9, .80), (1.4, .66), (2.1, .45))), kern=(.38, 1.40), kernR=.42); V, B, T = A.V, A.A, A.T; zv, zt, zb = A.zones(); IN = (.955, 1.385, .02, .85, -1.75); g = lambda n, **k: A.p(V, n, **k); h = lambda n, **k: A.p(B, n, **k); zij_ = lambda n: vh(A.yz(n)); z_ = lambda n: float(A.l(n)[0, 2])
    gb, ga = A.l('greepv'), A.l('greepa'); gr = [(q[:, 1].max(), q[:, 1].min(), q[:, 2].mean(), .036) for q in (gb, ga)]
    A.zijkant(zv, [('lampv', g('lampv', r=.004), GLANS, dict(o=-.003, stap=(.05, .05), diep=.02)), ('balkv', g('balkv', r=.004), GLANS, dict(o=-.004, stap=(.06, .05), diep=.05, rnd=.004)), ('grille', g('grille', r=.006), GLANS, dict(o=-.024, stap=(.07, .06), diep=.04)), ('misth', g('misth', r=.006), GLANS, dict(o=-.020, stap=(.05, .06), diep=.03)), ('lip', g('lip', r=.003), ALU, dict(o=.004, stap=(.07, .05), diep=.02, col=(.62, .62, .63)))],
        flens=(.470, .010, .09), IN=IN, vouw=[A.holte('schouder', 'onderv', .018)], dorpel=(PAINT, dict(o=.006, rnd=.006, diep=.05)), stijlen=[zij_(n) for n in ('st_b', 'st_c', 'st_v')], chroom=.006, sier=GLANS, grepen=gr)
    L = A.p(V, 'lampv').buffer(-.003); [A.licht(V, n, DRL, .001, in_=L) for n in ('drl1', 'drl2')]; [A.licht(V, n, HEAD, .0005, in_=L, r=.004) for n in ('kop1', 'kop2')]
    A.licht(V, 'grille', GRILLE, -.021, fijn_=1); A.licht(V, 'vleugel', ALU, -.001, col=(.5, .5, .52)); A.licht(V, 'mistl', HEAD, -.014, fijn_=1); A.licht(V, 'sierl', ALU, .005, col=(.8, .8, .8))
    A.boven(zt, IN, wissers=[((-.60, 1.30), (.02, 1.24)), ((.02, 1.33), (.62, 1.13))])
    A.achterkant(zb, [('lampa1', h('lampa1', r=.004), GLANS, dict(o=.002, stap=(.05, .05), diep=.02, rnd=.004)), ('lampa2', h('lampa2', r=.004), GLANS, dict(o=.002, stap=(.05, .05), diep=.02, rnd=.004)), ('diff', h('diff'), GLANS, dict(o=-.016, stap=(.08, .06), diep=.04))], IN, diep=.004, duik=(1.16, .28, .05), klepvouw=[bult(h('plaatkom', r=.02), -.012, .022)])
    [A.licht(B, n, TAIL, .0045, col=(.8, .8, .8)) for n in ('rood1', 'rood2', 'rood3')]; A.licht(B, 'led1', REVERSE, .0045, col=(.5, .5, .5)); A.licht(B, 'led2', IND_R, .0045); A.licht(B, 'sierk', ALU, .003, col=(.8, .8, .8)); A.licht(B, 'refl', TAIL, .002, col=(.6, .6, .6))
    A.spoiler([(0, -1.60), (.30, -1.57), (.49, -1.50), (.545, -1.45)], [(0, -1.923, 1.338), (.20, -1.905, 1.340), (.36, -1.858, 1.339), (.50, -1.765, 1.327), (.552, -1.715, 1.285)], [(0, 1.272), (.20, 1.270), (.36, 1.264), (.50, 1.252), (.552, 1.246)], dik=.014, rem=(.14, (.06, .55)))
    if Q.fijn:
        A.tekst(V, toyota(.134), 0, z_('merkv'), CHROME, as_='v', d=.006); A.tekst(B, toyota(.139), 0, z_('merka'), CHROME, d=.005); A.tekst(B, letters('COROLLA', .025, 'michroma-latin-400', breed=1.05), -.47, .609, CHROME, d=.003); A.tekst(B, letters('HYBRID', .024, 'michroma-latin-400'), .47, .609, CHROME, d=.003)
    A.kenteken('v', z_('plaatv'), o=.012); A.kenteken('a', z_('plaata'), o=.004)
    A.wisser_a((0, 1.08), (-.43, 1.075)); A.spiegel(.800, 1.005, .700, .920, 1.058, d=.170, voet=((.795, .72, .875), .08), kap=GLANS); A.vin(-1.36, 1.388, .15, .055)
    A.reling([(.530, y, z) for y, z in ((.37, 1.335), (.30, 1.358), (.18, 1.384), (-.05, 1.408), (-.39, 1.420), (-.87, 1.412), (-1.20, 1.392), (-1.34, 1.372), (-1.40, 1.355))], .012, GLANS, dicht=True)
    for y in (1.35, -1.35): A.kuip(y, .372, x_in=.50); A.wiel(y, .884, .225, .236, SPAAK, mat=GLANS, dik=.03, op=[(VLAK, ALU, .003)], naaf=.030, naafmat=ALU, schijf=.15, dis=lambda q: .012 + .020 * (1 - q))
    A.bodem(.19, x=.70); return A.klaar()

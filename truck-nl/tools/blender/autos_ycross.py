"""Toyota Yaris Cross (2021-heden): opgemeten uit de 36 rondomfoto's van Toyota"""
from wagen import *
from merken import toyota
_twee = lambda q: unary_union([vh([(a, k * b) for a, b in q]) for k in (1, -1)])                 # twee losse spaken naast de as
HOOFD, TUSSEN = _twee([(.14, .055), (.45, .095), (.985, .128), (.985, .326), (.945, .322), (.45, .228), (.17, .17)]), _twee([(.15, .050), (.30, .068), (.985, .112), (.985, .172), (.30, .124), (.15, .125)])
SPAAK = unary_union([Point(0, 0).buffer(.25, 8), ringvorm(1., .950, 14), affinity.rotate(ster(5, HOOFD), 18, origin=(0, 0)), affinity.rotate(ster(5, TUSSEN), 54, origin=(0, 0))])
VLAK = unary_union([affinity.rotate(ster(5, _twee([(.475, .165), (.940, .184), (.975, .186), (.975, .316), (.940, .314), (.475, .220)])), 18, origin=(0, 0)), affinity.rotate(ster(5, _twee([(.17, .062), (.30, .080), (.42, .088), (.42, .108), (.30, .108), (.17, .096)])), 54, origin=(0, 0))])
def ycross():
    A = Wagen('ycross', 2.560, .331, onder=.245, boog=.402, kap=(.40, ((-1.90, 1.02), (-1.3, 1.08), (.85, .88), (1.3, .72), (2.0, .50))), kern=(.36, 1.20), kernR=.42); V, B, T = A.V, A.A, A.T; zv, zt, zb = A.zones(); IN = (1.05, 1.49, -.02, .80, -1.42); g = lambda n, **k: A.p(V, n, **k); h = lambda n, **k: A.p(B, n, **k); zij_ = lambda n: vh(A.yz(n)); z_ = lambda n: float(A.l(n)[0, 2])
    gb, ga = A.l('greepv'), A.l('greepa'); gr = [(q[:, 1].max(), q[:, 1].min(), q[:, 2].mean(), .036) for q in (gb, ga)]; Z = (.50, .50, .51); rub = dict(o=.010, stap=(.06, .06), diep=.03, rnd=.004, col=Z)
    A.zijkant(zv, [('lampv', g('lampv', r=.004), GLANS, dict(o=-.003, stap=(.05, .05), diep=.02)), ('grille', g('grille', r=.006), GLANS, dict(o=-.030, stap=(.07, .06), diep=.04)), ('skid', g('skid', r=.004), ALU, dict(o=.010, stap=(.07, .05), diep=.03, col=(.42, .43, .44))), ('bmpz', g('bmpz'), MATT, dict(o=.003, stap=(.07, .06), diep=.03, rnd=.004, col=Z)), ('wbv', g('wbv'), MATT, rub), ('wba', g('wba'), MATT, rub)],
        flens=(.530, .008, .08), IN=IN, vouw=[A.holte('schouder', 'onderv', .018)], dorpel=(BLACK, dict(o=.002, rnd=.004, diep=.05)), bek=('bek', MATT, dict(o=.012, col=Z)), stijlen=[zij_(n) for n in ('st_b', 'st_c')], chroom=.006, sier=GLANS, grepen=gr)
    L = A.p(V, 'lampv').buffer(-.003); A.licht(V, 'drl', DRL, .001, in_=L); [A.licht(V, n, HEAD, .0005, in_=L, r=.004) for n in ('kop1', 'kop2')]
    A.licht(V, 'grille', GRILLE, -.027, fijn_=1); A.licht(V, 'mistl', HEAD, .006, fijn_=1); [A.licht(V, f'g{i}', BLACK, .0015, fijn_=1) for i in range(1, 13)]
    A.boven(zt, IN, wissers=[((-.62, 1.32), (.02, 1.26)), ((.02, 1.34), (.62, 1.16))])
    A.achterkant(zb, [('balka', h('balka', r=.004), GLANS, dict(o=.003, stap=(.05, .05), diep=.03, rnd=.004)), ('diff', h('diff'), MATT, dict(o=.003, stap=(.08, .06), diep=.04, rnd=.004, col=Z)), ('wba', h('wba'), MATT, rub)], IN, diep=.004, duik=(1.22, .30, .05), klepvouw=[bult(h('plaatkom', r=.02), -.012, .022)])
    [A.licht(B, n, TAIL, .0055, col=(.8, .8, .8)) for n in ('rood1', 'rood2')]; A.licht(B, 'wit', REVERSE, .0055, col=(.5, .5, .5)); A.licht(B, 'knip', IND_R, .0055); A.licht(B, 'refl', TAIL, .010, col=(.6, .6, .6))
    A.spoiler([(0, -1.30), (.25, -1.28), (.42, -1.24), (.54, -1.16)], [(0, -1.622, 1.436), (.20, -1.612, 1.435), (.36, -1.588, 1.430), (.47, -1.555, 1.417), (.56, -1.490, 1.386)], [(0, 1.372), (.20, 1.371), (.36, 1.365), (.47, 1.352), (.56, 1.332)], dik=.014, rem=(.14, (.10, .60)))
    if Q.fijn:
        A.tekst(V, toyota(.110), 0, z_('merkv'), CHROME, as_='v', d=.006); A.tekst(B, toyota(.150), 0, z_('merka'), CHROME, d=.007)
    A.kenteken('v', z_('plaatv'), o=.012); A.kenteken('a', z_('plaata'), o=.004)
    A.wisser_a((0, 1.19), (-.42, 1.178)); A.spiegel(.795, .985, .555, 1.056, 1.194, d=.180, voet=((.80, .68, .985), .08), kap=GLANS); A.vin(-1.10, 1.500, .15, .058)
    A.reling([(.505, .33, 1.452), (.500, .25, 1.476), (.490, .15, 1.502), (.480, -.04, 1.524), (.470, -.57, 1.548), (.460, -.80, 1.541), (.450, -1.0, 1.526), (.440, -1.09, 1.505)], .011, GLANS, dicht=True)
    for y in (1.28, -1.28): A.kuip(y, .408, x_in=.50); A.wiel(y, .872, .215, .246, SPAAK, mat=ALU, kleur=(.17, .175, .18), dik=.03, op=[(VLAK, ALU, .003)], naaf=.030, naafmat=GLANS, schijf=.15, dis=lambda q: .012 + .020 * (1 - q))
    A.bodem(.21, x=.70); return A.klaar()

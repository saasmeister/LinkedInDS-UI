"""DAF New Generation: XD, XF en XG+. Maten opgemeten uit foto's (camera teruggerekend uit symmetrie en velgmaat)."""
from cabine import *

def neus(d):
    """d: hoogteverschil van motorkap, ruit en dak t.o.v. de XF"""
    m, k, r = d['bar'], d['kap'], d['ruit']
    return Neus(
        y0=[(.24, 5.19), (.34, 5.245), (.42, 5.275), (.6, 5.283), (1.3 + m, 5.283), (1.76 + m, 5.275), (1.90 + k, 5.262), (1.955 + k, 5.245), (2.03 + k, 5.15), (2.45 + k, 5.075), (2.93 + r, 4.985), (3.12 + r, 4.992), (3.172 + r, 4.985), (3.20 + r, 4.962), (3.42 + r, 4.775), (3.60 + r, 4.58), (3.9 + r, 4.20), (4.3 + r, 3.7)],
        w=[(.24, 1.20), (.34, 1.238), (.5, 1.25), (1.9 + k, 1.25), (2.3 + k, 1.236), (2.95 + r, 1.219), (3.03 + r, 1.227), (3.155 + r, 1.244), (3.20 + r, 1.241), (3.42 + r, 1.200), (3.6 + r, 1.145), (3.8 + r, 1.09), (4.1 + r, 1.02)],
        k=[(.3, .12), (1.9 + k, .125), (2.05 + k, .11), (2.95 + r, .08), (3.2 + r, .08), (3.6 + r, .06)], r=[(.3, .30), (1.9 + k, .29), (2.1 + k, .29), (2.95 + r, .30), (3.2 + r, .30), (3.6 + r, .38)])

XF = dict(bar=0., kap=0., ruit=0., lat=(1, 2, 3, 4), ya=2.96, dl=0., masker=False)
SOORT = {
    'xd': dict(XF, bar=-.165, kap=-.165, ruit=-.165, lat=(2, 3, 4)),
    'xf': XF,
    'xgp': dict(XF, bar=.02, kap=.085, ruit=.085, ya=2.66, dl=.26, masker=True),
}
LAT = {1: ((.490, 1.250), (.536, 1.231), (.806, 1.258), (.809, 1.245), (.537, 1.203), 1.211), 2: ((.455, 1.089), (.506, 1.066), (.782, 1.098), (.785, 1.084), (.507, 1.039), 1.049), 3: ((.428, .926), (.481, .902), (.745, .932), (.749, .916), (.482, .872), .884), 4: ((.402, .763), (.451, .738), (.703, .766), (.707, .751), (.452, .709), .721)}

def daf_letters(h, dik=0.):
    """DAF-letters met hoogte h, eigen tekening (gezien van voren, midden op 0)"""
    D = vh([(-1.62, 0), (-1.62, 1), (-.92, 1), (-.72, .9), (-.62, .68), (-.62, .32), (-.72, .1), (-.92, 0)]).difference(vh([(-1.28, .26), (-1.28, .74), (-1.04, .74), (-.97, .66), (-.97, .34), (-1.04, .26)]))
    A = vh([(-.62, 0), (-.10, 1), (.26, 1), (.62, 0), (.24, 0), (.12, .32), (.04, .62), (-.08, .32), (.02, .14), (-.05, 0)])
    F = vh([(.72, 0), (.72, 1), (1.62, 1), (1.62, .72), (1.08, .72), (1.08, .60), (1.52, .60), (1.52, .34), (1.08, .34), (1.08, 0)])
    P = affinity.translate(affinity.scale(unary_union([D, A, F]), h * 1.71, h, origin=(0, 0)), 0, -h / 2); return P.buffer(dik, join_style=2, mitre_limit=2.) if dik else P

def bouw(m, st):
    """zet de hele cabine in mesh m; geeft de cabinegegevens terug voor binnenwerk, spiegels en chassis"""
    d = SOORT[st['soort']]; S = neus(d); c = Cabine(S); c.vast = {ALU: VAK['lat']}; bu = VAK['bumper']; b, k, r = d['bar'], d['kap'], d['ruit']; ya, dl = d['ya'], d['dl']; hoog = Q.fijn == 2
    yk = pch([(1.28, ya - .580), (1.84 + k, ya - .550), (2.52 + r, ya - .520), (2.83 + r, ya - .508), (3.10 + r, ya - .505), (3.56 + r, ya - .525), (3.78 + r, ya - .540)])            # achterrand van de zijkraag
    uy = lambda y, z: float(S.u_y(y, z)); L = lambda P: [(uy(y, z), z) for y, z in P]                                             # zijaanzicht (y, z) -> (u, z)
    zk = lambda z: z + (b if z < 1.80 else k); za = lambda z: z + (k if z < 2.6 else r)                                           # hoogte op motorkap / op het raamdeel
    wr = pch([(.24, 1.238), (.5, 1.25), (1.9 + k, 1.25), (2.6 + k, 1.243), (3.05 + r, 1.234), (3.30 + r, 1.207), (3.56 + r, 1.158), (3.8 + r, 1.095), (4.1 + r, 1.02)]); S.extra = lambda u, z: (wr(z) - S.w(z)) * gl((u - S.u_y(3.55, z)) / .75)   # achteraan is de wand vlakker
    # ---------- dak ----------
    if d['masker']: fc = pch([(2.0, 3.86), (2.6, 3.93), (3.2, 3.945), (3.7, 3.90), (4.2, 3.80), (4.6, 3.67), (5.2, 3.45)]); f1 = lambda x, y: fc(y) + .045 * gl((np.abs(x) - .30) / .45) - .10 * gl((np.abs(x) - .75) / .6) - .05 * gl((y - 4.0) / .5) * (1 - gl((np.abs(x) - .45) / .3))
    else: fc = pch([(2.0, 3.655), (3.30, 3.655), (3.50, 3.668), (3.66, 3.695), (3.75, 3.702), (3.97, 3.664), (4.2, 3.612), (4.5, 3.545), (4.75, 3.475), (5.2, 3.32)]); f1 = lambda x, y, r=r: fc(y) + r + .012 * gl((np.abs(x) - .35) / .3) - .05 * gl((np.abs(x) - .7) / .6)
    ye = 2.14 if d['masker'] else ya; voor = lambda u: gl((np.abs(u) - .95) / .45); D = Dak(S, f1, lambda u: .085 + .05 * voor(u), lambda u: .16 + .04 * voor(u), uy(ye - .02, float(f1(np.array([1.05]), np.array([ye]))[0]))); u1 = D.u_bij(ye); RR = Hoogte(f1); zn = lambda y: np.interp(y, [2.36, 2.41, 2.80, 2.985, 3.75], [3.80, 3.787, 3.706, 3.664, 3.660]) + r
    ukr = lambda z: np.array([uy(float(yk(q)), q) for q in np.atleast_1d(z)]); zz = np.linspace(.2, 4.2, 60); achter = Polygon([(-9, .2), *zip(ukr(zz), zz), (-9, 4.2)])
    wand = D.wand(.2).intersection(achter)
    if not d['masker']: hoek_ = S.zij([(ya, 1.0), (ya, 3.664 + r), *[(y, float(zn(y))) for y in (2.90, 2.80, 2.60, 2.41, 2.30)], (2.2, 3.80 + r), (2.2, 1.0)]); wand = wand.intersection(Polygon([(0, .2), *[(uy(ya - .001, z), z) for z in np.linspace(.2, 4.2, 40)], (0, 4.2)])).union(hoek_.intersection(achter)).buffer(1e-5).buffer(-1e-5)   # de zijkraag loopt recht omhoog tot onder de spoiler
    # ---------- reliëf over de hele zijkant ----------
    R = Relief(rug([(uy(4.99, 1.862 + k), 1.862 + k), (uy(4.734, 1.897 + k), 1.897 + k), (uy(3.986, 2.065 + k), 2.065 + k), (uy(3.0 - dl, 2.375 + k), 2.375 + k)], [0, .016, .016, .012], .10, .30),
        rug([(uy(5.15, 1.24 + b), 1.24 + b), (uy(4.926, 1.33 + b), 1.33 + b), (uy(4.375, 1.427 + b), 1.427 + b), (uy(3.70, 1.53 + b), 1.53 + b), (uy(3.30, 1.60 + b), 1.60 + b)], [0, .016, .020, .020, .0], .34, .014),
        rug([(uy(3.35, 1.36 + b), 1.36 + b), (uy(2.7, 1.52 + b), 1.52 + b), (uy(2.42 - dl, 1.60 + b), 1.60 + b)], [.018, .016, 0], .25, .014))
    # ---------- ramen ----------
    y1, y2 = 4.795, 4.868; ruit = heel([(0, 2.972 + r), (.974, 2.968 + r), (1.075, 2.955 + r), (uy(y1, 2.931 + r) - .012, 2.930 + r), (uy(y2, 2.062 + k) - .012, 2.066 + k), (1.09, 2.018 + k), (.90, 1.985 + k), (.80, 1.968 + k), (0, 1.968 + k)]); ruit = rond(ruit, .025)
    glas = rond(heel([(0, 2.925 + r), (.97, 2.922 + r), (1.105, 2.895 + r), (1.165, 2.12 + k), (1.02, 2.055 + k), (.85, 2.035 + k), (0, 2.035 + k)]), .05)
    gordel = vh(L([(y1, 2.931 + r), (3.759, 2.984 + r), (3.375 - dl, 3.000 + r), (3.205 - dl, 2.487 + k), (3.246 - dl, 2.438 + k), (3.717, 2.254 + k), (4.001, 2.141 + k), (4.645, 1.996 + k), (4.732, 2.001 + k), (y2, 2.062 + k)])); zij = rond(vh(L([(4.690, 2.845 + r), (3.848, 2.890 + r), (3.861, 2.250 + k), (4.010, 2.185 + k), (4.640, 2.045 + k), (4.735, 2.060 + k)])), .04)
    kwart = rond(vh(L([(3.70, 2.945 + r), (3.40 - dl, 2.957 + r), (3.24 - dl, 2.485 + k), (3.70, 2.305 + k)])), .025); dv = L([(4.79, 3.4 + r), (y1, 2.95 + r), (y2, 2.03 + k), (4.897, 1.893 + k), (4.917, 1.327), (4.917, 1.078), (4.897, .9)]); da = L([(3.757, 3.02 + r), (3.735, 2.6 + r), (3.724, 2.258 + k), (3.667, 2.156 + k), (3.662, 1.55), (3.655, 1.30)])
    if hoog: c.v(ruit.difference(glas), GLANS, .002, diep=.012, rnd=.002); c.v(glas, GLASS, .0, wanden=False); c.z(gordel.difference(unary_union([zij, kwart])), GLANS, lambda u, v: R(u, v) - .004, diep=.016, rnd=.002); c.z(zij, GLASS, -.010, wanden=False); c.z(kwart, GLANS, -.008, wanden=False); c.z(rand(zij.buffer(.014, join_style=1), .014), BLACK, .0015, diep=.012, rnd=.003)
    else: c.v(ruit, GLASS, .0, wanden=False); c.z(gordel, GLASS, -.004, wanden=False)
    # ---------- voorkant: masker, oren, balk, U-lijst, lamellen ----------
    oor = vh([(.913, zk(1.757)), (.697, zk(1.736)), (.640, zk(1.724)), (.477, zk(1.627)), (.477, zk(1.597)), (.574, zk(1.557)), (.893, zk(1.584))])
    balk = heel([(0, zk(1.597)), (.474, zk(1.597)), (.572, zk(1.553)), (.859, zk(1.577)), (.824, zk(1.385)), (.525, zk(1.345)), (.475, zk(1.360)), (0, zk(1.360))])
    ub = vh([(.903, zk(1.580)), (.914, zk(1.520)), (.824, 1.004), (.772, 1.004), (.863, zk(1.577))]); uo = vh([(.838, .996), (.779, .892), (.714, .626), (.697, .592), (.665, .566), (.610, .546), (.492, .517), (.426, .545), (.426, .574), (.600, .589), (.655, .600), (.684, .614), (.695, .634), (.747, .900), (.803, .990)])
    um = heel([(0, .598), (.386, .598), (.424, .574), (.424, .543), (0, .548)]); G = heel([(0, zk(1.37)), (.475, zk(1.37)), (.525, zk(1.36)), (.832, zk(1.395)), (.780, 1.0), (.81, .985), (.750, .900), (.698, .630), (.66, .60), (.424, .57), (0, .57)])
    if d['masker']: # XG+: de oren liggen binnen een zilveren lijst
        top = [(0, 1.822), (.55, 1.828), (.915, 1.852), (.946, 1.790)]; msk = heel([(0, 1.812), (.52, 1.815), (.70, 1.823), (.925, 1.848), (.952, 1.780), (.914, zk(1.520)), (.903, zk(1.580)), (.863, zk(1.577)), (.893, zk(1.584)), (.913, zk(1.757)), (.697, zk(1.736)), (.640, zk(1.724)), (.477, zk(1.627)), (.477, zk(1.632)), (0, zk(1.632))]); Rk = Relief(trede([(-1.2, 1.795), (1.2, 1.795)], -.022, .10)); c.v(msk, ALU, lambda u, v: Rk(u, v) + .006, diep=.03, rnd=.003)
        kapo = heel([(0, 1.818), (.52, 1.821), (.70, 1.829), (.922, 1.854), (.936, 1.949 + k), (0, 1.952 + k)])
    else: kapo = heel([(0, zk(1.633)), (.468, zk(1.633)), (.635, zk(1.731)), (.697, zk(1.743)), (.916, zk(1.764)), (.930, zk(1.779)), (.936, 1.949 + k), (0, 1.952 + k)])
    zl = 1.70 + b; Rk = Relief(trede([(-1.3, zl), (1.3, zl)], -.030, .07)) if not d['masker'] else Relief(rug([(.93, 1.965), (.55, 1.935), (0, 1.93), (-.55, 1.935), (-.93, 1.965)], .008, .10, .05))
    c.v(kapo, PAINT, Rk, rnd=.004); oren = unary_union([oor, sp(oor)]); c.v(oren, BLACK, -.055, wanden=False)
    c.z(rand(oor, .012), BLACK, -.006, diep=.05, rnd=.003); c.z(honing(krimp(oor, .012), .062, .026, .0055), BLACK, -.020, diep=.022, stap=(.3, .3)); c.v(heel([(0, zk(1.627)), (.50, zk(1.627)), (.50, zk(1.601)), (0, zk(1.601))]), BLACK, -.024, diep=.03)
    Rb = Relief(rug([(.474, zk(1.62)), (.525, zk(1.33))], .014, .06, .24), rug([(-.525, zk(1.33)), (-.474, zk(1.62))], .014, .24, .06), trede([(-1, zk(1.555)), (1, zk(1.555))], 0, .02)); c.v(balk, ALU, lambda u, v: Rb(u, v) + .010, diep=.035, rnd=.004)
    ru = Relief(rug([(.885, zk(1.60)), (.889, zk(1.52)), (.798, 1.0)], .018, .035, .035)); c.z(ub, ALU, lambda u, v: ru(u, v) + .010, diep=.05, rnd=.003); ru2 = Relief(rug([(.822, 1.01), (.763, .896), (.706, .634), (.688, .606), (.660, .584), (.605, .568), (.42, .553)], .018, .032, .032)); c.z(uo, ALU, lambda u, v: ru2(u, v) + .010, diep=.05, rnd=.003); c.v(um, ALU, Relief(rug([(-.5, .576), (.5, .576)], .012, .03, .04), basis=.012), diep=.04, rnd=.003)
    c.v(G, BLACK, -.085, wanden=False, stap=(.2, .2)); vak = []; z_ = lambda n, z: z + (b if n == 1 else 0)
    for n in d['lat']:
        (a0, h0), (a1, h1), (a2, h2), (a3, h3), (a4, h4), h5 = LAT[n]; c.v(heel([(0, h0), (a0, h0), (a1, h1), (a1, h4), (0, h5)]), ALU, Relief(rug([(-.6, h5 + .022), (.6, h5 + .022)], .010, .03, .03), basis=.004), diep=.05, rnd=.003)
        c.z(vh([(a1 + .002, h1), (a2, h2), (a3, h3), (a4 + .002, h4)]), ALU, -.002, diep=.03, rnd=.002); vak.append((h0, h5, a1))
    # sleuven: honingraat in het midden, gesloten donkere vinnen opzij
    boven_ = [zk(1.36)] + [v[1] for v in vak]; onder_ = [v[0] for v in vak] + [.598]; al = [.52] + [v[2] for v in vak]
    for i, (zt, zo, a) in enumerate(zip(boven_, onder_, al)):
        a = a - .03; ui = lambda z: float(np.interp(z, [.6, .63, .9, 1.0, zk(1.385)], [.655, .694, .747, .775, .822])); mid = heel([(0, zt), (a + .02, zt), (a, (zt + zo) / 2), (a - .03, zo), (0, zo)])
        if i == len(al) - 1: mid = mid.difference(rr(.232, .2, .0).buffer(0) if False else zet(rr(.236, .13, .004), 0, .652)); c.v(zet(rr(.228, .108, .006), 0, .652), BLACK, -.012, diep=.05, rnd=.004)
        if hoog: c.v(honing(mid, .076, .030, .006), BLACK, -.034, diep=.028, stap=(.3, .3))
        else: c.v(mid, GRILLE, -.034, wanden=False)
        vin = vh([(a + .022, zt + .01), (ui(zt) + .01, zt + .03), (ui(zo) + .01, zo + .01), (a - .028, zo - .02), (a + .002, (zt + zo) / 2)]).intersection(G); zm = (zt + zo) / 2; pijl = [(a + .02, zm - .018), (a + .10, zm + .002), (a + .145, zm + .026), (a + .03, zm + .022)]
        c.z(vin, BLACK, Relief(bult(pijl, -.008, .006), basis=lambda u, v, a=a: -.030 + .022 * np.clip((u - a) / .22, 0, 1)), diep=.04, rnd=.002)
    # letters, typeplaatje, kenteken
    c.beeld(sp(daf_letters(.108, .0035)), 0, zk(1.452), CHROME, .016, .008); c.beeld(sp(daf_letters(.108)), 0, zk(1.452), GLANS, .019, .006)
    if hoog: c.tekst(st['pk_'], .075, -.352, LAT[2][0][1] - .022, GLANS, 'michroma', .018, .005, breed=1.05)
    # ---------- hoekpanelen, deur, zijwand, kraag ----------
    ho = 1.04; bak = [(.832, .990), (.95, 1.014), (1.009, 1.026), (1.174, 1.056), (1.313, 1.091), (1.349, 1.044), (1.393, .999), (1.409, .896), (1.432, .738), (1.416, .708), (1.379, .664), (1.273, .660), (1.137, .677), (.930, .652), (.722, .622), (.784, .890)]
    dvl = LineString([(u, z) for u, z in dv]); vlak_deur = Polygon([*dv, (uy(4.897, .5), .5), (9, .5), (9, 3.4 + r)]); na_deur = Polygon([*da, (uy(3.655, .5), .5), (9, .5), (9, 3.02 + r)])
    boog_b = [(4.436, .663), (4.300, .980), (4.199, 1.224), (4.160, 1.275), (4.110, 1.310), (3.991, 1.350), (3.580, 1.413), (3.420, 1.424), (3.350, 1.415), (3.300, 1.390), (2.938, 1.112), (2.795, .978), (2.747, .955)]; boog_i = [(4.300, .560), (4.300, .816), (4.167, 1.077), (4.110, 1.140), (4.050, 1.168), (3.651, 1.205), (3.550, 1.200), (3.470, 1.180), (3.275, 1.083), (3.100, .900), (3.060, .800), (3.041, .542)]
    onderrand = vh(L([*boog_b[1:], (2.75, .3), (4.6, .3), (4.6, .6)])); wl = wand.intersection(sbox(0, zk(1.0) if False else .9, 9, 4.2)); band = 3.005 + r
    beneden = wl.difference(unary_union([ruit.buffer(.004), gordel.buffer(.004, join_style=2), kapo.buffer(.0045, join_style=2), oor.buffer(.004), ub.buffer(.005, join_style=2), vh(bak).buffer(.004, join_style=2), onderrand.buffer(.006), sbox(0, 0, .80, 1.99 + k), sbox(0, 0, 9, 1.0).intersection(sbox(0, 0, 1.0, 1.0)), sbox(0, band - .002, 9, 9)]))
    if d['masker']: beneden = beneden.difference(msk.buffer(.005, join_style=2))
    onder_d = vh(L([(4.945, 1.106), (4.917, 1.103), (4.745, 1.131), (4.575, 1.062), (4.275, 1.092), (4.0, 1.0), (4.0, .5), (4.945, .5)])); beneden = beneden.difference(onder_d); u_ca = lambda z: uy(ya, z); cab = Polygon([(0, .5), *[(u_ca(z), z) for z in np.linspace(.5, band, 40)], (0, band)]); luik = rond(vh(L([(3.499, 2.115 + k), (3.004 - dl, 2.126 + k), (2.974 - dl, 2.104 + k), (2.968 - dl, 1.577 + b * .5), (2.984 - dl, 1.559 + b * .5), (3.378, 1.507 + b * .5), (3.523, 1.566 + b * .5), (3.516, 2.083 + k)])), .02)
    hoekp = beneden.difference(vlak_deur); deur = beneden.intersection(vlak_deur).difference(na_deur); achterp = beneden.intersection(na_deur).intersection(cab); kraag = beneden.intersection(na_deur).difference(cab); hk = vh(L([(2.30 - dl, 1.262), (ya - .0, 1.125), (ya + .02, 1.0), (2.2 - dl, 1.0)])); hk = hk.intersection(wand); kraag = kraag.difference(hk.buffer(.004)); n = .0022
    for P in (krimp(hoekp, n), krimp(deur, n), krimp(achterp.difference(luik), n), krimp(luik, n), krimp(kraag, n)): c.z(P, PAINT, R, rnd=.004)
    c.z(hk, BLACK, -.01, rnd=.003)
    # deurgreep, naam
    gr = L([(3.985, 1.560 + b * .6), (4.005, 1.600 + b * .6), (3.910, 1.690 + b * .6), (3.735, 1.725 + b * .6), (3.712, 1.705 + b * .6), (3.712, 1.590 + b * .6), (3.735, 1.572 + b * .6), (3.930, 1.530 + b * .6)]); grp = rond(vh(gr), .012)
    c.z(grp, PAINT, lambda u, v: R(u, v) + .008, diep=.012, rnd=.005); c.z(krimp(grp, .018), BLACK, lambda u, v: R(u, v) + .009, diep=.004); c.z(rond(vh(L([(3.96, 1.592 + b * .6), (3.90, 1.632 + b * .6), (3.745, 1.664 + b * .6), (3.745, 1.612 + b * .6)])), .008), PAINT, lambda u, v: R(u, v) + .026, diep=.012, rnd=.004)
    if hoog:
        for sg in (1, -1): c.tekst(st['type_'], .135, sg * uy(3.24 - dl * .5, 1.80), 1.80 + k * .7, CHROME, 'michroma', lambda u, v: R(np.abs(u), v) + .006, .006, breed=1.05)
    # ---------- lampbak, koplamp, bumper ----------
    lamp = vh([(.798, .800), (.842, .858), (1.196, .918), (1.236, .912), (1.292, .862), (1.326, .744), (1.300, .731), (1.137, .717), (1.085, .736), (.974, .717), (.932, .699), (.862, .694)]); lamp = affinity.translate(lamp, .010, 0)
    zt = lambda u: np.interp(u, [.83, 1.01, 1.17, 1.313, 1.35, 1.39], [.992, 1.029, 1.057, 1.093, 1.046, 1.001]); zf = lambda u: np.interp(u, [.83, 1.17, 1.39], [.962, 1.009, .985])
    c.z(vh(bak).difference(lamp.buffer(.004, join_style=2)), PAINT, lambda u, v: .030 * np.clip((zt(u) - v) / (zt(u) - zf(u)), 0, 1), diep=.055, rnd=.004, lijnen=[LineString([(.6, .930), (.83, .962), (1.17, 1.009), (1.39, .985), (1.6, .965)])])
    koplamp(c, lamp, .030, hoog); c.z(vh(L([(4.99, 1.105), (4.90, 1.105), (4.80, .720), (4.92, .640)])), BLACK, -.035, diep=.03)
    bmp = vh([(.413, .505), (.492, .510), (.612, .539), (.669, .559), (.702, .587), (.722, .611), (.920, .641), (1.137, .667), (1.273, .650), (1.374, .655), (1.394, .636), (1.472, .555), (1.529, .421), (1.522, .372), (1.10, .384), (.413, .405)])
    mist = rond(vh([(.838, .473), (.873, .523), (1.011, .548), (1.059, .536), (1.095, .491), (1.085, .480)]), .008); kt = lambda u: np.interp(u, [.70, .778, 1.011, 1.176, 1.5], [.545, .564, .595, .604, .606])
    kuil = lambda u, v: -.038 * np.clip((v - .455) / (kt(u) - .455), 0, 1) * np.clip(1 - (v - kt(u)) / .009, 0, 1) * np.clip((u - .728) / .045, 0, 1) * (1 - gl((u - 1.02) / .30)); kl = [(.60, .530), (.70, .545), (.778, .564), (1.011, .595), (1.176, .604), (1.62, .606)]
    Rm = lambda u, v: .030 - .014 * (1 - gl((np.abs(u) - .45) / .3)) + kuil(u, v); ml = [LineString(kl), LineString([(u, z + .009) for u, z in kl]), LineString([(.3, .455), (1.7, .455)]), LineString([(.728, .3), (.728, .8)]), LineString([(.773, .3), (.773, .8)])]
    c.z(bmp.difference(mist.buffer(.003)), PAINT, Rm, diep=.055, rnd=.005, lijnen=ml, vak=bu); c.v(heel([(0, .505), (.409, .505), (.409, .405), (0, .405)]), PAINT, Relief(trede([(.6, .458), (-.6, .458)], -.030, .055), basis=.016), diep=.045, rnd=.004, vak=bu)
    c.z(mist, LENS, -.012, wanden=False); c.z(rand(mist, .008), LENS, .018, diep=.03, rnd=.002); c.z(krimp(mist, .013), HEAD, .002, diep=.01, rnd=.003)
    c.v(heel([(0, .56), (.43, .56), (.66, .57), (.66, .50), (.41, .49), (0, .49)]), BLACK, -.020, diep=.02); lip = heel([(0, .409), (.41, .409), (1.10, .388), (uy(4.80, .37), .376), (uy(4.82, .30), .292), (1.05, .250), (0, .258)]); c.v(lip, BLACK, Relief(trede([(9, .335), (-9, .335)], -.05, .09), basis=-.012), diep=.05, rnd=.004)
    # onderhuid: zwart achter alle naden
    huid = wl.union(vh(bak)).difference(unary_union([krimp(ruit, .012), krimp(gordel, .012), onderrand.buffer(-.02), sbox(0, 0, .80, zk(1.63)), sbox(0, 0, 9, .66)])); c.z(huid, BLACK, lambda u, v: R(u, v) - .021, wanden=False, stap=(.12, .16)) if hoog else c.z(vh(bak), BLACK, -.03, wanden=False)
    c.z(vh([(.60, .68), (1.40, .68), (1.52, .42), (1.50, .38), (.40, .40), (.40, .52)]), BLACK, -.055, wanden=False, stap=(.12, .16))
    # ---------- wielkast, treden ----------
    wielrand(c, L, uy, boog_b, boog_i, hoog)
    # ---------- dakranden, dakpanelen ----------
    lampd = [(.597, 3.176), (.592, 3.240), (.618, 3.318), (.690, 3.360), (.824, 3.391), (.915, 3.402), (1.052, 3.362), (1.066, 3.318), (1.000, 3.206), (.960, 3.196)] if not d['masker'] else [(.540, 3.170), (.545, 3.235), (.640, 3.330), (.760, 3.375), (.900, 3.402), (1.000, 3.398), (1.090, 3.345), (1.095, 3.270), (.985, 3.190), (.700, 3.166)]; lampd = rond(vh([(u, z + r) for u, z in lampd]), .012)
    unv = float(S.u_y(4.79, 3.0 + r)); dvd = Polygon([(-9, 2.5), (unv, 2.5), (unv, 3.18 + r), (D.uw[np.argmin(np.abs(D.U - D.u_bij(4.70)))], D.vw[np.argmin(np.abs(D.U - D.u_bij(4.70)))]), (unv - .3, 4.4), (-9, 4.4)]); dw = wand.intersection(sbox(0, band + .002, 9, 9)); Rd = Relief(rug([(uy(4.80, 3.2), 3.210 + r), (uy(4.48, 3.23), 3.233 + r), (uy(4.09, 3.26), 3.263 + r), (uy(3.68, 3.28), 3.284 + r), (uy(3.47, 3.24), 3.242 + r), (uy(3.28, 3.17), 3.168 + r)], [-.014, -.015, -.016, -.016, -.011, 0], .15, .020))
    paneel = heel([(0, 3.215 + r), (.565, 3.215 + r), (.592, 3.310 + r), (.640, 3.350 + r), (.655, 3.362 + r), (0, 3.372 + r)]) if not d['masker'] else heel([(0, 3.232 + r), (.50, 3.226 + r), (.64, 3.345 + r), (.70, 3.6 + r), (0, 3.6 + r)]); Rv = Relief(bult(paneel, -.014, .025))
    c.v(heel(dw.intersection(dvd).difference(lampd.buffer(.004)).buffer(0)), PAINT, Rv, diep=.02, rnd=0 if not hoog else .0); u_c = lambda z: uy(ya, z)
    zijd = dw.difference(dvd.buffer(.004, join_style=2)); cabd = Polygon([(0, 2.9), *[(uy(ya, z), z) for z in np.linspace(2.9, 4.1, 25)], (0, 4.1)]); c.z(zijd.intersection(cabd), PAINT, Rd, diep=.02, stap=(.06, .035)); c.z(zijd.difference(cabd.buffer(.004, join_style=2)).intersection(achter), PAINT, 0., diep=.03, rnd=.004)
    kr = wand.difference(cabd.union(cab)).intersection(sbox(0, 1.2, 9, 9)); c.z(krimp(kr, .002), BLACK, 0., S=Achter(S, -.03), wanden=False, stap=(.2, .3))
    uv, uc = D.u_bij(4.70), D.u_bij(ya)
    for N, a_, e_ in ((c.mid, 0., uv), (c.re, uv + .004, uc), (c.re, uc + .004, u1)): D.lijst(N, a_ if N is not c.mid else -e_, e_, PAINT)
    c.v(heel(D.boven(ye)).buffer(0), PAINT, 0., S=RR, wanden=False, stap=(.10, .12)); koplamp(c, lampd, 0., hoog, dak=True)
    if d['masker']: # XG+: verlichte lijst tussen de daklampen
        lij = vh([(-.55, 3.196 + r), (.55, 3.196 + r), (.565, 3.222 + r), (-.565, 3.222 + r)]); c.v(lij, DRL if st.get('sky') else ALU, .006, diep=.02, rnd=.003)
        sr = spoiler_xg(c, S, f1, ya, r, hoog)
    else: spoiler(c, S, D, L, uy, f1, zn, ya, r, hoog)
    c.klaar(m); return dict(S=S, D=D, glas=glas, raam=zij, dak=f1, ya=ya, yk=yk, k=k, r=r, ruit=(5.255 + 0, 1.968 + k, 2.972 + r), zij=(y1, y2, 3.24 - dl), gb=2.035 + k, gt=2.925 + r, top=3.99 + r if not d['masker'] else 4.0, zraam=(2.05 + k, 2.87 + r))

def koplamp(c, P, o, hoog, dak=False):
    """ledkoplamp: verzonken huis, lichtlijn rondom, vier ledmodules, glas ervoor"""
    a, z0, e, z1 = P.bounds; f = .30 if dak else 1.
    if not hoog:
        c.z(P, LENS, o - .004, diep=.02); c.z(rand(krimp(P, .012), .018), DRL, o + .001, diep=.004)
        I = krimp(P, .045); c.z(I, HEAD, o + .001, diep=.004); return
    c.z(P, GLANS, o - .055, wanden=False); c.z(rand(P, .007), BLACK if not dak else LENS, o, diep=.06, rnd=.002); c.z(rand(krimp(P, .008), .010 if not dak else .022), LENS, o - .010, diep=.03, rnd=.003)
    c.z(rand(krimp(P, .017 if not dak else .032), .015 if not dak else .008), DRL, o - .012, diep=.02, rnd=.002); I = krimp(P, .040 if not dak else .046); c.z(rand(I, .005), LENS, o - .022, diep=.02, rnd=.001)
    if I.is_empty: return
    I = krimp(I, .007); x0, h0, x1, h1 = I.bounds; n = 4 if not dak else 3; w = (x1 - x0) / n
    for i in range(n):
        q = I.intersection(sbox(x0 + i * w + .004, h0, x0 + (i + 1) * w - .004, h1)); c.z(q, LENS, o - .040, wanden=False); q2 = krimp(q, .008)
        for g in stuk(q2): c.z(g, HEAD, o - .030, diep=.012, rnd=.004)
    c.z(krimp(P, .004), GLASS, o - .002, wanden=False)

def wielrand(c, L, uy, bu, bi, hoog):
    """spatrand in carrosseriekleur, zwarte binnenkant, tredepaneel en opstap"""
    buiten = L(bu); binnen = L(bi); R = Relief(rug(L([(4.36, .60), (4.225, .90), (4.12, 1.165), (4.06, 1.225), (3.97, 1.262), (3.6, 1.318), (3.47, 1.318), (3.38, 1.295), (3.17, 1.13), (3.0, .97), (2.96, .80)]), .018, .06, .05), basis=.018)
    P = vh([*buiten, *L([(2.747, .905), (3.02, .72)]), *binnen[::-1][2:], *L([(4.300, .57), (4.36, .52), (4.45, .60)])]); c.z(P, PAINT, R, diep=.06, rnd=.006)
    binnen2 = L([(4.300, .560), (4.300, .816), (4.167, 1.077), (4.110, 1.140), (4.050, 1.168), (3.651, 1.205), (3.550, 1.200), (3.470, 1.180), (3.275, 1.083), (3.100, .900), (3.060, .800), (3.041, .542)]); kuip = LineString(binnen2); c.z(shapely.buffer(kuip, .045, cap_style=2, single_sided=True) if False else vh([*binnen2, *L([(3.10, .545), (3.115, .79), (3.15, .885), (3.31, 1.045), (3.49, 1.130), (3.56, 1.145), (3.648, 1.148), (4.035, 1.108), (4.075, 1.090), (4.120, 1.045), (4.240, .800), (4.240, .560)])]), BLACK, -.004, diep=.05, rnd=.003)
    # paneel onder de deur en opstap
    iy = lambda u: np.interp(u, *zip(*[(uy(y, .9), y) for y in np.linspace(5.1, 4.2, 40)])); zt = lambda y: np.interp(y, [4.275, 4.575, 4.745, 4.917], [1.090, 1.060, 1.129, 1.101]); zf = lambda y: np.interp(y, [4.275, 4.575, 4.837, 4.887], [1.084, 1.054, 1.043, 1.065])
    pn = vh(L([(4.912, 1.097), (4.745, 1.125), (4.575, 1.056), (4.282, 1.086), (4.448, .720), (4.825, .722), (4.848, .953), (4.859, 1.012), (4.893, 1.061)])); c.z(pn, PAINT, lambda u, v: np.interp(iy(u), [4.28, 4.57, 4.85], [.010, .022, .030]) * np.clip((zt(iy(u)) - v) / np.maximum(zt(iy(u)) - zf(iy(u)), .006), 0, 1), diep=.06, rnd=.005, lijnen=[LineString(L([(4.95, 1.09), (4.887, 1.065), (4.837, 1.043), (4.569, 1.054), (4.2, 1.092)]))])
    nis = Zij(lambda y, z: 1.045 + .185 * gl((4.575 - y) / .20) ** 1.5); c.z(sbox(4.385, .43, 4.84, .735), PAINT, 0., S=nis, wanden=False, stap=(.025, .2)); G_ = lambda z, k=1.: Lap(lambda u, v: np.column_stack([v, u, np.full(np.shape(u), z)]), -k)
    grijs = (.27, .28, .30); c.z(vh([(4.835, 1.04), (4.745, 1.262), (4.30, 1.262), (4.32, 1.20), (4.42, 1.215), (4.575, 1.04)]), VCOL, 0., S=G_(.428), diep=.03, rnd=.004, col=grijs); c.z(vh([(4.835, 1.04), (4.825, 1.26), (4.448, 1.25), (4.40, 1.20), (4.575, 1.04)]), BLACK, 0., S=G_(.722, -1.), wanden=False); c.z(vh([(1.04, .43), (1.255, .43), (1.255, .72), (1.04, .72)]), PAINT, 0., S=Lap(lambda u, v: np.column_stack([u, 4.838 - .09 * np.clip((.60 - v) / .18, 0, 1) * np.clip((u - 1.1) / .15, 0, 1), v]), 1.), wanden=False)
    if hoog:
        for y in np.arange(4.36, 4.76, .030): c.z(sbox(y, 1.07 + .16 * np.clip((4.56 - y) / .2, 0, 1), y + .014, 1.245), VCOL, .005, S=G_(.428), diep=.006, col=(.36, .37, .39))
    c.z(vh(L([(4.738, .418), (4.295, .418), (4.320, .357), (4.730, .370)])), PAINT, .014, diep=.05, rnd=.004, vak=VAK['bumper']); c.z(vh(L([(4.69, .398), (4.40, .398), (4.38, .386), (4.70, .386)])), BLACK, .016, diep=.004)
    c.z(vh(L([(4.245, .955), (4.225, .945), (4.262, .845), (4.285, .855)])), IND_R, .034, diep=.02, rnd=.003)

def spoiler(c, S, D0, L, uy, f1, zn, ya, r, hoog):
    """dakspoiler: los deel over het achterste dakdeel, met een schaduwkier en een dunne lip eronder"""
    gc = pch([(2.3, 4.00), (2.48, 3.985), (2.72, 3.942), (3.13, 3.862), (3.61, 3.760), (3.97, 3.682), (4.5, 3.55)]); g = lambda x, y: gc(y) + r + .012 * gl((np.abs(x) - .35) / .3) - .05 * gl((np.abs(x) - .7) / .6); ye, yv = 2.425, 3.715; us = uy(yv, 3.70 + r); f = lambda u: gl((np.abs(u) - us) / .5)
    D = Dak(S, g, lambda u: .022 + .038 * f(u), lambda u: .06 + .04 * f(u), uy(ye - .02, float(g(np.array([1.05]), np.array([ye]))[0])) ); uv, ue = D.u_bij(yv), D.u_bij(ye); D.lijst(c.re, uv, ue, PAINT)
    rij = [2.30, 2.36, 2.41, 2.60, 2.80, 2.985, 3.3, yv]; onder = [(y, float(zn(y)) + .024) for y in rij]; W = D.wand(.2).intersection(vh(L([*onder, (yv, 4.3), (ye - .012 if False else 2.30, 4.3)]))); af = Polygon([(-9, 3.6 + r), *[(uy(float(np.interp(z, [3.78 + r, 3.90 + r, 3.95 + r, 4.0 + r], [2.405, 2.412, 2.425, 2.425])), z), z) for z in np.linspace(3.6 + r, 4.1 + r, 16)], (-9, 4.1 + r)]); c.z(W.intersection(af), PAINT, 0., diep=.03, rnd=.003 if hoog else 0.)
    lip = vh(L([(y, z - .012) for y, z in onder[4:]] + [(y, z - .030) for y, z in onder[4:]][::-1])); c.z(lip, PAINT, -.004, diep=.04, rnd=.002)
    c.v(heel(D.boven(ye)).buffer(0).intersection(sbox(-9, ye, 9, yv)), PAINT, 0., S=Hoogte(g), wanden=False, stap=(.10, .12)); n = 26; X = np.linspace(-1.03, 1.03, n + 1)
    # neus: vloeit van het dak eronder over in de spoiler, met een donkere kier
    def snede(D_, y, fn, dz=0.):
        W_, E_, T_, _, _ = D_.rand_([D_.u_bij(y)]); s = np.linspace(0, 1, 9)[:, None]; rand_ = (1 - s) ** 2 * W_ + 2 * s * (1 - s) * E_ + s * s * T_; x = np.linspace(1, 0, 8)[1:] * T_[0, 0]; top_ = np.column_stack([x, np.full(7, y), fn(x, np.full(7, y))]); q = np.concatenate([rand_, top_]); q[:, 2] += dz; return np.concatenate([q, (q * [-1, 1, 1])[::-1][1:]])
    onder_, boven_ = snede(D0, yv + .030, f1, -.002), snede(D, yv, g); onder_[:9, 2] = np.maximum(onder_[:9, 2], boven_[:9, 2] - .055); onder_[-9:, 2] = onder_[:9, 2][::-1]; m_ = np.arange(len(onder_)) / (len(onder_) - 1)
    def nv(u, v): i = np.clip(u, 0, 1); P0 = np.column_stack([np.interp(i, m_, onder_[:, k]) for k in range(3)]); P1 = np.column_stack([np.interp(i, m_, boven_[:, k]) for k in range(3)]); return P0 + (P1 - P0) * np.asarray(v)[:, None]
    c.v(sbox(0, .28, 1, 1), PAINT, 0., S=Lap(nv, 1.), wanden=False, stap=(1 / 30, .4)); c.v(sbox(0, 0, 1, .28), BLACK, 0., S=Lap(nv, 1.), wanden=False, stap=(1 / 30, .4))
    # onderkant (donker) en open achterkant
    c.v(heel([(0, yv - .02), (.97, yv - .02), (1.06, 3.55), (1.105, 2.99), (1.115, ye + .02), (0, ye + .02)]), BLACK, 0., S=Hoogte(lambda x, y: zn(y) + .004, -1.), wanden=False, stap=(.3, .12)); c.v(heel([(0, 3.72 + r), (1.09, 3.80 + r), (1.05, 3.90 + r), (.90, 3.955 + r), (0, 3.985 + r)]), BLACK, 0., S=Lap(lambda u, v: np.column_stack([u, np.full(np.shape(u), ye + .03), v]), 1.), wanden=False, stap=(.4, .3))

def spoiler_xg(c, S, f1, ya, r, hoog):
    """XG+: het achterste dakdeel is een smalle afsluitlijst, geen losse vleugel"""
    c.v(heel([(0, ya - .02), (1.02, ya - .02), (1.02, ya - .035), (0, ya - .035)]), BLACK, .002, S=Hoogte(f1), diep=.004)

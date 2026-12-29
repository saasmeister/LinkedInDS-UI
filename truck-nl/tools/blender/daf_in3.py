"""Interieur van de nieuwe DAF XF, deel 3: deuren, raamstijlen met spiegelschermen, tafel, dakconsole, bekleding, stoelen en bed. Maten in mm vanaf het midden van het stuur (x rechts, y vooruit, z omhoog); het midden van de cabine ligt op x = 775."""
import os
from daf_in2 import *
MX = 775.                                                                # midden van de cabine
def spiegelen(net, van, ruil=None): spiegel_x(net, van, 0., ruil)
def ruit_y(x, z): return (5.5201 - .1847 * (z / 1000 + WC[2]) - .0969 * (x / 1000 + WC[0]) ** 2 - WC[1]) * 1000     # binnenkant voorruit
RAAM = np.array([(300, 560), (-542, 605), (-529, -35), (-380, -100), (250, -240), (345, -225)], float)                  # zijruit van buiten (y, z)

def deur(net):
    """portier: zwarte bovenkant met greepgoot, armsteun, zilveren strip, beige onderkant met opbergvak en luidspreker"""
    Y = np.r_[np.linspace(-640, 110, 46)]; f = lambda y, t: np.interp(y, *zip(*t)); zl = f(Y, [(-640, -140), (-566, -152), (-400, -186), (-241, -215), (-168, -223), (-77, -229), (8, -235), (110, -243)]); xl = f(Y, [(-640, -372), (-400, -370), (-241, -366), (-201, -362), (-168, -353), (-152, -342), (-117, -332), (-77, -325), (8, -313), (110, -312)]); zs = f(Y, [(-640, -66), (-400, -98), (-198, -127), (-70, -137), (51, -151), (110, -157)]); xs = f(Y, [(-640, -440), (-198, -433), (-70, -423), (110, -416)])
    xl = np.convolve(np.pad(xl, 3, 'edge'), np.ones(7) / 7, 'valid'); g = glad(f(Y, [(-640, 0), (-235, 0), (-190, 1), (-30, 1), (20, .2), (60, 0), (110, 0)]))       # diepte van de greepgoot
    lijn_ = lambda x, z: W(np.column_stack([x, Y, z])); gx, gz = xl - 34, zl + 27
    R = [(xs - 22, zs - 6), (xs - 10, zs + 1.5), (xs, zs), (xs + 6, zs - 6), (xs + (gx - xs) * .35, zs + (gz - zs) * .42), (gx - 26, gz + 2 - 6 * g), (gx - 16, gz - 4 - 44 * g), (gx - 8, gz - 6 - 58 * g), (gx - 2, gz - 5 - 50 * g), (gx, gz - 4 * g), (gx + 4, gz + 3), (gx + 12, gz + 3.5), (gx + 24, gz - 6), (gx + 32, gz - 17), (xl, zl)]
    m = [ZWART, LEER, LEER, LEER, LEER, LEER, ZWART, ZWART, ZWART, LEER, LEER, LEER, LEER, LEER]; G = np.array([lijn_(*r) for r in R]); raster(net, G, np.broadcast_to(np.array(m)[:, None], (len(R) - 1, len(Y) - 1)), 48, maat(G), flip=True)
    veeg(net, lijn_(xl + 1.2, zl + .4), cirkel(.0016, 8), CHROOM, prof_dicht=True)
    h = f(Y, [(-640, 50), (-300, 49), (-150, 48), (0, 47), (110, 46)]); R = [(xl, zl - 1), (xl + 3.5, zl - 5), (xl + 4, zl - 20), (xl + 1.5, zl - h + 6), (xl - 1, zl - h)]; G = np.array([lijn_(*r) for r in R]); raster(net, G, [[SATIJN if y > -556 else BEIGE for y in (Y[:-1] + Y[1:]) / 2]] * (len(R) - 1), 48, maat(G), flip=True)
    V_ = Plat(W((-352.5, -420, -207)), (.01, .985, -.172), (.05, .17, .98)); kubus(net, V_, .250, .030, .003, .0012, CHROOM, rc=.004); kubus(net, V_, .242, .023, .0036, .0008, INZET, rc=.003)                        # inzet in de strip
    V2 = Plat(W((-339, -70, -254)), (.12, .985, -.10), (.05, .10, .99)); kubus(net, V2, .205, .017, .0016, .0006, DONKER, rc=.006); kubus(net, V2, .120, .008, .009, .003, CHROOM, -.03, -.004)                              # handgreep
    # armkussen op de deurrand
    ky = np.array([-570, -562, -540, -470, -390, -300, -240, -212, -196, -189], float); kz = np.interp(ky, [-570, -470, -390, -300, -230, -189], [-92, -88, -90, -106, -126, -142]); kh = np.array([14, 25, 31, 33, 34, 33, 30, 25, 17, 6], float); kb = np.array([16, 27, 33, 35, 36, 36, 35, 31, 22, 8], float); u_ = np.linspace(0, 1, 40); A_ = kromme(np.column_stack([np.full(10, -402.), ky, kz, kb, kh]))(u_); G = np.array([np.column_stack([q[0] + e[:, 0], np.full(28, q[1]) - e[:, 1] * .22, q[2] + e[:, 1]]) for q in A_ for e in [ovaal(q[3], q[4], 3.0, 28)]]); G = W(G.reshape(-1, 3)).reshape(40, 28, 3); raster(net, G, LEERS, 70, maat(np.concatenate([G, G[:, :1]], 1)), rond_j=True, flip=True)
    for g_, fl in ((G[0], False), (G[-1], True)): c_ = g_.mean(0); t_ = np.stack([np.broadcast_to(c_, g_.shape), g_, np.roll(g_, -1, 0)], 1); t_ = t_[:, ::-1] if fl else t_; net.bij(t_, np.repeat(norm(np.cross(t_[:, 1] - t_[:, 0], t_[:, 2] - t_[:, 0]))[:, None], 3, 1), LEERS)
    # onderkant: bolle beige band onder de strip, daaronder een vlak met twee zwarte panelen, een vak en de luidspreker
    zb = zl - h; R = [(xl - 1, zb), (xl + 5, zb - 4), (xl + 7, zb - 12), (xl + 3, zb - 22), (xl - 6, zb - 30), (xl - 22, zb - 35)]; G = np.array([lijn_(*q) for q in R]); raster(net, G, BEIGE, 48, maat(G), flip=True)
    vP = Plat(W((-352, 0, 0)), (0, 1, 0), (.045, 0, 1)); lijn_b = np.column_stack([Y, zb - 27]); veld = Polygon(mm(np.concatenate([lijn_b, [(140, -330), (330, -350), (330, -810), (-640, -810)]])))
    p1 = Polygon(mm(np.concatenate([[(-486, -246), (-330, -280), (-178, -313), (-131, -463)], kromme(np.array([(-131, -463), (-190, -455), (-288, -441), (-378, -433), (-416, -414), (-437, -384), (-455, -336), (-468, -288), (-486, -246)], float))(np.linspace(0, 1, 40))[1:-1]]))).buffer(-.005).buffer(.005); p2 = po([(-156, -319), (44, -366), (55, -462), (8, -472), (-52, -482), (-110, -467)], 7); ls = po([(120, -520), (228, -520), (250, -580), (236, -690), (170, -716), (84, -690), (72, -600)], 30)
    zak_ = po([(-120, -492), (20, -496), (70, -486), (86, -506), (40, -560), (-110, -566)], 14); plaat(net, vP, veld.difference(shapely.unary_union([p1.buffer(.0005), p2.buffer(.0005), ls.buffer(.0005), zak_])), BEIGE, 0., .012, .004, (.05, .05)); plaat(net, vP, p1, STOF, -.0045, 0, 0, uv=lambda q: q); plaat(net, vP, p2, STOF, -.0045, 0, 0, uv=lambda q: q); plaat(net, vP, zak_, BEIGE, -.012, 0, 0)
    for P in ([(-171, -318), (-124, -466)], [(-164, -320), (-118, -468)]): lat(net, vP, np.array(P, float), 1.0, .6, STIK, .3)
    veeg(net, vP.P(mm(kromme(np.array([(-600, -250), (-560, -330), (-500, -470), (-420, -560), (-330, -600)], float))(np.linspace(0, 1, 30)))), cirkel(.0012, 6), DONKER, prof_dicht=True); lat(net, vP, np.array([(-116, -490), (20, -494), (66, -485)], float), 9, 7, BEIGE, 0.)
    plaat(net, vP, ls.buffer(.012).difference(ls), BEIGE, .006, .02, .005, (.05, .05)); plaat(net, vP, ls, DONKER, -.004, 0, 0)
    for k in range(26):
        s = ls.intersection(LineString([(0, -.715 + k * .0078), (.4, -.690 + k * .0078)]))
        if s.is_empty or s.geom_type != 'LineString': continue
        (a, b), (c, d) = s.coords[0], s.coords[-1]; lat(net, vP, np.array([(a, b), (c, d)]) * 1000, 3.6, 2.6, BEIGE, -1.)
    # voorkant van de deur, naast het dashboard
    strook(net, [(-416, 110, -157), (-346, 110, -214), (-312, 110, -243), (-313, 110, -290), (-362, 110, -350), (-384, 110, -800)], [(-440, 330, -190), (-420, 330, -230), (-400, 330, -260), (-398, 330, -300), (-400, 330, -350), (-410, 330, -800)], mat=ZWART, n=14, flip=True)
    strook(net, [(-440, 330, -190), (-420, 330, -230), (-400, 330, -260), (-398, 330, -300), (-400, 330, -350), (-410, 330, -800)], [(-440, 640, -240), (-424, 650, -260), (-410, 660, -290), (-404, 670, -320), (-404, 700, -400), (-410, 760, -810)], mat=STOF, n=14, flip=True)
def deurtoetsen(net):
    """toetsenblok op het portier met ronde spiegelknop"""
    U = norm(np.array([41, 20, 7.])); V = np.array([-5, 25, 25.]); vl = Plat(W((-379, 34, -190)), U, V); kubus(net, vl, .088, .094, .010, .0035, ZWART, 0, 0, -.007, rc=.012, bol=.0006)
    a = [(-22.5, 27), (0, 29), (22.5, 27), (-22.5, 8.5), None, (22.5, 8.5), None, (0, -10), None, (-22.5, -29), (0, -29), (22.5, -29)]; ic = ['spiegelL', 'spiegelheel', 'spiegelR', 'spiegelin', None, 'spiegelwarm', None, 'slotdicht', None, 'raamL', 'slotopen', 'raamR']; g = Point(0, .009).buffer(.0128, 24)
    for p, n in zip(a, ic):
        if p is None: continue
        q = sbox((p[0] - 10.9) / 1000, (p[1] - 8.8) / 1000, (p[0] + 10.9) / 1000, (p[1] + 8.8) / 1000).buffer(-.0014).buffer(.0014).difference(g); plaat(net, vl, q, KNOP, .0060, .004, .0009); icoon(net, vl, n, p[0], p[1], 8.6, 6.3)
    for x in (-22.5, 22.5): kubus(net, vl, .0215, .0165, .0002, .0001, DONKER, x / 1000, -.010, .0036)
    O_ = vl.p(0, .009, .0034); draai(net, [(.0118, 0), (.0118, .0052), (.0108, .0064), (.0092, .0058), (0, .0044)], O_, vl.n, [CHROOM, CHROOM, KNOP, KNOP], 36, hoek=50); icoon(net, vl, 'kruis', 0, 9, 13, 8.7)
def greep(net, rechts=False):
    """stang langs de raamstijl"""
    B_ = [(-329, 337, 115), (-332, 275, 114), (-349, 243, 110), (-372, 215, 103), (-393, 189, 90), (-404, 164, 70), (-408, 149, 41), (-405, 133, 14), (-398, 114, -13), (-389, 96, -39), (-380, 88, -90), (-378, 90, -130)] if not rechts else [(-329, 337, 115), (-332, 275, 114), (-349, 243, 110), (-372, 222, 103), (-393, 206, 88), (-404, 200, 66), (-408, 206, 38), (-406, 222, 8), (-400, 246, -26), (-392, 272, -66), (-386, 292, -104), (-384, 300, -128)]
    buis(net, W(kromme(np.array(B_, float))(np.linspace(0, 1, 60))), .0100, KNOP, 14)
def stijl(net):
    """raamstijl met greepstang, luchtspleten en scherm van de spiegelcamera"""
    vB = Plat(W((-329, 330, 112)), (1, .1, 0), (0, 0, 1)); kubus(net, vB, .062, .150, .016, .008, ZWART, .004, -.022, -.012, rc=.014)
    for k in range(9): toets(net, vB, 22, -72 + k * 7.5, 22, 3.2, 7.5, .9, DONKER)
    # stijl tussen zijruit en voorruit: van de rubber van het portier naar de rand van het glas (uit twee foto's opgemeten)
    Z = np.linspace(-250, 640, 40); ye = np.interp(Z, [-250, 100, 158, 498, 546, 600, 640], [374, 350, 342, 284, 262, 225, 188]); yo = RAND_V(Z); o = lambda x, y: np.column_stack([np.asarray(x, float) - 48 * glad((Z - 548) / 62), y, Z])
    G = np.array([W(q) for q in (o(-384, yo + 24), o(-366, yo + 21), o(-354, yo + 25), o(-347, yo + 38), o(-345, ye - 22), o(-347, ye - 6), o(-353, ye), o(-364, ye + 7), o(-392, ye + 30), o(-428, ye + 58), o(-456, ye + 82), o(-478, np.array([ruit_y(-478, z) for z in Z]) - 12))]); k_ = int(np.argmin(np.abs(Z - 128))); raster(net, G[:, k_:], INZET, 60, maat(G[:, k_:]), flip=False, col=(.72, .72, .73)); raster(net, G[:, :k_ + 1], ZWART, 60, maat(G[:, :k_ + 1]), flip=False)
    # afgeronde bovenhoek van de voorruit
    s_ = np.linspace(0, 1, 22)[:, None]; bi = np.concatenate([(1 - s_) ** 3 * [-472, 540] + 3 * s_ * (1 - s_) ** 2 * [-466, 622] + 3 * s_ ** 2 * (1 - s_) * [-442, 648] + s_ ** 3 * [-372, 652], [(-180, 655)]]); zz_ = np.linspace(540, 684, 11); bu = np.concatenate([np.column_stack([-480 - 66 * glad((zz_ - 540) / 60), zz_]), np.column_stack([np.linspace(-546, -372, 12)[1:], np.full(11, 684.)]), [(-180, 684)]]); G = np.array([W(np.column_stack([q[:, 0], [ruit_y(x, z) - d for x, z in q], q[:, 1]])) for q, d in ((bi, 3), (bi * .96 + bu * .04, 11), (bu, 14))]); raster(net, G, DONKER, 60, flip=False); raster(net, G, DONKER, 60, flip=True)
    # scherm van de spiegelcamera: zilveren randje, grijze achterkant
    a, b = np.array([-381, 140, 159.]), np.array([-260, 211, 167.]); U = norm(b - a); V = np.array([-.09, -.12, .99]); vl = Plat(W((a + b) / 2 + V * 164), U, V); kubus(net, vl, .144, .334, .010, .004, KNOP, 0, 0, -.010, rc=.011); kubus(net, vl, .138, .328, .054, .010, INZET, 0, 0, -.063, rc=.016); vz = Plat(vl.p(.069, 0, -.036), -vl.n, vl.V); [plaat(net, q_, po([(-17, -120), (17, -120), (17, 120), (-17, 120)], 7), INZET, .0012, .003, .0012, col=(.86, .86, .87)) for q_ in (vz, Plat(vl.p(-.069, 0, -.036), vl.n, vl.V))]; plaat(net, vl, po([(-70, -165), (70, -165), (70, 165), (-70, 165)], 9), GLANS, .0006, .002, .0008); lat(net, vl, np.array(po([(-70.6, -165.6), (70.6, -165.6), (70.6, 165.6), (-70.6, 165.6)], 10).exterior.coords) * 1000, 2.2, 1.0, SATIJN, .4)
    plaat(net, vl, po([(-58, -146), (58, -146), (58, 147), (-58, 147)]), SPIEGEL, .0012, 0, 0, uv=lambda q: np.column_stack([(q[:, 0] * 1000 + 58) / 116, (q[:, 1] * 1000 + 146) / 293])); k_ = W(np.array([(-356, 226, 330), (-364, 256, 330), (-374, 286, 330), (-384, 316, 330)])); veeg(net, k_, ovaal(.110, .022, 4, 24), INZET, prof_dicht=True, op=(0, 0, 1), hoek=50, col=(.72, .72, .73))
# de zijruit van binnen gezien, uit drie foto's: rand van het glas, binnenkant van het rubber en buitenkant van de gelakte rand; steeds achter onder, achter boven, voor boven, knik, voor onder (y, z)
GLAS_ = np.array([(-577, -250), (-590, 537), (170, 557), (243, 118), (292, -260)], float); KIM = np.array([(-600, -250), (-574, 543), (126, 572), (224, 120), (252, -260)], float); LAKR = np.array([(-636, -250), (-606, 564), (157, 591), (242, 109), (270, -260)], float)
def rand_uit(P, d): return P + np.array([(-1, 0), (-1, 1), (1, 1), (1, 0), (1, 0)]) * d
def randlijn(P, ra, rv):
    """open lijn om het raam met vaste aantallen punten per stuk, zodat lijnen onderling aansluiten"""
    A, B, C, E, D = P; q = lambda a, b, n: a + (b - a) * np.linspace(0, 1, n)[:, None]
    def hoek_(P0, P1, P2, r, n=9): u, v = P1 + norm(P0 - P1) * r, P1 + norm(P2 - P1) * r; s = np.linspace(0, 1, n)[:, None]; return (1 - s) ** 2 * u + 2 * s * (1 - s) * (P1 * .86 + (u + v) * .07) + s * s * v
    h1, h2, h3 = hoek_(A, B, C, ra), hoek_(B, C, E, rv), hoek_(C, E, D, 90, 5); return np.concatenate([q(A, h1[0], 12)[:-1], h1, q(h1[-1], h2[0], 14)[1:-1], h2, q(h2[-1], h3[0], 10)[1:-1], h3, q(h3[-1], D, 8)[1:]])
def RAND_V(z):
    """voorkant van de gelakte rand (y) op hoogte z"""
    q = randlijn(LAKR, 66, 96)[24:][::-1]; q = q[np.argsort(q[:, 1])]; return np.interp(z, q[:, 1], q[:, 0])
def raamlijst(net):
    """zijruit: rubber van het glas naar binnen, de rand van het portier in de kleur van de truck en het rubber van de deuropening"""
    G_, K_, L_ = (randlijn(P, a, b) for P, a, b in ((GLAS_, 48, 78), (KIM, 56, 84), (LAKR, 66, 96))); o = lambda x, P: W(np.column_stack([np.full(len(P), float(x)), P])); m = lambda a, b, t: a * (1 - t) + b * t; bu = lambda d: randlijn(rand_uit(LAKR, d), 66 + d, 96 + d)
    R = [(-456, bu(34)), (-449, G_), (-441, m(G_, K_, .04)), (-428, m(G_, K_, .30)), (-402, m(G_, K_, .80)), (-393, m(G_, K_, .97)), (-389, K_), (-388, m(K_, L_, .06))]; raster(net, np.array([o(*q) for q in R]), RUBBER, 50, flip=True)
    R = [(-388, m(K_, L_, .06)), (-381, m(K_, L_, .20)), (-374.5, m(K_, L_, .42)), (-371, m(K_, L_, .66)), (-371, m(K_, L_, .86)), (-374, L_), (-384, bu(1.5))]; raster(net, np.array([o(*q) for q in R]), LAK, 60, flip=True)
    R = [(-384, bu(1.5)), (-368, bu(4)), (-362, bu(9)), (-361, bu(14)), (-365, bu(20)), (-384, bu(24))]; raster(net, np.array([o(*q) for q in R]), RUBBER, 60, flip=True)

def tafel(net):
    """passagierskant: blad met leren rand en fijn geribbelde inleg, richel langs de voorruit, zijkant van de kap met usb, zilveren schort, laden"""
    buit = kromme([(598, 2), (640, -20), (700, -44), (770, -54), (850, -52), (930, -42), (1040, -16), (1180, 48), (1340, 116), (1520, 182), (1700, 232), (1860, 262), (1966, 276)])(np.linspace(0, 1, 60)); n = len(buit); T = norm(np.gradient(np.column_stack([buit, 0 * buit[:, 0]]), axis=0)); N_ = np.column_stack([T[:, 1], -T[:, 0]]); N_ *= np.sign(N_[:, 1:] * -1); lag = lambda d, z: W(np.column_stack([buit + N_ * d, np.full(n, float(z))]))
    zt = -118; R = [lag(-52, zt + .5), lag(-46, zt + 3), lag(-34, zt + 4.5), lag(-20, zt + 3.5), lag(-9, zt - .5), lag(-3, zt - 6), lag(0, zt - 14), lag(-1, zt - 20), lag(-5, zt - 24)]; G = np.array(R); raster(net, G, TAFEL, 50, maat(G), flip=False)
    zu = np.interp(buit[:, 0], [600, 700, 1960], [-188, -190, -196]); lz = lambda d, z: W(np.column_stack([buit + N_ * d, z])); G = np.array([lag(-6, zt - 20), lag(0, zt - 27), lz(3.5, zu * .5 + (zt - 27) * .5), lz(2, zu + 8), lz(-2, zu), lz(-14, zu - 4)]); raster(net, G, SATIJN, 50, maat(G), flip=False)
    # geribbelde inleg: van de rand tot de richel, en achter de kap langs; plaats van de rand uit de zijfoto
    XR = np.linspace(-420, 1970, 60); yg = np.array([ruit_y(x, -118) - 5 for x in XR]); yr = yg - 84; ri = np.column_stack([XR, yr])[(XR > 40) & (XR < 1962)]; kr = kromme(np.array([(678, 24), (676, 60), (673, 110), (661, 213), (632, 282), (580, 345), (500, 396), (364, 448), (200, 508), (44, 560)], float))(np.linspace(0, 1, 40)); binn = buit + N_ * -50
    vl = Plat(W((0, 0, zt)), (1, 0, 0), (0, 1, 0)); inl = po(np.concatenate([binn[binn[:, 0] > 690], ri[::-1], kr[::-1]])).buffer(-.014).buffer(.014); plaat(net, vl, inl.buffer(-.0016), RIBBEL, -.0002, .004, .0012, (.05, .05)); plaat(net, vl, inl, DONKER, -.0020, 0, 0)
    vol = po(np.concatenate([buit[1:] + N_[1:] * -40, ri[::-1] + [0, 40], [(420, 610), (-300, 600), (-300, 420), (420, 300), (600, 60)]])).difference(inl.buffer(.0003)); plaat(net, vl, vol, TAFEL, .0008, .004, .0022, (.05, .05))
    # richel: loopt evenwijdig aan de voorruit
    mk = lambda y, z: W(np.column_stack([XR, y, z])); z0 = np.full(60, float(zt)); G = np.array([mk(yr - 3, z0 - 4), mk(yr - 1, z0 + 8), mk(yr + 2, z0 + 19), mk(yr + 8, z0 + 24), mk(yr + 20, z0 + 25), mk(yr + 40, z0 + 21), mk(yr + 58, z0 + 12), mk(yr + 70, z0 + 1), mk(yg, z0 - 20), mk(yg + 6, z0 - 60)]); raster(net, G, [[TAFEL] * 59] * 7 + [[ZWART] * 59] * 2, 55, maat(G), flip=False)
    # zijkant van de kap: grijs paneel met een zilveren lijst om een verdiept bakje met twee usb-poorten
    vE = Plat(W((618, 207, -55)) + .0035 * norm(np.array([.986, .109, .128])), (-.11, .994, 0), (-.13, 0, 1)); wang = po([(-125, -47), (-83, 66), (-73, 78), (-21, 77), (12, 68), (39, 53), (57, 36), (95, -24), (91, -34), (77, -44), (22, -47)], 6)
    lb = po([(-80, -46), (-35, 63), (-12, 64), (25, 53), (43, 42), (56, 10), (70, -43)], 6); li = po([(-40, -26), (-11, 35), (-1, 44), (33, 36), (43, 21), (57, -26), (52, -34), (-37, -33)], 5); plaat(net, vE, wang.difference(lb.buffer(.0008)), INZET, 0., .016, .003, (.03, .03), col=(.62, .62, .63)); plaat(net, vE, wang.buffer(-.002).difference(lb.buffer(-.002)), DONKER, -.003, 0, 0)
    def ring(P, d, k_): q = hervat(np.concatenate([(o_ := shapely.get_coordinates(P.exterior) * 1000), o_[:1]]), 5.)[:-1]; c_ = shapely.get_coordinates(P.centroid)[0]; a_ = np.arctan2(q[:, 1] / 1000 - c_[1], q[:, 0] / 1000 - c_[0]); s_ = np.argsort(a_); w_ = np.linspace(-math.pi, math.pi, 72, endpoint=False); q = q[s_]; a_ = a_[s_]; p_ = np.column_stack([np.interp(w_, a_, q[:, 0] / 1000, period=2 * math.pi), np.interp(w_, a_, q[:, 1] / 1000, period=2 * math.pi)]); p_ = c_ + (p_ - c_) * k_; return vE.O + p_[:, :1] * vE.U + p_[:, 1:] * vE.V + d / 1000 * vE.n
    G = np.stack([ring(lb, -2, 1.), ring(lb, 1.2, .995), ring(lb, 2.2, .97), ring(li, .8, 1.10), ring(li, -3, 1.0), ring(li, -10, .94)], 1); raster(net, G, SATIJN, 60, rond_i=True, flip=False); plaat(net, vE, li, INZET, -.0095, 0, 0)
    for u, v in ((18, 19), (-5, -16)): va = Plat(vE.p(u / 1000, v / 1000, -.0094), vE.U, vE.V); kubus(net, va, .0205, .0095, .0012, .0005, STAAL, rc=.0012); kubus(net, va, .0150, .0056, .0014, .0002, DONKER); kubus(net, va, .0110, .0018, .0016, .0002, INZET, 0, .0008)
    # laden onder het schort
    lo = lambda d, z: lag(d, z); G = np.array([lz(-14, zu - 4), lag(-30, -205), lag(-30, -250), lag(-34, -330), lag(-50, -400), lag(-90, -470), lag(-150, -520), lag(-190, -815)]); raster(net, G, np.array([ZWART, ZWART, KNOP, KNOP, KNOP, DONKER, STOF])[:, None], 45, maat(G), flip=False)
    i = np.linspace(4, n - 5, 3).astype(int)
    for a in i: P = np.array([lag(-29, -206)[a], lag(-29, -250)[a], lag(-33, -330)[a], lag(-49, -400)[a]]); veeg(net, P, cirkel(.0014, 6), DONKER, prof_dicht=True)

def dak(net):
    """console boven de voorruit: donker paneel met tachograaf en schakelaars, drie beige kasten, randen boven de deuren"""
    X = np.linspace(-192, 1742, 40); mk = lambda y, z: W(np.column_stack([X, np.broadcast_to(y, X.shape), np.broadcast_to(z, X.shape)])); yg = np.array([ruit_y(x, 640) for x in X]); yb = 24 + 0 * X
    G = np.array([mk(yg + 6, 652), mk(yg - 8, 640), mk(yg - 60, 634), mk(yb + 80, 612), mk(yb + 20, 612), mk(yb + 2, 622), mk(yb - 14, 700), mk(yb - 32, 762)]); raster(net, G, ZWART, 48, maat(G), flip=True)
    k = np.load(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'dak_vlak.npz')) if False else None; vl = Plat(W((149, 11, 655)), (1, -.02, .012), (-.018, -.269, .963)); vl = Plat(vl.p(0, 0, .0035), vl.U, vl.V); r = lambda a, b, c, d: po([(a, b), (c, b), (c, d), (a, d)], 2.5)
    for a, b, c, d in ((-292, -28, -106, 26), (-292, 30, -106, 82), (-98, 34, 92, 88)): plaat(net, vl, r(a, b, c, d), KNOP, 0., .004, .0016)
    plaat(net, vl, r(-98, -31, 98, 31), DONKER, .0008, .004, .001); plaat(net, vl, r(-94, -28, 94, 28), KNOP, .0030, .004, .0014); plaat(net, vl, r(-84, -8, -14, 22), GLANS, .0036, .002, .0006); plaat(net, vl, po([(-82, -6), (-16, -6), (-16, 20), (-82, 20)]), BEELD, .0040, 0, 0, uv=lambda q: np.column_stack([.5 + (q[:, 0] * 1000 + 82) / 66 * .5, .5 + (q[:, 1] * 1000 + 6) / 26 * .197])); plaat(net, vl, r(-4, -12, 84, 22), KNOP, .0036, .001, .0006)
    for q in range(4): toets(net, vl, -76 + q * 17, -14.5, 12, 6, 4.2, .8, DONKER)
    # verlichting en schakelaars
    v2 = Plat(vl.p(.150, 0), vl.U, vl.V); plaat(net, v2, r(-42, 30, 40, 80), KNOP, .0012, .003, .0012); O_ = v2.p(-.001, .055, .0012); draai(net, [(.0205, 0), (.0205, .0022), (.0192, .0032), (.0180, .0030)], O_, v2.n, CHROOM, 48); draai(net, [(.0180, .0026), (.0174, .0078), (.0160, .0088), (0, .0092)], O_, v2.n, KNOP, 44); icoon(net, v2, 'plus', -1, 62, 7, 11); icoon(net, v2, 'min', -1, 47, 7, 11)
    for nm, u, v in (('lampL', -31, 70), ('lampO', -31, 40), ('lampR', 31, 72), ('lampN', 31, 42)): icoon(net, v2, nm, u, v, 8, 1.6)
    for q, nm in enumerate(('stoelL', 'stoelR', 'leesL', 'leesR')): toets(net, v2, -31 + q * 20.5, 13, 19.6, 20, 3.6, .9); icoon(net, v2, nm, -31 + q * 20.5, 13, 10, 4.0)
    for q in range(4): toets(net, v2, -31 + q * 20.5, -14, 19.6, 20, 3.6, .9)
    icoon(net, v2, 'gordijn', 30.5, -14, 10, 4.0)
    # kasten: vorm, vouwen en lijst uit de echte foto gemeten (x en z in mm)
    def bol(P, r=18.): return P
    def kast(xl, xr, Z, veld, lijn, hoogte, sp):
        """deur van een kast: omtrek xl(z)..xr(z), ronde rand, veld dat naar voren komt en een tweede vouw erboven; sp = gespiegeld voor de andere kant"""
        Z = np.asarray(Z, float); L_ = np.array([0, .8, 2.5, 5, 8.5, 13, 18, 25, 35, 48, 58, 64, 68, 72, 77, 84, 96, 115]); a, b = np.interp(Z, *zip(*xl)), np.interp(Z, *zip(*xr)); mid = np.linspace(0, 1, 24)[1:-1]; R_ = L_[:9][::-1]
        XX = np.array([np.concatenate([p + L_ * min(1, (q - p) / 330), p + 118 + (q - p - 118 - 38) * mid, q - R_]) for p, q in zip(a, b)]); ZZ = np.repeat(Z[:, None], XX.shape[1], 1); om = Polygon(np.concatenate([np.column_stack([a, Z]), np.column_stack([b, Z])[::-1]])); pt = shapely.points(XX.ravel(), ZZ.ravel()); e = shapely.distance(om.exterior, pt).reshape(XX.shape); vd = lambda P: (lambda d, in_: np.where(in_, d, -d))(shapely.distance(P.exterior, pt).reshape(XX.shape), shapely.contains_xy(P, XX.ravel(), ZZ.ravel()).reshape(XX.shape))
        rnd = 17.; k = np.clip(1 - e / rnd, 0, 1); yy = -46 + 62 * (ZZ - 745) / 445 + rnd * (1 - np.sqrt(np.maximum(0, 1 - k * k))) + 8; yy = yy - hoogte[0] * glad((vd(veld) + 5) / 11); yy = yy - hoogte[1] * glad((ZZ - np.interp(XX, *zip(*lijn)) + 5) / 12) * glad((XX - lijn[0][0]) / 90)
        van = len(net.p); G = W(np.stack([XX, yy, ZZ], -1).reshape(-1, 3)).reshape(XX.shape + (3,)); raster(net, G, BEIGE, 60, maat(G), flip=False); om_ = np.concatenate([G[0, :], G[1:, -1], G[-1, ::-1][1:], G[::-1, 0][1:-1]]); raster(net, np.array([om_, om_ + [0, .030, 0], om_ + [0, .075, 0]]), BEIGE, 60, rond_j=True, flip=True); raster(net, np.array([om_, om_ + [0, .030, 0], om_ + [0, .075, 0]]), BEIGE, 60, rond_j=True, flip=False)
        if sp: n_ = len(net.p); spiegelen(net, van); [q.__delitem__(slice(van, n_)) for q in (net.p, net.n, net.m, net.c, net.t)]
    zk = [742, 742.5, 744, 746.5, 750, 755, 761, 768, 773, 776, 779, 782, 786, 791, 800, 812, 824, 831, 835, 838, 841, 844, 847, 850, 855, 866, 890, 930, 985, 1050, 1120, 1190]; kl = [(742, -168), (742.6, -178), (744, -188), (747, -197), (754, -204), (764, -211), (780, -223), (796, -233), (815, -240), (838, -244), (900, -245), (1190, -245)]; kr = [(742, 340), (743.5, 352), (747, 359), (754, 364), (762, 366), (840, 361), (1190, 358)]
    veld = Polygon([(-175, 1400), (-175, 836), (-171, 822), (-161, 810), (-148, 796), (-133, 785), (-120, 780), (-107, 777), (-71, 776), (115, 777), (352, 784), (600, 792), (600, 1400)])
    for sp in (False, True):
        kast(kl, kr, zk, veld, [(-160, 828), (-134, 830), (-2, 839), (112, 840), (349, 848)], (9, 8), sp); van = len(net.p); kubus(net, Plat(W((174, -52, 746)), (1, 0, .02), (0, .30, .95)), .118, .028, .016, .009, BEIGE, rc=.013, bol=.003)
        if sp: n_ = len(net.p); spiegelen(net, van); [q.__delitem__(slice(van, n_)) for q in (net.p, net.n, net.m, net.c, net.t)]
    # middelste kast met de lijst; links en rechts gelijk
    ml = [(649, 508), (649.6, 497), (652, 485), (656, 473), (662, 462), (672, 447), (684, 433), (700, 417), (719, 399), (733, 383), (747, 373), (770, 369), (804, 368), (1190, 364)]; z2 = [649, 649.5, 651, 653.5, 657, 662, 669, 678, 690, 704, 720, 734, 747, 760, 772, 779, 784, 789, 795, 802, 809, 816, 821, 826, 831, 838, 844, 848, 852, 856, 862, 880, 920, 985, 1060, 1130, 1190]
    v4 = np.array([(374, 784), (395, 784), (404, 790), (414, 799), (428, 809), (445, 817), (465, 823), (490, 825), (639, 826), (775, 826)], float); sp_ = lambda P: np.concatenate([P, (np.asarray(P, float) * [-1, 1] + [1550, 0])[::-1]]); P4 = Polygon(np.concatenate([sp_(v4), [(1400, 784), (1400, 1500), (150, 1500), (150, 784)]])); kast(ml, [(z, 1550 - x) for z, x in ml], z2, P4, [(200, 848), (373, 848), (506, 853), (775, 854), (1044, 853), (1400, 848)], (8, 8), False)
    fr = sp_([(646, 688), (554, 689), (528, 698), (505, 714), (467, 747), (428, 782), (422, 788), (441, 803), (464, 812), (490, 816), (639, 814)]); inl = sp_([(646, 699), (558, 702), (536, 709), (494, 742), (450, 781), (641, 786)]); fr = Polygon(np.concatenate([fr[:6], fr[6:11], fr[11:16], fr[16:]])) if Polygon(fr).is_valid else Polygon(fr).buffer(0); fr = Polygon(np.concatenate([[(646, 688), (554, 689), (528, 698), (505, 714), (467, 747), (428, 782), (422, 788), (441, 803), (464, 812), (490, 816), (775, 815)], (np.array([(490, 816), (464, 812), (441, 803), (422, 788), (428, 782), (467, 747), (505, 714), (528, 698), (554, 689), (646, 688)]) * [-1, 1] + [1550, 0])]))
    iv = Polygon(np.concatenate([[(646, 699), (558, 702), (536, 709), (494, 742), (450, 781), (641, 786)], (np.array([(641, 786), (450, 781), (494, 742), (536, 709), (558, 702), (646, 699)]) * [-1, 1] + [1550, 0])])); fz = lambda P: shapely.transform(P, lambda q: (q - [775, 750]) / 1000)
    vI = Plat(W((775, -46 + 62 * 5 / 445 + 5, 750)), (1, 0, 0), (0, .139, .99)); F_, I_ = fz(fr).buffer(-.004).buffer(.004), fz(iv).buffer(-.004).buffer(.004); plaat(net, vI, F_.difference(I_.buffer(.001)), SATIJN, .006, .02, .0035, (.05, .05)); lat(net, Plat(vI.p(0, 0, .0052), vI.U, vI.V), np.array(F_.buffer(-.0022).exterior.coords) * 1000, 3.6, 2.2, CHROOM, 1.2); plaat(net, vI, I_, INZET, .0042, .004, .001, (.05, .05))
    # binnenkant naast de kasten en de afdekking boven de hoek van de voorruit
    for sg in (0, 1): van = len(net.p); G = np.array([W(np.array([(-238, 10 + y, z) for z in (742, 1000, 1190)])) for y in (0, 420)]); raster(net, G, HEMEL, 40, flip=False); x_ = np.linspace(-486, -120, 16); G = np.array([W(np.column_stack([x_, y, np.full(16, z)])) for y, z in ((np.full(16, 250.), 700.), (np.full(16, 330.), 684.), (np.array([ruit_y(x, 672) - 40 for x in x_]), 674.), (np.array([ruit_y(x, 668) + 4 for x in x_]), 668.))]); raster(net, G, ZWART, 40, maat(G), flip=False); raster(net, G, ZWART, 40, maat(G), flip=True); _ = spiegelen(net, van) if sg else None
def randen(net):
    """beige rand boven het portier: lage schouder langs het raam, bolle bovenkant, luidsprekerrooster"""
    Y = np.r_[np.linspace(-640, 120, 16), np.linspace(160, 470, 12)]; zo = np.interp(Y, [-640, -312, -101, 139, 233, 300, 360, 449, 470], [588, 602, 607, 613, 611, 617, 630, 662, 670]); x = np.interp(Y, [-640, 120, 260, 400, 470], [-392, -392, -396, -406, -416]); zb = np.interp(Y, [-640, 180, 330, 470], [846, 846, 786, 706]); mk = lambda dx, t_: W(np.column_stack([x + dx, Y, zo * (1 - t_) + zb * t_])); mz = lambda dx, d: W(np.column_stack([x + dx, Y, zo + d]))
    G = np.array([mz(-40, 0), mz(-14, -3), mz(4, -1), mz(12, 6), mz(15, 18), mk(15, .22), mk(10, .33), mk(1, .42), mk(-6, .52), mk(-9, .70), mk(-12, .90), mk(-20, 1.0)]); raster(net, G, BEIGE, 50, maat(G), flip=True)
    vl = Plat(W((-401.5, 0, 0)), (.0174, 1, 0), (.02, 0, 1)); g = po([(36, 822), (170, 822), (262, 772), (286, 742), (262, 734), (150, 734), (96, 752)], 14); plaat(net, vl, g.buffer(.005).difference(g), BEIGE, .003, .01, .003, (.05, .05)); plaat(net, vl, g, DONKER, .0008, 0, 0)
    for k in range(11):
        s = g.intersection(LineString([(0, .737 + k * .0082), (.4, .737 + k * .0082)]))
        for q in getattr(s, 'geoms', [s]):
            if not q.is_empty: (a, b), (c, d) = q.coords[0], q.coords[-1]; lat(net, vl, np.array([(a, b), (c, d)]) * 1000, 4.4, 2.4, BEIGE, 1.2)
    P = [(-386, 400, 652), (-366, 400, 310), (-360, 400, 298), (-350, 400, 293), (-341, 400, 297), (-336, 400, 308), (-354, 400, 650)]; buis(net, W(afgerond(P, 8)), .0021, DONKER, 7)
def bekleding(net):
    """hemel, wanden, achterwand en vloer achterin"""
    x0, x1, ya = -418., 1968., -1390.; Y = np.linspace(ya, 40, 16); X = np.linspace(x0, x1, 22); zd = np.interp(Y, [-1390, -790, -390, 40], [1318, 1330, 1310, 1190]); half = lambda z: np.minimum(1.197, breedte(np.asarray(z, float) / 1000 + WC[2]) - .026) * 1000; t = np.linspace(-1, 1, 23)
    G = np.array([W(np.column_stack([MX + t * half(z - 74), np.full(23, y), z - 74 * np.abs(t) ** 7])) for y, z in zip(Y, zd)]); raster(net, G, HEMEL, 60, maat(G), flip=False)
    for sg, fl in ((-1, False), (1, True)):
        wand = lambda y, z: W(np.column_stack([MX + sg * half(np.broadcast_to(z, y.shape)), y, np.broadcast_to(z, y.shape)])); A = np.array([wand(Y, z) for z in (830., 960., 1090.)] + [wand(Y, np.maximum(1095., zd - 74))]); raster(net, A, HEMEL, 60, maat(A), flip=not fl); y2 = np.linspace(ya, -636, 8); A = np.array([wand(y2, z) for z in (-815., -300., 200., 420., 600., 846.)]); raster(net, A, HEMEL, 60, maat(A), flip=not fl)
    A = np.array([W(np.column_stack([X, np.full(22, ya), np.full(22, float(z))])) for z in (-815, -300, 200, 800, 1310)]); raster(net, A, HEMEL, 60, maat(A), flip=True)
    veeg(net, W([(x0 - 6, -640, z) for z in np.linspace(-800, 840, 20)]), ovaal(.030, .024, 3, 14), HEMEL, prof_dicht=True); veeg(net, W([(x1 + 6, -640, z) for z in np.linspace(-800, 840, 20)]), ovaal(.030, .024, 3, 14), HEMEL, prof_dicht=True)
def bed(net):
    """onderbed: licht gestikt matras met donkere zijkant en beige biezen, in het midden een zilveren balk met knoppen en beige laden"""
    x0, x1 = -412., 1962.; ya, yv, zt = -1388., -832., -33.; X = np.linspace(x0, x1, 60); yb = np.full(60, yv); rij = lambda d, z: W(np.column_stack([X, yb - d, np.full(60, float(z))])); G = np.array([rij(3, -150), rij(0, -118), rij(-2, -78), rij(-2, -70), rij(0, -62), rij(1, -44), rij(5, -37), rij(12, zt)]); raster(net, G, STOF, 60, maat(G), flip=False)
    V = np.linspace(0, 1, 46); sx = np.linspace(x0, x1, 190); vouw = lambda x, v: 5.5 * np.abs(np.sin((x * .0125 + 4.2 * v))) ** .6 * np.clip(np.minimum(v, 1 - v) * 9, 0, 1); G = np.array([W(np.column_stack([sx, np.full(190, (yv - 12) * (1 - v) + ya * v), zt + vouw(sx, v)])) for v in V]); raster(net, G, MATRAS, 70, maat(G), flip=False)
    veeg(net, rij(4, -36), cirkel(.0036, 8), BIES, prof_dicht=True); veeg(net, rij(-2, -74), np.column_stack([np.cos(np.linspace(0, 2 * math.pi, 9)[:-1]) * .0022, np.sin(np.linspace(0, 2 * math.pi, 9)[:-1]) * .0058]), BIES, prof_dicht=True, op=(0, 0, 1))
    # donkere ruimte onder het bed, met staanders
    G = np.array([W(np.column_stack([X, np.full(60, y), np.full(60, float(z))])) for y, z in ((-835, -148), (-905, -150), (-912, -400), (-912, -815))]); raster(net, G, ZWART, 40, maat(G), flip=False)
    for a in (-330, -210, -60, 90, 240, 400, 560, 640, 1560, 1700, 1850): kubus(net, Plat(W((a, -908, -480)), (1, 0, 0), (0, 0, 1)), .052, .66, .030, .008, ZWART, rc=.012)
    # balk: van naast de bestuurdersstoel tot bij de passagiersstoel
    xa, xb = 690., 1480.; pr = np.array([(-850, -120), (-772, -119), (-756, -127), (-752, -158), (-758, -192), (-770, -200), (-850, -202)], float); pr = afgerond(pr, [0, 6, 7, 10, 7, 5, 0], 4); G = np.array([W(np.column_stack([np.full(len(pr), x), pr])) for x in (xa, xa + 5, xb - 5, xb)]); c_ = pr.mean(0); G[0] = W(np.column_stack([np.full(len(pr), xa), c_ + (pr - c_) * [.985, .88]])); G[-1] = W(np.column_stack([np.full(len(pr), xb), c_ + (pr - c_) * [.985, .88]])); raster(net, G, SATIJN, 40, maat(G), flip=True)
    for g_, fl in ((G[0], False), (G[-1], True)): t_ = np.stack([np.broadcast_to(g_.mean(0), g_[1:].shape), g_[:-1], g_[1:]], 1); t_ = t_[:, ::-1] if fl else t_; net.bij(t_, np.broadcast_to([1. if fl else -1., 0, 0], t_.shape), SATIJN)
    vb = Plat(W((965, -754, -146)), (-1, 0, 0), (0, -.12, 1)); kubus(net, vb, .044, .020, .005, .0024, KNOP, rc=.0098)
    for s in (-1, 1): veeg(net, vb.O + np.array([(s * .0052 + a, 0, b) for a, b in ((-.0036, -s * .0022), (0, s * .0022), (.0036, -s * .0022))]) @ np.array([[-1, 0, 0], [0, 0, 0], [0, 0, 1.]]) + vb.n * .0056, cirkel(.0006, 5), LAMP, prof_dicht=True)
    # twee laden met een verhoogd vlak
    for a, b in ((704., 1082.), (1090., 1468.)):
        vL = Plat(W(((a + b) / 2, -790, -430)), (-1, 0, 0), (0, 0, 1)); h_ = (b - a) / 2; plaat(net, vL, po([(-h_, 222), (h_, 222), (h_, -300), (-h_, -300)], 8), BEIGE, 0., .02, .004, (.06, .06)); q = po([(-h_ + 16, 196), (h_ - 16, 196), (h_ - 16, 70), (h_ - 52, 10), (h_ - 52, -250), (-h_ + 52, -250), (-h_ + 52, 10), (-h_ + 16, 70)], 12); plaat(net, vL, q, BEIGE, .012, .02, .007, (.05, .05)); plaat(net, vL, po([(-h_ + 78, -10), (h_ - 78, -10), (h_ - 78, -226), (-h_ + 78, -226)], 14), BEIGE, .019, .02, .005, (.05, .05)); kubus(net, Plat(vL.p(0, .205, .010), vL.U, vL.V), .15, .016, .008, .003, DONKER, rc=.006)
def gordijn(net):
    """opgebonden gordijn naast de hoofdsteun: boven breed, in het midden samengebonden, onder weer wijder"""
    for sg in (1, -1):
        van = len(net.p); t_ = np.linspace(0, 1, 120); Z = np.linspace(-150, 1040, 26); G = []
        for z in Z: b = np.interp(z, [-150, 60, 160, 250, 360, 590, 1040], [190, 128, 84, 92, 150, 292, 380]); ym = np.interp(z, [-150, 160, 360, 590, 1040], [-862, -838, -832, -838, -850]); am = np.interp(z, [-150, 160, 590, 1040], [20, 26, 27, 20]); fa = t_ * 2 * math.pi * 7.5 + .5 * np.sin(3 * t_ + z * .002); G.append(W(np.column_stack([-372 + 7 * np.sin(z * .006) + am * np.sin(fa) * (.72 + .28 * np.sin(9 * t_ + 1)), ym + b * (t_ - .5) + .28 * b / 7.5 * np.sin(2 * fa), np.full(120, z)])))
        G = np.array(G); raster(net, G, GORDIJN, 70, maat(G), flip=False); raster(net, G - [.002, 0, 0], GORDIJN, 70, maat(G), flip=True); veeg(net, W([(-398, -884, 158), (-346, -880, 162), (-336, -838, 162), (-346, -796, 162), (-398, -792, 158)]), np.array([(-.0015, -.016), (.0015, -.016), (.0015, .016), (-.0015, .016)]), GORDIJN, prof_dicht=True)
        if sg < 0: n_ = len(net.p); spiegelen(net, van); [q.__delitem__(slice(van, n_)) for q in (net.p, net.n, net.m, net.c, net.t)]

# ---------- stoel ----------
def stoel(net, x, y, armen=True, zak=0.):
    """geveerde stoel met vaste hoofdsteun, dikke wangen, beige bies en opgeklapte armleuningen; maten uit een foto van de echte stoel. y = midden van het stuur in die foto"""
    van = len(net.p); W = lambda P: globals()['W'](np.asarray(P, float) * [1, 1.06, 1.09] + [x, y, zak + 36]); f = lambda q, t: kromme_z(q, t)
    # ----- rugleuning: doorsneden per hoogte -----
    T = np.array([  # z, voorkant midden, halve breedte, wang vooruit, dikte, halve breedte van het middendeel
        (-455, -492, 196, 22, 96, 122), (-420, -505, 214, 40, 112, 122), (-357, -524, 232, 56, 122, 122), (-300, -542, 243, 64, 128, 121), (-200, -574, 251, 64, 130, 120), (-110, -603, 252, 52, 128, 118), (-36, -628, 244, 34, 124, 118),
        (20, -643, 222, 17, 118, 122), (70, -652, 190, 6, 112, 128), (120, -652, 170, 2, 108, 132), (190, -642, 160, 0, 104, 132), (250, -634, 154, 0, 98, 128), (300, -635, 142, -3, 84, 118), (330, -647, 122, -5, 62, 100), (346, -668, 92, -4, 34, 74), (351, -684, 60, -2, 10, 48)], float)
    Zs = np.concatenate([np.linspace(-455, 60, 44), np.linspace(70, 351, 34)]); q = np.column_stack([np.interp(Zs, T[:, 0], T[:, k]) for k in range(1, 6)])
    for _ in range(3): q[1:-1] = (q[:-2] + 2 * q[1:-1] + q[2:]) / 4
    rij = []
    for z, (yc, w, b, d, wi) in zip(Zs, q):
        k = np.array([0, .30, .60, .85, .97, 1.0]) * wi; v = [(a, yc + 5 * (a / wi) ** 2) for a in k]; r = min(46., w - wi - 6) if b > 8 else 26.; g = wi + 5
        v += [(g, yc + 5 + .10 * b), (g + (w - g) * .30, yc + 6 + .62 * b), (g + (w - g) * .55, yc + 6 + .95 * b)]; cx, cy = w - r, yc + 6 + b - r
        if z > 60: v = v[:6] + [(wi + (w - 26 - wi) * .4, yc + 5), (wi + (w - 26 - wi) * .8, yc + 4 + b * .5), (w - 26, yc + 3 + b)]; cx, cy = w - 26, yc + 3 + b - 26; r = 26.
        v += [(cx + r * math.sin(a), cy + r * math.cos(a)) for a in np.linspace(.35, math.pi / 2, 5)]; ya = yc - d; ra = min(44., d * .42, w * .5); v += [(w - 1, (cy + ya + ra) / 2)]
        v += [(w - 3 - ra + ra * math.cos(a), ya + ra - ra * math.sin(a)) for a in np.linspace(.1, math.pi / 2, 5)]; v += [((w - ra) * .5, ya - 3), (0, ya - 5)]; rij.append(v)
    R = np.array(rij); m = R.shape[1]; V = np.concatenate([R, (R * [-1, 1])[:, -2:0:-1]], 1); G = W(np.dstack([V, np.broadcast_to(Zs[:, None], V.shape[:2])]).reshape(-1, 3)).reshape(*V.shape[:2], 3); n = V.shape[1]; zijde = np.minimum(np.arange(n), n - 1 - np.arange(n) + 0)
    M = np.full((len(Zs), n), LEER); M[:, 9:n - 10] = LEERS; mz = (Zs[:-1] + Zs[1:]) / 2; M = M[:-1]; rib = (mz < 36) & (mz > -440); boog = lambda z: 118 * np.sqrt(np.clip(1 - ((z + 36) / 76.) ** 2, 0, 1)) if z > -36 else 999.
    for i_, z in enumerate(mz):
        if rib[i_]:
            for j_ in range(5): M[i_, j_] = M[i_, n - 1 - j_] = PERF if (.5 * (R[i_, j_, 0] + R[i_, j_ + 1, 0])) < boog(z) else LEER
    raster(net, G, M, 62, maat(np.concatenate([G, G[:, :1]], 1)), rond_j=True, flip=False)
    def yv(xx, z):                                                                   # voorkant van de rug op (x, z)
        uit = []
        for a, c in zip(np.abs(np.atleast_1d(xx)), np.atleast_1d(z)):
            k = min(max(np.searchsorted(Zs, c) - 1, 0), len(Zs) - 2); f_ = min(1., max(0., (c - Zs[k]) / (Zs[k + 1] - Zs[k]))); h_ = [np.interp(a, R[i, :12, 0], R[i, :12, 1]) for i in (k, k + 1)]; uit.append(h_[0] * (1 - f_) + h_[1] * f_)
        return np.array(uit)
    op_rug = lambda P, d=1.: W(np.column_stack([P[:, 0], yv(P[:, 0], P[:, 1]) + d, P[:, 1]]))
    def bies(P, d=1., b=9., h=2.6, stik=True):                                       # beige strook met twee stiksels, op de vorm
        P = kromme(np.array(P, float))(np.linspace(0, 1, 44)); C_ = op_rug(P, d); A = norm(np.gradient(C_, axis=0)); N_ = np.broadcast_to(norm(np.array([0, 1., .28])), A.shape); O_ = norm(np.cross(N_, A)); a = np.linspace(0, math.pi, 7); pr = np.column_stack([np.cos(a) * b / 2, np.sin(a) * h]) / 1000; veeg(net, C_, pr[::-1], BIES, fr=(A, O_, np.cross(A, O_)), hoek=70)
        if stik:
            for s in (-1, 1): veeg(net, C_ + O_ * s * (b / 2 + 4.2) / 1000 + np.cross(A, O_) * .0003, cirkel(.0006, 5), STIK, prof_dicht=True)
    for sg in (1, -1): bies([(sg * 170, 22), (sg * 181, -14), (sg * 187, -60), (sg * 189, -120), (sg * 184, -200), (sg * 172, -280), (sg * 154, -350), (sg * 134, -430)], 1.4)
    bies([(-176, -66), (-150, -52), (-124, -26), (-92, 10), (-48, 33), (0, 40), (48, 33), (92, 10), (124, -26), (150, -52), (176, -66)], 1.2)
    # kussentje van de hoofdsteun, naad ernaast en liggende naad onder de boog
    hp = po([(-101, 318), (101, 318), (96, 180), (84, 96), (-84, 96), (-96, 180)], 26); o = shapely.get_coordinates(hp.exterior)[:-1] * 1000; c = o.mean(0); o = hervat(np.concatenate([o, o[:1]]), 9.)[:-1]; K_ = [np.column_stack([c[0] + (o[:, 0] - c[0]) * s, c[1] + (o[:, 1] - c[1]) * s]) for s in (1.0, .988, .965, .93, .87, .78, .62, .42, .2, .004)]; G = np.stack([op_rug(k, d) for k, d in zip(K_, (-1.5, 3.4, 6.6, 9.2, 11.4, 12.8, 13.8, 14.4, 14.6, 14.6))], 1); raster(net, G, LEER, 60, maat(G), rond_i=True, flip=not shapely.is_ccw(shapely.linearrings(o)))
    for sg in (1, -1): veeg(net, op_rug(kromme(np.array([(sg * 118, 330), (sg * 131, 270), (sg * 134, 180), (sg * 131, 90), (sg * 134, 30)], float))(np.linspace(0, 1, 30)), .2), cirkel(.0016, 6), DONKER, prof_dicht=True)
    veeg(net, op_rug(np.column_stack([np.linspace(-116, 116, 20), np.full(20, -44.)]), .3), cirkel(.0013, 6), DONKER, prof_dicht=True)
    # ----- zitting: hoogteveld -----
    Y = np.concatenate([np.linspace(-560, -130, 30), np.linspace(-118, -66, 10)]); X = np.concatenate([np.linspace(-252, -170, 10), np.linspace(-158, 158, 21), np.linspace(170, 252, 10)]); XX, YY = np.meshgrid(X, Y, indexing='ij')
    mid = np.interp(YY, [-560, -480, -400, -330, -240, -170, -130, -104, -86, -74, -66], [-398, -380, -364, -352, -336, -334, -341, -353, -367, -381, -397]); wang = 32 * glad((np.abs(XX) - 128) / 60) * np.interp(YY, [-560, -430, -300, -160, -90, -66], [.1, .5, 1, .9, .3, 0]); ze = np.interp(YY, [-590, -480, -380, -285, -215, -100, -62], [-405, -400, -394, -409, -416, -408, -400]) + 8; rnd = (mid + wang - ze) * np.clip((np.abs(XX) - 190) / 62, 0, 1) ** 2.2; G = W(np.dstack([XX * np.interp(YY, [-560, -120, -80, -66], [1, 1, .985, .95]), YY, mid + wang - rnd]).reshape(-1, 3)).reshape(*XX.shape, 3)
    M = np.full((len(X) - 1, len(Y) - 1), LEER); xm, ym = (X[:-1] + X[1:]) / 2, (Y[:-1] + Y[1:]) / 2; M[(np.abs(xm)[:, None] < 150) & ((ym < -348) | ((ym > -340) & (ym < -108)))[None]] = PERF; raster(net, G, M, 60, maat(G), flip=False)
    H = lambda P, d=1.: W(np.column_stack([P[:, 0], P[:, 1], [np.interp(b, Y, np.array([np.interp(a, X, (mid + wang - rnd)[:, k]) for k in range(len(Y))])) + d for a, b in P[:, :2]]]))
    for P in ([(-150, -108), (-151, -344), (151, -344), (150, -108)], [(-152, -540), (-152, -352)], [(152, -540), (152, -352)]): veeg(net, H(hervat(np.array(P, float), 12), .4), cirkel(.0017, 6), DONKER, prof_dicht=True)
    # zijkant, bies rondom en onderrand
    om = np.array([(-196, -590), (-240, -560), (-252, -470), (-252, -300), (-249, -150), (-238, -92), (-200, -68), (-110, -62), (110, -62), (200, -68), (238, -92), (249, -150), (252, -300), (252, -470), (240, -560), (196, -590)], float); om = kromme(om)(np.linspace(0, 1, 90)); zr = np.interp(om[:, 1], [-590, -480, -380, -285, -215, -100, -62], [-405, -400, -394, -409, -416, -408, -400]); c = np.array([0, -320.]); uit_ = lambda s, z: W(np.column_stack([c + (om - c) * s, z])); G = np.array([uit_(.965, zr + 14), uit_(.992, zr + 6), uit_(1.003, zr - 6), uit_(1.012, zr - 30), uit_(1.010, np.full(90, -462.)), uit_(1.0, np.full(90, -476.)), uit_(.97, np.full(90, -484.))]); raster(net, G, LEERS, 60, maat(G), flip=False)
    veeg(net, uit_(1.006, zr - 2), np.column_stack([np.cos(np.linspace(0, 2 * math.pi, 9)[:-1]) * .0024, np.sin(np.linspace(0, 2 * math.pi, 9)[:-1]) * .0062]), BIES, prof_dicht=True, op=(0, 0, 1)); [veeg(net, uit_(1.009, zr + d), cirkel(.0006, 5), STIK, prof_dicht=True) for d in (-13, 9)]
    # ----- voet, bedieningspaneel, gordel -----
    kubus(net, Plat(W((0, -330, -530)), (1, 0, 0), (0, 1, 0)), .500, .500, .052, .016, INZET, rc=.05, col=(.55, .55, .56)); kubus(net, Plat(W((0, -330, -590)), (1, 0, 0), (0, 1, 0)), .440, .470, .070, .014, KNOP, rc=.05)
    for zz, b, l, d in ((-600, 200, 220, 90), (-780, 230, 270, 26)): kubus(net, Plat(W((0, -330, zz - d)), (1, 0, 0), (0, 1, 0)), 2 * b / 1000, 2 * l / 1000, 2 * d / 1000, .012, DONKER, rc=.03)
    for sg in (1, -1): kubus(net, Plat(W((sg * 262, -330, -500)), (0, 1, 0), (0, 0, 1)) if sg > 0 else Plat(W((sg * 262, -330, -500)), (0, -1, 0), (0, 0, 1)), .43, .075, .030, .010, KNOP, rc=.03)
    s_ = 1 if x < MX else -1; kubus(net, Plat(W((s_ * 277, -418, -432)), (0, 1, .32), (0, -.32, 1)), .044, .112, .026, .007, KNOP, 0, 0, -.004); kubus(net, Plat(W((s_ * 279, -402, -384)), (0, 1, .32), (0, -.32, 1)), .034, .018, .026, .004, ROOD)
    P = W(kromme([(-s_ * 176, -716, 205), (-s_ * 196, -688, 214), (-s_ * 226, -664, 160), (-s_ * 258, -640, 0), (-s_ * 276, -600, -180), (-s_ * 280, -540, -400), (-s_ * 276, -500, -500)])(np.linspace(0, 1, 34))); veeg(net, P, np.array([(-.0008, -.023), (.0008, -.023), (.0008, .023), (-.0008, .023)]), GORDEL, op=(-s_, 0, 0), prof_dicht=True); kubus(net, Plat(W((-s_ * 178, -700, 212)), (0, 1, .1), (0, -.1, 1)), .070, .052, .040, .010, KNOP, rc=.012)
    # ----- armleuningen, opgeklapt langs de rug -----
    if armen:
        for sg in (1, -1):
            as_ = kromme(np.array([(-606, -34), (-600, -64), (-574, -150), (-538, -252), (-520, -322), (-520, -362)], float))(np.linspace(0, 1, 26)); br = np.interp(np.linspace(0, 1, 26), [0, .05, .16, .5, .8, .93, 1], [16, 34, 45, 54, 55, 42, 14]); T_ = norm(np.gradient(np.column_stack([0 * as_[:, 0], as_]), axis=0)); O_ = np.cross(T_, [sg, 0, 0]); G = []
            for (a, b_), bb, o_ in zip(as_, br, O_): e = ovaal(bb, min(27., bb * .9), 3.4, 26); G.append(np.array([sg * 283, a, b_]) + o_ * e[:, :1] + np.array([sg, 0, 0]) * e[:, 1:2])
            G = W(np.array(G).reshape(-1, 3)).reshape(26, 26, 3); raster(net, G, LEER, 60, maat(np.concatenate([G, G[:, :1]], 1)), rond_j=True, flip=sg < 0)
            for g, fl in ((G[0], sg > 0), (G[-1], sg < 0)): c_ = g.mean(0); t_ = np.stack([np.broadcast_to(c_, g.shape), g, np.roll(g, -1, 0)], 1); t_ = t_[:, ::-1] if fl else t_; net.bij(t_, np.repeat(norm(np.cross(t_[:, 1] - t_[:, 0], t_[:, 2] - t_[:, 0]))[:, None], 3, 1), LEER)
            vh_ = Plat(W((sg * 283, -531, -136)), (-1, 0, 0), norm(np.array([0, -.42, 1.]))); kubus(net, vh_, .034, .118, .020, .008, KNOP, rc=.014); kubus(net, vh_, .017, .080, .0006, .0002, DONKER, 0, -.006, .010, rc=.008)
            kubus(net, Plat(W((sg * 256, -530, -368)), (0, 1, 0), (0, 0, 1)) if sg > 0 else Plat(W((sg * 256, -530, -368)), (0, -1, 0), (0, 0, 1)), .11, .13, .034, .012, KNOP, rc=.045)
def kromme_z(q, t): return np.interp(q, *zip(*t))
def stoel_l(net): stoel(net, 0, float(os.environ.get('STOELY', -110)))
def stoel_r(net): stoel(net, 1550, -50)
def stoelen(net): stoel_l(net); stoel_r(net)
def zijkanten(net):
    """portieren, stijlen, schermen en randen, links en gespiegeld rechts"""
    van = len(net.p); deur(net); stijl(net); raamlijst(net); randen(net); spiegelen(net, van); greep(net); van = len(net.p); greep(net, True); n_ = len(net.p); spiegelen(net, van); [q.__delitem__(slice(van, n_)) for q in (net.p, net.n, net.m, net.c, net.t)]; deurtoetsen(net)
def breedte(z):
    """halve breedte van de carrosserie aan de binnenkant, z in meters vanaf de grond"""
    return np.interp(z, [1.4, 1.8, 2.2, 2.6, 2.9, 3.1, 3.5, 3.7], [1.25, 1.25, 1.24, 1.226, 1.219, 1.239, 1.177, 1.10])
def romp(net):
    """gesloten donkere huid vlak binnen de carrosserie, achter alle panelen: zo kijk je nergens door een kier naar buiten"""
    wz = lambda z: breedte(z) - .012; vz = lambda z: np.interp(z, [1.4, 1.6, 2.0, 2.5, 2.9, 3.1, 3.4], [5.30, 5.28, 5.18, 5.06, 4.99, 4.98, 4.93]) - .015; dk = lambda y: np.interp(y, [2.8, 3.2, 3.6, 4.0, 4.4, 4.8, 5.0], [3.655, 3.655, 3.685, 3.658, 3.57, 3.46, 3.39]) + .012
    raam = vh([(4.690, 2.845), (3.848, 2.890), (3.861, 2.250), (4.010, 2.185), (4.640, 2.045), (4.735, 2.060)]).buffer(.004); zl = np.linspace(1.44, 3.36, 40); zij = vh(np.concatenate([np.column_stack([vz(zl) - .149, zl]), [(y, dk(y) - .05) for y in np.linspace(4.76, 2.945, 24)], [(2.945, 1.44)]])).buffer(0).difference(raam)
    for sg in (-1, 1):
        van = len(net.p); plaat(net, Plat((0, 0, 0), (0, 1, 0), (0, 0, 1)), zij, DONKER, 0., 0, 0, (.12, .12))
        for i in range(van, len(net.p)): net.p[i] = np.array(net.p[i], float); net.p[i][..., 0] = sg * wz(net.p[i][..., 2])
    x = np.linspace(-1, 1, 25)
    for zz in (np.linspace(1.44, 2.022, 8), np.linspace(2.945, 3.40, 8)): raster(net, np.array([[(a * wz(z), vz(z) - .0969 * (a * wz(z)) ** 2, z) for a in x] for z in zz]), DONKER, 40)
    ya = lambda q, a: 2.945 + q * (1.985 - .149 * a * a); raster(net, np.array([[(np.sign(a) * min(abs(a) / .9, 1) * (1. + max(0, abs(a) - .9) * 10 * (wz(dk(ya(q, a)) - .05) - 1.)), ya(q, a), dk(ya(q, a)) - max(0, abs(a) - .9) * .5) for a in x] for q in np.linspace(0, 1, 24)]), DONKER, 40)
    raster(net, np.array([[(a * 1.238, 2.945 + q * (2.35 - .149 * a * a), 1.445) for a in x] for q in np.linspace(0, 1, 12)]), DONKER, 40); raster(net, np.array([[(a * wz(z), 2.945, z) for a in x] for z in np.linspace(1.44, 3.66, 12)]), DONKER, 40)
def alles(net):
    """hele interieur behalve het stuur"""
    for f in (kap, paneel_rechts, paneel_links, klokken, band, rij, klimaat, handrem, roosters, onderdash, kolom, console, pedalen, vloer, tafel, dak, bekleding, bed, gordijn, stoelen, zijkanten, romp): f(net)

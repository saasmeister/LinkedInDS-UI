"""Interieur van de nieuwe DAF XF (vanaf 2021). Alle maten zijn afgeleid uit foto's van DAF: twee foto's samen geven de plek van elk punt in 3D.
Maten in mm vanaf het midden van het stuur: x rechts, y vooruit, z omhoog. De uitvoer is in meters, in de assen van de cabine."""
import numpy as np, math
from huid import *
from vorm import *
WC = np.array([-.775, 4.39, 2.285])                                      # midden van het stuur in de cabine
NAMEN = 'KAP ZWART GLANS CHROOM SATIJN BEIGE HEMEL LEER PERF LEERS STOF GORDIJN RUBBER MAT INZET KNOP ICOON KLOK SCHERM SPIEGEL BEELD ROOD STAAL STIK BIES GORDEL LAMP DONKER MATRAS TAFEL LAK RIBBEL'.split()
for i, n in enumerate(NAMEN): globals()[n] = i
def W(P): return WC + np.asarray(P, float) / 1000
def mm(P): return np.asarray(P, float) / 1000
def vlak(O, U, V): return Plat(W(O), U, V)
S = vlak((459.6, 122.9, -42.1), (.9478, -.3121, -.0649), (.1648, .3054, .9379))      # rechterpaneel met het aanraakscherm
L = vlak((-262.3, 178.7, -31.5), (.9204, .3909, 0), (-.1527, .3594, .9206))          # linkerpaneel met de lichtknop
C = vlak((0, 330, -50), (1, 0, 0), (0, .425, .905))                                  # klokken
def pts(vl, P, d=0.):
    P = mm(P); d = np.broadcast_to(np.asarray(d, float) / 1000, (len(P),)); return vl.O + P[:, :1] * vl.U + P[:, 1:2] * vl.V + d[:, None] * vl.n
def po(P, r=0., n=6): return rond(vh(mm(P)), r / 1000, n) if r else vh(mm(P))
def lijn(P, n, r=None): return kromme(P)(np.linspace(0, 1, n)) if r is None else afgerond(P, r)
def hervat(P, stap):
    """lijn met gelijke stappen"""
    P = np.asarray(P, float); l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; s = np.linspace(0, l[-1], max(2, int(round(l[-1] / stap)) + 1)); return np.column_stack([np.interp(s, l, P[:, k]) for k in range(P.shape[1])])
from iconen import ICO                                                    # namen van pictogrammen, in volgorde van de kaart (iconen.png)
def icoon(net, vl, naam, u, v, h, d, b=None, kleur=(1, 1, 1)):
    """wit pictogram: plaatje op vlak vl; de tekening staat op de pictogrammenkaart (16 x 8 vakken)"""
    k = ICO.index(naam); b = b or h; x, y = (k % 16) / 16, (k // 16) / 8; e = .0008; p = pts(vl, [(u - b / 2, v - h / 2), (u + b / 2, v - h / 2), (u + b / 2, v + h / 2), (u - b / 2, v + h / 2)], d); q = np.array([(x + e, y + 1 / 8 - e), (x + 1 / 16 - e, y + 1 / 8 - e), (x + 1 / 16 - e, y + e), (x + e, y + e)]); T = [[0, 1, 2], [0, 2, 3]]; net.bij(p[T], np.broadcast_to(vl.n, (2, 3, 3)), ICOON, kleur, q[T])
def toets(net, vl, u, v, b, h, d=3., r=.9, mat=KNOP, o=0., bol=.25, rc=None): kubus(net, vl, b / 1000, h / 1000, d / 1000, r / 1000, mat, u / 1000, v / 1000, o / 1000, bol=bol / 1000, rc=None if rc is None else rc / 1000)
def lat(net, vl, P, b, h, mat, d=0., dicht=False, stap=6., r=None):
    """smalle bolle sierlijst langs lijn P op vlak vl: b breed, h hoog"""
    Q3 = pts(vl, P, d); a = np.linspace(0, math.pi, 9); pr = np.column_stack([np.cos(a) * b / 2, np.sin(a) ** .7 * h]) / 1000; pr = np.concatenate([[[b / 2000, -.001]], pr, [[-b / 2000, -.001]]]); T = norm(np.gradient(Q3, axis=0)); O = np.cross(np.broadcast_to(vl.n, T.shape), T); veeg(net, Q3, pr[::-1], mat, fr=(T, O, np.broadcast_to(vl.n, T.shape)), hoek=60)

# ---------- omtrekken van de panelen ----------
Sb = afgerond([(-259, 80), (169, 80), (201, -34.5), (144, -102.5), (-199, -102.5)], [0, 47, 10, 47, 0], 9)      # zilveren lijn, buitenkant
Lb = kromme([(49, 88), (19, 87), (-4, 85), (-20, 81), (-35, 73), (-47, 61), (-56, 45), (-61, 28), (-64, 4), (-66, -28), (-66, -64), (-66, -99)])(np.linspace(0, 1, 40))
def binnen(P, d): g = shapely.get_coordinates(shapely.offset_curve(LineString(P), d, join_style=1)); return g if np.linalg.norm(g[0] - P[0]) < np.linalg.norm(g[-1] - P[0]) else g[::-1]
LIP = np.array([(-200, 240, 55), (-160, 246, 60), (-115, 249, 63.5), (-70, 250.5, 65), (-20, 251, 65.5), (30, 250.5, 62.5), (75, 249, 58.5), (120, 246, 54), (165, 240.5, 50.5), (200, 234, 49.5)], float)

def kap(net):
    """leren kap over de klokken en het rechterpaneel, tot op het blad"""
    n_l, n_s = pts(L, Lb[::-1]), pts(S, Sb[:-1]); P = np.concatenate([n_l, W(LIP), n_s]); P = np.concatenate([hervat(P[:len(n_l)], .012), hervat(P[len(n_l) - 1:len(n_l) + len(LIP) + 1], .02)[1:-1], hervat(P[len(n_l) + len(LIP):], .012)]); nl, ns = len(hervat(n_l, .012)), len(hervat(n_s, .012)); N = len(P)
    # langs het pad: normaal van het paneel, naar voren gerichte as
    nn = np.array([L.n] * nl + [np.nan * L.n] * (N - nl - ns) + [S.n] * ns); k = np.arange(N); ok = ~np.isnan(nn[:, 0]); nn = norm(np.column_stack([np.interp(k, k[ok], nn[ok, j]) for j in range(3)])); 
    for _ in range(6): nn[1:-1] = norm(nn[:-2] + 2 * nn[1:-1] + nn[2:])
    F = -nn.copy(); F[:, 2] = 0; F = norm(F); T = norm(np.gradient(P, axis=0)); O = norm(np.cross(nn, T)) ; O *= np.sign((O * (P - np.array([WC[0] + .08, P[:, 1].mean(), WC[2] - .02]))).sum(1, keepdims=True))
    for _ in range(3): O[1:-1] = norm(O[:-2] + 2 * O[1:-1] + O[2:])
    f = np.array([1, -1.2, -1.6, 0, 4, 10, 19, 32, 50, 75, 105, 145, 190, 240, 300]) / 1000; o = np.array([-1.5, .4, 3.5, 7.6, 10.6, 12, 12.6, 12.4, 12, 11, 10, 8, 6, 3, 0]) / 1000; zt = np.array([0, 0, 0, 0, 0, 0, 0, 0, 1, 2, -1, -19, -49, -98, -168]) / 1000; zb = W((0, 0, -135))[2]; h0 = P[:, 2].max() - zb; s = 1 + zt / h0
    G = P[:, None] + F[:, None] * f[None, :, None] + O[:, None] * o[None, :, None]; G[..., 2] = zb + (G[..., 2] - zb) * s[None]; G[..., 2] = np.maximum(G[..., 2], zb - .03); G[..., 0] = np.maximum(G[..., 0], W((-416, 0, 0))[0])
    # de rechterkant loopt recht naar achteren en buigt daarna langs de voorruit naar links; niets steekt daar buiten uit
    q = (G - WC) * 1000; xm = np.interp(q[..., 1], [40, 100, 310, 330, 382, 414, 460, 520, 570], [652, 634, 610, 592, 520, 452, 330, 170, 20]) - .13 * np.clip(q[..., 2] + 118, 0, 90); G[..., 0] = np.where(q[..., 1] > 58, np.minimum(G[..., 0], WC[0] + xm / 1000), G[..., 0])
    raster(net, G, KAP, 50, maat(G), flip=True)
    return P
def paneel_rechts(net):
    bi = binnen(Sb, 8.6); bi = bi if abs(bi[:, 1]).max() < 101 else binnen(Sb, -8.6); lat(net, S, hervat((Sb + 0)[:], 5) * [1, 1] + 0, .1, .1, DONKER) if False else None
    m = binnen(Sb, 4.3); m = m if m[:, 1].max() < 80 else binnen(Sb, -4.3); lat(net, S, hervat(m, 5), 8.6, 2.6, SATIJN, .4)
    g = po(np.concatenate([bi, [(-199, -96), (-330, -96), (-330, -52), (-317, -41), (-300, -27), (-288, -10), (-282, 5), (-277, 30), (-268, 60), (-262, 73)]])); sch = po([(-107.8, -61.2), (107.8, -61.2), (107.8, 61.2), (-107.8, 61.2)], 1.5)
    gr = LineString(mm([(131, 75), (129, -100)])).buffer(.0006); plaat(net, S, g.difference(gr), GLANS, 0., .012, .0012, (.04, .04)); plaat(net, S, gr, DONKER, -.001, 0, 0)
    uv = lambda q: np.column_stack([(q[:, 0] * 1000 + 107.8) / 215.6, (q[:, 1] * 1000 + 61.2) / 122.4]); plaat(net, S, sch, SCHERM, .0004, 0, 0, uv=uv)
    # draaiknop met de vier tekens
    O_ = S.p(0, -.083); draai(net, [(.0122, 0), (.0122, .0015), (.0112, .0022), (.0100, .0022)], O_, S.n, CHROOM, 48); draai(net, [(.0100, .0010), (.0098, .0100), (.0092, .0112), (.0080, .0116), (.0062, .0110), (0, .0108)], O_, S.n, [SATIJN, SATIJN, CHROOM, GLANS, GLANS], 40)
    for nm, u in (('vorige', -30), ('aanuit', -17), ('streep', 17), ('volgende', 30)): icoon(net, S, nm, u, -83, 8, .3)
def paneel_links(net):
    q = binnen(Lb, 4.3); q = q if q[len(q) // 2, 0] > Lb[len(Lb) // 2, 0] else binnen(Lb, -4.3); lat(net, L, hervat(q, 5), 8.6, 2.6, SATIJN, .4); b = binnen(Lb, 8.6); b = b if b[len(b) // 2, 0] > Lb[len(Lb) // 2, 0] else binnen(Lb, -8.6)
    plaat(net, L, po(np.concatenate([b, [(-57, -94), (40, -94), (66, -52), (66, 0), (52, 40), (37, 80)]])), GLANS, 0., .012, .0012, (.04, .04))
    # lichtschakelaar: plaat met ronde draaiknop
    plaat(net, L, po([(-36, -19), (36, -19), (31, 18), (26, 20), (-30, 20)], 3), KNOP, .0035, .006, .0012); O_ = L.p(0, 0, .0035); draai(net, [(.0172, 0), (.0172, .0020), (.0164, .0030), (.0152, .0030)], O_, L.n, CHROOM, 56); draai(net, [(.0152, .0022), (.0150, .0085), (.0142, .0098), (.0128, .0102), (0, .0104)], O_, L.n, [KNOP, KNOP, KNOP, KNOP], 48)
    for nm, u, v, h in (('auto', -25, 11, 6), ('mistvoor', 25, 11, 6.5), ('dimlicht', 0, 6, 6.5), ('stadslicht', 0, -6, 6.5)): icoon(net, L, nm, u, v, h, 14.3 if u == 0 else 5)
    for r, (v, ic) in enumerate(((-37, ('mistachter', 'dimmer', 'koplamphoogte')), (-61, (None, None, None)))):
        for k in range(3):
            u = -42 + 11 + k * 25.5; toets(net, L, u, v, 24.4, 20.5, 5.5, 1.1)
            if ic[k]: icoon(net, L, ic[k], u, v + 1, 9, 5.9)
def klokken(net):
    """uitsparing met het klokkenscherm en de zilveren boog eronder"""
    sch = po([(-163, 44), (-146, 60), (146, 60), (163, 44), (163, -34), (142, -58), (-142, -58), (-163, -34)], 9); uv = lambda q: np.column_stack([(q[:, 0] * 1000 + 170) / 340, (q[:, 1] * 1000 + 64) / 128]); plaat(net, C, sch, KLOK, 0., .02, .0015, (.04, .04), wand=DONKER, uv=uv)
    plaat(net, C, po([(-186, 72), (186, 72), (186, -40), (156, -76), (-156, -76), (-186, -40)], 6), GLANS, -.0035, 0, 0)   # zwart glas rondom het beeld
    # wanden: van de lip van de kap en de panelen naar het scherm
    rand_ = lambda P, d=0.: pts(C, P, d); boven = kromme(W(np.concatenate([[(-226, 232, 48)], LIP, [(224, 230, 48)]])))(np.linspace(0, 1, 33)); bs = rand_(np.column_stack([np.linspace(-176, 176, 33), 66 + 0 * np.linspace(0, 1, 33)]), -2); t = np.array([0, .12, .5, 1])[:, None, None]; zak = np.array([0, -.004, -.004, 0])[:, None]; G = boven[None] * (1 - t) + bs[None] * t; G[..., 2] += zak; raster(net, G, ZWART, 40, flip=True)
    for sg in (-1, 1):
        a = lijn([(212, 246, 46), (208, 252, 20), (203, 250, -8), (199, 246, -26), (190, 245, -40), (178, 245, -52), (160, 240, -62), (137, 237, -68), (104, 233, -70), (0, 231, -70)], 40); a = W(a * [sg, 1, 1]); e = rand_(kromme([(176, 66), (174, 40), (172, 0), (170, -36), (150, -66), (100, -68), (0, -68)])(np.linspace(0, 1, 40)) * [sg, 1], -2); G = np.stack([a, a * .97 + e * .03 - [0, 0, .001], a * .5 + e * .5 - [0, 0, .006], e]); raster(net, G, ZWART, 40, flip=sg < 0)
        # zilveren boog
        i = lijn([(188, 266, 24), (196, 254, 6), (199, 246, -12), (198, 243, -22), (195, 243.5, -28), (188, 242, -38), (180, 242, -48), (171, 241, -56), (160, 238, -61.5), (149, 236, -65.5), (137, 235, -68), (106, 231, -69.5), (60, 229.5, -70), (0, 229, -70)], 60); u = lijn([(193, 262, 21), (201, 250, 3), (204, 242, -15), (201.5, 239, -30), (198.5, 237, -36), (192.5, 234, -46), (184, 234, -55), (175, 234.5, -62), (164, 234, -68), (153, 233.5, -73), (141, 232, -75.5), (106, 229, -77.5), (60, 227.5, -78), (0, 227, -78)], 60)
        i, u = W(i * [sg, 1, 1]), W(u * [sg, 1, 1]); T = norm(np.gradient(i, axis=0)); w = u - i; h = norm(np.cross(w, T)) * -sg; h *= np.sign((h * np.array([0, -.8, .6])).sum(1, keepdims=True)); c = np.linspace(0, 1, 7)[:, None, None]; bol = np.array([-.002, .0008, .0018, .0022, .0018, .0008, -.002])[:, None, None]; raster(net, i[None] * (1 - c) + u[None] * c + h[None] * bol, CHROOM, 60, flip=sg > 0)
def rooster(net, vl, P, d, links):
    """luchtrooster: satijnen lijst, donkere bak, lamellen en verchroomde bol. P: opening (mm)"""
    g = po(P, 5); buiten = g.buffer(.0065, join_style=1); plaat(net, vl, buiten.difference(g), SATIJN, d / 1000, .03, .0018, (.03, .03)); a, b, c, e = g.bounds
    plaat(net, vl, g.buffer(.002), DONKER, d / 1000 - .032, 0, 0)
    for k in range(5):
        v = b + (e - b) * (k + .55) / 5.1; s = g.intersection(LineString([(a - 1, v), (c + 1, v)])); 
        if s.is_empty: continue
        x0, _, x1, _ = s.bounds; Q3 = np.array([vl.p(x, v, d / 1000 - .008) for x in np.linspace(x0, x1, 6)]); pr = np.array([(-.0042, -.006), (-.0046, .004), (-.0036, .0062), (-.0026, .0062), (-.0014, .004), (.0004, -.006)]); T = np.broadcast_to(vl.U, Q3.shape); veeg(net, Q3, pr, ZWART, fr=(T, np.broadcast_to(vl.V, T.shape), np.broadcast_to(vl.n, T.shape)), hoek=50)
    o = vl.p((a + c) / 2, (b + e) / 2 + .001, d / 1000 - .010); draai(net, [(.0045, 0), (.0040, .008), (.0070, .010), (.0078, .0135), (.0070, .017), (.0040, .0190), (0, .0195)], o, vl.n, CHROOM, 28, hoek=60)
def band(net):
    """onderband: schuine inzet met dubbele verchroomde lijn en de satijnen band die naar de bestuurder uitstulpt"""
    lip = afgerond([(-136, -97), (-105, -126), (150, -126), (193, -84)], [0, 26, 40, 0], 9); lip = hervat(lip, 6); n = len(lip); s = np.linspace(0, 1, n); d = 45 * np.clip(np.minimum(s * n * 6 / 26, (1 - s) * n * 6 / 30), 0, 1) ** .6; d = np.maximum(d, 3); Li = pts(S, lip, d)
    bi = afgerond([(-136, -97), (-130, -103.5), (144, -103.5), (201, -36)], [0, 4, 47, 0], 9); bi = hervat(bi, 2); bs = np.interp(s, np.linspace(0, 1, len(bi)), bi[:, 0]), np.interp(s, np.linspace(0, 1, len(bi)), bi[:, 1]); Bi = pts(S, np.column_stack(bs), 1.)
    t = np.linspace(0, 1, 8)[:, None, None]; G = Bi[None] * (1 - t) + Li[None] * t + S.n * (np.sin(t * math.pi) * -.0035); raster(net, G, INZET, 50, maat(G), flip=False)
    for k, (o, b) in enumerate(((0., 2.6), (4.2, 1.5))):   # twee lijnen
        T = norm(np.gradient(Li, axis=0)); w = norm(Li - Bi); hh = norm(np.cross(T, w)); hh *= np.sign((hh * (S.n * .5 + np.array([0, 0, .8]))).sum(1, keepdims=True)); c = Li - w * (o + 1.) / 1000; a = np.linspace(0, math.pi, 7); pr = np.column_stack([np.cos(a) * b / 2, np.sin(a) * 1.1 - .2]) / 1000; veeg(net, c, pr[::-1], CHROOM, fr=(T, np.cross(hh, T), hh), hoek=70)
    # satijnen band onder de lijn, met ronde neus, tot onder de schakelaars; rechts tot de naad
    onder = np.column_stack([np.linspace(-150, 214, n), np.full(n, -151.)]); m = np.linspace(0, 1, n); U = lip[:, 0]; pr = [(0, 0, 1.), (0, -2.2, 1.02), (-.0, -5, 1.03), (0, -10, 1.02), (0, -16, .98), (0, -21, .90), (0, -24.5, .78), (0, -25.5, .60), (0, -25, .42)]
    G = []
    for (_, dv, k) in pr: f = -dv / 25.5; q = np.column_stack([U + (onder[:, 0] - U) * np.clip(f, 0, 1) * .9, np.minimum(lip[:, 1], -97) + (-151.5 - np.minimum(lip[:, 1], -97)) * np.clip(f, 0, 1)]); G.append(pts(S, q, d * k + (0 if dv == 0 else 0)))
    G = np.array(G); raster(net, G, SATIJN, 60, maat(G), flip=False)
def rij(net):
    """rij van twaalf schakelaars en de zilveren eindjes"""
    vl = Plat(S.p(0, 0, .017), S.U, S.V); plaat(net, vl, po([(-92, -177), (198, -178), (200, -150), (-92, -150)], 2), ZWART, 0., .03, .001)
    ic = {0: 'roetfilter', 1: 'lift', 2: None}
    for g in range(3):
        for k in range(4):
            u = -74.6 + g * 91.6 + k * 20.7; toets(net, vl, u, -164, 20.0, 19.6, 4.2, .8); nm = {(0, 0): 'roetfilter', (0, 1): 'luchtvering'}.get((g, k))
            if nm: icoon(net, vl, nm, u, -163, 11, 4.55)
    for u in (12.3 - 10, 95.6 - 1.6, 187.5): toets(net, vl, u if u > 90 else 1.6, -164, 7.4 if u > 100 else 6.6, 19.6, 4.0, .8, SATIJN if u > 100 else ZWART)
def klimaat(net):
    """behuizing met alarmlicht, klimaatpaneel en blinde schakelaar"""
    h = po([(-104, -150), (-101, -190), (-88, -250), (-70, -273), (-24, -281), (48, -284), (118, -284), (156, -281), (178, -271), (192, -248), (206, -200), (210, -150)], 14); plaat(net, S, h, ZWART, 0., .06, .006, (.03, .03))
    plaat(net, S, po([(-68, -205), (-38, -207), (-39, -257), (-65, -255)], 5), DONKER, .0004, 0, 0); q = po([(-66, -207), (-40, -209), (-41, -255), (-63, -253)], 4); plaat(net, S, q, ROOD, .0065, .007, .0014); icoon(net, S, 'alarm', -52, -222, 12, 6.8)
    plaat(net, S, po([(141, -212), (171, -211), (166, -262), (138, -264)], 5), DONKER, .0004, 0, 0); plaat(net, S, po([(144, -214), (168.5, -213), (163.5, -260), (140.5, -262)], 4), KNOP, .0062, .007, .0014)
    # klimaatpaneel: glanzende bovenrand met cijfers, toetsen eromheen, ronde ventilatorknop
    K = po([(-23, -196), (-14, -189), (110, -190), (118, -197), (124, -205), (117, -262), (110, -268), (-6, -267), (-16, -262)], 4); plaat(net, S, K.buffer(.0016), DONKER, .0006, 0, 0); gl = po([(-14, -189.5), (110, -190.5), (118, -198), (112, -208), (74, -213), (18, -212), (-10, -205), (-22, -197)], 2.5); plaat(net, S, gl, GLANS, .0060, .006, .0008)
    u0, u1, v0, v1 = 22, 78, -200.5, -191.5; plaat(net, S, po([(u0, v0), (u1, v0), (u1, v1), (u0, v1)]), BEELD, .0064, 0, 0, uv=lambda q: np.column_stack([(q[:, 0] * 1000 - u0) / (u1 - u0) * .5, .5 + (q[:, 1] * 1000 - v0) / (v1 - v0) * .125]))
    for c in (8, 90): lat(net, S, afgerond([(c - 15, -207), (c - 12, -198.5), (c + 12, -199), (c + 15, -207.5)], 2.5), .9, .25, CHROOM, 6.2)
    O_ = (47.5, -241); kn = Point(mm(O_)).buffer(.0268, 24); cel = [('kl1', [(-22, -199), (-1, -207), (-2.5, -224.5), (-20, -223)], KNOP, 'spiegelwarm'), ('kl2', [(-19.8, -224.5), (-2.6, -226), (-3.6, -244), (-17.6, -243)], KNOP, 'voorruit'), ('kl3', [(-17.4, -244.5), (-3.7, -245.5), (-3.2, -266), (-6, -266), (-15, -261.5)], KNOP, 'standkachel'), ('min1', [(.6, -207.6), (17, -213.2), (28, -213.6), (27, -224), (-1, -224.5)], KNOP, 'min'), ('ac', [(-1.2, -226), (27, -225.5), (22, -235), (20.5, -245), (-2, -245)], SATIJN, 'sneeuw'), ('on1', [(-2.2, -246.5), (20.7, -246.5), (24, -258), (30, -266.2), (-1.8, -266)], KNOP, None),
        ('min2', [(66, -213.6), (74, -214.4), (95, -209.5), (96.5, -226), (68.5, -224.5)], KNOP, 'min'), ('auto', [(68.5, -226), (96.8, -227.5), (99, -246.5), (74.8, -245), (73.5, -235)], SATIJN, 'autotekst'), ('on2', [(74.6, -246.5), (99.1, -248), (99, -267), (65, -266.6), (71, -258)], KNOP, None), ('op', [(96.6, -209), (111.5, -209), (118, -213), (119.6, -225.5), (98.2, -226.5)], KNOP, 'opruit'), ('lijf', [(98.4, -228), (119.8, -227), (118.6, -245), (100.4, -246)], KNOP, 'oplijf'), ('neer', [(100.5, -247.5), (118.4, -246.5), (117, -261.5), (109.5, -267), (100.4, -267)], KNOP, 'opvoeten')]
    for nm, P, m, ic in cel:
        g = po(P, 1.6).difference(kn.buffer(.0016)); plaat(net, S, g, m, .0068, .006, .0013, (.012, .012)); c = np.array(g.centroid.coords[0]) * 1000
        if ic: icoon(net, S, ic, c[0], c[1], 9.5 if ic != 'min' else 8, 7.1, 16 if ic == 'autotekst' else None, (.10, .30, .14) if m == SATIJN else (1, 1, 1))
    Ok = S.p(*mm(O_), .0066); draai(net, [(.0262, 0), (.0262, .0052), (.0250, .0068), (.0236, .0070)], Ok, S.n, KNOP, 64); draai(net, [(.0236, .0070), (.0230, .0078), (.0216, .0078), (.0210, .0068)], Ok, S.n, CHROOM, 64, hoek=60); draai(net, [(.0209, .0064), (.0204, .0078), (.0190, .0086), (0, .0090)], Ok, S.n, KNOP, 56, hoek=60); lat(net, S, [(27.5, -241.5), (67.5, -241.5)], .9, .1, DONKER, 15.5); icoon(net, S, 'ventgroot', 47.5, -232.5, 11, 15.7); icoon(net, S, 'ventklein', 47.5, -249.5, 9, 15.7)
def handrem(net):
    """parkeerrem: bol in een ring met een hendel naar de bestuurder"""
    O_ = S.p(-.194, .020); draai(net, [(.0425, 0), (.0425, .002), (.0410, .0036), (.0392, .0036), (.0385, .001)], O_, S.n, [CHROOM, CHROOM, CHROOM, DONKER], 64); draai(net, [(.0385, .001), (.0385, -.004), (.0352, -.004)], O_, S.n, DONKER, 48); a = np.linspace(0, math.pi / 2, 12); draai(net, np.column_stack([np.cos(a) * .0355, np.sin(a) * .0300 + .001]), O_, S.n, ZWART, 56, hoek=80)
    A = S.p(-.190, .014, .022); B = S.p(-.158, -.021, .078); M = (A + B) / 2 + S.n * .006 + S.V * .004; P = kromme([A, M, B])(np.linspace(0, 1, 14)); T, O, Z = frames(P, S.V); sc = np.column_stack([np.interp(np.linspace(0, 1, 14), [0, .5, .9, 1], [.72, .92, 1.02, 1.]), np.interp(np.linspace(0, 1, 14), [0, .5, .9, 1], [.8, .9, 1.05, 1.05])]); pr = afgerond([(-.0115, -.0150), (.0115, -.0150), (.0125, .0150), (-.0125, .0150)], .006, 4, True); veeg(net, P, pr, ZWART, fr=(T, O, Z), prof_dicht=True, schaal=sc, hoek=60)
    vl = Plat(B, Z[-1], O[-1]); vl = vl if vl.n @ T[-1] > 0 else Plat(B, -Z[-1], O[-1]); kubus(net, vl, .0318, .0262, .0035, .0014, SATIJN, rc=.006, bol=.0012); icoon(net, vl, 'handrem', 0, 0, 11, 5)
    for r in range(2):
        for k in range(2):
            u, v = -219.5 + k * 40.5, -49 - r * 21; toets(net, S, u, v, 39.2, 19.8, 4.5, .9); nm = {(0, 1): 'trailerrem', (1, 0): 'stuurslot'}.get((r, k))
            if nm: icoon(net, S, nm, u, v, 10, 4.9)

# ---------- stuur ----------
# stuurvlak: x rechts, y omhoog in het vlak, z naar de bestuurder (mm); wordt los uitgevoerd (draait in het spel)
STUURHOEK = math.radians(43.25)
def stuur(net):
    """stuur met geperforeerd leer, zilveren spaken, toetsen, naaf met DAF-plaatje"""
    B = Plat((0, 0, 0), (1, 0, 0), (0, 1, 0)); R, rb = .225 - .0166, .0166
    def rand(a0, a1, n, mat, dik=1., uv=True):
        a = np.linspace(a0, a1, n); P = np.column_stack([np.sin(a), np.cos(a), 0 * a]) * R; T = np.column_stack([np.cos(a), -np.sin(a), 0 * a]); O = np.column_stack([np.sin(a), np.cos(a), 0 * a]); Z = np.broadcast_to([0, 0, 1.], O.shape); q = np.linspace(0, 2 * math.pi, 29)[:-1]; ov = np.column_stack([np.cos(q) * rb * dik, np.sin(q) * rb * 1.04 * dik]); G = P[:, None] + O[:, None] * ov[None, :, :1] + Z[:, None] * ov[None, :, 1:2]; t = np.stack(np.broadcast_arrays((a * .225)[:, None], (np.r_[q, 2 * math.pi] * rb)[None]), 2); raster(net, G, mat, 60, t, rond_j=True, flip=True)
    r = math.radians; na, nb = r(62), r(138)                              # naden in de rand (vanaf boven, met de klok mee)
    for sg in (1, -1): rand(*sorted((sg * na, sg * nb)), 40, PERF)
    rand(-na, na, 60, LEERS); rand(nb, 2 * math.pi - nb, 44, LEERS)
    for a in (na, nb, -na, -nb): rand(a - .0035, a + .0035, 3, DONKER, 1.012)
    # spaken: zilveren rand om het gat en om de toetsen
    M = np.array([(93, -2), (112, -6), (131, -10.5), (150, -15.5), (168, -20), (176, -24), (183, -32), (188, -44), (190, -56), (189.5, -67), (186, -79), (180, -93), (171, -108), (160, -124), (148, -138), (137, -150), (129, -156), (108, -158), (80, -162), (76, -149), (72, -134), (69.5, -120), (70, -104), (74, -90), (80, -74), (85.5, -56), (88.5, -38), (91.5, -21)], float)
    gat = np.array([(168, -79.5), (163, -77.5), (131, -75.5), (101, -74), (96, -79.5), (91, -93), (87, -107), (85.5, -121), (87.5, -135), (92, -148.5), (117, -150), (124, -148), (135, -137.5), (147.5, -121.5), (158.5, -102.5), (166, -86.5)], float); tv = np.array([(177, -27), (99.5, -7.5), (94.5, -55.5), (160.5, -59.5), (168, -53), (174.5, -41), (177.5, -32)], float)
    for sg in (1, -1):
        f = lambda P: P * [sg, 1]; S_ = Plat((0, 0, .004), (1, 0, 0), (0, 1, 0)); g = po(f(M), 3).difference(po(f(gat), 5)).difference(po(f(tv), 3)); plaat(net, S_, g, SATIJN, 0., .014, .0024, (.02, .02))
        # schuine binnenwand van het gat, breed bovenaan
        o = shapely.get_coordinates(po(f(gat), 5).exterior)[:-1]; c = o.mean(0); i_ = c + (o - c) * [.90, .88]; n = len(o); G = np.stack([np.column_stack([o, np.full(n, .0040)]), np.column_stack([(o + i_) / 2, np.full(n, -.0045)]), np.column_stack([i_, np.full(n, -.0130)])], 1); raster(net, G, SATIJN, 45, rond_i=True, flip=shapely.is_ccw(shapely.linearrings(o)))
        plaat(net, Plat((0, 0, .0026), (1, 0, 0), (0, 1, 0)), po(f(tv - [0, 0]), 3), DONKER, 0., 0, 0)
        # negen toetsen rond het rolletje
        U_ = Plat((0, 0, .0036), (1, 0, 0), (0, 1, 0)); hoek = [np.array(q, float) for q in ((177, -27), (99.5, -7.5), (94.5, -55.5), (168, -58))]; w = lambda s, t: (hoek[0] * (1 - s) + hoek[1] * s) * (1 - t) + (hoek[3] * (1 - s) + hoek[2] * s) * t; T_ = po(tv, 3).buffer(-.0008); rl = po([(150.5, -25.5), (120.5, -21), (118, -40), (148, -45)], 3)
        for a in range(3):
            for b in range(3):
                if a == 1 and b == 1: continue
                s0, s1 = [(0, .355), (.355, .66), (.66, 1.)][a]; t0, t1 = [(-.05, .30), (.30, .70), (.70, 1.05)][b]; q = po([w(s0, t0), w(s1, t0), w(s1, t1), w(s0, t1)]).buffer(-.00055).intersection(T_).difference(rl.buffer(.0009)); q = affinity.scale(q, sg, 1, origin=(0, 0))
                if q.is_empty: continue
                plaat(net, U_, q, KNOP, .0016, .002, .0008); c = np.array(q.centroid.coords[0]) * 1000
                ic = {(1, 0, 0): 'telop', (1, 1, 0): 'wissel', (1, 2, 0): 'bellen', (1, 0, 1): 'scherm', (1, 2, 1): 'menuweg', (1, 0, 2): 'ruit', (1, 1, 2): 'terug', (1, 2, 2): 'telweg', (-1, 0, 0): 'plus', (-1, 2, 0): 'acc', (-1, 0, 1): 'cruise', (-1, 2, 1): 'limiet', (-1, 0, 2): 'res', (-1, 1, 2): 'uit', (-1, 2, 2): 'lim'}.get((sg, a, b))
                if ic: icoon(net, U_, ic, c[0], c[1], 9.5, 1.9)
        q = affinity.scale(rl, sg, 1, origin=(0, 0)); plaat(net, U_, q.difference(q.buffer(-.0030)), CHROOM, .0030, .003, .0008); Rl = Plat((sg * .1343, -.0330, .0010), (sg * .9890, -.1480, 0), (0, 1, 0)); x = np.linspace(-.0105, .0105, 9); a = np.linspace(-1.25, 1.25, 15); G = np.stack([Rl.O + Rl.U * u + Rl.V * np.sin(a)[:, None] * .0078 * (1 - .10 * (u / .0105) ** 2) + np.array([0, 0, 1.]) * (np.cos(a)[:, None] * .0078 * (1 - .10 * (u / .0105) ** 2) - .002) for u in x]); raster(net, G, KNOP, 60, flip=sg < 0)
    # naaf: bol kussen met zachte schouders, onderaan de twee poten
    rnd = np.array([(-104, 2), (-84, 17), (-65, 26), (-36, 34.5), (0, 38), (36, 34.5), (65, 26), (84, 17), (104, 2), (93, -3), (91.5, -21), (88.5, -38), (85.5, -56), (80, -74), (74, -90), (70, -104), (69.5, -120), (72, -134), (76, -149), (80, -162), (64, -170), (49, -177), (45, -166), (39, -150), (30, -142.5), (0, -141.5), (-30, -142.5), (-39, -150), (-45, -166), (-49, -177), (-64, -170), (-80, -162), (-76, -149), (-72, -134), (-69.5, -120), (-70, -104), (-74, -90), (-80, -74), (-85.5, -56), (-88.5, -38), (-91.5, -21), (-93, -3)], float)
    def hoogte_(q):
        x, y = q[:, 0] * 1000, q[:, 1] * 1000; kus = 17 - .0011 * x ** 2 - .0010 * (y + 30) ** 2; t = np.clip((-y - 66 - .0010 * x ** 2 * 0) / 34, 0, 1); t = t * t * (3 - 2 * t); poot = 3 + 5 * np.exp(-((np.abs(x) - 58) / 15) ** 2) - 9 * np.exp(-(x / 32) ** 2); top = np.clip((y + 4) / 42, 0, 1) ** 2 * 26; return (kus * (1 - t) + poot * t - top) / 1000
    class Naaf:
        kant = 1
        def P(s, q): q = np.atleast_2d(np.asarray(q, float)); return np.column_stack([q, hoogte_(q)])
        def N(s, q, e=4e-4): q = np.atleast_2d(np.asarray(q, float)); gx = (hoogte_(q + [e, 0]) - hoogte_(q - [e, 0])) / (2 * e); gy = (hoogte_(q + [0, e]) - hoogte_(q - [0, e])) / (2 * e); return norm(np.column_stack([-gx, -gy, np.ones(len(q))]))
    plq = po([(-56, -13), (56, -13), (53, -37), (-53, -37)], 1.2); N_ = Naaf(); ln = lambda a, b, k, s: ([LineString([(x, a), (x, b)]) for x in np.arange(-.110, .111, s)] if k else [LineString([(a, y), (b, y)]) for y in np.arange(-.180, .045, s)]); plaat(net, N_, po(rnd, 6).buffer(-.0009).difference(plq.buffer(.0004)), LEERS, 0., .030, .0035, (.012, .010), lijnen=ln(-.2, .1, 1, .007) + ln(-.12, .12, 0, .007))
    plaat(net, N_, plq, GLANS, .0006, .003, .0008, (.012, .012), lijnen=ln(-.2, .1, 1, .012)); lat(net, Plat((0, 0, 0), (1, 0, 0), (0, 1, 0)), [(-56, -11.8), (56, -11.8)], .9, .5, SATIJN, 14.2)
    import daf; q = affinity.translate(affinity.scale(daf.daf_letters(.0118), 1.28, 1, origin=(0, 0)), 0, -.0250); plaat(net, N_, q, CHROOM, .0016, .0012, .0004, (.012, .012))
    # schaal achter het stuur
    draai(net, [(.052, -.075), (.056, -.045), (.062, -.030), (.072, -.018), (.074, -.006)], (0, -.030, 0), (0, 0, 1), KNOP, 40)

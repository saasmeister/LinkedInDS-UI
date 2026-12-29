"""Interieur van de nieuwe DAF XF, deel 2: roosters, onderkant van het dashboard, stuurkolom met hendels, middenconsole, tafel, vloer en pedalen. Zelfde maten en afspraken als daf_in.py."""
from daf_in import *

def glad(t): t = np.clip(t, 0, 1); return t * t * (3 - 2 * t)
def strook(net, *R, mat, n=24, hoek=40, flip=False, uv=True, glad_=False):
    """vlak tussen twee of meer lijnen (mm), elk op n punten gelijk verdeeld"""
    G = np.array([W(hervat_n(r, n)) for r in R]); 
    if glad_: G = kromme_rijen(G, glad_)
    raster(net, G, mat, hoek, maat(G) if uv else None, flip=flip); return G
def hervat_n(P, n):
    P = np.asarray(P, float); l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; s = np.linspace(0, l[-1], n); return np.column_stack([np.interp(s, l, P[:, k]) for k in range(P.shape[1])])
def kromme_rijen(G, m):
    """zet tussen de rijen vloeiende tussenrijen"""
    return np.stack([kromme(G[:, j])(np.linspace(0, 1, m)) for j in range(G.shape[1])], 1)
def ovaal(b, h, e=4., n=36):
    """afgerond vierkant (superellips) met halve maten b, h"""
    a = np.linspace(0, 2 * math.pi, n, endpoint=False); c, s = np.cos(a), np.sin(a); r = (np.abs(c) ** e + np.abs(s) ** e) ** (-1 / e); return np.column_stack([c * r * b, s * r * h])
def lichaam(net, P, B, H, mat, e=4., n=36, op=(0, -1, 0), hoek=50, kap=False, m=None, uv=True):
    """geveegd lichaam: pad P (mm) met halve breedte B en halve hoogte H per punt; vloeiend"""
    k = m or 6 * len(P); f = kromme(np.column_stack([P, np.column_stack([B, H])]))(np.linspace(0, 1, k)); Q = W(f[:, :3]); T, O, Z = frames(Q, op); pr = np.stack([np.column_stack([q[:, 1], q[:, 0]]) for q in (ovaal(b, h, e, n) / 1000 for b, h in f[:, 3:])]); veeg(net, Q, pr, mat, fr=(T, O, Z), prof_dicht=True, hoek=hoek, uv=uv, kap=kap)

# ---------- luchtroosters ----------
def rooster2(net, vl, OP, UIT, n0, bol, spiegel=1):
    """OP: opening, UIT: buitenrand (mm op vlak vl, n0 ervoor)"""
    V_ = Plat(vl.p(0, 0, n0 / 1000), vl.U, vl.V); g = po(OP, 7); u = po(UIT, 2.5); plaat(net, V_, u.difference(g), SATIJN, 0., .05, .0022, (.03, .03)); o = shapely.get_coordinates(g.exterior)[:-1]; c = o.mean(0); n = len(o); lag = lambda s, d: V_.O + (c + (o - c) * s)[:, :1] * V_.U + (c + (o - c) * s)[:, 1:] * V_.V + d * V_.n
    G = np.stack([lag(1., 0.), lag(.992, -.0016), lag(.985, -.006), lag(.965, -.018), lag(.95, -.040)], 1); raster(net, G, [SATIJN, SATIJN, SATIJN, DONKER], 50, rond_i=True, flip=shapely.is_ccw(shapely.linearrings(o))); plaat(net, V_, g, DONKER, -.040, 0, 0); a, b, c_, e = g.bounds
    for k in range(4):
        v = b + (e - b) * (k + .62) / 4.25; s = g.buffer(-.0015).intersection(LineString([(a - 1, v), (c_ + 1, v)]))
        if s.is_empty: continue
        x0, _, x1, _ = s.bounds; Q3 = np.array([V_.p(x, v, -.0150) for x in np.linspace(x0, x1, 6)]); d = 1.25 if k == 1 else 1.; pr = np.array([(-.0050, -.0100), (-.0046, .0030), (-.0034, .0060), (-.0014, .0072), (.0004, .0060), (.0012, .0030), (.0010, -.0100)]) * [d, 1]; T = np.broadcast_to(V_.U, Q3.shape); veeg(net, Q3, pr, ZWART, fr=(T, np.broadcast_to(V_.V, T.shape), np.broadcast_to(V_.n, T.shape)), hoek=50)
        if k == 1: lat(net, Plat(V_.p(0, 0, -.0082), V_.U, V_.V), np.array([(x0 + .006, v - .0012), (x1 - .006, v - .0012)]) * 1000, 1.5, .5, CHROOM)
    O_ = V_.p(bol[0] / 1000, bol[1] / 1000, -.013); draai(net, [(.0050, 0), (.0046, .006), (.0092, .009), (.0106, .0135), (.0100, .018), (.0072, .0212), (.0034, .0225), (0, .0227)], O_, V_.n, CHROOM, 30, hoek=60); kubus(net, V_, .013, .009, .008, .002, ZWART, bol[0] / 1000, bol[1] / 1000 - .021, -.014)
def roosters(net):
    rooster2(net, S, [(-322, -98), (-310, -145), (-177, -150), (-165, -134), (-150, -99)], [(-347, -93), (-329, -160), (-150, -166), (-133, -93)], 10, (-245, -121))
    rooster2(net, L, [(-41, -99), (-34, -141), (-24, -150), (100, -150), (108, -99)], [(-71, -93), (-62, -163), (112, -166), (126, -93)], 10, (38, -121))
    # smalle afdekking rechts naast het linker rooster, achter het stuur
def onderdash(net):
    """donkere en beige delen onder het dashboard"""
    # rechts: donker paneel met naad, beige kniepaneel met drie sleuven
    vD = Plat(W((283, 180, -293)), S.U, (-.05, -.55, .84)); vD.n = norm(np.cross(vD.U, vD.V)); D_ = po([(-205, 158), (8, 132), (0, 0), (-188, 0), (-205, 40)], 6); plaat(net, vD, D_, ZWART, 0., .03, .003, (.04, .04)); vK = Plat(W((283, 180, -294)), S.U, (.02, -.33, .94)); n_ = np.array([-.314, -.876, -.367]); vK.V = norm(np.cross(n_, vK.U)); vK.n = norm(n_); K_ = po([(-188, -2), (34, 1), (22, -96), (-150, -110), (-176, -92), (-186, -40)], [2, 3, 6, 26, 26, 8][0]); sl = [po([(-140, y - 2), (6, y - 2 + dy), (6, y + 2 + dy), (-140, y + 2)], 1.9) for y, dy in ((-66, 2), (-78, 2), (-90, 2))]
    K_ = K_.buffer(-.008).buffer(.008); g = K_
    for s in sl: g = g.difference(s)
    plaat(net, vK, g, BEIGE, 0., .025, .004, (.03, .03))
    for s in sl: plaat(net, vK, s.buffer(.001), DONKER, -.006, 0, 0)
    # links gespiegeld, loopt door tot de deur
    van = len(net.p); plaat(net, vD, D_, ZWART, 0., .03, .003, (.04, .04)); plaat(net, vK, g, BEIGE, 0., .025, .004, (.03, .03))
    for s in sl: plaat(net, vK, s.buffer(.001), DONKER, -.006, 0, 0)
    n_ = len(net.p); spiegel_x(net, van, WC[0])
    for q in (net.p, net.n, net.m, net.c, net.t): del q[van:n_]
    # schot tot de vloer: donker, met beige zijpaneel links bij de deur
    strook(net, [(-420, 330, -330), (-200, 330, -330), (0, 330, -330), (330, 330, -330)], [(-420, 560, -470), (-200, 560, -470), (0, 560, -470), (330, 560, -470)], [(-420, 700, -760), (-200, 700, -760), (0, 700, -760), (330, 700, -760)], [(-420, 640, -815), (-200, 640, -815), (0, 640, -815), (330, 640, -815)], mat=STOF, n=12, glad_=14, flip=True)
    strook(net, [(-420, 250, -250), (330, 250, -250)], [(-420, 330, -330), (330, 330, -330)], mat=DONKER, n=6, flip=True)
    strook(net, [(330, 100, -300), (330, 330, -330), (330, 560, -470), (330, 700, -760)], [(330, 60, -815), (330, 330, -815), (330, 560, -815), (330, 700, -815)], mat=STOF, n=12, flip=False)

def kolom(net):
    """stuurkolom: schaal achter het stuur, onderkap met schouder, buis en rubberen voet"""
    P = [(0, 55, -58), (0, 100, -106), (0, 160, -172), (0, 222, -250), (0, 272, -335), (0, 306, -430), (0, 340, -530), (0, 398, -680), (0, 452, -806)]; lichaam(net, P, [72, 96, 95, 74, 62, 57, 55, 52, 50], [58, 64, 66, 60, 50, 46, 46, 45, 45], ZWART, e=3.4, n=48, op=(0, -.73, .68), m=60)
    a = np.linspace(0, 2 * math.pi, 40, endpoint=False); G = []
    for r, z, k in ((58, -742, 1.), (62, -752, 1.), (60, -762, 1.), (68, -774, 1.), (66, -784, 1.), (78, -797, 1.), (96, -808, 1.05), (108, -814, 1.1)): G.append(W(np.column_stack([np.cos(a) * r, 438 + (z + 742) * -.30 + np.sin(a) * r * k, np.full(40, z)])))
    raster(net, np.array(G), RUBBER, 70, rond_j=True, flip=False)
    # hendels
    for sg in (1, -1):
        hz = np.array([sg * 154, 62, -42.]); vl = Plat(W(hz), (.985, -.17 * sg, 0), (0, .50, .87)); kubus(net, vl, .080, .050, .020, .0065, KNOP, 0, 0, -.012, n=4, rc=.010, bol=.0012); lichaam(net, [(sg * 60, 100, -84), (sg * 92, 84, -62), (sg * 124, 70, -46), (sg * 150, 64, -42)], [22, 21, 19, 17], [15, 13, 11, 9], KNOP, e=3, n=20, op=(0, -.6, .8), m=14)
        f = lambda *q: [(sg * x, y) for x, y in q]
        if sg > 0:
            toets(net, vl, -24, 0, 24, 40, 9.5, 1.2, KNOP); icoon(net, vl, 'eco', -24, 4, 7.5, 9.9, 15); icoon(net, vl, 'ecouit', -24, -8, 6.5, 9.9, 13)
            for k in range(6): toets(net, vl, 8, -15 + k * 6, 19, 4.6, 10.5 + 1.8 * math.sin((k + .5) / 6 * math.pi), 1.2, KNOP)
            icoon(net, vl, 'cirkel', 30, 7, 6.5, 8.8); icoon(net, vl, 'mapje', 30, -7, 6.5, 8.8)
        else:
            for k in range(9): toets(net, vl, -14, -18 + k * 4.5, 18, 3.2, 10.5 + 2.2 * math.sin((k + .5) / 9 * math.pi), .9, KNOP)
            toets(net, vl, -34, 0, 8, 40, 9.2, 1.2, KNOP); icoon(net, vl, 'wisser', -34, 0, 7, 9.6, 5); toets(net, vl, 10, 0, 15, 40, 9.2, 1.2, KNOP); icoon(net, vl, 'druppel', 10, -2, 8, 9.6); toets(net, vl, 29, 0, 14, 40, 9.2, 1.2, KNOP); icoon(net, vl, 'ruitwis', 29, 1, 9, 9.6)

def console(net):
    """middenconsole: beige band die van het klimaatpaneel naar beneden en naar rechts loopt, zwarte bak en bekerhouder"""
    bin_ = np.array([(312, 150, -292), (340, 118, -312), (350, 99, -324), (353, 83, -338), (357, 62, -350), (363, 38, -364), (371, 17, -379), (385, -4, -391), (402, -21, -400), (440, -52, -405), (525, -92, -409), (601, -127, -415), (690, -167, -421), (800, -208, -427), (950, -240, -431), (1150, -252, -433), (1320, -240, -433), (1430, -205, -433), (1490, -140, -433), (1510, -40, -433), (1512, 120, -433)], float)
    bui = np.array([(300, 212, -384), (288, 221, -400), (277, 223, -421), (270, 219, -442), (268, 208, -458), (275, 180, -478), (290, 142, -500), (312, 105, -516), (344, 66, -526), (386, 25, -531), (460, -20, -535), (533, -52, -538), (640, -100, -541), (780, -148, -543), (940, -178, -544), (1140, -188, -544), (1300, -176, -544), (1395, -146, -544), (1440, -96, -544), (1456, -20, -544), (1458, 120, -544)], float)
    n = 90; a, b = kromme(bin_)(np.linspace(0, 1, n)), kromme(bui)(np.linspace(0, 1, n)); m = (a + b) / 2; T = norm(np.gradient(a, axis=0)); uit = norm(np.cross(T, b - a)); uit *= np.sign((uit * np.array([-.35, -.9, .1])).sum(1, keepdims=True))
    bol = lambda f: (a * (1 - f) + b * f + uit * (22 * math.sin(math.pi * min(max(f, 0), 1)) ** .8)); R_ = [a - uit * 20 - [0, 0, 3], a - uit * 17 + [0, 0, 1.5], a - uit * 9 + [0, 0, 3.5], a - uit * 1.5 + [0, 0, 2], a + uit * 3 - [0, 0, 3]] + [bol(f) for f in (.10, .22, .36, .5, .64, .78, .9, 1.)] + [b - uit * 8 - [0, 0, 6], b - uit * 30 - [0, 0, 10]]; G = np.array([W(r) for r in R_]); raster(net, G, BEIGE, 50, maat(G), flip=False)
    # binnenwand en bodem van de bak
    i0 = a - uit * 20 - [0, 0, 3]; i1 = a - uit * 24 - [0, 0, 60]; i1[:, 2] = np.minimum(i1[:, 2], -455); i2 = i1 - uit * 14; i2[:, 2] = -486; c = np.array([850, 160, -488.]); i3 = i2 * .5 + c * .5; i3[:, 2] = -488; G = np.array([W(r) for r in (i0, i0 * .6 + i1 * .4, i1, i2, i3, np.broadcast_to(c, i2.shape))]); raster(net, G, ZWART, 45, maat(G), flip=True)
    # voet onder de band
    G = np.array([W(r) for r in (b - uit * 30 - [0, 0, 10], b - uit * 60 - [0, 0, 120], np.column_stack([(b - uit * 70)[:, :2], np.full(n, -815.)]))]); raster(net, G, DONKER, 50, flip=False)
    # bekerhouder
    ho = kromme([(436, -8), (470, 72), (515, 116), (570, 104), (628, 62), (676, 4), (692, -60), (664, -104), (612, -106), (560, -84), (498, -52), (452, -34)], True)(np.linspace(0, 1, 60, endpoint=False)); vl = Plat(W((0, 0, -436)), (1, 0, 0), (0, 1, 0)); g = po(ho); k1, k2 = Point(mm((524, 34))).buffer(.043, 24), Point(mm((617, -22))).buffer(.039, 24); gat = k1.union(k2).union(po([(520, 50), (600, 8), (610, -40), (530, -4)])).buffer(.004).buffer(-.004); plaat(net, vl, g.difference(gat), KNOP, 0., .055, .009, (.02, .02))
    o = shapely.get_coordinates(gat.exterior)[:-1]; lag = lambda s, d: np.column_stack([o * s + shapely.get_coordinates(gat.centroid)[0] * (1 - s), np.full(len(o), d)]) + W((0, 0, -436)); G = np.stack([lag(1, 0.), lag(.985, -.002), lag(.97, -.008), lag(.95, -.060)], 1); raster(net, G, [KNOP, KNOP, RUBBER], 50, rond_i=True, flip=shapely.is_ccw(shapely.linearrings(o))); plaat(net, vl, gat, RUBBER, -.060, 0, 0)
    for (x, y), r in (((524, 34), .043), ((617, -22), .039)):
        for h in (.6, 2.7, 4.8): draai(net, [(0, .010), (.006, .009), (.0085, .004), (.0085, -.004), (.006, -.009), (0, -.010)], W((x + math.cos(h) * r * 940, y + math.sin(h) * r * 940, -452)), (0, 0, 1), RUBBER, 12)

def pedalen(net):
    vR = Plat(W((110, 366, -560)), (1, 0, 0), (0, .55, .83)); kubus(net, vR, .078, .062, .012, .005, RUBBER, rc=.010, bol=.002)
    for k in range(6): toets(net, vR, 0, -24 + k * 9.6, 66, 4.6, 14.6, 1.4, RUBBER)
    buis(net, W(kromme([(110, 376, -556), (112, 430, -500), (112, 470, -420), (112, 480, -330)])(np.linspace(0, 1, 12))), .011, DONKER, 10)
    vG = Plat(W((250, 470, -660)), (.995, -.03, 0), (0, .52, .85)); kubus(net, vG, .058, .230, .016, .006, RUBBER, rc=.012, bol=.003)
    for k in range(9): toets(net, vG, 0, -96 + k * 24, 46, 10, 18.5, 1.6, RUBBER)
def vloer(net):
    """rubberen mat met lichte lijnen, tapijt op de motortunnel"""
    G = strook(net, [(-420, 640, -815), (330, 640, -815)], [(-420, 420, -815), (330, 420, -815)], [(-420, -200, -815), (330, -200, -815)], [(-420, -900, -815), (330, -900, -815)], mat=RUBBER, n=20, flip=True); vl = Plat(W((0, 0, -815)), (1, 0, 0), (0, 1, 0))
    for P in ([(-221, 700), (-219, 589), (-213, 457), (-205, 150), (-198, -350)], [(-92, 700), (-84, 589), (-77, 457), (-70, 150), (-66, -350)], [(76, 700), (75, 617), (71, 457), (66, 150), (62, -350)], [(306, 700), (302, 618), (286, 461), (272, 150), (262, -350)]): lat(net, vl, kromme(P)(np.linspace(0, 1, 20)), 4., 1.6, BIES)
    strook(net, [(330, 700, -815), (2745, 700, -815)], [(330, -1500, -815), (2745, -1500, -815)], mat=STOF, n=14, flip=True)

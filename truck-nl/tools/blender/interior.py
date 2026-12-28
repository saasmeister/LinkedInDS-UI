"""Cabine-interieurs per merk. Elk model heeft een eigen dashboard, instrumenten, middenscherm, stuurwiel, stoelen en kleuren.
Assen: +X rechts, +Y vooruit, +Z omhoog. Bestuurder zit op x = -.62. GAUGE = instrumentenscherm, NAV = middenscherm (inhoud tekent het spel)."""
from lib import *
import lib
from shapely.geometry import Polygon, Point
rad = math.radians
# kleuren (lineair) - het spel gebruikt dezelfde tabel via public/assets/cabins.json
CABIN = {
    'daf_cf':    dict(D=(.030, .030, .032), L=(.30, .262, .205), S=(.055, .058, .065), acc=(.40, .41, .43), trim='alu', dash='cf', dials='analoog', nav=(800, 480)),
    'daf_xf':    dict(D=(.026, .026, .028), L=(.285, .235, .175), S=(.050, .050, .054), acc=(.45, .46, .48), trim='alu', dash='daf', dials='digitaal', nav=(960, 600)),
    'daf_xgp':   dict(D=(.022, .021, .021), L=(.300, .225, .150), S=(.235, .135, .070), acc=(.150, .070, .028), trim='hout', dash='daf', dials='digitaal', nav=(960, 600)),
    'scania_r':  dict(D=(.022, .022, .024), L=(.235, .220, .200), S=(.034, .034, .037), acc=(.20, .205, .215), trim='alu', dash='scania', dials='analoog', nav=(800, 480)),
    'scania_s':  dict(D=(.014, .014, .015), L=(.052, .050, .050), S=(.020, .019, .019), acc=(.32, .010, .010), trim='v8', dash='scania', dials='digitaal', nav=(1024, 512)),
    'man_tgx':   dict(D=(.045, .043, .042), L=(.400, .335, .250), S=(.085, .080, .076), acc=(.50, .50, .50), trim='alu', dash='man', dials='digitaal', nav=(1024, 400)),
    'volvo_fh':  dict(D=(.036, .036, .039), L=(.340, .310, .265), S=(.120, .108, .095), acc=(.110, .085, .060), trim='hout', dash='volvo', dials='digitaal', nav=(960, 576)),
    'mb_actros': dict(D=(.017, .017, .018), L=(.420, .355, .275), S=(.030, .030, .032), acc=(.55, .56, .58), trim='chroom', dash='mb', dials='digitaal', nav=(1024, 480)),
}
def rr(w, h, r, n=6):
    r = min(r, w / 2 - 1e-4, h / 2 - 1e-4); P = []
    for cx, cy, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        for k in range(n + 1): a = rad(a0 + 90 * k / n); P.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return P
class Panel:
    """Vlak in de ruimte: u naar rechts, v omhoog, n naar de bestuurder. yaw < 0 draait naar de bestuurder toe, pitch > 0 kantelt omhoog."""
    def __init__(s, q, x, y, z, yaw=0., pitch=0.):
        s.q = q; s.o = Vector((x, y, z)); s.r = (rad(-pitch), 0, rad(yaw)); R = Matrix.Rotation(rad(yaw), 3, 'Z') @ Matrix.Rotation(rad(-pitch), 3, 'X'); s.u, s.n, s.v = R @ Vector((1, 0, 0)), R @ Vector((0, -1, 0)), R @ Vector((0, 0, 1))
    def p(s, u, v, n=0.): return s.o + s.u * u + s.v * v + s.n * n
    def box(s, u, v, w, h, d, mat, n=0., bevel=.003, col=None, seg=2): return s.q.box((w, d, h), s.p(u, v, n + d / 2), mat, rot=s.r, bevel=bevel, col=col, seg=seg)
    def poly(s, pts, mat, n=0., uv=None, col=None): return s.q.poly([s.p(a, b, n) for a, b in pts], mat, col, uv)
    def plate(s, pts, mat, n0, n1, col=None, side=None):
        """vlakke plaat met opstaande rand"""
        A = [s.p(a, b, n0) for a, b in pts]; B = [s.p(a, b, n1) for a, b in pts]; q = s.q; s.poly(pts, mat, n1, col=col); k = len(pts)
        for i in range(k): j = (i + 1) % k; q.poly([A[i], A[j], B[j], B[i]], side if side is not None else mat, col)
    def ring(s, pts, inner, mat, n0, n1, col=None):
        k = len(pts); q = s.q
        for i in range(k):
            j = (i + 1) % k; a, b, c, d = pts[i], pts[j], inner[j], inner[i]
            q.poly([s.p(*a, n1), s.p(*b, n1), s.p(*c, n1), s.p(*d, n1)], mat, col); q.poly([s.p(*a, n0), s.p(*b, n0), s.p(*b, n1), s.p(*a, n1)], mat, col); q.poly([s.p(*d, n1), s.p(*c, n1), s.p(*c, n0), s.p(*d, n0)], mat, col)
    def screen(s, u, v, w, h, mat, n=0., fr=.010, r=.012, frame=BLACK, edge=None):
        s.plate([(a + u, b + v) for a, b in rr(w + 2 * fr, h + 2 * fr, r)], frame, n - .022, n);
        if edge is not None: s.ring([(a + u, b + v) for a, b in rr(w + 2 * fr + .006, h + 2 * fr + .006, r + .003)], [(a + u, b + v) for a, b in rr(w + 2 * fr, h + 2 * fr, r)], edge, n - .022, n + .001)
        s.poly([(u - w / 2, v - h / 2), (u + w / 2, v - h / 2), (u + w / 2, v + h / 2), (u - w / 2, v + h / 2)], mat, n + .0008, [(0, 0), (1, 0), (1, 1), (0, 1)])
    def disc(s, u, v, r, mat, n=0., uv=None, seg=28, col=None):
        A = [2 * math.pi * k / seg for k in range(seg)]; s.poly([(u + r * math.cos(a), v + r * math.sin(a)) for a in A], mat, n, [(uv[0] + uv[2] * math.cos(a), uv[1] + uv[3] * math.sin(a)) for a in A] if uv else None, col)
    def tor(s, u, v, r0, r1, mat, n0, n1, seg=28): A = [2 * math.pi * k / seg for k in range(seg)]; s.ring([(u + r1 * math.cos(a), v + r1 * math.sin(a)) for a in A], [(u + r0 * math.cos(a), v + r0 * math.sin(a)) for a in A], mat, n0, n1)
    def knob(s, u, v, r=.02, d=.022, mat=BLACK, ring=ALU):
        A = [2 * math.pi * k / 22 for k in range(22)]; s.plate([(u + r * 1.16 * math.cos(a), v + r * 1.16 * math.sin(a)) for a in A], ring, 0, .005); s.plate([(u + r * math.cos(a), v + r * math.sin(a)) for a in A], mat, .004, d); s.box(u, v + r * .55, .003, r * .7, .002, WHITE, d, 0)
    def keys(s, u0, v, n, step, w=.026, h=.02, mat=BLACK, led=True, d=.007):
        for i in range(n):
            s.box(u0 + i * step, v, w, h, d, mat, 0, .003)
            if led: s.box(u0 + i * step, v + h * .16, w * .34, h * .16, .001, WHITE, d, 0)
    def vent(s, u, v, w, h, n=0., bars=4, vert=False, rim=BLACK, r=.01):
        o = [(a + u, b + v) for a, b in rr(w, h, r)]; i = [(a + u, b + v) for a, b in rr(w - .012, h - .012, max(.002, r - .004))]; s.ring(o, i, rim, n - .004, n + .008); s.poly(i, MATT, n + .0005)
        for k in range(bars):
            f = (k + .5) / bars - .5
            if vert: s.box(u + f * (w - .014), v, .004, h - .014, .006, INT_D, n + .001, 0)
            else: s.box(u, v + f * (h - .014), w - .014, .004, .006, INT_D, n + .001, 0)
        s.box(u, v, .012, .016 if not vert else .010, .010, ALU, n + .002, .002)
def sweep(q, secs, mat, flip=True):
    """secs: [(x, [(y, z), ...])] van links naar rechts"""
    return q.grid([[(x, y, z) for y, z in pr] for x, pr in secs], mat, flip=flip)
def lerp(a, b, t): return a + (b - a) * t
def sm(t): t = min(1, max(0, t)); return t * t * (3 - 2 * t)
XS = [-1.19, -1.10, -.98, -.86, -.74, -.62, -.50, -.40, -.32, -.24, -.16, -.08, 0, .08, .16, .24, .32, .42, .55, .70, .85, 1.0, 1.10, 1.19]

def hood(q, x, y0, y1, z0, w, h, th=.016, mat=INT_D, p=3.2, flat=.0):
    """instrumentenkap: afgeronde tunnel van y0 (bestuurder) naar y1 (ruit)"""
    def arc(k, y, dz=0.): return [(x + w * k * math.copysign(abs(math.cos(a)) ** (2 / p), math.cos(a)), y, z0 + dz + h * k * abs(math.sin(a)) ** (2 / p)) for a in np.linspace(0, math.pi, 21)]
    q.grid([arc(.93, y1), arc(1., y1 - .06), arc(1. + flat, y0 + .02), arc(1. + flat, y0), arc(.965 + flat, y0 - .002), arc(.955, y0 + .02), arc(.90, y1 - .02)], mat, flip=False)
def analog(q, x, y, z, w=.46, tilt=14):
    """twee ronde klokken met kleurendisplay ertussen; uv-indeling 1024x384 gelijk aan het spel"""
    h = w * .375; P = Panel(q, x, y, z, 0, tilt); P.plate(rr(w * 1.02, h * 1.12, .03), MATT, -.03, -.004)
    for s in (-1, 1):
        u = s * .33 * w; r = .44 * h; P.disc(u, 0, r, GAUGE, 0, (.5 + s * .33, .5, .165, .44), 36); P.tor(u, 0, r * .985, r * 1.09, CHROME, -.004, .013, 36)
    P.screen(0, 0, .28 * w, .84 * h, GAUGE, .001, .005, .008); f = q.b.faces; f.ensure_lookup_table()
    for l, uv in zip(f[-1].loops, ((.36, .08), (.64, .08), (.64, .92), (.36, .92))): l[q.uv].uv = uv
def digital(q, x, y, z, w=.31, tilt=14, fr=.012, frame=BLACK, edge=None, r=.014, yaw=0): P = Panel(q, x, y, z, yaw, tilt); P.screen(0, 0, w, w * .375, GAUGE, 0, fr, r, frame, edge); return P

# ---------- dashboards ----------
def dash_daf(q, c, k, yw):
    """DAF XF/XG+: laag en strak, los 12-duims scherm, 10-duims aanraakscherm ernaast, brede sierlijst, draaiknoppen"""
    xg = k == 'daf_xgp'; T = VCOL if xg else ALU; tc = CABIN[k]['acc'] if xg else None
    def prof(x):
        b = .055 * math.exp(-((x + .10) / .22) ** 2); e = .02 * sm((abs(x) - .95) / .2); o = .012 * sm((x - .3) / .15)
        return [(yw - .03, 1.885), (4.70, 1.925), (4.50, 1.925 - o), (4.425 - b - e, 1.915 - o), (4.395 - b - e, 1.880), (4.392 - b - e, 1.850), (4.392 - b - e, 1.800), (4.405 - b - e, 1.700), (4.44, 1.655), (4.50, 1.60), (4.60, 1.42), (yw - .06, 1.40)]
    sweep(q, [(x, prof(x)) for x in XS], lambda i, j: INT_D if j < 5 else INT_L if j > 6 or XS[i] > .3 or XS[i] < -.95 else INT_D)
    sweep(q, [(x, [(prof(x)[4][0] - .004, 1.872), (prof(x)[4][0] - .010, 1.868), (prof(x)[4][0] - .010, 1.842), (prof(x)[4][0] - .004, 1.838)]) for x in XS if x > .1 or x < -.88], lambda i, j: None if XS[[q_ for q_, v in enumerate(XS) if v > .1 or v < -.88][i]] < 0 and i == 2 else T)
    if xg: q.b.faces.ensure_lookup_table(); [f.__setitem__(q.col, tc) for f in q.b.faces if f[q.mat] == VCOL and f[q.col][0] == 1.]
    q.box((.44, .16, .012), (-.62, 4.60, 2.092), INT_D, bevel=.005); [q.box((.012, .15, .19), (-.62 + s * .214, 4.60, 1.998), INT_D, bevel=.005) for s in (-1, 1)]; digital(q, -.62, 4.535, 2.005, .355, 10, .014, BLACK, ALU); q.box((.38, .10, .05), (-.62, 4.60, 1.915), INT_D, bevel=.012)
    P = Panel(q, -.085, 4.318, 1.995, -20, 8); P.screen(0, .0, .235, .147, NAV, .0, .011, .012, BLACK, ALU); P.plate([(a, b - .01) for a, b in rr(.20, .16, .02)], INT_D, -.09, -.02)
    L = Panel(q, -.09, 4.332, 1.862, -8, 0); L.keys(-.150, .012, 9, .037, .031, .021); L.keys(-.150, -.014, 9, .037, .031, .021)
    K = Panel(q, -.09, 4.338, 1.765, -8, -4); K.plate(rr(.36, .085, .012), BLACK, -.01, .001); [K.knob(u, 0, .023, .024) for u in (-.12, 0, .12)]; K.keys(-.065, 0, 2, .13, .022, .03, INT_D)
    for x, w in ((-1.04, .13), (1.04, .13), (.36, .20)): Panel(q, x, prof(x)[5][0] - .004, 1.905 if x == .36 else 1.80, 0, 0).vent(0, -.09 if x == .36 else 0, w, .055, .002, 4)
    Panel(q, -.30, 4.365, 1.905, -10, 12).vent(0, 0, .05, .06, .004, 3); G = Panel(q, .72, 4.392, 1.755, 0, -8); G.ring(rr(.66, .12, .015), rr(.652, .112, .013), MATT, -.004, .0015); G.box(0, .045, .10, .012, .010, ALU)
    q.box((.62, .20, .006), (.72, 4.60, 1.935), MATT, bevel=.002); q.box((.30, .22, .10), (.10, 4.40, 1.52), INT_D, bevel=.02)
    P2 = Panel(q, .10, 4.285, 1.535, 0, 0); P2.ring(rr(.27, .08, .01), rr(.262, .072, .008), ALU, -.002, .002); [q.cyl(.040, .012, (x, 4.33, 1.572), MATT, 'Z', 20) for x in (.03, .16)]
def dash_cf(q, c, k, yw):
    """DAF CF: ronde kap met twee klokken, middenconsole sterk naar de bestuurder gedraaid, dubbel-DIN radio"""
    def prof(x):
        w = sm((x + .36) / .10) * (1 - sm((x - .16) / .22)); b = .15 * w * (1 - .55 * sm((-.02 - x) / .3)); e = .03 * sm((abs(x) - .92) / .25)
        return [(yw - .03, 1.89), (4.68, 1.95), (4.50, 1.955), (4.42 - b - e, 1.93), (4.385 - b - e, 1.88), (4.38 - b - e, 1.80), (4.39 - b - e, 1.70), (4.43 - b * .8, 1.60), (4.50 - b * .4, 1.52), (4.60, 1.42), (yw - .06, 1.40)]
    sweep(q, [(x, prof(x)) for x in XS], lambda i, j: INT_D if j < 4 or -.4 < XS[i] < .3 and j < 7 else INT_L); hood(q, -.62, 4.325, 4.60, 1.90, .285, .205, p=2.6); analog(q, -.62, 4.392, 1.978, .46, 12)
    P = Panel(q, -.09, 4.243, 1.855, -24, 6); P.plate(rr(.30, .29, .02), INT_D, -.05, .002); P.ring(rr(.306, .296, .023), rr(.296, .286, .02), ALU, -.02, .006); P.screen(0, .045, .160, .096, NAV, .006, .008, .006); [P.knob(s * .108, .045, .014, .018) for s in (-1, 1)]; P.vent(-.072, .122, .13, .036, .004, 3); P.vent(.072, .122, .13, .036, .004, 3)
    P.keys(-.120, -.034, 7, .040, .034, .020); P.keys(-.120, -.060, 7, .040, .034, .020); [P.knob(u, -.108, .021, .022) for u in (-.095, 0, .095)]
    for x in (-1.03, .52, 1.03): Panel(q, x, prof(x)[5][0] - .003, 1.835, 0, 4).vent(0, 0, .15, .072, .003, 4)
    q.box((.74, .012, .022), (.74, prof(.7)[4][0] - .004, 1.782), ALU, bevel=.004); G = Panel(q, .74, prof(.7)[6][0] + .004, 1.70, 0, -6); G.ring(rr(.62, .12, .02), rr(.61, .11, .018), MATT, -.004, .002); G.box(0, .035, .09, .016, .012, INT_D); q.box((.60, .22, .03), (.74, 4.60, 1.955), INT_D, bevel=.012)
    for x in (.02, .13): q.cyl(.040, .03, (x - .1, 4.21, 1.575), MATT, 'Z', 18)
def dash_scania(q, c, k, yw):
    """Scania R/S: hoog paneel dat in één vlak naar de bestuurder draait, staande roosters naast het scherm, hoekige kap"""
    v8 = k == 'scania_s'; acc = CABIN[k]['acc']
    def prof(x):
        w = sm((x + .36) / .07) * (1 - sm((x - .20) / .10)); b = w * lerp(.045, .165, min(1, max(0, (x + .34) / .52))); p = .045 * sm((x - .30) / .12)
        return [(yw - .03, 1.90), (4.70, 1.965), (4.52, 1.975 - p), (4.42 - b, 1.965 - p), (4.385 - b, 1.935 - p), (4.378 - b, 1.85), (4.382 - b, 1.78), (4.40 - b, 1.68), (4.44 - b * .7, 1.60), (4.56, 1.43), (yw - .06, 1.40)]
    sweep(q, [(x, prof(x)) for x in XS], lambda i, j: INT_D if j < 6 else INT_L)
    hood(q, -.62, 4.315, 4.60, 1.905, .292, .210, p=4.6)
    if v8: digital(q, -.62, 4.390, 1.990, .372, 13, .012, BLACK, None, .010)
    else: analog(q, -.62, 4.390, 1.985, .455, 13)
    P = Panel(q, -.075, 4.255, 1.905, -17, 5); W = .235 if v8 else .160; H = W * (.5 if v8 else .6); P.plate([(a, b) for a, b in rr(.42, .30, .018)], INT_D, -.10, .003); P.screen(0, .060, W, H, NAV, .006, .008, .008, BLACK, CHROME if v8 else None)
    for s in (-1, 1): P.vent(s * (W / 2 + .038), .060, .044, .125, .005, 5, True, BLACK, .008)
    P.box(0, -.022, .40, .004, .002, VCOL if v8 else ALU, .003, 0, acc if v8 else None); P.keys(-.168, -.043, 9, .042, .037, .026); P.keys(-.168, -.074, 9, .042, .037, .026)
    P.plate([(a, b - .118) for a, b in rr(.38, .05, .02)], BLACK, 0, .005); [P.knob(u, -.118, .019, .024) for u in (-.13, 0, .13)]; P.keys(-.08, -.118, 5, .04, .024, .016, BLACK, True, .009)
    for x in (-1.04, 1.04): Panel(q, x, prof(x)[5][0] - .003, 1.865, 0, 5).vent(0, 0, .075, .115, .003, 5, True)
    y1 = prof(.7)[5][0]; q.box((.80, .012, .040), (.74, y1 - .002, 1.835), VCOL if v8 else ALU, bevel=.004, col=(.045, .045, .048) if v8 else None); q.box((.80, .014, .004), (.74, y1 - .003, 1.812), VCOL if v8 else INT_L, col=acc if v8 else None)
    G = Panel(q, .74, y1 + .006, 1.735, 0, -5); G.ring(rr(.70, .125, .012), rr(.692, .117, .010), MATT, -.004, .002); G.box(0, .040, .11, .014, .010, INT_D); q.box((.74, .24, .012), (.74, 4.60, 1.938), MATT, bevel=.004)
    for x in (-.03, .09): q.cyl(.040, .03, (x, 4.215, 1.605), MATT, 'Z', 18)
def dash_man(q, c, k, yw):
    """MAN TGX: horizontale lagen, twee brede schermen achter één donkere glasplaat, pianotoetsen, SmartSelect-draaiknop"""
    def prof(x):
        w = sm((x + .34) / .12) * (1 - sm((x - .20) / .22)); b = .075 * w; e = .02 * sm((abs(x) - .95) / .2)
        return [(yw - .03, 1.89), (4.70, 1.945), (4.54, 1.945), (4.47 - b - e, 1.935), (4.455 - b - e, 1.905), (4.40 - b - e, 1.885), (4.385 - b - e, 1.86), (4.385 - b - e, 1.80), (4.40 - b - e, 1.765), (4.375 - b - e, 1.745), (4.40 - b * .8, 1.66), (4.58, 1.43), (yw - .06, 1.40)]
    sweep(q, [(x, prof(x)) for x in XS], lambda i, j: INT_D if j < 5 else ALU if j == 5 else INT_L if j > 8 else INT_D)
    q.box((.45, .20, .014), (-.62, 4.60, 2.098), INT_D, bevel=.006); digital(q, -.62, 4.548, 2.005, .345, 11, .024, BLACK, None, .012); [q.box((.014, .17, .17), (-.62 + s * .215, 4.61, 2.01), INT_D, bevel=.006) for s in (-1, 1)]
    P = Panel(q, -.150, 4.440, 2.002, -21, 11); P.screen(.03, 0, .290, .113, NAV, 0, .022, .012); P.plate([(a + .03, b) for a, b in rr(.30, .13, .02)], INT_D, -.10, -.02); q.box((.36, .13, .012), (-.135, 4.50, 2.092), INT_D, rot=(0, 0, rad(-21)), bevel=.005)
    S = Panel(q, -.04, 4.306, 1.834, -6, 0); S.keys(-.225, 0, 12, .0405, .0385, .030, BLACK, True, .010); K = Panel(q, -.04, 4.300, 1.700, -6, -10); K.plate(rr(.36, .070, .035), BLACK, -.02, .004); [K.knob(u, 0, .025, .026, BLACK, CHROME) for u in (-.125, 0, .125)]; K.keys(-.075, 0, 2, .15, .03, .02, INT_D)
    for x, w in ((-1.02, .20), (.42, .22), (1.0, .22)): Panel(q, x, prof(x)[7][0] - .003, 1.832, 0, 0).vent(0, 0, w, .040, .003, 2, False, BLACK, .018)
    q.box((.92, .008, .006), (.72, prof(.7)[9][0] - .004, 1.746), CHROME, bevel=.002); G = Panel(q, .72, prof(.7)[9][0] + .012, 1.695, 0, -16); G.ring(rr(.66, .075, .012), rr(.652, .067, .010), MATT, -.004, .002); q.box((.74, .19, .010), (.72, 4.62, 1.948), MATT, bevel=.004)
    # SmartSelect: handballensteun met draaischijf
    q.box((.13, .30, .10), (-.225, 4.02, 1.62), INT_D, bevel=.035, seg=3); q.box((.105, .12, .022), (-.225, 3.955, 1.676), LEATHER, bevel=.010, seg=3); q.cyl(.036, .026, (-.225, 4.085, 1.684), CHROME, 'Z', 26, bevel=.004); q.cyl(.031, .004, (-.225, 4.085, 1.698), BLACK, 'Z', 26); [q.box((.026, .012, .006), (-.225 + dx, 4.146, 1.672), BLACK, bevel=.002) for dx in (-.032, 0, .032)]
def dash_volvo(q, c, k, yw):
    """Volvo FH: het dashboard buigt als een cockpit om de bestuurder, scherm in een opstaande vleugel rechts, afgeronde vormen"""
    def prof(x):
        t = min(1, max(0, (x + .30) / .46)); w = sm(t) * (1 - sm((x - .20) / .16)); b = .235 * w; l = .10 * sm((-.88 - x) / .24); up = .060 * sm((x + .34) / .16) * (1 - sm((x - .16) / .14)); p = .03 * sm((x - .28) / .12)
        return [(yw - .03, 1.90), (4.70, 1.955), (4.55, 1.965 + up * .7 - p), (4.44 - b - l, 1.965 + up - p), (4.395 - b - l, 1.935 + up * .8 - p), (4.38 - b - l, 1.86), (4.385 - b - l, 1.78), (4.405 - b - l * .8, 1.70), (4.46 - b * .7 - l * .5, 1.60), (4.58, 1.43), (yw - .06, 1.40)]
    sweep(q, [(x, prof(x)) for x in XS], lambda i, j: INT_D if j < 5 or -.42 < XS[i] < .26 and j < 7 else INT_L); hood(q, -.62, 4.315, 4.60, 1.90, .295, .222, p=2.9, th=.02); digital(q, -.62, 4.388, 1.990, .365, 13, .014, BLACK, None, .03)
    P = Panel(q, -.045, 4.196, 1.915, -30, 7); P.plate([(a, b) for a, b in rr(.34, .30, .045, 8)], INT_D, -.12, .003); P.ring(rr(.346, .306, .048, 8), rr(.334, .294, .042, 8), ALU, -.02, .006); P.screen(0, .052, .195, .117, NAV, .006, .010, .014)
    for s in (-1, 1): P.vent(s * .138, .052, .042, .105, .004, 4, False, BLACK, .018)
    P.keys(-.126, -.034, 8, .036, .031, .022); P.keys(-.126, -.062, 8, .036, .031, .022); [P.knob(u, -.108, .023, .024) for u in (-.105, 0, .105)]; P.keys(-.052, -.108, 2, .105, .026, .018, BLACK)
    for x in (-1.05, 1.03): Panel(q, x, prof(x)[5][0] - .003, 1.865, 12 if x < 0 else 0, 4).vent(0, 0, .105, .085, .004, 4, False, BLACK, .024)
    y1 = prof(.7)[5][0]; q.box((.82, .012, .046), (.74, y1 - .001, 1.862), VCOL, bevel=.005, col=CABIN[k]['acc']); q.box((.82, .014, .005), (.74, y1 - .002, 1.836), ALU, bevel=.002); G = Panel(q, .74, y1 + .006, 1.755, 0, -4); G.ring(rr(.70, .135, .03), rr(.69, .125, .026), MATT, -.004, .002); G.box(0, .044, .10, .014, .010, INT_D); q.box((.76, .22, .016), (.74, 4.61, 1.955), MATT, bevel=.006)
    # I-Shift hendel aan de stoel
    q.box((.07, .16, .05), (-.26, 3.90, 1.66), INT_D, bevel=.015); q.tube([(-.26, 3.92, 1.68), (-.262, 3.93, 1.78), (-.262, 3.925, 1.84)], .011, BLACK, 8); q.box((.045, .05, .075), (-.262, 3.925, 1.865), LEATHER, bevel=.018, seg=3); q.box((.004, .022, .03), (-.2385, 3.925, 1.872), ALU)
def dash_mb(q, c, k, yw):
    """Mercedes Actros: twee grote schermen naast elkaar op een doorlopende golf, rij sneltoetsen, chroomlijn"""
    def prof(x):
        w = sm((x + .36) / .20) * (1 - sm((x - .16) / .30)); b = .115 * w; top = .030 * sm((.10 - x) / .5); e = .03 * sm((abs(x) - .95) / .2); r = .035 * sm((x - .30) / .4)
        return [(yw - .03, 1.90), (4.70, 1.94 + top), (4.55, 1.94 + top - r * .5), (4.45 - b - e, 1.928 + top - r), (4.40 - b - e, 1.895 + top * .6 - r), (4.385 - b - e, 1.85 - r * .4), (4.36 - b - e, 1.785), (4.365 - b - e, 1.74), (4.41 - b * .8, 1.64), (4.58, 1.43), (yw - .06, 1.40)]
    sweep(q, [(x, prof(x)) for x in XS], lambda i, j: INT_D if j < 6 else INT_L)
    sweep(q, [(x, [(prof(x)[6][0] - .002, 1.792), (prof(x)[6][0] - .010, 1.789), (prof(x)[6][0] - .010, 1.782), (prof(x)[6][0] - .002, 1.779)]) for x in XS], CHROME)
    q.box((.47, .19, .014), (-.62, 4.60, 2.104), INT_D, bevel=.006); digital(q, -.62, 4.535, 2.008, .360, 11, .013, BLACK, CHROME, .016); [q.box((.012, .16, .17), (-.62 + s * .222, 4.60, 2.012), INT_D, bevel=.005) for s in (-1, 1)]
    P = Panel(q, -.165, 4.420, 1.998, -22, 9); P.screen(.035, 0, .280, .131, NAV, 0, .013, .016, BLACK, CHROME); P.plate([(a + .035, b) for a, b in rr(.26, .13, .02)], INT_D, -.10, -.02)
    S = Panel(q, -.065, 4.262, 1.868, -13, 14); S.plate(rr(.36, .046, .012), BLACK, -.03, .002); S.keys(-.154, .010, 8, .044, .040, .018, INT_D, True, .008); S.keys(-.154, -.011, 8, .044, .040, .016, INT_D, True, .008)
    K = Panel(q, -.05, 4.250, 1.735, -10, -6); [K.vent(s * .085, .012, .150, .046, .004, 3, False, CHROME, .008) for s in (-1, 1)]; K.keys(-.13, -.036, 7, .0435, .038, .016, BLACK)
    for x in (-1.03, 1.03, .50): Panel(q, x, prof(x)[5][0] - .004, 1.842, 0, 6).vent(0, 0, .150, .056, .003, 3, False, CHROME, .008)
    G = Panel(q, .74, prof(.7)[7][0] + .012, 1.705, 0, -12); G.ring(rr(.66, .10, .02), rr(.652, .092, .018), MATT, -.004, .002); G.box(0, .032, .10, .012, .010, CHROME); q.box((.76, .22, .012), (.74, 4.61, 1.918), MATT, bevel=.004)
    q.cyl(.017, .010, (-.365, 4.352, 1.842), CHROME, 'Y', 20); q.cyl(.014, .012, (-.365, 4.349, 1.842), BLACK, 'Y', 20); [q.cyl(.040, .03, (x, 4.27, 1.60), MATT, 'Z', 18) for x in (-.05, .07)]

# ---------- stuurwielen (vlak XY, +Z naar de bestuurder) ----------
def wheel_(k, st, lux):
    s = M('steer'); br = st['brand']; R = .228; ey = dict(DAF=0, Scania=.0).get(br, 0); flat = .955 if k == 'scania_s' else .99; W = LEATHER if lux or k in ('daf_xgp', 'volvo_fh', 'mb_actros') else BLACK
    def rim(a):
        x, y = R * math.cos(a), R * math.sin(a); y = max(y, -R * flat * (1 - .02 * abs(x) / R)); d = abs((math.degrees(a) % 180) - 28 if math.degrees(a) % 360 < 180 else 99); g = .0165 + .0035 * math.exp(-(d / 14) ** 2) + .0035 * math.exp(-((abs(math.degrees(a) % 360 - 152)) / 14) ** 2); return x, y, g
    rows = []
    for a in np.linspace(0, 2 * math.pi, 49): x, y, g = rim(a); l = math.hypot(x, y); rows.append([(x / l * (l + g * math.cos(b)), y / l * (l + g * math.cos(b)), g * 1.12 * math.sin(b)) for b in np.linspace(0, 2 * math.pi, 11)[:-1]])
    s.grid(rows, W, closed=True)
    def ex(P, z0, z1, mat, col=None, cap=.004):
        P = Polygon(P); P = P.buffer(0); A = list(P.exterior.coords)[:-1]; B = P.buffer(-cap, join_style=1).simplify(.0006)
        if B.is_empty or B.geom_type != 'Polygon': s.extrude(A, z0, z1, mat, col, 'Z'); return
        s.extrude(A, z0, z1 - cap * .6, mat, col, 'Z'); s.extrude(list(B.exterior.coords)[:-1], z1 - cap * .6 - .0002, z1, mat, col, 'Z')
    def bar(a, r0, r1, w0, w1, z0, z1, mat, col=None): ca, sa = math.cos(rad(a)), math.sin(rad(a)); ex([(ca * r0 - sa * w0 / 2, sa * r0 + ca * w0 / 2), (ca * r0 + sa * w0 / 2, sa * r0 - ca * w0 / 2), (ca * r1 + sa * w1 / 2, sa * r1 - ca * w1 / 2), (ca * r1 - sa * w1 / 2, sa * r1 + ca * w1 / 2)], z0, z1, mat, col, .002)
    def pods(x, y, w, h, z, frame=ALU, n=(2, 3)):
        for sg in (-1, 1):
            ex([(sg * x + a, y + b) for a, b in rr(w + .006, h + .006, .010)], z - .012, z - .001, frame); ex([(sg * x + a, y + b) for a, b in rr(w, h, .008)], z - .010, z + .002, BLACK)
            for i in range(n[0]):
                for j in range(n[1]): s.box((w / n[0] * .82, h / n[1] * .76, .003), (sg * x + ((i + .5) / n[0] - .5) * w, y + ((j + .5) / n[1] - .5) * h, z + .003), INT_D, bevel=.001); s.box((w / n[0] * .24, h / n[1] * .14, .0006), (sg * x + ((i + .5) / n[0] - .5) * w, y + ((j + .5) / n[1] - .5) * h, z + .0048), WHITE)
    s.cyl(.045, .12, (0, 0, -.085), BLACK, 'Z', 20)
    if br == 'DAF' and k != 'daf_cf':
        ex([(-.078, .052), (.078, .052), (.070, -.040), (.040, -.062), (-.040, -.062), (-.070, -.040)], -.045, -.008, INT_D, cap=.010); [bar(a, .06, .222, .062, .040, -.030, -.016, INT_D) for a in (4, 176)]; pods(.118, .008, .062, .050, -.012); [bar(a, .050, .222, .024, .020, -.030, -.016, ALU) for a in (-68, -112)]; ex([(-.030, -.075), (.030, -.075), (.042, -.150), (-.042, -.150)], -.034, -.022, INT_D)
        text_(s, 'DAF', .038, (0, -.006, -.0085), CHROME, 'archivo-black')
    elif br == 'DAF':
        ex([(a, b) for a, b in rr(.165, .125, .055, 8)], -.045, -.006, INT_D, cap=.012); [bar(a, .06, .222, .050, .036, -.030, -.014, INT_D) for a in (8, 172, -48, -132)]; pods(.128, .017, .046, .034, -.010, BLACK, (2, 2)); text_(s, 'DAF', .034, (0, -.002, -.0065), CHROME, 'archivo-black')
    elif br == 'Scania':
        ex([(-.070, .046), (0, .054), (.070, .046), (.066, -.018), (.034, -.056), (0, -.066), (-.034, -.056), (-.066, -.018)], -.045, -.006, LEATHER if lux else INT_D, cap=.010); [bar(a, .055, .222, .058, .036, -.030, -.015, INT_D) for a in (6, 174)]; pods(.118, .014, .058, .046, -.011, CHROME if lux else ALU)
        ex([(-.036, -.055), (-.026, -.052), (-.020, -.150), (-.034, -.212), (-.050, -.208), (-.036, -.150)], -.030, -.012, CHROME if lux else ALU); ex([(.036, -.055), (.050, -.208), (.034, -.212), (.020, -.150), (.026, -.052), (.036, -.150)][::-1] if False else [(-x, y) for x, y in [(-.036, -.055), (-.026, -.052), (-.020, -.150), (-.034, -.212), (-.050, -.208), (-.036, -.150)]], -.030, -.012, CHROME if lux else ALU); ex([(-.024, -.06), (.024, -.06), (.030, -.206), (-.030, -.206)], -.032, -.018, INT_D)
        s.cyl(.0235, .003, (0, .012, -.0050), CHROME, 'Z', 28); s.cyl(.0205, .001, (0, .012, -.0030), VCOL, 'Z', 28, col=(.01, .035, .16)); ex([(0, .029), (.007, .020), (.012, .012), (.006, .002), (0, -.004), (-.006, .002), (-.012, .012), (-.007, .020)], -.0030, -.0016, VCOL, (.55, .015, .012), .001); text_(s, 'V8' if lux else 'SCANIA', .017 if lux else .0115, (0, -.036, -.0055), CHROME, 'krona-one')
        if lux:
            for a0 in range(0, 360, 6): x, y, g = rim(rad(a0)); s.box((.0012, .008, .0012), (x * .925, y * .925, .006), VCOL, rot=(0, 0, rad(a0)), col=(.45, .01, .01))
    elif br == 'MAN':
        ex([(-.082, .050), (.082, .050), (.076, -.044), (.052, -.060), (-.052, -.060), (-.076, -.044)], -.045, -.006, INT_D, cap=.008); [bar(a, .07, .222, .068, .044, -.030, -.016, INT_D) for a in (2, 178)]; pods(.126, .003, .058, .058, -.011, CHROME, (2, 4)); ex([(-.058, -.056), (.058, -.056), (.046, -.206), (-.046, -.206)], -.034, -.020, INT_D); ex([(-.046, -.080), (-.038, -.080), (-.030, -.204), (-.038, -.204)], -.022, -.013, CHROME); ex([(.038, -.080), (.046, -.080), (.038, -.204), (.030, -.204)], -.022, -.013, CHROME)
        text_(s, 'MAN', .026, (0, -.018, -.0065), CHROME, 'michroma'); s.tube([(.046 * math.cos(a), -.002 + .034 * math.sin(a), -.0045) for a in np.linspace(rad(18), rad(162), 18)], .0016, CHROME, 6)
    elif br == 'Volvo':
        ex([(.074 * math.cos(a) * (1 + .06 * math.cos(3 * a + math.pi / 2)), -.004 + .062 * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 37)[:-1]], -.045, -.004, INT_D, cap=.012); [bar(a, .055, .222, .052, .034, -.030, -.015, INT_D) for a in (5, 175)]; pods(.120, .010, .054, .042, -.011); [bar(a, .045, .222, .034, .026, -.030, -.015, ALU) for a in (-58, -122)]
        A = np.linspace(0, 2 * math.pi, 29)[:-1]; ex([(.021 * math.cos(a), .001 + .021 * math.sin(a)) for a in A], -.0048, -.0020, CHROME, cap=.001); ex([(.0160 * math.cos(a), .001 + .0160 * math.sin(a)) for a in A], -.0025, -.0014, VCOL, (.012, .02, .06), .0005); bar2 = [(-.0285, -.0195), (.0285, .0205)]; s.box((.070, .0068, .0022), (0, .001, -.0008), CHROME, rot=(0, 0, rad(35))); text_(s, 'VOLVO', .0085, (0, .001, .0004), VCOL, 'libre-baskerville', (.01, .02, .06), rad(35) * 0)
    else:  # Mercedes
        A = np.linspace(0, 2 * math.pi, 41)[:-1]; ex([(.068 * math.cos(a), -.002 + .060 * math.sin(a)) for a in A], -.045, -.005, INT_D, cap=.012); [bar(a, .055, .222, .056, .036, -.030, -.015, INT_D) for a in (4, 176)]; pods(.118, .008, .056, .046, -.011, CHROME, (2, 3)); ex([(-.052, -.052), (.052, -.052), (.034, -.208), (-.034, -.208)], -.032, -.017, CHROME); ex([(-.040, -.066), (.040, -.066), (.026, -.196), (-.026, -.196)], -.020, -.0145, INT_D)
        s.lathe([(.0262, -.0045), (.0262, -.001), (.0228, -.001), (.0228, -.0045)], (0, 0, 0), CHROME, 36, 'Z', close=True)
        for a in (90, 210, 330): ca, sa = math.cos(rad(a)), math.sin(rad(a)); s.poly([(ca * .0238, sa * .0238, -.0020), (-sa * .0042 + ca * .0024, ca * .0042 + sa * .0024, -.0020), (0, 0, .0004)][::1], CHROME); s.poly([(ca * .0238, sa * .0238, -.0020), (0, 0, .0004), (sa * .0042 + ca * .0024, -ca * .0042 + sa * .0024, -.0020)], CHROME)
    return s
def text_(m, s, size, loc, mat, font, col=None, rz=0.):
    f = bpy.data.fonts.load(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fonts', [x for x in os.listdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fonts')) if x.startswith(font)][0]), check_existing=False); t = bpy.data.curves.new('t', 'FONT'); t.body = s; t.size = size; t.font = f; t.align_x = 'CENTER'; t.align_y = 'CENTER'; t.extrude = .0008; t.resolution_u = 3
    o = bpy.data.objects.new('t', t); bpy.context.scene.collection.objects.link(o); bpy.context.view_layer.update(); me = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); b = bmesh.new(); b.from_mesh(me); bpy.data.objects.remove(o); m._add(b, mat, Matrix.Translation(loc) @ Matrix.Rotation(rz, 4, 'Z'), col)

# ---------- stoelen, deuren, plafondconsole ----------
def seats(q, k, lux):
    C = CABIN[k]; pip = C['acc'] if k in ('scania_s', 'daf_xgp', 'mb_actros') else None; two = {'daf_xgp': INT_D, 'man_tgx': INT_L, 'volvo_fh': INT_D, 'mb_actros': INT_L}.get(k)
    for x in (-.62, .68):
        S = LEATHER; B = two or INT_D; q.box((.32, .42, .20), (x, 3.62, 1.49), BLACK, bevel=.03); q.box((.36, .46, .05), (x, 3.64, 1.61), INT_D, bevel=.02); q.box((.52, .54, .13), (x, 3.66, 1.70), S, bevel=.05, seg=3)
        q.box((.33, .44, .03), (x, 3.68, 1.765), S, bevel=.014, seg=3); q.box((.50, .13, .66), (x, 3.36, 2.06), S, rot=(.14, 0, 0), bevel=.055, seg=3)
        for i in range(4): q.box((.30, .03, .118), (x, 3.436 - .0185 * i, 1.86 + .132 * i), S, rot=(.14, 0, 0), bevel=.013, seg=3)
        q.box((.29, .11, .19), (x, 3.285, 2.50), S, rot=(.14, 0, 0), bevel=.045, seg=3)
        for d in (-.245, .245):
            q.box((.085, .52, .10), (x + d, 3.66, 1.775), B, bevel=.036, seg=3); q.box((.085, .13, .54), (x + d * .93, 3.405, 2.05), B, rot=(.14, 0, 0), bevel=.036, seg=3)
            if pip: q.tube([(x + d * .80, 3.92 - t * .50 if t < 1 else 3.50 - (t - 1) * .10, 1.806 + (0 if t < 1 else (t - 1) * .50)) for t in np.linspace(0, 1.95, 16)], .0042, VCOL, 5, col=pip)
        q.box((.055, .34, .05), (x + .31 * (1 if x < 0 else -1), 3.60, 1.975), S, bevel=.02); q.tube([(x - .22, 3.30, 2.34), (x - .05, 3.47, 2.02), (x + .20, 3.52, 1.80)], .014, BLACK, 6)
        q.box((.05, .02, .075), (x + .27, 3.56, 1.74), VCOL, col=(.45, .01, .01), bevel=.006)
def doors(q, k, lux):
    C = CABIN[k]; T = VCOL if C['trim'] in ('hout', 'v8') else ALU; tc = C['acc'] if C['trim'] == 'hout' else (.05, .05, .053) if C['trim'] == 'v8' else None
    for sg in (1, -1):
        q.box((.05, 1.35, .52), (sg * 1.19, 3.95, 1.63), INT_L, bevel=.02); q.box((.055, 1.30, .10), (sg * 1.185, 3.95, 1.895), INT_D, bevel=.02); q.box((.10, .66, .055), (sg * 1.145, 3.93, 1.775), LEATHER, bevel=.022, seg=3); q.box((.058, .92, .024), (sg * 1.184, 3.98, 1.842), T, bevel=.006, col=tc)
        q.box((.030, .16, .030), (sg * 1.142, 4.30, 1.845), CHROME, bevel=.008); q.box((.07, .74, .15), (sg * 1.170, 3.95, 1.49), INT_D, bevel=.025);
        for i in range(4): q.box((.026, .034, .009), (sg * 1.142, 4.10 + i * .044, 1.806), BLACK, bevel=.003)
        q.cyl(.085, .02, (sg * 1.160, 4.34, 1.62), MATT, 'X', 22)
def roof(q, c, k, dz, hi):
    z = c.gt + (.17 if hi else .06); y = 4.38
    if hi:
        q.box((2.2, .5, .20), (0, y, z), INT_L, bevel=.03); [q.box((.006, .012, .13), (x, y - .247, z + .01), MATT) for x in (-.36, .36)]; [q.box((.12, .012, .014), (x, y - .252, z + .045), ALU, bevel=.003) for x in (-.70, 0, .70)]
    # tachograaf, 27MC en binnenverlichting
    P = Panel(q, -.62, (y - .255) if hi else 4.50, z - .115 + (0 if hi else .02), 0, -22); P.plate(rr(.42, .085, .012), INT_D, -.05, .004); P.plate([(a - .10, b) for a, b in rr(.182, .052, .004)], BLACK, 0, .010); P.box(-.135, .006, .075, .024, .001, VCOL, .010, 0, (.25, .42, .30)); P.keys(-.075, .008, 3, .022, .016, .012, INT_D, False, .003); P.box(-.10, -.018, .15, .003, .001, MATT, .010, 0)
    P.plate([(a + .105, b) for a, b in rr(.170, .052, .004)], BLACK, 0, .010); P.knob(.045, 0, .013, .024); P.box(.105, .004, .060, .022, .001, VCOL, .010, 0, (.85, .34, .03)); P.keys(.150, .0, 2, .022, .016, .020, INT_D, False, .003); q.tube([(-.50 + .012 * math.cos(t * 44), (y - .27) if hi else 4.47, z - .14 - .16 * t + .012 * math.sin(t * 44)) for t in np.linspace(0, 1, 70)], .0035, BLACK, 4); q.box((.055, .03, .085), (-.50, (y - .27) if hi else 4.47, z - .34), BLACK, bevel=.010)
    for sg in (1, -1): q.box((.52, .018, .17), (sg * .55, 4.56, c.gt - .06), INT_L, rot=(-.5, 0, 0), bevel=.008)
def interior(key, st, c, shell, dz, hi, lux, zm):
    C = CABIN[key]; yw = c.front(1.95)
    for mat, v, r in ((INT_D, C['D'], .62), (INT_L, C['L'], .7), (LEATHER, C['S'], .45 if lux or key in ('daf_xgp', 'volvo_fh') else .85)): b = pmat(mat).node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*v, 1); b.inputs['Roughness'].default_value = r
    q = M('int'); shell(q, c, -.05, 1.38 + dz, INT_L, False, True); q.b.verts.ensure_lookup_table(); n0 = len(q.b.verts)
    q.box((2.36, 2.2, .04), (0, 3.9, 1.37), MATT); flat = key in ('scania_s', 'daf_xgp', 'volvo_fh', 'mb_actros')
    if not flat: q.box((.62, 1.5, .12), (0, 3.95, 1.42), INT_D, bevel=.03)
    dict(daf=dash_daf, cf=dash_cf, scania=dash_scania, man=dash_man, volvo=dash_volvo, mb=dash_mb)[C['dash']](q, c, key, yw); doors(q, key, lux); seats(q, key, lux)
    # hendels, stuurkolom, pedalen, koffie
    for sg, n in ((1, 2 if st['brand'] in ('MAN', 'Mercedes-Benz', 'Scania') else 1), (-1, 1)):
        for i in range(n): q.tube([(-.62 + sg * .05, 4.27, 1.835 - i * .035), (-.62 + sg * .16, 4.235, 1.850 - i * .04), (-.62 + sg * .235, 4.225, 1.862 - i * .045)], .0085, BLACK, 8, r_end=.011); q.box((.045, .014, .020), (-.62 + sg * .235, 4.225, 1.862 - i * .045), INT_D, bevel=.005)
    q.box((.14, .30, .11), (-.62, 4.33, 1.775), INT_D, rot=(.45, 0, 0), bevel=.035, seg=3); q.tube([(-.62, 4.42, 1.76), (-.62, 4.62, 1.42)], .045, BLACK, 12)
    for x, w, z in ((-.44, .07, 1.50), (-.58, .09, 1.50)): q.box((w, .02, .14), (x, 4.56, z), RUBBER, rot=(-.55, 0, 0), bevel=.006); q.tube([(x, 4.57, z + .03), (x, 4.68, z + .16)], .010, CHASSIS, 6)
    q.cyl(.036, .10, (.09 if key != 'man_tgx' else .30, 4.23 if key != 'daf_xf' and key != 'daf_xgp' else 4.33, 1.64), VCOL, 'Z', 16, r2=.043, col=(.72, .72, .70)); q.box((.27, .15, .026), (.50, 4.585, 1.962), VCOL, rot=(0, 0, .12), bevel=.010, col=(.80, .26, .015)); q.box((.272, .028, .028), (.50, 4.585, 1.9622), REFL, rot=(0, 0, .12), bevel=.008)
    if key == 'man_tgx': q.box((.24, .20, .035), (.30, 4.26, 1.572), INT_D, bevel=.012)
    q.b.verts.ensure_lookup_table()
    for v in q.b.verts[n0:]: v.co.z += dz
    if hi: q.box((2.2, .52, .16), (0, c.yb + .36, 1.92), LEATHER, bevel=.05); q.box((2.2, .5, .5), (0, c.yb + .35, 1.6), INT_D); q.box((2.16, .02, .30), (0, c.yb + .10, 2.18), INT_L, bevel=.01)
    roof(q, c, key, dz, hi)
    q.b.verts.ensure_lookup_table()
    if hasattr(c, 'klem'):                                           # niets mag door de ronde hoeken steken
        vs = q.b.verts[n0:]
        for v, p in zip(vs, c.klem(np.array([v.co[:] for v in vs])).tolist()): v.co = p
    else:
      for v in q.b.verts:
        p = v.co; hw = c.hwz(p.z) - .05; x = min(abs(p.x), hw - .002); e = max(0, x - (c.hw - c.rf)); r = c.rf - .05
        y = c.front(p.z) - .05 - c.bul * (min(x, c.hw - c.rf) / c.hw) ** 2 - (r - math.sqrt(max(0, r * r - min(e, r) ** 2)) if e > 0 else 0); p.y = min(p.y, y); p.x = math.copysign(min(abs(p.x), hw), p.x)
    if st.get('cams'):                                               # schermen van de spiegelcamera's op de raamstijlen
        for sg in (1, -1): x, y = sg * 1.0, 4.36; a = math.degrees(math.atan2(x + .62, y - 3.72)); P = Panel(q, x, y, zm - .02, -a, 0); P.plate([(u * 1., v) for u, v in rr(.19, .37, .02)], BLACK, -.028, 0); P.poly([(-.082, -.170), (.082, -.170), (.082, .170), (-.082, .170)], MIRROR, .001, [(0, 0), (1, 0), (1, 1), (0, 1)])
    s = wheel_(key, st, lux); so = s.object(30); so.location = (-.62, 4.095, 1.848 + dz); return q.object(30), so

"""Trekkers met de herkenbare neus van echte merken, zelf gemodelleerd op de echte hoofdmaten.
python truck.py <model> <map> [0123]  -> voorbeeldrenders"""
from lib import *
import shapely
from shapely.geometry import Polygon, Point, box as sbox, LineString
from shapely import affinity
AX_F, AX_R = 3.7, 0.          # voor- en achteras; oorsprong = grond onder de achteras
FONTS = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fonts')
def font(n):
    for f in bpy.data.fonts:
        if n in f.filepath: return f
    return bpy.data.fonts.load(os.path.join(FONTS, [x for x in os.listdir(FONTS) if x.startswith(n)][0]))
def sym(P): return Polygon(P + [(-u, z) for u, z in reversed(P)])
def pchip(X, Y, x):
    X, Y = np.asarray(X, float), np.asarray(Y, float); h = np.diff(X); d = np.diff(Y) / h; m = np.zeros(len(X)); m[0], m[-1] = d[0], d[-1]
    for i in range(1, len(X) - 1):
        if d[i - 1] * d[i] > 0: w1, w2 = 2 * h[i] + h[i - 1], h[i] + 2 * h[i - 1]; m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i])
    x = min(max(x, X[0]), X[-1]); i = min(max(int(np.searchsorted(X, x)) - 1, 0), len(X) - 2); t = (x - X[i]) / h[i]
    return float((1 + 2 * t) * (1 - t) ** 2 * Y[i] + t * (1 - t) ** 2 * h[i] * m[i] + t * t * (3 - 2 * t) * Y[i + 1] + t * t * (t - 1) * h[i] * m[i + 1])
class Cab:
    """Cabineschil: het voorvlak volgt een zijprofiel, met bolling en ronde hoeken. Alles op de neus wordt over dit oppervlak gelegd."""
    def __init__(s, st):
        s.__dict__.update(dict(yf=5.04, hw=1.25, rf=.3, bul=.10, top=3.7, yb=2.74, gb=1.94, gt=2.86, wrap=.36, prof=None), **st); s.cache = {}
    def front(s, z):
        k = round(z, 4)
        if k not in s.cache: s.cache[k] = s.yf + pchip([p[0] for p in s.prof], [p[1] for p in s.prof], z)
        return s.cache[k]
    def hwz(s, z): return s.hw - max(0, z - 2.0) * .028 - max(0, .5 - z) * .12
    def pt(s, u, z, off=0.):
        sg = 1 if u >= 0 else -1; u = abs(u); hw = s.hwz(z); rf = s.rf; L = hw - rf; yf = s.front(z); b = s.bul * (L / hw) ** 2
        if u <= L: x, y = u, yf - s.bul * (u / hw) ** 2; n = Vector((2 * s.bul * u / hw ** 2, 1, 0)).normalized()
        elif u <= L + rf * math.pi / 2: a = (u - L) / rf; x, y = L + rf * math.sin(a), yf - b - rf + rf * math.cos(a); n = Vector((math.sin(a), math.cos(a), 0))
        else: x, y = hw, yf - b - rf - (u - L - rf * math.pi / 2); n = Vector((1, 0, 0))
        return Vector((sg * (x + n.x * off), y + n.y * off, z))
    def nrm(s, u, z): return (s.pt(u, z, 1.) - s.pt(u, z, 0.))
    def ue(s, z=1.): return s.hwz(z) - s.rf + s.rf * math.pi / 2
    def uy(s, y, z):
        hw = s.hwz(z); L = hw - s.rf; return L + s.rf * math.pi / 2 + (s.front(z) - s.bul * (L / hw) ** 2 - s.rf - y)
    def shape(s, m, poly, mat, o1=.012, o0=-.004, step=.05, mir=False, swap=None, col=None, wall=None):
        """veelhoek in (u,z) als opliggend deel met dikte op de gebogen neus"""
        P0 = poly if hasattr(poly, 'geom_type') else Polygon(poly); P0 = P0 if P0.is_valid else P0.buffer(0); out = []
        for sg in ((1, -1) if mir else (1,)):
            mt = swap.get(mat, mat) if (swap and sg < 0) else mat
            for g in shapely.get_parts(P0 if sg > 0 else affinity.scale(P0, -1, 1, origin=(0, 0))):
                if g.geom_type != 'Polygon' or g.area < 1e-6: continue
                a, _, b, _ = g.bounds; k0, k1 = math.floor(a / step), math.ceil(b / step)
                for k in range(k0, k1):
                    for h in shapely.get_parts(g.intersection(sbox(k * step, -9, (k + 1) * step, 9))):
                        if h.geom_type != 'Polygon' or h.area < 1e-8: continue
                        for tr in shapely.get_parts(shapely.constrained_delaunay_triangles(h)):
                            q = list(tr.exterior.coords)[:3]; p = [s.pt(u, z, o1) for u, z in q]; n = (p[1] - p[0]).cross(p[2] - p[0])
                            if n.length < 1e-10: continue
                            if n.dot(s.nrm(q[0][0], q[0][1])) < 0: p.reverse()
                            out.append(m.b.faces.new([m.b.verts.new(v) for v in p])); m._f(out[-1:], mt, col)
                for ring in [g.exterior] + list(g.interiors):
                    r = list(shapely.segmentize(ring, step).coords); ccw = ring.is_ccw == (ring is g.exterior)
                    for q0, q1 in zip(r, r[1:]):
                        A, B, C, D = s.pt(*q0, o1), s.pt(*q1, o1), s.pt(*q1, o0), s.pt(*q0, o0); f = [A, D, C, B]
                        if not ring.is_ccw: f.reverse()
                        if ring is not g.exterior and False: f.reverse()
                        out.append(m.b.faces.new([m.b.verts.new(v) for v in f])); m._f(out[-1:], mt if wall is None else wall, col)
        return out
    def letters(s, m, txt, size, u, z, mat, fnt, off=.02, depth=.012, wide=1., space=1.05, side=0, y=0., col=None):
        cu = bpy.data.curves.new('t', 'FONT'); cu.body = txt; cu.font = font(fnt); cu.size = size; cu.align_x = 'CENTER'; cu.align_y = 'CENTER'; cu.extrude = depth / 2; cu.resolution_u = 3; cu.space_character = space; o = bpy.data.objects.new('t', cu); bpy.context.scene.collection.objects.link(o)
        bpy.context.view_layer.update(); me = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); V = [v.co.copy() for v in me.vertices]; h = (min(v.y for v in V) + max(v.y for v in V)) / 2; out = []
        def mp(v):
            if side: return Vector((side * (s.hwz(z) + off + v.z), y + side * v.x * wide, z + v.y - h))
            return s.pt(u - v.x * wide, z + v.y - h, off + v.z)
        W = [m.b.verts.new(mp(v)) for v in V]
        for p in me.polygons:
            try: out.append(m.b.faces.new([W[i] for i in p.vertices]))
            except ValueError: pass
        bpy.data.objects.remove(o); return m._f(out, mat, col)
def shell(m, c, off, z0, mat, flip, skipglass=False):
    zs = [z0, 1.3, 1.6, c.gb - .09, c.gb] + [c.gb + (c.gt - c.gb) * k / 5 for k in (1, 2, 3, 4)] + [c.gt, c.gt + .1]; zs = sorted({round(z, 4) for z in zs if z >= z0 - 1e-6 and (z <= c.gb - .08 or z >= c.gb - 1e-6)})
    n = 6 if c.top > 3.2 else 2
    for i in range(1, n + 1): zs.append(c.gt + .1 + (c.top - .1 - c.gt - .1) * i / n)
    fr = [0, .25, .5, .75, 1.]; arc = [.18, c.wrap, .55, .72, .86, 1.]
    def row(z, sh=0., lift=0.):
        P = []; hw = c.hwz(z); L = hw - c.rf
        for f in fr: P.append(c.pt(f * L, z, off - sh))
        for a in arc: P.append(c.pt(L + c.rf * math.pi / 2 * a, z, off - sh))
        yA = P[-1].y - .05; ys = [yA, (yA + 3.32) / 2, 3.32, 3.2, (3.2 + c.yb) / 2, c.yb + .08]
        for y in ys: P.append(Vector((hw + off - sh, y, z)))
        P.append(Vector((hw + off - sh - .03, c.yb + .02 - off + sh, z))); P.append(Vector((hw + off - sh - .1, c.yb - off + sh, z))); P.append(Vector((0, c.yb - off + sh, z)))
        for p in P: p.z += lift
        return P
    rows = [row(z) for z in zs]
    for sh, l in ((.018, .05), (.05, .082), (.11, .1)): rows.append(row(c.top - .1, sh, l))
    last = rows[-1]; rows.append([Vector((p.x * .45, p.y, p.z + .012)) for p in last]); rows.append([Vector((0, p.y, p.z + .016)) for p in last])
    ig0, ig1 = zs.index(round(c.gb, 4)), zs.index(round(c.gt, 4)); jw = len(fr) + 1; ja = len(fr) + len(arc)
    def mt(i, j):
        if ig0 <= i < ig1 and (j < jw or ja <= j < ja + 2): return None if skipglass else GLASS
        if not skipglass and c.pillar and ig0 <= i < ig1 and jw <= j < ja: return BLACK
        return mat
    out, V = m.grid(rows, mt, flip=not flip)
    ws = [f for (i, j), f in out.items() if f[m.mat] == GLASS and j < jw]; sd = [f for (i, j), f in out.items() if f[m.mat] == GLASS and j >= ja]
    al = list(out.values()); al2 = m.mirror(al); idx = {id(f): k for k, f in enumerate(al)}; ws2 = [al2[idx[id(f)]] for f in ws]; sd2 = [al2[idx[id(f)]] for f in sd]
    if not skipglass:
        bmesh.ops.remove_doubles(m.b, verts=list({v for f in al + al2 for v in f.verts}), dist=2e-4)
        m.inset([f for f in ws + ws2 if f.is_valid], .03, -.010, BLACK); m.inset(sd, .03, -.012, BLACK); m.inset(sd2, .03, -.012, BLACK)

def wheel(m, x, y=0, z=0, r=.505, w=.3, side=1, dual=False, rim=ALU, seg=36, det=True):
    """side=+1: buitenkant naar +x"""
    a, W = side, w / 2
    def L(prof, mats, **k): m.lathe([(q, a * p) for q, p in prof][::a], (x, y, z), mats if isinstance(mats, int) else mats[::a], seg, 'X', cap=False, **k)
    tw = [0] + ([-.34] if dual else [])
    for o in tw:
        L([(r * .60, o + W * .72), (r * .66, o + W * .93), (r * .80, o + W), (r * .93, o + W * .92), (r * .985, o + W * .8), (r, o + W * .62), (r, o + W * .3), (r - .012, o + W * .27), (r - .012, o + W * .2), (r, o + W * .17), (r, o - W * .17), (r - .012, o - W * .2), (r - .012, o - W * .27), (r, o - W * .3), (r, o - W * .62), (r * .985, o - W * .8), (r * .93, o - W * .92), (r * .8, o - W), (r * .66, o - W * .93), (r * .6, o - W * .72)], RUBBER)
    if dual: # diepe velg buiten
        L([(r * .60, W * .74), (r * .565, W * .8), (r * .55, W * .6), (r * .53, -W * .5), (r * .40, -W * .62), (r * .30, -W * .55), (r * .29, W * .35), (r * .2, W * .5), (.001, W * .52)], rim)
        rb, xb = r * .35, -W * .5
    else:
        L([(r * .60, W * .74), (r * .565, W * .82), (r * .55, W * .62), (r * .52, W * .3), (r * .44, W * .62), (r * .32, W * .78), (r * .27, W * .72), (r * .25, W * 1.02), (r * .14, W * 1.14), (.001, W * 1.16)], rim)
        rb, xb = r * .345, W * .8
    if det:
        for k in range(10): t = 2 * math.pi * k / 10; m.cyl(.016, .045, (x + a * xb, y + math.cos(t) * rb, z + math.sin(t) * rb), CHROME, 'X', 6)
        for k in range(10): t = 2 * math.pi * (k + .5) / 10; m.cyl(.028, .012, (x + a * (xb - .004), y + math.cos(t) * r * .455, z + math.sin(t) * r * .455), BLACK, 'X', 10)
def arch(m, y, z, R, x0, x1, a0, a1, mat, th=.02, n=16, lip=.05):
    """spatbord (boog in graden, 0 = vooruit) aan beide kanten"""
    for sg in (1, -1):
        rows = []
        for i in range(n + 1):
            a = math.radians(a0 + (a1 - a0) * i / n); c, s_ = math.cos(a), math.sin(a)
            rows.append([(sg * x0, y + c * R, z + s_ * R), (sg * x1, y + c * R, z + s_ * R), (sg * x1, y + c * (R - lip), z + s_ * (R - lip)), (sg * (x1 - th), y + c * (R - lip), z + s_ * (R - lip)), (sg * (x1 - th), y + c * (R - th), z + s_ * (R - th)), (sg * x0, y + c * (R - th), z + s_ * (R - th))])
        m.grid(rows, mat, closed=True, flip=sg < 0)
def text(m, s, size, loc, mat, depth=.012, rot=(math.pi / 2, 0, math.pi), font=None):
    cu = bpy.data.curves.new('t', 'FONT'); cu.body = s; cu.size = size; cu.align_x = 'CENTER'; cu.align_y = 'CENTER'; cu.extrude = depth / 2; cu.resolution_u = 3; cu.space_character = 1.12; o = bpy.data.objects.new('t', cu); bpy.context.scene.collection.objects.link(o)
    bpy.context.view_layer.update(); me = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); t = bmesh.new(); t.from_mesh(me); mx = Matrix.Translation(loc) @ Matrix.Rotation(rot[2], 4, 'Z') @ Matrix.Rotation(rot[1], 4, 'Y') @ Matrix.Rotation(rot[0], 4, 'X'); m._add(t, mat, mx); bpy.data.objects.remove(o)
def lamp_rear(m, y, z=.78, x=.98):
    for sg in (1, -1):
        m.box((.42, .07, .15), (sg * x, y, z), BLACK, bevel=.015); L = sg * 1
        for dx, w, mt in ((-.13, .1, REVERSE), (-.02, .1, TAIL), (.11, .13, IND_R if sg > 0 else IND_L)): m.box((w, .02, .105), (sg * (x + dx), y - .036, z), mt, bevel=.008)

SW = {IND_R: IND_L}
def bars(c, m, poly, z0, z1, n, mat, fill=.45, o=.03, step=.05, col=None):
    """horizontale lamellen binnen een grillevorm"""
    P = Polygon(poly) if isinstance(poly, list) else poly; P = P.buffer(-.012, join_style=2)
    for i in range(n): h = (z1 - z0) / n; c.shape(m, P.intersection(sbox(-2, z0 + i * h + h * (1 - fill), 2, z0 + (i + 1) * h)), mat, o, .004, step, col=col)
def ring(P, w): P = Polygon(P) if isinstance(P, list) else P; return P.difference(P.buffer(-w, join_style=2))
def lamp(c, m, P, proj, drl, ind=None, housing=BLACK, o=.010):
    """koplamp: glazen huis, projectorlenzen, dagrijlicht, richtingaanwijzer (rechts, links gespiegeld)"""
    c.shape(m, P, housing, o, mir=True, step=.035)
    for u, z, r in proj:
        for sg in (1, -1):
            p = c.pt(sg * u, z, o); n = c.nrm(sg * u, z); a = math.atan2(-n.x, n.y); t = bmesh.new(); bmesh.ops.create_uvsphere(t, u_segments=18, v_segments=8, radius=r); m._add(t, HEAD, Matrix.Translation(p) @ Matrix.Rotation(a, 4, 'Z') @ Matrix.Diagonal((1, .22, 1, 1)))
            m.lathe([(r * 1.0, .0), (r * 1.16, .008), (r * 1.2, .0)], (p.x, p.y, p.z), CHROME, 20, 'Y', cap=False)
    for d in drl: c.shape(m, d if hasattr(d, 'geom_type') else Polygon(d), DRL, o + .007, o - .002, mir=True, step=.03)
    if ind is not None: c.shape(m, ind, IND_R, o + .005, o - .002, mir=True, swap=SW, step=.03)
def strip(P, w): return LineString(P).buffer(w / 2, cap_style=2, join_style=2)
def daf_letters(c, m, size, z, off=.03): c.letters(m, 'DAF', size, 0, z, CHROME, 'archivo-black', off, .02, 1.28, 1.02)
def f_daf_cf(c, m, o):
    c.shape(m, sym([(0, 1.90), (.98, 1.90), (1.0, 1.80), (0, 1.80)]), BLACK, .008); G = sym([(0, 1.76), (.80, 1.76), (.90, 1.62), (.76, 1.20), (0, 1.20)]); c.shape(m, G, GRILLE, .012); bars(c, m, G, 1.22, 1.62, 4, BLACK, .5, .032); c.shape(m, ring(G, .02), METAL, .026); daf_letters(c, m, .15, 1.69, .024)
    B = sym([(0, 1.12), (.80, 1.12), (.74, .84), (0, .84)]); c.shape(m, B, GRILLE, .012); bars(c, m, B, .85, 1.10, 2, BLACK, .5, .03); c.shape(m, sym([(0, .62), (.62, .62), (.56, .42), (0, .42)]), GRILLE, .012)
    U = c.ue(); lamp(c, m, [(.74, .98), (U, 1.0), (U + .02, .70), (.86, .66)], [(.90, .83, .068), (1.07, .85, .068)], [strip([(.80, .965), (U - .04, .98)], .018)], [(1.17, .95), (U, .97), (U + .01, .73), (1.17, .72)])
def f_daf_xf(c, m, o):
    c.shape(m, sym([(0, 1.90), (1.0, 1.90), (1.04, 1.815), (0, 1.815)]), BLACK, .008); G = sym([(0, 1.795), (.90, 1.795), (1.0, 1.62), (.80, 1.19), (0, 1.19)]); c.shape(m, G, GRILLE, .012); bars(c, m, G.intersection(sbox(-2, 0, 2, 1.63)), 1.20, 1.63, 5, ALU, .42, .034); c.shape(m, ring(G, .024).difference(sbox(-.6, 1.0, .6, 1.3)), CHROME, .034); c.shape(m, sym([(0, 1.77), (.30, 1.77), (.27, 1.62), (0, 1.62)]), BLACK, .03); daf_letters(c, m, .165, 1.697, .04)
    B = sym([(0, 1.12), (.82, 1.12), (.76, .82), (0, .82)]); c.shape(m, B, GRILLE, .012); bars(c, m, B, .83, 1.10, 3, BLACK, .5, .03); c.shape(m, sym([(0, .60), (.66, .60), (.58, .40), (0, .40)]), GRILLE, .012)
    U = c.ue(); lamp(c, m, [(.72, 1.0), (U + .02, 1.05), (U + .05, .70), (.92, .62), (.82, .70)], [(.90, .86, .07), (1.07, .875, .07)], [strip([(.755, .975), (.85, .72), (.94, .655), (U, .715)], .020)], [(1.17, .99), (U + .01, 1.02), (U + .03, .76), (1.17, .74)])
def f_daf_xg(c, m, o):
    c.shape(m, sym([(0, 1.735), (1.12, 1.735), (1.16, 1.66), (0, 1.66)]), BLACK, .006); G = sym([(0, 1.64), (.99, 1.64), (.97, 1.44), (0, 1.44)]); c.shape(m, G, BLACK, .014); c.shape(m, sym([(0, 1.452), (.965, 1.452), (.955, 1.425), (0, 1.425)]), CHROME, .03); daf_letters(c, m, .165, 1.545, .024)
    L = sym([(0, 1.41), (.95, 1.41), (.80, .93), (0, .93)]); c.shape(m, L, GRILLE, .010); bars(c, m, L, .94, 1.40, 5, BLACK, .56, .032); c.shape(m, strip([(.965, 1.41), (.815, .93)], .026), CHROME, .034, mir=True); c.letters(m, 'XG+', .075, -.70, 1.335, CHROME, 'michroma', .036, .008)
    U = c.ue(); lamp(c, m, [(.87, 1.12), (U + .06, 1.20), (U + .10, .93), (.90, .90), (.84, .97)], [(1.00, 1.01, .052), (1.13, 1.03, .052)], [strip([(.90, 1.095), (U + .035, 1.17), (U + .07, .95)], .022), strip([(.90, .93), (1.2, .955)], .012)], [(1.21, 1.11), (U + .015, 1.13), (U + .035, .985), (1.21, .975)])
    c.shape(m, sym([(0, .66), (.86, .66), (.76, .40), (0, .40)]), GRILLE, .012); bars(c, m, sym([(0, .60), (.80, .60), (.74, .41), (0, .41)]), .41, .60, 2, BLACK, .4, .03); c.shape(m, [(1.02, .62), (1.24, .64), (1.24, .50), (1.0, .50)], BLACK, .012, mir=True); c.shape(m, [(1.05, .60), (1.20, .61), (1.20, .53), (1.04, .53)], HEAD, .018, mir=True)
    c.shape(m, strip([(U + .17, 1.62), (U + .17, 1.24)], .035), BLACK, .008, mir=True)
def griffin(c, m, z, r=.062):
    c.shape(m, Point(0, z).buffer(r * 1.2, 24).difference(Point(0, z).buffer(r, 24)), CHROME, .046); c.shape(m, Point(0, z).buffer(r, 24), VCOL, .040, col=(.01, .02, .12)); c.shape(m, Polygon([(.032, z - .03), (.02, z + .015), (.035, z + .03), (.01, z + .035), (.0, z + .05), (-.012, z + .035), (-.035, z + .028), (-.02, z + .01), (-.028, z - .03), (0, z - .042)]), VCOL, .046, col=(.55, .01, .01))
def f_scania(c, m, o):
    v8 = o.get('v8'); t = c.gb - .06; E = CHROME if v8 else BLACK
    c.shape(m, sym([(0, c.gb - .012), (1.02, c.gb - .012), (1.03, c.gb - .055), (0, c.gb - .055)]), BLACK, .006); c.letters(m, 'SCANIA', .125, 0, t - .075, CHROME, 'krona-one', .010, .016, 1.06, 1.22)
    z1, z0 = t - .16, 1.02; G = sym([(0, z1), (1.02, z1), (.97, z1 - .28), (.84, z0), (0, z0)]); c.shape(m, G, GRILLE, .010); n = 5; h = (z1 - z0) / n
    for i in range(n): # brede sleuven met lamellen in carrosseriekleur ertussen
        zt = z1 - i * h; S = G.buffer(-.02, join_style=2)
        c.shape(m, S.intersection(sbox(-2, zt - h - .018, 2, zt - h + .034)), PAINT if i in (1, 3) or not v8 else BLACK, .044)
        c.shape(m, S.intersection(sbox(-2, zt - h + .034, 2, zt - h + .044)), E, .046)
        for k in (1, 2): c.shape(m, S.intersection(sbox(-2, zt - h + .044 + k * .03, 2, zt - h + .052 + k * .03)), BLACK, .022)
    c.shape(m, ring(G, .016), E, .024); griffin(c, m, z1 - 2 * h + .008)
    if v8: c.letters(m, 'V8', .085, -.70, z1 - .06, CHROME, 'michroma', .034, .012)
    U = c.ue(); lamp(c, m, [(.80, .985), (U + .04, 1.05), (U + .10, .74), (1.02, .64), (.88, .70)], [(.97, .84, .062), (1.12, .855, .062)], [strip([(.825, .965), (.905, .725), (1.03, .668)], .020), strip([(.84, .968), (U + .01, 1.025)], .014)], [(1.21, .985), (U + .03, 1.015), (U + .065, .79), (1.21, .755)])
    c.shape(m, sym([(0, .64), (.80, .64), (.72, .40), (0, .40)]), GRILLE, .012); bars(c, m, sym([(0, .60), (.78, .60), (.72, .41), (0, .41)]), .41, .60, 2, BLACK, .45, .03)
    c.shape(m, [(.98, .56), (1.22, .59), (1.22, .47), (.96, .46)], BLACK, .010, mir=True); c.shape(m, [(1.02, .55), (1.13, .565), (1.13, .485), (1.01, .48)], HEAD, .016, mir=True); c.shape(m, strip([(1.10, z1), (1.06, z1 - .30), (.95, 1.05)], .012), BLACK, .003, mir=True)
LION = [(-.52, .02), (-.50, .13), (-.40, .20), (-.36, .30), (-.24, .33), (-.14, .26), (-.10, .18), (.10, .15), (.28, .19), (.38, .16), (.46, .24), (.56, .30), (.60, .27), (.52, .20), (.46, .08), (.42, -.02), (.48, -.16), (.44, -.30), (.34, -.30), (.36, -.20), (.28, -.08), (.12, -.04), (-.06, -.06), (-.10, -.18), (-.06, -.30), (-.17, -.30), (-.20, -.16), (-.26, -.10), (-.34, -.18), (-.44, -.30), (-.54, -.28), (-.42, -.12), (-.38, .0)]
def f_man(c, m, o):
    c.shape(m, sym([(0, 1.905), (1.02, 1.905), (1.03, 1.845), (0, 1.845)]), BLACK, .006); G = sym([(0, 1.80), (.86, 1.80), (.92, 1.70), (.72, .99), (0, .99)]); c.shape(m, G, GRILLE, .010)
    A = [(u, 1.725 + .075 * math.cos(min(1, abs(u) / .42) * math.pi / 2)) for u in np.linspace(-.42, .42, 15)]; c.shape(m, strip([(-.88, 1.722), *A, (.88, 1.722)], .020), CHROME, .036, step=.03); c.shape(m, affinity.translate(affinity.scale(Polygon(LION), -.17, .17, origin=(0, 0)), 0, 1.744), CHROME, .040, step=.03)
    c.letters(m, 'MAN', .135, 0, 1.625, CHROME, 'archivo-black', .022, .018, 1.45, 1.12); L = G.intersection(sbox(-2, 0, 2, 1.55)); bars(c, m, L, 1.0, 1.55, 6, BLACK, .58, .034)
    for i in range(3): z = 1.0 + (i * 2 + 1) * .0917; c.shape(m, L.buffer(-.02).intersection(sbox(-2, z + .078, 2, z + .088)), CHROME, .038)
    for i in range(4): c.shape(m, [(1.13 + i * .012, 1.60 - i * .1), (1.27 + i * .012, 1.63 - i * .1), (1.27 + i * .012, 1.595 - i * .1), (1.13 + i * .012, 1.565 - i * .1)], BLACK, .010, mir=True)
    c.shape(m, strip([(1.05, 1.76), (.98, 1.45), (.86, 1.04)], .010), BLACK, .003, mir=True)
    U = c.ue(); lamp(c, m, [(.76, .96), (.86, 1.04), (U + .06, 1.13), (U + .10, .84), (1.04, .70), (.84, .74)], [(.95, .87, .062), (1.11, .895, .062)], [strip([(.79, .955), (.875, 1.015), (U + .03, 1.10), (U + .055, .98)], .021)], [(1.21, 1.04), (U + .02, 1.065), (U + .055, .87), (1.21, .835)])
    c.shape(m, sym([(0, .66), (.74, .66), (.92, .54), (.80, .39), (0, .39)]), GRILLE, .012); bars(c, m, sym([(0, .60), (.80, .60), (.76, .40), (0, .40)]), .40, .60, 2, BLACK, .45, .03); c.shape(m, [(1.02, .60), (1.22, .63), (1.20, .50), (1.0, .49)], HEAD, .010, mir=True)
def f_volvo(c, m, o):
    c.shape(m, sym([(0, 1.90), (1.04, 1.90), (1.04, 1.80), (0, 1.80)]), BLACK, .008); c.letters(m, 'VOLVO', .098, 0, 1.848, CHROME, 'zilla-slab', .012, .012, 1.32, 1.25)
    G = sym([(0, 1.77), (.80, 1.77), (.72, 1.20), (0, 1.20)]); c.shape(m, G, GRILLE, .010); bars(c, m, G, 1.21, 1.76, 9, BLACK, .34, .022)
    I = G.buffer(-.012); d = strip([(.80, 1.17), (-.88, 1.80)], .038).intersection(I); hole = Point(0, 1.485).buffer(.118, 28); c.shape(m, d.difference(hole), CHROME, .036); c.shape(m, hole.difference(Point(0, 1.485).buffer(.088, 28)), CHROME, .046); c.shape(m, Point(0, 1.485).buffer(.088, 24), BLACK, .034); c.shape(m, sym([(0, 1.512), (.084, 1.512), (.084, 1.458), (0, 1.458)]), VCOL, .044, col=(.01, .03, .16))
    c.shape(m, Polygon([(-.080, 1.545), (-.165, 1.640), (-.115, 1.640), (-.115, 1.668), (-.205, 1.668), (-.205, 1.578), (-.178, 1.578), (-.178, 1.615), (-.095, 1.530)]), CHROME, .046)
    c.shape(m, ring(G, .018), CHROME if o.get('lux') else BLACK, .026); B = sym([(0, 1.13), (.80, 1.13), (.68, .60), (0, .60)]); c.shape(m, B, GRILLE, .010); bars(c, m, B, .80, 1.12, 4, BLACK, .4, .028)
    U = c.ue(); lamp(c, m, [(.84, 1.20), (.96, 1.16), (U + .02, 1.30), (U + .08, .84), (1.03, .74), (.90, .80)], [(1.02, .93, .064), (1.17, .955, .064)], [strip([(.875, 1.165), (1.015, 1.045), (U + .03, 1.20)], .024), strip([(1.015, 1.055), (1.02, 1.01)], .018)], [(1.26, 1.10), (U + .035, 1.13), (U + .055, .88), (1.26, .86)])
    c.shape(m, sym([(0, .52), (.90, .52), (.82, .38), (0, .38)]), BLACK, .012); c.shape(m, [(1.02, .60), (1.24, .63), (1.23, .50), (1.0, .49)], HEAD, .010, mir=True); c.shape(m, strip([(1.10, 1.78), (.98, 1.30)], .010), BLACK, .003, mir=True)
def f_actros(c, m, o):
    c.shape(m, sym([(0, 1.905), (1.04, 1.905), (1.05, 1.835), (0, 1.835)]), BLACK, .006); G = sym([(0, 1.81), (1.0, 1.81), (.96, 1.62), (.76, 1.05), (0, 1.05)]); c.shape(m, G, GRILLE, .010); n = 4; h = (1.80 - 1.06) / n; S = G.buffer(-.018, join_style=2); star = Point(0, 1.50).buffer(.185, 32)
    for i in range(n):
        z = 1.06 + i * h; V = Polygon([(-1.1, z + .05), (-.24, z + .015), (.24, z + .015), (1.1, z + .05), (1.1, z + h * .86), (.24, z + h * .80), (-.24, z + h * .80), (-1.1, z + h * .86)]); c.shape(m, S.intersection(V).difference(star), BLACK, .036); E = Polygon([(-1.1, z + .05), (-.24, z + .015), (.24, z + .015), (1.1, z + .05), (1.1, z + .064), (.24, z + .029), (-.24, z + .029), (-1.1, z + .064)]); c.shape(m, S.intersection(E).difference(star), CHROME, .044)
    c.shape(m, ring(star, .017), CHROME, .056); c.shape(m, star.buffer(-.017), GRILLE, .030); R, r = .165, .026; c.shape(m, Polygon([(math.cos(math.radians(90 + k * 60)) * (R if k % 2 == 0 else r), 1.50 + math.sin(math.radians(90 + k * 60)) * (R if k % 2 == 0 else r)) for k in range(6)]), CHROME, .054)
    U = c.ue(); lamp(c, m, [(.76, .93), (.86, 1.0), (U + .06, 1.06), (U + .09, .76), (1.0, .66), (.84, .70)], [(.95, .825, .064), (1.11, .845, .064)], [strip([(.79, .93), (.87, .978), (U + .035, 1.035)], .022)], [(1.21, .98), (U + .025, 1.0), (U + .05, .80), (1.21, .775)])
    c.shape(m, sym([(0, .99), (.70, .99), (.66, .86), (0, .86)]), GRILLE, .012); c.shape(m, sym([(0, .60), (.82, .60), (.76, .39), (0, .39)]), GRILLE, .012); bars(c, m, sym([(0, .60), (.80, .60), (.75, .40), (0, .40)]), .40, .60, 2, BLACK, .45, .03); c.shape(m, [(1.02, .56), (1.22, .59), (1.20, .47), (1.0, .46)], HEAD, .010, mir=True)
P_ = lambda gb, gt, top, nose, rk, rt: [(.28, -.10 + nose), (.34, -.03 + nose), (.46, .015 + nose), (.95, .03 + nose), (1.35, .015 + nose), (gb - .08, .0), (gb, -.005), (gt, -rk), (gt + .12, -rk - .03), ((gt + top) / 2 + .1, -rk - rt * .35), (top, -rk - rt)]
MODELS = {
  'daf_cf':    dict(brand='DAF', name='CF 330', f=f_daf_cf, top=3.05, yb=2.98, gb=1.93, gt=2.80, rf=.28, bul=.10, prof=P_(1.93, 2.80, 3.05, .0, .13, .10), visor=False, pillar=False, tank=True, badge='CF'),
  'daf_xf':    dict(brand='DAF', name='XF 460', f=f_daf_xf, top=3.70, yb=2.74, gb=1.93, gt=2.86, rf=.33, bul=.13, prof=P_(1.93, 2.86, 3.70, .01, .17, .42), visor=True, pillar=False, tank=True, badge='XF'),
  'daf_xgp':   dict(brand='DAF', name='XG+ 530', f=f_daf_xg, top=3.90, yb=2.60, gb=1.76, gt=2.92, rf=.42, bul=.17, wrap=.42, prof=P_(1.76, 2.92, 3.90, .06, .20, .48), visor=True, pillar=True, skirt=True, badge='XG+', beacons=True),
  'scania_r':  dict(brand='Scania', name='R 450', f=f_scania, top=3.74, yb=2.74, gb=1.98, gt=2.88, rf=.27, bul=.085, prof=P_(1.98, 2.88, 3.74, .02, .13, .36), visor=True, pillar=False, skirt=True, badge='R 450'),
  'scania_s':  dict(brand='Scania', name='S 770 V8', f=f_scania, top=3.92, yb=2.70, gb=2.02, gt=2.98, rf=.27, bul=.085, prof=P_(2.02, 2.98, 3.92, .02, .13, .36), visor=True, pillar=False, skirt=True, badge='S 770', v8=True, lux=True, beacons=True, bar=True),
  'man_tgx':   dict(brand='MAN', name='TGX 18.470', f=f_man, top=3.78, yb=2.74, gb=1.94, gt=2.88, rf=.31, bul=.12, prof=P_(1.94, 2.88, 3.78, .02, .16, .42), visor=True, pillar=False, skirt=True, badge='TGX'),
  'volvo_fh':  dict(brand='Volvo', name='FH 500', f=f_volvo, top=3.80, yb=2.72, gb=1.93, gt=2.92, rf=.30, bul=.11, prof=P_(1.93, 2.92, 3.80, .02, .20, .46), visor=True, pillar=False, skirt=True, badge='FH 500', beacons=True),
  'mb_actros': dict(brand='Mercedes-Benz', name='Actros 1851', f=f_actros, top=3.86, yb=2.72, gb=1.94, gt=2.90, rf=.32, bul=.12, prof=P_(1.94, 2.90, 3.86, .02, .16, .46), visor=True, pillar=False, skirt=True, badge='Actros', cams=True),
}

def tractor(key):
    st = MODELS[key]; c = Cab(st); lux = st.get('lux', False); m = M('body'); hi = c.top > 3.4; skirt = st.get('skirt'); dz = min(.08, max(-.15, c.gb - 1.94)); trim = CHROME if lux else BLACK
    shell(m, c, 0., 1.12, PAINT, True, False); ends = 4.335; zs = [.30, .34, .40, .50, .62, .80, .95, 1.06, 1.12]
    for sg in (1, -1):                                               # onderste deel van de neus, zelfde oppervlak als de cabine
        rows = []
        for z in zs:
            L = c.hwz(z) - c.rf; A = c.rf * math.pi / 2; U = c.uy(ends, z); rows.append([c.pt(sg * u, z) for u in [L * f for f in (0, .25, .5, .75, 1)] + [L + A * a for a in (.17, .34, .5, .67, .84, 1)] + [(L + A + U) / 2, U]])
        m.grid(rows, lambda i, j: BLACK if i < 2 else PAINT, flip=sg > 0); m.box((.3, .02, .75), (sg * 1.09, ends + .012, .72), BLACK)
    m.box((2.1, .4, .5), (0, 4.50, .72), CHASSIS); st['f'](c, m, st); yp = c.front(.74); m.box((.54, .03, .125), (0, yp + .02, .74), BLACK, bevel=.004); m.quad((0, yp + .037, .74), .52, .11, PLATE, '+Y')
    U = lambda y, z=1.4: c.uy(y, z)
    # instap, deur, greep, typenaam
    c.shape(m, [(U(4.80, .7), .37), (U(4.40, .7), .37), (U(4.40, .7), .98), (U(4.80, .7), .98)], BLACK, .005, mir=True)
    for z in (.41, .73): c.shape(m, [(U(4.77, .7), z), (U(4.42, .7), z), (U(4.42, .7), z + .03), (U(4.77, .7), z + .03)], ALU, .035, mir=True)
    yd = min(4.68, c.front(1.4) - c.bul * .6 - c.rf + .05)
    for y in (yd, 3.22): c.shape(m, [(U(y) - .005, 1.14), (U(y) + .005, 1.14), (U(y) + .005, c.gb - .02), (U(y) - .005, c.gb - .02)], BLACK, .002, -.002, mir=True)
    c.shape(m, [(U(yd), 1.135), (U(3.22), 1.135), (U(3.22), 1.147), (U(yd), 1.147)], BLACK, .002, -.002, mir=True); c.shape(m, [(0, 1.128), (U(yd, 1.1), 1.128), (U(yd, 1.1), 1.137), (0, 1.137)], BLACK, .0015, -.002, mir=True)
    zh = c.gb - .15; m.box((.03, .2, .045), (1.262, 3.42, zh), trim, bevel=.012, mir=True); m.box((.012, .26, .085), (1.25, 3.42, zh), BLACK, bevel=.005, mir=True)
    for sg in (1, -1):
        m.tube([(sg * 1.255, 3.13, 1.25), (sg * 1.29, 3.125, 1.35), (sg * 1.29, 3.125, 1.9), (sg * 1.255, 3.13, 2.0)], .014, BLACK); c.letters(m, st['badge'], .10, 0, 1.36, CHROME, 'krona-one' if st['brand'] == 'Scania' else 'michroma', .004, .008, 1., 1.05, sg, 3.98)
    if hi: m.box((.008, .30, .26), (1.232, 2.99, 2.62), BLACK, bevel=.003, mir=True)
    c.shape(m, [(U(3.17), 1.15), (U(c.yb + .1), 1.15), (U(c.yb + .1), 1.48), (U(3.17), 1.48)], BLACK, .003, mir=True)
    arch(m, AX_F, .505, .625, .84, 1.275, 4, 176, PAINT if lux else BLACK); m.box((.36, .1, .55), (1.09, 3.09, .83), BLACK, bevel=.02, mir=True); m.box((2.1, 1.75, .06), (0, 3.70, 1.14), CHASSIS); m.box((.3, .02, .32), (1.08, 3.04, .42), RUBBER, mir=True)
    for x in (-.78, -.05): z = c.gb; m.tube([c.pt(x, z - .02, .012), c.pt(x + .12, z + .045, .02), c.pt(x + .78, z + .06, .012)], .009, BLACK, 6)
    if c.visor:
        zt = c.gt + .06; rows = [[c.pt(u, zt + d, o) for u in np.linspace(-1.1, 1.1, 17)] for d, o in ((.06, .0), (.055, .08), (.0, .15), (-.085, .19), (-.09, .18), (-.005, .13), (.03, .01))]
        m.grid(rows, lambda i, j: PAINT if (lux and i < 2) else BLACK, flip=True)
        for x in (-.95, -.5, .5, .95): p = c.pt(x, zt + .05, .08); m.box((.09, .05, .03), (p.x, p.y, zt + .066), DRL, bevel=.008)
    if c.yb < 2.9: # zijschermen achter de cabine
        for sg in (1, -1):
            h = c.top - .14; w = c.hwz(h) - .005; b = c.yb; R = [(1.24, w, b + .06, h), (1.24, w, b - .2, h - .05), (1.225, w - .01, b - .40, h - .2), (1.21, w - .025, b - .40, h - .2), (1.215, w - .025, b + .02, h)]
            m.grid([[(sg * x0, y, 1.2), (sg * x0, y, 2.0), (sg * x1, y, z)] for x0, x1, y, z in R], PAINT, flip=sg < 0)
    # spiegels of camera's
    zm = (c.gb + c.gt) / 2 + .06; hm = c.gt - c.gb
    for sg in (1, -1):
        if st.get('cams'):
            m.tube([(sg * 1.15, 4.62, c.gt + .20), (sg * 1.33, 4.66, c.gt + .22), (sg * 1.52, 4.60, c.gt + .19)], .035, BLACK, 10, r_end=.028); m.box((.13, .16, .085), (sg * 1.52, 4.59, c.gt + .185), PAINT, bevel=.03, seg=3); m.cyl(.026, .01, (sg * 1.52, 4.508, c.gt + .185), GLASS, 'Y', 12)
        else:
            x = sg * 1.47; mt = PAINT if lux else BLACK; z1, z2 = zm + .10, zm - .30
            m.tube([(sg * 1.17, 4.66, z1 + .30), (sg * 1.34, 4.78, z1 + .32), (x, 4.80, z1 + .25)], .018, BLACK, 8); m.tube([(sg * 1.22, 4.68, z2 - .12), (sg * 1.37, 4.78, z2 - .13), (x, 4.80, z2 - .08)], .018, BLACK, 8)
            m.box((.24, .13, .50), (x, 4.79, z1), mt, bevel=.035, seg=3); m.box((.24, .13, .22), (x, 4.79, z2), mt, bevel=.03, seg=3); m.quad((x, 4.722, z1), .205, .455, MIRROR); m.quad((x, 4.722, z2), .205, .18, MIRROR); m.box((.012, .05, .05), (x + sg * .118, 4.80, z1 - .19), IND_R if sg > 0 else IND_L)
    p = c.pt(1.0, c.gt - .05, .0); m.tube([(1.0, p.y - .06, c.gt + .05), (1.02, p.y + .14, c.gt + .06), (1.02, p.y + .20, c.gt - .06)], .012, BLACK, 6); m.box((.2, .06, .15), (1.02, p.y + .20, c.gt - .13), BLACK, bevel=.02)
    zt = c.top + .015
    if st.get('beacons'):
        for sg in (1, -1): m.cyl(.055, .09, (sg * .92, 3.45, zt + .05), ORANGE, 'Z', 16, bevel=.02); m.cyl(.06, .02, (sg * .92, 3.45, zt), BLACK, 'Z', 16)
    if st.get('bar'):
        yb = 4.0; m.tube([(-1.0, yb - .08, zt - .05), (-1.0, yb, zt + .11), (1.0, yb, zt + .11), (1.0, yb - .08, zt - .05)], .024, CHROME, 10)
        for x in (-.75, -.45, -.15, .15, .45, .75): m.cyl(.1, .07, (x, yb + .04, zt + .11), CHROME, 'Y', 20, bevel=.015); m.cyl(.086, .012, (x, yb + .078, zt + .11), HEAD, 'Y', 20)
        for sg in (1, -1): m.lathe([(.02, -.5), (.022, .0), (.04, .22), (.085, .3)], (sg * .55, 3.5, zt + .08), CHROME, 14, 'Y')
        m.tube([(-1.10, 4.76, .30), (-.78, c.front(.4) + .10, .26), (.78, c.front(.4) + .10, .26), (1.10, 4.76, .30)], .030, CHROME, 10)
    m.tube([(-.9, 3.3, zt - .02), (-.92, 3.2, zt + .5)], .006, BLACK, 5, r_end=.002)
    # chassis, as, versnellingsbak
    for sg in (1, -1): m.box((.07, 5.1, .27), (sg * .40, 1.55, .92), CHASSIS); m.box((.05, 4.9, .02), (sg * .36, 1.55, 1.045), CHASSIS)
    for y in (-.85, .0, .9, 1.8, 2.7): m.box((.8, .1, .16), (0, y, .92), CHASSIS)
    m.cyl(.1, .5, (0, 0, .505), CHASSIS, 'X', 14); m.cyl(.23, .34, (0, 0, .52), CHASSIS, 'Y', 18, bevel=.06); m.tube([(0, .2, .55), (0, 3.1, .8)], .055, CHASSIS, 10); m.box((1.7, .16, .14), (0, 0, .5), CHASSIS, bevel=.03); m.box((1.8, .12, .1), (0, AX_F, .45), CHASSIS, bevel=.02); m.box((.75, 1.3, .7), (0, 3.65, .85), CHASSIS, bevel=.05)
    if skirt:
        for sg in (1, -1):
            m.box((.05, 1.72, .62), (sg * 1.215, 1.72, .72), PAINT, bevel=.02); m.box((.012, 1.6, .035), (sg * 1.242, 1.72, .5), trim, bevel=.004); m.box((.6, 1.66, .5), (sg * .9, 1.72, .74), CHASSIS, bevel=.05)
            for y in (1.2, 1.75, 2.3): m.box((.02, .09, .035), (sg * 1.245, y, .92), ORANGE, bevel=.004)
    else:
        for sg, l in ((1, 1.3), (-1, 1.05)):
            m.box((.62, l, .60), (sg * .89, 1.70, .78), ALU, bevel=.12, seg=4)
            for d in (-.35, .35): m.box((.635, .05, .62), (sg * .89, 1.7 + d, .78), BLACK, bevel=.12, seg=4)
            m.cyl(.055, .05, (sg * 1.02, 1.7 + l * .36, 1.09), BLACK, 'Z', 14)
        m.box((.55, .45, .5), (-.88, .92, .78), BLACK, bevel=.04); m.box((.03, .05, .035), (1.21, 1.15, .95), ORANGE, mir=True)
    a0 = PAINT if lux else BLACK; arch(m, 0, .505, .60, .64, 1.255, 12, 88 if not lux else 168, a0); arch(m, 0, .505, .60, .64, 1.255, 92, 168, a0)
    for sg in (1, -1): m.box((.52, .015, .36), (sg * .96, -.64, .45), RUBBER)
    # loopbrug, koppelschotel, luchtslangen
    m.box((.9, 1.35, .03), (0, 1.9, 1.075), ALU); m.box((.86, .52, .06), (0, .42, 1.12), BLACK, bevel=.02); m.lathe([(.12, -.02), (.45, -.02), (.46, .0), (.45, .025), (.1, .025)], (0, .55, 1.165), METAL, 30, 'Z'); m.box((.16, .5, .06), (0, .2, 1.17), CHASSIS)
    for x, col in ((-.2, (.5, .02, .02)), (-.07, (.5, .35, .02)), (.06, (.03, .03, .03))): m.tube([(x + .03 * math.cos(t * 60), c.yb - .12 - (c.yb - 1.95) * t, 1.95 - .62 * math.sin(t * math.pi * .62) - .1 * t + .03 * math.sin(t * 60)) for t in np.linspace(0, 1, 110)], .009, VCOL, 4, col=col)
    m.box((.7, .1, .14), (0, c.yb - .06, 2.0), BLACK, bevel=.02); m.box((.45, .5, .5), (.6, 2.55, .75), METAL, bevel=.06); lamp_rear(m, -.96); m.box((2.2, .05, .1), (0, -.92, .80), CHASSIS); m.quad((0, -.975, .92), .52, .11, PLATE); m.box((.56, .012, .14), (0, -.966, .92), BLACK)
    body = m.object()
    # ---- interieur ----
    q = M('int'); shell(q, c, -.05, 1.38 + dz, INT_L, False, True); q.b.verts.ensure_lookup_table(); n0 = len(q.b.verts); wood = st['brand'] in ('Scania', 'Volvo') and lux
    q.box((2.36, 2.2, .04), (0, 3.9, 1.37), INT_D); q.box((.62, 1.5, .12), (0, 3.95, 1.42), INT_D, bevel=.03); yw = c.front(1.95)
    prof = [(yw - .03, 1.90), (4.66, 1.955), (4.44, 1.94), (4.385, 1.89), (4.40, 1.66), (4.56, 1.42), (yw - .06, 1.40)]
    rows = [[(x, y - (.10 * max(0, 1 - abs(x - .06) / .5) if i in (2, 3, 4) else 0) - s_, z) for i, (y, z) in enumerate(prof)] for x, s_ in ((-1.17, .02), (-.95, 0), (-.62, 0), (-.34, 0), (-.2, .0), (.06, .0), (.3, .0), (.6, 0), (.95, 0), (1.17, .02))]
    q.grid(rows, lambda i, j: INT_D if j < 4 else INT_L, flip=True); q.box((2.2, .02, .035), (0, 4.386, 1.865), VCOL if wood else ALU, bevel=.006, col=(.20, .075, .02) if wood else None)
    rows = [[(-.62 + .29 * math.cos(a) * k, y, 1.93 + (.175 * math.sin(a) + .01) * k) for a in np.linspace(0, math.pi, 13)] for y, k in ((4.62, .92), (4.44, 1.), (4.395, 1.02), (4.395, .95), (4.60, .86))]; q.grid(rows, INT_D, flip=False)
    q.box((.54, .06, .22), (-.62, 4.60, 1.99), BLACK); q.quad((-.62, 4.562, 2.005), .46, .18, GAUGE)
    t = math.radians(-17); q.box((.40, .035, .25), (-.10, 4.345, 1.965), BLACK, rot=(0, 0, t), bevel=.01); cx, cy = -.10 + math.sin(t) * .0195, 4.345 - .0195 * math.cos(t); ux, uy = math.cos(t), math.sin(t)
    q.poly([(cx - ux * .18, cy - uy * .18, 1.862), (cx + ux * .18, cy + uy * .18, 1.862), (cx + ux * .18, cy + uy * .18, 2.068), (cx - ux * .18, cy - uy * .18, 2.068)], NAV, None, [(0, 0), (1, 0), (1, 1), (0, 1)])
    for i in range(6): q.box((.035, .012, .022), (.14 + i * .05, 4.375, 1.80), BLACK, bevel=.004)
    for i in range(3): q.cyl(.022, .02, (.16 + i * .09, 4.37, 1.72), trim, 'Y', 14)
    for x in (-1.02, .45, 1.02):
        q.box((.17, .02, .075), (x, 4.383, 1.80), BLACK, bevel=.006)
        for k in range(4): q.box((.155, .008, .006), (x, 4.371, 1.775 + k * .016), INT_D)
    for sg in (1, -1): q.box((.05, 1.3, .5), (sg * 1.185, 3.95, 1.63), INT_D, bevel=.02); q.box((.09, .62, .05), (sg * 1.15, 3.95, 1.78), LEATHER if lux else INT_L, bevel=.02); q.box((.03, .16, .03), (sg * 1.14, 4.3, 1.70), CHROME, bevel=.008)
    S = LEATHER if lux else INT_D
    for x in (-.62, .68):
        q.box((.3, .4, .22), (x, 3.62, 1.5), BLACK, bevel=.03); q.box((.52, .54, .15), (x, 3.66, 1.70), S, bevel=.05, seg=3); q.box((.50, .14, .66), (x, 3.36, 2.06), S, rot=(.14, 0, 0), bevel=.055, seg=3); q.box((.28, .1, .18), (x, 3.29, 2.48), S, rot=(.14, 0, 0), bevel=.04, seg=3); q.box((.055, .34, .05), (x + .3 * (1 if x < 0 else -1), 3.62, 1.98), S, bevel=.02)
        for d in (-.24, .24): q.box((.08, .5, .08), (x + d, 3.66, 1.78), S, bevel=.035, seg=3); q.box((.08, .12, .5), (x + d * .92, 3.41, 2.05), S, rot=(.14, 0, 0), bevel=.035, seg=3)
    q.box((.10, .1, .1), (.42, 4.56, 2.0), VCOL, bevel=.03, col=(.75, .28, .02)); q.cyl(.036, .1, (-.27, 4.27, 1.72), VCOL, 'Z', 14, r2=.043, col=(.7, .7, .68)); q.tube([(-.36, 4.42, 1.80), (-.30, 4.28, 1.83)], .012, BLACK, 8); q.tube([(-.88, 4.42, 1.80), (-.94, 4.28, 1.83)], .012, BLACK, 8)
    q.b.verts.ensure_lookup_table()
    for v in q.b.verts[n0:]: v.co.z += dz
    if hi:
        q.box((2.2, .52, .16), (0, c.yb + .36, 1.92), INT_L, bevel=.05); q.box((2.2, .5, .5), (0, c.yb + .35, 1.6), INT_D); q.box((2.2, .5, .22), (0, 4.38, c.gt + .20), INT_L, bevel=.03); [q.box((.02, .012, .16), (x, 4.125, c.gt + .20), INT_D) for x in (-.4, .4)]
    for sg in (1, -1): q.box((.5, .02, .15), (sg * .55, 4.56, c.gt - .05), INT_L, rot=(-.5, 0, 0), bevel=.008)
    for v in q.b.verts:                                              # niets mag door de ronde hoeken steken
        p = v.co; hw = c.hwz(p.z) - .05; x = min(abs(p.x), hw - .002); L = hw - c.rf + .05; e = max(0, x - (c.hw - c.rf)); r = c.rf - .05
        y = c.front(p.z) - .05 - c.bul * (min(x, c.hw - c.rf) / c.hw) ** 2 - (r - math.sqrt(max(0, r * r - min(e, r) ** 2)) if e > 0 else 0)
        p.y = min(p.y, y); p.x = math.copysign(min(abs(p.x), hw), p.x)
    if st.get('cams'):                                               # schermen van de spiegelcamera's op de raamstijlen
        for sg in (1, -1):
            x, y = sg * 1.0, 4.36; a = math.atan2(x + .62, y - 3.72); X, Y = math.cos(a), -math.sin(a); zc = zm - .02; q.box((.18, .025, .36), (x, y, zc), BLACK, rot=(0, 0, -a), bevel=.008); ox, oy = x - math.sin(a) * .0145, y - math.cos(a) * .0145
            q.poly([(ox - X * .08, oy - Y * .08, zc - .165), (ox + X * .08, oy + Y * .08, zc - .165), (ox + X * .08, oy + Y * .08, zc + .165), (ox - X * .08, oy - Y * .08, zc + .165)], MIRROR, None, [(0, 0), (1, 0), (1, 1), (0, 1)])
    inn = q.object(30)
    st_ = M('steer'); R = .225; rows = [[((R + .018 * math.cos(b)) * math.cos(a), (R + .018 * math.cos(b)) * math.sin(a), .018 * math.sin(b)) for b in np.linspace(0, 2 * math.pi, 11)[:-1]] for a in np.linspace(0, 2 * math.pi, 41)]; st_.grid(rows, LEATHER if lux else BLACK, closed=True)
    st_.box((.17, .13, .045), (0, -.01, -.035), INT_D, bevel=.02, seg=3)
    for a in (0, math.pi, -math.pi / 2): st_.box((.17, .045, .014), (math.cos(a) * .145, math.sin(a) * .145, -.02), ALU if a > -1 else INT_D, rot=(0, 0, a), bevel=.005)
    if st['brand'] == 'Mercedes-Benz': st_.poly([(math.cos(math.radians(90 + k * 60)) * (.03 if k % 2 == 0 else .005), -.005 + math.sin(math.radians(90 + k * 60)) * (.03 if k % 2 == 0 else .005), -.009) for k in range(6)], CHROME)
    else: text(st_, st['brand'].upper(), .034 if len(st['brand']) > 3 else .045, (0, -.005, -.01), CHROME, .006, (0, 0, 0))
    so = st_.object(30); so.location = (-.62, 4.14, 1.885 + dz); W = []
    for nm, x, y, sd, du in (('wFR', 1.04, AX_F, 1, False), ('wFL', -1.04, AX_F, -1, False), ('wRR', 1.09, 0, 1, True), ('wRL', -1.09, 0, -1, True)):
        w = M(nm); wheel(w, 0, 0, 0, side=sd, dual=du, rim=CHROME if lux else ALU); o = w.object(40); o.location = (x, y, .505); W.append(o)
    bpy.context.view_layer.update(); return [body, inn, so] + W
def eye(key): c = Cab(MODELS[key]); return (-.62, 3.72, 2.50 + min(.08, max(-.15, c.gb - 1.94)))

if __name__ == '__main__':
    k, S = sys.argv[1], sys.argv[2]; V = sys.argv[3] if len(sys.argv) > 3 else '0'
    for i in V:
        reset(); ob = tractor(k); ex, ey, ez = eye(k)
        cam, tg, ln = {'0': ((4.6, 11.2, 2.3), (0, 3.3, 1.85), 50), '1': ((5.6, -6.8, 3.4), (0, 1.4, 1.6), 40), '2': ((ex, ey, ez), (ex + .22, ey + 3, ez - .75), 17), '3': ((-7.5, 6.4, 2.3), (0, 2.4, 1.75), 45), '4': ((0, 12.5, 1.7), (0, 3.3, 1.9), 55)}[i]
        if i == '2': ob[2].rotation_euler = (math.radians(33), 0, 0); clear_glass()
        render(f'{S}/{k}_{i}.png', cam, tg, ln, res=(760, 560), samples=14, sky=1. if i != '2' else 3.)

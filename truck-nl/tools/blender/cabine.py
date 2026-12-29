"""Cabine en trekker in opbouw: wanden (Neus) + dak (hoogtevlak) + ronde overgang, daarop losse panelen uit huid.py.
Alle maten zijn afgeleid uit foto's van de echte trucks; er zitten geen foto's of merkbestanden in."""
from lib import *
import huid as H
from huid import trede, Achter
from huid import Q, Net, Neus, Hoogte, Zij, Voor, Lap, Relief, pch, net, gl, vh, heel, rond, krimp, rand, baan, rr, zet, stuk, verdeel, rug, bult, plaat, fijn, norm
import shapely
from shapely.geometry import Polygon, LineString, Point, box as sbox
from shapely import affinity
from shapely.ops import unary_union
AX_F, AX_R = 3.7, 0.          # voor- en achteras; oorsprong = grond onder de achteras
WISSEL = {IND_R: IND_L}
FONTS = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fonts')
def font(n):
    for f in bpy.data.fonts:
        if n in f.filepath: return f
    return bpy.data.fonts.load(os.path.join(FONTS, [x for x in os.listdir(FONTS) if x.startswith(n)][0]))
def vlakjes(txt, size, fnt, space=1.05):
    """letters als shapely-vormen, midden op (0, 0)"""
    cu = bpy.data.curves.new('t', 'FONT'); cu.body = txt; cu.font = font(fnt); cu.size = size; cu.align_x = 'LEFT'; cu.resolution_u = fijn(1, 2, 4); cu.space_character = space; o = bpy.data.objects.new('t', cu); bpy.context.scene.collection.objects.link(o)
    bpy.context.view_layer.update(); me = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); V = [v.co.to_2d() for v in me.vertices]; P = unary_union([Polygon([V[i] for i in p.vertices]).buffer(1e-5) for p in me.polygons]).simplify(2e-5); bpy.data.objects.remove(o)
    a, b, c, d = P.bounds; return affinity.translate(P, -(a + c) / 2, -(b + d) / 2)

def mee(S, u, v, v2):
    """zelfde plek op een andere hoogte: voorkant houdt de verhouding, hoek houdt de hoek, zijkant houdt y"""
    a, b = S.sec(v), S.sec(v2); xl, cy, u2, xm, cm, um = a[4], a[7], a[8], b[4], b[7], b[8]
    return np.where(u <= xl, u * xm / xl, np.where(u <= u2, xm + (u - xl) * (um - xm) / (u2 - xl), um + (u - u2) + (cm - cy) * gl((u - u2) / .6)))
class Dak:
    """dak met ronde overgang naar de wanden. f(x, y) = hoogte, a = afstand op de wand, b = afstand op het dak (getal of functie van u), u loopt op de hoogte van de dakrand"""
    def __init__(s, S, f, a, b, u1, n=None):
        s.S, s.f, s.u1 = S, f, u1; s.a, s.b = (q if callable(q) else (lambda u, q=q: np.full(np.shape(u), float(q))) for q in (a, b)); U = np.linspace(0, u1, n or fijn(26, 60, 150)); s.W, s.E, s.T, s.vw, s.uw = s.rand_(U); s.U = U
    def rand_(s, U):
        U = np.atleast_1d(np.asarray(U, float)); lo, hi = np.full(len(U), 2.2), np.full(len(U), 4.6)
        for _ in range(34):
            m = (lo + hi) / 2; p = s.S.P(np.column_stack([U, m])); k = m < s.f(p[:, 0], p[:, 1]); lo = np.where(k, m, lo); hi = np.where(k, hi, m)
        v = (lo + hi) / 2; E = s.S.P(np.column_stack([U, v])); vw = v - s.a(U); uw = np.sign(U) * mee(s.S, np.abs(U), v, vw); W = s.S.P(np.column_stack([uw, vw])); d = -s.S.H(np.column_stack([U, v])); T = E + d * s.b(U)[:, None]; T[:, 2] = s.f(T[:, 0], T[:, 1]); return W, E, T, vw, uw
    def u_bij(s, y):
        """u van de dakrand op afstand y (zijkant)"""
        k = np.argmax(s.E[:, 1] < s.E[0, 1] - .25); return float(np.interp(-y, -s.E[k:, 1], s.U[k:]))
    def wand(s, z0=0.):
        """rechterhelft van het wanddeel onder de overgang, als veelhoek in (u, z)"""
        e = s.uw[-1] + .6; return Polygon([(0, z0), (e, z0), (e, s.vw[-1]), *zip(s.uw[::-1], s.vw[::-1])]).buffer(0)
    def boven(s, y1):
        """rechterhelft van het dakvlak binnen de overgang, als veelhoek in (x, y)"""
        P = [(max(0., t[0]), t[1]) for t in s.T if t[1] > y1]; x = P[-1][0]; return Polygon([(0, y1), (x, y1), *P[::-1], (0, P[0][1])]).buffer(0)
    def t_z(s, U, z):
        """plek t op de overgang waar de hoogte z is"""
        W, E, T, _, _ = s.rand_(U); t = np.linspace(0, 1, 41)[None]; h = (1 - t) ** 2 * W[:, 2:] + 2 * t * (1 - t) * E[:, 2:] + t * t * T[:, 2:]; z = np.broadcast_to(z, len(h)); return np.array([np.interp(q, np.maximum.accumulate(r), t[0]) for q, r in zip(z, h)])
    def lijst(s, N, u0, u1, mat, o=0., col=None, m=None, t0=0., t1=1.):
        """de ronde overgang zelf tussen u0 en u1; t0 en t1 mogen functies van u zijn"""
        g_ = np.concatenate([-s.U[::-1], s.U[1:]]); U = np.array([u0, *g_[(g_ > u0 + 2e-3) & (g_ < u1 - 2e-3)], u1]); m = m or fijn(2, 4, 8); a, b = (np.asarray(q(U) if callable(q) else np.full(len(U), float(q)))[:, None] for q in (t0, t1)); t = (a + (b - a) * np.linspace(0, 1, m + 1)[None])[..., None]
        def B(U): W, E, T, _, _ = s.rand_(U); return (1 - t) ** 2 * W[:, None] + 2 * t * (1 - t) * E[:, None] + t * t * T[:, None], 2 * (1 - t) * (E - W)[:, None] + 2 * t * (T - E)[:, None]
        P, dT = B(U); e = 1e-3; dU = (B(U + e)[0] - P) / e; n_ = norm(np.cross(dT, dU)); k = np.sign((n_ * np.array([0, 0, 1.])).sum(-1).sum()) or 1; n_ = n_ * k; P = P + n_ * o
        A, B_, C, D = P[:-1, :-1], P[1:, :-1], P[1:, 1:], P[:-1, 1:]; a, b, c, d = n_[:-1, :-1], n_[1:, :-1], n_[1:, 1:], n_[:-1, 1:]; V = np.concatenate([np.stack([A, C, B_], 2).reshape(-1, 3, 3), np.stack([A, D, C], 2).reshape(-1, 3, 3)]); M_ = np.concatenate([np.stack([a, c, b], 2).reshape(-1, 3, 3), np.stack([a, d, c], 2).reshape(-1, 3, 3)])
        g = np.cross(V[:, 1] - V[:, 0], V[:, 2] - V[:, 0]); w = (g * M_.mean(1)).sum(1) < 0; V[w] = V[w][:, ::-1]; M_[w] = M_[w][:, ::-1]; ok = np.linalg.norm(g, axis=1) > 1e-9; N.bij(V[ok], M_[ok], mat, col)

class Cabine:
    """verzamelt panelen. v = over de hele breedte, z = rechterkant (wordt gespiegeld)"""
    def __init__(s, S): s.S = S; s.mid = Net(); s.re = Net(); s.rel = Relief(); s.letters_ = []; s.vast = {}   # vast: materiaal -> kleurvak, voor panelen zonder eigen vak
    def _p(s, N, S, P, mat, o, vak, k): N.vak = vak or s.vast.get(mat, 0); plaat(N, S or s.S, P, mat, o, **k); N.vak = 0
    def v(s, P, mat, o=0., S=None, vak=0, **k): s._p(s.mid, S, P, mat, o, vak, k)
    def z(s, P, mat, o=0., S=None, vak=0, **k): s._p(s.re, S, P, mat, o, vak, k)
    def klaar(s, m): s.re.spiegel(0, WISSEL); m.net(s.mid); m.net(s.re)
    def tekst(s, txt, size, u, v, mat, fnt, o=.01, d=.006, breed=1., hoog=1., space=1.05, S=None, spiegel=False, hoek=0., rnd=0.):
        """leesbare tekst op een vlak: van buitenaf gezien loopt u op de voorkant naar links"""
        P = affinity.scale(vlakjes(txt, size, fnt, space), -breed if (S or s.S).kant < 0 else breed, hoog, origin=(0, 0)); s.beeld(P, u, v, mat, o, d, S, spiegel, hoek, rnd)
    def beeld(s, P, u, v, mat, o=.01, d=.006, S=None, spiegel=False, hoek=0., rnd=0.):
        """vorm op (u, v); spiegel: ook links, met leesbare richting (alleen voor zijkanten)"""
        P = affinity.rotate(P, hoek, origin=(0, 0)) if hoek else P; s.v(affinity.translate(P, u, v), mat, o, S=S, diep=d, rnd=rnd, stap=(.12, .12))
        if spiegel: s.v(affinity.translate(P, -u, v), mat, o, S=S, diep=d, rnd=rnd, stap=(.12, .12))
def honing(P, w, h, dik, sch=.32):
    """honingraat: vorm P met zeshoekige gaten (w x h, wanddikte dik). Weinig detail: dicht vlak"""
    if Q.fijn < 2: return P
    a, b, c, d = P.bounds; g = []; W, Hh = w / 2 - dik / 2, h / 2 - dik / 2; q = sch * w / 2; dx = w - q
    for i in range(math.floor(a / dx) - 1, math.ceil(c / dx) + 2):
        for j in range(math.floor(b / h) - 1, math.ceil(d / h) + 2): x, y = i * dx, (j + (.5 if i % 2 else 0)) * h; g.append(Polygon([(x - W, y), (x - W + q, y - Hh), (x + W - q, y - Hh), (x + W, y), (x + W - q, y + Hh), (x - W + q, y + Hh)]))
    B = krimp(P, dik * .8); return P.difference(unary_union([k.intersection(B) for k in g if k.intersects(B)]))
def half(P): return (P if hasattr(P, 'geom_type') else vh(P)).intersection(sbox(0, -9, 20, 20))
def sp(P): return affinity.scale(P if hasattr(P, 'geom_type') else vh(P), -1, 1, origin=(0, 0))

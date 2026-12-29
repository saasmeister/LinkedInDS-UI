"""Plaatwerk: gebogen vlakken waarop panelen, ruiten, lampen en grilles worden uitgesneden.
Zuiver numpy + shapely, dus ook los van Blender te gebruiken. Assen: +x rechts, +y vooruit, +z omhoog, meters.

Een vlak kent P(uv) -> punten en N(uv) -> normalen. `plaat` maakt van een veelhoek in (u,v) een paneel met dikte,
afgeronde rand, eigen reliëf en exacte normalen; daardoor spiegelt lak mooi, ook met weinig driehoeken."""
import numpy as np, shapely, shapely.prepared, math
from shapely.geometry import Polygon, MultiPolygon, LineString, Point, box as sbox
from shapely import affinity
from shapely.ops import unary_union, polygonize

class Q:
    """fijnheid: 2 = eigen truck, 1 = verkeer dichtbij, 0 = verkeer ver weg"""
    fijn = 2
def fijn(a, b, c): return (c, b, a)[Q.fijn]

# ---------- krommen ----------
def pch(T):
    """vloeiende lijn door punten [(x, y)], zonder doorschieten"""
    T = sorted(T); X = np.array([t[0] for t in T], float); Y = np.array([t[1] for t in T], float)
    if len(X) == 1: return lambda x: np.full(np.shape(x), Y[0], float)
    h = np.diff(X); d = np.diff(Y) / h; m = np.zeros(len(X)); m[0], m[-1] = d[0], d[-1]
    for i in range(1, len(X) - 1):
        if d[i - 1] * d[i] > 0: a, b = 2 * h[i] + h[i - 1], h[i] + 2 * h[i - 1]; m[i] = (a + b) / (a / d[i - 1] + b / d[i])
    def f(x):
        x = np.clip(np.asarray(x, float), X[0], X[-1]); i = np.clip(np.searchsorted(X, x, side='right') - 1, 0, len(X) - 2); t = (x - X[i]) / h[i]
        return (1 + 2 * t) * (1 - t) ** 2 * Y[i] + t * (1 - t) ** 2 * h[i] * m[i] + t * t * (3 - 2 * t) * Y[i + 1] + t * t * (t - 1) * h[i] * m[i + 1]
    return f
def net(us, vs, F):
    """vloeiend net: F[j][i] hoort bij us[i], vs[j]"""
    F = np.array(F, float); rij = [pch(list(zip(us, r))) for r in F]; vs = np.array(vs, float)
    def f(u, v):
        u, v = np.broadcast_arrays(np.asarray(u, float), np.asarray(v, float)); R = np.stack([r(u.ravel()) for r in rij]); v_ = np.clip(v.ravel(), vs[0], vs[-1]); h = np.diff(vs)[:, None]; d = np.diff(R, axis=0) / h; m = np.zeros_like(R); m[0], m[-1] = d[0], d[-1]
        if len(vs) > 2:
            a, b = 2 * h[1:] + h[:-1], h[1:] + 2 * h[:-1]
            with np.errstate(all='ignore'): m[1:-1] = np.where(d[:-1] * d[1:] > 0, (a + b) / (a / d[:-1] + b / d[1:]), 0.)
        i = np.clip(np.searchsorted(vs, v_, side='right') - 1, 0, len(vs) - 2); k = np.arange(len(v_)); H = h[i, 0]; t = (v_ - vs[i]) / H
        return ((1 + 2 * t) * (1 - t) ** 2 * R[i, k] + t * (1 - t) ** 2 * H * m[i, k] + t * t * (3 - 2 * t) * R[i + 1, k] + t * t * (t - 1) * H * m[i + 1, k]).reshape(u.shape)
    return f
def gl(t): t = np.clip(t, 0, 1); return t * t * (3 - 2 * t)
def norm(v): return v / np.linalg.norm(v, axis=-1, keepdims=True).clip(1e-12)

# ---------- vlakken ----------
class Vlak:
    def N(s, uv, e=1e-3):
        uv = np.atleast_2d(np.asarray(uv, float)); a, b = np.array([e, 0]), np.array([0, e]); return norm(np.cross(s.P(uv + a) - s.P(uv - a), s.P(uv + b) - s.P(uv - b)) * s.kant)
    kant = 1.
class Neus(Vlak):
    """Wanden van de cabine, rondom van het midden van de voorkant tot de achterrand. u = afstand langs de omtrek vanaf het midden
    (op de voorkant gelijk aan x), v = hoogte. y0 midden voorkant, w halve breedte, k bolling, r hoekstraal: elk [(z, waarde)].
    extra(u, z) duwt het vlak naar buiten (+) of binnen (-)."""
    kant = -1.
    def __init__(s, y0, w, k, r, extra=None): s.y0, s.w, s.k, s.r = pch(y0), pch(w), pch(k), pch(r); s.extra = extra
    def sec(s, z):
        w, k, r, y0 = s.w(z), s.k(z), s.r(z), s.y0(z); x = w - r
        for _ in range(6): x = w - r * (1 - np.sin(np.arctan(2 * k * x)))
        a = np.arctan(2 * k * x); cx, cy = x - r * np.sin(a), y0 - k * x * x - r * np.cos(a); return w, k, r, y0, x, a, cx, cy, x + r * (math.pi / 2 - a)
    def P0(s, uv):
        uv = np.atleast_2d(np.asarray(uv, float)); u, z = uv[:, 0], uv[:, 1]; w, k, r, y0, xl, a0, cx, cy, u2 = s.sec(z); g = np.sign(u) + (u == 0); u = np.abs(u); t = a0 + (u - xl) / r
        x = np.where(u <= xl, u, np.where(u <= u2, cx + r * np.sin(t), w)); y = np.where(u <= xl, y0 - k * u * u, np.where(u <= u2, cy + r * np.cos(t), cy - (u - u2))); return np.column_stack([g * x, y, z])
    def H(s, uv):
        """horizontale buitenrichting"""
        uv = np.atleast_2d(np.asarray(uv, float)); u, z = uv[:, 0], uv[:, 1]; w, k, r, y0, xl, a0, cx, cy, u2 = s.sec(z); g = np.sign(u) + (u == 0); u = np.abs(u); t = np.where(u <= xl, np.arctan(2 * k * u), np.clip(a0 + (u - xl) / r, 0, math.pi / 2)); return np.column_stack([g * np.sin(t), np.cos(t), 0 * z])
    def P(s, uv):
        uv = np.atleast_2d(np.asarray(uv, float)); p = s.P0(uv)
        if s.extra is not None: p = p + s.H(uv) * s.extra(np.abs(uv[:, 0]), uv[:, 1])[:, None]
        return p
    def u_y(s, y, z): w, k, r, y0, xl, a0, cx, cy, u2 = s.sec(np.asarray(z, float)); return u2 + cy - np.asarray(y, float)
    def u_x(s, x, z):
        z = np.asarray(z, float); x = np.asarray(x, float); w, k, r, y0, xl, a0, cx, cy, u2 = s.sec(z); return np.where(np.abs(x) <= xl, x, np.sign(x) * (xl + (np.arcsin(np.clip((np.abs(x) - cx) / r, -1, 1)) - a0) * r))
    def zij(s, P, stap=.04):
        """veelhoek of lijn in zijaanzicht (y, z) -> (u, z)"""
        return _om(P, lambda a: np.column_stack([s.u_y(a[:, 0], a[:, 1]), a[:, 1]]), stap)
    def voor(s, P, stap=.04):
        """veelhoek of lijn in vooraanzicht (x, z) -> (u, z)"""
        return _om(P, lambda a: np.column_stack([s.u_x(a[:, 0], a[:, 1]), a[:, 1]]), stap)
class Hoogte(Vlak):
    """vlak met hoogte z = f(x, y); (u, v) = (x, y)"""
    def __init__(s, f, kant=1.): s.f = f; s.kant = kant
    def P(s, uv): uv = np.atleast_2d(np.asarray(uv, float)); return np.column_stack([uv[:, 0], uv[:, 1], s.f(uv[:, 0], uv[:, 1])])
class Zij(Vlak):
    """vlak aan de rechterkant: x = f(y, z); (u, v) = (y, z)"""
    def __init__(s, f): s.f = f if callable(f) else (lambda y, z, a=f: np.full(np.shape(y), a, float))
    def P(s, uv): uv = np.atleast_2d(np.asarray(uv, float)); return np.column_stack([s.f(uv[:, 0], uv[:, 1]), uv[:, 0], uv[:, 1]])
class Voor(Vlak):
    """vlak dat naar voren kijkt: y = f(x, z); (u, v) = (x, z)"""
    kant = -1.
    def __init__(s, f): s.f = f if callable(f) else (lambda x, z, a=f: np.full(np.shape(x), a, float))
    def P(s, uv): uv = np.atleast_2d(np.asarray(uv, float)); return np.column_stack([uv[:, 0], s.f(uv[:, 0], uv[:, 1]), uv[:, 1]])
class Achter(Vlak):
    """de achterkant van een ander vlak, op afstand o"""
    def __init__(s, S, o=-.03): s.S, s.o = S, o; s.kant = -S.kant
    def P(s, uv): return s.S.P(uv) + s.S.N(uv) * s.o
class Lap(Vlak):
    """willekeurig vlak uit een functie (u, v) -> punten"""
    def __init__(s, f, kant=1.): s.f = f; s.kant = kant
    def P(s, uv): uv = np.atleast_2d(np.asarray(uv, float)); return np.asarray(s.f(uv[:, 0], uv[:, 1]))
def _om(P, f, stap):
    g = P if hasattr(P, 'geom_type') else Polygon(P); return g if g.is_empty else shapely.transform(shapely.segmentize(g, stap), f)

# ---------- vormen ----------
def vh(*p):
    """veelhoek"""
    g = Polygon(p[0] if len(p) == 1 else p); return g if g.is_valid else g.buffer(0)
def heel(P):
    """halve vorm (x >= 0) aanvullen met zijn spiegelbeeld"""
    P = P if hasattr(P, 'geom_type') else vh(P); return unary_union([P, affinity.scale(P, -1, 1, origin=(0, 0))]).buffer(1e-6, join_style=2).buffer(-1e-6, join_style=2)
def rond(P, r, n=6):
    """hoeken afronden (bol en hol)"""
    P = P if hasattr(P, 'geom_type') else vh(P); return P.buffer(-r, join_style=1, quad_segs=n).buffer(2 * r, join_style=1, quad_segs=n).buffer(-r, join_style=1, quad_segs=n)
def krimp(P, d): return P.buffer(-d, join_style=2, mitre_limit=3.)
def rand(P, d): P = P if hasattr(P, 'geom_type') else vh(P); return P.difference(krimp(P, d))
def baan(L, b, cap=2, join=2): return LineString(L).buffer(b / 2, cap_style=cap, join_style=join, mitre_limit=3.)
def rr(w, h, r, n=5): return sbox(-w / 2 + r, -h / 2 + r, w / 2 - r, h / 2 - r).buffer(r, quad_segs=n) if r else sbox(-w / 2, -h / 2, w / 2, h / 2)
def zet(P, x, y, a=0): return affinity.translate(affinity.rotate(P, a, origin=(0, 0)) if a else P, x, y)
def stuk(P):
    if P.is_empty: return []
    return [g for g in shapely.get_parts(P) if g.geom_type == 'Polygon' and g.area > 1e-8]
def verdeel(omtrek, delen, naad=.004):
    """legt panelen naast elkaar: eerder genoemd gaat voor; er blijft een naad open. Geeft dict naam -> vorm, met '' als rest"""
    rest = omtrek if hasattr(omtrek, 'geom_type') else vh(omtrek); uit = {}
    for n, P in delen: uit[n] = krimp(P.intersection(rest), naad / 2); rest = rest.difference(P)
    uit[''] = krimp(rest, naad / 2); return uit

# ---------- reliëf ----------
def rug(L, h, b1, b2, macht=None):
    """vouwlijn: brede kanten lopen vloeiend uit, smalle kanten recht; hoogte h (getal, of per punt) op de lijn, uitlopend naar 0 over b1 (links van de looprichting) en b2 (rechts). Geeft (functie, lijn)."""
    A = np.array(L, float); D = np.diff(A, axis=0); l = np.linalg.norm(D, axis=1); D = D / l[:, None]; hh = np.full(len(A), float(h)) if np.isscalar(h) else np.array(h, float)
    def f(u, v):
        p = np.column_stack([np.ravel(u), np.ravel(v)]); best = np.full(len(p), 1e9); sg = np.ones(len(p)); hp = np.zeros(len(p))
        for a, d, q, h0, h1 in zip(A[:-1], D, l, hh[:-1], hh[1:]):
            r = p - a; t = r @ d; tc = np.clip(t, 0, q); e = r - tc[:, None] * d; dist = np.linalg.norm(e, axis=1); m = dist < best - 1e-9; best[m] = dist[m]; sg[m] = np.sign(d[0] * r[m, 1] - d[1] * r[m, 0]); hp[m] = h0 + (h1 - h0) * tc[m] / q
        b = np.where(sg >= 0, b1, b2); x = np.clip(1 - best / np.maximum(b, 1e-6), 0, 1); return (hp * x ** (macht or np.where(b > .065, 2., 1.)) * np.where(b > 1e-6, 1, 0)).reshape(np.shape(u))
    d0, d1 = -D[0], D[-1]; g = LineString([A[0] + d0 * .3, *A, A[-1] + d1 * .3]); return f, [g] + [q for b, k in ((b1, 1), (b2, -1)) if 1e-6 < b < .065 for q in shapely.get_parts(shapely.offset_curve(g, k * b, join_style=2))]
def trede(L, h, b, terug=0.):
    """sprong langs een lijn: links van de looprichting 0, rechts over breedte b naar hoogte h; daarna eventueel over afstand `terug` weer naar 0"""
    A = np.array(L, float); D = np.diff(A, axis=0); l = np.linalg.norm(D, axis=1); D = D / l[:, None]
    def f(u, v):
        p = np.column_stack([np.ravel(u), np.ravel(v)]); best = np.full(len(p), 1e9); sg = np.ones(len(p))
        for a, d, q in zip(A[:-1], D, l):
            r = p - a; t = r @ d; tc = np.clip(t, 0, q); e = r - tc[:, None] * d; dist = np.linalg.norm(e, axis=1); m = dist < best - 1e-9; best[m] = dist[m]; sg[m] = np.sign(d[0] * r[m, 1] - d[1] * r[m, 0])
        s = np.where(sg < 0, best, 0.); o = h * np.clip(s / b, 0, 1)
        if terug: o = o * np.clip(1 - (s - b) / terug, 0, 1)
        return o.reshape(np.shape(u))
    g = LineString(A); return f, [LineString([A[0] - D[0] * .3, *A, A[-1] + D[-1] * .3]), shapely.offset_curve(g, -b, join_style=2)]
def bult(P, h, b):
    """vlak dat over afstand b oploopt tot hoogte h binnen veelhoek P. Geeft (functie, lijnen)."""
    P = P if hasattr(P, 'geom_type') else vh(P); shapely.prepare(P); I = krimp(P, b)
    def f(u, v): q = shapely.points(np.ravel(u), np.ravel(v)); d = shapely.distance(q, P.boundary); return (np.where(shapely.contains_properly(P, q), h * np.clip(d / b, 0, 1), 0.)).reshape(np.shape(u))
    return f, [g.exterior for g in stuk(P)] + [g.exterior for g in stuk(I)]
class Relief:
    """telt reliëfs op en onthoudt de vouwlijnen, zodat de driehoeken daar precies op aansluiten"""
    def __init__(s, *r, basis=0.):
        s.f = []; s.l = []; s.basis = basis
        for q in r: s.bij(q)
    def bij(s, q):
        f, l = q if isinstance(q, tuple) else (q, []); s.f.append(f); s.l += l if isinstance(l, list) else [l]; return s
    def __call__(s, u, v):
        o = s.basis(u, v) if callable(s.basis) else np.full(np.shape(u), float(s.basis))
        for f in s.f if Q.fijn else (): o = o + f(u, v)   # op afstand is het reliëf te klein voor de driehoeken
        return o

# ---------- panelen ----------
class Net:
    """verzamelt driehoeken: punten (n,3,3), normalen (n,3,3), materiaal, kleur, uv"""
    def __init__(s): s.p = []; s.n = []; s.m = []; s.c = []; s.t = []; s.k = []; s.vak = 0   # vak: kleurvak van de panelen die nu worden toegevoegd (lib.VAK)
    def bij(s, p, n, m, c=None, t=None):
        if not len(p): return
        k = len(p); s.k.append(np.full(k, s.vak, int)); s.p.append(np.asarray(p, float)); s.n.append(np.asarray(n, float)); s.m.append(np.full(k, m, int) if np.isscalar(m) else np.asarray(m)); s.c.append(np.tile(np.array(c if c is not None else (1., 1., 1.), float), (k, 1))); s.t.append(np.zeros((k, 3, 2)) if t is None else np.asarray(t, float))
    def alles(s): return tuple(np.concatenate(q) for q in (s.p, s.n, s.m, s.c, s.t))
    def vakken(s): return np.concatenate(s.k)
    def spiegel(s, van=0, ruil=None, kleuren=()):
        """spiegelt alles vanaf blok `van` in x; kleuren: paren (a, b) die op de andere kant van plaats wisselen"""
        for i in range(van, len(s.p)):
            m = s.m[i].copy()
            if ruil:
                for a, b in ruil.items(): m[s.m[i] == a] = b
            F = np.array([-1., 1., 1.]); s.k.append(s.k[i]); s.p.append((s.p[i] * F)[:, ::-1]); s.n.append((s.n[i] * F)[:, ::-1]); c = s.c[i]; [c := np.where(np.abs(s.c[i] - np.array(p)).max(1, keepdims=True) < 1e-6, np.array(q), c) for p, q in (*kleuren, *[(b, a) for a, b in kleuren])]; s.m.append(m); s.c.append(c); s.t.append(s.t[i][:, ::-1])
def _cellen(P, du, dv):
    """verdeelt een vorm over een raster; geeft losse stukjes en volle vakken"""
    a, b, c, d = P.bounds; I = np.arange(math.floor(a / du), math.ceil(c / du)); J = np.arange(math.floor(b / dv), math.ceil(d / dv)); i, j = (q.ravel() for q in np.meshgrid(I, J)); B = shapely.box(i * du, j * dv, (i + 1) * du, (j + 1) * dv); shapely.prepare(P); hit = shapely.intersects(P, B); B = B[hit]; vol = shapely.contains(P, B); return shapely.intersection(P, B[~vol]), B[vol]
def _deel(g, L):
    """snijdt een vorm op langs lijnen; doodlopende stukken tellen niet mee"""
    L = [l for l in L if l.intersects(g)]
    if not L: return [g]
    p = shapely.prepared.prep(g); return [q for q in polygonize(unary_union([g.boundary] + L)) if q.area > 1e-9 and p.contains(q.representative_point())]
def _tris(P, du, dv, lijnen=()):
    """driehoeken (n,3,2) tegen de klok in"""
    uit = []
    for g in stuk(P):
        for d in _deel(g, lijnen):
            los, vol = _cellen(d, du, dv)
            if len(vol): b = shapely.bounds(vol); x0, y0, x1, y1 = b.T; uit.append(np.stack([np.column_stack([x0, y0]), np.column_stack([x1, y0]), np.column_stack([x1, y1])], 1)); uit.append(np.stack([np.column_stack([x0, y0]), np.column_stack([x1, y1]), np.column_stack([x0, y1])], 1))
            q = [h for e in los for h in stuk(e)]
            if q:
                T = shapely.get_parts(shapely.constrained_delaunay_triangles(np.array(q)))
                T = T[shapely.area(T) > 1e-10]
                if len(T): uit.append(shapely.get_coordinates(T).reshape(-1, 4, 2)[:, :3])
    if not uit: return np.zeros((0, 3, 2))
    T = np.concatenate(uit); a = T[:, 1] - T[:, 0]; b = T[:, 2] - T[:, 0]; k = a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0] < 0; T[k] = T[k][:, ::-1]; return T
def _til(S, uv, o): return S.P(uv) + S.N(uv) * np.asarray(o)[:, None]
def plaat(net, S, P, mat, o=0., diep=.02, rnd=.0, stap=(.05, .08), wand=None, lijnen=(), col=None, uv=None, wanden=True, los=0.):
    """paneel op vlak S. o: hoogte boven het vlak (getal, functie of Relief), diep: dikte van de opstaande rand naar beneden, rnd: afgeronde rand,
    wand: ander materiaal voor de rand, lijnen: extra vouwlijnen, uv: functie (uv)->textuur"""
    P = P if hasattr(P, 'geom_type') else vh(P)
    if P.is_empty: return
    if Q.fijn < 2:
        rnd = 0. if Q.fijn == 0 or rnd < .004 else rnd; stap = tuple(q * fijn(1, 1.8, 3.2) for q in stap); P = P.simplify(fijn(0, .003, .010))
        if P.area < fijn(0, 2e-4, 3e-3): return
        if Q.fijn == 0: wanden = wanden and diep > .03
    f = o if callable(o) else (lambda u, v, a=float(o): np.full(np.shape(u), a)); L = list(getattr(o, 'l', [])) + list(lijnen); du, dv = stap; e = 1.2e-3
    if Q.fijn == 0: L = []
    VL = unary_union([q if hasattr(q, 'geom_type') else LineString(q) for q in L]) if L else None
    P = shapely.segmentize(P, max(stap)); I = krimp(P, rnd) if rnd else P
    def F(q): return _til(S, q, f(q[:, 0], q[:, 1]))
    def nrm(T):
        c = T.mean(1, keepdims=True); d = np.roll(T, -1, 1) - T; h = np.abs(d[..., 0] * (c[..., 1] - T[..., 1]) - d[..., 1] * (c[..., 0] - T[..., 0])) / np.linalg.norm(d, axis=2).clip(1e-12); h = h.min(1).clip(1e-7)   # afstand van het midden tot de dichtstbijzijnde zijde
        s = np.minimum(e, .42 * h)[:, None, None]; q = (T + (c - T) * np.minimum(.92, 1.5 * s / h[:, None, None])).reshape(-1, 2); s = np.repeat(s.ravel(), 3)[:, None]; a, b = np.array([1., 0]) * s, np.array([0, 1.]) * s; n1 = norm(np.cross(F(q + a) - F(q - a), F(q + b) - F(q - b)) * S.kant)
        q = T.reshape(-1, 2); a, b = np.array([e, 0]), np.array([0, e]); n0 = norm(np.cross(F(q + a) - F(q - a), F(q + b) - F(q - b)) * S.kant); knik = (n0 * n1).sum(1) < .9993
        if knik.any(): i = np.flatnonzero(knik); knik[i] = (shapely.distance(shapely.points(q[i]), VL) < 2e-5) if VL is not None else False   # alleen op een vouwlijn een echte knik; een ronde hoek loopt vloeiend door
        return np.where(knik[:, None], n1, n0).reshape(-1, 3, 3)   # vloeiende stukken: normaal precies op het punt, zodat buren gelijk zijn
    T = _tris(I, du, dv, L)
    if len(T): net.bij(_om_kant(F(T.reshape(-1, 2)).reshape(-1, 3, 3), S), _om_kant(nrm(T), S), mat, col, None if uv is None else _om_kant(uv(T.reshape(-1, 2)).reshape(-1, 3, 2), S))
    if rnd:
        R = P.difference(I); T = _tris(R, du, dv, L)
        if len(T):
            q = T.reshape(-1, 2); pt = shapely.points(q); d = shapely.distance(pt, P.boundary); buiten = d < 1e-6; n = S.N(q); near = shapely.get_coordinates(shapely.shortest_line(pt, I if not I.is_empty else P.centroid)).reshape(-1, 2, 2); w = near[:, 0] - near[:, 1]; w = w / np.linalg.norm(w, axis=1, keepdims=True).clip(1e-9)
            a, b = np.array([e, 0]), np.array([0, e]); Tu, Tv = (S.P(q + a) - S.P(q - a)) / (2 * e), (S.P(q + b) - S.P(q - b)) / (2 * e); out = norm(Tu * w[:, :1] + Tv * w[:, 1:]); O = f(q[:, 0], q[:, 1]) - np.where(buiten, rnd * .9, 0); nn = nrm(T).reshape(-1, 3); nn = np.where(buiten[:, None], norm(n * .42 + out * .91), nn)
            net.bij(_om_kant(_til(S, q, O).reshape(-1, 3, 3), S), _om_kant(nn.reshape(-1, 3, 3), S), mat, col)
    if wanden and diep:
        for g in stuk(P):
            for ring in [g.exterior] + list(g.interiors):
                C = _snij(ring, du, dv)
                A = np.concatenate([c[:-1] for c in C]); B = np.concatenate([c[1:] for c in C]); ok = np.linalg.norm(B - A, axis=1) > 1e-7; A, B = A[ok], B[ok]
                if (ring is g.exterior) != ring.is_ccw: A, B = B, A
                oa, ob = f(A[:, 0], A[:, 1]) - rnd * .9, f(B[:, 0], B[:, 1]) - rnd * .9; a1, b1 = _til(S, A, oa), _til(S, B, ob); a0, b0 = _til(S, A, oa + rnd * .9 - diep), _til(S, B, ob + rnd * .9 - diep); T = np.concatenate([np.stack([a0, b0, b1], 1), np.stack([a0, b1, a1], 1)]); T = _om_kant(T, S); n = norm(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0])); net.bij(T, np.repeat(n[:, None], 3, 1), mat if wand is None else wand, col)
def _snij(ring, du, dv):
    """rand opdelen op dezelfde rasterlijnen als de driehoeken; geeft per zijde een rij punten"""
    c = shapely.get_coordinates(ring); uit = []
    for a, b in zip(c, c[1:]):
        t = {0., 1.}
        for k, s in ((0, du), (1, dv)):
            lo, hi = sorted((a[k], b[k]))
            if hi - lo > 1e-9:
                for g in range(math.ceil(lo / s - 1e-9), math.floor(hi / s + 1e-9) + 1): q = (g * s - a[k]) / (b[k] - a[k]); t.add(min(1., max(0., q)))
        t = sorted(t); t = [q for i, q in enumerate(t) if i == 0 or q - t[i - 1] > 1e-7]
        if len(t) > 1: uit.append(np.array([a + (b - a) * q for q in t]))
    return uit
def _om_kant(T, S): return T[:, ::-1] if S.kant < 0 else T

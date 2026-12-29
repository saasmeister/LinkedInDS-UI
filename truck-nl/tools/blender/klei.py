"""klei.py: ronde, vloeiende vormen boetseren (motorfietsen, mensen).
Een vorm is een functie die per punt zegt hoe ver het van de huid ligt (negatief = binnenin). Samensmelten, uitsnijden en
afronden gaan daarmee vanzelf goed. `zet` maakt er driehoeken van, met de exacte normaal van de vorm, en plakt ze in een model.
Assen als overal in Blender: x rechts, y vooruit, z omhoog, meters."""
import bpy, bmesh, math, sys
import numpy as np
from mathutils import Vector, geometry
from huid import Q
import lib

# ---------- hulp ----------
def _a(*p): return np.array(p, float)
def pchip(P):
    """vloeiende lijn door (a, b)-punten zonder doorschieten"""
    P = sorted(P); X = np.array([p[0] for p in P], float); Y = np.array([p[1] for p in P], float)
    if len(X) == 1: return lambda x: np.full(np.shape(x), Y[0])
    h = np.diff(X); d = np.diff(Y) / h; m = np.zeros(len(X)); m[0], m[-1] = d[0], d[-1]
    for i in range(1, len(X) - 1):
        if d[i - 1] * d[i] > 0: w1, w2 = 2 * h[i] + h[i - 1], h[i] + 2 * h[i - 1]; m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i])
    def f(x):
        x = np.clip(x, X[0], X[-1]); i = np.clip(np.searchsorted(X, x) - 1, 0, len(h) - 1); t = (x - X[i]) / h[i]; t2, t3 = t * t, t * t * t
        return Y[i] * (2 * t3 - 3 * t2 + 1) + h[i] * m[i] * (t3 - 2 * t2 + t) + Y[i + 1] * (3 * t2 - 2 * t3) + h[i] * m[i + 1] * (t3 - t2)
    return f
def krom(P, n=7):
    """gesloten omtrek: vloeiend door de punten; een punt met een derde getal is een hoek"""
    N = len(P); H = [i for i, p in enumerate(P) if len(p) > 2]; Z = [np.array(p[:2], float) for p in P]; uit = []
    if not H: H = [None]
    def stuk(I, dicht=False):
        R = []
        for k in range(len(I) - 1 if not dicht else len(I)):
            b, c = Z[I[k]], Z[I[(k + 1) % len(I)]]; a = Z[I[k - 1]] if (dicht or k > 0) else 2 * b - c; d = Z[I[(k + 2) % len(I)]] if (dicht or k + 2 < len(I)) else 2 * c - b
            l1, l2, l3 = (max(np.linalg.norm(q) ** .5, 1e-6) for q in (b - a, c - b, d - c)); m1 = (b - a) / l1 - (c - a) / (l1 + l2) + (c - b) / l2; m2 = (c - b) / l2 - (d - b) / (l2 + l3) + (d - c) / l3; m1, m2 = m1 * l2, m2 * l2
            for t in np.arange(n) / n: R.append(b * (2 * t ** 3 - 3 * t ** 2 + 1) + m1 * (t ** 3 - 2 * t ** 2 + t) + c * (3 * t ** 2 - 2 * t ** 3) + m2 * (t ** 3 - t ** 2))
        return R
    if H == [None]: return np.array(stuk(list(range(N)), True))
    for a, b in zip(H, H[1:] + [H[0] + N]):
        I = [i % N for i in range(a, b + 1)]
        uit += [Z[I[0]]] if len(I) == 2 else stuk(I)
    return np.array(uit)
def veelhoek(P):
    """afstand tot een veelhoek in het platte vlak"""
    P = np.array(P, float); A, B = P, np.roll(P, -1, 0); E = B - A; L = (E * E).sum(1).clip(1e-12)
    def f(u, v):
        d = np.full(u.shape, 1e9); s = np.zeros(u.shape, bool)
        for (ax, ay), (ex, ey), (bx, by), l in zip(A, E, B, L):
            wx, wy = u - ax, v - ay; t = np.clip((wx * ex + wy * ey) / l, 0, 1); np.minimum(d, (wx - ex * t) ** 2 + (wy - ey * t) ** 2, out=d)
            c = (ay > v) != (by > v)
            if c.any(): s ^= c & (u < (bx - ax) * (v - ay) / ((by - ay) or 1e-12) + ax)
        return np.where(s, -1., 1.) * np.sqrt(d)
    return f
def zacht(d, b=.008):
    """max(0, d) met een ronde overgang over ongeveer b meter"""
    return .5 * (d + np.sqrt(d * d + b * b))
def smin(a, b, k):
    if k <= 0: return np.minimum(a, b)
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h)
def rmax(a, b, r):
    """doorsnede met een ronde rand van straal r"""
    if r <= 0: return np.maximum(a, b)
    return np.minimum(np.maximum(a, b), -r) + np.hypot(np.maximum(a + r, 0), np.maximum(b + r, 0))
def ruis(P, s, z=0.):
    """gladde ruis -1..1, golflengte s"""
    q = P / s + z; f = np.floor(q); t = q - f; t = t * t * (3 - 2 * t); f = f.astype('i8'); r = 0.
    for i in range(8):
        c = _a(i & 1, i >> 1 & 1, i >> 2 & 1); k = f + c.astype('i8'); h = (k[:, 0] * 374761393 + k[:, 1] * 668265263 + k[:, 2] * 1274126177) & 0x7fffffff; h = ((h ^ (h >> 13)) * 1103515245) & 0x7fffffff; r = r + (h / 0x3fffffff - 1) * np.prod(np.where(c > 0, t, 1 - t), 1)
    return r
def draai(rx=0., ry=0., rz=0.):
    a, b, c = rx, ry, rz; X = np.array([[1, 0, 0], [0, math.cos(a), -math.sin(a)], [0, math.sin(a), math.cos(a)]]); Y = np.array([[math.cos(b), 0, math.sin(b)], [0, 1, 0], [-math.sin(b), 0, math.cos(b)]]); Z = np.array([[math.cos(c), -math.sin(c), 0], [math.sin(c), math.cos(c), 0], [0, 0, 1]]); return Z @ Y @ X

# ---------- vormen ----------
class Vorm:
    def __init__(s, f, lo, hi): s.f, s.lo, s.hi = f, np.array(lo, float), np.array(hi, float)
    def __call__(s, P): return s.f(P)
    def plus(s, *V, k=0.):
        """samensmelten met een zachte overgang k"""
        W = [s, *V]
        def f(P):
            d = W[0].f(P)
            for w in W[1:]: d = smin(d, w.f(P), k)
            return d
        return Vorm(f, np.min([w.lo for w in W], 0) - k, np.max([w.hi for w in W], 0) + k)
    def min(s, *V, r=0.):
        """wegsnijden"""
        def f(P):
            d = s.f(P)
            for w in V: d = rmax(d, -w.f(P), r)
            return d
        return Vorm(f, s.lo, s.hi)
    def en(s, *V, r=0.):
        """alleen wat ze gemeen hebben"""
        def f(P):
            d = s.f(P)
            for w in V: d = rmax(d, w.f(P), r)
            return d
        return Vorm(f, np.max([s.lo] + [w.lo for w in V], 0), np.min([s.hi] + [w.hi for w in V], 0))
    def dik(s, d): return Vorm(lambda P: s.f(P) - d, s.lo - d, s.hi + d)
    def hol(s, t): return Vorm(lambda P: np.maximum(s.f(P), -s.f(P) - t), s.lo, s.hi)
    def ruw(s, a, l, z=0., rek=(1, 1, 1)):
        """plooien: a hoog, l lang"""
        e = np.array(rek, float); return Vorm(lambda P: s.f(P) - a * ruis(P / e, l, z) - a * .5 * ruis(P / e, l * .47, z + 7), s.lo - a, s.hi + a)
    def spiegel(s): return Vorm(lambda P: s.f(P * _a(-1, 1, 1)), _a(-s.hi[0], s.lo[1], s.lo[2]), _a(-s.lo[0], s.hi[1], s.hi[2]))
    def beide(s, k=0.): return s.plus(s.spiegel(), k=k)
    def zet(s, R=None, t=(0, 0, 0)):
        """draaien (matrix) en verschuiven"""
        R = np.eye(3) if R is None else np.array(R, float); t = np.array(t, float); H = np.array([[x, y, z] for x in (s.lo[0], s.hi[0]) for y in (s.lo[1], s.hi[1]) for z in (s.lo[2], s.hi[2])]) @ R.T + t
        return Vorm(lambda P: s.f((P - t) @ R), H.min(0), H.max(0))
def bol(c, r, R=None):
    r = np.full(3, r, float) if np.isscalar(r) else np.array(r, float)
    def f(P): k0 = np.linalg.norm(P / r, axis=1); k1 = np.linalg.norm(P / (r * r), axis=1); return k0 * (k0 - 1) / np.maximum(k1, 1e-9)
    return Vorm(f, -r, r).zet(R, c)
def doos(c, m, r=0., R=None):
    """m: maten; r: ronding"""
    h = np.array(m, float) / 2
    def f(P): q = np.abs(P) - h + r; return np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(1), 0) - r
    return Vorm(f, -h, h).zet(R, c)
def buis(P, r, k=.0, plat=None):
    """ronde buis door punten; r: getal of per punt; plat=(richting, factor): platgedrukt in die richting"""
    P = [np.array(p, float) for p in P]; r = [r] * len(P) if np.isscalar(r) else list(r); R = max(r)
    if plat is not None: n = np.array(plat[0], float); n /= np.linalg.norm(n); pf = plat[1]
    def f(X):
        d = None
        for a, b, ra, rb in zip(P, P[1:], r, r[1:]):
            v = b - a; w = X - a; t = np.clip(w @ v / max(v @ v, 1e-12), 0, 1); q = w - t[:, None] * v
            if plat is not None: s_ = q @ n; q = q + np.outer(s_ * (1 / pf - 1), n)
            e = np.linalg.norm(q, axis=1) - (ra + (rb - ra) * t); d = e if d is None else smin(d, e, k)
        return d
    return Vorm(f, np.min(P, 0) - R, np.max(P, 0) + R)
def rol(c, r, l, as_='x', rand=0., R=None):
    """cilinder langs een as, met afgeronde randen"""
    i = 'xyz'.index(as_); u, v = [j for j in range(3) if j != i]; h = np.full(3, r, float); h[i] = l / 2
    return Vorm(lambda P: rmax(np.hypot(P[:, u], P[:, v]) - r, np.abs(P[:, i]) - l / 2, rand), -h, h).zet(R, c)
def helft(p, n):
    """alles achter een vlak door p met normaal n"""
    p, n = np.array(p, float), np.array(n, float); n = n / np.linalg.norm(n); return Vorm(lambda P: (P - p) @ n, (-9, -9, -9), (9, 9, 9))
def zij(P, w, r=.01, x0=0., hoek=False):
    """omtrek van opzij (y, z) maal halve breedte w: getal, of functie van (y, z). Rand afgerond met r. x0: midden van het onderdeel"""
    K = np.array([p[:2] for p in P], float) if hoek else krom(P); g = veelhoek(K); W = (lambda y, z: w) if np.isscalar(w) else w
    ys, zs = np.meshgrid(np.linspace(K[:, 0].min(), K[:, 0].max(), 24), np.linspace(K[:, 1].min(), K[:, 1].max(), 24)); wm = float(np.max(W(ys.ravel(), zs.ravel()))) + .004
    def f(X):
        y, z = X[:, 1], X[:, 2]; e = .004; b = W(y, z)
        if not np.isscalar(b): gy = (W(y + e, z) - b) / e; gz = (W(y, z + e) - b) / e; c = 1 / np.sqrt(1 + np.minimum(gy * gy + gz * gz, 9.))
        else: c = 1.
        return rmax(g(y, z), (np.abs(X[:, 0] - x0) - b) * c, r)
    return Vorm(f, (x0 - wm, K[:, 0].min(), K[:, 1].min()), (x0 + wm, K[:, 0].max(), K[:, 1].max()))
def voor(P):
    """omtrek van voren (x links-rechts, z), oneindig diep"""
    G = krom(P); g = veelhoek(G); return Vorm(lambda X: g(X[:, 0], X[:, 2]), (G[:, 0].min(), -9, G[:, 1].min()), (G[:, 0].max(), 9, G[:, 1].max()))
def breed(langs=None, hoog=None, bol_=None):
    """halve breedte uit een lijn over de lengte [(y, w)] en een factor over de hoogte [(z, f)]"""
    a = pchip(langs) if langs else None; b = pchip(hoog) if hoog else None
    return lambda y, z: (a(y) if a else 1.) * (b(z) if b else 1.)
def rbf(P, glad=1e-6):
    """glad oppervlak w(y, z) door losse punten (y, z, w)"""
    P = np.array(P, float); n = len(P); X = P[:, :2]; ph = lambda r2: np.where(r2 > 1e-12, r2 * np.log(np.maximum(r2, 1e-12)), 0.); D = ((X[:, None] - X[None]) ** 2).sum(-1); A = np.zeros((n + 3, n + 3)); A[:n, :n] = ph(D) + glad * np.eye(n); A[:n, n] = 1; A[:n, n + 1:] = X; A[n, :n] = 1; A[n + 1:, :n] = X.T; c = np.linalg.solve(A, np.r_[P[:, 2], 0, 0, 0])
    def f(y, z):
        s = c[n] + c[n + 1] * y + c[n + 2] * z
        for (a, b), w in zip(X, c[:n]): s = s + w * ph((y - a) ** 2 + (z - b) ** 2)
        return s
    return f

def vouw(P, E=()):
    """halve breedte als gevouwen plaat: vlakke stukken tussen de punten (y, z, w); E: paren puntnummers die een vouw moeten zijn"""
    P = np.array(P, float); V, _, F, O, *_r = geometry.delaunay_2d_cdt([Vector(q) for q in P[:, :2]], list(E), [], 0, 1e-7); D = []
    for f in F:
        q = P[[O[i][0] for i in f]]; A = np.column_stack([q[:, :2], np.ones(3)])
        if abs(np.linalg.det(A)) > 1e-9: B = np.linalg.inv(A); D.append((B, B @ q[:, 2]))
    def f(y, z):
        X = np.stack([y, z, np.ones_like(y)], -1); best = np.full(len(y), -1e9); w = np.zeros(len(y))
        for B, c in D: b = (X @ B).min(1); k = b > best; best[k] = b[k]; w[k] = (X @ c)[k]
        return w
    return f

# ---------- van vorm naar driehoeken ----------
def _huid(V, h):
    """net langs de huid: rasterpunten bij de huid uitrekenen, per cel een punt, daarna precies op de huid schuiven"""
    B = 8; lo = V.lo - 2.5 * h; n = np.ceil((V.hi - V.lo + 5 * h) / (h * B)).astype(int); c = np.stack(np.meshgrid(*[np.arange(k) for k in n], indexing='ij'), -1).reshape(-1, 3)
    d = V(lo + (c * B + B / 2 - .5) * h); D = np.repeat(np.repeat(np.repeat(np.where(d < 0, -1., 1.).reshape(n), B, 0), B, 1), B, 2).astype('f4'); a = c[np.abs(d) < h * B * 1.35]; s = np.stack(np.meshgrid(*[np.arange(B)] * 3, indexing='ij'), -1).reshape(-1, 3)
    for k in range(0, len(a), 400): q = (a[k:k + 400, None] * B + s[None]).reshape(-1, 3); D[q[:, 0], q[:, 1], q[:, 2]] = V(lo + q * h)
    S = D < 0; H = [(i, j, k) for i in (0, 1) for j in (0, 1) for k in (0, 1)]; N = np.array(S.shape); som = sum(S[i:N[0] - 1 + i, j:N[1] - 1 + j, k:N[2] - 1 + k].astype('u1') for i, j, k in H); act = (som > 0) & (som < 8); I = np.argwhere(act)
    if not len(I): return np.zeros((0, 3)), np.zeros((0, 4), int)
    nr = np.full(act.shape, -1, 'i8'); nr[act] = np.arange(len(I)); P = np.zeros((len(I), 3)); W = np.zeros(len(I))
    for i, p in enumerate(H):
        for as_ in range(3):
            if p[as_]: continue
            q = list(p); q[as_] = 1; da = D[tuple((I + p).T)]; db = D[tuple((I + q).T)]; m = (da < 0) != (db < 0); t = da[m] / (da[m] - db[m]); e = np.tile(np.array(p, float), (m.sum(), 1)); e[:, as_] = t; P[m] += e; W[m] += 1
    P = lo + (I + P / W[:, None]) * h; F = []
    for as_ in range(3):
        u, v = [(1, 2), (2, 0), (0, 1)][as_]; sl0 = [slice(1, None)] * 3; sl0[as_] = slice(None, -1); sl1 = list(sl0); sl1[as_] = slice(1, None); a_, b_ = S[tuple(sl0)], S[tuple(sl1)]; w = np.argwhere(a_ != b_); o = np.ones(3, int); o[as_] = 0; w = w + o; eu, ev = np.eye(3, dtype=int)[u], np.eye(3, dtype=int)[v]
        q = np.stack([nr[tuple((w - x).T)] for x in (0 * eu, eu, eu + ev, ev)], 1); uit = S[tuple(w.T)]; q[~uit] = q[~uit][:, ::-1]; F.append(q[(q >= 0).all(1)])
    P = _op(V, P, h, 3); return P, np.concatenate(F)
def helling(V, P, e=6e-4): return np.stack([V(P + e * _a(*(i == j for j in range(3)))) - V(P - e * _a(*(i == j for j in range(3)))) for i in range(3)], 1) / (2 * e)
def _op(V, P, h, n=2):
    """punten precies op de huid schuiven"""
    for _ in range(n): g = helling(V, P); P = P - g * np.clip(V(P) / np.maximum((g * g).sum(1), .09), -h, h)[:, None]
    return P
TEL = []
class _Net:
    """dit leest lib.M.net"""
    def __init__(s, *a): s.a = a; s.p = True
    def alles(s): return s.a
def _bundel(T, N, hoek=.955):
    """normalen rond een hoekpunt die bijna gelijk zijn gelijktrekken: dan kunnen driehoeken dat punt delen en blijft het bestand klein"""
    v = T.ravel(); n = N.reshape(-1, 3).copy(); i = np.arange(len(v))
    for _ in range(7):
        if not len(i): break
        _, e, inv = np.unique(v[i], return_index=True, return_inverse=True); m = n[i]; mee = (m * m[e][inv]).sum(1) > hoek; S = np.zeros((len(e), 3)); np.add.at(S, inv[mee], m[mee]); S /= np.linalg.norm(S, axis=1, keepdims=True).clip(1e-9); n[i[mee]] = S[inv[mee]]; i = i[~mee]
    return n.reshape(-1, 3, 3)
def driehoeken(V, tri, h=None, snij=(), buiten=None):
    """punten (t,3,3) en normalen (t,3,3); tri = hoeveel driehoeken het ongeveer mogen worden; snij: vlakken (punt, normaal[, voorwaarde]) waar het net langs wordt gesneden"""
    m = V.hi - V.lo; opp = 2 * (m[0] * m[1] + m[1] * m[2] + m[0] * m[2]) * .8; h = h or float(np.clip((opp / (tri * 7)) ** .5, .0022, .03)); P, F = _huid(V, h)
    if buiten is not None and len(F): F = F[(buiten(P) > -.0045 - h)[F].any(1)]
    if not len(F): return np.zeros((0, 3, 3)), np.zeros((0, 3, 3))
    if buiten is not None: u, F = np.unique(F, return_inverse=True); F = F.reshape(-1, 4); P = P[u]
    me = bpy.data.meshes.new('klei'); me.from_pydata(P.tolist(), [], F.tolist()); o = bpy.data.objects.new('klei', me); bpy.context.scene.collection.objects.link(o); t = o.modifiers.new('t', 'TRIANGULATE'); t.quad_method = 'SHORTEST_DIAGONAL'; d = o.modifiers.new('d', 'DECIMATE'); d.ratio = min(1., tri / (2 * len(F))); bpy.context.view_layer.update()
    b = bmesh.new(); b.from_object(o, bpy.context.evaluated_depsgraph_get()); bpy.data.objects.remove(o); bpy.data.meshes.remove(me)
    for s in snij:
        p, n = Vector(s[0]), Vector(s[1]); G = [f for f in b.faces if len(s) < 3 or s[2](np.array(f.calc_center_median()))]; bmesh.ops.bisect_plane(b, geom=list({x for f in G for x in (*f.verts, *f.edges)}) + G, plane_co=p, plane_no=n, dist=2e-4)
    bmesh.ops.triangulate(b, faces=b.faces[:]); b.verts.ensure_lookup_table(); b.verts.index_update(); P = np.array([v.co[:] for v in b.verts]); T = np.array([[v.index for v in f.verts] for f in b.faces]); b.free()
    R = _op(V, P, h * .6, 2) if not snij else P; T = T[(T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 0] != T[:, 2])]; X = R[T]; op = np.linalg.norm(np.cross(X[:, 1] - X[:, 0], X[:, 2] - X[:, 0]), axis=1); X = X[op > 1e-9]; T = T[op > 1e-9]
    # normaal per hoek: die van de vorm zelf; waar een scherpe rand loopt, die van de eigen kant
    nv = helling(V, R); nv /= np.linalg.norm(nv, axis=1, keepdims=True).clip(1e-9); C = X.mean(1, keepdims=True); Y = X + (C - X) * .22; nt = helling(V, _op(V, Y.reshape(-1, 3), h * .5, 1)); nt /= np.linalg.norm(nt, axis=1, keepdims=True).clip(1e-9); nt = nt.reshape(-1, 3, 3); N = nv[T]; scherp = (N * nt).sum(-1) < .86; N[scherp] = nt[scherp]; N = _bundel(T, N)
    fn = np.cross(X[:, 1] - X[:, 0], X[:, 2] - X[:, 0]); fout = (N.mean(1) * fn).sum(1) < 0; X[fout] = X[fout][:, ::-1]; N[fout] = N[fout][:, ::-1]; return X, N
def _fijner(X, N, g, mag, tol=.0008, klein=.004):
    """driehoeken rond hoeken en bochten van een kleurvlak kleiner maken, zonder losse randen: een gedeelde zijde wordt aan beide kanten gesplitst. Geeft ook terug uit welke driehoek elk stuk komt"""
    oud = np.arange(len(X)); W = np.array([[1, 0, 0], [0, 1, 0], [0, 0, 1], [.5, .5, 0], [0, .5, .5], [.5, 0, .5], [1 / 3, 1 / 3, 1 / 3]])
    for _ in range(9):
        q = np.einsum('ij,tjk->tik', W, X); d = g(q.reshape(-1, 3)).reshape(-1, 7); krom_ = np.abs(d - d[:, :3] @ W.T).max(1); L = np.linalg.norm(X - np.roll(X, -1, 1), axis=2); nodig = mag[oud] & (d.min(1) < 0) & (d.max(1) > 0) & (krom_ > tol) & (L.max(1) > klein)
        if not nodig.any(): break
        _, inv = np.unique(np.round(X.reshape(-1, 3), 6), axis=0, return_inverse=True); T = inv.reshape(-1, 3); K_ = np.sort(np.stack([T, np.roll(T, -1, 1)], 2), 2); K_ = K_[..., 0] * (T.max() + 1) + K_[..., 1]; merk = np.isin(K_, K_[nodig, L[nodig].argmax(1)]); n = merk.sum(1); h = n == 0; uX, uN, uo = [X[h]], [N[h]], [oud[h]]
        for a in (1, 2, 3):
            w = np.nonzero(n == a)[0]
            if not len(w): continue
            k = np.zeros(len(w), int) if a == 3 else merk[w].argmax(1) if a == 1 else (~merk[w]).argmin(1) * 0 + np.where(~merk[w][:, 2], 0, np.where(~merk[w][:, 0], 1, 2)); o = (k[:, None] + np.arange(3)) % 3; P, M = X[w[:, None], o], N[w[:, None], o]; m = (P + np.roll(P, -1, 1)) / 2; c = M + np.roll(M, -1, 1); c /= np.linalg.norm(c, axis=2, keepdims=True).clip(1e-9); A, B, C, D, E_, F_ = (P[:, 0], M[:, 0]), (P[:, 1], M[:, 1]), (P[:, 2], M[:, 2]), (m[:, 0], c[:, 0]), (m[:, 1], c[:, 1]), (m[:, 2], c[:, 2])
            for f in {1: ((A, D, C), (D, B, C)), 2: ((D, B, E_), (A, D, E_), (A, E_, C)), 3: ((A, D, F_), (D, B, E_), (F_, E_, C), (D, E_, F_))}[a]: uX.append(np.stack([q[0] for q in f], 1)); uN.append(np.stack([q[1] for q in f], 1)); uo.append(oud[w])
        X, N, oud = np.concatenate(uX), np.concatenate(uN), np.concatenate(uo)
    return X, N, oud
def _klief(X, N, g, V, mag):
    """driehoeken (t,3,3) doorsnijden langs g = 0, zodat een kleurvlak een strakke rand krijgt. mag: welke driehoeken meedoen. Geeft ook terug welke binnen liggen (g < 0)"""
    q, inv = np.unique(np.round(X.reshape(-1, 3), 6), axis=0, return_inverse=True); T = inv.reshape(-1, 3); d = g(q); rl = np.zeros(len(q)); np.maximum.at(rl, T.ravel(), np.linalg.norm(X - np.roll(X, -1, 1), axis=2).max(1).repeat(3)); d[np.abs(d) < rl * .06] = 0.; s = np.sign(d)[T]; snijdt = mag & (s.min(1) < 0) & (s.max(1) > 0)
    houd = ~snijdt; uX, uN = [X[houd]], [N[houd]]; bi = [mag[houd] & (np.where(s[houd] == 0, 0, s[houd]).sum(1) < 0)]; I = np.nonzero(snijdt)[0]
    if len(I):
        # draai zo dat hoek 0 alleen staat (of nul is tussen twee tekens in)
        S = s[I]; P, M = X[I].copy(), N[I].copy(); D = d[T[I]].copy(); nul = (S == 0).any(1); k = np.where(nul, np.argmax(S == 0, 1), np.argmax(S == -np.sign(S.sum(1))[:, None], 1)); rij = np.arange(len(I))[:, None]; o = (k[:, None] + np.arange(3)) % 3; P, M, D = P[rij, o], M[rij, o], D[rij, o]
        def kruis(a, b, da, db, na, nb):
            lo, hi = np.zeros(len(a)), np.ones(len(a)); sa = np.sign(da)
            for _ in range(9): m = (lo + hi) / 2; w = np.sign(g(a + (b - a) * m[:, None])) == sa; lo, hi = np.where(w, m, lo), np.where(w, hi, m)
            m = ((lo + hi) / 2)[:, None]; p = a + (b - a) * m; n = na + (nb - na) * m; return p, n / np.linalg.norm(n, axis=1, keepdims=True).clip(1e-9)
        z = nul
        if z.any():
            A, na = P[z], M[z]; p, n = kruis(A[:, 1], A[:, 2], D[z][:, 1], D[z][:, 2], na[:, 1], na[:, 2])
            for tri, nn, te in ((np.stack([A[:, 0], A[:, 1], p], 1), np.stack([na[:, 0], na[:, 1], n], 1), D[z][:, 1]), (np.stack([A[:, 0], p, A[:, 2]], 1), np.stack([na[:, 0], n, na[:, 2]], 1), D[z][:, 2])): uX.append(tri); uN.append(nn); bi.append(te < 0)
        z = ~z
        if z.any():
            A, na, dd = P[z], M[z], D[z]; p, n = kruis(A[:, 0], A[:, 1], dd[:, 0], dd[:, 1], na[:, 0], na[:, 1]); q_, nq = kruis(A[:, 0], A[:, 2], dd[:, 0], dd[:, 2], na[:, 0], na[:, 2])
            for tri, nn, te in ((np.stack([A[:, 0], p, q_], 1), np.stack([na[:, 0], n, nq], 1), dd[:, 0]), (np.stack([p, A[:, 1], A[:, 2]], 1), np.stack([n, na[:, 1], na[:, 2]], 1), dd[:, 1]), (np.stack([p, A[:, 2], q_], 1), np.stack([n, na[:, 2], nq], 1), dd[:, 1])): uX.append(tri); uN.append(nn); bi.append(te < 0)
    return np.concatenate(uX), np.concatenate(uN), np.concatenate(bi), np.concatenate([np.nonzero(houd)[0]] + [I[q] for q in (([nul, nul] if len(I) and nul.any() else []) + ([~nul] * 3 if len(I) and (~nul).any() else []))]) if len(I) else np.nonzero(houd)[0]
def vlek(P, kant, mat, col=(1, 1, 1), extra=None):
    """kleurvlak voor zet(gebied=[...]). P: veelhoek of shapely-figuur; kant r/l: (y, z) van opzij, x: van opzij door en door, v/a: (x, z) van voren of achteren, b: (x, y) van boven; extra: nog een grens als functie (negatief = binnen)"""
    ring = [np.array(P)] if not hasattr(P, 'exterior') else [np.array(P.exterior.coords)[:-1]] + [np.array(q.coords)[:-1] for q in P.interiors]; F_ = [veelhoek(q) for q in ring]; i, j = {'r': (1, 2), 'l': (1, 2), 'x': (1, 2), 'v': (0, 2), 'a': (0, 2), 'b': (0, 1)}[kant]; ri = {'r': (1., 0, 0), 'l': (-1., 0, 0), 'v': (0, 1., 0), 'a': (0, -1., 0), 'b': (0, 0, 1.), 'x': (0, 0, 0)}[kant]
    def g(X):
        d = F_[0](X[:, i], X[:, j])
        for h in F_[1:]: d = np.maximum(d, -h(X[:, i], X[:, j]))
        return d if extra is None else np.maximum(d, extra(X))
    return g, (lambda C, N: N @ np.array(ri) > (.02 if kant != 'x' else -1)), mat, col
def _kruimels(X, N, deel=.02):
    """losse kruimels weglaten: samenhangende stukken met minder dan dit deel van het oppervlak van het grootste stuk"""
    _, inv = np.unique(np.round(X.reshape(-1, 3), 6), axis=0, return_inverse=True); T = inv.reshape(-1, 3); L = np.arange(T.max() + 1)
    while True:
        q = L[T].min(1); n = L.copy(); np.minimum.at(n, T.ravel(), q.repeat(3)); n = n[n]
        if (n == L).all(): break
        L = n
    k = L[T[:, 0]]; op = np.bincount(k, np.linalg.norm(np.cross(X[:, 1] - X[:, 0], X[:, 2] - X[:, 0]), axis=1)); w = op[k] > deel * op.max(); return X[w], N[w]
def zet(m, V, mat, tri=(3000, 800, 200), col=(1, 1, 1), snij=(), kies=None, h=None, spiegel=False, buiten=None, gebied=()):
    """vorm in model m plakken, met spiegel=True ook aan de andere kant. tri: driehoeken per detailniveau (dichtbij, middel, ver; 0 = weglaten). kies(C): (materiaal, kleur) per driehoek, C = middelpunten; buiten: vorm waar dit als een schil omheen ligt, wat daarbinnen valt vervalt; gebied: kleurvlakken met strakke randen (zie vlek)"""
    n = tri[2 - Q.fijn] if not np.isscalar(tri) else tri
    if not n: return
    X, N = driehoeken(V, n, h, snij if Q.fijn else (), buiten); X, N = _kruimels(X, N) if len(X) else (X, N); t = len(X); TEL.append((sys._getframe(2).f_lineno, t * (2 if spiegel else 1)))
    if not t: return
    mt = np.full(t, mat, int); kl = np.tile(np.array(col, float), (t, 1))
    if kies is not None: mt, kl = kies(X.mean(1), mt, kl)
    for g, mag, mt_, kl_ in gebied:
        w = mag(X.mean(1), N.mean(1))
        if Q.fijn: X, N, o1 = _fijner(X, N, g, w, *((.0011, .006) if Q.fijn == 2 else (.006, .03))); mt, kl, w = mt[o1], kl[o1], w[o1]
        X, N, bi, o2 = _klief(X, N, g, V, w); mt, kl = mt[o2], kl[o2]; mt[bi] = mt_; kl[bi] = kl_
    t = len(X); m.net(_Net(X, N, mt, kl, np.zeros((t, 3, 2))))
    if spiegel: q = np.array([-1., 1, 1]); m.net(_Net((X * q)[:, ::-1], (N * q)[:, ::-1], mt, kl, np.zeros((t, 3, 2))))
def plak(m, V, G, p, u, v, d, mat, col=(1, 1, 1), stap=.02, van=2.):
    """plaatje van dikte d dat de vorm volgt: figuur G (shapely) met strakke zijkanten op vorm V"""
    import shapely
    opdruk(m, V, G, p, u, v, mat, col, d, stap, van); p, u, v = (np.array(q, float) for q in (p, u, v)); u /= np.linalg.norm(u); n = np.cross(u, v); n /= np.linalg.norm(n); X, N = [], []
    for g in (G.geoms if hasattr(G, 'geoms') else [G]):
        g = shapely.segmentize(g, stap)
        for q in (g.exterior, *g.interiors):
            r = np.array(q.coords)[:-1]; P = p + r[:, :1] * u + r[:, 1:] * v + n * van
            for _ in range(60): P = P - n * np.maximum(V(P), -.01)[:, None] * .9
            ok = np.abs(V(P)) < .003; ok &= np.roll(ok, -1); h = helling(V, P); h /= np.linalg.norm(h, axis=1, keepdims=True).clip(1e-9); a, b = P - h * .003, P + h * d; a2, b2 = np.roll(a, -1, 0), np.roll(b, -1, 0); w = np.cross(b - a, a2 - a); w /= np.linalg.norm(w, axis=1, keepdims=True).clip(1e-9); m_ = (r + np.roll(r, -1, 0)) / 2; q2 = np.column_stack([w @ u, w @ v]); w *= np.where(shapely.contains_xy(g, *(m_ + q2 * 1e-4).T), -1., 1.)[:, None]
            for t in (np.stack([a, a2, b2], 1), np.stack([a, b2, b], 1)): f = (np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]) * w).sum(1) < 0; t[f] = t[f][:, ::-1]; X.append(t[ok]); N.append(np.repeat(w[:, None], 3, 1)[ok])
    X, N = np.concatenate(X), np.concatenate(N); t = len(X); m.net(_Net(X, N, np.full(t, mat), np.tile(np.array(col, float), (t, 1)), np.zeros((t, 3, 2))))
def facetten(m, V, G, p, u, v, nx, ny, mat, col=(1, 1, 1), o=.001, bol=(.30, .12), van=2.):
    """reflector met ribbels: figuur G in nx bij ny vakken, elk vakje met zijn eigen bolling (dwars, hoog) en tint"""
    import shapely
    p, u, v = (np.array(q, float) for q in (p, u, v)); n = np.cross(u, v); x0, y0, x1, y1 = G.bounds; X, N, C = [], [], []; dx, dy = (x1 - x0) / nx, (y1 - y0) / ny
    for i in range(nx):
        for j in range(ny):
            g = G.intersection(shapely.box(x0 + i * dx, y0 + j * dy, x0 + (i + 1) * dx, y0 + (j + 1) * dy))
            if g.is_empty or g.geom_type != 'Polygon' or g.area < dx * dy * .08: continue
            r = np.array(shapely.segmentize(g, max(dx, dy) * .6).exterior.coords); c = np.array([[x0 + (i + .5) * dx, y0 + (j + .5) * dy]]); q = np.concatenate([c, r]); P = p + q[:, :1] * u + q[:, 1:] * v + n * van
            for _ in range(60): P = P - n * np.maximum(V(P), -.01)[:, None] * .9
            if (np.abs(V(P)) > .004).any(): continue
            B = helling(V, P); B /= np.linalg.norm(B, axis=1, keepdims=True).clip(1e-9); P = P + B * o; B = B + bol[0] * ((q[:, :1] - c[:, :1]) / dx * 2) * u + bol[1] * (((q[:, 1:] - c[:, 1:]) / dy * 2) + .8 * math.sin(3.1 * i + 5.3 * j)) * v; B /= np.linalg.norm(B, axis=1, keepdims=True)
            for k in range(1, len(q) - 1):
                f = [0, k, k + 1]
                if np.cross(P[k] - P[0], P[k + 1] - P[0]) @ n < 0: f = [0, k + 1, k]
                X.append(P[f]); N.append(B[f]); C.append(.86 + .14 * math.sin(7.7 * i + 4.1 * j))
    if X: t = len(X); m.net(_Net(np.array(X), np.array(N), np.full(t, mat), np.array(col, float) * np.array(C)[:, None], np.zeros((t, 3, 2))))
def opdruk(m, V, G, p, u, v, mat, col=(1, 1, 1), o=.0016, stap=.03, van=.25):
    """platte figuur G (shapely, in meters) op een vorm drukken: p = middelpunt, u en v = richtingen. Kijkt vanaf `van` meter langs -n"""
    import shapely
    p, u, v = (np.array(q, float) for q in (p, u, v)); u /= np.linalg.norm(u); n = np.cross(u, v); n /= np.linalg.norm(n); v = np.cross(n, u)
    for g in (G.geoms if hasattr(G, 'geoms') else [G]):
        if g.is_empty: continue
        g = shapely.segmentize(g, stap); R = [np.array(q.coords)[:-1] for q in (g.exterior, *g.interiors)]; x0, y0, x1, y1 = g.bounds; gx, gy = np.meshgrid(np.arange(x0 + stap / 2, x1, stap), np.arange(y0 + stap / 2, y1, stap)); bi = shapely.contains_xy(g.buffer(-stap * .3), gx.ravel(), gy.ravel()); pt = np.concatenate(R + [np.column_stack([gx.ravel()[bi], gy.ravel()[bi]])]); E = []; k = 0
        for r in R: E += [(k + i, k + (i + 1) % len(r)) for i in range(len(r))]; k += len(r)
        c, _, F, *_r = geometry.delaunay_2d_cdt([Vector(q) for q in pt], E, [], 0, 1e-6); c = np.array([q[:] for q in c]); F = np.array([f for f in F if len(f) == 3]);
        if not len(F): continue
        F = F[shapely.contains_xy(g, *c[F].mean(1).T)]; X = p + c[:, :1] * u + c[:, 1:2] * v + n * van
        for _ in range(60): X = X - n * np.maximum(V(X), -.01)[:, None] * .9
        raak = np.abs(V(X)) < .003; N = helling(V, X); N /= np.linalg.norm(N, axis=1, keepdims=True).clip(1e-9); raak &= N @ n > .05; F = F[raak[F].all(1)]; X = X + N * o
        if not len(F): continue
        T = X[F]; NN = N[F]; f = (np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]) @ n) < 0; T[f] = T[f][:, ::-1]; NN[f] = NN[f][:, ::-1]; t = len(T); TEL.append((sys._getframe(2).f_lineno, t)); m.net(_Net(T, NN, np.full(t, mat), np.tile(np.array(col, float), (t, 1)), np.zeros((t, 3, 2))))
def plaat3(m, G, p, u, v, d, mat, col=None, zicht=0):
    """vlakke plaat van dikte d uit figuur G (shapely, gaten mogen) in het vlak door p met richtingen u en v. zicht: alleen de kant op die richting krijgt gaten, zonder wanden erin"""
    import shapely
    from shapely.geometry import Polygon
    p, u, v = (np.array(q, float) for q in (p, u, v)); n = np.cross(u, v); X, N = [], []
    def vlak(g):
        R = [np.array(q.coords)[:-1] for q in (g.exterior, *g.interiors)]; pt = np.concatenate(R); E = []; k = 0
        for r in R: E += [(k + i, k + (i + 1) % len(r)) for i in range(len(r))]; k += len(r)
        c, _, F, *_r = geometry.delaunay_2d_cdt([Vector(q) for q in pt], E, [], 0, 1e-7); c = np.array([q[:] for q in c]); F = np.array([f for f in F if len(f) == 3]); F = F[shapely.contains_xy(g, *c[F].mean(1).T)]; T = (p + c[:, :1] * u + c[:, 1:2] * v)[F]; om = (np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]) @ n) < 0; T[om] = T[om][:, ::-1]; return T
    for g in (G.geoms if hasattr(G, 'geoms') else [G]):
        if g.is_empty: continue
        dicht = Polygon(g.exterior, [q for q in g.interiors if not zicht or Polygon(q).area > 2e-4]); A, B = vlak(g), (vlak(dicht) if zicht else None); B = A if B is None else B
        if zicht < 0: A, B = B, A
        X += [A + n * d / 2, B[:, ::-1] - n * d / 2]; N += [np.tile(n, (len(A), 3, 1)), np.tile(-n, (len(B), 3, 1))]
        for q_ in (dicht.exterior, *dicht.interiors):
            r = np.array(q_.coords)[:-1]; a = p + r[:, :1] * u + r[:, 1:2] * v; b = np.roll(a, -1, 0); q = np.cross(b - a, n); q /= np.linalg.norm(q, axis=1, keepdims=True).clip(1e-9); m_ = (r + np.roll(r, -1, 0)) / 2; q2 = np.column_stack([q @ u, q @ v]); s = np.where(shapely.contains_xy(dicht, *(m_ + q2 * 1e-5).T), -1., 1.)[:, None]; q = q * s; A, B, C, D = a - n * d / 2, b - n * d / 2, b + n * d / 2, a + n * d / 2
            for t in (np.stack([A, B, C], 1), np.stack([A, C, D], 1)): f = (np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]) * q).sum(1) < 0; t[f] = t[f][:, ::-1]; X.append(t); N.append(np.repeat(q[:, None], 3, 1))
    X, N = np.concatenate(X), np.concatenate(N); t = len(X); TEL.append((sys._getframe(1).f_lineno, t)); m.net(_Net(X, N, np.full(t, mat), np.tile(np.array(col or (1, 1, 1), float), (t, 1)), np.zeros((t, 3, 2))))

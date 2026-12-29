"""Gladde vormen voor het interieur: krommen, geveegde profielen, ronde kussens. Zuiver numpy; vult een huid.Net (meters, Blender-assen)."""
import numpy as np, math
from huid import Net, Vlak, norm, gl

class Plat(Vlak):
    """plat vlak: O oorsprong, U en V de assen; N = U x V wijst naar de kijker"""
    def __init__(s, O, U, V): s.O = np.array(O, float); s.U = norm(np.array(U, float)); V = np.array(V, float); s.V = norm(V - s.U * (V @ s.U)); s.n = np.cross(s.U, s.V)
    def P(s, uv): uv = np.atleast_2d(np.asarray(uv, float)); return s.O + uv[:, :1] * s.U + uv[:, 1:2] * s.V
    def N(s, uv, e=0): return np.broadcast_to(s.n, (len(np.atleast_2d(uv)), 3))
    def p(s, u, v, d=0.): return s.O + s.U * u + s.V * v + s.n * d

# ---------- krommen ----------
def kromme(P, dicht=False):
    """vloeiende lijn door de punten P (n,k). Geeft f(t) met t 0..1 naar lengte"""
    P = np.array(P, float); n = len(P)
    if dicht: P = np.concatenate([P[-3:], P, P[:4]])
    t = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1) ** .75)].clip(0); m = len(P); h = np.diff(t).clip(1e-9); A = np.zeros((m, m)); b = np.zeros((m, P.shape[1])); A[0, 0] = A[-1, -1] = 1
    for i in range(1, m - 1): A[i, i - 1], A[i, i], A[i, i + 1] = h[i - 1], 2 * (h[i - 1] + h[i]), h[i]; b[i] = 6 * ((P[i + 1] - P[i]) / h[i] - (P[i] - P[i - 1]) / h[i - 1])
    M = np.linalg.solve(A, b)
    def g(x):
        x = np.clip(np.atleast_1d(np.asarray(x, float)), t[0], t[-1]); i = np.clip(np.searchsorted(t, x, side='right') - 1, 0, m - 2); H = h[i][:, None]; a = (t[i + 1] - x)[:, None]; c = (x - t[i])[:, None]
        return (M[i] * a ** 3 + M[i + 1] * c ** 3) / (6 * H) + (P[i] / H - M[i] * H / 6) * a + (P[i + 1] / H - M[i + 1] * H / 6) * c
    a, b_ = (t[3], t[3 + n]) if dicht else (t[0], t[-1]); X = np.linspace(a, b_, max(200, 24 * n)); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(g(X), axis=0), axis=1))]
    f = lambda s: g(np.interp(np.atleast_1d(np.asarray(s, float)) * L[-1], L, X)); f.lengte = L[-1]; f.op = lambda k: np.interp(t[(3 if dicht else 0) + k], X, L) / L[-1]; return f
def afgerond(P, r, n=5, dicht=False):
    """hoekige lijn (k-dimensionaal) met ronde hoeken; r getal of per punt"""
    P = np.array(P, float); m = len(P); r = np.full(m, float(r)) if np.isscalar(r) else np.array(r, float); uit = []
    for i in range(m):
        if (i in (0, m - 1) and not dicht) or r[i] <= 0: uit.append(P[i]); continue
        a, b = P[(i - 1) % m] - P[i], P[(i + 1) % m] - P[i]; la, lb = np.linalg.norm(a), np.linalg.norm(b); a, b = a / la, b / lb; c = np.clip(a @ b, -1, 1); h = math.acos(c) / 2
        if h > math.pi / 2 - .02: uit.append(P[i]); continue
        d = min(r[i] / math.tan(h), .49 * la, .49 * lb); q = d * math.tan(h); w = norm(a + b); M = P[i] + w * q / math.sin(h); x, y = P[i] + a * d - M, P[i] + b * d - M; g = math.acos(np.clip(norm(x) @ norm(y), -1, 1))
        for t in np.linspace(0, 1, max(2, int(round(n * g / (math.pi / 2))) + 1)): uit.append(M + (np.sin((1 - t) * g) * x + np.sin(t * g) * y) / math.sin(g))
    return np.array(uit)

# ---------- rasters ----------
def raster(net, G, mat, hoek=40., uv=None, col=None, rond_i=False, rond_j=False, flip=False):
    """rooster van punten G (n,m,3) -> driehoeken met vloeiende normalen; scherpe vouwen (> hoek graden) blijven scherp.
    mat: getal, of rooster per vak. uv: (n,m,2)"""
    G = np.asarray(G, float); n, m = G.shape[:2]
    if rond_i: G = np.concatenate([G, G[:1]]); uv = None if uv is None else np.concatenate([uv, uv[:1]]) if uv.shape[0] == n else uv
    if rond_j: G = np.concatenate([G, G[:, :1]], 1); uv = None if uv is None else np.concatenate([uv, uv[:, :1]], 1) if uv.shape[1] == m else uv
    a, b, c, d = G[:-1, :-1], G[1:, :-1], G[1:, 1:], G[:-1, 1:]; F = np.cross(c - a, d - b); A = np.linalg.norm(F, axis=2); N = F / A[..., None].clip(1e-12); N[A < 1e-12] = 0; I, J = A.shape; ch = math.cos(math.radians(hoek)); K = []
    for di, dj in ((0, 0), (1, 0), (1, 1), (0, 1)):
        S = np.zeros_like(N); vi, vj = np.arange(I) + di, np.arange(J) + dj
        for ei in (-1, 0):
            for ej in (-1, 0):
                i, j = vi + ei, vj + ej
                if rond_i: i = i % I; oi = np.ones(I, bool)
                else: oi = (i >= 0) & (i < I)
                if rond_j: j = j % J; oj = np.ones(J, bool)
                else: oj = (j >= 0) & (j < J)
                q = N[i.clip(0, I - 1)][:, j.clip(0, J - 1)]; w = A[i.clip(0, I - 1)][:, j.clip(0, J - 1)] * (oi[:, None] & oj[None]); ok = ((q * N).sum(2) > ch) | (A < 1e-12); S += q * (w * ok)[..., None]
        K.append(norm(np.where(np.linalg.norm(S, axis=2, keepdims=True) > 1e-12, S, N)))
    M = np.broadcast_to(np.asarray(mat), (I, J)); T = [(0, 1, 2), (0, 2, 3)]; H = [a, b, c, d]; U = None if uv is None else [uv[:-1, :-1], uv[1:, :-1], uv[1:, 1:], uv[:-1, 1:]]
    for t in T:
        o = t[::-1] if flip else t; p = np.stack([H[k] for k in o], 2).reshape(-1, 3, 3); nn = np.stack([K[k] for k in o], 2).reshape(-1, 3, 3) * (-1 if flip else 1); ar = np.linalg.norm(np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]), axis=1); mm = M.reshape(-1); ok = (ar > 1e-11) & (mm >= 0)
        if ok.any(): net.bij(p[ok], nn[ok], mm[ok], col, None if U is None else np.stack([U[k] for k in o], 2).reshape(-1, 3, 2)[ok])
def dekking(net, f, U, V, mat, **k):
    """vlak f(u, v) -> punten, op rasterwaarden U en V. k: uv=True geeft de maat in meters"""
    u, v = np.meshgrid(U, V, indexing='ij'); G = f(u.ravel(), v.ravel()).reshape(len(U), len(V), 3)
    if k.get('uv') is True: k['uv'] = maat(G)
    raster(net, G, mat, **k)
def maat(G):
    """textuurmaat in meters langs beide richtingen van een rooster"""
    a = np.concatenate([np.zeros((1, G.shape[1])), np.cumsum(np.linalg.norm(np.diff(G, axis=0), axis=2), 0)]); b = np.concatenate([np.zeros((G.shape[0], 1)), np.cumsum(np.linalg.norm(np.diff(G, axis=1), axis=2), 1)], 1); return np.stack([np.broadcast_to(a.mean(1)[:, None], a.shape), np.broadcast_to(b.mean(0)[None], b.shape)], 2)
def frames(P, op=None, dicht=False):
    """assen langs een pad: T langs, O (dwars, zo veel mogelijk naar `op`), Z = T x O"""
    P = np.asarray(P, float); T = np.roll(P, -1, 0) - np.roll(P, 1, 0) if dicht else np.gradient(P, axis=0); T = norm(T)
    if op is not None: op = np.broadcast_to(np.asarray(op, float), P.shape); O = norm(op - T * (op * T).sum(1, keepdims=True)); return T, O, np.cross(T, O)
    O = [norm(np.cross(T[0], [0, 0, 1.]) if abs(T[0][2]) < .9 else np.cross(T[0], [1., 0, 0]))]
    for t in T[1:]: O.append(norm(O[-1] - t * (O[-1] @ t)))
    O = np.array(O); return T, O, np.cross(T, O)
def veeg(net, P, prof, mat, op=None, hoek=40., dicht=False, prof_dicht=False, uv=False, schaal=None, col=None, flip=False, kap=False, fr=None):
    """trekt profiel [(a, b)] langs pad P: punt = P + O*a + Z*b. mat: getal of per profielstuk. schaal: per padpunt (getal of (sa, sb))"""
    P = np.asarray(P, float); prof = np.asarray(prof, float); T, O, Z = fr or frames(P, op, dicht); s = np.ones((len(P), 2)) if schaal is None else np.broadcast_to(np.asarray(schaal, float).reshape(len(P), -1), (len(P), 2))
    pr = prof if prof.ndim == 3 else np.broadcast_to(prof, (len(P),) + prof.shape); G = P[:, None] + O[:, None] * (pr[..., :1] * s[:, None, :1]) + Z[:, None] * (pr[..., 1:2] * s[:, None, 1:])
    m = np.asarray(mat); raster(net, G, m if m.ndim == 0 else np.broadcast_to(m, (len(P) - (0 if dicht else 1), len(m))), hoek, maat(np.concatenate([G, G[:, :1]], 1) if prof_dicht else G) if uv and not dicht else None, col, dicht, prof_dicht, not flip)
    if kap:
        for i, r in ((0, 1), (-1, 0)):
            g = G[i]; c = g.mean(0); t = np.stack([np.broadcast_to(c, g.shape), g, np.roll(g, -1, 0)], 1); t = t[:, ::-1] if bool(r) == flip else t; nn = norm(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])); net.bij(t, np.repeat(nn[:, None], 3, 1), int(m if m.ndim == 0 else m[0]), col)
def cirkel(r, n=12, a0=0., a1=2 * math.pi, dicht=True, rz=None):
    a = np.linspace(a0, a1, n + (0 if dicht else 1), endpoint=not dicht); return np.column_stack([np.cos(a) * r, np.sin(a) * (rz or r)])
def buis(net, P, r, mat, n=12, **k):
    """ronde staaf langs een pad"""
    veeg(net, P, cirkel(1., n), mat, prof_dicht=True, schaal=np.broadcast_to(np.asarray(r, float), (len(P),)) if np.ndim(r) else np.full(len(P), r), **k)
def draai(net, prof, O, as_, mat, n=48, hoek=35., op=(0, 0, 1.), a0=0., a1=None, col=None, uv=None):
    """omwentelingslichaam: prof [(straal, langs de as)], as_ wijst naar de kijker. mat getal of per stuk"""
    prof = np.asarray(prof, float); as_ = norm(np.array(as_, float)); u = norm(np.array(op, float) - as_ * (np.array(op, float) @ as_)); w = np.cross(as_, u); d = a1 is None; a = np.linspace(a0, a0 + 2 * math.pi, n, endpoint=False) if d else np.linspace(a0, a1, n)
    r = u[None] * np.cos(a)[:, None] + w[None] * np.sin(a)[:, None]; G = np.asarray(O, float) + r[:, None] * prof[None, :, :1] + as_ * prof[None, :, 1:2]; m = np.asarray(mat); I = n if d else n - 1; raster(net, G, m if m.ndim == 0 else np.broadcast_to(m, (I, len(m))), hoek, uv, col, d, flip=True)
def kubus(net, S, b, h, d, r, mat, u=0., v=0., o=0., n=3, bol=0., rc=None, col=None, uit=0.):
    """doos op vlak S (Plat): b x h, d hoog; voorste randen rond met straal r, hoeken met straal rc; bol: licht bolle bovenkant; uit: de voet is zoveel breder"""
    m_ = min(b, h) / 2 - 1e-5; r = min(r, m_, d); rc = min(max(rc or r, r), m_); k = max(n, 2); A = np.concatenate([np.linspace(q, q + math.pi / 2, k + 1) for q in (0, math.pi / 2, math.pi, 1.5 * math.pi)]); C = np.repeat([[1, 1], [-1, 1], [-1, -1], [1, -1]], k + 1, 0) * [b / 2 - rc, h / 2 - rc]
    ring = lambda q, z: np.column_stack([C + np.column_stack([np.cos(A), np.sin(A)]) * max(rc - q, 1e-5), np.full(len(A), z)]); a = np.linspace(0, math.pi / 2, n + 1); L = [ring(-uit, 0.)] + [ring(r * (1 - math.cos(q)), d - r + r * math.sin(q)) for q in a]; top = L[-1]
    for s in ((.66, .33, 0.) if bol else (0.,)): L.append(np.column_stack([top[:, :2] * s, np.full(len(A), d + bol * (1 - s * s))]))
    Q_ = np.array(L); G = S.O + (Q_[..., :1] + u) * S.U + (Q_[..., 1:2] + v) * S.V + (Q_[..., 2:] + o) * S.n; raster(net, G, mat, 50, None, col, rond_j=True, flip=True)
def onderverdeel(net, V, F, mat, niveau=2, vouw=None, uv=None):
    """rond kussen uit een grof net met Blender-onderverdeling. vouw: {(i, j): scherpte 0..1}"""
    import bpy
    me = bpy.data.meshes.new('k'); me.from_pydata([tuple(map(float, v)) for v in V], [], [tuple(f) for f in F]); m_ = mat if hasattr(mat, '__len__') else [mat] * len(F); u_ = sorted(set(m_))
    for k in u_: me.materials.append(None)
    for p, k in zip(me.polygons, m_): p.material_index = u_.index(k); p.use_smooth = True
    if vouw:
        at = me.attributes.new('crease_edge', 'FLOAT', 'EDGE'); E = {tuple(sorted(e.vertices)): e.index for e in me.edges}
        for (i, j), s in vouw.items():
            k = E.get((min(i, j), max(i, j)))
            if k is not None: at.data[k].value = s
    o = bpy.data.objects.new('k', me); bpy.context.scene.collection.objects.link(o); d = o.modifiers.new('s', 'SUBSURF'); d.levels = d.render_levels = niveau; bpy.context.view_layer.update(); e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); g = e.to_mesh(); g.calc_loop_triangles(); nt = len(g.loop_triangles); tl = np.empty(nt * 3, 'i4'); g.loop_triangles.foreach_get('loops', tl); tp = np.empty(nt, 'i4'); g.loop_triangles.foreach_get('polygon_index', tp); vi = np.empty(len(g.loops), 'i4'); g.loops.foreach_get('vertex_index', vi); co = np.empty(len(g.vertices) * 3, 'f4'); g.vertices.foreach_get('co', co); nr = np.empty(len(g.loops) * 3, 'f4'); g.corner_normals.foreach_get('vector', nr); mi = np.empty(len(g.polygons), 'i4'); g.polygons.foreach_get('material_index', mi)
    net.bij(co.reshape(-1, 3)[vi[tl]].reshape(-1, 3, 3), nr.reshape(-1, 3)[tl].reshape(-1, 3, 3), np.array(u_)[mi[tp]]); e.to_mesh_clear(); bpy.data.objects.remove(o); bpy.data.meshes.remove(me)
def spiegel_x(net, van, x0, ruil=None):
    """spiegelt alles vanaf blok `van` in het vlak x = x0"""
    for i in range(van, len(net.p)):
        F = np.array([-1., 1., 1.]); m = net.m[i].copy()
        for a, b in (ruil or {}).items(): m[net.m[i] == a] = b
        net.k.append(net.k[i]); net.p.append((net.p[i] * F + [2 * x0, 0, 0])[:, ::-1]); net.n.append((net.n[i] * F)[:, ::-1]); net.m.append(m); net.c.append(net.c[i]); net.t.append(net.t[i][:, ::-1])

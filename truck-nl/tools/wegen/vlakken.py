"""Officiële vlakken per vierkante kilometer omzetten naar bogen: lijnen met links en rechts een soort ondergrond.
Zo delen buren altijd precies dezelfde rand: nergens overlap, nergens een kier."""
import numpy as np, numba as nb, shapely, bron
from bron import K
KM = 100000                                                    # 1 km in cm
LAGEN = ['wegdeel', 'ondersteunendwegdeel', 'begroeidterreindeel', 'onbegroeidterreindeel', 'waterdeel', 'ondersteunendwaterdeel', 'pand', 'overigbouwwerk']
STRAAL = {0: 90., 1: 78., 2: 64., 3: 58.}                       # m: hoe ver naast de weg de echte vlakken komen
L = {}
def laden(lagen=LAGEN):
    for l in lagen: L[l] = bron.Laag(l).raster()

def objecten(cx, cy, niv, lagen=LAGEN, extra=0):
    """alle vlakken met deze hoogteligging die het vak raken: (polygonen in cm, soort, laagnummer)"""
    G, C, W = [], [], []
    for li, l in enumerate(lagen):
        Q = L[l]; idx = np.unique(np.concatenate([Q.in_(cx + i, cy + j) for i in range(-extra, extra + 1) for j in range(-extra, extra + 1)])) if extra else Q.in_(cx, cy); idx = idx[niv(Q.h[idx])]
        for i in idx:
            ex, ho = [], []
            for r in range(Q.R0[i], Q.R0[i + 1]):
                a, b = Q.RL[r], Q.RL[r + 1]
                if b - a > 3: (ho if Q.RK[r] == 2 else ex).append(Q.P[a:b])
            if len(ex) == 1: G.append(shapely.Polygon(ex[0], ho)); C.append(Q.kl[i]); W.append(li)
            else:
                for e in ex: G.append(shapely.Polygon(e)); C.append(Q.kl[i]); W.append(li)
    G = np.array(G, object); C = np.array(C, 'u1'); W = np.array(W, 'u1')
    if len(G):
        bad = ~shapely.is_valid(G)
        for i in np.nonzero(bad)[0]: q = shapely.get_parts(shapely.make_valid(G[i])); q = shapely.get_parts(q); G[i] = shapely.unary_union(q[shapely.get_type_id(q) == 3])
    return G, C, W

def _seg(lines):
    """losse lijnstukken van een verzameling lijnen, in hele cm"""
    p = shapely.get_parts(np.atleast_1d(lines)); p = p[shapely.get_type_id(p) == 1] if len(p) else p
    if not len(p): return np.zeros((0, 4), 'i8')
    c, i = shapely.get_coordinates(p, return_index=True); c = np.rint(c).astype('i8'); m = i[1:] == i[:-1]; s = np.hstack([c[:-1][m], c[1:][m]]); return s[(s[:, 0] != s[:, 2]) | (s[:, 1] != s[:, 3])]
def _sl(s):
    a = (s[:, 0] << 32) + s[:, 1]; b = (s[:, 2] << 32) + s[:, 3]; return a, b

def bogen(U, vak, buiten=False):
    """U = {soort: samengevoegd vlak}, vak = gebied. Geeft lijnstukken (n,4) in cm en soort links/rechts."""
    ks = [k for k in U if not shapely.is_empty(U[k])]; rand = shapely.boundary(vak)
    net = shapely.unary_union([shapely.boundary(U[k]) for k in ks] + [rand], grid_size=1.)
    F = shapely.get_parts(shapely.polygonize([net])); F = shapely.orient_polygons(F)
    if not len(F): return np.zeros((0, 4), 'i8'), np.zeros((0, 2), 'u1')
    cl = np.zeros(len(F), 'u1'); pt = shapely.point_on_surface(F); parts = [shapely.get_parts(U[k]) for k in ks]; pk = np.repeat(np.array(ks, 'u1'), [len(p) for p in parts]); T = shapely.STRtree(np.concatenate(parts)) if parts else None
    if T is not None: i, j = T.query(pt, predicate='intersects'); cl[i] = pk[j]
    inn = shapely.intersects(vak, pt); ar = shapely.area(F)
    # gerichte lijnstukken: het vlak ligt links
    r = shapely.get_rings(F, return_index=True); c, ri = shapely.get_coordinates(r[0], return_index=True); c = np.rint(c).astype('i8'); m = ri[1:] == ri[:-1]; S = np.hstack([c[:-1][m], c[1:][m]]); fi = r[1][ri[:-1][m]]; ok = (S[:, 0] != S[:, 2]) | (S[:, 1] != S[:, 3]); S = S[ok]; fi = fi[ok]
    a, b = _sl(S); lo, hi = np.minimum(a, b), np.maximum(a, b); o = np.lexsort((hi, lo)); lo, hi, S, fi, fwd = lo[o], hi[o], S[o], fi[o], (a < b)[o]
    nieuw = np.r_[True, (lo[1:] != lo[:-1]) | (hi[1:] != hi[:-1])]; g = np.cumsum(nieuw) - 1; n = g[-1] + 1; LR = np.full((n, 2), -1, 'i8'); LR[g[fwd], 0] = fi[fwd]; LR[g[~fwd], 1] = fi[~fwd]; seg = np.zeros((n, 4), 'i8'); u = np.nonzero(nieuw)[0]; s0 = S[u]; f0 = fwd[u]; seg[:] = np.where(f0[:, None], s0, s0[:, [2, 3, 0, 1]])
    # splinters (kleiner dan 0,05 m2, of gaatjes zonder soort tot 1,5 m2) krijgen de soort van de buur met de langste gedeelde rand
    klein = (ar < 500) | ((cl == 0) & inn & (ar < 15000))
    if klein.any():
        ln = np.hypot(seg[:, 0] - seg[:, 2], seg[:, 1] - seg[:, 3]); X = np.concatenate([LR, LR[:, ::-1]]); w = np.concatenate([ln, ln]); q = (X[:, 0] >= 0) & (X[:, 1] >= 0); X = X[q]; w = w[q]; q = klein[X[:, 0]] & ~klein[X[:, 1]] & (cl[X[:, 1]] > 0); X = X[q]; w = w[q]
        if len(X):
            o = np.lexsort((w, X[:, 0])); X = X[o]; last = np.r_[X[1:, 0] != X[:-1, 0], True]; cl[X[last, 0]] = cl[X[last, 1]]
    cl[~inn] = 255; kl = np.where(LR >= 0, np.append(cl, 255)[LR], 255).astype('u1'); opr = ((seg % KM == 0)[:, [0, 1]] & (seg[:, :2] == seg[:, 2:])).any(1); keep = (kl[:, 0] != kl[:, 1]) & (~opr if buiten else ~((kl == 255).any(1))); return seg[keep], kl[keep]   # opr: op de rand van het kilometervak

@nb.njit(cache=True)
def _dp(P, a, b, tol, keep):
    st = [(a, b)]
    while st:
        i, j = st.pop()
        if j - i < 2: continue
        x0, y0 = P[i, 0], P[i, 1]; dx, dy = P[j, 0] - x0, P[j, 1] - y0; l = (dx * dx + dy * dy) ** .5; m = -1; mx = tol
        for k in range(i + 1, j):
            ex, ey = P[k, 0] - x0, P[k, 1] - y0
            if l > 0: t = (ex * dx + ey * dy) / l; d = abs(ex * dy - ey * dx) / l if 0 <= t <= l else min((ex * ex + ey * ey) ** .5, ((P[k, 0] - P[j, 0]) ** 2 + (P[k, 1] - P[j, 1]) ** 2) ** .5)
            else: d = (ex * ex + ey * ey) ** .5
            if d > mx: mx = d; m = k
        if m >= 0: keep[m] = True; st.append((i, m)); st.append((m, j))
@nb.njit(cache=True)
def _keten(A, B, LR, n0, vast):
    """lijnstukken aan elkaar rijgen; A,B = puntnummers, vast = punten waar een boog moet stoppen"""
    n = len(A); deg = np.zeros(n0 + 1, np.int64)
    for i in range(n): deg[A[i] + 1] += 1; deg[B[i] + 1] += 1
    for i in range(n0): deg[i + 1] += deg[i]
    pos = deg[:-1].copy(); adj = np.zeros(2 * n, np.int64)
    for i in range(n): adj[pos[A[i]]] = i; pos[A[i]] += 1; adj[pos[B[i]]] = i; pos[B[i]] += 1
    door = np.zeros(n0, np.bool_)
    for v in range(n0):
        if deg[v + 1] - deg[v] != 2 or vast[v]: continue
        i, j = adj[deg[v]], adj[deg[v] + 1]
        li, ri = (LR[i, 0], LR[i, 1]) if B[i] == v else (LR[i, 1], LR[i, 0]); lj, rj = (LR[j, 0], LR[j, 1]) if A[j] == v else (LR[j, 1], LR[j, 0]); door[v] = li == lj and ri == rj
    used = np.zeros(n, np.bool_); out = np.zeros(2 * n + 2, np.int64); a0 = [0]; no = 0; al = []; ar = []
    for ronde in range(2):
        for i in range(n):
            if used[i]: continue
            if ronde == 0:
                if not door[A[i]]: v, w, l, r = A[i], B[i], LR[i, 0], LR[i, 1]
                elif not door[B[i]]: v, w, l, r = B[i], A[i], LR[i, 1], LR[i, 0]
                else: continue
            else: v, w, l, r = A[i], B[i], LR[i, 0], LR[i, 1]
            used[i] = True; out[no] = v; out[no + 1] = w; no += 2; start = v; e = i
            while door[w] and w != start:
                x, y = adj[deg[w]], adj[deg[w] + 1]; f = y if x == e else x
                if used[f]: break
                used[f] = True; w = B[f] if A[f] == w else A[f]; out[no] = w; no += 1; e = f
            a0.append(no); al.append(l); ar.append(r)
    return out[:no], np.array(a0), np.array(al), np.array(ar)
def rijg(seg, kl, x0, y0, tol=3.5):
    """bogen: (P (n,2) cm t.o.v. x0,y0; a0 begin per boog; links; rechts), vereenvoudigd tot tol cm"""
    if not len(seg): return np.zeros((0, 2), 'i4'), np.zeros(1, 'i8'), np.zeros(0, 'u1'), np.zeros(0, 'u1')
    a, b = _sl(seg); u, inv = np.unique(np.concatenate([a, b]), return_inverse=True); n = len(seg); P = np.column_stack([u >> 32, u & 0xffffffff]) - (x0, y0); vast = (P == 0).any(1) | (P == KM).any(1)
    i, a0, l, r = _keten(inv[:n], inv[n:], kl.astype('i8'), len(u), vast); Q = P[i].astype('f8'); keep = np.zeros(len(i), bool); keep[a0[:-1]] = True; keep[a0[1:] - 1] = True
    TL = tol(l, r) if callable(tol) else np.full(len(l), float(tol))
    for s, e, tol in zip(a0[:-1], a0[1:], TL):
        if i[s] == i[e - 1] and e - s > 3: m = s + int(np.argmax(((Q[s:e] - Q[s]) ** 2).sum(1))); keep[m] = True; _dp(Q, s, m, tol, keep); _dp(Q, m, e - 1, tol, keep)   # gesloten boog
        else: _dp(Q, s, e - 1, tol, keep)
    c = np.r_[0, np.cumsum(keep)]; return P[i][keep].astype('i4'), c[a0], l.astype('u1'), r.astype('u1')
def vereen(G, C, gebied):
    """per soort samenvoegen en op het gebied afsnijden"""
    shapely.prepare(gebied); m = shapely.intersects(gebied, G); G, C = G[m], C[m]; rand = ~shapely.contains_properly(gebied, G); G = G.copy(); G[rand] = shapely.intersection(G[rand], gebied, grid_size=1.) if rand.any() else G[rand]
    return {int(k): shapely.unary_union(G[C == k], grid_size=1.) for k in np.unique(C)}

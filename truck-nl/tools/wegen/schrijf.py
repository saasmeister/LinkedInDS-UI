"""Stap 5: het wegennet voor het spel: public/map/graph.bin + graph.json (versie 2).
Elke weg heeft een vast aantal stroken per richting; punten staan precies zo dicht dat de vloeiende lijn in het spel binnen 5 cm van de gemeten lijn blijft."""
import pickle, time, json, gzip, os, re, collections, numpy as np, numba as nb
from bron import TMP, MAP
T0 = time.time(); log = lambda *a: print('%.0fs' % (time.time() - T0), *a, flush=True); NAN = np.nan

# ---------- 1. wegen ----------
def stukken(S, L, ed, nkn):
    """nieuwe wegen in de volgorde van de ketens: [knoop a, knoop b, oude weg, omgekeerd, punt van, punt tot, reeks, vervolg]"""
    rg, rs, re, c0 = S['rg'], S['rs'], S['re'], S['c0']; R = []; k = 0; nn = nkn
    for c, (q, rond) in enumerate(L):
        e0 = len(R)
        while rs[k] < c0[c]: k += 1
        for e, om in q:
            i0, i1, _ = rg[e]; a, b = (ed[e, 1], ed[e, 0]) if om else (ed[e, 0], ed[e, 1]); u = i0
            while re[k] <= i0 and k + 1 < len(re): k += 1
            while True:
                v = min(i1, re[k])
                if v < i1: R.append([a, nn, e, om, u, v, k, 1]); a = nn; nn += 1; u = v; k += 1
                else: R.append([a, b, e, om, u, i1, k, 1]); break
        R[-1][7] = 2 if rond else 0                                    # 2 = ring: gaat verder in de eerste weg van deze keten
    return np.array(R, 'i8'), nn

# ---------- 2. punten kiezen ----------
@nb.njit(cache=True)
def _raak(x, y, z, h, p0, p1, mx, my, mz):
    """raaklijnen zoals graph.js ze berekent; p0/p1 = punt voor en na de keten"""
    n = x.size
    for i in range(n):
        ax, ay, az = (x[i - 1], y[i - 1], z[i - 1]) if i else (p0[0], p0[1], p0[2]); bx, by, bz = (x[i + 1], y[i + 1], z[i + 1]) if i < n - 1 else (p1[0], p1[1], p1[2])
        h0 = max(.3, ((x[i] - ax) ** 2 + (y[i] - ay) ** 2) ** .5); h1 = max(.3, ((bx - x[i]) ** 2 + (by - y[i]) ** 2) ** .5); w = h0 + h1
        mx[i] = ((x[i] - ax) / h0 * h1 + (bx - x[i]) / h1 * h0) / w; my[i] = ((y[i] - ay) / h0 * h1 + (by - y[i]) / h1 * h0) / w; d0 = (z[i] - az) / h0; d1 = (bz - z[i]) / h1; mz[i] = 0. if d0 * d1 <= 0 else 2 * d0 * d1 / (d0 + d1)
@nb.njit(cache=True, parallel=True)
def kies(c0, rond, X, Y, Z, BK, U, ro, rs, rk, keep, tx=.05, tz=.03, tl=7., ta=16., tb=.006, maxs=220.):
    for c in nb.prange(len(c0) - 1):
        a, b = c0[c], c0[c + 1]; s = np.zeros(b - a)
        for t in range(a + 1, b): s[t - a] = s[t - a - 1] + ((X[t] - X[t - 1]) ** 2 + (Y[t] - Y[t - 1]) ** 2) ** .5
        for ronde in range(80):
            ix = np.nonzero(keep[a:b])[0]; m = ix.size; x = X[a:b][ix]; y = Y[a:b][ix]; z = Z[a:b][ix]; mx = np.empty(m); my = np.empty(m); mz = np.empty(m); h = np.empty(m)
            if rond[c] and m > 2: p0 = np.array([x[m - 2], y[m - 2], z[m - 2]]); p1 = np.array([x[1], y[1], z[1]])
            else: p0 = np.array([2 * x[0] - x[1], 2 * y[0] - y[1], z[0]]); p1 = np.array([2 * x[m - 1] - x[m - 2], 2 * y[m - 1] - y[m - 2], z[m - 1]])
            _raak(x, y, z, h, p0, p1, mx, my, mz); nieuw = 0
            for j in range(m - 1):
                u, v = ix[j], ix[j + 1]
                if v - u < 2: continue
                hh = max(.3, ((x[j + 1] - x[j]) ** 2 + (y[j + 1] - y[j]) ** 2) ** .5); L = s[v] - s[u]; cx, cy = (x[j + 1] - x[j]) / hh, (y[j + 1] - y[j]) / hh; best = 1.; w = -1; k = rk[a + u]; o = ro[k] - rs[k] + a
                for t in range(u + 1, v):
                    f = (s[t] - s[u]) / L; f2 = f * f; f3 = f2 * f; a0 = 2 * f3 - 3 * f2 + 1; a1 = (f3 - 2 * f2 + f) * hh; b0 = 1 - a0; b1 = (f3 - f2) * hh
                    ex = X[a + t] - (a0 * x[j] + a1 * mx[j] + b0 * x[j + 1] + b1 * mx[j + 1]); ey = Y[a + t] - (a0 * y[j] + a1 * my[j] + b0 * y[j + 1] + b1 * my[j + 1]); q = max(abs(ex * cy - ey * cx) / tx, abs(ex * cx + ey * cy) / 1.5)
                    q = max(q, abs(Z[a + t] - (a0 * z[j] + a1 * mz[j] + b0 * z[j + 1] + b1 * mz[j + 1])) / tz, abs(BK[a + t] - BK[a + u] * (1 - f) - BK[a + v] * f) / tb)
                    for g in range(6): q = max(q, abs(U[o + t, g] - U[o + u, g] * (1 - f) - U[o + v, g] * f) / (tl if g < 4 else ta))
                    if q > best: best = q; w = t
                if w < 0 and L > maxs: w = (u + v) // 2
                if w >= 0: keep[a + w] = 1; nieuw += 1
            if not nieuw: break

# ---------- 3. kruisingen: tot waar loopt het kruisingsvlak ----------
@nb.njit(cache=True)
def _in(px, py, f, g, R, X, Y, U, ro, rs):
    """ligt dit punt op het asfalt van weg f (eerste 60 m vanaf uiteinde g)?"""
    u, v, k = R[f, 4], R[f, 5], R[f, 6]; o = ro[k] - rs[k]; st = -1 if g else 1; t = v if g else u; L = 0.
    while L < 60.:
        q = t + st
        if q < u or q > v: break
        a, b = (q, t) if g else (t, q); dx, dy = X[b] - X[a], Y[b] - Y[a]; l = (dx * dx + dy * dy) ** .5 or 1e-6; w = ((px - X[a]) * dx + (py - Y[a]) * dy) / l / l
        if -.02 <= w <= 1.02:
            la = ((px - X[a]) * dy - (py - Y[a]) * dx) / l * 100
            if U[o + a, 4] * (1 - w) + U[o + b, 4] * w - 20 < la < U[o + a, 5] * (1 - w) + U[o + b, 5] * w + 20: return True
        L += l; t = q
    return False
@nb.njit(cache=True, parallel=True)
def trims(adj0, adj, R, X, Y, TX, TY, U, ro, rs, TR, KR):
    for n in nb.prange(len(adj0) - 1):
        k0, k1 = adj0[n], adj0[n + 1]; m = k1 - k0
        if m < 3: continue
        D = np.empty((m, 2))
        for i in range(m):
            e, g = adj[k0 + i] >> 1, adj[k0 + i] & 1; u, v = R[e, 4], R[e, 5]; q = min(3, v - u); a, b = (v, v - q) if g else (u, u + q); l = ((X[b] - X[a]) ** 2 + (Y[b] - Y[a]) ** 2) ** .5 or 1e-6; D[i, 0] = (X[b] - X[a]) / l; D[i, 1] = (Y[b] - Y[a]) / l
        for i in range(m):
            e, g = adj[k0 + i] >> 1, adj[k0 + i] & 1; u, v, k = R[e, 4], R[e, 5], R[e, 6]; o = ro[k] - rs[k]; best = 0.
            for j in range(m):
                f, h = adj[k0 + j] >> 1, adj[k0 + j] & 1
                if i == j or abs(D[i, 0] * D[j, 1] - D[i, 1] * D[j, 0]) < .42: continue
                KR[2 * e + g] = 1; t = v if g else u; st = -1 if g else 1; L = 0.; rest = 0.; laatst = 0.
                while L < 45. and L - laatst < 7.:
                    q = t + st
                    if q < u or q > v: break
                    l = ((X[q] - X[t]) ** 2 + (Y[q] - Y[t]) ** 2) ** .5 or 1e-6; w = rest / l
                    while w <= 1.:
                        x = X[t] * (1 - w) + X[q] * w; y = Y[t] * (1 - w) + Y[q] * w
                        for z in (0, 3):
                            la = (U[o + t, z] * (1 - w) + U[o + q, z] * w) / 100
                            if _in(x + TY[t] * la, y - TX[t] * la, f, h, R, X, Y, U, ro, rs): laatst = L + w * l
                        w += .5 / l
                    rest = (w - 1.) * l; L += l; t = q
                best = max(best, laatst + .5)
            TR[2 * e + g] = best

def vlaggen(X, Y, Z, TX, TY, c0, B0, lv):
    """per stukje weg: 0 op de grond, 1 brug, 2 tunnel. De officiele kaart beslist, behalve waar een andere weg er duidelijk onderdoor gaat of de weg hoog boven de grond ligt"""
    import hoogte
    from scipy.spatial import cKDTree
    v = B0.copy(); v[(B0 == 0) & (lv >= 1)] = 1; v[(B0 == 0) & (lv < 0)] = 2; k = np.nonzero((B0 == 1) & (lv <= 0))[0]
    d, q = cKDTree(np.column_stack([X, Y])).query(np.column_stack([X[k], Y[k]]), k=40, distance_upper_bound=16., workers=-1); Zq = np.r_[Z, 1e9][np.minimum(q, len(Z))]; onder = (Zq < Z[k][:, None] - 2.5).any(1)
    g = hoogte.open_('dtm')[np.clip(((hoogte.Y1 - Y[k]) / 5).astype(int), 0, hoogte.H - 1), np.clip((X[k] / 5).astype(int), 0, hoogte.W - 1)] / 100.; hoog = (g != 0) & (Z[k] - g > 2.5); weg = ~(onder | hoog); v[k[weg]] = 0; log('geen brug maar gewoon op de grond, km', round(weg.sum() * 5 / 1000, 1), 'toch brug', round((~weg).sum() * 5 / 1000, 1))
    k = np.nonzero(v == 0)[0]; k = k[::1]; B = cKDTree(np.column_stack([X, Y])); d, q = B.query(np.column_stack([X[k], Y[k]]), k=14, distance_upper_bound=9., workers=-1); o = np.minimum(q, len(Z) - 1); kr = (np.isfinite(d) & (Z[o] < Z[k][:, None] - 3.2) & (np.abs(TX[o] * TX[k][:, None] + TY[o] * TY[k][:, None]) < .93)).any(1); v[k[kr]] = 1; log('kruising zonder brug op beide kaarten: toch brug, km', round(kr.sum() * 5 / 1000, 1))
    for c in range(len(c0) - 1):                                  # snippers van een paar meter horen bij hun buren
        a, b = c0[c], c0[c + 1]; w = v[a:b]
        if not w.any(): continue
        g_ = np.r_[0, np.nonzero(np.diff(w.astype('i2')))[0] + 1, b - a]
        for i in range(1, len(g_) - 2):
            if g_[i + 1] - g_[i] < 2 or w[g_[i]] == 0 and g_[i + 1] - g_[i] < 4 and w[g_[i] - 1] == w[g_[i + 1]]: w[g_[i]:g_[i + 1]] = w[g_[i] - 1]
    return v
def water(X, Y, Z, c0, lv, VL):
    """wegen zonder brugvlag boven officieel water: brug waar de kaart er een brug van maakt (ook een heel korte), tunnel waar de weg onder het waterpeil ligt (aquaduct).
    De rest is een dam met een duiker eronder of een gedempte sloot: daar maakt het spel gewoon weg van"""
    import hoogte, shapely
    from bron import Laag
    Q = Laag('waterdeel'); R0, RL, RK, P = np.asarray(Q.R0), np.asarray(Q.RL), np.asarray(Q.RK), Q.P; i = np.nonzero(np.asarray(Q.h) == 0)[0]; rr = np.concatenate([np.arange(R0[j], R0[j + 1]) for j in i]); ln = RL[rr + 1] - RL[rr]; ok = (ln > 3) & (RK[rr] < 3); rr, ln = rr[ok], ln[ok]
    C = P[np.repeat(RL[rr], ln) + np.arange(ln.sum()) - np.repeat(np.cumsum(ln) - ln, ln)] / 100.; pol = shapely.polygons(shapely.linearrings(C, indices=np.repeat(np.arange(len(rr)), ln))); a = np.r_[0, np.cumsum(ln)]
    k = np.nonzero(VL == 0)[0]; q = shapely.STRtree(pol).query(shapely.points(X[k], Y[k]), predicate='within'); w = np.zeros(len(k), 'i4'); np.add.at(w, q[0], np.where(RK[rr[q[1]]] == 2, -1, 1)); D = hoogte.open_('dtm'); peil = {}; nieuw = VL.copy(); n1 = n2 = 0
    ser = np.repeat(np.arange(len(c0) - 1), np.diff(c0))
    for i, o in zip(*q):
        if w[i] < 1 or RK[rr[o]] == 2: continue
        if o not in peil:
            c = C[a[o]:a[o + 1]]; h = D[np.clip(((hoogte.Y1 - c[:, 1]) / 5).astype(int), 0, hoogte.H - 1), np.clip((c[:, 0] / 5).astype(int), 0, hoogte.W - 1)]; h = h[h != 0] / 100.; peil[o] = float(np.percentile(h, 10)) if len(h) > 3 else None
        p = k[i]; f = 2 if peil[o] is not None and Z[p] < peil[o] - 2.2 else 1 if lv[p] >= 1 else 0
        if f: j = [t for t in (p - 1, p, p + 1) if 0 <= t < len(X) and ser[t] == ser[p] and VL[t] == 0]; nieuw[j] = f; n1 += f == 1; n2 += f == 2
    log('boven water zonder brug', int((w > 0).sum()), 'punten; alsnog brug', n1, 'aquaduct', n2); return nieuw
def kruisend(X, Y, Z, TX, TY, c0, U, ro, rs, rk, VL):
    """liggen de rijstroken van twee wegen over elkaar met hoogteverschil, dan is de bovenste een brug, vanaf ruim voor de rand van de onderste weg tot erna"""
    from scipy.spatial import cKDTree
    n = len(X); iu = ro[rk] - rs[rk] + np.arange(n); l, r = U[iu, 0] / 100., U[iu, 3] / 100.; ok = VL != 2; C = 12.; ix, iy = (X / C).astype('i8'), (Y / C).astype('i8'); br = int(ix.max()) + 3; M = np.full((int(iy.max()) + 3) * br, 1e9, 'f4'); np.minimum.at(M, (iy * br + ix)[ok], Z[ok].astype('f4')); laag = np.full(n, 1e9, 'f4')
    for dy in (-2, -1, 0, 1, 2):
        for dx in (-2, -1, 0, 1, 2): laag = np.minimum(laag, M[np.maximum((iy + dy) * br + ix + dx, 0)])
    k = np.nonzero((VL == 0) & (Z - laag > 1.2))[0]; j = np.nonzero(ok)[0]; B = cKDTree(np.column_stack([X[j], Y[j]])); zaad = np.zeros(n, bool); ruim = np.zeros(n, bool)
    for a in range(0, len(k), 60000):
        p = k[a:a + 60000]; d, q = B.query(np.column_stack([X[p], Y[p]]), k=70, distance_upper_bound=24., workers=-1); vol = np.isfinite(d); i, _ = np.nonzero(vol); o = j[q[vol]]; u = p[i]; m = Z[o] < Z[u] - 1.2; i, o, u = i[m], o[m], u[m]
        for f in (.03, .25, .5, .75, .97):
            la = l[u] + (r[u] - l[u]) * f; dx, dy = X[u] + TY[u] * la - X[o], Y[u] - TX[u] * la - Y[o]; langs = np.abs(dx * TX[o] + dy * TY[o]) < 3.; lt = dx * TY[o] - dy * TX[o]; zaad[u[langs & (lt > l[o] + .2) & (lt < r[o] - .2)]] = True; ruim[u[langs & (lt > l[o] - 1.6) & (lt < r[o] + 1.6)]] = True
    v = VL.copy(); ser = np.repeat(np.arange(len(c0) - 1), np.diff(c0)); aan = ruim | zaad | (VL == 1); g = np.r_[0, np.nonzero((aan[1:] != aan[:-1]) | (ser[1:] != ser[:-1]))[0] + 1, n]; vast = np.add.reduceat((zaad | (VL == 1)).astype('i4'), g[:-1]) > 0; doe = np.repeat(vast & aan[g[:-1]], np.diff(g)) & (VL == 0); e = np.zeros(n, bool); e[:-1] = doe[1:] & (ser[1:] == ser[:-1]); doe |= e & (VL == 0); v[doe] = 1; log('rijstroken over elkaar: bovenste weg alsnog brug, km', round(doe.sum() * 5 / 1000, 1), 'plekken', int(((np.diff(doe.astype('i1')) == 1)).sum())); return v
def gemeten(X, Y, Z, VL, bestand='gaten.json'):
    """stukken waar de opgebouwde grond (controle van het hele land) toch niet onder de weg past: [x, y, z, soort] met soort 1 brug, 2 tunnel, 3 wat hierboven loopt is een brug"""
    from scipy.spatial import cKDTree
    f = os.path.join(os.path.dirname(os.path.abspath(__file__)), bestand); v = VL.copy()
    if not os.path.exists(f): return v
    P = np.array(json.load(open(f)), 'f8'); L_ = cKDTree(np.column_stack([X, Y])).query_ball_point(P[:, :2], np.where(P[:, 3] == 3, 9.5, 5.2), workers=-1); m = 0
    for p, q in zip(P, L_): q = np.array(q, 'i8'); q = q[((Z[q] > p[2] + 1.5) if p[3] == 3 else np.abs(Z[q] - p[2]) < .8) & (v[q] == 0)] if len(q) else q; v[q] = 1 if p[3] == 3 else int(p[3]); m += len(q)
    log('gemeten gaten', len(P), 'punten; brug of tunnel gemaakt', m); return v
def effen(X, Y, Z, BK, TX, TY, c0, U, ro, rs, rk, VL, drempel=.18, rondes=10):
    """twee wegen die elkaars asfalt delen liggen even hoog: waar de metingen verschillen (nieuwe weg op oude hoogtekaart) schuiven ze vloeiend naar elkaar toe"""
    from scipy.spatial import cKDTree
    from scipy.linalg import solveh_banded
    n = len(X); iu = ro[rk] - rs[rk] + np.arange(n); l, r = U[iu, 0] / 100., U[iu, 3] / 100.; ser = np.repeat(np.arange(len(c0) - 1), np.diff(c0)); br = (r - l > .5) & (VL != 2)
    def paren(k, j, B):
        a_, b_, f_, g_ = [], [], [], []
        for s in range(0, len(k), 60000):
            p = k[s:s + 60000]; d, q = B.query(np.column_stack([X[p], Y[p]]), k=48, distance_upper_bound=22., workers=-1); vol = np.isfinite(d); i, _ = np.nonzero(vol); o = j[q[vol]]; u = p[i]; m = ((ser[o] != ser[u]) | (np.abs(o - u) > 60)) & (np.abs(Z[o] - Z[u]) < 1.6); o, u = o[m], u[m]
            for f in (.03, .25, .5, .75, .97):
                la = l[u] + (r[u] - l[u]) * f; dx, dy = X[u] + TY[u] * la - X[o], Y[u] - TX[u] * la - Y[o]; lt = dx * TY[o] - dy * TX[o]; w = (np.abs(dx * TX[o] + dy * TY[o]) < 2.6) & (lt > l[o] - 1.6) & (lt < r[o] + 1.6); a_.append(u[w]); b_.append(o[w]); f_.append(la[w]); g_.append(np.clip(lt[w], l[o[w]], r[o[w]]))
        return (np.concatenate(q) for q in (a_, b_, f_, g_))
    j = np.nonzero(br)[0]; B = cKDTree(np.column_stack([X[j], Y[j]])); u, o, la, lt = paren(j, j, B); dz = (Z[o] + BK[o] * lt) - (Z[u] + BK[u] * la); m = np.abs(dz) < 1.25; u, o, la, lt, dz = u[m], o[m], la[m], lt[m], dz[m]
    z0 = np.unique(u[np.abs(dz) > drempel]); 
    if not len(z0): return Z
    raakt = np.zeros(n, bool); L_ = cKDTree(np.column_stack([X[z0], Y[z0]])); d, _ = L_.query(np.column_stack([X, Y]), distance_upper_bound=170., workers=-1); raakt = np.isfinite(d) & (d < 170); vast = np.isfinite(d) & (d > 150); m = raakt[u] & raakt[o]; u, o, la, lt = u[m], o[m], la[m], lt[m]; Z = Z.copy(); Z1 = Z.copy(); idx = np.nonzero(raakt)[0]; g = np.r_[0, np.nonzero((np.diff(idx) > 1) | (np.diff(ser[idx]) != 0))[0] + 1, len(idx)]
    log('zelfde asfalt, ander hoogte: punten', len(z0), 'gebied', len(idx), 'stukken', len(g) - 1)
    for ronde in range(rondes):
        dz = (Z[o] + BK[o] * lt) - (Z[u] + BK[u] * la); s = np.bincount(u, dz, n); w = np.bincount(u, minlength=n).astype('f8'); doel = np.where(w > 0, s / np.maximum(w, 1) / 2, 0.); c = np.zeros(n)
        for q in range(len(g) - 1):
            i = idx[g[q]:g[q + 1]]; m_ = len(i); W_ = np.where(w[i] > 0, 1., .004) + np.where(vast[i], 50., 0.); b = np.where(w[i] > 0, doel[i], 0.)
            if m_ < 3: c[i] = b if not vast[i].any() else 0; continue
            lam = 60.; A = np.zeros((3, m_)); D = np.zeros(m_); D[:-2] += 1; D[1:-1] += 4; D[2:] += 1; A[2] = W_ + lam * D; E1 = np.zeros(m_); E1[1:-1] += -2; E1[2:] += -2; A[1] = lam * E1; A[0, 2:] = lam; c[i] = solveh_banded(A, W_ * b, overwrite_ab=True, overwrite_b=True)
        Z += c
    dz = np.abs((Z[o] + BK[o] * lt) - (Z[u] + BK[u] * la)); log('na effenen: verschil m p50/99/max', np.percentile(dz, [50, 99, 100]).round(3), 'verschoven punten', int((np.abs(Z - Z1) > .03).sum()), 'grootste', round(float(np.abs(Z - Z1).max()), 2)); return Z
if __name__ == '__main__':
    S = {k: v for k, v in np.load(TMP + 'naden.npz').items()}; L = pickle.load(open(TMP + 'ketens2.pkl', 'rb')); D = pickle.load(open(TMP + 'basis.pkl', 'rb')); ed = D['ed']; c0, rs, re, rc, ro, U = (S[k] for k in ('c0', 'rs', 're', 'rc', 'ro', 'U')); X, Y, Z, BK = S['X'], S['Y'], S['z'], S['bank']; n = len(X); log('geladen')
    R, nn = stukken(S, L, ed, D['nkn']); E = len(R); log('wegen', E, 'knopen', nn, 'kortste stuk (punten)', np.bincount(np.minimum(R[:, 5] - R[:, 4], 9)).tolist())
    rk = np.zeros(n, 'i8')
    for q in R: rk[q[4]:q[5]] = q[6]
    opgrond = lambda v: np.where(S['nep'] & (v == 2), 0, v).astype(v.dtype)                       # 'tunnels' die gewoon op de grond liggen (zie profiel.py)
    lv = np.clip(S['LV'].astype('i2'), -1, 2); soort_ = lambda Z: gemeten(X, Y, Z, kruisend(X, Y, Z, S['TX'], S['TY'], c0, U.astype('f8'), ro, rs, rk, water(X, Y, Z, c0, lv, opgrond(vlaggen(X, Y, Z, S['TX'], S['TY'], c0, np.array([r_[16] for r_ in D['ra']], 'u1')[S['sec']], lv))))); Z = effen(X, Y, Z, BK, S['TX'], S['TY'], c0, U.astype('f8'), ro, rs, rk, soort_(Z)); np.save(TMP + 'z_effen.npy', Z); VL = soort_(Z); NV = np.where(VL == 1, np.maximum(1, lv), np.where(VL == 2, -1, 0)).astype('i1'); km = lambda q: round(q.sum() * 5 / 1000, 1); log('km brug', km(VL == 1), 'tunnel', km(VL == 2))
    keep = np.zeros(n, 'u1'); keep[R[:, 4]] = 1; keep[R[:, 5]] = 1; keep[np.nonzero(np.diff(VL.astype('i2')) | np.diff(NV.astype('i2')))[0] + 1] = 1; rond = np.array([q for _, q in L]); kies(c0, rond, X, Y, Z, BK, U.astype('f8'), ro, rs, rk, keep); log('punten', int(keep.sum()), 'van', n)
    # --- knopen en kruisingen ---
    kn = R[:, :2].ravel(); adj = np.argsort(kn, kind='stable'); adj0 = np.r_[0, np.cumsum(np.bincount(kn, minlength=nn))]; deg = np.diff(adj0); TR = np.zeros(2 * E); KR = np.zeros(2 * E, 'u1'); trims(adj0, adj, R, X, Y, S['TX'], S['TY'], U.astype('f8'), ro, rs, TR, KR)
    len_ = np.zeros(E); ds = np.r_[np.hypot(np.diff(X), np.diff(Y)), 0]; cs = np.r_[0, np.cumsum(ds)]; len_ = cs[R[:, 5]] - cs[R[:, 4]]; vrij_ = np.where(KR.reshape(-1, 2).min(1) == 1, .45, .8) * len_; TR = np.minimum(TR, np.repeat(vrij_, 2)); q = KR == 1; log('kruispuntarmen', int(q.sum()), 'kruisingsvlak m p10/50/90/99', np.percentile(TR[q], [10, 50, 90, 99]).round(1))
    np.savez(TMP + 'keuze.npz', VL=VL, NV=NV, R=R, nn=nn, keep=keep, TR=TR, KR=KR, adj0=adj0, adj=adj, len_=len_, cs=cs)

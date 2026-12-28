"""Dwarsdoorsneden: vanaf elk punt op een weg een lijn haaks naar links en rechts, met waar die het echte asfalt, de strepen en de vangrails snijdt."""
import numpy as np, numba as nb, os, time
from bron import TMP, Laag
C = 2000; X0, Y0, GW, GH = 0, 30000000, 15000, 16500                 # raster van 20 m, alles in cm
@nb.njit(cache=True)
def _tel(S, n):
    c = np.zeros(GW * GH + 1, np.int32)
    for i in range(n):
        a, b, x, y = S[i, 0], S[i, 1], S[i, 2], S[i, 3]
        for gx in range(max(0, min(a, x) // C), min(GW - 1, max(a, x) // C) + 1):
            for gy in range(max(0, (min(b, y) - Y0) // C), min(GH - 1, (max(b, y) - Y0) // C) + 1): c[gy * GW + gx + 1] += 1
    return c
@nb.njit(cache=True)
def _vul(S, n, c0):
    p = c0.copy(); o = np.empty(c0[-1], np.int32)
    for i in range(n):
        a, b, x, y = S[i, 0], S[i, 1], S[i, 2], S[i, 3]
        for gx in range(max(0, min(a, x) // C), min(GW - 1, max(a, x) // C) + 1):
            for gy in range(max(0, (min(b, y) - Y0) // C), min(GH - 1, (max(b, y) - Y0) // C) + 1): k = gy * GW + gx; o[p[k]] = i; p[k] += 1
    return o
def raster(S): c = np.cumsum(_tel(S, len(S)), dtype='i8').astype('i4'); return c, _vul(S, len(S), c)
@nb.njit(cache=True)
def _segs(sel, R0, RK, RL, P, out, zet):
    n = 0
    for i in sel:
        for r in range(R0[i], R0[i + 1]):
            a, b = RL[r], RL[r + 1]
            if RK[r] > 2 or b - a < 4: continue
            A = 0.
            for k in range(a, b - 1): A += (float(P[k, 0] - P[a, 0]) * float(P[k + 1, 1] - P[a, 1]) - float(P[k + 1, 0] - P[a, 0]) * float(P[k, 1] - P[a, 1]))
            om = (A < 0) != (RK[r] == 2)                             # buitenring linksom, gat rechtsom: het vlak ligt altijd links
            for k in range(a, b - 1):
                p, q = (k + 1, k) if om else (k, k + 1)
                if P[p, 0] == P[q, 0] and P[p, 1] == P[q, 1]: continue
                if zet: out[n, 0] = P[p, 0]; out[n, 1] = P[p, 1]; out[n, 2] = P[q, 0]; out[n, 3] = P[q, 1]
                n += 1
    return n
def randen(Q, sel):
    """gerichte randen van de vereniging van deze vlakken: gedeelde randen vallen tegen elkaar weg"""
    sel = np.asarray(sel, 'i8'); d = np.zeros((1, 4), 'i4'); n = _segs(sel, Q.R0, Q.RK, Q.RL, Q.P, d, False); S = np.zeros((n, 4), 'i4'); _segs(sel, Q.R0, Q.RK, Q.RL, Q.P, S, True)
    a = (S[:, 0].astype('i8') << 32) | S[:, 1]; b = (S[:, 2].astype('i8') << 32) | S[:, 3]; f = a < b; lo = np.where(f, a, b); hi = np.where(f, b, a); o = np.lexsort((hi, lo)); s = (lo[o][1:] == lo[o][:-1]) & (hi[o][1:] == hi[o][:-1]) & (f[o][1:] != f[o][:-1])
    weg = np.zeros(n, bool); i = 0; k = np.nonzero(s)[0]; last = -2
    for j in k.tolist():
        if j == last: continue                                       # al gepaard
        weg[o[j]] = weg[o[j + 1]] = True; last = j + 1
    return S[~weg]

@nb.njit(cache=True, parallel=True)
def straal(X, Y, NX, NY, H, S, c0, ci, IV, dicht):
    """per punt tot 5 stukken asfalt langs de dwarslijn: IV (n,10) begin/eind in cm, rechts positief; 32767 = leeg"""
    n = X.size
    for t in nb.prange(n):
        x, y, nx, ny = X[t], Y[t], NX[t], NY[t]; U = np.empty(96); G = np.empty(96, np.int64); m = 0; ax, ay, bx, by = x - nx * H, y - ny * H, x + nx * H, y + ny * H; IV[t] = 32767
        gx0, gx1 = int(max(0, min(ax, bx) // C)), int(min(GW - 1, max(ax, bx) // C)); gy0, gy1 = int(max(0, (min(ay, by) - Y0) // C)), int(min(GH - 1, (max(ay, by) - Y0) // C))
        for gy in range(gy0, gy1 + 1):
            for gx in range(gx0, gx1 + 1):
                k = gy * GW + gx
                for j in range(c0[k], c0[k + 1]):
                    i = ci[j]; px, py, qx, qy = S[i, 0] - x, S[i, 1] - y, S[i, 2] - x, S[i, 3] - y; d0 = px * ny - py * nx; d1 = qx * ny - qy * nx
                    if (d0 > 0) == (d1 > 0): continue                # snijdt de dwarslijn niet
                    f = d0 / (d0 - d1); u = (px + (qx - px) * f) * nx + (py + (qy - py) * f) * ny
                    if abs(u) > H: continue
                    # het vlak ligt links van p->q; naar rechts (u groter) lopen we erin als de rand omhoog kruist
                    sg = -1 if d0 > 0 else 1; dub = False
                    for z in range(m):
                        if abs(U[z] - u) < 1e-6 and G[z] == sg: dub = True; break
                    if not dub and m < 96: U[m] = u; G[m] = sg; m += 1
        if not m: continue
        o = np.argsort(U[:m]); cov = 0; mn = 0
        for z in o: cov += G[z]; mn = min(mn, cov)
        cov = -mn; st = -H if cov > 0 else 1e9; k = 0; e0 = 1e9
        A = np.empty(24); B = np.empty(24); 
        for z in o:
            v = cov + G[z]
            if cov == 0 and v > 0:
                if k and U[z] - B[k - 1] < dicht: k -= 1; st = A[k]
                else: st = U[z]
            elif cov > 0 and v == 0 and k < 24: A[k] = st; B[k] = U[z]; k += 1
            cov = v
        if cov > 0 and k < 24: A[k] = st; B[k] = H; k += 1
        # de vijf dichtstbijzijnde bewaren, op volgorde
        while k > 5:
            w = 0; wd = -1.
            for z in range(k):
                q = 0. if A[z] <= 0 <= B[z] else min(abs(A[z]), abs(B[z]))
                if q > wd: wd = q; w = z
            for z in range(w, k - 1): A[z] = A[z + 1]; B[z] = B[z + 1]
            k -= 1
        for z in range(k): IV[t, 2 * z] = round(A[z]); IV[t, 2 * z + 1] = round(B[z])

@nb.njit(cache=True, parallel=True)
def lijnen(X, Y, NX, NY, H, S, T, Z, c0, ci, LN, LT, LZ, scherp):
    """per punt tot 16 lijnen (strepen, vangrails) die ongeveer evenwijdig aan de weg lopen: plek in cm, soort, hoogte in cm"""
    n = X.size; M = LN.shape[1]
    for t in nb.prange(n):
        x, y, nx, ny = X[t], Y[t], NX[t], NY[t]; ax, ay, bx, by = x - nx * H, y - ny * H, x + nx * H, y + ny * H; LN[t] = 32767; LT[t] = 0; LZ[t] = 32767; m = 0
        gx0, gx1 = int(max(0, min(ax, bx) // C)), int(min(GW - 1, max(ax, bx) // C)); gy0, gy1 = int(max(0, (min(ay, by) - Y0) // C)), int(min(GH - 1, (max(ay, by) - Y0) // C)); U = np.empty(64); K = np.empty(64, np.int64); V = np.empty(64)
        for gy in range(gy0, gy1 + 1):
            for gx in range(gx0, gx1 + 1):
                k = gy * GW + gx
                for j in range(c0[k], c0[k + 1]):
                    i = ci[j]; px, py, qx, qy = S[i, 0] - x, S[i, 1] - y, S[i, 2] - x, S[i, 3] - y; d0 = px * ny - py * nx; d1 = qx * ny - qy * nx
                    if (d0 > 0) == (d1 > 0): continue
                    sx, sy = qx - px, qy - py; l = (sx * sx + sy * sy) ** .5
                    if abs(sx * nx + sy * ny) > scherp * l: continue   # te schuin
                    f = d0 / (d0 - d1); u = (px + sx * f) * nx + (py + sy * f) * ny
                    if abs(u) > H: continue
                    dub = False
                    for z in range(m):
                        if abs(U[z] - u) < 2 and K[z] == T[i]: dub = True; break
                    if not dub and m < 64: U[m] = u; K[m] = T[i]; V[m] = Z[i, 0] + (Z[i, 1] - Z[i, 0]) * f; m += 1
        if not m: continue
        o = np.argsort(U[:m]); a, b = 0, m
        while b - a > M:
            if abs(U[o[a]]) > abs(U[o[b - 1]]): a += 1
            else: b -= 1
        for z in range(a, b): LN[t, z - a] = round(U[o[z]]); LT[t, z - a] = K[o[z]]; LZ[t, z - a] = round(V[o[z]])

def rijbaan(opnieuw=False):
    """randen van alle rijbanen per hoogteligging, met raster"""
    f = TMP + 'rijbaan.npz'
    if opnieuw or not os.path.exists(f):
        Q = Laag('wegdeel'); nm = Q.namen; u, inv = np.unique(np.asarray(Q.K[:, 0]), return_inverse=True); ok = np.array([i >= 0 and (nm[i].startswith('rijbaan') or nm[i] in ('woonerf', 'overweg')) for i in u])[inv.ravel()]; h = np.clip(Q.h, -1, 2)
        np.savez(f, **{f'n{l}': randen(Q, np.nonzero(ok & (h == l))[0]) for l in (-1, 0, 1, 2)})
    z = np.load(f); return {l: (z[f'n{l}'],) + raster(z[f'n{l}']) for l in (-1, 0, 1, 2)}
def breed():
    """rijbanen samen met de fietsstroken die er los tegenaan liggen (hoogte 0 en 1)"""
    f = TMP + 'breed.npz'
    if not os.path.exists(f):
        Q = Laag('wegdeel'); nm = Q.namen; u, inv = np.unique(np.asarray(Q.K[:, 0]), return_inverse=True); rb = np.array([i >= 0 and (nm[i].startswith('rijbaan') or nm[i] in ('woonerf', 'overweg')) for i in u])[inv.ravel()]; fp = np.array([i >= 0 and nm[i] == 'fietspad' for i in u])[inv.ravel()]; uit = {}
        for l in (0, 1):
            a = np.nonzero(rb & (Q.h == l))[0]; b = np.nonzero(fp & (Q.h == l))[0]; d = np.zeros((1, 4), 'i4')
            def seg(sel): n = _segs(sel, Q.R0, Q.RK, Q.RL, Q.P, d, False); S = np.zeros((n, 4), 'i4'); _segs(sel, Q.R0, Q.RK, Q.RL, Q.P, S, True); return S
            Sa = seg(a); k = lambda S, p, q: ((S[:, p].astype('i8') << 32) | S[:, p + 1]) * 1000003 ^ ((S[:, q].astype('i8') << 32) | S[:, q + 1]); ka = np.sort(k(Sa, 0, 2)); cnt = np.array([_segs(np.array([i]), Q.R0, Q.RK, Q.RL, Q.P, d, False) for i in b]); Sb = seg(b); kb = k(Sb, 2, 0); j = np.minimum(np.searchsorted(ka, kb), len(ka) - 1); raakt = ka[j] == kb
            L = np.hypot(Sb[:, 0] - Sb[:, 2], Sb[:, 1] - Sb[:, 3]) / 100; w = np.repeat(np.arange(len(b)), cnt); om = np.bincount(w, L, len(b)); ge = np.bincount(w, L * raakt, len(b)); goed = ge > .3 * om; print('fietsstroken hoogte', l, goed.sum(), 'van', len(b), 'fietspadvlakken'); uit[f'b{l}'] = randen(Q, np.sort(np.concatenate([a, b[goed]])))
        np.savez(f, **uit)
    z = np.load(f); return {f'breed{l}': (z[f'b{l}'],) + raster(z[f'b{l}']) for l in (0, 1)}
STREEP = {'R910105': 1, 'R910103': 2, 'R9101031': 3}
def strepen():
    """strepen van Rijkswaterstaat als lijnstukken: 1 doorgetrokken, 2 onderbroken, 3 blokstreep, 4 rand van een puntstuk"""
    d = np.load(TMP + 'dtb.npz', allow_pickle=True); H, P, R, nm = d['H'], d['P'], d['R'], d['namen'].tolist(); code = np.array([STREEP.get(nm[c], 0) for c in range(len(nm))], 'u1')[H[:, 1]]; kind = np.array([nm[c] for c in range(len(nm))], object)[H[:, 0]]; cs = np.array(nm, object)[H[:, 1]]; code[(kind == 'reg') & (cs == 'R910517')] = 4
    return _stuk(H, P, R, code)
def _stuk(H, P, R, code):
    pi = np.repeat(np.arange(len(H)), np.diff(R)); m = (pi[1:] == pi[:-1]) & (code[pi[1:]] > 0); k = np.nonzero(m)[0]; q = np.rint(P[:, :2] * 100).astype('i4'); S = np.hstack([q[k], q[k + 1]]); g = (S[:, 0] != S[:, 2]) | (S[:, 1] != S[:, 3]); k = k[g]; return S[g], code[pi[k]], np.column_stack([P[k, 2], P[k + 1, 2]]) * 100, pi[k]
if __name__ == '__main__':
    t = time.time(); B = rijbaan(True); print('rijbaanranden', {k: len(v[0]) for k, v in B.items()}, '%.0fs' % (time.time() - t)); S, T, Z, pi = strepen(); print('strepen', len(S), np.bincount(T), 'z bekend', (np.abs(Z) < 40000).mean(), '%.0fs' % (time.time() - t)); L = np.hypot(S[:, 0] - S[:, 2], S[:, 1] - S[:, 3]) / 100
    for k in range(1, 5): m = T == k; pl = np.bincount(np.unique(pi[m], return_inverse=True)[1], L[m]); print(k, 'km %.0f' % (L[m].sum() / 1000), 'lengte per stuk', np.percentile(pl, [5, 25, 50, 75, 95]).round(1), 'z', np.percentile(Z[m], [1, 50, 99]).round(0))

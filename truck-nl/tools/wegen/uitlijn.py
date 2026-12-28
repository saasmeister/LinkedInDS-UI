"""Stap 2: elke weg precies op het echte asfalt leggen, met de rijstroken tussen de echte strepen.
Wegen worden aaneengeregen tot doorlopende ketens; haaks op elk punt (om de 5 m) meten we het asfalt (BGT) en de strepen (Rijkswaterstaat)."""
import pickle, time, sys, collections, numpy as np, numba as nb
from bron import TMP
import stralen as ST
T0 = time.time(); log = lambda *a: print('%.0fs' % (time.time() - T0), *a, flush=True)
DS = 5.0; H = 2600.; NAN = np.nan

# ---------- 1. ketens ----------
def ketens(D):
    ed, p0, xy = D['ed'], D['p0'], D['xy']; E = len(ed); A = np.zeros((E, 2, 2))
    for e in range(E):                                               # richting van het wegeinde de weg in, over 15 m
        q = xy[p0[e]:p0[e + 1]]
        for k in (0, 1):
            r = q[::-1] if k else q; d = np.cumsum(np.hypot(*np.diff(r, axis=0).T)); j = min(int(np.searchsorted(d, 15.)) + 1, len(r) - 1); v = r[j] - r[0]; A[e, k] = v / (np.hypot(*v) or 1)
    inc = collections.defaultdict(list)
    for e in range(E): inc[ed[e, 0]].append((e, 0)); inc[ed[e, 1]].append((e, 1))
    best = {}
    for n, L in inc.items():
        for a in L:
            e, k = a; bs = .5; b = None
            for q in L:
                f, g = q
                if q == a or f == e: continue
                if ed[e, 4] != ed[f, 4] or ed[e, 4] and k == g: continue   # twee- en eenrichting apart; rijrichtingen botsen
                s = -float(A[e, k] @ A[f, g])
                if s < .5: continue
                ra, rb = ed[e, 12] & 1, ed[f, 12] & 1
                if ra != rb: continue
                s += .5 * ra + .15 * (ed[e, 3] == ed[f, 3]) + .12 * (ed[e, 7] == ed[f, 7] and ed[e, 7] > 0) + .05 * (ed[e, 2] == ed[f, 2])
                if s > bs: bs = s; b = q
            best[a] = b
    door = {a: b for a, b in best.items() if b is not None and best.get(b) == a}
    ch = []; used = np.zeros(E, bool)
    for e in range(E):
        if used[e]: continue
        used[e] = True; c = collections.deque([(e, 0)]); rond = False
        while True:                                                  # vooruit; (weg, omgekeerd)
            f, om = c[-1]; q = door.get((f, 0 if om else 1))
            if q is None: break
            if used[q[0]]: rond = q[0] == c[0][0]; break
            used[q[0]] = True; c.append((q[0], q[1]))
        if not rond:
            while True:
                f, om = c[0]; q = door.get((f, 1 if om else 0))
                if q is None or used[q[0]]: break
                used[q[0]] = True; c.appendleft((q[0], 1 - q[1]))
        ch.append((list(c), rond))
    return ch, inc, A

def bemonster(D, ch):
    """punten om de 5 m over elke keten; per weg het bereik van zijn punten"""
    ed, p0, xy = D['ed'], D['p0'], D['xy']; X = []; Y = []; S = []; c0 = [0]; rg = np.zeros((len(ed), 3), 'i8'); LE = np.zeros(len(ed)); n = 0
    for c, _ in ch:
        eerste = True
        for e, om in c:
            q = xy[p0[e]:p0[e + 1]]; q = q[::-1] if om else q; d = np.r_[0, np.cumsum(np.hypot(*np.diff(q, axis=0).T))]; L = d[-1]; m = max(1, int(np.ceil(L / DS))); s = np.linspace(0, L, m + 1); x = np.interp(s, d, q[:, 0]); y = np.interp(s, d, q[:, 1]); LE[e] = L
            if eerste: X.append(x); Y.append(y); rg[e] = (n, n + m, om); n += m + 1; eerste = False
            else: X.append(x[1:]); Y.append(y[1:]); rg[e] = (n - 1, n - 1 + m, om); n += m
        c0.append(n)
    return np.concatenate(X), np.concatenate(Y), np.array(c0), rg, LE

@nb.njit(cache=True, parallel=True)
def raak(X, Y, c0, half, TX, TY, RD):
    """raaklijn uit de koorde over +-half meter; RD = keten is een gesloten ring (laatste punt = eerste punt)"""
    for c in nb.prange(len(c0) - 1):
        a, b = c0[c], c0[c + 1]
        if RD[c] and b - a > 4:
            m = b - a - 1
            for i in range(a, b):
                l = i - a; d = 0.; k = 0
                while d < half[i] and k < m // 3: p = a + (l - 1) % m; q = a + l % m; d += ((X[q] - X[p]) ** 2 + (Y[q] - Y[p]) ** 2) ** .5; l -= 1; k += 1
                r = i - a; d = 0.; k = 0
                while d < half[i] and k < m // 3: p = a + (r + 1) % m; q = a + r % m; d += ((X[q] - X[p]) ** 2 + (Y[q] - Y[p]) ** 2) ** .5; r += 1; k += 1
                dx, dy = X[a + r % m] - X[a + l % m], Y[a + r % m] - Y[a + l % m]; q = (dx * dx + dy * dy) ** .5 or 1.; TX[i] = dx / q; TY[i] = dy / q
            continue
        for i in range(a, b):
            l = i; d = 0.
            while l > a and d < half[i]: d += ((X[l] - X[l - 1]) ** 2 + (Y[l] - Y[l - 1]) ** 2) ** .5; l -= 1
            r = i; d = 0.
            while r < b - 1 and d < half[i]: d += ((X[r + 1] - X[r]) ** 2 + (Y[r + 1] - Y[r]) ** 2) ** .5; r += 1
            dx, dy = X[r] - X[l], Y[r] - Y[l]; q = (dx * dx + dy * dy) ** .5 or 1.; TX[i] = dx / q; TY[i] = dy / q

@nb.njit(cache=True)
def _pent(w, lam, yx, yy, ox, oy):
    """gewogen kleinste kwadraten met straf op de tweede verschillen: (W + lam D'D) z = W y, vijfbandig (LDL')"""
    n = w.size
    if n < 3: ox[:] = yx; oy[:] = yy; return
    d = np.zeros(n); e = np.zeros(n); f = np.zeros(n)
    for i in range(n): d[i] = w[i]
    for i in range(n - 2):
        l = (lam[i] + lam[i + 1] + lam[i + 2]) / 3; d[i] += l; d[i + 1] += 4 * l; d[i + 2] += l; e[i] += -2 * l; e[i + 1] += -2 * l; f[i] += l
    a = np.zeros(n); b = np.zeros(n); c = np.zeros(n); zx = np.zeros(n); zy = np.zeros(n)
    for i in range(n):
        q = d[i]
        if i > 0: q -= a[i - 1] * b[i - 1] ** 2
        if i > 1: q -= a[i - 2] * c[i - 2] ** 2
        a[i] = q if q > 1e-9 else 1e-9
        if i < n - 1:
            r = e[i]
            if i > 0: r -= a[i - 1] * b[i - 1] * c[i - 1]
            b[i] = r / a[i]
        if i < n - 2: c[i] = f[i] / a[i]
        zx[i] = w[i] * yx[i] - (b[i - 1] * zx[i - 1] if i > 0 else 0.) - (c[i - 2] * zx[i - 2] if i > 1 else 0.); zy[i] = w[i] * yy[i] - (b[i - 1] * zy[i - 1] if i > 0 else 0.) - (c[i - 2] * zy[i - 2] if i > 1 else 0.)
    for i in range(n - 1, -1, -1):
        ox[i] = zx[i] / a[i] - (b[i] * ox[i + 1] if i < n - 1 else 0.) - (c[i] * ox[i + 2] if i < n - 2 else 0.); oy[i] = zy[i] / a[i] - (b[i] * oy[i + 1] if i < n - 1 else 0.) - (c[i] * oy[i + 2] if i < n - 2 else 0.)
@nb.njit(cache=True, parallel=True)
def glad(c0, w, lam, yx, yy, ox, oy, RD):
    """vloeiende lijn door de meetpunten; twee keer, zodat bochten niet krimpen. Ringen worden drie rondes lang uitgerold, zodat begin en eind vloeiend sluiten"""
    for c in nb.prange(len(c0) - 1):
        a, b = c0[c], c0[c + 1]
        if RD[c] and b - a > 4:
            m = b - a - 1; n = 3 * m + 1; ix = np.empty(n, np.int64)
            for i in range(n): ix[i] = a + i % m
            mx, my = yx[a:b - 1].mean(), yy[a:b - 1].mean(); gx = np.empty(n); gy = np.empty(n); W = np.empty(n); la = np.empty(n)
            for i in range(n): gx[i] = yx[ix[i]] - mx; gy[i] = yy[ix[i]] - my; W[i] = max(w[ix[i]], w[b - 1]) if i % m == 0 else w[ix[i]]; la[i] = lam[ix[i]]
            u = np.zeros(n); v = np.zeros(n); _pent(W, la, gx, gy, u, v)
            for _ in range(2): p = np.zeros(n); q = np.zeros(n); _pent(W, la, gx - u, gy - v, p, q); u += p; v += q
            for i in range(m): ox[a + i] = u[m + i] + mx; oy[a + i] = v[m + i] + my
            ox[b - 1] = ox[a]; oy[b - 1] = oy[a]; continue
        if b - a < 3: ox[a:b] = yx[a:b]; oy[a:b] = yy[a:b]; continue
        mx, my = yx[a:b].mean(), yy[a:b].mean(); gx, gy = yx[a:b] - mx, yy[a:b] - my; W = w[a:b].copy(); u = np.zeros(b - a); v = np.zeros(b - a); _pent(W, lam[a:b], gx, gy, u, v)
        for _ in range(2): p = np.zeros(b - a); q = np.zeros(b - a); _pent(W, lam[a:b], gx - u, gy - v, p, q); u += p; v += q
        ox[a:b] = u + mx; oy[a:b] = v + my

# ---------- 2. kenmerken per punt ----------
SOORT = dict(cls='u1', link='u1', tw='u1', ro='u1', nf='i1', nb='i1', vl='i1', c0='f4', kom='u1', e='i4', s='f4', sec='i4')
def plaats(pl, n, w=345.):
    """plek van het midden van alle stroken t.o.v. de getekende lijn, uit 'placement' (cm, rechts positief)"""
    if ':' not in pl: return 0., pl != 'transition'
    a, k = pl.split(':')[:2]
    try: k = int(k)
    except ValueError: return 0., True
    return {'right_of': n / 2 - k, 'middle_of': n / 2 - k + .5, 'left_of': n / 2 - k + 1}.get(a, 0.) * w, True
def kenmerken(D, ch, rg, LE, n):
    ed, p0, xy, ra = D['ed'], D['p0'], D['xy'], D['ra']; K = {k: np.zeros(n, v) for k, v in SOORT.items()}
    for k, r in enumerate(ra):
        e, a, b = r[0], r[1], r[2]; i0, i1, om = rg[e]; d = D['vs'][p0[e] + a], D['vs'][p0[e] + b]; L = LE[e]; m = i1 - i0; u, v = (L - d[1], L - d[0]) if om else d
        ja = i0 + int(np.ceil(u / L * m - 1e-6)); jb = min(i1, i0 + int(np.floor(v / L * m + 1e-6))); q = slice(ja, jb + 1); nf, nb_, tf, tb, pl = r[5:10]; c, zk = plaats(pl, nf + nb_)
        if om: nf, nb_ = (nb_, nf) if not ed[e, 4] else (nf, nb_)
        K['nf'][q] = nf; K['nb'][q] = nb_; K['c0'][q] = c; K['kom'][q] = r[12]; K['sec'][q] = k; bt, lay = r[16], r[17]; K['vl'][q] = 0 if not bt else np.clip(lay if lay else (1 if bt == 1 else -1), -2, 2)
    for e in range(len(ed)):
        i0, i1, om = rg[e]; q = slice(i0, i1 + 1); K['cls'][q] = ed[e, 2]; K['link'][q] = ed[e, 3]; K['tw'][q] = 1 - ed[e, 4]; K['ro'][q] = ed[e, 12] & 1; K['e'][q] = e; s = np.linspace(0, LE[e], i1 - i0 + 1); K['s'][q] = LE[e] - s if om else s
    return K
def ketenrichting(ch, ed): return np.array([1 if not ed[c[0][0], 4] or not c[0][1] else -1 for c, _ in ch])

# ---------- 3. strepen volgen ----------
MK = 16
@nb.njit(cache=True)
def _kand(ln, lt, lz, N, nf, nb_, tw, c0, as0, as1, A, B, M, G_, Q, U, ZA, ZB):
    """alle mogelijke blokken van N-1..N+1 stroken tussen de strepen op deze plek, met kosten"""
    m = 0
    while m < ln.size and ln[m] != 32767: m += 1
    if m < 2: return 0
    x = np.empty(m); y = np.empty(m, np.int64); z = np.empty(m); k = 0; bx = np.empty(m)
    for i in range(m):                                               # dubbele strepen tellen als een
        if k and ln[i] - bx[k - 1] < 32:
            bx[k - 1] = ln[i]; x[k - 1] = (x[k - 1] + ln[i]) / 2; y[k - 1] = 1 if lt[i] in (1, 4) else min(y[k - 1], lt[i]); continue
        x[k] = ln[i]; bx[k] = ln[i]; y[k] = lt[i]; z[k] = lz[i]; k += 1
    n = 0
    for i in range(k - 1):
        for j in range(i + 1, k):
            b = x[j] - x[i]
            if b < 255: continue
            if b > 480 * (N + 1): break
            for q in range(max(1, N - 1), N + 2):
                if tw and q != N: continue
                wl = b / q
                if wl < (250 if tw else 262) or wl > (520 if q == 1 else 460 if tw else 415): continue
                c = (x[i] + x[j]) / 2; d = abs(c - c0); mg = 0.
                if d > 620: continue
                ko = 1.4 * abs(q - N) + max(0., d - 60.) * .0045 + abs(wl - 345) * q * .0022; md = c
                if as0 == as0: ko += .014 * (max(0., as0 - 45. - x[i]) + max(0., x[j] - as1 - 45.))      # buiten het asfalt, zoals over de middenberm heen
                if not tw:
                    for r in (i, j): ko += 1.1 if y[r] == 2 else .35 if y[r] == 3 else 0.
                    g0 = 0
                    for r in range(i + 1, j):
                        f = (x[r] - x[i]) / wl; g = abs(f - round(f)) * wl
                        if g < 55 and 0 < round(f) < q: g0 += 1; ko += .45 if y[r] == 1 or y[r] == 4 else 0.
                        else: ko += .7
                    ko += .45 * max(0, q - 1 - g0)
                else:                                               # tweerichtingsweg: middenstreep zoeken tussen de linker en rechter stroken
                    v = x[i] + b * nb_ / q; bd = 1e9; lo = hi = v; t = 0
                    for r in range(i + 1, j):
                        if abs(x[r] - v) < 130: lo = min(lo, x[r]) if t else x[r]; hi = max(hi, x[r]) if t else x[r]; t += 1
                    if not t: ko += 1.3
                    else: md = (lo + hi) / 2; mg = (hi - lo) / 2; ko += abs(md - v) * .004
                    ko += .25 * max(0, (j - i - 1) - t - (q - 2))
                if n < MK: h = n; n += 1
                else:
                    h = 0
                    for r in range(1, MK):
                        if U[r] > U[h]: h = r
                    if U[h] <= ko: continue
                A[h] = x[i]; B[h] = x[j]; M[h] = md; G_[h] = mg; Q[h] = q; U[h] = ko; ZA[h] = z[i]; ZB[h] = z[j]
    return n
@nb.njit(cache=True, parallel=True)
def volg(c0, LN, LT, LZ, NF, NB_, TW, C0, AB, X0, X1, MD, MG, NN, Z0, Z1, KO, leeg=2.4):
    """per keten de goedkoopste doorlopende reeks blokken (Viterbi); NAN waar geen strepen passen"""
    for c in nb.prange(len(c0) - 1):
        a, b = c0[c], c0[c + 1]; n = b - a; mx = 0
        A = np.empty((n, MK)); B = np.empty((n, MK)); M = np.empty((n, MK)); W = np.empty((n, MK)); Q = np.empty((n, MK), np.int64); U = np.empty((n, MK)); ZA = np.empty((n, MK)); ZB = np.empty((n, MK)); K = np.zeros(n, np.int64)
        for i in range(n):
            t = a + i; K[i] = _kand(LN[t], LT[t], LZ[t], NF[t] + NB_[t], NF[t], NB_[t], TW[t], C0[t], AB[t, 0], AB[t, 1], A[i], B[i], M[i], W[i], Q[i], U[i], ZA[i], ZB[i]); mx = max(mx, K[i])
        for i in range(a, b): X0[i] = NAN; X1[i] = NAN; MD[i] = NAN; MG[i] = 0; NN[i] = 0; Z0[i] = NAN; Z1[i] = NAN; KO[i] = leeg
        if not mx: continue
        G = np.full((n, MK + 1), 1e18); T = np.full((n, MK + 1), -1, np.int64)
        for h in range(K[0]): G[0, h] = U[0, h]
        G[0, MK] = leeg
        for i in range(1, n):
            bl = 0; bv = 1e18
            for h in range(MK + 1):
                if G[i - 1, h] < bv: bv = G[i - 1, h]; bl = h
            G[i, MK] = min(bv + .8, G[i - 1, MK]) + leeg; T[i, MK] = bl if bv + .8 < G[i - 1, MK] else MK
            for h in range(K[i]):
                v = G[i - 1, MK] + .4; w = MK
                for g in range(K[i - 1]):
                    d0 = abs(A[i, h] - A[i - 1, g]) * .01; d1 = abs(B[i, h] - B[i - 1, g]) * .01; s = min(d0, d1) * 1.6 + min(max(d0, d1) * 1.6, 1.1) + (.5 if Q[i, h] != Q[i - 1, g] else 0.)
                    if G[i - 1, g] + s < v: v = G[i - 1, g] + s; w = g
                G[i, h] = v + U[i, h]; T[i, h] = w
        h = int(np.argmin(G[n - 1])); 
        for i in range(n - 1, -1, -1):
            if h < MK: t = a + i; X0[t] = A[i, h]; X1[t] = B[i, h]; MD[t] = M[i, h]; MG[t] = W[i, h]; NN[t] = Q[i, h]; Z0[t] = ZA[i, h]; Z1[t] = ZB[i, h]; KO[t] = U[i, h]
            h = T[i, h]
            if h < 0: h = MK

# ---------- 4. asfalt ----------
@nb.njit(cache=True, parallel=True)
def kies_vlak(IVS, C0, nodig, vl, AB, LV, LK):
    """uit de stukken asfalt per hoogtelaag het stuk kiezen waar de weg op ligt; vl = verwachte laag"""
    for t in nb.prange(len(C0)):
        AB[t, 0] = NAN; AB[t, 1] = NAN; LV[t] = 9; LK[t] = 0; b = 900.
        for l in range(4):
            for k in range(5):
                a0, a1 = IVS[l, t, 2 * k], IVS[l, t, 2 * k + 1]
                if a0 == 32767: break
                d = max(0., a0 - C0[t], C0[t] - a1); br = a1 - a0; ko = d + abs(l - 1 - vl[t]) * 220. + max(0., nodig[t] - br) * .8
                if d > 700: continue
                if ko < b: b = ko; AB[t, 0] = a0; AB[t, 1] = a1; LV[t] = l - 1; LK[t] = k
@nb.njit(cache=True, parallel=True)
def eilanden(IVS, AB, LV, LK, TW, WT, N, C0, G):
    """tweerichtingsweg met een vluchtheuvel in het midden: de twee helften horen bij elkaar; G = heuvel (links, rechts)"""
    for t in nb.prange(len(C0)):
        G[t, 0] = NAN; G[t, 1] = NAN
        if not TW[t] or LV[t] == 9: continue
        br = AB[t, 1] - AB[t, 0]; wt = max(WT[t] if WT[t] > 0 else 0., 2. * br if br < 238. * N[t] else 0.)      # halve weg: ook als dat over de hele lengte zo is
        if br > .74 * wt: continue
        l = LV[t] + 1; k = LK[t]; best = 1e9
        for q in (k - 1, k + 1):
            if q < 0 or q > 4 or IVS[l, t, 2 * q] == 32767: continue
            a, b = min(k, q), max(k, q); g0, g1 = float(IVS[l, t, 2 * a + 1]), float(IVS[l, t, 2 * b]); u, v = float(IVS[l, t, 2 * a]), float(IVS[l, t, 2 * b + 1]); g = g1 - g0
            if g > 700 or min(g0 - u, v - g1) < 230 or g0 - u + v - g1 > 1.5 * wt + 150: continue
            m = abs((g0 + g1) / 2 - C0[t])
            if m < best and m < 380: best = m; AB[t, 0] = u; AB[t, 1] = v; G[t, 0] = g0; G[t, 1] = g1
@nb.njit(cache=True, parallel=True)
def gewoon(c0, W, KEY, WT, half=24):
    """gewone breedte op dit stuk: lopende mediaan over +-120 m met hetzelfde aantal stroken; NAN = nergens gemeten"""
    for c in nb.prange(len(c0) - 1):
        a, b = c0[c], c0[c + 1]; q = np.empty(2 * half + 1)
        for i in range(a, b):
            m = 0; h = half
            for r in range(2):
                m = 0
                for j in range(max(a, i - h), min(b, i + h + 1)):
                    if KEY[j] == KEY[i] and W[j] == W[j] and m < q.size: q[m] = W[j]; m += 1
                if m: break
            WT[i] = np.sort(q[:m])[int(m * .4)] if m else NAN       # iets onder het midden: verbredingen tellen minder mee
@nb.njit(cache=True, parallel=True)
def straalkromme(X, Y, c0, k, R):
    """kleinste straal (m) in de buurt, uit punten k stappen terug en vooruit"""
    n = len(X); r0 = np.empty(n)
    for c in nb.prange(len(c0) - 1):
        a, b = c0[c], c0[c + 1]
        for i in range(a, b):
            p, q = max(a, i - k), min(b - 1, i + k); ax, ay, bx, by = X[i] - X[p], Y[i] - Y[p], X[q] - X[i], Y[q] - Y[i]; la, lb = (ax * ax + ay * ay) ** .5, (bx * bx + by * by) ** .5
            if la < 1 or lb < 1: r0[i] = 1e4; continue
            s = abs(ax * by - ay * bx) / la / lb; r0[i] = min(1e4, (la + lb) / 2 / max(s if ax * bx + ay * by > 0 else 2 - s, 1e-3))
        for i in range(a, b): R[i] = r0[max(a, i - k - 1):min(b, i + k + 2)].min()

def meet(X, Y, TX, TY, K, C0, RB, SR, c0):
    """een meetronde: asfalt per hoogtelaag en strepen"""
    n = len(X); cx, cy = X * 100, Y * 100; nx, ny = TY, -TX; IVS = np.full((4, n, 10), 32767, 'i2'); N = K['nf'].astype('f4') + K['nb']; tw = K['tw'] == 1
    for l in range(4): S, a, b = RB[l - 1]; ST.straal(cx, cy, nx, ny, H, S, a, b, IVS[l], 60.)
    AB = np.zeros((n, 2), 'f4'); LV = np.zeros(n, 'i1'); LK = np.zeros(n, 'i1'); G = np.zeros((n, 2), 'f4'); WT = np.zeros(n, 'f4'); kies_vlak(IVS, C0, N * 275., K['vl'], AB, LV, LK)
    W = AB[:, 1] - AB[:, 0]; KEY = K['nf'].astype('i4') * 16 + K['nb'] + 256 * K['link'].astype('i4') + 512 * K['ro'].astype('i4'); W[tw & (W < N * 215)] = NAN; gewoon(c0, W, KEY, WT); eilanden(IVS, AB, LV, LK, tw, WT, N, C0, G)
    # smalle weg met rode fietsstroken ernaast: samen een wegdek
    nr = np.nonzero(np.isfinite(AB[:, 0]) & (AB[:, 1] - AB[:, 0] < np.where(tw, N * 272, N * 285)) & (np.abs(LV) < 2))[0]; SB = np.zeros(n, 'u1')
    for l in (0, 1):
        i = nr[LV[nr] == l]; q = np.full((len(i), 10), 32767, 'i2'); S, a, b = RB['breed%d' % l]; ST.straal(cx[i], cy[i], nx[i], ny[i], H, S, a, b, q, 60.); u = AB[i]; m = u.mean(1)
        for k in range(5):
            a0, a1 = q[:, 2 * k].astype('f4'), q[:, 2 * k + 1].astype('f4'); g = (a0 <= m) & (a1 >= m) & (a1 - a0 < u[:, 1] - u[:, 0] + 520) & (a1 - a0 > u[:, 1] - u[:, 0] + 60) & (a0 != 32767); AB[i[g], 0] = a0[g]; AB[i[g], 1] = a1[g]; SB[i[g]] = 1
    W = AB[:, 1] - AB[:, 0] - np.nan_to_num(G[:, 1] - G[:, 0]); W[tw & (W < N * 215)] = NAN; gewoon(c0, W, KEY, WT)
    LN = np.zeros((n, 14), 'i2'); LT = np.zeros((n, 14), 'u1'); LZ = np.zeros((n, 14), 'i2'); S, T, Z, a, b = SR; ST.lijnen(cx, cy, nx, ny, 1500., S, T, Z, a, b, LN, LT, LZ, .26)
    U = {k: np.zeros(n, 'f4') for k in ('x0', 'x1', 'md', 'mg', 'z0', 'z1', 'ko')}; NN = np.zeros(n, 'i1'); volg(c0, LN, LT, LZ, K['nf'].astype('i8'), K['nb'].astype('i8'), tw, C0, AB, U['x0'], U['x1'], U['md'], U['mg'], NN, U['z0'], U['z1'], U['ko'])
    return dict(SB=SB, AB=AB, LV=LV, G=G, WT=WT, NN=NN, LN=LN, LT=LT, **U)

# ---------- 5. oplossen ----------
def takken(D, ch, rg, A, inc, X, Y, c0):
    """uiteinden van ketens die schuin uit of in een andere weg lopen: aan welke kant (1 rechts, -1 links in eigen richting) ze liggen"""
    ed = D['ed']; Z = np.zeros((len(ch), 2), 'i1'); kid = {}
    for c, (L, _) in enumerate(ch):
        for e, om in L: kid[e] = c
    for c, (L, rond) in enumerate(ch):
        if rond: continue
        for w in (0, 1):
            e, om = L[-1] if w else L[0]; k = (0 if om else 1) if w else (1 if om else 0); n = ed[e, k]; v = A[e, k]; best = .8; b = None
            for f, g in inc[n]:
                if kid[f] == c: continue
                s = float(v @ A[f, g]); s2 = -s                        # s: zelfde kant op vanaf de knoop (splitsing); s2: in elkaars verlengde
                if max(s, s2) > best: best = max(s, s2); b = (f, g, s > s2)
            if b is None: continue
            f, g, zelfde = b; a0, a1 = c0[c], c0[c + 1]; j = min(9, a1 - a0 - 1); p = (a1 - 1 - j) if w else a0 + j; q = a1 - 1 if w else a0; u = np.array([X[p] - X[q], Y[p] - Y[q]]); r = A[f, g] if zelfde else -A[f, g]; x = r[0] * u[1] - r[1] * u[0]
            if ed[e, 4] and not ed[f, 4]: Z[c, w] = 1                  # rijbaan van een weg met middenberm: altijd rechts
            else: Z[c, w] = (-1 if x > 0 else 1) * (-1 if w else 1)    # x > 0: tak ligt links gezien vanaf de knoop; aan het einde kijken we andersom
    return Z
@nb.njit(cache=True, parallel=True)
def doel(c0, NF, NB_, TW, CL, LINK, RO, AB, G, WT, NN, X0, X1, MD, TAK, Yt, Wt, WL, reeks=30):
    """per punt waar de lijn hoort (cm t.o.v. nu) en hoe zeker dat is"""
    for c in nb.prange(len(c0) - 1):
        a, b = c0[c], c0[c + 1]
        for t in range(a, b):
            N = NF[t] + NB_[t]; Yt[t] = NAN; Wt[t] = 0.; W = AB[t, 1] - AB[t, 0]; wt = WT[t]; ok = W == W
            if TW[t]: wl = min(340., max(255., (wt - 70.) / N)) if wt == wt else 320.
            else: wl = min(350., max(275., (wt - 80.) / N)) if wt == wt else 340.
            WL[t] = wl
            if NN[t] > 0: Yt[t] = MD[t]; Wt[t] = 1.; WL[t] = (X1[t] - X0[t]) / NN[t]; continue
            if not ok: continue
            sch = (NB_[t] - NF[t]) * .5 * wl if TW[t] else 0.          # scheiding ligt niet midden op de weg als links en rechts verschillen
            if G[t, 0] == G[t, 0]: Yt[t] = (G[t, 0] + G[t, 1]) / 2; Wt[t] = .5; continue
            zij = TAK[c, 0] if t - a < reeks and t - a <= b - 1 - t else TAK[c, 1] if b - 1 - t < reeks else 0
            nom = N * wl + 90.; mi = (AB[t, 0] + AB[t, 1]) / 2
            if zij and W > nom + 170.: Yt[t] = AB[t, 1] - 40. - N * wl / 2 if zij > 0 else AB[t, 0] + 40. + N * wl / 2; Wt[t] = .25; continue
            if wt > nom + 260. and not TW[t]:                          # veel meer asfalt dan stroken: vluchtstrook of gedeeld vlak
                if CL[t] < 2 and wt < nom + 620.: Yt[t] = AB[t, 0] + 110. + N * wl / 2; Wt[t] = .12
                else: lo, hi = AB[t, 0] + 40. + N * wl / 2, AB[t, 1] - 40. - N * wl / 2; Yt[t] = min(max(0., lo), hi) if hi > lo else mi; Wt[t] = .05
                continue
            if abs(W - wt) < 70.: Yt[t] = mi + sch; Wt[t] = 1.; continue
            if W < wt: Yt[t] = mi + sch; Wt[t] = .3 if W > .8 * wt else .02; continue
            u, v = AB[t, 0] + wt / 2 + sch, AB[t, 1] - wt / 2 + sch; Yt[t] = min(max(0., u), v); Wt[t] = .2 if W < wt + 350. else .05   # verbreding: aan een van beide kanten blijft de rand doorlopen
def lams(CL, LINK, RO, KOM, R):
    base = np.where(CL == 0, 420., np.where(CL == 1, 120., np.where(CL == 2, 30., 14.))); base = np.where(LINK == 1, np.minimum(base, 60.), base); base = np.where(KOM == 1, np.minimum(base, 8.), base); base = np.where(RO == 1, .5, base); return np.maximum(np.minimum(base, .012 * (R / 5) ** 4), .15)
def los(X, Y, TX, TY, c0, Yt, Wt, lam, RD, RX, RY, rondes=6):
    """robuuste vloeiende lijn: uitschieters verliezen gewicht. Glad is het verschil met de kaartlijn (RX, RY), zodat de weg ook zonder metingen de bocht volgt"""
    n = len(X); ok = np.isfinite(Yt) & (Wt > 0); y = np.where(ok, Yt, 0) / 100; px, py = X + TY * y - RX, Y - TX * y - RY; w = np.where(ok, Wt, 0.); ux = np.zeros(n); uy = np.zeros(n); r = np.zeros(n); wb = np.where(lam > 100, 3e-4, 1.5e-3)
    for i in range(rondes):
        q = w / (1 + (r / .3) ** 2) if i else w; glad(c0, q + wb, lam, np.where(ok, px * q / (q + wb), 0.), np.where(ok, py * q / (q + wb), 0.), ux, uy, RD); r = np.where(ok, np.hypot(ux - px, uy - py), 0.)
    return ux + RX, uy + RY, r

def buren(OX, OY, TX, TY, c0, vl, ver=9., k=12):
    """punten van twee verschillende wegen die op de kaart naast elkaar lopen (1,5 tot 9 m): (i, j, afstand dwars van j gezien vanuit i)"""
    from scipy.spatial import cKDTree
    kc = np.repeat(np.arange(len(c0) - 1), np.diff(c0)).astype('i4'); Q = np.column_stack([OX, OY]); T = cKDTree(Q); uit = []
    for a in range(0, len(OX), 300000):
        i = np.arange(a, min(a + 300000, len(OX))); _, j = T.query(Q[i], k=k, distance_upper_bound=ver + .3, workers=4); i = np.repeat(i, k); j = j.ravel(); m = j < len(OX); i, j = i[m], j[m]; m = (kc[i] != kc[j]) & (vl[i] == vl[j]); i, j = i[m], j[m]
        dx, dy = OX[j] - OX[i], OY[j] - OY[i]; d = dx * TY[i] - dy * TX[i]; m = (np.abs(d) > 1.5) & (np.abs(d) < ver) & (np.abs(dx * TX[i] + dy * TY[i]) < DS * .55) & (np.abs(TX[i] * TX[j] + TY[i] * TY[j]) > .92); uit.append((i[m].astype('i4'), j[m].astype('i4'), d[m].astype('f4')))
    return tuple(np.concatenate(q) for q in zip(*uit))
def orde(B, X, Y, TX, TY, OX, OY, Yt, Wt, c0, k=8):
    """wegen die op de kaart naast elkaar liggen, moeten in dezelfde volgorde blijven. Wie van plaats gewisseld is, volgde de strepen of het asfalt van de buurman: terug naar de kaartlijn"""
    I, J, D0 = B; s = np.where(Wt > 0, Yt, 0) / 100; PX, PY = X + TY * s, Y - TX * s; af = np.hypot(PX - OX, PY - OY); d1 = (PX[J] - PX[I]) * TY[I] - (PY[J] - PY[I]) * TX[I]
    m = (np.sign(D0) * d1 < np.minimum(.4 * np.abs(D0), 4.5)) & (np.abs(D0) > 3.) & ((af[I] > af[J]) | (af[I] == af[J]) & (I > J)) & (af[I] > 1.5); u = np.zeros(len(X), bool); u[I[m]] = True; return _rond(u, c0, k)
def uiteen(B, X, Y, TX, TY, OX, OY, K, WL, Yt, Wt):
    """wegen die naast elkaar horen, mogen niet op dezelfde strook terechtkomen: wie het verst van zijn kaartlijn is, schuift op (turborotondes, tolpleinen)"""
    I, J, D0 = B; W = np.where(WL > 0, WL, 325.) / 100; tw = K['tw'] == 1; nf, nb_ = K['nf'].astype('f8'), K['nb'].astype('f8'); re = np.where(tw, nf, (nf + nb_) / 2) * W; li = np.where(tw, nb_, (nf + nb_) / 2) * W; n = 0
    for _ in range(3):
        s = np.where(Wt > 0, Yt, 0) / 100; PX, PY = X + TY * s, Y - TX * s; af = np.hypot(PX - OX, PY - OY); z = np.sign(D0); mee = TX[I] * TX[J] + TY[I] * TY[J] > 0
        eigen = np.where(z > 0, re[I], li[I]); ander = np.where((z > 0) == mee, li[J], re[J]); req = np.minimum(np.maximum(eigen + ander, 2.6) * .98, np.abs(D0) * 1.15); req = np.where(mee | tw[I] | tw[J], req, np.maximum(req, 3.5)); d1 = (PX[J] - PX[I]) * TY[I] - (PY[J] - PY[I]) * TX[I]
        m = (z * d1 < req - .35) & ((af[I] > af[J]) | (af[I] == af[J]) & (I > J)); i = I[m]; v = (d1 - z * req)[m]; o = np.argsort(np.abs(v)); q = np.zeros(len(X)); q[i[o]] = v[o]; u = q != 0; Yt[u] = (s[u] + q[u]) * 100; Wt[u] = np.maximum(Wt[u], 3.); n = max(n, int(u.sum()))
        if not u.any(): break
    return n
@nb.njit(cache=True)
def _rond(m, c0, k):
    """waar, ook voor de punten vlak ernaast binnen dezelfde keten"""
    o = m.copy()
    for c in range(len(c0) - 1):
        for i in range(c0[c], c0[c + 1]):
            if m[i]: o[max(c0[c], i - k):min(c0[c + 1], i + k + 1)] = True
    return o
@nb.njit(cache=True)
def _uitbreiden(m, c0, k):
    """laagste waarde in de buurt (k punten), binnen dezelfde keten"""
    o = m.copy()
    for c in range(len(c0) - 1):
        for i in range(c0[c], c0[c + 1]):
            if m[i] < 99:
                for j in range(max(c0[c], i - k), min(c0[c + 1], i + k + 1)):
                    if m[i] < o[j]: o[j] = m[i]
    return o
def tegen(B, X, Y, TX, TY, K, WL, Yt, Wt, c0):
    """twee richtingen op te weinig asfalt (wegwerkzaamheden): minder stroken, zodat tegenliggers elkaar nooit raken"""
    I, J, _ = B; m = (TX[I] * TX[J] + TY[I] * TY[J] < 0) & (K['tw'][I] == 0) & (K['tw'][J] == 0); I, J = I[m], J[m]; s = np.where(Wt > 0, Yt, 0) / 100; PX, PY = X + TY * s, Y - TX * s; W = np.where(WL > 0, WL, 325.) / 100; N = (K['nf'] + K['nb']).astype('f8')
    d = np.abs((PX[J] - PX[I]) * TY[I] - (PY[J] - PY[I]) * TX[I]); m = d < (N[I] * W[I] + N[J] * W[J]) / 2 - .4; q = np.full(len(X), 99, 'i4'); np.minimum.at(q, I[m], np.maximum(1, np.floor(d[m] / 2.95)).astype('i4')); q = _uitbreiden(q, c0, 24); q[q >= N] = 99; return q

if __name__ == '__main__':
    D = pickle.load(open(TMP + 'basis.pkl', 'rb')); ed = D['ed']; xy = D['xy']; p0 = D['p0']; d = np.hypot(*np.diff(xy, axis=0).T); d[p0[1:-1] - 1] = 0; cs = np.r_[0, np.cumsum(d)]; D['vs'] = cs - np.repeat(cs[p0[:-1]], np.diff(p0)); log('basis', len(ed))
    ch, inc, A = ketens(D); RD = np.array([q[1] for q in ch]); X, Y, c0, rg, LE = bemonster(D, ch); n = len(X); K = kenmerken(D, ch, rg, LE, n); TAK = takken(D, ch, rg, A, inc, X, Y, c0); log('ketens', len(ch), 'punten', n, 'takken', np.bincount((TAK + 1).ravel()))
    RB = ST.rijbaan(); RB.update(ST.breed()); q = ST.strepen(); SR = q[:3] + ST.raster(q[0]); R = np.zeros(n); straalkromme(X, Y, c0, 3, R); lam = lams(K['cls'], K['link'], K['ro'], K['kom'], R); C0 = K['c0'].copy(); OX, OY = X.copy(), Y.copy(); RX = np.zeros(n); RY = np.zeros(n); glad(c0, np.ones(n), lam, X, Y, RX, RY, RD); log('kaartlijn glad: verschil p99/max', np.percentile(np.hypot(RX - X, RY - Y), [99, 99.9, 100]).round(2)); log('kaart klaar', 'lam', np.percentile(lam, [1, 10, 50, 90]).round(1))
    TX = np.zeros(n); TY = np.zeros(n); half = np.where(K['ro'] == 1, 5., np.minimum(12., np.maximum(5., R * .35))); m_ = [K[k].astype('i8') for k in ('nf', 'nb')]
    for ronde in range(3):
        raak(X, Y, c0, half, TX, TY, RD); M = meet(X, Y, TX, TY, K, C0, RB, SR, c0)
        if ronde: M['NN'][SM < 99] = 0
        Yt = np.zeros(n); Wt = np.zeros(n); WL = np.zeros(n); doel(c0, m_[0], m_[1], K['tw'] == 1, K['cls'], K['link'], K['ro'], M['AB'], M['G'], M['WT'], M['NN'], M['x0'], M['x1'], M['md'], TAK, Yt, Wt, WL); ok = Wt > .9
        if ronde == 0: NB_ = buren(OX, OY, TX, TY, c0, K['vl']); NV = buren(OX, OY, TX, TY, c0, K['vl'], 24., 40); log('naast elkaar op de kaart', len(NB_[0]), 'ruim', len(NV[0])); UO = np.zeros(n, bool)
        for _ in range(3):
            u = orde(NV, X, Y, TX, TY, OX, OY, Yt, Wt, c0); UO |= u; log('van volgorde gewisseld: km', u.sum() * DS / 1000)
            if not u.any(): break
            Yt[u] = ((OX[u] - X[u]) * TY[u] - (OY[u] - Y[u]) * TX[u]) * 100; Wt[u] = 1.5; M['NN'][u] = 0; M['AB'][u] = np.nan; M['G'][u] = np.nan
        log('uit elkaar gehouden', uiteen(NB_, X, Y, TX, TY, OX, OY, K, WL, Yt, Wt))
        if ronde == 0: SM = np.full(n, 99, 'i4')
        q = tegen(NB_, X, Y, TX, TY, K, WL, Yt, Wt, c0); u = q < 99; K['nf'][u] = q[u]; SM = np.minimum(SM, q); m_ = [K[k].astype('i8') for k in ('nf', 'nb')]; log('tegenliggers op te weinig asfalt: km', u.sum() * DS / 1000)
        log('ronde', ronde, 'strepen', (M['NN'] > 0).mean().round(3), 'zeker', ok.mean().round(3), 'afstand tot doel (cm) p50/90/99', np.percentile(np.abs(Yt[ok]), [50, 90, 99]).round(1))
        if ronde == 0:                                                 # kaart noemt meer stroken dan er asfalt is (en er zijn geen strepen gemeten): minder stroken
            N = K['nf'].astype(int) + K['nb']; tw = K['tw'] == 1; past = np.where(tw, 2, np.maximum(1, ((np.nan_to_num(M['WT'], nan=9e3) - 50) // 290).astype(int))); te = np.isfinite(M['WT']) & (M['NN'] == 0) & np.where(tw, (N > 2) & (M['WT'] < N * 245), M['WT'] < N * 275 - 30) & (K['ro'] == 0); te1 = te & ~tw & (past < N); te2 = te & tw
            K['nf'][te1] = past[te1]; K['nf'][te2] = 1; K['nb'][te2] = 1; m_ = [K[k].astype('i8') for k in ('nf', 'nb')]; log('minder stroken: km', (te1.sum() + te2.sum()) * DS / 1000)
        if ronde == 2: break
        X, Y, r = los(X, Y, TX, TY, c0, Yt, Wt, lam, RD, RX, RY); C0 = np.zeros(n, 'f4'); log('verschoven p50/90/99 m', np.percentile(np.hypot(X - OX, Y - OY), [50, 90, 99, 99.9]).round(2))
    v = np.hypot(X - OX, Y - OY); k = np.repeat(np.arange(len(c0) - 1), np.diff(c0)); m = np.zeros(len(c0) - 1); np.maximum.at(m, k, v); print('ver van de kaartlijn (>9 m):', (m > 9).sum(), [(int(X[p]), int(Y[p]), round(float(v[p]), 1)) for c in np.argsort(-m)[:25] for p in [c0[c] + int(np.argmax(v[c0[c]:c0[c + 1]]))]])
    np.savez(TMP + 'as.npz', X=X, Y=Y, c0=c0, rg=rg, LE=LE, TX=TX, TY=TY, Yt=Yt, Wt=Wt, WL=WL, TAK=TAK, **M, **{'k_' + k: v for k, v in K.items()}); pickle.dump(ch, open(TMP + 'ketens.pkl', 'wb'), 4); log('klaar')

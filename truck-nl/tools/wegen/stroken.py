"""Stap 4: de definitieve rijstroken. Per keten het aantal stroken (gemeten strepen gaan voor de kaart), daarna de weg knippen waar dat aantal
verandert, en per stuk het strokenblok (l, ml, mr, r) en de rand van het asfalt (lo, hi) in cm rechts van de lijn.
Eenrichtingsketens lopen hierna altijd in de rijrichting. Uitvoer: stroken.npz"""
import pickle, time, numpy as np, numba as nb
from bron import TMP
T0 = time.time(); log = lambda *a: print('%.0fs' % (time.time() - T0), *a, flush=True); NAN = np.nan

@nb.njit(cache=True)
def tellen(c0, tw, NN, nf, nb_, W, F, B, kort=5):
    """strepen gaan voor; gaten daartussen vullen; stukjes korter dan 25 m opgaan in hun buur"""
    for c in range(len(c0) - 1):
        a, b = c0[c], c0[c + 1]; i = a
        while i < b:
            if tw[a]: F[i] = nf[i]; B[i] = nb_[i]; i += 1; continue
            if NN[i] > 0: F[i] = NN[i]; B[i] = 0; i += 1; continue
            j = i
            while j < b and NN[j] == 0: j += 1
            L = NN[i - 1] if i > a else 0; R = NN[j] if j < b else 0
            for t in range(i, j): F[t] = L if L > 0 and L == R and j - i <= 80 and not W[t] < L * 270 + 20 else nf[t]; B[t] = 0
            i = j
        while True:
            best = kort; p = q = -1; nr = 0; i = a
            while i < b:
                j = i
                while j + 1 < b and F[j + 1] == F[i] and B[j + 1] == B[i]: j += 1
                nr += 1
                if j - i + 1 < best: best = j - i + 1; p = i; q = j
                i = j + 1
            if p < 0 or nr < 2: break
            l = p - 1 if p > a else -1; r = q + 1 if q + 1 < b else -1
            if l < 0: k = r
            elif r < 0: k = l
            else:
                dl = abs(F[l] - F[p]) + abs(B[l] - B[p]); dr = abs(F[r] - F[p]) + abs(B[r] - B[p]); k = l if dl < dr or dl == dr and F[l] + B[l] <= F[r] + B[r] else r
            for t in range(p, q + 1): F[t] = F[k]; B[t] = B[k]
def kruispunten(ed, rg, X, Y):
    """per weg en uiteinde: 1 als daar een andere weg onder een flinke hoek op uitkomt"""
    E = len(ed); i0, i1, om = rg.T; m = np.minimum(3, i1 - i0); R = np.zeros((E, 2, 2)); ik = np.zeros((E, 2), 'i8')
    for w in (0, 1): a = np.where((om == 0) == (w == 0), i0, i1); b = np.where((om == 0) == (w == 0), i0 + m, i1 - m); v = np.column_stack([X[b] - X[a], Y[b] - Y[a]]); R[:, w] = v / np.maximum(np.hypot(*v.T), 1e-6)[:, None]
    q = np.argsort(ed[:, :2].ravel(), kind='stable'); kn = ed[:, :2].ravel()[q]; r = R.reshape(-1, 2)[q]; uit = np.zeros(2 * E, 'u1')
    for d in range(1, 8): s = np.nonzero(kn[d:] == kn[:-d])[0]; x = np.abs(r[s, 0] * r[s + d, 1] - r[s, 1] * r[s + d, 0]) > .42; uit[q[s[x]]] = 1; uit[q[s[x] + d]] = 1
    k0 = np.bincount(ed[:, :2].ravel()); return uit.reshape(-1, 2) & (k0[ed[:, :2]] >= 3), R
@nb.njit(cache=True)
def reeksen(c0, F, B, NN, W, WL, CL, E, r0, r1, KR, rs, re, rc):
    """stukken met een vast aantal stroken [rs, re] (grenspunten gedeeld); wissels schuiven naar waar het asfalt breed genoeg is en naar knopen vlakbij"""
    n = 0
    for c in range(len(c0) - 1):
        a, b = c0[c], c0[c + 1]; cut = [a]
        for t in range(a + 1, b):
            if F[t] != F[t - 1] or B[t] != B[t - 1]: cut.append(t)
        cut.append(b - 1); m = len(cut); nf = [F[t] for t in cut]; nb2 = [B[t] for t in cut]
        for k in range(1, m - 1):
            t = cut[k]; n1 = nf[k - 1] + nb2[k - 1]; n2 = nf[k] + nb2[k]; lo = cut[k - 1] + 2; hi = cut[k + 1] - 2
            if not (NN[t - 1] > 0 and NN[t] > 0):
                g = max(n1, n2); need = g * 275 + 40; q = 0
                if n2 > n1:
                    while t < hi and q < 12 and W[t] < need: t += 1; q += 1
                    while not q and CL[t] > 1 and t > lo and cut[k] - t < 8 and W[t - 1] >= g * WL[t - 1] + 60: t -= 1
                elif n2 < n1:
                    while t > lo and q < 12 and W[t] < need: t -= 1; q += 1
                    while not q and CL[t] > 1 and t < hi and t - cut[k] < 8 and W[t + 1] >= g * WL[t + 1] + 60: t += 1
            e = E[t]; i0, i1 = r0[e], r1[e]
            if i0 < t < i1:
                for w in range(2):                                   # vlak voor of na een kruispunt niet wisselen: daar ligt de stopstreep
                    d = t - i0 if w == 0 else i1 - t; meer = n1 > n2 if w == 0 else n2 > n1; g = max(n1, n2); sg = 1 if w == 0 else -1
                    if not KR[e, w] or d >= 8 or i1 - i0 < 12: continue
                    if meer:
                        q = t
                        while abs(q - t) < 8 - d and lo < q < hi and not W[q + sg] < g * 250 + 20: q += sg
                        t = q
                    if (t - i0 if w == 0 else i1 - t) < 5: t = i0 if w == 0 else i1
                    break
            if i0 < t < i1:
                if t - i0 <= 2: t = i0
                elif i1 - t <= 2: t = i1
            cut[k] = max(t, cut[k - 1])
        for k in range(m - 1):
            if cut[k + 1] > cut[k] or m == 2: rs[n] = cut[k]; re[n] = cut[k + 1]; rc[n, 0] = nf[k]; rc[n, 1] = nb2[k]; n += 1
    return n
@nb.njit(cache=True)
def _glad(v, k, uit):
    """klokvormig gemiddelde over +-k punten binnen het stuk"""
    n = v.size
    for i in range(n):
        s = 0.; w = 0.
        for d in range(-k, k + 1): g = 1. - (d / (k + 1.)) ** 2; s += g * v[min(n - 1, max(0, i + d))]; w += g
        uit[i] = s / w
@nb.njit(cache=True, parallel=True)
def schoon(c0, AB, uit, half=3):
    """losse uitschieters in de gemeten asfaltrand (naad tussen twee kaartvlakken, gat van een put) vervangen door de lopende mediaan"""
    for c in nb.prange(len(c0) - 1):
        a, b = c0[c], c0[c + 1]; q = np.empty(2 * half + 1)
        for j in range(2):
            for i in range(a, b):
                m = 0
                for k in range(max(a, i - half), min(b, i + half + 1)):
                    if AB[k, j] == AB[k, j]: q[m] = AB[k, j]; m += 1
                v = AB[i, j]
                if m < 3: uit[i, j] = v; continue
                w = np.sort(q[:m]); d = w[m // 2] if m & 1 else (w[m // 2 - 1] + w[m // 2]) / 2; uit[i, j] = d if not abs(v - d) <= 60. else v
@nb.njit(cache=True, parallel=True)
def blok(rs, re, rc, ro, tw, NN, x0, x1, md, mg, AB, G, WL, CL, LK, RO, U):
    for k in nb.prange(len(rs)):
        a, b = rs[k], re[k]; m = b - a + 1; nF, nB = rc[k, 0], rc[k, 1]; N = nF + nB; V = np.empty((6, m)); w = np.zeros(m, np.int64); As = np.empty((4, m))
        for i in range(m):
            t = a + i; A0, A1 = float(AB[t, 0]), float(AB[t, 1]); wl = float(WL[t]); eil = G[t, 0] == G[t, 0] and nB > 0
            if eil:
                p, q = G[t, 0] - 15., G[t, 1] + 15.; As[0, i] = max(A0 + 15., p - nB * 350.); As[1, i] = p; As[2, i] = q; As[3, i] = min(A1 - 15., q + nF * 350.)
            else:
                Wt = A1 - A0; vrij = Wt - N * wl
                l = -(nB if nB else N / 2.) * wl; r = l + N * wl; d = 0.; k_ = 0.
                if Wt == Wt and Wt > N * 215.:                       # asfalt mag het blok hooguit 1,2 m van de (vloeiende) lijn duwen
                    if vrij <= 240.: d = (A0 + A1) / 2 - (l + r) / 2; k_ = max(0., N * wl - max(Wt - 30., .94 * Wt)) / 2
                    else: d = max(0., A0 + 20. - l) - max(0., r - A1 + 20.)
                    d = min(120., max(-120., d))
                l += d + k_; r += d - k_
                v = l + (r - l) * nB / N; As[0, i] = l; As[1, i] = v; As[2, i] = v; As[3, i] = r
            if NN[t] > 0 and NN[t] == N: V[0, i] = x0[t]; V[3, i] = x1[t]; V[1, i] = md[t] - mg[t] if nB else x0[t]; V[2, i] = md[t] + mg[t] if nB else x0[t]; w[i] = 1
        p = -1; nx = np.empty(m, np.int64); q = -1
        for i in range(m - 1, -1, -1):
            if w[i]: q = i
            nx[i] = q
        for i in range(m):
            if w[i]: p = i; continue
            q = nx[i]
            if p >= 0 and q >= 0 and q - p <= 40:
                f = (i - p) / (q - p)
                for j in range(4): V[j, i] = V[j, p] * (1 - f) + V[j, q] * f
                continue
            z = p if q < 0 or p >= 0 and i - p <= q - i else q
            if z < 0:
                for j in range(4): V[j, i] = As[j, i]
                continue
            f = min(1., max(0., (abs(i - z) - 10.) / 14.)); f = f * f * (3 - 2 * f)
            for j in range(4): V[j, i] = V[j, z] * (1 - f) + As[j, i] * f
        h = np.empty(m)
        for j in range(4): _glad(V[j].copy(), 2 if w.sum() > .8 * m else 4, h); V[j] = h
        for i in range(m):                                           # in het asfalt houden, en de rand van het asfalt bepalen
            t = a + i; A0, A1 = float(AB[t, 0]), float(AB[t, 1]); l, r = V[0, i], V[3, i]
            if nB == 0: V[1, i] = l; V[2, i] = l
            else: V[1, i] = min(max(V[1, i], l + nB * 200.), r - nF * 200.); V[2, i] = min(max(V[2, i], V[1, i]), r - nF * 200.)
            sr = (360. if LK[t] else 480.) if CL[t] == 0 else 400. if CL[t] == 1 else 290.; sl = sr if nB else 340. if CL[t] == 0 else 230.
            if RO[t]: sr = sl = 330.
            V[4, i] = min(l - 12., max(A0, l - sl)) if A0 == A0 else l - 45.; V[5, i] = max(r + 12., min(A1, r + sr)) if A0 == A0 else r + 45.
        for j in range(4, 6): _glad(V[j].copy(), 1, h); V[j] = h
        o = ro[k]
        for j in range(6): U[o:o + m, j] = V[j]

@nb.njit(cache=True)
def randen(rs, re, rc, ro, c0, rond, U, k=6):
    """de asfaltrand (en bij evenveel stroken ook de strepen) loopt over de grens tussen twee stukken door: over 30 m naar de buitenste van de twee toe"""
    def trek(a, m, b, q):
        for j in range(4, 6):
            x, y = U[a, j], U[b, j]; t = min(x, y) if j == 4 else max(x, y)
            for i in range(min(k, m)): f = 1. - i / float(min(k, m)); f = f * f * (3 - 2 * f); U[a - i, j] += (t - x) * f
            for i in range(min(k, q)): f = 1. - i / float(min(k, q)); f = f * f * (3 - 2 * f); U[b + i, j] += (t - y) * f
    c = 0; k0 = 0
    for i in range(len(rs)):
        while rs[i] >= c0[c + 1]: c += 1
        if i == 0 or rs[i - 1] < c0[c]: k0 = i
        if i + 1 < len(rs) and rs[i + 1] == re[i] and rs[i + 1] < c0[c + 1]: trek(ro[i + 1] - 1, ro[i + 1] - ro[i], ro[i + 1], ro[i + 2] - ro[i + 1])
        elif rond[c]:                                                # ring: laatste stuk sluit aan op het eerste
            a, b = ro[i + 1] - 1, ro[k0]
            if i > k0: trek(a, ro[i + 1] - ro[i], b, ro[k0 + 1] - ro[k0])
            for j in range(6 if rc[i, 0] == rc[k0, 0] and rc[i, 1] == rc[k0, 1] else 0):
                v = (U[a, j] + U[b, j]) / 2; m = ro[i + 1] - ro[i]; q = min(4, m // 3); d0, d1 = v - U[a, j], v - U[b, j]
                for h in range(q): f = 1. - h / float(q); U[a - h, j] += d0 * f; U[b + h, j] += d1 * f
@nb.njit(cache=True)
def _uitsmeren(v, a0, k):
    """grootste waarde binnen k punten, daarna glad; per keten"""
    u = v.copy()
    for c in range(len(a0) - 1):
        a, b = a0[c], a0[c + 1]
        if b - a < 2 or v[a:b].max() <= 0: continue
        w = np.empty(b - a)
        for i in range(a, b): w[i - a] = v[max(a, i - k):min(b, i + k + 1)].max()
        for i in range(a, b): u[i] = max(v[i], w[max(0, i - a - k):min(b - a, i - a + k + 1)].mean())
    return u
def tegenover(X, Y, TX, TY, LV, tw, NN, t, N, U, a0):
    """gescheiden rijbanen: stroken van de tegenrichting mogen niet over de middenberm heen; schuif dan beide blokken naar buiten"""
    from scipy.spatial import cKDTree
    X, Y = X * 100, Y * 100   # U en afstanden hier in cm
    een = np.nonzero(~tw[t])[0]; ti = t[een]; B = cKDTree(np.column_stack([X[ti], Y[ti]]) / 100); erg = 0
    d, q = B.query(np.column_stack([X[ti], Y[ti]]) / 100, k=24, distance_upper_bound=26., workers=-1); ok = np.isfinite(d); q = np.where(ok, q, 0); o = ti[q]
    dx, dy = X[o] - X[ti][:, None], Y[o] - Y[ti][:, None]; al = dx * TX[ti][:, None] + dy * TY[ti][:, None]; la = dx * TY[ti][:, None] - dy * TX[ti][:, None]; dr = TX[o] * TX[ti][:, None] + TY[o] * TY[ti][:, None]
    ok &= (dr < -.9) & (np.abs(al) < 330) & (la < -150) & (LV[o] == LV[ti][:, None]); la = np.where(ok, la, -1e9); j = la.argmax(1); r_ = np.arange(len(ti)); m = ok[r_, j]; D = -la[r_, j]; p = een[q[r_, j]]
    for ronde in range(3):
        ov = np.zeros(len(U)); own = een[m]; opp = p[m]; b = -D[m] - U[opp, 0]; m1 = NN[t[own]] == N[own]; m2 = NN[t[opp]] == N[opp]; ho = b + np.where(m1 & m2, 15, 60) - U[own, 0]; deel = np.where(m1 == m2, .5, np.where(m1, .1, .9)); ov[own] = np.clip(ho, 0, 900) * deel; km = (ho > 20).sum() * 5 / 1000; log('strook over de middenberm, km:', round(km, 2))
        if km < .05: break
        s = _uitsmeren(ov, a0, 7); U[:, :4] += s[:, None]; U[:, 5] = np.maximum(U[:, 5], U[:, 3] + 45); U[:, 4] = np.minimum(U[:, 4], U[:, 0] - 12)
if __name__ == '__main__':
    A = np.load(TMP + 'as.npz', allow_pickle=True); P = np.load(TMP + 'profiel.npz'); D = pickle.load(open(TMP + 'basis.pkl', 'rb')); ch = pickle.load(open(TMP + 'ketens.pkl', 'rb')); ed = D['ed']; c0 = A['c0']; rg = A['rg'].copy(); n = c0[-1]; g = lambda k: A[k]
    # --- eenrichtingsketens in de rijrichting zetten ---
    ix = np.arange(n); sg = np.ones(n); L = []                          # L: per keten de wegen (weg, omgekeerd) in volgorde
    for c, (q, rond) in enumerate(ch):
        a, b = c0[c], c0[c + 1]
        if ed[q[0][0], 4] and q[0][1]:
            ix[a:b] = ix[a:b][::-1]; sg[a:b] = -1; q = [(e, 0) for e, _ in q[::-1]]
            for e, _ in q: rg[e] = (a + b - 1 - rg[e, 1], a + b - 1 - rg[e, 0], 0)
        L.append((q, rond))
    neg = sg < 0; T = lambda k: g(k)[ix]; paar = lambda v: np.where(neg[:, None], -v[ix][:, ::-1], v[ix])
    X, Y = T('X'), T('Y'); AB = paar(g('AB')); G = paar(g('G')); xx = paar(np.column_stack([g('x0'), g('x1')])); md = T('md') * sg; mg = T('mg'); NN = T('NN'); tw = T('k_tw') == 1; nf = T('k_nf'); nb_ = T('k_nb'); WL = T('WL'); CL = T('k_cls'); LK = T('k_link'); RO = T('k_ro'); E = T('k_e'); z = P['z'][ix]; bank = P['bank'][ix] * sg; q = np.zeros_like(AB); schoon(c0, AB, q); AB = q; W = AB[:, 1] - AB[:, 0]; log('gedraaid', neg.mean().round(3))
    F = np.zeros(n, 'i1'); B = np.zeros(n, 'i1'); tellen(c0, tw, NN, nf, nb_, W, F, B); m = len(c0) * 2 + 200000; rs = np.zeros(m, 'i8'); re = np.zeros(m, 'i8'); rc = np.zeros((m, 2), 'i8')
    KR, _ = kruispunten(ed, rg, X, Y); KR = np.where(rg[:, 2:] == 1, KR[:, ::-1], KR); k = reeksen(c0, F, B, NN, W, WL, CL, E, rg[:, 0], rg[:, 1], KR, rs, re, rc); rs, re, rc = rs[:k], re[:k], rc[:k]; ro = np.r_[0, np.cumsum(re - rs + 1)]; log('stukken met vast aantal stroken', k, 'ketens', len(ch), 'km per aantal', {int(v): round(float(((re - rs)[rc.sum(1) == v]).sum() * 5 / 1000)) for v in np.unique(rc.sum(1))})
    U = np.zeros((ro[-1], 6), 'f4'); blok(rs, re, rc, ro[:-1], tw, NN, xx[:, 0], xx[:, 1], md, mg, AB, G, WL, CL, LK, RO, U); randen(rs, re, rc, ro, c0, np.array([q for _, q in ch]), U); log('blokken klaar')
    t = np.concatenate([np.arange(a, b + 1) for a, b in zip(rs, re)]); N = np.repeat(rc.sum(1), re - rs + 1); kc = np.searchsorted(c0, rs, 'right') - 1; a0 = np.r_[ro[:-1][np.r_[True, np.diff(kc) != 0]], ro[-1]]
    tegenover(X, Y, T('TX') * sg, T('TY') * sg, np.where(P['LV'][ix] == 9, T('k_vl'), P['LV'][ix]), tw, NN, t, N, U, a0)
    # --- controle ---
    b = (U[:, 3] - U[:, 0] - (U[:, 2] - U[:, 1])) / N
    for c in range(4): q = CL[t] == c; print('  klasse', c, 'strookbreedte cm p1/10/50/90/99', np.percentile(b[q], [1, 10, 50, 90, 99]).round(), 'rand links/rechts p50', np.median(U[q, 0] - U[q, 4]).round(), np.median(U[q, 5] - U[q, 3]).round())
    s = np.repeat(np.arange(k), re - rs + 1); q = s[1:] == s[:-1]; d = np.abs(np.diff(U, axis=0))[q]; print('  sprong per 5 m, cm p99/p99.9/max', np.percentile(d, [99, 99.9, 100], axis=0).round(0).tolist())
    np.savez(TMP + 'stroken.npz', X=X, Y=Y, z=z, bank=bank, TX=T('TX') * sg, TY=T('TY') * sg, LV=np.where(P['LV'][ix] == 9, T('k_vl'), P['LV'][ix]), nep=P['nep'][ix], sec=T('k_sec'), c0=c0, rg=rg, LE=A['LE'], rs=rs, re=re, rc=rc, ro=ro, U=U, AB=AB.astype('f4'), WT=T('WT'), NN=NN); pickle.dump(L, open(TMP + 'ketens2.pkl', 'wb'), 4); log('klaar')

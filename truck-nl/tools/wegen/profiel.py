import warnings; warnings.filterwarnings('ignore')
"""Stap 3: echte hoogtes. Per punt op de weg de hoogte (m NAP) en de dwarshelling, uit de strepen van Rijkswaterstaat (z bekend) en de hoogtekaart AHN."""
import numpy as np, numba as nb, time, pickle
from bron import TMP
import hoogte as HK, uitlijn as U
T0 = time.time(); log = lambda *a: print('%.0fs' % (time.time() - T0), *a, flush=True); NAN = np.nan
@nb.njit(cache=True, parallel=True)
def proef(G, X, Y, x0, y1, C, uit):
    """bilineair, alleen bekende cellen; NAN als er te weinig zijn"""
    h, w = G.shape
    for i in nb.prange(X.size):
        fx = (X[i] - x0) / C - .5; fy = (y1 - Y[i]) / C - .5; c = int(np.floor(fx)); r = int(np.floor(fy)); s = 0.; g = 0.
        if c < 0 or r < 0 or c >= w - 1 or r >= h - 1: uit[i] = NAN; continue
        for a in (0, 1):
            for b in (0, 1):
                v = G[r + a, c + b]
                if v != 0: q = (fy - r if a else 1 - fy + r) * (fx - c if b else 1 - fx + c); s += q * v; g += q
        uit[i] = s / g / 100 if g > .45 else NAN
def dwars(G, X, Y, TX, TY, lat):
    u = np.empty(len(X)); proef(G, X + TY * lat, Y - TX * lat, float(HK.X0), float(HK.Y1), float(HK.C), u); return u
@nb.njit(cache=True, parallel=True)
def _glad1(c0, w, lam, y, o, RD):
    for c in nb.prange(len(c0) - 1):
        a, b = c0[c], c0[c + 1]
        if RD[c] and b - a > 4:                                      # ring: drie rondes uitrollen, dan sluit de hoogte ook
            m_ = b - a - 1; n = 3 * m_ + 1; W = np.empty(n); g = np.empty(n); la = np.empty(n); m = (y[a:b] * w[a:b]).sum() / max(w[a:b].sum(), 1e-9)
            for i in range(n): k = a + i % m_; W[i] = w[k]; g[i] = y[k] - m; la[i] = lam[k]
            u = np.zeros(n); v = np.zeros(n); U._pent(W, la, g, g, u, v); p = np.zeros(n); q = np.zeros(n); U._pent(W, la, g - u, g - v, p, q)
            for i in range(m_): o[a + i] = u[m_ + i] + p[m_ + i] + m
            o[b - 1] = o[a]; continue
        if b - a < 3: o[a:b] = y[a:b]; continue
        W = w[a:b].copy(); m = (y[a:b] * W).sum() / max(W.sum(), 1e-9); g = y[a:b] - m; u = np.zeros(b - a); v = np.zeros(b - a); U._pent(W, lam[a:b], g, g, u, v); p = np.zeros(b - a); q = np.zeros(b - a); U._pent(W, lam[a:b], g - u, g - v, p, q); o[a:b] = u + p + m
def glad1(c0, w, lam, y, o): _glad1(c0, w, lam, y, o, RD_)
RD_ = np.array([q[1] for q in pickle.load(open(TMP + 'ketens.pkl', 'rb'))])
@nb.njit(cache=True, parallel=True)
def loopmediaan(c0, y, h, o):
    for c in nb.prange(len(c0) - 1):
        a, b = c0[c], c0[c + 1]; q = np.empty(2 * h + 1)
        for i in range(a, b):
            m = 0
            for j in range(max(a, i - h), min(b, i + h + 1)):
                if y[j] == y[j]: q[m] = y[j]; m += 1
            o[i] = np.median(q[:m]) if m else NAN
def grofkaart(D, stap=20):
    """gemiddelde grondhoogte per 100 m, gaten vloeiend dichtgemaakt (m)"""
    import os
    f = TMP + 'grof.npy'
    if os.path.exists(f): return np.load(f)
    h, w = D.shape[0] // stap, D.shape[1] // stap; s = np.zeros((h, w)); k = np.zeros((h, w))
    for i in range(0, h, 50): q = np.asarray(D[i * stap:min(i + 50, h) * stap, :w * stap]).astype('f4'); m = q != 0; n = q.shape[0] // stap; s[i:i + n] = q.reshape(n, stap, w, stap).sum((1, 3)); k[i:i + n] = m.reshape(n, stap, w, stap).sum((1, 3))
    v = np.where(k > 20, s / np.maximum(k, 1) / 100, NAN); lagen = [v]
    while min(lagen[-1].shape) > 4: a = lagen[-1]; a = np.pad(a, ((0, a.shape[0] % 2), (0, a.shape[1] % 2)), constant_values=NAN); lagen.append(np.nanmean(a.reshape(a.shape[0] // 2, 2, a.shape[1] // 2, 2), (1, 3)))
    a = np.nan_to_num(lagen[-1], nan=0.)
    for b in lagen[-2::-1]: u = np.kron(a, np.ones((2, 2)))[:b.shape[0], :b.shape[1]]; a = np.where(np.isfinite(b), b, u)
    np.save(f, a.astype('f4')); return a.astype('f4')
def robuust(c0, y, w, lam, basis, schaal, rondes=7, wb=2e-6):
    """y met gaten -> vloeiend; basis = zwak uitgangspunt waar niets gemeten is"""
    ok = np.isfinite(y) & (w > 0); w = np.where(ok, w, 0.); yy = np.where(ok, y, 0.); o = np.zeros(len(y)); md = np.zeros(len(y)); loopmediaan(c0, y, 8, md); r = np.where(ok, np.abs(md - yy) / 4, 0.)
    for i in range(rondes):
        q = w / (1 + (r / schaal) ** 2); W = q + wb; glad1(c0, W, lam, (yy * q + basis * wb) / W, o); r = np.where(ok, o - yy, 0.)
    return o, r, q
if __name__ == '__main__':
    z = np.load(TMP + 'as.npz'); X, Y, TX, TY, c0, LV, NN, x0, x1, z0, z1, AB = (z[k] for k in ('X', 'Y', 'TX', 'TY', 'c0', 'LV', 'NN', 'x0', 'x1', 'z0', 'z1', 'AB')); cl, li, kom, vl, ro = (z['k_' + k] for k in ('cls', 'link', 'kom', 'vl', 'ro')); n = len(X); log('punten', n); LV = np.where(LV == 9, vl, LV)
    D = HK.open_('dtm'); S = HK.open_('dsm'); br = np.nan_to_num(np.clip((AB[:, 1] - AB[:, 0]) / 200 - 1., 1.2, 5.), nan=2.); mi = np.nan_to_num((AB[:, 0] + AB[:, 1]) / 200)
    L = [dwars(D, X, Y, TX, TY, mi + f * br) for f in (-1, -.5, 0, .5, 1)]; d = np.nanmedian(np.array([L[1], L[2], L[3]]), 0); log('grondhoogte bekend', np.isfinite(d).mean().round(3), 'op hoogte 0:', np.isfinite(d[LV == 0]).mean().round(4))
    b = (LV > 0) | ~np.isfinite(d); q = np.array([dwars(S, X[b], Y[b], TX[b], TY[b], (mi + f * br)[b]) for f in (-1, -.5, 0, .5, 1)]); dek = np.full(n, NAN); dek[b] = np.nanpercentile(q, 25, axis=0); log('dekhoogte bekend', np.isfinite(dek[b]).mean().round(3))
    dtb = np.where(NN > 0, (z0 + (z1 - z0) * (0 - x0) / np.maximum(x1 - x0, 1)) / 100, NAN); dtb[np.abs(dtb) > 320] = NAN
    m = np.isfinite(dtb) & (LV == 0) & np.isfinite(d); v = (dtb - d)[m]; log('strepen min grondkaart (m):', np.percentile(v, [1, 5, 25, 50, 75, 95, 99]).round(2)); m = np.isfinite(dtb) & (LV > 0) & np.isfinite(dek); v = (dtb - dek)[m]; log('strepen min dekhoogte op bruggen:', np.percentile(v, [1, 5, 25, 50, 75, 95, 99]).round(2))
    m = np.isfinite(dtb) & (LV < 0); log('strepen in tunnels', m.sum() * 5, 'm van', (LV < 0).sum() * 5)
    # --- vloeiend lengteprofiel ---
    y = np.where(LV > 0, dek, np.where(LV < 0, NAN, np.where(np.isfinite(d), d, dek))); w = np.where(LV > 0, .5, np.where(np.isfinite(d), .6, .15)); g = np.isfinite(dtb); raar = g & np.isfinite(y) & (np.abs(dtb - y) > 1.2) & (LV == 0); log('strepen meer dan 1,2 m van de grondkaart:', raar.sum() * 5, 'm'); y = np.where(g, dtb, y); w = np.where(g, 1., w)
    # --- tunnels zonder metingen: diep genoeg onder de grond of het water, lange tunnels tot 55 m diep ---
    @nb.njit(cache=False)
    def tunnels(c0, LV, g, ds, diep):
        for c in range(len(c0) - 1):
            i = c0[c]
            while i < c0[c + 1]:
                if LV[i] >= 0: i += 1; continue
                j = i; L = 0.
                while j + 1 < c0[c + 1] and LV[j + 1] < 0: L += ds[j]; j += 1
                if L > 150. and not g[max(c0[c], i - 20):j + 20].any():
                    a = 0.
                    for t in range(i, j + 1): u = min(a, L - a); diep[t] = min(55., 6. + .042 * u) if L > 3500. else min(9.5, 6. + .05 * u); a += ds[t]
                i = j + 1
    diep = np.full(n, NAN); tunnels(c0, LV, g, np.hypot(np.diff(X, append=X[-1]), np.diff(Y, append=Y[-1])), diep); diep = np.where(vl < -1, diep + 6.2, diep);   # twee buizen boven elkaar G = grofkaart(D); q = np.isfinite(diep); y = np.where(q, np.clip(G[np.clip(((HK.Y1 - Y) / 100).astype(int), 0, G.shape[0] - 1), np.clip((X / 100).astype(int), 0, G.shape[1] - 1)], 0, 400) - diep, y); w = np.where(q, .05, w); log('tunnels zonder metingen', q.sum() * 5, 'm')
    lz = np.where(cl == 0, 45., np.where(cl == 1, 20., np.where(cl == 2, 7., 5.))); lz = np.where(li == 1, 12., lz); lz = np.where(kom == 1, 2.2, lz); lz = np.where(ro == 1, 1.2, lz)
    i = np.nonzero(np.isfinite(y))[0]; G = grofkaart(D); basis = G[np.clip(((HK.Y1 - Y) / 100).astype(int), 0, G.shape[0] - 1), np.clip((X / 100).astype(int), 0, G.shape[1] - 1)]; log('grove kaart', G.min(), G.max())
    leeg = np.where(np.isfinite(y), 0, 1); k = np.cumsum(1 - leeg); lo = np.maximum.accumulate(np.where(leeg == 0, np.arange(n), -10 ** 9)); hi = np.minimum.accumulate(np.where(leeg == 0, np.arange(n), 10 ** 9)[::-1])[::-1]; zelf = np.repeat(np.arange(len(c0) - 1), np.diff(c0)); ver = np.minimum(np.where((lo >= c0[zelf]), np.arange(n) - lo, 10 ** 6), np.where(hi < c0[zelf + 1], hi - np.arange(n), 10 ** 6))
    wb0 = np.where((ver > 60) & (LV == 0), 1e-3, 2e-6); zz, r, q = robuust(c0, y, w, lz, basis, .12, 9, wb0)
    # te steil: daar klopt een meting niet (nieuwe weg op oude hoogtekaart, brugpijler, kabel). Alleen strepen blijven staan, daarna zo nodig niets.
    ds_ = np.hypot(np.diff(X, append=X[-1]), np.diff(Y, append=Y[-1])); sm = np.r_[zelf[1:] == zelf[:-1], False]; mx = np.where(cl == 0, .062, .085)
    for ronde in range(4):
        sl = np.where(sm & (ds_ > .5), np.abs(np.diff(zz, append=zz[-1])) / np.maximum(ds_, .5), 0.); fout = (sl > mx) & ~(np.isfinite(d) & (np.abs(d - zz) < .4) & (LV == 0) & (cl > 0)); log('te steil, ronde', ronde, fout.sum() * 5, 'm')
        if not fout.any(): break
        f = np.convolve(fout, np.ones(2 * (10 + 6 * ronde) + 1), 'same') > .5; w = np.where(f & (~g if ronde < 2 else True), w * .02, w); zz, r, q = robuust(c0, y, w, np.where(f, np.maximum(lz, 25.), lz), basis, .12, 9, wb0); log('profiel klaar; afwijking (cm) p50/90/99', np.percentile(np.abs(r[i]) * 100, [50, 90, 99]).round(1))
    # --- dwarshelling (omhoog naar rechts = plus) ---
    bk = np.where(g & (x1 - x0 > 500), (z1 - z0) / np.maximum(x1 - x0, 1), NAN); bm = (L[4] - L[0]) / (2 * br); bk = np.where(np.isfinite(bk), bk, np.where((LV == 0) & (np.abs(bm) < .12), bm, NAN)); wb = np.where(g, 1., .35); bank, rb, _ = robuust(c0, bk, wb, np.where(kom == 1, 12., 45.), np.zeros(n), .012); bank = np.clip(bank, -.075, .075); log('dwarshelling p1/10/50/90/99 %', (np.percentile(bank, [1, 10, 50, 90, 99]) * 100).round(1))
    zelf = np.repeat(np.arange(len(c0) - 1), np.diff(c0)); same = np.r_[zelf[1:] == zelf[:-1], False]; ds = np.hypot(np.diff(X, append=X[-1]), np.diff(Y, append=Y[-1])); sl = np.where(same & (ds > .5), np.diff(zz, append=zz[-1]) / np.maximum(ds, .5), 0.)
    for c in range(4):
        for k in (0, 1): m = (cl == c) & (li == k); print(['A', 'autoweg', 'N1', 'N2'][c], 'verb' if k else 'weg', 'helling % p50/99/99.9/max', (np.percentile(np.abs(sl[m]), [50, 99, 99.9, 100]) * 100).round(1))
    st = np.nonzero(np.abs(sl) > .12)[0]; gr = np.split(st, np.nonzero(np.diff(st) > 4)[0] + 1); log('te steil (>12%):', len(gr), 'plekken'); 
    for q in sorted(gr, key=lambda q: -len(q))[:14]: k = q[len(q) // 2]; print(len(q) * 5, 'm', int(X[k]), int(Y[k]), 'soort', cl[k], li[k], 'laag', LV[q[0]], LV[q[-1]], 'helling', round(sl[k] * 100, 1), 'z', zz[q[0]].round(1), zz[q[-1]].round(1), 'grond', d[q[0]].round(1), d[q[-1]].round(1), 'dek', dek[q[0]].round(1), dek[q[-1]].round(1))
    np.savez(TMP + 'hoogte_ruw.npz', d=d, dek=dek, dtb=dtb)
    # --- genoeg ruimte onder viaducten? Nieuwe wegen staan nog niet op de hoogtekaart: dan de hoogste weg 5,9 m boven de onderste leggen ---
    import shapely
    idx = np.nonzero(sm)[0]; sg = shapely.linestrings(np.stack([np.column_stack([X[idx], Y[idx]]), np.column_stack([X[idx + 1], Y[idx + 1]])], 1)); par = []
    for l in (-1, 0, 1):
        h_ = np.nonzero(LV[idx] > l)[0]; o_ = np.nonzero(LV[idx] == l)[0]; T_ = shapely.STRtree(sg[o_]); a, b_ = T_.query(sg[h_], predicate='crosses'); par.append((idx[h_[a]], idx[o_[b_]]))
    ka, kb = (np.concatenate(q) for q in zip(*par)); gelijk = (np.abs(np.where(np.isfinite(dek[ka]), dek[ka], d[ka]) - d[kb]) < .6) & (cl[ka] > 0) & (cl[kb] > 0) & (LV[kb] >= 0); w_ = w.copy(); y_ = y.copy(); lq = lz.copy()
    ka0, kb0 = ka, kb
    @nb.njit(cache=False)
    def langs(ka, kb, c0, zelf, X, Y, B, g, A2, B2, W2):
        """wegen die elkaar onder een kleine hoek kruisen: over de hele lengte waar ze boven elkaar liggen moet er ruimte zijn"""
        k = 0
        for q in range(len(ka)):
            a0, a1, b0, b1 = c0[zelf[ka[q]]], c0[zelf[ka[q]] + 1], c0[zelf[kb[q]]], c0[zelf[kb[q]] + 1]
            for z in (-1, 1):
                b = kb[q]
                for u in range(1, 60):
                    a = ka[q] + z * u
                    if a < a0 or a >= a1: break
                    best = 1e18; j = b
                    for v in range(max(b0, b - 4), min(b1, b + 5)):
                        d = (X[v] - X[a]) ** 2 + (Y[v] - Y[a]) ** 2
                        if d < best: best = d; j = v
                    b = j
                    if best ** .5 > B[a] + B[b]: break
                    if g[a] and g[b]: continue
                    if k < len(A2): A2[k] = a; B2[k] = b; W2[k] = q; k += 1
        return k
    A2, B2, W2 = (np.zeros(400000, 'i8') for _ in range(3)); k_ = langs(ka, kb, c0, zelf, X, Y, (z['k_nf'] + z['k_nb']) * 1.75 + .3, g, A2, B2, W2); log('schuine kruisingen: extra punten', k_); ka = np.r_[ka, A2[:k_]]; kb = np.r_[kb, B2[:k_]]; gelijk = np.r_[gelijk, gelijk[W2[:k_]]]
    @nb.njit(cache=False)
    def bult(P, H, c0, zelf, uit):
        """gladde heuvel of kuil van hoogte H rond punt P, lang genoeg voor 4,5% helling; overlappende heuvels: de hoogste telt"""
        for k in range(len(P)):
            L = max(26., abs(H[k]) * 1.571 / .045 / 5); c = zelf[P[k]]
            for u in range(max(c0[c], P[k] - int(L)), min(c0[c + 1], P[k] + int(L) + 1)):
                v = H[k] * np.cos(min(1., max(0., abs(u - P[k]) - 2.) / L) * 1.5708) ** 2
                if abs(v) > abs(uit[u]): uit[u] = v
    for ronde in range(5):
        dz = zz[ka] - zz[kb]; s_ = np.nonzero((dz < 4.7) & ~gelijk)[0]; log('viaducten', len(ka), 'gelijkvloers volgens de meting', gelijk.sum(), 'te laag', len(s_), 'p1/5/50', np.percentile(dz[~gelijk], [1, 5, 50]).round(2))
        if not len(s_) or ronde == 4: break
        op = ~g[ka[s_]] | g[kb[s_]]; P_ = np.where(op, ka[s_], kb[s_]); H_ = np.where(op, 5.6 - dz[s_], dz[s_] - 5.6); lift = np.zeros(n); bult(P_, H_, c0, zelf, lift); zz = zz + lift
    for k in s_[:20]: print('  nog te laag:', int(X[ka[k]]), int(Y[ka[k]]), 'boven', cl[ka[k]], zz[ka[k]].round(1), 'onder', cl[kb[k]], zz[kb[k]].round(1), 'laag', LV[ka[k]], LV[kb[k]])
    # --- uiteinden precies op de weg waar ze in uitkomen ---
    D_ = pickle.load(open(TMP + 'basis.pkl', 'rb')); ch = pickle.load(open(TMP + 'ketens.pkl', 'rb')); ed = D_['ed']; rg = z['rg']; aan = {}
    for e in range(len(ed)):
        for k in (0, 1): aan.setdefault(ed[e, k], []).append(e)
    ein = np.zeros((len(ch), 2), 'i8'); nk = np.zeros((len(ch), 2), 'i8'); rond = np.array([q for _, q in ch])
    for c, (L_, _) in enumerate(ch): (e, om), (f, on) = L_[0], L_[-1]; ein[c] = c0[c], c0[c + 1] - 1; nk[c] = ed[e, 1 if om else 0], ed[f, 0 if on else 1]
    isein = np.full(n, -1); isein[ein[~rond, 0]] = 1; isein[ein[~rond, 1]] = 1; bj = np.full((len(ch), 2), -1); bl = np.zeros((len(ch), 2))
    for c in np.nonzero(~rond)[0]:
        for w0 in (0, 1):
            p = ein[c, w0]; best = 400.
            for e in aan[nk[c, w0]]:
                i0, i1, om = rg[e]
                if zelf[i0] == c or zelf[i1] == c: continue
                dd = (X[i0:i1 + 1] - X[p]) ** 2 + (Y[i0:i1 + 1] - Y[p]) ** 2; j = np.argmin(dd)
                if dd[j] < best and LV[i0 + j] == LV[p]: best = dd[j]; j += i0; bj[c, w0] = j; bl[c, w0] = np.clip((X[p] - X[j]) * TY[j] - (Y[p] - Y[j]) * TX[j], -9, 9)
    vast = np.convolve(g, np.ones(9), 'same') > 3; len_ = c0[1:] - c0[:-1] - 1
    for ronde in range(4):
        dz = np.where(bj >= 0, zz[bj] + bank[bj] * bl - zz[ein], NAN); q = np.abs(dz[np.isfinite(dz)]) * 100; log('uiteinden, ronde', ronde, 'hoogteverschil cm p50/90/99/max', np.percentile(q, [50, 90, 99, 100]).round(1), '>0,5 m:', (q > 50).sum())
        if ronde == 3: break
        deel = np.where(isein[bj] > 0, np.where(vast[ein] == vast[bj], .5, np.where(vast[ein], 0., 1.)), 1.); D2 = np.nan_to_num(dz) * deel
        for c in np.nonzero(np.abs(D2).max(1) > .004)[0]:
            m = len_[c]; x = np.arange(m + 1.); tot = np.zeros(m + 1); gew = np.zeros(m + 1)
            for w0 in (0, 1):
                if bj[c, w0] < 0: continue
                h_ = D2[c, w0]; L_ = min(max(12 if cl[ein[c, w0]] else 24, abs(h_) * 1.5 / .06 / 5), m) or 1; f = np.clip((x if w0 == 0 else m - x) / L_, 0, 1); f = 1 - f * f * (3 - 2 * f); tot += h_ * f; gew += f
            if bj[c].min() < 0 and np.abs(D2[c]).max() * 1.5 / .06 / 5 > m: tot[:] = D2[c][np.argmax(np.abs(D2[c]))]          # kort los stuk: schuift in zijn geheel mee
            zz[c0[c]:c0[c + 1]] += tot / np.maximum(gew, 1.)
    dz = zz[ka] - zz[kb]; print('viaducten te laag na aansluiten:', ((dz < 4.4) & ~gelijk).sum())
    np.savez(TMP + 'profiel.npz', z=zz, bank=bank, LV=LV, kruis=np.column_stack([ka, kb])); sl = np.where(sm & (ds_ > .5), np.abs(np.diff(zz, append=zz[-1])) / np.maximum(ds_, .5), 0.); log('klaar; helling na afloop p99.9/max', (np.percentile(sl, [99.9, 100]) * 100).round(1), 'steiler dan 12%:', (sl > .12).sum() * 5, 'm')

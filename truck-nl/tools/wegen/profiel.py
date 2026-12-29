import warnings; warnings.filterwarnings('ignore')
"""Stap 3: echte hoogtes. Per punt op de weg de hoogte (m NAP) en de dwarshelling, uit de strepen van Rijkswaterstaat (z bekend) en de hoogtekaart AHN."""
import numpy as np, numba as nb, time, pickle
from scipy.ndimage import minimum_filter1d
from bron import TMP
import hoogte as HK, uitlijn as U
# Kunstwerken die jonger zijn dan de hoogtekaart, bekeken op de luchtfoto: (soort, x, y, straal, hoogte van het wegdek in m NAP).
# 'ring' legt een hele rotonde op die hoogte, 'bult' tilt de doorgaande weg daar op.
NIEUW = [('ring', 170046, 486626, 22, 3.7), ('ring', 169974, 486591, 22, 3.7),      # N302 / N306 bij Harderwijk: rotondes aan weerskanten van de brug
         ('bult', 169935, 486572, 9, 3.4), ('bult', 170088, 486650, 9, 3.4),
         ('bult', 80570, 447887, 6, 4.2)]                                              # N211 Wippolderlaan: nieuwe lus over de N211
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
def tunnelkeur(c0, LV, vl, d, dak, g, dtb, ds, G, omg):
    """Welke 'tunnels' zijn echt? Bij een echte tunnel springt de grondkaart bij de mond omhoog: van de tunnelbak naar de straat erbovenop. Daar mag de grondkaart niet als weghoogte gelden.
    Zonder sprong en onder de open lucht ligt de weg gewoon op de grond (nieuwe tunnel op een oude hoogtekaart, of een fout in de kaart).
    geeft: echt, nep (per punt) en de weghoogte in lange tunnels waar niets gemeten is"""
    n = len(LV); echt = np.zeros(n, bool); nep = np.zeros(n, bool); diep = np.full(n, NAN); T = (LV < 0) | ((vl < 0) & (LV == 0)); tel = [0, 0, 0]; km = [0., 0., 0.]
    for c in range(len(c0) - 1):
        a, b = c0[c], c0[c + 1]; k = np.nonzero(T[a:b])[0]
        if not len(k): continue
        for q in np.split(k, np.nonzero(np.diff(k) > 4)[0] + 1):
            i, j = a + q[0], a + q[-1]; L = ds[i:j].sum(); h = np.where(g, dtb, d)
            def mond(p, st):
                u = np.arange(p - st, p - st * 7, -st); u = u[(u >= a) & (u < b)]; v = np.arange(p + st * (j - i > 2), p + st * 10, st); v = v[(v >= i) & (v <= j)]; bu, bi = h[u], d[v]; bu, bi = bu[np.isfinite(bu)][:3], bi[np.isfinite(bi)]
                return (np.median(bu) if len(bu) else None), (np.median(bi) if len(bi) else None)
            (o1, i1), (o2, i2) = mond(i, 1), mond(j, -1); s1 = i1 - o1 if None not in (o1, i1) else None; s2 = i2 - o2 if None not in (o2, i2) else None; r = np.arange(i, j + 1); m = g[r] & np.isfinite(d[r])
            ok = m.any() and np.median((d[r] - dtb[r])[m]) > 2.2 or (s1 is not None and s1 > 2.2) or (s2 is not None and s2 > 2.2) or (s1 is None and s2 is None and (LV[r] < 0).mean() > .5 and not (j - i < 5 and np.isfinite(d[r]).any())); vrij = np.isfinite(d[r]) & (dak[r] - d[r] < 2.5); lager = np.nanmedian(omg[r] - h[r]) > 3. if np.isfinite(omg[r] - h[r]).any() else False      # ligt de weg zelf verdiept?
            if not ok:
                soort = 1 if vrij.mean() > .6 and not lager and not (m.any() and np.median((d[r] - dtb[r])[m]) > 1.2) else 2; tel[soort] += 1; km[soort] += L / 1000
                if soort == 1: nep[r] = True
                continue
            echt[r] = True; tel[0] += 1; km[0] += L / 1000
            if L < 150: continue
            s = np.r_[0., np.cumsum(ds[i:j])]; hel = .05; an = [(-5., o1)] if o1 is not None else []; an += [(s[u], dtb[i + u]) for u in np.nonzero(g[r])[0]]; an += [(s[-1] + 5., o2)] if o2 is not None else []; top = d[r].copy(); f = np.isfinite(top)
            if f.any():                                          # gaten: tussen de buren door, alleen ver van een meting (breed water) dieper
                u = np.arange(len(r)); w_ = np.abs(u[:, None] - np.nonzero(f)[0][None]).min(1) if f.sum() * len(r) < 4e7 else np.zeros(len(r)); top = np.where(f, top, np.where(w_ < 14, np.interp(u, u[f], top[f]), np.minimum(np.interp(u, u[f], top[f]), G[r]) - 3.5))
            else: top = G[r] - 3.5
            doel = minimum_filter1d(top, 17) - 6.4
            if L > 3500: doel = np.minimum(doel, G[r] - np.minimum(55., 6. + .042 * np.minimum(s, s[-1] - s)))
            E = doel.copy()
            for u in range(1, len(E)): E[u] = min(E[u], E[u - 1] + hel * (s[u] - s[u - 1]))
            for u in range(len(E) - 2, -1, -1): E[u] = min(E[u], E[u + 1] + hel * (s[u + 1] - s[u]))
            if an:
                sa, za = np.array(an).T; D = np.abs(s[:, None] - sa[None]); z = np.maximum((za[None] - hel * D).max(1), np.minimum(E, (za[None] + hel * D).min(1))); ver = D.min(1) > 30.
            else: z = E; ver = np.ones(len(E), bool)
            diep[r] = np.where(ver & ~g[r], z, NAN)
    log('tunnels: echt', tel[0], 'km', round(km[0], 1), '| gewoon op de grond', tel[1], 'km', round(km[1], 1), '| overdekt', tel[2], 'km', round(km[2], 1)); return echt, nep, diep
def niveaus(x, y):
    """hoeveel wegniveaus heeft de officiële kaart (BGT) op deze punten?"""
    import shapely; from bron import Laag; qx = np.round(x * 100).astype('i8'); qy = np.round(y * 100).astype('i8'); M = np.zeros(len(qx), 'i4')
    for l in ('wegdeel', 'ondersteunendwegdeel'):
        Q = Laag(l); B = np.asarray(Q.B); T = shapely.STRtree(shapely.box(B[:, 0], B[:, 1], B[:, 2], B[:, 3])); i, j = T.query(shapely.points(qx, qy), predicate='intersects'); R0, RL, RK, P, G = np.asarray(Q.R0), np.asarray(Q.RL), np.asarray(Q.RK), Q.P, {}
        for p, o in zip(i, j):
            if o not in G: k = [k for k in range(R0[o], R0[o + 1]) if RK[k] in (1, 2) and RL[k + 1] - RL[k] > 3]; G[o] = shapely.Polygon(np.asarray(P[RL[k[0]]:RL[k[0] + 1]]), [np.asarray(P[RL[q]:RL[q + 1]]) for q in k[1:]]) if k else None
            if G[o] is not None and shapely.contains_xy(G[o], qx[p], qy[p]): M[p] |= 1 << int(np.clip(Q.h[o] + 3, 0, 9))
    return np.array([bin(v).count('1') for v in M]), M >= 16                       # aantal, en of er iets boven niveau 0 ligt
def buurbuis(X, Y, TX, TY, c0, T, echt, nep, diep, g, dtb, h, ds):
    """Twee buizen die minstens 100 m naast elkaar liggen, liggen even diep. Is er maar een gemeten (strepen), dan geldt die hoogte ook voor de andere; is er geen gemeten, dan de diepste van de twee.
    Bij de mond blijft de weg buiten de tunnel de baas: daarvandaan hooguit 5% helling. geeft: aantal aangepaste punten"""
    from scipy.spatial import cKDTree
    I = np.nonzero(T & ~nep)[0]; ch = np.searchsorted(c0, I, 'right') - 1; q = cKDTree(np.column_stack([X[I], Y[I]])).query_pairs(32, output_type='ndarray'); q = np.r_[q, q[:, ::-1]]; i, j = q.T
    ok = (ch[i] != ch[j]) & (np.abs(TX[I[i]] * TX[I[j]] + TY[I[i]] * TY[I[j]]) > .985); i, j = i[ok], j[ok]; dx = X[I[j]] - X[I[i]]; dy = Y[I[j]] - Y[I[i]]; ok = np.abs(dx * TX[I[i]] + dy * TY[I[i]]) < 2.6; i, j = i[ok], j[ok]; af = np.hypot(X[I[j]] - X[I[i]], Y[I[j]] - Y[I[i]])
    k = ch[i].astype('i8') * len(c0) + ch[j]; u, inv, nr = np.unique(k, return_inverse=True, return_counts=True); ok = nr[inv] >= 20; i, j, af = i[ok], j[ok], af[ok]; a, b = I[i], I[j]
    n = len(X); oud = diep.copy(); best = np.full(n, 99.); mz = np.full(n, NAN); m = g[b]
    for q in np.argsort(-af[m], kind='stable'): mz[a[m][q]] = dtb[b[m][q]]                     # de dichtstbijzijnde gemeten buis wint
    los = np.full(n, NAN); m = ~g[b] & np.isfinite(oud[b])
    for x, y in zip(a[m], b[m]): los[x] = min(oud[y], los[x]) if los[x] == los[x] else oud[y]
    doel = np.where(np.isfinite(mz), mz, np.where(np.isfinite(los), np.fmin(los, oud), NAN)); tel = 0
    for c in np.unique(np.searchsorted(c0, np.nonzero(np.isfinite(doel) & ~g)[0], 'right') - 1):
        s0, s1 = c0[c], c0[c + 1]; k = np.nonzero(T[s0:s1])[0]
        for q in np.split(k, np.nonzero(np.diff(k) > 4)[0] + 1):
            r = np.arange(s0 + q[0], s0 + q[-1] + 1); v = doel[r]; f = np.isfinite(v) & ~g[r]
            if f.sum() < 20 or g[r].mean() > .5: continue
            s = np.r_[0., np.cumsum(ds[r[:-1]])]; an = [(s[u], dtb[r[u]]) for u in np.nonzero(g[r])[0]]
            for p, st, sp in ((r[0], -1, -5.), (r[-1], 1, s[-1] + 5.)):
                w = p + st * np.arange(1, 6); w = w[(w >= s0) & (w < s1)]; w = h[w][np.isfinite(h[w])][:3]
                if len(w): an.append((sp, float(np.median(w))))
            z = v.copy()
            if an: sa, za = np.array(an).T; D = np.abs(s[:, None] - sa[None]); z = np.maximum((za[None] - .05 * D).max(1), np.minimum(v, (za[None] + .05 * D).min(1))); f &= D.min(1) > 20.
            # waar de buur ophoudt loopt het verschil met het eigen profiel in 100 m weg
            diep[r[f]] = z[f]; echt[r] = True; nep[r] = False; tel += int(f.sum()); o = np.isfinite(diep[r]) & ~f & ~g[r]
            if o.any() and f.any(): w = np.abs(np.arange(len(r))[:, None] - np.nonzero(f)[0][None]).min(1); diep[r[o & (w < 20)]] = NAN
    return tel
if __name__ == '__main__':
    z = np.load(TMP + 'as.npz'); X, Y, TX, TY, c0, LV, NN, x0, x1, z0, z1, AB = (z[k] for k in ('X', 'Y', 'TX', 'TY', 'c0', 'LV', 'NN', 'x0', 'x1', 'z0', 'z1', 'AB')); cl, li, kom, vl, ro = (z['k_' + k] for k in ('cls', 'link', 'kom', 'vl', 'ro')); n = len(X); log('punten', n); LV = np.where(LV == 9, vl, LV)
    D = HK.open_('dtm'); S = HK.open_('dsm'); br = np.nan_to_num(np.clip((AB[:, 1] - AB[:, 0]) / 200 - 1., 1.2, 5.), nan=2.); mi = np.nan_to_num((AB[:, 0] + AB[:, 1]) / 200)
    L = [dwars(D, X, Y, TX, TY, mi + f * br) for f in (-1, -.5, 0, .5, 1)]; d = np.nanmedian(np.array([L[1], L[2], L[3]]), 0); log('grondhoogte bekend', np.isfinite(d).mean().round(3), 'op hoogte 0:', np.isfinite(d[LV == 0]).mean().round(4))
    b = (LV > 0) | ~np.isfinite(d); q = np.array([dwars(S, X[b], Y[b], TX[b], TY[b], (mi + f * br)[b]) for f in (-1, -.5, 0, .5, 1)]); dek = np.full(n, NAN); dek[b] = np.nanpercentile(q, 25, axis=0); log('dekhoogte bekend', np.isfinite(dek[b]).mean().round(3))
    dtb = np.where(NN > 0, (z0 + (z1 - z0) * (0 - x0) / np.maximum(x1 - x0, 1)) / 100, NAN); dtb[np.abs(dtb) > 320] = NAN
    m = np.isfinite(dtb) & (LV == 0) & np.isfinite(d); v = (dtb - d)[m]; log('strepen min grondkaart (m):', np.percentile(v, [1, 5, 25, 50, 75, 95, 99]).round(2)); m = np.isfinite(dtb) & (LV > 0) & np.isfinite(dek); v = (dtb - dek)[m]; log('strepen min dekhoogte op bruggen:', np.percentile(v, [1, 5, 25, 50, 75, 95, 99]).round(2))
    m = np.isfinite(dtb) & (LV < 0); log('strepen in tunnels', m.sum() * 5, 'm van', (LV < 0).sum() * 5)
    # --- echte en onterechte tunnels ---
    G = grofkaart(D); grof = G[np.clip(((HK.Y1 - Y) / 100).astype(int), 0, G.shape[0] - 1), np.clip((X / 100).astype(int), 0, G.shape[1] - 1)]; b = (LV < 0) | (vl < 0); dak = np.full(n, NAN); dak[b] = dwars(S, X[b], Y[b], TX[b], TY[b], mi[b]); omg = np.full(n, NAN); omg[b] = np.nanmedian(np.array([dwars(D, X[b], Y[b], TX[b], TY[b], mi[b] + o) for o in (-70, -50, 50, 70)]), 0)
    echt, nep, diep = tunnelkeur(c0, LV, vl, d, dak, np.isfinite(dtb), dtb, np.hypot(np.diff(X, append=X[-1]), np.diff(Y, append=Y[-1])), grof, omg); T_ = (LV < 0) | ((vl < 0) & (LV == 0)); diep0 = diep.copy(); log('buizen naast elkaar gelijk gelegd:', buurbuis(X, Y, TX, TY, c0, T_, echt, nep, diep, np.isfinite(dtb), dtb, np.where(np.isfinite(dtb), dtb, d), np.hypot(np.diff(X, append=X[-1]), np.diff(Y, append=Y[-1]))) * 5, 'm, waarvan meer dan 1 m anders', int((np.abs(np.nan_to_num(diep - diep0, nan=9.)[np.isfinite(diep)]) > 1).sum()) * 5, 'm'); LV = np.where(echt & (LV == 0), -1, LV)
    # korte stukjes 'brug' die niet uit OSM komen en veel hoger liggen dan de weg ervoor en erna: dat is het viaduct erboven
    zelf = np.repeat(np.arange(len(c0) - 1), np.diff(c0)); k = np.nonzero(LV > 0)[0]; los = 0
    for q in np.split(k, np.nonzero((np.diff(k) > 1) | (zelf[k[1:]] != zelf[k[:-1]]))[0] + 1):
        if len(q) > 16 or (vl[q] > 0).any(): continue
        a, b = max(c0[zelf[q[0]]], q[0] - 9), min(c0[zelf[q[0]] + 1], q[-1] + 10); u = np.r_[np.arange(a, q[0]), np.arange(q[-1] + 1, b)]; u = u[(LV[u] == 0) & np.isfinite(d[u])]
        if len(u) and np.nanmedian(dek[q]) - np.median(d[u]) > 2.5: LV[q] = 0; dek[q] = NAN; v = np.interp(q, u, d[u]); d[q] = np.where(np.abs(d[q] - v) < 1.5, d[q], NAN); los += 1
    log('wegen onder een viaduct die op het viaduct lagen:', los)
    # een brugdek hangt niet door: gemeten hoogtes ver onder de lijn tussen de landhoofden zijn water of grond naast een smalle of nieuwe brug
    g_ = np.isfinite(dtb); k = np.nonzero(((LV > 0) | (vl > 0)) & ~nep)[0]; los = 0; weg_ = 0
    for q in np.split(k, np.nonzero((np.diff(k) > 3) | (zelf[k[1:]] != zelf[k[:-1]]))[0] + 1):
        if len(q) < 4 or len(q) > 80: continue
        u = np.arange(q[0], q[-1] + 1); v0 = np.arange(max(c0[zelf[q[0]]], q[0] - 8), q[0])[::-1]; v1 = np.arange(q[-1] + 1, min(c0[zelf[q[0]] + 1], q[-1] + 9))
        if g_[u].mean() > .2: continue
        h_ = []
        for v in (v0, v1):
            m_ = np.where(g_[v], dtb[v], np.where(LV[v] == 0, d[v], NAN)); m_ = m_[np.isfinite(m_)][:4]; h_.append(np.median(m_) if len(m_) else NAN)
        if not np.isfinite(h_[0] + h_[1]): continue
        y_ = np.where((LV[u] > 0) | ~np.isfinite(d[u]), dek[u], d[u]); lijn = np.interp(u, [u[0] - 1, u[-1] + 1], h_); laag_ = lijn - y_ > .3 + .1 * abs(h_[1] - h_[0])
        if not (lijn - y_ > .8 + .15 * abs(h_[1] - h_[0])).any(): continue
        weg_ += laag_.sum(); los += 1; dek[u[laag_]] = NAN; d[u[laag_]] = NAN; LV[u[laag_ & (LV[u] == 0)]] = 1
    log('bruggen waarvan het gemeten dek doorhing:', los, 'punten weggelaten:', weg_)
    # --- vloeiend lengteprofiel ---
    y = np.where(LV > 0, dek, np.where(LV < 0, NAN, np.where(np.isfinite(d), d, dek))); w = np.where(LV > 0, .5, np.where(np.isfinite(d), .6, .15)); g = np.isfinite(dtb); raar = g & np.isfinite(y) & (np.abs(dtb - y) > 1.2) & (LV == 0); log('strepen meer dan 1,2 m van de grondkaart:', raar.sum() * 5, 'm'); y = np.where(g, dtb, y); w = np.where(g, 1., w)
    m = nep & np.isfinite(d) & ~g; y[m] = d[m]; w[m] = .6; m = np.isfinite(diep); y[m] = diep[m]; w[m] = .3; log('weghoogte in tunnels zonder metingen', m.sum() * 5, 'm; op de grond gelegd', nep.sum() * 5, 'm')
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
    # korte stukjes 'brug' of 'tunnel' die alleen uit de vlakkenkaart komen (niet uit OSM) en waar de weg gewoon op de grond ligt: een weg onder een viaduct of boven een tunnel
    LK = np.where(nep, 0, LV); k = np.nonzero(LK != 0)[0]; los = 0
    for q in np.split(k, np.nonzero((np.diff(k) > 1) | (zelf[k[1:]] != zelf[k[:-1]]))[0] + 1):
        if len(q) > 10 or (vl[q] != 0).any(): continue
        u = np.arange(max(c0[zelf[q[0]]], q[0] - 6), min(c0[zelf[q[0]] + 1], q[-1] + 7)); v = d[u][(LK[u] == 0) & np.isfinite(d[u])]
        if len(v) and np.abs(np.median(zz[q]) - np.median(v)) < .8: LK[q] = 0; los += 1
    LV = LK; log('losse stukjes brug of tunnel weggehaald:', los); np.savez(TMP + 'z_voor.npz', z=zz, LK=LK)
    for l in (-1, 0, 1):
        h_ = np.nonzero(LK[idx] > l)[0]; o_ = np.nonzero(LK[idx] == l)[0]; T_ = shapely.STRtree(sg[o_]); a, b_ = T_.query(sg[h_], predicate='crosses'); par.append((idx[h_[a]], idx[o_[b_]]))
    ka, kb = (np.concatenate(q) for q in zip(*par)); om = (zz[ka] - zz[kb] < -3.) & g[ka] & g[kb]; t_ = ka[om].copy(); ka[om] = kb[om]; kb[om] = t_; log('kruisingen waar de strepen zeggen dat de andere weg boven ligt:', om.sum())
    w_ = w.copy(); y_ = y.copy(); lq = lz.copy()
    # op de officiële kaart maar een niveau en ook gemeten even hoog: gelijkvloers (kruispunt boven een tunnel, samenvoeging op een viaduct)
    hoek = np.abs(TX[ka] * TY[kb] - TY[ka] * TX[kb]); m = np.abs(zz[ka] - zz[kb]) < 1.; een = np.zeros(len(ka), bool); op_ = een.copy(); nr_, op_[m] = niveaus((X[ka[m]] + X[kb[m]]) / 2, (Y[ka[m]] + Y[kb[m]]) / 2); een[m] = nr_ < 2
    kaal = lambda k: np.isfinite(d[k]) & (np.abs(d[k] - zz[k]) < 1.) & ~(dwars(S, X[k], Y[k], TX[k], TY[k], mi[k]) - d[k] > 1.5)      # op de hoogtekaart ligt hier gewoon grond op weghoogte: geen dek, geen water
    gelijk = een & ((vl[ka] == vl[kb]) | (hoek < .35) | op_); q = np.nonzero(m & ~gelijk)[0]; gelijk[q] = ~(kaal(ka[q]) & kaal(kb[q])); log('gelijkvloers volgens de officiële kaart', gelijk.sum(), 'van', een.sum(), 'met een niveau; even hoog gemeten:', m.sum())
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
    for soort, x, y, straal, h in NIEUW:
        q = np.nonzero(np.hypot(X - x, Y - y) < straal)[0]
        if soort == 'ring':
            cs = [c for c in np.unique(zelf[q]) if (zelf[q] == c).sum() == c0[c + 1] - c0[c] and c0[c + 1] - c0[c] > 12]; print('  nieuw werk: rotonde', cs, 'op', h)
            for c in cs: zz[c0[c]:c0[c + 1]] = h
            continue
        c = max(np.unique(zelf[q]), key=lambda c: c0[c + 1] - c0[c]); q = q[zelf[q] == c]; q = q[np.argmin(np.hypot(X[q] - x, Y[q] - y))]; H = h - zz[q]; print('  nieuw werk: keten', c, 'punt', q - c0[c], 'van', c0[c + 1] - c0[c], zz[q].round(1), 'naar', h)
        for kant, ruimte in ((-1, q - c0[c]), (1, c0[c + 1] - 1 - q)):
            L = abs(H) * 1.571 / .045 / 5; L = min(L, ruimte) if ruimte > 12 else L
            for u in range(int(min(L, ruimte)) + 1): zz[q + kant * u] += H * np.cos(min(1., u / L) * 1.5708) ** 2 if u or kant < 0 else 0.
    ch_ = pickle.load(open(TMP + 'ketens.pkl', 'rb')); ed_ = pickle.load(open(TMP + 'basis.pkl', 'rb'))['ed']; rg_ = z['rg']; bij_ = {}; vb = {}
    for e in range(len(ed_)):
        for k in (0, 1): bij_.setdefault(ed_[e, k], set()).add(int(zelf[rg_[e][0]]))
    for c, (L_, _) in enumerate(ch_): (e, om), (f, on) = L_[0], L_[-1]; vb[c] = bij_[ed_[e, 1 if om else 0]], bij_[ed_[f, 0 if on else 1]]
    def vast_(i, j, w=14): c, o = int(zelf[i]), int(zelf[j]); return i - c0[c] <= w and o in vb[c][0] or c0[c + 1] - 1 - i <= w and o in vb[c][1]
    q = np.nonzero(np.abs(zz[ka] - zz[kb]) < 1.5)[0]; v = np.array([vast_(ka[k], kb[k]) or vast_(kb[k], ka[k]) for k in q]); log('wegen die daar in elkaar uitkomen:', v.sum(), 'waarvan nieuw', (v & ~gelijk[q]).sum()); gelijk[q[v]] = True
    ringen = np.array([q for _, q in pickle.load(open(TMP + 'ketens.pkl', 'rb'))]); lang = np.where(ringen[zelf], 0, np.diff(c0)[zelf])
    hd = dwars(S, X[ka], Y[ka], TX[ka], TY[ka], mi[ka]); dekgoed = (np.abs(hd - zz[ka]) < 1.) & (hd - basis[ka] > 2.) & ~(np.isfinite(d[ka]) & (np.abs(d[ka] - zz[ka]) < 1.))     # het dek staat al goed op de hoogtekaart: dan hoort de onderste weg lager
                                               # een kort dek tussen twee rotondes kan niet omhoog: dan gaat de weg eronder omlaag, en dat eerst
    for ronde in range(6):
        dz = zz[ka] - zz[kb]; s_ = np.nonzero((dz < 4.7) & ~gelijk)[0]; log('viaducten', len(ka), 'gelijkvloers volgens de meting', gelijk.sum(), 'te laag', len(s_), 'p1/5/50', np.percentile(dz[~gelijk], [1, 5, 50]).round(2))
        if not len(s_) or ronde == 5: break
        kort = (dekgoed[s_] | (lang[ka[s_]] < 40) & (lang[kb[s_]] > 60)) & ~g[kb[s_]]; s_ = s_[kort] if kort.any() and ronde < 2 else s_; op = (~g[ka[s_]] | g[kb[s_]]) & ~(kort[kort] if len(s_) != len(kort) else kort); P_ = np.where(op, ka[s_], kb[s_]); H_ = np.where(op, 5.6 - dz[s_], dz[s_] - 5.6); lift = np.zeros(n); bult(P_, H_, c0, zelf, lift); zz = zz + lift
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
            p = ein[c, w0]; best = 9e9
            for e in aan[nk[c, w0]]:
                i0, i1, om = rg[e]
                if zelf[i0] == c or zelf[i1] == c: continue
                dd = (X[i0:i1 + 1] - X[p]) ** 2 + (Y[i0:i1 + 1] - Y[p]) ** 2; j = np.argmin(dd)
                w = dd[j] + 1e6 * (LV[i0 + j] != LV[p]) + 1e3 * (isein[i0 + j] > 0)      # liefst een doorgaande weg op hetzelfde niveau, maar wegen aan een knoop horen hoe dan ook aan elkaar
                if dd[j] < 400 and w < best: best = w; j += i0; bj[c, w0] = j; bl[c, w0] = np.clip((X[p] - X[j]) * TY[j] - (Y[p] - Y[j]) * TX[j], -9, 9)
    vast = np.convolve(g, np.ones(9), 'same') > 3; len_ = c0[1:] - c0[:-1] - 1
    def aansluiten(zz, rondes):
        for ronde in range(rondes):
            dz = np.where(bj >= 0, zz[bj] + bank[bj] * bl - zz[ein], NAN); q = np.abs(dz[np.isfinite(dz)]) * 100; log('uiteinden, ronde', ronde, 'hoogteverschil cm p50/90/99/max', np.percentile(q, [50, 90, 99, 100]).round(1), '>0,5 m:', (q > 50).sum())
            if ronde == rondes - 1: break
            deel = np.where(isein[bj] > 0, np.where(vast[ein] == vast[bj], .5, np.where(vast[ein], 0., 1.)), 1.); D2 = np.nan_to_num(dz) * deel
            for c in np.nonzero(np.abs(D2).max(1) > .004)[0]:
                m = len_[c]; x = np.arange(m + 1.); tot = np.zeros(m + 1); gew = np.zeros(m + 1)
                for w0 in (0, 1):
                    if bj[c, w0] < 0: continue
                    h_ = D2[c, w0]; L_ = min(max(12 if cl[ein[c, w0]] else 24, abs(h_) * 1.5 / .06 / 5), m) or 1; f = np.clip((x if w0 == 0 else m - x) / L_, 0, 1); f = 1 - f * f * (3 - 2 * f); tot += h_ * f; gew += f
                if bj[c].min() < 0 and np.abs(D2[c]).max() * 1.5 / .06 / 5 > m: tot[:] = D2[c][np.argmax(np.abs(D2[c]))]          # kort los stuk: schuift in zijn geheel mee
                zz[c0[c]:c0[c + 1]] += tot / np.maximum(gew, 1.)
        return zz
    zz = aansluiten(zz, 4)
    for na in range(4):                                                  # door het aansluiten kan een viaduct weer net te laag komen: optillen en opnieuw aansluiten
        dz = zz[ka] - zz[kb]; s_ = np.nonzero((dz < 4.5) & ~gelijk)[0]
        if not len(s_): break
        op = ~g[ka[s_]] | g[kb[s_]]; lift = np.zeros(n); bult(np.where(op, ka[s_], kb[s_]), np.where(op, 5.2 - dz[s_], dz[s_] - 5.2), c0, zelf, lift); log('nog', len(s_), 'viaducten bijgesteld'); zz = aansluiten(zz + lift, 3)
    dz = zz[ka] - zz[kb]; m = np.nonzero((dz < 4.4) & ~gelijk)[0]; print('viaducten te laag na aansluiten:', len(m))
    for k in m[:30]: print(f"  te laag: {X[ka[k]]:.0f}:{Y[ka[k]]:.0f} {dz[k]:.1f} m | boven laag {LV[ka[k]]} vl {vl[ka[k]]} soort {cl[ka[k]]} hoogte {zz[ka[k]]:.1f} | onder laag {LV[kb[k]]} vl {vl[kb[k]]} soort {cl[kb[k]]} hoogte {zz[kb[k]]:.1f}")
    np.savez(TMP + 'profiel.npz', z=zz, bank=bank, LV=LV, nep=nep, kruis=np.column_stack([ka, kb]), gelijk=gelijk); sl = np.where(sm & (ds_ > .5), np.abs(np.diff(zz, append=zz[-1])) / np.maximum(ds_, .5), 0.); log('klaar; helling na afloop p99.9/max', (np.percentile(sl, [99.9, 100]) * 100).round(1), 'steiler dan 12%:', (sl > .12).sum() * 5, 'm')

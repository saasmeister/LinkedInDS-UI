"""Rijstroken aan de andere kant van een busbaan (bijna altijd voorsorteervakken bij verkeerslichten) horen in het wegennet bij de weg ernaast en krijgen
daar geen eigen stroken. Hier komt hun belijning: per stuk de lijnen en pijlen als vlakjes. Uitvoer busstrook.npz, gebruikt door verf.py. Draait na naden.py."""
import pickle, numpy as np, shapely, time
from shapely import affinity
from scipy.spatial import cKDTree
import stralen as ST; from bron import TMP, Laag
T0 = time.time(); log = lambda *a: print('%.0fs' % (time.time() - T0), *a, flush=True)
def pijl(d):
    """pijl van 5 m, punt naar +x; d = '' rechtdoor, 'r' rechtsaf, 'l' linksaf"""
    if not d: return shapely.union_all([shapely.box(-2.5, -.075, 1.2, .075), shapely.Polygon([(1.1, -.38), (2.5, 0), (1.1, .38)])])
    p = shapely.union_all([shapely.LineString([(-2.5, .25), (.5, .25), (1.1, .1), (1.5, -.25)]).buffer(.085, cap_style='flat'), shapely.Polygon([(.75, -.22), (1.95, -.05), (1.55, -1.)])]); return p if d == 'r' else affinity.scale(p, 1, -1, origin=(0, 0))
def stralen(S, X, Y, NX, NY, H=3000.): a, b = ST.raster(S); IV = np.full((len(X), 10), 32767, 'i2'); ST.straal(X * 100, Y * 100, NX, NY, H, S, a, b, IV, 60.); return IV
if __name__ == '__main__':
    A = np.load(TMP + 'as.npz', allow_pickle=True); P = np.load(TMP + 'profiel.npz'); N = np.load(TMP + 'naden.npz', allow_pickle=True); D = pickle.load(open(TMP + 'basis.pkl', 'rb')); ra = D['ra']; X, Y, TX, TY, c0, sec = (A[k] for k in ('X', 'Y', 'TX', 'TY', 'c0', 'k_sec')); LV = np.where(P['LV'] == 9, A['k_vl'], P['LV']); AB = A['AB']; n0 = np.array([r[5] + r[6] for r in ra], 'i4')[sec]; pl = np.array([r[7] for r in ra], object)
    i = np.nonzero((n0 > A['k_nf'].astype('i4') + A['k_nb']) & (LV == 0) & np.isfinite(AB[:, 0]))[0]; Q = Laag('wegdeel'); nm = Q.namen; u, inv = np.unique(np.asarray(Q.K[:, 0]), return_inverse=True); ok = np.array([k >= 0 and (nm[k].startswith('rijbaan') or nm[k] in ('woonerf', 'overweg', 'OV-baan')) for k in u])[inv.ravel()]
    B = stralen(ST.randen(Q, np.nonzero(ok & (Q.h == 0))[0]), X[i], Y[i], TY[i], -TX[i]); R = stralen(np.load(TMP + 'rijbaan.npz')['n0'], X[i], Y[i], TY[i], -TX[i]); m = AB[i].mean(1); A2 = np.full((len(i), 2), np.nan)
    for k in range(5): a, b = B[:, 2 * k].astype('f8'), B[:, 2 * k + 1].astype('f8'); h = (a < 32767) & (a <= m) & (b >= m); A2[h] = np.column_stack([a, b])[h]
    W = np.zeros(len(i)); ce = np.zeros(len(i))
    for k in range(5): a = np.maximum(R[:, 2 * k], A2[:, 0]); b = np.minimum(R[:, 2 * k + 1], A2[:, 1]); w = np.where((R[:, 2 * k] < 32767) & ((a > AB[i, 1] + 60) | (b < AB[i, 0] - 60)), b - a, 0); h = w > W; W[h] = w[h]; ce[h] = ((a + b) / 2)[h]
    q = np.nonzero((W > 255) & (W < 1400))[0]; j = i[q]; W, ce, A1 = W[q], ce[q], AB[j]; T = cKDTree(np.column_stack([X, Y])); d, n = T.query(np.column_stack([X[j] + TY[j] * ce / 100, Y[j] - TX[j] * ce / 100]), k=12); ch = np.searchsorted(c0, j, 'right') - 1; vreemd = ((np.searchsorted(c0, n, 'right') - 1 != ch[:, None]) & (d < np.maximum(2.2, W / 200)[:, None])).any(1); W, ce, A1, j = W[~vreemd], ce[~vreemd], A1[~vreemd], j[~vreemd]; TN = cKDTree(np.column_stack([N['X'], N['Y']])); V = []; km = 0
    for g in np.split(np.arange(len(j)), np.nonzero((np.diff(j) > 3) | (np.abs(np.diff(ce)) > 160))[0] + 1):
        if len(g) < 4: continue
        t = j[g]; w, c = np.median(W[g]), ce[g]; r = np.sign(np.median(c - m[q][~vreemd][g])); ns = max(1, int(round(w / 325))); glad = lambda v: np.convolve(np.pad(v, 2, 'edge'), np.ones(5) / 5, 'valid'); c = glad(c); b = glad(np.minimum(W[g], w + 60)); s = np.r_[0, np.cumsum(np.hypot(np.diff(X[t]), np.diff(Y[t])))]; km += s[-1] / 1000
        ho = lambda o: np.column_stack([X[t] + TY[t] * o / 100, Y[t] - TX[t] * o / 100]); z = P['z'][t]
        def lijn(o, br, aan=0, per=0):
            L = shapely.LineString(ho(o)); l = L.length
            for a, e in ([(0, l)] if not per else [(a, min(l, a + aan)) for a in np.arange(.5, l, per)]):
                k = shapely.get_coordinates(shapely.line_interpolate_point(L, np.unique(np.r_[np.arange(a, e, 5), e])))
                if len(k) > 1: V.append((shapely.LineString(k).buffer(br / 2, cap_style='flat'), float(np.interp(a, s, z)), 0))
        lijn(c - r * (b / 2 - 18), .12); lijn((A1[g, 1] if r > 0 else A1[g, 0]) - r * 18, .12)                      # langs de busbaan: doorgetrokken
        for k in range(1, ns): lijn(c - b / 2 + b * k / ns, .12, 1, 4)
        # pijlen: de buitenste vakken slaan af; aan het eind en 35 m ervoor
        _, x = TN.query([X[t[len(t) // 2]], Y[t[len(t) // 2]]]); mee = N['TX'][x] * TX[t[len(t) // 2]] + N['TY'][x] * TY[t[len(t) // 2]] > 0; tl = pl[sec[t[len(t) // 2]]].split('|'); kant = r if mee else -r
        for k in range(ns):
            tk = (tl[-ns:] if kant > 0 else tl[:ns])[k] if len(tl) >= ns and tl != [''] else 'right' if kant > 0 else 'left'; d_ = 'r' if 'right' in tk else 'l' if 'left' in tk else ''
            for af in (9., 44.):
                if af + 4 > s[-1]: continue
                a = s[-1] - af if mee else af; o = c - b / 2 + b * ((k if mee else ns - 1 - k) + .5) / ns; L = ho(o); p = np.array([np.interp(a, s, L[:, 0]), np.interp(a, s, L[:, 1])]); h = np.arctan2(np.interp(a, s, TY[t]), np.interp(a, s, TX[t])) + (0 if mee else np.pi); V.append((affinity.translate(affinity.rotate(pijl(d_), h, origin=(0, 0), use_radians=True), *p), float(np.interp(a, s, z)), 0))
    log('stroken voorbij een busbaan: km', round(km, 2), 'vlakjes', len(V)); pickle.dump([(shapely.to_wkb(v), z, k) for v, z, k in V], open(TMP + 'busstrook.pkl', 'wb'))

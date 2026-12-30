"""Laadplekken, vestigingen, tankstations en service een plek geven langs het nieuwe wegennet: een rechte, vlakke strook vlak naast de weg, zo dicht mogelijk bij het echte adres,
zonder water, spoor, andere wegen en met zo min mogelijk echte gebouwen eronder. Volgorde van bedrijven en vestigingen blijft gelijk (bewaarde spellen verwijzen ernaar).
Nodig: public/map/graph.bin (versie 2), TMP/lokaal.pkl, BGT."""
import pickle, json, time, collections, os, sys, numpy as np, shapely, rasterio.features as RF, multiprocessing as mp
from scipy.spatial import cKDTree
from bron import Laag, TMP, MAP, K
from net import Net
T0 = time.time(); log = lambda *a: print('%.0fs' % (time.time() - T0), *a, flush=True)
G = Net(); O = pickle.load(open(TMP + 'lokaal.pkl', 'rb')); KT = cKDTree(np.column_stack([G.X, G.Y])); GOED = np.load(TMP + 'goed.npy'); assert len(GOED) == 2 * G.E; log('net', G.E)   # GOED[2e + 1]: van a naar b te bereiken en weer weg te rijden
LG = {n: Laag(n).raster() for n in ('begroeidterreindeel', 'onbegroeidterreindeel', 'ondersteunendwegdeel', 'waterdeel', 'ondersteunendwaterdeel', 'wegdeel', 'pand', 'spoor')}; log('kaartlagen')
NETW, BEZET = 250, 251                                               # eigen wegen, al vergeven terrein
def gew(**k):
    w = np.full(256, .02); C = dict(gras=0, weiland=0, akker=0, berm=0, zand=0, grind=0, ruig=.01, terrein=0, erf=0, plein=.05, perk=.04, bos=.05, naaldbos=.05, water=4., oever=1.5, spoor=30., vliegveld=5., kunstwerk=3., trap=2., overweg=30., fietsrood=.12, fietstegel=.12, fietsbeton=.12, tegel=.05, stoepsteen=.05, stoepasfalt=.05, pad=.05, parkeer=.03, parkeerklinker=.03, parkeerasfalt=.03, parkeergras=.02, zoab=5., asfalt=.9, steen=.7, klinker=.7, beton=.9, drempel=.9, drempelsteen=.9, busbaan=2., zandweg=.1, inrit=.03, inritasfalt=.03, inritpad=.03); C.update(k)
    w[200] = C.pop('pand', .3)
    for n, v in C.items(): w[K[n]] = v
    w[NETW] = 60.; w[BEZET] = 60.; return w
VAK = {'c': (gew(), gew(water=2.5, pand=.16)), 'f': (gew(asfalt=.05, steen=.05, klinker=.05, beton=.05, pand=.06), gew(asfalt=.1, steen=.1, klinker=.1, pand=.06))}
MARGE = 8                                                            # meters tussen de strook en een zijweg
MAAT = {'c': (70, 20, 46), 'd': (80, 30, 30), 'f': (70, 16, 12), 'm': (130, 16, 12)}
# per punt: hoe recht en vlak de strook eromheen is, wordt per kandidaat bepaald
def raster(x0, y0, n, r):
    """soort per cel van r meter in een vierkant van n cellen vanaf (x0, y0)"""
    A = np.zeros((n, n), 'u1'); w = n * r; T = (r * 100, 0, x0 * 100, 0, r * 100, y0 * 100); from affine import Affine; T = Affine(r * 100, 0, x0 * 100, 0, r * 100, y0 * 100); vak = (x0 * 100, y0 * 100, (x0 + w) * 100, (y0 + w) * 100)
    for l, Q in LG.items():
        cx = range(int(x0 // 1000), int((x0 + w) // 1000) + 1); cy = range(int(y0 // 1000), int((y0 + w) // 1000) + 1); L = [Q.in_(a, b) for a in cx for b in cy if 0 <= a < 300 and 300 <= b < 630]
        if not L: continue
        i = np.unique(np.concatenate(L)); B = np.asarray(Q.B[i]); i = i[(B[:, 0] < vak[2]) & (B[:, 2] > vak[0]) & (B[:, 1] < vak[3]) & (B[:, 3] > vak[1]) & (Q.h[i] >= 0)]; S = []
        for k in i:
            ex, ho, v = [], [], int(Q.kl[k]) if l != 'pand' else 200
            for q in range(Q.R0[k], Q.R0[k + 1]):
                a, b = Q.RL[q], Q.RL[q + 1]; p = Q.P[a:b]
                if l == 'spoor':
                    if b - a > 1: S.append((shapely.LineString(p).buffer(260), K['spoor']))
                elif b - a > 3: (ho if Q.RK[q] == 2 else ex).append(p)
            if l != 'spoor' and len(ex) == 1: S.append(({'type': 'Polygon', 'coordinates': [ex[0].tolist()] + [h.tolist() for h in ho]}, v))
            elif l != 'spoor': S += [({'type': 'Polygon', 'coordinates': [e.tolist()]}, v) for e in ex]
        if S: RF.rasterize(S, out=A, transform=T)
    return A, T
def rand(e, s): i = slice(G.first[e], G.first[e + 1]); return G.S[i], i
def zoek(a):
    """beste plekken voor een punt: [(kosten, e, s, d, x, y, afstand)]"""
    x, y, soort, maat, R0, nk = a; L, D, diep = MAAT[maat]; W1, W2 = VAK['f' if soort == 'f' else 'c']; uit = []
    for R, r, st in [q for q in ((350, 1, 6.), (1200, 1.5, 10.), (3600, 3, 20.)) if q[0] <= R0]:
        mar = L / 2 + D + diep + 30; n = int(2 * (R + mar) / r); x0, y0 = x - R - mar, y - R - mar; P = KT.query_ball_point((x, y), R + 120); E_ = np.unique(G.e[P]) if len(P) else []
        ok = [e for e in E_ if not G.los[e] and not G.link[e] and not G.ro[e] and G.len[e] > L + 2 * MARGE and (G.cls[e] > 0 and not G.auto[e] and max(G.day[e], G.night[e]) <= 80) and (soort != 'f' or True)]
        if not ok: continue
        A, T = raster(x0, y0, n, r); C = []
        near = [e for e in np.unique(G.e[KT.query_ball_point((x, y), (R + mar) * 1.42)])] if len(P) else []; pol = [(shapely.Polygon(G.band(e) * 100), NETW) for e in near]; eig = {}
        if pol: RF.rasterize([(q if q.is_valid else q.buffer(0), v) for q, v in pol if q.area > 0], out=A, transform=T)
        for e in ok:
            S, i = rand(e, 0); s = np.arange(L / 2 + MARGE, G.len[e] - L / 2 - MARGE, st)
            if not len(s): s = np.array([G.len[e] / 2])
            f = lambda v, t: np.interp(t, S, v[i]); off = np.linspace(-L / 2 - 4, L / 2 + 4, 9); t = s[:, None] + off; px, py, pz = f(G.X, t), f(G.Y, t), f(G.Z, t); cx, cy, cz = f(G.X, s), f(G.Y, s), f(G.Z, s); tx, ty = px[:, -1] - px[:, 0], py[:, -1] - py[:, 0]; h = np.hypot(tx, ty); tx, ty = tx / h, ty / h
            dv = np.abs((px - cx[:, None]) * ty[:, None] - (py - cy[:, None]) * tx[:, None]).max(1); hl = (pz[:, -1] - pz[:, 0]) / h; dz = np.abs(pz - cz[:, None] - hl[:, None] * off).max(1); brug = np.array([(G.brug[i][(S > q - L / 2 - 12) & (S < q + L / 2 + 12)] > 0).any() for q in s])
            for d in ((1,) if G.ow[e] else (1, -1)):
                if not GOED[2 * e + (d > 0)]: continue
                kol = 5 if d > 0 else 4; ho = np.abs(np.stack([np.interp(t[:, k], S, G.U[i, kol]) for k in range(9)], 1)); hm = np.abs(np.interp(s, S, G.U[i, kol])); vr = np.abs(ho - hm[:, None]).max(1); g = (dv < .9) & (dz < .25) & (np.abs(hl) < .03) & (vr < 1.1) & ~brug
                if not g.any(): continue
                rx, ry = ty * d, -tx * d; qx, qy = cx + rx * (hm + D / 2 + .4), cy + ry * (hm + D / 2 + .4); af = np.hypot(qx - x, qy - y); kant = np.where((x - cx) * rx + (y - cy) * ry > 0, 0, 40)
                k0 = af + kant + dv * 40 + dz * 120 + np.abs(hl) * 900 + (max(G.day[e], G.night[e]) > 60) * 90 + (0 if G.lok[e] or G.cls[e] == 3 else 60); g &= af < R + 60
                for j in np.nonzero(g)[0]: C.append((k0[j], e, s[j], d, qx[j], qy[j], tx[j], ty[j], rx[j], ry[j], af[j]))
        if not C: continue
        C.sort(key=lambda q: q[0]); u = np.arange(-L / 2 - 5, L / 2 + 5.1, 3.); v1 = np.arange(-D / 2 + 1., D / 2 + 2, 2.5); v2 = np.arange(D / 2 + 3., D / 2 + diep + 1, 3.); U1, V1 = map(np.ravel, np.meshgrid(u, v1)); U2, V2 = map(np.ravel, np.meshgrid(u, v2)); a1, a2 = 3 * 2.5, 9.; best = []
        for q in C:
            if len(best) >= nk and q[0] > best[nk - 1][0]: break
            c = q[0]
            for U, V, w, ar in ((U1, V1, W1, a1), (U2, V2, W2, a2)):
                ix = ((q[4] + q[6] * U + q[8] * V - x0) / r).astype(int); iy = ((q[5] + q[7] * U + q[9] * V - y0) / r).astype(int); m = (ix >= 0) & (iy >= 0) & (ix < n) & (iy < n); c += w[A[iy[m], ix[m]]].sum() * ar
            best.append((float(c), int(q[1]), float(q[2]), int(q[3]), float(q[4]), float(q[5]), float(q[10]))); best.sort()
        uit = best[:nk * 3]
        if uit and uit[min(nk, len(uit)) - 1][0] < R: break
    K_ = []                                                          # verschillende plekken, niet tien keer dezelfde
    for q in uit:
        if all(np.hypot(q[4] - p[4], q[5] - p[5]) > 30 for p in K_): K_.append(q)
        if len(K_) >= nk: break
    return K_
def doos(q, maat):
    e, s, d, x, y = q[1:6]; S, i = rand(e, 0); L, D, diep = MAAT[maat]; tx = np.interp(s + 3, S, G.X[i]) - np.interp(s - 3, S, G.X[i]); ty = np.interp(s + 3, S, G.Y[i]) - np.interp(s - 3, S, G.Y[i]); h = np.hypot(tx, ty); tx, ty = tx / h * d, ty / h * d; rx, ry = ty, -tx
    return shapely.Polygon([(x + tx * u + rx * v, y + ty * u + ry * v) for u, v in ((-L / 2 - 7, -D / 2), (L / 2 + 7, -D / 2), (L / 2 + 7, D / 2 + diep + 1), (-L / 2 - 7, D / 2 + diep + 1))])
if __name__ == '__main__':
    plek = O['plek']; oud = json.load(open(f'{MAP}/poi.json')); nam = [p['n'] for p in plek if p['t'] == 'c']; assert nam == [c['n'] for c in oud['companies']], 'volgorde bedrijven'; assert [p['n'] for p in plek if p['t'] == 'd'] == [c['n'] for c in oud['depots']], 'volgorde vestigingen'
    # tankstations: langs verzorgingsplaatsen en langs gewone wegen
    tk = O['tank']; Q = np.array([(p['x'], p['y']) for p in tk]); kan = []
    rustig = set()                                                   # wegen door verzorgingsplaatsen: lokaal en dicht bij een snelweg
    M = (G.cls == 0) & (G.link == 0); KM = cKDTree(np.column_stack([G.X, G.Y])[M[G.e]]); kl = np.nonzero(G.lok[G.e] == 1)[0]; dl = KM.query(np.column_stack([G.X, G.Y])[kl])[0]; vz = kl[dl < 260]; KV = cKDTree(np.column_stack([G.X, G.Y])[vz]); dv = KV.query(Q)[0]; KN = cKDTree(np.column_stack([G.X, G.Y])[(G.cls[G.e] > 0) & (G.auto[G.e] == 0) & (G.los[G.e] == 0) & (G.link[G.e] == 0)]); dn = KN.query(Q)[0]
    gek = []
    for i in np.argsort(dv):
        if dv[i] > 130: break
        if any(np.hypot(*(Q[i] - Q[j])) < 700 for j, _ in gek): continue
        gek.append((i, 1))
    log('langs verzorgingsplaatsen', len(gek)); mer = [i for i in np.argsort(dn) if dn[i] < 70 and tk[i]['b'] != 'Tankstation'][:3000]
    for i in mer:
        if all(np.hypot(*(Q[i] - Q[j])) > 7500 for j, _ in gek): gek.append((i, 0))
    log('tankstations', len(gek)); W = [(p['x'], p['y'], 'd' if p['t'] == 'd' else 'c', 'd' if p['t'] == 'd' else 'c', 3600, 8) for p in plek] + [(tk[i]['x'], tk[i]['y'], 'f', 'f', 350, 5) for i, m in gek]
    with mp.get_context('fork').Pool(4) as po: R = po.map(zoek, W, chunksize=4)
    log('gezocht'); bezet = []; T = {'c': [], 'd': [], 'f': [], 's': []}; mis = []
    for k, r in enumerate(R):
        p = plek[k] if k < len(plek) else tk[gek[k - len(plek)][0]]; maat = W[k][3]; f = k >= len(plek); keus = None
        for q in r:
            b = doos(q, maat)
            if f and q[0] > 420: break
            if any(b.intersects(o) for o in bezet if o.distance(b) < 1): continue
            keus = q; bezet.append(b); break
        if not keus:
            if not f: mis.append(p['n'])
            if p['t'] in 'cd' and not f: T[p['t']].append(None)
            continue
        c, e, s, d, x, y, af = keus; z = dict(e=e, s=round(s, 1), d=d, x=round(x, 1), y=round(y, 1))
        if f: T['f'].append(dict(n=p['n'], b=p['b'], m=gek[k - len(plek)][1], **z)); continue
        z['off'] = round(af)
        if p['t'] == 'c': T['c'].append({**{q: p[q] for q in ('n', 'k', 'out', 'in', 'src')}, **z, 'c': round(c)})
        elif p['t'] == 'd': T['d'].append(dict(n=p['n'], price=p['price'], **z, c=round(c)))
        else: T['s'].append(dict(t=p['t'], n=p['n'], b=p['b'], **z, c=round(c)))
    log('klaar', {k: len(v) for k, v in T.items()}, 'zonder plek', mis); A = np.array([q['off'] for k in 'cds' for q in T[k] if q]); print('afstand tot het echte adres p50/90/max', np.percentile(A, [50, 90, 100]).round()); print('ver:', [(q['n'], q['off'], q['c']) for k in 'cds' for q in T[k] if q and q['off'] > 900]); print('duur:', [(q['n'], q['off'], q['c']) for k in 'cds' for q in T[k] if q and q['c'] > q['off'] + 400])
    pickle.dump(T, open(TMP + 'poi.pkl', 'wb'))
    if not any(q is None for k in 'cd' for q in T[k]):
        for k in 'cds':
            for q in T[k]: q.pop('c')
        json.dump(dict(companies=T['c'], depots=T['d'], fuel=T['f'], serv=T['s']), open(f'{MAP}/poi.json', 'w'), ensure_ascii=False, separators=(',', ':')); log('geschreven')

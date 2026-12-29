"""Echte ondergrond inpakken: public/map/v/{rx}_{ry}.bin, per 10 x 10 km met 100 los uitpakbare vakken van 1 km.
Per vak: A bogen (randen tussen soorten ondergrond), H hoogtes om de 10 m, W waterpeil, L lijnen (strepen, vangrails, hekken), P punten (lantaarns, bomen, pijlen).
Alleen in een strook langs de wegen. Gebruik: pak.py [cx,cy ...] (zonder vakken: heel Nederland)"""
import os, sys, time, zlib, struct, collections, numpy as np, shapely
from multiprocessing import Pool
import bron, vlakken as V, hoogte
from bron import TMP, MAP, K
from net import Net
from scipy.spatial import cKDTree
PAND = [V.LAGEN.index(l) for l in ('pand', 'overigbouwwerk')]; T0 = time.time(); log = lambda *a: print('%.0fs' % (time.time() - T0), *a, flush=True); U = 2; HS = 10; UIT = MAP + '/v/'

def vi(a):
    """getallen met teken in zo weinig mogelijk bytes"""
    a = np.asarray(a, 'i8').ravel(); a = ((a << 1) ^ (a >> 63)).astype('u8'); n = 1 + (a > 127) + (a > 16383) + (a > 2097151) + (a > 268435455); o = np.zeros(int(n.sum()), 'u1'); p = np.cumsum(n) - n
    for k in range(5): m = n > k; o[p[m] + k] = ((a[m] >> np.uint64(7 * k)) & np.uint64(127)).astype('u1') | ((n[m] > k + 1).astype('u1') << 7)
    return o.tobytes()
def lijst(Q, a0):
    """punten van alle lijnen achter elkaar als verschillen; het eerste punt ten opzichte van het eerste punt van de vorige lijn"""
    d = np.diff(Q, axis=0, prepend=Q[:1] * 0); s = np.asarray(a0[:-1]); d[s] = np.diff(Q[s], axis=0, prepend=Q[:1] * 0); return vi(d[:, 0]) + vi(d[:, 1])
def bochten(P, a0, l, r):
    """bogen inpakken: gedeelde eindpunten een keer (op volgorde van plek), daarna per boog begin, eind, soorten en de punten ertussen"""
    s, e = a0[:-1], a0[1:] - 1; E = np.concatenate([P[s], P[e]]); q = E >> 6; m = np.zeros(len(E), 'i8')
    for b in range(11): m |= (((q[:, 0] >> b) & 1) << (2 * b)) | (((q[:, 1] >> b) & 1) << (2 * b + 1))
    k = (m << 32) + (E[:, 0] << 16) + E[:, 1]; u, i, inv = np.unique(k, return_index=True, return_inverse=True); N = E[i]; n = len(s); A, B = inv[:n], inv[n:]; o = np.argsort(A, kind='stable'); L = np.diff(a0)[o]; hou = np.ones(len(P), bool); hou[s] = False; D = np.diff(P, axis=0, prepend=P[:1]); hou[e] = False
    ix = np.repeat(s[o], L) + np.arange(L.sum()) - np.repeat(np.cumsum(L) - L, L); ix = ix[hou[ix]]
    return vi([n, len(N)]) + vi(np.diff(N[:, 0], prepend=0)) + vi(np.diff(N[:, 1], prepend=0)) + l[o].tobytes() + r[o].tobytes() + vi(np.diff(A[o], prepend=0)) + vi((B - A)[o]) + vi(L - 2) + vi(D[ix, 0]) + vi(D[ix, 1])
def deel(tag, b): return tag + struct.pack('<I', len(b)) + b

# ---------- voorbereiding (een keer, daarna delen de werkers dit) ----------
G = Net(); WK = {}
def per_vak(X, Y): return ((np.floor(Y / 1000).astype('i8') - 300) * 300 + np.floor(X / 1000).astype('i8'))
straal = lambda e: 42. if G.kom[e] else V.STRAAL[int(G.cls[e])]
def randen():
    """welke wegen liggen bij welk vak"""
    R = collections.defaultdict(set); s = 700
    for e in range(G.E):
        i = slice(G.first[e], G.first[e + 1]); r = straal(e) + 5; x, y = G.X[i], G.Y[i]
        for dx in (-r, r):
            for dy in (-r, r):
                for v in np.unique(per_vak(x + dx, y + dy)).tolist(): R[v].add(e)
    return R
def peil():
    """waterstand per officieel watervlak: iets onder de laagste oever"""
    f = TMP + 'peil.npy'
    if os.path.exists(f): return np.load(f)
    L = V.L['waterdeel']; Z = hoogte.open_('dtm'); P = np.asarray(L.P); r = np.clip(((hoogte.Y1 * 100 - P[:, 1]) // 500), 0, hoogte.H - 1); c = np.clip(P[:, 0] // 500, 0, hoogte.W - 1); o = np.argsort(r, kind='stable'); z = np.zeros(len(P), 'i2'); z[o] = Z[r[o], c[o]]
    ring = np.repeat(np.arange(len(L.RL) - 1), np.diff(L.RL)); ob = np.repeat(np.arange(L.n), np.diff(L.R0))[ring]; m = z != 0; ob, z = ob[m], z[m]; o = np.lexsort((z, ob)); ob, z = ob[o], z[o]; a = np.searchsorted(ob, np.arange(L.n)); b = np.searchsorted(ob, np.arange(L.n), 'right'); n = b - a; p = np.full(L.n, np.nan, 'f4'); g = n > 0; p[g] = z[np.minimum(a + n // 10, len(z) - 1)][g] / 100 - .3
    np.save(f, p); return p
LT = {'R910105': 1, 'R910103': 2, 'R9101031': 3, 'R910309': 4, 'R030103': 5, 'R030101': 6, 'R2503': 7, 'MD57': 8}
ST = {'R9105011': 20, 'R9105013': 21, 'R9105015': 22, 'R9105012': 23, 'R9105014': 24, 'R910503': 25, 'R910504': 26, 'R5107': 30, 'R8703': 31, 'R86': 32, 'R8705': 33, 'R070103': 34, 'R070101': 34, 'R870703': 35, 'R870701': 35, 'R510103': 36, 'R510101': 36, 'MD26': 37}
def knip(T, Q, a0, z=None):
    """lijnen verdelen over de vakken; geeft per vak een lijst (soort, punten in 2 cm t.o.v. het vak, hoogte in dm, begin in dm)"""
    n = len(Q); li = np.repeat(np.arange(len(a0) - 1), np.diff(a0)); m = (Q[1:] + Q[:-1]) / 2; v = per_vak(m[:, 0], m[:, 1]); zelfde = li[1:] == li[:-1]; d = np.hypot(*(Q[1:] - Q[:-1]).T); d[~zelfde] = 0; s = np.r_[0, np.cumsum(d)]; s0 = s[a0[:-1]]; nieuw = np.r_[True, (li[1:-1] != li[:-2]) | (v[1:] != v[:-1]) | ~zelfde[:-1]] & zelfde; i = np.nonzero(nieuw)[0]; uit = collections.defaultdict(list)
    eind = np.nonzero(zelfde & np.r_[(v[1:] != v[:-1]) | ~zelfde[1:], True])[0]
    for a, b in zip(i.tolist(), eind.tolist()): w = int(v[a]); x0, y0 = w % 300 * 1000, (w // 300 + 300) * 1000; uit[w].append((int(T[li[a]]), np.rint((Q[a:b + 2] - (x0, y0)) * 100 / U).astype('i8'), None if z is None else np.rint(z[a:b + 2] * 10).astype('i8'), int((s[a] - s0[li[a]]) * 10) % 240))
    return uit
def voeg(D, E):
    for k, v in E.items(): D[k] += v
def lijnen():
    """strepen en vangrails van Rijkswaterstaat (DTB), hekken, muren en hagen (BGT)"""
    d = np.load(TMP + 'dtb.npz', allow_pickle=True); H, P, R, nm = d['H'], d['P'], d['R'], d['namen']; code = {str(n): i for i, n in enumerate(nm)}; L = collections.defaultdict(list); q = collections.defaultdict(list); lin = H[:, 0] == code['lin']; sym = H[:, 0] == code['sym']; cd = H[:, 1]; T = np.zeros(len(H), 'u1')
    for D_, w in ((LT, lin), (ST, sym)):
        for c, t in D_.items():
            for n, i in code.items():
                if n == c or (c in ('R86',) and n.startswith(c)): T[w & (cd == i)] = t
    m = lin & (T > 0) & (np.diff(R) > 1); idx = np.nonzero(m)[0]; ln = np.diff(R)[idx]; pi = np.repeat(R[idx], ln) + np.arange(ln.sum()) - np.repeat(np.cumsum(ln) - ln, ln); g = shapely.simplify(shapely.linestrings(P[pi], indices=np.repeat(np.arange(len(idx)), ln)), .02); c, gi = shapely.get_coordinates(g, include_z=True, return_index=True); a0 = np.searchsorted(gi, np.arange(len(idx) + 1)); voeg(L, knip(T[idx], c[:, :2], a0, c[:, 2])); log('DTB-lijnen', len(idx), 'punten', len(c))
    i = np.nonzero(sym & (T > 0))[0]; p = P[R[i]]; hk = np.array([float(str(nm[k]).replace(',', '.') or 0) if k >= 0 else 0. for k in np.unique(H[:, 3])]); hk = hk[np.searchsorted(np.unique(H[:, 3]), H[i, 3])]; W = per_vak(p[:, 0], p[:, 1])
    for w, t, (x, y, z), a in zip(W.tolist(), T[i].tolist(), p.tolist(), hk.tolist()): q[w].append((t, x, y, int(round(a % 360 / 360 * 256)) & 255, 0, int(round(z * 10))))
    log('DTB-symbolen', len(i), np.bincount(T[i])[20:].tolist()); s = np.arange(0, 1); XY = np.concatenate([np.column_stack([np.interp(np.arange(0, G.len[e], 12.), G.S[G.first[e]:G.first[e + 1]], C[G.first[e]:G.first[e + 1]]) for C in (G.X, G.Y)]) for e in range(G.E)]); KT = cKDTree(XY[::1]); log('wegpunten', len(XY))
    bij = lambda x, y, r: np.isfinite(KT.query(np.column_stack([x, y]), distance_upper_bound=r, workers=4)[0])
    B = {'weginrichtingselement': (('geleideconstructie', 10), ('balustrade', 17), ('wegmarkering', 20)), 'scheiding': (('hek', 11), ('muur', 12), ('geluidsscherm', 13), ('draadraster', 14), ('faunaraster', 14), ('kademuur', 15), ('damwand', 15)), 'vegetatieobject': (('haag', 16),), 'kunstwerkdeel': (('keermuur', 18),)}
    for l, S in B.items():
        O = bron.Laag(l); nn = np.array([next((t for w, t in S if n.split('/')[-1] == w), 0) for n in O.namen], 'u1'); Kk = np.asarray(O.K[:, :4]); t = np.where(Kk >= 0, nn[np.maximum(Kk, 0)], 0).max(1); BB = np.asarray(O.B) / 100; mx, my = (BB[:, 0] + BB[:, 2]) / 2, (BB[:, 1] + BB[:, 3]) / 2; ok = (t > 0) & (np.asarray(O.h) == 0); i = np.nonzero(ok)[0]; i = i[bij(mx[i], my[i], 85)]
        Tn, Pn, An = [], [], [0]
        for o in i.tolist():
            for r in range(O.R0[o], O.R0[o + 1]):
                a, b = O.RL[r], O.RL[r + 1]
                if b - a < 2 or O.RK[r] == 4: continue
                p = np.asarray(O.P[a:b]) / 100; p = shapely.get_coordinates(shapely.simplify(shapely.linestrings(p), .04 if t[o] == 20 else .08))
                if len(p) > 1: Tn.append(t[o]); Pn.append(p); An.append(An[-1] + len(p))
        if t[ok].size and (t[i] == 20).any(): pass
        voeg(L, knip(np.array(Tn), np.concatenate(Pn), np.array(An))); log(l, len(Tn), np.bincount(Tn).nonzero()[0].tolist())
    # punten: lantaarns, bomen, palen
    dt, ds = hoogte.open_('dtm'), hoogte.open_('dsm')
    for l, S in (('paal', (('lichtmast', 1), ('verkeersbordpaal', 3), ('verkeersregelinstallatiepaal', 4), ('hectometerpaal', 5), ('portaal', 6), ('afsluitpaal', 10), ('haltepaal', 11))), ('bord', (('wegwijzer', 7), ('verkeersbord', 8), ('straatnaambord', 9))), ('vegetatieobject', (('boom', 2),))):
        O = bron.Laag(l); nn = np.array([next((t for w, t in S if n.split('/')[-1] == w), 0) for n in O.namen], 'u1'); Kk = np.asarray(O.K[:, :4]); t = np.where(Kk >= 0, nn[np.maximum(Kk, 0)], 0).max(1); BB = np.asarray(O.B) / 100; x, y = (BB[:, 0] + BB[:, 2]) / 2, (BB[:, 1] + BB[:, 3]) / 2; i = np.nonzero((t > 0) & (BB[:, 2] - BB[:, 0] < 3))[0]; i = i[bij(x[i], y[i], 85)]; h = np.zeros(len(i), 'i4')
        if l == 'vegetatieobject':
            r = ((hoogte.Y1 - y[i]) / 5).astype(int); c = (x[i] / 5).astype(int); o = np.argsort(r); g = np.zeros(len(i)); mx = np.full(len(i), -9999)
            for dr in (-1, 0, 1):
                for dc in (-1, 0, 1): mx[o] = np.maximum(mx[o], ds[np.clip(r[o] + dr, 0, hoogte.H - 1), np.clip(c[o] + dc, 0, hoogte.W - 1)])
            g[o] = dt[r[o], c[o]]; h = np.clip(np.rint((mx - g) / 10), 0, 255).astype('i4'); log('boomhoogte m p10/50/90', np.percentile(h / 10, [10, 50, 90]))
        for w, a, b, e, f in zip(per_vak(x[i], y[i]).tolist(), t[i].tolist(), x[i].tolist(), y[i].tolist(), h.tolist()): q[w].append((a, b, e, 0, f, 0))
        log(l, len(i))
    return L, q

# ---------- een vak ----------
def strook(cx, cy):
    es = sorted(WK['R'].get((cy - 300) * 300 + cx, ())); x0, y0 = cx * 1000, cy * 1000
    if not es: return None
    g = shapely.unary_union([shapely.simplify(shapely.linestrings(G.lijn(e)), 2).buffer(straal(e), quad_segs=2) for e in es]); g = shapely.intersection(shapely.simplify(g, 4), shapely.box(x0, y0, x0 + 1000, y0 + 1000)); g = shapely.transform(g, lambda q: np.rint(q * 100 / U) * U); g = shapely.make_valid(g); p = [q for q in shapely.get_parts(g) if shapely.get_type_id(q) == 3]
    if shapely.get_type_id(g) == 7: p = [r for q in shapely.get_parts(g) for r in shapely.get_parts(q) if shapely.get_type_id(r) == 3]
    return shapely.unary_union(p, grid_size=U) if p else None
def kruist(P, a0):
    """bogen die door het vereenvoudigen over een andere boog zijn gaan lopen"""
    n = len(P); a = np.repeat(np.arange(len(a0) - 1), np.diff(a0)); m = a[1:] == a[:-1]; i = np.nonzero(m)[0]; g = shapely.linestrings(np.stack([P[i], P[i + 1]], 1).astype('f8')); T = shapely.STRtree(g); p, q = T.query(g, predicate='crosses'); return np.unique(np.r_[a[i[p]], a[i[q]]])
def hoogtes(cx, cy, g):
    z = WK['dtm']; r0 = int((hoogte.Y1 - cy * 1000) / 5); c0 = cx * 200; rr = np.clip(np.arange(r0 - 201, r0 + 1), 0, hoogte.H - 1); cc = np.clip(np.arange(c0 - 1, c0 + 201), 0, hoogte.W - 1); a = np.asarray(z[rr[0]:rr[-1] + 1, cc[0]:cc[-1] + 1]).astype('f8')[::-1]   # rij 0 = zuid, 202 x 202 cellen van 5 m
    k = (a != 0).astype('i4'); s = a * k; som = lambda q: q[0:-1:2, 0:-1:2] + q[1::2, 0:-1:2] + q[0:-1:2, 1::2] + q[1::2, 1::2]; n = som(k); h = np.where(n > 0, som(s) / np.maximum(n, 1), np.nan) / 100
    x, y = np.meshgrid(np.arange(101) * 10. + cx * 1000, np.arange(101) * 10. + cy * 1000); m = shapely.intersects_xy(shapely.buffer(shapely.transform(g, lambda q: q / 100), 26, quad_segs=1), x, y); return h, m
HARD = np.zeros(256, bool); HARD[[K[k] for k in ('zoab', 'asfalt', 'steen', 'klinker', 'beton', 'drempel', 'drempelsteen', 'busbaan', 'fietsrood', 'fietstegel', 'fietsbeton', 'tegel', 'stoepsteen', 'stoepasfalt', 'parkeer', 'parkeerklinker', 'parkeerasfalt', 'inrit', 'inritasfalt', 'eilandsteen', 'eilandbeton', 'spoor', 'overweg', 'vliegveld')]] = True
WEG = np.zeros(256, bool); WEG[[K[k] for k in ('zoab', 'asfalt', 'steen', 'klinker', 'beton', 'drempel', 'drempelsteen', 'busbaan', 'eilandsteen', 'eilandbeton')]] = True
def ruim(l, r): return np.where(WEG[l] | WEG[r], 3.5, np.where(HARD[l] | HARD[r], 7., 22.))   # cm: wegranden precies, natuur ruimer
def poly(g):
    """alleen de vlakken: losse lijnen en punten die bij het knippen ontstaan vallen weg"""
    p = shapely.get_parts(np.atleast_1d(g)); p = np.concatenate([shapely.get_parts(q) if shapely.get_type_id(q) in (6, 7) else [q] for q in p]) if len(p) else p; p = [q for q in p if shapely.get_type_id(q) == 3 and not shapely.is_empty(q)]
    return shapely.multipolygons(p) if len(p) > 1 else p[0] if p else shapely.Polygon()
def vier(v):
    """losse vierhoeken (ook gedraaide in scherpe bochten) op hele centimeters"""
    q = shapely.set_precision(shapely.convex_hull(np.concatenate(v)), 1.); return q[(shapely.get_type_id(q) == 3) & ~shapely.is_empty(q)]
def aanvullen(D, cx, cy, g):
    """nieuwe wegen die nog niet als verharding op de officiele kaart staan: hun asfalt eroverheen leggen"""
    x0, y0 = cx * 1000, cy * 1000; groep = {K['zoab']: [], K['asfalt']: []}
    for e in WK['R'].get((cy - 300) * 300 + cx, ()):
        a, b = G.first[e], G.first[e + 1]; X, Y = G.X[a:b], G.Y[a:b]
        if X.max() < x0 - 30 or X.min() > x0 + 1030 or Y.max() < y0 - 30 or Y.min() > y0 + 1030: continue
        ok = (G.brug[a:b] == 0) & (G.niv[a:b] <= 0); B_ = G.band(e); n = b - a; q = ok[:-1] & ok[1:]; i = np.nonzero(q)[0]
        if not len(i): continue
        R_, L_ = B_[:n], B_[n:][::-1]; v = np.stack([R_[i], R_[i + 1], L_[i + 1], L_[i], R_[i]], 1); groep[K['zoab'] if G.cls[e] == 0 else K['asfalt']].append(shapely.polygons(v * 100))
    hard = [D[k] for k in D if HARD[k]]; hard = poly(shapely.unary_union(hard, grid_size=1.)) if hard else None; m2 = 0.
    for k, v in groep.items():
        if not v: continue
        q = vier(v); M = poly(shapely.intersection(poly(shapely.unary_union(q, grid_size=1.)), g, grid_size=1.))
        if hard is not None: M = poly(shapely.difference(M, hard, grid_size=1.))
        M = poly(shapely.intersection(poly(shapely.buffer(poly(shapely.buffer(M, -35, quad_segs=2)), 37, quad_segs=2)), M, grid_size=1.)); M = poly([p for p in shapely.get_parts(M) if shapely.area(p) > 15000] or [shapely.Polygon()])
        if shapely.is_empty(M): continue
        m2 += shapely.area(M) / 1e4; hard = M if hard is None else poly(shapely.unary_union([hard, M], grid_size=1.))
        for j in list(D):
            if not HARD[j]: D[j] = poly(shapely.difference(poly(D[j]), M, grid_size=1.))
        D[k] = poly(shapely.unary_union([poly(D[k]), M], grid_size=1.)) if k in D else M
    return D, m2
GAT = 48; GRAS = K['gras']
def tunnels(D, cx, cy, g):
    """waar een tunnelbuis boven het maaiveld uitkomt (tunnelmond, landtunnel) hoort een gat in de grond; ligt de grond er overheen, dan geen wegdek maar gras"""
    x0, y0 = cx * 1000, cy * 1000; gat = []; over = []; z = WK['dtm']
    for e in WK['R'].get((cy - 300) * 300 + cx, ()):
        a, b = G.first[e], G.first[e + 1]; f = G.brug[a:b] == 2
        if not f.any(): continue
        X, Y = G.X[a:b], G.Y[a:b]
        if X.max() < x0 - 40 or X.min() > x0 + 1040 or Y.max() < y0 - 40 or Y.min() > y0 + 1040: continue
        S_ = G.S[a:b]; TX, TY = G.TX[a:b], G.TY[a:b]; lo, hi = G.U[a:b, 4] - .35, G.U[a:b, 5] + .35
        # langs de as om de 2 m: hoogte van het dak tegenover de grond erboven
        s = np.arange(0., S_[-1] + .01, 2.); i = np.clip(np.searchsorted(S_, s, 'right') - 1, 0, b - a - 2); w = np.clip((s - S_[i]) / np.maximum(S_[i + 1] - S_[i], 1e-6), 0, 1); m = lambda v: v[i] * (1 - w) + v[i + 1] * w
        x, y, zz, tx, ty, l, h = m(X), m(Y), m(G.Z[a:b]), m(TX), m(TY), m(lo), m(hi); buis = f[i] & (f[i + 1] | (w < .5)); r_ = np.clip(((hoogte.Y1 - y) / 5).astype(int), 0, hoogte.H - 1); c_ = np.clip((x / 5).astype(int), 0, hoogte.W - 1); q = z[r_, c_]; gr = np.where(q != 0, q / 100., np.nan)
        bloot = buis & np.where(np.isfinite(gr), zz + 6.4 > gr, zz > -4.); mond = np.zeros(len(s), bool)
        for j in np.nonzero(np.diff(buis.astype('i1')))[0]: mond[max(0, j - 6):j + 8] = True
        for eind, p in ((0, 0), (1, len(s) - 1)):                  # begin of eind van de weg is de mond als de aansluitende weg geen tunnel is
            if buis[p] and any(not (G.brug[G.first[n]] == 2 if G.ab[n, 0] == G.ab[e, eind] else G.brug[G.first[n + 1] - 1] == 2) for n in WK['AAN'].get(int(G.ab[e, eind]), ()) if n != e): mond[max(0, p - 7):p + 8] = True
        for keus, lijst_ in ((buis & (bloot | mond), gat), (buis & ~(bloot | mond), over)):
            k = np.nonzero(keus)[0]
            for d in np.split(k, np.nonzero(np.diff(k) > 1)[0] + 1):
                if len(d) < 2: continue
                R_ = np.column_stack([x[d] + ty[d] * h[d], y[d] - tx[d] * h[d]]); L_ = np.column_stack([x[d] + ty[d] * l[d], y[d] - tx[d] * l[d]]); v = np.stack([R_[:-1], R_[1:], L_[1:], L_[:-1], R_[:-1]], 1); lijst_.append(shapely.polygons(v * 100))
    def eruit(M, zacht):
        for j in list(D):
            if zacht or HARD[j]: D[j] = poly(shapely.difference(poly(D[j]), M, grid_size=1.))
    if over:
        M = poly(shapely.intersection(poly(shapely.unary_union(vier(over), grid_size=1.)), g, grid_size=1.)); H_ = [poly(D[j]) for j in D if HARD[j]]
        if H_ and not shapely.is_empty(M):
            M2 = poly(shapely.intersection(poly(shapely.unary_union(H_, grid_size=1.)), M, grid_size=1.)); eruit(M2, False); D[GRAS] = poly(shapely.unary_union([poly(D[GRAS]), M2], grid_size=1.)) if GRAS in D else M2
    if gat:
        M = poly(shapely.intersection(poly(shapely.unary_union(vier(gat), grid_size=1.)), g, grid_size=1.))
        if not shapely.is_empty(M): eruit(M, True); D[GAT] = M
    return D
def vak(c):
    try: return vak_(c)
    except shapely.errors.GEOSException as f: print('vak', c, 'gaat mis:', str(f)[:120], flush=True); return c, None
def vak_(c):
    cx, cy = c; g = strook(cx, cy)
    if g is None or shapely.is_empty(g): return c, None
    Gm, C, W = V.objecten(cx, cy, lambda h: h == 0, V.LAGEN); uit = b''; x0, y0 = cx * V.KM, cy * V.KM
    C = np.where(np.isin(W, PAND), K['erf'], C).astype('u1')   # gebouwen staan er los op
    if len(Gm):
        D, _ = aanvullen(V.vereen(Gm, C, g), cx, cy, g); D = {k: v for k, v in tunnels(D, cx, cy, g).items() if not shapely.is_empty(v)}; kl = V.bogen(D, g, True); P, a0, l, r = V.rijg(*kl, x0, y0, ruim); P = np.rint(P / U).astype('i8'); fout = 0
        for tol in (1., 0.):
            k = kruist(P, a0)
            if not len(k): break
            P0, b0, _, _ = V.rijg(*kl, x0, y0, tol); P0 = np.rint(P0 / U).astype('i8'); st = np.concatenate([P0[b0[i]:b0[i + 1]] if i in set(k.tolist()) else P[a0[i]:a0[i + 1]] for i in range(len(l))]); a0 = np.r_[0, np.cumsum([(b0[i + 1] - b0[i]) if i in set(k.tolist()) else (a0[i + 1] - a0[i]) for i in range(len(l))])]; P = st
        else: fout = len(kruist(P, a0))
        uit += deel(b'A', bochten(P, a0, l, r))
        # waterpeil
        w = V.L['waterdeel']; wi = w.in_(cx, cy); wi = wi[w.h[wi] == 0]; lab = []
        for i in wi.tolist():
            if not np.isfinite(WK['peil'][i]): continue
            e = [w.P[w.RL[q]:w.RL[q + 1]] for q in range(w.R0[i], w.R0[i + 1]) if w.RK[q] == 1 and w.RL[q + 1] - w.RL[q] > 3]
            for ring in e:
                q = shapely.intersection(shapely.make_valid(shapely.Polygon(ring)), g)
                for d in shapely.get_parts(q):
                    if shapely.get_type_id(d) != 3 or shapely.area(d) < 20000: continue
                    p = shapely.point_on_surface(d); lab.append((round((p.x - x0) / U), round((p.y - y0) / U), round(float(WK['peil'][i]) * 20)))
        if lab: q = np.array(lab, 'i8'); uit += deel(b'W', vi([len(q)]) + lijst(q[:, :2], np.arange(len(q) + 1)) + vi(q[:, 2]))
    h, m = hoogtes(cx, cy, g); m &= np.isfinite(h); v = np.where(m, np.rint(np.nan_to_num(h) * 100 / 5), 0).astype('i8'); f = v[m]; uit += deel(b'H', np.packbits(m.ravel()).tobytes() + vi(np.diff(f, prepend=0)))
    vk = (cy - 300) * 300 + cx; L = WK['L'].get(vk, []); Pn = WK['P'].get(vk, [])
    if L:
        L = sorted(L, key=lambda q: q[0]); a0 = np.r_[0, np.cumsum([len(q[1]) for q in L])]; Q = np.concatenate([q[1] for q in L]); mz = [q[2] for q in L if q[2] is not None]; z = np.concatenate(mz) if mz else np.zeros(0, 'i8'); uit += deel(b'L', vi([len(L)]) + bytes(q[0] for q in L) + bytes(q[3] for q in L) + vi(np.diff(a0)) + lijst(Q, a0) + vi(np.diff(z, prepend=0)))
    if Pn:
        Pn = sorted(Pn, key=lambda q: (q[0], q[1])); q = np.array(Pn, 'f8'); X = np.rint((q[:, 1:3] - (cx * 1000, cy * 1000)) * 100 / U).astype('i8'); s = q[:, 0] >= 20; uit += deel(b'P', vi([len(q)]) + q[:, 0].astype('u1').tobytes() + q[:, 3].astype('u1').tobytes() + q[:, 4].astype('u1').tobytes() + lijst(X, np.arange(len(q) + 1)) + vi(np.diff(q[s, 5].astype('i8'), prepend=0)))
    d = zlib.compressobj(9, zlib.DEFLATED, -15); return c, d.compress(uit) + d.flush()

def schrijf(R, naar=UIT):
    os.makedirs(naar, exist_ok=True); per = collections.defaultdict(dict)
    for (cx, cy), b in R:
        if b: per[(cx // 10, (cy - 300) // 10)][(cy - 300) % 10 * 10 + cx % 10] = b
    tot = 0
    for (rx, ry), D in per.items():
        T = np.zeros((100, 2), 'u4'); o = 808; body = []
        for k in range(100):
            if k in D: T[k] = o, len(D[k]); o += len(D[k]); body.append(D[k])
        open(f'{naar}{rx}_{ry}.bin', 'wb').write(struct.pack('<II', 0x314B4156, len(D)) + T.tobytes() + b''.join(body)); tot += o
    return len(per), tot
def lees_oud(naar=UIT):
    """bestaande bestanden terug naar {(cx, cy): bytes}"""
    uit = {}
    for f in os.listdir(naar):
        b = open(naar + f, 'rb').read(); rx, ry = map(int, f[:-4].split('_')); T = np.frombuffer(b, 'u4', 200, 8).reshape(100, 2)
        for k in np.nonzero(T[:, 1])[0]: uit[(rx * 10 + int(k) % 10, ry * 10 + 300 + int(k) // 10)] = b[T[k, 0]:T[k, 0] + T[k, 1]]
    return uit
if __name__ == '__main__':
    V.laden(); log('kaartlagen'); WK['R'] = randen(); WK['dtm'] = hoogte.open_('dtm'); WK['peil'] = peil(); log('waterpeil m p5/50/95', np.nanpercentile(WK['peil'], [5, 50, 95]).round(2)); WK['L'], WK['P'] = lijnen(); WK['AAN'] = collections.defaultdict(list); [WK['AAN'][int(k)].append(e) for e in range(G.E) for k in G.ab[e]]; bij = sys.argv[1:2] == ['bij']; arg = [tuple(map(int, a.split(','))) for a in (open(sys.argv[2]).read().split() if bij else sys.argv[1:])]; D = arg or sorted(((v % 300, v // 300 + 300) for v in WK['R']), key=lambda c: (c[1] // 5, c[0]))
    if bij:                                                       # pak.py bij <lijst.txt>: alleen deze vakken ("cx,cy" per regel) opnieuw, de rest blijft
        O = lees_oud(); log('bestaande vakken', len(O))
        with Pool(4) as p:
            for c, b in p.imap_unordered(vak, D, chunksize=2): O[c] = b
        log('bijgewerkt', len(D), 'bestanden, bytes', schrijf(O.items()))
    elif arg:
        r = []
        for c in D: t = time.time(); r.append(vak(c)); log(c, 'KB', len(r[-1][1] or b'') / 1024, '%.1fs' % (time.time() - t))
        print(schrijf(r, TMP + 'v/'))
    else:
        r = []; n = 0
        with Pool(4) as p:
            for q in p.imap_unordered(vak, D, chunksize=8):
                r.append(q); n += 1
                if n % 2000 == 0: log(n, 'van', len(D), 'MB', sum(len(b or b'') for _, b in r) / 1e6)
        log('bestanden, bytes', schrijf(r))

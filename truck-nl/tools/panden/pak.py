"""Stap 4: de panden inpakken voor het spel (public/map/h/<x>_<y>.bin, 10 bij 10 km, 100 losse blokken van 1 km).

Per pand: hoekpunten van het dak, dakvlakken, en muren. Een muur is een rij bovenpunten met een klasse (voor, achter, zij, blind) en waar hij op staat: de grond of een lager dak.
Muren tussen twee huizen vallen weg. De voorkant volgt uit de officiële kaart (BGT): de kant waar de straat het dichtst bij is, per rij huizen gelijk.
Gebruik: python pak.py <ruw> <zicht> <gebruik.npz> <doelmap> [aantal processen] [gebied ...]   (WEG_SRC zoals bij tools/wegen)"""
import os, sys, json, time, zlib, struct
import numpy as np, numba as nb, shapely
from multiprocessing import Pool
H_ = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [H_, os.path.join(H_, '..', 'wegen')]
from zicht import laad
Q = 5                       # rooster in cm
MAR = 250
# soort pand; zelfde nummers in src/huis.js
SOORT = dict(schuur=0, huis=1, flat=2, bedrijf=3, kantoor=4, winkel=5, boerderij=6, kas=7, kerk=8, loods=9, school=10, parkeer=11)
VOOR, ACHTER, ZIJ, BLIND = 0, 1, 2, 3

# ---------- randen van dakvlakken tegen elkaar leggen ----------
@nb.njit(cache=True)
def paren(E, P, cel, c0, ci, cw, ch, uit, tol):
    """E (n,6): x0,y0,z0,x1,y1,z1 (roosterstappen, z absoluut); P: pand per rand. Zoekt per rand de randen die ertegenaan liggen: (rand, t0, t1, zb0, zb1, ander pand)"""
    k = 0; n = len(E)
    for i in range(n):
        x0, y0, z0, x1, y1, z1 = E[i]; dx, dy = x1 - x0, y1 - y0; L = np.hypot(dx, dy)
        if L < .5: continue
        ux, uy = dx / L, dy / L; a0, a1 = int(min(x0, x1) - tol) // cel, int(max(x0, x1) + tol) // cel; b0, b1 = int(min(y0, y1) - tol) // cel, int(max(y0, y1) + tol) // cel; al = nb.typed.List.empty_list(nb.int64)
        for b in range(max(0, b0), min(ch - 1, b1) + 1):
            for a in range(max(0, a0), min(cw - 1, a1) + 1):
                for q in range(c0[b * cw + a], c0[b * cw + a + 1]):
                    j = ci[q]
                    if j == i: continue
                    X0, Y0, Z0, X1, Y1, Z1 = E[j]; ex, ey = X1 - X0, Y1 - Y0; M = np.hypot(ex, ey)
                    if M < .5 or (ex * ux + ey * uy) / M > -.996: continue
                    s0 = (X1 - x0) * ux + (Y1 - y0) * uy; s1 = (X0 - x0) * ux + (Y0 - y0) * uy; lo, hi = max(0., s0), min(L, s1)
                    if hi - lo < min(4., .4 * L): continue
                    d0 = abs((X1 - x0) * uy - (Y1 - y0) * ux); d1 = abs((X0 - x0) * uy - (Y0 - y0) * ux)
                    if max(d0, d1) > (tol if P[i] != P[j] else 2.1): continue
                    if j in al: continue
                    al.append(j); w0 = (lo - s0) / max(1e-6, s1 - s0); w1 = (hi - s0) / max(1e-6, s1 - s0)
                    if k < len(uit): uit[k, 0] = i; uit[k, 1] = lo / L; uit[k, 2] = hi / L; uit[k, 3] = Z1 + (Z0 - Z1) * w0; uit[k, 4] = Z1 + (Z0 - Z1) * w1; uit[k, 5] = P[j]
                    k += 1
    return k

def raster(E, cel):
    w, h = int(E[:, [0, 3]].max()) // cel + 2, int(E[:, [1, 4]].max()) // cel + 2; a = np.stack([np.minimum(E[:, 0], E[:, 3]), np.maximum(E[:, 0], E[:, 3])], 1).astype('i8') // cel; b = np.stack([np.minimum(E[:, 1], E[:, 4]), np.maximum(E[:, 1], E[:, 4])], 1).astype('i8') // cel
    nx, ny = a[:, 1] - a[:, 0] + 1, b[:, 1] - b[:, 0] + 1; t = nx * ny; i = np.repeat(np.arange(len(E)), t); k = np.arange(len(i)) - np.repeat(np.cumsum(t) - t, t); c = (b[i, 0] + k // nx[i]) * w + a[i, 0] + k % nx[i]; o = np.argsort(c, kind='stable'); return np.searchsorted(c[o], np.arange(w * h + 1)), i[o], w, h

# ---------- dakvlakken opschonen ----------
def opp(p): x, y = p[:, 0], p[:, 1]; return .5 * float(np.dot(x, np.roll(y, -1)) - np.dot(np.roll(x, -1), y))
def vlakdoor(p):
    """vlak door een ring (Newell): z = a x + b y + c"""
    q = np.roll(p, -1, 0); nx = float(((p[:, 1] - q[:, 1]) * (p[:, 2] + q[:, 2])).sum()); ny = float(((p[:, 2] - q[:, 2]) * (p[:, 0] + q[:, 0])).sum()); nz = float(((p[:, 0] - q[:, 0]) * (p[:, 1] + q[:, 1])).sum()); m = p.mean(0)
    if abs(nz) < 1e-6 or max(abs(nx), abs(ny)) > 9 * abs(nz): return 0., 0., float(m[2])
    a, b = -nx / nz, -ny / nz; return a, b, float(m[2] - a * m[0] - b * m[1])

def schoon(ringen, ver):
    """ringen van één pand: lijst van (vlak, gat, punten (n,3) in roosterstappen); ver = afstand (m) waarop het pand hooguit te zien is.
    Geeft vlakken [(buitenring, [gaten])], tegen de klok in, met minder punten en zonder heel kleine vlakjes."""
    V = {}
    for f, g, p in ringen:
        p = p[np.any(p[:, :2] != np.roll(p[:, :2], 1, 0), 1)]
        if len(p) < 3: continue
        A = opp(p)
        if g: (V[f][2].append((p, A)) if f in V and abs(A) >= 200 else None)
        elif abs(A) >= 60: V[f] = [p, A, []]             # 60 stapjes = 0,15 m2
    F = list(V.values())
    if len(F) > 1 or F and len(F[0][0]) > 4:
        G = eenvoudig(F, ver) if ver > 70 else None
        if G is None:
            A = sum(abs(a) for _, a, _ in F) / 400; G, meest = samen(F, ver), 30 + 3.5 * A ** .5
            for k in range(3):          # nooit veel meer punten dan nodig voor een pand van deze omvang
                if sum(len(p) + sum(len(q) for q, _ in g) for p, _, g in G) <= meest: break
                ver = 60 + 35 * k; G = samen(F, ver)
        F = G
    return [(p if A > 0 else p[::-1], [q if B < 0 else q[::-1] for q, B in G]) for p, A, G in F if len(p) >= 3]

def eenvoudig(F, ver):
    """een pand dat nooit dichtbij te zien is: alleen het hoofdgebouw, met rechte hoeken en een zadeldak of plat dak"""
    try:
        zt = [float(p[:, 2].mean()) for p, _, _ in F]; zm = max(float(p[:, 2].max()) for p, _, _ in F); lo = min(float(p[:, 2].min()) for p, _, _ in F); a = np.array([abs(A) for _, A, _ in F]); vl = [vlakdoor(p) for p, _, _ in F]; st = np.array([np.hypot(v[0], v[1]) for v in vl])
        hoog = [i for i in range(len(F)) if zt[i] > lo + .38 * (zm - lo)] if zm - lo > 50 else list(range(len(F)))
        if a[hoog].sum() < .3 * a.sum(): hoog = list(range(len(F)))
        P = [shapely.Polygon(F[i][0][:, :2].astype('f8'), [q[:, :2].astype('f8') for q, _ in F[i][2]]) for i in hoog]; U = shapely.union_all([q if shapely.is_valid(q) else shapely.buffer(q, 0) for q in P]); r = min(60., 14 + ver * .09); b = lambda g, d: shapely.buffer(g, d, join_style='mitre', mitre_limit=4)
        U = b(b(b(U, r), -2 * r), r); D = [q for q in shapely.get_parts(U) if q.geom_type == 'Polygon' and shapely.area(q) > 1500]
        if not D: return []
        sch = np.array([i for i in hoog if st[i] > .2 and st[i] < 3]); schuin = len(sch) and a[sch].sum() > .45 * a[hoog].sum(); uit = []
        for q in D:
            q = shapely.simplify(shapely.Polygon(q.exterior, [h for h in q.interiors if shapely.area(shapely.Polygon(h)) > 12000]), r * .45); m = shapely.oriented_envelope(q)
            if m.geom_type != 'Polygon': continue
            recht_ = shapely.area(q) > .8 * shapely.area(m); H = float(np.average([zt[i] for i in hoog], weights=a[hoog]))
            if schuin and not recht_: return None       # een hoekig huis met een schuin dak: de echte vorm houden
            if recht_ and schuin:
                c = shapely.get_coordinates(m.exterior)[:4]; n = np.average([[vl[i][0] / st[i] * np.sign(vl[i][0] * .371 + vl[i][1] * .928), vl[i][1] / st[i] * np.sign(vl[i][0] * .371 + vl[i][1] * .928)] for i in sch], axis=0, weights=a[sch]); e = c[1] - c[0]; e2 = c[2] - c[1]
                if abs(e @ n) / np.hypot(*e) > abs(e2 @ n) / np.hypot(*e2): c = np.roll(c, -1, 0)          # c0-c1 loopt langs de nok
                goot = float(np.average([F[i][0][:, 2].min() for i in sch], weights=a[sch])); nok = float(np.average([F[i][0][:, 2].max() for i in sch], weights=a[sch])); m0, m1 = (c[1] + c[2]) / 2, (c[3] + c[0]) / 2; pt = lambda w, z: (round(w[0]), round(w[1]), round(z)); A_, B_, C_, D_, N0, N1 = pt(c[0], goot), pt(c[1], goot), pt(c[2], goot), pt(c[3], goot), pt(m0, nok), pt(m1, nok)
                for f in ([A_, B_, N0, N1], [C_, D_, N1, N0]): f = np.array(f, 'i8'); uit.append([f, opp(f), []])
                continue
            c = shapely.get_coordinates((m if shapely.area(q) > .9 * shapely.area(m) else q).exterior)[:-1]; f = np.c_[np.round(c), np.full(len(c), round(H))].astype('i8'); G = []
            if shapely.area(q) <= .9 * shapely.area(m): G = [(lambda g: (g, opp(g)))(np.c_[np.round(shapely.get_coordinates(h)[:-1]), np.full(len(h.coords) - 1, round(H))].astype('i8')) for h in q.interiors]
            uit.append([f, opp(f), G])
        return uit or None
    except Exception as e: return None

def dunner(R, vlak, tol, kort):
    """R: ringen (vlak, gat, [[x, y], ...]). Punten die bijna samenvallen worden één punt, punten op een rechte lijn vallen weg, maar alleen als dat voor alle vlakken klopt die het punt delen.
    Geeft (vlak, gat, [[x, y, z], ...]); de hoogte van een gedeeld punt is voor alle vlakken gelijk."""
    naam = {}; gez = {}
    for _, _, r in R:
        for x, y in r:
            if (x, y) in naam: continue
            for dx, dy in ((0, 0), (1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (-1, -1), (1, -1), (-1, 1)):
                if (x + dx, y + dy) in gez: naam[x, y] = (x + dx, y + dy); break
            else: gez[x, y] = 1; naam[x, y] = (x, y)
    def net(r): return [v for i, v in enumerate(r) if v != r[i - 1]]
    L = [[f, g, net([naam[x, y] for x, y in r])] for f, g, r in R]
    for ronde in range(3):          # korte stukjes: het tweede punt schuift naar het eerste
        weg = {}
        for f, g, r in L:
            for i, v in enumerate(r):
                w = r[i - 1]
                if v not in weg and w not in weg and v not in weg.values() and v != w and abs(v[0] - w[0]) + abs(v[1] - w[1]) < kort * 1.3 and (v[0] - w[0]) ** 2 + (v[1] - w[1]) ** 2 < kort * kort: weg[v] = w
        if not weg: break
        for q in L: q[2] = net([weg.get(v, v) for v in q[2]])
    oud = {}
    for ronde in range(12):         # punten op een rechte lijn
        waar = {}
        for k, (f, g, r) in enumerate(L):
            for i, v in enumerate(r): waar.setdefault(v, []).append((k, i))
        dicht = set(); weg = set()
        for v, W in waar.items():
            goed = True; bu = []
            for k, i in W:
                r = L[k][2]; a, b = r[i - 1], r[(i + 1) % len(r)]
                if len(r) < 4 or a in weg or b in weg: goed = False; break
                dx, dy = b[0] - a[0], b[1] - a[1]; l = (dx * dx + dy * dy) ** .5
                if l < 1 or (v[0] - a[0]) * dx + (v[1] - a[1]) * dy < 0 or (b[0] - v[0]) * dx + (b[1] - v[1]) * dy < 0: goed = False; break
                for q in [v] + oud.get((a, v), oud.get((v, a), [])) + oud.get((v, b), oud.get((b, v), [])):
                    if abs((q[0] - a[0]) * dy - (q[1] - a[1]) * dx) > tol * l: goed = False; break
                if not goed: break
                bu.append((a, b))
            if goed:
                weg.add(v)
                for a, b in bu: oud[a, b] = [v] + oud.get((a, v), oud.get((v, a), [])) + oud.get((v, b), oud.get((b, v), []))
        if not weg: break
        for q in L: q[2] = [v for v in q[2] if v not in weg]
    for ronde in range(6):          # punten waar de lijn bijna op zichzelf terugloopt: anders blijft er een losse, flinterdunne muur over
        weg = set()
        for f, g, r in L:
            for i, v in enumerate(r):
                a, b = r[i - 1], r[(i + 1) % len(r)]; ax, ay, bx, by = a[0] - v[0], a[1] - v[1], b[0] - v[0], b[1] - v[1]; l = ((ax * ax + ay * ay) * (bx * bx + by * by)) ** .5
                if l < 1 or (ax * bx + ay * by) / l > .987: weg.add(v)
        if not weg: break
        for q in L: q[2] = net([v for v in q[2] if v not in weg]) if len(q[2]) > 3 else q[2]
    H = {}
    for f, g, r in L:
        a, b, c = vlak[f]
        for v in r: H.setdefault(v, []).append((v[0] * a + v[1] * b + c, f))
    Z = {}
    for v, l in H.items():
        l.sort(); s = [l[0]]
        for q in l[1:] + [(1e9, 0)]:
            if q[0] - s[-1][0] > 10: m = round(sum(x[0] for x in s) / len(s)); Z.update({(v, x[1]): m for x in s}); s = []
            s.append(q)
    return [(f, g, [(v[0], v[1], Z[v, f]) for v in r]) for f, g, r in L if len(r) >= 3]

def samen(F, ver):
    """vlakken die in elkaars verlengde liggen (plat of schuin) worden één vlak, en kleine knikjes in de omtrek gaan eruit (buren houden dezelfde rand)"""
    try:
        P = [shapely.Polygon(p[:, :2].astype('f8'), [q[:, :2].astype('f8') for q, _ in G]) for p, _, G in F]; ok = shapely.is_valid(P); P = [q if o else shapely.buffer(q, 0) for q, o in zip(P, ok)]; vlak = [vlakdoor(p) for p, _, _ in F]; n = len(F); ouder = list(range(n)); fijn = max(0., ver - 30.); dz = 8 + fijn * .06; klein = 240 + fijn * 22; mid = [p.mean(0) for p, _, _ in F]; B = np.array([[*p.min(0)[:2], *p.max(0)[:2]] for p, _, _ in F])
        def w(i):
            while ouder[i] != i: ouder[i] = ouder[ouder[i]]; i = ouder[i]
            return i
        for i in range(n - 1):
            k = np.nonzero((B[i + 1:, 0] <= B[i, 2] + 1) & (B[i + 1:, 2] >= B[i, 0] - 1) & (B[i + 1:, 1] <= B[i, 3] + 1) & (B[i + 1:, 3] >= B[i, 1] - 1))[0] + i + 1; a, b, c = vlak[i]
            for j in k:
                a2, b2, c2 = vlak[j]
                if abs(a - a2) + abs(b - b2) > .11 or w(i) == w(j): continue
                m = (mid[i] + mid[j]) / 2
                if abs(a * m[0] + b * m[1] + c - a2 * m[0] - b2 * m[1] - c2) > dz: continue
                if shapely.distance(P[i], P[j]) < 2.5 and shapely.length(shapely.intersection(shapely.buffer(P[i], 1.5, join_style='mitre'), P[j].boundary)) > 12: ouder[w(i)] = w(j)
        gr = {}
        for i in range(n): gr.setdefault(w(i), []).append(i)
        P2, Z2 = [], []
        for g in gr.values():
            if len(g) == 1: q, z = P[g[0]], vlak[g[0]]
            else:
                a = np.array([shapely.area(P[i]) for i in g]); v = np.array([vlak[i] for i in g]); a /= a.sum(); z = [float((a * v[:, 0]).sum()), float((a * v[:, 1]).sum()), 0.]; z[2] = float(sum(ai * (mid[i][2] - z[0] * mid[i][0] - z[1] * mid[i][1]) for ai, i in zip(a, g)))
                q = shapely.set_precision(shapely.union_all([P[i] for i in g]), 1.)
            for d in [q] if q.geom_type == 'Polygon' else shapely.get_parts(q):
                if d.geom_type == 'Polygon' and shapely.area(d) >= klein: P2.append(d); Z2.append(z)
        if not P2: return []
        R = []
        for f, (d, z) in enumerate(zip(P2, Z2)):
            for g, r in enumerate([d.exterior, *[h for h in d.interiors if shapely.area(shapely.polygons(h)) >= klein]]): R.append((f, g > 0, np.round(shapely.get_coordinates(r)[:-1]).astype('i8').tolist()))
        V = {}
        for f, g, r in dunner(R, Z2, 2.3 + fijn * .05, 3 + fijn * .15):
            r = np.array(r); A = opp(r)
            om = np.hypot(*(np.roll(r[:, :2], -1, 0) - r[:, :2]).T).sum()
            if not g and abs(A) >= 60 and abs(A) > om * 3.2: V[f] = [r, A, []]
            elif g and f in V and abs(A) >= 200: V[f][2].append((r, A))
        U = list(V.values())
        return U
    except Exception as e: return F

# ---------- straatkant ----------
@nb.njit(cache=True)
def vulvak(R, w, h, ox, oy, r0, r1, RL, P, kl, m):
    xs = np.zeros(8192); y0 = 1 << 30; y1 = -(1 << 30)
    for i in range(RL[r0], RL[r1]): y0 = min(y0, P[i, 1]); y1 = max(y1, P[i, 1])
    for j in range(max(0, int((y0 / 100. - oy) / m)), min(h - 1, int((y1 / 100. - oy) / m)) + 1):
        Y = (oy + (j + .5) * m) * 100; k = 0
        for r in range(r0, r1):
            s, t = RL[r], RL[r + 1]
            for i in range(s, t):
                u = i + 1 if i + 1 < t else s; ya, yb = P[i, 1], P[u, 1]
                if (ya <= Y) != (yb <= Y) and k < 8192: xs[k] = P[i, 0] + (Y - ya) / (yb - ya) * (P[u, 0] - P[i, 0]); k += 1
        v = np.sort(xs[:k])
        for q in range(0, k - 1, 2):
            for i in range(max(0, int(np.ceil((v[q] / 100. - ox) / m - .5))), min(w - 1, int(np.floor((v[q + 1] / 100. - ox) / m - .5))) + 1): R[j, i] = kl
@nb.njit(cache=True)
def tast(R, w, h, m, X, Y, NX, NY, uit):
    """vanaf het midden van een muur naar buiten: hoe ver is het naar de stoep, naar de rijbaan, en naar het volgende pand?"""
    for i in range(len(X)):
        st = rb = pd = 99.
        for k in range(1, 90):
            d = k * .5; a, b = int((X[i] + NX[i] * d) / m), int((Y[i] + NY[i] * d) / m)
            if a < 0 or b < 0 or a >= w or b >= h: break
            c = R[b, a]
            if c == 9:
                if d > 1.1: pd = d; break
            elif c == 1 and st > 98: st = d
            elif c == 2 and rb > 98: rb = d; break
        uit[i, 0] = st; uit[i, 1] = rb; uit[i, 2] = pd

def soorten(d, geb):
    """soort pand uit het gebruik volgens de BAG, het bouwjaar en de vorm"""
    n = len(d['bid']); i = np.searchsorted(geb['pand'], d['bid']); i = np.minimum(i, len(geb['pand']) - 1); ja = geb['pand'][i] == d['bid']; T = np.where(ja[:, None], geb['tel'][i], 0).astype('i4'); w, wi, ka, ind, bij, ond, zor, spo, log, cel, ov = T.T; tot = T.sum(1); A = d['opp']; h = d['hoog']; j = d['jaar']; s = np.full(n, SOORT['schuur'], 'u1'); lg = d['lagen']; oud = (d['dak'] == 3) & (j < 1965); boer = oud & (h < 15) & (A < 1800)
    leeg = tot == 0; s[leeg & (A >= 70)] = SOORT['loods']; s[leeg & (A > 160) & (j < 1940) & boer] = SOORT['boerderij']; hw = w > 0; s[hw] = SOORT['huis']; s[hw & (w >= 4) & ((lg >= 3) | (h > 8.5)) & (w * 1. / np.maximum(1, lg) > .9)] = SOORT['flat']; s[hw & (w <= 2) & (A > 260) & boer] = SOORT['boerderij']
    nw = ~hw & ~leeg; s[nw & (ov >= tot * .5) & (A < 60)] = SOORT['schuur']; s[nw & (ov >= tot * .5) & (A >= 60)] = SOORT['loods']; s[nw & (ind > 0)] = SOORT['bedrijf']; s[nw & (ka > ind)] = SOORT['kantoor']; s[nw & (ka > 0) & (ka >= ind * .5) & (h > 11)] = SOORT['kantoor']; s[nw & (ond > 0)] = SOORT['school']; s[nw & (zor > 0) & (zor >= ka)] = SOORT['school']; s[nw & (log > 0)] = SOORT['kantoor']; s[nw & (spo > 0)] = SOORT['bedrijf']; s[nw & (bij > 0) & (bij >= ka)] = SOORT['school']; s[nw & (bij > 0) & (h > 11) & oud] = SOORT['kerk']
    s[oud & (w <= 4) & ((bij > 0) & (h > 13) | (h > 22) & (A > 250) | leeg & (h > 17) & (A > 120))] = SOORT['kerk'] # ook als er iemand woont of het een andere bestemming heeft
    wk = (wi > 0) & ((~hw) | (wi * 6 >= w)); s[wk] = SOORT['winkel']; s[wk & (A > 1400) & ~hw] = SOORT['bedrijf']; s[d['glas'] > 0] = SOORT['kas']; s[nw & (ov > 0) & (A > 900) & (lg >= 3) & (ind + ka + bij == 0)] = SOORT['parkeer']; won = np.minimum(w, 250); return s, won, wi

def gebied(a):
    ruw, zicht, geb, doel, rx, ry = a; import bron; t0 = time.time(); x0, y0 = rx * 10000, 300000 + ry * 10000; ox, oy = x0 - MAR, y0 - MAR; d = laad(ruw, ox, oy, x0 + 10000 + MAR, y0 + 10000 + MAR); f = f'{zicht}/zicht_{rx}_{ry}.npz'
    if d is None or not d['in'].any(): return rx, ry, 0
    z = np.load(f); n = len(d['bid']); o = np.argsort(z['bid']); i = np.searchsorted(z['bid'][o], d['bid']); i = np.minimum(i, max(0, len(o) - 1)); hoek, ver = [np.where(z['bid'][o][i] == d['bid'], z[k][o][i], 0) if len(o) else np.zeros(n) for k in ('hoek', 'ver')]
    c = d['mid']; binnen = d['in'] & (c[:, 0] >= x0) & (c[:, 0] < x0 + 10000) & (c[:, 1] >= y0) & (c[:, 1] < y0 + 10000)
    # rijen: panden die met een muur tegen elkaar staan, even oud en even hoog zijn en hetzelfde gebruik hebben, worden één blok
    G = {k: geb[k] for k in ('pand', 'tel', 'opp')} if isinstance(geb, dict) else dict(np.load(geb)); vst, pst, r0, rst, xyz, g = d['vst'], d['pst'], d['ring0'], d['rst'], d['xyz'], d['gst']; off = np.array([ox * 100, oy * 100, 0]); XQ = np.round((xyz - off) / Q).astype('i8')
    p0, p1 = pst[r0[rst[:-1]]], pst[r0[rst[1:]]]; top = np.zeros(n); ok = p1 > p0; top[ok] = np.maximum.reduceat(xyz[:, 2], np.minimum(p0, len(xyz) - 1))[ok] / 100; d['hoog'] = np.maximum(top - d['zg'], 0); s, won, wi = soorten(d, G)
    gx = np.round((d['gxy'] - off[:2]) / Q); ge = np.arange(len(gx)) + 1; e1 = g[1:][g[1:] > g[:-1]] - 1; ge[e1] = g[:-1][g[1:] > g[:-1]]; gp = np.repeat(np.arange(n), np.diff(g)); E = np.c_[gx, np.zeros(len(gx)), gx[ge], np.zeros(len(gx))]; k = d['in'][gp]; E, gp = E[k], gp[k]
    ouder = np.arange(n)
    def w(i):
        while ouder[i] != i: ouder[i] = ouder[ouder[i]]; i = ouder[i]
        return i
    c0, ci, cw, ch = raster(E, 200); uit = np.zeros((len(E) * 6, 6)); k = paren(E, gp, 200, c0, ci, cw, ch, uit, 4.); lang = {}
    for i, a0, a1, _, _, q in uit[:k]:
        b, q = int(gp[int(i)]), int(q)
        if b < q: l = np.hypot(*(E[int(i), 3:5] - E[int(i), :2])) * (a1 - a0) * Q / 100; lang[b, q] = lang.get((b, q), 0) + l
    for (b, q), l in lang.items():
        if s[b] == s[q] and s[b] not in (2, 8) and l > (3.5 if s[b] else 2) and abs(int(d['jaar'][b]) - int(d['jaar'][q])) <= 1 and abs(d['hoog'][b] - d['hoog'][q]) < 1.3 and abs(d['zg'][b] - d['zg'][q]) < .8 and binnen[b] == binnen[q]: ouder[w(b)] = w(q)
    rij = np.array([w(i) for i in range(n)]); LID = {}
    for b in np.nonzero(d['in'])[0]: LID.setdefault(rij[b], []).append(b)
    # dakvlakken per blok; de gegevens van het blok staan bij het eerste pand
    PAND = [None] * n; E, EP, aantal = [], [], np.zeros(n, 'i4')
    for h, L in LID.items():
        v_ = [ver[b] for b in L if ver[b] > 0]; ve = float(min(v_)) if v_ else 200.
        if len(L) > 1: a = d['opp'][L]; hoek[h] = hoek[L].max(); d['zg'][h] = np.median(d['zg'][L]); d['lagen'][h] = np.median(d['lagen'][L]); won[h] = min(250, won[L].astype(int).sum()); d['mid'][h] = d['mid'][L].mean(0); d['hoog'][h] = d['hoog'][L].max(); binnen[h] = binnen[L].any()
        if s[h] == 8 or d['hoog'][h] > 24: ve = min(ve, 40.)       # kerken en torens zie je van ver tegen de lucht: die houden hun echte vorm
        aantal[h] = len(L); F = schoon([(v, r > r0[v], XQ[pst[r]:pst[r + 1]]) for b in L for v in range(rst[b], rst[b + 1]) for r in range(r0[v], r0[v + 1])], ve); PAND[h] = F
        for p, H in F:
            for r in [p] + H: E.append(np.c_[r, np.roll(r, -1, 0)]); EP.append(np.full(len(r), h))
    if not E: return rx, ry, 0
    c = d['mid']; binnen &= (c[:, 0] >= x0) & (c[:, 0] < x0 + 10000) & (c[:, 1] >= y0) & (c[:, 1] < y0 + 10000); E = np.concatenate(E).astype('f8'); EP = np.concatenate(EP); c0, ci, cw, ch = raster(E, 200); uit = np.zeros((len(E) * 6, 6)); k = paren(E, EP, 200, c0, ci, cw, ch, uit, 6.); uit = uit[:k]; t1 = time.time()
    kop = np.zeros(n, bool); kop[list(LID)] = True; kies = binnen & kop & (hoek > 7.) & (d['hoog'] > 1.6) & np.array([bool(p) for p in PAND]) & ~((s == 0) & (ver > 75) & (aantal < 2))
    # per rand de stukken die een muur hebben: [t0, t1, onderkant 0, onderkant 1 of nan = grond]
    oi = uit[:, 0].astype('i8'); st = np.searchsorted(oi, np.arange(len(E) + 1)); M = [[] for _ in range(n)]; buiten = kop & ~binnen & (d['hoog'] > 1.6)
    for i in range(len(E)):
        b = EP[i]
        if not kies[b]: continue
        x0_, y0_, z0_, x1_, y1_, z1_ = E[i]
        if abs(x1_ - x0_) + abs(y1_ - y0_) < 1: continue
        S = [(0., 1., np.nan, np.nan, ZIJ)]
        for u in uit[st[i]:st[i + 1]]:
            _, a0, a1, b0, b1, p2 = u; p2 = int(p2)
            if p2 != b and not kies[p2] and not buiten[p2]: continue
            za, zb = z0_ + (z1_ - z0_) * a0, z0_ + (z1_ - z0_) * a1; lager = (za + zb) / 2 - (b0 + b1) / 2; N = []
            for t0_, t1_, g0, g1, kl in S:
                if a1 <= t0_ + .01 or a0 >= t1_ - .01 or kl < 0: N.append((t0_, t1_, g0, g1, kl)); continue
                if a0 > t0_ + .01: N.append((t0_, a0, g0, g0 if g0 != g0 else g0 + (g1 - g0) * (a0 - t0_) / (t1_ - t0_), kl))
                m0, m1 = max(a0, t0_), min(a1, t1_)
                if lager < 2.1 and p2 == b or lager < 6 and p2 != b: N.append((m0, m1, 0, 0, -1))
                elif g0 == g0 and g0 >= b0: N.append((m0, m1, g0, g1, kl))
                else: f0, f1 = (m0 - a0) / (a1 - a0), (m1 - a0) / (a1 - a0); N.append((m0, m1, min(za, b0 + (b1 - b0) * f0), min(zb, b0 + (b1 - b0) * f1), BLIND if p2 != b else ZIJ))
                if a1 < t1_ - .01: N.append((a1, t1_, g1 if g1 != g1 else g0 + (g1 - g0) * (a1 - t0_) / (t1_ - t0_), g1, kl))
            S = N
        for t0_, t1_, g0, g1, kl in S:
            if kl < 0 or t1_ - t0_ < .02: continue
            v = E[i, :3] + (E[i, 3:] - E[i, :3]) * np.array([[t0_], [t1_]]); M[b].append([np.round(v[0]), np.round(v[1]), g0, g1, kl])
    t2 = time.time(); MU = [None] * n
    for b in np.nonzero(kies)[0]: MU[b] = keten(M[b])
    # buurten: even oud en dicht bij elkaar, dan dezelfde bouwstijl
    from scipy.spatial import cKDTree; hs = np.nonzero(kies)[0]; ou2 = np.arange(n)
    def w2(i):
        while ou2[i] != i: ou2[i] = ou2[ou2[i]]; i = ou2[i]
        return i
    if len(hs) > 1:
        for a_, b_ in cKDTree(c[hs]).query_pairs(60, output_type='ndarray'):
            a_, b_ = hs[a_], hs[b_]
            if d['jaar'][a_] == d['jaar'][b_] and s[a_] == s[b_]: ou2[w2(a_)] = w2(b_)
    wijk = np.array([w2(i) for i in range(n)])
    voorkant(d, bron, MU, np.nonzero(kies)[0], s, aantal, ox, oy); t3 = time.time(); tel = schrijf(f'{doel}/{rx}_{ry}.bin', d, PAND, MU, kies, s, won, aantal, wijk, x0, y0, ox, oy)
    return rx, ry, tel, f'dak {t1 - t0:.0f} muur {t2 - t1:.0f} voor {t3 - t2:.0f} schrijf {time.time() - t3:.0f} s'

def keten(M):
    """losse muurstukken aan elkaar: stukken in elkaars verlengde worden één gevel (een topgevel bestaat uit twee dakranden)"""
    van = {}
    for i, m in enumerate(M): van.setdefault((m[0][0], m[0][1]), []).append(i)
    naar = {}; heeft = set(); ri = [np.arctan2(m[1][1] - m[0][1], m[1][0] - m[0][0]) for m in M]
    for i, m in enumerate(M):
        for j in van.get((m[1][0], m[1][1]), []):
            q = M[j]
            if j == i or j in heeft or (m[2] == m[2]) != (q[2] == q[2]) or m[4] != q[4] or abs(np.angle(np.exp(1j * (ri[i] - ri[j])))) > .05 or abs(m[1][2] - q[0][2]) > 3: continue
            if m[2] == m[2] and abs(m[3] - q[2]) > 3: continue
            naar[i] = j; heeft.add(j); break
    U = []; klaar = []
    for i in range(len(M)):
        if i in heeft: continue
        L, j, n = [i], i, 0
        while j in naar and n < 400:
            j = naar[j]; n += 1
            if abs(np.angle(np.exp(1j * (ri[L[0]] - ri[j])))) > .06: klaar.append(L); L = []      # een ronde gevel: niet de hele bocht als één rechte muur
            L.append(j)
        klaar.append(L)
    for L in klaar:
        i = L[0]
        p = [M[L[0]][0]] + [M[j][1] for j in L]; b = [M[L[0]][2]] + [M[j][3] for j in L]; p = np.array(p); b = np.array(b)
        # tussenpunten die niets toevoegen eruit
        k = [0]
        for q in range(1, len(p) - 1):
            a, e = p[k[-1]], p[q + 1]; t = np.hypot(*(p[q] - a)[:2]) / max(1e-6, np.hypot(*(e - a)[:2])); r = abs(a[2] + (e[2] - a[2]) * t - p[q][2]); rb = 0 if b[q] != b[q] else abs(b[k[-1]] + (b[q + 1] - b[k[-1]]) * t - b[q])
            if r > 1.6 or rb > 1.6: k.append(q)
        k.append(len(p) - 1); p, b = p[k], b[k]; L_ = np.hypot(*(p[-1] - p[0])[:2]); hg = (p[:, 2] - b).max() if b[0] == b[0] else 99
        if L_ * Q < 12 or hg * Q < 14: continue
        U.append([p, b, M[i][4]])
    return U

def voorkant(d, bron, MU, K, s, aantal, ox, oy):
    if not hasattr(bron, '_weg'): bron._weg = bron.Laag('wegdeel').raster()
    W = bron._weg; m = .5; kl = np.zeros(64, 'u1'); k = bron.K
    for q in ('zoab', 'asfalt', 'steen', 'klinker', 'beton', 'drempel', 'drempelsteen', 'zandweg', 'busbaan'): kl[k[q]] = 2
    for q in ('parkeer', 'parkeerklinker', 'parkeerasfalt', 'parkeergras', 'stoepsteen', 'tegel', 'stoepasfalt', 'pad', 'fietsrood', 'fietstegel', 'fietsbeton', 'inrit', 'inritasfalt', 'inritpad'): kl[k[q]] = 1
    c = d['mid']; vak = (c[:, 0] // 1000).astype(int) * 1000 + (c[:, 1] // 1000).astype(int); score = {}; RL = np.asarray(W.RL); g = d['gst']
    al = np.nonzero(d['in'])[0]
    for v in np.unique(vak[K]):
        vx, vy = divmod(v, 1000); X0, Y0 = vx * 1000 - 60, vy * 1000 - 60; N = int(1120 / m); R = np.zeros((N, N), 'u1'); I = np.unique(np.concatenate([W.in_(a, b) for a in (vx - 1, vx, vx + 1) for b in (vy - 1, vy, vy + 1) if 0 <= a < 300 and 300 <= b < 630]))
        for i in I:
            q = kl[W.kl[i]]
            if not q or W.B[i, 2] < X0 * 100 or W.B[i, 0] > (X0 + 1120) * 100 or W.B[i, 3] < Y0 * 100 or W.B[i, 1] > (Y0 + 1120) * 100: continue
            P = np.asarray(W.P[RL[W.R0[i]]:RL[W.R0[i + 1]]]); vulvak(R, N, N, X0, Y0, 0, W.R0[i + 1] - W.R0[i], RL[W.R0[i]:W.R0[i + 1] + 1] - RL[W.R0[i]], P, q, m)
        for b in al[(c[al, 0] > X0 - 40) & (c[al, 0] < X0 + 1160) & (c[al, 1] > Y0 - 40) & (c[al, 1] < Y0 + 1160)]:
            if g[b + 1] > g[b]: vulvak(R, N, N, X0, Y0, 0, 1, np.array([0, g[b + 1] - g[b]]), d['gxy'][g[b]:g[b + 1]], 9, m)
        L = [(b, j) for b in K[vak[K] == v] for j, u in enumerate(MU[b]) if u[1][0] != u[1][0]]
        if not L: continue
        A = np.array([[MU[b][j][0][0], MU[b][j][0][-1]] for b, j in L])[:, :, :2] * Q / 100 + [ox, oy]; T = A[:, 1] - A[:, 0]; l = np.hypot(*T.T); l[l == 0] = 1; nx, ny = T[:, 1] / l, -T[:, 0] / l; mid = A.mean(1) - [X0, Y0]; t = np.zeros((len(L), 3)); tast(R, N, N, m, mid[:, 0], mid[:, 1], nx, ny, t)
        for (b, j), q, a, e, ln in zip(L, t, nx, ny, l): MU[b][j].append((q[0], q[1], q[2], a, e, ln))
    # beste kant per blok
    for b in K:
        L = [b]
        R = [(*u[3], b) for b in L for u in MU[b] if len(u) > 3 and u[3][5] > 1.4]
        if not R: continue
        R = np.array(R); st, rb, pd, nx, ny, ln = R[:, :6].T; sc = np.minimum(np.where(rb < 98, rb, 60), np.where(st < 98, st + 14, 70)) - np.minimum(ln, 9) * .9 - np.minimum(ln, 60) * (.12 if aantal[b] > 2 else 0); best = None
        if aantal[b] > 2 or s[b] == 1:
            h = np.arctan2(ny, nx); as_ = .5 * np.angle((ln ** 2 * np.exp(2j * h)).sum()) if aantal[b] > 2 else None      # richting loodrecht op de lange kanten
            laag = np.array([u[0][:, 2].max() for u in MU[b] if len(u) > 3 and u[3][5] > 1.4]); laag = np.where(laag < laag.max() - 45, ln, 0)
            if as_ is not None:
                K2 = []
                for a in (as_, as_ + np.pi):
                    k = np.abs(np.angle(np.exp(1j * (h - a)))) < .5
                    if k.any(): K2.append((np.average(sc[k], weights=ln[k]) + 9 * laag[k].sum() / ln[k].sum(), a))
                if K2: best = min(K2)
            elif sc.min() > 45: i = int(np.argmin(sc + laag * 3 - ln)); best = (sc[i], h[i])
        if best is None: i = int(np.argmin(sc)); best = (sc[i], np.arctan2(ny[i], nx[i]))
        for b in L:
            lengte = [u[3][5] if len(u) > 3 else 0 for u in MU[b]]
            for u in MU[b]:
                if len(u) > 3: h = np.arctan2(u[3][4], u[3][3])
                else: t = u[0][-1] - u[0][0]; h = np.arctan2(-t[0], t[1])
                v = abs(np.angle(np.exp(1j * (h - best[1]))))
                if u[2] != BLIND: u[2] = VOOR if v < .7 else ACHTER if v > 2.44 else ZIJ
                if s[b] == 1 and u[2] == ZIJ and len(u) > 3 and len(L) == 1 and max(lengte) > 0 and u[3][1] < 14 and u[3][5] > .8 * max(lengte): u[2] = ACHTER      # hoekhuis met een lange kant aan de zijstraat: ook daar ramen
            for u in MU[b]: del u[3:]

def schuif(a): b = np.asarray(a, '<u2').tobytes(); return b[0::2] + b[1::2]
def zig(a): a = np.asarray(a, 'i8'); return np.where(a < 0, -2 * a - 1, 2 * a)
def langs_as(P, h):
    """muren van een pand lopen bijna altijd in twee richtingen (h en h + 90 graden). Per punt: stap langs een van die assen, en de kleine afwijking daarvan"""
    c, s = np.cos(h * np.pi / 131072), np.sin(h * np.pi / 131072); d = np.diff(P[:, :2], axis=0, prepend=[[0, 0]]); t = np.floor(np.stack([d[:, 0] * c + d[:, 1] * s, -d[:, 0] * s + d[:, 1] * c], 1) + .5).astype('i8'); q = [np.floor(np.stack([t[:, 0] * c, t[:, 0] * s], 1) + .5), np.floor(np.stack([-t[:, 1] * s, t[:, 1] * c], 1) + .5)]; e = [np.abs(d - v).sum(1) for v in q]; k = (e[1] < e[0]).astype(int); a = np.where(k == 0, t[:, 0], t[:, 1]); return zig(a) * 2 + k, d - np.where(k[:, None] == 0, q[0], q[1]).astype('i8')
def schrijf(f, d, PAND, MU, kies, s, won, aantal, wijk, x0, y0, ox, oy):
    """bestand: 'HUIS', 101 beginpunten (u4), dan 100 losse blokken (deflate zonder kop)"""
    c = d['mid']; bl = ((c[:, 1] - y0) // 1000).astype(int) * 10 + ((c[:, 0] - x0) // 1000).astype(int); uit = [b'']; tel = 0; hs = lambda i: (int(i) * 2654435761 >> 13) & 255
    B = []
    for q in range(100):
        I = np.nonzero(kies & (bl == q))[0]
        if not len(I): B.append(b''); continue
        kop, pt, vl, vi, mk, mi, mb, ps, pr = [], [], [], [], [], [], [], [], []
        for b in I:
            a = np.concatenate([r for p, G in PAND[b] for r in [p] + G]); mx, my = a[:, 0].min(), a[:, 1].min(); gz = int(round(float(d['zg'][b]) * 100 / Q)); nr = {}; P = []
            def pn(p):
                k = (int(p[0]), int(p[1]), int(p[2]))
                if k not in nr: nr[k] = len(P); P.append((k[0] - mx, k[1] - my, max(0, k[2] - gz)))
                return nr[k]
            nv = nm = 0
            for p, G in PAND[b]:
                for g, r in enumerate([p] + G): vl.append(min(32767, len(r)) | (32768 if g else 0)); vi += [pn(v) for v in r]; nv += 1
            for p, g, kl in (u[:3] for u in MU[b]):
                op = g[0] == g[0]; mk.append(min(len(p), 4095) | kl << 12 | op << 14); mi += [pn(v) for v in p]; nm += 1
                if op: mb += [max(0, int(round(v)) - gz) for v in g]
            P = np.array(P, 'i8'); v = np.concatenate([np.roll(r[:, :2], -1, 0) - r[:, :2] for p, G in PAND[b] for r in [p] + G]).astype('f8'); h = int(round(.25 * float(np.angle(((v ** 2).sum(1) * np.exp(4j * np.arctan2(v[:, 1], v[:, 0]))).sum())) / np.pi * 131072)) % 65536; a, e = langs_as(P, h); ps.append(a); pr.append(e)
            j = int(d['jaar'][b]); kop.append((mx + ox * 100 // Q - (x0 + q % 10 * 1000) * 100 // Q + 8000, my + oy * 100 // Q - (y0 + q // 10 * 1000) * 100 // Q + 8000, len(P), nv, nm, int(s[b]) | min(255, max(0, j - 1800)) << 8, min(255, int(d['lagen'][b])) | min(255, int(won[b])) << 8, int(d['pos'][b]) | int(d['dak'][b]) << 3 | int(d['glas'][b]) << 5 | hs(wijk[b]) << 8, min(255, int(aantal[b])) | hs(b) << 8, h))
            pt.append(P)
        kop = np.array(kop, 'i8').clip(0, 65535); pt = np.concatenate(pt).clip(0, 65535); pr = np.concatenate(pr); data = struct.pack('<6I', len(I), len(pt), len(vl), len(vi), len(mk), len(mb)) + schuif(kop.T.ravel()) + schuif(np.concatenate(ps)) + schuif(zig(pr[:, 0])) + schuif(zig(pr[:, 1])) + schuif(zig(np.diff(pt[:, 2], prepend=0))) + schuif(vl) + schuif(zig(np.diff(vi, prepend=0))) + schuif(mk) + schuif(zig(np.diff(mi, prepend=0))) + schuif(zig(np.diff(mb, prepend=0)))
        z = zlib.compressobj(9, zlib.DEFLATED, -15); B.append(z.compress(data) + z.flush()); tel += len(I)
    st = np.cumsum([0] + [len(b) for b in B]) + 4 + 404; open(f + '.deel', 'wb').write(b'HUIS' + st.astype('<u4').tobytes() + b''.join(B)); os.replace(f + '.deel', f); return tel

if __name__ == '__main__':
    ruw, zicht, geb, doel = sys.argv[1:5]; np_ = int(sys.argv[5]) if len(sys.argv) > 5 else 2; os.makedirs(doel, exist_ok=True); W = sys.argv[6:] or [f[6:-4] for f in sorted(os.listdir(zicht)) if f.startswith('zicht_')]; J = [(ruw, zicht, geb, doel, *map(int, w.split('_'))) for w in W if not (os.environ.get('VERDER') and os.path.exists(f'{doel}/{w}.bin'))]; t0 = time.time(); tot = 0
    if np_ < 2: R = map(gebied, J)
    else: P = Pool(np_, maxtasksperchild=6); R = P.imap_unordered(gebied, J)
    for i, r in enumerate(R): tot += r[2]; print(i, *r, 'samen', tot, round(time.time() - t0), 's', flush=True)
    print('KLAAR', tot, sum(os.path.getsize(f'{doel}/{f}') for f in os.listdir(doel)) / 1e6, 'MB', flush=True)

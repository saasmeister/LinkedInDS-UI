"""Interieur van de DAF XF klaarmaken voor het spel: netwerk samenvoegen, licht per punt berekenen en wegschrijven.
Per punt: hoeveel daglicht er door de voorruit, het linker- en het rechterraam komt, hoeveel er van de grond terugkaatst (met alle kaatsingen binnen),
uit welke richting het meeste licht komt, en hoeveel de schermen en de dakverlichting bijdragen. Het spel vermenigvuldigt dat met de echte lucht van dat moment.
Gebruik: python licht.py [stralen]   (nodig: numpy, shapely, embreex)"""
import json, math, multiprocessing as mp, os, sys, time, numpy as np
import daf_in as D, daf_in3 as D3
from huid import Net
UIT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/assets/int/daf_xf'); NR = int(sys.argv[1]) if len(sys.argv) > 1 and sys.argv[1].isdigit() else 384; MAXL = .09
K = {n: i for i, n in enumerate(D.NAMEN)}
# hoeveel licht een materiaal terugkaatst (voor de kaatsingen)
REF = dict(KAP=0.055, ZWART=.02, GLANS=.02, CHROOM=.6, SATIJN=.5, BEIGE=.30, HEMEL=0.215, LEER=.02, PERF=.02, LEERS=.03, STOF=0.035, GORDIJN=0.24, RUBBER=.02, MAT=.02, INZET=0.15, KNOP=.02, ICOON=.3, KLOK=.01, SCHERM=.01, SPIEGEL=.01, BEELD=.01, ROOD=.2, STAAL=.5, STIK=.33, BIES=.34, GORDEL=.02, LAMP=.7, DONKER=.005, MATRAS=0.27, TAFEL=0.19, LAK=.12, RIBBEL=.20)
ALB = np.array([REF[n] for n in D.NAMEN], 'f4')
RAAM = np.array([(4.690, 2.845), (3.848, 2.890), (3.861, 2.250), (4.010, 2.185), (4.640, 2.045), (4.735, 2.060)])

LAMP = np.array([[(-.22, 3.72, 3.61), (-.22, 3.92, 3.61), (.22, 3.92, 3.61)], [(-.22, 3.72, 3.61), (.22, 3.92, 3.61), (.22, 3.72, 3.61)]])   # dakverlichting, schijnt omlaag

def splits(p, n, t, m, c):
    """lange driehoeken verdelen; of een zijde gesplitst wordt hangt alleen van die zijde af, dus er ontstaan geen kieren"""
    for _ in range(9):
        L = np.stack([np.linalg.norm(p[:, (i + 1) % 3] - p[:, i], axis=1) for i in range(3)], 1) > MAXL + 1e-7; k = L.sum(1)
        if not k.any(): break
        uit = [[q[k == 0]] for q in (p, n, t, m, c)]; mid = lambda a, i: (a[:, i] + a[:, (i + 1) % 3]) / 2
        for w in range(1, 8):
            s = [bool(w >> i & 1) for i in range(3)]; q = (L == s).all(1)
            if not q.any(): continue
            A = [a[q] for a in (p, n, t)]; mq, cq = m[q], c[q]; V = [[a[:, 0], a[:, 1], a[:, 2], mid(a, 0), mid(a, 1), mid(a, 2)] for a in A]; aantal = sum(s)
            if aantal == 3: T = [(0, 3, 5), (3, 1, 4), (5, 4, 2), (3, 4, 5)]
            elif aantal == 1: i = s.index(True); j, l = (i + 1) % 3, (i + 2) % 3; T = [(i, 3 + i, l), (3 + i, j, l)]
            else: i = s.index(False); j, l = (i + 1) % 3, (i + 2) % 3; T = [(l, 3 + l, 3 + j), (i, j, 3 + j), (i, 3 + j, 3 + l)]
            for a, b, d in T:
                for z, v in enumerate(V): uit[z].append(np.stack([v[a], v[b], v[d]], 1))
                uit[3].append(mq); uit[4].append(cq)
        p, n, t, m, c = (np.concatenate(q) for q in uit)
    return p, n / np.linalg.norm(n, axis=2, keepdims=True).clip(1e-9), t, m, c
def lijm(net, naam):
    p, n, m, c, t = net; a = np.linalg.norm(np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]), axis=1); g = a > 1e-10; p, n, m, c, t = p[g], n[g], m[g], c[g], t[g]; n = n / np.linalg.norm(n, axis=2, keepdims=True).clip(1e-9); k0 = len(p); p, n, t, m, c = splits(p, n, t, m, c)
    M = np.repeat(m, 3); C = np.repeat(c, 3, axis=0); P, N, UV = p.reshape(-1, 3), n.reshape(-1, 3), t.reshape(-1, 2); sl = np.column_stack([np.round(P * 5e4), np.round(N * 250), np.round(UV * 8191), M, np.round(C * 255)]).astype(np.int64); _, eerst, inv = np.unique(sl, axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
    F = inv.reshape(-1, 3); g = (F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2]); F = F[g]; print(naam, 'driehoeken', k0, '->', len(F), 'punten', len(eerst), flush=True); return dict(P=P[eerst], N=N[eerst], UV=UV[eerst], M=M[eerst], C=C[eerst], F=F, FM=m[g])
# ---------- welke kant is te zien ----------
def _zicht(a):
    C, G, PT, k = ZICHT[a]; n = len(C); r = np.random.default_rng(a + 77); j = r.integers(0, len(PT), (n, k)); D_ = PT[j] - C[:, None]; d = np.linalg.norm(D_, axis=2); D_ /= d[..., None].clip(1e-9); s = np.sign((D_ * G[:, None]).sum(2)); O = C[:, None] + G[:, None] * (s * .0012)[..., None]; h = SCENE.run(O.reshape(-1, 3).astype('f4'), D_.reshape(-1, 3).astype('f4'), output=True); vrij = ((h['primID'] < 0) | (h['tfar'] > d.ravel() - .002)).reshape(n, k); return a, (vrij & (s > 0)).sum(1), (vrij & (s < 0)).sum(1)
ZICHT = None
def scene(V):
    global SCENE; from embreex import rtcore_scene as rtcs; from embreex.mesh_construction import TriangleMesh
    SCENE = rtcs.EmbreeScene(); TriangleMesh(SCENE, V.astype('f4')); SCENE.run(np.zeros((1, 3), 'f4'), np.ones((1, 3), 'f4'))
def vrijepunten(n, start=((-.775, 3.80, 2.74), (-.775, 3.95, 2.60), (.775, 3.80, 2.60), (0, 3.45, 3.0))):
    """plekken in de vrije ruimte van de cabine: loop vanaf de ogen van de chauffeur steeds een stuk langs een vrije straal"""
    r = np.random.default_rng(3); P = np.array(start, 'f8'); uit = [P]; P = np.repeat(P, 400, 0)
    for ronde in range(3):
        D_ = r.normal(size=P.shape); D_ /= np.linalg.norm(D_, axis=1, keepdims=True); h = SCENE.run(P.astype('f4'), D_.astype('f4'), output=True); d = np.where(h['primID'] >= 0, h['tfar'], 3.); Q_ = P + D_ * (d * (.15 + .8 * r.random(len(P))))[:, None]; g = (np.abs(Q_[:, 0]) < 1.17) & (Q_[:, 1] > 2.98) & (Q_[:, 1] < 5.0) & (Q_[:, 2] > 1.48) & (Q_[:, 2] < 3.62); P = np.where(g[:, None], Q_, P); uit.append(P[r.random(len(P)) < n / 3 / len(P)])
    return np.concatenate(uit)
def richt(delen, los, procs=4):
    """draait driehoeken die binnenstebuiten staan om en laat weg wat nergens vandaan te zien is. delen: netten in cabine-assen (p, n, m, c, t); los: bij welk deel geen driehoeken weg mogen"""
    global ZICHT; V = np.concatenate([d[0] for d in delen]); scene(V); G = np.cross(V[:, 1] - V[:, 0], V[:, 2] - V[:, 0]); G /= np.linalg.norm(G, axis=1, keepdims=True).clip(1e-12); PT = vrijepunten(1600); plus, min_ = np.zeros(len(V), 'i4'), np.zeros(len(V), 'i4'); mid = V.mean(1); over = np.arange(len(V))
    for k, punten in ((60, 1), (500, 1), (700, 4)):                                # eerst grof; wat dan nog niet gezien is krijgt meer kansen, ook vanaf de hoeken
        for h in range(punten):
            if not len(over): break
            C = mid[over] if punten == 1 or h == 3 else V[over, h] * .9 + mid[over] * .1; st = max(1, 1500000 // k); ZICHT = [(C[i:i + st], G[over[i:i + st]], PT, k) for i in range(0, len(over), st)]
            with mp.get_context('fork').Pool(procs) as pool:
                for a, p, q in pool.imap_unordered(_zicht, range(len(ZICHT))): j = over[a * st:a * st + len(p)]; plus[j] += p; min_[j] += q
        over = np.flatnonzero(plus + min_ == 0)
    uit = []; i = 0
    for d, blijf in zip(delen, los):
        n = len(d[0]); a, b = plus[i:i + n], min_[i:i + n]; g = G[i:i + n]; i += n; p, nn, m, c, t = d; dot = (nn.mean(1) * g).sum(1); achter = b > 4 * a; voor = a > 4 * b; om = np.where(achter, True, np.where(voor, False, dot < 0)); g2 = np.where(om[:, None], -g, g); nk = (nn.mean(1) * g2).sum(1) < 0; nn = np.where(nk[:, None, None], -nn, nn); W_ = lambda q: np.where(om.reshape(-1, *[1] * (q.ndim - 1)), q[:, [0, 2, 1]], q); hou = (a + b > 0) | blijf; print('  gedraaid', int((nk & hou).sum()), 'weg', int((~hou).sum()), 'van', n, flush=True); uit.append([W_(p)[hou], W_(nn)[hou], m[hou], c[hou], W_(t)[hou]])
    return uit
def draai(phi):
    """stand van het stuur (gedraaid over phi) naar de cabine"""
    a = D.STUURHOEK; z = np.array([0, -math.sin(a), math.cos(a)]); x = np.array([1., 0, 0]); y = np.cross(z, x); c, s = math.cos(phi), math.sin(phi); return np.column_stack([x * c + y * s, y * c - x * s, z])

# ---------- stralen ----------
def richtingen(n):
    i = np.arange(n) + .5; r = np.sqrt(i / n); a = i * 2.399963; return np.column_stack([r * np.cos(a), r * np.sin(a), np.sqrt(np.maximum(0, 1 - r * r))])
def stel(N, zaad):
    """assen per punt, met een vaste willekeurige draai"""
    h = np.where(np.abs(N[:, 2:3]) < .9, [[0., 0, 1]], [[1., 0, 0]]); X = np.cross(h, N); X /= np.linalg.norm(X, axis=1, keepdims=True); Y = np.cross(N, X); a = np.random.default_rng(zaad).random(len(N)) * 6.2831853; c, s = np.cos(a)[:, None], np.sin(a)[:, None]; return X * c + Y * s, Y * c - X * s
def ramen(O, R):
    """door welk raam gaat een straal: -2 voorruit, -3 links, -4 rechts, -5 naar de grond, -1 nergens"""
    k = np.full(len(O), -1, 'i4'); a = -(-.0969) * R[:, 0] ** 2; b = R[:, 1] + .1847 * R[:, 2] + 2 * .0969 * O[:, 0] * R[:, 0]; c = O[:, 1] + .1847 * O[:, 2] + .0969 * O[:, 0] ** 2 - 5.5201; dis = b * b - 4 * a * c; w = np.sqrt(np.maximum(dis, 0)); q = -.5 * (b + np.where(b >= 0, 1, -1) * w)
    with np.errstate(divide='ignore', invalid='ignore'): t1 = np.where(np.abs(a) > 1e-9, q / a, np.inf); t2 = np.where(np.abs(q) > 1e-12, c / q, np.inf)
    for t in (t1, t2):
        with np.errstate(invalid='ignore'): z = O[:, 2] + t * R[:, 2]; x = O[:, 0] + t * R[:, 0]; k[(dis >= 0) & (t > 0) & np.isfinite(t) & (np.abs(x) <= 1.175) & (z >= 2.03) & (z <= 2.935)] = -2
    for s, nr in ((-1, -3), (1, -4)):
        with np.errstate(divide='ignore', invalid='ignore'): t = (s * 1.215 - O[:, 0]) / R[:, 0]
        g = (t > 0) & np.isfinite(t) & (k == -1); y, z = O[g, 1] + t[g] * R[g, 1], O[g, 2] + t[g] * R[g, 2]; bin_ = np.zeros(len(y), bool)
        for i in range(6): (y0, z0), (y1, z1) = RAAM[i], RAAM[(i + 1) % 6]; bin_ ^= ((z0 > z) != (z1 > z)) & (y < (y1 - y0) * (z - z0) / (z1 - z0 + 1e-12) + y0)
        k[np.flatnonzero(g)[bin_]] = nr
    k[(k < -1) & (R[:, 2] < 0)] = -5; return k
def _blok(a):
    """treffers voor een reeks punten; onderdeel van de verdeelde berekening"""
    i0, i1, P, N, FN, zaad = WERK[a]; B = richtingen(NR); X, Y = stel(N[i0:i1], zaad + i0); n = i1 - i0; R = (B[None, :, 0:1] * X[:, None] + B[None, :, 1:2] * Y[:, None] + B[None, :, 2:3] * N[i0:i1, None]).reshape(-1, 3).astype('f4'); O = np.repeat(P[i0:i1] + N[i0:i1] * .0011, NR, 0).astype('f4'); h = SCENE.run(O, R, output=True); t, d = h['primID'].copy(), h['tfar']; raak = t >= 0
    achter = raak & (np.einsum('ij,ij->i', FN[np.maximum(t, 0)], R) > 0); t[achter] = np.where(d[achter] < .03, -6, -1); mis = ~raak; t[mis] = ramen(O[mis].astype('f8'), R[mis].astype('f8')); return i0, t.reshape(n, NR)
SCENE = WERK = None
def treffers(P, N, V, zaad, procs):
    """V: driehoeken (n,3,3) van alles wat licht tegenhoudt"""
    global SCENE, WERK; from embreex import rtcore_scene as rtcs; from embreex.mesh_construction import TriangleMesh
    SCENE = rtcs.EmbreeScene(); TriangleMesh(SCENE, V.astype('f4')); SCENE.run(np.zeros((1, 3), 'f4'), np.ones((1, 3), 'f4')); FN = np.cross(V[:, 1] - V[:, 0], V[:, 2] - V[:, 0]).astype('f4'); T = np.empty((len(P), NR), 'i4'); st = 1500; jobs = WERK = [(i, min(len(P), i + st), P, N, FN, zaad) for i in range(0, len(P), st)]
    with mp.get_context('fork').Pool(procs) as pool:
        for i0, t in pool.imap_unordered(_blok, range(len(jobs)), chunksize=1): T[i0:i0 + len(t)] = t
    return T
def lampen(P, N, T, n=48):
    """rechtstreeks licht van een groep lichtgevende driehoeken (schermen of dakverlichting), met schaduw"""
    c = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); A = np.linalg.norm(c, axis=1) / 2; c /= (2 * A[:, None]).clip(1e-12); r = np.random.default_rng(5); E = np.zeros(len(P)); som = A.sum()
    for _ in range(n):
        k = r.choice(len(T), len(P), p=A / som); u = np.sqrt(r.random(len(P)))[:, None]; v = r.random(len(P))[:, None]; q = T[k, 0] * (1 - u) + T[k, 1] * u * (1 - v) + T[k, 2] * u * v + c[k] * .002; O = P + N * .0011; R = q - O; d = np.linalg.norm(R, axis=1); R /= d[:, None].clip(1e-9); w = np.maximum(0, (R * N).sum(1)) * np.maximum(0, -(R * c[k]).sum(1)) / np.maximum(d, .03) ** 2; j = np.flatnonzero(w > 1e-6); h = SCENE.run(O[j].astype('f4'), R[j].astype('f4'), output=True); vrij = (h['primID'] < 0) | (h['tfar'] > d[j] - .004); E[j[vrij]] += w[j[vrij]]
    return E * som / math.pi / n
def verlicht(P, N, T, VF, FM, Et=None, extra=None, rondes=5, F=None):
    """E per punt (zes soorten licht). Met F: lost de kaatsingen op; zonder F: gebruikt het licht Et dat al bekend is"""
    n = len(P); E = np.zeros((n, 6), 'f4'); alb = ALB[FM]; ok = (T != -6).sum(1).clip(1); direct = np.stack([(T == -2 - i).sum(1) / ok for i in range(4)] + ([np.zeros(n)] * 2 if extra is None else list(extra)), 1).astype('f4'); E = direct.copy()
    for ronde in range(rondes if F is not None else 1):
        if F is not None: Et = E[F].mean(1) * alb[:, None]
        nieuw = direct.copy()
        for i in range(0, n, 20000): t = T[i:i + 20000]; r = Et[np.maximum(t, 0)]; r[t < 0] = 0; nieuw[i:i + 20000] += r.sum(1) / ok[i:i + 20000, None]
        ver = float(np.abs(nieuw - E).max()); E = nieuw; print('  kaatsing', ronde, round(ver, 4), flush=True)
    return E, Et
WEEG = np.array([1., .85, .85, .55, 0, 0], 'f4')
def richting(N, T, Et, zaad, st=1500):
    """gemiddelde richting waar het daglicht vandaan komt, lengte = hoe gericht het is"""
    B = richtingen(NR); uit = np.zeros((len(N), 3), 'f4'); lum = (Et * WEEG).sum(1)
    for i in range(0, len(N), st):
        X, Y = stel(N[i:i + st], zaad + i); R = B[None, :, 0:1] * X[:, None] + B[None, :, 1:2] * Y[:, None] + B[None, :, 2:3] * N[i:i + st, None]; t = T[i:i + st]; w = np.where(t >= 0, lum[np.maximum(t, 0)], 0) + sum((t == -2 - k) * WEEG[k] for k in range(4)); uit[i:i + st] = (R * w[..., None]).sum(1) / w.sum(1)[:, None].clip(1e-6)
    return uit
def dicht(E, T, F, P):
    """punten die in een ander onderdeel steken krijgen het licht van hun buren"""
    slecht = (T == -6).mean(1) > .42; E = E.copy(); K_ = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); K_ = np.concatenate([K_, K_[:, ::-1]]); print('  weggestopte punten', int(slecht.sum()), flush=True)
    for _ in range(12):
        g = slecht[K_[:, 0]] & ~slecht[K_[:, 1]]
        if not g.any(): break
        a, b = K_[g, 0], K_[g, 1]; som = np.zeros_like(E); n = np.zeros(len(E)); np.add.at(som, a, E[b]); np.add.at(n, a, 1); q = n > 0; E[q] = som[q] / n[q, None]; slecht = slecht & ~q
    return E
def weg(T, F, P):
    """driehoeken die nergens te zien zijn: alle hoeken en hun buren zitten in een ander onderdeel"""
    vol = (T == -6).mean(1) > .97; return ~vol[F].all(1)
def glad(E, F, N, M, keer=2):
    """ruis eruit: gemiddelde met buurpunten die dezelfde kant op kijken"""
    K_ = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); K_ = np.concatenate([K_, K_[:, ::-1]]); w = np.maximum(0, (N[K_[:, 0]] * N[K_[:, 1]]).sum(1) - .8) * 5
    for _ in range(keer): som = E * 1.0; n = np.ones(len(E)); np.add.at(som, K_[:, 0], E[K_[:, 1]] * w[:, None]); np.add.at(n, K_[:, 0], w); E = som / n[:, None]
    return E

# ---------- spiegelbeeld van de cabine ----------
HART = np.array([0., 4.05, 2.62])
def kubus(V, FM, Et, n=128, ss=3):
    """zes vlakken in de volgorde en richting van een kubustextuur; rgb = grijswaarde van het interieur per lichtsoort, a = raam"""
    u = (np.arange(n * ss) + .5) / (n * ss) * 2 - 1; a, b = np.meshgrid(u, u); e = np.ones_like(a); Z = [(e, -b, -a), (-e, -b, a), (a, e, b), (a, -e, -b), (a, -b, e), (-a, -b, -e)]; uit = []
    for x, y, z in Z:                                        # assen van het spel: x rechts, y omhoog, z achteruit
        R = np.stack([x, -z, y], -1).reshape(-1, 3); R /= np.linalg.norm(R, axis=1, keepdims=True); O = np.repeat(HART[None], len(R), 0); h = SCENE.run(O.astype('f4'), R.astype('f4'), output=True); t = h['primID']; w = ramen(O, R); r = np.zeros((len(R), 4)); g = t >= 0; q = Et[t[g]]; r[g, 0] = q[:, 0]; r[g, 1] = (q[:, 1] + q[:, 2]) * .5; r[g, 2] = q[:, 3]; r[~g, 3] = w[~g] < -1; uit.append(r.reshape(n, ss, n, ss, 4).mean((1, 3)))
    return np.stack(uit)

def schrijf(H, B, naam, G, E, Dr):
    """onderdeel wegschrijven: E = [n,6] of [standen,n,6]"""
    def put(a):
        while len(B) % 4: B.append(0)
        o = len(B); B.extend(a.tobytes()); return o
    drie = lambda a: np.column_stack([a[:, 0], a[:, 2], -a[:, 1]]); n = len(G['P']); wort = lambda x, k: np.round(np.sqrt(np.clip(x * k, 0, 1)) * 255).astype('u1'); L = E if E.ndim == 3 else E[None]; R = Dr if Dr.ndim == 3 else Dr[None]
    H[naam] = dict(n=n, t=int(G['F'].size), p=put(drie(G['P']).astype('<f4')), nr=put(np.column_stack([np.round(drie(G['N']) * 32767), np.zeros(n)]).astype('<i2')), uv=put(np.round(np.clip(G['UV'], -3.9, 3.9) * 8191).astype('<i2')), c=put(np.column_stack([np.round(np.sqrt(np.clip(G['C'], 0, 1)) * 255), G['M']]).astype('u1')),
        l=[put(wort(np.column_stack([e[:, 0], e[:, 1], e[:, 2], e[:, 3]]), 1)) for e in L], r=[put(np.column_stack([np.round(drie(r) * 127), np.zeros(n)]).astype('i1')) for r in R], s=put(np.column_stack([wort(L[0][:, 4:5], 4), wort(L[0][:, 5:6], 90), np.zeros((n, 2), 'u1')]).astype('u1')), ix=put(G['F'].astype('<u4')))

def schaduwnet(G, cel, krimp, romp=None):
    """grof net dat alleen schaduw geeft: iets kleiner dan het echte interieur, zodat het zichzelf niet raakt"""
    P = G['P'] - G['N'] * krimp; G = dict(F=G['F'])
    if romp is not None: G['F'] = np.concatenate([G['F'], np.arange(len(romp) * 3).reshape(-1, 3) + len(P)]); P = np.concatenate([P, romp.reshape(-1, 3)])
    _, inv = np.unique(np.floor(P / cel).astype('i8'), axis=0, return_inverse=True); inv = inv.ravel(); n = inv.max() + 1; C = np.column_stack([np.bincount(inv, P[:, i], n) for i in range(3)]) / np.bincount(inv, minlength=n)[:, None]; F = inv[G['F']]; F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]; _, i = np.unique(np.sort(F, 1), axis=0, return_index=True); F = F[i]; u, inv = np.unique(F, return_inverse=True); return C[u], inv.reshape(-1, 3)

def main():
    t0 = time.time(); procs = int(os.environ.get('PROCS', '2')); net = Net(); D3.alles(net); sn = Net(); D3.stuur(sn); schoon = lambda q: (lambda p, n, m, c, t: (lambda g: [p[g], n[g] / np.linalg.norm(n[g], axis=2, keepdims=True).clip(1e-9), m[g], c[g], t[g]])(np.linalg.norm(np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]), axis=1) > 1e-10))(*q); A, B_ = schoon(net.alles()), schoon(sn.alles()); R0 = draai(0); A, B_ = richt([A, [B_[0] @ R0.T + D.WC, B_[1] @ R0.T, *B_[2:]]], [False, False], 4); G = lijm(A, 'cabine'); S = lijm([(B_[0] - D.WC) @ R0, B_[1] @ R0, *B_[2:]], 'stuur'); print('netwerk', round(time.time() - t0, 1), 's', flush=True); st = lambda phi: S['P'] @ draai(phi).T + D.WC
    V = np.concatenate([G['P'][G['F']], st(0)[S['F']]]); FM = np.concatenate([G['FM'], S['FM']]); P = np.concatenate([G['P'], st(0)]); N = np.concatenate([G['N'], S['N'] @ draai(0).T]); F = np.concatenate([G['F'], S['F'] + len(G['P'])]); T = treffers(P, N, V, 1, procs); print('stralen', round(time.time() - t0, 1), 's', flush=True)
    scherm = lampen(P, N, V[np.isin(FM, [K['KLOK'], K['SCHERM'], K['BEELD']])]); lamp = lampen(P, N, LAMP); E, Et = verlicht(P, N, T, V, FM, extra=(scherm, lamp), F=F); r = richting(N, T, Et, 1); E = glad(dicht(E, T, F, P), F, N, None); r = glad(dicht(r, T, F, P), F, N, None); ng = len(G['P']); M = kubus(V, FM, Et); print('cabine klaar', round(time.time() - t0, 1), 's', flush=True)
    LE, LR = [E[ng:]], [r[ng:]]; ns = len(S['P']); V2 = V[:len(G['F'])]                                  # het stuur in vier standen
    for q in (1, 2, 3): Pq, Nq = st(q * math.pi / 2), S['N'] @ draai(q * math.pi / 2).T; Vq = np.concatenate([V2, Pq[S['F']]]); Tq = treffers(Pq, Nq, Vq, 9 + q, procs); Eq, _ = verlicht(Pq, Nq, Tq, Vq, FM, Et=Et, extra=(scherm[ng:], lamp[ng:])); rq = richting(Nq, Tq, Et, 9 + q); LE.append(glad(dicht(Eq, Tq, S['F'], Pq), S['F'], S['N'], None)); LR.append(glad(dicht(rq, Tq, S['F'], Pq), S['F'], S['N'], None))
    zicht = weg(T[:ng], G['F'], None); print('driehoeken die nergens te zien zijn', int((~zicht).sum()), 'van', len(zicht), flush=True); hou = np.unique(G['F'][zicht]); om = np.zeros(ng, 'i8'); om[hou] = np.arange(len(hou)); G2 = {k: G[k][hou] for k in ('P', 'N', 'UV', 'M', 'C')}; G2['F'] = om[G['F'][zicht]]
    H = {}; B = bytearray(); schrijf(H, B, 'cabine', G2, E[:ng][hou], r[:ng][hou]); schrijf(H, B, 'stuur', S, np.stack(LE), np.stack(LR)); H['stuur']['plek'] = [round(float(x), 4) for x in (D.WC[0], D.WC[2], -D.WC[1])]; H['stuur']['hoek'] = round(float(D.STUURHOEK), 4)
    while len(B) % 4: B.append(0)
    H['schaduw'] = []
    hn = Net(); D3.romp(hn); hp = hn.alles()[0]                              # de dichte huid is nergens te zien, maar houdt wel het zonlicht tegen
    for g, cel, krimp, romp in ((G2, .042, .020, hp), (S, .010, .004, None)):
        P3, F3 = schaduwnet(g, cel, krimp, romp); a = np.column_stack([P3[:, 0], P3[:, 2], -P3[:, 1]]).astype('<f4').tobytes(); b = F3.astype('<u4').tobytes(); H['schaduw'].append(dict(n=len(P3), t=int(F3.size), p=len(B), ix=len(B) + len(a))); B.extend(a); B.extend(b); print('schaduwnet', len(F3), 'driehoeken', flush=True)
    H['kubus'] = dict(n=M.shape[1], o=len(B), hart=[round(float(x), 3) for x in (HART[0], HART[2], -HART[1])]); MK = np.sqrt(np.clip(M, 0, 1)); MK[..., 3] = np.clip(M[..., 3], 0, 1); B.extend(np.round(MK * 255).astype('u1').tobytes()); H['mat'] = D.NAMEN; open(UIT + '.bin', 'wb').write(bytes(B)); json.dump(H, open(UIT + '.json', 'w'), separators=(',', ':')); print('klaar', round(time.time() - t0, 1), 's', round(len(B) / 1e6, 2), 'MB; gemiddeld licht', E.mean(0).round(4), 'max', E.max(0).round(3), flush=True)
if __name__ == '__main__':
    main(); from schil import schil_zoeken; schil_zoeken(UIT)

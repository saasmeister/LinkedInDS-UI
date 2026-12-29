"""Stap 6: alles bij elkaar in public/map/graph.bin + graph.json + dem.bin (versie 2): lichten, voorrang, oversteken, voorsorteervakken, verboden afslagen,
echte flitspalen en trajectcontroles, afritnummers en het hoogteraster."""
import pickle, time, json, gzip, os, re as RE, heapq, collections, numpy as np
from scipy.spatial import cKDTree
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import connected_components
from bron import TMP, MAP
T0 = time.time(); log = lambda *a: print('%.0fs' % (time.time() - T0), *a, flush=True)
S = {k: v for k, v in np.load(TMP + 'naden.npz').items()}; S['z'] = np.load(TMP + 'z_effen.npy'); Q = {k: v for k, v in np.load(TMP + 'keuze.npz').items()}; D = pickle.load(open(TMP + 'basis.pkl', 'rb')); ed, ra, strs, p0, xy = (D[k] for k in ('ed', 'ra', 'strs', 'p0', 'xy')); R, keep, TR, KR, adj0, adj, len_, cs = (Q[k] for k in ('R', 'keep', 'TR', 'KR', 'adj0', 'adj', 'len_', 'cs')); nn = int(Q['nn'])
_i = np.nonzero(R[:, 7] == 2)[0]; _b = np.searchsorted(S['c0'], R[_i, 4], 'right') - 1; _g = np.hypot(S['X'][R[_i, 5]] - S['X'][S['c0'][_b]], S['Y'][R[_i, 5]] - S['Y'][S['c0'][_b]]) > .1; R[_i[_g], 7] = 0; log('ronde die geen ronde is (twee takken van een andere weg)', int(_g.sum()), 'van', len(_i))
X, Y, Z, TX, TY, rc, ro, rs, U, sec, rg = (S[k] for k in ('X', 'Y', 'z', 'TX', 'TY', 'rc', 'ro', 'rs', 'U', 'sec', 'rg')); E = len(R); src, om = R[:, 2], R[:, 3]; OW = ed[src, 4]; CL = ed[src, 2]; LK = ed[src, 3]; RO = ed[src, 12] & 1; NF, NB = rc[R[:, 6]].T; deg = np.diff(adj0); W = S['AB'][:, 1] - S['AB'][:, 0]; log('geladen', E)
# oude weg -> nieuwe stukken in volgorde van de keten
van = collections.defaultdict(list)
for i in range(E): van[int(src[i])].append(i)
def plek(e, f):
    """punt op fractie f van oude weg e (in zijn eigen richting) -> (nieuwe weg, s, richting van de oude weg op de nieuwe)"""
    i0, i1, o = rg[e]; t = i0 + (1 - f if o else f) * (i1 - i0); L = van[e]
    for i in L:
        if t <= R[i, 5] or i == L[-1]:
            a = min(max(int(t), R[i, 4]), R[i, 5] - 1); s = cs[a] + (t - a) * (cs[a + 1] - cs[a]) - cs[R[i, 4]]; return i, float(np.clip(s, 0, len_[i])), -1 if o else 1
vs = np.r_[0, np.cumsum(np.hypot(*np.diff(xy, axis=0).T))]; frac = lambda e, j: (vs[p0[e] + j] - vs[p0[e]]) / max(1e-6, vs[p0[e + 1] - 1] - vs[p0[e]])
eind = lambda e, d: 2 * e + (1 if d > 0 else 0)                       # uiteinde waar je in richting d aankomt
def verder(e, d):
    """volgende weg in dezelfde keten (of -1)"""
    if d > 0: return e + 1 if R[e, 7] == 1 else -1
    return e - 1 if e and R[e - 1, 7] == 1 else -1
def kruising(e, d, s, D=60.):
    """kruispunt binnen D meter in richting d vanaf s: (uiteinde, afstand) of None"""
    r = len_[e] - s if d > 0 else s
    for _ in range(6):
        if r > D: return None
        k = eind(e, d)
        if KR[k]: return k, r
        e = verder(e, d)
        if e < 0: return None
        r += len_[e]
    return None

# ---------- lichten, haaientanden, oversteken ----------
licht, geef, los, opkn = {}, {}, [], set()                             # licht/geef: uiteinde -> afstand tot de knoop; los: midden op de weg
for e, j, soort, d, t in D['feats']:
    L = p0[e + 1] - p0[e]; f = frac(e, j); i, s, r = plek(e, f); d = d * r
    if soort in ('licht', 'geef', 'stop'):
        rand = j == 0 or j == L - 1; kn = R[i, 1 if s > len_[i] / 2 else 0]
        if rand and deg[kn] >= 3:
            if soort == 'licht': opkn.add(int(kn))
            continue
        ri = [1] if OW[i] else [d] if d else None
        if ri is None: a, b = kruising(i, 1, s), kruising(i, -1, s); ri = [1] if a and (not b or a[1] < b[1]) else [-1] if b else [1, -1] if soort == 'licht' else []
        for q in ri:
            k = kruising(i, q, s)
            if k: (licht if soort == 'licht' else geef).setdefault(k[0], k[1])
            elif soort == 'licht' and not (OW[i] and s < 3): los.append((i, 0, q, s))
    else:
        ty = {'oversteek': 3 if t.get('crossing') == 'zebra' or t.get('crossing:markings') == 'zebra' else 4, 'overweg': 5, 'drempel': {'table': 6, 'hump': 7, 'bump': 7, 'cushion': 7, 'choked_table': 6}.get(t.get('traffic_calming'), 0)}.get(soort, 0)
        if ty: los.append((i, ty, 1, s))
for n in opkn:                                                       # licht op de knoop zelf: elke aankomende weg krijgt een stopstreep
    for q in adj[adj0[n]:adj0[n + 1]]:
        e, g = q >> 1, q & 1
        if (g or not OW[e]) and KR[q]: licht.setdefault(int(q), None)
def binnen(q):
    """kort stuk weg midden op een kruispunt: het licht staat al voor de eerste stopstreep"""
    e, g = q >> 1, q & 1; b = 2 * e + 1 - g
    if len_[e] > 42 or not KR[b]: return False
    n = R[e, 1 - g]; return n in opkn or any(int(p) in licht for p in adj[adj0[n]:adj0[n + 1]] if p != b)
weg = [q for q in licht if binnen(q)]
for q in weg: del licht[q]
# rotondes: wie erop wil geeft voorrang; zijwegen van een belangrijkere weg ook
rang = CL * 2 + LK
for n in np.nonzero(deg >= 3)[0]:
    q = adj[adj0[n]:adj0[n + 1]]; e = q >> 1; g = q & 1
    if any(int(k) in licht for k in q): continue
    if RO[e].any():
        for k, a, b in zip(q, e, g):
            if not RO[a] and (b or not OW[a]): geef.setdefault(int(k), None)
        continue
    if not KR[q].any(): continue
    m = rang[e].min(); hoofd = (rang[e] == m).sum()
    if hoofd >= 2 and hoofd < len(q):
        for k, a, b in zip(q, e, g):
            if rang[a] > m and KR[k] and (b or not OW[a]): geef.setdefault(int(k), None)
geef = {q: v for q, v in geef.items() if q not in licht and not binnen(q)}
STOP = np.zeros(2 * E)
for q in np.nonzero(KR)[0]:                                          # stopstreep: waar hij op de kaart staat, anders waar het asfalt weer zijn gewone breedte heeft
    e, g = q >> 1, q & 1; v = licht.get(q, geef.get(q)); b = TR[q] + 1.; mx = len_[e] * (.5 if KR[q ^ 1] else .85)
    if v is not None and v >= TR[q] - 2.5: STOP[q] = min(max(v, b), mx); continue
    u, w = R[e, 4], R[e, 5]; tel = 0; s = b
    if q in licht or q in geef:
        wt = S['WT'][w if g else u]
        for i in range(1, 6):
            t = w - i if g else u + i
            if t < u or t > w: break
            if i * 5 < TR[q]: continue
            if not W[t] > wt + 130: s = max(b, i * 5. - 2.5); break
            s = i * 5.
    STOP[q] = min(s, TR[q] + 11., mx)
F_ = [(q >> 1, 0, 1 if q & 1 else -1, len_[q >> 1] - STOP[q] if q & 1 else STOP[q]) for q in licht] + [(q >> 1, 1, 1 if q & 1 else -1, len_[q >> 1] - STOP[q] if q & 1 else STOP[q]) for q in geef] + los
F_ = sorted({(int(a), int(b), int(c), round(float(d), 1)) for a, b, c, d in F_}); log('langs de weg', len(F_), dict(collections.Counter(f[1] for f in F_)), 'lichten op knoop', len(opkn), 'binnen kruispunt vervallen', len(weg))

# ---------- voorsorteervakken ----------
BIT = {'left': 1, 'slight_left': 1, 'sharp_left': 1, 'through': 2, 'right': 4, 'slight_right': 4, 'sharp_right': 4, 'merge_to_left': 8, 'merge_to_right': 16, 'reverse': 32}
def masker(s, n):
    q = s.split('|')
    if len(q) != n: return None
    r = tuple(sum({BIT.get(x, 0) for x in p.split(';')}) for p in q[::-1]); return r if any(r) else None
TB = {(): 0}; TU = np.zeros((E, 2), 'i4'); tel = [0, 0]
for i in range(E):
    u, v = R[i, 4], R[i, 5]
    for w in (0, 1):                                                 # 0: in de richting van de nieuwe weg, 1: ertegenin
        n = NB[i] if w else NF[i]
        if not n: continue
        for t in (range(u, v) if w else range(v - 1, u - 1, -1)):
            r = ra[sec[t]]; x = r[8] if (w == 0) == (om[i] == 1) else r[7]
            if not x: continue
            m = masker(x, n); tel[m is None] += 1
            if m: TU[i, w] = TB.setdefault(m, len(TB))
            break
log('voorsorteervakken', (TU > 0).sum(), 'verschillende', len(TB), 'aantal klopt niet', tel[1])

# ---------- verboden afslagen ----------
bij = {}
for i in range(E):
    for g in (0, 1): bij.setdefault((int(src[i]), int(R[i, g])), []).append(2 * i + g)
ban = set()
for via, fr, to, r in D['verb']:
    A = [q for e, *_ in fr for q in bij.get((e, via), []) if q & 1 or not OW[q >> 1]]; B = [q for e, *_ in to for q in bij.get((e, via), []) if not q & 1 or not OW[q >> 1]]
    if not A or not B: continue
    for a in A:
        ka = 2 * (a >> 1) + (a & 1)                                   # code = weg * 2 + 1 bij rijden van a naar b
        for b in (B if r.startswith('no_') else [int(q) for q in adj[adj0[via]:adj0[via + 1]] if int(q) not in B and (not q & 1 or not OW[q >> 1]) and int(q) != a]): ban.add((ka, 2 * (b >> 1) + (1 - (b & 1))))
ban = np.array(sorted(ban), 'u4').reshape(-1, 2); log('verboden afslagen', len(ban))

# ---------- flitspalen, roodlichtcamera's, trajectcontroles ----------
KT = cKDTree(np.column_stack([X, Y])); wegvan = np.zeros(len(X), 'i4')
for i in range(E): wegvan[R[i, 4]:R[i, 5] + 1] = i
def hecht(p, v=None, r=30., d=None):
    """dichtstbijzijnde weg bij punt p, liefst in richting v -> (weg, s, d, zijwaarts)"""
    best = None
    for t in KT.query_ball_point(p, r):
        i = wegvan[t]; h = 0. if v is None else TX[t] * v[0] + TY[t] * v[1]; q = 1 if OW[i] or h >= 0 else -1
        if v is not None and h * q < .6: continue
        a = np.hypot(X[t] - p[0], Y[t] - p[1]) + (4. if LK[i] else 0.)
        if best is None or a < best[0]: best = (a, i, float(cs[t] - cs[R[i, 4]]), q, float((p[0] - X[t]) * TY[t] - (p[1] - Y[t]) * TX[t]))
    return best[1:] if best else None
kmh = lambda s: int(m.group()) if (m := RE.match(r'\d+', s or '')) else 0
nrm = lambda a, b: (lambda v: v / (np.hypot(*v) or 1))(np.array(b) - np.array(a)); cam = []; traj = []; dev = []; mis = 0
kno = [(k, v[1]) for k, v in D['junc'].items() if v[1]]; KJ = cKDTree(np.array([[X[R[adj[adj0[k]] >> 1, 5 if adj[adj0[k]] & 1 else 4]], Y[R[adj[adj0[k]] >> 1, 5 if adj[adj0[k]] & 1 else 4]]] for k, _ in kno])); dichtbij = lambda p: RE.sub(r'^Knooppunt ', '', kno[KJ.query(p)[1]][1])
def pad(A, B):
    """kortste weg van plek A naar plek B, met de rijrichting mee"""
    q = [(0., A[0], A[2])]; prev = {(A[0], A[2]): None}; af = {(A[0], A[2]): 0.}
    while q:
        c, e, d = heapq.heappop(q)
        if c > af[(e, d)]: continue
        if e == B[0] and d == B[2] and (c > 0 or (B[1] - A[1]) * d > 0):
            r = []; k = (e, d)
            while k: r.append(k); k = prev[k]
            r = r[::-1]; return [(int(e), int(d), round(A[1] if i == 0 else (0. if d > 0 else len_[e]), 1), round(B[1] if i == len(r) - 1 else (len_[e] if d > 0 else 0.), 1)) for i, (e, d) in enumerate(r)]
        if c > 60000: return None
        c2 = c + ((len_[e] - A[1] if d > 0 else A[1]) if prev[(e, d)] is None else len_[e]); n = R[e, 1 if d > 0 else 0]
        for k in adj[adj0[n]:adj0[n + 1]]:
            f, g = int(k >> 1), int(k & 1); df = -1 if g else 1
            if g and OW[f] or f == e: continue
            x = c2 + (300. if LK[f] else 0.)
            if x < af.get((f, df), 1e18): af[(f, df)] = x; prev[(f, df)] = (e, d); heapq.heappush(q, (x, f, df))
for soort, v, M in D['ctrl']:
    P = {}
    for r, _, p, _r in M:
        if p: P.setdefault(r, []).append(p)
    if 'average_speed' in soort:
        if 'from' not in P or 'to' not in P: mis += 1; continue
        a, b = P['from'][0], P['to'][-1]; h = nrm(a, b); A, B = hecht(a, None, 12.) or hecht(a), hecht(b, None, 12.) or hecht(b); w = A and B and pad(A, B)
        if not w: mis += 1; continue
        l = sum(abs(q[3] - q[2]) for q in w); na, nb_ = dichtbij(a), dichtbij(b); traj.append(dict(n=f"{strs[ed[src[w[0][0]], 7]]} {na}" + (f" - {nb_}" if nb_ != na else ''), v=kmh(v), len=round(l), path=w)); continue
    if not any(k in soort for k in ('maxspeed', 'traffic_signals', 'camera', 'red_light')) or 'device' not in P: continue
    de = P['device'][0]; fr = P.get('from', [None])[0]; to = P.get('to', [None])[0]; h = nrm(fr, to) if fr and to and fr != to else nrm(fr, de) if fr else None; q = hecht(fr or de, h, 25.) or hecht(de, h, 35.) or hecht(fr or de, None, 25.); rood = 'traffic_signals' in soort or 'red' in soort; dev.append(de)
    if not q: mis += 1; continue
    cam.append(dict(k='paal', e=int(q[0]), s=round(q[1], 1), d=int(q[2]), x=round(de[0], 1), y=round(de[1], 1), v=kmh(v), rl=int(rood), sn=int('maxspeed' in soort)))
DT = cKDTree(np.array(dev)); bijt = 0
for p, v, ri, refs in D['paal']:
    if DT.query(p)[0] < 14: continue
    q = hecht(p, None, 22.)
    if not q: mis += 1; continue
    d = 1 if OW[q[0]] else 1 if q[3] > 0 else -1; cam.append(dict(k='paal', e=int(q[0]), s=round(q[1], 1), d=int(d), x=round(p[0], 1), y=round(p[1], 1), v=kmh(v), rl=0, sn=1)); bijt += 1
log('camera\'s', len(cam), 'waarvan zonder relatie', bijt, 'roodlicht', sum(c['rl'] for c in cam), 'trajecten', len(traj), 'niet te plaatsen', mis); print('  ', [(t['n'], t['len'], t['v']) for t in traj[:12]])

# ---------- samenhang: per rijrichting, zonder keren op de weg en met verboden afslagen ----------
def netwerk():
    vb = set(map(tuple, ban.tolist())); I, J = [], []
    for n in range(nn):
        q = adj[adj0[n]:adj0[n + 1]].tolist(); dood = len(q) == 1
        for a in q:
            if not a & 1 and OW[a >> 1]: continue                      # hier kom je niet aan
            for b in q:
                if b & 1 and OW[b >> 1] or a == b and not dood: continue
                if (a, b ^ 1) not in vb: I.append(a); J.append(b ^ 1)   # toestand = 2 * weg + 1 bij rijden van a naar b
    M = csr_matrix((np.ones(len(I), 'i1'), (I, J)), (2 * E, 2 * E)); k, lab = connected_components(M, connection='strong'); return lab == np.argmax(np.bincount(lab))
goed = netwerk(); eil = ~(goed[::2] | goed[1::2]); log('buiten het grote net', int(eil.sum()), 'wegen,', round(len_[eil].sum() / 1000), 'km; een richting zonder uitweg', int((goed[::2] != goed[1::2])[OW == 0].sum())); np.save(TMP + 'goed.npy', goed)

# ---------- hoogteraster ----------
g = np.load(TMP + 'grof.npy')[::-1]; h, w = g.shape; dm = np.clip(np.round((g + 10) * 10), 0, 65535).astype('i4'); dl = dm.copy(); dl[:, 1:] -= dm[:, :-1]; dl[1:, 0] -= dm[:-1, 0]; b8 = (dl & 0xffff).astype('<u2').tobytes(); b8 = np.frombuffer(b8, 'u1').reshape(-1, 2).T.tobytes(); open(f'{MAP}/dem.bin', 'wb').write(gzip.compress(b8, 9)); log('hoogteraster', w, h, os.path.getsize(f'{MAP}/dem.bin') / 1e6, 'MB')

# ---------- wegschrijven ----------
pt = []; npt = np.zeros(E, 'i8'); kix = np.nonzero(keep)[0]; ka = np.searchsorted(kix, R[:, 4]); kb = np.searchsorted(kix, R[:, 5]); npt = kb - ka + 1; ix = np.concatenate([kix[i:j + 1] for i, j in zip(ka, kb)]); we = np.repeat(np.arange(E), npt); fst = np.r_[0, np.cumsum(npt)]; P = len(ix); lx = ro[R[we, 6]] - rs[R[we, 6]] + ix
eerst = np.zeros(P, bool); eerst[fst[:-1]] = True; X0, Y0 = 0, 300000
def delta(v):
    d = np.diff(v, prepend=0); d[eerst] = 0 if v is qx or v is qy else v[eerst]; assert np.abs(d).max() < 32767, np.abs(d).max(); return d
qx = np.round((X[ix] - X0) * 100).astype('i8'); qy = np.round((Y[ix] - Y0) * 100).astype('i8'); v16 = lambda a: np.frombuffer(np.asarray(a).astype('<i2').tobytes(), 'u1').reshape(-1, 2).T.tobytes()
qu = np.round(U[lx]).astype('i8'); iz = np.minimum(ix, R[we, 5] - 1); brug = Q['VL'][iz]; vl = (Q['NV'][iz] + 1).astype('u1')
# rondes: begin en eind van een gesloten rijbaan op dezelfde hoogte, het verschil loopt over hoogstens zestig meter uit
ZO = Z[ix].copy()
def rondes():
    for e in np.nonzero((R[:, 7] & 3) == 2)[0]:
        f = e
        while f > 0 and (R[f - 1, 7] & 3) == 1: f -= 1
        a, b = fst[f], fst[e + 1] - 1; d = ZO[a] - ZO[b]
        if abs(d) < .015: continue
        s = np.r_[0, np.cumsum(np.hypot(np.diff(X[ix[a:b + 1]]), np.diff(Y[ix[a:b + 1]])))]; L = min(60, s[-1] / 2); ZO[a:b + 1] += -d / 2 * np.clip(1 - s / L, 0, 1) + d / 2 * np.clip(1 - (s[-1] - s) / L, 0, 1); log('ronde dicht', e, round(float(d), 2))
# Koning Willem-Alexandertunnel in Maastricht: twee lagen boven elkaar, de A2 onder de N2. De hoogtemeting ziet alleen het dak, dus hier een eigen
# verloop op noordcoordinaat: (naam, richting, [(y, z)]), None = de gemeten hoogte
from scipy.ndimage import gaussian_filter1d
def maastricht():
    for naam, ri, kn in [('N2', -1, [(316940, None), (317150, 40.), (318640, 40.), (318888, 44.6), (318975, None)]), ('N2', 1, [(316908, None), (316957, 46.6), (317150, 40.), (318480, 40.), (318636, 43.5), (318690, None)]),
            ('A2', -1, [(316616, None), (316748, 45.), (316882, 41.4), (317017, 37.6), (317220, 33.4), (318640, 33.4), (318781, 36.9), (318895, 41.3), (319009, 46.4), (319090, None)]), ('A2', 1, [(316546, None), (316680, 46.), (316813, 42.3), (316947, 38.9), (317082, 35.8), (317220, 33.4), (318604, 33.4), (318720, 35.4), (318833, 39.6), (318947, 44.4), (319060, None)])]:
        Xo, Yo = X[ix], Y[ix]; ok = np.array([strs[ed[src[e], 7]] == naam and not LK[e] and np.sign(Yo[fst[e + 1] - 1] - Yo[fst[e]]) == ri and Xo[fst[e]] > 177700 and Xo[fst[e]] < 178700 and Yo[fst[e]] > 316300 and Yo[fst[e]] < 319900 for e in range(E)])[we]
        m = ok & (Yo >= kn[0][0]) & (Yo <= kn[-1][0]); i = np.nonzero(m)[0]; i = i[np.argsort(Yo[i])]; y, z = Yo[i], ZO[i]; ky = np.array([k[0] for k in kn], float); kz = np.array([np.interp(k[0], y, z) if k[1] is None else k[1] for k in kn]); g = np.arange(ky[0], ky[-1] + 5, 5.); v = np.interp(g, ky, kz); w = gaussian_filter1d(np.r_[2 * v[0] - v[60:0:-1], v, 2 * v[-1] - v[-2:-62:-1]], 5)[60:-60]; ZO[i] = np.interp(y, g, w); log('Maastricht', naam, ri, len(i), 'punten, wegen', sorted(set(we[i].tolist())))
rondes(); maastricht()
nz = [i for i in range(len(strs)) if strs[i]]; ST = {}; st = lambda i: 0 if not strs[i] else ST.setdefault(strs[i], len(ST) + 1); sid = np.array([[st(ed[e, c]) for c in (7, 8, 9, 10, 11)] for e in src], 'i8'); assert len(ST) < 65535
mid = (R[:, 4] + R[:, 5]) // 2; rm = [ra[sec[t]] for t in mid]; kom = np.array([r[12] == 1 for r in rm]); lit = np.array([r[13] == 1 or r[13] == 0 and r[12] == 1 for r in rm]); vlak = np.array([r[18] for r in rm]); fl = ed[src, 12]
at = np.column_stack([CL | LK << 2 | OW << 3 | (fl >> 3 & 1) << 4 | RO << 5 | kom << 6 | lit << 7, NF | NB << 4, ed[src, 5], ed[src, 6], R[:, 7] | (fl >> 1 & 1) << 2 | (fl >> 2 & 1) << 3 | vlak << 4 | eil << 6 | (fl >> 4 & 1) << 7]).astype('u1')
fe, fy, fd, fs = np.array(F_).T; tr8 = np.clip(np.round(TR * 4), 0, 255).astype('u1'); st8 = np.clip(np.round(STOP * 4), 0, 255).astype('u1')
B = b''.join([R[:, :2].astype('<u4').tobytes(), qx[fst[:-1]].astype('<i4').tobytes(), qy[fst[:-1]].astype('<i4').tobytes(), fe.astype('<u4').tobytes(), np.round(fs * 10).astype('<u4').tobytes(), ban.astype('<u4').tobytes(),
    sid.astype('<u2').T.tobytes(), TU.astype('<u2').T.tobytes(), npt.astype('<u2').tobytes(),
    v16(delta(qx)), v16(delta(qy)), v16(delta(np.round(ZO * 100).astype('i8'))), *[v16(delta(qu[:, k])) for k in range(6)], np.clip(np.round(S['bank'][ix] * 400), -127, 127).astype('i1').tobytes(), (brug | vl << 2).astype('u1').tobytes(),
    at.T.tobytes(), tr8.tobytes(), st8.tobytes(), (fy.astype(int) * 2 + (fd > 0)).astype('u1').tobytes(), S['TK'].astype('u1').tobytes(), np.clip(np.round(S['TT'] * 2), 0, 255).astype('u1').tobytes()])
J = {str(int(k)): v for k, v in D['junc'].items()}
hdr = dict(v=2, x0=X0, y0=Y0, nodes=nn, edges=E, points=P, feats=len(F_), ban=len(ban), dem=[50, 625000 - h * 100 + 50, 100, w, h, 10, 10], junctions=J, turns=[list(t) for t in TB], strings=[''] + list(ST))
open(f'{MAP}/graph.bin', 'wb').write(gzip.compress(B, 9)); json.dump(hdr, open(f'{MAP}/graph.json', 'w'), ensure_ascii=False, separators=(',', ':')); json.dump(dict(cam=cam, traj=traj), open(f'{MAP}/flits.json', 'w'), ensure_ascii=False, separators=(',', ':'))
log('klaar', round(len(B) / 1e6, 1), 'MB ruw', round(os.path.getsize(f'{MAP}/graph.bin') / 1e6, 1), 'MB gz, json', round(os.path.getsize(f'{MAP}/graph.json') / 1e6, 2), 'wegen', E, 'punten', P, 'teksten', len(ST))

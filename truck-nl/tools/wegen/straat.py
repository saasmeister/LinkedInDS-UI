"""Straatspullen uit de officiële kaart (BGT, CC0) klaarzetten voor het spel: paaltjes, fietsenrekken, banken, bakken, kasten, bushokjes en
straatnaamborden, elk op zijn echte plek.

  python3 straat.py <labels.npz>        labels.npz: straatnamen met plek en hoek (BGT-laag openbareruimtelabel)

Maakt public/map/s/<rx>_<ry>.bin: 'STRT', 101 x u4 plekken en per vierkante kilometer een deflate-blok met het aantal (u2), x en y
(u2, 2 cm), naam (u2, 0 = geen), soort (u1), richting (u1, deel van een cirkel; alleen bij namen) en daarna de namen onder elkaar.
De nummers van de soorten staan ook in src/straat.js. Soort 22 is een straatnaambord uit de kaart; soort 25 is een zijstraat zonder bekend
bord: het spel zoekt daar zelf een plek op de hoek."""
import sys, os, zlib, struct, collections, numpy as np
from scipy.spatial import cKDTree
from net import Net
import bron
BIJ = 65                                                                        # meter vanaf een weg in het spel
SOORT = {'paal': {'afsluitpaal': 1, 'haltepaal': 15, 'vlaggenmast': 19}, 'bord': {'straatnaambord': 22},
  'straatmeubilair': {'bolder': 2, 'fietsenrek': 3, 'fietsenkluis': 4, 'bank': 5, 'picknicktafel': 6, 'abri': 14, 'brievenbus': 16, 'betaalautomaat': 17, 'reclamezuil': 18, 'slagboom': 20, 'speelvoorziening': 21},
  'bak': {'afvalbak': 7, 'afval apart plaats': 8, 'container': 8, 'bloembak': 9, 'zand- / zoutbak': 10}, 'kast': {'niet-bgt': 11, 'CAI-kast': 11, 'telecom kast': 11, 'gaskast': 11, 'rioolkast': 11, 'GMS kast': 11, 'elektrakast': 12, 'openbare verlichtingkast': 12, 'telkast': 12, 'verkeersregelinstallatiekast': 13}}
NAAM = {n: k.split(' ')[0] for S in SOORT.values() for k, n in S.items()}

def punten(laag):
    """plek en soort van alle punten op de grond"""
    O = bron.Laag(laag); S = SOORT[laag]; K = np.asarray(O.K[:, :4]); los = np.array([S.get(n.split('/')[-1], 0) if n != 'niet-bgt' else 0 for n in O.namen], 'u1'); t = np.where(K >= 0, los[np.maximum(K, 0)], 0).max(1)
    if 'niet-bgt' in S: t = np.where(t > 0, t, S['niet-bgt'])
    B = np.asarray(O.B) / 100; m = (t > 0) & (np.asarray(O.h) == 0) & (B[:, 2] - B[:, 0] < 3); return (B[m, 0] + B[m, 2]) / 2, (B[m, 1] + B[m, 3]) / 2, t[m]

if __name__ == '__main__':
    N = Net(); XY = []; E = []; T = []
    for e in range(N.E):
        i = slice(N.first[e], N.first[e + 1]); s = np.linspace(0, N.len[e], max(2, int(N.len[e] / 8) + 1)); XY.append(np.column_stack([np.interp(s, N.S[i], C[i]) for C in (N.X, N.Y)])); T.append(np.column_stack([np.interp(s, N.S[i], C[i]) for C in (N.TX, N.TY, N.U[:, 4], N.U[:, 5])])); E.append(np.full(len(s), e))
    XY, T, E = np.concatenate(XY), np.concatenate(T), np.concatenate(E); boom = cKDTree(XY)
    x, y, t = [np.concatenate(q) for q in zip(*[punten(l) for l in SOORT])]; print('in de kaart', len(x)); d, _ = boom.query(np.column_stack([x, y]), distance_upper_bound=BIJ, workers=4); m = np.isfinite(d); x, y, t = x[m], y[m], t[m]
    # hetzelfde ding dat twee keer in de kaart staat
    P = np.column_stack([x, y]); weg = np.zeros(len(x), bool)
    for k in np.unique(t):
        i = np.where(t == k)[0]; r = {1: .3, 3: .25, 15: 6, 14: 2.5, 22: 1.2, 18: 1.5}.get(int(k), .5)
        for a, b in cKDTree(P[i]).query_pairs(r): weg[i[b]] |= not weg[i[a]]
    x, y, t = x[~weg], y[~weg], t[~weg]; print('bij een weg', len(x), {NAAM[k]: int(n) for k, n in zip(*np.unique(t, return_counts=True))})

    # straatnamen: elk naambord krijgt de straat waar het bij hoort, en op een hoek ook de dwarsstraat
    L = np.load(sys.argv[1]); lx, li, ln = L['X'], L['I'], L['N']; d, _ = boom.query(lx[:, :2], distance_upper_bound=120, workers=4); m = np.isfinite(d); lx, li = lx[m], li[m]; la = -np.radians(lx[:, 2]); LT = cKDTree(lx[:, :2]); naam = {}; nr = lambda s: naam.setdefault(s, len(naam) + 1); hoek = lambda a, b: abs((a - b + np.pi / 2) % np.pi - np.pi / 2); rond = lambda a: int(round((a % (2 * np.pi)) / (2 * np.pi) * 256)) & 255; rij = lambda q, p: abs((p[0] - lx[q, 0]) * np.sin(la[q]) - (p[1] - lx[q, 1]) * np.cos(la[q]))
    nm = np.zeros(len(x), 'i4'); ri = np.zeros(len(x), 'i4'); xx, yy, tt, nn, rr = [], [], [], [], []; soorten = collections.Counter()
    for i in np.where(t == 22)[0]:
        p = (x[i], y[i]); C = {}
        for q in LT.query_ball_point(p, 90):
            s = str(ln[li[q]]); c = rij(q, p) + .12 * np.hypot(p[0] - lx[q, 0], p[1] - lx[q, 1])   # hoe ver ligt de lijn van de straat, en hoe ver het label zelf
            if s not in C or c < C[s][0]: C[s] = (c, q)
        K = sorted(C.values())[:4]; K = [k for k in K if k[0] < 22]
        if not K: t[i] = 0; continue
        q = K[0][1]; nm[i], ri[i] = nr(str(ln[li[q]])), rond(la[q]); dwars = [k for k in K[1:] if hoek(la[k[1]], la[q]) > .5 and k[0] < 16]; soorten['twee namen' if dwars else 'een naam'] += 1
        if dwars: q = dwars[0][1]; xx.append(p[0]); yy.append(p[1]); tt.append(22); nn.append(nr(str(ln[li[q]]))); rr.append(rond(la[q]))
    # zijstraten zonder bord in de kaart: waar komt de lijn van de straatnaam uit op een weg van het spel?
    bord = cKDTree(P[~weg][t == 22] if (t == 22).any() else np.zeros((1, 2))); kom = (N.kom[E] == 1) | (N.day[E] <= 50); mond = {}   # de komgrens staat niet overal in de gegevens: de maximumsnelheid telt ook
    for q in range(len(lx)):
        u = np.array([np.cos(la[q]), np.sin(la[q])]); b = np.array(boom.query_ball_point(lx[q, :2], 75))
        if not len(b): continue
        v = XY[b] - lx[q, :2]; w = v @ u; z = np.abs(v[:, 0] * u[1] - v[:, 1] * u[0]); schuin = np.abs(T[b, 0] * u[1] - T[b, 1] * u[0]) / np.maximum(np.hypot(T[b, 0], T[b, 1]), 1e-6); ok = (z < 4.2) & (schuin > .55) & kom[b] & (np.abs(w) > 6)
        for kant in (1, -1):
            j = np.where(ok & (w * kant > 0))[0]
            if not len(j): continue
            j = j[np.abs(w[j]).argmin()]; k = b[j]; eigen = N.str[N.sid[1, E[k]]]; s = str(ln[li[q]])
            if s == eigen or np.any(ok & (np.sign(w) == kant) & (np.abs(w) < abs(w[j]) - 1)): continue
            key = (s, int(XY[k, 0] // 40), int(XY[k, 1] // 40))
            if key not in mond or abs(w[j]) < mond[key][0]: mond[key] = (abs(w[j]), k, u * -kant, s)
    n = 0
    for (s, *_), (a, k, u, _) in mond.items():
        half = max(T[k, 3], -T[k, 2]); p = XY[k] + u * (half + 3.)                            # u wijst van de weg de zijstraat in
        if bord.query(p)[0] < 28: continue
        xx.append(p[0]); yy.append(p[1]); tt.append(25); nn.append(nr(s)); rr.append(rond(np.arctan2(u[1], u[0]))); n += 1
    print('naamborden', dict(soorten), 'zijstraten zonder bord', n); m = t > 0; x, y, t, nm, ri = [np.concatenate([a[m], b]) for a, b in ((x, xx), (y, yy), (t, tt), (nm, nn), (ri, rr))]; t = t.astype('i4'); nm = nm.astype('i4'); ri = ri.astype('i4'); NL = [''] + list(naam)

    out = f'{bron.MAP}/s'; os.makedirs(out, exist_ok=True); [os.remove(f'{out}/{f}') for f in os.listdir(out)]; cx, cy = np.floor(x / 1000).astype(int), np.floor(y / 1000).astype(int); rx, ry = cx // 10, (cy - 300) // 10; ci = (cy - 300 - ry * 10) * 10 + cx - rx * 10; tot = 0; druk = 0
    for g in np.unique(rx * 100 + ry):
        w = np.where(rx * 100 + ry == g)[0]; w = w[np.lexsort((x[w], t[w], ci[w]))]; blok = []; off = [4 + 404]
        for q in range(100):
            v = w[ci[w] == q]; a = b''
            if len(v):
                u, inv = np.unique(nm[v], return_inverse=True); 
                if u[0] != 0: u = np.r_[0, u]; inv = inv + 1
                h = np.array([len(v)], '<u2'); a = b''.join([h.tobytes(), np.minimum((x[v] - cx[v] * 1000) * 50, 49999).astype('<u2').tobytes(), np.minimum((y[v] - cy[v] * 1000) * 50, 49999).astype('<u2').tobytes(), inv.astype('<u2').tobytes(), t[v].astype('u1').tobytes(), ri[v].astype('u1').tobytes(), '\n'.join(NL[i] for i in u[1:]).encode()]); druk = max(druk, len(v))
            z = zlib.compressobj(9, zlib.DEFLATED, -15); blok.append(z.compress(a) + z.flush() if a else b''); off.append(off[-1] + len(blok[-1]))
        f = b'STRT' + struct.pack('<101I', *off) + b''.join(blok); tot += len(f); open(f'{out}/{g // 100}_{g % 100}.bin', 'wb').write(f)
    print('samen', len(x), 'spullen in', len(os.listdir(out)), 'bestanden,', round(tot / 1e6, 2), 'MB, drukste blok', druk)

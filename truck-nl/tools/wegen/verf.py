"""Witte vlakken op het wegdek van rijkswegen (verdrijvingsvlakken, puntstukken en zebrapaden) uit het DTB van Rijkswaterstaat.
Uitvoer public/map/verf.bin: gzip van u32 aantal vakken; per vak u16 cx, u16 cy, u32 punten, u32 hoeken; daarna per vak
x, y (u16, 2 cm), z (i16, dm), langs en dwars (i16, cm, in de lengterichting van het vlak), halve breedte (u8, dm) en soort (u8:
0 vol wit, 1 gearceerd, 2 zebra, 3 blokken langs de rand) en driehoeken (u16). Lange vlakken zijn in stukken van 6 m geknipt."""
import gzip, os, sys, numpy as np, shapely, collections
from shapely import affinity
TMP = os.environ.get('TMP_WEGEN', '/tmp/claude-0/s/386102891803/scratchpad/wegen/'); d = np.load(TMP + 'dtb.npz', allow_pickle=True); H, P, R, nm = d['H'], d['P'], d['R'], [str(n) for n in d['namen']]
reg = nm.index('reg'); W = [nm.index(c) for c in ('R910517', 'R910519', 'R910307', 'R910305')]; I = np.nonzero((H[:, 0] == reg) & np.isin(H[:, 1], W))[0]; V = collections.defaultdict(lambda: ([], [])); n = fout = 0
for i in I.tolist():
    p = P[R[i]:R[i + 1]]
    if len(p) < 4: continue
    q = shapely.make_valid(shapely.Polygon(p[:, :2])); q = shapely.simplify(q, .02)
    if q.is_empty or q.area < .15: fout += 1; continue
    r = shapely.minimum_rotated_rectangle(q)
    if shapely.get_type_id(r) != 3: continue
    soort = W.index(int(H[i, 1])) if int(H[i, 1]) in W else 0; soort = (0, 1, 3, 2)[soort]; c = shapely.get_coordinates(r); a, b = c[1] - c[0], c[2] - c[1]; u = a if np.hypot(*a) > np.hypot(*b) else b; L = np.hypot(*u); u = u / L; m = c[:4].mean(0); s0 = -L / 2; K = max(1, int(np.ceil(L / 6))); st = []
    for k in range(K):
        f, g = s0 + L * k / K, s0 + L * (k + 1) / K; w = np.array([-u[1], u[0]]) * 400; st.append(shapely.Polygon([m + u * f - w, m + u * g - w, m + u * g + w, m + u * f + w]))
    for t in shapely.get_parts(shapely.intersection(q, np.array(st))):
        for e in shapely.get_parts(t):
            if shapely.get_type_id(e) != 3 or e.area < .02: continue
            for T in shapely.get_parts(shapely.constrained_delaunay_triangles(e)):
                x = shapely.get_coordinates(T)[:3]; z = p[np.argmin(((p[:, None, :2] - x[None]) ** 2).sum(2), 0), 2]; cx, cy = np.floor(x.mean(0) / 1000).astype(int); X, Z = V[(int(cx), int(cy))]; B = min(np.hypot(*a), np.hypot(*b)) / 2; la = (x - m) @ u; dw = (x - m) @ np.array([-u[1], u[0]]); o = (x[1, 0] - x[0, 0]) * (x[2, 1] - x[0, 1]) - (x[1, 1] - x[0, 1]) * (x[2, 0] - x[0, 0]); ix = [0, 1, 2] if o > 0 else [0, 2, 1]
                for j in ix: X.append((x[j] - (cx * 1000, cy * 1000)) * 50); Z.append((z[j] * 10, la[j] * 100, dw[j] * 100, min(255, B * 10), soort))
    n += 1
# belijning van stroken naast een busbaan (busstrook.py)
import pickle
for w, zz, soort in pickle.load(open(TMP + 'busstrook.pkl', 'rb')) if os.path.exists(TMP + 'busstrook.pkl') else []:
    for e in shapely.get_parts(shapely.simplify(shapely.from_wkb(w), .01)):
        for T in shapely.get_parts(shapely.constrained_delaunay_triangles(e)):
            x = shapely.get_coordinates(T)[:3]; cx, cy = np.floor(x.mean(0) / 1000).astype(int); X, Z = V[(int(cx), int(cy))]; o = (x[1, 0] - x[0, 0]) * (x[2, 1] - x[0, 1]) - (x[1, 1] - x[0, 1]) * (x[2, 0] - x[0, 0])
            for j in ([0, 1, 2] if o > 0 else [0, 2, 1]): X.append((x[j] - (cx * 1000, cy * 1000)) * 50); Z.append((zz * 10, 0, 0, 0, soort))
    n += 1
kop, lijf = [np.uint32(len(V)).tobytes()], []; tot = 0
for (cx, cy), (X, Z) in sorted(V.items()):
    X = np.clip(np.rint(np.array(X)), 0, 50000).astype('u2'); Z = np.clip(np.rint(np.array(Z)), -32000, 32000).astype('i2'); vol = Z[:, 4] == 0; Z[vol, 1:4] = 0; k = np.column_stack([X.astype('i4'), Z]); u, inv = np.unique(k, axis=0, return_inverse=True); kop.append(np.array([cx, cy], 'u2').tobytes() + np.array([len(u), len(inv)], 'u4').tobytes()); lijf.append(u[:, 0].astype('u2').tobytes() + u[:, 1].astype('u2').tobytes() + b''.join(u[:, c].astype('i2').tobytes() for c in (2, 3, 4)) + u[:, 5:7].astype('u1').tobytes() + inv.ravel().astype('u2').tobytes()); tot += len(inv) // 3; assert len(u) < 65536
b = gzip.compress(b''.join(kop + lijf), 9, mtime=0); open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/map/verf.bin'), 'wb').write(b); print('vlakken', n, 'overgeslagen', fout, 'driehoeken', tot, 'vakken', len(V), 'bestand', len(b))

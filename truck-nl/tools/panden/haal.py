"""Stap 1: echte gebouwen langs de wegen uit de 3DBAG (TU Delft en 3DGI, CC BY 4.0) halen.

Per tegel van de 3DBAG: downloaden, de panden dicht genoeg bij een weg uit het spel bewaren (dakvlakken LoD2.2, grondvlak, bouwjaar,
bouwlagen, soort dak, ligging) en de tegel zelf weer weggooien. Uit: één klein .npz-bestand per tegel.
Gebruik: MAP_SRC=<bronmap> python haal.py <tegels.json> <uitmap> [aantal processen]"""
import os, sys, json, time, urllib.request as R
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
import numpy as np, orjson, gzip
from multiprocessing import Pool
SRC = os.environ['MAP_SRC']; X0, Y0, CELL, GW, GH = 0, 300000, 50, 5800, 6500
POS = {'vrijstaand': 1, 'hoek': 2, 'tussen': 3, '2-1kap': 4, 'twee-onder-een-kap': 4}; DAK = {'horizontal': 1, 'multiple horizontal': 2, 'slanted': 3}
_d = {}
def D(name, x, y):
    if name not in _d: _d[name] = np.load(f'{SRC}/tmp/{name}.npy', mmap_mode='r')
    i, j = ((y - Y0) / CELL).astype(int).clip(0, GH - 1), ((x - X0) / CELL).astype(int).clip(0, GW - 1); return _d[name][i, j]

def haal(u):
    for k in range(7):
        try:
            b = R.urlopen(R.Request(u, headers={'User-Agent': 'map-check/1.0'}), timeout=180).read(); return orjson.loads(gzip.decompress(b) if b[:2] == b'\x1f\x8b' else b)
        except Exception as e: fout = e; time.sleep(2 + 4 * k)
    raise fout

def tegel(a):
    tid, u, uit = a
    if os.path.exists(uit): return tid, -1, 0
    t0 = time.time(); d = haal(u); C = d['CityObjects']; tr = d.get('transform') or {'scale': [1, 1, 1], 'translate': [0, 0, 0]}; V = np.array(d['vertices'], 'f8') * tr['scale'] + tr['translate']; del d
    B = [(k, o) for k, o in C.items() if o['type'] == 'Building']
    if not B: np.savez_compressed(uit, n=0); return tid, 0, 0
    ats = [o['attributes'] for _, o in B]; g0 = [next((g['boundaries'] for g in o.get('geometry', []) if g['lod'] == '0'), None) for _, o in B]
    c = np.array([V[np.concatenate([r[0] for r in g]), :2].mean(0) if g else (0, 0) for g in g0]); ext = np.array([np.ptp(V[np.concatenate([r[0] for r in g]), :2], axis=0).max() if g else 0 for g in g0])
    A = np.array([a.get('b3_opp_grond') or 0 for a in ats]); zg = np.array([a.get('b3_z_maaiveld') if a.get('b3_z_maaiveld') is not None else np.nan for a in ats]); zt = np.array([a.get('b3_z_max') if a.get('b3_z_max') is not None else np.nan for a in ats]); h = np.nan_to_num(zt - zg)
    ds, dm = D('dist', c[:, 0], c[:, 1]) - ext / 2, D('dmw', c[:, 0], c[:, 1]) - ext / 2
    lim = np.select([(A > 6000) | (h > 40), (A > 1800) | (h > 20), A > 350, A > 90, A > 14], [1500, 800, 300, 150, 90], 0); lim = np.where((dm < 520) & (A > 80), np.maximum(lim, 320), lim)
    ok = np.nonzero((ds < lim) & np.array([str(a.get('status', '')).startswith(('Pand in gebruik', 'Verbouwing')) or 'gebruik' in str(a.get('status', '')) for a in ats]))[0]
    rij, rst, vst, xyz, gst, gxy = [], [0], [], [], [0], []      # rst: vlakken per pand; vst: ringen (aantal punten, negatief = gat); xyz in cm
    nv = 0
    for i in ok:
        k, o = B[i]; a = ats[i]; q = 0
        for ch in o.get('children', []):
            for g in C[ch].get('geometry', []):
                if g['lod'] != '2.2': continue
                sf = g['semantics']['surfaces']; schil = zip(g['boundaries'], g['semantics']['values']) if g['type'] == 'Solid' else [(g['boundaries'], g['semantics']['values'])]
                for bs, vs in schil:
                    for f, s in zip(bs, vs):
                        if s is None or sf[s]['type'] != 'RoofSurface': continue
                        q += 1
                        for r, ring in enumerate(f): vst.append(len(ring) if r == 0 else -len(ring)); xyz.append(V[ring])
        if not q: # geen 3D-model: grondvlak met de bekende hoogte
            for f in g0[i] or []:
                p = V[f[0]].copy(); p[:, 2] = zt[i] if zt[i] == zt[i] else (zg[i] if zg[i] == zg[i] else p[:, 2]) + 3; vst.append(len(p)); xyz.append(p); q += 1
        rst.append(rst[-1] + q)
        for f in g0[i] or []: gxy.append(V[f[0], :2]); gst.append(gst[-1] + len(f[0])); break
        else: gst.append(gst[-1])
        try: bid = int(k.rsplit('.', 1)[1])
        except ValueError: bid = 0
        z = zg[i] if zg[i] == zg[i] else float(V[g0[i][0][0], 2].min()) if g0[i] else 0
        rij.append((bid, a.get('oorspronkelijkbouwjaar') or 0, a.get('b3_bouwlagen') or 0, min(65535, a.get('b3_aantal_vbo') or 0), POS.get(a.get('b3_gebouwpositie'), 0), DAK.get(a.get('b3_dak_type'), 0), int(bool(a.get('b3_is_glas_dak') or a.get('b3_kas_warenhuis'))), z, A[i]))
    n = len(rij); poss = sorted({str(a.get('b3_gebouwpositie')) for a in ats})
    if not n: np.savez_compressed(uit, n=0); return tid, 0, time.time() - t0
    K = list(zip(*rij)); tmp = uit + '.deel.npz'
    np.savez_compressed(tmp, n=n, bid=np.array(K[0], 'i8'), jaar=np.array(K[1], 'i4').clip(0, 65535).astype('u2'), lagen=np.array(K[2], 'i4').clip(0, 255).astype('u1'), vbo=np.array(K[3], 'u2'), pos=np.array(K[4], 'u1'), dak=np.array(K[5], 'u1'), glas=np.array(K[6], 'u1'), zg=np.array(K[7], 'f4'), opp=np.array(K[8], 'f4'),
        rst=np.array(rst, 'i4'), vst=np.array(vst, 'i4'), xyz=np.round(np.concatenate(xyz) * 100).astype('i4'), gst=np.array(gst, 'i4'), gxy=np.round((np.concatenate(gxy) if gxy else np.zeros((0, 2))) * 100).astype('i4'), poss=np.array(poss))
    os.replace(tmp, uit); return tid, n, time.time() - t0

if __name__ == '__main__':
    T = json.load(open(sys.argv[1])); uit = sys.argv[2]; np_ = int(sys.argv[3]) if len(sys.argv) > 3 else 3; os.makedirs(uit, exist_ok=True); t0 = time.time(); tot = 0
    J = [(t[0], t[1], f"{uit}/{t[0].replace('/', '-')}.npz") for t in T]; J = [j for j in J if not os.path.exists(j[2])]; print(len(J), 'tegels te doen', flush=True)
    with Pool(np_, maxtasksperchild=40) as p:
        for i, (t, n, s) in enumerate(p.imap_unordered(tegel, J)):
            tot += max(0, n)
            if i % 25 == 0: print(i, t, n, round(s, 1), 's; panden', tot, 'na', round(time.time() - t0), 's', flush=True)
    print('KLAAR', tot, round(time.time() - t0), flush=True)

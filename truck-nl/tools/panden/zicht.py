"""Stap 3: welke panden zijn vanaf de weg te zien, en hoe groot?

Per gebied van 10 bij 10 km: alle panden als hoogtekaart van 1 m, dan vanaf elke 20 m weg rondkijken. Een pand dat nergens boven zijn buren uitkomt, hoeft niet in het spel.
Gebruik: python zicht.py <ruw> <uit> [aantal processen] [gebied, bijv. 19_20 ...]   (MAP_SRC en WEG_SRC zoals bij de andere kaartprogramma's)"""
import os, sys, json, time
import numpy as np, numba as nb
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'wegen'))
R0, MAR, OOG = 10000, 1500, 6.5

def laad(ruw, x0, y0, x1, y1):
    """alle panden waarvan het midden in de rechthoek ligt, uit alle tegels samen"""
    T = json.load(open(os.path.join(ruw, '..', 'tegels.json'))); D = []
    for t in T:
        b = t[3]; f = f"{ruw}/{t[0].replace('/', '-')}.npz"
        if b[2] < x0 or b[0] > x1 or b[3] < y0 or b[1] > y1: continue
        if not os.path.exists(f): print('ontbreekt', t[0], flush=True); continue
        d = np.load(f)
        if int(d['n']): D.append({k: d[k] for k in d.files if k != 'poss'})
    if not D: return None
    o = {k: np.concatenate([d[k] for d in D]) for k in ('bid', 'jaar', 'lagen', 'vbo', 'pos', 'dak', 'glas', 'zg', 'opp', 'vst', 'xyz', 'gxy')}
    def reeks(k, tot):
        u = [np.zeros(1, 'i8')]; b = 0
        for d in D: u.append(d[k][1:].astype('i8') + b); b += int(d[k][-1])
        return np.concatenate(u)
    # rst in haal.py telt vlakken; hier omzetten naar ringen (een ring met een negatief aantal is een gat)
    vlak0 = np.nonzero(o['vst'] > 0)[0]; o['ring0'] = np.append(vlak0, len(o['vst'])); o['rst'] = reeks('rst', 0); o['gst'] = reeks('gst', 0); o['pst'] = np.r_[0, np.cumsum(np.abs(o['vst']))].astype('i8')
    n = len(o['bid']); m = np.zeros((n, 4)); g = o['gst']; ok = g[1:] > g[:-1]; X = o['gxy']
    for q, f in enumerate((np.minimum, np.minimum, np.maximum, np.maximum)):
        v = f.reduceat(X[:, q % 2], np.minimum(g[:-1], len(X) - 1)); m[:, q] = np.where(ok, v, 0) / 100
    o['bb'] = m; c = (m[:, :2] + m[:, 2:]) / 2; o['mid'] = c; o['in'] = ok & (c[:, 0] >= x0) & (c[:, 0] < x1) & (c[:, 1] >= y0) & (c[:, 1] < y1); return o

@nb.njit(cache=True)
def vul(H, I, w, h, ox, oy, rst, ring0, vst, pst, xyz, mask, bas):
    """elk dakvlak in de hoogtekaart zetten; hoogte per vak uit het vlak zelf (gemiddelde van de hoekpunten is te grof bij schuine daken)"""
    xs = np.zeros(4096)
    for b in range(len(rst) - 1):
        if not mask[b]: continue
        for f in range(rst[b], rst[b + 1]):
            r0, r1 = ring0[f], ring0[f + 1]; a, e = pst[r0], pst[r0 + 1]; n = e - a
            # vlak door de ring (Newell)
            nx = ny = nz = cx = cy = cz = 0.
            for i in range(n):
                p = xyz[a + i]; q = xyz[a + (i + 1) % n]; nx += (p[1] - q[1]) * float(p[2] + q[2]); ny += (p[2] - q[2]) * float(p[0] + q[0]); nz += (p[0] - q[0]) * float(p[1] + q[1]); cx += p[0]; cy += p[1]; cz += p[2]
            cx /= n; cy /= n; cz /= n
            if abs(nz) < 1e-3: continue
            sx, sy = -nx / nz, -ny / nz
            if abs(sx) > 8 or abs(sy) > 8: sx = sy = 0.
            y0 = 1 << 30; y1 = -(1 << 30)
            for i in range(a, e): y0 = min(y0, xyz[i, 1]); y1 = max(y1, xyz[i, 1])
            j0 = max(0, int((y0 / 100. - oy))); j1 = min(h - 1, int((y1 / 100. - oy)))
            for j in range(j0, j1 + 1):
                Y = (oy + j + .5) * 100; k = 0
                if j0 == j1: Y = cy
                for r in range(r0, r1):
                    s, t = pst[r], pst[r + 1]
                    for i in range(s, t):
                        u = i + 1 if i + 1 < t else s; ya, yb = xyz[i, 1], xyz[u, 1]
                        if (ya <= Y) != (yb <= Y) and k < 4096: xs[k] = xyz[i, 0] + (Y - ya) / (yb - ya) * (xyz[u, 0] - xyz[i, 0]); k += 1
                v = np.sort(xs[:k])
                for q in range(0, k - 1, 2):
                    i0 = max(0, int(np.floor(v[q] / 100. - ox))); i1 = min(w - 1, int(np.floor(v[q + 1] / 100. - ox)))
                    for i in range(i0, i1 + 1):
                        z = (cz + ((ox + i + .5) * 100 - cx) * sx + (Y - cy) * sy) / 100. - bas; z10 = int(z * 10)
                        if z10 > H[j, i]: H[j, i] = z10; I[j, i] = b + 1

@nb.njit(cache=True, parallel=True)
def kijk(H, I, w, h, ox, oy, P, bas, zg, S, ver):
    """S[b] = grootste hoek (in duizendsten radiaal) waaronder pand b te zien is; ver[b] = afstand waarop dat was"""
    NS = 360; nt = nb.get_num_threads(); SS = np.zeros((nt, len(S)), np.float32); VV = np.zeros((nt, len(S)), np.float32)
    for c in nb.prange(nt):
        for p in range(c, len(P), nt):
            x, y, z = P[p, 0] - ox, P[p, 1] - oy, P[p, 2] - bas; f = (p * .618034) % 1.
            for k in range(NS):
                a = 2 * np.pi * (k + f) / NS; dx, dy = np.cos(a), np.sin(a); top = -9.; r = 2.; vorig = 0
                while r < 1450.:
                    i, j = int(x + dx * r), int(y + dy * r)
                    if i < 0 or j < 0 or i >= w or j >= h: break
                    b = I[j, i]
                    if b:
                        e = (H[j, i] * .1 - z) / r
                        if e > top:
                            on = (zg[b - 1] - bas - z) / r; zien = (e - max(top, on)) * 1000
                            if zien > SS[c, b - 1]: SS[c, b - 1] = zien; VV[c, b - 1] = r
                            top = e
                    r += 1. if r < 260 else 2. if r < 620 else 4.
    for b in nb.prange(len(S)):
        for c in range(nt):
            if SS[c, b] > S[b]: S[b] = SS[c, b]; ver[b] = VV[c, b]

def gebied(ruw, uit, rx, ry, N, poi):
    f = f'{uit}/zicht_{rx}_{ry}.npz'
    if os.path.exists(f): return
    t0 = time.time(); x0, y0 = rx * R0, 300000 + ry * R0; X0, Y0, X1, Y1 = x0 - MAR, y0 - MAR, x0 + R0 + MAR, y0 + R0 + MAR; d = laad(ruw, X0, Y0, X1, Y1)
    if d is None or not d['in'].any(): np.savez_compressed(f, bid=np.zeros(0, 'i8'), hoek=np.zeros(0, 'f4'), ver=np.zeros(0, 'f4')); return print(rx, ry, 'leeg', flush=True)
    w, h = int(X1 - X0), int(Y1 - Y0); bas = -20.; H = np.full((h, w), -1, 'i2'); I = np.zeros((h, w), 'i4'); vul(H, I, w, h, X0, Y0, d['rst'], d['ring0'], d['vst'], d['pst'], d['xyz'].astype('f8'), d['in'], bas)
    # standplaatsen: elke 20 m weg (en de terreinen van bedrijven), oog op 6,5 m: zo hoog zit de camera achter de truck hooguit
    e = N.e; s = N.S; k = (N.X > X0) & (N.X < X1) & (N.Y > Y0) & (N.Y < Y1); k[1:] |= k[:-1]; i = np.nonzero(k[1:] & (e[1:] == e[:-1]))[0]; l = np.hypot(N.X[i + 1] - N.X[i], N.Y[i + 1] - N.Y[i]); m = np.maximum(1, np.ceil(l / 20)).astype(int); q = np.repeat(i, m); t = (np.arange(len(q)) - np.repeat(np.cumsum(m) - m, m)) / np.repeat(m, m); P = np.stack([a[q] + (a[q + 1] - a[q]) * t for a in (N.X, N.Y, N.Z)], 1)
    c = np.round(P / [14, 14, 4]).astype('i8'); _, u = np.unique(c[:, 0] * 10**9 + c[:, 1] * 100 + c[:, 2], return_index=True); P = P[np.sort(u)]
    if len(poi): b = poi[(poi[:, 0] > X0) & (poi[:, 0] < X1) & (poi[:, 1] > Y0) & (poi[:, 1] < Y1)]; P = np.vstack([P] + [b + [dx, dy, 0] for dx in (-24, 0, 24) for dy in (-24, 0, 24)])
    P = P + [0, 0, OOG]; n = len(d['bid']); S = np.zeros(n, 'f4'); ver = np.zeros(n, 'f4'); kijk(H, I, w, h, X0, Y0, P, bas, d['zg'].astype('f8'), S, ver)
    c = d['mid']; b = d['in'] & (c[:, 0] >= x0) & (c[:, 0] < x0 + R0) & (c[:, 1] >= y0) & (c[:, 1] < y0 + R0); np.savez_compressed(f, bid=d['bid'][b], hoek=S[b], ver=ver[b]); z = S[b]
    print(rx, ry, 'panden', int(b.sum()), 'zichtbaar', int((z > 0).sum()), '> 5 mrad', int((z > 5).sum()), '> 20', int((z > 20).sum()), '> 60', int((z > 60).sum()), 'standplaatsen', len(P), round(time.time() - t0, 1), 's', flush=True)

if __name__ == '__main__':
    import net; ruw, uit = sys.argv[1:3]; nb.set_num_threads(int(sys.argv[3]) if len(sys.argv) > 3 else 4); os.makedirs(uit, exist_ok=True); N = net.Net(); M = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'map')
    J = json.load(open(f'{M}/poi.json')); poi = np.array([(p['x'], p['y'], p.get('z', 0) or 0) for v in J.values() if isinstance(v, list) for p in v if isinstance(p, dict) and 'x' in p and 'y' in p], 'f8').reshape(-1, 3)
    if len(poi): from scipy.spatial import cKDTree; _, i = cKDTree(np.column_stack([N.X, N.Y])).query(poi[:, :2]); poi[:, 2] = N.Z[i]
    W = sys.argv[4:] or sorted({f'{int(x)}_{int(y)}' for x, y in np.unique(np.stack([N.X // R0, (N.Y - 300000) // R0], 1), axis=0)}); print(len(W), 'gebieden,', len(poi), 'terreinen', flush=True)
    for g in W: gebied(ruw, uit, *map(int, g.split('_')), N, poi)
    print('KLAAR', flush=True)

"""Echte verkeersborden uit de open data van het NDW (https://opendata.ndw.nu, CC0) klaarzetten voor het spel.

  python3 borden.py <borden.npz> <tekst.json>

Maakt public/map/borden.json (soorten borden en plaatsnamen) en public/map/b/<rx>_<ry>.bin: 'BORD', 101 x u4 plekken en per
vierkante kilometer een deflate-blok met x, y (u2, 2 cm), soort (u2), kijkrichting (u1, deel van een cirkel) en onderbord (u1).
De bron geeft de richting maar in vier windstreken; de precieze richting volgt uit de dichtstbijzijnde weg.
"""
import sys, os, re, json, zlib, struct, collections, numpy as np
from scipy.spatial import cKDTree
from net import Net
from bron import MAP
BIJ = 55                                                                        # meter vanaf een weg in het spel
ONDER = ['', 'fb', 'best', 'laden', 'wsr', 'bus', '100 m', '150 m', '200 m', '300 m', '50 m', 'op', 'Drempels', 'Herhaling', '6-19 h', 'School', 'vakken', 'uitrit', 'snor', '500 m', 'scheiding', 'Wildrooster', 'wegdek', 'f', 'lr', '19-6 h', 'gasten']

def onder(t):
    """het onderbord dat we tekenen, of 0"""
    t = t.lower(); g = lambda *q: any(k in t for k in q)
    if not re.search(r'\((.+?)\)', t): return 0
    if g('onleesbaar'): return 0
    if g('opladen', 'elektrische', 'electrische'): return 3
    if g('wegsleep'): return 4
    if g('lijnbus'): return 5
    if g('bestemmingsverkeer'): return 2
    if g('uitgezonderd'): return 23 if '[[fietser]]' in t and 'bromfietser' not in t else 26 if g('vergunning', 'aanwonende', 'laden') else 1
    if g('6-19', '6 - 19', '06-19'): return 14
    if g('19-6', '19 - 6'): return 25
    if g('tegenliggers'): return 11
    if g('parkeervakken', 'parkervakken'): return 24
    m = re.search(r'(\d+) ?m\b', t)
    if m and int(m[1]) in (50, 100, 150, 200, 300, 500): return ONDER.index(f'{int(m[1])} m')
    for k, i in (('drempel', 12), ('herhaling', 13), ('school', 15), ('in de vakken', 16), ('uitrit', 17), ('snorfiets', 18), ('rijbaanscheiding', 20), ('rooster', 21), ('wegdek', 22)):
        if k in t: return i
    return 0

GETAL = {'A1', 'A2', 'A4', 'A5', 'C17', 'C18', 'C19', 'C20', 'C21', 'L1'}; WEG = {'onbekend', 'A3', 'K14', 'H1a', ''}
def soort(c, b, z):
    """sleutel van het bord: code, getal en of het een zonebord is"""
    if c in WEG: return None
    zone = {'ZB': 'z', 'ZO': 'z', 'ZH': 'z', 'ZE': 'e'}.get(z, '')
    if c in GETAL:
        try: v = float(str(b).replace(',', '.').replace('T', ''))
        except ValueError: return None
        if c in ('A1', 'A2', 'A4', 'A5'):
            if v not in (5, 15, 20, 30, 40, 50, 60, 70, 80, 90, 100, 120, 130): return None
            return f'{c}|{v:.0f}' + ('|z' if zone else '')
        if not .5 <= v <= 60: return None
        return f'{c}|{v:.0f}' if v == round(v) and c not in ('C18', 'C19', 'L1') else f'{c}|{v:.1f}'
    if c in ('H1', 'H2'): return f'{c}|{b}' if b else None
    if c in ('E1', 'E10', 'C22a') and zone: return f'{c}|{zone}'
    if c in ('D2', 'C4', 'D5', 'D6', 'D7', 'L19') and str(b).upper()[:1] == 'L': return c + '|L'
    return c.replace('C7a', 'C7').replace('C7b', 'C7').replace('L3b', 'L3')

if __name__ == '__main__':
    d = np.load(sys.argv[1]); tx = {int(k): v for k, v in json.load(open(sys.argv[2])).items()}; N = Net(); ok = d['pl'] != 'B'; x, y, c, b, bl, dd, zc = [d[k] for k in ('x', 'y', 'c', 'b', 'bl', 'dd', 'zc')]
    # punten om de 10 meter langs alle wegen
    S = []; hi, lo = N.U[:, 5], N.U[:, 4]
    for e in range(N.E):
        i = slice(N.first[e], N.first[e + 1]); s = np.linspace(0, N.len[e], max(2, int(N.len[e] / 10) + 1)); g = lambda v: np.interp(s, N.S[i], v[i]); S.append(np.column_stack([g(N.X), g(N.Y), g(N.TX), g(N.TY), g(lo), g(hi), s, np.full(len(s), e)]))
    S = np.vstack(S); T = cKDTree(S[:, :2]); D, Q = T.query(np.column_stack([x, y]), k=8, distance_upper_bound=BIJ, workers=4); m = np.where(ok & np.isfinite(D[:, 0]))[0]; print('borden bij een weg:', len(m)); D, Q = D[m], np.minimum(Q[m], len(S) - 1)
    q = S[Q]; dx, dy = x[m, None] - q[..., 0], y[m, None] - q[..., 1]; h = np.hypot(q[..., 2], q[..., 3]); tx_, ty_ = q[..., 2] / h, q[..., 3] / h; lat = dx * ty_ - dy * tx_; ds = dx * tx_ + dy * ty_; af = np.maximum(np.maximum(lat - q[..., 5], q[..., 4] - lat), 0) + np.maximum(np.abs(ds) - 6, 0) * .8 + np.where(np.isfinite(D), 0, 1e6)
    j = af.argmin(1); r = np.arange(len(m)); E = q[r, j, 7].astype(int); lat, af, s = lat[r, j], af[r, j], q[r, j, 6] + ds[r, j]; A = np.arctan2(ty_[r, j], tx_[r, j]); eind = np.minimum(s, N.len[E] - s)
    # vier kandidaten: mee, tegen en de twee dwarsrichtingen; bearing is een kompaskoers van de lezer
    ko = np.radians(90. - b[m]); W = np.empty((len(m), 4))
    for k in range(4):
        a = A + k * np.pi / 2; w = np.where(b[m] >= 0, np.cos(a - ko), 0); langs = (af < 9) & (eind > 14)
        if k == 0: w = w + .35 * (lat > 0) + .5 * ((N.ow[E] == 1) & (dd[m] == 'H') & (af < 9))
        elif k == 2: w = w + .35 * (lat < 0) + .5 * ((N.ow[E] == 1) & (dd[m] == 'T') & (af < 9)) - .25 * (N.ow[E] == 1)
        else: w = w - 1.2 * langs
        W[:, k] = w
    a = A + W.argmax(1) * np.pi / 2; rich = np.round((a % (2 * np.pi)) / (2 * np.pi) * 256).astype(int) % 256
    K, NM, R = {}, collections.Counter(), []; weg = collections.Counter()
    for i, n in enumerate(m):
        k = soort(str(c[n]), str(bl[n]).strip(), str(zc[n]))
        if k is None: weg[str(c[n])] += 1; continue
        R.append((i, k)); NM[k] += 1
    kl = sorted(NM, key=lambda k: (k[0] == 'H', -NM[k])); K = {k: i for i, k in enumerate(kl)}; print('soorten', sum(k[0] != 'H' for k in kl), 'plaatsnaamborden', sum(k[0] == 'H' for k in kl), 'overgeslagen', weg.most_common(6)); print({k: NM[k] for k in kl if k[0] != 'H'})
    I = np.array([i for i, _ in R]); k = np.array([K[q] for _, q in R]); n = m[I]; X, Y = x[n], y[n]; ri = rich[I]; pl = np.array([onder(tx.get(int(i), '')) for i in n]); print('onderborden', {ONDER[a]: b for a, b in collections.Counter(pl.tolist()).most_common()})
    # dubbele meldingen van hetzelfde bord
    u = np.unique(np.column_stack([np.round(X * 2), np.round(Y * 2), k, ri // 32]).astype('i8'), axis=0, return_index=True)[1]; X, Y, k, ri, pl = X[u], Y[u], k[u], ri[u], pl[u]; print('over na dubbelen', len(u))
    out = f'{MAP}/b'; os.makedirs(out, exist_ok=True); [os.remove(f'{out}/{f}') for f in os.listdir(out)]; cx, cy = np.floor(X / 1000).astype(int), np.floor(Y / 1000).astype(int); rx, ry = cx // 10, (cy - 300) // 10; ci = (cy - 300 - ry * 10) * 10 + cx - rx * 10; tot = 0; RL = []
    for g in np.unique(rx * 100 + ry):
        w = np.where(rx * 100 + ry == g)[0]; w = w[np.lexsort((k[w], ci[w]))]; blok = []; off = [4 + 404]
        for t in range(100):
            v = w[ci[w] == t]; z = zlib.compressobj(9, zlib.DEFLATED, -15); a = b''.join([np.minimum((X[v] - cx[v] * 1000) * 50, 49999).astype('<u2').tobytes(), np.minimum((Y[v] - cy[v] * 1000) * 50, 49999).astype('<u2').tobytes(), k[v].astype('<u2').tobytes(), ri[v].astype('u1').tobytes(), pl[v].astype('u1').tobytes()]) if len(v) else b''; blok.append(z.compress(a) + z.flush() if a else b''); off.append(off[-1] + len(blok[-1]))
        f = b'BORD' + struct.pack('<101I', *off) + b''.join(blok); tot += len(f); RL.append(f'{g // 100}_{g % 100}'); open(f'{out}/{g // 100}_{g % 100}.bin', 'wb').write(f)
    json.dump({'k': kl, 'o': ONDER, 'r': RL}, open(f'{MAP}/borden.json', 'w'), ensure_ascii=False, separators=(',', ':')); print('bestanden', len(RL), 'samen', round(tot / 1e6, 2), 'MB')

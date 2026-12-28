"""Leest de gefilterde officiële kaart (BGT) en deelt elk vlak in bij een soort ondergrond.
Bron: map met per laag X.bin (kop, ringen, punten in cm RD) en X.bin.txt (namen), gemaakt door bgt_filter.c."""
import os, numpy as np, numba as nb
SRC = os.environ.get('WEG_SRC', '/tmp/claude-0/s/386102891803/scratchpad'); BGT = SRC + '/bgt/uit2/'; TMP = SRC + '/wegen/'; os.makedirs(TMP, exist_ok=True)
MAP = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'map')

# soorten ondergrond; zelfde nummers in src/vlak.js
K = dict(buiten=0, zoab=1, asfalt=2, steen=3, klinker=4, beton=5, drempel=6, drempelsteen=7, zandweg=8, busbaan=9, fietsrood=10, fietstegel=11, fietsbeton=12, tegel=13, stoepsteen=14, stoepasfalt=15, pad=16,
  parkeer=17, parkeerklinker=18, parkeerasfalt=19, parkeergras=20, inrit=21, inritasfalt=22, inritpad=23, berm=24, grasbeton=25, eilandsteen=26, eilandbeton=27, gras=28, perk=29, bos=30, naaldbos=31, weiland=32, akker=33, ruig=34, erf=35,
  plein=36, terrein=37, grind=38, zand=39, water=40, oever=41, spoor=42, kunstwerk=44, overweg=45, vliegveld=46, trap=47)
NAAM = {v: k for k, v in K.items()}

def soort(laag, n):
    """n = de vier namen uit de kaart (functie, voorkomen, plus-functie, plus-voorkomen), '' = onbekend"""
    a, b, c, d = n; s = ' '.join(n)
    if laag == 'wegdeel':
        dicht = b == 'gesloten verharding'; open_ = b == 'open verharding'; gebakken = 'gebakken' in d; half = b in ('half verhard', 'onverhard')
        if a.startswith('rijbaan') or a in ('woonerf',):
            if 'drempel' in s: return K['drempel'] if dicht else K['drempelsteen']
            if a in ('rijbaan autosnelweg', 'rijbaan autoweg'): return K['beton'] if 'cementbeton' in d else K['zoab'] if dicht or not b else K['klinker'] if gebakken else K['steen']
            if half: return K['zandweg']
            if open_: return K['klinker'] if gebakken else K['steen']
            return K['beton'] if 'cementbeton' in d else K['asfalt']
        if a == 'OV-baan': return K['busbaan'] if not open_ else K['steen']
        if a == 'overweg': return K['overweg']
        if a == 'spoorbaan': return K['spoor']
        if a == 'baan voor vliegverkeer': return K['vliegveld']
        if a == 'fietspad': return K['pad'] if half else K['fietstegel'] if open_ else K['fietsbeton'] if 'cementbeton' in d else K['fietsrood']
        if a in ('voetpad', 'voetgangersgebied'): return K['pad'] if half else (K['tegel'] if 'tegels' in d or not d else K['stoepsteen']) if open_ else K['stoepasfalt']
        if a == 'voetpad op trap': return K['trap']
        if a == 'ruiterpad': return K['pad']
        if a == 'parkeervlak': return K['parkeergras'] if half else K['parkeerasfalt'] if dicht else K['parkeerklinker'] if gebakken else K['parkeer']
        if a == 'inrit': return K['inritpad'] if half else K['inritasfalt'] if dicht else K['inrit']
        return K['asfalt'] if dicht else K['steen'] if open_ else K['pad']
    if laag == 'ondersteunendwegdeel':
        if b == 'groenvoorziening':
            if d in ('heesters', 'planten', 'bodembedekkers', 'struikrozen'): return K['perk']
            return K['bos'] if d == 'bosplantsoen' else K['berm']
        if b == 'half verhard': return K['grasbeton'] if d in ('grasklinkers', '') else K['grind']
        if b == 'onverhard': return K['zand'] if 'zand' in d else K['berm']
        if b == 'gesloten verharding': return K['eilandbeton'] if d != 'asfalt' else K['stoepasfalt']
        return K['eilandsteen'] if 'tegels' not in d else K['tegel']
    if laag == 'begroeidterreindeel':
        if 'groenvoorziening' in s: return K['perk'] if any(w in s for w in ('heesters', 'planten', 'bodembedekkers', 'struikrozen')) else K['bos'] if 'bosplantsoen' in s else K['gras']
        for w, k in (('naaldbos', 'naaldbos'), ('bos', 'bos'), ('houtwal', 'bos'), ('struiken', 'perk'), ('grasland', 'weiland'), ('bouwland', 'akker'), ('teelt', 'akker'), ('riet', 'ruig'), ('moeras', 'ruig'), ('heide', 'ruig'), ('duin', 'ruig'), ('kwelder', 'ruig')):
            if w in s: return K[k]
        if 'heesters' in s or 'planten' in s or 'bodembedekkers' in s: return K['perk']
        return K['gras']
    if laag == 'onbegroeidterreindeel':
        if 'erf' in (a, b): return K['erf']
        if 'gesloten' in s: return K['terrein']
        if 'open verharding' in s: return K['plein']
        if 'half' in s: return K['parkeergras'] if 'grasklinkers' in s else K['grind']
        return K['zand']
    if laag == 'waterdeel': return K['water']
    if laag == 'ondersteunendwaterdeel': return K['oever']
    if laag in ('pand', 'overigbouwwerk'): return K['erf']
    if laag in ('kunstwerkdeel', 'overbruggingsdeel'): return K['kunstwerk']
    return 0

@nb.njit(cache=True)
def _tel(b):
    p = 0; n = 0; r = 0; q = 0; N = b.size
    while p < N:
        nr = int(b[p + 12]) | int(b[p + 13]) << 8 | int(b[p + 14]) << 16 | int(b[p + 15]) << 24; o = p + 16; s = 0
        for i in range(nr): k = o + 4 * i; s += int(b[k]) | int(b[k + 1]) << 8 | int(b[k + 2]) << 16 | int(b[k + 3]) << 24
        n += 1; r += nr; q += s; p = o + 5 * nr + 8 * s
    return n, r, q
@nb.njit(cache=True)
def _vul(b, KK, R0, RK, RL, P):
    p = 0; n = 0; r = 0; q = 0; N = b.size
    while p < N:
        for i in range(6): v = int(b[p + 2 * i]) | int(b[p + 2 * i + 1]) << 8; KK[n, i] = v - 65536 if v > 32767 else v
        nr = int(b[p + 12]) | int(b[p + 13]) << 8 | int(b[p + 14]) << 16 | int(b[p + 15]) << 24; o = p + 16; s = 0; R0[n] = r
        for i in range(nr):
            k = o + 4 * i; l = int(b[k]) | int(b[k + 1]) << 8 | int(b[k + 2]) << 16 | int(b[k + 3]) << 24; RL[r + i] = q + s; RK[r + i] = b[o + 4 * nr + i]; s += l
        k = o + 5 * nr
        for i in range(2 * s): P[(q * 2 + i) // 2, (q * 2 + i) % 2] = np.int32(np.uint32(int(b[k]) | int(b[k + 1]) << 8 | int(b[k + 2]) << 16 | int(b[k + 3]) << 24)); k += 4
        n += 1; r += nr; q += s; p = k
    R0[n] = r; RL[r] = q
@nb.njit(cache=True)
def _bb(R0, RL, P, B):
    for i in range(R0.size - 1):
        a, b = RL[R0[i]], RL[R0[i + 1]]; x0 = y0 = 1 << 30; x1 = y1 = -(1 << 30)
        for k in range(a, b): x, y = P[k, 0], P[k, 1]; x0 = min(x0, x); x1 = max(x1, x); y0 = min(y0, y); y1 = max(y1, y)
        B[i, 0] = x0; B[i, 1] = y0; B[i, 2] = x1; B[i, 3] = y1

class Laag:
    """K (n,6): namen 0-3, hoogteligging, talud; R0 ringen per object; RL punten per ring; RK 1 buiten 2 binnen 3 lijn 4 punt; P cm RD; B omhullende"""
    def __init__(s, naam):
        s.laag = naam; f = BGT + naam + '.bin'; c = TMP + 'lagen/' + naam; s.namen = open(f + '.txt').read().split('\n')
        if not os.path.exists(c + '/ok'):
            b = np.fromfile(f, 'u1'); n, r, q = _tel(b); KK = np.zeros((n, 6), 'i2'); R0 = np.zeros(n + 1, 'i8'); RK = np.zeros(r, 'u1'); RL = np.zeros(r + 1, 'i8'); P = np.zeros((q, 2), 'i4'); _vul(b, KK, R0, RK, RL, P); del b
            B = np.zeros((n, 4), 'i4'); _bb(R0, RL, P, B); os.makedirs(c, exist_ok=True)
            for k, v in dict(K=KK, R0=R0, RK=RK, RL=RL, P=P, B=B).items(): np.save(f'{c}/{k}.npy', v)
            open(c + '/ok', 'w').write('1')
        for k in ('K', 'R0', 'RK', 'RL', 'P', 'B'): setattr(s, k, np.load(f'{c}/{k}.npy', mmap_mode='r'))
        s.n = len(s.K); u, inv = np.unique(np.asarray(s.K[:, :4]), axis=0, return_inverse=True); s.kl = np.array([soort(naam, [s.namen[i] if i >= 0 else '' for i in t]) for t in u], 'u1')[inv.ravel()]; s.h = np.asarray(s.K[:, 4])
    def raster(s, m=1000_00, y0=300000_00, w=300, h=330):
        """per vak van m cm: de objecten die het raken"""
        B = np.asarray(s.B); a = np.clip(B[:, [0, 2]] // m, 0, w - 1); b = np.clip((B[:, [1, 3]] - y0) // m, 0, h - 1); nx = a[:, 1] - a[:, 0] + 1; ny = b[:, 1] - b[:, 0] + 1; t = nx * ny; i = np.repeat(np.arange(s.n), t); k = np.arange(len(i)) - np.repeat(np.cumsum(t) - t, t)
        c = (b[i, 0] + k // nx[i]) * w + a[i, 0] + k % nx[i]; o = np.argsort(c, kind='stable'); s.ci = i[o].astype('i4'); s.c0 = np.searchsorted(c[o], np.arange(w * h + 1)); s.cw = w; return s
    def in_(s, cx, cy): c = (cy - 300) * s.cw + cx; return s.ci[s.c0[c]:s.c0[c + 1]]

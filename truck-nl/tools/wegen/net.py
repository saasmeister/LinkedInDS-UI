"""Het nieuwe wegennet (public/map/graph.bin + graph.json, versie 2) teruglezen; zelfde indeling als src/graph.js."""
import gzip, json, numpy as np
from bron import MAP
class Net:
    def __init__(s, map_=None):
        m = map_ or MAP; s.h = h = json.load(open(f'{m}/graph.json')); assert h['v'] == 2; b = gzip.decompress(open(f'{m}/graph.bin', 'rb').read()); E, P, F = h['edges'], h['points'], h['feats']; o = 0
        def t(d, n):
            nonlocal o; a = np.frombuffer(b, d, n, o).copy(); o += a.nbytes; return a
        s.E, s.N = E, h['nodes']; s.ab = t('<u4', 2 * E).reshape(-1, 2).astype('i8'); x0, y0 = t('<i4', E).astype('i8'), t('<i4', E).astype('i8'); s.fe = t('<u4', F); s.fs = t('<u4', F) / 10; s.ban = t('<u4', 2 * h['ban']).reshape(-1, 2); s.sid = t('<u2', 5 * E).reshape(5, E); s.turn = t('<u2', 2 * E).reshape(2, E); s.npt = t('<u2', E).astype('i8'); s.first = np.r_[0, np.cumsum(s.npt)]
        def d16(): q = t('u1', 2 * P); return (q[:P].astype('u2') | q[P:].astype('u2') << 8).astype('<i2').astype('i8')
        a = s.first[:-1]
        def som(d, x=None): c = np.cumsum(d); r = c - np.repeat(c[a] - d[a], s.npt); return r if x is None else r + np.repeat(x, s.npt)
        s.X = som(d16(), x0) / 100 + h['x0']; s.Y = som(d16(), y0) / 100 + h['y0']; s.Z = som(d16()) / 100; s.U = np.column_stack([som(d16()) for _ in range(6)]) / 100   # l, ml, mr, r, lo, hi in m
        s.bank = t('i1', P) / 400; fl = t('u1', P); s.brug = fl & 3; s.niv = (fl >> 2).astype('i4') - 1; at = t('u1', 5 * E).reshape(5, E); s.tr = t('u1', 2 * E).reshape(-1, 2) / 4; s.stop = t('u1', 2 * E).reshape(-1, 2) / 4; s.ft = t('u1', F); s.tk = t('u1', 4 * E).reshape(-1, 4); s.tt = t('u1', 2 * E).reshape(-1, 2) / 2; assert o == len(b), (o, len(b))
        q = at[0]; s.cls = q & 3; s.link = q >> 2 & 1; s.ow = q >> 3 & 1; s.auto = q >> 4 & 1; s.ro = q >> 5 & 1; s.kom = q >> 6 & 1; s.lit = q >> 7; s.nF = at[1] & 15; s.nB = at[1] >> 4; s.day = at[2]; s.night = at[3]; q = at[4]; s.nxt = q & 3; s.hgv = q >> 3 & 1; s.los = q >> 6 & 1; s.lok = q >> 7; s.str = h['strings']
        s.e = np.repeat(np.arange(E), s.npt); l = np.r_[0, np.hypot(np.diff(s.X), np.diff(s.Y))]; l[a] = 0; s.S = som(l.astype('f8')) ; s.len = s.S[s.first[1:] - 1]
        dx, dy = np.gradient(s.X), np.gradient(s.Y); i, j = a, s.first[1:] - 1; dx[i] = s.X[i + 1] - s.X[i]; dy[i] = s.Y[i + 1] - s.Y[i]; dx[j] = s.X[j] - s.X[j - 1]; dy[j] = s.Y[j] - s.Y[j - 1]; h_ = np.hypot(dx, dy); h_[h_ == 0] = 1; s.TX, s.TY = dx / h_, dy / h_
    def ref(s, e): return s.str[s.sid[0, e]]
    def naam(s, e): return s.str[s.sid[1, e]]
    def lijn(s, e): a, b = s.first[e], s.first[e + 1]; return np.column_stack([s.X[a:b], s.Y[a:b]])
    def band(s, e, l=4, r=5):
        """vlak tussen twee breedtekolommen van weg e (standaard al het asfalt)"""
        i = slice(s.first[e], s.first[e + 1]); R = np.column_stack([s.X[i] + s.TY[i] * s.U[i, r], s.Y[i] - s.TX[i] * s.U[i, r]]); L = np.column_stack([s.X[i] + s.TY[i] * s.U[i, l], s.Y[i] - s.TX[i] * s.U[i, l]]); return np.vstack([R, L[::-1]])

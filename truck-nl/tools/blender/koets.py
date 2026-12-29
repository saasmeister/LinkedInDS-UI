"""Koetswerk van auto's: een gladde carrosserie die in elke richting klopt met de gemeten zij-, voor-, achter- en bovenlijnen.
De vorm is de doorsnede van vier vlakken met afgeronde randen: |x| <= X(y,z), z <= Z(x,y), y <= V(x,z), y >= A(x,z).
Assen: +x rechts, +y vooruit, +z omhoog, meters; oorsprong = grond, midden tussen de assen."""
from huid import *

def ronde(a, b, r):
    """doorsnede van twee vlakken met een afgeronde rand (straal r)"""
    return np.minimum(np.maximum(a, b), -r) + np.hypot(np.maximum(a + r, 0), np.maximum(b + r, 0))
_N, _G = 12001, 3.                                                     # tabellen per halve millimeter: 20x sneller dan de krommen zelf
_X = np.linspace(-_G, _G, _N)
def _plek(q): t = np.clip((q + _G) * ((_N - 1) / (2 * _G)), 0, _N - 1.0001); i = t.astype(np.intp); return i, t - i
def tab(T):
    """kromme door punten, als tabel"""
    y = pch(T)(_X)
    def f(q): i, t = _plek(q); a = y[i]; return a + (y[i + 1] - a) * t
    return f
class Lijnen:
    """zijkant: vormlijnen in de lengte, van onder naar boven. Elke lijn: ([(y, z)], [(y, x)], scherp). Ertussen vloeiend, bij een scherpe lijn met een knik."""
    def __init__(s, L):
        s.k = np.array([len(l) > 2 and bool(l[2]) for l in L]); Z = np.stack([pch(l[0])(_X) for l in L]); X = np.stack([pch(l[1])(_X) for l in L]); h = np.maximum(np.diff(Z, axis=0), 1e-4); d = np.diff(X, axis=0) / h; m = np.empty_like(X); m[0], m[-1] = d[0], d[-1]; a, b = 2 * h[1:] + h[:-1], h[1:] + 2 * h[:-1]
        with np.errstate(all='ignore'): m[1:-1] = np.where(d[:-1] * d[1:] > 0, (a + b) / (a / d[:-1] + b / d[1:]), 0.)
        lo, hi = m[:-1].copy(), m[1:].copy(); k = s.k[1:-1]; lo[1:][k] = d[1:][k]; hi[:-1][k] = d[:-1][k]; s.Z = Z.T.copy(); s.T = np.stack([Z[:-1], h, X[:-1], X[1:], lo, hi], -1).transpose(1, 0, 2).copy()   # per y en per strook: z0, hoogte, x0, x1, helling onder en boven
    def __call__(s, y, z):
        y, z = np.broadcast_arrays(np.asarray(y, float), np.asarray(z, float)); sh = y.shape; y, z = y.ravel(), z.ravel(); i, f = _plek(y); f = f[:, None]; K = s.Z[i, 1:-1]; K = K + (s.Z[i + 1, 1:-1] - K) * f; j = (z[:, None] >= K).sum(1); q = s.T[i, j]; q = q + (s.T[i + 1, j] - q) * f; z0, H, A, B, mA, mB = q.T
        t = (z - z0) / H; u = np.clip(t, 0, 1); v = 1 - u; o = (1 + 2 * u) * v * v * A + u * v * v * H * mA + u * u * (3 - 2 * u) * B + u * u * (u - 1) * H * mB
        return (o + np.where(t < 0, t * H * mA, np.where(t > 1, (t - 1) * H * mB, 0))).reshape(sh)
class Koets:
    """X: Lijnen; dak [(y, z)] hartlijn van motorkap, voorruit en dak; bol [(y, c)] zakt c*x2 naar de zijkant; schuif [(y, k)] lijn loopt k*x2 naar achteren;
    neus [(z, y)], nk [(z, k)], np: voorkant y = neus - k*|x|^np; kont, kk, kp: achterkant idem. rv, ra: hoekstraal voor/achter [(z, r)], rd: straal bovenrand [(y, r)]"""
    def __init__(s, X, dak, bol, schuif, neus, nk, np_, kont, kk, kp, rv, ra, rd):
        s.X = X if callable(X) else Lijnen(X); s.dak, s.bol, s.sch, s.neus, s.nk, s.kont, s.kk, s.rv, s.ra, s.rd = (tab(q) for q in (dak, bol, schuif, neus, nk, kont, kk, rv, ra, rd)); s.np, s.kp = np_, kp
        s.yv = max(1.2, max(y for _, y in neus) - 1.4); s.ya = min(-1.5, min(y for _, y in kont) + 1.5); s.zb = max(.5, max(z for _, z in dak) - 1.5)   # hier beginnen de stralen naar voren, naar achteren en omhoog (tref zoekt tot 1,6 m)
    def Z(s, x, y): return s.dak(y + s.sch(y) * x * x) - s.bol(y) * x * x
    def V(s, x, z): return s.neus(z) - s.nk(z) * np.abs(x) ** s.np
    def A(s, x, z): return s.kont(z) + s.kk(z) * np.abs(x) ** s.kp
    def F(s, p):
        x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]; a = x - s.X(y, z); e = ronde(a, y - s.V(x, z), s.rv(z)); e = ronde(e, s.A(x, z) - y, s.ra(z)); return ronde(e, z - s.Z(x, y), s.rd(y))
    def tref(s, o, d, tmax=1.6):
        """afstand langs een straal van binnen naar buiten"""
        n = len(o); lo = np.zeros(n); hi = np.full(n, tmax); fl = s.F(o); fh = s.F(o + d * tmax); kant = np.zeros(n)
        for i in range(4): t = (lo + hi) / 2; f = s.F(o + d * t[:, None]); b = f < 0; lo, fl, hi, fh = np.where(b, t, lo), np.where(b, f, fl), np.where(b, hi, t), np.where(b, fh, f)
        for i in range(9): # regula falsi met halvering aan de kant die blijft staan (Illinois)
            t = lo + (hi - lo) * np.clip(-fl / np.where(fh - fl == 0, 1, fh - fl), 0, 1); f = s.F(o + d * t[:, None]); b = f < 0; lo, hi = np.where(b, t, lo), np.where(b, hi, t); fl2 = np.where(b, f, np.where(kant == -1, fl / 2, fl)); fh2 = np.where(b, np.where(kant == 1, fh / 2, fh), f); fl, fh = fl2, fh2; kant = np.where(b, 1, -1)
            if np.max(np.minimum(np.abs(f), hi - lo)) < 2e-7: break
        return t
    def bots(s, o, d, doos=((-1.1, -3.25, .05), (1.1, 3.25, 2.9)), n=240):
        """eerste treffer van buiten naar binnen (foto -> auto); nan als de straal mist"""
        o = np.broadcast_to(np.asarray(o, float), np.shape(d)).copy(); d = np.asarray(d, float); q = np.stack([(np.array(k) - o) / np.where(np.abs(d) < 1e-9, 1e-9, d) for k in doos]); t0, t1 = q.min(0).max(1), q.max(0).min(1); T = t0[:, None] + (t1 - t0)[:, None] * np.linspace(0, 1, n)
        f = s.F((o[:, None] + d[:, None] * T[..., None]).reshape(-1, 3)).reshape(T.shape); i = np.argmax(f < 0, axis=1); ok = (f.min(1) < 0) & (t1 > t0); k = np.arange(len(d)); lo, hi = T[k, np.maximum(i - 1, 0)], T[k, i]
        for _ in range(30): m = (lo + hi) / 2; g = s.F(o + d * m[:, None]) > 0; lo, hi = np.where(g, m, lo), np.where(g, hi, m)
        return np.where(ok[:, None], o + d * hi[:, None], np.nan)
    def zijde(s, P, stap=.03):
        """(y, z) in zijaanzicht -> punten op de rechterkant"""
        q = _dicht(P, stap); o = np.column_stack([0 * q[:, 0], q]); d = np.tile([1., 0, 0], (len(q), 1)); return o + d * s.tref(o, d)[:, None]
    def vooraan(s, P, stap=.03, y0=None): q = _dicht(P, stap); y0 = s.yv if y0 is None else y0; o = np.column_stack([q[:, 0], np.full(len(q), y0), q[:, 1]]); d = np.tile([0, 1., 0], (len(q), 1)); return o + d * s.tref(o, d)[:, None]
    def achteraan(s, P, stap=.03, y0=None): q = _dicht(P, stap); y0 = s.ya if y0 is None else y0; o = np.column_stack([q[:, 0], np.full(len(q), y0), q[:, 1]]); d = np.tile([0, -1., 0], (len(q), 1)); return o + d * s.tref(o, d)[:, None]
    def bovenop(s, P, stap=.03, z0=None): q = _dicht(P, stap); z0 = s.zb if z0 is None else z0; o = np.column_stack([q, np.full(len(q), z0)]); d = np.tile([0, 0, 1.], (len(q), 1)); return o + d * s.tref(o, d)[:, None]
def _dicht(P, stap):
    P = np.asarray(P, float)
    if not stap or len(P) < 2: return P
    uit = [P[:1]]
    for a, b in zip(P, P[1:]): n = max(1, math.ceil(np.linalg.norm(b - a) / stap)); uit.append(a + (b - a) * (np.arange(1, n + 1) / n)[:, None])
    return np.concatenate(uit)
class _Straal(Vlak):
    def P(s, uv): o, d = s.od(np.atleast_2d(np.asarray(uv, float))); return o + d * s.K.tref(o, d)[:, None]
    def vorm(s, P3): P3 = np.asarray(P3, float); g = Polygon(s.uv(P3)); return g if g.is_valid else g.buffer(0)
    def lijn(s, P3): return LineString(s.uv(np.asarray(P3, float)))
class Band(_Straal):
    """rondom: u loopt vanaf het midden van de voorkant (of achterkant) over de hoek langs de zijkant, v = hoogte. kern: (cx, cy) hoek van de kern, R nominale straal"""
    def __init__(s, K, kern=(.45, 1.55), R=.45, voor=True): s.K = K; s.cx, s.cy = kern; s.R = R; s.g = 1. if voor else -1.; s.kant = -s.g; s.u1 = s.cx + R * math.pi / 2
    def od(s, uv):
        u, z = uv[:, 0], uv[:, 1]; g = np.where(u < 0, -1., 1.); a = np.abs(u); t = np.clip((a - s.cx) / s.R, 0, math.pi / 2); o = np.column_stack([g * np.minimum(a, s.cx), s.g * (s.cy - np.maximum(a - s.u1, 0)), z]); return o, np.column_stack([g * np.sin(t), s.g * np.cos(t), 0 * z])
    def uv(s, p):
        x, y = np.abs(p[:, 0]), p[:, 1] * s.g; t = np.arctan2(np.maximum(x - s.cx, 0), np.maximum(y - s.cy, 1e-9)); u = np.where(y <= s.cy, s.u1 + s.cy - y, np.where(x <= s.cx, x, s.cx + s.R * t)); return np.column_stack([np.where(p[:, 0] < 0, -u, u), p[:, 2]])
class Kap(_Straal):
    """overheen: u dwars over de auto, met de hoek mee naar de zijkant; v = y. kern: halve breedte kx, hoogte [(y, z)]"""
    def __init__(s, K, kx=.45, hoogte=((0, .7),), R=.4): s.K = K; s.kx = kx; s.h = pch(list(hoogte)); s.R = R
    def od(s, uv): u, y = uv[:, 0], uv[:, 1]; g = np.where(u < 0, -1., 1.); a = np.abs(u); t = np.clip((a - s.kx) / s.R, 0, math.pi / 2); return np.column_stack([g * np.minimum(a, s.kx), y, s.h(y)]), np.column_stack([g * np.sin(t), 0 * y, np.cos(t)])
    def uv(s, p): x, z = np.abs(p[:, 0]), p[:, 2] - s.h(p[:, 1]); u = np.where(x <= s.kx, x, s.kx + s.R * np.arctan2(np.maximum(x - s.kx, 0), np.maximum(z, 1e-9))); return np.column_stack([np.where(p[:, 0] < 0, -u, u), p[:, 1]])

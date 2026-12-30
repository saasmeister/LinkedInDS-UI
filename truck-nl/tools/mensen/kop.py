"""Hoofden uit Rocketbox op één vaste indeling zetten.

Alle hoofden hebben dezelfde fotoindeling: ogen, neus, mond en oren zitten in elke foto op dezelfde plek. Een punt van het
basishoofd vinden we daarom bij ieder ander hoofd terug via zijn plek in de foto. Zo krijgt elk gezicht dezelfde punten in
dezelfde volgorde, en kun je gezichten mengen."""
import numpy as np
from skelet import Mens

class Hoofd:
    """het hoofddeel van één mens: driehoeken per eiland in de foto"""
    def __init__(s, f):
        m = s.m = Mens(f); i = [k for k, x in enumerate(m.mat) if 'head' in x][0]; g = m.tm == i; s.L = m.tl[g]; s.V = m.lv[s.L]; s.uv = m.uv[s.L].astype('f8'); H = np.linalg.inv(m.G0[m.B.index('Bip01 Head')]); s.H = H
        s.p = (m.co @ H[:3, :3].T + H[:3, 3])[s.V]; s.n = m.cn[s.L] @ H[:3, :3].T
        # eilanden: driehoeken die een zijde delen met dezelfde plek in de foto
        n = len(s.V); par = np.arange(n); key = {}
        def z(a):
            while par[a] != a: par[a] = par[par[a]]; a = par[a]
            return a
        k = np.round(s.uv * 8192).astype(int)
        for t in range(n):
            for a, b in ((0, 1), (1, 2), (2, 0)):
                x, y = (s.V[t, a], *k[t, a]), (s.V[t, b], *k[t, b]); e = (min(x, y), max(x, y)); q = key.setdefault(e, t)
                if q != t: par[z(q)] = z(t)
        r = np.array([z(a) for a in range(n)]); mid = s.uv.mean(1); s.eiland = r
        neus = r[np.argmin(np.hypot(mid[:, 0] - .5, mid[:, 1] - .67))]; s.soort = np.full(n, 3)                    # 0 huid, 1 mond van binnen, 2 oog, 3 los haar en dergelijke
        s.soort[r == neus] = 0
        for e in np.unique(r):
            g = r == e
            if e == neus: continue
            c = mid[g].mean(0)
            if .19 < c[0] < .33 and c[1] < .14 and g.sum() > 60: s.soort[g] = 2
            elif c[0] < .20 and c[1] < .42: s.soort[g] = 1
        s.kant = np.sign(s.p.mean(1) @ links(s)) * (s.soort == 2)

LIPB, LIPO = ('MUpperLip', 'RUpperlip', 'LUpperlip'), ('MBottomLip', 'LMouthBottom', 'RMouthBottom', 'MJaw')
def lip(m, V, uv):
    """bovenlip 1, onderlip -1, de rest 0. De twee randen van de mond liggen in de foto vlak op elkaar, dus de plek alleen is niet genoeg"""
    n = [b.replace('Bip01 ', '') for b in m.B]; w = m.w[V]; b, o = (w[..., [i for i, x in enumerate(n) if x in L]].sum(-1) for L in (LIPB, LIPO)); return np.where((np.abs(uv[..., 1] - .60) < .06) & (np.abs(uv[..., 0] - .5) < .11), np.where(b > o, 1, np.where(o > b, -1, 0)), 0)

def links(h):
    """richting links-rechts in de assen van het hoofd"""
    R = h.H[:3, :3]; return R @ np.array([1., 0, 0])

def bary(q, T):
    """q [m,2], T [n,3,2] -> gewichten [m,n,3]"""
    a, b, c = T[:, 0], T[:, 1], T[:, 2]; v0, v1 = b - a, c - a; d = v0[:, 0] * v1[:, 1] - v0[:, 1] * v1[:, 0]; d = np.where(np.abs(d) < 1e-14, 1e-14, d); w = q[:, None] - a[None]; u = (w[..., 0] * v1[:, 1] - w[..., 1] * v1[:, 0]) / d; v = (v0[:, 0] * w[..., 1] - v0[:, 1] * w[..., 0]) / d; return np.stack([1 - u - v, u, v], -1)

def zoek(q, T):
    """bij elke plek q in de foto: driehoek en gewichten; buiten het eiland het dichtstbijzijnde randpunt. geeft ook de afstand"""
    ti, W, D = np.zeros(len(q), int), np.zeros((len(q), 3)), np.zeros(len(q))
    for i in range(0, len(q), 256):
        B = bary(q[i:i + 256], T); m = B.min(2); j = m.argmax(1); k = np.arange(len(j)); ti[i:i + 256] = j; W[i:i + 256] = B[k, j]; buiten = np.flatnonzero(m[k, j] < -1e-6)
        for b in buiten:
            p = q[i + b]; best = (9., 0, None)
            for a, c in ((0, 1), (1, 2), (2, 0)):
                A, C = T[:, a], T[:, c]; e = C - A; t = np.clip(((p - A) * e).sum(1) / np.maximum((e * e).sum(1), 1e-18), 0, 1); d = np.hypot(*(A + e * t[:, None] - p).T); h = d.argmin()
                if d[h] < best[0]: w = np.zeros(3); w[a] = 1 - t[h]; w[c] = t[h]; best = (d[h], h, w)
            D[i + b], ti[i + b], W[i + b] = best
    return ti, W, D

class Basis:
    """het basishoofd: hoekpunten met één plek in de foto"""
    def __init__(s, f):
        h = s.h = Hoofd(f); g = h.soort < 3; V, uv = h.V[g], h.uv[g]; key = np.column_stack([V.reshape(-1), np.round(uv.reshape(-1, 2) * 16384)]).astype(int); _, eerst, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); s.F = inv.ravel().reshape(-1, 3); s.uv = uv.reshape(-1, 2)[eerst]; s.P = h.p[g].reshape(-1, 3)[eerst]; s.bron = V.reshape(-1)[eerst]; s.soort = np.repeat(h.soort[g], 3)[eerst]; s.kant = np.repeat(h.kant[g], 3)[eerst]
        _, s.las = np.unique(s.bron, return_inverse=True); s.w = h.m.w[s.bron]; s.lip = lip(h.m, s.bron, s.uv) * (s.soort == 0)

    def op(s, h):
        """plek van alle basispunten op hoofd h, en hoe ver ze in de foto naast dat hoofd vallen"""
        P, D = np.zeros((len(s.uv), 3)), np.zeros(len(s.uv))
        lt = lip(h.m, h.V, h.uv); lb = np.where((lt > 0).any(1) & ~(lt < 0).any(1), 1, np.where((lt < 0).any(1) & ~(lt > 0).any(1), -1, 0))
        for soort, kant, L in ((0, 0, 0), (0, 0, 1), (0, 0, -1), (1, 0, 0), (2, 1, 0), (2, -1, 0)):
            i = np.flatnonzero((s.soort == soort) & (s.kant == kant) & (s.lip == L)); g = np.flatnonzero((h.soort == soort) & (h.kant == kant) & ((lb != -L) | (L == 0)))
            if not len(i) or not len(g): D[i] = 9; continue
            t, W, d = zoek(s.uv[i], h.uv[g]); P[i] = (h.p[g][t] * W[..., None]).sum(1); D[i] = d
        return P, D

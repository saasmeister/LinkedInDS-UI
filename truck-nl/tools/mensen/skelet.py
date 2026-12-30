"""Bewegingen op een mens zetten: zelfde Biped-skelet, eigen botlengtes. Alles in meters, z omhoog, mens kijkt naar -y."""
import numpy as np

def los(m):
    """schaal uit een 4x4 halen"""
    r = m[..., :3, :3]; n = np.linalg.norm(r, axis=-2, keepdims=True); u = np.array(m, 'f8'); u[..., :3, :3] = r / n; return u

class Mens:
    def __init__(s, f):
        d = np.load(f, allow_pickle=False); s.B = [str(x) for x in d['B']]; s.P = d['P']; s.G0 = los(d['W'] @ d['R']); s.Gi = np.linalg.inv(s.G0); s.w = d['w']; s.tl, s.tm, s.lv, s.uv = d['tl'], d['tm'], d['lv'], d['uv']; s.mat = [str(x) for x in d['mat']]
        W = d['W'] @ np.linalg.inv(d['W']) @ d['M']; s.co = (W[:3, :3] @ d['co'].T).T + W[:3, 3]; n = (W[:3, :3] @ d['cn'].T).T; s.cn = n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
        s.T = np.array([(np.linalg.inv(s.G0[p]) @ s.G0[i])[:3, 3] if p >= 0 else s.G0[i][:3, 3] for i, p in enumerate(s.P)]); s.hoogte = s.co[:, 2].max()
        s.bek = s.B.index('Bip01 Pelvis')

class Loop:
    def __init__(s, f):
        d = np.load(f, allow_pickle=False); s.B = [str(x) for x in d['B']]; s.P = d['P']; G = los(d['W'][:, None] @ d['F']); H = d['H'].copy(); s.weg = H[:, :3, 3].copy(); G[:, :, :2, 3] -= H[:, None, :2, 3]; s.fps = float(d['fps'])
        Gi = np.linalg.inv(G); s.L = np.array(G); 
        for i, p in enumerate(s.P):
            if p >= 0: s.L[:, i] = Gi[:, p] @ G[:, i]
        s.G = G; s.n = len(G); s.v = np.linalg.norm(s.weg[-1] - s.weg[0]) / ((s.n - 1) / s.fps)

def houding(m, a, f):
    """globale botmatrices van mens m bij beeld f (los getal mag) van beweging a"""
    i = int(np.floor(f)); t = f - i; i0, i1 = i % (a.n - 1), i % (a.n - 1) + 1; L = a.L[i0] * (1 - t) + a.L[i1] * t; G = np.zeros((len(m.B), 4, 4)); k = m.G0[m.bek][2, 3] / STAND
    for j, (b, p) in enumerate(zip(m.B, m.P)):
        if b in a.B: q = L[a.B.index(b)].copy(); u, _, v = np.linalg.svd(q[:3, :3]); q[:3, :3] = u @ v
        else: q = np.linalg.inv(m.G0[p]) @ m.G0[j]
        if p < 0: q[:3, 3] *= k; G[j] = q
        else: q[:3, 3] = m.T[j]; G[j] = G[p] @ q
    return G

STAND = .93   # bekkenhoogte van het skelet waarmee de bewegingen zijn opgenomen

def huid(m, G):
    """punten en hoeknormalen in een houding"""
    S = G @ m.Gi; w = m.w / np.maximum(m.w.sum(1, keepdims=True), 1e-9); K = np.einsum('vb,bij->vij', w, S); co = np.einsum('vij,vj->vi', K[:, :3, :3], m.co) + K[:, :3, 3]; n = np.einsum('vij,vj->vi', K[m.lv][:, :3, :3], m.cn)
    return co, n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)

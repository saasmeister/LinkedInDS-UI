"""Stralen door bladeren (embree): kleur, dekking, richting en beschutting van takjes en bomen.

Een Toneel bestaat uit driehoeken met een plaatje erop. Waar het plaatje doorzichtig is, loopt de straal door.
"""
import numpy as np
from embreex import rtcore_scene as rs
from embreex.mesh_construction import TriangleMesh


class Toneel:
    def __init__(s):
        s.V, s.F, s.U, s.M, s.K, s.n = [], [], [], [], [], 0

    def bij(s, V, F, U, mat, kleur=(1, 1, 1)):
        """V n×3, F m×3, U n×2 (beeldpunten in het plaatje), mat = nummer van het plaatje, kleur = vermenigvuldiging"""
        V = np.asarray(V, 'f4'); F = np.asarray(F, 'i4')
        s.V.append(V); s.F.append(F + s.n); s.U.append(np.asarray(U, 'f4')); s.M.append(np.full(len(F), mat, 'i4'))
        s.K.append(np.broadcast_to(np.asarray(kleur, 'f4'), (len(F), 3)).copy()); s.n += len(V)

    def bouw(s, tex):
        s.V = np.concatenate(s.V); s.F = np.concatenate(s.F); s.U = np.concatenate(s.U); s.M = np.concatenate(s.M); s.K = np.concatenate(s.K); s.tex = tex
        s.sc = rs.EmbreeScene(); s.mesh = TriangleMesh(s.sc, s.V, s.F); return s

    def lees(s, k, uv, wat):
        """plaatje aflezen met vloeiende overgang; wat: 0 kleur, 1 dekking, 2 richting"""
        T = s.tex[k][wat]; H, W = T.shape[:2]; x = np.clip(uv[:, 0] - .5, 0, W - 1.001); y = np.clip(uv[:, 1] - .5, 0, H - 1.001)
        i = x.astype('i4'); j = y.astype('i4'); a = (x - i).astype('f4'); b = (y - j).astype('f4')
        if T.ndim == 3: a = a[:, None]; b = b[:, None]
        return (T[j, i] * (1 - a) + T[j, i + 1] * a) * (1 - b) + (T[j + 1, i] * (1 - a) + T[j + 1, i + 1] * a) * b

    def _uv(s, p, u, v): f = s.F[p]; w = 1 - u - v; return s.U[f[:, 0]] * w[:, None] + s.U[f[:, 1]] * u[:, None] + s.U[f[:, 2]] * v[:, None]

    def raak(s, o, d, ver=1e6, maxit=40, drempel=.5):
        """eerste dichte plek langs elke straal: (driehoek of -1, afstand, uv)"""
        n = len(o); T = np.zeros(n, 'f4'); P = np.full(n, -1, 'i4'); UV = np.zeros((n, 2), 'f4'); a = np.arange(n); o = np.asarray(o, 'f4').copy(); d = np.asarray(d, 'f4')
        for _ in range(maxit):
            if not len(a): break
            r = s.sc.run(o[a] + d[a] * T[a, None], d[a], output=1); p = r['primID']; t = r['tfar']; ok = (p >= 0) & (T[a] + t < ver); a = a[ok]; p = p[ok]; t = t[ok]
            if not len(a): break
            uv = s._uv(p, r['u'][ok], r['v'][ok]); al = np.empty(len(a), 'f4'); m = s.M[p]
            for k in np.unique(m): q = m == k; al[q] = s.lees(k, uv[q], 1)
            T[a] += t; h = al > drempel; i = a[h]; P[i] = p[h]; UV[i] = uv[h]; a = a[~h]; T[a] += 2e-4
        return P, T, UV

    def door(s, o, d, ver=1e6, per=.35, maxit=14, drempel=.5):
        """hoeveel licht er langs elke straal overblijft als elk blad een deel doorlaat"""
        n = len(o); T = np.zeros(n, 'f4'); L = np.ones(n, 'f4'); a = np.arange(n); o = np.asarray(o, 'f4'); d = np.asarray(d, 'f4')
        for _ in range(maxit):
            if not len(a): break
            r = s.sc.run(o[a] + d[a] * T[a, None], d[a], output=1); p = r['primID']; t = r['tfar']; ok = (p >= 0) & (T[a] + t < ver); a = a[ok]; p = p[ok]; t = t[ok]
            if not len(a): break
            uv = s._uv(p, r['u'][ok], r['v'][ok]); al = np.empty(len(a), 'f4'); m = s.M[p]
            for k in np.unique(m): q = m == k; al[q] = s.lees(k, uv[q], 1)
            T[a] += t + 2e-4; h = al > drempel; L[a[h]] *= per; a = a[L[a] > .02]
        return L

    def normaal(s, p, uv, d):
        """richting van het oppervlak (naar de kijker toe), met de nerven uit het plaatje"""
        f = s.F[p]; A, B, C = s.V[f[:, 0]], s.V[f[:, 1]], s.V[f[:, 2]]; e1 = B - A; e2 = C - A; n = np.cross(e1, e2); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12
        ua, ub, uc = s.U[f[:, 0]], s.U[f[:, 1]], s.U[f[:, 2]]; a = ub - ua; b = uc - ua; det = a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0]; det = np.where(np.abs(det) < 1e-9, 1e-9, det)[:, None]
        t = (e1 * b[:, 1:2] - e2 * a[:, 1:2]) / det; w = (e2 * a[:, 0:1] - e1 * b[:, 0:1]) / det; t /= np.linalg.norm(t, axis=1, keepdims=True) + 1e-12; w /= np.linalg.norm(w, axis=1, keepdims=True) + 1e-12
        # beeldpunten lopen naar beneden, richtingkaart (GL) naar boven
        k = np.zeros((len(p), 3), 'f4'); k[:, 2] = 1; m = s.M[p]
        for q in np.unique(m):
            if s.tex[q][2] is not None: z = m == q; k[z] = s.lees(q, uv[z], 2)
        r = t * k[:, 0:1] - w * k[:, 1:2] + n * k[:, 2:3]; r /= np.linalg.norm(r, axis=1, keepdims=True) + 1e-12; om = np.sum(n * d, 1) > 0; r[om] -= 2 * np.sum(r[om] * n[om], 1)[:, None] * n[om]; return r


def bol(n, seed=0):
    """n richtingen gelijk verdeeld over de bol"""
    i = np.arange(n) + .5; z = 1 - 2 * i / n; r = np.sqrt(1 - z * z); a = i * 2.399963 + seed; return np.stack([np.cos(a) * r, np.sin(a) * r, z], 1).astype('f4')

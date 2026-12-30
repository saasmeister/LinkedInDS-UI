"""Vorm van hoofden: het eigen gezicht op een kale schedel, haarvolume los daarvan, en stelschuiven voor neus, kaak en zo."""
import numpy as np
from scipy.sparse import coo_matrix, diags
from scipy.sparse.linalg import splu
from kop import Hoofd, Basis, zoek
from huid import W, stap, veelhoek, EIGEN, OOR

class Net:
    """verbindingen tussen de aan elkaar gelaste punten van het basishoofd"""
    def __init__(s, B):
        s.B = B; s.n = n = B.las.max() + 1; T = B.las[B.F]; s.T = T[(T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 0] != T[:, 2])]; s.P = np.zeros((n, 3)); s.P[B.las] = B.P; s.soort = np.zeros(n, int); s.soort[B.las] = B.soort
        I, J, V = [], [], []
        for a, b, c in ((0, 1, 2), (1, 2, 0), (2, 0, 1)):
            p, q, r = (s.P[s.T[:, k]] for k in (a, b, c)); u, v = p - r, q - r; w = np.clip((u * v).sum(1) / np.maximum(np.linalg.norm(np.cross(u, v), axis=1), 1e-9), .05, 4) * .5; I += [s.T[:, a], s.T[:, b]]; J += [s.T[:, b], s.T[:, a]]; V += [w, w]
        A = coo_matrix((np.concatenate(V), (np.concatenate(I), np.concatenate(J))), (n, n)).tocsr(); s.L = (diags(np.asarray(A.sum(1)).ravel()) - A).tocsc(); s.A = A
    def las(s, a, w=None):
        """waarde per hoekpunt naar waarde per gelast punt"""
        w = np.ones(len(a)) if w is None else w; t = np.bincount(s.B.las, w, s.n); f = lambda x: np.bincount(s.B.las, x * w, s.n) / np.maximum(t, 1e-9); return f(a) if a.ndim == 1 else np.stack([f(a[:, k]) for k in range(a.shape[1])], 1)
    def rek(s, D, vast, glad=0):
        """D is bekend op de vaste punten; daartussen zo glad mogelijk doorlopen. glad = 1: ook geen knikken (dubbele vergelijking)"""
        v = np.flatnonzero(vast); o = np.flatnonzero(~vast); L = (s.L @ diags(1 / np.maximum(s.L.diagonal(), 1e-6)) @ s.L).tocsc() if glad else s.L; U = D.copy()
        if len(o): U[o] = splu((L[o][:, o] + diags(np.full(len(o), 1e-9))).tocsc()).solve(-(L[o][:, v] @ D[v]))
        return U
    def normaal(s, P):
        n = np.cross(P[s.T[:, 1]] - P[s.T[:, 0]], P[s.T[:, 2]] - P[s.T[:, 0]]); N = np.zeros_like(P)
        for k in range(3): np.add.at(N, s.T[:, k], n)
        return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)

def proef(a, uv):
    """waarde uit een plaatje (0..255 of 0..1) op de plek van punten"""
    h = a.shape[0]; x = np.clip((uv[:, 0] * h).astype(int), 0, h - 1); y = np.clip(((1 - uv[:, 1]) * h).astype(int), 0, h - 1); v = a[y, x].astype('f8'); return v / 255 if a.dtype == np.uint8 else v

class Gezicht:
    """een mens op het basishoofd: kaal hoofd met het eigen gezicht, en het haar als verschuiving daarbovenop"""
    def __init__(s, net, f, lagen, oren=True):
        B = net.B; h = s.h = Hoofd(f); P, D = B.op(h); s.P = P; uv = B.uv; hu = B.soort == 0; own = proef(lagen['eigen'], uv); oor = proef(veelhoek(OOR, 512), uv) > .5; s.haar = np.where(hu, proef(lagen['haar'], uv), 0)
        v = (own > .75) & (D < .003) & (hu | (B.soort > 0)); v[~hu] = D[~hu] < .01
        if not oren: v &= ~oor
        s.vast = v; w = v.astype('f8'); Pw = net.las(P, np.maximum(w, 1e-6)); vw = net.las(w) > .999; D_ = Pw - net.P; s.D = net.rek(D_, vw, 1); s.mond(net); s.kaal = net.P + s.D
        m = net.las(np.where(D < .006, s.haar, 0)); s.O = (net.las(P) - s.kaal) * np.clip(m * 1.6, 0, 1)[:, None] * (net.soort == 0)[:, None]; s.ver = D
    def mond(s, net):
        """de binnenkant van de mond gaat mee met de rand van de lippen en blijft er een stukje achter, anders prikt hij door de lip"""
        B = net.B; a = np.zeros(net.n, bool); b = a.copy(); a[B.las[B.soort == 0]] = True; b[B.las[B.soort == 1]] = True; bin_ = b & ~a; rand = a & b; s.D = net.rek(s.D, ~bin_, 0); d = np.linalg.norm(net.P[bin_][:, None] - net.P[rand][None], axis=2).min(1); s.D[bin_, 1] -= .0016 * stap(.0, .004, d)

"""Bomen laten groeien: stam en takken zoeken het licht (space colonization), aan de uiteinden komen takjes uit het plaatjesvel.

boom.py proef <boom> <uit.png>        van opzij bekijken (met stralen, zonder spel)
boom.py alles <uitmap>                bomen.bin + bomen.json maken
Alles in meters; bij het wegschrijven gedeeld door de hoogte H waarvoor de boom gemaakt is.
"""
import json, os, sys, time
import numpy as np
from PIL import Image
from scipy.spatial import cKDTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import blad as B
from straal import Toneel, bol
from twijg import CACHE, draai, norm

# soort = in het spel: 0 rond loof, 1 populier, 2 berk, 3 eik, 4 den, 5 spar, 6 struik, 7 knotwilg. van/tot = voor welke hoogte
# mid/r: midden en halve maten van de kroon (deel van H); wolk: aantal en maat van de bollen blad; st: straal van de stam
BOOM = {
    'linde':     dict(k=0, blad='linde', H=15, van=9, st=.0135, voet=.17, mid=.57, r=(.30, .40, .30), wolk=(32, .115), nk=860, na=1100, trop=.10, schors='linde'),
    'esdoorn':   dict(k=0, blad='esdoorn', H=13.5, van=9, st=.0140, voet=.20, mid=.60, r=(.37, .37, .37), wolk=(28, .14), nk=800, na=1050, trop=.05, schors='esdoorn'),
    'iep':       dict(k=0, blad='iep', H=17, van=9, st=.0140, voet=.24, mid=.62, r=(.31, .36, .31), wolk=(32, .11), nk=800, na=1080, trop=.14, schors='eik', open=.75),
    'jong_l':    dict(k=0, blad='linde', H=6.5, tot=9, st=.0095, voet=.32, mid=.67, r=(.20, .31, .20), wolk=(13, .10), nk=250, na=310, trop=.16, schors='linde', maat=.80, leider=.9),
    'jong_e':    dict(k=0, blad='esdoorn', H=6.8, tot=9, st=.0095, voet=.31, mid=.66, r=(.24, .32, .24), wolk=(13, .12), nk=230, na=300, trop=.10, schors='esdoorn', maat=.78, leider=.85),
    'populier':  dict(k=1, blad='populier', H=22, st=.0122, voet=.20, mid=.61, r=(.165, .38, .165), wolk=(36, .068), nk=960, na=1180, trop=.55, schors='populier', leider=.93, maat=1.15),
    'populier2': dict(k=1, blad='populier', H=20, st=.0122, voet=.24, mid=.62, r=(.19, .37, .19), wolk=(34, .075), nk=920, na=1120, trop=.50, schors='populier', leider=.9, maat=1.12),
    'berk':      dict(k=2, blad='berk', H=13, st=.0088, voet=.16, mid=.58, r=(.185, .39, .185), wolk=(32, .072), nk=680, na=860, trop=.30, schors='berk', leider=.94, hang=.85),
    'berk2':     dict(k=2, blad='berk', H=11.5, st=.0085, voet=.18, mid=.59, r=(.20, .38, .20), wolk=(28, .078), nk=580, na=740, trop=.26, schors='berk', leider=.92, hang=.75),
    'eik':       dict(k=3, blad='eik', H=15, van=8, st=.0172, voet=.17, mid=.58, r=(.42, .37, .42), wolk=(36, .125), nk=1000, na=1220, trop=.0, schors='eik', kronkel=.30),
    'eik2':      dict(k=3, blad='eik', H=16, van=8, st=.0160, voet=.22, mid=.61, r=(.34, .36, .34), wolk=(32, .115), nk=880, na=1100, trop=.05, schors='eik', kronkel=.26),
    'jong_eik':  dict(k=3, blad='eik', H=6.5, tot=8, st=.0105, voet=.22, mid=.61, r=(.27, .36, .27), wolk=(15, .11), nk=260, na=320, trop=.10, schors='eik', maat=.80, leider=.85),
    'den':       dict(k=4, blad='den', H=16, st=.0120, voet=.52, mid=.77, r=(.21, .20, .21), wolk=(17, .075), nk=420, na=560, trop=.02, schors='den', leider=.95, kronkel=.22, plat=.55),
    'den2':      dict(k=4, blad='den', H=15, st=.0125, voet=.48, mid=.75, r=(.25, .21, .25), wolk=(17, .085), nk=440, na=560, trop=.0, schors='den', leider=.90, kronkel=.28, plat=.55),
    'spar':      dict(k=5, blad='spar', H=17, st=.0110, spar=1, schors='spar'),
    'meidoorn':  dict(k=6, blad='meidoorn', H=3.6, st=.0085, voet=.02, mid=.40, r=(.50, .56, .50), wolk=(20, .17), nk=400, na=520, trop=.05, schors='linde', stammen=6, maat=.64),
    'hazelaar':  dict(k=6, blad='hazelaar', H=4.2, st=.0080, voet=.02, mid=.42, r=(.47, .55, .47), wolk=(20, .16), nk=380, na=500, trop=.22, schors='linde', stammen=8, maat=.66),
    'iepstruik': dict(k=6, blad='iep', H=4.6, st=.0080, voet=.02, mid=.43, r=(.38, .55, .38), wolk=(19, .14), nk=360, na=480, trop=.16, schors='linde', stammen=5, maat=.68),
    'knotwilg':  dict(k=7, blad='wilg', H=5.6, st=.043, knot=1, schors='eik'),
    # in het bos: beuk, en slanke bomen met een hoge kroon omdat ze in de schaduw van de buren groeien
    'beuk':      dict(k=8, blad='beuk', H=18, van=10, st=.0150, voet=.14, mid=.57, r=(.34, .42, .34), wolk=(36, .11), nk=940, na=1180, trop=.10, schors='linde', leider=.6),
    'jong_beuk': dict(k=8, blad='beuk', H=5.4, tot=10, st=.0080, voet=.05, mid=.51, r=(.27, .47, .27), wolk=(16, .10), nk=240, na=300, trop=.10, schors='linde', maat=.72, leider=.92),
    'bos_eik':   dict(k=9, blad='eik', H=17, st=.0100, voet=.40, mid=.71, r=(.21, .27, .21), wolk=(20, .10), nk=420, na=560, trop=.10, schors='eik', kronkel=.22, leider=.80),
    'bos_beuk':  dict(k=9, blad='beuk', H=19, st=.0098, voet=.34, mid=.68, r=(.20, .31, .20), wolk=(24, .09), nk=470, na=620, trop=.12, schors='linde', leider=.86),
    'bos_berk':  dict(k=9, blad='berk', H=15, st=.0078, voet=.38, mid=.69, r=(.15, .30, .15), wolk=(18, .075), nk=330, na=450, trop=.25, schors='berk', leider=.94, hang=.6),
    'braam':     dict(k=10, blad='braam', H=1.3, st=.0070, voet=.02, mid=.38, r=(1.0, .60, 1.0), wolk=(24, .28), nk=190, na=260, trop=.02, schors='linde', stammen=7, maat=.50),
}


def groei(att, P, ou, D, di, dk, trop, rng, kronkel=.12, maxit=260):
    """takken groeien stap voor stap naar de dichtstbijzijnde punten met licht; bereikte punten vervallen"""
    P = [np.asarray(p, float) for p in P]; ou = list(ou); att = att.copy(); kind = {}
    for _ in range(maxit):
        if not len(att): break
        Q = np.array(P); d, i = cKDTree(Q).query(att, distance_upper_bound=di); ok = np.isfinite(d)
        if not ok.any(): di *= 1.35; continue
        S = {}
        for a, j in zip(att[ok], i[ok]): S.setdefault(j, []).append(norm(a - Q[j]))
        nieuw = 0
        for j, v in S.items():
            r = norm(np.sum(v, 0) / len(v) + np.array([0, trop, 0]) + rng.normal(size=3) * kronkel); q = Q[j] + r * D
            if any(np.linalg.norm(q - w) < D * .35 for w in kind.get(j, [])): q = Q[j] + norm(r + rng.normal(size=3) * .6) * D
            if len(kind.get(j, [])) > 3: continue
            kind.setdefault(j, []).append(q); P.append(q); ou.append(j); nieuw += 1
        if not nieuw: break
        d, _ = cKDTree(np.array(P[-nieuw:])).query(att); att = att[d > dk]
    return np.array(P), np.array(ou)


def wolken(S, rng):
    """lichtpunten in bollen langs de buitenkant van de kroon, met openingen ertussen"""
    H = S['H']; n, w = S['wolk']; r = np.array(S['r']) * H; c0 = np.array([0, S['mid'] * H, 0]); C = []; i = np.arange(n) + .5; y = 1 - 2 * i / n; a = i * 2.39996 + rng.random() * 6; q = np.sqrt(1 - y * y)
    for k in range(n): d = np.array([np.cos(a[k]) * q[k], y[k], np.sin(a[k]) * q[k]]); C.append((c0 + d * (r - w * H * .8) * rng.uniform(.62, 1.08) * (1 if d[1] > -.5 else .9) + rng.normal(size=3) * w * H * .25, w * H * rng.uniform(.75, 1.3)))
    for k in range(n // 4): C.append((c0 + rng.normal(size=3) * r * .30, w * H * rng.uniform(.9, 1.2)))
    V = np.array([c[1] ** 3 for c in C]); m = rng.multinomial(S['na'], V / V.sum()); U = []; pl = np.array([1, S.get('plat', .85), 1])
    for (c, R), k in zip(C, m): d = norm(rng.normal(size=(k, 3))); U.append(c + d * (R * rng.random((k, 1)) ** (1 / 2.4)) * pl)
    U = np.concatenate(U)
    if S.get('stammen', 1) > 1: U[:, 1] = np.abs(U[:, 1] - .16) + .16; return U
    return U[U[:, 1] > S['voet'] * H * 1.02 + .1]


def boom(naam, seed=1):
    """(knopen, ouder, straal, eindpunten) van een loofboom, den of struik"""
    S = BOOM[naam]; H = S['H']; rng = np.random.default_rng(seed * 977 + sum(map(ord, naam))); att = wolken(S, rng); att0 = att.copy(); D = max(.16, H * .026); P = []; ou = []; ns = S.get('stammen', 1)
    for s in range(ns):
        o = np.array([0, 0, 0.]) if ns == 1 else np.array([np.cos(s / ns * 6.28 + rng.random()), 0, np.sin(s / ns * 6.28 + rng.random())]) * H * rng.uniform(.01, .06); d = np.array([0, 1., 0]) if ns == 1 else norm(np.array([o[0] * 6 / H, .8, o[2] * 6 / H]) + rng.normal(size=3) * .1)
        top = max(S['voet'], .06) * H if not S.get('leider') else S['leider'] * H; n = int(top / D) + 1; p = o; w = rng.normal(size=3) * .035
        for i in range(n):
            P.append(p); ou.append(-1 if i == 0 else len(P) - 2); w = w * .8 + rng.normal(size=3) * (.018 if ns == 1 else .07) * (1 + S.get('kronkel', .1)); d = norm(d + w * [1, 0, 1] + np.array([0, .06, 0]) - (np.array([p[0], 0, p[2]]) * 1.1 / H if ns == 1 else 0)); p = p + d * D
    if ns == 1: q = np.array(P); dx = np.stack([np.interp(att[:, 1], q[:, 1], q[:, 0]), 0 * att[:, 1], np.interp(att[:, 1], q[:, 1], q[:, 2])], 1) * .85; att = att + dx; att0 = att.copy()
    P, ou = groei(att, P, ou, D, H * .30, D * 1.75, S['trop'], rng, S.get('kronkel', .13)); n = len(P)
    # dikte: takken tellen op tot de stam
    kd = [[] for _ in range(n)]
    for i in range(n):
        if ou[i] >= 0: kd[ou[i]].append(i)
    e = 2.35; W = np.zeros(n); r0 = .0045
    for i in range(n - 1, -1, -1): W[i] = sum(W[j] for j in kd[i]) if kd[i] else r0 ** e; W[i] += (r0 * .55) ** e
    R = W ** (1 / e); st = S['st'] * H; wortel = [i for i in range(n) if ou[i] < 0]; f = st / max(R[wortel]); R = np.minimum(R * np.maximum(1, (f - 1) * np.clip((R / max(R[wortel])), 0, 1) ** .8 + 1), st) if f > 1 else R * np.clip(f ** .8, .3, 1); R = np.maximum(R, .004)
    # hoeken uit de lijnen halen
    hk = np.array([max(k, key=lambda j: R[j]) if k else -1 for k in kd]); m = (ou >= 0) & (hk >= 0); ii = np.nonzero(m)[0]
    for _ in range(5): P[ii] = P[ii] * .5 + (P[ou[ii]] + P[hk[ii]]) * .25
    # een stam loopt naar boven toe taps
    y = np.clip(P[:, 1] / H, 0, 1); R = R * (1.12 - .42 * y)
    return dict(S=S, P=P, ou=ou, R=R, kd=kd, rng=rng, att0=att0)


def ketens(T):
    """doorlopende takken: het dikste kind loopt door, de rest begint opnieuw"""
    P, R, kd, ou = T['P'], T['R'], T['kd'], T['ou']; uit = []; st = [(i, None) for i in range(len(P)) if ou[i] < 0]
    while st:
        i, van = st.pop(); L = [van] if van is not None else []; L.append(i)
        while kd[i]:
            k = sorted(kd[i], key=lambda j: -R[j]); st += [(j, i) for j in k[1:]]; i = k[0]; L.append(i)
        uit.append(L)
    return uit


def dunner(P, r, tol):
    """punten weglaten zolang de lijn minder dan tol verschuift"""
    houd = [0, len(P) - 1]; st = [(0, len(P) - 1)]
    while st:
        a, b = st.pop()
        if b - a < 2: continue
        d = P[b] - P[a]; l = np.linalg.norm(d) + 1e-9; q = P[a + 1:b] - P[a]; h = np.linalg.norm(np.cross(q, d / l), axis=1) / np.maximum(tol(r[a + 1:b]), 1e-4); k = int(h.argmax())
        if h[k] > 1: houd.append(a + 1 + k); st += [(a, a + 1 + k), (a + 1 + k, b)]
    return sorted(houd)


def assen(d):
    """twee vaste richtingen dwars op d; het spel rekent ze net zo uit (trees.js)"""
    d = np.atleast_2d(d); e1 = norm(np.cross(np.where(np.abs(d[:, 1:2]) < .95, [[0, 1., 0]], [[1., 0, 0]]), d)); return e1, np.cross(d, e1)


class Net:
    """driehoeken met: plek, richting, uv, soort (0 schors, 1 blad), beschutting, speling (0 vast, 1 los in de wind).
    Een takje kan om zijn eigen as draaien: A = punt op de as, X = (afstand opzij, hoogte, richting van de as, hoek van de bovenkant)"""
    def __init__(s): s.P, s.N, s.U, s.Q, s.F, s.A, s.X, s.n = [], [], [], [], [], [], [], 0
    def bij(s, P, N, U, Q, F, A=None, X=None): s.A.append(np.asarray(P if A is None else A, float)); s.X.append(np.asarray(np.tile([0, 0, 0, 1., 0, 0], (len(P), 1)) if X is None else X, float)); s.P.append(np.asarray(P, float)); s.N.append(np.asarray(N, float)); s.U.append(np.asarray(U, float)); s.Q.append(np.asarray(Q, float)); s.F.append(np.asarray(F, int) + s.n); s.n += len(P)
    def klaar(s): s.P, s.N, s.U, s.Q, s.F, s.A, s.X = [np.concatenate(q) for q in (s.P, s.N, s.U, s.Q, s.F, s.A, s.X)]; return s
    def naar(s, v):
        """dezelfde boom zoals je hem ziet vanuit richting v (van de boom naar de kijker): elk takje draait een stuk om zijn as naar je toe, dan zie je er geen precies van opzij"""
        d = s.X[:, 2:5]; e1, e2 = assen(d); v = norm(np.broadcast_to(v, s.A.shape)); a = np.sum(v * e1, 1); b = np.sum(v * e2, 1); h = np.arctan2(b, a) - s.X[:, 5]; h = (h + np.pi / 2) % np.pi - np.pi / 2; w = np.clip((np.hypot(a, b) - .12) / .30, 0, 1); h = s.X[:, 5] + h * (1 - np.abs(h / (np.pi / 2)) ** 3) * w * w * (3 - 2 * w)
        c, q = np.cos(h)[:, None], np.sin(h)[:, None]; n = c * e1 + q * e2; x = c * e2 - q * e1; r = Net(); r.P = s.A + x * s.X[:, :1] + n * s.X[:, 1:2]; r.N, r.U, r.Q, r.F, r.A, r.X, r.n = s.N, s.U, s.Q, s.F, s.A, s.X, s.n; return r


def hout(net, T, minr, zijden, tol=.45, H=None, voet=True):
    """buizen langs de ketens. uv: u rond, v langs, in stukken schors van 0,9 m"""
    P, R = T['P'], T['R']; st = R.max()
    for L in ketens(T):
        if len(L) < 2: continue
        p = P[L]; r = R[L].copy()
        if T['ou'][L[0]] >= 0: r[0] = min(r[0], r[1] * 1.25)   # aansluiting op een dikkere tak
        g = np.nonzero(r > minr)[0]
        if len(g) < 2: continue
        p = p[:g[-1] + 1]; r = r[:g[-1] + 1]; h = dunner(p, r, lambda q: np.maximum(q * tol * (.35 if T['ou'][L[0]] < 0 else 1), minr * .8)); p = p[h]; r = r[h]; stam = T['ou'][L[0]] < 0
        if stam and voet and st > .04:   # wortelvoet
            y0 = p[0].copy(); d = norm(p[1] - p[0]); p = np.concatenate([[y0 - d * .15, y0 + d * st * .55, y0 + d * st * 1.8], p[1:]]); r = np.concatenate([[r[0] * 1.75, r[0] * 1.28, r[0] * 1.06], r[1:]])
        n = len(p); k = zijden(r.max()); t = np.gradient(p, axis=0); t = norm(t); x = norm(np.cross(t[0], [.31, .11, .94])); a = np.arange(k + 1) / k * 2 * np.pi; V = []; N = []; U = []; s = 0; um = max(1, round(2 * np.pi * r.max() / .9))
        for i in range(n):
            x = norm(x - t[i] * (x @ t[i])); y = np.cross(t[i], x); q = np.cos(a)[:, None] * x + np.sin(a)[:, None] * y; s += np.linalg.norm(p[i] - p[i - 1]) if i else 0; m = r[i]
            if stam and voet and i < 2 and st > .04: m = r[i] * (1 + .16 * np.sin(a * 5 + 1.3) * (1 if i == 0 else .5))[:, None]
            V.append(p[i] + q * m); N.append(q); U.append(np.stack([a / (2 * np.pi) * um, np.full(k + 1, s / .9)], 1))
        i, j = np.meshgrid(np.arange(n - 1), np.arange(k), indexing='ij'); a0 = (i * (k + 1) + j).ravel(); F = np.concatenate([np.stack([a0, a0 + k + 1, a0 + 1], 1), np.stack([a0 + 1, a0 + k + 1, a0 + k + 2], 1)]); V = np.concatenate(V); net.bij(V, np.concatenate(N), np.concatenate(U), np.stack([np.zeros(len(V)), np.ones(len(V)), np.zeros(len(V))], 1), F)


def kaart(net, o, d, n, cel, maat, buig=0., spiegel=False, los=1., vouw=0.):
    """een takje: voet in o, groeit in richting d, bovenkant n; cel = stuk van het vel; buig = doorhangen naar de punt, vouw = zijkanten hangen naar beneden (dan 3 bij 3 punten)"""
    d = norm(d); n = norm(n - d * (n @ d)); x = np.cross(d, n); xs = [cel['x0'] * maat, 0, cel['x1'] * maat]; y0, y1 = cel['y0'] * maat, cel['y1'] * maat; u0, v0, u1, v1 = cel['uv']; us = [u0, cel['um'], u1]; hb = max(-xs[0], xs[2]); V, N, U, Q = [], [], [], []
    if spiegel: xs = [-q for q in xs[::-1]]; us = us[::-1]
    if not vouw: xs = [xs[0], xs[2]]; us = [us[0], us[2]]
    e1, e2 = assen(d); hk = np.arctan2(n @ e2[0], n @ e1[0]); A, X = [], []
    for i, t in enumerate((0, .5, 1) if buig else (0, 1)):
        y = y0 + (y1 - y0) * t; z = -buig * (y1 - y0) * (t ** 2); m = norm(n + d * buig * 1.6 * t)
        for b, u in zip(xs, us): s = b / hb; A.append(o + d * (y - abs(z) * .25)); X.append([b * (1 - vouw * .22 * abs(s)), z - abs(b) * vouw * (.35 + .65 * t), *d, hk]); V.append(A[-1] + x * X[-1][0] + n * X[-1][1]); N.append(norm(m + x * s * vouw * .9)); U.append([u, v1 + (v0 - v1) * t]); Q.append([1, 1, los * (.25 + .75 * t)])
    k = 3 if vouw else 2; m = 2 if buig else 1; net.bij(V, N, U, Q, sum([[[k * i + j, k * i + j + 1, k * i + k + j + 1], [k * i + j, k * i + k + j + 1, k * i + k + j]] for i in range(m) for j in range(k - 1)], []), A, X)


_V = {}
def vel():
    if not _V: _V['J'] = json.load(open(f'{CACHE}/groen.json'))
    return _V['J']


def takjes(T, rng, nk):
    """waar takjes komen: elk lichtpunt in de kroon krijgt er een, vast aan de dichtstbijzijnde dunne tak: [(plek, richting, bovenkant, diepte)]"""
    S = T['S']; P, R, ou = T['P'], T['R'], T['ou']; H = S['H']; mid = np.array([0, S['mid'] * H, 0]); r = np.array(S['r']) * H; uit = []; hang = S.get('hang', 0); dun = np.nonzero((R < .035 * max(.6, S.get('maat', 1))) & (ou >= 0))[0]; A = T['att0']; A = A[rng.permutation(len(A))[:nk]]
    d0, i0 = cKDTree(P[dun]).query(A)
    for a, j in zip(A, dun[i0]):
        d = norm(P[j] - P[ou[j]]); b = norm((a - mid) / r / r); naar = a - P[j]; l = np.linalg.norm(naar); rr = norm(norm(naar) * .75 + d * .45 + b * .40 + np.array([0, .12 - hang * 1.2, 0]) + rng.normal(size=3) * .28); n = norm(np.array([0, .70, 0]) + b * .80 + rng.normal(size=3) * .60); uit.append((a - rr * .52 * S.get('maat', 1), rr, n, np.linalg.norm((a - mid) / r)))
    return uit


def licht(net, ton, H, per=.52, n=96, grond=.22):
    """beschutting en gemiddelde richting van het licht voor elk hoekpunt, door de kroon heen"""
    R = bol(n); w = np.where(R[:, 2] > 0, .45 + .55 * R[:, 2], grond * (1 + R[:, 2] * .3)); R = R[:, [0, 2, 1]]; P = net.P; blad = net.Q[:, 0] > .5; L = np.zeros(len(P)); D = np.zeros((len(P), 3)); O = P + np.where(blad[:, None], 0, net.N * .012); O = O.astype('f4')
    for d, g in zip(R, w):
        o = O + (d * .04).astype('f4'); ok = ton.door(o, np.broadcast_to(d.astype('f4'), O.shape), per=per) * g; L += ok; D += d * ok[:, None]
    return L / w.sum(), norm(D + 1e-6)


def tooneel(net):
    im = _V.get('im')
    if im is None: q = np.asarray(Image.open(os.environ.get('GROENVEL', CACHE + '/../uit') + '/groen_c.webp').convert('RGBA'), 'f4') / 255; m = np.asarray(Image.open(os.environ.get('GROENVEL', CACHE + '/../uit') + '/groen_n.webp').convert('RGB'), 'f4') / 255; k = m * 2 - 1; k[..., 2] = np.sqrt(np.maximum(1 - k[..., 0] ** 2 - k[..., 1] ** 2, .05)); im = _V['im'] = (B.lin(q[..., :3]).astype('f4'), q[..., 3], k, m[..., 2])
    C, A, N, O = im; h, w = A.shape; ton = Toneel(); blad = net.Q[net.F[:, 0], 0] > .5; ton.bij(net.P, net.F[blad], net.U * [w, h], 0); ton.bij(net.P, net.F[~blad], net.U * 0 + 2, 1, (.10, .085, .065)); ton.bouw([(C, A, None), (np.ones((8, 8, 3), 'f4'), np.ones((8, 8), 'f4'), None)]); return ton


def spar(S, rng):
    """fijnspar: kransen van takken die eerst zakken en aan het eind opkomen, met hangende zijtakjes"""
    H = S['H']; n = 26; P = [np.array([0, y, 0]) for y in np.linspace(0, H * .985, 34)]; ou = list(range(-1, 33)); R = [S['st'] * H * (1 - .97 * p[1] / H) + .004 for p in P]; K = []
    for i in range(n):
        t = (i + .3) / n; y = H * (.055 + .915 * t ** .94); L = H * .195 * (1 - t) ** .80 * (1 if t > .06 else .8) + .28; m = 7 if t < .75 else 5; a0 = rng.random() * 6.28; j0 = int(np.argmin([abs(p[1] - y) for p in P[:34]]))
        for j in range(m):
            a = a0 + j / m * 6.283 + rng.normal() * .16; l = L * rng.uniform(.78, 1.12); d = np.array([np.cos(a), 0, np.sin(a)]); hg = .42 * (1 - t) - .55 * t ** 2; o = np.array([0, y + rng.normal() * .1, 0]); pr = j0
            for k in range(1, 6): s = k / 5; q = o + d * l * s + np.array([0, -hg * l * (s - .55 * s ** 2.4), 0]); P.append(q); ou.append(pr); pr = len(P) - 1; R.append(max(.004, .016 * l / 3 * (1 - s) + .003)); K.append((q, d, l, s, t)) if k == 5 or l > .9 and k == 3 or l > 1.9 and k == 2 else None
    kd = [[] for _ in P]
    for i, o in enumerate(ou):
        if o >= 0: kd[o].append(i)
    return dict(S=S, P=np.array(P), ou=np.array(ou), R=np.array(R), kd=kd, rng=rng, K=K)


def knot(S, rng):
    """knotwilg: korte dikke stam met een knot en een waaier van rechte twijgen"""
    H = S['H']; h = H * .36; kx, kz = rng.normal(size=2) * .10; P = [np.array([kx * (i / 6) ** 1.6, h * i / 6, kz * (i / 6) ** 1.6]) for i in range(7)]; ou = list(range(-1, 6)); R = [S['st'] * H * q for q in (1.05, .95, .92, .92, 1.0, 1.25, 1.35)]; K = []; top = P[6]
    P.append(top + np.array([0, .22, 0])); ou.append(6); R.append(S['st'] * H * .75); n = 46
    for i in range(n):
        z = 1 - (i + .5) / n * 1.02; a = i * 2.39996 + rng.random() * .4; q = np.sqrt(max(0, 1 - z * z)); d = norm(np.array([np.cos(a) * q, z * .95 + .25, np.sin(a) * q])); o = top + d * np.array([.26, .20, .26]); l = H * (.30 + .17 * max(z, 0)) * rng.uniform(.8, 1.12); pr = 6; p = o; P.append(p); ou.append(pr); R.append(.02); pr = len(P) - 1
        for k in range(1, 6): d = norm(d + np.array([0, -.05 * (1 - z), 0]) + rng.normal(size=3) * .03); p = p + d * l / 5; P.append(p); ou.append(pr); pr = len(P) - 1; R.append(.018 * (1 - k / 5.5)); K.append((p, d, l, k / 5, z)) if k in (1, 2, 3, 4, 5) else None
    kd = [[] for _ in P]
    for i, o in enumerate(ou):
        if o >= 0: kd[o].append(i)
    return dict(S=S, P=np.array(P), ou=np.array(ou), R=np.array(R), kd=kd, rng=rng, K=K)


def maak(naam, seed=1):
    """(dichtbij, verderop) als Net, in meters"""
    S = BOOM[naam]; J = vel()[S['blad']]; H = S['H']; rng = np.random.default_rng(seed * 31 + sum(map(ord, naam))); mt = S.get('maat', 1.); L0, L1 = Net(), Net(); K = []
    if S.get('spar'):
        T = spar(S, rng)
        for q, d, l, s, t in T['K']:
            m = min(1.02, .16 + l * .30) * (1. if s < 1 else .85) * mt; z = np.cross([0, 1., 0], d)
            for k in (-1, 1): r = norm(d * (.95 if s == 1 else .55) + z * k * (.25 if s == 1 else .85) + np.array([0, -.42 + .75 * t ** 3, 0]) + rng.normal(size=3) * .10); n = norm(np.array([0, .8, 0]) + z * k * .75 + d * .25); K.append((q - d * .25 * m, r, n, 1., m, 'abc'[rng.integers(3)]))
        for k in range(3): a = k * 2.1; K.append((np.array([0, H * .93, 0]), np.array([np.cos(a) * .10, 1., np.sin(a) * .10]), np.array([np.cos(a), .2, np.sin(a)]), 1., .52, 'a'))
    elif S.get('knot'):
        T = knot(S, rng)
        for q, d, l, s, z in T['K']: r = norm(d * (.95 if s == 1 else .7) + rng.normal(size=3) * (.12 if s == 1 else .38)); K.append((q - d * .12, r, norm(np.array([0, .5, 0]) + np.array([d[0], 0, d[2]]) + rng.normal(size=3) * .5), 1., .92 * mt, 'abc'[rng.integers(3)]))
    else:
        T = boom(naam, seed); K = [(p, r, n, dp, mt * rng.uniform(.82, 1.14), 'abc'[rng.integers(3)]) for p, r, n, dp in takjes(T, rng, S['nk'])]
    zij = lambda r: 12 if r > .20 else 10 if r > .12 else 7 if r > .06 else 5 if r > .035 else 3
    hout(L0, T, .017 if H > 8 else .008, zij, .55); hout(L1, T, .05 if H > 8 else .014, lambda r: 6 if r > .12 else 4 if r > .05 else 3, 1.4, voet=False)
    # buitenste takjes eerst: dan hoeft de videokaart minder verborgen blad te berekenen
    mid = np.array([0, S.get('mid', .5) * H, 0]); K.sort(key=lambda q: -np.linalg.norm((q[0] + q[1] * .5 - mid) * [1, .7, 1]))
    for p, r, n, dp, m, c in K: kaart(L0, p, r, n, J[c], m, .12 + .16 * rng.random(), rng.random() < .5, vouw=rng.uniform(.30, .75) * (.6 if S.get('spar') else 1))
    # verderop: takjes bij elkaar tot hele takken
    C = np.array([q[0] + norm(q[1]) * (J[q[5]]['y1'] * q[4] * .45) for q in K]); g = {'spar': 78, 'knotwilg': 26}.get(naam, int(np.clip(len(K) / 6.2, 16, 112))); c = C[np.linspace(0, len(C) - 1, g).astype(int)].copy()
    for _ in range(14): d, i = cKDTree(c).query(C); c = np.array([C[i == j].mean(0) if (i == j).any() else c[j] for j in range(g)])
    d, i = cKDTree(c).query(C)
    for j in np.argsort(-np.linalg.norm((c - mid) * [1, .7, 1], axis=1)):
        m = i == j
        if not m.any(): continue
        k = [K[a] for a in np.nonzero(m)[0]]; r = norm(np.mean([q[1] for q in k], 0) + norm(c[j] - mid) * .35); n = norm(np.mean([q[2] for q in k], 0) + rng.normal(size=3) * .35); w = 'de'[rng.integers(2)]; opp = sum(q[4] ** 2 * J[q[5]]['dek'] for q in k); f = np.sqrt(opp * .82 / J[w]['dek']); f = float(np.clip(f, .25 * mt, 1.25 * mt)); hgt = (J[w]['y1'] - J[w]['y0']) * f; kaart(L1, c[j] - r * hgt * .48, r, n, J[w], f, 0., rng.random() < .5, .6)
    L0.klaar(); L1.klaar(); t0 = tooneel(L0); a0, d0 = licht(L0, t0, H); blad = L0.Q[:, 0] > .5; ref = np.quantile(a0[blad], .93); L0.Q[:, 1] = np.clip(a0 / ref, 0, 1); L0.N[blad] = d0[blad]; L0.ref = ref
    # beschutting verderop overnemen van de dichtstbijzijnde takjes
    kd = cKDTree(L0.P[blad]); q1 = L1.Q[:, 0] > .5; dd, ii = kd.query(L1.P, k=12); L1.Q[:, 1] = L0.Q[blad, 1][ii].mean(1); n1 = norm(L0.N[blad][ii].mean(1)); L1.N[q1] = n1[q1]; return L0, L1, T


def kijk(net, uit, H, az=.4, W=620, ss=2, afst=None, zon=(-.45, .62, .64)):
    """foto met stralen, van opzij op ooghoogte"""
    f = (afst or H * 2.4); y = H * .47; e = np.array([np.sin(az) * f, 2.4, np.cos(az) * f]); net = net.naar(e - net.A); ton = tooneel(net); im = _V['im']; v = norm(np.array([0, y, 0]) - e); x = norm(np.cross(v, [0, 1., 0])); u = np.cross(x, v); g = np.linspace(-1, 1, W * ss, endpoint=False) + 1 / W / ss; h = H * .60 / f; X, Y = np.meshgrid(g, -g); d = norm(v + X.reshape(-1, 1) * h * x + Y.reshape(-1, 1) * h * u).astype('f4'); o = np.broadcast_to(e.astype('f4'), d.shape); P, T, UV = ton.raak(o, d, maxit=60); m = P >= 0; C = np.tile(np.array([.50, .62, .80]), (len(d), 1)); p = P[m]; F = ton.F[p]; b = ton.M[p] == 0; uv = UV[m]; kl = np.empty((m.sum(), 3)); kl[b] = ton.lees(0, uv[b], 0); kl[~b] = ton.K[p[~b]]
    tri = net.F[np.concatenate([np.nonzero(net.Q[net.F[:, 0], 0] > .5)[0], np.nonzero(net.Q[net.F[:, 0], 0] < .5)[0]])]; q = tri[p]; N = norm(net.N[q].mean(1)); ao = net.Q[q, 1].mean(1); hp = o[m] + d[m] * T[m, None]; L = norm(np.array(zon) @ np.array([[np.cos(az), 0, -np.sin(az)], [0, 1, 0], [np.sin(az), 0, np.cos(az)]])); s = ton.door(hp + L.astype('f4') * .05, np.broadcast_to(L.astype('f4'), hp.shape), per=.12)
    e1 = net.P[tri[p][:, 1]] - net.P[tri[p][:, 0]]; e2 = net.P[tri[p][:, 2]] - net.P[tri[p][:, 0]]; gn = norm(np.cross(e1, e2)); gn = np.where((np.sum(gn * d[m], 1) > 0)[:, None], -gn, gn); nn = norm(N * .55 + gn * .45); dif = np.maximum(nn @ L, 0); tr = np.maximum(-(gn @ L), 0) * b * .55; I = kl * ((dif + tr) * s * 2.6)[:, None] + kl * ao[:, None] * np.array([.62, .72, .90]) * (.7 + .3 * N[:, 1:2]) * .85; C[m] = I * 1.25; C = C.reshape(W, ss, W, ss, 3).mean((1, 3)); im = np.clip(B.srgb(np.clip(C, 0, 1)), 0, 1); Image.fromarray(np.uint8(im * 255)).save(uit)


SCHORS = ['linde', 'esdoorn', 'eik', 'populier', 'den', 'spar', 'wilg', 'berk']


def _een(naam): a, b, T = maak(naam); return naam, [(q.P, q.N, q.U, q.Q, q.F, q.A, q.X) for q in (a, b)]


def alles(uit, js, n=4):
    """bomen.bin: per hoekpunt 24 bytes: plek op de as van het takje en afstand opzij (4 x int16, eenheid 1,6 x hoogte), richting van het licht (int8), uv (uint16), schors of 255 = blad / licht / speling / toeval (uint8), as (2 x int8, achtvlak), hoek (deel van pi) en hoogte boven de as (eenheid 0,25 x hoogte).
    js: de tabel met maten, die ook de kaartbouwer gebruikt"""
    from multiprocessing import Pool
    J = []; V = [[], [], [], [], []]; I = []; nv = ni = 0
    with Pool(n) as p: R = dict(p.imap_unordered(_een, sorted(BOOM, key=lambda q: -BOOM[q].get('nk', 500)), chunksize=1))
    for naam, S in BOOM.items():
        L = R[naam]; top = max(L[0][0][:, 1].max(), L[1][0][:, 1].max()); r = lambda q, m: np.hypot(q[m, 0], q[m, 2]) / top; b0 = L[0][3][:, 0] > .5; e = dict(naam=naam, k=S['k'], H=round(float(top), 2), van=S.get('van', 0), tot=S.get('tot', 0), hw=round(float(max(r(q[0], slice(None)).max() for q in L)), 3), kr=round(float(np.quantile(r(L[0][0], b0), .88)), 3), st=0 if S['k'] in (6, 10) else round(S['st'] * S['H'] / top, 4), lod=[])
        for P, N, U, Q, F, A, X in L:
            m = len(P); blad = Q[:, 0] > .5; q = np.concatenate([A, X[:, :1]], 1) / top / 1.6; assert np.abs(q).max() < 1, (naam, np.abs(q).max()); assert blad.all() or U[~blad].max() < 32 and U[~blad].min() >= 0, (naam, U[~blad].min(), U[~blad].max()); pl = np.zeros((m, 4), '<i2'); pl[:] = np.round(q * 32767); no = np.zeros((m, 4), 'i1'); no[:, :3] = np.round(N * 127); uv = np.round(np.where(blad[:, None], np.clip(U, 0, 1), U / 32) * 65535).astype('<u2'); k = np.zeros((m, 4), 'u1'); k[:, 0] = np.where(blad, 255, SCHORS.index('wilg' if naam == 'knotwilg' else S['schors'])); k[:, 1] = np.round(np.clip(Q[:, 1], 0, 1) * 255); k[:, 2] = np.round(np.clip(Q[:, 2], 0, 1) * 255); vol = np.zeros(m, int); vol[blad] = np.arange(blad.sum()) // (9 if len(L[0][0]) == m else 4); k[:, 3] = np.random.default_rng(5).integers(0, 256, m)[vol]
            assert m < 65536; e['lod'].append([nv, m, ni, F.size]); az = X[:, 2:5] / np.abs(X[:, 2:5]).sum(1, keepdims=True); om = az[:, 2] < 0; az[om, :2] = (1 - np.abs(az[om][:, [1, 0]])) * np.where(az[om, :2] >= 0, 1, -1); h8 = X[:, 1] / (.25 * top); assert np.abs(h8).max() <= 1, (naam, np.abs(h8).max()); ax = np.round(np.stack([az[:, 0], az[:, 1], X[:, 5] / np.pi, h8], 1) * 127).astype('i1'); [v.append(w.tobytes()) for v, w in zip(V, (pl, no, uv, k, ax))]; I.append(F.astype('<u2').tobytes()); nv += m; ni += F.size
        J.append(e)
    b = b''.join(b''.join(v) for v in V) + b''.join(I); open(f'{uit}/bomen.bin', 'wb').write(b); print('hoekpunten', nv, 'driehoeken', ni // 3, 'MB', round(len(b) / 1e6, 2))
    with open(js, 'w') as f: f.write('// gemaakt door tools/groen/boom.py: maten van alle bomen. hw = halve breedte, kr = straal van de kroon, st = straal van de stam, alles als deel van de hoogte\nexport const NV = %d, SCHORS = %s;\nexport const BOMEN = [\n%s\n];\n' % (nv, json.dumps(SCHORS), ',\n'.join('  ' + json.dumps(e) for e in J)))
    for e in J: print(e['naam'].ljust(10), 'k', e['k'], 'H', e['H'], 'hw', e['hw'], 'kr', e['kr'], 'driehoeken', [q[3] // 3 for q in e['lod']])


def _plaat(naam, CW=160, CH=256, ss=3, n=8):
    """een boom van n kanten, recht van opzij: kleur, dekking, richting (rechts, omhoog, naar de kijker) en beschutting"""
    import schors
    a, b, T = maak(naam); top = max(a.P[:, 1].max(), b.P[:, 1].max()); hw = round(float(max(np.hypot(q.P[:, 0], q.P[:, 2]).max() for q in (a, b)) / top), 3) * top; tooneel(a); O = _V['im'][3]; hs = CW * ss; vs = CH * ss; X, Y = np.meshgrid((np.arange(hs) + .5) / hs * 2 - 1, 1 - (np.arange(vs) + .5) / vs); X = X.ravel(); Y = Y.ravel(); sl = 'wilg' if naam == 'knotwilg' else BOOM[naam]['schors']; hout_ = np.array((.36, .35, .31) if sl == 'berk' else schors.L[sl][1]); bl = np.concatenate([np.nonzero(a.Q[a.F[:, 0], 0] > .5)[0], np.nonzero(a.Q[a.F[:, 0], 0] < .5)[0]]); tri = a.F[bl]; uit = []
    for j in range(n):
        th = j * 2 * np.pi / n; d = np.array([np.cos(th), 0, np.sin(th)]); r = np.array([np.sin(th), 0, -np.cos(th)]); o = (d * top * 2 + r * (X * hw)[:, None] + np.array([0, 1., 0]) * (Y * top)[:, None]).astype('f4'); D = np.broadcast_to((-d).astype('f4'), o.shape); ton = tooneel(a.naar(d)); P, _, UV = ton.raak(o, D, maxit=60); m = P >= 0; p = P[m]; uv = UV[m]; blad = ton.M[p] == 0; k = np.empty((len(p), 3), 'f4'); k[blad] = ton.lees(0, uv[blad], 0); k[~blad] = hout_; q = tri[p]; ao = a.Q[q, 1].mean(1); w = O[np.clip(uv[:, 1] * .5, 0, O.shape[0] - 1).astype(int), np.clip(uv[:, 0] * .5, 0, O.shape[1] - 1).astype(int)]; ao = ao * np.where(blad, w, .75); N = norm(a.N[q].mean(1)) * .85 + np.where(blad[:, None], ton.normaal(p, uv, D[m]), 0) * .75; N = norm(N)
        F = np.zeros((len(o), 8), 'f4'); F[m, :3] = k; F[m, 3] = 1; F[m, 4] = N @ r; F[m, 5] = N[:, 1]; F[m, 6] = N @ d; F[m, 7] = ao; F = F.reshape(CH, ss, CW, ss, 8).mean((1, 3)); uit.append(F)
    return naam, uit


def plaatjes(uit, n=4, CW=160, CH=256, kol=16):
    """bomen_c.webp (kleur en dekking) en bomen_n.webp (richting en beschutting): 8 plaatjes per boom, 16 naast elkaar"""
    from multiprocessing import Pool
    from scipy import ndimage as nd
    L = list(BOOM); rij = int(np.ceil(len(L) * 8 / kol)); C = np.zeros((rij * CH, kol * CW, 8), 'f4')
    with Pool(n) as p:
        for naam, pl in p.imap_unordered(_plaat, sorted(L, key=lambda q: -BOOM[q].get('nk', 500)), chunksize=1):
            for j, F in enumerate(pl):
                i = L.index(naam) * 8 + j; a = F[..., 3]; ix = nd.distance_transform_edt(a < .12, return_distances=False, return_indices=True); G = F / np.maximum(a, 1e-3)[..., None]; G = G[ix[0], ix[1]]; G[..., 3] = a; C[i // kol * CH:(i // kol + 1) * CH, i % kol * CW:(i % kol + 1) * CW] = G
            print(naam, 'dekking', round(float(np.mean([q[..., 3].mean() for q in pl])), 2), flush=True)
    im = np.dstack([np.clip(B.srgb(np.clip(C[..., :3], 0, 1)), 0, 1), np.clip(C[..., 3], 0, 1)]); Image.fromarray(np.uint8(im * 255 + .5)).save(f'{uit}/bomen_c.webp', quality=84, method=5, alpha_quality=88, exact=True); M = np.dstack([C[..., 4] * .5 + .5, C[..., 5] * .5 + .5, C[..., 7]]); Image.fromarray(np.uint8(np.clip(M, 0, 1) * 255 + .5)).save(f'{uit}/bomen_n.webp', quality=85, method=5); print({f: os.path.getsize(f'{uit}/{f}') for f in ('bomen_c.webp', 'bomen_n.webp')})


if __name__ == '__main__':
    if sys.argv[1] == 'proef':
        t = time.time(); n = sys.argv[2]; a, b, T = maak(n, int(sys.argv[4]) if len(sys.argv) > 4 else 1); tk = lambda q: (len(q.F), int((q.Q[q.F[:, 0], 0] > .5).sum())); hw = np.quantile(np.hypot(a.P[:, 0], a.P[:, 2]), .985) / BOOM[n]['H']; print(n, 'dichtbij', tk(a), 'verderop', tk(b), 'hoogte', round(a.P[:, 1].max() / BOOM[n]['H'], 2), 'breed', round(float(hw), 3), 'licht', round(float(a.ref), 2), round(time.time() - t, 1), 's'); kijk(a, sys.argv[3], BOOM[n]['H']); kijk(b, sys.argv[3].replace('.png', '_v.png'), BOOM[n]['H']); print(round(time.time() - t, 1), 's')
    elif sys.argv[1] == 'alles': alles(sys.argv[2], sys.argv[3])
    elif sys.argv[1] == 'plaatjes': plaatjes(sys.argv[2])

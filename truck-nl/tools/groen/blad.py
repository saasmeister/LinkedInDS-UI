"""Losse bladeren uit scans van echte bladeren (ambientCG en Poly Haven, CC0).

Elke scan toont een paar bladeren plat naast elkaar. Hier wordt per blad de omtrek, de voet, de punt en de maat gezocht en de
kleur gelijkgetrokken: veel scans zijn van achteren belicht en daardoor veel lichter dan een blad buiten.
"""
import glob, os
import numpy as np
from PIL import Image
from scipy import ndimage as nd

SCAN = os.environ.get('SCAN', '/tmp/claude-0/s/386102891803/scratchpad/foto/groen')
Image.MAX_IMAGE_PIXELS = None
lin = lambda a: np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4)
srgb = lambda a: np.where(a <= .0031308, a * 12.92, 1.055 * np.maximum(a, 1e-9) ** (1 / 2.4) - .055)


def scan(naam, kleur=None, contrast=1., verz=1., n=2048, vlak=0, vakken=None):
    """(kleur lineair, dekking, richting) van een scan; kleur = gemiddelde kleur waar naartoe geschaald wordt"""
    D = f'{SCAN}/{naam}/'; F = sorted(os.listdir(D)); z = lambda *w: next((D + f for q in w for f in F if q in f and 'dry' not in f), None)
    c = Image.open(z('_Color', '_diff', '_Diffuse')).convert('RGB'); a = z('_Opacity', '_alpha', '_Alpha'); N = z('_NormalGL', '_nor_gl'); s = n / c.size[0]; m = (n, max(1, round(c.size[1] * s)))
    f = Image.LANCZOS; C = lin(np.asarray(c.resize(m, f), 'f4') / 255).astype('f4'); A = np.asarray(Image.open(a).convert('L').resize(m, f), 'f4') / 255; R = np.asarray(Image.open(N).convert('RGB').resize(m, f), 'f4') / 255 * 2 - 1
    if vakken:  # alleen deze stukken van het plaatje gebruiken
        M = np.zeros_like(A)
        for x0, y0, x1, y1, *_ in vakken: M[int(y0 * m[1]):int(y1 * m[1]), int(x0 * m[0]):int(x1 * m[0])] = 1
        A = A * M
    R[..., 2] = np.maximum(R[..., 2], .05); R /= np.linalg.norm(R, axis=2, keepdims=True)
    w = A > .6
    if vlak:  # licht dat van achteren door het blad scheen eruit halen: grote verlopen weg, nerven blijven
        bl = lambda q: nd.gaussian_filter(q, vlak * m[0]); g0 = bl(w.astype('f4')) + 1e-3; C = C / np.maximum(np.stack([bl(C[..., i] * w) / g0 for i in range(3)], -1), 1e-3) * C[w].mean(0)
    g = C[w].mean(0)
    if kleur is not None:
        q = C / g; l = q @ np.array([.3, .59, .11], 'f4'); q = l[..., None] + (q - l[..., None]) * verz; C = np.maximum(q, .02) ** contrast; C *= np.asarray(kleur, 'f4') / C[w].mean(0)
    # kleur een stukje buiten de rand doortrekken, anders krijgt het blad een lichte rand
    i = nd.distance_transform_edt(~w, return_distances=False, return_indices=True); C = C[i[0], i[1]]
    return C.astype('f4'), A.astype('f4'), R.astype('f4')


def bladeren(T, voet=(0, 1), minst=.004, weg=(), vakken=None):
    """zoekt de bladeren: lijst van dict(o = voet, x, y = assen in beeldpunten (y = van voet naar punt, lengte 1), l = lengte, b0..b1 = breedte).
    voet = kant waar de steel zit (0,1 = onderaan); weg = nummers die niet meedoen"""
    A = T[1]; L, n = nd.label(A > .4 if vakken else A > .5); uit = []; h = np.asarray(voet, float); j = 0
    for k, s in enumerate(nd.find_objects(L), 1):
        m = L[s] == k
        if m.sum() < minst * A.size: continue
        j += 1
        if j - 1 in weg: continue
        if vakken: cx, cy = (s[1].start + s[1].stop) / 2 / A.shape[1], (s[0].start + s[0].stop) / 2 / A.shape[0]; h = np.asarray(next((v[4:6] for v in vakken if v[0] <= cx <= v[2] and v[1] <= cy <= v[3] and len(v) > 4), voet), float)
        y, x = np.nonzero(m); P = np.stack([x + s[1].start, y + s[0].start], 1).astype('f8'); q = P @ h; o = P[q > q.max() - 5].mean(0); r = np.linalg.norm(P - o, axis=1); e = P[r > r.max() * .985].mean(0); d = (e - o) / np.linalg.norm(e - o)
        px = np.array([-d[1], d[0]]); u = (P - o) @ px; v = (P - o) @ d; l = v.max(); uit.append(dict(o=o, x=px, y=d, l=l, b0=u.min() / l, b1=u.max() / l, opp=len(P)))
    return uit


def blad(B, l, nu=4, nv=7, buig=.0, vouw=.0, golf=.0, rng=None):
    """één blad als netje: voet in 0, punt langs +y, bovenkant naar +z. l = lengte in meters. Geeft (V, F, U)"""
    u = np.linspace(B['b0'] - .01, B['b1'] + .01, nu + 1); v = np.linspace(-.01, 1.01, nv + 1); U, V = np.meshgrid(u, v); f = golf * (np.sin(U * 9 + (rng.random() * 6 if rng else 0)) * np.sin(V * 7 + (rng.random() * 6 if rng else 0)))
    # naar beneden buigen langs de nerf, en dichtvouwen als een V
    a = buig * V; y = np.where(np.abs(buig) > 1e-3, np.sin(a) / (buig if abs(buig) > 1e-3 else 1), V); z = np.where(np.abs(buig) > 1e-3, -(1 - np.cos(a)) / (buig if abs(buig) > 1e-3 else 1), 0 * V)
    x = U * np.cos(vouw); h = np.abs(U) * np.sin(vouw) + f; P = np.stack([x, y + h * np.sin(a), z + h * np.cos(a)], -1).reshape(-1, 3) * l
    px = B['o'] + (U.reshape(-1, 1) * B['x'] + V.reshape(-1, 1) * B['y']) * B['l']; n = nu + 1; i = (np.arange(nv)[:, None] * n + np.arange(nu)).ravel(); F = np.concatenate([np.stack([i, i + 1, i + n + 1], 1), np.stack([i, i + n + 1, i + n], 1)]); return P, F, px

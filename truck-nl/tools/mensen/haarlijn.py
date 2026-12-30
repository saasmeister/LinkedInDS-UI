"""Kapsels netjes maken: gaten in het haar dicht, rare haken en losse plukjes weg, en een haarlijn van losse haartjes.

haarlijn.py <basishoofd.npz> <map met ruwe <id>_k.webp> <map uit> <kiezen.py>"""
import sys, os, importlib.util, numpy as np
from concurrent.futures import ProcessPoolExecutor
from PIL import Image, ImageDraw
from scipy.ndimage import binary_opening, distance_transform_edt, gaussian_filter, label, map_coordinates
from kop import Hoofd
W = 1536; T = W // 2; P = 64
stap = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
schijf = lambda r: np.hypot(*np.mgrid[-r:r + 1, -r:r + 1]) <= r + .3
# lang haar valt over oren en wangen: daar niets wegknippen
LANG = {'h11', 'h12', 'k7', 'k8', 'k10', 'k11', 'k13'}
# mannelijke kaalheid: (hoe ver omhoog de huid moet kijken om kaal te zijn, zachtheid)
KAAL = {'h14': (.50, .16), 'h13': None}

def kaart(f):
    """per beeldpunt van de foto: plek en richting op het hoofd (omhoog, vooruit, links)"""
    h = Hoofd(f); g = h.soort == 0; uv, p, n = h.uv[g], h.p[g], h.n[g]; K = np.zeros((T, W, 6), 'f4'); I = np.zeros((T, W), bool)
    for q, a, b in zip(uv, p, n):
        X = np.column_stack([q[:, 0] * W, (1 - q[:, 1]) * W]); x0, y0 = np.floor(X.min(0)).astype(int) - 1; x1, y1 = np.ceil(X.max(0)).astype(int) + 2; y1 = min(y1, T); x1 = min(x1, W); x0 = max(x0, 0); y0 = max(y0, 0)
        if y0 >= y1 or x0 >= x1: continue
        yy, xx = np.mgrid[y0:y1, x0:x1] + .5; d = (X[1, 0] - X[0, 0]) * (X[2, 1] - X[0, 1]) - (X[1, 1] - X[0, 1]) * (X[2, 0] - X[0, 0])
        if abs(d) < 1e-9: continue
        u = ((xx - X[0, 0]) * (X[2, 1] - X[0, 1]) - (yy - X[0, 1]) * (X[2, 0] - X[0, 0])) / d; v = ((X[1, 0] - X[0, 0]) * (yy - X[0, 1]) - (X[1, 1] - X[0, 1]) * (xx - X[0, 0])) / d; m = (u > -.02) & (v > -.02) & (u + v < 1.02); w = np.stack([1 - u - v, u, v], -1)[m]; K[y0:y1, x0:x1][m] = np.concatenate([w @ a, w @ b], 1); I[y0:y1, x0:x1] |= m
    return K, I

def vlak(L):
    m = Image.new('L', (W, T)); d = ImageDraw.Draw(m)
    for q in L: d.polygon([(x * W, y * W) for x, y in q], fill=255); d.polygon([((1 - x) * W, y * W) for x, y in q], fill=255)
    return np.asarray(m) > 0
# niet voor het oor langs over de wang, en niet onder het oor door naar voren (linkerhelft; rechts gespiegeld)
KNIP = [[(.50, .215), (.372, .215), (.340, .238), (.318, .262), (.306, .290), (.300, .318), (.289, .338), (.274, .345), (.262, .350), (.218, .352), (.205, .372), (.198, .400), (.186, .425), (.176, .500), (.50, .500)]]

def strepen(N, gx, gy, n):
    """ruis uitgesmeerd langs de richting van het haar"""
    H, B = N.shape; yy, xx = np.mgrid[0:H, 0:B].astype('f4'); s = N.copy()
    for r in (1, -1):
        x, y = xx.copy(), yy.copy()
        for _ in range(n):
            i, j = np.clip(y + .5, 0, H - 1).astype(int), np.clip(x + .5, 0, B - 1).astype(int); x += r * gx[i, j]; y += r * gy[i, j]; s += map_coordinates(N, [y, x], order=1, mode='nearest')
    s /= 2 * n + 1; q = np.sort(s.ravel()[::17]); return np.searchsorted(q, s) / len(q)

def vol(M):
    """alles dichtmaken wat niet het gezicht of de nek is"""
    g, n = label(~M); k = np.ones(n + 1, bool); k[0] = False; k[g[-1]] = False; k[g[P + int(.4 * W), P + W // 2]] = False; return M | k[g]

def werk(a):
    id, van, naar, K, I = a; im = np.asarray(Image.open(f'{van}/{id}_k.webp').convert('RGBA')).copy(); v, al = im[:T, :, 0].astype('f4') / 255, im[:T, :, 3].astype('f4') / 255; m = al > .5; lang = id in LANG
    if not lang: m &= ~vlak(KNIP)
    idx = distance_transform_edt(~I, return_distances=False, return_indices=True); m = m[idx[0], idx[1]]; pad = lambda q, **k: np.pad(np.pad(q, ((0, 0), (P, P)), mode='wrap'), ((P, 0), (0, 0)), mode='edge')
    r1, r2 = (3, 5) if lang else (9, 56) if id == 'h15' else (9, 24); M = pad(m); M = np.pad(M, r2, mode='edge'); M = distance_transform_edt(~M) <= r2; M = (distance_transform_edt(M) > r2)[r2:-r2, r2:-r2]; M = binary_opening(M, schijf(r1))
    M = vol(M); g, n = label(M); c = np.bincount(g.ravel(), minlength=n + 1); klein = c < 9000; klein[0] = False; M &= ~klein[g]; M = gaussian_filter(M.astype('f4'), 4 if lang else 14) > .5; M = vol(M)
    d = distance_transform_edt(M) - distance_transform_edt(~M); rng = np.random.default_rng(7); G = gaussian_filter(d.astype('f4'), 9); gy, gx = np.gradient(G); q = np.hypot(gx, gy) + 1e-6; gx, gy = gx / q, gy / q; w0, w1 = (3, 9) if lang else (6, 17); r = np.clip((d + w0) / (w0 + w1), 0, 1); wa = gaussian_filter(rng.random(d.shape).astype('f4'), 14); wa = (wa - wa.mean()) / wa.std(); r = np.clip(r + .10 * wa * (r > 0) * (r < 1), 0, 1); s = strepen(rng.random(d.shape).astype('f4'), gx, gy, 9 if lang else 7); A = np.clip(((r * 1.5 - .25) - s) * 3.2 + .5, 0, 1); A = np.maximum(A, .62 * stap(.05, .8, r)); A = np.where(r >= 1, 1, np.where(r <= 0, 0, A)); A = A[P:, P:-P]
    # ontbrekende stukken haar bijvullen met haar van vlakbij
    goed = (al > .97) & I; mist = (A > .02) & ~goed & I; V = v.copy(); g, n = label(mist); vers = np.zeros_like(mist)
    if n:
        ob = [(k, np.nonzero(g == k)) for k in range(1, n + 1) if (g == k).sum() > 12] if n < 60 else None
        def schuif(yy, xx):
            best = None
            for dy, dx in [(sy * k, sx * k) for k in (14, 24, 38, 56, 80, 110) for sy, sx in ((-1, 0), (0, 1), (0, -1), (-1, 1), (-1, -1), (1, 0), (1, 1), (1, -1))]:
                y, x = yy + dy, xx + dx; ok = (y >= 0) & (y < T) & (x >= 0) & (x < W); f = (goed[np.clip(y, 0, T - 1), np.clip(x, 0, W - 1)] & ok).mean()
                if best is None or f > best[0] + .02: best = (f, dy, dx)
                if f > .995: break
            return best
        blok = 48
        for by in range(0, T, blok):
            for bx in range(0, W, blok):
                yy, xx = np.nonzero(mist[by:by + blok, bx:bx + blok])
                if not len(yy): continue
                yy += by; xx += bx; f, dy, dx = schuif(yy, xx); y, x = np.clip(yy + dy, 0, T - 1), np.clip(xx + dx, 0, W - 1); k = goed[y, x]; V[yy[k], xx[k]] = np.clip(v[y[k], x[k]], .34, .62); vers[yy, xx] = True
        z = gaussian_filter(mist.astype('f4'), 1.5); V = V * z + v * (1 - z) * goed + (1 - goed) * V * (1 - z)
    im[T:, int(.22 * W):int(.78 * W), 3] = 0                                            # hals en borst: daar zit geen haar, wel soms een ketting
    if KAAL.get(id):
        h0, zw = KAAL[id]; op = gaussian_filter(np.where(K[..., 0] > .14, K[..., 3], 0)[idx[0], idx[1]], 6); voor = gaussian_filter(K[..., 1][idx[0], idx[1]], 6); wa2 = wa[P:, P:-P]; b = stap(h0 - zw, h0 + zw, op + .05 * wa2 + np.clip(voor * 1.2, -.05, .25)); s2 = s[P:, P:-P]; A = np.minimum(A, np.clip(((1 - b) * 1.5 - .25 - s2) * 3.2 + .5, .10, 1) * (1 - .9 * stap(.75, 1, b)) + 0)
    A = A * 1.; im[:T, :, 0] = im[:T, :, 1] = im[:T, :, 2] = np.clip(V * 255 + .5, 0, 255); im[:T, :, 3] = np.clip(A * 255 + .5, 0, 255); Image.fromarray(im).save(f'{naar}/{id}_k.webp', quality=80, method=5, exact=True, alpha_quality=88); return id, round(float((A > .5).mean()), 3), round(float((al > .5).mean()), 3), int(mist.sum())

if __name__ == '__main__':
    HF, VAN, NAAR, KIES = sys.argv[1:5]; sp = importlib.util.spec_from_file_location('kiezen', KIES); k = importlib.util.module_from_spec(sp); sp.loader.exec_module(k); K, I = kaart(HF); ids = sys.argv[5:] or [q[0] for q in k.HAAR if os.path.exists(f'{VAN}/{q[0]}_k.webp')]
    with ProcessPoolExecutor(3) as p:
        for q in p.map(werk, [(i, VAN, NAAR, K, I) for i in ids]): print(*q, flush=True)
    print('KLAAR')

"""Eigen PBR-texturen, volledig berekend (naadloos herhaalbaar). Uitvoer: kleur + hoogte/ruwheid als webp.
python textures.py [naam ...]"""
import numpy as np, os, sys, math
from PIL import Image, ImageDraw, ImageFilter
from scipy.spatial import cKDTree
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'assets', 'tex'); os.makedirs(OUT, exist_ok=True)
def rng(s): return np.random.default_rng(s)
def noise(n, beta, seed, lo=0, hi=1e9):
    """1/f^beta ruis, naadloos (FFT)"""
    f = np.fft.fftfreq(n) * n; k = np.hypot(*np.meshgrid(f, f)); k[0, 0] = 1; a = k ** (-beta / 2) * ((k >= lo) & (k <= hi)); a[0, 0] = 0
    r = np.fft.ifft2(np.fft.fft2(rng(seed).standard_normal((n, n))) * a).real; return (r - r.mean()) / (r.std() + 1e-9)
def cells(n, count, seed, jitter=1.):
    """voronoi: (afstand1, afstand2, celnummer) naadloos"""
    r = rng(seed); g = int(count ** .5); gx, gy = np.meshgrid(np.arange(g), np.arange(g)); p = (np.column_stack([gx.ravel(), gy.ravel()]) + .5 + (r.random((g * g, 2)) - .5) * jitter) * n / g
    q = np.concatenate([p + (dx * n, dy * n) for dx in (-1, 0, 1) for dy in (-1, 0, 1)]); idx = np.tile(np.arange(g * g), 9); keep = ((q > -n * .15) & (q < n * 1.15)).all(1); t = cKDTree(q[keep]); idx = idx[keep]
    x, y = np.meshgrid(np.arange(n) + .5, np.arange(n) + .5); d, i = t.query(np.column_stack([x.ravel(), y.ravel()]), k=2, workers=2); return d[:, 0].reshape(n, n), d[:, 1].reshape(n, n), idx[i[:, 0]].reshape(n, n)
def norm01(a): lo, hi = np.percentile(a, .5), np.percentile(a, 99.5); return np.clip((a - lo) / (hi - lo), 0, 1)
def normal(h, s): dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * s; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * s; l = np.sqrt(dx * dx + dy * dy + 1); return np.dstack([-dx / l, dy / l, 1 / l])
def save(name, col, h, rough, s, q=82):
    """col: 0..1 sRGB; n-kaart: rg normaal, b ruwheid, a hoogte"""
    Image.fromarray((np.clip(col, 0, 1) * 255).astype('u1')).save(f'{OUT}/{name}_c.webp', quality=q, method=5); N = normal(h, s); r = np.broadcast_to(rough, h.shape)
    Image.fromarray((np.dstack([N[..., 0] * .5 + .5, N[..., 1] * .5 + .5, np.clip(r, 0, 1)]) * 255).astype('u1')).save(f'{OUT}/{name}_n.webp', quality=88, method=5); print(name, round((os.path.getsize(f'{OUT}/{name}_c.webp') + os.path.getsize(f'{OUT}/{name}_n.webp')) / 1e3), 'kB', flush=True)
def mix(a, b, t): t = np.asarray(t)[..., None]; return np.asarray(a) * (1 - t) + np.asarray(b) * t
def asphalt():
    n = 1024; d1, d2, i = cells(n, 230 ** 2, 1); s = np.clip((d2 - d1) / 2.2, 0, 1); r = rng(2).random(i.max() + 1); lum = .25 + .20 * r[i] ** 2.2; tint = rng(3).random(i.max() + 1)[i]; big = noise(n, 2.6, 4, 1, 40)
    h = s * (.6 + .4 * r[i]); base = np.dstack([lum * (1.0 + .05 * tint), lum, lum * (.985 + .02 * tint)]); base *= (.52 + .48 * s)[..., None]; base *= (1 + .045 * big)[..., None]; save('asphalt', base, h, .80 + .12 * r[i] - .10 * s, 1.6)
def strokes(n, cnt, seed, L, cols, wid=(1, 2), ss=2, bend=.5, bg=(40, 48, 22)):
    r = rng(seed); im = Image.new('RGB', (n * ss, n * ss), bg); hm = Image.new('L', (n * ss, n * ss), 20); d = ImageDraw.Draw(im); e = ImageDraw.Draw(hm); N = n * ss
    for k in range(cnt):
        x, y = r.random(2) * N; a = r.random() * 2 * math.pi; l = r.uniform(*L) * ss; b = r.uniform(-bend, bend); c = np.array(cols[r.integers(len(cols))]) * r.uniform(.7, 1.2); t = k / cnt; c = c * (.45 + .55 * t); w = int(r.integers(wid[0], wid[1] + 1) * ss * .7) or 1; P = [(x + math.cos(a + b * u) * l * u, y + math.sin(a + b * u) * l * u) for u in (0, .33, .66, 1)]
        for ox in (-N, 0, N):
            for oy in (-N, 0, N):
                if any(-9 < px + ox < N + 9 and -9 < py + oy < N + 9 for px, py in P): Q = [(px + ox, py + oy) for px, py in P]; d.line(Q, fill=tuple(int(min(255, v)) for v in c), width=w); e.line(Q, fill=int(30 + 220 * t), width=w)
    return np.asarray(im.resize((n, n), Image.LANCZOS), 'f4') / 255, np.asarray(hm.resize((n, n), Image.LANCZOS), 'f4') / 255
def grass():
    c, h = strokes(512, 15000, 5, (10, 30), [(92, 118, 44), (108, 130, 50), (78, 104, 40), (128, 138, 66), (96, 112, 52), (140, 134, 78)]); b = noise(512, 2.4, 6, 1, 24); save('grass', c * (1 + .07 * b)[..., None], h, .92, 2.)
def soil():
    n = 512; h = noise(n, 1.7, 7); d1, d2, i = cells(n, 46 ** 2, 8); cl = np.clip(1 - d1 / 8, 0, 1); H = norm01(h) * .6 + cl * .5; c = mix((.30, .235, .165), (.47, .385, .28), norm01(H + .1 * noise(n, 1, 9))); save('soil', c, H, .95, 3.)
def sand():
    n = 512; h = noise(n, 1.9, 10); g = noise(n, .2, 11); c = mix((.70, .60, .44), (.84, .76, .60), norm01(h * .7 + g * .5)); save('sand', c, norm01(h) + .06 * g, .95, 2.)
def forest():
    n = 512; c, h = strokes(n, 9000, 12, (5, 14), [(120, 84, 48), (96, 66, 38), (142, 104, 62), (84, 74, 42), (70, 78, 36), (110, 92, 58)], (2, 5), bend=1.2, bg=(38, 28, 18)); m = norm01(noise(n, 2.3, 13, 1, 30)); g = mix(c, c * np.array([.72, .95, .5]), np.clip(m * 1.6 - .8, 0, 1)); save('forest', g, h, .95, 2.4)
def klinkers():
    """keperverband"""
    n = 512; g = 16; s = n // g; idx = np.zeros((g, g), int); k = 0; H = np.zeros((n, n)); C = np.zeros((n, n)); r = rng(14); y, x = np.mgrid[0:n, 0:n]; v = r.random(4096)
    for j in range(g):
        for i in range(g):
            t = (i - j) % 4; a = (i, j, i + 1, j) if t == 0 else None; b = (i, j, i, j + 1) if t == 3 else None
            for q in (a, b):
                if q is None: continue
                k += 1; x0, y0, x1, y1 = q[0] * s, q[1] * s, (q[2] + 1) * s, (q[3] + 1) * s; X = (x - x0) % n; Y = (y - y0) % n; w, hh = x1 - x0, y1 - y0; e = np.minimum(np.minimum(X, w - X), np.minimum(Y, hh - Y)); ins = (X < w) & (Y < hh); H = np.where(ins, np.clip((e - 1.2) / 2.5, 0, 1), H); C = np.where(ins, v[k], C)
    nz = noise(n, 1.2, 15); c = mix((.40, .27, .22), (.56, .42, .36), np.clip(C + .08 * nz, 0, 1)) * (.42 + .58 * H)[..., None]; save('klinker', c, H + .05 * nz, .88, 2.2)
def concrete():
    n = 512; h = noise(n, 1.5, 16); p = noise(n, .3, 17); d1, _, _ = cells(n, 26 ** 2, 18); pit = np.clip(1 - d1 / 2.4, 0, 1); c = np.repeat((.60 + .035 * h + .02 * p - .16 * pit)[..., None], 3, 2) * np.array([1., .985, .955]); save('concrete', c, norm01(h) * .4 - pit * .5, .86, 1.2)
def brick():
    n = 512; rows, cols = 16, 8; y, x = np.mgrid[0:n, 0:n]; bh, bw = n / rows, n / cols; R = (y // bh).astype(int); X = (x + (R % 2) * bw / 2) % n; K = (X // bw).astype(int); fx, fy = X % bw, y % bh; e = np.minimum(np.minimum(fx, bw - fx), np.minimum(fy, bh - fy)); H = np.clip((e - 1.6) / 2., 0, 1); v = rng(19).random((rows, cols))[R, K]; nz = noise(n, 1.1, 20)
    c = mix((.78, .78, .78), (1.0, 1.0, 1.0), np.clip(v + .1 * nz, 0, 1)); c = mix(np.broadcast_to(np.array((.70, .69, .66)), c.shape), c, H); save('brick', c, H * .8 + .07 * nz, .90, 2.4)
def tiles():
    n = 512; rows, cols = 10, 14; y, x = np.mgrid[0:n, 0:n] / n; u = (x * cols) % 1; w = (y * rows) % 1; H = .5 + .5 * np.sin(u * 2 * np.pi) ; H = H * .7 + w * .5; v = rng(21).random((rows, cols))[np.minimum((y * rows).astype(int), rows - 1), np.minimum((x * cols).astype(int), cols - 1)]; nz = noise(n, 1.3, 22); sh = np.clip(w * 7, 0, 1) * (.75 + .25 * np.clip(H, 0, 1)); c = np.repeat(((.72 + .28 * v + .05 * nz) * sh)[..., None], 3, 2); save('tiles', c, H, .78, 6.)
def water():
    """normaalkaart voor golfjes"""
    n = 512; h = noise(n, 2.6, 25, 3, 90); h2 = noise(n, 2.2, 26, 8, 120); N = normal(norm01(h) + .35 * norm01(h2), 5.); Image.fromarray((np.dstack([N[..., 0] * .5 + .5, N[..., 1] * .5 + .5, norm01(h)]) * 255).astype('u1')).save(f'{OUT}/water_n.webp', quality=90)
def misc():
    """algemene ruis: r grof, g middel, b fijn, plus blauwe ruis-achtig in a"""
    n = 256; Image.fromarray((np.dstack([norm01(noise(n, 2.4, 27, 1, 20)), norm01(noise(n, 1.8, 28, 2, 60)), norm01(noise(n, .6, 29)), rng(30).random((n, n))]) * 255).astype('u1')).save(f'{OUT}/noise.png')
# ---- bladkaarten: 4x4 vakken van 512 ----
ALL = [asphalt, grass, soil, sand, forest, klinkers, concrete, brick, tiles, water, misc]
if __name__ == '__main__':
    for f in ALL:
        if len(sys.argv) < 2 or f.__name__ in sys.argv[1:]: f()

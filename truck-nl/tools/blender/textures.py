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
def bark():
    n = 512; a = noise(n, 1.6, 23); f = np.fft.fftfreq(n) * n; kx, ky = np.meshgrid(f, f); k = np.hypot(kx, ky * 4.5); k[0, 0] = 1; h = np.fft.ifft2(np.fft.fft2(rng(24).standard_normal((n, n))) * k ** -1.05).real; h = norm01(np.abs(h / h.std())); c = mix((.16, .13, .10), (.44, .39, .32), h) * (1 + .08 * a)[..., None]; save('bark', c, h, .95, 4.)
def water():
    """normaalkaart voor golfjes"""
    n = 512; h = noise(n, 2.6, 25, 3, 90); h2 = noise(n, 2.2, 26, 8, 120); N = normal(norm01(h) + .35 * norm01(h2), 5.); Image.fromarray((np.dstack([N[..., 0] * .5 + .5, N[..., 1] * .5 + .5, norm01(h)]) * 255).astype('u1')).save(f'{OUT}/water_n.webp', quality=90)
def misc():
    """algemene ruis: r grof, g middel, b fijn, plus blauwe ruis-achtig in a"""
    n = 256; Image.fromarray((np.dstack([norm01(noise(n, 2.4, 27, 1, 20)), norm01(noise(n, 1.8, 28, 2, 60)), norm01(noise(n, .6, 29)), rng(30).random((n, n))]) * 255).astype('u1')).save(f'{OUT}/noise.png')
# ---- bladkaarten: 4x4 vakken van 512 ----
def leaf_atlas():
    S = 512; ss = 2; A = Image.new('RGBA', (S * 4, S * 4), (0, 0, 0, 0)); r = rng(31)
    def cell(fn):
        im = Image.new('RGBA', (S * ss, S * ss), (0, 0, 0, 0)); fn(ImageDraw.Draw(im), S * ss); return im.resize((S, S), Image.LANCZOS)
    def leaf(d, x, y, a, l, w, c, tip=.5):
        P = [(0, 0), (.25, .75), (tip, 1.), (.8, .55), (1, 0), (.8, -.55), (tip, -1.), (.25, -.75)]; ca, sa = math.cos(a), math.sin(a); Q = [(x + (p * l) * ca - (q * w) * sa, y + (p * l) * sa + (q * w) * ca) for p, q in P]; d.polygon(Q, fill=(*[int(max(0, min(255, v))) for v in c], 255)); m = tuple(int(max(0, min(255, v * 1.16))) for v in c); d.polygon([Q[0], *Q[1:5]], fill=(*m, 255))
    def cluster(cols, nl, l, w, spread=.40, tip=.5, twigs=9, droop=0.):
        def f(d, N):
            c = N / 2; tw = []
            for k in range(twigs):
                a = 2 * math.pi * k / twigs + r.uniform(-.3, .3); R = N * spread * r.uniform(.7, 1.05); e = (c + math.cos(a) * R, c + math.sin(a) * R + droop * N * .1); tw.append((a, R)); d.line([(c, c), e], fill=(70, 56, 40, 255), width=int(N * .006))
            for k in range(nl):
                a, R = tw[r.integers(twigs)]; t = r.uniform(.12, 1.05) ; x = c + math.cos(a) * R * t + r.normal(0, N * .035); y = c + math.sin(a) * R * t + r.normal(0, N * .035) + droop * N * .1 * t; q = k / nl; col = np.array(cols[r.integers(len(cols))]) * (.42 + .62 * q) * r.uniform(.85, 1.15); leaf(d, x, y, a + r.uniform(-1.2, 1.2), N * l * r.uniform(.75, 1.25), N * w * r.uniform(.8, 1.2), col, tip)
        return f
    def needles(cols, nn, l, twigs, flat=False):
        def f(d, N):
            c = N / 2
            for k in range(twigs):
                a = 2 * math.pi * k / twigs + r.uniform(-.2, .2) if not flat else (-math.pi / 2 + (k / max(1, twigs - 1) - .5) * 2.2); R = N * .42 * r.uniform(.75, 1.); x0, y0 = (c, c) if not flat else (c, N * .92); d.line([(x0, y0), (x0 + math.cos(a) * R * (2 if flat else 1), y0 + math.sin(a) * R * (2 if flat else 1))], fill=(74, 56, 38, 255), width=int(N * .008))
                for q in range(nn): t = r.uniform(.1, 1.); s = r.choice((-1, 1)); b = a + s * r.uniform(.5, 1.0); RR = R * (2 if flat else 1); x, y = x0 + math.cos(a) * RR * t, y0 + math.sin(a) * RR * t; L = N * l * r.uniform(.7, 1.2) * (1.1 - .5 * t); col = np.array(cols[r.integers(len(cols))]) * r.uniform(.6, 1.2); d.line([(x, y), (x + math.cos(b) * L, y + math.sin(b) * L)], fill=(*[int(min(255, v)) for v in col], 255), width=int(N * .0045))
        return f
    def blades(cols, nb, hh, wd, heads=None, lean=.25):
        def f(d, N):
            for k in range(nb):
                x = N * r.uniform(.08, .92); h = N * hh * r.uniform(.55, 1.) * (1 - .5 * abs(x / N - .5)); b = r.uniform(-lean, lean) * h; col = np.array(cols[r.integers(len(cols))]) * r.uniform(.65, 1.15); w = N * wd * r.uniform(.7, 1.2); P = [(x - w, N), (x - w * .6 + b * .35, N - h * .55), (x + b, N - h), (x + w * .6 + b * .35, N - h * .55), (x + w, N)]; d.polygon(P, fill=(*[int(min(255, v)) for v in col], 255))
                if heads and r.random() < heads[2]: hw = N * heads[1]; hx, hy = x + b, N - h; d.ellipse([hx - hw, hy - hw * heads[3], hx + hw, hy + hw * heads[3]], fill=(*heads[0], 255))
        return f
    def parsley(d, N): # fluitenkruid
        for k in range(9):
            x = N * r.uniform(.15, .85); h = N * r.uniform(.55, .9); b = r.uniform(-.1, .1) * N; d.line([(x, N), (x + b, N - h)], fill=(96, 122, 60, 255), width=int(N * .006))
            for q in range(9):
                a = -math.pi / 2 + (q / 8 - .5) * 2.0; R = N * .085; e = (x + b + math.cos(a) * R, N - h + math.sin(a) * R * .7); d.line([(x + b, N - h), e], fill=(110, 134, 72, 255), width=int(N * .003))
                for z in range(8): u, v = r.normal(0, N * .011, 2); s = N * .0055; d.ellipse([e[0] + u - s, e[1] + v - s, e[0] + u + s, e[1] + v + s], fill=(236, 238, 226, 255))
    oak = [(70, 98, 34), (84, 112, 40), (60, 86, 30), (98, 122, 48)]; pop = [(92, 118, 48), (108, 132, 58), (78, 104, 42), (128, 146, 78)]; bir = [(104, 128, 50), (120, 142, 60), (90, 114, 44)]; wil = [(120, 138, 84), (138, 154, 100), (100, 120, 70)]
    pin = [(58, 82, 48), (70, 96, 56), (48, 70, 42)]; spr = [(40, 66, 40), (52, 80, 48), (34, 56, 36)]; gr = [(104, 128, 50), (122, 142, 60), (88, 112, 44), (146, 148, 84)]
    C = [cluster(oak, 520, .062, .026), cluster(oak, 420, .070, .030, .42), cluster(pop, 620, .050, .024, .41, .35), cluster(bir, 560, .042, .018, .42, .4), cluster(wil, 620, .085, .010, .42, .5, 11, .9), needles(pin, 170, .085, 15), needles(spr, 260, .060, 9, True), cluster([(62, 88, 36), (74, 102, 42), (54, 78, 32)], 700, .040, .018, .44, .5, 14),
         blades(gr, 150, .92, .0055, None, .3), blades(gr + [(168, 160, 104)], 110, .95, .004, ((150, 128, 84), .006, .55, 3.), .25), parsley, blades([(150, 142, 86), (170, 160, 104), (128, 132, 70), (108, 124, 58)], 95, .97, .0052, ((120, 92, 70), .010, .6, 3.6), .16),
         blades([(196, 172, 92), (212, 188, 108), (178, 156, 80)], 150, .85, .004, ((214, 186, 104), .007, .9, 3.2), .12), cluster([(84, 118, 48), (100, 134, 56), (70, 100, 40)], 260, .12, .030, .40, .5, 13), blades([(96, 128, 56), (110, 144, 64)], 70, .75, .007, ((206, 60, 52), .020, .9, 1.25), .08), cluster([(122, 86, 52), (104, 72, 46), (140, 104, 64), (150, 100, 130)], 600, .022, .010, .42, .5, 16)]
    for k, f in enumerate(C): A.paste(cell(f), ((k % 4) * S, (k // 4) * S))
    a = np.asarray(A, 'f4'); al = a[..., 3:] / 255; rgb = a[..., :3]                       # kleur onder transparante rand doortrekken tegen donkere randjes
    for k in range(16):
        y, x = (k // 4) * S, (k % 4) * S; t = rgb[y:y + S, x:x + S]; q = al[y:y + S, x:x + S]; mean = (t * q).sum((0, 1)) / q.sum(); bl = np.asarray(Image.fromarray(np.uint8(np.clip(np.where(q > .5, t, mean), 0, 255))).filter(ImageFilter.GaussianBlur(6)), 'f4'); rgb[y:y + S, x:x + S] = np.where(q > .35, t, bl)
    Image.fromarray(np.uint8(np.dstack([rgb, a[..., 3]]))).save(f'{OUT}/leaves.webp', quality=86, method=5, alpha_quality=90); print('leaves', os.path.getsize(f'{OUT}/leaves.webp') // 1000, 'kB', flush=True)
ALL = [asphalt, grass, soil, sand, forest, klinkers, concrete, brick, tiles, bark, water, misc, leaf_atlas]
if __name__ == '__main__':
    for f in ALL:
        if len(sys.argv) < 2 or f.__name__ in sys.argv[1:]: f()

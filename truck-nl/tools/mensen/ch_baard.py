"""Baarden netjes maken: losse vlekjes weg. De volle baard komt uit twee andere (kaaklijn en haar van b5, snor en kin van b2); de stoppels
en de korte baard worden haartje voor haartje getekend binnen de omtrek van de volle baard.

  python ch_baard.py <map met ruwe b?_k.webp en b?_n.webp> <map uit>"""
import sys, os, shutil, numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import binary_closing, binary_fill_holes, distance_transform_edt, gaussian_filter, label
from haarlijn import schijf, stap, strepen
lees = lambda f: np.asarray(Image.open(f).convert('RGBA'), 'f4') / 255
def schrijf(f, v, a): b = lambda x: (np.clip(x, 0, 1) * 255 + .5).astype('u1'); Image.fromarray(np.dstack([b(v)] * 3 + [b(a)])).save(f, quality=80, method=5, exact=True, alpha_quality=88)

def schoon(a):
    """vlekjes op de wang zijn geen baard"""
    B = a.shape[1]; g, n = label(gaussian_filter(a, 2) > .12); weg = np.zeros(n + 1, bool)
    for k in range(1, n + 1):
        ys, xs = np.nonzero(g == k); weg[k] = len(ys) < 2600 and abs(xs.mean() / B - .5) > .22
    return a * (1 - gaussian_filter(binary_dik(weg[g], 6).astype('f4'), 2))
binary_dik = lambda m, r: distance_transform_edt(~m) <= r

def vol(b5, b2):
    H, B = b5.shape[:2]; a5, a2 = b5[..., 3], b2[..., 3]; g, n = label(a5 > .5); k = np.bincount(g.ravel()); k[0] = 0; kaak = g == k.argmax(); kaak |= kaak[:, ::-1]; kaak = binary_fill_holes(distance_transform_edt(~kaak) <= 14); kaak = gaussian_filter((distance_transform_edt(np.pad(kaak, 20)) > 14)[20:-20, 20:-20].astype('f4'), 7) > .5; yy, xx = np.mgrid[0:H, 0:B] / B
    kaak = distance_transform_edt(np.pad(kaak, 4))[4:-4, 4:-4] > 15                                                       # iets korter bijgehouden dan b5
    ring = (a2 > .5) & (yy < .40); mond = binary_fill_holes(binary_closing(np.pad(ring, 9), schijf(8))[9:-9, 9:-9]) & ~ring; mond = distance_transform_edt(mond) > 5; ring = distance_transform_edt(~ring) <= 7
    M = np.pad(kaak | ring, 40); M = distance_transform_edt(~M) <= 26; M = (distance_transform_edt(M) > 26)[40:-40, 40:-40] & ~mond; M = gaussian_filter(M.astype('f4'), 3) > .5
    d = distance_transform_edt(M) - distance_transform_edt(~M); x, y = (xx - .5) * 1.1, np.full_like(xx, .75); q = np.hypot(x, y); rng = np.random.default_rng(3); s = strepen(rng.random((H, B)).astype('f4'), (x / q).astype('f4'), (y / q).astype('f4'), 8); w = gaussian_filter(rng.random((H, B)).astype('f4'), 9); w = (w - w.mean()) / w.std()
    r = np.clip((d + 5) / 22, 0, 1); r = np.clip(r + .10 * w * (r > 0) * (r < 1), 0, 1); A = np.clip(((r * 1.5 - .25) - s) * 3 + .5, 0, 1); A = np.where(r >= 1, 1, np.where(r <= 0, 0, np.maximum(A, .5 * r))); A *= .84 + .16 * stap(.15, .5, 1 - s + .25 * r)
    w5, w2 = stap(.85, .98, a5), stap(.85, .98, a2) * ring; v5, v2 = b5[..., 0], b2[..., 0]; ok = (w5 > .5) | (w2 > .5); v = np.where(w5 >= w2, v5, v2); i = distance_transform_edt(~ok, return_distances=False, return_indices=True); v = v[i[0], i[1]]; v = np.where(ok, v, np.clip(v * .6 + (.40 + .20 * s) * .4, .3, .7)); return v, A, w5, d

def haartjes(d, n, lang, dik, rand, kracht, zaad):
    """losse haartjes binnen de baard: d = afstand tot de rand (beeldpunten), lang = (kort, lang), rand = breedte waarover het haar dunner wordt"""
    H, B = d.shape; K = 3; rng = np.random.default_rng(zaad); im = Image.new('L', (B * K, H * K)); t = ImageDraw.Draw(im); wolk = gaussian_filter(rng.random((H, B)).astype('f4'), 16); wolk = (wolk - wolk.mean()) / wolk.std(); kans = np.clip((d + 4) / rand, 0, 1) ** 1.3 * np.clip(1 + .22 * wolk, .4, 1.3)
    ys, xs = np.nonzero(kans > .02); k = rng.choice(len(ys), n, p=(kans[ys, xs] / kans[ys, xs].sum())); y, x = ys[k] + rng.random(n), xs[k] + rng.random(n); u, v = (x / B - .5) * 1.1, np.where(y / B < .20, .30, .75); h = np.arctan2(v, u) + rng.normal(0, .34, n); L = rng.uniform(*lang, n); g = (255 * rng.uniform(*kracht, n)).astype(int); D = rng.uniform(dik * .75, dik * 1.25, n) * K
    for q in np.argsort(g): t.line([(x[q] * K, y[q] * K), ((x[q] + np.cos(h[q]) * L[q]) * K, (y[q] + np.sin(h[q]) * L[q]) * K)], fill=int(g[q]), width=max(1, round(D[q])))
    return np.asarray(im.resize((B, H), Image.BOX), 'f4') / 255, np.clip(kans, 0, 1)

if __name__ == '__main__':
    VAN, NAAR = sys.argv[1:3]; R = {f'b{i}': lees(f'{VAN}/b{i}_k.webp') for i in range(1, 8)}
    for id, b in R.items():
        if id not in ('b1', 'b3', 'b4'): schrijf(f'{NAAR}/{id}_k.webp', b[..., 0], schoon(b[..., 3])); shutil.copy(f'{VAN}/{id}_n.webp', NAAR)
    v, A, w5, d = vol(R['b5'], R['b2']); schrijf(f'{NAAR}/b4_k.webp', v, A); N5, N2 = (np.asarray(Image.open(f'{VAN}/{i}_n.webp').convert('RGB'), 'f4') for i in ('b5', 'b2')); w = np.asarray(Image.fromarray((w5 * 255).astype('u1')).resize(N5.shape[1::-1])) / 255; w = gaussian_filter(w, 3)[..., None]
    Image.fromarray((N5 * w + N2 * (1 - w) + .5).clip(0, 255).astype('u1')).save(f'{NAAR}/b4_n.webp', quality=88, method=5); shutil.copy(f'{NAAR}/b4_n.webp', f'{NAAR}/b3_n.webp'); Image.new('RGB', N5.shape[1::-1], (128, 128, 255)).save(f'{NAAR}/b1_n.webp', quality=88)
    h, k = haartjes(d + 16, 15000, (2.2, 4.6), 1.25, 46, (.55, 1), 5); schrijf(f'{NAAR}/b1_k.webp', np.full_like(h, .46), np.clip(h * .80 + .17 * gaussian_filter(k, 7), 0, .9)); print('stoppels', h.mean())
    h, k = haartjes(d + 4, 46000, (7, 13), 1.5, 34, (.6, 1), 7); g = gaussian_filter(k, 3); schrijf(f'{NAAR}/b3_k.webp', np.clip(v * .5 + .20 + .16 * h, .3, .72), np.clip(h * .66 + .54 * g ** 1.5, 0, .95)); print('kort', h.mean())

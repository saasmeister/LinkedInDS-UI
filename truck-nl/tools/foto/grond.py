"""Ondergrond uit echte foto-scans (ambientCG, CC0): kleur + schaduw in kiertjes, en normaal + ruwheid.
Gebruik: python -I grond.py <map met uitgepakte scans> <doelmap>      Elke scan in een eigen map, 1K-JPG."""
import sys, os, glob, numpy as np
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
from scipy.ndimage import gaussian_filter
# volgorde = laagnummer in src/materials.js; vlak = grote licht-donkerverschillen eruit, dan zie je geen herhaling
LAAG = [('zoab', 'Asphalt015', 1), ('asfalt', 'Asphalt023S', 1), ('beton', 'Concrete034', .8), ('klinker', 'PavingStones118', .5), ('steen', 'PavingStones109', .5), ('tegel', 'PavingStones112', .6), ('gras', 'Grass004', 1), ('kaal', 'Ground003', .7), ('weide', 'Grass001', 1), ('aarde', 'Ground103', .9),
        ('grind', 'Gravel035', .9), ('blad', 'Ground023', .7), ('naald', 'Ground082S', .9), ('zand', 'Ground079S', 1), ('grasbeton', 'PavingStones053', .6), ('akker', 'Ground106', .5)]
bron, doel = sys.argv[1:3]; os.makedirs(doel, exist_ok=True); N = 1024
def lees(m, s, mode): f = glob.glob(f'{bron}/{m}/*_{s}.jpg'); return np.asarray(Image.open(f[0]).convert(mode).resize((N, N), Image.LANCZOS), 'f4') / 255 if f else None
def een(q):
    n, m, vlak = q; c = lees(m, 'Color', 'RGB') ** 2.2; ao = lees(m, 'AmbientOcclusion', 'L'); r = lees(m, 'Roughness', 'L'); no = lees(m, 'NormalGL', 'RGB')
    lum = gaussian_filter(c.mean(2), 90, mode='wrap'); c *= (lum.mean() / lum)[..., None] ** vlak; gem = c.mean((0, 1)); c = np.clip(c, 0, 1) ** (1 / 2.2); ao = np.ones((N, N), 'f4') if ao is None else ao
    a = Image.fromarray((np.dstack([c, ao]) * 255 + .5).astype('u1'), 'RGBA'); a.save(f'{doel}/{n}_c.webp', quality=80, alpha_quality=70, method=6, exact=True)
    b = Image.fromarray((np.dstack([no[..., :2], r]) * 255 + .5).astype('u1'), 'RGB'); b.save(f'{doel}/{n}_n.webp', quality=88, method=6, use_sharp_yuv=True)
    return n, os.path.getsize(f'{doel}/{n}_c.webp') // 1024, os.path.getsize(f'{doel}/{n}_n.webp') // 1024, 'gemiddelde kleur', gem.round(3), 'ruw', round(float(r.mean()), 2)
with ThreadPoolExecutor(4) as p:
    for r in p.map(een, LAAG): print(*r, flush=True)

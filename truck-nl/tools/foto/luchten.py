# Maakt van 360-gradenfoto's van de lucht (ambientCG, CC0, de B-versie zonder grond) de luchten van het spel.
# Alleen de bovenste helft, zon op het midden, strooilicht genormaliseerd op 1, opgeslagen als x/(1+x) met sRGB-kromme.
#   python luchten.py <map met uitgepakte EXR-bestanden> <uitvoermap> [breedte]
import OpenEXR, numpy as np, sys, os, glob, json
from PIL import Image
SOORT = {  # weersoort: (foto, ...) ; 'd' = schemer, zon net onder de horizon
 'helder': ['DaySkyHDRI066B', 'DaySkyHDRI055B', 'DaySkyHDRI050B', 'DaySkyHDRI022B', 'DaySkyHDRI069B', 'MorningSkyHDRI002B', 'EveningSkyHDRI003B', 'EveningSkyHDRI009B', 'd:MorningSkyHDRI014B'],
 'halfbewolkt': ['DaySkyHDRI065B', 'DaySkyHDRI027B', 'DaySkyHDRI006B', 'DaySkyHDRI070B', 'DaySkyHDRI063B', 'DaySkyHDRI012B', 'EveningSkyHDRI048B', 'EveningSkyHDRI037B', 'd:EveningSkyHDRI046B'],
 'bewolkt': ['DaySkyHDRI003B', 'DaySkyHDRI021B', 'DaySkyHDRI036B', 'EveningSkyHDRI024B', 'd:DaySkyHDRI020B'],
 'motregen': ['DaySkyHDRI021B', 'd:DaySkyHDRI020B'], 'regen': ['DaySkyHDRI068B', 'd:DaySkyHDRI020B'], 'onweer': ['DaySkyHDRI061B', 'd:DaySkyHDRI014B'], 'mist': ['DaySkyHDRI013B'],
}
VAST = {'DaySkyHDRI068B': (.5, 40), 'DaySkyHDRI061B': (.5, 40), 'DaySkyHDRI020B': (.5, 20), 'DaySkyHDRI014B': (.5, 17), 'DaySkyHDRI013B': (.5, 40), 'EveningSkyHDRI009B': (.5, 3), 'EveningSkyHDRI037B': (.5, 3), 'EveningSkyHDRI024B': (.5, 6)}  # geen duidelijke zon of achter de wolken

def lees(f):
    with OpenEXR.File(f, separate_channels=True) as e:
        c = e.channels(); k = {x.split('.')[-1]: x for x in c}; return np.stack([np.asarray(c[k[q]].pixels, 'f4') for q in 'RGB'], -1)

def een(n, bron, uit, B):
    f = glob.glob(f'{bron}/{n}/*_HDR.exr'); a = lees(f[0]); W = a.shape[1]; h = a.shape[0] // 2; a = np.maximum(a[:h], 0); lum = np.array([.2126, .7152, .0722], 'f4'); L = a @ lum
    el = (1 - (np.arange(h) + .5) / h) * 90; m = L > L.max() * .5; yy, xx = np.nonzero(m); w = L[m]; an = (xx + .5) / W * 2 * np.pi; az = float(np.arctan2((w * np.sin(an)).sum(), (w * np.cos(an)).sum()) % (2 * np.pi) / (2 * np.pi)); e = float((el[yy] * w).sum() / w.sum())
    if n in VAST: az, e = VAST[n]
    a = np.roll(a, int(round((.5 - az) * W)), 1)
    # onderste rij: de fotobewerking laat daar soms een naad na; iets omhoog kopieren
    g = max(2, h // 700); a[-g:] = a[-g - 1]
    dO = (np.cos(np.radians(el)) * np.sin(np.radians(el)) * np.pi / 2 / h * 2 * np.pi / W).astype('f4')[:, None]
    k = 1.
    for _ in range(8): x = np.minimum(a * k, 40); k *= 1 / float(((x @ lum) * dO).sum())  # strooilicht op een vlak = 1, met de zon afgetopt
    x = np.minimum(a * k, 40).astype('f4'); ho = x[-int(h * .05):].mean((0, 1)); br = float((x @ lum * dO).sum())
    # verkleinen in lineair licht
    if W != B: q = W // B; x = x.reshape(h // q, q, B, q, 3).mean((1, 3))
    x = x * 2.2  # gemiddelde lucht rond .7: daar is de opslag het fijnst
    u = x / (1 + x); s = np.where(u <= .0031308, u * 12.92, 1.055 * np.power(np.maximum(u, 1e-9), 1 / 2.4) - .055) * 255
    r = np.random.default_rng(1); s = s + (r.random(s.shape[:2])[..., None] - .5) * .9; Image.fromarray(np.clip(s + .5, 0, 255).astype('u1')).save(f'{uit}/{n}.webp', quality=94, method=4)
    return dict(el=round(e, 1), hor=[round(float(v), 3) for v in ho])

if __name__ == '__main__':
    from concurrent.futures import ProcessPoolExecutor
    bron, uit = sys.argv[1:3]; B = int(sys.argv[3]) if len(sys.argv) > 3 else 8192; os.makedirs(uit, exist_ok=True); alles = sorted({n.split(':')[-1] for v in SOORT.values() for n in v}); info = {}
    with ProcessPoolExecutor(3) as p:
        for n, i in zip(alles, p.map(een, alles, [bron] * len(alles), [uit] * len(alles), [B] * len(alles))): info[n] = i; print(n, i, round(os.path.getsize(f'{uit}/{n}.webp') / 1e6, 2), 'MB', flush=True)
    json.dump({'soort': SOORT, 'foto': info}, open(f'{uit}/luchten.json', 'w'), separators=(',', ':'))

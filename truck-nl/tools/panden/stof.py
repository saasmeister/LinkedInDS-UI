"""Muren en daken als lagen van 1024 bij 1024 voor het spel.

Stucwerk, hout, beton en riet komen uit scans (ambientCG en Poly Haven, CC0). Baksteen en dakpannen rekent het spel zelf uit, steen voor steen (src/gevel.js).
Gebruik: python -I stof.py <map met scans, elke scan in een eigen map> <doelmap>"""
import sys, os, glob, json, numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
N = 1024
lin = lambda a: np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4)
srgb = lambda a: np.where(a <= .0031308, a * 12.92, 1.055 * np.clip(a, 1e-6, 1) ** (1 / 2.4) - .055)
# naam: (scan, breedte in m (0 = afleiden uit de delen), hoeveel licht-donker eruit, eigen kleur, bijsturen van de kleur)
SCAN = {'stuc': ('PaintedPlaster017', 3., 1, .3, (1, 1, 1)), 'hout': ('WoodSiding009', 0, .6, .2, (1, 1, 1)), 'beton': ('Concrete034', 4., .9, .6, (1, 1, 1)), 'riet': ('reed_roof_04', 2.5, .9, .8, (1, 1, 1))}
VOLG = ['stuc', 'hout', 'beton', 'riet']

def lees(bron, m, *w, mode='RGB'):
    f = [q for q in sorted(glob.glob(f'{bron}/{m}/*')) if any(x in q for x in w)]
    return np.asarray(Image.open(f[0]).convert(mode), 'f4') / 255 if f else None
def lagen(c):
    """aantal houten delen in de hoogte: het sterkste ritme in de gemiddelde helderheid per beeldrij"""
    r = c.mean(2); r = r.mean(1) - gaussian_filter(r.mean(1), len(r) / 14, mode='wrap'); f = np.abs(np.fft.rfft(r)); return int(np.argmax(f[6:64]) + 6), f[6:64].max() / np.median(f[6:64])
def maat(a, w, h): return np.dstack([np.asarray(Image.fromarray(a[..., k]).resize((w, h), Image.LANCZOS)) for k in range(a.shape[2])]) if a.ndim == 3 else np.asarray(Image.fromarray(a).resize((w, h), Image.LANCZOS))
def bewaar(uit, n, c, ao, no, r):
    """c = lineaire kleur, ao, no = normaal (xyz), r = ruwheid"""
    Image.fromarray((np.dstack([srgb(np.clip(c, 0, 1)), np.clip(ao, 0, 1)]) * 255 + .5).astype('u1'), 'RGBA').save(f'{uit}/{n}_c.webp', quality=82, alpha_quality=70, method=6, exact=True)
    M = N // 2; no = maat(no.astype('f4'), M, M); no /= np.linalg.norm(no, axis=2, keepdims=True); Image.fromarray((np.dstack([no[..., :2] * .5 + .5, np.clip(maat(r.astype('f4'), M, M), 0, 1)]) * 255 + .5).astype('u1'), 'RGB').save(f'{uit}/{n}_n.webp', quality=88, method=6)
    return os.path.getsize(f'{uit}/{n}_c.webp') // 1024, os.path.getsize(f'{uit}/{n}_n.webp') // 1024, 'kleur', np.round(c.mean((0, 1)), 3).tolist()

def scan(bron, uit, n):
    m, br, vlak, eigen, st = SCAN[n]; c = lees(bron, m, '_Color', '_diff'); no = lees(bron, m, '_NormalGL', '_nor_gl') * 2 - 1; ao = lees(bron, m, '_AmbientOcclusion', '_ao', mode='L'); r = lees(bron, m, '_Roughness', '_rough', mode='L')
    if n == 'riet': # de nok bovenaan eraf en naadloos maken door de boven- en onderkant in elkaar over te laten lopen
        def knip(a): h = a.shape[0]; a = a[int(h * .16):int(h * .96)]; k = int(len(a) * .14); w = np.linspace(0, 1, k).reshape((-1,) + (1,) * (a.ndim - 1)); b = a[k:].copy(); b[-k:] = a[-k:] * (1 - w) + a[:k] * w; return b.astype('f4')
        c, no, ao, r = map(knip, (c, no, ao, r))
    H, W = c.shape[:2]; extra = ''
    if n == 'hout': k, z = lagen(c); hm = k * .145; bm = hm * W / H; extra = f'{k} delen (duidelijkheid {z:.0f})'
    else: bm = br; hm = br * H / W
    c = lin(maat(c, N, N)); no = maat(no, N, N); r = maat(r, N, N) if r is not None else np.full((N, N), .85, 'f4'); ao = maat(ao, N, N) if ao is not None else np.ones((N, N), 'f4')
    l = gaussian_filter(c.mean(2), 80, mode='wrap'); c = c * ((l.mean() / l)[..., None] ** vlak); g = c @ np.array([.3, .59, .11], 'f4'); gm = c.mean((0, 1)) / max(1e-6, float(g.mean())); c = g[..., None] * (1 - eigen) * gm + c * eigen; c *= np.array(st, 'f4')
    if n in ('stuc', 'hout', 'beton'): c = c / c.mean((0, 1)) * .5       # neutraal: de kleur komt per huis uit het spel
    return bewaar(uit, n, c, ao, no, r) + (extra,), (round(bm, 3), round(hm, 3))

if __name__ == '__main__':
    bron, uit = sys.argv[1:3]; os.makedirs(uit, exist_ok=True); wat = sys.argv[3:] or VOLG; M = {}
    for n in wat: q, M[n] = scan(bron, uit, n); print(n, *q, 'maat', M[n], flush=True)
    print(json.dumps(M))

"""Schors van echte boomstammen (scans van ambientCG en Poly Haven, CC0) als lagen van 512 bij 512 voor het spel.
schors.py <uitmap>"""
import os, sys
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import blad as B
# naam: scan, gemiddelde kleur buiten (lineair), hoeveel van de eigen kleur blijft, ruwheid
L = {'linde': ('Bark004', (.135, .122, .098), .7), 'esdoorn': ('Bark003', (.150, .138, .112), .6), 'eik': ('Bark001', (.112, .100, .080), .8), 'populier': ('Bark007', (.175, .168, .138), .6), 'den': ('pine_bark', (.175, .108, .066), .9), 'spar': ('Bark014', (.120, .088, .066), .8), 'wilg': ('bark_willow', (.128, .116, .090), .8)}


def maak(n, uit):
    s, kl, eigen = L[n]; D = f'{B.SCAN}/{s}/'; F = sorted(os.listdir(D)); z = lambda *w: next((D + f for q in w for f in F if q in f), None); c = Image.open(z('_Color', '_diff')).convert('RGB'); N = Image.open(z('_NormalGL', '_nor_gl')).convert('RGB'); R = z('_Roughness', '_rough'); A = z('_AmbientOcclusion', '_ao')
    m = (512, 512); C = B.lin(np.asarray(c.resize(m, Image.LANCZOS), 'f4') / 255); g = C.mean((0, 1)); q = C / g; l = q @ np.array([.3, .59, .11], 'f4'); q = l[..., None] + (q - l[..., None]) * eigen; C = np.clip(q * np.array(kl, 'f4'), 0, 1); n3 = np.asarray(N.resize(m, Image.LANCZOS), 'f4') / 255; r = np.asarray(Image.open(R).convert('L').resize(m, Image.LANCZOS), 'f4') / 255 if R else np.full((512, 512), .85, 'f4'); a = np.asarray(Image.open(A).convert('L').resize(m, Image.LANCZOS), 'f4') / 255 if A else np.ones((512, 512), 'f4')
    if not A: a = np.clip(.55 + .45 * l / np.quantile(l, .7), 0, 1)
    Image.fromarray(np.uint8(np.dstack([B.srgb(C), a]) * 255 + .5)).save(f'{uit}/schors_{n}_c.webp', quality=80, alpha_quality=70, method=6, exact=True); Image.fromarray(np.uint8(np.dstack([n3[..., :2], np.clip(r, .5, 1)]) * 255 + .5)).save(f'{uit}/schors_{n}_n.webp', quality=86, method=6); print(n, s, [os.path.getsize(f'{uit}/schors_{n}_{k}.webp') // 1024 for k in 'cn'])


if __name__ == '__main__':
    for n in L: maak(n, sys.argv[1])

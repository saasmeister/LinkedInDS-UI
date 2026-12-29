"""Oppervlakken van het interieur uit foto-scans van ambientCG (CC0): leer, soft-touch kunststof, stof en rubber.
Gebruik: python cabine.py <map met uitgepakte 1K-JPG-scans>  ->  public/assets/int/korrel.webp (512 breed, zes lagen onder elkaar)
Per laag: rood en groen = helling van het oppervlak, blauw = verschil in ruwheid, alfa = verschil in kleur (allemaal rond het midden)."""
import os, sys, numpy as np
from PIL import Image
LAGEN = ['Leather031', 'Leather027', 'Plastic004', 'Fabric030', 'Rubber004', 'Fabric061']; N = 512
def lees(m, n, s, mode='RGB'): return np.asarray(Image.open(f'{m}/{n}/{n}_1K-JPG_{s}.jpg').convert(mode).resize((N, N), Image.LANCZOS), float) / 255
def main():
    bron = sys.argv[1]; uit = []
    for n in LAGEN:
        a = lees(bron, n, 'NormalGL')[..., :2] * 2 - 1; a -= a.mean((0, 1)); k = .16 / max(a.std(), 1e-3); a = np.clip(a * k * .5 + .5, 0, 1)      # elke laag even diep; de diepte komt later per materiaal
        r = lees(bron, n, 'Roughness', 'L'); r = np.clip(.5 + (r - r.mean()) * .5 / max(r.std() * 3, .05), 0, 1); c = lees(bron, n, 'Color') ** 2.2; l = c @ [.3, .59, .11]; l = np.clip(l / l.mean() * .5, 0, 1); uit.append(np.dstack([a, r, l])); print(n, 'diepte', round(1 / k, 2))
    p = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/assets/int/korrel.webp'); Image.fromarray(np.round(np.concatenate(uit) * 255).astype('u1'), 'RGBA').save(p, quality=90, method=6, exact=True); print(os.path.getsize(p) // 1000, 'kB')
if __name__ == '__main__': main()

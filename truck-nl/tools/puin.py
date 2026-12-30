"""Textuur voor puin: uit de scan 'concrete_debris' van Poly Haven (CC0).
puin.py <map met de scan op 2k> <uitmap>     schrijft puin_c.webp (kleur) en puin_n.webp (richting x en y, hoogte in blauw), 512 x 512, tegel van 2 m"""
import sys, os
import numpy as np
from PIL import Image
bron, uit = sys.argv[1:3]
lees = lambda s: Image.open(f'{bron}/concrete_debris_{s}_2k.png')
klein = lambda im: im.resize((512, 512), Image.LANCZOS)
kleur = np.asarray(klein(lees('diff').convert('RGB')), 'f4') / 255
ao = np.asarray(klein(lees('ao').convert('L')), 'f4') / 255
h = np.asarray(lees('disp'), 'f4'); h = h if h.ndim == 2 else h[..., 0]; h = np.asarray(Image.fromarray(h).resize((512, 512), Image.LANCZOS)); a, b = np.percentile(h, (2, 99.5)); h = np.clip((h - a) / (b - a), 0, 1)
n = np.asarray(klein(lees('nor_gl').convert('RGB')), 'f4') / 255
kleur = np.clip(kleur * (.55 + .45 * ao[..., None]), 0, 1)
Image.fromarray(np.uint8(kleur * 255 + .5)).save(f'{uit}/puin_c.webp', quality=82, method=6)
Image.fromarray(np.uint8(np.dstack([n[..., 0], n[..., 1], h]) * 255 + .5)).save(f'{uit}/puin_n.webp', quality=86, method=6)
print({f: os.path.getsize(f'{uit}/{f}') for f in ('puin_c.webp', 'puin_n.webp')}, 'kleur', kleur.reshape(-1, 3).mean(0).round(3), 'hoogte', h.mean().round(2))

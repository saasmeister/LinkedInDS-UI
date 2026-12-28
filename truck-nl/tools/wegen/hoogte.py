"""Hoogtekaart (AHN, 5 m) als een groot raster in cm: dtm5.i2 (grond) en dsm5.i2 (met bruggen, bomen en gebouwen). 0 = onbekend (echte 0 cm staat er als 1 cm)."""
import os, sys, glob, numpy as np
from multiprocessing import Pool
from bron import TMP, SRC
X0, Y1, W, H, C = 0, 625000, 56000, 63750, 5
def pad(s): return f'{TMP}{s}5.i2'
def open_(s, mode='r'): return np.memmap(pad(s), 'i2', mode, shape=(H, W))
def _een(a):
    import rasterio
    s, f = a; z = np.memmap(pad(s), 'i2', 'r+', shape=(H, W)); q = os.path.basename(f)[:-4]
    with rasterio.open(f"zip://{f}!{'M5' if s == 'dtm' else 'R5'}_{q}.TIF") as d:
        v = d.read(1); c = int(round((d.transform.c - X0) / C)); r = int(round((Y1 - d.transform.f) / C)); i = np.where(np.abs(v) < 400, np.rint(np.clip(v, -320, 326) * 100), 0).astype('i2'); i[(i == 0) & (np.abs(v) < 400)] = 1; r0, c0 = max(0, -r), max(0, -c); i = i[r0:H - r, c0:W - c]; o = z[r + r0:r + r0 + i.shape[0], c + c0:c + c0 + i.shape[1]]; m = i != 0; o[m] = i[m]
    return m.mean()
def maak(s):
    if not os.path.exists(pad(s)):
        z = np.memmap(pad(s), 'i2', 'w+', shape=(H, W)); del z
    F = sorted(glob.glob(f'{SRC}/ahn/{s}/*.zip'))
    with Pool(2) as p: r = p.map(_een, [(s, f) for f in F], chunksize=8)
    print(s, len(F), 'bladen, gevuld', np.mean(r).round(3), flush=True)
if __name__ == '__main__': maak(sys.argv[1])

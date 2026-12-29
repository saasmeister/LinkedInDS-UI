"""Stap 2: waarvoor wordt een pand gebruikt? Uit de verblijfsobjecten van de BAG (Kadaster, CC0).

Leest het deel '9999VBO…zip' uit het BAG-extract en telt per pand de woningen en andere functies.
Gebruik: python gebruik.py <vbo.zip> <uit.npz> [aantal processen]"""
import sys, re, zipfile, time
import numpy as np
from multiprocessing import Pool
DOEL = ['woonfunctie', 'winkelfunctie', 'kantoorfunctie', 'industriefunctie', 'bijeenkomstfunctie', 'onderwijsfunctie', 'gezondheidszorgfunctie', 'sportfunctie', 'logiesfunctie', 'celfunctie', 'overige gebruiksfunctie']
NR = {d.encode(): i for i, d in enumerate(DOEL)}
blok = re.compile(rb'<Objecten:Verblijfsobject>(.*?)</Objecten:Verblijfsobject>', re.S); doel = re.compile(rb'<Objecten:gebruiksdoel>([^<]+)<'); opp = re.compile(rb'<Objecten:oppervlakte>(\d+)<'); pand = re.compile(rb'PandRef[^>]*>(\d{16})<')
def een(a):
    f, n = a; t = zipfile.ZipFile(f).read(n); P, D, O = [], [], []
    for m in blok.finditer(t):
        b = m.group(1)
        if b'eindGeldigheid>' in b or b'in gebruik' not in b: continue
        ds = 0
        for d in doel.findall(b): ds |= 1 << NR.get(d, 10)
        o = opp.search(b); o = min(int(o.group(1)), 65535) if o else 0
        for p in pand.findall(b): P.append(int(p)); D.append(ds); O.append(o)
    return np.array(P, 'i8'), np.array(D, 'u2'), np.array(O, 'i4')
if __name__ == '__main__':
    f = sys.argv[1]; L = [(f, i.filename) for i in zipfile.ZipFile(f).infolist() if i.filename.endswith('.xml')]; t0 = time.time(); R = []
    if len(sys.argv) > 4: L = L[:int(sys.argv[4])]
    with Pool(int(sys.argv[3]) if len(sys.argv) > 3 else 2) as p:
        for i, r in enumerate(p.imap_unordered(een, L)):
            R.append(r)
            if i % 100 == 0: print(i, '/', len(L), round(time.time() - t0), 's', flush=True)
    P, D, O = (np.concatenate([r[k] for r in R]) for k in range(3)); s = np.argsort(P, kind='stable'); P, D, O = P[s], D[s], O[s]; u, st = np.unique(P, return_index=True)
    tel = np.stack([np.add.reduceat(((D >> k) & 1).astype('i4'), st) for k in range(len(DOEL))], 1).clip(0, 65535).astype('u2'); np.savez_compressed(sys.argv[2], pand=u, tel=tel, opp=np.add.reduceat(O, st), n=np.diff(np.append(st, len(P)))); print('KLAAR', len(u), 'panden', len(P), 'objecten', dict(zip(DOEL, tel.sum(0).tolist())), round(time.time() - t0), flush=True)

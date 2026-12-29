"""Zoekt in het gebakken interieur de donkere binnenschil (romp in daf_in3.py) en losse stukken buiten de cabine.
De schil is er alleen om van binnenuit nergens door een kier te kijken; van buitenaf steekt hij door het dak en moet hij weg.
Gebruik: python schil.py [../../public/assets/int/daf_xf]   (licht.py roept dit ook aan)"""
import json, sys
import numpy as np

DONKER = 27


def breedte(z): return np.interp(z, [1.4, 1.8, 2.2, 2.6, 2.9, 3.1, 3.5, 3.7], [1.25, 1.25, 1.24, 1.226, 1.219, 1.239, 1.177, 1.10])


def reeksen(k):
    """lijst [begin, aantal, begin, aantal, ...] van de driehoeken waarvoor k waar is"""
    d = np.diff(np.concatenate([[0], k.astype(int), [0]])); a = np.nonzero(d == 1)[0]; b = np.nonzero(d == -1)[0]
    return np.column_stack([a, b - a]).ravel().tolist()


def buitenkant(pad):
    """driehoeken van de carrosserie met ruiten, uit het model van de truck"""
    H = json.load(open(pad + '.json')); b = open(pad + '.bin', 'rb').read(); V = []
    for k in H:
        for p in H[k]:
            if p['n'] not in ('body', 'bodyG'): continue
            P = np.frombuffer(b, '<f4', p['c'] * 3, p['p']).reshape(-1, 3) + np.array(p['loc'], 'f4'); I = np.frombuffer(b, '<u4' if p.get('i32') else '<u2', p['t'], p['ix']).reshape(-1, 3).astype(int); V.append(P[I])
    return np.concatenate(V)


def steekt_uit(P, V, nr=60):
    """voor elk punt: staat het buiten de carrosserie? Binnen raken bijna alle stralen opzij en omhoog blik of glas"""
    from embreex import rtcore_scene as rtcs
    from embreex.mesh_construction import TriangleMesh
    s = rtcs.EmbreeScene(); TriangleMesh(s, V.astype('f4')); i = np.arange(nr) + .5; y = -.15 + 1.15 * i / nr; r = np.sqrt(1 - y * y); f = i * 2.399963; D = np.column_stack([r * np.cos(f), y, r * np.sin(f)]).astype('f4'); n = np.zeros(len(P), 'i4')
    for d in D: n += s.run(P.astype('f4'), np.broadcast_to(d, P.shape).copy()) >= 0
    return n / nr


def schil_zoeken(pad):
    h = json.load(open(pad + '.json')); b = open(pad + '.bin', 'rb').read(); q = h['cabine']; n = q['n']
    m = np.frombuffer(b, 'u1', n * 4, q['c']).reshape(-1, 4)[:, 3]; p = np.frombuffer(b, '<f4', n * 3, q['p']).reshape(-1, 3); ix = np.frombuffer(b, '<u4', q['t'], q['ix']).reshape(-1, 3)
    x, z, y = p[:, 0], p[:, 1], -p[:, 2]; e = .004
    w = breedte(z) - .012; vz = np.interp(z, [1.4, 1.6, 2.0, 2.5, 2.9, 3.1, 3.4], [5.30, 5.28, 5.18, 5.06, 4.99, 4.98, 4.93]) - .015; dk = np.interp(y, [2.8, 3.2, 3.6, 4.0, 4.4, 4.8, 5.0], [3.655, 3.655, 3.685, 3.658, 3.57, 3.46, 3.39]) + .012
    zij = np.abs(np.abs(x) - w) < e; voor = np.abs(y - (vz - .0969 * x * x)) < e; dak = (z > dk - .06) & (z < dk + e); vloer = np.abs(z - 1.445) < e; achter = np.abs(y - 2.945) < e
    # elke driehoek van de schil ligt met al zijn punten op een van de vijf vlakken
    D = (m[ix] == DONKER).all(1); schil = D & np.any([v[ix].all(1) for v in (zij, voor, dak, vloer, achter)], axis=0)
    weg = (np.abs(p[ix][:, :, 0]).min(1) > 1.225) & (z[ix].max(1) < 1.6) & ~schil  # vloerbekleding die buiten de cabine doorloopt
    truck = pad.replace('int/', 't_'); f = steekt_uit(p, buitenkant(truck)); uit = (f < .80)[ix].any(1) & ~weg & ~schil; print('steekt door de buitenkant:', int(uit.sum()), 'driehoeken; verdeling', np.histogram(f, 10, (0, 1))[0].tolist())
    q['huid'] = reeksen(schil | uit); q['weg'] = reeksen(weg); json.dump(h, open(pad + '.json', 'w'), separators=(',', ':'))
    print('schil', int(schil.sum()), 'driehoeken in', len(q['huid']) // 2, 'reeksen; buiten de cabine', int(weg.sum()), 'in', len(q['weg']) // 2); return h


if __name__ == '__main__': schil_zoeken(sys.argv[1] if len(sys.argv) > 1 else '../../public/assets/int/daf_xf')

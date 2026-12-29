"""Takjes met echte (gescande) bladeren, van opzij en van boven bekeken: het plaatjesvel voor de bomen.

twijg.py proef <soort> <uit.png>      een soort bekijken
twijg.py vel <uitmap>                 het hele vel maken (groen_c.webp, groen_n.webp, groen.json)
"""
import json, os, sys, time
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import blad as B
from straal import Toneel, bol

HOUT = {'bruin': (.085, .066, .048), 'grijs': (.13, .12, .10), 'groen': (.075, .085, .035), 'rood': (.085, .05, .035)}
# kleur = hoe een blad er buiten van boven uitziet (lineair); l = lengte met steel (m); st = stand: w(issel) of t(egenover elkaar)
SOORT = {
    'eik':      dict(scan='LeafSet016', kleur=(.052, .080, .024), verz=.95, vlak=.05, l=.098, st='w', af=.027, tros=6, kaal=.35, hout='grijs', zij=12, hoek=54, los=30, buig=.5, vouw=.22),
    'linde':    dict(scan='LeafSet023', voet=(-1, 0), kleur=(.056, .090, .026), l=.080, st='w', af=.027, tros=2, kaal=.08, hout='bruin', zij=13, hoek=52, los=26, buig=.7, vouw=.18, hang=.35),
    'esdoorn':  dict(scan='LeafSet010', kleur=(.052, .084, .026), vlak=.03, l=.112, st='t', af=.062, tros=1, kaal=.30, hout='bruin', zij=6, hoek=50, los=28, buig=.6, vouw=.16, hang=.25),
    'iep':      dict(scan='LeafSet014', kleur=(.055, .088, .028), l=.068, st='w', af=.023, tros=2, kaal=.06, hout='bruin', zij=14, hoek=54, los=24, buig=.5, vouw=.22),
    'populier': dict(scan='LeafSet023', voet=(-1, 0), kleur=(.066, .096, .038), verz=.85, l=.076, st='w', af=.025, tros=3, kaal=.12, hout='grijs', zij=13, hoek=48, los=42, buig=.5, vouw=.14, hang=.75),
    'berk':     dict(scan='LeafSet014', kleur=(.066, .104, .032), l=.048, st='w', af=.0165, tros=2, kaal=.08, hout='rood', zij=17, hoek=42, los=36, buig=.5, vouw=.15, hang=.8, L=1.25),
    'wilg':     dict(scan='LeafSet013', kleur=(.078, .102, .048), verz=.8, contrast=.7, l=.085, st='w', af=.0155, tros=2, kaal=.04, hout='groen', zij=13, hoek=38, los=30, buig=.7, vouw=.10, hang=.3),
    'meidoorn': dict(scan='LeafSet005', weg=(0,), kleur=(.046, .076, .024), l=.046, st='w', af=.017, tros=3, kaal=.05, hout='grijs', zij=14, hoek=58, los=38, buig=.4, vouw=.2, L=.95),
    'hazelaar': dict(scan='LeafSet009', kleur=(.055, .088, .026), vlak=.04, l=.084, st='w', af=.030, tros=2, kaal=.08, hout='bruin', zij=12, hoek=54, los=30, buig=.5, vouw=.16, L=1.05),
    'beuk':     dict(scan='LeafSet014', kleur=(.050, .082, .026), l=.072, st='w', af=.024, tros=2, kaal=.05, hout='grijs', zij=15, hoek=50, los=20, buig=.4, vouw=.14, plat=.22, L=1.10),
    'braam':    dict(scan='LeafSet024', kleur=(.050, .078, .026), verz=.9, l=.062, st='w', af=.019, tros=4, kaal=.03, hout='rood', zij=12, hoek=56, los=36, buig=.5, vouw=.18, L=1.0, hang=.2),
    'den':      dict(scan='pine_tree_01', vakken=[(.036, .04, .212, .28, 0, 1), (.085, .27, .165, .445, 0, 1), (.648, .385, .702, .52, -1, 0), (.70, .345, .935, .52, -1, 0)], kleur=(.046, .062, .030), l=.27, naald=1, st='w', af=.085, tros=2, kaal=.30, hout='rood', zij=8, hoek=46, los=40, buig=.25, vouw=0., L=.95, plat=.6),
    'spar':     dict(scan='fir_tree_01', vakken=[(.19, .03, 1, .84, 0, 1)], kleur=(.026, .044, .018), l=.36, naald=1, st='t', af=.16, tros=1, kaal=.05, hout='bruin', zij=8, hoek=56, los=16, buig=.35, vouw=.12, L=1.25, plat=.12, hang=.15),
}


def buis(P, r0, r1, seg=6):
    """dun takje langs een lijn; U wijst naar een effen plaatje"""
    P = np.asarray(P, float); n = len(P); T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-9; V = []; q = np.cross(T, [.123, .2, .97]); q /= np.linalg.norm(q, axis=1, keepdims=True) + 1e-9; w = np.cross(T, q)
    a = np.arange(seg) / seg * 2 * np.pi; r = np.linspace(r0, r1, n)
    V = (P[:, None] + (q[:, None] * np.cos(a)[None, :, None] + w[:, None] * np.sin(a)[None, :, None]) * r[:, None, None]).reshape(-1, 3); F = []
    for i in range(n - 1):
        for j in range(seg): k = (j + 1) % seg; F += [[i * seg + j, i * seg + k, (i + 1) * seg + k], [i * seg + j, (i + 1) * seg + k, (i + 1) * seg + j]]
    return V, np.array(F), np.full((len(V), 2), 2.)


def norm(v): return v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-12)


def draai(as_, h):
    """draaimatrix om een as"""
    a = norm(np.asarray(as_, float)); K = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]]); return np.eye(3) + np.sin(h) * K + (1 - np.cos(h)) * K @ K


def scheut(o, d, L, rng, slap=.25, hang=0., n=9):
    """licht gebogen lijn vanaf o in richting d"""
    P = [np.asarray(o, float)]; d = norm(np.asarray(d, float)); k = (rng.normal(size=3) * slap) / n
    for i in range(n - 1): d = norm(d + k + rng.normal(size=3) * slap * .12 + np.array([0, 0, -hang / n])); P.append(P[-1] + d * L / (n - 1))
    return np.array(P)


def langs(P, t):
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); q = t * s[-1]; i = min(np.searchsorted(s, q, 'right') - 1, len(P) - 2); f = (q - s[i]) / (s[i + 1] - s[i] + 1e-9); return P[i] * (1 - f) + P[i + 1] * f, norm(P[i + 1] - P[i])


def takje(S, rng, L=1.15, plat=.45, diep=2):
    """alle scheuten van een takje: [(lijn, straal begin, straal eind, rang)]; groeit langs +y, bovenkant naar +z"""
    uit = []; hoek = np.radians(S['hoek'])
    def groei(o, d, l, rang, r):
        P = scheut(o, d, l, rng, .35 if rang else .16, S.get('hang', 0) * .3); uit.append((P, r, max(.0011, r * .3), rang))
        if rang >= diep or l < .14: return
        n = max(2, int(round(S['zij'] * S.get('vol', .70) * (l / L) ** .8))); kant = rng.integers(2) * 2 - 1; t0 = .07 if rang == 0 else .18
        for i in range(n):
            t = t0 + (.93 - t0) * (i + rng.uniform(.0, 1.)) / n; p, q = langs(P, t); ks = [1, -1] if S['st'] == 't' else [kant * (1 if i % 2 else -1)]
            for k in ks:
                h = hoek * rng.uniform(.75, 1.2); z = norm(np.cross(q, [0, 0, 1.])) * k; b = norm(q * np.cos(h) + z * np.sin(h) + np.array([0, 0, rng.normal() * S.get('plat', plat)])); groei(p, b, l * (S.get('zl', .56) - .36 * t) * rng.choice([.45, .8, 1., 1.25]) * rng.uniform(.8, 1.12) + .03, rang + 1, r * .55)
    groei([0, 0, 0], [rng.normal() * .06, 1, rng.normal() * .05], L, 0, .0065 * L); return uit


def bladzet(S, sch, rng):
    """waar de bladeren zitten: [(plek, richting, bovenkant, maat)]"""
    uit = []; los = np.radians(S['los'])
    for P, r0, r1, rang in sch:
        l = np.linalg.norm(np.diff(P, axis=0), axis=1).sum(); van = S['kaal'] if rang else .30; n = int((1 - van) * l / S['af']); kant = 1
        plek = [(van + (1 - van) * (i + rng.uniform(.2, .8)) / max(n, 1), None) for i in range(n)] + [(1. - .02 * i, i) for i in range(S['tros'] + 1)]
        for t, tr in plek:
            p, q = langs(P, t); z = norm(np.cross(q, [0, 0, 1.])); kant = -kant
            for k in ([1, -1] if S['st'] == 't' and tr is None else [kant]):
                h = np.radians(rng.uniform(38, 72)) if tr is None else np.radians(rng.uniform(0, 75)) * (tr > 0); d = norm(q * np.cos(h) + z * k * np.sin(h) + np.array([0, 0, rng.normal() * .22 - S.get('hang', 0) * rng.uniform(.2, 1.)]))
                op = norm(np.array([0, 0, 1.]) + rng.normal(size=3) * np.tan(los) * .62); uit.append((p, d, op, S['l'] * rng.uniform(.62, 1.18) * (1 if tr != 0 else .85)))
    return uit


_T = {}
def tex(naam):
    if naam not in _T:
        S = SOORT[naam]; T = B.scan(S['scan'], S['kleur'], S.get('contrast', 1.), S.get('verz', 1.), vlak=S.get('vlak', 0), vakken=S.get('vakken')); h = np.asarray(HOUT[S['hout']], 'f4'); r = np.random.default_rng(3); g = (r.random((64, 8, 1)) * .5 + .75).astype('f4'); _T[naam] = ([T, (np.broadcast_to(h, (64, 8, 3)) * g, np.ones((64, 8), 'f4'), None)], B.bladeren(T, S.get('voet', (0, 1)), weg=S.get('weg', ()), minst=.0015 if S.get('naald') else .004, vakken=S.get('vakken')))
    return _T[naam]


def zet(ton, S, vormen, sch, bl, rng, M=np.eye(3), o=np.zeros(3), fijn=1., bi=0, hi=1):
    """scheuten en bladeren in het toneel zetten, gedraaid met M en verplaatst naar o"""
    for P, r0, r1, rang in sch: V, F, U = buis(P, r0, r1, 5); ton.bij(V @ M.T + o, F, U, hi)
    for p, d, op, l in bl:
        b = vormen[rng.integers(len(vormen))]; V, F, U = B.blad(b, l, 4, max(3, int(6 * fijn)), S['buig'] * rng.uniform(.1, 1.5), S['vouw'] * rng.uniform(.2, 1.6), .03, rng); x = norm(np.cross(d, op)); z = np.cross(x, d); A = np.stack([x, d, z], 1)
        t = rng.normal(1, .17); k = np.array([t * rng.normal(1, .09), t, t * rng.normal(1, .10)]) * ((1.7, 1.18, .8) if rng.random() < .012 else (1, 1, 1));  # hier en daar een geel blad
        ton.bij((V @ A.T + p) @ M.T + o, F, U, bi, np.clip(k, .5, 1.6))


def plaat(ton, x0, x1, y0, y1, W, H, ss=3, ao=40, aover=.45, om=None):
    """van boven (-z) bekijken: kleur (lineair), dekking, richting, beschutting. H×W. om = toneel voor de beschutting, als daar meer in staat dan je ziet"""
    xs = x0 + (np.arange(W * ss) + .5) / (W * ss) * (x1 - x0); ys = y1 - (np.arange(H * ss) + .5) / (H * ss) * (y1 - y0); X, Y = np.meshgrid(xs, ys); n = X.size; o = np.stack([X.ravel(), Y.ravel(), np.full(n, 5.)], 1).astype('f4'); d = np.broadcast_to(np.array([0, 0, -1], 'f4'), (n, 3)).copy()
    P, T, UV = ton.raak(o, d); h = P >= 0; C = np.zeros((n, 3), 'f4'); N = np.zeros((n, 3), 'f4'); m = ton.M[P[h]]; uv = UV[h]; c = np.empty((len(m), 3), 'f4')
    for k in np.unique(m): q = m == k; c[q] = ton.lees(k, uv[q], 0)
    C[h] = c * ton.K[P[h]]; N[h] = ton.normaal(P[h], uv, d[h]); vak = lambda A: A.reshape(H, ss, W, ss, -1).mean((1, 3)); a = vak(h.astype('f4'))[..., 0]; C = vak(C) / np.maximum(a, 1e-4)[..., None]; N = vak(N); N /= np.linalg.norm(N, axis=2, keepdims=True) + 1e-6
    # beschutting: van een deel van de punten uit rondom kijken
    s2 = max(1, ss // 2) if ss > 2 else 1; sel = np.zeros((H * ss, W * ss), bool); sel[ss // 2::ss, ss // 2::ss] = True; i = np.nonzero(sel.ravel() & h)[0]; O = np.ones((H, W), 'f4')
    if ao and len(i):
        nn = ton.normaal(P[i], UV[i], d[i]); p = o[i] + d[i] * T[i, None] + nn * .0015; R = bol(ao * 2); som = np.zeros(len(i), 'f4'); w = np.zeros(len(i), 'f4'); r0 = np.random.default_rng(1)
        for r in R:
            q = norm(np.broadcast_to(r, nn.shape) + r0.normal(size=nn.shape) * .12); cs = np.sum(q * nn, 1); g = cs > .02; L = np.zeros(len(i), 'f4'); L[g] = (om or ton).door(p[g], q[g], aover); som += L * np.maximum(cs, 0); w += np.maximum(cs, 0) * g
        z = np.zeros(H * W, 'f4'); jj = (i // (W * ss) // ss) * W + (i % (W * ss)) // ss; O = np.ones(H * W, 'f4'); O[jj] = som / np.maximum(w, 1e-3); O = O.reshape(H, W)
    return C, a, N, O


def toon(C, a, N, O, uit, sch=1, licht=True, grond=(.16, .19, .22)):
    """snel voorbeeld: kleur maal beschutting met een zon van linksboven"""
    L = norm(np.array([-.4, .5, .75])); dif = np.maximum(N @ L, 0)[..., None] * 1.9 + .55 * O[..., None]; I = C * (dif if licht else 1) * 1.6; I = I * a[..., None] + np.asarray(grond) * (1 - a[..., None]); im = Image.fromarray(np.uint8(np.clip(B.srgb(np.clip(I, 0, 1)), 0, 1) * 255)); im.resize((im.size[0] * sch, im.size[1] * sch), Image.LANCZOS).save(uit)


def kader(ton, marge=.012):
    """vierkant vel om het takje, met de voet onderaan in het midden: (halve breedte, onderkant, bovenkant)"""
    V = ton.V; hb = np.quantile(np.abs(V[:, 0]), .998) + marge; y1 = V[:, 1].max() + marge; y0 = min(-.02, np.quantile(V[:, 1], .002) - marge); h = max(y1 - y0, 2 * hb); return h / 2, y0, y0 + h


def maak(naam, seed, kantel=0., tak=False, px=512, ss=3, ao=40):
    """een vel van een soort. kantel: schuin bekijken (graden); tak: een hele tak van een meter of drie, voor bomen verder weg"""
    S = SOORT[naam]; T, V = tex(naam); rng = np.random.default_rng(seed * 101 + 7); L = S.get('L', 1.15); ton = Toneel(); K = draai([1, 0, 0], np.radians(-kantel)); nb = 0
    def recht(q):  # het zwaartepunt van de bladeren recht boven de voet draaien
        c = np.mean(q, 0); return K @ draai([0, 0, 1], np.arctan2(c[0], c[1]))
    if not tak:
        sch = takje(S, rng, L); bl = bladzet(S, sch, rng); nb = len(bl); zet(ton, S, V, sch, bl, rng, recht([q[0] for q in bl]))
    else:
        Z = dict(S, zij=S['zij'] + 2, L=2.9, zl=.55); hoofd = takje(Z, rng, 2.9, .55, 1); K = recht(np.concatenate([q[0] for q in hoofd])); zet(ton, S, V, hoofd, [], rng, K); lt = L * 1.02
        for P, r0, r1, rang in hoofd:
            l = np.linalg.norm(np.diff(P, axis=0), axis=1).sum(); n = max(1, int(round(l / (lt * .46)))); kant = 1
            for i in range(n):
                t = 1. if i == 0 else 1 - (i + rng.uniform(-.2, .2)) / n * .85; p, q = langs(P, min(t, .999)); kant = -kant; h = 0 if i == 0 else np.radians(S['hoek']) * kant * rng.uniform(.7, 1.2); d = norm(draai([0, 0, 1], -h) @ q + np.array([0, 0, rng.normal() * .35])); sch = takje(S, rng, lt * rng.uniform(.7, 1.05), diep=1); bl = bladzet(S, sch, rng); nb += len(bl)
                op = norm(np.array([0, 0, 1.]) + rng.normal(size=3) * .45); x = norm(np.cross(d, op)); M = np.stack([x, d, np.cross(x, d)], 1); zet(ton, S, V, sch, bl, rng, K @ M, K @ (p - d * lt * .35 * (i == 0)), .5)
    ton.bouw(T); hb, y0, y1 = kader(ton); R = plaat(ton, -hb, hb, y0, y1, px, px, ss, ao, .45 if not tak else .55); return R, (hb, y0, y1), nb


def proef(naam, uit, seed=1, kantel=0., tak=0):
    t = time.time(); R, k, nb = maak(naam, seed, kantel, bool(tak)); print(naam, nb, 'bladeren', 'kader', [round(float(q), 2) for q in k], 'dekking', R[1].mean().round(2), 'AO', R[3][R[1] > .5].mean().round(2), round(time.time() - t, 1), 's'); toon(*R, uit, 2)


# ---------- het vel: 4 kolommen van 512; hele takken (voor verderop) zijn 256 ----------
ORDE = ['eik', 'linde', 'esdoorn', 'iep', 'populier', 'berk', 'wilg', 'meidoorn', 'hazelaar', 'den', 'spar', 'beuk', 'braam']
CACHE = os.environ.get('GROEN', '/tmp/claude-0/s/386102891803/scratchpad/groen/cel')


def _cel(q):
    naam, wat, seed, kantel, tak, px = q; f = f'{CACHE}/{naam}_{wat}.npz'
    if os.path.exists(f): return f
    t = time.time(); (C, a, N, O), k, nb = maak(naam, seed, kantel, tak, px, 3 if not tak else 4, 40); np.savez_compressed(f, C=C, a=a, N=N, O=O, k=np.array(k)); print(naam, wat, nb, round(time.time() - t), 's', flush=True); return f


def vel(uit, n=4):
    from multiprocessing import Pool
    from scipy import ndimage as nd
    os.makedirs(CACHE, exist_ok=True); W = [(s, k, i + 1, h, False, 512) for i, (k, h) in enumerate((('a', 16), ('b', 46), ('c', 74))) for s in ORDE] + [(s, 'd', 1, 22, True, 256) for s in ORDE] + [(s, 'e', 2, 55, True, 256) for s in ORDE]; n1 = 3 * len(ORDE)
    with Pool(n) as p: list(p.imap_unordered(_cel, sorted(W, key=lambda q: q[0] not in ('spar', 'esdoorn', 'eik')), chunksize=1))
    B4, H4 = 2048, 512 * int(np.ceil((n1 + len(ORDE) / 2) / 4)); C = np.zeros((H4, B4, 3), 'f4'); A = np.zeros((H4, B4), 'f4'); N = np.zeros((H4, B4, 3), 'f4'); N[..., 2] = 1; O = np.ones((H4, B4), 'f4'); J = {}
    for i, q in enumerate(W):
        z = np.load(f'{CACHE}/{q[0]}_{q[1]}.npz'); p = q[5]
        if i < n1: x, y = (i % 4) * 512, (i // 4) * 512
        else: j = i - n1; g = n1 + j // 4; x, y = (g % 4) * 512 + (j % 2) * 256, (g // 4) * 512 + (j // 2 % 2) * 256
        s = np.s_[y:y + p, x:x + p]; a = z['a']; w = nd.distance_transform_edt(a < .3, return_distances=False, return_indices=True); C[s] = z['C'][w[0], w[1]]; n = z['N'][w[0], w[1]]; n[..., 2] = np.maximum(n[..., 2], .05); N[s] = n / np.linalg.norm(n, axis=2, keepdims=True); O[s] = z['O'][w[0], w[1]]; A[s] = a
        # alleen het stuk waar echt blad zit: (links, rechts) van de as en (onder, boven), in meters en in het vel
        m = np.nonzero(a > .06); i0, i1 = max(m[0].min() - 2, 0), min(m[0].max() + 3, p); j0, j1 = min(max(m[1].min() - 2, 0), p // 2 - 8), max(min(m[1].max() + 3, p), p // 2 + 8); hb, y0, y1 = [float(v) for v in z['k']]; e = (y1 - y0) / p
        J.setdefault(q[0], {})[q[1]] = dict(uv=[(x + j0) / B4, (y + i0) / H4, (x + j1) / B4, (y + i1) / H4], um=(x + p / 2) / B4, x0=round(j0 * e - hb, 4), x1=round(j1 * e - hb, 4), y0=round(y1 - i1 * e, 4), y1=round(y1 - i0 * e, 4), dek=round(float(a.sum() * e * e), 4))
    im = np.dstack([np.clip(B.srgb(np.clip(C, 0, 1)), 0, 1), np.clip(A, 0, 1)]); Image.fromarray(np.uint8(im * 255 + .5)).save(f'{uit}/groen_c.webp', quality=84, method=5, alpha_quality=88, exact=True)
    M = np.dstack([N[..., 0] * .5 + .5, N[..., 1] * .5 + .5, O]); M = M.reshape(H4 // 2, 2, B4 // 2, 2, 3).mean((1, 3)); Image.fromarray(np.uint8(np.clip(M, 0, 1) * 255 + .5)).save(f'{uit}/groen_n.webp', quality=86, method=5)
    json.dump(J, open(f'{CACHE}/groen.json', 'w')); print({f: os.path.getsize(f'{uit}/{f}') for f in ('groen_c.webp', 'groen_n.webp')}); return J


if __name__ == '__main__':
    if sys.argv[1] == 'proef': proef(sys.argv[2], sys.argv[3], int(sys.argv[4]) if len(sys.argv) > 4 else 1, float(sys.argv[5]) if len(sys.argv) > 5 else 0, int(sys.argv[6]) if len(sys.argv) > 6 else 0)
    elif sys.argv[1] == 'vel': vel(sys.argv[2])

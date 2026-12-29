"""Pollen gras, kruiden en riet uit scans van echte sprieten, aren en bladeren (ambientCG en Poly Haven, CC0).

gras.py proef <cel> <uit.png>       een pol bekijken
gras.py vel <uitmap> <src/grasdata.js>   het hele vel: gras_c.webp (kleur, dekking), gras_n.webp (richting, beschutting) en de tabel
"""
import json, os, sys, time
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import blad as B
from straal import Toneel
from twijg import buis, norm, plaat, scheut, toon

# scan, gemiddelde kleur buiten (lineair), minder verzadigd, waar de voet zit, stukken van de scan
DEEL = {
    'spriet':  dict(scan='Foliage001', kleur=(.056, .086, .028), verz=.95, weg=(8,)),
    'fris':    dict(scan='Foliage006', kleur=(.062, .100, .027), verz=.72, minst=.0015),
    'fijn':    dict(scan='Foliage007', kleur=(.060, .092, .031), minst=.0006),
    'dravik':  dict(scan='Foliage003', kleur=(.120, .132, .066), minst=.001),
    'aar':     dict(scan='Foliage004', kleur=(.135, .138, .072), minst=.0004),
    'pluim':   dict(scan='Foliage002', kleur=(.215, .165, .098), verz=.85, minst=.001),
    'fluit':   dict(scan='Leaf003', kleur=(.046, .074, .025), minst=.01),
    'pbblad':  dict(scan='dandelion_01', kleur=(.050, .082, .026), vakken=[(.02, .22, .17, .93, 0, 1), (.21, .24, .385, .80, 0, -1)]),
    'pbbloem': dict(scan='dandelion_01', kleur=(.50, .29, .012), vakken=[(.575, .015, .785, .25, 0, 1), (.805, .015, .985, .25, 0, 1)]),
    'netel':   dict(scan='nettle_plant', kleur=(.040, .064, .021), vakken=[(.37, .625, .585, .875, 0, 1)]),
    'struik':  dict(scan='LeafSet005', kleur=(.040, .066, .021), weg=(0,)),
    'varen':   dict(scan='fern_02', kleur=(.052, .092, .022), verz=.80, minst=.006, vakken=[(.535, .022, .660, .50, 0, 1), (.512, .508, .628, .967, 0, 1), (.715, .106, .840, .80, 0, 1), (.312, .022, .46, .765, 0, 1)]),
    'braam':   dict(scan='LeafSet024', kleur=(.044, .072, .023), verz=.9),
    'bosbes':  dict(scan='LeafSet014', kleur=(.052, .092, .027), verz=.9),
}
STRO = np.array([3.4, 1.95, 2.9]); GEEL = np.array([1.9, 1.38, 1.0])
_D = {}


def teken(naam):
    """getekende onderdelen: madelief en margriet, jakobskruiskruid, schermbloem van fluitenkruid, pluis, tulpenblad"""
    n = 256; im = Image.new('RGBA', (n, n), (0, 0, 0, 0)); d = ImageDraw.Draw(im); r = np.random.default_rng(3); c = n / 2
    if naam in ('madelief', 'kruis'):
        N = 34 if naam == 'madelief' else 13; br = 34 / N * .92
        for i in range(N):
            a = i / N * 2 * np.pi + r.normal() * .05; l = c * r.uniform(.84, .97); p = [(c + np.cos(a + q * br) * m, c + np.sin(a + q * br) * m) for q, m in ((-.05, c * .28), (-.085, l * .75), (-.05, l * .96), (0, l), (.05, l * .96), (.085, l * .75), (.05, c * .28))]; g = int(r.uniform(222, 250)); d.polygon(p, fill=(g, g, g - 4, 255) if N == 34 else (g, int(g * .80), 18, 255))
        for i in range(260): a = r.random() * 6.28; m = c * .30 * r.random() ** .5; x, y = c + np.cos(a) * m, c + np.sin(a) * m; g = r.uniform(.8, 1.05); d.ellipse([x - 5, y - 5, x + 5, y + 5], fill=(int(min(255, 236 * g)), int(178 * g), 24, 255))
    elif naam == 'scherm':
        for i in range(74):
            a = r.random() * 6.28; m = c * .86 * r.random() ** .55; x, y = c + np.cos(a) * m, c + np.sin(a) * m
            for k in range(5): b = k * 1.2566 + r.random(); g = int(r.uniform(212, 246)); xx, yy = x + np.cos(b) * 8, y + np.sin(b) * 8; d.ellipse([xx - 7, yy - 7, xx + 7, yy + 7], fill=(g, g, g - 14, 255))
            d.ellipse([x - 4, y - 4, x + 4, y + 4], fill=(176, 188, 120, 255))
    elif naam == 'pluis':
        for i in range(420):
            a = r.random() * 6.28; m = c * .93 * r.random() ** .42; x, y = c + np.cos(a) * m, c + np.sin(a) * m; d.line([c, c, x, y], fill=(188, 184, 172, 255), width=1)
            for k in range(7): b = a + r.normal() * .9; d.line([x, y, x + np.cos(b) * 13, y + np.sin(b) * 13], fill=(226, 224, 216, 255), width=1)
        d.ellipse([c - 16, c - 16, c + 16, c + 16], fill=(120, 96, 66, 255))
    elif naam == 'tulp':
        Y, X = np.mgrid[0:n, 0:n]; v = 1 - (Y + .5) / n; u = (X + .5) / n * 2 - 1; w = .92 * np.sin(np.pi * np.clip(v, 0, 1) ** .80) ** .62; m = np.abs(u) < w; k = np.stack([(.86 - .10 * np.abs(u)) * (.75 + .35 * v), .055 + .10 * (1 - v) ** 3, .035 + 0 * v], -1) * (1 + .05 * np.sin(u * 46))[..., None]; return np.float32(B.lin(np.clip(k, 0, 1))), np.float32(m), None
    a = np.asarray(im, 'f4') / 255; al = a[..., 3]; w = al > .5; i = B.nd.distance_transform_edt(~w, return_distances=False, return_indices=True); return B.lin(a[..., :3])[i[0], i[1]].astype('f4') * .92, al, None


def deel(naam):
    if naam not in _D:
        if naam in ('madelief', 'kruis', 'scherm', 'pluis', 'tulp'): T = teken(naam); _D[naam] = (T, [dict(o=np.array([128., 255]), x=np.array([1., 0]), y=np.array([0, -1.]), l=254., b0=-.5, b1=.5)])
        elif naam == 'steel': _D[naam] = ((np.full((8, 8, 3), .07, 'f4') * np.array([1., 1.35, .45], 'f4'), np.ones((8, 8), 'f4'), None), None)
        else: S = DEEL[naam]; T = B.scan(S['scan'], S['kleur'], S.get('contrast', 1.), S.get('verz', 1.), vlak=.03 if naam in ('struik', 'fluit') else 0, vakken=S.get('vakken')); _D[naam] = (T, B.bladeren(T, S.get('voet', (0, 1)), weg=S.get('weg', ()), minst=S.get('minst', .0015), vakken=S.get('vakken')))
    return _D[naam]


class Pol:
    def __init__(s, seed): s.r = np.random.default_rng(seed); s.t = Toneel(); s.om = Toneel(); s.n = []; s.tex = []
    def nr(s, naam):
        if naam not in s.n: s.n.append(naam); s.tex.append(deel(naam)[0])
        return s.n.index(naam)
    def bij(s, V, F, U, naam, k, alleen=False):
        s.om.bij(V, F, U, s.nr(naam), k)
        if not alleen: s.t.bij(V, F, U, s.nr(naam), k)
    def zet(s, naam, p, d, op, l, k=(1, 1, 1), buig=.5, vouw=.15, breed=1., i=None, alleen=False, golf=.0):
        """een blad: voet p, richting d, bovenkant op, lengte l"""
        L = deel(naam)[1]; b = dict(L[s.r.integers(len(L)) if i is None else i]); V, F, U = B.blad(b, l, 2 if breed < .4 or naam in ('spriet', 'fris') else 4, 9, buig, vouw, golf, s.r); V[:, 0] *= breed; d = norm(np.asarray(d, float)); x = np.cross(d, op); x = norm(x) if np.linalg.norm(x) > 1e-6 else np.array([1., 0, 0]); z = np.cross(x, d); s.bij(V @ np.stack([x, d, z], 1).T + p, F, U, naam, np.clip(np.asarray(k, float) * s.r.normal(1, .09, 3) ** [1, .5, 1] * s.r.normal(1, .10), .3, 5), alleen)
    def steel(s, P, r0, r1, k=(1, 1, 1), alleen=False): V, F, U = buis(P, r0, r1, 5); s.bij(V, F, U, 'steel', k, alleen)
    def gras(s, n, w, dp, l0, l1, soort=('spriet', 'fris', 'fijn'), dor=.1, slap=1., leun=14., breed=.55, z0=0., x0=0., alleen=False):
        """sprieten in een strook van w breed en dp diep"""
        r = s.r
        for _ in range(n):
            x = r.uniform(-.5, .5) * w; f = r.random(); h = 1 - .35 * abs(2 * x / w) ** 3; l = (l0 + (l1 - l0) * r.beta(1.6, 2.2)) * h; a = r.uniform(0, 2 * np.pi); g = np.radians(abs(r.normal()) * leun + 3); uitw = np.array([np.cos(a) + x / w * .8, 0, np.sin(a) * .8]); uitw = norm(uitw); d = np.array([0, np.cos(g), 0]) + uitw * np.sin(g); naam = soort[r.integers(len(soort))]; k = STRO * r.uniform(.8, 1.1) if f < dor else GEEL * r.uniform(.8, 1.1) if f < dor * 2.2 else np.ones(3); s.zet(naam, np.array([x + x0, -.004, r.uniform(-.5, .5) * dp + z0]), d, -uitw, l, k, r.uniform(.2, 1.5) * slap, r.uniform(.2, .8), breed * (r.uniform(.6, 1.2) if naam != 'fijn' else 1.6), alleen=alleen)
    def aren(s, n, w, dp, l0, l1, soort, k=(1, 1, 1), leun=7., breed=1.):
        r = s.r
        for _ in range(n): x = r.uniform(-.42, .42) * w; a = r.uniform(0, 6.28); g = np.radians(abs(r.normal()) * leun + 1); u = norm(np.array([np.cos(a), 0, np.sin(a) * .6])); s.zet(soort[r.integers(len(soort))], np.array([x, 0, r.uniform(-.5, .5) * dp]), np.array([0, np.cos(g), 0]) + u * np.sin(g), -u, r.uniform(l0, l1), np.asarray(k) * r.uniform(.85, 1.15), r.uniform(.05, .5), .05, breed)
    def omheen(s, n, w, dp, l0, l1):
        """buurpollen: je ziet ze niet, ze houden alleen licht tegen"""
        for z in (-dp * 1.05, dp * 1.05): s.gras(n, w * 1.5, dp, l0, l1, dor=.1, z0=z, alleen=True)


def _kort(p): p.gras(560, .47, .15, .030, .100, ('fijn', 'fris', 'spriet'), .06, 1.1, 24, .52); p.omheen(120, .47, .13, .03, .09)
def _berm(p, dor=.10, l=1.): p.gras(210, .60, .17, .10 * l, .36 * l, dor=dor, leun=15); p.aren(5, .5, .15, .24 * l, .38 * l, ('dravik', 'aar', 'fijn')); p.omheen(120, .6, .17, .08, .28)
def _lang(p, k):
    p.gras(200, .62, .20, .22, .66, dor=.20, leun=12, breed=.62); p.gras(70, .60, .18, .10, .30, dor=.25)
    p.aren(13, .56, .18, .50, .86, ('dravik', 'aar', 'fijn') if k else ('pluim', 'pluim', 'aar'), (1, 1, 1), 6); p.omheen(130, .62, .2, .2, .55)
def _madelief(p):
    _kort(p); r = p.r
    for _ in range(9): x, z = r.uniform(-.19, .19), r.uniform(-.05, .06); h = r.uniform(.055, .105); P = np.array([[x, 0, z], [x + r.normal() * .006, h * .5, z], [x + r.normal() * .008, h, z + .004]]); p.steel(P, .0011, .0008); d = norm(np.array([r.normal() * .3, r.uniform(.25, .8), -1.])); u = norm(np.cross(np.cross([0, .55, 1.], d), d)); m = r.uniform(.020, .027); d = norm(np.array([r.normal() * .4, 1., -.55 + r.normal() * .2])); n = norm(np.array([r.normal() * .2, .55, 1.])); d = norm(d - n * (d @ n)); p.zet('madelief', P[-1] - d * m / 2, d, n, m, buig=0, vouw=0)
def _paardenbloem(p):
    r = p.r; p.gras(330, .44, .15, .035, .125, dor=.06, leun=22, breed=.52)
    for q in (-.10, .11):
        for i in range(9): a = i * 2.4 + r.normal() * .3; u = np.array([np.cos(a), 0, np.sin(a)]); g = np.radians(r.uniform(38, 72)); p.zet('pbblad', np.array([q, .0, .01]), np.array([0, np.cos(g), 0]) + u * np.sin(g), np.array([0, 1., 0]), r.uniform(.11, .19), buig=r.uniform(.4, 1.3), vouw=.25)
        for i in range(3):
            h = r.uniform(.12, .25); x = q + r.normal() * .035; P = scheut([q, 0, .02], [(x - q) * 4, 1, .1], h, r, .18, n=6)[:, [0, 1, 2]]; p.steel(P, .0022, .0017, (1.4, 1.1, 1.2)); n = norm(np.array([r.normal() * .35, r.uniform(.5, 1.), .8])); d = norm(np.array([0, 1., 0]) - n * n[1]); m = r.uniform(.036, .046); s = 'pluis' if i == 2 and q > 0 else 'pbbloem'; m = m * 1.25 if s == 'pluis' else m; p.zet(s, P[-1] - d * m / 2 + n * .004, d, n, m, buig=0, vouw=0)
    p.omheen(80, .44, .13, .03, .10)
def _fluit(p):
    r = p.r; p.gras(120, .58, .18, .12, .42, dor=.12)
    for i in range(22): a = r.uniform(0, 6.28); u = np.array([np.cos(a), 0, np.sin(a) * .7]); g = np.radians(r.uniform(15, 62)); x = r.uniform(-.2, .2); p.zet('fluit', np.array([x, r.uniform(.02, .34), r.uniform(-.06, .06)]), np.array([0, np.cos(g), 0]) + u * np.sin(g), norm(np.array([0, 1., .35])), r.uniform(.14, .30), buig=r.uniform(.2, .9), vouw=.2)
    for i in range(5):
        x = (-.19, -.07, .03, .13, .21)[i]; h = r.uniform(.56, .80); P = scheut([x * .55, 0, r.uniform(-.04, .04)], [x * .9, 1, r.normal() * .05], h, r, .16, n=9); p.steel(P, .0036, .0018, (1.05, .95, 1.1)); T = [(P[-1], .055)]
        for j in range(3): t = r.uniform(.45, .8); q = P[int(t * 8)]; a = r.uniform(0, 6.28); e = scheut(q, [np.cos(a) * .55, 1, np.sin(a) * .4], h * r.uniform(.22, .36), r, .2, n=5); p.steel(e, .0018, .0012); T.append((e[-1], .042))
        for c, m in T:
            for k in range(8): a = k * 2.4; f = (k + .5) / 8; e = c + np.array([np.cos(a) * m * f ** .5, m * (.62 - .28 * f), np.sin(a) * m * f ** .5]); p.steel(np.array([c, (c + e) / 2 + [0, .003, 0], e]), .0007, .0005); w = r.uniform(.017, .024); n = norm(np.array([np.cos(a) * .3 * f, .75, .65 + np.sin(a) * .2])); d = norm(np.array([0, 1., 0]) - n * n[1]); p.zet('scherm', e - d * w / 2, d, n, w, buig=0, vouw=0)
    p.omheen(110, .6, .2, .1, .45)
def _netel(p):
    r = p.r; p.gras(90, .56, .18, .10, .34, dor=.14)
    for i in range(17):
        h = r.uniform(.34, .84); x = -.26 + .52 * (i + r.uniform(.1, .9)) / 17; P = scheut([x, 0, r.uniform(-.08, .08)], [r.normal() * .10, 1, r.normal() * .1], h, r, .15, n=14); p.steel(P, .0024, .0014, (1., .9, 1.)); n = int(h / .047); a0 = r.uniform(0, 3)
        for j in range(2, n + 1):
            t = min(1., (j + r.uniform(-.35, .35)) / n); q = P[min(13, int(t * 13))] * (1 - (t * 13) % 1) + P[min(13, int(t * 13) + 1)] * ((t * 13) % 1); l = (.098 - .062 * t ** 2.2) * r.uniform(.65, 1.2)
            for k in (0, np.pi): a = a0 + j * np.pi / 2 + k + r.normal() * .2; u = np.array([np.cos(a), 0, np.sin(a)]); g = np.radians(74 - 48 * t ** 4 + r.normal() * 17); p.zet('netel', q, np.array([0, np.cos(g), 0]) + u * np.sin(g), np.array([0, 1., 0]), l, buig=r.uniform(.7, 1.9), vouw=r.uniform(.1, .45))
    p.omheen(100, .6, .2, .2, .6)
def _riet(p):
    r = p.r
    for i in range(26):
        oud = i % 5 < 2; h = r.uniform(.95, 1.36) if oud else r.uniform(.7, 1.26); k = np.array([3.1, 1.75, 2.6]) if oud else np.ones(3); x = -.48 + .96 * (i * .618 % 1); P = scheut([x, 0, r.uniform(-.14, .14)], [r.normal() * .05, 1, r.normal() * .05], h, r, .13, n=12); p.steel(P, .0036, .0020, k * .95); a = r.uniform(0, 3)
        for j in range(4 if oud else 9): t = .15 + .82 * j / (4 if oud else 9); q = P[int(t * 11)]; a += np.pi + r.normal() * .3; u = np.array([np.cos(a), 0, np.sin(a) * .7]); g = np.radians(r.uniform(18, 48)); p.zet(('spriet', 'fris')[r.integers(2)], q, np.array([0, np.cos(g), 0]) + u * np.sin(g), -u, r.uniform(.24, .46), k * r.uniform(.8, 1.1), r.uniform(.4, 1.7), .3, .85)
        if i % 3 == 0: u = norm(np.array([r.normal(), 0, .3])); d = norm(P[-1] - P[-3]); l = r.uniform(.24, .32); p.steel(np.array([P[-2], P[-1], P[-1] + d * l * .5]), .0032, .0018, k * .8); [p.zet('pluim', P[-1] - d * l * (.30 + .12 * m), d + u * (.10 + .12 * m) + r.normal(size=3) * .05, -u, l, np.array([.74, .62, .66]) * r.uniform(.85, 1.1), .6, .1, 2.2) for m in range(3)]
    p.gras(60, 1.0, .3, .2, .6, dor=.3); p.omheen(80, 1., .3, .4, 1.)
def _struik(p):
    r = p.r
    for i in range(1500): a = r.uniform(0, 6.28); z = r.random() ** .7; x = np.cos(a) * np.sqrt(1 - z * z) * r.uniform(.55, 1.05); y = z; v = np.array([x * .34, y * .43 * r.uniform(.72, 1.04), np.sin(a) * np.sqrt(1 - z * z) * .22]); u = norm(v / [.34, .43, .22] + r.normal(size=3) * .55); d = norm(u + r.normal(size=3) * .6); p.zet('struik', v, d, norm(u + [0, .8, .3]), r.uniform(.026, .044), buig=.5, vouw=.2)
    for i in range(16): P = scheut([r.uniform(-.1, .1), 0, 0], [r.normal() * .7, 1, r.normal() * .3], r.uniform(.2, .4), r, .3, n=6); p.steel(P, .004, .0015, (1.1, .6, 1.2))
def _tulp(p):
    r = p.r
    for i in range(7):
        x = -.24 + .08 * i + r.normal() * .008; h = r.uniform(.29, .37); P = scheut([x, 0, r.uniform(-.03, .03)], [r.normal() * .06, 1, 0], h, r, .08, n=7); p.steel(P, .0040, .0036, (.95, .95, 1.2))
        for j in range(3): a = r.uniform(0, 6.28); u = np.array([np.cos(a), 0, np.sin(a)]); p.zet('spriet', np.array([x, 0, 0]), np.array([0, 1., 0]) + u * .3, -u, r.uniform(.17, .26), (.85, .95, 1.5), r.uniform(.3, 1.), .5, 2.6)
        for j in range(6): a = j * 1.047 + (j % 2) * .1; u = np.array([np.cos(a), 0, np.sin(a)]); p.zet('tulp', P[-1] + u * .006, np.array([0, 1., 0]) + u * .34, -u, .062, buig=-.75, vouw=.35, breed=.80)
def _heide(p):
    r = p.r
    for i in range(210):
        x = r.uniform(-.27, .27); h = r.uniform(.13, .34) * (1 - .45 * abs(x / .3) ** 3); P = scheut([x, 0, r.uniform(-.09, .09)], [r.normal() * .35, 1, r.normal() * .3], h, r, .3, n=7); p.steel(P, .0014, .0008, (1.0, .52, 1.1)); bl = r.random() < .55
        for j in range(26): t = .25 + .75 * j / 26; q = P[min(5, int(t * 6))] + (P[min(5, int(t * 6)) + 1] - P[min(5, int(t * 6))]) * (t * 6 % 1); u = norm(r.normal(size=3)); k = (4.6, 1.75, 7.2) if bl and t > .55 else (1.25, .92, 1.1); p.zet('struik', q, u + [0, .7, 0], norm(np.array([0, .6, 1.]) + r.normal(size=3) * .5), r.uniform(.006, .011), k, 0, .1)
def _weide(p): p.gras(250, .56, .16, .09, .25, ('spriet', 'fris', 'fijn', 'fris'), .05, 1.1, 15, .60); p.aren(4, .46, .14, .20, .30, ('fijn', 'aar')); p.omheen(130, .5, .16, .08, .2)
def _varen(p, n=13, h0=.52, h1=.92, b=1.):
    """mannetjesvaren: een krans van geveerde bladeren die naar buiten overhangen"""
    r = p.r
    for i in range(n):
        a = i * 2.39996 + r.normal() * .25; l = r.uniform(h0, h1); u = np.array([np.cos(a), 0, np.sin(a) * .75]); P = scheut(u * .035, u * .52 + [0, 1, 0], l, r, .10, n=15); s = np.linspace(0, 1, 15)[:, None]; P = P + u * b * l * .46 * s ** 2.3 - np.array([0, 1., 0]) * l * .34 * s ** 2.8; p.steel(P, .0028, .0008, (1.3, .95, 1.1)); T = np.gradient(P, axis=0); m = int(l / .021)
        for j in range(m):
            t = .17 + .83 * j / m; q = t * 14; k = min(13, int(q)); c = P[k] + (P[k + 1] - P[k]) * (q - k); d = norm(T[k]); op = norm(np.cross(np.cross(d, [0, 1., 0] - u * .6), d)); z = norm(np.cross(d, op)); ln = l * .235 * np.sin(np.pi * min(1, .17 + .83 * ((t - .17) / .83) ** .72)) ** .85 * r.uniform(.88, 1.08)
            for kt in (-1, 1): p.zet('varen', c, z * kt + d * .30 - op * .12, op, max(ln, .008), buig=r.uniform(.1, .5), vouw=.06, breed=1.18)
    p.gras(26, .5, .2, .08, .26, dor=.2); p.omheen(40, .8, .3, .1, .35)
def _braam(p):
    """bramen: stengels die overhangen, met blad van drie blaadjes"""
    r = p.r
    for i in range(26):
        x = r.uniform(-.27, .27); l = r.uniform(.45, .95) * (1 - .9 * abs(x)); a = r.uniform(0, 6.28); u = np.array([np.cos(a), 0, np.sin(a) * .6]); P = scheut([x, 0, r.uniform(-.12, .12)], u * .55 + [0, 1, 0], l, r, .25, n=13); s = np.linspace(0, 1, 13)[:, None]; P = P + u * l * .42 * s ** 2 - np.array([0, 1., 0]) * l * .50 * s ** 2.2; P[:, 1] = np.maximum(P[:, 1], .012); P[:, 0] = .50 * np.tanh(P[:, 0] / .50); p.steel(P, .0030, .0014, (1.25, .60, .9)); m = int(l / .036)
        for j in range(1, m):
            q = j / m * 12; k = min(11, int(q)); c = P[k] + (P[k + 1] - P[k]) * (q - k); b = j * 2.4 + r.normal() * .4; v = norm(np.array([np.cos(b), .75 + r.normal() * .25, np.sin(b)])); st = c + v * r.uniform(.03, .065); p.steel(np.array([c, (c + st) / 2 + [0, .004, 0], st]), .0010, .0008, (1.1, .8, 1.)); z = norm(np.cross(v, [0, 1., 0])); g = r.uniform(.044, .072); kl = np.array([1.5, .92, .8]) if r.random() < .06 else np.ones(3)
            for w, e in ((v, 1.), (norm(z + v * .35), .82), (norm(-z + v * .35), .82)): p.zet('braam', st, w * [1, .35, 1] - [0, .12, 0], np.array([r.normal() * .25, 1., .35 + r.normal() * .25]), g * e, kl, buig=r.uniform(.2, .9), vouw=.2)
    p.gras(40, .8, .24, .10, .36, dor=.25); p.omheen(70, .9, .3, .1, .4)
def _bosbes(p):
    r = p.r
    for i in range(210):
        x = r.uniform(-.24, .24); h = r.uniform(.12, .37) * (1 - .4 * abs(x / .27) ** 3); P = scheut([x, 0, r.uniform(-.10, .10)], [r.normal() * .4, 1, r.normal() * .35], h, r, .45, n=7); p.steel(P, .0010, .0006, (.8, .75, .6))
        for j in range(24): t = .16 + .84 * (j + r.random()) / 24; q = t * 6; k = min(5, int(q)); c = P[k] + (P[k + 1] - P[k]) * (q - k); a = j * 2.6 + r.normal() * .5; u = np.array([np.cos(a), .35, np.sin(a)]); p.zet('bosbes', c, u + r.normal(size=3) * .35, np.array([0, 1., .5]) + r.normal(size=3) * .5, r.uniform(.017, .031), buig=.3, vouw=.15)
    p.omheen(80, .6, .2, .1, .3)
def _smele(p):
    """bochtige smele: dichte pol van haarfijn gras met ijle pluimen"""
    r = p.r; p.gras(640, .50, .17, .14, .36, ('fijn', 'fijn', 'spriet'), .16, 1.5, 27, .34)
    for i in range(16):
        x = r.uniform(-.22, .22); h = r.uniform(.28, .40); P = scheut([x * .6, 0, r.uniform(-.05, .05)], [x * 1.2, 1, r.normal() * .2], h, r, .2, n=8); p.steel(P, .0008, .0005, (2.4, 1.2, 1.4))
        for j in range(16): t = .62 + .38 * j / 16; q = t * 7; k = min(6, int(q)); c = P[k] + (P[k + 1] - P[k]) * (q - k); a = j * 2.4; e = c + np.array([np.cos(a), .9, np.sin(a)]) * .022 * (1.25 - t); p.steel(np.array([c, (c + e) / 2, e]), .0004, .0003, (2.6, 1.3, 1.6)); p.zet('fijn', e, [r.normal() * .4, 1, r.normal() * .4], [0, 0, 1.], .010, (3.4, 1.8, 2.4), breed=2.2)
    p.omheen(120, .5, .17, .08, .26)
def _margriet(p):
    r = p.r; p.gras(170, .56, .18, .12, .40, dor=.12, leun=13)
    for i in range(11):
        x = -.24 + .48 * (i * .618 % 1); h = r.uniform(.34, .55); P = scheut([x, 0, r.uniform(-.06, .06)], [r.normal() * .10, 1, r.normal() * .08], h, r, .12, n=8); p.steel(P, .0015, .0011, (.95, 1.05, .9)); n = norm(np.array([r.normal() * .35, r.uniform(.25, 1.1), .9])); d = norm(np.array([0, 1., 0]) - n * n[1]); p.zet('madelief', P[-1] - d * .5 * .046, d, n, r.uniform(.040, .052), (1.05, 1.05, 1.05), buig=0., vouw=0.)
        for j in range(4): a = r.uniform(0, 6.28); u = np.array([np.cos(a), 0, np.sin(a)]); p.zet('fluit', P[1 + j // 2], u * .6 + [0, 1, 0], -u, r.uniform(.04, .08), buig=.6, vouw=.2)
    p.omheen(110, .56, .18, .1, .38)
def _kruis(p):
    """jakobskruiskruid: rechte stengels met platte trossen gele bloemen"""
    r = p.r; p.gras(130, .56, .18, .10, .36, dor=.18, leun=13)
    for i in range(5):
        x = (-.18, -.07, .02, .12, .20)[i]; h = r.uniform(.36, .54); P = scheut([x, 0, r.uniform(-.05, .05)], [r.normal() * .08, 1, r.normal() * .06], h, r, .10, n=10); p.steel(P, .0030, .0020, (1.35, .75, 1.0))
        for j in range(15): t = .05 + .8 * j / 15; q = t * 9; k = min(8, int(q)); c = P[k] + (P[k + 1] - P[k]) * (q - k); a = j * 2.4; u = np.array([np.cos(a), .45, np.sin(a)]); p.zet('fluit', c, u, [0, 1., .3], r.uniform(.07, .13) * (1.2 - .6 * t), buig=.9, vouw=.2)
        for j in range(22):
            a = j * 2.4; f = ((j + .5) / 22) ** .5 * r.uniform(.050, .066); e = P[-1] + np.array([np.cos(a) * f, .042 - f * .22 + r.normal() * .004, np.sin(a) * f]); p.steel(np.array([P[-2], (P[-1] + e) / 2 - [0, .004, 0], e]), .0008, .0006, (1.1, .95, 1.)); n = norm(np.array([np.cos(a) * .3, .95, .75])); d = norm(np.array([0, 1., 0]) - n * n[1]); p.zet('kruis', e - d * .5 * .017, d, n, r.uniform(.014, .019), buig=0., vouw=0.)
    p.omheen(110, .56, .18, .1, .38)
def _graan(p): p.gras(150, .66, .24, .20, .38, ('fris', 'spriet'), .03, .8, 9, .70); p.aren(22, .62, .22, .34, .43, ('aar',), (.80, .92, .75), 4, 1.7); p.omheen(100, .66, .24, .2, .36)


# naam: beeldpunten x, y, breed, hoog in het vel van 2048 bij 3072, breedte in meters, hoe hij gemaakt wordt
CEL = {
    'berm1': (0, 0, 512, 384, .60, lambda p: _berm(p)), 'berm2': (512, 0, 512, 384, .60, lambda p: _berm(p, .16, 1.05)), 'berm3': (1024, 0, 512, 384, .60, lambda p: _berm(p, .07, .85)), 'dor': (1536, 0, 512, 384, .60, lambda p: _berm(p, .72, 1.05)),
    'kort1': (0, 384, 512, 192, .44, _kort), 'kort2': (512, 384, 512, 192, .44, _kort), 'kort3': (1024, 384, 512, 192, .44, _kort), 'madelief': (1536, 384, 512, 192, .44, _madelief),
    'lang1': (0, 576, 512, 768, .62, lambda p: _lang(p, 0)), 'lang2': (512, 576, 512, 768, .62, lambda p: _lang(p, 1)), 'fluit': (1024, 576, 512, 768, .62, _fluit), 'netel': (1536, 576, 512, 768, .62, _netel),
    'riet': (0, 1344, 512, 704, 1.10, _riet), 'paardenbloem': (512, 1344, 512, 352, .46, _paardenbloem), 'struik': (512, 1696, 512, 352, .74, _struik), 'tulp': (1024, 1344, 512, 352, .62, _tulp), 'heide': (1024, 1696, 512, 352, .60, _heide), 'weide': (1536, 1344, 512, 352, .56, _weide), 'graan': (1536, 1696, 512, 352, .66, _graan),
    # bosgrond en bermbloemen
    'varen': (0, 2048, 768, 512, 1.42, lambda p: _varen(p, 15)), 'varen2': (768, 2048, 512, 512, .86, lambda p: _varen(p, 9, .34, .62, .8)), 'braam': (1280, 2048, 768, 512, 1.16, _braam),
    'bosbes': (0, 2560, 512, 352, .60, _bosbes), 'smele': (512, 2560, 512, 352, .60, _smele), 'margriet': (1024, 2560, 512, 512, .60, _margriet), 'kruis': (1536, 2560, 512, 512, .60, _kruis),
}


def cel(naam, ss=3, ao=36):
    x, y, w, h, b, f = CEL[naam]; H = b * h / w
    p = Pol(sum(map(ord, naam)) * 7 + 1); f(p); g = np.array([[-3, -.002, -3], [3, -.002, -3], [3, -.002, 3], [-3, -.002, 3]]); p.om.bij(g, np.array([[0, 1, 2], [0, 2, 3]]), np.full((4, 2), 2.), p.nr('steel'), (1, 1, 1)); p.t.bouw(p.tex); p.om.bouw(p.tex); return plaat(p.t, -b / 2, b / 2, 0, H, w, h, ss, ao, .30, om=p.om)


def _cel(q):
    naam, f = q
    if not os.path.exists(f): t = time.time(); C, a, N, O = cel(naam); np.savez_compressed(f, C=C, a=a, N=N, O=O); print(naam, 'dekking', a.mean().round(2), 'beschutting', O[a > .5].mean().round(2), round(time.time() - t), 's', flush=True)


def vel(uit, js, n=4):
    from multiprocessing import Pool
    D = os.environ.get('GROEN', '/tmp/claude-0/s/386102891803/scratchpad/groen/cel'); L = [(k, f'{D}/gras_{k}.npz') for k in CEL]; nd = B.nd
    with Pool(n) as p: list(p.imap_unordered(_cel, L, chunksize=1))
    M, Mh = 2048, 3072; C = np.zeros((Mh, M, 3), 'f4'); A = np.zeros((Mh, M), 'f4'); N = np.zeros((Mh, M, 3), 'f4'); N[..., 2] = 1; O = np.ones((Mh, M), 'f4'); J = []
    for k, f in L:
        x, y, w, h, b, _ = CEL[k]; z = np.load(f); a = z['a'].copy(); a[:3] = 0; a[:, :3] = 0; a[:, -3:] = 0; s = np.s_[y:y + h, x:x + w]; i = nd.distance_transform_edt(a < .3, return_distances=False, return_indices=True); C[s] = z['C'][i[0], i[1]]; q = z['N'][i[0], i[1]].copy(); q[..., 2] = np.maximum(q[..., 2], .05); N[s] = q / np.linalg.norm(q, axis=2, keepdims=True); O[s] = z['O'][i[0], i[1]]; A[s] = a; m = a > .5; gem = (z['C'][m] * z['O'][m][:, None]).mean(0); J.append(dict(naam=k, uv=[x / M, round(y / Mh, 7), w / M, round(h / Mh, 7)], b=b, h=round(b * h / w, 4), gem=[round(float(v), 4) for v in z['C'][m].mean(0)], ao=round(float(z['O'][m].mean()), 3)))
    im = np.dstack([np.clip(B.srgb(np.clip(C, 0, 1)), 0, 1), np.clip(A, 0, 1)]); Image.fromarray(np.uint8(im * 255 + .5)).save(f'{uit}/gras_c.webp', quality=84, method=5, alpha_quality=88, exact=True); Q = np.dstack([N[..., 0] * .5 + .5, N[..., 1] * .5 + .5, O]).reshape(Mh // 2, 2, M // 2, 2, 3).mean((1, 3)); Image.fromarray(np.uint8(np.clip(Q, 0, 1) * 255 + .5)).save(f'{uit}/gras_n.webp', quality=86, method=5)
    with open(js, 'w') as f: f.write('// gemaakt door tools/groen/gras.py: plaats in het vel (x, y, breed, hoog), breedte en hoogte in meters\nexport const GRAS = [\n%s\n];\n' % ',\n'.join('  ' + json.dumps(e) for e in J))
    print({f: os.path.getsize(f'{uit}/{f}') for f in ('gras_c.webp', 'gras_n.webp')})


if __name__ == '__main__':
    if sys.argv[1] == 'proef': t = time.time(); R = cel(sys.argv[2], 2, 24); toon(*R, sys.argv[3], 1, grond=(.10, .14, .22)); print(sys.argv[2], 'dekking', R[1].mean().round(2), 'beschutting', R[3][R[1] > .5].mean().round(2), round(time.time() - t, 1), 's')
    else: vel(sys.argv[2], sys.argv[3])

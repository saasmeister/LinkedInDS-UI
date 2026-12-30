"""Vormen voor de eigen chauffeur: één hoofd met vaste punten, gezichten en kapsels als verschuiving daarvan, stelschuiven, losse
haren, en kleding met het hele skelet (80 botten, dus met alle vingers).

  python chauffeur.py <map npz> <map lagen> <map plaatjes uit fotos.py> <keuze.py> <uit.bin>
"""
import sys, os, json, zlib, importlib.util, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from PIL import Image
from scipy.spatial import cKDTree
from skelet import Mens
from kop import Hoofd, Basis, zoek
from vorm import Net, Gezicht, proef
from huid import stap
from pak import lab, ao, oct_, HUID, HAAR, BOVEN, BROEK, SCHOEN, OOG, VAST, BRIL
MAAT = 16000.                                     # stappen per meter in de bestanden

# ---------- fijner maken ----------
def randen(T):
    """zijden van driehoeken: per zijde de twee punten, en per driehoek het nummer van zijn drie zijden"""
    e = np.sort(np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), 1); E, i = np.unique(e, axis=0, return_inverse=True); return E, i.ravel().reshape(3, -1).T

def loop(T, n, soort):
    """Loop-verfijning als lijst (rij, kolom, gewicht); op randen en waar de soort wisselt blijft de lijn scherp"""
    E, Et = randen(T); m = len(E); tel = np.bincount(Et.ravel(), minlength=m); s0, s1 = np.full(m, 99), np.full(m, -1); np.minimum.at(s0, Et.ravel(), np.repeat(soort, 3)); np.maximum.at(s1, Et.ravel(), np.repeat(soort, 3)); scherp = (tel != 2) | (s0 != s1); R, K, G = [], [], []
    def bij(r, k, g): R.append(r); K.append(k); G.append(np.broadcast_to(g, r.shape).astype('f8'))
    rij = np.arange(m) + n; f = np.where(scherp, .5, .375); bij(rij, E[:, 0], f); bij(rij, E[:, 1], f)
    for a, b, c in ((0, 1, 2), (1, 2, 0), (2, 0, 1)): e = Et[:, a]; g = ~scherp[e]; bij(rij[e[g]], T[g, c], .125)
    buur = np.zeros(n); np.add.at(buur, E.ravel(), 1); rand = np.zeros(n); np.add.at(rand, E[scherp].ravel(), 1); vast = (rand > 0) & (rand != 2) | (buur < 1); lijn = rand == 2; vrij = ~vast & ~lijn; b = np.where(buur > 3, 3 / (8 * np.maximum(buur, 1)), 3 / 16); eigen = np.where(vast, 1, np.where(lijn, .75, 1 - buur * b)); i = np.arange(n); bij(i, i, eigen)
    for a, c in ((0, 1), (1, 0)): p, q = E[:, a], E[:, c]; g = vrij[p]; bij(p[g], q[g], b[p[g]]); g = lijn[p] & scherp; bij(p[g], q[g], .125)
    return np.concatenate(R), np.concatenate(K), np.concatenate(G), E, n + m

def fijner(F, las, n):
    """driehoeken in vieren; nieuwe hoekpunten per zijde. geeft driehoeken, ouderpunten (a, b) en het gelaste nummer"""
    E, Et = randen(F); nv = len(las); m = nv + Et; T = np.concatenate([np.stack([F[:, 0], m[:, 0], m[:, 2]], 1), np.stack([F[:, 1], m[:, 1], m[:, 0]], 1), np.stack([F[:, 2], m[:, 2], m[:, 1]], 1), m]); ou = np.concatenate([np.stack([np.arange(nv)] * 2, 1), E]); L, _ = randen(las[F][(las[F][:, 0] != las[F][:, 1]) & (las[F][:, 1] != las[F][:, 2]) & (las[F][:, 0] != las[F][:, 2])]); sl = {tuple(e): i for i, e in enumerate(L)}; q = np.sort(las[E], 1); l2 = np.concatenate([las, [n + sl[tuple(e)] if tuple(e) in sl else e[0] for e in q]]).astype(int); return T, ou, l2

def top4(w):
    o = np.argsort(-w, 1)[:, :4]; g = np.take_along_axis(w, o, 1); g = g / np.maximum(g.sum(1, keepdims=True), 1e-9); g[g < .015] = 0; g /= np.maximum(g.sum(1, keepdims=True), 1e-9); G = np.round(g * 255).astype(int); G[:, 0] += 255 - G.sum(1); o = o.copy(); o[G == 0] = 0; return o.astype('u1'), G.astype('u1')

# ---------- kleding ----------
def verfijn(P, N, uv, w, T, soort):
    """kleding fijner maken zonder dat hij krimpt: nieuwe punten bollen mee met de normalen, blote huid wordt echt glad gemaakt"""
    las = np.unique(np.round(P * 1e5).astype(int), axis=0, return_inverse=True)[1].ravel(); n = las.max() + 1; lt = las[T]; T = T[(lt[:, 0] != lt[:, 1]) & (lt[:, 1] != lt[:, 2]) & (lt[:, 0] != lt[:, 2])]; T2, ou, l2 = fijner(T, las, n); a, b = ou.T; m = (P[a] + P[b]) / 2; pa = m - ((m - P[a]) * N[a]).sum(1, keepdims=True) * N[a]; pb = m - ((m - P[b]) * N[b]).sum(1, keepdims=True) * N[b]; d = ((pa + pb) / 2 - m) * .75; tel = np.bincount(l2, minlength=l2.max() + 1); d = np.stack([np.bincount(l2, d[:, c], l2.max() + 1) for c in range(3)], 1) / np.maximum(tel, 1)[:, None]; Q = m + d[l2]
    Tl = las[T]; st = soort[T].min(1); R, K, G, E, n2 = loop(Tl, n, (st == HUID).astype(int)); Pl = np.zeros((n, 3)); Pl[las] = P; S = np.zeros((n2, 3)); np.add.at(S, R, Pl[K] * G[:, None]); z = np.zeros(n2); np.maximum.at(z, l2[T2.ravel()], np.tile(np.repeat((st != HUID).astype(float), 3), 4)); g = z[l2] < .5; Q[g] = S[l2[g]]
    n_ = N[a] + N[b]; n_ /= np.maximum(np.linalg.norm(n_, axis=1, keepdims=True), 1e-9); H = np.zeros((n2, 3)); fn = np.cross(Q[T2[:, 1]] - Q[T2[:, 0]], Q[T2[:, 2]] - Q[T2[:, 0]])
    for c in range(3): np.add.at(H, l2[T2[:, c]], fn)
    H /= np.maximum(np.linalg.norm(H, axis=1, keepdims=True), 1e-9); n_[g] = H[l2[g]]; return Q, n_, (uv[a] + uv[b]) / 2, (w[a] + w[b]) / 2, T2, np.where(a == b, soort[a], np.minimum(soort[a], soort[b]))

HANDSCHOEN = {'t15', 'd11'}
def hals(n):
    """huidkleur aan de voorkant van de hals, uit de hoofdfoto (0-255)"""
    return np.median(np.asarray(Image.open(f'{os.path.dirname(NPZ.rstrip("/"))}/tex/{n}.head_color.webp').convert('RGB').resize((512, 512)))[276:304, 132:380].reshape(-1, 3), 0)
def soorten(m, L, foto, toon='', vel=None):
    """wat voor stof is elke driehoek van het lijf: huid, bovenkleding, broek, schoen of iets dat zijn kleur houdt. vel: huidkleur als de handen handschoenen dragen"""
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    uv = m.uv[L].copy(); uv[..., 1] = 1 - uv[..., 1]; key = np.unique(np.c_[m.lv[L].ravel(), np.round(uv.reshape(-1, 2) * 4096)].astype(int), axis=0, return_inverse=True)[1].ravel(); T = key.reshape(-1, 3); n = key.max() + 1; el = connected_components(coo_matrix((np.ones(len(T) * 2), (np.r_[T[:, 0], T[:, 1]], np.r_[T[:, 1], T[:, 2]])), (n, n)), directed=False)[1][T[:, 0]]
    mid = uv.mean(1); H, B = foto.shape[:2]; kl = foto[np.clip((mid[:, 1] * H).astype(int), 0, H - 1), np.clip((mid[:, 0] * B).astype(int), 0, B - 1)]; P = m.co[m.lv[L]]; op = np.linalg.norm(np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]), axis=1) + 1e-12; w = m.w / np.maximum(m.w.sum(1, keepdims=True), 1e-9); W = w[m.lv[L]].mean(1); naam = [b.replace('Bip01 ', '') for b in m.B]; g = lambda *q: [i for i, b in enumerate(naam) if any(x in b for x in q)]
    hand, voet, been = g('Hand', 'Finger'), g('Foot', 'Toe'), g('Thigh', 'Calf'); gem = lambda t: np.array([np.average(kl[t][:, c], weights=op[t]) for c in range(3)]); vingers = W[:, g('Finger')].sum(1) > .8; bloot = vel is None; vel = lab(gem(vingers) if bloot else vel); z = np.zeros(len(L), 'u1'); uit = []
    for i in np.unique(el):
        t = el == i; a, q = W[t], op[t]; f = lambda k: (a[:, k].sum(1) * q).sum() / q.sum(); c = gem(t); d = np.linalg.norm((lab(c) - vel) * [.45, 1, 1]); h, vo, b = f(hand), f(voet), f(been)
        z[t] = (HUID if d < 24 and bloot else VAST) if h > .5 else SCHOEN if vo > .5 and (d > 9 or not bloot) else HUID if d < 10 else BROEK if b > .5 else BOVEN
        if q.sum() < 2.5e-3 and z[t][0] in (BOVEN, BROEK): z[t] = VAST
        if q.sum() > .006: uit.append(f"{'huid haar boven broek schoen oog vast bril'.split()[z[t][0]]}({d:.0f}, {q.sum() * 50:.0f}dm2)")
    if toon: print('   ', toon, *uit, flush=True)
    return z, kl, op

# ---------- stelschuiven ----------
def schuiven(net):
    """per schuif een verschuiving per punt bij stand 1 (assen van het hoofd: x omhoog, y naar voren, z links)"""
    B = net.B; g = B.soort == 0
    def plek(u, t): ti, w, _ = zoek(np.array([[u, 1 - t]]), B.uv[B.F[B.soort[B.F].max(1) == 0]]); return (B.P[B.F[B.soort[B.F].max(1) == 0]][ti] * w[..., None]).sum(1)[0]
    P, N = net.P, net.normaal(net.P); L = {k: plek(*v) for k, v in dict(punt=(.5, .345), brug=(.5, .285), vleugel=(.548, .355), kin=(.5, .455), kaak=(.665, .425), juk=(.625, .315), wang=(.60, .375), mond=(.5, .404), hoek=(.565, .402), boven=(.5, .392), onder=(.5, .418), brauw=(.575, .245), oog=(.57, .28), voor=(.5, .19), oor=(.755, .345)).items()}; s = np.sign(L['oog'][2]); huid = np.zeros(net.n); huid[B.las[B.soort == 0]] = 1; vw = (B.soort == 0).astype(float); tl = net.las(1 - B.uv[:, 1], vw); ul = net.las(B.uv[:, 0], vw); G = {}
    def bol(p, r, rx=None, beide=False):
        r = np.array([rx or r, r, r]) if np.isscalar(r) else np.array(r); f = lambda q: np.exp(-(((P - q) / r) ** 2).sum(1) * 1.2); return np.maximum(f(p), f(p * [1, 1, -1])) if beide else f(p)
    x, y, z = np.eye(3); zz = P[:, 2:3]; kant = np.sign(zz)
    G['neusbreed'] = bol(L['vleugel'] * [1, 1, 0], .017)[:, None] * zz * z * .34
    G['neuslang'] = bol(L['punt'], .017)[:, None] * (y * .0062 - x * .0016)
    G['neusbrug'] = bol(L['brug'] * [1, 1, 0], [.016, .02, .010])[:, None] * y * .0046
    G['neuspunt'] = bol(L['punt'], .013)[:, None] * x * .0052
    G['kaak'] = (bol(L['kaak'], [.034, .040, .030], beide=True) * huid)[:, None] * kant * z * .0095
    G['kin'] = bol(L['kin'], [.017, .024, .021])[:, None] * y * .0085
    G['kinlang'] = (stap(L['mond'][0], L['kin'][0], P[:, 0]) * bol(L['kin'], [.040, .050, .045]))[:, None] * -x * .0085
    G['juk'] = bol(L['juk'], [.017, .022, .018], beide=True)[:, None] * (kant * z * .0052 + y * .0022)
    G['wang'] = bol(L['wang'], [.022, .026, .020], beide=True)[:, None] * (kant * z * .0068 + y * .0022)
    G['mondbreed'] = bol(L['mond'], [.013, .022, .034])[:, None] * zz * z * .17
    G['lippen'] = bol(L['mond'], [.0085, .014, .022])[:, None] * (y * .0038 + np.sign(P[:, :1] - L['mond'][0]) * np.minimum(np.abs(P[:, :1] - L['mond'][0]) / .005, 1) * x * .0018)
    G['brauw'] = bol(L['brauw'], [.012, .016, .022], beide=True)[:, None] * (x * .0040 + y * .0006)
    G['oren'] = (stap(.695, .725, np.abs(ul - .5) + .5) * (1 - stap(.785, .81, np.abs(ul - .5) + .5)) * stap(.24, .28, tl) * (1 - stap(.41, .45, tl)))[:, None] * (kant * z * .0070 + y * .0010)
    G['voorhoofd'] = bol(L['voor'], [.030, .030, .050])[:, None] * y * .0058
    kern = (P * huid[:, None])[(tl > .46) & (net.soort == 0)].mean(0); wn = stap(.44, .50, tl) * huid; d = P - kern; d[:, 0] = 0; G['nek'] = wn[:, None] * d * .11
    return G, L, tl

# ---------- losse haren ----------
def huidkleur(kl):
    """kan dit huid zijn? Zo telt een fel vest naast de hals niet mee"""
    c = np.maximum(kl / 255., .02) ** 2.2; a, b = c[..., 0] / c[..., 1], c[..., 1] / c[..., 2]; return (a > 1.45) & (a < 3.2) & (b > 1.1) & (b < 2.4)

def losse(m, net, S, soort):
    """losse haarstukken van iemand: bij = welke punten van zijn schedel het dichtst bij zijn"""
    h = Hoofd(S); H = h.H; R = H[:3, :3]; uit = []
    for deel, g in ((0, None), (1, 'opacity')):
        if deel == 0: q = h.soort == 3; L = h.L[q]
        else:
            i = [k for k, x in enumerate(m.mat) if 'opacity' in x and 'glasses' not in x]; q = np.isin(m.tm, i); L = m.tl[q]
        if not len(L): continue
        uit.append((deel, L))
    if not uit: return None
    L = np.concatenate([x for _, x in uit]); D = np.concatenate([np.full(len(x), d) for d, x in uit]); P = (m.co @ R.T + H[:3, 3])[m.lv[L]]; N = m.cn[L] @ R.T; uv = m.uv[L]; w = (m.w / np.maximum(m.w.sum(1, keepdims=True), 1e-9))[m.lv[L]]; return P, N, uv, w, D

def ooghaar(P, D, oog):
    """wimpers zijn de kleine kaartjes vlak bij de ogen"""
    c = P.mean(1); return (D == 1) & (np.minimum(np.linalg.norm(c - oog, axis=1), np.linalg.norm(c - oog * [1, 1, -1], axis=1)) < .026)

def bind(Q, K):
    """drie dichtstbijzijnde schedelpunten met gewicht, en wat er dan nog over is"""
    d, i = cKDTree(K).query(Q, k=3); w = 1 / np.maximum(d, 1e-4) ** 2; w /= w.sum(1, keepdims=True); g = np.round(w * 255).astype(int); g[:, 0] += 255 - g.sum(1); return i, g, Q - (K[i] * (g / 255.)[..., None]).sum(1)

class Schrijver:
    def __init__(s): s.b = bytearray()
    def __call__(s, a, soort):
        """kolommen met verschillen erin en de bytes op volgorde van gewicht, dat pakt het kleinst in"""
        a = np.asarray(a); a = (np.round(a) if a.dtype.kind == 'f' else a).astype(soort); a = a.reshape(len(a), -1); o = len(s.b)
        for c in range(a.shape[1]):
            d = a[:, c].copy(); d[1:] = a[1:, c] - a[:-1, c]; u = np.frombuffer(d.tobytes(), 'u1').reshape(-1, a.itemsize); s.b += u.T.tobytes()
        return [o, a.shape[0], a.shape[1], np.dtype(soort).str.lstrip('<|')]

def uniek(cols, T):
    """dubbele hoekpunten samenvoegen; T wijst naar rijen van cols"""
    k = np.concatenate([np.asarray(c).reshape(len(c), -1).astype('i8') for c in cols], 1); u, e, i = np.unique(k, axis=0, return_index=True, return_inverse=True); return e, i.ravel()[T]

if __name__ == '__main__':
    NPZ, LAAG, FOTO, KIES, UIT = sys.argv[1:]; sp = importlib.util.spec_from_file_location('kiezen', KIES); k = importlib.util.module_from_spec(sp); sp.loader.exec_module(k); f_ = lambda n: f'{NPZ}/{n}.npz'; B = Basis(f_('Business_Male_04')); net = Net(B); S = Schrijver(); J = dict(maat=MAAT)
    ok = lambda F: (B.las[F][:, 0] != B.las[F][:, 1]) & (B.las[F][:, 1] != B.las[F][:, 2]) & (B.las[F][:, 0] != B.las[F][:, 2]); F = B.F[ok(B.F)]; R, K, G, E, n2 = loop(B.las[F], net.n, B.soort[F].min(1)); T2, ou, l2 = fijner(F, B.las, net.n); a, b = ou.T; w = B.w / np.maximum(B.w.sum(1, keepdims=True), 1e-9); st = np.maximum(B.soort[a], B.soort[b]); b4, w4 = top4((w[a] + w[b]) / 2); o = np.lexsort((K, R)); R, K, G = R[o], K[o], G[o]; _, sg = np.unique(np.c_[l2, st], axis=0, return_inverse=True)
    uv = (B.uv[a] + B.uv[b]) / 2; J['kop'] = dict(n1=int(net.n), n2=int(n2), P=S(net.P * MAAT, 'i2'), tel=S(np.bincount(R, minlength=n2), 'u1'), kol=S(K, 'u2'), gew=S(G * 65535, 'u2'), las=S(l2, 'u2'), glad=S(sg.ravel(), 'u2'), uv=S(np.stack([uv[:, 0], 1 - uv[:, 1]], 1) * 65535, 'u2'), soort=S(st, 'u1'), b=S(b4, 'u1'), w=S(w4, 'u1'), T=S(T2, 'u2')); print('hoofd', net.n, '->', n2, 'punten,', len(l2), 'hoekpunten,', len(T2), 'driehoeken')
    sch, L, tl = schuiven(net); J['schuif'] = {q: S(v * MAAT * 4, 'i2') for q, v in sch.items()}; J['merk'] = {q: [round(float(x), 5) for x in v] for q, v in L.items()}; J['nek'] = S(stap(.45, .52, tl) * 255, 'u1')
    # skelet per soort lijf
    J['skelet'] = {}
    for g, n in (('m', 'Business_Male_04'), ('v', 'Female_Adult_01')):
        m = Mens(f_(n)); Z = []
        for q in 'LR':
            f, t = m.B.index(f'Bip01 {q} Foot'), m.B.index(f'Bip01 {q} Toe0'); ww = m.w[:, [f, t]].sum(1) > .5 * m.w.sum(1); p = m.co[ww]; laag = p[p[:, 2] < p[:, 2].min() + .02]; h, e = laag[np.argmax(laag[:, 1])], laag[np.argmin(laag[:, 1])]
            for x, bb in ((h, f), (e, t)): Z.append([round(float(c), 5) for c in (m.Gi[bb] @ [*x, 1])[:3]])
        J['skelet'][g] = dict(bot=[x.replace('Bip01 ', '') for x in m.B], ouder=[int(x) for x in m.P], rust=[[round(float(c), 6) for c in M[:3].ravel()] for M in m.G0], zool=Z)
    lagen = lambda n: np.load(f'{LAAG}/{n}.npz'); alfa = lambda id: np.asarray(Image.open(f'{FOTO}/{id}_k.webp').convert('RGBA'))[..., 3]; LH = {'Female_Adult_03', 'Female_Adult_05', 'Female_Adult_08', 'Female_Adult_14', 'Business_Female_02', 'Business_Female_03', 'Female_Adult_12', 'Male_Adult_01', 'Medical_Male_01', 'Business_Male_01', 'Female_Party_01', 'Female_Adult_13', 'Male_Adult_18'}; gz = lambda n, h=None: Gezicht(net, f_(n), dict(eigen=lagen(n)['eigen'], haar=lagen(n)['haar'] if h is None else h), n not in LH)
    sexe = lambda n: 'v' if 'Female' in n else 'm'; js = lambda id: json.load(open(f'{FOTO}/{id}.json')); oog = net.P[net.soort == 2]; oog = oog[oog[:, 2] > 0].mean(0)
    J['gezicht'] = [];
    for id, n in k.GEZ: g = gz(n); q = js(id); J['gezicht'].append(dict(id=id, g=sexe(n), D=S(g.D * MAAT, 'i2'), toon=q['toon'], hals=q['hals'], brauw=q['brauw']))
    print('gezichten', len(J['gezicht']), len(S.b) // 1024, 'kB'); J['haar'] = []; wimper = None
    for id, n, naam, *_ in k.HAAR:
        g = gz(n, alfa(id)); q = js(id); d = dict(id=id, g=sexe(n), naam=naam, O=S(g.O * MAAT, 'i2')); m = Mens(f_(n)); x = losse(m, net, f_(n), 3)
        if x:
            P, N, uv, ww, D = x; huid = np.flatnonzero(net.soort == 0); og = oog + (np.array([0, 0, 0]) if sexe(n) == 'm' else net.las(g.P)[net.soort == 2][net.P[net.soort == 2][:, 2] > 0].mean(0) - oog); wi = ooghaar(P, D, og); weg = (P.mean(1)[:, 0] < -.12) & (P.mean(1)[:, 1] > 0) & (np.abs(P.mean(1)[:, 2]) < .07) if id == 'k13' else (uv.mean(1)[:, 0] < .075) & (uv.mean(1)[:, 1] > .965) & (D == 0) if id == 'k10' else np.full(len(P), id == 'h15')   # kettingen horen niet bij het haar; de losse plukken van h15 houden midden op de slaap op
            for soort, t in (('los', ~wi & ~weg), ('wimper', wi)):
                if not t.any() or soort == 'wimper' and (wimper or id != 'k1'): continue
                p, nn, uu, w_, dd = P[t].reshape(-1, 3), N[t].reshape(-1, 3), uv[t].reshape(-1, 2), ww[t].reshape(-1, 80), np.repeat(D[t], 3); i, gw, rest = bind(p, g.kaal[huid]); i = huid[i]; bb, bw = top4(w_); C = [np.round(rest * MAAT), np.round(oct_(nn) * 127), np.round(np.c_[uu[:, 0], 1 - uu[:, 1]] * 8192), i, gw, bb, bw, dd]; e, T = uniek(C, np.arange(len(p)).reshape(-1, 3)); r = dict(p=S(C[0][e], 'i2'), n=S(C[1][e], 'i1'), uv=S(C[2][e], 'i2'), i=S(i[e], 'u2'), g=S(gw[e], 'u1'), b=S(bb[e], 'u1'), w=S(bw[e], 'u1'), deel=S(dd[e], 'u1'), T=S(T, 'u2'))
                if soort == 'los': d['los'] = r; d['nd'] = len(T)
                else: wimper = J['wimper'] = r
        J['haar'].append({**d, 'kleur': q['kleur'], 'kaart': q.get('kaart')}); print('  ', id, n, naam, 'los', d.get('nd', 0), 'volume mm', round(float(np.linalg.norm(g.O, axis=1).max() * 1000), 1), flush=True)
    J['baard'] = [dict(id=id, naam=naam, vak=js(id)['vak'], kleur=js(id)['kleur']) for id, n, naam in k.BAARD]; J['kleed'] = []
    basisT = B.uv[B.F[B.soort[B.F].max(1) == 0]]
    for id, n, naam in k.KLE:
        m = Mens(f_(n)); i = [q for q, x in enumerate(m.mat) if 'body' in x][0]; L_ = m.tl[m.tm == i]; foto = np.asarray(Image.open(f'{os.path.dirname(NPZ.rstrip("/"))}/tex/{n}.body_color.webp').convert('RGB')); z, kl, op = soorten(m, L_, foto, f'{id} {naam}', hals(n) if id in HANDSCHOEN else None); h = Hoofd(f_(n)); q = h.soort == 0; uvh = h.uv[q]; dd = zoek(uvh.reshape(-1, 2), basisT)[2].reshape(-1, 3); buiten = (dd.max(1) > .0015) & (1 - uvh[..., 1].mean(1) > .5) & (np.abs(uvh[..., 0].mean(1) - .5) < .30); Lh = h.L[q][buiten]
        LL = np.concatenate([L_, Lh]); zz = np.concatenate([z, np.full(len(Lh), 8, 'u1')]); w = m.w / np.maximum(m.w.sum(1, keepdims=True), 1e-9); hv = LL.ravel(); e, T = uniek([m.lv[hv], np.round(m.cn[hv] * 60), np.round(m.uv[hv] * 16384), np.repeat(zz, 3)], np.arange(len(hv)).reshape(-1, 3)); P0, N0, U0, W0, Z0 = m.co[m.lv[hv]][e], m.cn[hv][e], np.c_[m.uv[hv][e][:, 0], 1 - m.uv[hv][e][:, 1]], w[m.lv[hv]][e], np.repeat(zz, 3)[e]; Z1 = np.where(Z0 == 8, HUID, Z0); P, N, U, W_, T2, _ = verfijn(P0, N0, U0, W0, T, Z1)
        # soort van de nieuwe punten: binnen een driehoek hetzelfde, dus via de driehoeken
        Zt = np.tile(zz[: len(zz)] if len(T2) // 4 == len(zz) else Z0[T].max(1), 4)[: len(T2)] if len(T2) == 4 * len(T) else None
        if Zt is None: las = np.unique(np.round(P0 * 1e5).astype(int), axis=0, return_inverse=True)[1].ravel()[T]; g_ = (las[:, 0] != las[:, 1]) & (las[:, 1] != las[:, 2]) & (las[:, 0] != las[:, 2]); Zt = np.tile(Z0[T].max(1)[g_], 4)
        hoek = T2.ravel(); C = [np.round(P * MAAT), np.round(oct_(N) * 127), np.round(np.clip(U, 0, 1) * 65535)]; A = np.clip(ao(P, N, T2, P, 64), 0, 1); bb, bw = top4(W_); e, T3 = uniek([hoek, np.repeat(Zt, 3)], np.arange(len(hoek)).reshape(-1, 3)); v = hoek[e]; ze = np.repeat(Zt, 3)[e]; keer = Zt == 8; T3 = np.concatenate([T3[~keer], T3[keer]])
        gem = lambda t: [round(float(x), 4) for x in np.average(np.where(kl[t] > 10, ((kl[t] / 255. + .055) / 1.055) ** 2.4, kl[t] / 255. / 12.92), axis=0, weights=op[t])] if t.any() else None; g = gz(n); eigen = gem((z == HUID) & huidkleur(kl))
        if id in HANDSCHOEN or not eigen or eigen[0] < .1: q = hals(n) / 255; eigen = [round(float(x), 4) for x in np.where(q > .0405, ((q + .055) / 1.055) ** 2.4, q / 12.92)]
        J['kleed'].append(dict(id=id, g=sexe(n), naam=naam, nv=len(v), nh=int(keer.sum()), D=S(g.D * MAAT, 'i2'), p=S(C[0][v], 'i2'), n=S(C[1][v], 'i1'), uv=S(C[2][v], 'u2'), b=S(bb[v], 'u1'), w=S(bw[v], 'u1'), z=S(ze, 'u1'), ao=S(A[v] * 255, 'u1'), T=S(T3, 'u2'), huid=eigen, boven=gem(z == BOVEN), broek=gem(z == BROEK), schoen=gem(z == SCHOEN))); assert len(v) < 65536; print('  ', id, n, len(v), 'punten', len(T3), 'driehoeken, hals', int(keer.sum()), flush=True)
    kop = json.dumps(J, separators=(',', ':'), ensure_ascii=False).encode(); kop += b' ' * (-len(kop) % 4); raw = b'CHAU' + len(kop).to_bytes(4, 'little') + kop + bytes(S.b); c = zlib.compressobj(9, zlib.DEFLATED, -15); z = c.compress(raw) + c.flush(); os.makedirs(os.path.dirname(UIT), exist_ok=True); open(UIT, 'wb').write(z); print(os.path.basename(UIT), len(raw) // 1024, 'kB ->', len(z) // 1024, 'kB')

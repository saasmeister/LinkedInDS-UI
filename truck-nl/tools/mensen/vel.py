"""Van een mens uit de bibliotheek één textuurvel maken en de punten daarop zetten.

  python -I vel.py <map bron> <map npz> <uitmap> Male_Adult_07 ...

Uit: <naam>_k.webp  1024 x 2048: kleur (bovenste 1536 rijen) en daaronder de doorzichtigheid van de onderste 512 rijen
     <naam>_n.webp  1024 x 768 grijs: links de x en rechts de y van de normaal, op halve maat
     <naam>.vel.npz uv per hoek, welke driehoeken blijven en welk soort stof een hoek is
"""
import sys, os, glob, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from PIL import Image
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
import skelet as K
B, H0, H1 = 1024, 1024, 512
LOS = ('opacity', 'glasses')     # stof met doorzichtige delen: haar en een bril

def eilanden(m):
    uv = m.uv.copy(); uv[:, 1] = 1 - uv[:, 1]; key = np.unique(np.c_[m.lv, np.round(uv * 4096)].astype(int), axis=0, return_inverse=True)[1].ravel(); T = key[m.tl]; n = key.max() + 1
    g = coo_matrix((np.ones(len(T) * 2), (np.r_[T[:, 0], T[:, 1]], np.r_[T[:, 1], T[:, 2]])), (n, n)); return uv, connected_components(g, directed=False)[1][T[:, 0]]

def pak(R, W, H):
    """rechthoeken (b, h) laag voor laag in W x H leggen (skyline); None als het niet past"""
    S = [(0, 0, W)]; uit = [None] * len(R)
    for i in sorted(range(len(R)), key=lambda i: (-R[i][1], -R[i][0])):
        b, h = R[i]; best = None
        for j in range(len(S)):
            x = S[j][0]; y = 0; r = b; k = j
            if x + b > W: continue
            while r > 0 and k < len(S): y = max(y, S[k][1]); r -= S[k][2]; k += 1
            if y + h <= H and (best is None or (y + h, x) < best[:2]): best = (y + h, x, y)
        if best is None: return None
        t, x, y = best; uit[i] = (x, y); N = []
        for a, c, w in S:
            if a + w <= x or a >= x + b: N.append((a, c, w)); continue
            if a < x: N.append((a, c, x - a))
            if a + w > x + b: N.append((x + b, c, a + w - x - b))
        N.append((x, t, b)); S = sorted(N)
    return uit

def vul(vel, nor, nu, m, ok):
    """lege plekken op het vel krijgen de kleur van het dichtstbijzijnde gebruikte punt: anders lopen er in de verte donkere naden over de kleding"""
    from PIL import ImageDraw; from scipy.ndimage import binary_dilation, distance_transform_edt
    H, W = vel.shape[:2]; M = Image.new('L', (W, H)); d = ImageDraw.Draw(M)
    for q in nu[m.tl[ok]] * [W, H]: d.polygon([tuple(x) for x in q], fill=1, outline=1)
    a = binary_dilation(np.asarray(M) > 0, iterations=2); i = distance_transform_edt(~a, return_distances=False, return_indices=True); vel[..., :3] = vel[i[0], i[1], :3]; nor[:] = nor[i[0], i[1]]

def maak(bron, npz, uit, n):
    m = K.Mens(f'{npz}/{n}.npz'); D = glob.glob(f'{bron}/Assets/Avatars/*/{n}/Textures')[0]; uv, el = eilanden(m); px = uv * 2048; soort = [x.split('_')[-1] for x in m.mat]
    kaart = lambda s, k: (glob.glob(f'{D}/*_{s}_{k}.tga') or glob.glob(f'{D}/*_{s}_opacity_{k}.tga') or [None])[0]; K_ = {}; N_ = {}
    def beeld(f, z='RGB'): im = Image.open(f).convert(z); return np.asarray(im if im.size == (2048, 2048) else im.resize((2048, 2048), Image.BICUBIC))
    for s in soort:
        if not kaart(s, 'color'): print(n, 'geen kleurkaart voor', s, [os.path.basename(x) for x in glob.glob(D + '/*')])
        K_[s] = beeld(kaart(s, 'color'), 'RGBA'); f = kaart(s, 'normal'); N_[s] = beeld(f) if f and s not in LOS else np.full((2048, 2048, 3), 128, 'u1')
    vel = np.zeros((H0 + H1, B, 4), 'u1'); nor = np.full((H0 + H1, B, 2), 128, 'u1'); vel[..., 3] = 255
    def leg(s, x0, y0, x1, y1, X, Y, b, h, m_=0):
        """bronvak (pixels) verkleind op het vel zetten"""
        q = (x0, y0, x1, y1); a = Image.fromarray(K_[s]); rgb = a.convert('RGB').resize((b, h), Image.LANCZOS, box=q); al = a.getchannel('A').resize((b, h), Image.BOX, box=q); vel[Y:Y + h, X:X + b, :3] = np.asarray(rgb); vel[Y:Y + h, X:X + b, 3] = np.asarray(al) if s in LOS else 255; nn = Image.fromarray(N_[s]).resize((b, h), Image.BOX, box=q); nor[Y:Y + h, X:X + b] = np.asarray(nn)[..., :2]
    leg('body', 0, 0, 2048, 2048, 0, 0, B, H0); weg = np.zeros(len(m.tm), bool); V = []      # vakken: soort, rechthoek, driehoeken
    for si, s in enumerate(soort):
        if s == 'body': continue
        for i in np.unique(el[m.tm == si]):
            t = el == i; q = px[m.tl[t].ravel()]; r = [*np.maximum(q.min(0) - 10, 0), *np.minimum(q.max(0) + 10, 2048)]
            if s == 'head' and r[2] < 420 and r[1] > 1230: weg |= t; continue          # binnenkant van de mond
            for v in V:
                w = v[1]; ov = max(0, min(r[2], w[2]) - max(r[0], w[0])) * max(0, min(r[3], w[3]) - max(r[1], w[1]))
                if v[0] == s and ov > .7 * (r[2] - r[0]) * (r[3] - r[1]): v[1] = [min(r[0], w[0]), min(r[1], w[1]), max(r[2], w[2]), max(r[3], w[3])]; v[2] |= t; break
            else: V.append([s, r, t])
    f = lambda s, r: min(1.35, .75 + 60 / max(r[2] - r[0], r[3] - r[1])) if s in LOS else 1.15 if max(r[2] - r[0], r[3] - r[1]) < 300 else 1.
    lo, hi, best = .05, .42, None
    for _ in range(14):
        z = (lo + hi) / 2; R = [(max(4, int(np.ceil((r[2] - r[0]) * z * f(s, r)))), max(4, int(np.ceil((r[3] - r[1]) * z * f(s, r))))) for s, r, _ in V]; P = pak(R, B, H1)
        if P: best = (z, R, P); lo = z
        else: hi = z
    z, R, P = best; uit_uv = px / 2048.; nu = np.zeros_like(uv); hoek = m.tl; b = m.tm == soort.index('body'); nu[hoek[b].ravel()] = px[hoek[b].ravel()] / 2 / [B, H0 + H1]
    for (s, r, t), (w, h), (X, Y) in zip(V, R, P): leg(s, *r, X, H0 + Y, w, h); q = hoek[t].ravel(); nu[q] = (np.array([X, H0 + Y]) + (px[q] - r[:2]) * [w / (r[2] - r[0]), h / (r[3] - r[1])]) / [B, H0 + H1]
    st = np.zeros(len(m.tm), 'u1')
    for si, s in enumerate(soort): st[m.tm == si] = {'body': 0, 'head': 1, 'opacity': 2, 'glasses': 2, 'helmet': 3}.get(s, 0)
    vul(vel, nor, nu, m, ~weg); os.makedirs(uit, exist_ok=True); al = np.repeat(vel[H0:, :, 3:], 3, 2); Image.fromarray(np.concatenate([vel[..., :3], al])).save(f'{uit}/{n}_k.webp', quality=88, method=6)
    q = np.asarray(Image.fromarray(np.dstack([nor, nor[..., :1]])).resize((B // 2, (H0 + H1) // 2), Image.BOX)); Image.fromarray(np.concatenate([q[..., 0], q[..., 1]], 1)).save(f'{uit}/{n}_n.webp', quality=86, method=6)
    np.savez_compressed(f'{uit}/{n}.vel.npz', uv=nu.astype('f4'), blijft=~weg, st=st); print(n, f'gezicht op {z:.3f}', 'vakken', len(V), 'mond weg', weg.sum(), 'kB', os.path.getsize(f'{uit}/{n}_k.webp') // 1024, os.path.getsize(f'{uit}/{n}_n.webp') // 1024, flush=True)

if __name__ == '__main__':
    bron, npz, uit, *N = sys.argv[1:]
    for n in N: maak(bron, npz, uit, n)

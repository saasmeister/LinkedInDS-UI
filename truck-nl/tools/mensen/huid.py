"""Gezichtsfoto's uit elkaar halen: schone huid zonder haar, en haar, wenkbrauwen en baard als losse lagen.
Alles in lineair licht; plekken in de foto als (u, t) met t van boven naar beneden."""
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter, zoom, uniform_filter, maximum_filter, minimum_filter, distance_transform_edt
W = 2048
lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 0) ** (1 / 2.4) - .055)
def lees(f, n=W, mode='RGB'):
    im = Image.open(f).convert(mode); im = im if im.width == n else im.resize((n, n), Image.LANCZOS); return np.asarray(im, 'f4') / 255
def veelhoek(P, n=W, zacht=0):
    """masker van een of meer veelhoeken in (u, t); zacht = vervaging in beeldpunten bij 2048"""
    im = Image.new('L', (n, n)); d = ImageDraw.Draw(im)
    for p in P: d.polygon([(u * n, t * n) for u, t in p], fill=255)
    m = np.asarray(im, 'f4') / 255; return gaussian_filter(m, zacht * n / W) if zacht else m
sp = lambda P: [P, [(1 - u, t) for u, t in P]]
def klein(a, k):
    h, w = a.shape[:2]; return a.reshape(h // k, k, w // k, k, *a.shape[2:]).mean((1, 3))
def groot(a, k):
    z = (k, k) + (1,) * (a.ndim - 2); h, w = a.shape[:2]; b = np.pad(a, [(1, 1), (1, 1)] + [(0, 0)] * (a.ndim - 2), 'edge'); y = (np.arange(h * k) + .5) / k + .5; x = (np.arange(w * k) + .5) / k + .5; y0, x0 = y.astype(int), x.astype(int); fy, fx = (y - y0).astype('f4'), (x - x0).astype('f4'); e = (slice(None), None) + (None,) * (a.ndim - 2); g = (None, slice(None)) + (None,) * (a.ndim - 2)
    r0 = b[y0][:, x0] * (1 - fx[g]) + b[y0][:, x0 + 1] * fx[g]; r1 = b[y0 + 1][:, x0] * (1 - fx[g]) + b[y0 + 1][:, x0 + 1] * fx[g]; return r0 * (1 - fy[e]) + r1 * fy[e]
def vul(C, w):
    """gaten opvullen: van grof naar fijn, waar w = 0 komt het gemiddelde van de omgeving"""
    P = [(C * w[..., None], w)]
    while P[-1][1].shape[0] > 2: a, b = P[-1]; P.append((klein(a, 2), klein(b, 2)))
    a, b = P[-1]; u = np.broadcast_to(a.sum((0, 1)) / max(1e-9, b.sum()), a.shape).copy()
    for a, b in P[::-1]:
        if u.shape[0] != a.shape[0]: u = groot(u, 2)
        k = np.clip(b * 4, 0, 1)[..., None]; u = u * (1 - k) + a / np.maximum(b, 1e-6)[..., None] * k
    return u
def waas(C, w, s): b = gaussian_filter(w, s); return np.stack([gaussian_filter(C[..., i] * w, s) for i in range(C.shape[2])], -1) / np.maximum(b, 1e-5)[..., None], b
stap = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))

WENKBR = sp([(.362, .262), (.378, .240), (.42, .226), (.462, .234), (.486, .250), (.486, .270), (.456, .264), (.425, .257), (.396, .266), (.370, .280)])
OOR = sp([(.205, .315), (.222, .288), (.250, .283), (.274, .302), (.279, .36), (.272, .41), (.248, .418), (.226, .39), (.210, .35)])
OOG = sp([(.385, .286), (.40, .262), (.43, .254), (.465, .264), (.478, .288), (.46, .304), (.43, .308), (.40, .302)])
MOND = [[(.435, .402), (.46, .386), (.50, .384), (.54, .386), (.565, .402), (.54, .424), (.50, .432), (.46, .424)]]
NEUS = [[(.452, .33), (.50, .32), (.548, .33), (.556, .36), (.53, .374), (.50, .376), (.47, .374), (.444, .36)]]
ZEKER = [[(.375, .20), (.40, .175), (.50, .165), (.60, .175), (.625, .20), (.63, .24), (.655, .30), (.67, .36), (.66, .42), (.62, .455), (.50, .48), (.38, .455), (.34, .42), (.33, .36), (.345, .30), (.37, .24)]]
BOVEN = [[(.375, .20), (.40, .175), (.50, .165), (.60, .175), (.625, .20), (.63, .24), (.655, .30), (.655, .345), (.57, .345), (.56, .30), (.44, .30), (.43, .345), (.345, .345), (.345, .30), (.37, .24)]]
EIGEN = [[(.33, .215), (.355, .175), (.40, .15), (.50, .14), (.60, .15), (.645, .175), (.67, .215), (.695, .27), (.72, .285), (.735, .262), (.765, .262), (.795, .30), (.79, .37), (.765, .425), (.80, .45), (.90, .47), (.995, .47), (.995, .80), (.005, .80), (.005, .47), (.10, .47), (.20, .45), (.235, .425), (.21, .37), (.205, .30), (.235, .262), (.265, .262), (.28, .285), (.305, .27)]]
GEZICHT = [[(.375, .205), (.40, .176), (.50, .164), (.60, .176), (.625, .205), (.644, .25), (.660, .30), (.664, .36), (.650, .42), (.612, .458), (.50, .485), (.388, .458), (.350, .42), (.336, .36), (.340, .30), (.356, .25)]]
SMAL = [[(.39, .235), (.41, .215), (.50, .205), (.59, .215), (.61, .235), (.625, .27), (.612, .33), (.600, .40), (.57, .45), (.50, .47), (.43, .45), (.40, .40), (.388, .33), (.375, .27)]]
HAAR = [[(0, 0), (1, 0), (1, .48), (.86, .47), (.78, .44), (.735, .43), (.695, .40), (.675, .35), (.655, .29), (.632, .24), (.622, .195), (.60, .17), (.50, .155), (.40, .17), (.378, .195), (.368, .24), (.345, .29), (.325, .35), (.305, .40), (.265, .43), (.22, .44), (.14, .47), (0, .48)]]
KRUIN = [[(0, 0), (1, 0), (1, .30), (.86, .24), (.74, .20), (.68, .13), (.60, .08), (.50, .08), (.40, .08), (.32, .13), (.26, .20), (.14, .24), (0, .30)]]
LANG = sp([(0, .40), (.24, .40), (.30, .46), (.30, .60), (.22, .64), (0, .62)])
PONY = [[(.35, .285), (.345, .24), (.36, .19), (.40, .15), (.50, .135), (.60, .15), (.64, .19), (.655, .24), (.65, .285), (.62, .262), (.58, .232), (.54, .232), (.514, .248), (.486, .248), (.46, .232), (.42, .232), (.38, .262)]]
ONDER = [[(.36, .315), (.43, .315), (.45, .30), (.55, .30), (.57, .315), (.64, .315), (.655, .36), (.64, .42), (.60, .45), (.50, .475), (.40, .45), (.36, .42), (.345, .36)]]
BAARD = [[(.275, .33), (.31, .355), (.36, .375), (.41, .37), (.44, .355), (.50, .352), (.56, .355), (.59, .37), (.64, .375), (.69, .355), (.725, .33), (.735, .42), (.71, .52), (.64, .60), (.50, .64), (.36, .60), (.29, .52), (.265, .42)]]
BAARDK = [[(.33, .44), (.40, .455), (.44, .435), (.50, .438), (.56, .435), (.60, .455), (.67, .44), (.655, .50), (.60, .545), (.50, .56), (.40, .545), (.345, .50)], [(.45, .372), (.50, .368), (.55, .372), (.55, .384), (.50, .380), (.45, .384)]]

def scheid(C, B, zeker, zone, kern, eigen=None, donker=False, kies=.42):
    """C = foto, B = schone huid als voorbeeld. geeft geschatte huid, haarkleur en dekking van het haar binnen de zone"""
    k = 4; c, b = klein(C, k), klein(B, k); n = W // k; leeg = klein((C.max(2) < .0008).astype('f4'), k) > .3; M = lambda P: veelhoek(P, n) > .5; weg = M(WENKBR) | M(OOG) | M(MOND) | M(NEUS); q = c / np.maximum(b, 1e-4); lg = lambda x: np.log(np.maximum(x, 1e-4)); g = M(zeker) & ~weg & ~leeg; l = lg(q.mean(2)); med = np.median(l[g]); g &= np.abs(l - med) < .45; r, w = waas(q, g.astype('f4'), 14); R = vul(r, np.where(w > .05, w, 0)); S0 = b * R; z = M(zone) & ~leeg; own = M(eigen if eigen else EIGEN); a = np.zeros((n, n), 'f4'); H = S0 * .2
    for ronde in range(3):
        af = np.linalg.norm(lg(c) - lg(S0), axis=2); h = z & (M(kern) | (ronde > 0)) & (gaussian_filter(af, 3) > (kies if ronde == 0 else kies * .72)); deel = float((h & M(kern)).sum() / max(1, (M(kern) & ~leeg).sum()))
        if h.sum() < 300: break
        if ronde == 0: H0 = np.median(c[h & M(kern)], 0)
        h &= M(kern) | (gaussian_filter(np.linalg.norm(lg(c) - lg(H0), axis=2), 2) < gaussian_filter(af, 2))          # buiten de kruin telt alleen wat meer op het haar lijkt dan op de huid
        x, wh = waas(c, h.astype('f4'), 10); H = vul(x, np.where(wh > .05, wh, 0)); d = S0 - H; a = np.clip(((S0 - c) * d).sum(2) / np.maximum((d * d).sum(2), 1e-6), 0, 1); s = (gaussian_filter(a, 1.6) < (.20 if ronde else .28)) & own & ~weg & ~leeg; l = lg(q.mean(2)); s &= np.abs(l - gaussian_filter(np.where(s, l, med), 20)) < .5; s = s * stap(4, 17, distance_transform_edt(~(gaussian_filter(h.astype('f4'), 1.5) > .3))); r, wr = waas(q, s.astype('f4'), 9); R = vul(r, np.where(wr > .05, wr, 0)); S0 = b * R
    if donker and h.sum() >= 300: l = c.mean(2); e = h & M(kern); H = np.broadcast_to(np.median(c[e & (l < np.quantile(l[e], .15))], 0), S0.shape).astype('f4')          # één haarkleur: stoppels worden dan vanzelf half doorzichtig
    S0, H = B * groot(R, k), groot(H, k); d = S0 - H; a = np.clip(((S0 - C) * d).sum(2) / np.maximum((d * d).sum(2), 1e-6), 0, 1) * veelhoek(zone, W, 12) * np.maximum(gaussian_filter(veelhoek(kern, W), 8), stap(.25, .6, gaussian_filter(groot(h.astype('f4')[..., None], k)[..., 0], 14))) * (1 - groot(leeg.astype('f4')[..., None], k)[..., 0]); dicht = 0 if donker else stap(.34, .62, gaussian_filter(a, 9)) * (a > .02); return S0, H, a, np.maximum(a, dicht), deel

class Foto:
    """één hoofdfoto: schone huid, wenkbrauwen, haar en eventueel een baard als losse lagen. B = kale huid, G = gladgeschoren huid"""
    def __init__(s, f, B, G=None, lang=False, oren=True, grijs=False, pony=False, glad=False, smal=False):
        C = s.C = lin(lees(f)); s.leeg = gaussian_filter((C.max(2) < .0008).astype('f4'), 2); zone = HAAR + (LANG if lang else []) + (PONY if pony else []); s.S0, s.H, ruw, s.a, s.deel = scheid(C, B, ONDER if pony else ZEKER if G is None else BOVEN, zone, KRUIN + (PONY if pony else [])); oor = veelhoek(OOR, W, 6)
        # de hals krijgt overal dezelfde verhouding tot de voorbeeldhuid, dan past elk gezicht op elke hals
        t = ((np.arange(W) + .5) / W)[:, None]; g = (t > .47) & (t < .55) & veelhoek([[(.30, .4), (.70, .4), (.70, .6), (.30, .6)]], W).astype(bool) & (s.leeg < .02) & (s.a < .05); s.rh = np.median((C / np.maximum(B, 1e-4))[g], 0) if g.sum() > 4000 else np.median((s.S0 / np.maximum(B, 1e-4))[(t > .47) & (t < .55) & (np.abs(np.arange(W) / W - .5) < .2)], 0); gz = veelhoek(ZEKER, W).astype(bool) & ~veelhoek(OOG + MOND + NEUS + WENKBR, W).astype(bool) & (s.a < .05); rf = np.median((C / np.maximum(B, 1e-4))[gz], 0); s.rh = np.clip(s.rh, .84 * rf, 1.08 * rf); fh = stap(.465, .53, t)[..., None].astype('f4'); s.S0 = s.S0 * (1 - fh) + B * s.rh.astype('f4') * fh
        if G is not None:
            s.Sb, s.Hb, rb, s.b, s.bdeel = scheid(C, G, BOVEN, BAARD, BAARDK, EIGEN, not grijs, kies=.30); m = np.clip(maximum_filter(gaussian_filter(s.b, 4), 9) * 3, 0, 1); m = np.maximum(m, veelhoek(BAARD, W, 26) * (1 - veelhoek(MOND, W, 7))) if glad else m; m = gaussian_filter(m, 6)[..., None]; C = C * (1 - m) + s.Sb * m
        if oren: hoog = gaussian_filter(((np.arange(W) + .5) / W < .318).astype('f4'), 8)[:, None] * stap(.45, .8, gaussian_filter(s.a, 5)); oor = oor * (1 - hoog); s.a = s.a * (1 - oor * .999)      # haar dat boven over het oor valt blijft haar
        eigen = veelhoek(SMAL if smal else GEZICHT, W, 26) * (1 - fh[..., 0]); harig = maximum_filter(gaussian_filter(s.a, 4), 9); v = (1 - stap(.10, .34, harig)) * stap(8, 74, distance_transform_edt(gaussian_filter(s.a, 3) < .30)) * eigen * (1 - np.clip(s.leeg * 4, 0, 1)); v = v * (1 - oor) + (oor if oren else 0) * (1 - np.clip(s.leeg * 4, 0, 1)); s.eigen = v = gaussian_filter(v, 5); s.huid = C * v[..., None] + s.S0 * (1 - v[..., None])
    def brauw(s):
        """wenkbrauwen losmaken: geeft huid zonder brauwen en de dekking"""
        x0, x1, y0, y1 = int(.34 * W), int(.66 * W), int(.195 * W), int(.285 * W); z = (slice(y0, y1), slice(x0, x1)); C = s.huid[z]; m = veelhoek(WENKBR, W, 5)[z]; o = veelhoek(OOG, W, 3)[z]; d = maximum_filter((m > .02).astype('f4'), 5); w = (1 - d) * (1 - o); u, wu = waas(C, w, 9); u2, wu2 = waas(C, w, 26); k = np.clip(wu * 3, 0, 1)[..., None]; S = u * k + u2 * (1 - k); l = C @ np.array([.3, .5, .2], 'f4'); ls = S @ np.array([.3, .5, .2], 'f4'); donker = np.clip(1 - l / np.maximum(ls, 1e-4), 0, 1) * m; top = np.quantile(donker[m > .5], .985); a = np.clip((donker - .10) / max(.12, top - .10), 0, 1) * m; hf = C - np.stack([gaussian_filter(C[..., i], 6) for i in range(3)], -1); huid = s.huid.copy(); g = np.clip(maximum_filter(a, 5) * 2.2, 0, 1); g = gaussian_filter(g, 2)[..., None]; huid[z] = C * (1 - g) + S * g; sm = maximum_filter(gaussian_filter(a[:, ::-1], 3), 15); a = a * stap(.10, .40, sm)      # een haarlok aan één kant hoort niet bij de wenkbrauw
        A = np.zeros((W, W), 'f4'); A[z] = a; s.brauwsterk = float(top); return huid, A

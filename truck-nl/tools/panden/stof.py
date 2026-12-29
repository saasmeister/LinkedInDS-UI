"""Muren en daken als lagen van 1024 bij 1024 voor het spel.

Baksteen, stucwerk, hout, beton en riet komen uit scans (ambientCG en Poly Haven, CC0), op Nederlandse maat gebracht: 16 lagen steen per meter (waalformaat).
De dakpannen zijn hier zelf gevormd: Sneldek, Hollandse pan en vlakke pan, met echte dekmaten.
Gebruik: python -I stof.py <map met scans, elke scan in een eigen map> <doelmap>"""
import sys, os, glob, json, numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates
N = 1024
lin = lambda a: np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4)
srgb = lambda a: np.where(a <= .0031308, a * 12.92, 1.055 * np.clip(a, 1e-6, 1) ** (1 / 2.4) - .055)
# naam: (scan, lagen steen in de hoogte of None, breedte in m als er geen steen in zit, hoeveel licht-donker eruit, eigen kleur, bijsturen van de kleur)
SCAN = {'rood': ('Bricks101', 1, 0, .8, 1., (1, 1, 1)), 'oranje': ('Bricks086', 1, 0, .8, .92, (1, 1, 1)), 'bruinrood': ('Bricks085', 1, 0, .8, 1., (1, 1, 1)), 'geel': ('Bricks105', 1, 0, .8, .85, (1, 1, 1)), 'bruin': ('Bricks094', 1, 0, .8, 1., (1, 1, 1)),
        'donker': ('brick_wall_10', 1, 0, .8, 1., (1, 1, 1)), 'grijsbruin': ('brick_wall_11', 1, 0, .9, .8, (1, 1, 1)), 'stuc': ('PaintedPlaster017', 0, 3., 1, .3, (1, 1, 1)), 'hout': ('WoodSiding009', 0, 0, .6, .2, (1, 1, 1)), 'beton': ('Concrete034', 0, 4., .9, .6, (1, 1, 1)), 'riet': ('reed_roof_04', 0, 2.5, .9, .8, (1, 1, 1))}
VOLG = ['rood', 'oranje', 'bruinrood', 'geel', 'bruin', 'donker', 'grijsbruin', 'stuc', 'hout', 'beton', 'riet', 'sneldek', 'hollands', 'vlak']

def lees(bron, m, *w, mode='RGB'):
    f = [q for q in sorted(glob.glob(f'{bron}/{m}/*')) if any(x in q for x in w)]
    return np.asarray(Image.open(f[0]).convert(mode), 'f4') / 255 if f else None
def lagen(c):
    """aantal steenlagen in de hoogte: het sterkste ritme in de gemiddelde helderheid per beeldrij"""
    r = c.mean(2); r = r.mean(1) - gaussian_filter(r.mean(1), len(r) / 14, mode='wrap'); f = np.abs(np.fft.rfft(r)); return int(np.argmax(f[6:64]) + 6), f[6:64].max() / np.median(f[6:64])
def maat(a, w, h): return np.dstack([np.asarray(Image.fromarray(a[..., k]).resize((w, h), Image.LANCZOS)) for k in range(a.shape[2])]) if a.ndim == 3 else np.asarray(Image.fromarray(a).resize((w, h), Image.LANCZOS))
def bewaar(uit, n, c, ao, no, r):
    """c = lineaire kleur, ao, no = normaal (xyz), r = ruwheid"""
    Image.fromarray((np.dstack([srgb(np.clip(c, 0, 1)), np.clip(ao, 0, 1)]) * 255 + .5).astype('u1'), 'RGBA').save(f'{uit}/{n}_c.webp', quality=82, alpha_quality=70, method=6, exact=True)
    M = N // 2; no = maat(no.astype('f4'), M, M); no /= np.linalg.norm(no, axis=2, keepdims=True); Image.fromarray((np.dstack([no[..., :2] * .5 + .5, np.clip(maat(r.astype('f4'), M, M), 0, 1)]) * 255 + .5).astype('u1'), 'RGB').save(f'{uit}/{n}_n.webp', quality=88, method=6)
    return os.path.getsize(f'{uit}/{n}_c.webp') // 1024, os.path.getsize(f'{uit}/{n}_n.webp') // 1024, 'kleur', np.round(c.mean((0, 1)), 3).tolist()

def scan(bron, uit, n):
    m, steen, br, vlak, eigen, st = SCAN[n]; c = lees(bron, m, '_Color', '_diff'); no = lees(bron, m, '_NormalGL', '_nor_gl') * 2 - 1; ao = lees(bron, m, '_AmbientOcclusion', '_ao', mode='L'); r = lees(bron, m, '_Roughness', '_rough', mode='L')
    if n == 'riet': # de nok bovenaan eraf en naadloos maken door de boven- en onderkant in elkaar over te laten lopen
        def knip(a): h = a.shape[0]; a = a[int(h * .16):int(h * .96)]; k = int(len(a) * .14); w = np.linspace(0, 1, k).reshape((-1,) + (1,) * (a.ndim - 1)); b = a[k:].copy(); b[-k:] = a[-k:] * (1 - w) + a[:k] * w; return b.astype('f4')
        c, no, ao, r = map(knip, (c, no, ao, r))
    H, W = c.shape[:2]; extra = ''
    if steen: k, z = lagen(c); hm = k * .0625; bm = hm * W / H; extra = f'{k} lagen (duidelijkheid {z:.0f})'
    elif n == 'hout': k, z = lagen(c); hm = k * .145; bm = hm * W / H; extra = f'{k} delen (duidelijkheid {z:.0f})'
    else: bm = br; hm = br * H / W
    c = lin(maat(c, N, N)); no = maat(no, N, N); r = maat(r, N, N) if r is not None else np.full((N, N), .85, 'f4'); ao = maat(ao, N, N) if ao is not None else np.ones((N, N), 'f4')
    l = gaussian_filter(c.mean(2), 80, mode='wrap'); c = c * ((l.mean() / l)[..., None] ** vlak); g = c @ np.array([.3, .59, .11], 'f4'); gm = c.mean((0, 1)) / max(1e-6, float(g.mean())); c = g[..., None] * (1 - eigen) * gm + c * eigen; c *= np.array(st, 'f4')
    if n in ('stuc', 'hout', 'beton'): c = c / c.mean((0, 1)) * .5       # neutraal: de kleur komt per huis uit het spel
    return bewaar(uit, n, c, ao, no, r) + (extra,), (round(bm, 3), round(hm, 3))

# ---------- dakpannen ----------
def vloeiend(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
PAN = {'sneldek': (8, 7, .300, .340, .024), 'hollands': (12, 8, .205, .315, .022), 'vlak': (8, 7, .300, .345, .030)}
def pan(uit, n):
    nu, nv, b, l, dik = PAN[n]; S = 2; M = N * S; rs = np.random.default_rng(len(n) * 7 + nu); u = (np.arange(M) + .5) / M * nu; v = (1 - (np.arange(M) + .5) / M) * nv; U, V = np.meshgrid(u, v)
    # elke pan ligt net iets anders: een paar millimeter verschoven, gekanteld en met zijn eigen tint
    dx, dy, ti, kl = (rs.normal(0, s, (nv, nu)) for s in (.0014, .0026, .0016, 1.)); iy = np.floor(V).astype(int) % nv; ix = np.floor(U).astype(int) % nu; V2 = V + dy[iy, ix] / l; iy2 = np.floor(V2).astype(int) % nv; U2 = U + dx[iy2, ix] / b; ix2 = np.floor(U2).astype(int) % nu; fu, fv = U2 - np.floor(U2), V2 - np.floor(V2)
    if n == 'sneldek': t = (fu * 2) % 1; vorm = .036 * (.5 - .5 * np.cos(2 * np.pi * np.clip((t - .10) / .80, 0, 1))) ** 1.15
    elif n == 'hollands': vorm = np.where(fu < .60, -.021 * np.sin(np.pi * np.clip(fu / .60, 0, 1)) ** .9, .030 * np.clip(np.sin(np.pi * np.clip((fu - .60) / .40, 0, 1)), 0, 1) ** .85)
    else: vorm = -.005 * (1 - vloeiend(0, .012, fu)) - .004 * (1 - vloeiend(0, .012, 1 - fu))
    h = vorm + dik * (1 - fv) + ti[iy2, ix2] * (fu - .5) * 2; h -= .004 * (1 - vloeiend(0, .03, fv)) # afgeronde voorkant
    px = b * nu / M; py = l * nv / M; gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / (2 * px); gy = (np.roll(h, 1, 0) - np.roll(h, -1, 0)) / (2 * py); gy = np.clip(gy, -2.2, 2.2); no = np.dstack([-gx, -gy, np.ones_like(h)]); no /= np.linalg.norm(no, axis=2, keepdims=True)
    # schaduw in de hoeken: hoeveel hemel ziet elk punt, in 12 richtingen
    k = h[::S, ::S]; zicht = np.zeros_like(k); Q = 12
    for q in range(Q):
        a = 2 * np.pi * q / Q; top = np.zeros_like(k)
        for d in (.006, .012, .022, .036, .055, .08, .115): sx, sy = int(round(np.cos(a) * d / (px * S))), int(round(np.sin(a) * d / (py * S))); top = np.maximum(top, (np.roll(k, (sy, -sx), (0, 1)) - k) / np.hypot(sx * px * S, sy * py * S))
        zicht += 1 / (1 + top * top) / Q
    r1 = gaussian_filter(rs.normal(0, 1, (N, N)), 1.1, mode='wrap'); r1 /= r1.std(); r2 = gaussian_filter(rs.normal(0, 1, (N, N)), 9, mode='wrap'); r2 /= r2.std(); r3 = gaussian_filter(rs.normal(0, 1, (N, N)), (26, 4), mode='wrap'); r3 /= r3.std(); I = iy2[::S, ::S], ix2[::S, ::S]; f = fv[::S, ::S]
    g = .5 * (1 + .075 * kl[I] + .035 * r1 + .045 * r2 + .04 * r3) * (1 - .16 * vloeiend(.75, 1., f)) * (1 - .10 * (1 - vloeiend(0, .05, f))); warm = rs.normal(0, .035, (nv, nu))[I]; c = np.dstack([g * (1 + warm), g, g * (1 - warm)]); mos = vloeiend(1.2, 2.4, r2 + .8 * (1 - zicht) * 3 + .35 * r1) * .55; c = c * (1 - mos[..., None]) + np.array([.42, .47, .26]) * mos[..., None]
    no2 = no.reshape(N, S, N, S, 3).mean((1, 3)); no2 = no2 + np.dstack([(np.roll(r1, -1, 1) - r1) * .035, (np.roll(r1, 1, 0) - r1) * .035, np.zeros((N, N))]); r = np.clip(.72 + .06 * r2 + .1 * mos, 0, 1)
    return bewaar(uit, n, c.astype('f4'), zicht, no2.astype('f4'), r.astype('f4')), (round(b * nu, 3), round(l * nv, 3))

if __name__ == '__main__':
    bron, uit = sys.argv[1:3]; os.makedirs(uit, exist_ok=True); wat = sys.argv[3:] or VOLG; M = {}
    for n in wat: q, M[n] = pan(uit, n) if n in PAN else scan(bron, uit, n); print(n, *q, 'maat', M[n], flush=True)
    print(json.dumps(M))

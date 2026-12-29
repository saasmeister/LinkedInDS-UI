"""Complete trekkers: cabine per merk (daf.py, ...) op een gedeeld chassis met wielen, koppelschotel, spatborden en zijschermen."""
from cabine import *
import daf, achter as A
from lib import VAK
ZIJ_X = 1.235
MODELS = {
    'daf_cf':  dict(brand='DAF', name='XD 450', bouw=daf.bouw, soort='xd', type_='XD', pk_='450', skirt=True),
    'daf_xf':  dict(brand='DAF', name='XF 480', bouw=daf.bouw, soort='xf', type_='XF', pk_='480', skirt=True, cams=True),
    'daf_xgp': dict(brand='DAF', name='XG+ 530', bouw=daf.bouw, soort='xgp', type_='XG+', pk_='530', skirt=True, cams=True, sky=True, lux=True),
}

def schort_daf(m, g, st):
    """zijschermen met pijlvormig reliëf"""
    ry = lambda y: y if y > 2.4 else 2.4 - (2.4 - y) * (2.4 - .60) / (2.4 - .227); Lz = lambda P: [(ry(y), z) for y, z in P]; Z = Zij(ZIJ_X); c = Cabine(Z); vol = Lz([(2.905, 1.090), (2.725, .955), (2.494, .815), (2.375, .797), (.227, .999), (.404, .285), (.483, .265), (2.927, .287), (2.966, .535), (3.010, .723), (3.010, .880)])
    pb = Lz([(2.130, .806), (1.176, .854), (.702, .611), (.971, .469), (1.766, .431), (1.905, .568)]); pi_ = Lz([(1.996, .684), (1.428, .696), (1.329, .643), (1.575, .583), (1.859, .564)]); gat = unary_union([rond(vh(Lz([(2.500, .790), (2.215, .800), (2.215, .690), (2.500, .676)])), .01), rond(vh(Lz([(2.500, .553), (2.215, .557), (2.215, .431), (2.500, .401)])), .01)])
    R = Relief(bult(pb, .022, .022), bult(pi_, -.016, .014), trede(Lz([(3.1, .330), (2.132, .374), (.971, .373), (.2, .29)]), .022, .03)); c.z(vh(vol).difference(gat), PAINT, R, diep=.05, rnd=.006); c.z(gat.buffer(.01), METAL, -.05, wanden=False); c.z(vh(Lz([(2.935, .200), (.450, .165), (.404, .262), (.483, .250), (2.930, .272)])), BLACK, -.012, diep=.03)
    c.z(vh(Lz([(2.375, .803), (2.36, .850), (.33, 1.055), (.227, 1.005)])), BLACK, .004, diep=.05, rnd=.004); c.z(rr(.07, .035, .006).buffer(0) if False else zet(rr(.065, .032, .005), ry(2.10), .628), PLET, .012, diep=.02, rnd=.003, col=(1., .60, .14)); c.z(zet(rr(.065, .032, .005), ry(1.05), .56), PLET, .030, diep=.02, rnd=.003, col=(1., .60, .14)); c.klaar(m)
def spiegels(m, g, st, kleur=PAINT):
    """spiegels: twee huizen aan een beugel; of camera-armen bij digitale spiegels"""
    r, k = g['r'], g['k']
    for sg in (1, -1):
        if st.get('cams'):
            z = 3.10 + r; m.box((.05, .16, .06), (sg * 1.245, 4.50, z - .02), BLACK, bevel=.015); m.tube([(sg * 1.235, 4.56, z - .015), (sg * 1.30, 4.52, z + .01), (sg * 1.40, 4.40, z + .035), (sg * 1.56, 4.12, z + .085)], .030, BLACK, 12, r_end=.036); m.box((.085, .20, .075), (sg * 1.575, 4.08, z + .092), BLACK, rot=(-.06, 0, sg * .42), bevel=.026, seg=3); m.box((.075, .34, .016), (sg * 1.47, 4.27, z + .108), kleur, rot=(-.16, 0, sg * .47), bevel=.006); m.cyl(.022, .012, (sg * 1.61, 3.985, z + .085), GLANS, 'Y', 14)
        else:
            x = sg * 1.475; zb, zo = 2.60 + k, 2.18 + k; m.tube([(sg * 1.205, 4.80, 2.865 + k), (sg * 1.29, 4.855, 2.86 + k), (sg * 1.40, 4.875, 2.825 + k), (x, 4.875, 2.77 + k)], .022, BLACK, 10, r_end=.030); m.tube([(sg * 1.235, 4.80, 2.040 + k), (sg * 1.31, 4.855, 2.025 + k), (sg * 1.41, 4.875, 2.05 + k), (x, 4.875, 2.105 + k)], .022, BLACK, 10, r_end=.030)
            for z, h in ((zb, .40), (zo, .21)): m.box((.225, .115, h), (x, 4.865, z), kleur, bevel=.036, seg=3, top=(.96, .9)); m.box((.205, .02, h - .03), (x, 4.803, z), BLACK, bevel=.008); m.quad((x, 4.792, z), .185, h - .05, MIRROR)
            m.box((.045, .06, .16), (x + sg * .085, 4.87, (zb + zo) / 2 - .05), kleur, bevel=.018); m.box((.008, .016, .20), (x + sg * .111, 4.90, zb - .02), IND_R if sg > 0 else IND_L)
    # ruim-zichtspiegel boven de ruit, rechts
    if not st.get('cams'): zt = 3.05 + r; m.box((.13, .08, .09), (.90, 4.985, zt), BLACK, bevel=.02); m.tube([(.90, 5.02, zt), (.96, 5.18, zt - .10), (1.0, 5.22, zt - .20)], .018, BLACK, 8); m.box((.22, .09, .13), (1.0, 5.22, zt - .27), BLACK, rot=(.3, 0, 0), bevel=.03, seg=3)
    else: zt = 2.03 + k; m.tube([(1.08, 5.02, zt), (1.16, 5.16, zt + .02), (1.33, 5.24, zt + .03)], .014, BLACK, 8, r_end=.018)
def wissers(m, S, k, z=2.02):
    for x0, l in ((-.95, .80), (-.16, .80)):
        P = [S.P([[-(x0 + l * t), z + k + .012 + .028 * math.sin(t * 2.6)]])[0] + S.N([[-(x0 + l * t), z + k]])[0] * .022 for t in np.linspace(0, 1, 12)]; m.tube(P, .0085, BLACK, 6); q = S.P([[-(x0 + l * .92), z + k - .055]])[0] + S.N([[-(x0 + l * .92), z + k]])[0] * .02; m.tube([q, (P[8] * .5 + q * .5) + np.array([0, .018, 0]), P[6] + np.array([0, .012, 0])], .013, BLACK, 8, r_end=.008); m.cyl(.022, .03, tuple(q), BLACK, 'Y', 12)
def trekker(key, binnen=True, wis=True, apart=None):
    """apart: onderdelen die de speler kan vervangen (achterstukken met lampen, spiraalkabels) als losse objecten; anders alles in een stuk"""
    st = MODELS[key]; m = M('body'); g = st['bouw'](m, st); A.raam(m, g); A.schotel(m); A.dek(m, g); A.tanks(m, g); A.rugwand(m, g); A.kast(m, g); A.spatborden(m, 'vast'); m.vak = VAK['arm']; spiegels(m, g, st); m.vak = 0; los = []
    if st['brand'] == 'DAF': m.vak = VAK['schort']; schort_daf(m, g, st); m.vak = 0
    if wis: wissers(m, g['S'], g['k'])
    yp = float(g['S'].y0(.455)); m.box((.545, .02, .125), (0, yp + .035, .455), BLACK, bevel=.004); m.quad((0, yp + .0465, .455), .52, .11, PLATE, '+Y'); m.tube([(-.9, 3.6, g['top'] - .10), (-.93, 3.45, g['top'] + .42)], .006, BLACK, 5, r_end=.002)
    if binnen if apart is None else apart:
        a = M('achter'); A.spatborden(a, 'achter'); b = M('kabel0'); A.kabels(b, g, False); c = M('kabel1'); A.kabels(c, g, True); los = [a, b, c]
    else: A.spatborden(m, 'achter')
    body = m.object(); W = []; uit = [body] + [q.object() for q in los]
    if binnen:
        from interior import interior
        uit += list(interior(key, st, Binnen(g), voering(g), min(.12, max(-.20, g['gb'] - 2.0)), True, st.get('lux', False), 2.45 + g['k']))
    for nm, x, y, sd, ac in (('wFR', 1.04, AX_F, 1, False), ('wFL', -1.04, AX_F, -1, False), ('wRR', 1.09, 0, 1, True), ('wRL', -1.09, 0, -1, True)): w = M(nm); A.wiel_truck(w, sd, ac); o = w.object(40); o.location = (x, y, .505); W.append(o)
    bpy.context.view_layer.update(); return uit + W

class Binnen:
    """maten voor het interieur, afgeleid van de buitenvorm"""
    def __init__(s, g): S = g['S']; s.g, s.S = g, S; s.gb, s.gt, s.yb, s.top = g['gb'], g['gt'], g['ya'], g['top']
    def front(s, z): return float(s.S.y0(z))
    def hwz(s, z): return float(s.S.w(z))
    def klem(s, P, o=.056):
        """houdt punten binnen de bekleding"""
        w, k, r, y0, xl, a, cx, cy, u2 = s.S.sec(P[:, 2]); x = np.minimum(np.abs(P[:, 0]), w - o); y = np.where(x <= xl, y0 - k * x * x - o, cy + np.sqrt(np.maximum(0, (r - o) ** 2 - np.maximum(0, x - cx) ** 2))); return np.column_stack([np.copysign(x, P[:, 0]), np.minimum(P[:, 1], y), P[:, 2]])
def voering(g):
    """bekleding aan de binnenkant, met open ramen en donkere raamlijsten"""
    def f(q, c, off, z0, mat, flip, skip):
        S, D, ya = g['S'], g['D'], g['ya'] + .05; B = Cabine(Achter(S, off)); L = Cabine(Achter(S, off - .004)); cab = Polygon([(0, z0), *[(float(S.u_y(ya, z)), z) for z in np.linspace(z0, 4.0, 50)], (0, 4.0)]); W = D.wand(z0).intersection(cab); go, gz = g['glas'].buffer(.012), g['raam'].buffer(.008)
        B.z(W.difference(unary_union([go, gz])), mat, wanden=False, stap=(.10, .12)); L.v(g['glas'].buffer(.075).difference(go), INT_D, diep=.012, rnd=.003, stap=(.08, .12)); L.z(g['raam'].buffer(.05).difference(gz), INT_D, diep=.012, rnd=.003, stap=(.08, .12))
        ue = D.u_bij(g['ya'] + .04); D.lijst(B.mid, -ue, ue, mat, off); RR = Hoogte(g['dak']); B.v(heel(D.boven(ya)).buffer(0), mat, off, S=RR, wanden=False, stap=(.2, .2))
        Z = [z0, 1.8, 2.4, 3.0, 3.4, 3.62 + g['r']]; q.grid([[(k * float(S.w(z) - .045), ya, z) for k in np.linspace(-1, 1, 9)] for z in Z], mat); B.klaar(q); L.klaar(q)
    return f

def maten(key):
    """maten die het spel nodig heeft: voorruit, ogen, lampen, camera op de neus (assen van het spel: y omhoog, z naar achteren)"""
    import json; st = MODELS[key]; g = st['bouw'](M('x'), st); S = g['S']; dz = min(.12, max(-.20, g['gb'] - 2.0)); Z = np.linspace(g['gb'], g['gt'], 12); y = np.array([float(S.y0(z)) for z in Z]); a, b = np.polyfit(Z, -y, 1); f = lambda *v: [round(float(q), 4) for q in v]
    return dict(ruit=f(a, b, g['gb'] - .02), breed=round(float(S.w(g['gb'])) - .06, 3), oog=f(-.775, 2.74, -3.80) if key == 'daf_xf' else f(-.62, 2.43 + dz, -3.48), **(dict(binnen=key, spiegelcam=f(1.61, 3.185 + g['r'], -3.97)) if key == 'daf_xf' else {}), bol=round(float(S.sec(np.array([2.3]))[1][0]), 4), lamp=round(-float(S.y0(.8)), 3), neus=f(0, 2.02 + g['k'], -float(S.y0(2.0 + g['k'])) - .10), dz=round(dz, 4))

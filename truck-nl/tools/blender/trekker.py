"""Complete trekkers: cabine per merk (daf.py, ...) op een gedeeld chassis met wielen, koppelschotel, spatborden en zijschermen."""
from cabine import *
import daf
ZIJ_X = 1.235
MODELS = {
    'daf_cf':  dict(brand='DAF', name='XD 450', bouw=daf.bouw, soort='xd', type_='XD', pk_='450', skirt=True),
    'daf_xf':  dict(brand='DAF', name='XF 480', bouw=daf.bouw, soort='xf', type_='XF', pk_='480', skirt=True, cams=True),
    'daf_xgp': dict(brand='DAF', name='XG+ 530', bouw=daf.bouw, soort='xgp', type_='XG+', pk_='530', skirt=True, cams=True, sky=True, lux=True),
}

# ---------- wielen ----------
def wiel(m, x, y=0, z=0, r=.505, w=.3, side=1, dual=False, rim=ALU, seg=48, det=True):
    """side=+1: buitenkant naar +x. Band met langsgroeven, geperste aluminium velg met tien gaten en wielmoeren"""
    a, W = side, w / 2
    def L(prof, mats, **k): m.lathe([(q, a * p) for q, p in prof][::a], (x, y, z), mats if isinstance(mats, int) else mats[::a], seg, 'X', cap=False, **k)
    for o in [0] + ([-.34] if dual else []):
        P = [(r * .60, o + W * .72), (r * .655, o + W * .93), (r * .72, o + W * .985), (r * .80, o + W), (r * .90, o + W * .95), (r * .965, o + W * .87), (r * .993, o + W * .78), (r, o + W * .66)]; g = []
        for q in (.42, .02, -.38): g += [(r, o + W * (q + .09)), (r - .013, o + W * (q + .065)), (r - .013, o + W * (q - .005)), (r, o + W * (q - .03))] if Q.fijn else []
        L(P + g + [(p, 2 * o - q) for p, q in P[::-1]], RUBBER)
    if dual:
        L([(r * .60, W * .74), (r * .588, W * .86), (r * .572, W * .84), (r * .555, W * .6), (r * .535, -W * .5), (r * .50, -W * .66), (r * .42, -W * .70), (r * .335, -W * .60), (r * .30, -W * .50), (r * .29, W * .30), (r * .26, W * .44), (r * .2, W * .5), (.001, W * .52)], [rim] * 9 + [CHASSIS] * 4); rb, xb = r * .365, -W * .60; rg = r * .46; xg = -W * .69
    else:
        L([(r * .60, W * .74), (r * .588, W * .90), (r * .572, W * .88), (r * .556, W * .66), (r * .535, W * .42), (r * .50, W * .48), (r * .44, W * .70), (r * .385, W * .84), (r * .33, W * .88), (r * .285, W * .86), (r * .275, W * .70), (r * .255, W * .70), (r * .25, W * 1.02), (r * .235, W * 1.08), (r * .12, W * 1.12), (.001, W * 1.13)], [rim] * 10 + [CHASSIS] * 6); rb, xb = r * .335, W * .87; rg = r * .465; xg = W * .60
    if det and Q.fijn:
        for k in range(10):
            t = 2 * math.pi * k / 10; m.lathe([(.0165, 0), (.0165, a * .018), (.012, a * .020), (.010, a * .036), (.001, a * .040)][::a], (x + a * xb, y + math.cos(t) * rb, z + math.sin(t) * rb), CHROME, 8 if Q.fijn == 2 else 5, 'X', cap=False); t += math.pi / 10
            p = Vector((x + a * (xg + .002), y + math.cos(t) * rg, z + math.sin(t) * rg)); n = 14 if Q.fijn == 2 else 8; m.lathe([(.041, a * .000), (.037, a * .005), (.034, a * -.003), (.001, a * -.004)][::a], tuple(p), [rim, rim, RUBBER][::a], n, 'X', cap=False)
def kuip(m, P, x0, x1, mat):
    """wielkuip: strook langs (y, z)-punten tussen x0 en x1, beide kanten"""
    for sg in (1, -1): m.grid([[(sg * x0, y, z), (sg * x1, y, z)] for y, z in P], mat, flip=sg < 0)
def boog(m, y, z, Rr, x0, x1, a0, a1, mat, th=.02, n=16, lip=.05):
    """spatbord (boog in graden, 0 = vooruit) aan beide kanten"""
    n = max(4, round(n * fijn(.4, .7, 1)))
    for sg in (1, -1):
        rows = []
        for i in range(n + 1):
            a = math.radians(a0 + (a1 - a0) * i / n); c, s_ = math.cos(a), math.sin(a); rows.append([(sg * q, y + c * R_, z + s_ * R_) for q, R_ in ((x0, Rr), (x1 - .03, Rr), (x1, Rr - .025), (x1, Rr - lip), (x1 - th, Rr - lip), (x1 - th, Rr - .03), (x1 - .04, Rr - th), (x0, Rr - th))])
        m.grid(rows, mat, closed=True, flip=sg < 0)
def achterlicht(m, y, z=.78, x=.98):
    for sg in (1, -1):
        m.box((.42, .07, .15), (sg * x, y, z), BLACK, bevel=.015)
        for dx, w, mt in ((-.13, .1, REVERSE), (-.02, .1, TAIL), (.11, .13, IND_R if sg > 0 else IND_L)): m.box((w, .02, .105), (sg * (x + dx), y - .036, z), mt, bevel=.008)

# ---------- chassis ----------
def chassis(m, g, st):
    ya = g['ya']; hoog = Q.fijn == 2
    for sg in (1, -1): m.box((.075, 5.55, .27), (sg * .40, 1.80, .92), CHASSIS); m.box((.05, 5.2, .02), (sg * .36, 1.65, 1.045), CHASSIS)
    for y in (-.85, .0, .9, 1.8, 2.7): m.box((.8, .1, .16), (0, y, .92), CHASSIS)
    m.cyl(.1, .5, (0, 0, .505), CHASSIS, 'X', 14); m.cyl(.23, .34, (0, 0, .52), CHASSIS, 'Y', 18, bevel=.06); m.tube([(0, .2, .55), (0, 3.1, .8)], .055, CHASSIS, 10); m.box((1.7, .16, .14), (0, 0, .5), CHASSIS, bevel=.03); m.box((1.8, .12, .1), (0, AX_F, .45), CHASSIS, bevel=.02)
    m.box((1.0, 2.1, .72), (0, 3.95, .82), CHASSIS, bevel=.05); m.box((2.0, .55, .58), (0, 4.72, .72), CHASSIS, bevel=.04); m.box((2.3, 1.9, .06), (0, 3.65, 1.20), CHASSIS); m.box((.62, 1.2, .5), (0, 2.45, .72), CHASSIS, bevel=.08)
    P = [(4.32, .46), (4.32, .82), (4.19, 1.08), (4.06, 1.17), (3.66, 1.205), (3.48, 1.185), (3.29, 1.09), (3.12, .90), (3.07, .55)]; kuip(m, P, .78, 1.21, BLACK)
    for sg in (1, -1): m.box((.36, .02, .44), (sg * 1.02, 3.02, .38), RUBBER); m.box((.02, 1.24, .72), (sg * .77, 3.70, .84), BLACK)
    # loopbrug, koppelschotel, luchtslangen
    m.box((.9, 1.25, .03), (0, 1.72, 1.075), ALU); m.box((.86, .52, .06), (0, .42, 1.12), BLACK, bevel=.02); m.lathe([(.10, -.025), (.47, -.025), (.475, .0), (.46, .022), (.10, .022)], (0, .55, 1.165), METAL, 36, 'Z'); m.box((.17, .52, .062), (0, .19, 1.168), CHASSIS); m.box((.30, .10, .06), (.42, .30, 1.13), CHASSIS, bevel=.01)
    if hoog:
        for i in range(11): m.box((.84, .012, .006), (0, 1.16 + i * .11, 1.093), METAL)
        for x, col in ((-.2, (.5, .02, .02)), (-.07, (.5, .35, .02)), (.06, (.03, .03, .03)), (.18, (.03, .03, .03))): m.tube([(x + .03 * math.cos(t * 60), ya - .12 - (ya - 1.95) * t, 1.95 - .62 * math.sin(t * math.pi * .62) - .1 * t + .03 * math.sin(t * 60)) for t in np.linspace(0, 1, 110)], .009, VCOL, 4, col=col)
    m.box((.7, .1, .14), (0, ya - .06, 2.0), BLACK, bevel=.02); m.box((.45, .5, .5), (.62, 2.32 if ya > 2.8 else 2.18, .75), METAL, bevel=.06); achterlicht(m, -.96); m.box((2.2, .05, .1), (0, -.92, .80), CHASSIS); m.quad((0, -.975, .92), .52, .11, PLATE); m.box((.56, .012, .14), (0, -.966, .92), BLACK)
    nb = 38 if hoog else 14; boog(m, 0, .505, .60, .64, 1.255, 6, 90, BLACK, n=nb); boog(m, 0, .505, .60, .64, 1.255, 90, 172, BLACK, n=nb)
    for sg in (1, -1): m.box((.52, .015, .36), (sg * .96, -.64, .45), RUBBER)
def schort_daf(m, g, st):
    """zijschermen met pijlvormig reliëf"""
    ry = lambda y: y if y > 2.4 else 2.4 - (2.4 - y) * (2.4 - .60) / (2.4 - .227); Lz = lambda P: [(ry(y), z) for y, z in P]; Z = Zij(ZIJ_X); c = Cabine(Z); vol = Lz([(2.905, 1.090), (2.725, .955), (2.494, .815), (2.375, .797), (.227, .999), (.404, .285), (.483, .265), (2.927, .287), (2.966, .535), (3.010, .723), (3.010, .880)])
    pb = Lz([(2.130, .806), (1.176, .854), (.702, .611), (.971, .469), (1.766, .431), (1.905, .568)]); pi_ = Lz([(1.996, .684), (1.428, .696), (1.329, .643), (1.575, .583), (1.859, .564)]); gat = unary_union([rond(vh(Lz([(2.500, .790), (2.215, .800), (2.215, .690), (2.500, .676)])), .01), rond(vh(Lz([(2.500, .553), (2.215, .557), (2.215, .431), (2.500, .401)])), .01)])
    R = Relief(bult(pb, .022, .022), bult(pi_, -.016, .014), trede(Lz([(3.1, .330), (2.132, .374), (.971, .373), (.2, .29)]), .022, .03)); c.z(vh(vol).difference(gat), PAINT, R, diep=.05, rnd=.006); c.z(gat.buffer(.01), METAL, -.05, wanden=False); c.z(vh(Lz([(2.935, .200), (.450, .165), (.404, .262), (.483, .250), (2.930, .272)])), BLACK, -.012, diep=.03)
    c.z(vh(Lz([(2.375, .803), (2.36, .850), (.33, 1.055), (.227, 1.005)])), BLACK, .004, diep=.05, rnd=.004); c.z(rr(.07, .035, .006).buffer(0) if False else zet(rr(.065, .032, .005), ry(2.10), .628), ORANGE, .012, diep=.02, rnd=.003); c.z(zet(rr(.065, .032, .005), ry(1.05), .56), ORANGE, .030, diep=.02, rnd=.003); c.klaar(m)
    for sg in (1, -1): m.box((.5, 1.62, .46), (sg * .92, 1.72, .60), CHASSIS, bevel=.05); m.box((.20, .46, .42), (sg * 1.10, 2.62, .58), CHASSIS, bevel=.04); m.box((.28, .40, .03), (sg * 1.09, 2.62, 1.0), METAL, bevel=.006)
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
def achterwand(m, g):
    """rug van de cabine, tussen de zijkragen, tot onder de spoiler"""
    ya, S, r = g['ya'], g['S'], g['r']; X = np.linspace(-1, 1, 13); Z = [1.12, 1.6, 2.1, 2.7, 3.1, 3.4, 3.668 + r]; m.grid([[(q * float(S.P([[S.u_y(ya, z), z]])[0][0] - .012), ya, z) for q in X] for z in Z], PAINT)
    if Q.fijn == 2:
        for x in (-.75, -.25, .25, .75): m.box((.06, .018, 1.7), (x, ya - .008, 2.2), PAINT, bevel=.006)

def trekker(key, binnen=True, wis=True):
    st = MODELS[key]; m = M('body'); g = st['bouw'](m, st); chassis(m, g, st); achterwand(m, g); spiegels(m, g, st)
    if st['brand'] == 'DAF': schort_daf(m, g, st)
    if wis: wissers(m, g['S'], g['k'])
    yp = float(g['S'].y0(.455)); m.box((.545, .02, .125), (0, yp + .035, .455), BLACK, bevel=.004); m.quad((0, yp + .0465, .455), .52, .11, PLATE, '+Y'); m.tube([(-.9, 3.6, g['top'] - .10), (-.93, 3.45, g['top'] + .42)], .006, BLACK, 5, r_end=.002); body = m.object(); W = []; uit = [body]
    if binnen:
        from interior import interior
        uit += list(interior(key, st, Binnen(g), voering(g), min(.12, max(-.20, g['gb'] - 2.0)), True, st.get('lux', False), 2.45 + g['k']))
    for nm, x, y, sd, du in (('wFR', 1.04, AX_F, 1, False), ('wFL', -1.04, AX_F, -1, False), ('wRR', 1.09, 0, 1, True), ('wRL', -1.09, 0, -1, True)): w = M(nm); wiel(w, 0, 0, 0, side=sd, dual=du, rim=CHROME if st.get('lux') else ALU); o = w.object(40); o.location = (x, y, .505); W.append(o)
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

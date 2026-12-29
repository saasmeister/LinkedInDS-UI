"""Achterkant van de trekker: rugwand, spatborden met lampen, raam, koppelschotel, tanks, aansluitkast en spiraalkabels.
Vormen en verhoudingen zijn afgelezen uit foto's van echte XF- en XG-trekkers. Er staan geen foto's in dit project."""
from cabine import *
from vorm import raster, draai, kromme, kubus, Plat
from lib import VAK

def erin(m, N, vak='-'): m.vak = VAK[vak]; m.net(N); m.vak = 0
def klaar(c, m, vak='-'): m.vak = VAK[vak]; c.klaar(m); m.vak = 0
def vlakA(y): return Lap(lambda u, v, y=y: np.column_stack([u, np.full(np.shape(u), y), v]), 1.)          # vlak dat naar achteren kijkt: u = x, v = z
def vlakB(z): return Lap(lambda u, v, z=z: np.column_stack([u, v, np.full(np.shape(u), z)]), 1.)          # vlak dat naar boven kijkt: u = x, v = y

# ---------- rugwand ----------
def rugwand(m, g):
    """rug van de cabine: twee delen met een naad, DAF in reliëf, een dichte ruitvorm en verstevigingen"""
    ya, S, r = g['ya'], g['S'], g['r']; hoog = Q.fijn == 2; br = lambda z: float(S.P([[S.u_y(ya, z), z]])[0][0]) - .012; Z = np.linspace(1.12, 3.664 + r, 14)
    om = vh([(0, 1.12), *[(br(z), z) for z in Z], (0, 3.664 + r)]); c = Cabine(vlakA(ya))
    if not hoog: c.z(om, PAINT, 0., wanden=False, stap=(.5, .6)); klaar(c, m); return
    nd = [(0, 2.985 + r), (.20, 2.987 + r), (.43, 3.000 + r), (.47, 3.024 + r), (.60, 3.032 + r), (1.4, 3.036 + r)]; boven = vh([*nd, (1.4, 4.2), (0, 4.2)]); b = lambda P, h, w, k=.03: bult(rond(P if hasattr(P, 'geom_type') else vh(P), k), h, w); s = lambda P: heel([(x, z + r) for x, z in P])
    R = Relief(b(s([(0, 3.600), (.415, 3.600), (.415, 3.075), (.20, 3.050), (0, 3.047)]), -.009, .013), b(s([(0, 2.905), (.350, 2.890), (.378, 2.850), (.355, 2.52), (.318, 2.285), (.280, 2.235), (.15, 2.212), (0, 2.207)]), -.022, .024, .045),
        rug([(x, z + r) for x, z in ((-.345, 3.236), (-.30, 3.200), (-.15, 3.180), (0, 3.175), (.15, 3.180), (.30, 3.200), (.345, 3.236))], [0, .008, .008, .008, .008, .008, 0], .010, .040), rug([(x, z) for x, z in ((-.350, 2.03), (-.320, 1.955), (-.18, 1.915), (0, 1.905), (.18, 1.915), (.320, 1.955), (.350, 2.03))], [0, .012, .012, .012, .012, .012, 0], .014, .045),
        rug([(-.43, 1.812), (-.2, 1.783), (0, 1.778), (.2, 1.783), (.43, 1.812)], -.008, .010, .010), b(sbox(.452, 1.72, .585, 3.61 + r), .010, .013, .02), b([(.665, 3.565 + r), (1.045, 3.545 + r), (1.065, 3.135 + r), (.665, 3.105 + r)], -.007, .012), b([(.665, 2.885 + r), (1.030, 2.885 + r), (1.045, 2.52), (.985, 2.06), (.905, 1.955), (.665, 1.895)], -.011, .016, .04),
        b(sbox(.665, 2.930 + r, 1.02, 2.985 + r), -.007, .007, .008), b(sbox(.665, 1.62, 1.05, 1.80), -.012, .010))
    for P in (krimp(om.intersection(boven), .003), krimp(om.difference(boven), .003)): P = unary_union([P, P.intersection(sbox(-1, 0, .01, 5)).buffer(.004)]).intersection(sbox(0, 0, 3, 5)); c.z(P, PAINT, R, diep=.02, stap=(.06, .09))
    c.z(LineString(nd).buffer(.02).intersection(om), BLACK, -.018, wanden=False); L_ = daf_letters_(.145); c.v(affinity.translate(L_, 0, 3.395 + r), PAINT, lambda u, v: np.full(np.shape(u), -.002), diep=.008, rnd=.004); c.v(affinity.translate(krimp(L_, .009), 0, 3.395 + r), PAINT, -.006, diep=.001); klaar(c, m)
    for sg in (1, -1):   # beugels en stangen van de zijschermen
        for z in (2.965 + r, 1.80): m.box((.15, .22, .035), (sg * 1.065, ya - .11, z), BLACK, bevel=.006); m.box((.05, .05, .09), (sg * 1.125, ya - .235, z), BLACK, bevel=.008)
        m.tube([(sg * 1.128, ya - .235, 1.66), (sg * 1.128, ya - .235, 3.08 + r)], .017, BLACK, 10); m.tube([(sg * 1.128, ya - .235, 2.42), (sg * 1.075, ya - .03, 1.84)], .010, BLACK, 8); m.tube([(sg * 1.128, ya - .235, 2.55), (sg * 1.135, ya - .47, 2.95)], .010, BLACK, 8)
def daf_letters_(h):
    import daf
    return daf.daf_letters(h)

# ---------- aansluitkast en kabels ----------
KLEM = ((-.30, (.62, .03, .02)), (-.17, (.62, .42, .02)), (.02, (.035, .035, .038)), (.155, (.035, .035, .038)), (.29, (.035, .035, .038)))   # rem (rood), rem (geel), licht, licht, abs
def kast(m, g):
    """zwarte kast achter op de cabine met de luchtkoppelingen en stekkerdozen"""
    ya = g['ya']; N = Net(); hoog = Q.fijn == 2; kubus(N, Plat((0, ya, 1.66), (1, 0, 0), (0, 0, 1)), .90, .33, .15, .03, BLACK, rc=.05, n=fijn(4, 2, 1))
    if hoog:
        kubus(N, Plat((0, ya - .15, 1.665), (1, 0, 0), (0, 0, 1)), .80, .17, .012, .006, CHASSIS, rc=.02, n=3); as_ = (0, -1, 0)
        for x, k in KLEM[:2]: draai(N, [(.030, 0), (.030, .020), (.022, .022), (.022, .050)], (x, ya - .16, 1.67), as_, ALU, 24); draai(N, [(.036, .028), (.040, .032), (.040, .046), (.036, .050), (.0001, .052)], (x, ya - .16, 1.67), as_, VCOL, 28, col=k); kubus(N, Plat((x, ya - .16, 1.735), (1, 0, 0), (0, 0, 1)), .030, .055, .030, .006, VCOL, col=k)
        for x, k in KLEM[2:]: draai(N, [(.048, 0), (.048, .018), (.043, .022), (.043, .052), (.038, .056), (.0001, .056)], (x, ya - .16, 1.665), as_, BLACK, 32); kubus(N, Plat((x, ya - .212, 1.672), (1, 0, 0), (0, 0, 1)), .072, .076, .010, .005, CHASSIS, rc=.020)
        kubus(N, Plat((0, ya - .15, 1.775), (1, 0, 0), (0, 0, 1)), .76, .030, .006, .003, ALU, rc=.004)
    erin(m, N)
def spiraal(N, P, wind, straal, dik, col, n=9, uit=.06):
    """spiraalkabel langs een kromme: rechte uiteinden, in het midden windingen"""
    f = kromme(P); t = np.linspace(0, 1, wind * n + 1); C = f(t); T = np.gradient(C, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); U = np.cross(T, np.array([1., 0, .02])); U /= np.linalg.norm(U, axis=1, keepdims=True); W = np.cross(T, U); k = np.clip(np.minimum(t, 1 - t) / uit - .35, 0, 1); k = k * k * (3 - 2 * k); a = 2 * np.pi * wind * t
    from vorm import veeg, cirkel
    veeg(N, C + (U * np.cos(a)[:, None] + W * np.sin(a)[:, None]) * (straal * k)[:, None], cirkel(dik, 6), VCOL, prof_dicht=True, col=col)
def kabels(m, g, vast):
    """vast: naar de oplegger; anders hangen ze opgerold aan hun parkeerhaak"""
    ya = g['ya']; N = Net()
    for i, (x, k) in enumerate(KLEM):
        y0 = ya - .215
        if vast: x1 = (x + .02) * .62; P = [(x, y0, 1.66), (x, y0 - .07, 1.655), (x + (x1 - x) * .3, y0 - .28, 1.50 - .018 * i), (x + (x1 - x) * .7, y0 - .52, 1.47 - .018 * i), (x1, 2.045, 1.60), (x1, 1.975, 1.615)]
        else: P = [(x, y0, 1.655), (x, y0 - .045, 1.62), (x + .004, y0 - .055, 1.40), (x + .035, y0 - .050, 1.285 - .02 * (i % 2)), (x + .066, y0 - .05, 1.40), (x + .070, y0 - .035, 1.52), (x + .070, y0 + .05, 1.545)]
        spiraal(N, P, 30 if vast else 26, .023 if i < 2 else .020, .0062 if i < 2 else .0055, k)
    if not vast: kubus(N, Plat((.075, ya - .10, 1.545), (1, 0, 0), (0, 0, 1)), .78, .035, .09, .008, CHASSIS, rc=.01)
    erin(m, N)

# ---------- spatborden met achterlichten ----------
WC, RB = np.array([0., .505]), .562            # hart van het achterwiel en straal van de wielkast
X0, X1, RD = .605, 1.262, .05                  # binnenkant, buitenkant en ronding
SV = [(.640, .300), (.636, .400), (.620, .550), (.578, .715), (.500, .858)]; SD = [(.395, .968), (.250, 1.060), (.110, 1.105), (0, 1.114), (-.120, 1.106), (-.270, 1.073), (-.430, 1.007), (-.600, .905)]; SA = [(-.680, .842), (-.727, .790), (-.755, .720), (-.771, .620), (-.781, .500), (-.784, .430), (-.777, .388)]
def _lijn():
    f = kromme(SV + SD + SA); return f, float(f.op(len(SV) - 1)), float(f.op(len(SV) + len(SD) - 1))
def _loft(N, f, t0, t1, n, mat, flens=True, dop=()):
    """buitenhuid, ronding, zijvlak en omzetrand tussen twee plekken langs de zijlijn (rechterkant)"""
    t = np.linspace(t0, t1, n + 1); Q_ = f(t); T = f(np.clip(t + 1e-3, 0, 1)) - f(np.clip(t - 1e-3, 0, 1)); T /= np.linalg.norm(T, axis=1, keepdims=True); no = np.column_stack([T[:, 1], -T[:, 0]]); no *= np.sign(((Q_ - WC) * no).sum(1))[:, None]; d = Q_ - WC; I = WC + d / np.linalg.norm(d, axis=1, keepdims=True) * RB
    a = np.linspace(0, math.pi / 2, fijn(8, 4, 2)); R = [(X0, Q_)] if flens else []; R += [(X1 - RD + RD * math.sin(q), Q_ - no * RD * (1 - math.cos(q))) for q in a]; e = Q_ - no * RD; R += [(X1, e + (I - e) * k) for k in ((.5, 1.) if Q.fijn else (1.,))] + [(X1 - .014, WC + (I - WC) * .985), (X1 - .045, WC + (I - WC) * .985)]
    raster(N, np.stack([np.column_stack([np.full(n + 1, x), p]) for x, p in R], 1), mat, 42, flip=False)
    for i in dop: raster(N, np.stack([np.column_stack([[x] * 1, p[i:i + 1] if i >= 0 else p[-1:]]) for x, p in R] , 0), mat)
LAMP = [(.800, .632), (.776, .656), (.772, .742), (.796, .768), (1.176, .768), (1.200, .744), (1.204, .660), (1.180, .632)]
def spatborden(m, deel='alles'):
    """deel: 'vast' (kap, voorstuk, wielkuip), 'achter' (achterstuk met lampen, plaat en spatlap) of 'alles'"""
    f, ta, tb = _lijn(); hoog = Q.fijn == 2
    if deel in ('vast', 'alles'):
        K = Net(); _loft(K, f, ta + .004, tb, fijn(48, 18, 8), MATT); K.spiegel(); erin(m, K, 'spat'); V = Net(); _loft(V, f, 0., ta - .004, fijn(14, 5, 2), PAINT); V.spiegel(); erin(m, V)
        B = Net(); a = np.radians(np.linspace(-14, 194, fijn(40, 18, 10) + 1)); P = np.column_stack([np.cos(a), np.sin(a)]) * (RB + .012) + WC; raster(B, np.stack([np.column_stack([np.full(len(a), x), P]) for x in (X0, X1 - .02)], 1), BLACK, 42, flip=True); t = np.linspace(0, 1, fijn(40, 18, 10) + 1); q = f(t); d = q - WC; I = WC + d / np.linalg.norm(d, axis=1, keepdims=True) * RB; raster(B, np.stack([np.column_stack([np.full(len(t), X0), p]) for p in (I, q)], 1), BLACK, 42); B.spiegel(); erin(m, B)
        if hoog:   # stroeve stroken op de kap
            g = [float(f(tb - .008 - .16 * k)[0][0]) for k in (0, 1)]; ty = np.linspace(tb - .175, tb - .012, 60); yz = f(ty); o = np.argsort(yz[:, 0]); fy = lambda y: np.interp(y, yz[o, 0], yz[o, 1]); c = Cabine(Lap(lambda u, v: np.column_stack([u, v, fy(v)]), 1.)); ya_, yb_ = yz[:, 0].min(), yz[:, 0].max()
            for x in (.79, 1.055): c.z(rond(vh([(x - .040, ya_ + .010), (x + .040, ya_ + .010), (x + .032, yb_), (x - .032, yb_)]), .010), RUBBER, .0035, diep=.006, rnd=.002, stap=(.05, .02))
            klaar(c, m)
        for sg in (1, -1): m.tube([(sg * .44, -.10, .98), (sg * .72, -.10, 1.085)], .020, CHASSIS, 8); m.tube([(sg * .44, -.60, .90), (sg * .66, -.60, .86)], .020, CHASSIS, 8)
    if deel in ('achter', 'alles'):
        N = Net(); _loft(N, f, tb + .004, 1., fijn(22, 8, 3), PAINT, flens=False); N.spiegel(); erin(m, N); t = np.linspace(tb, 1, 160); yz = f(t); o = np.argsort(yz[:, 1]); qy = lambda z: np.interp(z, yz[o, 1], yz[o, 0]); A = Lap(lambda u, v: np.column_stack([u, qy(v), v]), 1.); c = Cabine(A); L = rond(vh(LAMP), .022); z1 = float(f(tb + .004)[0][1]); z0 = float(yz[-1, 1])
        vak = rond(vh([(.640, .600), (1.196, .600), (1.196, .455), (1.160, .418), (.676, .418), (.640, .455)]), .014); c.z(sbox(X0, z0, X1 - RD, z1).difference(L.buffer(.005)), PAINT, Relief(bult(vak, -.012, .010), rug([(.5, .615), (1.4, .615)], -.006, .006, .006)) if hoog else 0., diep=.03, wanden=False, stap=(.08, .02)); achterlicht(c, L, hoog)
        lap = rond(vh([(.628, .150), (1.252, .150), (1.252, .440), (1.205, .400), (1.150, .385), (.730, .385), (.675, .400), (.628, .440)]), .012); F = vlakA(-.758); cf = Cabine(F); cf.z(lap, RUBBER, 0., diep=.010, rnd=.002, stap=(.3, .3))
        if hoog:
            from daf import daf_letters
            for x in (.94, -.94): cf.v(affinity.translate(affinity.scale(daf_letters(.078), 1.0, 1., origin=(0, 0)), x, .275), WHITE, .002, diep=.002); cf.v(zet(rr(.258, .013, .001), x, .215), WHITE, .002, diep=.002)
        klaar(cf, m); klaar(c, m); yp = float(qy(.508)); hoogte = (-.918, yp - .004, .508)
        if hoog: m.box((.545, .014, .130), (hoogte[0], hoogte[1] + .001, .508), BLACK, bevel=.004)
        m.quad((hoogte[0], hoogte[1] - .008, .508), .52, .11, PLATE); [m.box((.055, .018, .012), (hoogte[0] + d, hoogte[1] - .010, .586), BLACK, bevel=.003) for d in (-.13, .13)]; [m.box((.040, .012, .003), (hoogte[0] + d, hoogte[1] - .012, .5785), WIT_L) for d in (-.13, .13)]
        for sg in (1, -1):   # zijmarkeringslampjes
            if hoog: m.lathe([(.024, 0), (.024, sg * .010), (.019, sg * .016), (.001, sg * .018)][::sg], (sg * X1, -.690, .560), [BLACK, TAIL, TAIL], 20, 'X', cap=False); m.box((.016, .062, .034), (sg * (X1 + .004), -.610, .585), BLACK, bevel=.005); m.box((.010, .052, .026), (sg * (X1 + .010), -.610, .585), PLET, bevel=.004, col=(1., .60, .14))
def achterlicht(c, L, hoog):
    """ledachterlicht: rode lens met donkere rand, lichtlijnen, knipperlicht buitenaan en een heldere strook"""
    if not hoog: c.z(L.intersection(sbox(0, 0, 1.115, 2)), TAIL, .004, diep=.02); c.z(L.intersection(sbox(1.115, 0, 2, 2)), IND_R, .004, diep=.02); return
    c.z(L.buffer(.004), BLACK, -.016, wanden=False); I = krimp(L, .004); a, b, d, e = I.bounds; m_ = (b + e) / 2; c.z(rand(I, .012), GLANS, .004, diep=.022, rnd=.003); K = krimp(I, .012); kl = zet(rr(.17, .020, .004), .965, m_); ri = sbox(1.115, b, d, e)
    c.z(K.difference(ri).difference(kl.buffer(.002)), TAIL, Relief(rug([(.7, m_ + .036), (1.3, m_ + .036)], .004, .008, .008), rug([(.7, m_ - .036), (1.3, m_ - .036)], .004, .008, .008), basis=.004), diep=.018, rnd=.002, stap=(.05, .03)); c.z(kl, REVERSE, .003, diep=.01, rnd=.002); c.z(K.intersection(ri).buffer(-.002), IND_R, .005, diep=.018, rnd=.003)
    for i in range(9): c.z(zet(rr(.010, .006, .001), .895 + i * .0175, m_), LENS, .0045, diep=.002)

# ---------- raam, as, luchtvering ----------
def raam(m, g):
    ya = g['ya']; hoog = Q.fijn == 2; m.vak = VAK['chassis']
    for sg in (1, -1):   # C-profielen, open naar binnen
        P = [(sg * .435, .785), (sg * .435, 1.055), (sg * .350, 1.055), (sg * .350, 1.045), (sg * .426, 1.045), (sg * .426, .795), (sg * .350, .795), (sg * .350, .785)]; m.extrude(P[::sg], -.955, 4.55, CHASSIS, axis='Y') if Q.fijn else m.box((.085, 5.5, .27), (sg * .392, 1.80, .92), CHASSIS)
        if hoog:
            for i, y in enumerate(np.arange(-.80, 2.9, .10)):
                for z in (.835, 1.005): m.cyl(.011, .012, (sg * .440, y, z), CHASSIS if (i + round(z)) % 3 else METAL, 'X', 8)
    for y in (.0, 1.02, 1.9, 2.75): m.box((.74, .09, .17), (0, y, .915), CHASSIS, bevel=.01)
    N = Net(); c = Cabine(vlakA(-.955)); gat = unary_union([zet(rr(.10, .085, .03), x, .925) for x in (-.27, .27)]); pl = rond(vh([(-.435, 1.055), (.435, 1.055), (.435, .800), (.300, .700), (-.300, .700), (-.435, .800)]), .02).difference(gat); c.v(pl, CHASSIS, 0., diep=.012, rnd=.002, stap=(.3, .3)); c.v(pl, CHASSIS, 0., S=Achter(vlakA(-.955), -.012), wanden=False, stap=(.3, .3)); klaar(c, m, 'chassis')
    if hoog:
        draai(N, [(.075, 0), (.075, .018), (.060, .024), (.060, .060), (.045, .066), (.045, .030), (.0001, .030)], (0, -.955, .905), (0, -1, 0), CHASSIS, 32); draai(N, [(.030, .030), (.030, .085), (.022, .092), (.0001, .092)], (0, -.955, .905), (0, -1, 0), METAL, 24)
        for x in (-.36, -.17, .17, .36):
            for z in (.985, .845): draai(N, [(.016, 0), (.016, .010), (.010, .013), (.0001, .013)], (x, -.955, z), (0, -1, 0), METAL, 6)
    # achteras met luchtbalgen, schokdempers en remcilinders
    m.vak = 0; m.cyl(.085, 1.30, (0, 0, .505), CHASSIS, 'X', 18); m.cyl(.215, .30, (0, 0, .520), CHASSIS, 'Y', 24, bevel=.07); m.cyl(.12, .30, (0, .22, .53), CHASSIS, 'Y', 18, r2=.075); m.tube([(0, .36, .55), (0, 1.55, .68), (0, 3.1, .80)], .058, CHASSIS, 12)
    for sg in (1, -1):
        for y in (-.52, .50):
            m.lathe([(.060, .575), (.095, .590), (.098, .660), (.126, .675), (.138, .705), (.138, .740), (.126, .762), (.138, .784), (.134, .812), (.110, .822), (.055, .824)], (sg * .475, y, 0), [METAL, METAL] + [RUBBER] * 7 + [CHASSIS], fijn(28, 14, 8), 'Z'); m.box((.17, .15, .035), (sg * .475, y, .560), CHASSIS, bevel=.008)
        m.box((.15, 1.30, .075), (sg * .475, 0, .515), CHASSIS, bevel=.02); m.tube([(sg * .555, .30, .52), (sg * .555, .38, .98)], .030, CHASSIS, 12); m.cyl(.078, .15, (sg * .30, -.17, .60), CHASSIS, 'Y', 18, bevel=.02); m.cyl(.215, .16, (sg * .72, 0, .505), CHASSIS, 'X', 24)
    # luchtketels en leidingen
    for x, y, l in ((-.19, .62, .60), (.19, .62, .60)): m.lathe([(.001, -l / 2 - .03), (.075, -l / 2 - .018), (.105, -l / 2 + .02), (.105, l / 2 - .02), (.075, l / 2 + .018), (.001, l / 2 + .03)], (x, y, .74), CHASSIS, 20, 'Y', cap=False)
    if hoog:
        for i, (x, k) in enumerate(((-.30, (.03, .03, .032)), (-.275, (.10, .10, .11)), (.29, (.03, .03, .032)), (.315, (.30, .06, .03)), (.265, (.03, .03, .032)))): m.tube([(x, -.80, .985), (x, -.30, .99 - .02 * (i % 2)), (x * .96, .25, .985), (x, .80, .99), (x * .9, 1.4, .985), (x, 2.8, .99)], .0085, VCOL, 6, col=k)
    # motor, versnellingsbak en wielkuipen onder de cabine
    m.box((1.0, 2.1, .72), (0, 3.95, .82), CHASSIS, bevel=.05); m.box((2.0, .55, .58), (0, 4.72, .72), CHASSIS, bevel=.04); m.box((2.3, 1.9, .06), (0, 3.65, 1.20), CHASSIS); m.lathe([(.24, 2.86), (.24, 2.55), (.20, 2.42), (.165, 2.30), (.165, 1.98), (.10, 1.93), (.075, 1.90)], (0, 0, .76), CHASSIS, 24, 'Y'); m.box((1.8, .12, .1), (0, AX_F, .45), CHASSIS, bevel=.02)
    P = [(4.32, .46), (4.32, .82), (4.19, 1.08), (4.06, 1.17), (3.66, 1.205), (3.48, 1.185), (3.29, 1.09), (3.12, .90), (3.07, .55)]
    for sg in (1, -1): m.grid([[(sg * .78, y, z), (sg * 1.21, y, z)] for y, z in P], BLACK, flip=sg < 0); m.box((.36, .02, .44), (sg * 1.02, 3.02, .38), RUBBER); m.box((.02, 1.24, .72), (sg * .77, 3.70, .84), BLACK)

# ---------- koppelschotel ----------
def schotel(m, KP=.55):
    """gietijzeren schotel met V-vormige opening, oprijkant en vetgroeven, op een montageplaat"""
    hoog = Q.fijn == 2; h = lambda x, y: 1.188 - .085 * np.clip((KP - .20 - y) / .27, 0, 1) ** 1.25; S = Hoogte(h); c = Cabine(S)
    pl = Point(0, KP).buffer(.475, quad_segs=fijn(24, 8, 4)).intersection(sbox(-1, KP - .12, 1, 3)).union(vh([(-.459, KP - .10), (.459, KP - .10), (.415, KP - .47), (-.415, KP - .47)])); gl_ = rond(vh([(-.034, KP + .02), (.034, KP + .02), (.040, KP - .10), (.215, KP - .60), (-.215, KP - .60), (-.040, KP - .10)]), .006); oog = Point(0, KP).buffer(.036, quad_segs=8); pl = pl.difference(gl_).difference(oog)
    R = Relief(*([rug([(.42 * math.cos(a), KP + .42 * math.sin(a)) for a in np.linspace(.15, math.pi - .15, 24)], -.004, .008, .008), rug([(.27 * math.cos(a), KP + .27 * math.sin(a)) for a in np.linspace(.0, math.pi, 20)], -.004, .008, .008)] + [rug([(sg * .16, KP - .02), (sg * .33, KP - .34)], -.004, .008, .008) for sg in (1, -1)] if hoog else []))
    c.v(pl, METAL, R if hoog else 0., diep=.055, rnd=.006 if hoog else 0., stap=(.05, .05), col=(.40, .40, .42), wand=CHASSIS); klaar(c, m)
    m.box((.80, .30, .012), (0, KP + .10, 1.128), CHASSIS); [m.box((.05, .52, .05), (sg * .30, KP - .06, 1.105), CHASSIS, bevel=.008) for sg in (1, -1)]
    for sg in (1, -1): m.box((.075, .24, .10), (sg * .36, KP, 1.085), CHASSIS, bevel=.012, top=(1., .55)); m.cyl(.034, .10, (sg * .41, KP, 1.120), CHASSIS, 'X', 16)
    m.vak = VAK['chassis']; m.box((.90, .74, .014), (0, KP, 1.063), CHASSIS); m.vak = 0
    if hoog: m.tube([(-.20, KP + .12, 1.115), (-.52, KP + .16, 1.118), (-.60, KP + .17, 1.112)], .009, METAL, 8); m.tube([(-.60, KP + .17, 1.112), (-.635, KP + .165, 1.13), (-.62, KP + .16, 1.16)], .009, METAL, 8)

# ---------- loopbrug, tanks, zijkanten ----------
def dek(m, g):
    ya = g['ya']; hoog = Q.fijn == 2; c = Cabine(vlakB(1.082)); m.box((.86, .05, .03), (0, 1.27, 1.066), CHASSIS); m.box((.86, .05, .03), (0, 2.42, 1.066), CHASSIS)
    for y0, y1 in ((1.18, 1.835), (1.845, 2.50)): c.v(rond(sbox(-.455, y0, .455, y1), .012), TRAAN, 0., diep=.016, rnd=.003, stap=(.4, .4)); c.v(unary_union([zet(rr(.115, .032, .015), x, y0 + .07) for x in (-.33, .33)]), CHASSIS, .0015, diep=.002)
    klaar(c, m, 'dek')
def tanks(m, g):
    """aluminium brandstoftanks met spanbanden; links ook AdBlue en accubak"""
    hoog = Q.fijn == 2; n = fijn(8, 3, 1)
    def tank(sg, y0, y1, mat, vak, b=.335, h=.315, x=.862, z=.700, r=.10, kap=None, banden=()):
        P = shapely.get_coordinates(rr(b * 2, h * 2, r, n).exterior)[:-1]; N = Net(); L = [(0., -.030, 0)] if False else []; e = .022; rij = [(y0, .93), (y0 + e * .3, .975), (y0 + e, 1.), (y1 - e, 1.), (y1 - e * .3, .975), (y1, .93)]
        G = np.array([np.column_stack([sg * (x + P[:, 0] * k), np.full(len(P), y), z + P[:, 1] * k]) for y, k in rij]); raster(N, G, mat, 40, rond_j=True, flip=sg < 0)
        for i in (0, -1): p = G[i]; q = np.concatenate([p.mean(0)[None]] * len(p)); raster(N, np.stack([q, p] if i == 0 else [p, q]), mat, 40, rond_j=True, flip=sg < 0)
        erin(m, N, vak)
        for y in banden: B = Net(); raster(B, np.array([np.column_stack([sg * (x + P[:, 0] * (1 + .012 * k)), np.full(len(P), yy), z + P[:, 1] * (1 + .012 * k)]) for yy, k in ((y - .026, 0), (y - .024, 1), (y + .024, 1), (y + .026, 0))]), RUBBER, 40, rond_j=True, flip=sg < 0); erin(m, B)
        if kap and hoog: yk, kl = kap; m.lathe([(.062, 0), (.062, .016), (.052, .022), (.052, .046), (.046, .052), (.001, .052)], (sg * (x - .02), yk, z + h - .004), [METAL, METAL, BLACK, BLACK, BLACK] if kl is None else [BLACK, BLACK, VCOL, VCOL, VCOL], 28, 'Z', cap=False, col=kl or (.9, .9, .9))
    tank(1, .70, 2.36, ALU, 'tank', kap=(2.10, None), banden=(.95, 1.52, 2.09)); tank(-1, .70, 1.72, ALU, 'tank', kap=(1.50, None), banden=(.92, 1.46)); tank(-1, 1.76, 2.20, BLACK, '-', b=.32, h=.29, z=.68, r=.05, kap=(1.98, (.05, .16, .55)))
    m.box((.60, .22, .50), (-.87, 2.34, .68), BLACK, bevel=.02); m.box((.60, .42, .46), (.87, 2.64, .66), CHASSIS, bevel=.03); m.box((.60, .42, .46), (-.87, 2.70, .66), CHASSIS, bevel=.03)
    for sg in (1, -1): c = Cabine(vlakB(1.030)); c.v(zet(rr(.40, .24, .012), sg * .98, 2.66), TRAAN, 0., diep=.02, rnd=.003, stap=(.4, .4)); klaar(c, m, 'dek')

# ---------- wielen ----------
def wiel_truck(m, side, achter, r=.505, W=.150):
    """315/70 R22.5 op een gesmede aluminium velg: tien ronde gaten, tien moeren; voor bol, achter diep"""
    a = side; hoog = Q.fijn == 2; seg = fijn(72, 28, 16)
    def L(prof, mats, vak='-', sg=seg, **k):
        N = Net(); P = np.array(prof, float); draai(N, P, (0, 0, 0), (a, 0, 0), mats, sg, 32, **k); erin(m, N, vak)
    for o in [0] + ([-.340] if achter else []):   # band
        zij = [(.302, W * .74), (.316, W * .90), (.330, W * .955), (.362, W * .985), (.405, W), (.440, W * .985), (.468, W * .945), (.488, W * .875), (.499, W * .79), (.505, W * .66)]; g = []
        for q in ((.40, .0, -.40) if achter else (.52, .19, -.17, -.50)): g += [(r, o + W * (q + .075)), (r - .013, o + W * (q + .055)), (r - .013, o + W * (q - .030)), (r, o + W * (q - .050))] if Q.fijn else []
        P = [(q, o + x) for q, x in zij] + g + [(q, o - x) for q, x in zij[::-1]]; L(P[::-1], RUBBER)
    if hoog:   # merkrand op de wang van de band
        for q in (.352, .452): L([(q + .003, W * .982), (q + .0015, W * 1.012), (q - .0015, W * 1.012), (q - .003, W * .982)], RUBBER)
    # velgbed, schijf met gaten, naaf
    xs = -.098 if achter else .066; bed = [(.300, W * .74), (.306, W * .80), (.306, W * .86), (.298, W * .885), (.288, W * .84), (.283, W * .70)] + ([(.274, W * .45), (.266, 0.), (.262, -.050), (.258, -.080), (.248, xs)] if achter else [(.276, .080), (.268, .050), (.262, .046), (.254, .052), (.246, xs)]); L(bed[::-1], ALU, 'velg')
    S = Lap(lambda u, v: np.column_stack([np.full(np.shape(u), a * xs), a * np.asarray(u), v]), 1.); sch = Point(0, 0).buffer(.250, quad_segs=fijn(18, 7, 4)).difference(Point(0, 0).buffer(.120, quad_segs=fijn(12, 5, 3)))
    if Q.fijn: sch = sch.difference(unary_union([Point(.2195 * math.cos(q), .2195 * math.sin(q)).buffer(.0265 if hoog else .027, quad_segs=fijn(6, 2, 2)) for q in (2 * math.pi * k / 10 for k in range(10))]))
    N = Net(); plaat(N, S, sch, ALU, 0., diep=.024, rnd=.005 if hoog else 0., stap=(.2, .2)); erin(m, N, 'velg'); L([(.0001, xs - .05), (.262, xs - .05)], BLACK)
    nb = xs + .012; L([(.190, xs + .0004), (.187, nb), (.146, nb), (.142, xs)][::-1] if hoog else [(.142, xs + .002), (.190, xs + .002)], ALU, 'velg')
    if achter: L([(.0001, .062), (.060, .062), (.105, .058), (.122, .050), (.132, .036), (.138, .010), (.138, xs)], CHASSIS, 'naaf'); kop = .062
    else: L([(.0001, .176), (.055, .176), (.075, .170), (.084, .160), (.086, .128), (.120, .122), (.131, .114), (.136, .098), (.138, xs)], CHASSIS, 'naaf'); kop = .122
    if Q.fijn:
        for k in range(10):
            q = 2 * math.pi * (k + .5) / 10; N = Net(); draai(N, [(.0001, .046), (.009, .046), (.0135, .042), (.0150, .032), (.0165, .008), (.0215, .005), (.0215, 0)] if hoog else [(.0001, .04), (.016, .036), (.017, 0)], (a * nb, math.cos(q) * .1675, math.sin(q) * .1675), (a, 0, 0), CHROME, 14 if hoog else 5, 30); erin(m, N, 'moer')
        if hoog:
            for k in range(8 if achter else 6): q = 2 * math.pi * k / (8 if achter else 6); N = Net(); rk = .092 if achter else .107; draai(N, [(.0001, .010), (.006, .010), (.008, .007), (.008, -.004)], (a * (kop - .004), math.cos(q) * rk, math.sin(q) * rk), (a, 0, 0), METAL, 6, 30); erin(m, N, 'naaf')

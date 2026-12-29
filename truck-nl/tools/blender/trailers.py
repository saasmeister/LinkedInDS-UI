from lib import *
from truck import wheel, arch, text, lamp_rear
from cars import beacon_bar
F, B = 1.42, -12.13; L = F - B; YC = (F + B) / 2          # oorsprong = grond onder de koppelpen
AX = (-6.35, -7.66, -8.97)
def base(m, rail=True, ztop=1.2, back=B, front=F, tape=True):
    if rail:
        for sg in (1, -1): m.extrude([(front - .1, ztop - .02), (front - .1, ztop - .14), (-2.6, ztop - .16), (-3.6, ztop - .42), (back + .1, ztop - .42), (back + .1, ztop - .02)], sg * .5 - .04, sg * .5 + .04, CHASSIS)
        for y in np.arange(front - .5, back, -1.3): m.box((2.44, .07, .1), (0, y, ztop - .06), CHASSIS)
        m.box((1.0, 1.6, .02), (0, .3, ztop - .15), METAL); m.cyl(.045, .1, (0, 0, ztop - .2), METAL, 'Z', 12)
    for y in AX: m.cyl(.075, 1.9, (0, y, .5), CHASSIS, 'X', 12); m.box((.12, .9, .1), (.55, y + .25, .62), CHASSIS); m.box((.12, .9, .1), (-.55, y + .25, .62), CHASSIS); m.cyl(.14, .22, (.55, y - .3, .72), RUBBER, 'Z', 12); m.cyl(.14, .22, (-.55, y - .3, .72), RUBBER, 'Z', 12)
    arch(m, AX[0], .5, .56, .82, 1.26, 25, 100, BLACK, n=8); arch(m, AX[1], .5, .56, .82, 1.26, 70, 110, BLACK, n=5); arch(m, AX[2], .5, .56, .82, 1.26, 80, 160, BLACK, n=8)
    for sg in (1, -1): # poten, zijbescherming
        m.box((.13, .13, .72), (sg * .82, -2.35, .74), CHASSIS); m.box((.3, .3, .04), (sg * .82, -2.35, .37), CHASSIS)
        for z in (.55, .85): m.box((.03, 2.7, .1), (sg * 1.24, -4.05, z), ALU)
        for y in (-2.9, -5.1): m.box((.04, .06, .5), (sg * 1.22, y, .82), CHASSIS)
        for y in (.9, -1.4, -3.2, -5.0, -9.8, -11.4): m.box((.012, .1, .04), (sg * 1.277, y, ztop - .07), ORANGE)
        m.box((.42, .02, .4), (sg * 1.02, back + .7, .42), RUBBER)
    m.box((1.7, .06, .08), (.0, -2.35, .92), CHASSIS); m.box((2.4, .1, .12), (0, back + .12, .52), CHASSIS, bevel=.015); [m.box((.09, .07, ztop - .92), (sg * .5, back + .15, (ztop - .42 + .5) / 2), CHASSIS) for sg in (1, -1)]; m.box((2.52, .06, .22), (0, back + .05, ztop - .1), CHASSIS)
    for sg in (1, -1):
        m.box((.5, .05, .15), (sg * .95, back + .02, ztop - .11), BLACK, bevel=.01)
        for dx, w, mt in ((-.17, .11, REVERSE), (-.03, .14, TAIL), (.13, .14, IND_R if sg > 0 else IND_L)): m.box((w, .02, .11), (sg * (.95 + dx), back - .012, ztop - .11), mt, bevel=.008)
        m.box((.1, .02, .1), (sg * .62, back + .06, .52), REFL)
    m.quad((0, back + .012, ztop - .11), .52, .11, PLATE); m.quad((0, back + .062, .52), .52, .11, PLATE)
    if tape:
        for sg in (1, -1): m.box((.004, L - .3, .05), (sg * 1.278, YC, ztop + .03), REFL)
def axles():
    out = []
    for i, y in enumerate(AX):
        w = M(f'ax{i}'); wheel(w, 1.07, side=1, w=.36, r=.5); wheel(w, -1.07, side=-1, w=.36, r=.5); o = w.object(40); o.location = (0, y, .5); out.append(o)
    return out
def side_panel(m, z0, z1, mat, fold=0., n=54, x=1.272, y0=B + .04, y1=F - .04, border=True):
    for sg in (1, -1):
        rows = []; zs = [z0, z0 + .03, z0 + .12, (z0 + z1) / 2, z1 - .12, z1 - .03, z1]  # de rand zit achter het profiel: daar is het donker, vlak ernaast niet
        for z in zs:
            r = []
            for j in range(n + 1):
                y = y0 + (y1 - y0) * j / n; d = fold * (math.sin(j * 1.9) * .5 + math.sin(j * .83 + 1) * .5) * (0 if z in (z0, z1) else 1); r.append((sg * (x + d), y, z))
            rows.append(r)
        v = lambda i: (zs[i] - z0) / (z1 - z0)
        m.grid(rows, mat, flip=sg < 0, uv=(lambda i, j: (j / n, v(i))) if sg > 0 else (lambda i, j: (1 - j / n, v(i))))
def rear_doors(m, z0, z1, mat, y=B):
    m.box((2.52, .05, z1 - z0), (0, y + .02, (z0 + z1) / 2), mat)
    m.box((.012, .012, z1 - z0 - .05), (0, y - .008, (z0 + z1) / 2), BLACK)
    for x in (-.95, -.35, .35, .95): m.cyl(.016, z1 - z0 - .1, (x, y - .035, (z0 + z1) / 2), CHROME, 'Z', 8); m.box((.16, .02, .04), (x + (.09 if x < 0 else -.09), y - .04, z0 + .9), CHROME)
    for sg in (1, -1):
        for k in range(4): m.box((.05, .03, .08), (sg * 1.255, y - .012, z0 + .3 + k * (z1 - z0 - .6) / 3), CHROME)
        m.box((.05, .006, z1 - z0 - .15), (sg * 1.2, y - .009, (z0 + z1) / 2), REFL)
    m.box((2.35, .006, .05), (0, y - .009, z1 - .06), REFL)
def curtain():
    m = M('body'); base(m); z0, z1 = 1.18, 3.96
    m.box((2.54, L, .08), (0, YC, 1.2), CHASSIS); m.box((2.55, L, .07), (0, YC, z1 + .0), WHITE, bevel=.01); m.box((2.55, .06, z1 - z0), (0, F - .02, (z0 + z1) / 2), WHITE, bevel=.01)
    side_panel(m, z0 + .02, z1 - .02, TARP, fold=.012)
    for sg in (1, -1):
        for j, y in enumerate(np.arange(F - .5, B + .3, -.62)): m.box((.006, .045, .34), (sg * 1.283, y, z0 + .02), BLACK); m.box((.014, .055, .07), (sg * 1.288, y, z0 + .06), METAL)
        for y in (F - .03, B + .05): m.box((.03, .09, z1 - z0), (sg * 1.265, y, (z0 + z1) / 2), ALU)
        m.box((.035, L, .09), (sg * 1.262, YC, z1 - .02), ALU)
    rear_doors(m, z0, z1, WHITE); return [m.object()] + axles()
def reefer():
    m = M('body'); base(m); z0, z1 = 1.16, 3.98; m.box((2.58, L, z1 - z0), (0, YC, (z0 + z1) / 2), WHITE, bevel=.03); side_panel(m, z0 + .14, z1 - .12, TARP, x=1.302, n=2)
    for sg in (1, -1): m.box((.02, L, .14), (sg * 1.295, YC, z0 + .06), ALU); m.box((.02, L, .1), (sg * 1.295, YC, z1 - .06), ALU); m.box((.004, L - .4, .05), (sg * 1.307, YC, z0 + .06), REFL)
    rear_doors(m, z0 + .02, z1 - .02, WHITE, B - .02)
    m.box((2.0, .5, 1.55), (0, F + .24, 3.05), WHITE, bevel=.08, seg=3); m.box((1.5, .02, .62), (0, F + .50, 3.35), GRILLE); [m.box((1.46, .02, .03), (0, F + .512, 3.12 + k * .075), BLACK) for k in range(7)]; m.box((1.2, .02, .4), (0, F + .5, 2.65), BLACK, bevel=.01)
    m.box((1.5, .55, .6), (0, -3.6, .78), CHASSIS, bevel=.05); return [m.object()] + axles()
def container():
    m = M('body'); base(m, ztop=1.18, tape=False); z0, z1 = 1.24, 3.86; l0, l1 = F - .02, F - 12.21
    pts = []
    for sg in (1, -1):
        rows = [[], []]; y = l0 - .16; n = 0
        while y > l1 + .2:
            for d, st in ((0, .07), (0, .068), (.036, .07), (.036, .068)): rows[0].append((sg * (1.215 - d), y, z0 + .16)); rows[1].append((sg * (1.215 - d), y, z1 - .1)); y -= st
        J = len(rows[0]) - 1; m.grid(rows, TARP, flip=sg > 0, uv=(lambda i, j: (1 - j / J, i)) if sg > 0 else (lambda i, j: (j / J, i)))
        for z, h in ((z0 + .08, .16), (z1 - .05, .1)): m.box((.06, l0 - l1, h), (sg * 1.19, (l0 + l1) / 2, z), TARP, col=(1, 1, 1))
        for y in (l0 - .08, l1 + .08): m.box((.17, .17, z1 - z0), (sg * 1.135, y, (z0 + z1) / 2), TARP); [m.box((.18, .18, .12), (sg * 1.135, y, z), METAL) for z in (z0 + .06, z1 - .06)]
    m.box((2.36, l0 - l1 - .1, .04), (0, (l0 + l1) / 2, z1 - .02), TARP); m.box((2.3, .04, z1 - z0 - .1), (0, l0 - .1, (z0 + z1) / 2), TARP); m.box((2.3, .04, z1 - z0 - .1), (0, l1 + .1, (z0 + z1) / 2), TARP)
    for x in (-.8, -.3, .3, .8): m.cyl(.018, z1 - z0 - .15, (x, l1 + .04, (z0 + z1) / 2), METAL, 'Z', 8)
    for y in (l0 - .1, l1 + .1): m.box((2.5, .16, .12), (0, y, 1.18), CHASSIS)
    return [m.object()] + axles()
def tanker():
    m = M('body'); base(m, ztop=1.18, tape=False); R = 1.12; zc = 2.42; n = 36; prof = [(F - .1, .02), (F - .16, .55), (F - .34, .88), (F - .62, .985), (F - 1., 1.)] + [(y, 1.) for y in np.linspace(F - 2.5, B + 1.6, 7)] + [(B + .8, 1.), (B + .45, .985), (B + .2, .88), (B + .04, .55), (B, .02)]
    rows = [[(1.10 * R * k * math.copysign(abs(math.cos(a)) ** .86, math.cos(a)), y, zc + R * k * math.copysign(abs(math.sin(a)) ** .86, math.sin(a))) for a in np.linspace(0, 2 * math.pi, n + 1)[:-1]] for y, k in prof]; m.grid(rows, LOGO, closed=True, flip=True)
    for y in np.linspace(F - 1.4, B + 1.2, 6): m.grid([[(1.10 * R * 1.012 * math.copysign(abs(math.cos(a)) ** .86, math.cos(a)), y + d, zc + R * 1.012 * math.copysign(abs(math.sin(a)) ** .86, math.sin(a))) for a in np.linspace(0, 2 * math.pi, n + 1)[:-1]] for d in (.04, -.04)], CHROME, closed=True, flip=True)
    m.box((.7, L - 1.6, .04), (0, YC, zc + R + .05), ALU); [m.cyl(.25, .16, (0, y, zc + R + .1), CHROME, 'Z', 20, bevel=.02) for y in np.linspace(F - 2, B + 2, 5)]
    for sg in (1, -1): m.tube([(sg * .42, F - 1.2, zc + R + .05), (sg * .42, F - 1.2, zc + R + .55), (sg * .42, B + 1.2, zc + R + .55), (sg * .42, B + 1.2, zc + R + .05)], .018, CHROME, 8); m.box((.05, 6.5, .6), (sg * 1.24, -2.2 - .5, 1.5), TARP, bevel=.015); m.box((.004, L - 1.4, .05), (sg * 1.245, YC, 1.32), REFL)
    for y, s in ((B - .02, '-Y'),): m.quad((0, y - .03, 1.75), .4, .3, ORANGE, s); m.box((.42, .02, .32), (0, y - .01, 1.75), BLACK)
    for x in (-.25, .25): m.tube([(x + .7, B - .06, 1.3), (x + .7, B - .06, 3.3)], .016, CHROME, 6)
    for k in range(7): m.cyl(.012, .5, (.7, B - .06, 1.4 + k * .3), CHROME, 'X', 6)
    return [m.object()] + axles()
def tipper():
    m = M('body'); base(m, ztop=1.18); z0, z1 = 1.26, 2.95; f, b = F - .1, B + .5; prof = [(-1.25, z1), (-1.22, z0 + .5), (-.95, z0 + .08), (0, z0), (.95, z0 + .08), (1.22, z0 + .5), (1.25, z1)]
    m.grid([[(x, f, z) for x, z in prof], [(x, b, z) for x, z in prof]], TARP, flip=True); m.grid([[(x * .97, f - .05, z + .03) for x, z in prof], [(x * .97, b, z + .03) for x, z in prof]], METAL, flip=False)
    m.poly([(x, f, z) for x, z in prof][::1], TARP); m.poly([(x, b, z) for x, z in prof][::-1], TARP)
    for y in np.linspace(f - .3, b + .1, 11): m.box((.06, .09, 1.2), (1.27, y, 2.3), TARP, mir=True)
    for sg in (1, -1): m.box((.1, f - b, .1), (sg * 1.25, (f + b) / 2, z1), TARP, bevel=.02)
    rows = [[(x, y, z1 - .12 + .16 * (1 - (x / 1.2) ** 2) * (1 + .5 * math.sin(y * 1.3 + x)) * (0 if j in (0, 40) else 1)) for x in np.linspace(-1.2, 1.2, 9)] for j, y in enumerate(np.linspace(f - .05, b + .05, 41))]; m.grid(rows, VCOL, col=(.20, .15, .09), flip=True)
    m.cyl(.11, 1.6, (0, F + .02, 2.0), CHROME, 'Z', 14); return [m.object()] + axles()
def flat(load):
    m = M('body'); base(m); m.box((2.55, L, .1), (0, YC, 1.22), VCOL, col=(.22, .15, .08)); m.box((2.55, .1, 1.5), (0, F - .05, 1.95), ALU, bevel=.01)
    for sg in (1, -1): m.box((.04, L, .14), (sg * 1.27, YC, 1.21), ALU)
    T = 1.27
    if load == 'staal':
        for y in (-.6, -3.4, -5.9, -8.4): 
            m.lathe([(.30, -.62), (.82, -.62), (.84, -.60), (.84, .60), (.82, .62), (.30, .62)], (0, y, T + .86), METAL, 40, 'X', close=True); m.box((1.3, .16, .16), (0, y + .72, T + .08), VCOL, col=(.3, .2, .1)); m.box((1.3, .16, .16), (0, y - .72, T + .08), VCOL, col=(.3, .2, .1))
            for x in (-.35, .35): m.lathe([(.846, x - .03), (.85, x), (.846, x + .03)], (0, y, T + .86), BLACK, 40, 'X', cap=False)
    else:
        rng = np.random.default_rng(3); cols = [(.35, .11, .06), (.42, .17, .08), (.55, .5, .42), (.4, .4, .4)]
        for i, y in enumerate(np.arange(F - .9, B + .7, -1.32)):
            for sg in (1, -1):
                h = [1.15, 1.0, 1.3, .9][i % 4]; c = cols[(i // 2) % 4]; m.box((1.02, 1.12, h), (sg * .58, y, T + .14 + h / 2), VCOL, bevel=.012, col=c); m.box((1.1, 1.2, .12), (sg * .58, y, T + .06), VCOL, col=(.4, .28, .15))
                for k in range(int(h / .11)): m.box((1.03, 1.13, .008), (sg * .58, y, T + .2 + k * .11), VCOL, col=tuple(q * .45 for q in c))
            m.box((2.3, .05, .01), (0, y, T + .15 + h), BLACK)
    return [m.object()] + axles()
def low():
    """dieplader met graafmachine"""
    m = M('body'); base(m, rail=False, ztop=1.12, tape=False)
    for sg in (1, -1): m.extrude([(F, 1.42), (F, 1.12), (-2.2, 1.12), (-2.9, .5), (-5.4, .5), (-5.7, .98), (B, .98), (B, 1.14), (-5.6, 1.14), (-6., .82), (-2.9, .82), (-2.3, 1.42)], sg * .5 - .07, sg * .5 + .07, PAINT2)
    m.box((2.55, 3.6, .1), (0, -.4, 1.42), PAINT2); m.box((2.75, 3.1, .1), (0, -4.3, .84), PAINT2); m.box((2.75, 6.6, .1), (0, -8.8, 1.16), PAINT2)
    Y = (.62, .36, .01); z = 1.22; yc = -7.2
    for sg in (1, -1): # rupsen
        rows = [[(sg * x, yc + (1.75 if abs(math.cos(a)) > 0 else 0) * math.copysign(min(1, abs(math.cos(a)) * 1.6), math.cos(a)) , z + .42 + .42 * math.copysign(min(1, abs(math.sin(a)) * 1.5), math.sin(a))) for a in np.linspace(0, 2 * math.pi, 29)[:-1]] for x in (.72, 1.3)]; m.grid(rows, RUBBER, closed=True, flip=sg > 0); [m.cyl(.2, .5, (sg * 1.0, yc + dy, z + .3), METAL, 'X', 12) for dy in (-1.2, -.6, 0, .6, 1.2)]; m.box((.5, 3.0, .5), (sg * 1.02, yc, z + .42), CHASSIS)
    m.box((2.45, 3.0, .85), (0, yc - .25, z + 1.42), VCOL, bevel=.08, col=Y); m.box((2.4, .8, 1.0), (0, yc - 1.5, z + 1.45), CHASSIS, bevel=.12); m.box((.98, 1.5, 1.55), (-.72, yc + .55, z + 1.75), GLASS, bevel=.05); m.box((1.02, 1.54, .1), (-.72, yc + .55, z + 2.55), VCOL, bevel=.03, col=Y)
    for x in (-1.2, -.24): [m.box((.06, .06, 1.6), (x, yc + dy, z + 1.75), VCOL, col=Y) for dy in (-.18, 1.29)]
    m.extrude([(yc + .6, z + 1.3), (yc + .9, z + 1.0), (yc + 3.2, z + 2.0), (yc + 5.0, z + 1.35), (yc + 5.05, z + 1.75), (yc + 3.2, z + 2.55)], .12, .52, VCOL, col=Y); m.extrude([(yc + 5.15, z + 1.85), (yc + 4.8, z + 1.75), (yc + 3.4, z + .55), (yc + 3.6, z + .3)], .15, .49, VCOL, col=Y); m.extrude([(yc + 3.7, z + .5), (yc + 2.9, z + .62), (yc + 2.7, z + .1), (yc + 3.1, z + .0), (yc + 3.75, z + .12)], -.25, .85, METAL)
    for sg in (1, -1): m.box((.6, .02, .42), (sg * .95, B - .05, 1.5), REFL)
    m.box((1.2, .02, .28), (0, B - .05, 1.5), REFL); return [m.object()] + axles()
def berg():
    """zware bergingsopbouw (takelwagen) op het chassis van de trekker: kasten, liertrommels, uitschuifbare giek, lepel en zwaailampen"""
    m = M('body'); W = 1.265; F0, B0 = 1.98, -4.55; AS = -1.93; Z = 1.13; band = lambda y0, y1, z, h, mt, d=.004: [m.box((.006, y1 - y0, h), (sg * (W + d), (y0 + y1) / 2, z), mt) for sg in (1, -1)]
    # raam en vloer
    for sg in (1, -1): m.box((.09, F0 - B0, .27), (sg * .43, (F0 + B0) / 2, .95), CHASSIS); m.box((.30, .10, .10), (sg * .62, AS + .55, .56), CHASSIS)
    m.box((2.5, F0 - B0, .07), (0, (F0 + B0) / 2, Z), CHASSIS); m.box((.86, F0 - B0 - .1, .012), (0, (F0 + B0) / 2, Z + .042), ALU)
    # tweede achteras met spatborden
    m.cyl(.10, 1.9, (0, AS, .5), CHASSIS, 'X', 14); m.lathe([(.0, -.2), (.2, -.17), (.24, 0), (.2, .17), (.0, .2)], (0, AS, .5), CHASSIS, 18, 'X'); arch(m, AS, .5, .60, .70, 1.27, 8, 172, BLACK, n=14, lip=.07)
    # kasten met rolluiken, links en rechts
    H = 1.02
    for sg in (1, -1):
        x = sg * .955; m.box((.60, 4.25, H), (x, -.18, Z + .035 + H / 2), PAINT, bevel=.03, seg=2); m.box((.62, 4.27, .035), (x, -.18, Z + H + .045), ALU, bevel=.01)
        for y0, y1 in ((.98, 1.86), (.02, .90), (-.94, -.06), (-1.90, -1.02)):
            m.box((.012, y1 - y0, H - .20), (sg * (W - .003), (y0 + y1) / 2, Z + .52), BLACK, bevel=.004)
            n = 13
            for i in range(n): m.box((.012, y1 - y0 - .05, (H - .27) / n - .006), (sg * (W + .006), (y0 + y1) / 2, Z + .165 + (H - .27) * (i + .5) / n), ALU, bevel=.003)
            m.box((.02, .30, .035), (sg * (W + .016), (y0 + y1) / 2, Z + .16), CHROME, bevel=.006); m.box((.014, .08, .05), (sg * (W + .012), (y0 + y1) / 2, Z + .21), BLACK, bevel=.004)
        m.box((.05, .10, .06), (sg * (W - .01), 1.93, Z + H - .06), ORANGE, bevel=.01); m.box((.05, .10, .06), (sg * (W - .01), -2.26, Z + H - .06), ORANGE, bevel=.01)
        # lage kast achter het wiel, met zijlampen
        m.box((.52, 1.25, .56), (sg * .99, -3.30, .82), PAINT, bevel=.025); m.box((.012, 1.05, .42), (sg * (W - .008), -3.30, .82), ALU, bevel=.004); m.box((.02, .18, .03), (sg * (W + .004), -3.30, .99), CHROME, bevel=.004)
        m.box((.60, 1.95, .05), (sg * .955, -3.42, Z + .06), ALU, bevel=.008)
        for y in (-2.45, -4.3): m.box((.012, .10, .045), (sg * (W + .006), y, Z - .01), ORANGE)
        # stempel naast de achterkant
        m.box((.20, .22, 1.25), (sg * 1.03, -4.42, 1.02), PAINT, bevel=.015); m.box((.14, .16, .30), (sg * 1.03, -4.42, .36), CHROME); m.box((.32, .34, .05), (sg * 1.03, -4.42, .22), CHASSIS, bevel=.01)
        m.tube([(sg * .72, 1.82, 1.2), (sg * .72, 1.86, 2.4), (sg * .66, 1.88, 3.55)], .035, ALU, 10); m.tube([(sg * .72, 1.55, 2.2), (sg * .70, 1.86, 3.0)], .022, ALU, 8)
    band(-2.28, 1.92, Z + .085, .055, REFL)
    # portaal achter de cabine: zwaailampen, werklampen en sjorbanden
    m.box((1.50, .07, .07), (0, 1.88, 3.58), ALU, bevel=.01); m.box((1.46, .05, .05), (0, 1.87, 2.75), ALU, bevel=.01); beacon_bar(m, 1.88, 3.60, 1.62, ORANGE)
    for x in (-.52, -.2, .2, .52): m.box((.17, .08, .13), (x, 1.80, 3.46), BLACK, bevel=.02); m.box((.14, .01, .10), (x, 1.757, 3.46), HEAD)
    for i, x in enumerate((-.45, -.28, .28, .45)): m.tube([(x, 1.84, 2.72), (x + .02, 1.80, 2.35), (x + .06, 1.82, 1.95), (x + .10, 1.84, 2.35), (x + .10, 1.84, 2.70)], .020, ORANGE if i % 2 else RUBBER, 6)
    # draaikrans, giek in drie delen en hefcilinders
    m.cyl(.40, .22, (0, 1.10, Z + .14), CHASSIS, 'Z', 28, bevel=.02); m.box((.74, .95, .62), (0, 1.10, Z + .54), PAINT, bevel=.04); m.cyl(.09, .86, (0, 1.30, 2.12), CHROME, 'X', 16)
    a = math.radians(-13.); piv = (1.30, 2.12); P = lambda s, h: (piv[0] - s * math.cos(a) + h * math.sin(a), piv[1] - s * math.sin(a) + h * math.cos(a))
    def balk(s0, s1, h0, h1, b, mt): m.extrude([P(s0, h0), P(s1, h0 + .03), P(s1, h1 - .02), P(s0, h1)], -b, b, mt)
    balk(-.25, 4.15, -.24, .30, .23, PAINT); balk(4.05, 5.05, -.17, .23, .18, WHITE); balk(4.95, 5.75, -.11, .17, .135, PAINT)
    for s in (.6, 1.7, 2.8, 4.02): (y, z), (y2, z2) = P(s, -.26), P(s, .32); m.extrude([(y, z), (y - .07, z), (y2 - .07, z2), (y2, z2)], -.25, .25, CHASSIS)
    y, z = P(5.75, .05); m.box((.40, .26, .34), (0, y - .02, z), CHASSIS, bevel=.03)
    for sg in (1, -1):
        m.cyl(.16, .055, (sg * .13, y - .10, z + .10), METAL, 'X', 20, bevel=.012); y2, z2 = P(3.1, -.24); m.tube([(sg * .30, .55, 1.32), (sg * .30, .55 + (y2 - .55) * .58, 1.32 + (z2 - 1.32) * .58)], .075, BLACK, 14); m.tube([(sg * .30, .55 + (y2 - .55) * .55, 1.32 + (z2 - 1.32) * .55), (sg * .28, y2, z2)], .045, CHROME, 12); m.box((.10, .16, .16), (sg * .29, y2, z2), CHASSIS, bevel=.02)
        # lier met staalkabel over de giek naar de haak
        m.cyl(.15, .30, (sg * .19, .82, 2.28), METAL, 'X', 22, bevel=.015); [m.cyl(.20, .02, (sg * .19 + dx, .82, 2.28), CHASSIS, 'X', 22) for dx in (-.16, .16)]; y3, z3 = P(1.2, .36); m.tube([(sg * .16, .80, 2.44), (sg * .14, y3, z3 + .02), (sg * .13, y - .02, z + .27), (sg * .13, y - .25, z + .16), (sg * .13, y - .26, z - .55)], .011, METAL, 6); m.box((.13, .10, .22), (sg * .13, y - .26, z - .64), ORANGE, bevel=.03); m.tube([(sg * .13, y - .26, z - .74), (sg * .13, y - .26, z - .84), (sg * .13, y - .33, z - .92), (sg * .13, y - .40, z - .85), (sg * .13, y - .39, z - .78)], .024, METAL, 8)
        for k in range(3): m.tube([(sg * (.12 + k * .035), 1.0, 1.72), (sg * (.17 + k * .035), .55, 1.92 + k * .02), (sg * (.24 + k * .012), P(.9, 0)[0], P(.9, 0)[1]), (sg * .245, P(2.6, .05)[0], P(2.6, .05)[1])], .014, RUBBER, 6)
    # lepel: mast, opgeklapte arm met wielklemmen
    m.box((.62, .34, 1.05), (0, -4.42, 1.10), CHASSIS, bevel=.03); m.box((.42, .26, 1.25), (0, -4.62, 1.32), PAINT, bevel=.02); m.extrude([(-4.70, .62), (-4.98, .62), (-5.12, 1.62), (-4.92, 1.66)], -.17, .17, BLACK); m.box((1.95, .20, .20), (0, -5.03, 1.60), BLACK, bevel=.03)
    for sg in (1, -1): m.box((.12, .30, .16), (sg * .86, -5.12, 1.72), PAINT, bevel=.02); m.box((.10, .10, .42), (sg * .60, -5.05, 1.86), CHASSIS, bevel=.02); m.tube([(sg * .22, -4.52, .72), (sg * .20, -4.86, 1.38)], .05, CHROME, 10)
    # achterkant: rood-gele strepen, lampen en kenteken
    for sg in (1, -1):
        m.box((.60, .04, .30), (sg * .92, -4.55, 1.33), BLACK, bevel=.01); lamp_rear(m, -4.58, .78, .93) if sg > 0 else None
        for i in range(5): x0 = sg * (.66 + i * .105); m.poly([(x0, -4.572, 1.20), (x0 + .055, -4.572, 1.20), (x0 + .055 + sg * .10, -4.572, 1.46), (x0 + sg * .10, -4.572, 1.46)], REFL if i % 2 == 0 else TAIL)
        m.cyl(.055, .12, (sg * 1.03, -4.42, 1.71), ORANGE, 'Z', 14, bevel=.02)
    m.box((2.46, .10, .16), (0, -4.50, .50), CHASSIS, bevel=.015); m.quad((0, -4.561, .50), .52, .11, PLATE)
    for sg in (1, -1): text(m, 'BERGING', .27, (sg * .236, P(2.1, .03)[0], P(2.1, .03)[1]), BLACK, .008, (math.pi / 2, 0, sg * math.pi / 2))
    w = M('ax0'); wheel(w, 1.07, side=1, w=.30, dual=True); wheel(w, -1.07, side=-1, w=.30, dual=True); o = w.object(40); o.location = (0, AS, .505); return [m.object(), o]
ALL = dict(curtain=curtain, reefer=reefer, container=container, tanker=tanker, tipper=tipper, steel=lambda: flat('staal'), bricks=lambda: flat('stenen'), low=low)
LOS = dict(berg=berg)                                                 # staat in een eigen bestand: trailers_berg
if __name__ == '__main__':
    S = sys.argv[1]
    for n in sys.argv[2:]: reset(); {**ALL, **LOS}[n](); render(f'{S}/tr_{n}.png', (9.5, -20.5, 4.6) if n != 'low' else (11, 4, 4.4), (0, -5.6, 1.7), 42, (760, 430), 12)

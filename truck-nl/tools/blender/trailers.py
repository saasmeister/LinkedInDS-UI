from lib import *
from truck import wheel, arch, text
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
    m.box((1.7, .06, .08), (.0, -2.35, .92), CHASSIS); m.box((2.4, .1, .12), (0, back + .12, .52), CHASSIS, bevel=.015); m.box((2.52, .06, .22), (0, back + .05, ztop - .1), CHASSIS)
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
        rows = []; zs = [z0, z0 + .03, (z0 + z1) / 2, z1 - .03, z1]
        for z in zs:
            r = []
            for j in range(n + 1):
                y = y0 + (y1 - y0) * j / n; d = fold * (math.sin(j * 1.9) * .5 + math.sin(j * .83 + 1) * .5) * (0 if z in (z0, z1) else 1); r.append((sg * (x + d), y, z))
            rows.append(r)
        v = lambda i: [0, .01, .5, .99, 1][i]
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
    m = M('body'); base(m); z0, z1 = 1.16, 3.98; m.box((2.58, L, z1 - z0), (0, YC, (z0 + z1) / 2), WHITE, bevel=.03); side_panel(m, z0 + .14, z1 - .12, TARP, x=1.293, n=2)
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
            for x in (-.35, .35): m.lathe([(.846, x - .03), (.85, x), (.846, x + .03)], (0, y, T + .86), ORANGE if False else BLACK, 40, 'X', cap=False)
    else:
        rng = np.random.default_rng(3); cols = [(.35, .11, .06), (.42, .17, .08), (.55, .5, .42), (.4, .4, .4)]
        for i, y in enumerate(np.arange(F - .9, B + .7, -1.32)):
            for sg in (1, -1):
                h = [1.15, 1.0, 1.3, .9][i % 4]; c = cols[(i // 2) % 4]; m.box((1.02, 1.12, h), (sg * .58, y, T + .14 + h / 2), VCOL, bevel=.012, col=c); m.box((1.1, 1.2, .12), (sg * .58, y, T + .06), VCOL, col=(.4, .28, .15))
                for k in range(int(h / .11)): m.box((1.03, 1.13, .008), (sg * .58, y, T + .2 + k * .11), VCOL, col=tuple(q * .45 for q in c))
            m.box((2.3, .05, .01), (0, y, T + .15 + h), ORANGE if False else BLACK)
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
ALL = dict(curtain=curtain, reefer=reefer, container=container, tanker=tanker, tipper=tipper, steel=lambda: flat('staal'), bricks=lambda: flat('stenen'), low=low)
if __name__ == '__main__':
    S = sys.argv[1]
    for n in sys.argv[2:]: reset(); ALL[n](); render(f'{S}/tr_{n}.png', (9.5, -20.5, 4.6) if n != 'low' else (11, 4, 4.4), (0, -5.6, 1.7), 42, (760, 430), 12)

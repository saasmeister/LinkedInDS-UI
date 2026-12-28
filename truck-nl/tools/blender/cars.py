"""Overig verkeer. Personenauto's worden uit maten opgebouwd: onderbouw (rondom gelofte schil met wielkasten), schouder/motorkap, daklijn met ruiten."""
from lib import *
from truck import Cab, pchip, strip, sym, lamp, wheel, bars, ring, text, tractor, arch, lamp_rear, MODELS, SW, AX_F
from shapely.geometry import Polygon, Point, box as sbox
from shapely import affinity
SIDE = [(.15, .07), (.28, .035), (.45, .01), (.62, .0), (.80, .012), (1.05, .035), (1.4, .06)]
class End(Cab):
    """voor- of achterkant; de achterkant is dezelfde vorm, 180 graden gedraaid"""
    def __init__(s, back=False, **k): super().__init__(k); s.back = back
    def hwz(s, z): return s.hw - pchip([a for a, _ in s.side], [b for _, b in s.side], z)
    def pt(s, u, z, off=0.):
        p = super().pt(u, z, off); return Vector((-p.x, -p.y, z)) if s.back else p
def smooth(a, b, x): t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t)
def car(p, livery=None, seg=22):
    """p: maten. Oorsprong = grond midden tussen de assen; +Y vooruit."""
    m = M('body'); L, W, H, wb = p['L'], p['W'], p['H'], p['wb']; yF = wb / 2 + p['fo']; yR = yF - L; hw = W / 2; r = p.get('r', .325); Ra = r + p.get('gap', .055); ax = (wb / 2, -wb / 2); side = p.get('side', SIDE); clad = p.get('clad')
    fz = p['fz']; rz = p['rz']; F = End(yf=yF, hw=hw, rf=p.get('rf', .42), bul=p.get('bul', .16), side=side, prof=fz); R = End(True, yf=-yR, hw=hw, rf=p.get('rr', .30), bul=p.get('bulr', .08), side=side, prof=rz)
    top = lambda y: pchip([a for a, _ in p['top']][::-1], [b for _, b in p['top']][::-1], y); z0 = p.get('z0', .20)
    def bot(y):
        for a in ax:
            if abs(y - a) < Ra: return max(z0, r + math.sqrt(max(0, Ra * Ra - (y - a) ** 2)))
        return z0
    yc, yb = p['cowl'], p['back']                                      # voet voorruit / achterruit
    fr = [0, .3, .6, .85, 1.]; arc = [.2, .4, .6, .8, 1.]; cs = [math.cos(k * math.pi / 8) for k in range(9)]
    ys = sorted({round(y, 3) for y in [ax[0] + Ra * c * 1.0001 for c in cs] + [ax[1] + Ra * c * 1.0001 for c in cs] + p['win'] + [ax[0] - Ra - .02, ax[1] + Ra + .02, ax[1] - Ra - .02]}, reverse=True)
    yfs = F.pt(F.ue(.6), .6).y - .03; yrs = R.pt(-R.ue(.6), .6).y + .03; ys = [y for y in ys if yrs < y < yfs]
    def per(t):                                                        # punten rondom op relatieve hoogte t
        out = []
        for E, rev in ((F, False), (R, True)):
            q = []
            for k in range(len(fr) + len(arc)):
                z = .6
                for _ in range(3):
                    LL = E.hwz(z) - E.rf; u = fr[k] * LL if k < len(fr) else LL + E.rf * math.pi / 2 * arc[k - len(fr)]; P = E.pt(-u if E.back else u, z); z = bot(P.y) + (top(P.y) - bot(P.y)) * t
                q.append(E.pt(-u if E.back else u, z))
            if not rev: out += q; [out.append(Vector((F.hwz(bot(y) + (top(y) - bot(y)) * t), y, bot(y) + (top(y) - bot(y)) * t))) for y in ys]
            else: out += q[::-1]
        return out
    T = [0, .06, .2, .36, .52, .68, .84, .95, 1.]; rows = [per(t) for t in T]; n = len(rows[0]); PB = LIVERY if livery else PAINT
    def mb(i, j):
        y = (rows[i][j].y + rows[i][(j + 1) % n].y) / 2; z = rows[i][j].z
        if i < (3 if clad else 1): return BLACK
        return PB
    g1, _ = m.grid(rows, mb, flip=False)
    # schouder, motorkap en achterklep: van de rand naar de voet van de ruiten
    nf = len(fr) + len(arc); nr = nf; ns = len(ys); wbz = lambda y: F.hwz(top(y)) - .045; dome = p.get('dome', .05); base = []
    fx = np.linspace(0, 1, nf); 
    for j in range(n):
        q = rows[-1][j]
        if j < nf: a = fx[j]; x = a * (wbz(yc) - .02); y = yc - p.get('cc', .16) * a ** 2.4
        elif j >= n - nr: a = fx[n - 1 - j]; x = a * (wbz(yb) - .02); y = yb + p.get('cb', .05) * a ** 2.4
        else: y = min(yc - p.get('cc', .16) - .02, max(yb + p.get('cb', .05) + .02, q.y)); x = wbz(y)
        base.append(Vector((x, y, 0)))
    def hz(x, y): yy = min(yF - .02, max(yR + .02, y)); w = F.hwz(.9); return top(yy) + dome * (1 - min(1, (x / w) ** 2)) * smooth(0, .4, yF - F.bul * (x / hw) ** 2 - y) * smooth(-.02, .22, y - yR)
    sh = [rows[-1]]
    for t in (.12, .4, .7, 1.):
        row = []
        for a, b in zip(rows[-1], base):
            q = a.lerp(b, t); q.z = hz(q.x, q.y) + (0 if t < 1 else .0); 
            if t == .12: q.z = a.z + (hz(q.x, q.y) - a.z) * .8 + .006
            row.append(q)
        sh.append(row)
    g2, _ = m.grid(sh, PB, flip=False)
    # daklijn
    yf2, yb2 = p['roof']; wt = p['wr'] / 2; crown = p.get('crown', .05); zr = H - crown; topr = []; ysa, ysb = yc - p.get('cc', .16) - .02, yb + p.get('cb', .05) + .02; tsa, tsb = yf2 - .10, yb2 + .06
    for j in range(n):
        if j < nf: a = fx[j]; x = a * wt; y = yf2 - .10 * a ** 2.4; z = zr + crown * .5 * (1 - a * a)
        elif j >= n - nr: a = fx[n - 1 - j]; x = a * wt; y = yb2 + .06 * a ** 2.4; z = p.get('zr', zr) + crown * .5 * (1 - a * a)
        else: t = (base[j].y - ysb) / max(.01, ysa - ysb); y = tsb + (tsa - tsb) * t; x = wt; z = p.get('zr', zr) + (zr - p.get('zr', zr)) * smooth(0, .6, t) + p.get('arch', .02) * math.sin(math.pi * min(1, max(0, t)))
        topr.append(Vector((x, y, z)))
    lo = sh[-1]; mid = [a.lerp(b, .5) for a, b in zip(lo, topr)]
    for j, q in enumerate(mid): q.x += .018 * (q.x / wt); q.y += (.03 if j < nf else -.02 if j >= n - nr else 0)
    cen = [Vector((0, min(yf2 - .18, max(yb2 + .16, q.y)), 0)) for q in topr]; rf = [topr]
    for t, dzz in ((.10, .018), (.4, .034), (.75, .046), (1., .05)):
        row = []
        for a, b in zip(topr, cen): q = a.lerp(Vector((b.x, b.y, a.z)), t); e = 1 - (q.x / wt) ** 2; q.z = min(a.z + dzz * crown / .05, H); row.append(q)
        rf.append(row)
    pil = p.get('pil', []); wn = p['win']; blk = p.get('blk', [])
    def mg(i, j):
        if j < nf - 2: return GLASS
        if j < nf: return PAINT if not p.get('dark') else BLACK
        if j >= n - nr + 1: return (GLASS if p.get('rwin', True) else PB) if j >= n - nr + 1 else PB
        if j >= n - nr - 1: return PAINT if not livery else PB
        y = (lo[j].y + lo[j + 1].y) / 2
        for a, b in pil:
            if a > y > b: return BLACK
        for a, b in blk:
            if a > y > b: return PB
        return GLASS
    g3, _ = m.grid([lo, mid, topr], mg, flip=False); g4, _ = m.grid(rf, BLACK if p.get('glasroof') else PAINT, flip=False)
    al = [f for g in (g1, g2, g3, g4) for f in g.values()]; al2 = m.mirror(al); bmesh.ops.remove_doubles(m.b, verts=list({v for f in al + al2 for v in f.verts}), dist=2e-4)
    gl = [f for f in m.b.faces if f[m.mat] == GLASS]; gl.sort(key=lambda f: 0); m.inset(gl, .022, -.006, BLACK)
    if livery:
        m.b.normal_update()
        for f in m.b.faces:
            if f[m.mat] != LIVERY: continue
            nx = f.normal.x
            for l in f.loops:
                c = l.vert.co; t = (c.y - yR) / L; l[m.uv].uv = ((t if nx > 0 else 1 - t), .5 * c.z / H) if abs(nx) > .45 else (t, .5 + .5 * (c.x / W + .5))
    # bodem, wielkuipen
    m.box((W - .16, L - .5, .08), (0, (yF + yR) / 2, z0 + .06), BLACK)
    for a in ax:
        m.box((W - .5, .3, .3), (0, a, r + .05), BLACK)
        for sg in (1, -1): m.grid([[(sg * (F.hwz(r + math.sin(t) * Ra) - .012 if q else hw - .30), a + math.cos(t) * Ra, max(z0, r + math.sin(t) * Ra)) for t in np.linspace(-.25, math.pi + .25, 13)] for q in (1, 0)], BLACK, flip=sg > 0); m.poly([(sg * (hw - .3), a + math.cos(t) * Ra, r + math.sin(t) * Ra) for t in (np.linspace(-.25, math.pi + .25, 13) if sg > 0 else np.linspace(math.pi + .25, -.25, 13))], BLACK)
    # naden, grepen, spiegels
    U = lambda y, z: F.uy(y, z); zt = top(wn[len(wn) // 2]); ln = lambda y, a, b: F.shape(m, [(U(y, .6) - .004, a), (U(y, .6) + .004, a), (U(y, .6) + .004, b), (U(y, .6) - .004, b)], BLACK, .0015, -.002, step=.2, mir=True)
    for y in p.get('doors', []): ln(y, z0 + .10 if abs(y - ax[1]) > Ra + .02 else r + Ra, top(y) - .02)
    for y in p.get('grips', []): m.box((.02, .16, .028), (F.hwz(top(y) - .13) + .006, y, top(y) - .13), PB if not livery else PAINT, bevel=.008, mir=True)
    ym = yc - p.get('cc', .16) - .12; m.box((.20, .10, .13), (hw + .09, ym, top(ym) + .11), PAINT if not p.get('bm') else BLACK, bevel=.035, seg=3, mir=True); m.box((.12, .04, .03), (hw - .01, ym, top(ym) + .05), BLACK, mir=True)
    for sg in (1, -1): m.quad((sg * (hw + .09), ym - .052, top(ym) + .11), .15, .09, MIRROR)
    p['front'](m, F, p); p['rear'](m, R, p)
    for a in ax:
        for sg in (1, -1): m.wheel = (1, a, r); wheel(m, sg * (hw - .115), a, r, r=r, w=.205, side=sg, rim=p.get('rim', ALU), seg=seg, det=False); spokes(m, sg, hw - .115, a, r, p.get('sp', 5)); m.wheel = (0, 0, 0)
    if p.get('rails'): [m.tube([(sg * (wt - .06), yf2 - .2, zr + .03), (sg * (wt - .06), yf2 - .3, zr + .075), (sg * (wt - .06), yb2 + .3, zr + .06), (sg * (wt - .06), yb2 + .2, zr + .02)], .014, BLACK if p.get('bm') else ALU, 6) for sg in (1, -1)]
    return m
def spokes(m, sg, x, y, z, n):
    r = z
    for k in range(n): a = 2 * math.pi * k / n; m.box((.02, r * .17, r * .5), (sg * (x + .088), y + math.sin(a) * r * .33, z + math.cos(a) * r * .33), ALU, rot=(-a, 0, 0))
def front_std(hz=(.60, .73), gr=(.30, .56, .52, .30), u0=.50, drl=True, grille=True, bar=False):
    def f(m, F, p):
        z0, z1 = hz; U = F.ue(.65); P = Polygon([(u0, z1 - .015), (U + .02, z1 + .045), (U + .05, z1 - .01), (U - .02, z0), (u0 + .10, z0)]); F.shape(m, P, BLACK, .006, mir=True, step=.06); F.shape(m, P.buffer(-.014, join_style=2).difference(sbox(U - .10, 0, 9, 9)), HEAD, .009, mir=True, step=.06); F.shape(m, P.buffer(-.014, join_style=2).intersection(sbox(U - .09, 0, 9, 9)), IND_R, .009, mir=True, swap=SW, step=.06)
        if drl: F.shape(m, strip([(u0 + .02, z1 - .03), (U - .02, z1 + .022)], .016), DRL, .013, .005, mir=True, step=.06)
        if grille: G = sym([(0, hz[1] - .035), (u0 - .02, hz[1] - .03), (u0 - .02, hz[0] + .03), (0, hz[0] + .01)]); F.shape(m, G, GRILLE, .006, step=.1); F.shape(m, strip([(-u0 + .03, hz[0] + .065), (u0 - .03, hz[0] + .065)], .012), CHROME, .011, step=.1); F.shape(m, Point(0, sum(hz) / 2 + .0).buffer(.05, 10), CHROME, .014)
        if bar: F.shape(m, strip([(-u0, z1 - .02), (u0, z1 - .02)], .02), DRL, .012, step=.1)
        z = p.get('z0', .20); F.shape(m, sym([(0, z + .20), (.55, z + .20), (.62, z + .04), (0, z + .04)]), GRILLE, .006, step=.1); q = F.pt(0, .46); m.box((.54, .02, .12), (0, q.y + .012, z + .27), BLACK); m.quad((0, q.y + .024, z + .27), .52, .11, PLATE, '+Y')
    return f
def rear_std(tz=(.72, .88), u0=.48, full=False, zp=.62, dif=True, up=None):
    def f(m, R, p):
        z0, z1 = tz; U = R.ue(.7); P = Polygon([(u0, z1), (U + .06, z1 + .02), (U + .02, z0), (u0 + .05, z0 + .02)]) if up is None else Polygon([(U - .30, z0), (U - .24, up), (U - .02, up), (U + .03, z0)])
        R.shape(m, P, BLACK, .006, mir=True, step=.08); Q = P.buffer(-.010, join_style=2); a, b, c, d = Q.bounds; h = b + (d - b) * .36; s2 = {IND_L: IND_R}; R.shape(m, Q.intersection(sbox(0, h, 9, 9)), TAIL, .010, mir=True, step=.08); R.shape(m, Q.intersection(sbox(0, 0, (a + c) / 2, h - .006)), REVERSE, .010, mir=True, step=.08); R.shape(m, Q.intersection(sbox((a + c) / 2, 0, 9, h - .006)), IND_L, .010, mir=True, swap=s2, step=.08)
        if full: R.shape(m, strip([(-u0, z1 - .03), (u0, z1 - .03)], .03), TAIL, .010, step=.1)
        q = R.pt(0, zp); m.box((.54, .02, .12), (0, q.y - .008, zp), BLACK); m.quad((0, q.y - .02, zp), .52, .11, PLATE); z = p.get('z0', .20)
        if dif: R.shape(m, sym([(0, z + .16), (.66, z + .16), (.60, z + .01), (0, z + .01)]), BLACK, .006, step=.1)
        for sg in (1, -1): R.shape(m, [(sg * .62, z + .20), (sg * .76, z + .20), (sg * .76, z + .235), (sg * .62, z + .235)] if sg > 0 else [(-.76, z + .20), (-.62, z + .20), (-.62, z + .235), (-.76, z + .235)], TAIL, .008)
    return f
FZ = [(.18, -.10), (.24, -.03), (.36, .0), (.50, .0), (.60, -.03), (.72, -.09), (.85, -.20)]
RZ = [(.18, -.10), (.26, -.03), (.42, .0), (.60, -.005), (.72, -.05), (.90, -.08), (1.1, -.14)]
CARS = {
 'hatch': dict(L=4.28, W=1.79, H=1.48, wb=2.63, fo=.86, fz=FZ, rz=RZ, top=[(2.18, .74), (1.95, .83), (1.05, .965), (.2, .985), (-1.0, 1.01), (-1.75, 1.02), (-2.1, 1.0)], cowl=1.02, back=-1.96, roof=(.28, -1.62), wr=1.18, zr=1.40, win=[.78, .02, -.06, -.86, -.94, -1.42], pil=[(.02, -.06), (-.86, -.94)], blk=[(-1.42, -3)], doors=[.88, -.02, -.86], grips=[.12, -.78], front=front_std(), rear=rear_std((.74, .90), .50, zp=.56)),
 'estate': dict(L=4.78, W=1.83, H=1.47, wb=2.79, fo=.92, fz=FZ, rz=RZ, top=[(2.32, .72), (2.1, .81), (1.08, .95), (.2, .97), (-1.2, 1.0), (-2.1, 1.01), (-2.48, .99)], cowl=1.02, back=-2.32, roof=(.20, -2.0), wr=1.20, zr=1.41, win=[.72, -.02, -.10, -.92, -1.0, -1.9], pil=[(-.02, -.10), (-.92, -1.0)], blk=[(-1.9, -3)], doors=[.85, -.06, -.95], grips=[.1, -.82], rails=True, front=front_std((.60, .71)), rear=rear_std((.74, .88), .46, zp=.60)),
 'ev': dict(L=4.69, W=1.85, H=1.44, wb=2.87, fo=.84, fz=[(.18, -.12), (.24, -.04), (.36, .0), (.50, -.02), (.62, -.08), (.70, -.16), (.82, -.30)], rz=RZ, top=[(2.24, .66), (2.0, .77), (1.25, .90), (.3, .945), (-1.1, .98), (-1.9, 1.02), (-2.38, 1.03)], cowl=1.28, back=-1.86, roof=(.18, -.95), wr=1.14, zr=1.39, arch=.03, win=[.84, .04, -.03, -.82, -.88, -1.35], pil=[(.04, -.03), (-.82, -.88)], blk=[(-1.35, -3)], doors=[.95, .0, -.88], grips=[], glasroof=True, bm=True, front=front_std((.60, .70), u0=.54, grille=False), rear=rear_std((.80, .92), .40, zp=.62), rim=BLACK),
 'suv': dict(L=4.52, W=1.87, H=1.67, wb=2.68, fo=.90, r=.355, z0=.26, fz=[(.24, -.10), (.30, -.03), (.42, .0), (.62, .0), (.74, -.02), (.86, -.07), (1.0, -.18)], rz=[(.24, -.10), (.32, -.03), (.5, .0), (.7, .0), (.9, -.04), (1.1, -.08), (1.3, -.14)], side=[(.2, .05), (.36, .02), (.55, .0), (.75, .0), (.95, .015), (1.2, .04), (1.5, .07)], top=[(2.22, .90), (1.98, .985), (1.05, 1.08), (.2, 1.10), (-1.1, 1.14), (-1.8, 1.17), (-2.2, 1.15)], cowl=1.02, back=-2.05, roof=(.26, -1.75), wr=1.24, zr=1.58, win=[.76, .02, -.06, -.88, -.96, -1.5], pil=[(.02, -.06), (-.88, -.96)], blk=[(-1.5, -3)], doors=[.86, -.02, -.88], grips=[.12, -.78], rails=True, clad=True, front=front_std((.74, .85)), rear=rear_std((.88, 1.04), .46, zp=.76, full=True)),
 'mini': dict(L=3.60, W=1.60, H=1.49, wb=2.40, fo=.68, r=.29, fz=FZ, rz=[(.18, -.08), (.26, -.02), (.42, .0), (.62, .0), (.8, -.02), (1.0, -.05), (1.2, -.1)], top=[(1.88, .78), (1.68, .86), (1.02, .97), (.2, 1.0), (-.8, 1.03), (-1.45, 1.05), (-1.72, 1.03)], cowl=1.02, back=-1.62, roof=(.40, -1.38), wr=1.10, zr=1.42, win=[.80, .10, .03, -.68, -.75, -1.1], pil=[(.10, .03), (-.68, -.75)], blk=[(-1.1, -3)], doors=[.86, .06, -.72], grips=[.18, -.6], rf=.38, front=front_std((.62, .76), u0=.42), rear=rear_std((.74, .74), .4, up=1.0, zp=.56), sp=6),
 'van': dict(L=5.00, W=1.94, H=1.96, wb=3.05, fo=.92, r=.335, fz=[(.18, -.10), (.25, -.03), (.40, .0), (.65, .0), (.80, -.04), (.95, -.11), (1.1, -.24)], rz=[(.18, -.06), (.3, .0), (.7, .0), (1.0, -.01), (1.4, -.03), (2.0, -.06)], side=[(.15, .05), (.35, .015), (.6, .0), (.95, .0), (1.2, .02), (1.6, .05)], top=[(2.42, 1.02), (2.2, 1.12), (1.55, 1.25), (.4, 1.27), (-1.5, 1.27), (-2.5, 1.27)], cowl=1.62, back=-2.50, roof=(.78, -2.42), wr=1.62, zr=1.90, cb=.03, rr=.12, bulr=.03, win=[1.28, .48, .40, -.7, -.78, -2.2], pil=[(.48, .40)], blk=[(.40, -3)], rwin=True, doors=[1.40, .44, -.75], grips=[.56, .32], front=front_std((.78, .93), u0=.50), rear=rear_std((.70, .7), .4, up=1.15, zp=.74), dome=.04),
 'bigvan': dict(L=5.90, W=2.02, H=2.62, wb=3.66, fo=1.0, r=.345, fz=[(.18, -.10), (.25, -.03), (.40, .0), (.70, .0), (.88, -.03), (1.02, -.09), (1.25, -.25)], rz=[(.18, -.04), (.3, .0), (.7, .0), (1.0, .0), (1.5, -.01), (2.6, -.04)], side=[(.15, .05), (.35, .015), (.6, .0), (1.1, .0), (1.4, .02), (1.8, .04)], top=[(2.80, 1.10), (2.6, 1.20), (1.95, 1.36), (.8, 1.40), (-1.5, 1.40), (-3.0, 1.40)], cowl=2.02, back=-3.0, roof=(1.10, -2.96), wr=1.72, zr=2.54, crown=.08, cb=.02, rr=.10, bulr=.02, win=[1.66, .80, .72, -.6, -.68, -2.8], pil=[(.80, .72)], blk=[(.72, -4)], rwin=False, doors=[1.80, .76, -.65], grips=[.9, .62], front=front_std((.84, 1.0), u0=.52), rear=rear_std((.80, .8), .4, up=1.3, zp=.80), dome=.04),
}
def beacon_bar(m, y, z, w=1.1, mat=BLUE):
    m.box((w, .26, .03), (0, y, z + .02), BLACK, bevel=.01); m.box((w * .36, .24, .085), (w * .31, y, z + .075), mat, bevel=.025, seg=2, mir=True); m.box((w * .22, .22, .07), (0, y, z + .07), BLACK if mat == BLUE else mat, bevel=.02)
def mk(n, livery=None, extra=None):
    p = CARS[n]; m = car(p, livery)
    if extra: extra(m, p)
    return [m.object(44)]
def bus():
    m = M('body'); hw = 1.275; y1, y0 = 6.0, -6.0; F = End(yf=y1, hw=hw, rf=.25, bul=.10, side=[(.2, .03), (.5, 0), (1.5, 0), (3.2, .06)], prof=[(.26, -.06), (.34, .0), (1.0, .0), (1.3, -.02), (2.6, -.12), (3.1, -.2)]); R = End(True, yf=-y0, hw=hw, rf=.15, bul=.03, side=F.side, prof=[(.26, -.05), (.4, .0), (1.4, .0), (3.1, -.08)]); ax = (3.3, -2.6); r = .48; Ra = .57
    zs = [.32, .42, .80, 1.14, 1.55, 2.0, 2.45, 2.72, 2.95]; ys = sorted({round(a + Ra * math.cos(k * math.pi / 8), 3) for a in ax for k in range(9)} | {round(v, 3) for v in np.linspace(5.2, -5.4, 9)}, reverse=True); bot = lambda y: next((r + math.sqrt(max(0, Ra * Ra - (y - a) ** 2)) for a in ax if abs(y - a) < Ra), .32); rows = []
    for z in zs:
        row = [F.pt(u * (hw - .25), z) for u in (0, .5, 1)] + [F.pt(F.hwz(z) - .25 + .25 * math.pi / 2 * a, z) for a in (.33, .66, 1)] + [Vector((F.hwz(max(z, bot(y))), y, max(z, bot(y)))) for y in ys] + [R.pt(-(R.hwz(z) - .15 + .15 * math.pi / 2 * a), z) for a in (1, .5)] + [R.pt(-u * (hw - .15), z) for u in (1, .5, 0)]; rows.append(row)
    for s, dz in ((.95, .06), (.6, .10), (0, .11)): rows.append([Vector((q.x * s, q.y * (.995 if s > .9 else .98), 2.95 + dz)) for q in rows[8]])
    n = len(rows[0]); mt = lambda i, j: (GLASS if 2 <= i < 7 and j < 5 else GLASS if 3 <= i < 6 and 5 <= j < n - 5 else GLASS if 4 <= i < 6 and j >= n - 3 else BLACK if (i == 7 and j < 5) or i == 0 else PAINT if i < 8 else WHITE)
    g, _ = m.grid(rows, mt, flip=False); al = list(g.values()); al2 = m.mirror(al); bmesh.ops.remove_doubles(m.b, verts=list({v for f in al + al2 for v in f.verts}), dist=2e-4); m.inset([f for f in m.b.faces if f[m.mat] == GLASS], .03, -.006, BLACK)
    for y in np.linspace(4.2, -4.6, 8): m.box((.012, .07, .95), (F.hwz(1.8) + .004, y, 1.80), BLACK, mir=True)
    for y in (4.75, .2): m.box((.02, 1.2, 2.15), (F.hwz(1.4) + .004, y, 1.45), GLASS); m.box((.03, .05, 2.2), (F.hwz(1.4) + .008, y, 1.45), BLACK); [m.box((.03, .05, 2.2), (F.hwz(1.4) + .008, y + d, 1.45), BLACK) for d in (-.6, .6)]
    lamp(F, m, [(.72, .95), (1.18, 1.05), (1.24, .74), (.80, .70)], [(.90, .84, .06), (1.05, .86, .06)], [strip([(.75, .93), (1.16, 1.02)], .02)], [(1.12, .98), (1.2, 1.0), (1.21, .78), (1.12, .76)]); F.shape(m, sym([(0, .62), (.8, .62), (.75, .42), (0, .42)]), GRILLE, .01); q = F.pt(0, .7); m.quad((0, q.y + .02, .72), .52, .11, PLATE, '+Y'); F.shape(m, sym([(0, 2.90), (.85, 2.90), (.85, 2.70), (0, 2.70)]), BLACK, .012); F.letters(m, '400  LEIDEN', .15, 0, 2.80, ORANGE, 'archivo-black', .016, .004)
    for sg in (1, -1): R.shape(m, sorted([(sg * 1.0, .9), (sg * 1.18, .9), (sg * 1.18, 1.3), (sg * 1.0, 1.3)]) and [(min(sg * 1.0, sg * 1.18), .9), (max(sg * 1.0, sg * 1.18), .9), (max(sg * 1.0, sg * 1.18), 1.3), (min(sg * 1.0, sg * 1.18), 1.3)], TAIL, .012); R.shape(m, [(min(sg * 1.0, sg * 1.18), .72), (max(sg * 1.0, sg * 1.18), .72), (max(sg * 1.0, sg * 1.18), .88), (min(sg * 1.0, sg * 1.18), .88)], IND_L if sg > 0 else IND_R, .012)
    q = R.pt(0, .7); m.quad((0, q.y - .02, .72), .52, .11, PLATE); m.box((1.6, 2.4, .22), (0, 1.0, 3.10), WHITE, bevel=.06); m.box((2.2, 11, .1), (0, 0, .36), BLACK)
    for sg in (1, -1): m.tube([(sg * 1.1, 5.7, 2.85), (sg * 1.25, 6.12, 2.8), (sg * 1.32, 6.14, 2.5)], .02, BLACK, 6); m.box((.2, .1, .4), (sg * 1.32, 6.12, 2.32), BLACK, bevel=.03); m.quad((sg * 1.32, 6.068, 2.32), .17, .35, MIRROR)
    for a in ax:
        for sg in (1, -1): m.grid([[(sg * x, a + math.cos(t) * Ra, r + math.sin(t) * Ra) for t in np.linspace(-.25, math.pi + .25, 13)] for x in (hw - .03, hw - .42)], BLACK, flip=sg > 0); m.box((.1, 1.0, .8), (sg * (hw - .45), a, .7), BLACK); m.wheel = (1, a, r); wheel(m, sg * (hw - .17), a, r, r=r, w=.28, side=sg, seg=24, det=False); m.wheel = (0, 0, 0)
    return [m.object(40)]
def moto(police=False):
    m = M('body'); r = .305; f, b = .73, -.73; C = PAINT
    for y in (f, b):
        m.wheel = (1, y, r); w = .06 if y > 0 else .09; m.lathe([(r * .74, -w * .7), (r * .9, -w), (r, -w * .35), (r, w * .35), (r * .9, w), (r * .74, w * .7)], (0, y, r), RUBBER, 24, 'X', cap=False); m.lathe([(r * .74, -w * .7), (r * .66, -w * .4), (r * .66, w * .4), (r * .74, w * .7)], (0, y, r), ALU, 24, 'X', cap=False); [m.box((.03, r * .06, r * .68), (0, y + math.sin(a) * r * .34, r + math.cos(a) * r * .34), ALU, rot=(-a, 0, 0)) for a in np.arange(5) * 2 * math.pi / 5]; [m.cyl(r * .45, .008, (s * .055, y, r), METAL, 'X', 18) for s in (1, -1)]; m.wheel = (0, 0, 0)
    for s in (1, -1): m.tube([(s * .10, f, r), (s * .10, f - .24, .95)], .024, CHROME, 8); m.tube([(s * .08, b, r), (s * .10, -.22, .46)], .026, BLACK, 6)
    m.box((.34, .46, .40), (0, .06, .50), METAL, bevel=.05); m.box((.30, .30, .16), (0, .06, .26), BLACK, bevel=.03); m.box((.30, .52, .26), (0, .16, .86), C, bevel=.09, seg=3, top=(.8, .8)); m.box((.28, .60, .10), (0, -.36, .84), BLACK, bevel=.04); m.box((.20, .42, .14), (0, -.66, .92), C, bevel=.05, top=(.7, .8, 0, -.05)); m.tube([(.14, .2, .4), (.17, -.1, .26), (.18, -.72, .46)], .035, CHROME, 10); m.box((.16, .16, .10), (0, f, .64), C, bevel=.04)
    m.box((.44, .30, .40), (0, .56, .92), C, bevel=.10, seg=3, top=(.75, .6, 0, -.05)); m.box((.34, .03, .30), (0, .52, 1.20), GLASS, rot=(.7, 0, 0), bevel=.01); m.box((.22, .05, .10), (0, .705, .92), HEAD, bevel=.02); m.box((.17, .03, .06), (0, -.885, .93), TAIL, bevel=.01); m.quad((0, -.90, .72), .21, .14, PLATE); m.box((.03, .2, .16), (0, -.84, .78), BLACK)
    for s in (1, -1): m.tube([(0, .42, 1.02), (s * .22, .40, 1.05), (s * .36, .28, 1.04)], .014, BLACK, 6); m.tube([(s * .2, .48, 1.05), (s * .3, .5, 1.18)], .008, BLACK, 5); m.box((.14, .03, .08), (s * .33, .49, 1.21), BLACK, bevel=.015); m.box((.05, .04, .03), (s * .17, .68, .80), IND_R if s > 0 else IND_L, bevel=.01); m.box((.05, .04, .03), (s * .14, -.86, .86), IND_R if s > 0 else IND_L, bevel=.01)
    # rijder
    J = VCOL; jc = (.02, .02, .024); m.box((.40, .26, .58), (0, -.22, 1.20), J, rot=(-.42, 0, 0), bevel=.10, seg=3, col=jc); m.box((.34, .28, .18), (0, -.36, .96), J, bevel=.07, col=jc)
    for s in (1, -1): m.tube([(s * .21, -.10, 1.40), (s * .33, .02, 1.16), (s * .33, .26, 1.06)], .058, J, 8, col=jc, r_end=.040); m.box((.09, .12, .08), (s * .34, .29, 1.05), BLACK, bevel=.03); m.tube([(s * .10, -.34, .95), (s * .23, .08, .86)], .088, J, 8, col=(.03, .035, .05), r_end=.07); m.tube([(s * .23, .08, .86), (s * .20, -.22, .42)], .068, J, 8, col=(.03, .035, .05), r_end=.052); m.box((.10, .28, .10), (s * .20, -.16, .37), BLACK, bevel=.03)
    t = bmesh.new(); bmesh.ops.create_uvsphere(t, u_segments=18, v_segments=12, radius=.145); m._add(t, C, Matrix.Translation((0, -.02, 1.66)) @ Matrix.Diagonal((.92, 1.12, 1.05, 1))); m.box((.22, .07, .09), (0, .105, 1.67), GLASS, bevel=.03, seg=2); m.box((.38, .20, .40), (0, -.36, 1.26), BLACK, rot=(-.42, 0, 0), bevel=.06)
    return [m.object(40)]
def agri():
    m = M('body'); C = PAINT; b, f = -1.25, 1.35; rb, rf = .92, .66
    m.box((.72, 2.1, .62), (0, 1.0, 1.35), C, bevel=.10, seg=3, top=(.86, .94, 0, .0)); m.box((.60, .06, .55), (0, 2.06, 1.33), GRILLE, bevel=.02); m.box((.22, .05, .12), (.2, 2.09, 1.50), HEAD, bevel=.02, mir=True); m.box((.60, 3.4, .42), (0, .1, .92), CHASSIS, bevel=.04); m.box((1.3, 1.45, 1.35), (0, -.85, 2.05), GLASS, bevel=.05, top=(.92, .92)); m.box((1.42, 1.62, .16), (0, -.85, 2.80), C, bevel=.05); m.box((1.3, 1.4, .5), (0, -.85, 1.25), BLACK, bevel=.04)
    for x in (.62, -.62):
        for y in (-.18, -1.52): m.box((.06, .06, 1.35), (x * .97, y, 2.05), BLACK)
    m.tube([(.42, .75, 1.55), (.42, .75, 2.75)], .04, BLACK, 10); m.cyl(.055, .16, (.45, -1.4, 2.96), ORANGE, 'Z', 14, bevel=.02); m.box((.12, .05, .09), (.6, -1.68, 1.75), TAIL, bevel=.01, mir=True); [m.box((.12, .05, .06), (s * .6, -1.68, 1.86), IND_R if s > 0 else IND_L) for s in (1, -1)]; m.box((.36, .03, .36), (0, -1.70, 1.45), REFL); m.quad((0, -1.70, 1.10), .30, .20, PLATE)
    for y, r, w in ((b, rb, .52), (f, rf, .42)):
        for s in (1, -1):
            m.wheel = (1, y, r); x = s * (.92 if y < 0 else .86); m.lathe([(r * .55, -w * .4), (r * .62, -w * .5), (r * .92, -w * .5), (r, -w * .36), (r, w * .36), (r * .92, w * .5), (r * .62, w * .5), (r * .55, w * .4)], (x, y, r), RUBBER, 32, 'X', cap=False); m.lathe([(r * .56, s * w * .40), (r * .50, s * w * .1), (r * .30, s * w * .16), (.001, s * w * .22)], (x, y, r), VCOL, 24, 'X', cap=False, col=(.75, .55, .05))
            for k in range(20): a = 2 * math.pi * k / 20; [m.box((w * .46, .05, .05), (x + q * w * .24, y + math.sin(a) * (r + .012), r + math.cos(a) * (r + .012)), RUBBER, rot=(-a, 0, 0)) for q in (1, -1)] if k % 1 == 0 else 0
            m.wheel = (0, 0, 0)
        if y < 0: arch(m, y, r, r + .08, .72, 1.18, 40, 150, C, n=8)
    return [m.object(40)]
def caravan():
    m = M('body'); pr = [(-2.5, .55), (-2.55, 1.1), (-2.5, 1.9), (-2.35, 2.42), (-2.0, 2.56), (1.6, 2.56), (2.05, 2.36), (2.35, 1.75), (2.45, 1.0), (2.35, .55)]; m.extrude(pr, -1.12, 1.12, WHITE); [m.box((.02, w, .50), (sg * 1.122, y, 1.75), GLASS, bevel=.008) for sg in (1, -1) for y, w in ((-1.6, 1.0), (.1, .7), (1.35, .7))]; m.box((.02, .62, 1.65), (1.125, -.62, 1.45), VCOL, bevel=.008, col=(.7, .7, .7)); m.box((1.5, .03, .5), (0, 2.20, 1.92), GLASS, rot=(.48, 0, 0)); m.box((1.6, .02, .5), (0, -2.52, 1.9), GLASS); [m.box((.015, 4.4, .10), (sg * 1.124, -.05, .98), VCOL, col=(.05, .10, .25)) for sg in (1, -1)]
    m.tube([(.5, 2.3, .5), (0, 3.5, .46)], .04, METAL, 6); m.tube([(-.5, 2.3, .5), (0, 3.5, .46)], .04, METAL, 6); m.box((.9, .5, .4), (0, 2.6, .68), WHITE, bevel=.06); m.box((2.1, 4.7, .1), (0, -.05, .52), BLACK)
    for sg in (1, -1): m.box((.20, .04, .10), (sg * .9, -2.55, .75), TAIL, bevel=.01); m.box((.10, .04, .10), (sg * .74, -2.55, .75), IND_R if sg > 0 else IND_L, bevel=.01); m.wheel = (1, -.1, .32); wheel(m, sg * 1.0, -.1, .32, r=.32, w=.19, side=sg, seg=20, det=False); m.wheel = (0, 0, 0); m.lathe([(.38, sg * 1.13), (.40, sg * 1.135)], (0, -.1, .34), BLACK, 20, 'X', cap=False)
    m.quad((0, -2.565, .95), .52, .11, PLATE); return [m.object(40)]
def rigid():
    ob = tractor('daf_cf'); keep = [ob[0]] + ob[3:]; [bpy.data.objects.remove(o) for o in ob[1:3]]; b = M('box'); y1, y0 = 2.86, -3.7; zc = 2.42; b.box((2.55, y1 - y0, 2.55), (0, (y1 + y0) / 2, zc), WHITE, bevel=.025)
    for sg in (1, -1): b.poly([(sg * 1.279, (y1 - .15) if sg < 0 else (y0 + .15), 1.3), (sg * 1.279, (y0 + .15) if sg < 0 else (y1 - .15), 1.3), (sg * 1.279, (y0 + .15) if sg < 0 else (y1 - .15), 3.55), (sg * 1.279, (y1 - .15) if sg < 0 else (y0 + .15), 3.55)], TARP, None, [(0, 0), (1, 0), (1, 1), (0, 1)]); b.box((.07, 2.8, .25), (sg * .40, -2.2, 1.0), CHASSIS); b.box((.03, 1.9, .35), (sg * 1.2, -2.2, .75), ALU)
    b.box((2.4, .05, 2.3), (0, y0 - .02, 2.45), ALU); b.box((2.4, .12, .14), (0, y0 + .05, .62), CHASSIS); lamp_rear(b, y0 - .02, 1.0); b.quad((0, y0 - .06, 1.0), .52, .11, PLATE); return keep + [b.object()]
def ball(m, r, loc, mat, col=None, rot=0., seg=(16, 11)):
    t = bmesh.new(); bmesh.ops.create_uvsphere(t, u_segments=seg[0], v_segments=seg[1], radius=1.); m._add(t, mat, Matrix.Translation(loc) @ Matrix.Rotation(rot, 4, 'X') @ Matrix.Diagonal((*r, 1)), col)
def fiets():
    """stadsfiets met berijder"""
    m = M('body'); r = .345; f, b = .56, -.52; C = PAINT; hx = .27
    for y in (f, b):
        m.wheel = (1, y, r); m.lathe([(r - .035, -.016), (r, -.012), (r, .012), (r - .035, .016)], (0, y, r), RUBBER, 28, 'X', cap=False); m.lathe([(r - .035, -.014), (r - .055, -.010), (r - .055, .010), (r - .035, .014)], (0, y, r), ALU, 28, 'X', cap=False)
        for k in range(9): a = math.pi * k / 9; m.box((.006, .006, 2 * (r - .045)), (0, y, r), ALU, rot=(-a, 0, 0))
        m.cyl(.03, .09, (0, y, r), METAL, 'X', 10); m.wheel = (0, 0, 0)
    bb = (0, -.06, .30); st = (0, -.23, .86); hd = (0, .40, .92)
    m.tube([(0, f, r), (0, .47, .62), hd], .016, C, 8); m.tube([hd, (0, .37, 1.02)], .014, CHROME, 8); m.tube([bb, st], .017, C, 8); m.tube([bb, (0, .20, .42), (0, .425, .84)], .02, C, 8); m.tube([(0, -.17, .64), (0, .42, .80)], .017, C, 8); m.tube([(.05, b, r), bb], .011, C, 6); m.tube([(-.05, b, r), bb], .011, C, 6); m.tube([(.05, b, r), (0, -.20, .76)], .010, C, 6); m.tube([(-.05, b, r), (0, -.20, .76)], .010, C, 6)
    m.tube([(0, .37, 1.02), (0, .33, 1.06), (hx * .7, .27, 1.06), (hx, .12, 1.03)], .012, CHROME, 7); m.tube([(0, .33, 1.06), (-hx * .7, .27, 1.06), (-hx, .12, 1.03)], .012, CHROME, 7); m.box((.17, .25, .06), (0, -.27, .91), BLACK, bevel=.025, top=(.8, .9)); m.box((.13, .38, .02), (0, -.52, .74), BLACK, bevel=.006); m.box((.05, .46, .10), (.07, -.28, .33), BLACK, bevel=.02)
    for y in (f, b): m.tube([(0, y + math.sin(a) * (r + .03), r + math.cos(a) * (r + .03)) for a in np.linspace(-1.5 if y < 0 else -1.2, .5 if y < 0 else .35, 8)], .018, C, 5)
    m.box((.06, .05, .06), (0, .47, .83), HEAD, bevel=.015); m.box((.07, .03, .05), (0, -.73, .70), TAIL, bevel=.01)
    J = (.05, .09, .17); br = (.03, .035, .05); huid = (.52, .30, .20)
    m.tube([(0, -.27, .98), (0, -.20, 1.22), (0, -.10, 1.44)], .15, VCOL, 12, col=J, r_end=.155); ball(m, (.20, .12, .10), (0, -.10, 1.42), VCOL, J); ball(m, (.17, .15, .12), (0, -.27, .97), VCOL, br)
    for s in (1, -1):
        m.tube([(s * .19, -.10, 1.43), (s * .27, .0, 1.20), (s * hx, .12, 1.06)], .052, VCOL, 8, col=J, r_end=.036); ball(m, (.035, .05, .035), (s * hx, .13, 1.05), VCOL, huid)
        k = (s * .11, .17 if s > 0 else .10, .78 if s > 0 else .62); v = (s * .10, .06 if s > 0 else -.12, .40 if s > 0 else .17); m.tube([(s * .09, -.24, .95), k], .078, VCOL, 8, col=br, r_end=.06); m.tube([k, v], .058, VCOL, 8, col=br, r_end=.038); m.box((.08, .24, .07), (v[0], v[1] + .06, v[2] - .03), BLACK, bevel=.025); m.box((.10, .08, .02), (s * .12, v[1] + .07, v[2] - .08), METAL)
    m.tube([(0, -.09, 1.50), (0, -.06, 1.58)], .05, VCOL, 8, col=huid); ball(m, (.082, .10, .115), (0, -.035, 1.665), VCOL, huid); ball(m, (.092, .108, .10), (0, -.055, 1.70), VCOL, (.10, .06, .03)); m.box((.26, .14, .34), (0, -.30, 1.28), VCOL, rot=(-.25, 0, 0), bevel=.05, col=(.18, .03, .03))
    return [m.object(45)]
def ree():
    """ree: staat klaar om over te steken"""
    m = M('body'); H = (.23, .105, .045); D = (.10, .05, .028); L = (.42, .30, .20)
    ball(m, (.150, .46, .185), (0, -.02, .74), VCOL, H); ball(m, (.140, .22, .20), (0, .27, .75), VCOL, H); ball(m, (.150, .24, .205), (0, -.29, .76), VCOL, H); ball(m, (.10, .34, .07), (0, .0, .595), VCOL, L); ball(m, (.095, .05, .10), (0, -.51, .80), VCOL, (.80, .74, .64))
    m.tube([(0, .36, .80), (0, .50, .98), (0, .585, 1.12)], .098, VCOL, 12, col=H, r_end=.058); ball(m, (.062, .115, .072), (0, .64, 1.165), VCOL, H, -.25); ball(m, (.040, .085, .042), (0, .735, 1.125), VCOL, H, -.30); ball(m, (.024, .022, .020), (0, .812, 1.108), BLACK)
    for s in (1, -1):
        ball(m, (.012, .014, .014), (s * .055, .675, 1.185), BLACK, None, 0, (8, 6)); ball(m, (.030, .018, .080), (s * .078, .565, 1.265), VCOL, D, .25); m.tube([(s * .030, .60, 1.22), (s * .050, .585, 1.34), (s * .062, .60, 1.42)], .010, VCOL, 6, col=(.12, .08, .05), r_end=.004); m.tube([(s * .048, .587, 1.33), (s * .055, .64, 1.38)], .007, VCOL, 5, col=(.12, .08, .05), r_end=.003)
        dy = .10 * s; m.tube([(s * .085, .30, .66), (s * .088, .32 + dy * .5, .42), (s * .085, .30 + dy, .22), (s * .085, .31 + dy * 1.2, .05)], .050, VCOL, 8, col=H, r_end=.017); m.box((.045, .07, .06), (s * .085, .325 + dy * 1.2, .03), BLACK, bevel=.012)
        m.tube([(s * .085, -.32, .72), (s * .095, -.27 - dy * .5, .50), (s * .090, -.40 - dy, .32), (s * .088, -.37 - dy * 1.2, .05)], .075, VCOL, 8, col=H, r_end=.017); m.box((.045, .07, .06), (s * .088, -.355 - dy * 1.2, .03), BLACK, bevel=.012)
    return [m.object(60)]
def pol(m, p): beacon_bar(m, -.35, p['H'] - .01); m.box((.5, .03, .03), (0, -1.9, p['H'] - .05), BLUE, bevel=.008)
def rws(m, p):
    beacon_bar(m, .3, p['H'] - .01, 1.2, ORANGE); m.box((1.3, .06, .9), (0, -1.6, p['H'] + .50), BLACK, bevel=.01)
    for k in range(5): t = k / 4; m.box((.09, .02, .09), (-.5 + t * .5, -1.64, p['H'] + .5 + .0), ORANGE); m.box((.09, .02, .09), (.0 + t * .0 + .12 * k, -1.64, p['H'] + .5 + .16 * (2 - abs(k - 2)) * (1 if k % 2 else -1) * .8), ORANGE)
def amb(m, p): beacon_bar(m, .75, p['H'] - .02, 1.5); beacon_bar(m, -2.7, p['H'] - .02, 1.5)
ALL = {k: (lambda k=k: mk(k)) for k in CARS}; ALL.update(politie=lambda: mk('estate', True, pol), rws=lambda: mk('van', True, rws), ambulance=lambda: mk('bigvan', True, amb), bus=bus, moto=moto, agri=agri, caravan=caravan, rigid=rigid, fiets=fiets, ree=ree)
if __name__ == '__main__':
    S = sys.argv[1]
    for n in sys.argv[2:]:
        n, v = (n.split(':') + ['0'])[:2]; reset(); ob = ALL[n](); d = {'bus': 2.3, 'rigid': 1.9, 'agri': 1.35, 'caravan': 1.35, 'moto': .62, 'fiets': .55, 'ree': .45, 'bigvan': 1.35, 'ambulance': 1.35, 'van': 1.2}.get(n, 1.)
        print(n, sum(len(p.vertices) - 2 for o in ob for p in o.data.polygons)); render(f'{S}/c_{n}_{v}.png', ((4.0 * d, 5.8 * d, 1.75 * d ** .6) if v == '0' else (-4.2 * d, -5.6 * d, 2.1 * d ** .6)), (0, 0 if n != 'rigid' else 1, .62 * d ** .7), 46, (600, 400), 12)

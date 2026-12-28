"""Landschap per 10x10 km: water, bos, akkers, bebouwing, bomen, lantaarns, windmolens, masten, geluidsschermen.
Stap 1 (parallel): elke bron filteren op afstand tot de weg en naar RD omzetten. Stap 2 (parallel): per regio inpakken."""
from common import *
import sys, json, gzip, time, struct, collections, pickle
from multiprocessing import Pool
import pyarrow as pa, pyarrow.compute as pc
T0 = time.time()
TMP = os.path.join(SRC, 'tmp'); os.makedirs(TMP, exist_ok=True); os.makedirs(f'{OUT}/r', exist_ok=True)
def log(*a): print(round(time.time() - T0, 1), *a, flush=True)
RS = 10000; X0, Y0 = 0, 300000; U = .2; OFF = 100          # eenheid 0,2 m, 100 m marge
CELL = 50; GW, GH = 5800, 6500

def graph():
    h = json.load(open(f'{OUT}/graph.json')); b = gzip.decompress(open(f'{OUT}/graph.bin', 'rb').read()); o = 0
    def rd_(dt, n):
        nonlocal o
        a = np.frombuffer(b, dt, n, o); o += a.nbytes; return a
    n, m, f = h['edges'], h['points'], h['feats']
    ab = rd_('<u4', 2 * n); st = rd_('<u4', 3 * n); s0 = rd_('<i4', 2 * n).reshape(-1, 2); rd_('<u4', f); rd_('<u4', f); npt = rd_('<u2', n).astype(int)
    dx = rd_('<i2', m).astype('i8'); dy = rd_('<i2', m).astype('i8'); z = rd_('<i2', m) / 40; at = rd_('u1', 4 * n).reshape(-1, 4)
    e = np.repeat(np.arange(n), npt); first = np.concatenate([[0], np.cumsum(npt)[:-1]])
    cx, cy = np.cumsum(dx), np.cumsum(dy); x = cx - np.repeat(cx[first], npt) + s0[e, 0]; y = cy - np.repeat(cy[first], npt) + s0[e, 1]
    P = np.column_stack([x / 10 + h['x0'], y / 10 + h['y0']]); return P, z, e, npt, first, at

def halfwidth(at):
    c, link, ow, ln = at[:, 0] & 3, (at[:, 0] & 4) > 0, (at[:, 0] & 8) > 0, at[:, 1].astype(float)
    w = np.where(c == 0, 3.5, np.where(c == 1, 3.35, 3.1)); r = np.where(c == 0, 3.2, np.where(c == 1, 1.2, .6))
    return ln * w / 2 + np.where(link, 2.2, r) + .3

def prep_roads():
    P, z, e, npt, first, at = graph(); ln = shapely.linestrings(P, indices=e); hw = halfwidth(at)
    from scipy.ndimage import distance_transform_edt
    d = shapely.get_coordinates(shapely.segmentize(ln, 40)); m = np.ones((GH, GW), bool)
    m[((d[:, 1] - Y0) / CELL).astype(int).clip(0, GH - 1), ((d[:, 0] - X0) / CELL).astype(int).clip(0, GW - 1)] = False
    dist = distance_transform_edt(m).astype('f4') * CELL
    big = np.isin(e, np.nonzero((at[:, 0] & 3) < 2)[0]); m[:] = True
    dd = shapely.get_coordinates(shapely.segmentize(ln[(at[:, 0] & 3) < 2], 40)); m[((dd[:, 1] - Y0) / CELL).astype(int).clip(0, GH - 1), ((dd[:, 0] - X0) / CELL).astype(int).clip(0, GW - 1)] = False
    np.save(f'{TMP}/dist.npy', dist); np.save(f'{TMP}/dmw.npy', distance_transform_edt(m).astype('f4') * CELL)
    pickle.dump((ln, hw), open(f'{TMP}/roads.pkl', 'wb')); log('wegen klaar')

_d = {}
def D(name, x, y):
    if name not in _d: _d[name] = np.load(f'{TMP}/{name}.npy', mmap_mode='r')
    i = ((y - Y0) / CELL).astype(int); j = ((x - X0) / CELL).astype(int); ok = (i >= 0) & (j >= 0) & (i < GH) & (j < GW)
    r = np.full(len(x), 1e9, 'f4'); r[ok] = _d[name][i[ok], j[ok]]; return r
def rep(g):
    b = shapely.bounds(g); return (b[:, 0] + b[:, 2]) / 2, (b[:, 1] + b[:, 3]) / 2
_r = None
def roads():
    global _r
    if _r is None:
        ln, hw = pickle.load(open(f'{TMP}/roads.pkl', 'rb')); _r = (ln, hw, shapely.STRtree(ln))
    return _r
def off_road(g, extra=.5):
    """True als de geometrie niet op een rijbaan ligt."""
    ln, hw, t = roads(); i, j = t.query(g, predicate='dwithin', distance=22 + extra); ok = np.ones(len(g), bool)
    if len(i): bad = shapely.distance(g[i], ln[j]) < hw[j] + extra; ok[i[bad]] = False
    return ok
def save(n, *a): pickle.dump(a, open(f'{TMP}/{n}.pkl', 'wb'))

def polys(name, mapping, minfar=3000, minnear=300, near=450, far=2600, simp=1.5, split=None):
    t = load(name, ['class', 'subtype', 'geometry'] + (['source_tags'] if split else [])); cl = t['class'].to_pylist(); sb = t['subtype'].to_pylist()
    ty = np.array([mapping.get(c, mapping.get('*' + (s or ''), 0)) for c, s in zip(cl, sb)], 'u1'); k = np.nonzero(ty)[0]; t = t.take(k); ty = ty[k]
    raw = shapely.from_wkb(np.array(t['geometry'].to_pylist(), dtype=object)); dim = shapely.get_dimensions(raw)
    out = {}
    for want in (2, 1):
        q = np.nonzero(dim == want)[0]
        if not len(q): continue
        g = rd(raw[q]); x, y = rep(g); b = shapely.bounds(g); size = np.maximum(b[:, 2] - b[:, 0], b[:, 3] - b[:, 1])
        d = D('dist', x, y) - size / 2; a = shapely.area(g) if want == 2 else shapely.length(g) * 8
        ok = (d < far) & ((a > minfar) | ((a > minnear) & (d < near))); g = shapely.simplify(g[ok], simp if want == 2 else 1.); u = ty[q][ok]
        ne = ~shapely.is_empty(g); out[want] = (u[ne], g[ne], q[ok][ne])
    if split:
        tg = t['source_tags']; u, g, q = out[2]; lt = [dict(x or []).get('leaf_type') for x in tg.take(q).to_pylist()]
        out[2] = (np.array([2 if (a == 1 and l == 'needleleaved') else a for a, l in zip(u, lt)], 'u1'), g, q)
    save('p_' + name, {k: v[:2] for k, v in out.items()}); log(name, {k: len(v[0]) for k, v in out.items()})

WATER = {'water': 10, 'canal': 10, 'river': 10, 'basin': 10, 'wastewater': 10, 'reservoir': 10, 'lake': 10, 'moat': 10, 'tidal_channel': 10, 'oxbow': 10, 'dock': 10, 'ocean': 10, 'lagoon': 10, 'ditch': 11, 'drain': 11, 'stream': 11}
LAND = {'forest': 1, 'wood': 1, 'heath': 7, 'sand': 6, 'beach': 6, 'dune': 6, 'scrub': 8, 'shrub': 8, 'wetland': 9, 'tree_row': 30}
USE = {'farmland': 3, 'orchard': 12, 'plant_nursery': 12, 'vineyard': 12, 'residential': 4, 'static_caravan': 4, 'industrial': 5, 'commercial': 5, 'retail': 5, 'works': 5, 'railway': 5, 'garages': 5, 'greenhouse_horticulture': 13, 'farmyard': 14, 'allotments': 12, 'brownfield': 6}

def small():
    """Losse bomen, lantaarns, molens, masten, tanks, schermen, spoor."""
    t = load('land', ['class', 'geometry', 'source_tags'], [('class', '=', 'tree')]); g = geoms(t); c = shapely.get_coordinates(g); ok = D('dist', c[:, 0], c[:, 1]) < 110
    g, c = g[ok], c[ok]; tg = t['source_tags'].take(np.nonzero(ok)[0]).to_pylist(); ok = off_road(g, 1.2); c = c[ok]
    k = np.array([1 if 'needle' in (dict(x or []).get('leaf_type') or '') else 0 for x, o in zip(tg, ok) if o], 'u1'); save('trees', c, k); log('bomen', len(c))
    P = []; L = []
    t = load('infra', ['class', 'source_tags', 'height', 'geometry']); cl = np.array(t['class'].to_pylist(), dtype=object)
    k = np.nonzero(cl == 'street_lamp')[0]; g = geoms(t.take(k)); g = g[shapely.get_type_id(g) == 0]; c = shapely.get_coordinates(g); ok = D('dist', c[:, 0], c[:, 1]) < 90; g, c = g[ok], c[ok]
    ln, hw, tr = roads(); i, j = tr.query(g, predicate='dwithin', distance=26); dd = shapely.distance(g[i], ln[j]); near = np.zeros(len(g), bool); near[i[dd < hw[j] + 7]] = True; bad = np.zeros(len(g), bool); bad[i[dd < hw[j] + .2]] = True
    save('lamps', c[near & ~bad]); log('lantaarns', int((near & ~bad).sum()))
    TY = {'power_tower': 2, 'water_tower': 3, 'communication_tower': 4, 'mobile_phone_tower': 4, 'cooling': 5, 'storage_tank': 6, 'silo': 7, 'generator': 1, 'gasometer': 6, 'minaret': 0}
    k = np.array([i for i, x in enumerate(cl) if TY.get(x)]); tt = t.take(k); g = geoms(tt); tg = tt['source_tags'].to_pylist(); hh = tt['height'].to_pylist(); x, y = rep(g); d = D('dist', x, y); a = shapely.area(g)
    # richting van hoogspanningsmasten uit de lijnen
    pl = geoms(t.take(np.nonzero(cl == 'power_line')[0])); pl = pl[shapely.get_type_id(pl) == 1]; pc_, pi_ = shapely.get_coordinates(pl, return_index=True)
    ang = {}
    for q in range(1, len(pc_)):
        if pi_[q] == pi_[q - 1]:
            v = pc_[q] - pc_[q - 1]; th = np.arctan2(v[1], v[0]) % np.pi
            for w in (pc_[q], pc_[q - 1]): ang.setdefault((round(w[0]), round(w[1])), th)
            m = (pc_[q] + pc_[q - 1]) / 2
            if 60 < np.hypot(*v) < 700: L.append((41, 0, np.array([pc_[q - 1], pc_[q]])))
    def num(s):
        try: return float(str(s).replace(',', '.').split()[0])
        except Exception: return 0
    for q in range(len(k)):
        c = cl[k[q]]; ty = TY[c]; tag = dict(tg[q] or [])
        if ty == 1 and tag.get('generator:source') != 'wind': continue
        if d[q] > {1: 4000, 2: 1800, 3: 2500, 4: 2000, 5: 4000}.get(ty, 900): continue
        h = hh[q] or num(tag.get('height')); r = 0
        if ty == 1: h = num(tag.get('height:hub')) or (h * .62 if h > 60 else 0) or 85; r = num(tag.get('rotor:diameter')) / 2 or h * .52
        elif ty in (6, 7):
            r = np.sqrt(a[q] / np.pi) if a[q] > 0 else 0
            if r < 1.5: continue
            h = h or (min(18, 5 + r * .7) if ty == 6 else 12 + r)
        elif ty == 2: h = h or 42; r = ang.get((round(x[q]), round(y[q])), 0) / np.pi * 60
        elif ty == 5: h = h or 60; r = np.sqrt(max(a[q], 600) / np.pi)
        else: h = h or {3: 45, 4: 38}[ty]; r = 4
        P.append((ty, x[q], y[q], min(h, 250), min(r, 125)))
    pts = np.array(P); ok = np.ones(len(pts), bool); m = np.isin(pts[:, 0], (6, 7, 3)); gg = shapely.buffer(shapely.points(pts[:, 1:3]), np.where(m, pts[:, 4], 1.)); ok = off_road(gg, .5); pts = pts[ok]; save('points', pts); log('objecten', collections.Counter(pts[:, 0].astype(int).tolist()))
    t = load('wall', ['source_tags', 'height', 'geometry']); tg = t['source_tags'].to_pylist(); k = [i for i, x in enumerate(tg) if dict(x or []).get('wall') == 'noise_barrier']; g = geoms(t.take(k)); n = 0
    for q, ge in zip(k, g):
        if ge.geom_type != 'LineString' or ge.length < 8: continue
        c = shapely.get_coordinates(ge);
        if D('dist', c[:1, 0], c[:1, 1])[0] > 160: continue
        h = t['height'][q].as_py() or num(dict(tg[q]).get('height')) or 4; L.append((40, min(int(h * 2), 24), shapely.get_coordinates(ge.simplify(.4)))); n += 1
    log('geluidsschermen', n)
    t = load('rail', ['class', 'geometry']); cl = t['class'].to_pylist(); g = geoms(t); g = shapely.simplify(g, .6)
    for c, ge in zip(cl, g):
        if c not in ('standard_gauge', 'light_rail') or ge.geom_type != 'LineString': continue
        c = shapely.get_coordinates(ge)
        if D('dist', c[:, 0], c[:, 1]).min() < 1500: L.append((23, 0, c))
    save('lines', L); log('lijnen', collections.Counter(l[0] for l in L))

BT = {'house': 1, 'detached': 1, 'terrace': 1, 'residential': 1, 'semidetached_house': 1, 'bungalow': 1, 'houseboat': 0, 'static_caravan': 0, 'apartments': 2, 'dormitory': 2, 'hotel': 2, 'industrial': 3, 'warehouse': 3, 'manufacture': 3, 'factory': 3, 'hangar': 3, 'office': 4, 'commercial': 4, 'government': 4, 'retail': 5, 'supermarket': 5, 'kiosk': 5,
      'farm': 6, 'farm_auxiliary': 6, 'barn': 6, 'stable': 6, 'cowshed': 6, 'sty': 6, 'greenhouse': 7, 'glasshouse': 7, 'church': 8, 'chapel': 8, 'cathedral': 8, 'shed': 9, 'garage': 9, 'garages': 9, 'hut': 9, 'carport': 0, 'roof': 0, 'bridge_structure': 0,
      'school': 10, 'hospital': 10, 'university': 10, 'college': 10, 'kindergarten': 10, 'civic': 10, 'public': 10, 'sports_hall': 10, 'sports_centre': 10, 'fire_station': 10, 'train_station': 10, 'parking': 11, 'transportation': 0, 'bunker': 0}
def bld(a):
    f, rg = a; t = pq.ParquetFile(f).read_row_group(rg); raw = shapely.from_wkb(np.array(t['geometry'].to_pylist(), dtype=object)); b = shapely.bounds(raw)
    from common import _t
    x, y = _t.transform((b[:, 0] + b[:, 2]) / 2, (b[:, 1] + b[:, 3]) / 2); w = (b[:, 2] - b[:, 0]) * 68500; h = (b[:, 3] - b[:, 1]) * 111200; ar = w * h
    d = D('dist', x, y) - np.maximum(w, h) / 2; dm = D('dmw', x, y) - np.maximum(w, h) / 2
    hh = np.array([v or 0 for v in t['height'].to_pylist()]); fl = np.array([v or 0 for v in t['num_floors'].to_pylist()])
    tall = np.maximum(hh, fl * 3)
    lim = np.select([(ar > 9000) | (tall > 40), (ar > 2500) | (tall > 20), ar > 500, ar > 120], [1500, 800, 260, 120], 0)
    lim = np.where((dm < 500) & (ar > 120), np.maximum(lim, 260), lim)
    k = np.nonzero(d < lim)[0]
    if not len(k): return None
    ty = np.array([BT.get(c, 12) if c else 12 for c in t['class'].take(k).to_pylist()], 'u1'); g = rd(raw[k]); hh = tall[k]; ok = (ty > 0) & (shapely.area(g) > 45); g, ty, hh = g[ok], ty[ok], hh[ok]
    ok = off_road(g, 1.); g, ty, hh = g[ok], ty[ok], hh[ok]
    if not len(g): return None
    o = shapely.oriented_envelope(g); good = shapely.get_type_id(o) == 3; g, ty, hh, o = g[good], ty[good], hh[good], o[good]
    c = shapely.get_coordinates(o).reshape(-1, 5, 2); e1, e2 = c[:, 1] - c[:, 0], c[:, 2] - c[:, 1]; w, dp = np.hypot(*e1.T), np.hypot(*e2.T); th = np.arctan2(e1[:, 1], e1[:, 0]); s = w < dp
    w, dp, th = np.where(s, dp, w), np.where(s, w, dp), np.where(s, th + np.pi / 2, th) % np.pi; A = shapely.area(g); fill = A / (w * dp)
    un = ty == 12; ty[un & (A < 230)] = 1; ty[un & (A >= 230) & (A < 700)] = 5; ty[un & (A >= 700)] = 3; ty[un & (A >= 230) & (hh > 13)] = 2
    ce = shapely.get_coordinates(shapely.centroid(o)); pr = (fill < .8) & (A > 350); ring = {int(i): shapely.get_coordinates(shapely.get_exterior_ring(shapely.simplify(g[i], 1.2)))[:-1] for i in np.nonzero(pr)[0] if shapely.get_type_id(g[i]) == 3}
    ip = np.zeros(len(g), bool); ip[list(ring)] = True
    # te lege omhullende van kleine panden iets krimpen
    k2 = np.where(~ip, np.sqrt(np.clip(fill, .6, 1)), 1)
    return np.column_stack([ce, w * k2, dp * k2, th, hh, ty])[~ip].astype('f4'), [(int(ty[i]), float(hh[i]), r) for i, r in ring.items() if len(r) > 3]
def bld_all(part):
    fs = [(os.path.join(SRC, f'allb{k}.parquet'), r) for k in range(4) for r in range(pq.ParquetFile(os.path.join(SRC, f'allb{k}.parquet')).num_row_groups)]
    return fs[part[0]::part[1]]

def enc(rings):
    n = np.array([len(r) for r in rings], '<u2'); a = np.concatenate(rings) if len(rings) else np.zeros((0, 2)); first = np.concatenate([[0], np.cumsum(n.astype(int))[:-1]]).astype(int) if len(n) else []
    q = np.round(a / U).astype('i8'); d = np.vstack([[0, 0], np.diff(q, axis=0)]) if len(q) else q
    if len(n): d[first] = q[first]
    d &= 0xffff; return n, d[:, 0].astype('<u2'), d[:, 1].astype('<u2')
W = {}
def init():
    for n in ('p_water', 'p_land', 'p_use'):
        p = pickle.load(open(f'{TMP}/{n}.pkl', 'rb'))[0]
        for dim, (ty, g) in p.items(): W[n, dim] = (ty, g, shapely.STRtree(g))
    L = pickle.load(open(f'{TMP}/lines.pkl', 'rb'))[0]; W['L'] = (L, np.array([[*l[2].min(0), *l[2].max(0), *l[2].mean(0)] for l in L]))
    W['trees'] = pickle.load(open(f'{TMP}/trees.pkl', 'rb')); W['lamps'] = pickle.load(open(f'{TMP}/lamps.pkl', 'rb'))[0]; W['points'] = pickle.load(open(f'{TMP}/points.pkl', 'rb'))[0]
    b = pickle.load(open(f'{TMP}/bld.pkl', 'rb')); W['B'], W['PR'] = b; W['PRc'] = np.array([p[2].mean(0) for p in W['PR']])
def region(a):
    rx, ry = a; x0, y0 = X0 + rx * RS, Y0 + ry * RS; bx = (x0 - 60, y0 - 60, x0 + RS + 60, y0 + RS + 60); o = np.array([x0 - OFF, y0 - OFF]); box = shapely.box(*bx)
    pt, pr, rings = [], [], []; lt, lw, lines = [], [], []
    for n in ('p_use', 'p_land', 'p_water'):
        for dim in (2, 1):
            if (n, dim) not in W: continue
            ty, g, tr = W[n, dim]; k = np.sort(tr.query(box))
            if not len(k): continue
            c = shapely.clip_by_rect(g[k], *bx)
            for t, ge in zip(ty[k], c):
                if ge.is_empty: continue
                for q in shapely.get_parts(ge):
                    if q.geom_type == 'Polygon':
                        R = [shapely.get_coordinates(q.exterior)[:-1]] + [shapely.get_coordinates(i)[:-1] for i in q.interiors if shapely.Polygon(i).area > 400]
                        R = [r - o for r in R if len(r) > 2]
                        if R: pt.append(t); pr.append(len(R)); rings += R
                    elif q.geom_type == 'LineString' and q.length > 3: lt.append(t); lw.append(0); lines.append(shapely.get_coordinates(q) - o)
    L, B = W['L']; k = np.nonzero((B[:, 2] > bx[0]) & (B[:, 0] < bx[2]) & (B[:, 3] > bx[1]) & (B[:, 1] < bx[3]))[0]
    for i in k:
        t, w, c = L[i]
        if t == 41:
            if not (x0 <= B[i, 4] < x0 + RS and y0 <= B[i, 5] < y0 + RS): continue
            c = np.clip(c - o, 0, 13000); lt.append(t); lw.append(w); lines.append(c); continue
        for q in shapely.get_parts(shapely.clip_by_rect(shapely.LineString(c), *bx)):
            if q.geom_type == 'LineString' and q.length > 2: lt.append(t); lw.append(w); lines.append(shapely.get_coordinates(q) - o)
    def inside(c): return (c[:, 0] >= x0) & (c[:, 0] < x0 + RS) & (c[:, 1] >= y0) & (c[:, 1] < y0 + RS)
    b = W['B'][inside(W['B'])]; b = b[np.lexsort((b[:, 0] // 1000, b[:, 1] // 1000))]; pk = [W['PR'][i] for i in np.nonzero(inside(W['PRc']))[0]] if len(W['PR']) else []
    tc, tk = W['trees']; m = inside(tc); tc, tk = tc[m], tk[m]; lc = W['lamps'][inside(W['lamps'])]; p = W['points'][inside(W['points'][:, 1:3])]
    if not (len(pt) or len(b)): return a, 0, 0
    u = lambda v: np.round(v / U).astype('<u2').tobytes()
    n1, ax, ay = enc(rings); n2, bx_, by_ = enc(lines); n3, cx, cy = enc([q[2] - o for q in pk])
    head = np.array([0x4e4c5231, len(pt), len(n1), len(ax), len(n2), len(bx_), len(b), len(n3), len(cx), len(tc), len(lc), len(p)], '<u4')
    out = b''.join([head.tobytes(),
        np.array(pr, '<u2').tobytes(), n1.tobytes(), ax.tobytes(), ay.tobytes(), n2.tobytes(), bx_.tobytes(), by_.tobytes(),
        u(b[:, 0] - o[0]), u(b[:, 1] - o[1]), np.round(b[:, 2] * 10).clip(0, 65535).astype('<u2').tobytes(), np.round(b[:, 3] * 10).clip(0, 65535).astype('<u2').tobytes(),
        n3.tobytes(), cx.tobytes(), cy.tobytes(), u(tc[:, 0] - o[0]), u(tc[:, 1] - o[1]), u(lc[:, 0] - o[0]), u(lc[:, 1] - o[1]), u(p[:, 1] - o[0]), u(p[:, 2] - o[1]),
        np.array(pt, 'u1').tobytes(), np.array(lt, 'u1').tobytes(), np.array(lw, 'u1').tobytes(),
        (np.round(b[:, 4] / np.pi * 256).astype(int) & 255).astype('u1').tobytes(), np.round(b[:, 5] * 2).clip(0, 255).astype('u1').tobytes(), b[:, 6].astype('u1').tobytes(),
        np.array([q[0] for q in pk], 'u1').tobytes(), np.array([min(255, round(q[1] * 2)) for q in pk], 'u1').tobytes(), tk.astype('u1').tobytes(),
        p[:, 0].astype('u1').tobytes(), np.round(p[:, 3]).clip(0, 255).astype('u1').tobytes(), np.round(p[:, 4] * 2).clip(0, 255).astype('u1').tobytes()])
    z = gzip.compress(out, 9); open(f'{OUT}/r/{rx}_{ry}.bin', 'wb').write(z); return a, len(z), len(b)

if __name__ == '__main__':
    step = sys.argv[1]
    if step == 'roads': prep_roads()
    elif step == 'water': polys('water', WATER, minfar=2500, minnear=150, near=500, far=2600)
    elif step == 'land': polys('land', LAND, minfar=6000, minnear=350, near=500, far=2600, split=True)
    elif step == 'use': polys('use', USE, minfar=5000, minnear=500, near=500, far=2200, simp=2.)
    elif step == 'small': small()
    elif step == 'bld':
        part = (int(sys.argv[2]), int(sys.argv[3])); jobs = bld_all(part); A, R = [], []
        with Pool(3, maxtasksperchild=2) as p:
            for i, r in enumerate(p.imap_unordered(bld, jobs)):
                if r is not None: A.append(r[0]); R += r[1]
        pickle.dump((np.concatenate(A), R), open(f'{TMP}/bld_{part[0]}.pkl', 'wb')); log('gebouwen', part, len(jobs), 'groepen', sum(map(len, A)), 'dozen', len(R), 'grondvlakken')
    elif step == 'pack':
        if not os.path.exists(f'{TMP}/bld.pkl') or len(sys.argv) > 2:
            fs = sorted(f for f in os.listdir(TMP) if f.startswith('bld_')); q = [pickle.load(open(f'{TMP}/{f}', 'rb')) for f in fs]
            pickle.dump((np.concatenate([a for a, _ in q]), sum((b for _, b in q), [])), open(f'{TMP}/bld.pkl', 'wb'))
        P = graph()[0]; cells = sorted({(int(a), int(b)) for a, b in ((P - (X0, Y0)) // RS)}); cells = sorted({(a + i, b + j) for a, b in cells for i in (-1, 0, 1) for j in (-1, 0, 1) if a + i >= 0 and b + j >= 0})
        init(); log('regio\'s', len(cells)); idx = []; tot = nb = 0
        with Pool(4) as p:
            for a, s, n in p.imap_unordered(region, cells, chunksize=4):
                if s: idx.append(f'{a[0]}_{a[1]}'); tot += s; nb += n
        json.dump(sorted(idx), open(f'{OUT}/regions.json', 'w')); log('klaar', len(idx), 'regio\'s', round(tot / 1e6, 1), 'MB', nb, 'gebouwen')

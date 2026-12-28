"""(python3 build_poi.py [overzicht] = alleen de overzichtskaart)
Bedrijven, vestigingen en tankstations aan de weg koppelen + overzichtskaart (land, water, plaatsnamen)."""
from common import *
import re, json, collections, pickle, time
from build_regions import graph, halfwidth
from companies import C, CITIES
T0 = time.time(); TMP = os.path.join(SRC, 'tmp')
def at_s(i, s):
    a, c = ln[i].interpolate(max(0, s - 6)), ln[i].interpolate(min(LEN[i], s + 6)); p = ln[i].interpolate(s); t = np.array([c.x - a.x, c.y - a.y]); return np.array([p.x, p.y]), t / (np.hypot(*t) or 1)
def bay(x, y, R, classes, L=70, depth=20, want=None, wbld=60):
    """Zoek een vrije, rechte strook van L x depth meter rechts van de rijrichting."""
    pt = shapely.Point(x, y); c = tree.query(pt, predicate='dwithin', distance=R); best = None
    for i in c:
        if cls[i] not in classes or link[i] or LEN[i] < L + 30: continue
        for s in np.arange(L / 2 + 15, LEN[i] - L / 2 - 14, 18):
            p, t = at_s(i, s); d = np.hypot(p[0] - x, p[1] - y)
            if d > R or (best and d > best[0]): continue
            zz = z[first[i]:first[i] + npt[i]]
            if np.abs(zz).max() > .3:
                acc = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(P[first[i]:first[i] + npt[i]], axis=0).T))])
                if np.abs(np.interp(np.linspace(s - L / 2 - 10, s + L / 2 + 10, 7), acc, zz)).max() > .15: continue
            p1, t1 = at_s(i, s - L / 2); p2, t2 = at_s(i, s + L / 2)
            if t1 @ t2 < .996: continue
            for dr in ((1,) if ow[i] else (1, -1)):
                r = np.array([t[1], -t[0]]) * dr; q = p + r * (hw[i] + depth / 2 + .4)
                side = 0 if (x - p[0]) * r[0] + (y - p[1]) * r[1] > 0 else 45
                cost = d + side
                if best and cost >= best[0]: continue
                u = t * L / 2; v = r * depth / 2; box = shapely.Polygon([q - u - v, q + u - v, q + u + v, q - u + v])
                if any(k != i for k in tree.query(box.buffer(2.5), predicate='intersects')): continue
                if len(wt.query(box, predicate='intersects')) and shapely.area(shapely.intersection(wg[wt.query(box, predicate='intersects')], box)).sum() > 40: continue
                if len(rt.query(box.buffer(4), predicate='intersects')): continue
                nb = len(bt.query(box.buffer(4), predicate='intersects')); cost += nb * wbld
                if best and cost >= best[0]: continue
                if any(k[0] == i and abs(k[1] - s) < L + 40 for k in used): continue
                best = (cost, int(i), float(s), dr, q, box, float(d))
    return best
def near_xy(lat, lon):
    from common import _t
    return _t.transform(lon, lat)
def poi():
    global P, z, e, npt, first, at, hw, ln, tree, LEN, cls, link, ow, wg, wt, b, bt, rail, rt, used
    P, z, e, npt, first, at = graph(); hw = halfwidth(at); ln = shapely.linestrings(P, indices=e); tree = shapely.STRtree(ln); LEN = shapely.length(ln)
    cls = at[:, 0] & 3; link = (at[:, 0] & 4) > 0; ow = (at[:, 0] & 8) > 0
    ty, wg = pickle.load(open(f'{TMP}/p_water.pkl', 'rb'))[0][2]; wt = shapely.STRtree(wg)
    b = pickle.load(open(f'{TMP}/bld.pkl', 'rb'))[0]; bt = shapely.STRtree(shapely.points(b[:, :2]))
    rail = [l[2] for l in pickle.load(open(f'{TMP}/lines.pkl', 'rb'))[0] if l[0] == 23]; rt = shapely.STRtree([shapely.LineString(c) for c in rail])
    used = []
    pl = load('place', ['names', 'basic_category', 'addresses', 'geometry']); nm = [(n or {}).get('primary') or '' for n in pl['names'].to_pylist()]; cat = pl['basic_category'].to_pylist()
    G = shapely.get_coordinates(geoms(pl)); out = []; clear = []
    print(round(time.time() - T0, 1), 'geladen', flush=True)
    low = [n.lower() for n in nm]
    for r in C.strip().split('\n'):
        name, rest = r.split('|', 1); pat, ll, kind, snd, rcv = rest.rsplit('|', 4); x, y = near_xy(*map(float, ll.split(','))); rx = re.compile(pat); near = np.nonzero(np.abs(G - (x, y)).max(1) < 9000)[0]
        m = [i for i in near if rx.search(low[i])]; src = 'plek'
        if m: i = min(m, key=lambda i: np.hypot(*(G[i] - (x, y)))); x, y = G[i]; src = nm[i]
        B = bay(x, y, 2500, (2, 3, 1)) or bay(x, y, 7000, (2, 3, 1))
        if not B: print('GEEN PLEK', name); continue
        used.append((B[1], B[2])); clear.append(B[5]); out.append(dict(n=name, k=kind, out=snd.split(','), **{'in': rcv.split(',')}, e=B[1], s=round(B[2], 1), d=B[3], x=round(B[4][0], 1), y=round(B[4][1], 1), src=src, off=round(B[6])))
    print(round(time.time() - T0, 1), len(out), 'bedrijven; niet in Places gevonden:', [o['n'] for o in out if o['src'] == 'plek']); print('ver van de weg:', [(o['n'], o['off']) for o in out if o['off'] > 1200])
    dep = []
    for r in CITIES.split('\n'):
        n, ll, pr = r.split('|'); x, y = near_xy(*map(float, ll.split(','))); B = bay(x, y, 3500, (2, 3), L=80, depth=30)
        if not B: print('GEEN DEPOT', n); continue
        used.append((B[1], B[2])); clear.append(B[5]); dep.append(dict(n=n, price=int(pr), e=B[1], s=round(B[2], 1), d=B[3], x=round(B[4][0], 1), y=round(B[4][1], 1)))
    print(round(time.time() - T0, 1), 'vestigingen', len(dep), flush=True)
    BR = ['Shell', 'BP', 'Esso', 'TotalEnergies', 'Total', 'Texaco', 'Tango', 'TinQ', 'Tinq', 'Q8', 'Avia', 'AVIA', 'Gulf', 'OK', 'Argos', 'Fieten', 'Berkman', 'Firezone', 'Haan', 'Makro', 'Lukoil', 'De Haan', 'Tamoil', 'Esso Express']
    gs = [i for i, c in enumerate(cat) if c == 'gas_station']; gx = G[gs]; ii, jj = tree.query(shapely.points(gx), predicate='dwithin', distance=170); dd = shapely.distance(shapely.points(gx[ii]), ln[jj]); fuel = []
    order = np.lexsort((dd, cls[jj] != 0)); done = set()
    for q in order:
        i, j = ii[q], jj[q]
        if i in done or link[j]: continue
        x, y = gx[i]; mw = cls[j] == 0
        if any(np.hypot(x - f['x'], y - f['y']) < (5000 if mw else 9000) for f in fuel): done.add(i); continue
        B = bay(x, y, 420 if mw else 260, (0,) if mw else (1, 2, 3), L=130 if mw else 70, depth=16, wbld=25)
        if not B: continue
        done.add(i); n = nm[gs[i]]; br = next((b for b in BR if re.search(r'\b' + re.escape(b) + r'\b', n)), 'Tankstation'); used.append((B[1], B[2])); clear.append(B[5])
        fuel.append(dict(n=n[:40], b=br, m=int(mw), e=B[1], s=round(B[2], 1), d=B[3], x=round(B[4][0], 1), y=round(B[4][1], 1)))
    print(round(time.time() - T0, 1), 'tankstations', len(fuel), sum(f['m'] for f in fuel), 'langs snelweg', collections.Counter(f['b'] for f in fuel).most_common(12), flush=True)
    # --- servicepunten op hun echte plek: truckwas, merkdealers, banden, verzekering ---
    land = shapely.union_all([shapely.Polygon(np.array(r[0]).reshape(-1, 2)) for r in json.load(open(f'{OUT}/overview.json'))['land']]).buffer(150); serv = []
    PAT = [('verz', 'TVM', r'^tvm$', 1, 1), ('band', 'Heuver Tyres', r'^heuver tyrewholesale', 1, 1), ('wash', '', r'truck\s*wash|truckwas|vrachtwagenwas', 34, 9000)] + [('dealer', b, p, 11, 14000) for b, p in (('DAF', r'^daf (nederland|eindhoven|trucks n)'), ('Scania', r'^scania '), ('MAN', r'^man (truck|dealer|service)'), ('Volvo', r'volvo (group )?truck'), ('Mercedes-Benz', r'mercedes.*(truck|bedrijfs)|daimler truck'))]
    inl = None
    for ty, b, pat, mx, gap in PAT:
        k = [i for i, n in enumerate(nm) if re.search(pat, n, re.I) and not re.search(r'parking|parts|deutschland|gmbh|belgi|belux|club|museum|restaurant|bewaking|used|c13|academy|experience|financ|software', n, re.I)]
        k = [i for i in k if land.contains(shapely.Point(*G[i]))]; got = []
        if k:   # goed over het land verdelen: steeds de kandidaat die het verst van de al gekozen plekken ligt
            Q = G[k]; o_ = [0]; dm = np.hypot(*(Q - Q[0]).T)
            while len(o_) < len(k): j = int(dm.argmax()); o_.append(j); dm = np.minimum(dm, np.hypot(*(Q - Q[j]).T)); dm[o_] = -1
            k = [k[j] for j in o_]
        for i in k:
            x, y = G[i]
            if any(np.hypot(x - q['x'], y - q['y']) < gap for q in got) or len(got) >= mx: continue
            B = bay(x, y, 1500, (2, 3, 1)) or bay(x, y, 4500, (2, 3, 1))
            if not B: continue
            n = re.sub(r'\s*b\.?v\.?$', '', nm[i], flags=re.I).replace('Scania Nederland BV/Werkplaats', 'Scania'); used.append((B[1], B[2])); clear.append(B[5]); got.append(dict(t=ty, n=('TVM Verzekeringen' if ty == 'verz' else 'Heuver Tyres' if ty == 'band' else n)[:42], b=b, e=B[1], s=round(B[2], 1), d=B[3], x=round(B[4][0], 1), y=round(B[4][1], 1), off=round(B[6])))
        serv += got; print(ty, b, len(got), [(q['n'], q['off']) for q in got][:12], flush=True)
    json.dump(dict(companies=out, depots=dep, fuel=fuel, serv=serv), open(f'{OUT}/poi.json', 'w'), ensure_ascii=False, separators=(',', ':')); pickle.dump(clear, open(f'{TMP}/clear.pkl', 'wb'))
def overzicht():
    t = load('div', ['subtype', 'class', 'geometry']); s = t['subtype'].to_pylist(); c = t['class'].to_pylist(); k = [i for i in range(len(s)) if s[i] in ('region', 'country') and c[i] == 'land']; g = geoms(t.take(k)); prov = [x for x, i in zip(g, k) if s[i] == 'region']; land = [x for x, i in zip(g, k) if s[i] == 'country'][0]
    def R(g, tol, amin):
        r = []
        for p in shapely.get_parts(shapely.simplify(g, tol)):
            if p.geom_type == 'Polygon' and p.area > amin: r.append([np.round(shapely.get_coordinates(q)[:-1]).astype(int).ravel().tolist() for q in [p.exterior] + [i for i in p.interiors if shapely.Polygon(i).area > amin]])
        return r
    w = load('water', ['subtype', 'class', 'geometry']); a = w['geometry'].to_pylist(); big = np.array([len(x) > 1500 for x in a]); w = w.take(np.nonzero(big)[0]); wg2 = geoms(w); wg2 = wg2[(shapely.get_dimensions(wg2) == 2)]; wg2 = wg2[shapely.area(wg2) > 6e5]; wg2 = shapely.make_valid(wg2); wu = shapely.union_all(shapely.intersection(wg2, land.buffer(3000)))
    ct = load('city', ['class', 'names', 'population', 'geometry']).to_pylist(); cg = rd(shapely.from_wkb(np.array([q['geometry'] for q in ct], dtype=object))); cc = shapely.get_coordinates(shapely.centroid(cg))
    cit = sorted([[q['names']['primary'], int(x), int(y), int(q['population'] or 0), {'city': 0, 'town': 1, 'village': 2}[q['class']]] for q, (x, y) in zip(ct, cc) if q['class'] in ('city', 'town', 'village') and q['names']], key=lambda q: (q[4], -q[3]))
    json.dump(dict(land=R(land, 120, 2e5), prov=R(shapely.union_all([]) if not prov else shapely.MultiPolygon([p for q in prov for p in shapely.get_parts(q) if p.geom_type == 'Polygon' and p.area > 5e6]), 250, 5e6), water=R(wu, 90, 4e5), cities=cit), open(f'{OUT}/overview.json', 'w'), ensure_ascii=False, separators=(',', ':'))
    print(round(time.time() - T0, 1), 'overzicht', os.path.getsize(f'{OUT}/overview.json') / 1e6, 'MB', len(cit), 'plaatsen', cit[:5])
if __name__ == '__main__':
    import sys
    if len(sys.argv) < 2: poi()
    overzicht()

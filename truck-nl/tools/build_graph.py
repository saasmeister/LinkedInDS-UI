"""Wegennet: segmenten -> gerichte graaf met hoogteprofiel, limieten, wegnummers en bordteksten."""
from common import *
import json, heapq, collections, math, time
T0 = time.time()
def log(*a): print(round(time.time() - T0, 1), *a, flush=True)
nl = netherlands().simplify(60).buffer(150); shapely.prepare(nl)
t = load('seg'); g = geoms(t); keep = shapely.intersects(nl, g); idx = np.nonzero(keep)[0]
log('segmenten', len(idx), 'van', len(g))
rows = t.take(idx).to_pylist(); g = g[idx]
CLS = {'motorway': 0, 'trunk': 1, 'primary': 2, 'secondary': 3}
extra_f = os.path.join(SRC, 'osm_extra.json')           # optioneel: {way_id: rijstroken}
LANES = json.load(open(extra_f))['lanes'] if os.path.exists(extra_f) else {}
use = collections.Counter()
for r in rows:
    for c in r['connectors']: use[c['connector_id']] += 1
strs = {}; 
def S(s):
    if not s: return 0
    return strs.setdefault(s, len(strs) + 1)
nodes = {}; npos = []
def node(cid, p):
    if cid not in nodes: nodes[cid] = len(npos); npos.append(p)
    return nodes[cid]
def inr(b, x): return b is None or b[0] <= x <= b[1]
E = []
WIDE = {'A2', 'A4', 'A12', 'A13', 'A16', 'A10', 'A9'}
for r, ge in zip(rows, g):
    if ge.geom_type != 'LineString' or ge.length < .5: continue
    cls = CLS[r['class']]; L = ge.length
    c = shapely.get_coordinates(ge); d = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(c, axis=0).T))])
    lv = [(q['between'] or [0, 1], q['value']) for q in (r['level_rules'] or [])]
    fl = [(q['between'] or [0, 1], q['values'] or []) for q in (r['road_flags'] or [])]
    link = r['subclass'] == 'link' or any('is_link' in v for _, v in fl)
    ow = 0
    for a in r['access_restrictions'] or []:
        w = a['when'] or {}
        if a['access_type'] == 'denied' and not w.get('during') and not w.get('mode') and not w.get('using') and not w.get('vehicle'):
            if w.get('heading') == 'backward': ow = 1
            elif w.get('heading') == 'forward': ow = -1
    cons = sorted([(q['at'], q['connector_id']) for q in r['connectors'] if use[q['connector_id']] > 1 or q['at'] in (0.0, 1.0)])
    refs = [q['ref'] for q in (r['routes'] or []) if q['ref'] and (q['network'] or '') in ('NL:A', 'NL:N', 'NL:S') ]
    if not refs: refs = [q['ref'] for q in (r['routes'] or []) if q['ref'] and q['ref'][0] in 'ANS' and q['ref'][1:].isdigit()]
    ref = refs[0] if refs else ''
    dest = collections.OrderedDict()
    for q in r['destinations'] or []:
        for l in q['labels'] or []:
            if l['value'] and l['type'] != 'toward_route_ref': dest[l['value']] = l['type']
    dest = '|'.join(list(dest)[:6])
    nm = (r['names'] or {}).get('primary') or ''
    wid = ''
    for q in r['sources'] or []:
        if q['property'] == '' and (q['record_id'] or '').startswith('w'): wid = q['record_id'][1:].split('@')[0]
    marks = sorted({x for b, _ in lv + fl for x in b if 0 < x < 1})
    for k, ((a0, c0), (a1, c1)) in enumerate(zip(cons, cons[1:])):
        if a1 - a0 < 1e-9: continue
        mid = (a0 + a1) / 2; day = night = 0
        for q in r['speed_limits'] or []:
            if not q['max_speed'] or not inr(q['between'], mid): continue
            w = q['when'] or {}
            if w.get('vehicle') or w.get('mode') or w.get('using'): continue
            if w.get('during'): night = q['max_speed']['value']
            elif not day: day = q['max_speed']['value']
        if not day: day = (100 if cls == 0 else 80 if cls < 3 else 60) if not (link and cls == 0) else 100
        ds = [a0 * L] + [x * L for x in marks if a0 < x < a1] + [a1 * L] + [x for x in d if a0 * L + .3 < x < a1 * L - .3]
        ds = np.unique(np.round(ds, 3))
        gaps = []                                                  # verdichten tot <=30 m voor het hoogteprofiel
        for p, q in zip(ds, ds[1:]):
            n = int((q - p) // 30)
            if n: gaps.extend(np.linspace(p, q, n + 2)[1:-1])
        al = np.sort(np.concatenate([ds, gaps])); ins = np.isin(al, gaps)
        xy = np.column_stack([np.interp(al, d, c[:, 0]), np.interp(al, d, c[:, 1])])
        lev = np.zeros(len(al)); fr = al / L; tun = np.zeros(len(al), bool); br = np.zeros(len(al), bool)
        for b, v in lv: lev[(fr >= b[0] - 1e-6) & (fr <= b[1] + 1e-6)] = v
        for b, v in fl:
            m = (fr >= b[0] - 1e-6) & (fr <= b[1] + 1e-6)
            if 'is_tunnel' in v: tun |= m
            if 'is_bridge' in v: br |= m
        lev[tun & (lev >= 0)] = -1; lev[br & (lev <= 0)] = 1; lev[~br & (lev > 0)] = 0; lev[~tun & (lev < 0)] = 0
        A, B = node(c0, tuple(xy[0])), node(c1, tuple(xy[-1]))
        if ow == -1: xy, lev, ins, A, B = xy[::-1], lev[::-1], ins[::-1], B, A
        ln = LANES.get(wid)
        if not ln:
            ln = 1 if link else ((3 if ref in WIDE else 2) if cls == 0 else 2 if (cls == 1 and ow) else 1)
            if not ow: ln *= 2
        E.append(dict(a=A, b=B, cls=cls, link=link, ow=bool(ow), day=int(day), night=int(night or 0), ref=S(ref), name=S(nm),
                      dest=S(dest if k == 0 or ow == -1 else ''), lanes=int(ln), xy=xy, lev=lev, ins=ins))
log('edges', len(E), 'nodes', len(npos), 'pts', sum(len(e['xy']) for e in E))
# --- grootste samenhangende deel ---
par = list(range(len(npos)))
def find(x):
    while par[x] != x: par[x] = par[par[x]]; x = par[x]
    return x
for e in E: par[find(e['a'])] = find(e['b'])
cc = collections.Counter(find(e['a']) for e in E); big = {k for k, v in cc.items() if v > 150}
E = [e for e in E if find(e['a']) in big]; log('samenhangend', len(E), cc.most_common(4))
# --- hoogte ---
vid = {}; vxy = []; vlev = []; adj = collections.defaultdict(list)
for e in E:
    ids = []
    for i in range(len(e['xy'])):
        if i in (0, len(e['xy']) - 1):
            n = e['a'] if i == 0 else e['b']
            if n not in vid: vid[n] = len(vlev); vlev.append(0.); vxy.append(e['xy'][i])
            j = vid[n]
            if abs(e['lev'][i]) > abs(vlev[j]): vlev[j] = e['lev'][i]
        else: j = len(vlev); vlev.append(e['lev'][i]); vxy.append(e['xy'][i])
        ids.append(j)
    e['v'] = ids; dd = np.hypot(*np.diff(e['xy'], axis=0).T)
    for p, q, w in zip(ids, ids[1:], dd): adj[p].append((q, w)); adj[q].append((p, w))
vlev = np.array(vlev); H = np.where(vlev > 0, 6.8 * vlev, np.where(vlev < 0, 7.5 * vlev, 0.))
segA = []; segE = []
for k, e in enumerate(E):
    for i in range(len(e['v']) - 1): segA.append((e['v'][i], e['v'][i + 1])); segE.append(k)
segA = np.array(segA); segE = np.array(segE); V = np.array(vxy)
slev = np.where(np.abs(vlev[segA[:, 0]]) > np.abs(vlev[segA[:, 1]]), vlev[segA[:, 0]], vlev[segA[:, 1]])
slev2 = np.array([0.] * len(segA)); o = 0
for e in E:
    n = len(e['v']) - 1; m = (e['lev'][:-1] + e['lev'][1:]) / 2
    slev2[o:o + n] = np.where(np.abs(m) > .4, np.sign(m) * np.ceil(np.abs(m) - .01), 0); o += n
lines = shapely.linestrings(V[segA].reshape(-1, 2), indices=np.repeat(np.arange(len(segA)), 2))
up = np.nonzero(slev2 > 0)[0]; tree = shapely.STRtree(lines)
pi, pj = tree.query(lines[up], predicate='crosses'); pi = up[pi]
ok = slev2[pi] > slev2[pj]; pi, pj = pi[ok], pj[ok]; log('kruisingen', len(pi))
# --- brughoogte naar wat eronder ligt: weg/spoor 6,8 m, kanaal 5-7 m, slootbruggetje een halve meter ---
bp = list(range(len(V)))
def bf(x):
    while bp[x] != x: bp[x] = bp[bp[x]]; x = bp[x]
    return x
for k in up: bp[bf(segA[k, 0])] = bf(segA[k, 1])
comp = np.array([bf(segA[k, 0]) for k in up]); blen = collections.defaultdict(float)
for c_, l_ in zip(comp, shapely.length(lines[up])): blen[c_] += l_
_wgs = Transformer.from_crs(28992, 4326, always_xy=True); bl = shapely.transform(lines[up], lambda q: np.column_stack(_wgs.transform(q[:, 0], q[:, 1]))); btree = shapely.STRtree(bl)
def under(name):
    gg = shapely.from_wkb(np.array(load(name, ['geometry'])['geometry'].to_pylist(), dtype=object)); return {comp[j] for j in np.unique(btree.query(gg, predicate='intersects')[1])}
hard = {bf(segA[k, 0]) for k in pi} | under('rail'); wet = under('water'); cnt = collections.Counter()
for c_, l_ in blen.items():
    if c_ in hard: cnt['weg of spoor'] += 1; continue
    cnt['water' if c_ in wet else 'overig'] += 1
    blen[c_] = -((.45 if l_ < 32 else 2.4 if l_ < 70 else 4.8 if l_ < 130 else 7.) if c_ in wet else (.45 if l_ < 14 else 5.4))
for i in np.nonzero(vlev == 1)[0]:
    q = blen.get(bf(i), 1)
    if q < 0: H[i] = -q
log('bruggen', len(blen), dict(cnt))
def spread(seed, grade):
    z = np.zeros(len(V)); hp = []
    for i in np.nonzero(seed > 0)[0]: z[i] = seed[i]; hp.append((-seed[i], int(i)))
    heapq.heapify(hp)
    while hp:
        h, i = heapq.heappop(hp); h = -h
        if h < z[i] - 1e-9: continue
        for j, w in adj[i]:
            n = h - w * grade
            if n > z[j] + 1e-6: z[j] = n; heapq.heappush(hp, (-n, j))
    return z
seed = np.where(H > 0, H, 0.)
for it in range(4):
    z = spread(seed, .032)
    need = np.maximum(z[segA[pj, 0]], z[segA[pj, 1]]) + 6.6
    bad = 0
    for s in (0, 1):
        v = segA[pi, s]; bad += int((z[v] < need - .5).sum()); np.maximum.at(seed, v, np.minimum(need, 27))
    log('ronde', it, 'te laag', bad)
neg = spread(np.where(H < 0, -H, 0.), .042)
cap = 27 - spread(np.where(H < 0, 27., 0.), .04)      # vlak bij een tunnelmond kan geen hoge brug liggen: overgang blijft doorlopend
Z = np.minimum(z, cap) - neg
# afvlakken: toppen en voeten van hellingen rond maken
src = np.array([i for i in adj for _ in adj[i]]); dst = np.array([j for i in adj for j, _ in adj[i]])
deg = np.bincount(src, minlength=len(V)).clip(1)
wt_ = 1 / np.maximum(np.array([w for i in adj for _, w in adj[i]]), .5); sw = np.bincount(src, wt_, minlength=len(V)).clip(1e-9)   # gewogen naar afstand, zodat een rechte helling recht blijft
for _ in range(6):
    Z = np.where(vlev != 0, Z, .4 * Z + .6 * np.bincount(src, Z[dst] * wt_, minlength=len(V)) / sw)
log('hoogte', Z.min(), Z.max())
# --- knopen met precies twee gelijke vakken samenvoegen ---
def key(e): return (e['cls'], e['link'], e['ow'], e['day'], e['night'], e['ref'], e['name'], e['lanes'])
inc = collections.defaultdict(set)
for i, e in enumerate(E): inc[e['a']].add(i); inc[e['b']].add(i)
alive = [True] * len(E)
for e in E: e['v'] = list(e['v']); e['f'] = [1 if q > 0 else 2 if q < 0 else 0 for q in e['lev']]
merged = 0
for n in list(inc):
    s2 = inc[n]
    if len(s2) != 2: continue
    i, j = s2; a, b = E[i], E[j]
    if a['a'] == a['b'] or b['a'] == b['b'] or key(a) != key(b): continue
    if a['ow']:
        if a['b'] != n: i, j, a, b = j, i, b, a
        if a['b'] != n or b['a'] != n: continue
    else:
        if a['b'] != n:
            if b['b'] == n: i, j, a, b = j, i, b, a
            else: a['v'].reverse(); a['f'].reverse(); a['a'], a['b'] = a['b'], a['a']
        if b['a'] != n: b['v'].reverse(); b['f'].reverse(); b['a'], b['b'] = b['b'], b['a']
    if b['dest'] and b['dest'] != a['dest']: continue
    if len(a['v']) + len(b['v']) > 900: continue
    a['v'] += b['v'][1:]; a['f'] += b['f'][1:]; a['b'] = b['b']; alive[j] = False; merged += 1
    inc[b['b']].discard(j); inc[b['b']].add(i); inc[n] = set()
E = [e for k, e in enumerate(E) if alive[k]]; log('samengevoegd', merged, '->', len(E))
# --- vereenvoudigen (max 0,2 m opzij, 6 cm in hoogte) ---
VX = V[:, 0].tolist(); VY = V[:, 1].tolist(); VZ = Z.tolist()
def simplify(v, f, tol=.2, tz=.06):
    keep = [0]; n = len(v); i = 0
    while i < n - 1:
        j = i + 1
        while j + 1 < n and j - i < 60 and f[j] == f[i] == f[j + 1]:
            ax, ay, az = VX[v[i]], VY[v[i]], VZ[v[i]]; bx, by, bz = VX[v[j + 1]] - ax, VY[v[j + 1]] - ay, VZ[v[j + 1]] - az
            L = math.hypot(bx, by); ok = L > 0 and L < 900
            if ok:
                for m in range(i + 1, j + 1):
                    px, py = VX[v[m]] - ax, VY[v[m]] - ay
                    if abs(px * by - py * bx) > tol * L or abs(VZ[v[m]] - az - bz * ((px * bx + py * by) / L / L)) > tz: ok = False; break
            if not ok: break
            j += 1
        keep.append(j); i = j
    return keep
for e in E:
    k = simplify(e['v'], e['f']); e['v'] = [e['v'][q] for q in k]; e['f'] = [e['f'][q] for q in k]
log('punten na vereenvoudigen', sum(len(e['v']) for e in E))
# --- grof hoogteraster van Nederland (vloeiend, 250 m) ---
from scipy.ndimage import map_coordinates, gaussian_filter
import gzip
dem = np.load(os.path.join(SRC, 'dem.npz')); zz = int(dem['Z'])
inv = Transformer.from_crs(28992, 4326, always_xy=True); GS = 250; GX, GY = 0, 300000; GW, GH = 1161, 1301
gx, gy = np.meshgrid(GX + np.arange(GW) * GS, GY + np.arange(GH) * GS); lo, la = inv.transform(gx, gy)
tx = ((lo + 180) / 360 * 2 ** zz - dem['x0']) * 256; r = np.radians(la); ty = ((1 - np.arcsinh(np.tan(r)) / np.pi) / 2 * 2 ** zz - dem['y0']) * 256
D = map_coordinates(gaussian_filter(np.clip(dem['H'], -8, 700), 2.), [ty - .5, tx - .5], order=1, mode='nearest')
D = gaussian_filter(D, 1.3); D = 4 * np.logaddexp(0, (D - 7) / 4); D -= D.min()
open(f'{OUT}/dem.bin', 'wb').write(gzip.compress(np.round(D * 20).astype('<u2').tobytes(), 9)); np.save(os.path.join(SRC, 'G.npy'), D.astype('f4'))
log('hoogteraster', D.max(), os.path.getsize(f'{OUT}/dem.bin') / 1e6, 'MB')
# --- verkeerslichten, haaientanden en afritten aan het net koppelen ---
inf = load('infra', ['class', 'source_tags', 'names', 'geometry'], [('class', 'in', ['traffic_signals', 'give_way', 'motorway_junction'])])
ig = geoms(inf); ic = inf['class'].to_pylist(); itg = [dict(x or []) for x in inf['source_tags'].to_pylist()]; inm = [(x or {}).get('primary') for x in inf['names'].to_pylist()]
el = np.array([shapely.LineString(V[e['v']]) for e in E], dtype=object); et = shapely.STRtree(el)
qi, qe = et.query(ig, predicate='dwithin', distance=1.2)
degn = collections.Counter(n for e in E for n in (e['a'], e['b']))
used = sorted({n for e in E for n in (e['a'], e['b'])}); rem = {n: i for i, n in enumerate(used)}
feats = []; junc = {}; seen = set()
for i, k in zip(qi, qe):
    e = E[k]; c = ic[i]; s = el[k].project(ig[i]); L = el[k].length
    if c == 'motorway_junction':
        if e['cls'] < 2 and (s < 2 or s > L - 2): junc[rem[e['a'] if s < 2 else e['b']]] = [itg[i].get('ref', ''), inm[i] or '']
        continue
    d = itg[i].get('traffic_signals:direction' if c == 'traffic_signals' else 'direction')
    if e['ow']: dr = 1
    elif d in ('forward', 'backward'): dr = 0          # richting hoort bij de OSM-lijn; hieronder op kruispunt gericht
    else: dr = 0
    if dr == 0: dr = 1 if (L - s) < s else -1            # het dichtstbijzijnde kruispunt is waarvoor je stopt
    if e['ow'] and s < 1.5: continue
    t = 0 if c == 'traffic_signals' else 1
    kk = (k, t, dr, round(s / 6)); 
    if kk in seen: continue
    seen.add(kk); feats.append((k, t, dr, s))
log('seinen/haaientanden', len(feats), collections.Counter(f[1] for f in feats), 'afritten', len(junc))
# --- wegschrijven ---
ne = len(E); P0 = np.array([V[e['v'][0]] for e in E]); X0, Y0 = 0, 300000
q = [np.round((V[e['v']] - (X0, Y0)) * 10).astype('i4') for e in E]
dl = np.concatenate([np.vstack([[0, 0], np.diff(a, axis=0)]) for a in q]); assert np.abs(dl).max() < 32767
npt = np.array([len(e['v']) for e in E]); assert npt.max() < 65535
feats.sort(); F_ = np.array(feats)
b = b''.join([
    np.array([(rem[e['a']], rem[e['b']]) for e in E], '<u4').tobytes(),
    np.array([(e['ref'], e['name'], e['dest']) for e in E], '<u4').tobytes(),
    np.array([a[0] for a in q], '<i4').tobytes(),
    F_[:, 0].astype('<u4').tobytes(), np.round(F_[:, 3] * 10).astype('<u4').tobytes(),
    npt.astype('<u2').tobytes(),
    dl[:, 0].astype('<i2').tobytes(), dl[:, 1].astype('<i2').tobytes(),
    np.round(np.concatenate([Z[e['v']] for e in E]) * 40).astype('<i2').tobytes(),
    np.array([(e['cls'] | (4 if e['link'] else 0) | (8 if e['ow'] else 0), e['lanes'], e['day'], e['night']) for e in E], 'u1').tobytes(),
    np.concatenate([np.array(e['f'], 'u1') for e in E]).tobytes(),
    (F_[:, 1] * 2 + (F_[:, 2] > 0)).astype('u1').tobytes()])
hdr = {'x0': X0, 'y0': Y0, 'nodes': len(used), 'edges': ne, 'points': int(npt.sum()), 'feats': len(feats),
       'dem': [GX, GY, GS, GW, GH], 'junctions': {str(k): v for k, v in junc.items()}, 'strings': [''] + list(strs)}
open(f'{OUT}/graph.bin', 'wb').write(gzip.compress(b, 9)); json.dump(hdr, open(f'{OUT}/graph.json', 'w'), ensure_ascii=False, separators=(',', ':'))
km = collections.Counter()
for e, l in zip(E, shapely.length(el)): km[(['A', 'autoweg', 'N1', 'N2'][e['cls']], e['link'])] += l / 1000
log('klaar', len(b) / 1e6, 'MB ruw', os.path.getsize(f'{OUT}/graph.bin') / 1e6, 'MB gz', ne, 'edges', int(npt.sum()), 'punten', {str(k): round(v) for k, v in km.items()})

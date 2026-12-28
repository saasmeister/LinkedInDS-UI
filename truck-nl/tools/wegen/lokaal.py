"""Extra wegen buiten het hoofdnet: door verzorgingsplaatsen heen (afrit -> oprit) en de laatste kilometers naar echte bedrijven, vestigingen, tankstations en service.
Uitvoer: TMP/lokaal.pkl met wegen (zelfde vorm als osm.pkl) en de echte plek van elk bedrijf. Nodig: osm.pkl, MAP_SRC."""
import sys, os, re, pickle, time, json, heapq, collections, numpy as np, osmium
from scipy.spatial import cKDTree
from pyproj import Transformer
from bron import TMP, SRC
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from common import load, geoms, _t; import shapely
from companies import C, CITIES
T0 = time.time(); log = lambda *a: print('%.0fs' % (time.time() - T0), *a, flush=True)
O = pickle.load(open(TMP + 'osm.pkl', 'rb')); W, P, LW = O['W'], O['P'], O['LW']; log('gelezen', len(W), len(LW))
# ---------- de echte plekken ----------
pl = load('place', ['names', 'basic_category', 'geometry']); nm = [(n or {}).get('primary') or '' for n in pl['names'].to_pylist()]; cat = pl['basic_category'].to_pylist(); GP = shapely.get_coordinates(geoms(pl)); low = [n.lower() for n in nm]; near_xy = lambda lat, lon: _t.transform(lon, lat); plek = []
for r in C.strip().split('\n'):
    name, rest = r.split('|', 1); pat, ll, kind, snd, rcv = rest.rsplit('|', 4); x, y = near_xy(*map(float, ll.split(','))); rx = re.compile(pat); m = [i for i in np.nonzero(np.abs(GP - (x, y)).max(1) < 9000)[0] if rx.search(low[i])]; src = 'plek'
    if m: i = min(m, key=lambda i: np.hypot(*(GP[i] - (x, y)))); x, y = GP[i]; src = nm[i]
    plek.append(dict(t='c', n=name, k=kind, out=snd.split(','), **{'in': rcv.split(',')}, x=float(x), y=float(y), src=src))
for r in CITIES.split('\n'): n, ll, pr = r.split('|'); x, y = near_xy(*map(float, ll.split(','))); plek.append(dict(t='d', n=n, price=int(pr), x=float(x), y=float(y)))
land = shapely.union_all([shapely.Polygon(np.array(r[0]).reshape(-1, 2)) for r in json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/map/overview.json')))['land']]).buffer(150); shapely.prepare(land)
PAT = [('verz', 'TVM', r'^tvm$', 1, 1), ('band', 'Heuver Tyres', r'^heuver tyrewholesale', 1, 1), ('wash', '', r'truck\s*wash|truckwas|vrachtwagenwas', 34, 9000)] + [('dealer', b, p, 11, 14000) for b, p in (('DAF', r'^daf (nederland|eindhoven|trucks n)'), ('Scania', r'^scania '), ('MAN', r'^man (truck|dealer|service)'), ('Volvo', r'volvo (group )?truck'), ('Mercedes-Benz', r'mercedes.*(truck|bedrijfs)|daimler truck'))]
for ty, b, pat, mx, gap in PAT:
    k = [i for i, n in enumerate(nm) if re.search(pat, n, re.I) and not re.search(r'parking|parts|deutschland|gmbh|belgi|belux|club|museum|restaurant|bewaking|used|c13|academy|experience|financ|software', n, re.I)]; k = [i for i in k if shapely.contains_xy(land, *GP[i])]; got = []
    if k:                                                            # goed over het land verdelen
        Q = GP[k]; o_ = [0]; dm = np.hypot(*(Q - Q[0]).T)
        while len(o_) < len(k): j = int(dm.argmax()); o_.append(j); dm = np.minimum(dm, np.hypot(*(Q - Q[j]).T)); dm[o_] = -1
        k = [k[j] for j in o_]
    for i in k:
        x, y = GP[i]
        if any(np.hypot(x - q['x'], y - q['y']) < gap for q in got) or len(got) >= mx: continue
        n = re.sub(r'\s*b\.?v\.?$', '', nm[i], flags=re.I).replace('Scania Nederland BV/Werkplaats', 'Scania'); got.append(dict(t=ty, n=('TVM Verzekeringen' if ty == 'verz' else 'Heuver Tyres' if ty == 'band' else n)[:42], b=b, x=float(x), y=float(y)))
    plek += got
BR = ['Shell', 'BP', 'Esso', 'TotalEnergies', 'Total', 'Texaco', 'Tango', 'TinQ', 'Tinq', 'Q8', 'Avia', 'AVIA', 'Gulf', 'OK', 'Argos', 'Fieten', 'Berkman', 'Firezone', 'Haan', 'Makro', 'Lukoil', 'De Haan', 'Tamoil']; tank = [dict(t='f', n=nm[i][:40], b=next((b for b in BR if re.search(r'\b' + re.escape(b) + r'\b', nm[i])), 'Tankstation'), x=float(GP[i][0]), y=float(GP[i][1])) for i, c in enumerate(cat) if c == 'gas_station' and shapely.contains_xy(land, *GP[i])]
log('plekken', len(plek), collections.Counter(p['t'] for p in plek), 'tankstations', len(tank))
# ---------- kandidaten: lokale wegen bij plekken en bij doodlopende afritten ----------
ow = lambda t: 1 if t.get('oneway') in ('yes', '1', 'true') or t.get('junction') in ('roundabout', 'circular') and t.get('oneway') != 'no' or t['highway'] == 'motorway' else -1 if t.get('oneway') == '-1' else 0
uit, inn = collections.Counter(), collections.Counter()
for n, t in W.values():
    o = ow(t); a, b = (n[-1], n[0]) if o < 0 else (n[0], n[-1]); L = n if o >= 0 else n[::-1]
    for x in L[:-1]: uit[x] += 1
    for x in L[1:]: inn[x] += 1
    if not o:
        for x in L[1:]: uit[x] += 1
        for x in L[:-1]: inn[x] += 1
eind, begin = set(), set()
for n, t in W.values():
    if not t['highway'].endswith('_link') and t['highway'] not in ('motorway', 'trunk'): continue
    o = ow(t)
    if not o: continue
    L = n if o > 0 else n[::-1]
    if not uit[L[-1]]: eind.add(L[-1])
    if not inn[L[0]]: begin.add(L[0])
eind = {x for x in eind if x in P}; begin = {x for x in begin if x in P}
tr = Transformer.from_crs(4326, 28992, always_xy=True); ids = list(LW); mid = np.array([P.get(LW[i][0][len(LW[i][0]) // 2], (0, 0)) for i in ids]); MX = np.column_stack(tr.transform(mid[:, 0], mid[:, 1])); XY = lambda x: tr.transform(*P[x])
E_ = np.array([XY(x) for x in list(eind) + list(begin)]); KP = cKDTree(np.array([(p['x'], p['y']) for p in plek])); KE = cKDTree(E_); d1 = KP.query(MX, distance_upper_bound=6000)[0]; d2 = KE.query(MX, distance_upper_bound=1100)[0]; hw = np.array([LW[i][1] for i in ids]); goed = (d1 < 6000) & ((hw != 'service') | (d1 < 700)) | (d2 < 1100); kand = {ids[i] for i in np.nonzero(goed)[0]}; log('doodlopend', len(eind), len(begin), 'kandidaten', len(kand))
TG = {}
for w in osmium.FileProcessor(SRC + '/osm/nl.osm.pbf', osmium.osm.WAY).with_filter(osmium.filter.IdFilter(kand)): TG[w.id] = dict(w.tags)
log('kenmerken', len(TG)); NEE = ('no', 'private')
def mag(t):
    if t.get('motor_vehicle', t.get('vehicle', t.get('access'))) in NEE + ('agricultural', 'forestry') or t.get('hgv') == 'no' or t['highway'] == 'busway' or t.get('service') in ('driveway', 'parking_aisle', 'drive-through', 'emergency_access'): return False
    m = re.match(r'[\d.]+', t.get('maxweight', '') or t.get('maxheight', '')); return not (m and t.get('maxweight') and float(m.group()) < 20 or t.get('maxheight', '').replace('.', '', 1).isdigit() and float(t['maxheight']) < 4)
# lokale graaf, per punt; kosten in meters keer hoe ongeschikt de weg is
KO = {'tertiary': 1., 'tertiary_link': 1., 'unclassified': 1.15, 'residential': 1.9, 'living_street': 5., 'service': 2.2}; V = collections.defaultdict(list); TE = collections.defaultdict(list); net = set(uit) | set(inn); XYc = {}
def pt(x):
    if x not in XYc: XYc[x] = XY(x)
    return XYc[x]
for i, t in TG.items():
    if not mag(t): continue
    n = [x for x in LW[i][0] if x in P]; o = ow(t); k = KO.get(t['highway'], 2.)
    for a, b in zip(n, n[1:]):
        if a == b: continue
        l = float(np.hypot(*np.subtract(pt(a), pt(b)))) * k
        if o >= 0: V[a].append((b, l, i)); TE[b].append((a, l, i))
        if o <= 0: V[b].append((a, l, i)); TE[a].append((b, l, i))
log('lokale graaf', len(V))
def zoek(start, G, doel, mx):
    q = [(0., s) for s in start]; af = {s: 0. for s in start}; vr = {}; heapq.heapify(q)
    while q:
        c, x = heapq.heappop(q)
        if c > af[x]: continue
        if doel(x) and c > 0:
            r = set(); e = x
            while x in vr: p, i = vr[x]; r.add(i); x = p
            return e, c, r
        if c > mx: return None
        for y, l, i in G[x]:
            if c + l < af.get(y, 1e18): af[y] = c + l; vr[y] = (x, i); heapq.heappush(q, (c + l, y))
    return None
kies = set(); vz = []
for x in eind:                                                       # verzorgingsplaats: van het eind van de afrit naar het begin van een oprit
    r = zoek([x], V, lambda y: y in begin or y in net and y not in eind, 5000)
    if r: kies |= r[2]; vz.append((x, r[0], round(r[1])))
for x in begin:
    r = zoek([x], TE, lambda y: y in eind or y in net and y not in begin, 5000)
    if r: kies |= r[2]
log('door verzorgingsplaatsen en losse afritten', len(vz), 'van', len(eind), 'wegen', len(kies))
pts = list(V); KV = cKDTree(np.array([pt(x) for x in pts])); mis = []; naar = []
nk = [x for x in net if x in P]; NK = cKDTree(np.column_stack(tr.transform(*np.array([P[x] for x in nk]).T)))
for p in plek:                                                       # heen en terug, zodat eenrichtingsstraten geen val zijn
    p['net'] = float(NK.query((p['x'], p['y']))[0]); d, j = KV.query((p['x'], p['y']), k=60, distance_upper_bound=450); best = None
    if p['net'] < 90: continue
    for dd, jj in zip(d, j):
        if not np.isfinite(dd): break
        a = pts[jj]
        if best and dd > best[0] + 60: break
        if a in net: best = best or (dd, set()); continue
        h = zoek([a], TE, lambda y: y in net, 14000); t = h and zoek([a], V, lambda y: y in net, 14000)
        if not h or not t: continue
        c = dd * 2 + (h[1] + t[1]) * .06
        if best is None or c < best[0]: best = (c, h[2] | t[2])
    if not best: mis.append(p['n']); continue
    kies |= best[1]; naar.append(len(best[1])); p['lok'] = 1
log('laatste kilometers', len(naar), 'niet bereikbaar', mis, 'extra wegen', len(kies))
# rotondes altijd helemaal
rot = collections.defaultdict(list)
for i, t in TG.items():
    if t.get('junction') in ('roundabout', 'circular') and mag(t):
        for x in LW[i][0]: rot[x].append(i)
st = [x for i in kies for x in LW[i][0]] + list(net); gz = set(); bij = 0
while st:
    x = st.pop()
    for i in rot.get(x, ()):
        if i not in gz: gz.add(i); bij += i not in kies; kies.add(i); st += LW[i][0]
log('rotondes aangevuld', bij); km = sum(np.hypot(*np.diff(np.array([pt(x) for x in LW[i][0] if x in P]), axis=0).T).sum() for i in kies) / 1000; log('km', round(km))
pickle.dump(dict(W={i: ([x for x in LW[i][0] if x in P], {**TG[i], 'lokaal': TG[i]['highway'], 'highway': 'secondary'}) for i in kies}, plek=plek, tank=tank, vz=vz), open(TMP + 'lokaal.pkl', 'wb'), 4)

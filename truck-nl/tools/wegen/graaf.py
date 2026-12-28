"""Stap 1: wegennet uit OpenStreetMap. Knopen, wegen, limieten, wegnummers, bordteksten en per stuk weg de rijstroken.
Uitvoer: TMP/basis.pkl. De ligging wordt daarna in uitlijn.py op de officiële kaart gelegd."""
import pickle, re, collections, time, sys, os, shapely, numpy as np
from pyproj import Transformer
from bron import TMP
T0 = time.time(); log = lambda *a: print('%.0fs' % (time.time() - T0), *a, flush=True)
O = pickle.load(open(TMP + 'osm.pkl', 'rb')); W, P, NT = O['W'], O['P'], O['NT']; log('gelezen', len(W))
# wegen die nu door werk dicht zijn gaan open als ze een gat dichten: ze raken het net op twee plekken en een daarvan loopt anders dood
if os.path.exists(TMP + 'werk.pkl'):
    V = pickle.load(open(TMP + 'werk.pkl', 'rb')); raak = collections.Counter(x for n, _ in W.values() for x in n); rand = collections.Counter(x for n, _ in W.values() for x in (n[0], n[-1])); par = {}
    def vind(x):
        while par.setdefault(x, x) != x: par[x] = par[par[x]]; x = par[x]
        return x
    for n, _ in V['W'].values():
        for a in n[1:]: par[vind(a)] = vind(n[0])
    G = collections.defaultdict(list); erbij = 0
    for i, (n, _) in V['W'].items(): G[vind(n[0])].append(i)
    for L in G.values():
        k = {x for i in L for x in V['W'][i][0] if x in raak}
        if len(L) <= 12 and len(k) >= 2 and any(raak[x] == 1 and rand[x] == 1 for x in k):
            for i in L: n, tg = V['W'][i]; W[i] = (n, {**tg, 'highway': tg['construction'], 'access': 'yes'}); erbij += 1
    P.update(V['P']); log('door werk gesloten, in het spel open:', erbij)
if os.path.exists(TMP + 'lokaal.pkl'): V = pickle.load(open(TMP + 'lokaal.pkl', 'rb'))['W']; W.update({i: q for i, q in V.items() if i not in W}); log('extra: verzorgingsplaatsen en laatste kilometers', len(V))
CLS = dict(motorway=0, trunk=1, primary=2, secondary=3); JA = ('yes', '1', 'true'); NEE = ('no', 'private')
def getal(v, d=0):
    m = re.match(r'\s*(\d+(?:\.\d+)?)', v or ''); return float(m.group(1)) if m else d
# --- wegen kiezen ---
weg = {}
for i, (n, t) in W.items():
    if t.get('area') == 'yes' or len(n) < 2: continue
    mv = t.get('motor_vehicle') or t.get('vehicle') or t.get('access')
    if mv in NEE or t.get('motorcar') in NEE and t.get('hgv') in NEE + (None,): continue
    n = [x for k, x in enumerate(n) if x in P and (k == 0 or x != n[k - 1])]
    if len(n) < 2: continue
    h = t['highway']; link = h.endswith('_link'); ro = t.get('junction') in ('roundabout', 'circular'); ow = t.get('oneway')
    ow = -1 if ow == '-1' else 1 if ow in JA or ro and ow != 'no' or h == 'motorway' and ow != 'no' else 0
    if ow < 0: n = n[::-1]
    weg[i] = (n, t, CLS[h.replace('_link', '')], link, 1 if ow else 0, ow, ro)
xy = np.array([P[x] for x in P]); rd = np.column_stack(Transformer.from_crs(4326, 28992, always_xy=True).transform(xy[:, 0], xy[:, 1])); XY = dict(zip(P, rd.tolist())); del xy
log('naar RD')
# --- alleen Nederland (met 150 m speling) ---
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')); from common import netherlands
# de doos is de Westerscheldetunnel
nl = shapely.union(netherlands().simplify(60).buffer(150), shapely.box(40000, 374000, 48000, 384500)); shapely.prepare(nl); ids = list(weg); ln = shapely.linestrings(np.array([XY[x] for i in ids for x in weg[i][0]]), indices=np.repeat(np.arange(len(ids)), [len(weg[i][0]) for i in ids])); raak = shapely.intersects(nl, ln); bin_ = shapely.contains(nl, ln)
for i, r, c in zip(ids, raak, bin_):
    if not r: del weg[i]
    elif not c:                                                    # grensweg: doorknippen bij de grens, het langste stuk binnen telt
        n = weg[i][0]; q = shapely.contains_xy(nl, np.array([XY[x] for x in n])); best = (0, 0); a = None
        for k, v in enumerate(list(q) + [False]):
            if v and a is None: a = k
            if not v and a is not None:
                if k - a > best[1] - best[0]: best = (a, k)
                a = None
        if best[1] - best[0] < 2: del weg[i]
        else: weg[i] = (n[best[0]:best[1]],) + weg[i][1:]
ids = list(weg); log('wegen in Nederland', len(ids))
# --- kenmerken per weg ---
def klok(c):                                                       # '130 @ (19:00-06:00)' -> (130, avond?)
    for q in re.split(r';\s*(?=\d+\s*@)', c or ''):
        m = re.match(r'\s*(\d+)\s*@\s*\(?\s*(\d+):?\d*\s*-\s*(\d+)', q)
        if m: return int(m.group(1)), int(m.group(2)) >= 18
    return None
def limiet(t, cls, link):
    v = t.get('maxspeed', ''); d = int(getal(v)) if v[:1].isdigit() else dict(urban=50, rural=80, motorway=100, trunk=100).get(v.split(':')[-1], 0); k = klok(t.get('maxspeed:conditional'))
    if t.get('lokaal') and not d: d = 30 if t['lokaal'] in ('service', 'residential', 'living_street') else 60 if t.get('zone:traffic') == 'NL:rural' else 50
    if not d: d = 100 if cls == 0 else 80 if cls < 3 or t.get('zone:traffic') == 'NL:rural' else 50
    d = min(d, 130); n = 0
    if k: n, d = (k[0], d) if k[1] else (d, k[0]) if d != k[0] else (0, d)
    return d, (n if n != d else 0)
def stroken(t, ow, cls, link, om):                                 # (vooruit, terug, pijlen vooruit, pijlen terug, plaatsing, zeker?)
    T = int(getal(t.get('lanes'))); f = int(getal(t.get('lanes:forward'))); b = int(getal(t.get('lanes:backward'))); tf = t.get('turn:lanes:forward') or t.get('turn:forward'); tb = t.get('turn:lanes:backward') or t.get('turn:backward'); pl = t.get('placement') or ''
    if ow:
        tf = t.get('turn:lanes') or t.get('turn:lanes:forward') or t.get('turn') or ''; k = tf.count('|') + 1 if tf else 0; n = T or k or 0; zeker = bool(n)
        if not n: n = 1 if link or cls > 1 else 2 if cls == 0 else 1
        if k and k != n: tf = '' if abs(k - n) > 1 else tf; n = max(n, k) if tf else n
        bus = ''.join('b' if x in ('designated', 'yes') and y in ('no', '') else '.' for x, y in zip((t.get('bus:lanes') or t.get('psv:lanes') or '').split('|'), (t.get('vehicle:lanes') or t.get('access:lanes') or t.get('motor_vehicle:lanes') or '').split('|'))) if ('bus:lanes' in t or 'psv:lanes' in t) else ''
        return n, 0, tf, '', pl, zeker, bus
    kf = tf.count('|') + 1 if tf else 0; kb = tb.count('|') + 1 if tb else 0; f = f or kf; b = b or kb; zeker = bool(T or f and b)
    if T and not (f and b):
        if f: b = max(1, T - f)
        elif b: f = max(1, T - b)
        else: f = b = max(1, T // 2); zeker = T % 2 == 0
    f = f or 1; b = b or 1
    if om: f, b, tf, tb, pl = b, f, tb, tf, ''
    return f, b, (tf or ''), (tb or ''), pl, zeker, ''
# --- knopen: hoeveel wegstukken komen er samen ---
use = collections.Counter()
for i in ids:
    n = weg[i][0]
    for a, b in zip(n, n[1:]): use[a] += 1; use[b] += 1
def sleutel(i):
    n, t, c, l, o, _, ro = weg[i]; d, nn = limiet(t, c, l); ref = next((r for r in re.split(r'[;,]\s*', t.get('ref', '')) if re.match(r'^[ANS]\d+', r)), ''); return (c, l, o, d, nn, ref, t.get('name', ''), ro, 'toll:hgv' in t and t['toll:hgv'] == 'yes', t.get('hgv') in ('no', 'destination', 'delivery'), t.get('motorroad') == 'yes', 'lokaal' in t)
SL = {i: sleutel(i) for i in ids}
def bestemming(t):
    r = collections.OrderedDict()
    for k in ('destination', 'destination:forward'):
        for x in re.split(r'\s*[;|]\s*', t.get(k, '')):
            if x and x != 'none': r[x] = 1
    dr = [x for x in re.split(r'\s*[;|]\s*', t.get('destination:ref', '')) if x and x != 'none']; return '|'.join(list(r)[:6]), '|'.join(dict.fromkeys(dr[:3]))
# stukken: een weg geknipt op echte kruispunten
S = []                                                             # (knopen, wegnummer, volgorde gedraaid t.o.v. OSM?)
for i in ids:
    n = weg[i][0]; a = 0
    for k in range(1, len(n)):
        if k == len(n) - 1 or use[n[k]] != 2: S.append((n[a:k + 1], i)); a = k
log('stukken', len(S))
# stukken aan elkaar zolang er niets verandert behalve de rijstroken
eind = collections.defaultdict(list)
for k, (n, i) in enumerate(S): eind[n[0]].append((k, 0)); eind[n[-1]].append((k, 1))
gebruikt = np.zeros(len(S), bool); E = []
def door(k, kant):
    """volgend stuk aan deze kant van stuk k, als dat dezelfde weg is"""
    n, i = S[k]; x = n[-1] if kant else n[0]; L = eind[x]
    if len(L) != 2 or use[x] != 2: return None
    q = L[0] if L[1] == (k, kant) else L[1]
    if q[0] == k or gebruikt[q[0]]: return None
    j = S[q[0]][1]
    if SL[i] != SL[j]: return None
    if weg[i][4] and q[1] == kant: return None                     # tegen de rijrichting in
    bi, bj = bestemming(weg[i][1]), bestemming(weg[j][1])
    if weg[i][4] and bj[0] and bi[0] and bj != bi: return None
    return q
for k in range(len(S)):
    if gebruikt[k]: continue
    gebruikt[k] = True; ket = collections.deque([(k, 0)])
    while (q := door(ket[-1][0], 0 if ket[-1][1] else 1)) and len(ket) < 400: gebruikt[q[0]] = True; ket.append((q[0], q[1]))
    while (q := door(ket[0][0], 1 if ket[0][1] else 0)) and len(ket) < 400: gebruikt[q[0]] = True; ket.appendleft((q[0], 1 - q[1]))
    N = []; R = []
    for p, om in ket:                                              # om = 1: stuk loopt tegen de lijnrichting in
        n, i = S[p]; n = n[::-1] if om else n; R.append((len(N) - 1 if N else 0, i, om)); N += n[1:] if N else n
    E.append((N, R))
log('wegen na samenvoegen', len(E))
# --- grootste samenhangende deel ---
par = {}
def find(x):
    while par.setdefault(x, x) != x: par[x] = par[par[x]]; x = par[x]
    return x
for n, _ in E: par[find(n[0])] = find(n[-1])
c = collections.Counter(find(n[0]) for n, _ in E); groot = {k for k, v in c.items() if v > 150}; E = [e for e in E if find(e[0][0]) in groot]; log('samenhangend', len(E), c.most_common(5))
# --- wegschrijven ---
kn = {}; KN = lambda x: kn.setdefault(x, len(kn)); ed = []; vx = []; vf = []; ra = []; strs = {'': 0}; SS = lambda s: strs.setdefault(s, len(strs)); ndv = {}; wie = collections.defaultdict(list)
for e, (n, R) in enumerate(E):
    i0 = R[0][1]; key = SL[i0]; c_, l_, o_, d_, nn, ref, nm, ro, hf, hgv, mr, lk_ = key; bs = next((bestemming(weg[i][1]) for _, i, om in R if bestemming(weg[i][1])[0]), ('', '')); jr = next((weg[i][1].get('junction:ref') for _, i, _ in R if weg[i][1].get('junction:ref')), '')
    ed.append((KN(n[0]), KN(n[-1]), c_, l_, o_, d_, nn, SS(ref), SS(nm), SS(bs[0]), SS(bs[1]), SS(jr), ro | hf << 1 | hgv << 2 | mr << 3 | lk_ << 4)); base = len(vx)
    for j, x in enumerate(n): vx.append(XY[x]); ndv.setdefault(x, []).append((e, j))
    fl = np.zeros(len(n), 'i1'); la = np.zeros(len(n), 'i1')
    for q, (a, i, om) in enumerate(R):
        t = weg[i][1]; b = R[q + 1][0] if q + 1 < len(R) else len(n) - 1; br = t.get('bridge', 'no') not in ('no',); tu = t.get('tunnel', 'no') not in ('no',) or t.get('covered') == 'yes'; lay = int(getal(t.get('layer', '').lstrip('-'))) * (-1 if t.get('layer', '').startswith('-') else 1); st = stroken(t, o_, c_, l_, om)
        z = t.get('zone:traffic', ''); kom = 1 if z == 'NL:urban' else 2 if z == 'NL:rural' else 0; sf = t.get('surface', ''); ra.append((e, a, b, i, om) + st + (kom, {'yes': 1, 'no': 2}.get(t.get('lit', ''), 0), {'yes': 1, 'no': 2}.get(t.get('lane_markings', ''), 0), {'right': 1, 'both': 1, 'yes': 1}.get(t.get('shoulder', '') or t.get('shoulder:right', ''), 0), 1 if br else 2 if tu else 0, lay, {'asphalt': 1, 'concrete': 2, 'paving_stones': 3, 'sett': 3, 'bricks': 3}.get(sf.split(':')[0], 0), getal(t.get('maxheight'), 0)))
        if br or tu: fl[a:b + 1] = np.where(fl[a:b + 1] == 0, 1 if br else 2, fl[a:b + 1])
        wie[i].append((e, a, b, om))
    vf += fl.tolist()
npt = np.array([len(n) for n, _ in E]); p0 = np.r_[0, np.cumsum(npt)]
# --- punten op de weg: verkeerslichten, haaientanden, oversteken, overwegen, afritten ---
feats = []; junc = {}
def kant(tag, om): return 0 if tag not in ('forward', 'backward') else (1 if (tag == 'forward') != bool(om) else -1)
rk = [0] * len(E); 
omw = {}
for r in ra: omw.setdefault(r[0], []).append((r[1], r[2], r[4], r[3]))
for x, (_, _, t) in NT.items():
    if x not in ndv: continue
    h = t.get('highway', ''); soort = 'licht' if h == 'traffic_signals' or t.get('crossing') == 'traffic_signals' and 'traffic_signals' in t else 'geef' if h == 'give_way' else 'stop' if h == 'stop' else 'junctie' if h == 'motorway_junction' else 'oversteek' if h == 'crossing' or 'crossing' in t else 'overweg' if t.get('railway') == 'level_crossing' else 'flits' if h == 'speed_camera' else 'drempel' if 'traffic_calming' in t else ''
    if not soort: continue
    if soort == 'junctie':
        if x in kn: junc[kn[x]] = (t.get('ref', ''), t.get('name', ''))
        continue
    for e, j in ndv[x]:
        w = [q for q in omw[e] if q[0] <= j <= q[1]]; om = w[0][2] if w else 0
        if weg[w[0][3]][5] < 0: om = 1 - om
        d = kant(t.get('traffic_signals:direction') or t.get('direction') or t.get('traffic_sign:direction'), om)
        feats.append((e, j, soort, d, {k: v for k, v in t.items() if k in ('crossing', 'crossing:markings', 'crossing:island', 'maxspeed', 'traffic_calming', 'crossing:barrier', 'enforcement', 'crossing_ref', 'segregated', 'bicycle', 'button_operated')}))
log('punten op de weg', len(feats), collections.Counter(f[2] for f in feats), 'afritten', len(junc))
# --- verboden afslagen en controles ---
verb = []; ctrl = []
for i, t, M in O['R']:
    if t['type'] == 'restriction':
        r = t.get('restriction:hgv') or t.get('restriction') or ''; f = [m[1] for m in M if m[2] == 'from' and m[0] == 'w']; to = [m[1] for m in M if m[2] == 'to' and m[0] == 'w']; v = [m[1] for m in M if m[2] == 'via' and m[0] == 'n']
        if r and v and v[0] in kn and any(q in t.get('except', '') for q in ('hgv',)) is False: verb.append((kn[v[0]], [q[:1] + q[3:] for x in f for q in wie.get(x, [])], [q[:1] + q[3:] for x in to for q in wie.get(x, [])], r))
    elif t['type'] == 'enforcement': ctrl.append((t.get('enforcement', ''), t.get('maxspeed', ''), [(r_, x, (P.get(x) if tp == 'n' else None)) for tp, x, r_ in M]))
pt = Transformer.from_crs(4326, 28992, always_xy=True).transform; ctrl = [(k, v, [(r_, x, pt(*p) if p else None, [q for q in wie.get(x, [])] if not p else [(e, j) for e, j in ndv.get(x, [])]) for r_, x, p in M]) for k, v, M in ctrl]
paal = [(pt(x, y), t.get('maxspeed', ''), t.get('direction', ''), ndv.get(i, [])) for i, (x, y, t) in NT.items() if t.get('highway') == 'speed_camera']
# --- wegwerkzaamheden: de kaart toont de tijdelijke omleiding over een rijbaan; hier de gewone rijbanen (midden van het officiele asfalt, y bij x) ---
WERK = [({94903: 1, 94904: 0, 94906: 0}, (99600, 471380), [98870, 98990, 99110, 99170, 99230, 99290, 99350, 99410, 99590, 99650, 99710, 99770, 99830, 99890, 99950, 100010, 100070, 100130, 100190, 100250, 100310, 100370],
         [471338.4, 471345.0, 471351.7, 471354.6, 471361.2, 471365.2, 471369.4, 471373.5, 471384.1, 471387.3, 471390.7, 471394.1, 471397.3, 471399.0, 471403.0, 471406.7, 471410.4, 471414.1, 471417.8, 471421.7, 471425.3, 471429.0],
         [471353.4, 471360.6, 471367.8, 471371.0, 471373.0, 471376.1, 471379.1, 471382.1, 471392.8, 471396.9, 471401.0, 471405.2, 471409.3, 471414.6, 471417.8, 471421.5, 471425.2, 471428.8, 471432.5, 471436.1, 471439.7, 471443.4], (98900, 100320)),
        ({67243: 0, 94167: 1}, (145900, 429995), [145540, 145600, 145660, 145720, 145780, 145840, 145900, 145960, 146020, 146080, 146140, 146200, 146260, 146320, 146380],
         [429978.4, 429979.6, 429980.9, 429982.3, 429983.9, 429986.1, 429988.4, 429989.9, 429991.4, 429992.9, 429994.2, 429995.4, 429996.8, 429997.7, 429999.0],
         [429996.6, 429997.7, 429998.7, 429999.6, 430000.6, 430001.8, 430003.0, 430004.5, 430005.8, 430007.2, 430009.4, 430010.9, 430012.3, 430013.7, 430014.4], (145560, 146380))]
vx = np.array(vx, 'f8'); nieuw = {}
for wie_, (mx, my), qx, y0_, y1_, (xa, xb) in WERK:
    for e, k in wie_.items():
        s = slice(p0[e], p0[e + 1]); q = vx[s]; assert np.hypot(q[:, 0] - mx, q[:, 1] - my).min() < 900, 'wegnummer verschoven: WERK nakijken'
        m = (q[:, 0] > xa) & (q[:, 0] < xb); y_ = np.interp(q[:, 0], qx, y1_ if k else y0_)
        for i in np.nonzero(m)[0]: nieuw[tuple(q[i])] = (q[i, 0], y_[i])
for i in np.nonzero((vx[:, 0] > 98000) & (vx[:, 0] < 147000) & (vx[:, 1] > 429000) & (vx[:, 1] < 472000))[0]:
    v = nieuw.get(tuple(vx[i]))
    if v: vx[i] = v
log('omleidingen bij werk rechtgezet', len(nieuw))
pickle.dump(dict(ed=np.array([tuple(int(v) for v in x) for x in ed], 'i4'), p0=p0, xy=np.array(vx), f=np.array(vf, 'u1'), ra=ra, strs=list(strs), feats=feats, junc=junc, verb=verb, ctrl=ctrl, paal=paal, nkn=len(kn)), open(TMP + 'basis.pkl', 'wb'), 4)
ln = np.hypot(*np.diff(np.array(vx), axis=0).T); ln[p0[1:-1] - 1] = 0; el = np.add.reduceat(np.r_[ln, 0], p0[:-1]); A = np.array([x[2] for x in ed]); K = np.array([x[3] for x in ed])
log('klaar', len(ed), 'wegen', len(vx), 'punten', len(kn), 'knopen', {(['A', 'autoweg', 'N1', 'N2'][c], bool(k)): round(el[(A == c) & (K == k)].sum() / 1000) for c in range(4) for k in (0, 1)}, 'verboden', len(verb), 'controles', collections.Counter(c[0] for c in ctrl), 'palen', len(paal))

"""Alles uit OpenStreetMap wat het wegennet nodig heeft, in één keer: wegen met hun kenmerken, punten op die wegen en relaties."""
import osmium, pickle, sys, time, collections, os
from bron import TMP, SRC
F = SRC + '/osm/nl.osm.pbf'; T0 = time.time(); log = lambda *a: print('%.0fs' % (time.time() - T0), *a, flush=True)
SOORT = {'motorway', 'trunk', 'primary', 'secondary', 'motorway_link', 'trunk_link', 'primary_link', 'secondary_link'}
LOKAAL = {'tertiary', 'tertiary_link', 'unclassified', 'residential', 'living_street', 'service', 'busway'}
W = {}; LW = {}; nid = set()
for w in osmium.FileProcessor(F, osmium.osm.WAY).with_filter(osmium.filter.KeyFilter('highway')):
    h = w.tags['highway']
    if h in SOORT: r = [n.ref for n in w.nodes]; W[w.id] = (r, dict(w.tags)); nid.update(r)
    elif h in LOKAAL and w.tags.get('area') != 'yes' and w.tags.get('service') not in ('driveway', 'parking_aisle', 'drive-through'): r = [n.ref for n in w.nodes]; LW[w.id] = (r, h, w.tags.get('surface', '')); nid.update(r)
log('wegen', len(W), 'lokaal', len(LW), 'punten', len(nid))
P = {}; NT = {}
HK = ('highway', 'traffic_signals', 'crossing', 'enforcement', 'railway', 'traffic_calming', 'traffic_sign', 'barrier')
for n in osmium.FileProcessor(F, osmium.osm.NODE):
    i = n.id
    if i in nid: P[i] = (n.location.lon, n.location.lat)
    if n.tags and any(k in n.tags for k in HK):
        if i in nid or n.tags.get('highway') in ('speed_camera', 'traffic_signals', 'bus_stop') or 'enforcement' in n.tags: NT[i] = (n.location.lon, n.location.lat, dict(n.tags))
log('coördinaten', len(P), 'kenmerkpunten', len(NT), collections.Counter(v[2].get('highway') for v in NT.values()).most_common(12))
R = []
for r in osmium.FileProcessor(F, osmium.osm.RELATION):
    t = r.tags.get('type')
    if t in ('restriction', 'enforcement') or t == 'route' and r.tags.get('route') == 'road': R.append((r.id, dict(r.tags), [(m.type, m.ref, m.role) for m in r.members]))
log('relaties', len(R), collections.Counter(q[1]['type'] for q in R))
nx = {m[1] for q in R if q[1]['type'] == 'enforcement' for m in q[2] if m[0] == 'n'} - set(P)
for n in osmium.FileProcessor(F, osmium.osm.NODE).with_filter(osmium.filter.IdFilter(nx)): P[n.id] = (n.location.lon, n.location.lat); NT[n.id] = (n.location.lon, n.location.lat, dict(n.tags))
pickle.dump(dict(W=W, P=P, NT=NT, R=R, LW=LW), open(TMP + 'osm.pkl', 'wb'), 4); log('klaar', os.path.getsize(TMP + 'osm.pkl') / 1e6, 'MB')
C = collections.Counter(); 
for _, t in W.values(): C.update(t.keys())
print(C.most_common(90))

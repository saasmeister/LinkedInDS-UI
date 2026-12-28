"""Wegen die op dit moment door werkzaamheden dicht zijn (highway=construction): in het spel zijn ze gewoon open. Aanvulling op osm.pkl."""
import osmium, pickle, time
from bron import TMP, SRC
F = SRC + '/osm/nl.osm.pbf'; T0 = time.time(); log = lambda *a: print('%.0fs' % (time.time() - T0), *a, flush=True)
SOORT = {'motorway', 'trunk', 'primary', 'secondary', 'motorway_link', 'trunk_link', 'primary_link', 'secondary_link'}; W = {}; nid = set()
for w in osmium.FileProcessor(F, osmium.osm.WAY).with_filter(osmium.filter.TagFilter(('highway', 'construction'))):
    if w.tags.get('construction') in SOORT: r = [n.ref for n in w.nodes]; W[w.id] = (r, dict(w.tags)); nid.update(r)
log('dicht', len(W), 'punten', len(nid)); P = {}
for n in osmium.FileProcessor(F, osmium.osm.NODE).with_filter(osmium.filter.IdFilter(nid)): P[n.id] = (n.location.lon, n.location.lat)
pickle.dump(dict(W=W, P=P), open(TMP + 'werk.pkl', 'wb'), 4); log('klaar', len(P))

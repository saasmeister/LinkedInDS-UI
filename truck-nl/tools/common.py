"""Gedeelde helpers voor de kaartbouw (Overture/OSM -> spelformaat). Coördinaten: Rijksdriehoek (EPSG:28992), meters."""
import os, sys
import numpy as np, shapely, pyarrow.parquet as pq
from pyproj import Transformer
SRC = os.environ.get('MAP_SRC', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'cache'))
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'map')
_t = Transformer.from_crs(4326, 28992, always_xy=True)
def rd(geoms):
    def f(c):
        x, y = _t.transform(c[:, 0], c[:, 1]); return np.column_stack([x, y])
    return shapely.transform(geoms, f)
def load(name, columns=None, filters=None):
    return pq.read_table(os.path.join(SRC, name + '.parquet'), columns=columns, filters=filters)
def geoms(tb): return rd(shapely.from_wkb(np.array(tb['geometry'].to_pylist(), dtype=object)))
def netherlands():
    t = load('div', ['subtype', 'class', 'geometry']).to_pylist()
    return rd(np.array([shapely.union_all([shapely.from_wkb(r['geometry']) for r in t if r['subtype'] == 'country' and r['class'] == 'land'])], dtype=object))[0]

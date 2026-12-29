"""Beeldmerken als vlakke vormen, gemaakt met huid.py; maat = breedte (of hoogte) in meters. Alleen voor het demonstratiemodel; merken zijn van hun eigenaren."""
from huid import *
from shapely import affinity
from shapely.geometry import Point, LineString
from shapely.ops import unary_union
def ellips(x, y, a, b, n=20): return affinity.translate(affinity.scale(Point(0, 0).buffer(1., n), a, b), x, y)
def ringel(x, y, a, b, d): return ellips(x, y, a, b).difference(ellips(x, y, a - d, b - d))
def op_maat(g, b=None, h=None):
    x0, y0, x1, y1 = g.bounds; k = b / (x1 - x0) if b else h / (y1 - y0); return affinity.scale(affinity.translate(g, -(x0 + x1) / 2, -(y0 + y1) / 2), k, k, origin=(0, 0))
def toyota(b=.14): return op_maat(unary_union([ringel(0, 0, .5, .335, .058), ringel(0, .115, .335, .165, .05), ringel(0, -.01, .135, .325, .05)]), b)
def kia(h):
    """merknaam: vijf schuine balken"""
    return op_maat(unary_union([vh([(0, 0), (.30, 0), (.30, 1), (0, 1)]), vh([(.30, .30), (1.02, 1), (1.42, 1), (.58, .22), (.30, 0)]), vh([(.46, .36), (1.02, 0), (1.52, 0), (.70, .55)]), vh([(1.30, 0), (1.62, 0), (2.10, 1), (1.78, 1)]), vh([(1.78, 1), (2.10, 1), (2.10, 0), (1.78, 0)]), vh([(1.92, 1), (2.24, 1), (3.02, 0), (2.62, 0)]), vh([(2.70, 0), (3.02, 0), (3.02, 1), (2.70, 1)])]), h=h)
def hyundai(b=.15):
    s = affinity.skew(unary_union([sbox(-.23, -.30, -.12, .30), sbox(.12, -.30, .23, .30), sbox(-.2, -.055, .2, .055)]), 24, origin=(0, 0)); return op_maat(unary_union([ringel(0, 0, .5, .27, .045), s.intersection(ellips(0, 0, .49, .26))]), b)

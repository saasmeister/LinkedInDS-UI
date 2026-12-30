"""Kleine modelleerbibliotheek bovenop Blender (bpy 5.3). Blender-assen: +X rechts, +Y vooruit, +Z omhoog, meters.
Alle onderdelen van een model komen in 1 mesh met per vlak een materiaalnummer; de game heeft 1 shader die dat nummer leest."""
import bpy, bmesh, math, json, struct, os, sys
import numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
from huid import Q
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'); ASSETS = os.path.join(ROOT, 'public', 'assets')
NAMES = ('PAINT PAINT2 GLASS BLACK RUBBER CHROME ALU HEAD TAIL IND_L IND_R DRL PLATE INT_D INT_L CHASSIS GAUGE NAV TARP LIVERY BLUE ORANGE REFL MIRROR VCOL WHITE METAL LEATHER GRILLE REVERSE LOGO MATT GLANS LENS STOF PLAATM TRAAN SPOT PLET BORD WIT_L LEER2 STOF2').split()
for i, n in enumerate(NAMES): globals()[n] = i
PREVIEW = {PAINT: ((.02, .11, .32), .22, .2), PAINT2: ((.75, .75, .72), .3, 0), GLASS: ((.015, .02, .025), .03, .3), BLACK: ((.018, .018, .02), .55, 0), RUBBER: ((.012, .012, .012), .85, 0), CHROME: ((.85, .86, .88), .08, 1), ALU: ((.62, .63, .65), .3, 1),
  HEAD: ((.9, .92, .95), .05, .1), TAIL: ((.45, .01, .01), .15, 0), IND_L: ((.8, .25, .01), .2, 0), IND_R: ((.8, .25, .01), .2, 0), DRL: ((.95, .97, 1), .1, 0), PLATE: ((.9, .62, .02), .5, 0), INT_D: ((.03, .03, .034), .7, 0), INT_L: ((.24, .22, .2), .8, 0),
  CHASSIS: ((.035, .037, .04), .5, .3), GAUGE: ((.01, .02, .03), .2, 0), NAV: ((.02, .04, .06), .15, 0), TARP: ((.72, .72, .7), .5, 0), LIVERY: ((.85, .85, .86), .3, 0), BLUE: ((.01, .06, .6), .1, 0), ORANGE: ((.9, .3, .01), .15, 0), REFL: ((.85, .8, .3), .3, 0), MIRROR: ((.9, .9, .9), .02, 1),
  VCOL: ((.5, .5, .5), .7, 0), WHITE: ((.8, .8, .8), .4, 0), METAL: ((.3, .31, .33), .4, .9), LEATHER: ((.09, .035, .015), .5, 0), GRILLE: ((.012, .012, .014), .3, .3), REVERSE: ((.8, .8, .8), .2, 0), LOGO: ((.8, .8, .82), .1, 1), MATT: ((.08, .08, .085), .9, 0), GLANS: ((.010, .011, .013), .07, 0), LENS: ((.80, .82, .85), .10, .55), STOF: ((.5, .5, .5), .9, 0), PLAATM: ((.9, .62, .02), .5, 0), TRAAN: ((.55, .56, .58), .3, .9), SPOT: ((.85, .88, .92), .05, .2), PLET: ((.85, .45, .05), .2, 0), BORD: ((.85, .85, .83), .4, 0), WIT_L: ((.9, .92, .95), .2, 0), LEER2: ((.25, .02, .02), .5, 0), STOF2: ((.4, .02, .03), .95, 0)}
# kleurvakken van de eigen truck: elk vlak hoort bij hooguit een vak, dat de speler een eigen kleur en afwerking kan geven (bestand: tweede byte van 'm')
VAK = {k: i for i, k in enumerate('- spat velg naaf moer lat chassis tank arm schort klep bumper beugel bak dek naam band lijst hoorn rand strip kader koord vaan'.split())}

class M:
    """Mesh in opbouw."""
    def __init__(s, name):
        s.name = name; s.b = bmesh.new(); s.mat = s.b.faces.layers.int.new('m'); s.uv = s.b.loops.layers.uv.new('uv'); s.col = s.b.faces.layers.float_vector.new('c'); s.wc = s.b.faces.layers.float_vector.new('w'); s.nl = s.b.loops.layers.float_vector.new('n'); s.sl = s.b.faces.layers.int.new('s'); s.vak = 0; s.wheel = (0, 0, 0); s.nosmooth = False
    def _f(s, faces, mat, col=None):
        for f in faces: f[s.mat] = mat; f[s.col] = col or (1, 1, 1); f[s.wc] = s.wheel; f[s.sl] = s.vak
        return faces
    def _add(s, tmp, mat, mx, col=None):
        """voeg tijdelijke bmesh toe"""
        vs = {}; out = []
        for v in tmp.verts: vs[v] = s.b.verts.new(mx @ v.co)
        flip = mx.determinant() < 0
        for f in tmp.faces:
            q = [vs[v] for v in f.verts]
            if flip: q.reverse()
            try: out.append(s.b.faces.new(q))
            except ValueError: pass
        tmp.free(); return s._f(out, mat, col)
    def box(s, size, loc, mat, rot=(0, 0, 0), bevel=0., seg=2, col=None, top=None, mir=False):
        """top=(sx,sy,dx,dy): bovenkant geschaald/verschoven"""
        r = []
        if max(size) < (.12, .035, 0)[Q.fijn]: return r
        if Q.fijn < 2: bevel, seg = (0 if Q.fijn == 0 or bevel < .015 else bevel), 1
        for sg in ((1, -1) if mir else (1,)):
            t = bmesh.new(); bmesh.ops.create_cube(t, size=1.)
            for v in t.verts:
                if top and v.co.z > 0: v.co.x = v.co.x * top[0] + (top[2] / size[0] if len(top) > 2 else 0); v.co.y = v.co.y * top[1] + (top[3] / size[1] if len(top) > 3 else 0)
                v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
            if bevel: bmesh.ops.bevel(t, geom=t.edges[:], offset=min(bevel, min(size) * .49), segments=seg, profile=.5, affect='EDGES')
            mx = Matrix.Translation(loc) @ Matrix.Rotation(rot[2], 4, 'Z') @ Matrix.Rotation(rot[1], 4, 'Y') @ Matrix.Rotation(rot[0], 4, 'X')
            if sg < 0: mx = Matrix.Diagonal((-1, 1, 1, 1)) @ mx
            r += s._add(t, mat, mx, col)
        return r
    def lathe(s, prof, loc, mats, seg=32, axis='X', col=None, close=False, cap=True):
        """prof: [(r, x)], mats: 1 getal of per segment"""
        if Q.fijn < 2:
            if max(max(r for r, _ in prof) * 2, abs(prof[0][1] - prof[-1][1])) < (.13, .03)[Q.fijn]: return []
            seg = max(6, int(seg * (.34, .62)[Q.fijn])) if seg > 6 else seg
        n = len(prof); ring = []; out = []
        for r, x in prof:
            row = []
            for k in range(seg):
                a = 2 * math.pi * k / seg; c, q = math.cos(a) * r, math.sin(a) * r
                p = {'X': (x, c, q), 'Y': (c, x, q), 'Z': (c, q, x)}[axis]; row.append(s.b.verts.new((p[0] + loc[0], p[1] + loc[1], p[2] + loc[2])))
            ring.append(row)
        fl = axis != 'Y'
        for i in range(n - 1 + (1 if close else 0)):
            A, B = ring[i], ring[(i + 1) % n]; m = mats if isinstance(mats, int) else mats[i % len(mats)]
            for k in range(seg):
                q = [A[k], A[(k + 1) % seg], B[(k + 1) % seg], B[k]]
                if not fl: q.reverse()
                f = s.b.faces.new(q); s._f([f], m, col); out.append(f)
        for row, m, rev in ((ring[0], mats if isinstance(mats, int) else mats[0], True), (ring[-1], mats if isinstance(mats, int) else mats[-1], False)):
            if cap and not close and prof[0 if rev else -1][0] > 1e-4:
                q = row[:] if rev == fl else row[::-1]
                q = row[::-1] if (rev and fl) or (not rev and not fl) else row[:]
                f = s.b.faces.new(q); s._f([f], m, col); out.append(f)
        return out
    def cyl(s, r, h, loc, mat, axis='Z', seg=20, r2=None, bevel=0., col=None):
        r2 = r if r2 is None else r2
        p = [(r, -h / 2), (r2, h / 2)] if not bevel else [(r - bevel, -h / 2), (r, -h / 2 + bevel), (r2, h / 2 - bevel), (r2 - bevel, h / 2)]
        return s.lathe(p, loc, mat, seg, axis, col)
    def tube(s, pts, r, mat, seg=8, col=None, r_end=None, cap=True):
        if Q.fijn < 2 and r < (.018, .007)[Q.fijn]: return []
        if Q.fijn < 2: seg = max(4, int(seg * .6)); pts = [pts[i] for i in sorted({round(k * (len(pts) - 1) / min(len(pts) - 1, (6, 24)[Q.fijn])) for k in range(min(len(pts) - 1, (6, 24)[Q.fijn]) + 1)})]
        P = [Vector(p) for p in pts]; rows = []; up = None; n = len(P)
        for i, p in enumerate(P):
            d = (P[min(i + 1, n - 1)] - P[max(i - 1, 0)]).normalized()
            if up is None: up = d.orthogonal().normalized()
            else: up = (up - d * up.dot(d)).normalized()
            w = d.cross(up); rr = r if r_end is None else r + (r_end - r) * i / (n - 1)
            rows.append([s.b.verts.new(p + (up * math.cos(a) + w * math.sin(a)) * rr) for a in (2 * math.pi * k / seg for k in range(seg))])
        fs = []
        for A, B in zip(rows, rows[1:]):
            for k in range(seg): fs.append(s.b.faces.new([A[k], A[(k + 1) % seg], B[(k + 1) % seg], B[k]]))
        if cap: fs.append(s.b.faces.new(rows[0][::-1])); fs.append(s.b.faces.new(rows[-1]))
        return s._f(fs, mat, col)
    def grid(s, rows, mat, closed=False, col=None, flip=False, uv=None):
        """rows[i][j] = punt; mat: getal of functie(i,j). Geeft vlakken als dict (i,j)."""
        V = [[s.b.verts.new(p) for p in r] for r in rows]; out = {}; nj = len(rows[0])
        for i in range(len(rows) - 1):
            for j in range(nj if closed else nj - 1):
                k = (j + 1) % nj; q = [V[i][j], V[i][k], V[i + 1][k], V[i + 1][j]]
                if flip: q.reverse()
                if len({tuple(round(c, 5) for c in v.co) for v in q}) < 3: continue
                m = mat(i, j) if callable(mat) else mat
                if m is None: continue
                f = s.b.faces.new(q); s._f([f], m, col); out[i, j] = f
                if uv:
                    U = [uv(i, j), uv(i, j + 1), uv(i + 1, j + 1), uv(i + 1, j)]
                    if flip: U.reverse()
                    for l, u in zip(f.loops, U): l[s.uv].uv = u
        return out, V
    def poly(s, pts, mat, col=None, uv=None):
        f = s.b.faces.new([s.b.verts.new(p) for p in pts]); s._f([f], mat, col)
        if uv:
            for l, u in zip(f.loops, uv): l[s.uv].uv = u
        return f
    def quad(s, c, w, h, mat, normal='-Y', uv=True, col=None):
        x, y, z = c; W, H = w / 2, h / 2
        P = {'-Y': [(x - W, y, z - H), (x + W, y, z - H), (x + W, y, z + H), (x - W, y, z + H)], '+Y': [(x + W, y, z - H), (x - W, y, z - H), (x - W, y, z + H), (x + W, y, z + H)],
             '+X': [(x, y - W, z - H), (x, y + W, z - H), (x, y + W, z + H), (x, y - W, z + H)], '-X': [(x, y + W, z - H), (x, y - W, z - H), (x, y - W, z + H), (x, y + W, z + H)],
             '+Z': [(x - W, y - H, z), (x + W, y - H, z), (x + W, y + H, z), (x - W, y + H, z)]}[normal]
        return s.poly(P, mat, col, [(0, 0), (1, 0), (1, 1), (0, 1)] if uv else None)
    def extrude(s, prof, x0, x1, mat, col=None, axis='X'):
        """gesloten profiel [(a,b)] (y,z bij X) recht uittrekken"""
        def p(x, a, b): return (x, a, b) if axis == 'X' else (a, x, b) if axis == 'Y' else (a, b, x)
        A = [s.b.verts.new(p(x0, *q)) for q in prof]; B = [s.b.verts.new(p(x1, *q)) for q in prof]; n = len(prof); fs = [s.b.faces.new(A), s.b.faces.new(B[::-1])]
        for k in range(n): fs.append(s.b.faces.new([A[k], B[k], B[(k + 1) % n], A[(k + 1) % n]]))
        bmesh.ops.recalc_face_normals(s.b, faces=fs); return s._f(fs, mat, col)
    def inset(s, faces, th, depth, border, keep=None):
        faces = [f for f in faces if f.is_valid]
        if not faces: return
        w = faces[0][s.wc].copy(); r = bmesh.ops.inset_region(s.b, faces=faces, thickness=th, depth=depth, use_even_offset=True, use_boundary=True)
        s._f(r['faces'], border)
    def mirror(s, faces):
        """spiegel vlakken in x"""
        out = []
        for f in faces:
            vs = [s.b.verts.new((-v.co.x, v.co.y, v.co.z)) for v in reversed(f.verts)]; g = s.b.faces.new(vs); g[s.mat] = f[s.mat]; g[s.col] = f[s.col]; g[s.wc] = f[s.wc]; g[s.sl] = f[s.sl]
            for l, k in zip(g.loops, reversed(f.loops[:])): l[s.uv].uv = k[s.uv].uv
            out.append(g)
        return out
    def net(s, N):
        """driehoeken van huid.Net overnemen, met hun exacte normalen"""
        if not N.p: return
        p, n, mt, c, t = N.alles(); q, inv = np.unique(np.round(p.reshape(-1, 3), 5), axis=0, return_inverse=True); inv = inv.reshape(-1, 3); V = [s.b.verts.new(v) for v in q.tolist()]; w = s.wheel
        n, c, t, mt, vk = n.tolist(), c.tolist(), t.tolist(), mt.tolist(), N.vakken().tolist()
        for i, (a, b, d) in enumerate(inv.tolist()):
            if a == b or b == d or a == d: continue
            try: f = s.b.faces.new((V[a], V[b], V[d]))
            except ValueError: continue
            f[s.mat] = mt[i]; f[s.col] = c[i]; f[s.wc] = w; f[s.sl] = vk[i] or s.vak
            for l, nn, uv in zip(f.loops, n[i], t[i]): l[s.nl] = nn; l[s.uv].uv = uv
    def object(s, angle=38, weld=1e-4, bevel=0.):
        vrij = [v for v in s.b.verts if not any(l[s.nl].length > .5 for l in v.link_loops)]
        bmesh.ops.remove_doubles(s.b, verts=vrij, dist=weld)
        for f in s.b.faces: f.smooth = True
        me = bpy.data.meshes.new(s.name)
        for f in s.b.faces: f.material_index = f[s.mat]
        s.b.to_mesh(me)
        for i in range(len(NAMES)): me.materials.append(pmat(i))
        me.set_sharp_from_angle(angle=math.radians(angle)); o = bpy.data.objects.new(s.name, me); bpy.context.scene.collection.objects.link(o)
        w = o.modifiers.new('wn', 'WEIGHTED_NORMAL'); w.keep_sharp = True; w.weight = 60
        n = np.empty(len(me.loops) * 3, 'f4'); me.attributes['n'].data.foreach_get('vector', n); n = n.reshape(-1, 3); k = np.linalg.norm(n, axis=1) > .5
        if k.any():
            bpy.context.view_layer.update(); e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); g = e.to_mesh(); r = np.empty(len(me.loops) * 3, 'f4'); g.corner_normals.foreach_get('vector', r); r = r.reshape(-1, 3).copy(); e.to_mesh_clear(); r[k] = n[k]; o.modifiers.clear(); me.normals_split_custom_set(r.tolist())
        return o

_pm = {}
def pmat(i):
    if i not in _pm:
        m = bpy.data.materials.new(NAMES[i]); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; c, r, k = PREVIEW[i]
        b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Roughness'].default_value = r; b.inputs['Metallic'].default_value = k
        a = m.node_tree.nodes.new('ShaderNodeAttribute'); a.attribute_name = 'c'; x = m.node_tree.nodes.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs['Factor'].default_value = 1.; x.inputs[6].default_value = (*c, 1); m.node_tree.links.new(a.outputs['Color'], x.inputs[7]); m.node_tree.links.new(x.outputs[2], b.inputs['Base Color'])
        if i in (PAINT, PAINT2): b.inputs['Coat Weight'].default_value = 1.
        _pm[i] = m
    return _pm[i]
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True); _pm.clear()

_dirs = None
def _hemi(n=40):
    global _dirs
    if _dirs is None:
        g = (1 + 5 ** .5) / 2; _dirs = []
        for i in range(n): u = (i + .5) / n; r = math.sqrt(u); a = 2 * math.pi * i / g; _dirs.append((r * math.cos(a), r * math.sin(a), math.sqrt(1 - u)))
    return _dirs
def bake(objs, maxd=1.3, ground=0., strength=1., erbij=None):
    """Exporteerbare arrays per object, met omgevingsschaduw (AO) per hoekpunt. erbij: driehoeken (n * 3, 3) die wel schaduw geven, maar niet meegaan"""
    dg = bpy.context.evaluated_depsgraph_get(); data = []; VV = []; FF = []
    for o in objs:
        e = o.evaluated_get(dg); me = e.to_mesh(); me.calc_loop_triangles(); nl = len(me.loops); vi = np.empty(nl, 'i4'); me.loops.foreach_get('vertex_index', vi)
        co = np.empty(len(me.vertices) * 3, 'f4'); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); nr = np.empty(nl * 3, 'f4'); me.corner_normals.foreach_get('vector', nr); nr = nr.reshape(-1, 3)
        uv = np.empty(nl * 2, 'f4'); me.uv_layers['uv'].uv.foreach_get('vector', uv); uv = uv.reshape(-1, 2); nt = len(me.loop_triangles); tl = np.empty(nt * 3, 'i4'); me.loop_triangles.foreach_get('loops', tl); tp = np.empty(nt, 'i4'); me.loop_triangles.foreach_get('polygon_index', tp)
        np_ = len(me.polygons); mt = np.empty(np_, 'i4'); me.attributes['m'].data.foreach_get('value', mt); c = np.empty(np_ * 3, 'f4'); me.attributes['c'].data.foreach_get('vector', c); c = c.reshape(-1, 3); w = np.empty(np_ * 3, 'f4'); me.attributes['w'].data.foreach_get('vector', w); w = w.reshape(-1, 3); sl = np.zeros(np_, 'i4'); 's' in me.attributes and me.attributes['s'].data.foreach_get('value', sl)
        M4 = np.array(o.matrix_world); R = M4[:3, :3]; co = co @ R.T + M4[:3, 3]; nr = nr @ R.T
        P = tp.repeat(3); rows = np.column_stack([co[vi[tl]], nr[tl], uv[tl], c[P], mt[P], w[P], sl[P]]); VV.append(co[vi[tl]]); data.append([o.name, rows, np.array(o.location)]); e.to_mesh_clear()
    allv = np.concatenate(VV); g = 30; gv = np.array([[-g, -g, ground], [g, -g, ground], [g, g, ground], [-g, -g, ground], [g, g, ground], [-g, g, ground]]) if ground is not None else np.zeros((0, 3))
    allv = np.concatenate([allv, gv] + ([erbij] if erbij is not None else [])); bvh = BVHTree.FromPolygons(allv.tolist(), np.arange(len(allv)).reshape(-1, 3).tolist()); out = []
    for name, rows, loc in data:
        q = np.round(rows / np.array([1e-4] * 3 + [2e-2] * 3 + [1e-4] * 2 + [1e-2] * 3 + [1] + [1e-3] * 3 + [1])).astype('i8'); _, ix, inv = np.unique(q, axis=0, return_index=True, return_inverse=True); u = rows[ix]; inv = inv.ravel()
        ao = np.ones(len(u)); cache = {}
        if maxd:
            for i in range(len(u)):
                k = (*np.round(u[i, :3], 3), *np.round(u[i, 3:6], 1))
                if k in cache: ao[i] = cache[k]; continue
                best = 0.
                for sg in (1, -1):  # gebogen vlakken kunnen naar binnen wijzen: de vrije kant telt
                    n = Vector(u[i, 3:6]).normalized() * sg; p = Vector(u[i, :3]) + n * .008; t = n.orthogonal().normalized(); b = n.cross(t); h = 0.
                    for d in _hemi():
                        r = bvh.ray_cast(p, t * d[0] + b * d[1] + n * d[2], maxd)
                        if r[0] is not None: h += 1 - (r[3] / maxd) ** 1.5
                    best = max(best, 1 - strength * h / len(_hemi()))
                    if best > .8: break
                ao[i] = cache[k] = best
        out.append(dict(name=name, v=u, i=inv, ao=ao, loc=loc))
    return out
def export(path, models):
    """models: {naam: [arrays uit bake]}  ->  .json + .bin (posities 32-bit, normaal 8-bit, uv 16-bit)"""
    H = {}; B = bytearray()
    def put(a):
        o = len(B); B.extend(a.tobytes()); 
        while len(B) % 4: B.append(0)
        return o
    for mn, parts in models.items():
        H[mn] = []
        for p in parts:
            v = p['v']; loc = p['loc']; P = v[:, :3] - loc; n = len(v); three = lambda a: np.column_stack([a[:, 0], a[:, 2], -a[:, 1]])
            ny = v[:, 3:6] / np.linalg.norm(v[:, 3:6], axis=1, keepdims=True).clip(1e-6); idx = p['i'].astype('<u2' if n < 65536 else '<u4')
            lin = np.clip(v[:, 8:11], 0, 1)
            H[mn].append(dict(n=p['name'], c=n, t=len(idx), i32=int(n >= 65536), loc=[round(float(x), 4) for x in (loc[0], loc[2], -loc[1])], p=put(three(P).astype('<f4')), nr=put(np.column_stack([np.round(three(ny) * 127), np.zeros(n)]).astype('i1')),
                uv=put(np.round(np.clip(v[:, 6:8], -8, 8) * 4095).astype('<i2')), col=put(np.column_stack([np.round(np.sqrt(lin) * 255), np.round(p['ao'] * 255).clip(0, 255)]).astype('u1')),
                m=put(np.column_stack([v[:, 11], v[:, 15], np.where(v[:, 12] > 1.5, v[:, 12], 0), np.zeros(n)]).round().astype('u1')), w=put(np.column_stack([-v[:, 13], v[:, 14]]).astype('<f4')) if np.abs(v[:, 12:15]).max() > 0 else -1, ix=put(idx)))
    os.makedirs(os.path.dirname(path), exist_ok=True); open(path + '.bin', 'wb').write(bytes(B)); json.dump(H, open(path + '.json', 'w'), separators=(',', ':'))
    print('export', os.path.basename(path), {k: sum(q['t'] for q in v) // 3 for k, v in H.items()}, 'driehoeken', round(len(B) / 1e6, 2), 'MB', flush=True)

def clear_glass():
    m = pmat(GLASS); nt = m.node_tree; t = nt.nodes.new('ShaderNodeBsdfTransparent'); t.inputs[0].default_value = (.8, .87, .85, 1); nt.links.new(t.outputs[0], nt.nodes['Material Output'].inputs[0])
def render(path, cam=(8, 9, 3.2), target=(0, 1.5, 1.6), lens=50, res=(900, 560), samples=24, ground=True, sky=1., sun=4.):
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = samples; sc.cycles.use_denoising = True; sc.cycles.device = 'CPU'; sc.render.threads_mode = 'FIXED'; sc.render.threads = int(os.environ.get("THR", "4")); sc.render.resolution_x, sc.render.resolution_y = res
    if not sc.world:
        sc.world = bpy.data.worlds.new('w'); sc.world.use_nodes = True; nt = sc.world.node_tree; bg = nt.nodes['Background']; tc = nt.nodes.new('ShaderNodeTexCoord'); sp = nt.nodes.new('ShaderNodeSeparateXYZ'); rp = nt.nodes.new('ShaderNodeValToRGB'); nt.links.new(tc.outputs['Generated'], sp.inputs[0]); nt.links.new(sp.outputs['Z'], rp.inputs[0]); nt.links.new(rp.outputs[0], bg.inputs[0])
        rp.color_ramp.elements[0].position = .0; rp.color_ramp.elements[0].color = (.16, .16, .15, 1); rp.color_ramp.elements[1].position = .5; rp.color_ramp.elements[1].color = (.25, .42, .8, 1); e = rp.color_ramp.elements.new(.03); e.color = (.75, .8, .85, 1); bg.inputs[1].default_value = sky
        l = bpy.data.lights.new('sun', 'SUN'); l.energy = sun; l.angle = .02; o = bpy.data.objects.new('sun', l); o.rotation_euler = (.75, .15, .9); sc.collection.objects.link(o)
        if ground:
            me = bpy.data.meshes.new('g'); me.from_pydata([(-60, -60, 0), (60, -60, 0), (60, 60, 0), (-60, 60, 0)], [], [(0, 1, 2, 3)]); g = bpy.data.objects.new('g', me); m = bpy.data.materials.new('gm'); m.use_nodes = True; m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.12, .12, .125, 1); me.materials.append(m); sc.collection.objects.link(g)
    c = bpy.data.objects.get('cam')
    if not c: c = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(c)
    c.data.lens = lens; c.data.clip_start = .02; c.location = cam; c.rotation_euler = (Vector(target) - Vector(cam)).to_track_quat('-Z', 'Y').to_euler(); sc.camera = c; sc.render.filepath = path; sc.view_settings.view_transform = 'AgX'; bpy.ops.render.render(write_still=True)

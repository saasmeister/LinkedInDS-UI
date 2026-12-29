"""Airbag van de bestuurder als echte stof doorrekenen: opblazen, leeglopen en slap over het stuur vallen.
python airbag.py [map voor proefbeelden]   schrijft public/assets/int/airbag.bin (standen achter elkaar, int16, eenheid 1/20 mm)
Assen: vlak van het stuur = xy (y wijst van de bestuurder af), z langs de stuurkolom naar de bestuurder."""
import bpy, sys, os, math, struct, numpy as np
HIER = os.path.dirname(os.path.abspath(__file__)); UIT = os.environ.get('UIT') or os.path.join(HIER, '../../public/assets/int/airbag.bin')
HOEK, R, N = .7549, .355, 27                       # stand van de kolom, straal van de platte zak, aantal ringen
NAAF, RAND, BUIS = .021, .209, .0175               # bovenkant naaf, straal en dikte van de stuurrand
STANDEN = [(4, .010), (7, .018), (11, .028), (20, .050), (30, .16), (40, .30), (47, .46), (55, .66), (66, .95), (84, 1.45), (112, 2.2), (150, 3.2)]   # (beeld uit de berekening, seconde in het spel)

MA, BU, DR = (float(q) for q in os.environ.get('PROEF', '.15,.05,45').split(','))

def zak():
    V, F, ring = [], [], lambda i: 1 + 3 * i * (i - 1)
    for k in (1, -1):
        V.append((0, 0, NAAF + .004 + .006 * k))
        for i in range(1, N + 1):
            if k < 0 and i == N: break
            for j in range(6 * i):
                a = 2 * math.pi * j / (6 * i); r = R * i / N; V.append((math.cos(a) * r, math.sin(a) * r, NAAF + .004 + (.006 * k if i < N else 0)))
    M = ring(N + 1)                                # punten van de voorkant; de buitenste ring hoort bij allebei
    def ix(k, i, j):
        if i == 0: return 0 if k > 0 else M
        j %= 6 * i; return ring(i) + j if k > 0 or i == N else M + ring(i) + j
    for k in (1, -1):
        for i in range(1, N + 1):
            for s in range(6):
                for q in range(i):
                    a, b, c = ix(k, i, s * i + q), ix(k, i, s * i + q + 1), ix(k, i - 1, s * (i - 1) + q); F.append((a, b, c) if k > 0 else (b, a, c))
                    if q < i - 1: d = ix(k, i - 1, s * (i - 1) + q + 1); F.append((c, b, d) if k > 0 else (b, c, d))
    return np.array(V), F, M

def ding(naam, V, F):
    m = bpy.data.meshes.new(naam); m.from_pydata([tuple(v) for v in V], [], F); m.update(); o = bpy.data.objects.new(naam, m); bpy.context.scene.collection.objects.link(o); return o

def main():
    bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; S.frame_start, S.frame_end = 1, STANDEN[-1][0]; S.render.fps = 60
    S.gravity = (0, -9.81 * math.sin(HOEK), -9.81 * math.cos(HOEK)); V, F, M = zak(); o = ding('zak', V, F)
    bpy.ops.mesh.primitive_torus_add(major_radius=RAND, minor_radius=BUIS, major_segments=72, minor_segments=14); t = bpy.context.object
    bpy.ops.mesh.primitive_cylinder_add(radius=.095, depth=.05, location=(0, 0, NAAF - .027), vertices=48); h = bpy.context.object
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, .02, -.012), scale=(.40, .055, .02)); sp = bpy.context.object
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, -.10, -.016), scale=(.06, .20, .02)); s2 = bpy.context.object
    for q in (t, h, sp, s2): c = q.modifiers.new('bots', 'COLLISION'); q.collision.thickness_outer = .004; q.collision.cloth_friction = 9; q.collision.damping = .4
    g = o.vertex_groups.new(name='vast'); r = np.hypot(V[:, 0], V[:, 1]); g.add([int(i) for i in np.nonzero((np.arange(len(V)) >= M) & (r < .058))[0]], 1, 'REPLACE')
    c = o.modifiers.new('stof', 'CLOTH'); s = c.settings; s.quality = 12; s.mass = MA; s.vertex_group_mass = 'vast'; s.air_damping = 1
    s.tension_stiffness = 30; s.compression_stiffness = 12; s.shear_stiffness = 6; s.bending_stiffness = BU; s.tension_damping = s.compression_damping = 5; s.shear_damping = 4; s.bending_damping = .3
    s.use_pressure = True
    for f, p in ((1, DR), (26, DR), (34, DR * .12), (46, DR * .01), (60, 0)): s.uniform_pressure_force = p; s.keyframe_insert('uniform_pressure_force', frame=f)
    k = c.collision_settings; k.collision_quality = 4; k.distance_min = .004; k.use_self_collision = True; k.self_distance_min = .0035; k.self_friction = 6
    c.point_cache.frame_start, c.point_cache.frame_end = 1, S.frame_end; L = []; D = dict(STANDEN)
    for f in range(1, S.frame_end + 1):
        S.frame_set(f)
        if f in D:
            e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); P = np.empty(len(V) * 3, 'f4'); e.vertices.foreach_get('co', P); P = P.reshape(-1, 3); L.append(P.copy()); print(f, 'x', P[:, 0].min().round(3), P[:, 0].max().round(3), 'y', P[:, 1].min().round(3), P[:, 1].max().round(3), 'z', P[:, 2].min().round(3), P[:, 2].max().round(3), flush=True)
    # naar de assen van het spel (x, z, -y) en wegschrijven
    A = np.array(L); G = np.stack([A[..., 0], A[..., 2], -A[..., 1]], -1); I = np.array(F, 'u2')
    with open(UIT, 'wb') as b: b.write(struct.pack('<4sHHI', b'BAG1', len(V), len(L), I.size)); b.write(np.array([D[f] for f, _ in STANDEN], '<f4').tobytes()); b.write(np.round(np.clip(G * 20000, -32767, 32767)).astype('<i2').tobytes()); b.write(I.tobytes())
    print('geschreven', os.path.getsize(UIT), 'punten', len(V), 'driehoeken', len(F))
    if len(sys.argv) > 1: np.savez(os.path.join(sys.argv[1], 'zak.npz'), A=A, I=I)
if __name__ == '__main__': main()

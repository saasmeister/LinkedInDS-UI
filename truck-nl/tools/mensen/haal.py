"""Mensen en bewegingen uit de Microsoft Rocketbox-bibliotheek (MIT) lezen met Blender.

  python haal.py mens  <map bron> <uitmap> Male_Adult_07 ...      -> <uitmap>/<naam>.npz
  python haal.py loop  <map bron> <uitmap> m_walk_neutral_01 ...  -> <uitmap>/<naam>.npz
"""
import bpy, sys, glob, os, numpy as np
soort, bron, uit, *namen = sys.argv[1:]
os.makedirs(uit, exist_ok=True)

def leeg(): bpy.ops.wm.read_factory_settings(use_empty=True)
def lees(f): bpy.ops.wm.fbx_import(filepath=os.path.abspath(f))
def skelet(): return [o for o in bpy.data.objects if o.type == 'ARMATURE'][0]
def mat(m): return np.array(m, 'f8')

for n in namen:
    leeg()
    if soort == 'mens':
        lees(glob.glob(f'{bron}/Assets/Avatars/*/{n}/Export/{n}.fbx')[0]); A = skelet(); W = mat(A.matrix_world)
        B = [b.name for b in A.data.bones]; R = np.array([mat(b.matrix_local) for b in A.data.bones]); P = [B.index(b.parent.name) if b.parent else -1 for b in A.data.bones]
        o = max((x for x in bpy.data.objects if x.type == 'MESH'), key=lambda x: len(x.data.vertices)); m = o.data; m.calc_loop_triangles(); M = mat(o.matrix_world)
        co = np.empty(len(m.vertices) * 3, 'f4'); m.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
        tl = np.empty(len(m.loop_triangles) * 3, 'i4'); m.loop_triangles.foreach_get('loops', tl); tm = np.empty(len(m.loop_triangles), 'i4'); m.loop_triangles.foreach_get('material_index', tm)
        lv = np.empty(len(m.loops), 'i4'); m.loops.foreach_get('vertex_index', lv); cn = np.empty(len(m.loops) * 3, 'f4'); m.corner_normals.foreach_get('vector', cn); cn = cn.reshape(-1, 3)
        uv = np.empty(len(m.loops) * 2, 'f4'); m.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
        g = [B.index(x.name) if x.name in B else -1 for x in o.vertex_groups]; w = np.zeros((len(m.vertices), len(B)), 'f4')
        for v in m.vertices:
            for q in v.groups:
                if g[q.group] >= 0: w[v.index, g[q.group]] += q.weight
        np.savez_compressed(f'{uit}/{n}.npz', co=co, M=M, W=W, tl=tl.reshape(-1, 3), tm=tm, lv=lv, cn=cn, uv=uv, w=w, R=R, P=np.array(P), B=np.array(B), mat=np.array([x.name for x in m.materials]))
        print(n, 'punten', len(co), 'driehoeken', len(tm), 'botten', len(B), flush=True)
    else:
        lees(glob.glob(f'{bron}/Assets/Animations/*/{n}.max.fbx')[0]); A = skelet(); S = bpy.context.scene; a = A.animation_data.action; f0, f1 = map(int, a.frame_range)
        B = [b.name for b in A.data.bones if 'Nub' not in b.name]; R = np.array([mat(A.data.bones[b].matrix_local) for b in B]); PB = [A.pose.bones[b] for b in B]; F = []; W = []; H = []; h = bpy.data.objects.get('MotionExtractionHelper')
        for f in range(f0, f1 + 1): S.frame_set(f); F.append([mat(p.matrix) for p in PB]); W.append(mat(A.matrix_world)); H.append(mat(h.matrix_world) if h else np.eye(4))
        P = [B.index(A.data.bones[b].parent.name) if A.data.bones[b].parent and A.data.bones[b].parent.name in B else -1 for b in B]
        np.savez_compressed(f'{uit}/{n}.npz', B=np.array(B), P=np.array(P), R=R, F=np.array(F, 'f4'), W=np.array(W), H=np.array(H), fps=S.render.fps); print(n, 'beelden', len(F), 'fps', S.render.fps, flush=True)

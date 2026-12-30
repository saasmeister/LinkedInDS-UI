"""Exporteert alle voertuigen naar public/assets, met meerdere processen tegelijk.
python export_all.py trucks [daf_xf ...] | autos [enyaq ...] | trailers | cars | pimp | maten"""
from lib import *
import lib, sys, json, pickle, subprocess, tempfile
from concurrent.futures import ThreadPoolExecutor
TRUCKS = ['daf_xf']                                                  # modellen die in het spel zitten
def lod(obs, ratio, wratio=None):
    for o in obs:
        for a in [a for a in o.data.attributes if a.name == 'custom_normal']: o.data.attributes.remove(a)
        d = o.modifiers.new('d', 'DECIMATE'); d.ratio = (wratio or ratio) if o.name.startswith(('w', 'ax')) else ratio; o.modifiers.move(len(o.modifiers) - 1, 0)
    bpy.context.view_layer.update()
def spin(obs):
    """wielen weten hun eigen draaipunt, zodat alles in 1 mesh past"""
    for o in obs:
        if not o.name.startswith(('w', 'ax')): continue
        me = o.data; me.attributes['w'].data.foreach_set('vector', np.tile(np.array([1., o.location.y, o.location.z], 'f4'), len(me.polygons)))
def merge(parts, name='all'):
    v = []; i = []; ao = []; n = 0
    for p in parts: v.append(p['v']); i.append(p['i'] + n); ao.append(p['ao']); n += len(p['v'])
    return [dict(name=name, v=np.concatenate(v), i=np.concatenate(i), ao=np.concatenate(ao), loc=np.zeros(3))]
def snijd(obs, fijn=.22, grof=1.1):
    """lange platen opdelen, zodat ze bij een botsing kunnen kreukelen: fijn bij de achterkant en de voorkant, grof ertussen"""
    for o in obs:
        if o.name.startswith(('w', 'ax')): continue
        b = bmesh.new(); b.from_mesh(o.data); Y = [v.co.y for v in b.verts]; y0, y1 = min(Y), max(Y); ys = [y0 + fijn * i for i in range(1, 8)] + [y1 - fijn * 1.6 * i for i in range(1, 4)]; a, z = y0 + fijn * 7, y1 - fijn * 4.8; n = max(1, round((z - a) / grof)); ys += [a + (z - a) * i / n for i in range(1, n)]
        for as_, L in ((1, ys), (2, [1.75, 2.35, 2.95, 3.5]), (0, [-.75, -.25, .25, .75])):
            for q in L:
                no = Vector((0, 0, 0)); no[as_] = 1; co = no * q; G = [f for f in b.faces if (lambda e: max(e) - min(e) > .5)([v.co[as_] for v in f.verts]) and min(v.co[as_] for v in f.verts) < q - .02 and max(v.co[as_] for v in f.verts) > q + .02]
                if G: bmesh.ops.bisect_plane(b, geom=list({x for f in G for x in (*f.verts, *f.edges)}) + G, plane_co=co, plane_no=no, dist=1e-4)
        b.to_mesh(o.data); b.free()
def deel(what, k, d):
    """een model in een detailniveau: full, 0 (dichtbij) of 1 (ver)"""
    reset()
    if what == 'trucks':
        from huid import Q; from trekker import trekker
        if d == 'full': Q.fijn = 2; return bake(trekker(k, True, False))
        Q.fijn = 1 if d == 'dicht' else 0; ob = trekker(k, False); spin(ob)
        if d == '1': lod(ob, .11, .07)
        return merge(bake(ob, maxd=1.))
    if what == 'autos':   # 2 = dichtbij, 1 = op enige afstand, 0 = ver weg: elk niveau opnieuw opgebouwd, zodat naden en lampen op hun plek blijven
        from huid import Q; import autos; Q.fijn = int(d); ob = autos.ALL[k](); spin(ob); A = bake([o for o in ob if o.name != 'extra'], maxd=.8); los = [o for o in ob if o.name == 'extra']   # losse spullen van een fiets geven geen schaduw op de fiets
        return merge(A + (bake(los, .8, erbij=np.concatenate([q['v'][q['i'], :3] for q in A])) if los else []))
    if what == 'pimp':   # accessoires voor de eigen truck: buitenkant met schaduw van de truck zelf, lampen en binnenkant los
        from huid import Q; import pimp; from trekker import trekker; Q.fijn = 2; g = pimp.maten()
        if d == 'lampen': return [q for f in pimp.LAMPEN.values() for q in bake([f()], .5, None)]
        if d == 'binnen': return [q for k_ in pimp.BINNEN_ for q in bake((lambda o: o if isinstance(o, list) else [o])(pimp.VAST[k_](g)), .3, None, .6)]
        T_ = bake([o for o in trekker('daf_xf', False, False, True) if not o.name.startswith(('achter', 'kabel'))], 0); E = np.concatenate([q['v'][q['i'], :3] for q in T_]); O = [pimp.VAST[k_](g) for i, k_ in enumerate(k for k in pimp.VAST if k not in pimp.BINNEN_) if i % 2 == int(d[-1])]; return bake(O, 1., erbij=E)
    import trailers, cars
    ob = ({**trailers.ALL, **trailers.LOS} if what == 'trailers' else cars.ALL)[k](); spin(ob)
    if what == 'trailers':
        if d in ('full', '0') and k != 'berg': snijd(ob)
        if d == 'full': return bake(ob)
        if d == '0': lod([o for o in ob if k == 'berg' or o.name.startswith(('w', 'ax'))], .7, .3)
        else: lod(ob, .10, .06)
        return merge(bake(ob, maxd=1.))
    if d == '1': lod(ob, .10 if k == 'rigid' else .16)
    return merge(bake(ob, maxd=.8))
def go(what, names):
    if what == 'maten':
        from trekker import maten
        p = f'{ASSETS}/cabins.json'; c = json.load(open(p)); [c[k].update(maten(k)) for k in TRUCKS]; json.dump(c, open(p, 'w'), separators=(',', ':')); print({k: c[k]['ruit'] for k in TRUCKS}); return
    if what == 'pimp':
        import pimp; g = pimp.maten(); p = f'{ASSETS}/cabins.json'; c = json.load(open(p)); c['daf_xf']['pimp'] = {k: [[q[0], q[2], round(-q[1], 4), q[3]] for q in v] for k, v in pimp.plekken(g).items()}; json.dump(c, open(p, 'w'), separators=(',', ':')); K = ['pimp']
    elif what == 'trucks': K = names or TRUCKS
    elif what == 'autos': import autos; K = names or list(autos.ALL)
    else: import trailers, cars; K = names or list((trailers if what == 'trailers' else cars).ALL)
    J = [(k, d) for k in K for d in (['2', '1', '0'] if what == 'autos' else ['lampen', 'binnen', 'buiten0', 'buiten1'] if what == 'pimp' else ['0', '1'] if what == 'cars' or k == 'berg' else ['full', '0', '1'] + (['dicht'] if what == 'trucks' else []))]; tmp = tempfile.mkdtemp()
    def een(j):
        f = f'{tmp}/{j[0]}_{j[1]}'; r = subprocess.run([sys.executable, __file__, '_deel', what, *j, f], capture_output=True, text=True)
        if r.returncode: raise RuntimeError(f'{j}: {r.stderr[-1500:]}')
        return pickle.load(open(f, 'rb'))
    with ThreadPoolExecutor(int(os.environ.get('N', '4'))) as ex: R = dict(zip(J, ex.map(een, J)))
    if what == 'trucks':
        for k in K: export(f'{ASSETS}/t_{k}', {'full': R[k, 'full'], 'npc': R[k, 'dicht'], 'npc0': R[k, '0'], 'npc1': R[k, '1']})
    elif what == 'pimp': export(f'{ASSETS}/pimp', {'pimp': [q for d in ('lampen', 'binnen', 'buiten0', 'buiten1') for q in R['pimp', d]]})
    elif what == 'autos':   # het fijne model in een eigen bestand: dat wordt pas tijdens het spelen opgehaald
        for k in K: export(f'{ASSETS}/auto/{k}', {'mid': R[k, '1'], 'ver': R[k, '0']}); export(f'{ASSETS}/auto/{k}_f', {'dicht': R[k, '2']})
    else: export(f'{ASSETS}/{what}' + ('_' + names[0] if names else ''), {k + ('' if d == 'full' else '_' + d): v for (k, d), v in R.items()})
if __name__ == '__main__':
    if sys.argv[1] == '_deel': r = deel(*sys.argv[2:5]); pickle.dump(r, open(sys.argv[5], 'wb'))
    else: go(sys.argv[1], sys.argv[2:])

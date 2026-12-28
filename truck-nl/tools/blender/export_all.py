"""Exporteert alle voertuigen naar public/assets, met meerdere processen tegelijk.
python export_all.py trucks [daf_xf ...] | trailers | cars | maten"""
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
def deel(what, k, d):
    """een model in een detailniveau: full, 0 (dichtbij) of 1 (ver)"""
    reset()
    if what == 'trucks':
        from huid import Q; from trekker import trekker
        if d == 'full': Q.fijn = 2; return bake(trekker(k, True, False))
        Q.fijn = 0; ob = trekker(k, False); spin(ob)
        if d == '1': lod(ob, .11, .07)
        return merge(bake(ob, maxd=1.))
    import trailers, cars
    ob = (trailers if what == 'trailers' else cars).ALL[k](); spin(ob)
    if what == 'trailers':
        if d == 'full': return bake(ob)
        lod(ob, (.35 if k in ('tanker', 'low', 'container') else .5) if d == '0' else .10, .3 if d == '0' else .06); return merge(bake(ob, maxd=1.))
    if d == '1': lod(ob, .10 if k == 'rigid' else .16)
    return merge(bake(ob, maxd=.8))
def go(what, names):
    if what == 'maten':
        from trekker import maten
        p = f'{ASSETS}/cabins.json'; c = json.load(open(p)); [c[k].update(maten(k)) for k in TRUCKS]; json.dump(c, open(p, 'w'), separators=(',', ':')); print({k: c[k]['ruit'] for k in TRUCKS}); return
    if what == 'trucks': K = names or TRUCKS
    else: import trailers, cars; K = names or list((trailers if what == 'trailers' else cars).ALL)
    J = [(k, d) for k in K for d in (['0', '1'] if what == 'cars' else ['full', '0', '1'])]; tmp = tempfile.mkdtemp()
    def een(j):
        f = f'{tmp}/{j[0]}_{j[1]}'; r = subprocess.run([sys.executable, __file__, '_deel', what, *j, f], capture_output=True, text=True)
        if r.returncode: raise RuntimeError(f'{j}: {r.stderr[-1500:]}')
        return pickle.load(open(f, 'rb'))
    with ThreadPoolExecutor(int(os.environ.get('N', '4'))) as ex: R = dict(zip(J, ex.map(een, J)))
    if what == 'trucks':
        for k in K: export(f'{ASSETS}/t_{k}', {'full': R[k, 'full'], 'npc0': R[k, '0'], 'npc1': R[k, '1']})
    else: export(f'{ASSETS}/{what}' + ('_' + names[0] if names else ''), {k + ('' if d == 'full' else '_' + d): v for (k, d), v in R.items()})
if __name__ == '__main__':
    if sys.argv[1] == '_deel': r = deel(*sys.argv[2:5]); pickle.dump(r, open(sys.argv[5], 'wb'))
    else: go(sys.argv[1], sys.argv[2:])

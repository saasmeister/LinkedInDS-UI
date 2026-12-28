"""Exporteert alle voertuigen naar public/assets. python export_all.py trucks daf_xf ... | trailers | cars [namen]"""
from lib import *
import lib, truck, trailers, cars
def lod(obs, ratio, wratio=None):
    for o in obs:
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
def go(what, names):
    if what == 'trucks':
        for k in names or truck.MODELS:
            reset(); ob = truck.tractor(k); full = bake(ob)
            # verkeer: zonder interieur
            reset(); ob = truck.tractor(k); [bpy.data.objects.remove(o) for o in ob[1:3]]; ob = [ob[0]] + ob[3:]; spin(ob); lod(ob, .30, .30); n0 = merge(bake(ob, maxd=1.0))
            reset(); ob = truck.tractor(k); [bpy.data.objects.remove(o) for o in ob[1:3]]; ob = [ob[0]] + ob[3:]; spin(ob); lod(ob, .055, .06); n1 = merge(bake(ob, maxd=1.0))
            export(f'{ASSETS}/t_{k}', {'full': full, 'npc0': n0, 'npc1': n1})
        return
    src = trailers.ALL if what == 'trailers' else cars.ALL; out = {}
    for k in names or src:
        reset(); ob = src[k](); spin(ob)
        if what == 'trailers':
            out[k] = bake(ob); reset(); ob = src[k](); spin(ob); lod(ob, .35 if k in ('tanker', 'low', 'container') else .5, .3); out[k + '_0'] = merge(bake(ob, maxd=1.)); reset(); ob = src[k](); spin(ob); lod(ob, .10, .06); out[k + '_1'] = merge(bake(ob, maxd=1.))
        else:
            big = k == 'rigid'
            if big: lod(ob, .3)
            out[k + '_0'] = merge(bake(ob, maxd=.8)); reset(); ob = src[k](); spin(ob); lod(ob, .055 if big else .16); out[k + '_1'] = merge(bake(ob, maxd=.8))
    export(f'{ASSETS}/{what}' + ('_' + names[0] if names else ''), out)
if __name__ == '__main__': go(sys.argv[1], sys.argv[2:])

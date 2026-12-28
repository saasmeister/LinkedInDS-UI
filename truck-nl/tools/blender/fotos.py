"""Verkoopfoto's van de trucks (doorzichtige achtergrond) naar public/assets/foto. python fotos.py [daf_xf ...]"""
from lib import *
import lib, sys, tempfile
from PIL import Image
from huid import Q
from trekker import trekker
KLEUR = dict(daf_xf=(.02, .11, .32))
def foto(k):
    lib.PREVIEW[lib.PAINT] = (KLEUR.get(k, (.02, .11, .32)), .20, .2); reset(); Q.fijn = 2; trekker(k, True, True); clear_glass(); sc = bpy.context.scene; sc.render.film_transparent = True; sc.render.image_settings.color_mode = 'RGBA'
    # zacht studiolicht van links en rechts
    for n, loc, e, s in (('a', (-7, 9, 6.5), 900, 6), ('b', (7, 10, 4), 420, 5), ('c', (0, -5, 7), 260, 6)):
        l = bpy.data.lights.new(n, 'AREA'); l.energy = e; l.size = s; o = bpy.data.objects.new(n, l); o.location = loc; o.rotation_euler = (Vector((0, 2, 1.6)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(o)
    f = tempfile.mkdtemp() + '/f.png'; render(f, cam=(-7.4, 13.2, 2.35), target=(-.1, 1.75, 1.92), lens=58, res=(1280, 960), samples=28, ground=False, sky=.75, sun=3.2)
    im = Image.open(f).convert('RGBA'); im = im.crop(im.getchannel('A').getbbox()); s = min(624 / im.width, 428 / im.height); im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS); d = Image.new('RGBA', (640, 440)); d.paste(im, ((640 - im.width) // 2, 434 - im.height)); d.save(f'{ASSETS}/foto/{k}.webp', quality=88)
for k in sys.argv[1:] or ['daf_xf']: foto(k)

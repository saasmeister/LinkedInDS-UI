"""Pictogrammen op de knoppen van het DAF-interieur: eigen tekeningen van de gewone (ISO) symbolen, wit op zwart, 16 x 8 vakken van 128 px.
Uitvoer: public/assets/int/iconen.png. De volgorde is ICO (gebruikt door daf_in.icoon)."""
import math, os
from PIL import Image, ImageDraw, ImageFont
ICO = 'vorige aanuit streep volgende auto mistvoor dimlicht stadslicht mistachter dimmer koplamphoogte roetfilter luchtvering alarm spiegelwarm voorruit standkachel min sneeuw autotekst opruit oplijf opvoeten ventgroot ventklein handrem trailerrem stuurslot eco ecouit cirkel mapje wisser druppel ruitwis plus lampL lampO lampR lampN stoelL stoelR leesL leesR gordijn spiegelL spiegelheel spiegelR spiegelin slotdicht raamL slotopen raamR kruis telop wissel bellen scherm menuweg ruit terug telweg acc cruise limiet res uit lim'.split()
N = 512; HIER = os.path.dirname(os.path.abspath(__file__))
class Pen:
    """tekenen in -1..1, y omhoog"""
    def __init__(s): s.im = Image.new('L', (N, N)); s.d = ImageDraw.Draw(s.im); s.w = .13
    def q(s, p): return (N / 2 + p[0] * N * .46, N / 2 - p[1] * N * .46)
    def lijn(s, *P, w=None, f=255, dicht=False):
        w = (w or s.w) * N * .46; P = [s.q(p) for p in P]; P = P + P[:1] if dicht else P
        for a, b in zip(P, P[1:]): s.d.line([a, b], fill=f, width=round(w))
        for x, y in P: s.d.ellipse([x - w / 2, y - w / 2, x + w / 2, y + w / 2], fill=f)
    def vlak(s, *P, f=255): s.d.polygon([s.q(p) for p in P], fill=f)
    def boog(s, c, r, a, b, w=None, f=255, ry=None): n = max(6, int(abs(b - a) / 5)); s.lijn(*[(c[0] + r * math.cos(math.radians(a + (b - a) * i / n)), c[1] + (ry or r) * math.sin(math.radians(a + (b - a) * i / n))) for i in range(n + 1)], w=w, f=f)
    def ring(s, c, r, w=None, f=255): s.boog(c, r, 0, 360, w, f)
    def stip(s, c, r, f=255): x, y = s.q(c); r *= N * .46; s.d.ellipse([x - r, y - r, x + r, y + r], fill=f)
    def doos(s, a, b, r=.08, f=255): p, q = s.q((a[0], b[1])), s.q((b[0], a[1])); s.d.rounded_rectangle([*p, *q], r * N * .46, fill=f)
    def golf(s, a, b, n=2, h=.10, w=None):
        L = math.hypot(b[0] - a[0], b[1] - a[1]); u = ((b[0] - a[0]) / L, (b[1] - a[1]) / L); s.lijn(*[(a[0] + u[0] * L * i / 40 - u[1] * h * math.sin(i / 40 * n * 2 * math.pi), a[1] + u[1] * L * i / 40 + u[0] * h * math.sin(i / 40 * n * 2 * math.pi)) for i in range(41)], w=w)
    def pijl(s, a, b, w=None, k=.26):
        s.lijn(a, b, w=w); g = math.atan2(b[1] - a[1], b[0] - a[0]); e = (b[0] + math.cos(g) * k * .55, b[1] + math.sin(g) * k * .55); s.vlak(e, *[(b[0] + math.cos(g + o) * k * .8, b[1] + math.sin(g + o) * k * .8) for o in (2.2, -2.2)])
    def tekst(s, t, h=.7, y=0, x=0):
        f = ImageFont.truetype(LETTER, round(h * N * .62)); b = s.d.textbbox((0, 0), t, font=f); k = min(1, .96 * N / (b[2] - b[0]))
        if k < 1: f = ImageFont.truetype(LETTER, round(h * N * .62 * k)); b = s.d.textbbox((0, 0), t, font=f)
        X, Y = s.q((x, y)); s.d.text((X - (b[0] + b[2]) / 2, Y - (b[1] + b[3]) / 2), t, font=f, fill=255)
def lamp(p, sg=1, x=.12): p.boog((x * sg, 0), .52, 90, -90 if sg > 0 else 270, ry=.55); p.lijn((x * sg, .55), (x * sg, -.55))      # D-vormige koplamp
def spiegel(p, x=0, k=1): p.lijn(*[(x + k * a, b * abs(k)) for a, b in ((-.34, .62), (.30, .66), (.40, .5), (.36, -.5), (.24, -.64), (-.28, -.62), (-.38, -.48), (-.42, .48))], dicht=True)
def stoel(p, x=0): p.lijn((x - .42, .78), (x - .20, -.15), (x + .42, -.15), w=.2); p.lijn((x - .2, -.15), (x - .1, -.55), (x + .45, -.55), w=.12)
def persoon(p, x=0): p.stip((x - .1, .58), .17); p.lijn((x - .16, .26), (x - .24, -.32), (x + .30, -.32), (x + .42, -.80), w=.20)
def ventilator(p, r):
    for a in range(0, 360, 90): c, s_ = math.cos(math.radians(a)), math.sin(math.radians(a)); p.vlak(*[(c * u * r - s_ * v * r, s_ * u * r + c * v * r) for u, v in ((.08, 0), (.30, .34), (.72, .52), (.98, .28), (.80, .02), (.40, -.06))])
    p.stip((0, 0), .16 * r)
def slot(p, open_=False): p.doos((-.52, -.72), (.52, .10), .1); p.boog((0 if not open_ else .0, .12), .32, 0 if not open_ else 40, 180, w=.15); (p.lijn((-.32, .12), (-.32, .0)), None if open_ else p.lijn((.32, .12), (.32, 0))); p.stip((0, -.26), .12, 0)
def hoorn(p, y=0, neer=False): p.lijn(*[(math.cos(math.radians(a)) * .62, y + (-1 if neer else 1) * -(math.sin(math.radians(a)) * .42) + (.12 if neer else 0)) for a in range(200, 341, 10)], w=.18) if neer else (p.boog((.62, .62), .98, 190, 260, w=.17)); 
def teken(n):
    p = Pen()
    if n in ('vorige', 'volgende'): k = -1 if n == 'vorige' else 1; p.vlak((-.45 * k, .55), (.35 * k, 0), (-.45 * k, -.55)); p.lijn((.48 * k, .5), (.48 * k, -.5), w=.16)
    elif n == 'aanuit': p.boog((0, -.05), .55, 125, 415, w=.15); p.lijn((0, .15), (0, .72), w=.15)
    elif n == 'streep': p.lijn((-.5, 0), (.5, 0), w=.18)
    elif n in ('auto', 'autotekst'): p.tekst('AUTO', .62)
    elif n in ('mistvoor', 'dimlicht'):
        lamp(p, 1, .16)
        for i in range(4 if n == 'dimlicht' else 3): y = .45 - i * (.30 if n == 'dimlicht' else .42); p.lijn((-.10, y), (-.86, y - .26))
        if n == 'mistvoor': p.golf((-.52, .62), (-.52, -.78), 1.5, .10)
    elif n == 'mistachter':
        lamp(p, -1, .16)
        for y in (.42, 0, -.42): p.lijn((.10, y), (.86, y))
        p.golf((.50, .70), (.50, -.70), 1.5, .10)
    elif n == 'stadslicht':
        for k in (-1, 1):
            p.boog((.16 * k, 0), .34, 90, 90 - 180 * k, w=.12); p.lijn((.16 * k, .34), (.16 * k, -.34), w=.12)
            for a in (35, 0, -35): p.lijn((k * (.16 + .50 * math.cos(math.radians(a))), .52 * math.sin(math.radians(a))), (k * (.16 + .74 * math.cos(math.radians(a))), .78 * math.sin(math.radians(a))), w=.10)
    elif n == 'dimmer':
        p.ring((0, 0), .34)
        for a in range(0, 360, 45): c, s = math.cos(math.radians(a)), math.sin(math.radians(a)); p.lijn((c * .56, s * .56), (c * .82, s * .82))
    elif n == 'koplamphoogte': lamp(p, 1, .30); [p.lijn((.06, y), (-.40, y - .12)) for y in (.40, .05, -.30)]; p.pijl((-.72, 0), (-.72, .52), w=.10, k=.24); p.pijl((-.72, 0), (-.72, -.52), w=.10, k=.24)
    elif n == 'roetfilter':
        p.lijn((-.45, .42), (.45, .42), (.45, -.42), (-.45, -.42), dicht=True); p.lijn((-.86, 0), (-.45, 0)); p.pijl((.45, 0), (.76, 0), w=.12, k=.22)
        for i in range(-1, 2):
            for j in range(-1, 2): p.stip((i * .25, j * .23), .055)
    elif n == 'luchtvering': p.doos((-.86, -.12), (.18, .52), .05); p.lijn((.28, -.10), (.28, .36), (.60, .36), (.84, .02), (.84, -.10), dicht=True, w=.10); p.stip((-.52, -.24), .15); p.stip((.52, -.24), .15); p.lijn((-.9, -.52), (.9, -.52), w=.07); p.pijl((-.3, -.92), (-.3, -.72), w=.09, k=.16); p.pijl((.3, -.62), (.3, -.80), w=.09, k=.16)
    elif n == 'alarm': p.lijn((0, .80), (.86, -.62), (-.86, -.62), dicht=True, w=.12); p.lijn((0, .36), (.44, -.38), (-.44, -.38), dicht=True, w=.10)
    elif n == 'spiegelwarm': spiegel(p, 0, 1.15); [p.golf((x, .42), (x, -.42), 1.2, .08, w=.09) for x in (-.24, .0, .24)]
    elif n == 'voorruit': p.boog((0, -1.3), 2.0, 63, 117, w=.12); p.boog((0, -1.75), 1.45, 65, 115, w=.12); p.lijn((-.91, .47), (-.62, -.42), w=.12); p.lijn((.91, .47), (.62, -.42), w=.12); [(p.golf((x, -.72), (x, .16), 1.2, .07, w=.09), p.vlak((x - .13, .12), (x + .13, .12), (x, .36))) for x in (-.36, 0, .36)]
    elif n == 'standkachel': [(p.golf((x, -.5), (x, .38), 1.2, .10, w=.12), p.vlak((x - .16, .34), (x + .16, .34), (x, .66))) for x in (-.46, 0, .46)]; p.lijn((-.75, -.72), (.75, -.72), w=.12)
    elif n in ('min', 'plus'): p.lijn((-.5, 0), (.5, 0), w=.17); n == 'plus' and p.lijn((0, -.5), (0, .5), w=.17)
    elif n == 'sneeuw':
        for a in range(0, 180, 60): c, s = math.cos(math.radians(a + 30)), math.sin(math.radians(a + 30)); p.lijn((-c * .78, -s * .78), (c * .78, s * .78), w=.10); [p.lijn((k * c * .48, k * s * .48), (k * c * .48 + .24 * math.cos(math.radians(a + 30 + o + (180 if k < 0 else 0))), k * s * .48 + .24 * math.sin(math.radians(a + 30 + o + (180 if k < 0 else 0)))), w=.09) for k in (-1, 1) for o in (50, -50)]
    elif n == 'opruit': persoon(p, .30); p.lijn((-.78, -.45), (-.42, .62), w=.12); p.golf((-.20, .0), (-.50, .35), 1, .06, w=.09); p.pijl((-.18, -.30), (-.42, -.06), w=.10, k=.22)
    elif n == 'oplijf': persoon(p, .28); p.pijl((-.85, .10), (-.32, .10), w=.13, k=.30)
    elif n == 'opvoeten': persoon(p, .10); p.pijl((-.72, -.12), (-.30, -.62), w=.13, k=.30)
    elif n in ('ventgroot', 'ventklein'): ventilator(p, .86 if n == 'ventgroot' else .52)
    elif n in ('handrem', 'trailerrem'): p.ring((0, 0), .50, w=.11); p.boog((0, 0), .80, 145, 215, w=.11); p.boog((0, 0), .80, -35, 35, w=.11); p.tekst('P', .74) if n == 'handrem' else (p.doos((-.34, -.08), (.30, .22), .03), p.stip((-.18, -.18), .08), p.stip((.02, -.18), .08), p.lijn((.30, -.04), (.42, -.04), w=.06))
    elif n == 'stuurslot': p.ring((0, 0), .74, w=.12); p.lijn((-.70, .08), (.70, .08), w=.12); p.lijn((0, .05), (0, -.70), w=.14); p.stip((0, .04), .2)
    elif n == 'eco': p.tekst('ECO', .8)
    elif n == 'ecouit': p.tekst('ECO', .6, .32); p.tekst('OFF', .6, -.36)
    elif n == 'cirkel': p.ring((0, 0), .52, w=.14)
    elif n == 'mapje': p.lijn((-.62, .42), (-.18, .42), (-.04, .26), (.62, .26), (.62, -.48), (-.62, -.48), dicht=True)
    elif n == 'wisser': p.boog((0, -.75), 1.15, 40, 140); p.lijn((0, -.75), (.46, .30), w=.12); p.stip((0, -.75), .11)
    elif n == 'ruitwis': p.boog((0, -1.25), 1.95, 64, 116, w=.12); p.boog((0, -1.7), 1.40, 66, 114, w=.12); p.lijn((-.86, .50), (-.58, -.42), w=.12); p.lijn((.86, .50), (.58, -.42), w=.12); p.lijn((0, -.34), (.34, .40), w=.10)
    elif n == 'druppel': p.vlak(*[(.42 * math.sin(math.radians(a)) * (1 if abs(a) > 90 else math.sin(math.radians(abs(a)))), -.18 - .46 * math.cos(math.radians(180 - a))) if abs(a) > 90 else (.42 * math.sin(math.radians(a)) ** 1 * abs(math.sin(math.radians(a))) ** .6, -.18 + .95 * math.cos(math.radians(a)) ** 1.0) for a in range(-180, 181, 6)])
    elif n in ('lampL', 'lampR', 'lampO', 'lampN'):
        p.boog((0, .12), .34, -50, 230, w=.12); p.lijn((-.20, -.16), (-.18, -.42), (.18, -.42), (.20, -.16), w=.11); p.lijn((-.12, -.60), (.12, -.60), w=.10)
        for a in (40, 90, 140): c, s = math.cos(math.radians(a)), math.sin(math.radians(a)); p.lijn((c * .56, .12 + s * .56), (c * .78, .12 + s * .78), w=.09)
        if n == 'lampO': p.lijn((-.7, -.7), (.7, .7), w=.12)
        elif n == 'lampN': p.stip((.66, -.52), .24); p.stip((.76, -.44), .20, 0)
        else: k = -1 if n == 'lampL' else 1; p.pijl((.50 * k, -.52), (.72 * k, -.52), w=.10, k=.22)
    elif n in ('stoelL', 'stoelR'): stoel(p, .05 if n == 'stoelL' else -.05); [p.golf((x, -.05), (x, .52), 1, .06, w=.08) for x in (.12, .38, .64)]
    elif n in ('leesL', 'leesR'): k = 1 if n == 'leesL' else -1; p.vlak((-.25 * k, .72), (.18 * k, .84), (.30 * k, .44), (-.18 * k, .34)); [p.lijn((k * a, .24), (k * b, -.62), w=.09) for a, b in ((-.16, -.62), (.03, -.10), (.22, .42))]; p.lijn((-.8, -.8), (.8, -.8), w=.09)
    elif n == 'gordijn': p.lijn((-.7, .70), (.7, .70), w=.14); [p.lijn((-.62, y), (.62, y), w=.09) for y in (.46, .26, .06)]; p.pijl((0, -.10), (0, -.58), w=.12, k=.30)
    elif n in ('spiegelL', 'spiegelR', 'spiegelheel'):
        for k in ((-1,) if n == 'spiegelL' else (1,) if n == 'spiegelR' else (-1, 1)): spiegel(p, .46 * k if n == 'spiegelheel' else 0, k * (.62 if n == 'spiegelheel' else 1.05))
        if n != 'spiegelheel': p.tekst(n[-1], .55)
    elif n == 'spiegelin': spiegel(p, -.30, .85); p.boog((.28, -.1), .52, 80, -20, w=.11); p.vlak((.08, .54), (.38, .66), (.32, .26))
    elif n in ('slotdicht', 'slotopen'): slot(p, n == 'slotopen')
    elif n in ('raamL', 'raamR'): p.lijn((-.62, -.5), (-.62, .25), (-.30, .62), (.62, .62), (.62, -.5), dicht=True, w=.12); p.pijl((0, -.02), (0, .24), w=.10, k=.24); p.pijl((0, -.02), (0, -.28), w=.10, k=.24)
    elif n == 'kruis': [p.vlak((c * .82, s * .82), (c * .50 - s * .20, s * .50 + c * .20), (c * .50 + s * .20, s * .50 - c * .20)) for c, s in ((1, 0), (0, 1), (-1, 0), (0, -1))]; p.ring((0, 0), .20, w=.10)
    elif n == 'telop': p.boog((.72, .72), 1.15, 192, 258, w=.20); p.lijn((-.42, .50), (-.30, .28), w=.26); p.lijn((.50, -.42), (.28, -.30), w=.26)
    elif n == 'telweg': p.boog((0, -.75), .98, 48, 132, w=.20); p.lijn((-.66, -.06), (-.58, -.24), w=.28); p.lijn((.66, -.06), (.58, -.24), w=.28)
    elif n == 'wissel': p.pijl((-.55, .28), (.38, .28), w=.13, k=.32); p.pijl((.55, -.28), (-.38, -.28), w=.13, k=.32)
    elif n == 'bellen': p.doos((-.17, -.10), (.17, .72), .17); p.boog((0, .16), .42, 180, 360, w=.11); p.lijn((0, -.28), (0, -.62), w=.11); p.lijn((-.26, -.66), (.26, -.66), w=.11)
    elif n == 'scherm': p.lijn((-.70, .46), (.70, .46), (.70, -.46), (-.70, -.46), dicht=True); p.lijn((-.40, .10), (.40, .10), w=.09); p.lijn((-.40, -.14), (.14, -.14), w=.09)
    elif n == 'menuweg': [p.lijn((-.55, y), (.55, y), w=.13) for y in (.38, 0, -.38)]
    elif n == 'ruit': p.lijn((0, .68), (.68, 0), (0, -.68), (-.68, 0), dicht=True)
    elif n == 'terug': p.lijn((-.45, .32), (.22, .32), w=.13); p.boog((.22, -.02), .34, 90, -90, w=.13); p.lijn((.22, -.36), (-.30, -.36), w=.13); p.vlak((-.80, .32), (-.38, .60), (-.38, .04))
    elif n == 'acc': p.lijn((-.72, -.10), (-.60, .26), (-.12, .26), (.0, -.10), (.0, -.34), (-.72, -.34), dicht=True, w=.10); [p.lijn((.20 + i * .22, -.34 + i * .0), (.32 + i * .22, .22), w=.09) for i in range(3)]
    elif n in ('cruise', 'limiet'):
        p.boog((0, -.12), .66, -25, 205, w=.12); [p.lijn((.50 * math.cos(math.radians(a)), -.12 + .50 * math.sin(math.radians(a))), (.60 * math.cos(math.radians(a)), -.12 + .60 * math.sin(math.radians(a))), w=.08) for a in range(0, 181, 45)]; p.lijn((0, -.12), (.24, .22), w=.12); p.stip((0, -.12), .11)
        if n == 'cruise': p.vlak((.88, .74), (.52, .66), (.74, .40))
        else: p.tekst('LIM', .34, -.70)
    elif n in ('res', 'uit', 'lim'): p.tekst({'res': 'RES', 'uit': 'OFF', 'lim': 'LIM'}[n], .8)
    else: raise KeyError(n)
    return p.im
if __name__ == '__main__':
    import tempfile
    from fontTools.ttLib import TTFont
    f = TTFont(os.path.join(HIER, 'fonts/archivo-black-latin-400-normal.woff2')); f.flavor = None; LETTER = os.path.join(tempfile.mkdtemp(), 'a.ttf'); f.save(LETTER); k = 128; A = Image.new('L', (16 * k, 8 * k))
    for i, n in enumerate(ICO): A.paste(teken(n).resize((k, k), Image.LANCZOS), (i % 16 * k, i // 16 * k))
    uit = os.path.join(HIER, '../../public/assets/int'); os.makedirs(uit, exist_ok=True); A.save(os.path.join(uit, 'iconen.png'), optimize=True); print(len(ICO), 'pictogrammen', os.path.getsize(os.path.join(uit, 'iconen.png')), 'bytes')

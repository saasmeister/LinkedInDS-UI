"""Truckwasstraat: een baan met pvc-wanden waar een portaal met borstels over rails langs de stilstaande truck rijdt, en het losse
gereedschap waar mensen mee werken. Zelfde assen en dezelfde buitenschil als de garage (zie hal.py).
Maten naar gangbare truckwasportalen: wagens tot 2,9 m breed en 4,6 m hoog, portaal ruim 5,5 m hoog."""
from hal import *
WB, WH = 3.3, 5.9                                                       # halve breedte en hoogte van de baan

def wasstraat():
    m = H('was'); x0, x1 = LX - WB, LX + WB; schil(m, True); L = 2 * HL
    m.vlak('wasvloer', (x0, -HL, 0), (2 * WB, 0, 0), (0, L, 0), .45, [], [WB - .30, WB + .30]); m.blok('rooster', (.42, 26.0, .010), (LX, 0, .003), bevel=0); [m.blok('rvs', (.03, 26.0, .014), (LX + k * .225, 0, .004), bevel=0) for k in (-1, 1)]
    for k in (-1, 1):                                                    # lange wanden, betonnen voet, rail en lampen
        x = LX + k * WB; m.vlak('pvc', (x, HL if k > 0 else -HL, .12), (0, -k * L, 0), (0, 0, WH - .12), .5); m.blok('beton', (.95, L, .12), (x - k * .475, 0, .06), bevel=.008); m.ibalk('staal', (LX + k * 2.72, -HL + .4, .155), (LX + k * 2.72, HL - .4, .155), .07, .055); m.blok('rvs', (.012, L, .30), (x - k * .006, 0, .28), bevel=0); m.blok('band', (.010, L, .34), (x - k * .005, 0, 4.92), bevel=0)
        for z in (2.35, 5.45):
            for i in range(11): y = -13.6 + i * 2.72; m.blok('licht', (.09, 1.62, .11), (x - k * .055, y, z), bevel=.03, seg=2); m.blok('led', (.012, 1.52, .075), (x - k * .104, y, z), bevel=0)
        m.buis('rvs', [(x - k * .10, -HL + .3, 1.15), (x - k * .10, HL - .3, 1.15)], .024, 8); m.buis('rvs', [(x - k * .10, -HL + .3, 1.24), (x - k * .10, HL - .3, 1.24)], .017, 7); [m.blok('rvs', (.10, .03, .16), (x - k * .05, y, 1.19), bevel=0) for y in np.arange(-14.5, 15, 1.45)]
    for k in (-1, 1):                                                    # korte wanden rond de deur
        y = k * HL; m.vlak('pvc', (x1 if k < 0 else x0, y, 0), (k * 2 * WB, 0, 0), (0, 0, WH), .5, [(WB - DB, WB + DB, -1, DH)]); deurkader(m, LX - DB, LX + DB, y, DH, k)
        for q in (-1, 1): m.blok('kraan', (.12, .12, 1.1), (LX + q * (DB + .12), k * (HL - .35), .55), bevel=.02, seg=2); [m.blok('zwart', (.123, .123, .13), (LX + q * (DB + .12), k * (HL - .35), z), bevel=.018) for z in (.30, .62, .94)]
    m.vlak('pvc', (x0, HL, WH), (2 * WB, 0, 0), (0, -L, 0), .8)
    for y in (-13.0, 13.2):                                              # bogen met sproeiers voor inweken en naspoelen
        m.buis('rvs', [(x0 + .32, y, .15), (x0 + .32, y, 4.75), (x0 + .62, y, 5.05), (x1 - .62, y, 5.05), (x1 - .32, y, 4.75), (x1 - .32, y, .15)], .032, 10)
        for z in np.arange(.5, 4.7, .42): [(m.buis('rvs', [(q * (WB - .32) + LX, y, z), (q * (WB - .47) + LX, y, z)], .012, 6), m.draai('geel', [(.018, -.02), (.018, .02)], (q * (WB - .47) + LX, y, z), 8, 'X', cap=True)) for q in (-1, 1)]
        for x in np.arange(-2.4, 2.5, .48): m.buis('rvs', [(LX + x, y, 5.05), (LX + x, y, 4.92)], .012, 6); m.draai('geel', [(.018, 0), (.018, .035)], (LX + x, y, 4.89), 8, cap=True)
    m.blok('rvs', (1.9, .30, .05), (LX, -11.2, .02), bevel=0); [m.draai('geel', [(.02, 0), (.02, .03)], (LX + x, -11.2, .045), 8, cap=True) for x in np.arange(-.8, .85, .2)]   # onderkant wassen
    m.ibalk('staal', (x1 - .45, -15.2, 5.62), (x1 - .45, 15.2, 5.62), .12, .08); [m.buis('slang', [(x1 - .45, y, 5.52), (x1 - .47, y + .28, 4.9), (x1 - .43, y + .56, 4.86), (x1 - .45, y + .84, 5.52)], .026, 7) for y in np.arange(-14.6, -7.2, .92)]   # opgeschoven slangen naar het portaal
    m.blok('geel', (.10, .13, .13), (x1 - .06, 9.0, 1.45), bevel=.01); m.draai('leid', [(0, -.11), (.036, -.105), (.036, -.05), (.018, -.05), (.018, 0)], (x1 - .10, 9.0, 1.45), 14, 'X'); m.zet(blusser, x1, 10.2, .12, 90); m.blok('streep', (2 * DB, .16, .004), (LX, 7.55, .002), bevel=0)
    return m.object(38)
def was_ver(): return garage_ver('was_ver', [])
def portaal():
    """rijdend wasportaal; nulpunt op de vloer in het hart van de baan"""
    m = H('portaal'); D = 1.75
    for k in (-1, 1):
        x = k * 2.80; m.blok('licht', (.46, D, 4.95), (x, 0, 2.72), bevel=.03, seg=3); m.blok('band', (.47, D * .72, .62), (x, 0, 4.55), bevel=.02); m.blok('band', (.475, .30, 3.6), (x, D / 2 - .28, 2.3), bevel=.02); m.blok('antra', (.40, D + .10, .22), (x - k * .04, 0, .30), bevel=.03, seg=2); [m.draai('rubber', [(.05, -.04), (.10, -.04), (.10, .04), (.05, .04)], (k * 2.72, y, .245), 18, 'X', cap=True) for y in (-.72, .72)]
        for y in (-.70, -.52, .52, .70): m.buis('rvs', [(k * 2.545, y, .45), (k * 2.545, y, 4.7)], .016, 7); [m.draai('geel', [(.016, -.018), (.016, .018)], (k * 2.52, y, z), 7, 'X', cap=True) for z in np.arange(.6, 4.7, .34)]
        for z in np.arange(.55, 4.2, .52): m.blok('zwart', (.012, .16, .40), (k * 2.566, .22, z + .2), bevel=.03, seg=2)       # blaasmonden van de droger
        m.blok('zwart', (.012, .30, .42), (k * 2.567, -.24, 1.4), bevel=.01)
    m.blok('licht', (6.06, D, .62), (0, 0, 5.22), bevel=.03, seg=3); m.blok('band', (6.07, .02, .40), (0, D / 2 + .004, 5.22), bevel=0); m.blok('band', (6.07, .02, .40), (0, -D / 2 - .004, 5.22), bevel=0)
    for y in (-.40, .40): m.ibalk('staal', (-2.5, y, 4.84), (2.5, y, 4.84), .10, .07)                                            # rails waar de zijborstels aan hangen
    for x in np.arange(-2.2, 2.3, .40): [m.draai('geel', [(.016, 0), (.016, .035)], (x, y, 4.87), 7, cap=True) for y in (-.72, .72)]
    [m.draai('kraan', [(.055, 0), (.055, .05), (.045, .10), (0, .115)], (k * 2.8, D / 2 - .15, 5.53), 14) for k in (-1, 1)]; return m.object(38)
def borstel(naam, H_, r, kl='haar', kl2='haar2'):
    """ronde borstel van schijven met haren; hart langs z van 0 tot H_"""
    m = H(naam); g = np.random.default_rng(5); n = round(H_ / .085); P = 26
    for i in range(n):
        z0, z1 = i * H_ / n, (i + 1) * H_ / n; a0 = g.random() * 6.28; R_ = [r * (1.0 if j % 2 else .80) * (1 + g.normal(0, .022)) for j in range(2 * P)]; A = [a0 + math.pi * j / P for j in range(2 * P)]; hang = g.normal(0, .012); K = kl2 if i % 9 == 4 else kl
        B_ = [m.b.verts.new((math.cos(a) * q, math.sin(a) * q, z0 + .012 + hang)) for a, q in zip(A, R_)]; T_ = [m.b.verts.new((math.cos(a) * q * .985, math.sin(a) * q * .985, z1 - .006 + hang)) for a, q in zip(A, R_)]; c0 = m.b.verts.new((0, 0, z0)); c1 = m.b.verts.new((0, 0, z1)); fs = []
        for j in range(2 * P): q = (j + 1) % (2 * P); fs += [m.b.faces.new((B_[j], B_[q], T_[q], T_[j])), m.b.faces.new((T_[j], T_[q], c1)), m.b.faces.new((B_[q], B_[j], c0))]
        m._f(fs, VCOL, m.kl(K))
    return m
def zijborstel(): m = borstel('zijborstel', 4.2, .50); m.buis('rvs', [(0, 0, -.06), (0, 0, 4.66)], .045, 12); m.blok('antra', (.42, .62, .24), (0, 0, 4.72), bevel=.03, seg=2); m.blok('antra', (.30, .30, .34), (0, 0, 4.42), bevel=.03, seg=2); return m.object(24)
def dakborstel():
    """liggende borstel, hart langs x"""
    m = borstel('dakborstel', 2.70, .46); m.buis('rvs', [(0, 0, -.35), (0, 0, 3.05)], .045, 12); K = Matrix.Translation((-1.35, 0, 0)) @ Matrix.Rotation(math.pi / 2, 4, 'Y')
    for v in m.b.verts: v.co = K @ v.co
    return m.object(24)
def dakarm():
    """armen waar de liggende borstel in hangt; beweegt mee op en neer"""
    m = H('dakarm')
    for k in (-1, 1): m.blok('antra', (.12, .34, .46), (k * 1.80, 0, 0), bevel=.03, seg=2); m.staaf('licht', (k * 1.80, -.02, .1), (k * 1.80, -.56, 1.25), .10, .16, .02); m.blok('licht', (.16, .20, .60), (k * 1.86, -.62, 1.45), bevel=.02)
    return m.object(38)
def droogbalk():
    """blaasbalk die over het dak gaat"""
    m = H('droogbalk'); m.blok('licht', (3.9, .46, .34), (0, 0, .20), bevel=.05, seg=3); m.blok('zwart', (3.5, .05, .02), (0, 0, .024), bevel=0); [m.draai('antra', [(.17, 0), (.17, .30), (.12, .34)], (x, 0, .36), 18, cap=True) for x in (-1.1, 0, 1.1)]; m.blok('band', (3.92, .30, .10), (0, 0, .27), bevel=.01); return m.object(38)
def seinlamp():
    """rood en groen licht dat zegt of je mag rijden: kleurvak 1 is rood, 2 is groen"""
    m = H('sein'); m.blok('zwart', (.26, .12, .52), (0, 0, 0), bevel=.03, seg=2)
    for z, k in ((.125, 'sein1'), (-.125, 'sein2')): m.draai(k, [(.085, .062), (.080, .070), (.045, .078), (0, .080)], (0, 0, z), 20, 'Y'); m.draai('zwart', [(.092, .055), (.108, .055), (.108, .150), (.102, .150), (.090, .070)], (0, 0, z), 20, 'Y')
    return m.object(38)

# ---------- gereedschap in de hand; nulpunt = waar je het vasthoudt ----------
def looplamp(): m = H('looplamp'); m.blok('oranje2', (.030, .034, .16), (0, 0, -.04), bevel=.010, seg=2); m.blok('led', (.024, .006, .13), (0, .021, .115), bevel=0); m.blok('zwart', (.032, .030, .17), (0, 0, .115), bevel=.008); return m.object(38)
def slagmoer():
    """luchtmoersleutel; greep langs z, bek naar +y"""
    m = H('slagmoer'); m.blok('zwart', (.042, .060, .15), (0, -.01, -.05), (.12, 0, 0), .016, 2); m.draai('rood', [(.030, -.09), (.045, -.07), (.048, .05), (.036, .09), (.022, .11)], (0, 0, .065), 16, 'Y', cap=True); m.draai('rvs', [(.013, .10), (.013, .15)], (0, 0, .065), 10, 'Y'); m.draai('staal', [(.024, .14), (.026, .15), (.026, .21), (.018, .21)], (0, 0, .065), 14, 'Y', cap=True); return m.object(38)
def klembord(): m = H('klembord'); m.blok('blad', (.23, .006, .32), (0, 0, 0), bevel=.002); m.blok('papier', (.21, .002, .285), (0, .005, -.01), bevel=0); m.blok('rvs', (.10, .014, .03), (0, .006, .145), bevel=.004); return m.object(38)
def vulpistool():
    """grote dieselvulpistool; tuit naar +y"""
    m = H('vulpistool'); m.blok('zwart', (.048, .20, .058), (0, -.02, .02), (.10, 0, 0), .018, 2); m.buis('rvs', [(0, .07, .03), (0, .13, .035), (0, .20, .015), (0, .29, -.045)], .0155, 12); m.draai('zwart', [(.032, -.02), (.036, .0), (.036, .05), (.028, .07)], (0, .04, .028), 16, 'Y', cap=True); m.buis('staal', [(0, .05, -.01), (0, .02, -.075), (0, -.08, -.085), (0, -.115, -.03)], .006, 6); m.buis('staal', [(0, .04, -.005), (0, -.02, -.045), (0, -.085, -.050)], .007, 6); m.draai('staal', [(.022, -.16), (.024, -.12)], (0, .0, .0), 12, 'Y', cap=True); return m.object(38)

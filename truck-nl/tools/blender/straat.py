"""Straatspullen: paaltjes, fietsnietjes, banken, prullenbakken, kasten, bushokje, speeltoestellen en kliko's.
Vormen en maten naar gangbare Nederlandse modellen. x = rechts, y = voorkant, z = omhoog; het nulpunt ligt op de grond.

  python straat.py                          maakt public/map/straat.bin (het spel zet de modellen op hun plek, zie src/straat.js)
  python straat.py kijk <uit.png> [naam]…   rendert een overzicht"""
from lib import *
import sys, json, struct

# kleur: (soort oppervlak in solidMat, kleurvak dat per plek een eigen kleur krijgt, vaste kleur 0-255)
# soort 32 = hout met de nerf langs x, 33 = langs y, 21 = staand hout, 99 = glas
KL = dict(lak=(16, 1, None), lak2=(16, 2, None), hout=(32, 3, None), houty=(33, 3, None), staand=(21, 3, None), plastic=(22, 1, None), deksel=(22, 2, None),
  staal=(1, 0, (176, 182, 186)), rvs=(1, 0, (216, 218, 220)), zwart=(16, 0, (44, 46, 48)), antra=(16, 0, (72, 76, 80)), wit=(16, 0, (236, 236, 232)), rood=(16, 0, (206, 28, 34)), geel=(16, 0, (248, 196, 34)), blauw=(16, 0, (26, 84, 158)), groen=(16, 0, (44, 122, 76)),
  oranje=(16, 0, (240, 108, 26)), band=(10, 0, (238, 238, 232)), bandr=(10, 0, (204, 26, 30)), beton=(0, 0, (184, 181, 174)), rubber=(17, 0, (54, 55, 57)), aarde=(8, 0, (120, 104, 84)), lamp=(2, 0, (255, 248, 232)), glas=(99, 0, (196, 214, 210)), scherm=(3, 0, (30, 40, 46)), papier=(16, 0, (240, 240, 236)), traan=(1, 0, (150, 154, 156)))
PROEF = {1: (96, 102, 106), 2: (150, 62, 40), 3: (188, 152, 112)}                  # kleuren van de vakken in een overzicht

class St(M):
    """model in opbouw: elk onderdeel krijgt een kleurnaam uit KL; f = lichter of donkerder"""
    def kl(s, naam, f=1.):
        soort, vak, c = KL[naam]; s.vak = soort + 100 * vak; return tuple((min(255, v * f) / 255) ** 2 for v in (c or PROEF[vak]))
    def blok(s, kl, size, loc, rot=(0, 0, 0), bevel=.004, seg=1, f=1., **k): return s.box(size, loc, VCOL, rot, bevel, seg, col=s.kl(kl, f), **k)
    def draai(s, kl, prof, loc=(0, 0, 0), seg=14, axis='Z', cap=False, f=1.): return s.lathe(prof, loc, VCOL, seg, axis, s.kl(kl, f), cap=cap)
    def buis(s, kl, pts, r, seg=8, cap=True, f=1.): return s.tube(pts, r, VCOL, seg, s.kl(kl, f), cap=cap)
    def staaf(s, kl, a, b, w, d, bevel=.004, f=1.):
        """balk van a naar b in het y-z-vlak; w = breedte in x, d = dikte"""
        y, z = b[1] - a[1], b[2] - a[2]; return s.blok(kl, (w, d, math.hypot(y, z)), [(p + q) / 2 for p, q in zip(a, b)], (-math.atan2(y, z), 0, 0), bevel, f=f)
    def plaat(s, kl, prof, x0, x1, f=1., axis='X'): return s.extrude(prof, x0, x1, VCOL, s.kl(kl, f), axis)

def bocht(y0, z0, y1, r, n=5):
    """omgekeerde U van (y0, 0) via hoogte z0 naar (y1, 0) met ronde hoeken"""
    P = [(0, y0, -.12)]; s = 1 if y1 > y0 else -1
    for i in range(n + 1): a = math.pi / 2 * i / n; P.append((0, y0 + s * r * (1 - math.cos(a)), z0 - r + r * math.sin(a)))
    for i in range(n + 1): a = math.pi / 2 * i / n; P.append((0, y1 - s * r * (1 - math.sin(a)), z0 - r + r * math.cos(a)))
    return P + [(0, y1, -.12)]

# ---------- paaltjes ----------
def paal(naam, banden):
    """ronde stalen paal van 9 cm met een schroefkop"""
    m = St(naam); r = .045; H = [(0, .28, 'lak'), (.28, .44, 'band'), (.44, .60, 'lak'), (.60, .76, 'band'), (.76, .93, 'lak')] if banden else [(0, .72, 'lak'), (.72, .80, 'band'), (.80, .93, 'lak')]
    m.draai('lak', [(.092, -.02), (.092, .010), (r, .018)]); [m.draai(k, [(r + .0008 * (k == 'band'), a), (r + .0008 * (k == 'band'), b)]) for a, b, k in H]
    m.draai('lak', [(r, .93), (.0475, .934), (.0475, .965), (.044, .976), (.030, .984), (0, .987)]); return m.object(40)
def paal_kegel():
    m = St('kegel'); m.draai('lak', [(.080, -.05), (.080, .02), (.062, .80), (.062, .835), (.068, .842), (.068, .862), (.060, .870)]); m.draai('band', [(.0672, .60), (.0644, .72)]); m.draai('lak', [(.060, .870), (.056, .905), (.044, .935), (.024, .953), (0, .958)]); return m.object(40)
def paal_rvs():
    m = St('rvs'); r = .057; [m.draai(k, P) for k, P in (('rvs', [(.10, -.02), (.10, .008), (r, .012), (r, .70)]), ('bandr', [(r + .001, .70), (r + .001, .735)]), ('rvs', [(r, .735), (r, .775)]), ('bandr', [(r + .001, .775), (r + .001, .81)]), ('rvs', [(r, .81), (r, .892), (.052, .90), (0, .902)]))]; return m.object(40)
def paal_hout():
    """hardhouten paal met diamantkop"""
    m = St('hout'); w = .145; m.blok('staand', (w, w, 1.0), (0, 0, .36), bevel=.007); m.blok('staand', (w * .90, w * .90, .024), (0, 0, .868), bevel=0, f=.8)
    P = [(x * w / 2, y * w / 2, .878) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; Z = [(x, y, .894) for x, y, _ in P]; c = m.kl('staand')
    for i in range(4): j = (i + 1) % 4; m.poly([P[i], P[j], Z[j], Z[i]], VCOL, c); m.poly([Z[i], Z[j], (0, 0, .955)], VCOL, c)
    for s, k in ((1, 'band'), (-1, 'bandr')): m.blok(k, (.05, .006, .09), (0, s * (w / 2 + .002), .76), bevel=.001)
    return m.object(30)
def paal_adam():
    """gietijzeren paal met drie kruisen, zoals in Amsterdam"""
    m = St('adam'); m.draai('lak', [(.108, -.05), (.108, .045), (.092, .065), (.086, .10), (.078, .70), (.090, .712), (.092, .735), (.080, .752), (.074, .98), (.084, .992), (.085, 1.012), (.072, 1.030), (.060, 1.066), (.038, 1.092), (0, 1.102)], seg=16)
    for s in (1, -1):
        for i in range(3):
            for q in (1, -1): m.blok('lak', (.012, .010, .060), (0, s * .078, .80 + i * .066), (0, q * .80, 0), bevel=0, f=1.12)
    return m.object(40)
def bolder():
    m = St('bolder'); m.draai('lak', [(.17, -.05), (.17, .025), (.115, .045), (.098, .10), (.098, .24), (.125, .285), (.158, .31), (.158, .345), (.125, .385), (.06, .402), (0, .405)], seg=16); return m.object(40)

# ---------- fietsen neerzetten ----------
def nietje():
    m = St('nietje'); m.buis('staal', bocht(-.42, .80, .42, .11), .024, 8, cap=False); [m.draai('staal', [(.062, -.02), (.062, .006), (.026, .010)], (0, y, 0), 10) for y in (-.42, .42)]; return m.object(50)
def klemrek():
    """beugel om het voorwiel in te zetten, laag aan de grond"""
    m = St('klem')
    for x in (-.036, .036): m.buis('staal', [(x, -.30, -.02), (x, -.29, .10), (x, -.20, .34), (x, -.12, .40), (x, -.02, .40), (x, .08, .33), (x, .24, .10), (x, .27, -.02)], .009, 6, cap=False)
    m.blok('staal', (.50, .040, .008), (0, -.28, .012), bevel=0); m.blok('staal', (.50, .040, .008), (0, .25, .012), bevel=0); return m.object(50)
def kluis():
    """fietskluis"""
    m = St('kluis'); m.blok('antra', (.80, 1.90, .10), (0, 0, .03), bevel=0); m.plaat('lak', [(-.95, .08), (.95, .08), (.95, 1.16), (.80, 1.30), (-.80, 1.30), (-.95, 1.16)], -.40, .40); m.blok('lak', (.70, .014, .98), (0, .955, .60), bevel=.006, f=1.06); m.draai('staal', [(.022, 0), (.022, .02), (0, .024)], (.27, .962, .66), 8, 'Y'); return m.object(30)

# ---------- zitten ----------
def latten(m, P, L, w, d, kl='hout', var=(1, .94, 1.05, .98, .91, 1.03, .96)):
    """planken langs x: P = [(y, z, helling)]"""
    for i, (y, z, a) in enumerate(P): m.blok(kl, (L, w, d), (0, y, z), (a, 0, 0), .006, f=var[i % len(var)])
def bank_leuning():
    """houten bank met rugleuning op gietijzeren poten"""
    m = St('bankl'); L = 1.80; latten(m, [(.255, .428, -.30), (.190, .441, -.08), (.120, .443, .02), (.050, .440, .06), (-.020, .434, .10), (-.090, .425, .16)], L, .058, .032); latten(m, [(-.166, .470, 1.05), (-.196, .540, 1.22), (-.220, .612, 1.26), (-.243, .684, 1.28), (-.266, .756, 1.24), (-.300, .822, 1.02)], L, .060, .030)
    for x in (-.66, .66):
        for a, b, d in (((x, .215, .415), (x, -.110, .412), .040), ((x, .160, .415), (x, .235, -.02), .046), ((x, -.090, .420), (x, -.305, -.02), .050), ((x, -.110, .405), (x, -.196, .475), .050), ((x, -.196, .470), (x, -.300, .800), .036)): m.staaf('antra', a, b, .052, d, .008)
        for y in (.238, -.308): m.blok('antra', (.070, .090, .014), (x, y, .007), bevel=.004)
    return m.object(35)
def bank_beton():
    """zware bank langs fietspad en dijk: betonnen voeten met hardhouten balken"""
    m = St('bankb'); L = 2.0; latten(m, [(.205, .452, 0), (.065, .450, .02), (-.075, .444, .06)], L, .128, .050); latten(m, [(-.214, .610, 1.32), (-.250, .770, 1.32)], L, .135, .044)
    for x in (-.68, .68): m.plaat('beton', [(.24, -.05), (.24, .10), (.20, .16), (.26, .425), (-.13, .418), (-.245, .86), (-.33, .86), (-.21, .36), (-.19, .16), (-.26, .10), (-.26, -.05)], x - .055, x + .055)
    return m.object(30)
def bank_plat():
    """bank zonder leuning op betonnen blokken"""
    m = St('bankp'); L = 2.2; latten(m, [(-.225 + i * .075, .445, 0) for i in range(7)], L, .062, .062)
    for x in (-.72, .72): m.blok('beton', (.34, .42, .46), (x, 0, .18), bevel=.012)
    for x in (-.95, 0, .95): m.blok('staal', (.05, .50, .010), (x, 0, .409), bevel=0)
    return m.object(30)
def picknick():
    m = St('picknick'); L = 1.80; latten(m, [(-.325 + i * .130, .745, 0) for i in range(6)], L, .120, .040); [latten(m, [(s * .640, .440, 0), (s * .770, .440, 0)], L, .120, .040, var=(.95, 1.04)) for s in (1, -1)]
    for x in (-.62, .62):
        m.blok('houty', (.045, 1.66, .090), (x, 0, .375), bevel=.005, f=.9); m.blok('houty', (.045, .70, .070), (x, 0, .690), bevel=.005, f=.9)
        for s in (1, -1): m.staaf('staand', (x + .046, s * .290, .720), (x + .046, s * .600, -.03), .045, .090, .005, .95)
    return m.object(30)

# ---------- afval ----------
def bak_kap():
    """afvalbak met kap aan een paal (50 liter)"""
    m = St('bakk'); m.blok('staal', (.060, .035, 1.30), (0, -.175, .60), bevel=.004); m.blok('lak', (.400, .300, .600), (0, 0, .820), bevel=.035, seg=2); m.blok('lak', (.412, .312, .175), (0, 0, 1.170), bevel=.055, seg=3); m.blok('zwart', (.330, .020, .115), (0, .1475, 1.075), bevel=.006); m.blok('lak', (.350, .030, .022), (0, .162, 1.142), (.35, 0, 0), .006); m.blok('lak', (.350, .008, .440), (0, .152, .775), bevel=.004, f=1.07); m.draai('staal', [(.014, 0), (.014, .010), (0, .012)], (.140, .156, .930), 8, 'Y'); return m.object(38)
def bak_zuil():
    """staande afvalbak met dak en open mond aan twee kanten"""
    m = St('bakz'); m.blok('antra', (.44, .36, .05), (0, 0, .02), bevel=0)
    for s in (1, -1): m.blok('antra', (.032, .42, 1.20), (s * .235, 0, .64), bevel=.010)
    m.blok('lak', (.44, .37, .84), (0, 0, .47), bevel=.006); m.blok('zwart', (.42, .30, .24), (0, 0, 1.00), bevel=0); m.blok('lak', (.44, .43, .035), (0, 0, 1.145), bevel=.010); m.blok('lak', (.44, .034, .035), (0, .19, .895), bevel=.008); m.blok('lak', (.44, .034, .035), (0, -.19, .895), bevel=.008)
    for i in range(3):
        for s in (1, -1): m.blok('lak', (.110, .010, .72), (-.140 + i * .140, s * .186, .455), bevel=.004, f=1.09)
    return m.object(35)
def bak_rond():
    """ronde bak met een dop, voor oude centra"""
    m = St('bakr'); m.draai('lak', [(.19, -.02), (.19, .03), (.17, .05), (.17, .09), (.235, .12), (.245, .16), (.245, .74), (.255, .75), (.255, .79), (.24, .80)], seg=18); m.draai('zwart', [(.215, .80), (.215, .93)], seg=18); [m.blok('lak', (.055, .055, .15), (math.cos(a) * .215, math.sin(a) * .215, .865), (0, 0, a), .006) for a in (.785, 2.356, 3.927, 5.498)]; m.draai('lak', [(.255, .925), (.258, .955), (.225, 1.00), (.150, 1.045), (.060, 1.068), (.030, 1.074), (.030, 1.095), (0, 1.102)], seg=18); return m.object(40)
def ondergronds():
    """inwerpzuil van een ondergrondse container"""
    m = St('onder'); m.blok('lak', (.66, .62, .06), (0, 0, .045), bevel=0)
    m.plaat('lak', [(.30, .07), (.30, 1.00), (.20, 1.17), (-.26, 1.27), (-.30, 1.24), (-.30, .07)], -.32, .32); m.blok('zwart', (.48, .06, .30), (0, .27, .955), (.0, 0, 0), .004); m.draai('rvs', [(.155, -.225), (.155, .225)], (0, .175, .955), 18, 'X', cap=True); m.buis('zwart', [(-.13, .325, 1.00), (-.12, .365, 1.01), (.12, .365, 1.01), (.13, .325, 1.00)], .011, 6); m.blok('lak2', (.46, .008, .30), (0, .3025, .56), bevel=.003); m.blok('lak', (.50, .010, .34), (0, -.3035, .50), bevel=.004, f=1.06); return m.object(35)
def onderplaat():
    """loopplaat waar de inwerpzuil op staat"""
    m = St('plaat'); m.blok('staal', (1.90, 1.90, .05), (0, 0, -.010), bevel=0); m.blok('traan', (1.78, 1.78, .010), (0, 0, .018), bevel=.003); m.blok('zwart', (.010, 1.78, .002), (0, 0, .024), bevel=0); return m.object(35)
def kliko():
    """minicontainer van 240 liter: 58 breed, 74 diep, 107 hoog; de handgreep zit achter, aan de kant van de wielen"""
    m = St('kliko'); W, D = .500, .600
    def ring(z, w, d, y, r): return [(sx * (w / 2 - r) + r * math.cos(a), y + sy * (d / 2 - r) + r * math.sin(a), z) for sx, sy, a0 in ((1, 1, 0), (-1, 1, math.pi / 2), (-1, -1, math.pi), (1, -1, 1.5 * math.pi)) for a in (a0, a0 + math.pi / 4, a0 + math.pi / 2)]
    c = m.kl('plastic'); R = [ring(.045, .400, .440, .030, .05), ring(.060, .425, .465, .028, .05), ring(.70, .500, .590, .010, .055), ring(.90, .530, .630, .0, .055), ring(.905, .575, .690, .0, .06), ring(.960, .580, .700, .0, .06)]; F, _ = m.grid(R, VCOL, closed=True, col=c); m.poly(R[0][::-1], VCOL, c)
    c = m.kl('deksel'); R = [ring(.962, .588, .708, .006, .06), ring(.985, .590, .712, .008, .06), ring(1.005, .560, .680, .008, .07), ring(1.030, .440, .540, .0, .08), ring(1.036, .200, .260, -.01, .06)]; m.grid(R, VCOL, closed=True, col=c); m.poly(R[-1], VCOL, c); m.blok('deksel', (.24, .040, .020), (0, .372, .985), bevel=.006)
    m.buis('plastic', [(-.24, -.345, .945), (-.235, -.405, .985), (.235, -.405, .985), (.24, -.345, .945)], .015, 7); [m.blok('plastic', (.03, .09, .05), (x, -.355, .955), (.6, 0, 0), .006) for x in (-.25, .25)]
    for x in (-.265, .265): m.draai('rubber', [(.10, -.024), (.10, .024)], (x, -.250, .100), 14, 'X', cap=True); m.draai('staal', [(.052, -.026), (.052, .026)], (x, -.250, .100), 10, 'X', cap=True)
    m.blok('plastic', (.50, .10, .16), (0, -.215, .130), bevel=.02); [m.blok('plastic', (.020, .014, .70), (x, .262, .47), (-.095, 0, 0), .004, f=1.05) for x in (-.15, .15)]; return m.object(38)
def zoutbak():
    m = St('zout'); m.box((1.10, .70, .60), (0, 0, .30), VCOL, (0, 0, 0), .03, 2, m.kl('plastic'), top=(1.05, 1.06)); m.plaat('deksel', [(.42, .60), (.42, .66), (-.36, .84), (-.41, .82), (-.41, .60)], -.60, .60); m.blok('deksel', (.30, .035, .05), (0, .435, .64), bevel=.008); return m.object(35)

# ---------- kasten ----------
def kast(naam, B, D, H, deuren, kl='lak', voet=.10):
    """schakelkast: betonnen voet, deuren met een naad en een licht hellend dak"""
    m = St(naam); m.blok('beton', (B - .03, D - .03, voet + .10), (0, 0, voet / 2 - .05), bevel=.006); m.blok(kl, (B, D, H - voet - .04), (0, 0, voet + (H - voet - .04) / 2), bevel=.010); m.plaat(kl, [(D / 2 + .022, H - .045), (D / 2 + .022, H - .020), (0, H), (-D / 2 - .022, H - .020), (-D / 2 - .022, H - .045)], -B / 2 - .022, B / 2 + .022, .97); w = (B - .05) / deuren; h = H - voet - .12
    for i in range(deuren):
        x = -B / 2 + .025 + w * (i + .5); m.blok(kl, (w - .008, .012, h), (x, D / 2 + .005, voet + .03 + h / 2), bevel=.004, f=1.04)
        for z in (voet + .12, H - .16): [m.blok('zwart', (w * .5, .004, .006), (x, D / 2 + .0115, z + j * .020), bevel=0) for j in range(3)]
    m.blok('zwart', (.026, .010, .080), (-B / 2 + .025 + (w - .05 if deuren > 1 else w - .06), D / 2 + .014, voet + h * .56), bevel=.004); return m.object(32)

# ---------- bushalte ----------
def abri():
    """bushokje van vier meter: glazen wanden, plat dak, bank en een lichtbak met affiches aan de rechterkant"""
    m = St('abri'); H = 2.36; Y = -.62
    for x, y in ((-1.95, Y), (-.66, Y), (.66, Y), (1.95, Y), (-1.95, .22)): m.blok('antra', (.070, .070, H + .15), (x, y, H / 2 - .075), bevel=.008)
    m.blok('antra', (4.14, 1.66, .070), (0, .075, H + .035), bevel=.018, seg=2); m.blok('antra', (3.98, .060, .090), (0, Y, H - .045), bevel=.004); m.blok('antra', (.060, .90, .090), (-1.95, -.20, H - .045), bevel=.004); m.blok('lamp', (2.60, .070, .018), (-.30, -.10, H - .006), bevel=0); m.blok('rvs', (2.70, .110, .012), (-.30, -.10, H + .001), bevel=0)
    for x in (-1.305, 0, 1.305): m.blok('glas', (1.21, .010, 1.86), (x, Y, 1.17), bevel=0); [m.blok('band', (.030, .003, .030), (x - .54 + i * .12, Y + .007, 1.42), (0, .785, 0), 0) for i in range(10)]; m.blok('antra', (1.24, .030, .030), (x, Y, .225), bevel=.003); m.blok('antra', (1.24, .030, .030), (x, Y, 2.115), bevel=.003)
    m.blok('glas', (.010, .76, 1.86), (-1.95, -.20, 1.17), bevel=0); [m.blok('antra', (.030, .78, .030), (-1.95, -.20, z), bevel=.003) for z in (.225, 2.115)]
    m.blok('antra', (.190, 1.34, 2.24), (1.89, .02, 1.12), bevel=.022, seg=2)
    latten(m, [(-.300 + i * .072, .470, 0) for i in range(5)], 2.05, .060, .030); [m.staaf('antra', (x, -.60, .440), (x, .000, .440), .045, .040, .004) for x in (-1.18, .52)]; [m.staaf('antra', (x, -.16, .430), (x, -.16, -.05), .050, .050, .004) for x in (-1.18, .52)]
    m.blok('antra', (.52, .035, .74), (1.10, Y + .035, 1.48), bevel=.006); m.blok('papier', (.45, .004, .66), (1.10, Y + .054, 1.48), bevel=0); return m.object(32)

# ---------- post, geld, reclame ----------
def brievenbus():
    m = St('brief'); m.blok('antra', (.34, .30, .60), (0, 0, .25), bevel=.012); m.blok('oranje', (.52, .46, .66), (0, 0, .87), bevel=.055, seg=3); m.plaat('oranje', [(.235, 1.10), (.235, 1.15), (.10, 1.265), (-.17, 1.285), (-.225, 1.24), (-.225, 1.10)], -.245, .245)
    for x in (-.115, .115): m.blok('zwart', (.190, .012, .032), (x, .2285, 1.045), bevel=.004); m.blok('oranje', (.206, .030, .014), (x, .242, 1.070), (.4, 0, 0), .004)
    m.blok('papier', (.42, .005, .110), (0, .2315, .93), bevel=.002); m.draai('staal', [(.013, 0), (.013, .008), (0, .010)], (.19, .230, .74), 8, 'Y'); return m.object(38)
def parkeerautomaat():
    m = St('parkeer'); m.blok('lak', (.34, .27, 1.30), (0, 0, .62), bevel=.022, seg=2); m.plaat('lak', [(.150, 1.22), (.150, 1.36), (.075, 1.60), (-.140, 1.64), (-.140, 1.22)], -.180, .180); m.blok('scherm', (.170, .006, .095), (0, .112, 1.490), (.300, 0, 0), .002); m.blok('papier', (.250, .005, .110), (0, .1515, 1.285), bevel=.002); m.blok('zwart', (.030, .010, .075), (.110, .139, 1.15), bevel=.002); m.blok('zwart', (.150, .010, .060), (-.03, .139, .985), bevel=.004)
    m.blok('scherm', (.36, .32, .022), (0, -.02, 1.690), (.42, 0, 0), .004); m.draai('staal', [(.020, 1.60), (.020, 2.02)], (0, -.12, 0), 8); return m.object(35)
def mupi():
    """lichtbak op een voet met aan beide kanten een affiche"""
    m = St('mupi'); m.blok('antra', (.62, .150, .60), (0, 0, .22), bevel=.010); m.blok('antra', (1.36, .200, 2.12), (0, 0, 1.54), bevel=.026, seg=2); m.blok('antra', (1.42, .220, .045), (0, 0, 2.615), bevel=.012); return m.object(35)
def vlaggenmast():
    m = St('mast'); m.blok('beton', (.40, .40, .08), (0, 0, 0), bevel=.01); m.draai('staal', [(.075, .03), (.075, .16), (.052, .17)], seg=12); m.draai('wit', [(.050, .16), (.050, 2.0), (.030, 7.40)], seg=12); m.draai('geel', [(0, 7.40), (.045, 7.42), (.060, 7.47), (.045, 7.52), (0, 7.54)], seg=10); m.buis('wit', [(.066, 0, 1.2), (.045, 0, 7.36)], .004, 4); return m.object(40)
def slagboom():
    """slagboom die openstaat"""
    m = St('slag'); m.blok('beton', (.46, .46, .08), (0, 0, 0), bevel=.01); m.blok('lak', (.32, .30, 1.00), (0, 0, .53), bevel=.016, seg=2); m.blok('zwart', (.33, .31, .025), (0, 0, 1.035), bevel=.008); m.draai('staal', [(.050, 0), (.050, .06)], (0, .15, .90), 12, 'Y', cap=True); t = .17; n = 9; L = 3.6
    for i in range(n): d = -.30 + L * (i + .5) / n; m.blok('bandr' if i % 2 else 'wit', (.085, .040, L / n), (math.sin(t) * d, .235, .90 + math.cos(t) * d), (0, t, 0), 0)
    return m.object(35)

# ---------- spelen ----------
def schommel():
    m = St('schommel'); H = 2.25; m.buis('staal', [(-1.72, 0, H), (1.72, 0, H)], .042, 8)
    for x in (-1.60, 1.60):
        for s in (1, -1): m.buis('lak', [(x, s * .06, H), (x + .06 * (1 if x > 0 else -1), s * .88, -.10)], .030, 8)
    for x, z, dy in ((-.72, .46, .0), (.72, .46, .0)):
        for q in (-.23, .23): m.buis('staal', [(x + q, 0, H - .04), (x + q, dy, z)], .006, 4)
        m.blok('rubber', (.50, .18, .035), (x, dy, z), bevel=.010)
    return m.object(40)
def glijbaan():
    m = St('glij'); z = 1.35
    for x in (-.52, .52):
        for y in (-1.35, -.45): m.blok('staand', (.09, .09, 2.30), (x, y, 1.05), bevel=.006)
    m.blok('hout', (1.10, .98, .045), (0, -.90, z), bevel=.004); m.plaat('lak2', [(-1.62, 2.10), (-.90, 2.58), (-.18, 2.10), (-.18, 2.06), (-.90, 2.54), (-1.62, 2.06)], -.68, .68)
    for s in (1, -1): m.blok('lak' if s > 0 else 'geel', (.022, .80, .62), (s * .525, -.90, z + .34), bevel=.006)
    P = [(-.42, z + .04), (0, z + .02), (.25, z - .10), (1.45, .52), (1.80, .36), (2.15, .33)]
    for i in range(len(P) - 1): m.staaf('rvs', (0, *P[i]), (0, *P[i + 1]), .48, .012, 0); [m.staaf('lak', (s * .25, P[i][0], P[i][1] + .08), (s * .25, P[i + 1][0], P[i + 1][1] + .08), .026, .17, .004) for s in (1, -1)]
    m.staaf('staal', (0, 1.75, .36), (0, 1.75, -.05), .40, .05, .004); [m.buis('staal', [(-.40, -1.42 - (z - q) * .28, q), (.40, -1.42 - (z - q) * .28, q)], .017, 6) for q in (.28, .56, .84, 1.12)]; [m.staaf('lak2', (x, -1.42, z + .55), (x, -1.80, -.05), .040, .060, .004) for x in (-.41, .41)]; return m.object(35)
def wipkip():
    m = St('wip'); m.blok('staal', (.34, .34, .012), (0, 0, .006), bevel=0); N = 26; m.buis('zwart', [(math.cos(i * .87) * .085, math.sin(i * .87) * .085, .03 + i * .0142) for i in range(N)], .013, 5); m.blok('staal', (.16, .30, .014), (0, 0, .415), bevel=0)
    kip = [(-.34, .46), (-.10, .42), (.16, .43), (.30, .52), (.36, .66), (.34, .80), (.44, .84), (.35, .90), (.33, .99), (.27, 1.05), (.22, 1.00), (.18, .92), (.17, .80), (.10, .72), (-.10, .70), (-.24, .78), (-.40, .92), (-.46, .80), (-.42, .60)]
    for s in (1, -1): m.plaat('lak', kip, s * .115 - .009, s * .115 + .009)
    m.blok('geel', (.23, .30, .030), (0, -.06, .66), bevel=.008); m.buis('staal', [(-.24, .20, .82), (.24, .20, .82)], .013, 6); m.buis('staal', [(-.22, .16, .50), (.22, .16, .50)], .013, 6)
    for s in (1, -1): m.draai('wit', [(.030, 0), (.030, .004), (0, .005)], (s * .125, .28, .97), 8, 'X') if s > 0 else m.draai('wit', [(0, -.005), (.030, -.004), (.030, 0)], (s * .125, .28, .97), 8, 'X')
    return m.object(35)
def duikelrek():
    m = St('duikel'); X = (-1.15, 0, 1.15); [m.buis('lak', [(x, 0, -.10), (x, 0, h)], .036, 9) for x, h in zip(X, (1.12, 1.42, 1.42))]; m.buis('staal', [(X[0], 0, 1.04), (X[1], 0, 1.04)], .018, 7); m.buis('staal', [(X[1], 0, 1.34), (X[2], 0, 1.34)], .018, 7); [m.draai('zwart', [(.037, h), (.030, h + .018), (0, h + .022)], (x, 0, 0), 9) for x, h in zip(X, (1.12, 1.42, 1.42))]; return m.object(40)
def bloembak():
    m = St('bloem'); m.draai('lak', [(.30, -.02), (.32, .01), (.35, .03), (.52, .36), (.58, .43), (.585, .48), (.56, .495), (.525, .49), (.515, .44)], seg=22); m.draai('aarde', [(.52, .435), (.25, .455), (0, .46)], seg=22); return m.object(35)

ALL = dict(paal_band=lambda: paal('band', True), paal_glad=lambda: paal('glad', False), paal_kegel=paal_kegel, paal_rvs=paal_rvs, paal_hout=paal_hout, paal_adam=paal_adam, bolder=bolder, nietje=nietje, klemrek=klemrek, kluis=kluis, bank_leuning=bank_leuning, bank_beton=bank_beton, bank_plat=bank_plat, picknick=picknick,
  bak_kap=bak_kap, bak_zuil=bak_zuil, bak_rond=bak_rond, ondergronds=ondergronds, onderplaat=onderplaat, kliko=kliko, zoutbak=zoutbak, kast_klein=lambda: kast('kastk', .62, .30, 1.02, 1), kast_groot=lambda: kast('kastg', 1.16, .38, 1.26, 2), kast_licht=lambda: kast('kastv', 1.30, .50, 1.58, 2, 'staal', .16), abri=abri, brievenbus=brievenbus,
  parkeerautomaat=parkeerautomaat, mupi=mupi, vlaggenmast=vlaggenmast, slagboom=slagboom, schommel=schommel, glijbaan=glijbaan, wipkip=wipkip, duikelrek=duikelrek, bloembak=bloembak)

def schrijf(pad):
    """'STRA', lengte van de kop, kop (json), en per model een fijne (v) en een grove versie (w): plek i2 (mm), normaal i1, kleur + schaduw u1, soort u1, kleurvak u1 en driehoeken u2; glas staat er los bij (g)"""
    kop = {}; B = bytearray()
    def put(a):
        o = len(B); B.extend(a.tobytes())
        while len(B) % 4: B.append(0)
        return o
    for k, f in ALL.items():
        H = []
        for g, fijn in ((0, 2), (1, 2), (0, 0)):
            if g == 0: Q.fijn = fijn; reset(); d = bake([f()], .8)[0]; v = d['v']; soort = v[:, 15].astype(int) % 100; vak = v[:, 15].astype(int) // 100; T_ = d['i'].reshape(-1, 3); ao = licht(d['ao'], T_)
            t = T_[(soort[T_[:, 0]] == 99) == bool(g)]
            if not len(t): H.append(None); continue
            u, ix = np.unique(t, return_inverse=True); ix = ix.ravel(); w = v[u]; c = np.sqrt(np.clip(w[:, 8:11], 0, 1)); q = vak[u]; ref = np.array([[1, 1, 1]] + [[x / 255 for x in PROEF[i]] for i in (1, 2, 3)]); fac = np.where(q[:, None] > 0, (c / ref[q]).mean(1, keepdims=True) * 200 / 255, c)   # in een kleurvak staat alleen lichter of donkerder: 200 = de kleur zelf
            H.append(dict(n=len(u), t=len(ix), p=put(np.round(w[:, :3] * 1000).astype('<i2')), nr=put(np.round(w[:, 3:6] / np.linalg.norm(w[:, 3:6], axis=1, keepdims=True) * 127).astype('i1')), c=put(np.round(np.column_stack([fac, ao[u]]) * 255).clip(0, 255).astype('u1')), m=put(soort[u].astype('u1')), k=put(q.astype('u1')), i=put(ix.astype('<u2'))))
            if g == 0 and fijn == 2: P = v[:, :3]; maat = [round(float(x), 3) for x in (*P.min(0), *P.max(0))]
        kop[k] = dict(v=H[0], g=H[1], w=H[2]); print(f'{k:16s}', 'driehoeken', H[0]['t'] // 3, 'grof', H[2]['t'] // 3, 'glas', H[1]['t'] // 3 if H[1] else 0, 'maat', maat)
    j = json.dumps(kop, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4); open(pad, 'wb').write(b'STRA' + struct.pack('<I', len(j)) + j + bytes(B)); print(pad, round((len(j) + len(B)) / 1e3), 'kB')

def licht(ao, T_):
    """hoekpunten die in een ander onderdeel verstopt zitten maken anders het hele vlak zwart: die nemen het licht van hun buren over"""
    ao = np.array(ao, dtype=float); dicht = ao < .25; E = np.concatenate([T_[:, [0, 1]], T_[:, [1, 2]], T_[:, [2, 0]]]); E = np.concatenate([E, E[:, ::-1]])
    for _ in range(3):
        q = E[~dicht[E[:, 1]]]; s = np.bincount(q[:, 0], ao[q[:, 1]], len(ao)); n = np.bincount(q[:, 0], minlength=len(ao)); w = dicht & (n > 0); ao[w] = s[w] / n[w]; dicht &= ~w
    ao[dicht] = .6; return .30 + .70 * ao
def kijk(uit, namen):
    """modellen naast elkaar met een Blender-render"""
    reset(); x = y = 0; rij = 0.
    for k in namen or ALL:
        o = ALL[k](); b = [v.co for v in o.data.vertices]; w = max(p.x for p in b) - min(p.x for p in b); d = max(p.y for p in b) - min(p.y for p in b)
        if x + w > 9.5: x = 0; y -= rij + 1.0; rij = 0
        o.location = (x - min(p.x for p in b), y - max(p.y for p in b), 0); x += w + .7; rij = max(rij, d)
    import os; br = int(os.environ.get('BR', 1500)); render(uit, cam=(4.6, 9.5, 6.5), target=(4.4, y * .52, .3), lens=float(os.environ.get('LENS', 30)), res=(br, int(br * .62)), samples=int(os.environ.get('SAM', 16)))

if __name__ == '__main__': kijk(sys.argv[2], sys.argv[3:]) if sys.argv[1:2] == ['kijk'] else schrijf(os.path.join(ROOT, 'public', 'map', 'straat.bin'))

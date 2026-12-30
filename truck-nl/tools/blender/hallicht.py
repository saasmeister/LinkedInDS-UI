"""Rekent het licht in de garage en de wasstraat vooraf uit en schrijft alle onderdelen naar public/assets/hal/hal.bin.

  python hallicht.py [stralen]                                 alles maken (standaard 512 stralen per punt)
  python hallicht.py kijk <uit.png> <naam> <cam x,y,z> <doel x,y,z> [lens]   één onderdeel renderen in Blender"""
from wasstraat import *
import sys, struct
ALL = dict(garage=garage, garage_ruit=garage_ruit, garage_ver=garage_ver, was=wasstraat, was_ver=was_ver, paneel=paneel, paneelr=lambda: paneel(True), portaal=portaal, zijborstel=zijborstel, dakborstel=dakborstel, dakarm=dakarm, droogbalk=droogbalk, seinlamp=seinlamp, looplamp=looplamp, slagmoer=slagmoer, klembord=klembord, vulpistool=vulpistool)
LICHT = (43, 44, 52)                                                     # ledlamp, daglicht in het dak, lamp in de put

def kijk(uit, naam, cam=(5, 14, 6), doel=(-3, 0, 1), lens=22):
    """render met de lampen aan"""
    reset(); o = ALL[naam](); n = len(o.data.polygons); print(naam, 'vlakken', n, flush=True); mt = np.empty(n, 'i4'); o.data.attributes['s'].data.foreach_get('value', mt); mt %= 100; mi = np.empty(n, 'i4'); o.data.polygons.foreach_get('material_index', mi)
    for soort, kracht, ruw in ((LICHT, 14., .5), ((40, 50, 16), 0., .22)):
        q = bpy.data.materials.new('k'); q.use_nodes = True; b = q.node_tree.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = ruw; b.inputs['Emission Color'].default_value = (1, .97, .92, 1); b.inputs['Emission Strength'].default_value = kracht; a = q.node_tree.nodes.new('ShaderNodeAttribute'); a.attribute_name = 'c'; q.node_tree.links.new(a.outputs['Color'], b.inputs['Base Color']); o.data.materials.append(q); mi[np.isin(mt, soort)] = len(o.data.materials) - 1
    o.data.polygons.foreach_set('material_index', mi); br = int(os.environ.get('BR', 1100)); render(uit, cam=cam, target=doel, lens=lens, res=(br, int(br * .58)), samples=int(os.environ.get('SAM', 24)), sky=.6, sun=2., ground=False)

# ---------- licht vooraf uitrekenen ----------
NR = 512; TAU = .42                                                      # stralen per punt; hoeveel daglicht de dakkoepels doorlaten
KAATS = {41: .74, 42: .66, 49: .78, 40: .42, 50: .22, 48: .34, 53: .72, 46: .22}   # weerkaatsing van de grote vlakken; de rest volgt uit de kleur
def richtingen(n):
    g = (1 + 5 ** .5) / 2; i = np.arange(n); u = (i + .5) / n; a = 2 * np.pi * i / g; return np.stack([np.sqrt(u) * np.cos(a), np.sqrt(u) * np.sin(a), np.sqrt(1 - u)], 1)
def stel(N, zaad):
    h = np.where(np.abs(N[:, 2:3]) < .9, [[0., 0, 1]], [[1., 0, 0]]); X = np.cross(h, N); X /= np.linalg.norm(X, axis=1, keepdims=True); Y = np.cross(N, X); a = np.random.default_rng(zaad).random(len(N)) * 6.2831853; c, s = np.cos(a)[:, None], np.sin(a)[:, None]; return X * c + Y * s, Y * c - X * s
SC = None
def _deel(a):
    """volgt stralen voor een reeks punten: welk vlak geraakt, of via welke opening naar buiten (-2 raam, -3 voordeur, -4 achterdeur, -5 ergens anders); -6 = achterkant van een vlak"""
    i0, P, N, FN = a; B = richtingen(NR); X, Y = stel(N, 7 + i0); n = len(P); R = (B[None, :, 0:1] * X[:, None] + B[None, :, 1:2] * Y[:, None] + B[None, :, 2:3] * N[:, None]).reshape(-1, 3).astype('f4'); O = np.repeat(P + N * .002, NR, 0).astype('f4'); h = SC.run(O, R, output=True); t, d = h['primID'].astype('i4'), h['tfar']; raak = t >= 0
    t[raak & (np.einsum('ij,ij->i', FN[np.maximum(t, 0)], R) > 0)] = -6; m = ~raak
    with np.errstate(divide='ignore', invalid='ignore'): tx = (-HB - O[:, 0]) / R[:, 0]; ty = (np.where(R[:, 1] > 0, HL, -HL) - O[:, 1]) / R[:, 1]
    raam = m & (tx > 0) & (tx < ty) ; op = np.where(raam, -2, np.where(R[:, 1] > 0, -3, -4)); t[m] = op[m]; dicht = (np.where(raak, d, 9.) < .45).reshape(n, NR).mean(1); return i0, t.reshape(n, NR), (R[:, 2] > 0).reshape(n, NR), dicht
def _lamp(a):
    """licht rechtstreeks van de lampen: elke lamp krijgt een vaste reeks punten, met schaduw"""
    i0, P, N, L = a; E = np.zeros(len(P)); r = np.random.default_rng(3 + i0)
    for q, u, w, nn, A in L:
        for s in range(6):
            a_, b_ = ((s + r.random(len(P))) / 6)[:, None], r.random(len(P))[:, None]; q_ = q + u * a_ + w * b_ + nn * .004; R = q_ - (P + N * .002); d = np.linalg.norm(R, axis=1); R /= d[:, None]; g = np.maximum(0, (R * N).sum(1)) * np.maximum(0, -(R @ nn)) / np.maximum(d, .10) ** 2; j = np.flatnonzero(g > 1e-6)
            if not len(j): continue
            h = SC.run((P[j] + N[j] * .002).astype('f4'), R[j].astype('f4'), (d[j] - .012).astype('f4'), query='OCCLUDED'); vrij = np.asarray(h) == (-1 if np.asarray(h).dtype.kind == 'i' else 0); E[j] += g[j] * vrij * A / 6
    return i0, E / np.pi
def reken(d, x0, x1, hoog):
    """vier lagen licht per punt: lampen, ramen en dakkoepels, voordeur, achterdeur. 1 = onbelemmerd licht van de hele hemel; voor de lampen is 1 het gemiddelde op de vloer"""
    global SC; import multiprocessing as mp; from embreex import rtcore_scene as rtcs; from embreex.mesh_construction import TriangleMesh
    v = d['v']; P = v[:, :3].astype(float); N = v[:, 3:6] / np.linalg.norm(v[:, 3:6], axis=1, keepdims=True); F = d['i'].reshape(-1, 3); soort = v[:, 15].astype(int) % 100; V = P[F]; c = np.cross(V[:, 1] - V[:, 0], V[:, 2] - V[:, 0]); A = np.linalg.norm(c, axis=1); FN = (c / A[:, None].clip(1e-12)).astype('f4'); FM = soort[F[:, 0]]
    alb = np.array([KAATS.get(int(m), min(.8, float(g.mean()))) for m, g in zip(FM, v[F[:, 0], 8:11])]); alb[np.isin(FM, LICHT)] = .5; SC = rtcs.EmbreeScene(); TriangleMesh(SC, V.astype('f4')); SC.run(np.zeros((1, 3), 'f4'), np.ones((1, 3), 'f4'))
    O = P + N * .02; binnen = (O[:, 0] > x0 - .075) & (O[:, 0] < x1 + .075) & (np.abs(O[:, 1]) < HL + .05) & (O[:, 2] < hoog + .30); ix = np.flatnonzero(binnen); st = 1500; print('  punten', len(P), 'binnen', len(ix), 'driehoeken', len(F), flush=True)
    # lampen als rechthoeken: de onderkant van elk blokje led
    lijst = []; q = np.flatnonzero(np.isin(FM, (43, 52))); lampen = {}
    for f in q:                                                          # aaneengesloten vlakken met dezelfde richting horen bij een lamp
        if A[f] < .02: continue
        lampen.setdefault((tuple(np.round(FN[f], 1)), tuple(np.round(V[f].min(0), 2)), tuple(np.round(V[f].max(0), 2))), []).append(f)
    for (n_, lo, hi), fs in lampen.items(): lo, hi = np.array(lo), np.array(hi); e = hi - lo; ax = [i for i in range(3) if e[i] > .004]; u = np.zeros(3); w = np.zeros(3); u[ax[0]] = e[ax[0]]; w[ax[1]] = e[ax[1]]; lijst.append((lo, u, w, np.array(n_, float), float(e[ax[0]] * e[ax[1]])))
    print('  lampen', len(lijst), flush=True); jobs = [(int(i), P[ix[i:i + st]], N[ix[i:i + st]], FN) for i in range(0, len(ix), st)]; T = np.empty((len(ix), NR), 'i4'); OM = np.empty((len(ix), NR), bool); vlak = np.empty(len(ix)); D0 = np.empty(len(ix))
    with mp.get_context('fork').Pool(4) as pool:
        for i0, t, om, di in pool.imap_unordered(_deel, jobs): T[i0:i0 + len(t)] = t; OM[i0:i0 + len(t)] = om; vlak[i0:i0 + len(t)] = di
        for i0, e in pool.imap_unordered(_lamp, [(a, b, c_, lijst) for a, b, c_, _ in jobs]): D0[i0:i0 + len(e)] = e
    ok = (T != -6).sum(1).clip(1); buiten = np.where(OM, 1., .20); direct = np.stack([D0] + [((T == k) * buiten).sum(1) / ok for k in (-2, -3, -4)], 1).astype('f4'); dak = np.isin(FM, (44,)); Em = np.zeros((len(F), 4), 'f4'); Em[dak, 1] = TAU; van = np.full(len(P), -1); van[ix] = np.arange(len(ix)); FI = van[F]; E = direct.copy(); w = (FI >= 0); nw = w.sum(1).clip(1)[:, None]
    for ronde in range(7):
        Et = (E[np.maximum(FI, 0)] * w[..., None]).sum(1) / nw * alb[:, None] + Em; nieuw = direct.copy()
        for i in range(0, len(ix), 8000): t = T[i:i + 8000]; r = Et[np.maximum(t, 0)]; r[t < 0] = 0; nieuw[i:i + 8000] += r.sum(1) / ok[i:i + 8000, None]
        print('  kaatsing', ronde, np.round(np.abs(nieuw - E).max(0), 3), flush=True); E = nieuw
    AS = np.array([[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0], [0, -1, 0]], float); plek = [[(LX + a, y + b, z) for a in (-1.7, 1.7) for b in (-1.5, 1.5) for z in (.8, 2.2, 3.4)] for y in (-12, -4, 4, 12)] + [[(LX + a, y, z) for a in (-.12, .12) for y in (-6., -2., 2., 5.5) for z in (-.35, -.8, -1.2)]] * (hoog > 6); tabel = []
    for pl in plek:
        for n_ in AS:
            Pp = np.array(pl, float); Np = np.tile(n_, (len(Pp), 1)); _, tp, om, _ = _deel((0, Pp, Np, FN)); o_ = (tp != -6).sum(1).clip(1); g = Et[np.maximum(tp, 0)]; g[tp < 0] = 0; e = g.sum(1) / o_[:, None]; e[:, 0] += _lamp((0, Pp, Np, lijst))[1]; b_ = np.where(om, 1., .20)
            for k, q in enumerate((-2, -3, -4)): e[:, 1 + k] += ((tp == q) * b_).sum(1) / o_
            tabel.append(e.mean(0))
    tabel = np.array(tabel)
    # punten die in een ander onderdeel steken nemen het licht van hun buren over
    slecht = (T == -6).mean(1) > .42; K = np.concatenate([FI[:, [0, 1]], FI[:, [1, 2]], FI[:, [2, 0]]]); K = K[(K >= 0).all(1)]; K = np.concatenate([K, K[:, ::-1]]); vol = np.zeros(len(P), bool); vol[ix] = (T == -6).mean(1) > .97; weg = vol[F].all(1); d['i'] = F[~weg].ravel(); print('  weggestopt', int(slecht.sum()), 'driehoeken weg', int(weg.sum()), flush=True)
    for _ in range(14):
        g = slecht[K[:, 0]] & ~slecht[K[:, 1]]
        if not g.any(): break
        a, b = K[g, 0], K[g, 1]; som = np.zeros_like(E); n_ = np.zeros(len(E)); np.add.at(som, a, E[b]); np.add.at(n_, a, 1); q = n_ > 0; E[q] = som[q] / n_[q, None]; slecht &= ~q
    Nn = N[ix]; g = (Nn[K[:, 0]] * Nn[K[:, 1]]).sum(1) > .9; K = K[g]                          # ruis gladstrijken over hetzelfde vlak
    for _ in range(3): som = E * 2.; n_ = np.full(len(E), 2.); np.add.at(som, K[:, 0], E[K[:, 1]]); np.add.at(n_, K[:, 0], 1); E = som / n_[:, None]
    vl = (np.abs(P[ix, 2]) < .001) & (Nn[:, 2] > .9); norm = E[vl, 0].mean(); E[:, 0] /= norm; tabel[:, 0] /= norm; d['led'] = round(float(1 / norm), 2); d['tabel'] = [round(float(x), 4) for x in tabel.ravel()]; print('  tabel', np.round(tabel, 2).tolist(), flush=True); uit = np.zeros((len(P), 4), 'f4'); uit[ix] = E; ao = np.asarray(d['ao'], float).copy(); ao[ix] = 1 - vlak; ao[ix[slecht]] = .5; print('  vloer', np.round(E[vl].mean(0), 3), 'wand', np.round(E[np.abs(Nn[:, 2]) < .1].mean(0), 3), 'plafond', np.round(E[(Nn[:, 2] < -.9) & (P[ix, 2] > 5.5)].mean(0), 3), flush=True); return uit, binnen, ao

# ---------- wegschrijven ----------
def zon(naam, ram, x0=-HB, x1=HB):
    """dunne schil die alleen schaduw van de zon geeft: gaten bij de ramen en de deuren van de rijbaan"""
    m = H(naam); m.wand('wand', None, -HB, 'x', -HL, HL, 0, 7.8, 1, ram, stap=40.); m.wand('wand', None, HB, 'x', -HL, HL, 0, 7.8, -1, [], stap=40.); [m.wand('wand', None, k * HL, 'y', -HB, HB, 0, 7.8, -k, [(LX - DB, LX + DB, 0, DH)], stap=40., dag='wand') for k in (-1, 1)]; m.vlak('dakplaat', (-HB, HL, 7.35), (2 * HB, 0, 0), (0, -2 * HL, 0), 40.); return m.object(38)
def schrijf(pad):
    """'HAL1', lengte van de kop, kop (json) en per onderdeel een fijne (v) en soms een grove versie (w): plek i2 (mm), normaal i1, kleur + schaduw u1, soort u1, kleurvak u1, licht u1 x 4 (wortel, schaal in de kop), binnen u1 en driehoeken u4"""
    kop = {}; B = bytearray(); refs = np.array([[1, 1, 1]] + [[x / 255 for x in straat.PROEF[i]] for i in (1, 2, 3)])
    def put(a):
        o = len(B); B.extend(a.tobytes())
        while len(B) % 4: B.append(0)
        return o
    def model(d, licht=None):
        v = d['v']; v[~(np.linalg.norm(v[:, 3:6], axis=1) > 1e-6), 3:6] = (0, 0, 1); soort = v[:, 15].astype(int) % 100; vak = v[:, 15].astype(int) // 100; c = np.sqrt(np.clip(v[:, 8:11], 0, 1)); fac = np.where(vak[:, None] > 0, (c / refs[vak]).mean(1, keepdims=True) * 200 / 255, c); T_ = d['i'].reshape(-1, 3); E, bi, ao = licht or (None, None, straat.licht(d['ao'], T_)); h = dict(n=len(v), t=len(d['i']), p=put(np.round(v[:, :3] * 1000).astype('<i2')), nr=put(np.round(v[:, 3:6] / np.linalg.norm(v[:, 3:6], axis=1, keepdims=True) * 127).astype('i1')), c=put(np.round(np.column_stack([fac, ao]) * 255).clip(0, 255).astype('u1')), m=put(soort.astype('u1')), k=put(vak.astype('u1')), i=put(d['i'].astype('<u4')))
        if E is not None: s = np.maximum(np.percentile(E[bi], 99.7, axis=0), .01); h.update(schaal=[round(float(x), 4) for x in s], tabel=d['tabel'], led=d['led'], l=put(np.round(np.sqrt((E / s).clip(0, 1)) * 255).astype('u1')), b=put((bi * 255).astype('u1')))
        return h
    for k, f in {**ALL, 'garage_zon': lambda: zon('garage_zon', RAMEN), 'was_zon': lambda: zon('was_zon', [])}.items():
        Q.fijn = 2; reset(); d = bake([f()], 0 if k in ('garage', 'was') or k.endswith(('_zon', '_ver', '_ruit')) else .8, None)[0]; print(k, len(d['v']), 'punten', len(d['i']) // 3, 'driehoeken', flush=True); kop[k] = dict(v=model(d, reken(d, -HB, HB, HH) if k == 'garage' else reken(d, LX - WB, LX + WB, WH) if k == 'was' else None), w=None)
        if k in ('portaal', 'zijborstel', 'dakborstel'): Q.fijn = 0; reset(); d = bake([f()], 0, None)[0]; kop[k]['w'] = model(d)
    j = json.dumps(kop, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4); os.makedirs(os.path.dirname(pad), exist_ok=True); open(pad, 'wb').write(b'HAL1' + struct.pack('<I', len(j)) + j + bytes(B)); print(pad, round((len(j) + len(B)) / 1e6, 2), 'MB')

if __name__ == '__main__':
    if sys.argv[1:2] == ['kijk']: kijk(sys.argv[2], sys.argv[3], *[tuple(map(float, q.split(','))) for q in sys.argv[4:6]], *[float(q) for q in sys.argv[6:7]])
    else: NR = int(sys.argv[1]) if len(sys.argv) > 1 else NR; schrijf(os.path.join(ASSETS, 'hal', 'hal.bin'))

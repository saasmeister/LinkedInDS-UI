"""Stap 4b: de overgangen tussen stukken weg.
- Een tak (oprit, afrit, splitsing) begint of eindigt precies op de stroken waar hij bij hoort en loopt daarvandaan in een vloeiende boog naar zijn eigen asfalt.
- Doorgaande stroken lopen op elke naad recht door. Komt er een strook bij of valt er een af, dan begint of eindigt die met breedte nul.
Uitvoer: naden.npz (zelfde inhoud als stroken.npz, plus per uiteinde welke stroken nieuw zijn)."""
import pickle, time, collections, numpy as np
from bron import TMP
from schrijf import stukken
T0 = time.time(); log = lambda *a: print('%.0fs' % (time.time() - T0), *a, flush=True)
glad = lambda t: t * t * (3 - 2 * t)
S = {k: v for k, v in np.load(TMP + 'stroken.npz').items()}; L = pickle.load(open(TMP + 'ketens2.pkl', 'rb')); D = pickle.load(open(TMP + 'basis.pkl', 'rb')); ed, ra = D['ed'], D['ra']
X, Y, Z, BK, TX, TY, sec, c0, rs, re, rc, ro = (S[k] for k in ('X', 'Y', 'z', 'bank', 'TX', 'TY', 'sec', 'c0', 'rs', 're', 'rc', 'ro')); U = S['U'].astype('f8') / 100
R, nn = stukken(S, L, ed, D['nkn']); E = len(R); src, om = R[:, 2], R[:, 3]; OW, CL, LK, LIM = ed[src, 4], ed[src, 2], ed[src, 3], ed[src, 5]; NF, NB = rc[R[:, 6]].T; uo = ro[R[:, 6]] - rs[R[:, 6]]
kn = R[:, :2].ravel(); adj = np.argsort(kn, kind='stable'); adj0 = np.r_[0, np.cumsum(np.bincount(kn, minlength=nn))]; deg = np.diff(adj0); NX = np.where(R[:, 7] == 1, np.arange(E) + 1, -1); KC = np.searchsorted(c0, R[:, 4], 'right') - 1
EV = np.zeros(len(X), 'i4')                                            # weg bij elk punt
for i in range(E): EV[R[i, 4]:R[i, 5] + (R[i, 7] != 1)] = i
cs = np.r_[0, np.cumsum(np.hypot(np.diff(X), np.diff(Y)))]; LN = cs[R[:, 5]] - cs[R[:, 4]]
def bb(e, t, d):
    """buiten- en binnenrand van de stroken in richting d, meters naar rechts gezien in die richting"""
    u = U[uo[e] + t]; return (u[3], u[2]) if d > 0 else (-u[0], -u[1])
nl = lambda e, d: int(NF[e] if d > 0 else NB[e])
def ab_(e, t, d):
    """buiten- en binnenrand van het asfalt in richting d"""
    u = U[uo[e] + t]; return (u[5], u[4]) if d > 0 else (-u[4], -u[5])
def arm(q, m=4):
    """eenheidsvector van de knoop de weg in"""
    e, g = q >> 1, q & 1; j = min(m, R[e, 5] - R[e, 4]); a, b = (R[e, 5], R[e, 5] - j) if g else (R[e, 4], R[e, 4] + j); x, y = X[b] - X[a], Y[b] - Y[a]; l = np.hypot(x, y) or 1.; return x / l, y / l

# ---------- 1. knopen ----------
soort = np.zeros(nn, 'i1'); DOOR = {}; TAK = {}                         # 0 naad, 1 takken, 2 kruispunt
for n in np.nonzero(deg >= 3)[0]:
    A = [int(q) for q in adj[adj0[n]:adj0[n + 1]]]; dr = [q >> 1 for q in A if q & 1 and NX[q >> 1] >= 0 and 2 * NX[q >> 1] in A]
    if len(dr) != 1: soort[n] = 2; continue
    e = dr[0]; f = NX[e]; x = [q for q in A if q != 2 * e + 1 and q != 2 * f]; t = R[e, 5]; tx, ty = TX[t], TY[t]
    if all(OW[q >> 1] and abs(tx * arm(q)[1] - ty * arm(q)[0]) < .6 for q in x): soort[n] = 1; DOOR[n] = (e, f); TAK[n] = x
    else: soort[n] = 2
log('knopen met alleen takken', (soort == 1).sum(), 'kruispunten', (soort == 2).sum())

# ---------- 2. takken ----------
def pijlen(e, d):
    """voorsorteervakken van rechts naar links (1 links, 2 rechtdoor, 4 rechts, 8 naar links invoegen, 16 naar rechts)"""
    BIT = {'left': 1, 'slight_left': 1, 'sharp_left': 1, 'through': 2, 'right': 4, 'slight_right': 4, 'sharp_right': 4, 'merge_to_left': 8, 'merge_to_right': 16, 'reverse': 1}; n = nl(e, d)
    for t in (range(R[e, 5] - 1, R[e, 4] - 1, -4) if d > 0 else range(R[e, 4], R[e, 5], 4)):
        r = ra[sec[t]]; s = r[8] if (d > 0) == (om[e] == 1) else r[7]
        if s:
            q = s.split('|'); return [sum({BIT.get(x, 0) for x in p.split(';')}) for p in q[::-1]] if len(q) == n else None
    return None
KANT = collections.defaultdict(list)
def naad(e, d):
    """doorgaande naad van e naar de volgende weg, voor rijrichting d: hoeveel de randen (buiten, binnen) aan beide kanten verschuiven, en welke stroken met breedte nul beginnen of eindigen"""
    f = NX[e]; n = R[e, 1]; t = R[e, 5]; a, b = nl(e, d), nl(f, d)
    if not a or not b: return None
    eo, ei = bb(e, t, d); fo, fi = bb(f, t, d); nul = (0., 0.)
    if a == b:
        if max(abs(eo - fo), abs(ei - fi)) < .02: return None
        q = .5 if OW[e] == OW[f] else 1. if OW[e] else 0.; to, ti_ = eo + (fo - eo) * q, ei + (fi - ei) * q; return (to - eo, ti_ - ei), (to - fo, ti_ - fi), None, 'gelijk'
    br, sm = (e, f) if a > b else (f, e); (bo, bi_), (so, si) = ((eo, ei), (fo, fi)) if a > b else ((fo, fi), (eo, ei)); k = abs(a - b); ns = min(a, b); ws = (so - si) / ns; dO, dI = bo - so, si - bi_; meer = (b > a) == (d > 0)   # meer: gezien in rijrichting komt er een strook bij
    T_ = [z for z in KANT.get(n, []) if z[2] == d and z[3] != meer]
    if T_: kb = min(k, sum(z[1] for z in T_ if z[0] > 0)); ki = min(k - kb, sum(z[1] for z in T_ if z[0] < 0)); r = k - kb - ki; kb, ki = (kb + r, ki) if kb >= ki else (kb, ki + r); g = 1.; hoe = 'tak'
    else:
        g = 0.; M = pijlen(br, d); kb = -1; hoe = 'maat'
        if abs(dO - dI) > .8 * ws * k: kb = round(k * np.clip(dO / max(.1, dO + dI), 0, 1))
        elif M:
            r = 0
            while r < k and M[r] in (4, 8): r += 1
            l = 0
            while l < k and M[-1 - l] in (1, 16): l += 1
            hoe = 'pijl'; kb = r if r + l == k else k if not l and r else 0 if l and not r else -1
            if r + l > k: kb = -1
        if kb < 0: kb, hoe = (round(k * np.clip(dO / max(.1, dO + dI), 0, 1)), 'maat zwak') if abs(dO - dI) > .5 else (0, 'niets')
        ki = k - kb
    to, ti_ = so + kb * ws * g, si - ki * ws * g; ds_ = nul
    if g:                                                              # splitsing: de brede weg schuift naar de smalle, of andersom. Het asfalt beslist
        (Ao, Ai), (ao, ai) = ((ab_(e, t, d), ab_(f, t, d)) if br == e else (ab_(f, t, d), ab_(e, t, d))); best = None
        for lam in (0., .25, .5, .75, 1.):
            o_, i_ = to + (bo - to) * lam, ti_ + (bi_ - ti_) * lam; w_ = (o_ - i_) / (ns + k); so_, si_ = o_ - kb * w_, i_ + ki * w_; c_ = max(0, o_ - Ao) + max(0, Ai - i_) + max(0, so_ - ao) + max(0, ai - si_) + .1 * lam
            if best is None or c_ < best[0] - 1e-6: best = (c_, o_, i_, (so_ - so, si_ - si))
        _, to, ti_, ds_ = best
    du = (to - bo, ti_ - bi_); tk = None if g else (br, 1 if br == e else 0, kb | ki << 3); return (du, ds_, tk, hoe) if br == e else (ds_, du, tk, hoe)
NA = {}
def tak(n, q, bewaar=True):
    e, f = DOOR[n]; x, g = q >> 1, q & 1; tn = R[e, 5]; st = -1 if g else 1; c = KC[x]; kc = KC[e]; hx, hy = arm(q, 6); d = 1 if ((hx * TX[tn] + hy * TY[tn]) * st) > 0 else -1; k = 0; y = x; J = [0]
    # punten van de tak, zolang het aantal stroken gelijk blijft en er geen kruispunt komt
    t = R[x, 5] if g else R[x, 4]; T = [t]; UI = [uo[x] + t]; vol = 0.; eind = 0
    while vol < 150.:
        lim = R[y, 4] if g else R[y, 5]
        if t == lim:
            m = R[y, 0] if g else R[y, 1]; w = (y - 1 if y and NX[y - 1] == y else -1) if g else NX[y]
            if deg[m] != 2 or w < 0 or NF[w] != NF[x]: eind = 1; break
            y = w; UI[-1] = -1; T[-1] = t; naad = uo[y] + t; J.append(len(T) - 1); UI[-1] = (UI_prev, naad); continue
        t += st; T.append(t); UI.append(uo[y] + t); UI_prev = uo[y] + t; vol += np.hypot(X[t] - X[t - st], Y[t] - Y[t - st])
    if len(T) < 3: return None
    U1 = [u if not isinstance(u, tuple) else u[0] for u in UI]; T = np.array(T); u = U[np.array(U1)]
    # langs de doorgaande weg: vanaf de knoop in dezelfde richting als de tak
    s2 = d * st; a, b = c0[kc], c0[kc + 1] - 1; m = min(len(T) + 8, (b - tn) if s2 > 0 else (tn - a)); ti = tn + s2 * np.arange(m + 1)
    if m < 2: return None
    Qx, Qy = X[ti], Y[ti]; dx, dy = np.diff(Qx), np.diff(Qy); l = np.hypot(dx, dy); l[l == 0] = 1e-6; A = np.r_[0, np.cumsum(l)]; px, py = X[T], Y[T]; w = np.clip(((px[:, None] - Qx[:-1]) * dx + (py[:, None] - Qy[:-1]) * dy) / l ** 2, 0, 1); ex = px[:, None] - Qx[:-1] - w * dx; ey = py[:, None] - Qy[:-1] - w * dy; j = (ex ** 2 + ey ** 2).argmin(1); r_ = np.arange(len(T)); w = w[r_, j]; al = A[j] + w * l[j]
    rx, ry = dy[j] / l[j] * s2, -dx[j] / l[j] * s2; lat = ((px - Qx[j]) * rx + (py - Qy[j]) * ry) * d; al[0] = 0.   # rechts van de doorgaande weg in rijrichting d
    cl = np.r_[0, np.cumsum(np.hypot(np.diff(px), np.diff(py)))]; k1 = np.nonzero((al > .5 * cl) & (al > 3.))[0]   # eerste punten die nog voor de knoop liggen: gelijk verdelen in plaats van op een hoop
    if len(k1) and k1[0] > 1: k1 = k1[0]; al[:k1] = al[k1] * cl[:k1] / cl[k1]
    dl = np.r_[1., np.diff(np.maximum.accumulate(al)) / np.maximum(np.diff(cl), 1e-3)]; dl = np.convolve(np.r_[dl[0], dl, dl[-1]], [1 / 3] * 3, 'valid'); stil = np.nonzero((dl < .55) & (np.arange(len(al)) >= (k1 if np.isscalar(k1) else 1)))[0]   # vanaf hier draait de tak echt weg van de doorgaande weg
    alm = al[stil[0]] if len(stil) else 1e9
    al = np.minimum(np.maximum.accumulate(al + 0.), A[-1]); j = np.clip(np.searchsorted(A, al, 'right') - 1, 0, m - 1); w = np.clip((al - A[j]) / l[j], 0, 1); rx, ry = dy[j] / l[j] * s2, -dx[j] / l[j] * s2
    ce = (u[:, 2] + u[:, 3]) / 2; W = u[:, 3] - u[:, 2]; yl = lat + ce; goed = np.r_[True, np.diff(np.maximum.accumulate(al)) > .5]; ev = EV[ti[j]]
    # aan welke kant, en op welke stroken?
    v = np.minimum(j + (w > .5), m); og = np.array([bb(ev[i], np.clip(ti[v[i]], R[ev[i], 4], R[ev[i], 5]), d) for i in range(len(T))]); h = np.nonzero(al >= 40)[0]; h = h[0] if len(h) else len(T) - 1; kant = 1 if yl[h] > og[h].mean() else -1
    G = (f if d < 0 else e) if not g else (e if d < 0 else f); ng = nl(G, d)
    if not ng: return None
    bu, bi = bb(G, tn, d); na = NA.get((n, d)); du = (na[0] if G == e else na[1]) if na else (0., 0.); bu, bi = bu + du[0], bi + du[1]; wg = (bu - bi) / ng; nx = int(NF[x]); W0 = nx * wg; y0 = bu - W0 / 2 if kant > 0 else bi + W0 / 2
    # de lijn loopt van de strook op de doorgaande weg (y0) naar de eigen lijn (yl). Hoe lang dat duurt: zo kort dat hij het asfalt niet verlaat, zo lang dat het vloeiend blijft
    mx = al[-1] * (.6 if eind else .9); mx = min(mx, alm * .95, 150.)
    if mx < 6 or goed.sum() < 2: return None
    ga = np.array([U[uo[ev[k_]] + np.clip(ti[v[k_]], R[ev[k_], 4], R[ev[k_], 5])] for k_ in range(len(T))]); m4, m5 = (ga[:, 4], ga[:, 5]) if d > 0 else (-ga[:, 5], -ga[:, 4]); e4, e5 = lat + u[:, 4], lat + u[:, 5]; samen = np.maximum(m4, e4) - np.minimum(m5, e5) < .6
    naast = lambda a, b, l0, r0: np.maximum(0, a - l0) + np.maximum(0, r0 - b); vr = np.clip(LIM[x] * .7, 40, 70) / 3.6; ds = np.diff(al, append=al[-1] + 5.); kan = np.arange(min(8., mx), mx + .1, 4.); kan = np.r_[kan, mx] if kan[-1] < mx - 1 else kan; best = None; ga_ = al[goed]
    for Dk in kan:
        h1 = glad(np.clip(al / Dk, 0, 1)); ny = y0 + (yl - y0) * h1; W1 = W0 + (W - W0) * h1; q_ = al < Dk + 12; l0, r0 = ny - W1 / 2 + .15, ny + W1 / 2 - .15
        af = np.minimum(naast(m4, m5, l0, r0), naast(e4, e5, l0, r0)); af = np.where(samen, np.minimum(af, naast(np.minimum(m4, e4), np.maximum(m5, e5), l0, r0)), af)
        rs_ = np.arange(0., min(Dk + 14, ga_[-1]), 3.); yr = np.interp(rs_, ga_, ny[goed]); yr = np.convolve(np.r_[[yr[0]] * 1, yr, 2 * yr[-1] - yr[-2]], [.25, .5, .25], 'valid') if len(yr) > 2 else yr; kr = np.abs(np.diff(yr, 2)) / 9. * vr ** 2 if len(yr) > 2 else np.zeros(1)
        J_ = 4 * (af[q_] ** 2 * ds[q_]).sum() + (np.maximum(0, kr - 1.2) ** 2 * 3).sum() + .004 * Dk
        if best is None or J_ < best[0]: best = (J_, Dk, kr.max() / vr ** 2, af[q_].max())
    _, D_, a2, af_ = best; i = np.nonzero(al < D_)[0]; i = i[:np.argmax(np.r_[np.diff(i) > 1, True]) + 1]; h1 = glad(al[i] / D_); ny = y0 + (yl[i] - y0) * h1; c1 = ce[i] * h1; W1 = W0 + (W[i] - W0) * h1; nl_ = ny - c1
    lo, hi = lat[i] + u[i, 4], lat[i] + u[i, 5]; gg = np.array([U[uo[ev[k_]] + np.clip(ti[v[k_]], R[ev[k_], 4], R[ev[k_], 5])] for k_ in i]); a4, a5 = (gg[:, 4], gg[:, 5]) if d > 0 else (-gg[:, 5], -gg[:, 4]); lo = np.minimum(lo, a4) * (1 - h1) + lo * h1 - nl_; hi = np.maximum(hi, a5) * (1 - h1) + hi * h1 - nl_
    wi, ji = w[i], j[i]; Cx = Qx[ji] + wi * dx[ji]; Cy = Qy[ji] + wi * dy[ji]; Cz = Z[ti[ji]] * (1 - wi) + Z[ti[np.minimum(ji + 1, m)]] * wi; Cb = BK[ti[ji]] * (1 - wi) + BK[ti[np.minimum(ji + 1, m)]] * wi
    r = dict(x=x, n=n, kant=kant, d=d, uit=1 - g, nx=nx, D=D_, a2=a2, naast=af_, voor=yl[0] - y0, T=T[i], X=Cx + rx[i] * d * nl_, Y=Cy + ry[i] * d * nl_, Z=(Cz + Cb * d * nl_) * (1 - h1) + Z[T[i]] * h1, B=Cb * d * (1 - h1) + BK[T[i]] * h1, U=np.column_stack([c1 - W1 / 2] * 3 + [c1 + W1 / 2, np.minimum(lo, c1 - W1 / 2 - .12), np.maximum(hi, c1 + W1 / 2 + .12)]), I=[UI[k_] for k_ in i]); return r
for ronde in (0, 1):                                                   # eerst: welke tak zit aan welke kant; daarna op de randen zoals ze worden
    RT = []; mis = 0
    for n, qs in TAK.items():
        for q in qs:
            r = tak(n, q)
            if r is None: mis += 1
            else: RT.append(r)
    KANT.clear()
    for r in RT: KANT[r['n']].append((r['kant'], r['nx'], r['d'], r['uit']))
    if ronde == 0: NA = {(n, d): naad(DOOR[n][0], d) for n in DOOR for d in (1, -1)}
if __import__('os').environ.get('NADEN_KIJK'): pickle.dump([{k: r[k] for k in ('x', 'n', 'kant', 'd', 'uit', 'nx', 'D', 'a2', 'naast', 'voor', 'T')} | {'door': DOOR[r['n']]} for r in RT], open(TMP + 'takken.pkl', 'wb')); print('takken bewaard'); raise SystemExit
# aan twee kanten aangepaste korte takken: elk hoogstens de helft
bez = {}
for r in sorted(RT, key=lambda r: -len(r['T'])):
    vrij = [k for k, t in enumerate(r['T']) if t not in bez]
    if len(vrij) < len(r['T']): r['dubbel'] = 1
    for t in r['T']: bez.setdefault(int(t), r)
a = np.array([abs(r['voor']) for r in RT]); log('takken', len(RT), 'niet', mis, 'dubbel', sum('dubbel' in r for r in RT), 'verschuiving op de knoop m p50/75/90/99', np.percentile(a, [50, 75, 90, 99]).round(2), 'lengte p10/50/90', np.percentile([r['D'] for r in RT], [10, 50, 90]).round())
for r in RT:
    if 'dubbel' in r: continue
    for k, t in enumerate(r['T']):
        X[t], Y[t], Z[t], BK[t] = r['X'][k], r['Y'][k], r['Z'][k], r['B'][k]; I = r['I'][k]
        for w in (I if isinstance(I, tuple) else (I,)): U[w] = r['U'][k]
    c = KC[r['x']]; a, b = c0[c], c0[c + 1] - 1; i0, i1 = max(a, r['T'].min() - 1), min(b, r['T'].max() + 1); k = np.arange(i0, i1 + 1); p, q = np.maximum(a, k - 1), np.minimum(b, k + 1); dx, dy = X[q] - X[p], Y[q] - Y[p]; l = np.hypot(dx, dy); l[l == 0] = 1.; TX[k], TY[k] = dx / l, dy / l
_d = np.hypot(np.diff(X), np.diff(Y)); _m = np.ones(len(_d), bool); _m[c0[1:-1] - 1] = False; log('takken verlegd; punten op een hoop', int((_m & (_d < .1)).sum()), 'gaten > 9 m', int((_m & (_d > 9)).sum()))
if '-v' in __import__('sys').argv:
    for r in RT:
        if 'dubbel' in r: continue
        a, b = r['T'].min(), r['T'].max(); q = np.nonzero(_m[a - 1:b + 1] & ((_d[a - 1:b + 1] < .1) | (_d[a - 1:b + 1] > 9)))[0]
        if len(q): print(r['x'], 'knoop', r['n'], 'D', round(r['D'], 1), 'n', len(r['T']), 'plek in tak', q[:6].tolist(), _d[a - 1:b + 1][q[:6]].round(2).tolist(), 'xy', X[a].round(0), Y[a].round(0), 'voor', round(r['voor'], 1))

# ---------- 3. naden ----------
TK = np.zeros((E, 2, 2), 'u1'); TT = np.zeros((E, 2)); DU = np.zeros((E, 2, 2, 2)); telt = collections.Counter(); kijk = []
for e in np.nonzero(NX >= 0)[0]:
    f = NX[e]
    if soort[R[e, 1]] == 2: continue
    for w, d in enumerate((1, -1)):
        r = naad(e, d)
        if r is None: continue
        a, b, tk, hoe = r; telt[hoe] += 1; DU[e, 1, w] = a; DU[f, 0, w] = b
        if tk is not None:
            x, i, v = tk; TK[x, i, w] = v; kijk.append((x, i))
log('naden', dict(telt))
vol = lambda e: 70. if LIM[e] >= 90 else 55. if LIM[e] >= 70 else 32. if LIM[e] >= 45 else 16.
def lengte(e, i, u, o, T0_, mx):
    """over hoeveel meter een verschuiving op de naad uitloopt: zo dat de stroken op het asfalt blijven en de bocht rustig is"""
    v = max((DU[e, i, w] for w in (0, 1) if nl(e, 1 - 2 * w)), key=lambda q: abs(q).max())
    if abs(v).max() < 1. or len(u) < 4: return T0_
    w = 0 if v is DU[e, i, 0] or (DU[e, i, 0] == v).all() else 1; k = np.nonzero(u < min(mx, 130.) + 12)[0]; q = np.arange(R[e, 4], R[e, 5] + 1)[k]; uu = u[k]; A = U[o[k]]; l, r = (A[:, 2], A[:, 3]) if w == 0 else (A[:, 0], A[:, 1]); do, di = v; dl, dr = (di, do) if w == 0 else (-do, -di)
    vr2 = (np.clip(LIM[e] * .7, 40, 70) / 3.6) ** 2; best = None; ds = np.gradient(uu); ds = np.abs(ds) if len(uu) > 1 else np.ones(1)
    for Tk in np.unique(np.r_[np.arange(min(8., mx), min(mx, 130.) + .1, 6.), min(T0_, mx)]):
        h = 1 - glad(np.clip(uu / Tk, 0, 1)); ll, rr = l + dl * h, r + dr * h; af = np.maximum(0, A[:, 4] - ll - .15) + np.maximum(0, rr - A[:, 5] - .15); c = (ll + rr) / 2; px, py = X[q] + TY[q] * c, Y[q] - TX[q] * c
        dx, dy = np.diff(px), np.diff(py); g_ = np.hypot(dx, dy) + 1e-6; dh = np.abs((np.diff(np.arctan2(dy, dx)) + np.pi) % (2 * np.pi) - np.pi) / np.maximum((g_[1:] + g_[:-1]) / 2, 1.); kr = np.convolve(dh, [1 / 3] * 3, 'same') if len(dh) > 3 else dh
        J_ = 4 * (af ** 2 * ds).sum() + 15 * np.maximum(0, kr * vr2 - 1.2).sum() + .01 * abs(Tk - T0_)
        if best is None or J_ < best[0]: best = (J_, Tk)
    return best[1]
for e in np.nonzero(np.abs(DU).max((1, 2, 3)) > 0)[0]:
    s = cs[R[e, 4]:R[e, 5] + 1] - cs[R[e, 4]]; o = uo[e] + np.arange(R[e, 4], R[e, 5] + 1); beide = (np.abs(DU[e]).max((1, 2)) > 0).all()
    for i in (0, 1):
        if not np.abs(DU[e, i]).max(): continue
        T_ = min(vol(e), s[-1] * (.5 if beide or soort[R[e, 1 - i]] == 2 else 1.)); T_ = max(T_, min(s[-1], 8.)); u = s if i == 0 else s[-1] - s; T_ = lengte(e, i, u, o, T_, s[-1] * (.5 if beide or soort[R[e, 1 - i]] == 2 else 1.)); h = 1 - glad(np.clip(u / T_, 0, 1)); TT[e, i] = T_
        for w in (0, 1):
            do, di = DU[e, i, w]
            if w == 0: U[o, 3] += do * h; U[o, 2] += di * h
            else: U[o, 0] -= do * h; U[o, 1] -= di * h
    if OW[e]: U[o, 0] = U[o, 1] = U[o, 2]
    else: m = np.minimum(U[o, 1], U[o, 2]); U[o, 1] = m
    U[o, 4] = np.minimum(U[o, 4], U[o, 0] - .12); U[o, 5] = np.maximum(U[o, 5], U[o, 3] + .12)
for e in np.nonzero(NX >= 0)[0]:                                       # op een gewone naad (geen tak, geen kruispunt) is ook de asfaltrand aan beide kanten gelijk
    f = NX[e]
    if soort[R[e, 1]]: continue
    a, b = uo[e] + R[e, 5], uo[f] + R[f, 4]
    for k, w in ((4, np.minimum), (5, np.maximum)):
        if abs(U[a, k] - U[b, k]) < .1: continue
        v = w(U[a, k], U[b, k])
        for x, i, o in ((e, 1, a), (f, 0, b)):
            dv = v - U[o, k]
            if abs(dv) < .05: continue
            s = cs[R[x, 4]:R[x, 5] + 1] - cs[R[x, 4]]; T_ = min(max(vol(x), 8 * abs(dv)), s[-1]); h = 1 - glad(np.clip((s if i == 0 else s[-1] - s) / max(T_, 1.), 0, 1)); U[uo[x] + np.arange(R[x, 4], R[x, 5] + 1), k] += dv * h
br = np.array(sorted(set(kijk))); q = TT[br[:, 0], br[:, 1]]; log('strook van en naar nul', len(br), 'lengte m p5/25/50/75', np.percentile(q, [5, 25, 50, 75]).round())
# ---------- 4. kruisende wegen op de grond liggen even hoog ----------
import hoogte
from scipy.spatial import cKDTree
kp = np.searchsorted(c0, np.arange(len(X)), 'right') - 1; dtm = hoogte.open_('dtm'); LV = S['LV']
gr = np.nonzero((LV == 0) | (LV == 9))[0]; mid = np.zeros((len(X), 2)); i = EV; o = uo[i] + np.arange(len(X)); o = np.minimum(o, len(U) - 1); UL, UR = U[o, 0], U[o, 3]
for ronde in range(7):
    B = cKDTree(np.column_stack([X[gr], Y[gr]])); d, q = B.query(np.column_stack([X[gr], Y[gr]]), k=9, distance_upper_bound=6., workers=-1); a, b = np.nonzero(np.isfinite(d)); p, j = gr[a], gr[q[a, b]]; m = (np.abs(Z[p] - Z[j]) > .12) & (np.abs(Z[p] - Z[j]) < 3.) & ((kp[p] != kp[j]) | (np.abs(p - j) > 12)); p, j = p[m], j[m]
    la = (X[j] - X[p]) * TY[p] - (Y[j] - Y[p]) * TX[p]; lo = (X[p] - X[j]) * TY[j] - (Y[p] - Y[j]) * TX[j]; m = (la > UL[p] - .3) & (la < UR[p] + .3) & (lo > UL[j] - .3) & (lo < UR[j] + .3); p, j = p[m], j[m]; log('kruisende wegen op de grond met hoogteverschil, puntparen', len(p), '> .35 m', (np.abs(Z[p] - Z[j]) > .35).sum())
    if len(p) < 20: break
    g = dtm[np.clip(((hoogte.Y1 - Y[p]) / 5).astype(int), 0, hoogte.H - 1), np.clip((X[p] / 5).astype(int), 0, hoogte.W - 1)] / 100.; lg, hg = np.minimum(Z[p], Z[j]), np.maximum(Z[p], Z[j]); doel = np.where((g > lg - .4) & (g < hg + .4) & (g != 0), np.clip(g, lg, hg), (lg + hg) / 2)
    N_ = np.bincount(p, minlength=len(X)); DZ = np.where(N_ > 0, np.bincount(p, doel - Z[p], minlength=len(X)) / np.maximum(N_, 1), 0.); vast = N_ > 0; af = np.zeros(len(X))
    for c in np.unique(kp[p]):
        a, b = c0[c], c0[c + 1]; k = np.nonzero(vast[a:b])[0]; s = cs[a:b] - cs[a]; dz = DZ[a:b][k]; h = np.abs(s[:, None] - s[k][None]) if len(k) * (b - a) < 4e7 else None
        if h is None: continue
        n_ = h.argmin(1); r = h[np.arange(b - a), n_]; R_ = np.clip(np.abs(dz).max() / .035, 25, 95); w = np.exp(-np.minimum((h ** 2 - r[:, None] ** 2) / 81., 60.)); w = (w * dz).sum(1) / w.sum(1); af[a:b] = w * (1 - glad(np.clip((r - 4) / R_, 0, 1)))
    Z += af
log('hoogtes gelijk')
S.update(X=X, Y=Y, z=Z, bank=BK, TX=TX, TY=TY, U=(U * 100).astype('f4'), TK=TK, TT=TT); np.savez(TMP + 'naden.npz', **S); log('klaar')

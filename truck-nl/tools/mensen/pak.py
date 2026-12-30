"""Alle mensen in één bestand: punten, botgewichten, stoffen en vier detailniveaus, plus de bewegingen.

  python -I pak.py <map npz> <map vel> <map met meshoptimizer> <uitmap> naam ...     (volgorde = nummer in het spel)
"""
import sys, os, json, zlib, subprocess, glob, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from PIL import Image
import skelet as K, vel
ARM = ('Clavicle', 'UpperArm', 'Forearm', 'Hand', 'Finger0', 'Finger2', 'Finger21'); BEEN = ('Thigh', 'Calf', 'Foot', 'Toe0')
BOT = ['Pelvis', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head'] + [f'{z} {b}' for z in 'LR' for b in ARM + BEEN]
HUID, HAAR, BOVEN, BROEK, SCHOEN, OOG, VAST, BRIL = range(8)

def naar(m):
    """elk van de 80 botten hoort bij een van de 28"""
    w = []
    for i, b in enumerate(m.B):
        k = b.replace('Bip01 ', '')
        for z in 'LR':
            if k.startswith(z + ' Finger') and k[8] in '134' and len(k) in (9, 10): k = f'{z} Finger2' if len(k) == 9 else f'{z} Finger21'
            if k.startswith(z + ' Finger') and k[8] == '0': k = f'{z} Finger0'
            if k.startswith(z + ' Finger2') and len(k) > 9: k = f'{z} Finger21'
        j = i
        while k not in BOT: j = m.P[j]; k = 'Pelvis' if j < 0 else m.B[j].replace('Bip01 ', '')
        w.append(BOT.index(k))
    return np.array(w)

def lab(c):
    c = np.asarray(c, 'f8') / 255; c = np.where(c > .04045, ((c + .055) / 1.055) ** 2.4, c / 12.92); x = c @ np.array([[.4124, .2126, .0193], [.3576, .7152, .1192], [.1805, .0722, .9505]]) / [.9505, 1, 1.089]; f = np.where(x > .008856, np.cbrt(x), 7.787 * x + 16 / 116); return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)

def zones(m, v, wb, beeld, toon=False):
    """soort stof per hoekpunt van elke driehoek, per eiland op het vel"""
    _, el = vel.eilanden(m); T = v['uv'][m.tl]; mid = T.mean(1); H, B = beeld.shape[0] * 3 // 4, beeld.shape[1]; kl = beeld[np.clip((mid[:, 1] * H).astype(int), 0, H - 1), np.clip((mid[:, 0] * B).astype(int), 0, B - 1)]
    P = m.co[m.lv[m.tl]]; op = np.linalg.norm(np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]), axis=1) + 1e-12; W = np.zeros((len(m.tl), 28)); q = wb[m.lv[m.tl]].mean(1); W[:] = q; st = v['st']; z = np.zeros(len(m.tl), 'u1'); I = BOT.index
    g = lambda *n: [i for i, b in enumerate(BOT) if b.split()[-1] in n]; hand, voet, been, romp = g('Hand', 'Finger0', 'Finger2', 'Finger21'), g('Foot', 'Toe0'), g('Thigh', 'Calf'), g('Pelvis', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Clavicle', 'UpperArm', 'Forearm')
    gem = lambda t: np.array([np.average(kl[t][:, c], weights=op[t]) for c in range(3)]); t = (st == 0) & (W[:, hand].sum(1) > .8); gez = (st == 1) & (P.mean(1)[:, 1] < np.quantile(P.mean(1)[st == 1][:, 1], .3)); vel_ = lab(gem(t)) if t.any() else lab(gem(gez)); uit = []
    for i in np.unique(el):
        t = el == i; s = st[t][0]
        if s == 1:
            r = np.ptp(T[t].reshape(-1, 2), axis=0); w = P[t].reshape(-1, 3); z[t] = OOG if np.ptp(w, axis=0).max() < .1 and r.max() < .075 and np.abs(w[:, 0]).mean() > .02 else HUID; continue
        if s == 2: z[t] = BRIL if m.mat[m.tm[t][0]].split('_')[-1] == 'glasses' else HAAR; continue
        if s == 3: z[t] = VAST; continue
        a = W[t]; w = op[t]; f = lambda k: (a[:, k].sum(1) * w).sum() / w.sum(); c = gem(t); d = np.linalg.norm((lab(c) - vel_) * [.45, 1, 1]); h, vo, b, r = f(hand), f(voet), f(been), f(romp)
        z[t] = (HUID if d < 22 else VAST) if h > .5 else SCHOEN if vo > .5 and d > 9 else HUID if d < 9 else BROEK if b > .5 else BOVEN
        if toon and w.sum() > .01: uit.append(f"{'huid haar boven broek schoen oog vast bril'.split()[z[t][0]]}({d:.0f} {w.sum()*50:.0f}dm2)")
    if toon: print('   ', *uit)
    return z

def oct_(n):
    n = n / np.maximum(np.abs(n).sum(1, keepdims=True), 1e-9); x, y = n[:, 0].copy(), n[:, 1].copy(); m = n[:, 2] < 0; a, b = x.copy(), y.copy(); x[m] = (1 - np.abs(b[m])) * np.where(a[m] >= 0, 1, -1); y[m] = (1 - np.abs(a[m])) * np.where(b[m] >= 0, 1, -1); return np.stack([x, y], 1)

def ao(P, N, T, V, n=96):
    from embreex import rtcore_scene as rs; from embreex.mesh_construction import TriangleMesh
    s = rs.EmbreeScene(); TriangleMesh(s, V[T].astype('f4')); i = np.arange(n) + .5; r = np.sqrt(i / n); a = i * 2.39996; d = np.stack([r * np.cos(a), r * np.sin(a), np.sqrt(1 - r * r)], 1); h = np.where(np.abs(N[:, :1]) > .9, [[0, 1, 0]], [[1, 0, 0]]); t = np.cross(N, h); t /= np.linalg.norm(t, axis=1, keepdims=True); b = np.cross(N, t); uit = np.zeros(len(P))
    for x, y, z in d: q = t * x + b * y + N * z; k = s.run((P + N * .004).astype('f4'), q.astype('f4'), query='DISTANCE'); uit += np.clip(k / .30, 0, 1)
    return uit / n

def mens(n, npz, velmap, toon=True):
    m = K.Mens(f'{npz}/{n}.npz'); v = np.load(f'{velmap}/{n}.vel.npz'); nb = naar(m); wb = np.zeros((len(m.co), 28)); w0 = m.w / np.maximum(m.w.sum(1, keepdims=True), 1e-9)
    for i, j in enumerate(nb): wb[:, j] += w0[:, i]
    beeld = np.asarray(Image.open(f'{velmap}/{n}_k.webp').convert('RGB')); toon and print(n); z = zones(m, v, wb, beeld, toon); B = v['blijft']; tl = m.tl[B]; hz = np.zeros(len(m.lv), 'u1'); hz[m.tl.ravel()] = np.repeat(z, 3)
    A = np.clip(ao(m.co, puntnormaal(m), m.lv[m.tl], m.co), 0, 1); p = np.round(m.co * 16000).astype(int); nn = np.round(oct_(m.cn) * 100).astype(int); uv = np.clip(np.round(v['uv'] * 65535), 0, 65535).astype(int)
    h = tl.ravel(); key = np.c_[m.lv[h], nn[h], uv[h], hz[h]]; u, ix = np.unique(key, axis=0, return_inverse=True); ix = ix.ravel(); eerst = np.zeros(len(u), int); eerst[ix[::-1]] = h[::-1]; pt = m.lv[eerst]; W = wb[pt]; o = np.argsort(-W, 1)[:, :4]; g = np.take_along_axis(W, o, 1); g[g < .02] = 0; g /= g.sum(1, keepdims=True); G = np.round(g * 255).astype(int); G[:, 0] += 255 - G.sum(1); o[G == 0] = 0
    T = ix.reshape(-1, 3); T = T[(T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 0] != T[:, 2])]; dd = np.round(oct_(m.cn[eerst]) * 127).astype('i1')
    lin = np.where(beeld > 10, ((beeld / 255. + .055) / 1.055) ** 2.4, beeld / 255. / 12.92); mid = v['uv'][m.tl].mean(1); H = beeld.shape[0] * 3 // 4; q = lin[np.clip((mid[:, 1] * H).astype(int), 0, H - 1), np.clip((mid[:, 0] * beeld.shape[1]).astype(int), 0, beeld.shape[1] - 1)]; P = m.co[m.lv[m.tl]]; op = np.linalg.norm(np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]), axis=1); kl = [[round(float(np.average(q[z == k][:, c], weights=op[z == k])), 4) for c in range(3)] if (z == k).any() else [.2, .2, .2] for k in (BOVEN, BROEK, SCHOEN)]
    return m, kl, dict(p=p[pt].astype('i2'), n=dd, uv=uv[eerst].astype('u2'), b=o.astype('u1'), w=G.astype('u1'), z=hz[eerst], ao=np.round(A[pt] * 255).astype('u1')), T, m.cn[eerst]

def puntnormaal(m):
    n = np.zeros_like(m.co); np.add.at(n, m.lv, m.cn); n[np.linalg.norm(n, axis=1) < 1e-6] = [0, 0, 1]; return n / np.linalg.norm(n, axis=1, keepdims=True)

def lod(T, d, N, mo, doel):
    """detailniveaus met meshoptimizer; ook de volgorde van de punten"""
    js = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'lod.mjs'); inp = json.dumps(dict(n=len(d['p']), t=T.size, doel=doel)).encode(); f = np.c_[d['p'] / 16000., N * .5, d['uv'] / 65535., d['z'][:, None] * 1.].astype('<f4'); r = subprocess.run(['node', js, mo], input=len(inp).to_bytes(4, 'little') + inp + f.tobytes() + T.astype('<u4').tobytes(), capture_output=True)
    if r.returncode: raise SystemExit(r.stderr.decode()[-900:])
    a = np.frombuffer(r.stdout, '<u4'); L = a[:len(doel) + 1]; q = a[len(doel) + 1:]; ns = q[:len(d['p'])]; q = q[len(d['p']):]; uit = []; s = 0
    for l in L[:len(doel) + 1]: uit.append(q[s:s + l]); s += l
    return ns, uit

def zolen(m):
    """hiel en teen in het assenstelsel van voet en tenen: daarmee zet het spel de voeten op de grond"""
    uit = []
    for z in 'LR':
        f, t = m.B.index(f'Bip01 {z} Foot'), m.B.index(f'Bip01 {z} Toe0'); w = m.w[:, [f, t]].sum(1) > .5 * m.w.sum(1); p = m.co[w]; laag = p[p[:, 2] < p[:, 2].min() + .02]; h, e = laag[np.argmax(laag[:, 1])], laag[np.argmin(laag[:, 1])]
        for q, b in ((h, f), (e, t)): uit.append((m.Gi[b] @ [*q, 1])[:3])
    return np.array(uit)

def beweging(f, hz):
    """een beweging als xyz van de plaatselijke draaiing per bot (w >= 0) plus de plek van het bekken"""
    from scipy.spatial.transform import Rotation as R, Slerp
    a = K.Loop(f); d = (a.n - 1) / a.fps; n = max(8, round(d * hz)); t = np.arange(n) / n * (a.n - 1); q = []
    for b in BOT: r = R.from_matrix(np.array([(lambda u, s, v: u @ v)(*np.linalg.svd(x[:3, :3])) for x in a.L[:, a.B.index('Bip01 ' + b)]])); q.append(Slerp(np.arange(a.n), r)(t).as_quat(canonical=True)[:, :3])
    p = a.L[:, a.B.index('Bip01 Pelvis'), :3, 3]; p = np.stack([np.interp(t, np.arange(a.n), p[:, c]) for c in range(3)], 1); return n, d, a.v, np.round(np.stack(q, 1) * 32767).astype('<i2'), np.round(p * 16000).astype('<i2')

LOOP = ['walk_neutral_01', 'walk_neutral_02', 'walk_neutral_03', 'walk_slow_01', 'walk_stroll_01', 'walk_fast_01', 'walk_cool_01', 'walk_self-assured', 'run_neutral_01', 'run_fast_01', 'idle_neutral_01', 'idle_neutral_03', 'idle_neutral_05', 'idle_look_around_01', 'idle_waiting_01', 'cell_phone_textmessage', 'cell_phone_talk_01', 'gestic_talk_neutral_01', 'gestic_talk_relaxed_01', 'gestic_listen_neutral_01', 'gestic_listen_relaxed_01', 'hold_bag_idle', 'gestic_talk_angry_01', 'wave_01', 'sit_chair_idle_neutral_01', 'sit_chair_idle_look_around', 'crouch_idle', 'work_mid']

def pers(kop, buf, f):
    k = json.dumps(kop, separators=(',', ':')).encode(); k += b' ' * (-len(k) % 4); raw = b'MENS' + len(k).to_bytes(4, 'little') + k + buf; c = zlib.compressobj(9, zlib.DEFLATED, -15); z = c.compress(raw) + c.flush(); open(f, 'wb').write(z); print(os.path.basename(f), len(raw) // 1024, 'kB ->', len(z) // 1024, 'kB')

def delta(a): a = np.asarray(a); d = a.copy(); d[1:] = a[1:] - a[:-1]; d = d.astype(a.dtype); u = np.frombuffer(d.tobytes(), 'u1').reshape(-1, a.itemsize) if a.itemsize > 1 else d.view('u1').reshape(-1, 1); return u.T.tobytes()

if __name__ == '__main__':
    npz, velmap, mo, uit, *N = sys.argv[1:]; os.makedirs(uit, exist_ok=True); kop = dict(bot=BOT, ouder=None, mens=[]); buf = b''
    for n in N:
        m, kl, d, T, nr = mens(n, npz, velmap); ns, L = lod(T, d, nr, mo, [2400, 760, 200]); o = np.argsort(ns); keep = ns[o] < 0xffffffff; o = o[keep]; d = {k: a[o] for k, a in d.items()}
        I = [m.B.index('Bip01 ' + b) for b in BOT]; ou = []
        for i in I:
            p = m.P[i]
            while p >= 0 and p not in I: p = m.P[p]
            ou.append(I.index(p) if p >= 0 else -1)
        assert kop['ouder'] in (None, ou); kop['ouder'] = ou; r = np.array([m.G0[i][:3] for i in I]).astype('<f4'); T_ = np.array([(np.linalg.inv(m.G0[I[p]]) @ m.G0[i])[:3, 3] if p >= 0 else m.G0[i][:3, 3] for i, p in zip(I, ou)]).astype('<f4'); st = len(buf); buf += r.tobytes() + T_.tobytes() + zolen(m).astype('<f4').tobytes()
        for k in ('p', 'n', 'uv', 'b', 'w', 'z', 'ao'):
            a = d[k] if d[k].ndim > 1 else d[k][:, None]
            for c in range(a.shape[1]): buf += delta(a[:, c]) if k != 'w' else a[:, c].tobytes()
        for l in L: buf += delta(l.astype('<u2'))
        kop['mens'].append(dict(naam=n, v=len(d['p']), i=[len(l) for l in L], h=round(float(m.hoogte), 3), bek=round(float(m.G0[m.bek][2, 3]), 4), kl=kl, op=st)); print('   punten', len(d['p']), 'driehoeken', [len(l) // 3 for l in L], 'hoogte', round(float(m.hoogte), 3), flush=True)
    pers(kop, buf, f'{uit}/mens.bin'); kop = dict(stand=K.STAND, loop=[]); buf = b''
    for g in 'mf':
        for l in LOOP:
            f = next((x for x in (f'{npz}/{g}_{l}.npz', f'{npz}/{g}_{l}_01.npz') if os.path.exists(x)), None)
            if not f: continue
            n, d, v, q, p = beweging(f, 20 if 'walk' in l or 'run' in l else 8); kop['loop'].append(dict(naam=f'{g}_{l}', n=n, d=round(d, 4), v=round(float(v), 4), op=len(buf)))
            for a in (q.reshape(n, -1), p): buf += b''.join(delta(a[:, c]) for c in range(a.shape[1]))
    pers(kop, buf, f'{uit}/loop.bin')

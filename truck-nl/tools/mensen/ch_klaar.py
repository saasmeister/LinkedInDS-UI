"""Alles voor de eigen chauffeur klaarzetten in public/assets/ch: ch.bin, plaatjes en wimpers. De keuzeplaatjes in kiek/ blijven staan.

  CH=<werkmap met uit/> python ch_klaar.py
"""
import os, glob, shutil, json, zlib, numpy as np
from PIL import Image
U = os.path.join(os.environ['CH'], 'uit', ''); D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/assets/ch', ''); os.makedirs(D, exist_ok=True)
raw=zlib.decompress(open(U+'ch.bin','rb').read(),-15); n=int.from_bytes(raw[4:8],'little'); J=json.loads(raw[8:8+n]); b=raw[8+n:]
def rij(r):
    o,m,k,t=r; T=np.dtype(t if t[0]!='i' and t[0]!='u' else '<'+t); s=T.itemsize; A=np.zeros((m,k),T)
    for c in range(k): u=np.frombuffer(b,'u1',m*s,o).reshape(s,m).T.copy(); d=np.frombuffer(u.tobytes(),T); A[:,c]=np.cumsum(d.astype('i8')).astype(T); o+=m*s
    return A
w=J['wimper']; uv=rij(w['uv'])/8192; print('wimpers uv',uv.min(0),uv.max(0),'driehoeken',w['T'][1])
im=Image.open(U+'k1_o.webp'); print(im.size,im.mode)
ids=[q['id'] for q in J['gezicht']+J['haar']+J['baard']+J['kleed']]; L=[]
for i in ids:
    for s in 'knoh':
        f=U+f'{i}_{s}.webp'
        if os.path.exists(f): L.append(f)
L+=[U+'hals_m.webp',U+'hals_v.webp',U+'oog.webp',U+'ch.bin']
for f in glob.glob(D+'*.webp')+glob.glob(D+'ch.bin'): os.remove(f)
for f in L: shutil.copy(f,D)
im.save(D+'wimper.webp',quality=80,method=6,exact=True) if im.width<=512 else im.resize((768,768*im.height//im.width),Image.LANCZOS).save(D+'wimper.webp',quality=80,method=6,exact=True)
print(len(L),'bestanden',sum(os.path.getsize(f) for f in glob.glob(D+'*.*'))//1024//1024,'MB'); ont=[i for i in ids if not os.path.exists(D+i+'_k.webp')]; print('ontbreekt',ont)

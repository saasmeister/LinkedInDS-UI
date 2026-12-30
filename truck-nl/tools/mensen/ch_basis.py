"""Eerste stap voor de eigen chauffeur: per hoofdfoto de huid, wenkbrauwen, haren en baard uit elkaar halen, en twee kale basishuiden maken.

  CH=<werkmap met tex/ en koppen.txt> python ch_basis.py [namen]   schrijft naar <werkmap>/lagen
"""
import sys, time, os, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); S = os.path.join(os.environ['CH'], '')
from kap import *; from huid import *; from ch_keuze import KAAL_M, KAAL_V
from concurrent.futures import ProcessPoolExecutor
LANGH='Female_Adult_03 Female_Adult_05 Female_Adult_08 Female_Adult_14 Business_Female_02 Business_Female_03 Female_Adult_12 Male_Adult_01 Medical_Male_01 Business_Male_01 Female_Party_01'.split(); ZONDEROOR=LANGH+['Female_Adult_13','Male_Adult_18']; BAARDEN='Male_Adult_05 Male_Adult_04 Male_Adult_17 Construction_Male_01 Sports_Male_01 Police_Male_07 Delivery_Male_01 Medical_Male_03 Business_Male_05 Wood_Male_01 Police_Male_01 Sports_Male_03 Male_Adult_18'.split(); GRIJS='Male_Adult_05 Construction_Male_01'.split()
def basis():
    B=lin(lees(S+'tex/Business_Male_04.head_color.webp')); return vul(B,(B.max(2)>.0008).astype('f4'))
def doe(n):
    uit=S+f'lagen/{n}.npz'
    if os.path.exists(uit): return
    t=time.time(); B=np.load(S+'lagen/_kaal.npy'); G=np.load(S+'lagen/_glad.npy') if n in BAARDEN else None; f=Foto(S+f'tex/{n}.head_color.webp',B,G,n in LANGH,n not in ZONDEROOR,n in GRIJS); hu,A=f.brauw(); q=lambda x:(np.clip(x,0,1)*255+.5).astype('u1'); d=dict(huid=q(srgb(hu)),brauw=q(A),haar=q(f.a),H=q(srgb(klein(f.H,8))),eigen=q(klein(f.eigen,4)))
    if G is not None: d.update(baard=q(f.b),Hb=q(srgb(klein(f.Hb,8))))
    np.savez(uit,**d); print(n,round(time.time()-t,1),'s',flush=True)
if __name__=='__main__':
    os.makedirs(S+'lagen',exist_ok=True)
    if not os.path.exists(S+'lagen/_glad.npy'):
        B=basis(); np.save(S+'lagen/_kaal.npy',B); f=Foto(S+'tex/Male_Adult_16.head_color.webp',B); np.save(S+'lagen/_glad.npy',f.brauw()[0].astype('f4'))
    N=sys.argv[1:] or open(S+'koppen.txt').read().split()
    with ProcessPoolExecutor(3) as p: list(p.map(doe,N))
    for g,(b,h) in (('m',KAAL_M),('v',KAAL_V)): np.save(S+f'lagen/_kaal_{g}.npy',kale_huid(S+'tex',b,h))
    print('KLAAR')

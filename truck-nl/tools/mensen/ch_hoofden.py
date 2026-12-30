"""Gezichten, kapsels en baarden als plaatjes voor het spel + gegevens (json), uit de foto's van Rocketbox.

  CH=<werkmap met tex/, npz/ en lagen/> python ch_hoofden.py [ids]   schrijft naar <werkmap>/uit
"""
import sys, time, os, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); S = os.path.join(os.environ['CH'], '')
from kap import *; from ch_keuze import *; from kop import Hoofd
from concurrent.futures import ProcessPoolExecutor
U=S+'uit/'; H62=int(.62*W)
BAARDEN={'Male_Adult_05','Male_Adult_04','Male_Adult_17','Construction_Male_01','Sports_Male_01','Police_Male_07','Delivery_Male_01','Medical_Male_03','Business_Male_05','Wood_Male_01','Police_Male_01'}; GRIJS={'Male_Adult_05'}
BVAK=dict(b1=(.12,.9,None),b2=(.35,.85,[(.405,.355),(.50,.345),(.595,.355),(.60,.42),(.60,.56),(.40,.56),(.40,.42)]),b3=(.42,.95,None),b4=(.16,.9,[(.425,.352),(.50,.345),(.575,.352),(.596,.405),(.66,.415),(.715,.375),(.73,.44),(.70,.515),(.62,.565),(.50,.585),(.38,.565),(.30,.515),(.27,.44),(.285,.375),(.34,.415),(.404,.405)]),b5=(.22,.9,None),b6=(.18,.8,[(.415,.355),(.50,.345),(.585,.355),(.59,.42),(.555,.425),(.50,.405),(.445,.425),(.41,.42)]),b7=(.25,.85,[(.43,.43),(.57,.43),(.58,.50),(.50,.515),(.42,.50)]))
norm=lambda n:lees(S+f'tex/{n}.head_normal.webp',1024)
def los(n):
    """masker van losse haarstukken in de hoofdfoto (staart, knot)"""
    h=Hoofd(S+f'npz/{n}.npz'); g=h.soort==3; m=Image.new('L',(W,W)); d=ImageDraw.Draw(m)
    for t in h.uv[g]: d.polygon([(x*W,(1-y)*W) for x,y in t],fill=255)
    return maximum_filter(np.asarray(m,'f4')/255,9) if g.any() else np.zeros((W,W),'f4')
def bewaar_n(f,N,n,H=None):
    im=Image.fromarray((np.clip(N,0,1)*255+.5).astype('u1')); im=im if im.width==n else im.resize((n,round(n*im.height/im.width)),Image.LANCZOS); im.save(f,quality=88,method=5)
def gezicht(a):
    id,n=a; f=U+f'{id}.json'
    if os.path.exists(f): return
    t0=time.time(); K=np.load(S+f'lagen/_kaal_{"v" if n.startswith(("Female","Business_Female")) or "Female" in n else "m"}.npy'); G=np.load(S+'lagen/_glad.npy') if n in BAARDEN else None; LH={'Female_Adult_03','Female_Adult_05','Female_Adult_14','Business_Female_02'}; F=Foto(S+f'tex/{n}.head_color.webp',K,G,n in LH,n not in LH and n!='Female_Adult_13',n in GRIJS,n in {'Female_Adult_13','Business_Female_02','Female_Adult_14','Female_Adult_03'},True,n=='Female_Adult_03'); hu,A=F.brauw(); rgb(U+f'{id}_k.webp',hu[:H62],W,84,A[:H62])
    g=veelhoek(ZEKER,W)*(1-veelhoek(OOG+MOND+NEUS+WENKBR,W,8)); toon=(hu*g[...,None]).sum((0,1))/g.sum(); br=(F.C*A[...,None]).sum((0,1))/max(1,A.sum()); N=norm(n); B=norm('Business_Male_04'); e=klein(F.eigen,2)[...,None]; e=gaussian_filter(e[...,0],3)[...,None]; bewaar_n(U+f'{id}_n.webp',(N*e+B*(1-e))[:int(.62*1024)],1024)
    json.dump(dict(id=id,bron=n,toon=[round(float(x),4) for x in toon],hals=[round(float(x),4) for x in F.rh],brauw=[round(float(x),4) for x in br]),open(f,'w')); print(id,n,round(time.time()-t0,1),'s',flush=True)
def haar(a):
    id,n,naam,lang,pony=a; f=U+f'{id}.json'
    if os.path.exists(f): return
    t0=time.time(); v='Female' in n; K=np.load(S+f'lagen/_kaal_{"v" if v else "m"}.npy'); oren=n not in {'Female_Adult_03','Female_Adult_05','Female_Adult_08','Female_Adult_14','Business_Female_02','Business_Female_03','Female_Adult_12','Male_Adult_01','Medical_Male_01','Business_Male_01','Female_Party_01','Female_Adult_13'}; F=Foto(S+f'tex/{n}.head_color.webp',K,np.load(S+'lagen/_glad.npy') if n in BAARDEN else None,bool(lang),oren,False,bool(pony)); q=los(n); zw=(F.C.max(2)<.0008).astype('f4'); q=q*(1-zw); al=np.maximum(F.a,q); H=F.H*(1-q[...,None])+F.C*q[...,None]; L,mu,sd=helder(F.C,al,H,F.S0*(1-q[...,None])+F.C*q[...,None]*0); rnd=(1-stap(4,30,distance_transform_edt(al>.25)))*(1-q); L=np.minimum(L,1.12*rnd+9*(1-rnd)); al=al*(1-veelhoek(PONY,W,7)*(1-q)) if pony and n!='Female_Adult_12' else al*(1-stap(1.7,2.4,gaussian_filter(L*al,7)/np.maximum(gaussian_filter(al,7),.02))*(1-q)) if pony else al; bewaar(U+f'{id}_k.webp',L,al,1536,78); bewaar_n(U+f'{id}_n.webp',norm(n),1024)
    h=al>.95; kl=np.median(F.C[h],0) if h.sum()>500 else F.H.mean((0,1)); d=dict(id=id,bron=n,naam=naam,kleur=[round(float(x),4) for x in kl],los=int(q.sum()>50))
    p=S+f'tex/{n}.opacity_color.webp'
    if os.path.exists(p):
        im=Image.open(p).convert('RGBA'); x=np.asarray(im,'f4')/255; C=lin(x[...,:3]); al=x[...,3]; w=al; Hk=(C*w[...,None]).sum((0,1))/w.sum(); L,_,_=helder(C,np.where(al>.5,1,al).astype('f4'),np.broadcast_to(Hk,C.shape).astype('f4')); u=vul(np.dstack([L,L,L]),(al>.35).astype('f4'))[...,0] if im.width==im.height else L; bewaar(U+f'{id}_o.webp',u,al,min(1536,im.width),78); d['kaart']=[round(float(x),4) for x in Hk]
    json.dump(d,open(f,'w')); print(id,n,'dekking',round(F.deel,2),'contrast',round(sd,2),round(time.time()-t0,1),'s',flush=True)
def baard(a):
    id,n,naam=a; f=U+f'{id}.json'
    if os.path.exists(f): return
    t0=time.time(); K=np.load(S+'lagen/_kaal_m.npy'); F=Foto(S+f'tex/{n}.head_color.webp',K,np.load(S+'lagen/_glad.npy'),n in {'Male_Adult_18'},True,n in GRIJS); lo,hi,vk=BVAK[id]; ab=np.clip((F.b-lo)/(hi-lo),0,1)*(veelhoek([vk],W,14) if vk else 1); L,mu,sd=helder(F.C,ab,F.Hb,F.Sb); y0,y1,x0,x1=int(.32*W),int(.66*W),int(.25*W),int(.75*W); bewaar(U+f'{id}_k.webp',L[y0:y1,x0:x1],ab[y0:y1,x0:x1],1024,78); bewaar_n(U+f'{id}_n.webp',norm(n)[int(.32*1024):int(.66*1024),256:768],512); h=ab>.8; kl=np.median(F.C[h],0) if h.sum()>500 else F.Hb.mean((0,1)); json.dump(dict(id=id,bron=n,naam=naam,kleur=[round(float(x),4) for x in kl],vak=[.25,.32,.75,.66]),open(f,'w')); print(id,n,'baard',round(F.bdeel,2),round(time.time()-t0,1),'s',flush=True)
def werk(w): return {'g':gezicht,'h':haar,'b':baard}[w[0]](w[1])
if __name__=='__main__':
    os.makedirs(U,exist_ok=True); L=[('g',x) for x in GEZ]+[('h',x) for x in HAAR]+[('b',x) for x in BAARD]
    if len(sys.argv)>1: L=[x for x in L if x[1][0] in sys.argv[1:]]
    with ProcessPoolExecutor(3) as p: list(p.map(werk,L))
    print('KLAAR')

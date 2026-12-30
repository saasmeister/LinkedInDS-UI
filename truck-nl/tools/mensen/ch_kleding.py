"""Kleding, hals en ogen als plaatjes voor het spel.

  CH=<werkmap> python ch_kleding.py [ids]   zonder ids ook de hals en de ogen
"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); S = os.path.join(os.environ['CH'], '')
from kap import *; from ch_keuze import *
from concurrent.futures import ProcessPoolExecutor
U=S+'uit/'
WEG={'d10':[(876,468,1172,560,-100),(770,950,888,1026,92)]}   # opdruk die niet bij een chauffeur hoort: vak en hoe ver verderop de stof vandaan komt
def zonder(C,L):
    x=np.asarray(C,'f4').copy()
    for x0,y0,x1,y1,dy in L:
        b,h=x1-x0,y1-y0; t=(np.arange(h)[:,None,None]+.5)/h; g=lambda a:gaussian_filter(a,(0,5,0)); laag=g(x[y0-10:y0-2,x0:x1].mean(0,keepdims=True))*(1-t)+g(x[y1+2:y1+10,x0:x1].mean(0,keepdims=True))*t; p=x[y0+dy:y1+dy,x0:x1]; x[y0:y1,x0:x1]=laag+(p-gaussian_filter(p,(12,12,0)))
    return Image.fromarray(np.clip(x+.5,0,255).astype('u1'))
SCHADUW={'d2':(870,400,1178,700,.55,5),'d4':(860,520,1190,860,.55,3)}   # rug waarop de schaduw van lang haar is meegeschilderd: vak, vanaf welk deel van de helderheid, vervaging
def egaal(C,q):
    x0,y0,x1,y1,g,s=q; x=lin(np.asarray(C,'f4')/255); d=x[y0:y1,x0:x1]; L=d@np.array([.2126,.7152,.0722],'f4'); stof=(d.max(-1)-d.min(-1)<.10*np.maximum(d.max(-1),.02)+.012); rest=stof&(L>.02); ref=np.quantile(L[rest],.80); stof&=L>.0008; w=stof.astype('f4'); laag=gaussian_filter(L*w,s)/np.maximum(gaussian_filter(w,s),1e-3); k=np.clip(ref/np.maximum(laag,1e-4),1,30); k=np.where(laag<ref*g*1.35,k,1+(k-1)*0); k=gaussian_filter(k,1.2)
    ruis=d/np.maximum(laag[...,None],1e-4); goed=np.clip((laag/ref-.02)/.10,0,1)[...,None]; d2=ref*np.clip(ruis,.6,1.5)*goed+ref*(1-goed)*(x[y0-(y1-y0):y0,x0:x1]/np.maximum(gaussian_filter(x[y0-(y1-y0):y0,x0:x1]@np.array([.2126,.7152,.0722],'f4'),9)[...,None],1e-4)); m=gaussian_filter((stof&(k>1.02)).astype('f4'),1.5)[...,None]*stof[...,None]; x[y0:y1,x0:x1]=d*(1-m)+d2*m; return Image.fromarray((np.clip(srgb(x),0,1)*255+.5).astype('u1'))
def huidvlak(C,q):
    x0,y0,x1,y1=q; x=lin(np.asarray(C,'f4')/255); d=x[y0:y1,x0:x1]; L=d@np.array([.2126,.7152,.0722],'f4'); huid=(d[...,0]/np.maximum(d[...,2],.002)>1.6)&(L>.03); w=huid.astype('f4'); laag=gaussian_filter(L*w,9)/np.maximum(gaussian_filter(w,9),1e-3); ref=np.quantile(L[huid],.72); m=gaussian_filter(w,1.2)*w; k=1+(np.clip(ref/np.maximum(laag,1e-3),.9,3)-1)*m; x[y0:y1,x0:x1]=d*k[...,None]; return Image.fromarray((np.clip(srgb(x),0,1)*255+.5).astype('u1'))
def nek(H):
    # de achterkant van de nek is bij vrouwen donker geschilderd (haar eroverheen): terug naar de helderheid van de voorkant
    x=lin(np.asarray(H,'f4')/255); h,b=x.shape[:2]; L=x@np.array([.2126,.7152,.0722],'f4'); huid=(x[...,0]/np.maximum(x[...,2],.002)>1.25)&(L>.02); u=np.arange(b)[None]/b; zij=np.repeat(stap(.13,.24,np.abs(u-.5)),h,0); zij[int(.62*h):]=np.minimum(zij[int(.62*h):],stap(.20,.30,np.abs(np.repeat(u,h-int(.62*h),0)-.5))); w=huid.astype('f4'); laag=gaussian_filter(L*w,16)/np.maximum(gaussian_filter(w,16),1e-3); v=huid[int(.10*h):int(.34*h),int(.34*b):int(.66*b)]; ref=np.quantile(L[int(.10*h):int(.34*h),int(.34*b):int(.66*b)][v],.6); k=np.clip(ref/np.maximum(laag,1e-3),1,2.8); k=1+(k-1)*zij*w; return Image.fromarray((np.clip(srgb(x*k[...,None]),0,1)*255+.5).astype('u1'))
def kleed(a):
    id,n,_=a; C=Image.open(S+f'tex/{n}.body_color.webp').convert('RGB'); N=Image.open(S+f'tex/{n}.body_normal.webp').convert('RGB'); C=C if C.width==2048 else C.resize((2048,2048),Image.LANCZOS); C=zonder(C,WEG[id]) if id in WEG else C; C=egaal(C,SCHADUW[id]) if id in SCHADUW else C; C=huidvlak(C,(860,620,1200,836)) if id=='d2' else C; C.save(U+f'{id}_k.webp',quality=82,method=6); H=Image.open(S+f'tex/{n}.head_color.webp').convert('RGB'); H=H if H.width==2048 else H.resize((2048,2048),Image.LANCZOS); H=H.crop((0,942,2048,1843)).resize((1280,563),Image.LANCZOS); H=nek(H) if id[0]=='d' else H; H.save(U+f'{id}_h.webp',quality=82,method=6); N.resize((1024,1024),Image.LANCZOS).save(U+f'{id}_n.webp',quality=86,method=6); return id,C.size,os.path.getsize(U+f'{id}_k.webp')//1024,os.path.getsize(U+f'{id}_n.webp')//1024
def hals():
    for g in 'mv':
        K=np.load(S+f'lagen/_kaal_{g}.npy').astype('f4'); y0,y1=int(.42*W),int(.90*W); Image.fromarray((np.clip(srgb(K[y0:y1]),0,1)*255+.5).astype('u1')).save(U+f'hals_{g}.webp',quality=86,method=6); print('hals',g,os.path.getsize(U+f'hals_{g}.webp')//1024,'kB')
def oog():
    # mond en oog van het voorbeeldhoofd; de iris wordt grijs met een masker, dan kan hij elke kleur krijgen
    C=lin(lees(S+'tex/Business_Male_04.head_color.webp')); y0,x1=int(.60*W),int(.36*W); cx,cy,r=.2634*W,.9323*W,35.; Y,X=np.mgrid[0:W,0:W].astype('f4'); d=np.hypot(X+.5-cx,Y+.5-cy); a=np.arctan2(Y+.5-cy,X+.5-cx)
    # glansplek van de studiolamp weghalen: per straal het rustige gemiddelde over de hoek, met de vezels van de donkere kant
    uit=C.copy(); ph=np.linspace(-np.pi,np.pi,256,endpoint=False); from scipy.ndimage import map_coordinates
    P=np.stack([map_coordinates(C[...,c],[cy-.5+np.sin(ph)[:,None]*np.arange(0,44,.5)[None],cx-.5+np.cos(ph)[:,None]*np.arange(0,44,.5)[None]],order=1) for c in range(3)],-1); L=P.mean(-1); hl=L>np.quantile(L,.55,axis=0)[None]*1.45+.01; hl=maximum_filter(hl.astype('f4'),(9,7),mode=('wrap','nearest'))>0; med=np.array([[np.median(P[~hl[:,j],j,c]) if (~hl[:,j]).sum()>20 else np.quantile(P[:,j,c],.25) for c in range(3)] for j in range(P.shape[1])]); V=P/np.maximum(med[None],1e-4); V=np.where(hl[...,None],np.roll(V,128,0),V); V=np.where(np.roll(hl,128,0)[...,None]&hl[...,None],1.,V); Q=np.clip(V,.4,2.2)*med[None]
    g=d<43.5; ai=((a[g]+np.pi)/(2*np.pi)*256)%256; di=np.clip(d[g]*2,0,P.shape[1]-1.01)
    for c in range(3): uit[...,c][g]=map_coordinates(np.concatenate([Q[...,c],Q[:2,:,c]]),[ai,di],order=1)
    k=1-stap(40,43.5,d); uit=uit*k[...,None]+C*(1-k[...,None]); iris=stap(11.5,14.5,d)*(1-stap(32.5,37.5,d)); l=uit@np.array([.2126,.7152,.0722],'f4'); m=l[iris>.9].mean(); print('iris helderheid',m,'kleur',uit[iris>.9].mean(0)); grijs=np.clip(l/m*.18,0,1); uit=uit*(1-iris[...,None])+grijs[...,None]*iris[...,None]
    z=(slice(y0,W),slice(0,x1)); rgb(U+'oog.webp',uit[z],x1,92,iris[z]); im=Image.open(U+'oog.webp'); print('oog',im.size,im.mode,os.path.getsize(U+'oog.webp')//1024,'kB'); N=Image.open(S+'tex/Business_Male_04.head_normal.webp').convert('RGB'); print(N.size)
    # controleblad: het oog in een paar kleuren
    s=int(.2634*W)-90,int(.9323*W)-90; a_=np.asarray(im.convert('RGBA'),'f4')/255; c_=a_[...,:3]; h=np.dstack([c_*(1-a_[...,3:])+srgb(lin(c_)/.18*np.array(q,'f4'))*a_[...,3:] for q in [(.18,.18,.18)]]); B=[]
    for q in [(.055,.10,.16),(.05,.075,.035),(.075,.035,.012),(.022,.010,.005),(.12,.13,.13)]: B.append(np.clip(c_*(1-a_[...,3:])+srgb(lin(c_)/.18*np.array(q,'f4'))*a_[...,3:],0,1)[s[1]-y0:s[1]-y0+180,s[0]:s[0]+180])
    Image.fromarray((np.concatenate(B,1)*255).astype('u1')).resize((1800,360),Image.LANCZOS).save(U+'../iris.png')
if __name__=='__main__':
    if len(sys.argv)<2: hals(); oog()
    with ProcessPoolExecutor(3) as p:
        for x in p.map(kleed,[k for k in KLE if len(sys.argv)<2 or k[0] in sys.argv[1:]]): print(*x,flush=True)

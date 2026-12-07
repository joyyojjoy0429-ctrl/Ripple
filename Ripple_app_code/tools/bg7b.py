import math,os,numpy as np,cv2
from PIL import Image
S=1920/1672
base=np.array(Image.open('music2_clean.png').convert('RGB').resize((1920,1080),Image.LANCZOS)).astype(np.float32)
lat=np.load('lat.npz');I,J,X,Y=lat['I'],lat['J'],lat['x']*S,lat['y']*S
cols=np.unique(I);jmax={c:J[I==c].max() for c in cols};jmin={c:J[I==c].min() for c in cols}
FPS=30;DUR=8;BEAT=.5;N=FPS*DUR
x0,y0,x1,y1=1230,400,1560,760;SS=3;R=1.85*S
rng=np.random.default_rng(4);ph=rng.uniform(0,6.28,(len(cols),3))
os.makedirs('bg7b',exist_ok=True)
yy,xx=np.mgrid[0:(y1-y0)*SS,0:(x1-x0)*SS].astype(np.float32)
def level(t):
    nb=int(t/BEAT);dt=t-nb*BEAT;acc=1.0 if nb%2==0 else .72
    kick=acc*math.exp(-dt*5.5)
    out={}
    for k,c in enumerate(cols):
        u=(c-cols.min())/(cols.max()-cols.min())
        prof=.55+.45*math.sin(math.pi*u)          # fuller in the middle
        wob=.5+.3*math.sin(2*math.pi*t*2/DUR+ph[k,0])+.2*math.sin(2*math.pi*t*5/DUR+ph[k,1])
        jit=.5+.5*math.sin(nb*1.7+ph[k,2])        # each beat a new shape
        L=jmax[c]-jmin[c]+1
        out[c]=L*(.16+.62*kick*prof*(.45+.55*jit)+.10*wob)
    ks=list(cols);vals=np.array([out[c]/(jmax[c]-jmin[c]+1) for c in ks])
    w=np.exp(-0.5*(np.arange(-3,4)/1.3)**2);w/=w.sum();sm=np.convolve(np.pad(vals,3,mode='edge'),w,'valid')
    return {c:sm[i]*(jmax[c]-jmin[c]+1) for i,c in enumerate(ks)}
for f in range(N):
    t=f/FPS;lv=level(t)
    v=np.array([np.clip(lv[c]-(jmax[c]-j),0,1) for c,j in zip(I,J)],np.float32)
    lay=np.zeros_like(yy)
    for a,b,w in zip(X,Y,v):
        if w<=0.01:continue
        cx_,cy_=(a-x0)*SS,(b-y0)*SS;r=R*SS
        i0,i1=int(cy_-r-2),int(cy_+r+3);j0,j1=int(cx_-r-2),int(cx_+r+3)
        d=np.hypot(xx[i0:i1,j0:j1]-cx_,(yy[i0:i1,j0:j1]-cy_)*1.08)
        lay[i0:i1,j0:j1]=np.maximum(lay[i0:i1,j0:j1],np.clip(r-d+.5,0,1)*w)
    lay=cv2.resize(lay,(x1-x0,y1-y0),interpolation=cv2.INTER_AREA)
    g1=cv2.GaussianBlur(lay,(0,0),3.5);g2=cv2.GaussianBlur(lay,(0,0),16)
    out=base.copy();reg=out[y0:y1,x0:x1]
    dot=np.array([255,250,240],np.float32);warm=np.array([255,214,160],np.float32)
    glow=(g1*.55+g2*1.1)[...,None]
    reg=reg+warm*glow*.35
    a=np.clip(lay,0,1)[...,None]
    reg=reg*(1-a)+dot*a
    out[y0:y1,x0:x1]=reg
    Image.fromarray(out.clip(0,255).astype(np.uint8)).save(f'bg7b/{f:04d}.jpg',quality=94)
print('ok')

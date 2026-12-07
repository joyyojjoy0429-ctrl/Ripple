import json,sys,subprocess,os,math
from PIL import Image,ImageDraw,ImageFont,ImageFilter
FR='frames';N=len(os.listdir(FR))
marks=dict(json.load(open('marks.json'))) if os.path.exists('marks.json') else {'intro':0,'ocean':75,'session':10**9}
W,H=1920,1080;BG=(233,231,226);INK=(30,29,27);GR=(120,114,106);LG=(185,180,172)
F=lambda n,s:ImageFont.truetype(n,s)
import glob
def ff(pat):return glob.glob(f'/usr/share/fonts/**/{pat}',recursive=True)[0]
D_='/usr/share/fonts/opentype/inter/'
IS=D_+'Inter-SemiBold.otf';IR=D_+'Inter-Regular.otf';IDS=D_+'InterDisplay-SemiBold.otf'
JP='/usr/share/fonts/opentype/ipafont-gothic/ipagp.ttf'
CH=[('ocean','Ocean','傾きに応える光'),('session','Session','吸う動作に応える光'),('encounter','Encounter','出会いを記憶する'),('ox','O or X','会話のきっかけに'),('custom','Customize','自分だけの光'),('friends','Friends','つながりを記録する')]
STEPS={'ocean':['Tilt it in 3D. The light flows like water and settles.','Or in 2D: touch it, and the light follows your finger.'],
 'session':['Insert the stick. The lid slides open on its curve.','The light fades, then slowly fills back from the stick.','Ready: the lit dots flash twice.','Hold to inhale. Let go to exhale.'],
 'encounter':['Choose what flows to them: the count, an icon or a drawing.','Clink. Yours shows on their Ripple, theirs on yours.'],
 'ox':['Ask a question. Shake for the answer.'],
 'custom':['Pick your finish. 8 colours, each with its own light.','Then any light colour you like.','Choose what you send: an icon,','or draw your own, right on the device.'],
 'friends':['Everyone you clink with is logged by device name.','Choose what flows to each group, or to one person.']}
STEPS_JP={'ocean':['3Dで傾けると、光が水のように流れて落ち着く。','2Dでは、指でなぞると光がついてくる。'],
 'session':['スティックを挿すと、蓋がカーブに沿って開く。','光が消え、スティックからゆっくり満ちていく。','準備完了。光が二回、点滅する。','長押しで吸う。離すと吐く。'],
 'encounter':['相手に送るものを選ぶ。回数、アイコン、または手描き。','触れ合わせると、自分の光は相手へ、相手の光は自分へ。'],
 'ox':['質問して、振れば答えが出る。'],
 'custom':['ケースの色を選ぶ。8色、それぞれの光で。','光の色も、自由に。','送る図柄を選ぶ。アイコンでも、','手描きでも。デバイスの上に直接描ける。'],
 'friends':['触れ合った相手は、デバイス名で記録される。','グループごと、ひとりごとに、送るものを決められる。']}
def wrap(d,txt,font,w):
    out=[];line=''
    for wd in txt.split():
        t=(line+' '+wd).strip()
        if d.textlength(t,font=font)>w and line: out.append(line);line=wd
        else: line=t
    out.append(line);return out
def wrapj(d,t,f,w):
    out=[''];
    for ch in t:
        if d.textlength(out[-1]+ch,font=f)>w: out.append(ch)
        else: out[-1]+=ch
    return out
def text_layer(lines):  # lines: (text,font,color,dy)
    L=Image.new('RGBA',(760,520),(0,0,0,0));d=ImageDraw.Draw(L);y=0
    for t,f,c,dy in lines:
        for ln in (wrap(d,t,f,720) if f.size<60 and ' ' in t else ([t] if f.size>=60 else wrapj(d,t,f,700))):
            d.text((0,y),ln,font=f,fill=c+(255,));y+=int(f.size*1.32)
        y+=dy
    return L
fJ2=F(JP,25);fT=F(IDS,92);fS=F(IR,32);fJ=F(JP,26);fN=F(IS,20);fC=F(IS,22);fBig=F(IDS,120)
cache={}
def caption(ch,step):
    k=(ch,step)
    if k in cache:return cache[k]
    i=[c[0] for c in CH].index(ch);_,name,jp=CH[i]
    L=text_layer([(f'{i+1:02d} / {len(CH):02d}',fN,GR,18),(jp,fJ,GR,6),(name,fT,INK,22),(STEPS[ch][step],fS,(80,76,70),10),(STEPS_JP[ch][step],fJ2,GR,0)])
    cache[k]=L;return L
# phone geometry
PH=940;PW=round(780*PH/1688);PX=1215;PY=(H-PH)//2;BZ=13;R=58
mask=Image.new('L',(PW,PH),0);ImageDraw.Draw(mask).rounded_rectangle([0,0,PW-1,PH-1],R,fill=255)
body=Image.new('RGBA',(W,H),(0,0,0,0));db=ImageDraw.Draw(body)
sh=Image.new('RGBA',(W,H),(0,0,0,0));ImageDraw.Draw(sh).rounded_rectangle([PX-BZ,PY-BZ+18,PX+PW+BZ,PY+PH+BZ+18],R+BZ,fill=(0,0,0,70));sh=sh.filter(ImageFilter.GaussianBlur(28))
db.rounded_rectangle([PX-BZ,PY-BZ,PX+PW+BZ,PY+PH+BZ],R+BZ,fill=(22,22,22,255));db.rounded_rectangle([PX-BZ+2,PY-BZ+2,PX+PW+BZ-2,PY+PH+BZ-2],R+BZ-2,outline=(70,70,70,255),width=2)
base=Image.new('RGBA',(W,H),BG+(255,));base=Image.alpha_composite(base,sh);base=Image.alpha_composite(base,body)
hd=ImageDraw.Draw(base);hd.text((230,92),'RIPPLE',font=F(IS,22),fill=INK);hd.text((230+hd.textlength('RIPPLE',font=F(IS,22))+18,92),'APP PROTOTYPE',font=F(IR,22),fill=GR)
order=[c[0] for c in CH]
def chapter_at(f):
    cur=None
    for c in order:
        if c in marks and f>=marks[c]: cur=c
    if 'outro' in marks and f>=marks['outro']: cur='outro'
    if cur is None: cur='intro'
    return cur
def step_at(ch,f):
    s=0;st=marks[ch]
    for i in range(1,len(STEPS[ch])):
        k=f'{ch}#{i}'
        if k in marks and f>=marks[k]: s=i;st=marks[k]
    return s,f-st
def nav(img,ch):
    d=ImageDraw.Draw(img);x=230;y=930
    for c,name,_ in CH:
        on=c==ch;col=INK if on else LG
        d.text((x,y),name,font=fC,fill=col);w=d.textlength(name,font=fC)
        if on:d.rectangle([x,y+38,x+w,y+40],fill=INK)
        x+=w+34
intro=text_layer([('画面の中にも、波',fJ,GR,10),('Try Ripple',fBig,INK,26),('The app prototype. Same light, on your phone.',fS,(80,76,70),10),('アプリのプロトタイプ。同じ光を、スマホの中に。',fJ2,GR,0)])
outro=text_layer([('瞬間が、重なる',fJ,GR,10),('Ripple',fBig,INK,20),('Where Moments Meet.',fS,(80,76,70),0)])
out=sys.argv[1] if len(sys.argv)>1 else 'ui.mp4';lim=int(sys.argv[2]) if len(sys.argv)>2 else N
ff_=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r','30','-i','-','-c:v','libx264','-preset','slow','-crf','17','-pix_fmt','yuv420p','-movflags','+faststart',out],stdin=subprocess.PIPE)
prev=None;fade=0;TX,TY=230,300
for f in range(min(N,lim)):
    img=base.copy()
    scr=Image.open(f'{FR}/{f:05d}.jpg').convert('RGB').resize((PW,PH),Image.LANCZOS)
    img.paste(scr,(PX,PY),mask)
    ch=chapter_at(f)
    if ch=='intro': L=intro;key='intro';age=f
    elif ch=='outro': L=outro;key='outro';age=f-marks['outro']
    else:
        s,age=step_at(ch,f);L=caption(ch,s);key=(ch,s)
        if s>0: age=min(age,f-marks[ch])
        if s==0: age=f-marks[ch]
    if ch not in('intro','outro'):nav(img,ch)
    if prev is not None and prev[0]!=key and age<6:
        a=1-age/6;P=prev[1].copy();P.putalpha(P.getchannel('A').point(lambda v:int(v*a)));img.alpha_composite(P,(TX,TY-int((1-a)*10)))
    else:
        a=min(1,(age-6)/10) if (prev is not None and prev[0]!=key) else min(1,age/10)
        a=max(0,a);dy=int((1-a)**2*24)
        LL=L.copy();LL.putalpha(L.getchannel('A').point(lambda v:int(v*a)));img.alpha_composite(LL,(TX,TY+dy))
        if a>=1: prev=(key,L)
    ff_.stdin.write(img.convert('RGB').tobytes())
ff_.stdin.close();ff_.wait();print('ok',out)

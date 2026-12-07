import copy,sys
from pptx import Presentation
from pptx.util import Cm,Pt,Emu
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import PP_ALIGN,MSO_ANCHOR
from pptx.opc.constants import RELATIONSHIP_TYPE as RT
from pptx.opc.packuri import PackURI
from lxml import etree
NS={'p':'http://schemas.openxmlformats.org/presentationml/2006/main','a':'http://schemas.openxmlformats.org/drawingml/2006/main','r':'http://schemas.openxmlformats.org/officeDocument/2006/relationships'}
RNS=NS['r']
SPLIT='/tmp/claude-0/s/046300334841/scratchpad/split/'
VID9=sys.argv[1] if len(sys.argv)>1 else None; POST9=sys.argv[2] if len(sys.argv)>2 else None
prs=Presentation(SPLIT+'RIPPLE_split_1.pptm'); src=Presentation(SPLIT+'RIPPLE_split_2.pptm')
renamed=set()
def copy_slide(ss,tag):
    lay=[l for l in prs.slide_layouts if l.name==ss.slide_layout.name][0]
    ns=prs.slides.add_slide(lay)
    rmap={}
    for rId,rel in list(ss.part.rels.items()):
        if rel.reltype in (RT.SLIDE_LAYOUT,RT.NOTES_SLIDE):continue
        if rel.is_external: rmap[rId]=ns.part.relate_to(rel.target_ref,rel.reltype,is_external=True);continue
        part=rel.target_part
        if id(part) not in renamed:
            pn=str(part.partname);d,b=pn.rsplit('/',1);part.partname=PackURI(f'{d}/{tag}_{b}');renamed.add(id(part))
        rmap[rId]=ns.part.relate_to(part,rel.reltype)
    se=copy.deepcopy(ss._element)
    for el in se.iter():
        for k,v in list(el.attrib.items()):
            if k.startswith('{%s}'%RNS) and v in rmap: el.set(k,rmap[v])
    de=ns._element
    for ch in list(de): de.remove(ch)
    for ch in list(se): de.append(ch)
    for k in ('shapes','placeholders','background'): ns.__dict__.pop(k,None)
    if ss.has_notes_slide: ns.notes_slide.notes_text_frame.text=ss.notes_slide.notes_text_frame.text
    return ns
for i in range(3): copy_slide(src.slides[i],'p2')
ns9=prs.slides.add_slide([l for l in prs.slide_layouts if l.name==src.slides[3].slide_layout.name][0])
S=prs.slides
# ---------- helpers
def sh(sl,sid): return [x for x in sl.shapes if x.shape_id==sid][0]
def place(x,l,t,w=None,h=None):
    x.left,x.top=Cm(l),Cm(t)
    if w is not None:x.width=Cm(w)
    if h is not None:x.height=Cm(h)
def rgb(h):return RGBColor.from_string(h.lstrip('#'))
def tb(sl,l,t,w,h,paras,anchor='t',align=None):
    """paras: list of list of (text, size, bold, color, spc)"""
    s=sl.shapes.add_textbox(Cm(l),Cm(t),Cm(w),Cm(h));tf=s.text_frame;tf.word_wrap=True
    tf.margin_left=tf.margin_right=tf.margin_top=tf.margin_bottom=0
    tf.vertical_anchor={'t':MSO_ANCHOR.TOP,'b':MSO_ANCHOR.BOTTOM,'m':MSO_ANCHOR.MIDDLE}[anchor]
    for i,runs in enumerate(paras):
        p=tf.paragraphs[0] if i==0 else tf.add_paragraph()
        if align:p.alignment=align
        sa=runs[0][5] if len(runs[0])>5 else 3
        p.space_after=Pt(sa)
        for (txt,size,bold,color,spc,*_) in runs:
            r=p.add_run();r.text=txt;f=r.font;f.size=Pt(size);f.bold=bold;f.color.rgb=rgb(color);f.name='Yu Gothic'
            rPr=r._r.get_or_add_rPr();ea=etree.SubElement(rPr,'{%s}ea'%NS['a']);ea.set('typeface','Yu Gothic')
            if spc:rPr.set('spc',str(spc))
    return s
def rect(sl,l,t,w,h,color,shape=MSO_SHAPE.RECTANGLE,alpha=None,radius=None):
    s=sl.shapes.add_shape(shape,Cm(l),Cm(t),Cm(w),Cm(h));s.fill.solid();s.fill.fore_color.rgb=rgb(color);s.line.fill.background();s.shadow.inherit=False
    if alpha is not None:
        sf=s.fill._xPr.find('.//a:srgbClr',NS);a=etree.SubElement(sf,'{%s}alpha'%NS['a']);a.set('val',str(int(alpha*100000)))
    if radius is not None and shape==MSO_SHAPE.ROUNDED_RECTANGLE:s.adjustments[0]=radius
    return s
def to_back(sl,s):
    tree=sl.shapes._spTree;tree.remove(s._element);tree.insert(2,s._element)
def movie(sl,path,l,t,w,h,poster,geom=None):
    m=sl.shapes.add_movie(path,Cm(l),Cm(t),Cm(w),Cm(h),poster_frame_image=poster,mime_type='video/mp4')
    if geom:
        pg=m._element.find('.//a:prstGeom',NS);pg.set('prst',geom);av=pg.find('a:avLst',NS)
        if av is None:av=etree.SubElement(pg,'{%s}avLst'%NS['a'])
        gd=etree.SubElement(av,'{%s}gd'%NS['a']);gd.set('name','adj');gd.set('fmla','val 6000')
    return m
def autoplay(sl,vids):
    """vids: list of (spid, dur_ms). All start automatically with the slide and loop."""
    old=sl._element.find('p:timing',NS)
    if old is not None: sl._element.remove(old)
    cid=[2]
    def nid():cid[0]+=1;return cid[0]
    calls='';media=''
    for k,(spid,dur) in enumerate(vids):
        a,b=nid(),nid()
        calls+=f'<p:par><p:cTn id="{a}" presetID="1" presetClass="mediacall" presetSubtype="0" fill="hold" nodeType="{"afterEffect" if k==0 else "withEffect"}"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst><p:cmd type="call" cmd="playFrom(0.0)"><p:cBhvr><p:cTn id="{b}" dur="{dur}" fill="hold"/><p:tgtEl><p:spTgt spid="{spid}"/></p:tgtEl></p:cBhvr></p:cmd></p:childTnLst></p:cTn></p:par>'
    outer1,outer2=nid(),nid()
    for spid,dur in vids:
        media+=f'<p:video><p:cMediaNode vol="0" mute="1" numSld="999" showWhenStopped="1"><p:cTn id="{nid()}" repeatCount="indefinite" fill="hold" display="0"><p:stCondLst><p:cond delay="indefinite"/></p:stCondLst></p:cTn><p:tgtEl><p:spTgt spid="{spid}"/></p:tgtEl></p:cMediaNode></p:video>'
    x=f'''<p:timing xmlns:p="{NS['p']}"><p:tnLst><p:par><p:cTn id="1" dur="indefinite" restart="never" nodeType="tmRoot"><p:childTnLst>
<p:seq concurrent="1" nextAc="seek"><p:cTn id="2" dur="indefinite" nodeType="mainSeq"><p:childTnLst>
<p:par><p:cTn id="{outer1}" fill="hold"><p:stCondLst><p:cond delay="indefinite"/><p:cond evt="onBegin" delay="0"><p:tn val="2"/></p:cond></p:stCondLst><p:childTnLst>
<p:par><p:cTn id="{outer2}" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst>{calls}</p:childTnLst></p:cTn></p:par>
</p:childTnLst></p:cTn></p:par>
</p:childTnLst></p:cTn><p:prevCondLst><p:cond evt="onPrev" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:prevCondLst><p:nextCondLst><p:cond evt="onNext" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:nextCondLst></p:seq>
{media}</p:childTnLst></p:cTn></p:par></p:tnLst></p:timing>'''
    el=etree.fromstring(x)
    ext=sl._element.find('p:extLst',NS)
    if ext is not None: ext.addprevious(el)
    else: sl._element.append(el)
INK,GREY,LIGHT='1E1D1B','7A746C','F2F1EE'
D='/tmp/claude-0/s/046300334841/scratchpad/deck/'
# ================= page 2: two photos, the ritual
s2=S[1]
for x in list(s2.shapes):
    if x.shape_id in (5,6,9): x._element.getparent().remove(x._element)
T=3.75;H=10.0;W=13.3;X=[3.3,17.3]
p6=sh(s2,1030);place(p6,X[0],T,W,H);p6.crop_left=p6.crop_right=0;p6.crop_top,p6.crop_bottom=0.16,0.09
p8=sh(s2,1032);place(p8,X[1],T,W,H);p8.crop_left=p8.crop_right=0;p8.crop_top,p8.crop_bottom=0.25,0.15
def cap(x,en,jp,l2,l3):
    tb(s2,x,T+H+0.4,W,2.0,[[(en,10,True,INK,150),('　'+jp,10,False,INK,0)],[(l2,10,False,GREY,0,1)],[(l3,10,False,GREY,0)]])
cap(X[0],'A LIGHTER WAS THE RITUAL','火を貸す、という儀式','Two people, one flame. Leaning in to share a light.','顔を寄せて、ひとつの火を分け合う。')
cap(X[1],'SOCIAL BY NATURE','一緒に吸う、という時間','In pairs, in groups, around one table.','ふたりで、仲間と、ひとつのテーブルで。')
br=sh(s2,13);place(br,3.3,16.55,27.3,1.4)
p=br.text_frame.paragraphs[0];r0=p.runs[0];r0.text='a device that responds to you and the people around you.';r0.font.size=Pt(15)
nr=copy.deepcopy(r0._r);r0._r.addprevious(nr);from pptx.text.text import _Run
rr=_Run(nr,p);rr.text='Ripple brings the ritual back: ';rr.font.bold=True;rr.font.size=Pt(15)
np_=copy.deepcopy(p._p);p._p.addnext(np_)
from pptx.text.text import _Paragraph
q=_Paragraph(np_,p._parent);rs=q.runs;rs[0].text='その儀式を、もう一度。';rs[0].font.size=Pt(12);rs[1].text='あなたと、まわりの人に応えるデバイス。';rs[1].font.size=Pt(12)
s2.notes_slide.notes_text_frame.text="""Since the beginning of smoking, it has always been social. People smoke in pairs, in groups, and some people only smoke when they're with others.

And back in the days with cigarettes, there was this ritual. You'd lean in and share a lighter, two people, one flame. 火を貸す, that was kind of the moment.

So our question was: how do we bring that ritual back, with the people who make smoking "our thing"? That's why we designed Ripple, a device that responds to you and to the people around you."""
# ================= page 7: music + beat
s7=S[6]
old=sh(s7,2050);old._element.getparent().remove(old._element)
bg=movie(s7,D+'bg7.mp4',0,0,33.867,19.05,D+'bg7b/0000.jpg');to_back(s7,bg)
place(sh(s7,5),3.3,4.35,9.0,2.75);place(sh(s7,6),3.95,4.8,7.7)
place(sh(s7,7),3.3,7.45,9.0,3.1);place(sh(s7,8),3.95,7.9,7.7)
place(sh(s7,9),20.5,17.75,12.1);sh(s7,9).text_frame.paragraphs[0].alignment=PP_ALIGN.RIGHT
autoplay(s7,[(bg.shape_id,8000)])
s7.notes_slide.notes_text_frame.text="""And even if you're alone, Ripple is still there with you.

It has a mic, so it reacts to the sound around you. So here, she's going through her records, the music is playing, and the device just follows the beat. Boom, boom, boom, the light pulses with every beat, kind of like a little equalizer in your hand.

And if you talk to it, it listens, waits a couple of seconds, and then plays your sound wave back to you in light. So it's like it's talking back to you.

So even when you're alone, you don't feel alone. It's kind of like you've got your buddy there with you."""
# ================= page 8: customize
s8=S[7]
jp=sh(s8,27);r0=jp.text_frame.paragraphs[0].runs[0];r0.text='自分だけの光';r0.font.size=Pt(10);r0.font.name='Yu Gothic'
_rp=r0._r.get_or_add_rPr();_rp.set('spc','200');_ea=etree.SubElement(_rp,'{%s}ea'%NS['a']);_ea.set('typeface','Yu Gothic')
for r in jp.text_frame.paragraphs[0].runs[1:]: r.text=''
L=2.44
place(jp,L-0.07,7.55);place(sh(s8,28),L,8.0);ds=sh(s8,29);place(ds,L,9.35,6.4,1.4)
tf=ds.text_frame;_r=tf.paragraphs[0].runs[0];_r.text='Not only the case colour. Pick your light, and the graphic each person gets when you clink.';_r.font.bold=False;_r.font.size=Pt(10.5);_r._r.get_or_add_rPr().set('spc','0')
for r in tf.paragraphs[0].runs[1:]: r.text=''
for q in tf.paragraphs[1:]:
    for r in q.runs:r.text=''
lab=lambda y,t:tb(s8,L,y,6.4,0.4,[[(t,7,True,'FFFFFF',150)]])
lab(11.2,'FINISH  ·  8 COLOURS')
FIN=['#bebdb7','#3b3b41','#887aa3','#6d8776','#5f7390','#a15f4a','#345b62','#8f7f71']
for i,c in enumerate(FIN):
    o=rect(s8,L+i*0.72,11.7,0.5,0.5,c,MSO_SHAPE.OVAL)
    if c=='#3b3b41' or c=='#345b62':
        o.line.color.rgb=rgb('8A8A8A');o.line.width=Pt(0.5)
lab(12.65,'LIGHT  ·  ANY COLOUR')
LI=['#FFFFFC','#FFEAC8','#FFBC64','#FF9CB8','#D0B0FF','#96F6CC','#A0D6FF']
for i,c in enumerate(LI): rect(s8,L+i*0.72,13.15,0.5,0.5,c,MSO_SHAPE.OVAL)
s8.shapes.add_picture(D+'ic/wheel.png',Cm(L+7*0.72),Cm(13.15),Cm(0.5),Cm(0.5))
lab(14.1,'SEND  ·  ICON OR DRAWING')
u=1.05/17;x=L
for n in ['heart','star','moon','spark','drawing']:
    sz=(17 if n=='heart' else 11)*u;s8.shapes.add_picture(D+f'ic/{n}.png',Cm(x),Cm(14.6+(1.05-sz)/2),Cm(sz),Cm(sz));x+=sz+0.32
tb(s8,L,16.0,6.6,1.0,[[('Partner gets a heart, close friends a star, everyone else your count.',9,False,'D8D3CA',0)]])
# ================= page 9: full page UI video
s9=S[8]
for x in list(s9.shapes): x._element.getparent().remove(x._element)
if VID9:
    m=movie(s9,VID9,0,0,33.867,19.05,POST9)
    import subprocess,json as J
    dur=float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',VID9]).decode())
    autoplay(s9,[(m.shape_id,int(dur*1000))])
s9.notes_slide.notes_text_frame.text="""And lastly, this is the app.

I can show it to you on my phone, and for anyone who'd rather just watch, it's playing here on the screen.

The app moves the same way as the device. In Ocean, you tilt it and the light flows like water, in 3D or 2D. In Session, you put the stick in, the lid slides open, the light fades, slowly fills back up, and flashes when it's ready. In Encounter, you pick what you send, like a heart, then clink, and each of you sees what the other one chose. O or X gives you a random answer. In Custom, you pick your finish, any light colour, and an icon or your own drawing. And Friends logs everyone you've met, so each group can get something different.

So every time you tap each other, you're sending a little message through the light.

So that's Ripple: rebuilding the ritual, one ripple at a time. Thank you."""

# ================= Japanese + fit pass
from pptx.text.text import _Paragraph,_Run
def add_para(shp,text,size=None,color=None):
    tf=shp.text_frame;last=tf.paragraphs[-1]._p;np_=copy.deepcopy(last);last.addnext(np_)
    q=_Paragraph(np_,tf);rs=q.runs
    for r in rs[1:]: r._r.getparent().remove(r._r)
    rs[0].text=text
    if size: rs[0].font.size=Pt(size)
    if color: rs[0].font.color.rgb=rgb(color)
    rp=rs[0]._r.get_or_add_rPr();rp.set('b','0');rp.attrib.pop('spc',None)
    return q
def add_inline(shp,text,ratio=0.62,pi=0):
    p=shp.text_frame.paragraphs[pi];r=p.runs[-1];nr=copy.deepcopy(r._r);r._r.addnext(nr);rr=_Run(nr,p);rr.text=text
    if r.font.size: rr.font.size=Pt(round(r.font.size.pt*ratio))
    rr._r.get_or_add_rPr().set('b','0');rr._r.get_or_add_rPr().attrib.pop('spc',None)
def mv(shp,dx=0,dy=0): shp.left=shp.left+Cm(dx);shp.top=shp.top+Cm(dy)
def vert(sl,sid,text,l,t,h,color='FFFFFF'):
    v=sh(sl,sid);place(v,l,t,0.9,h);tf=v.text_frame;p0=tf.paragraphs[0]
    for r in p0.runs[1:]: r._r.getparent().remove(r._r)
    r=p0.runs[0];r.text=text;r.font.size=Pt(16);r.font.bold=False;r.font.color.rgb=rgb(color);r.font.name='Yu Gothic'
    rp=r._r.get_or_add_rPr();rp.set('spc','600')
    if rp.find('a:ea',NS) is None: e=etree.SubElement(rp,'{%s}ea'%NS['a']);e.set('typeface','Yu Gothic')
    for q in tf.paragraphs[1:]: q._p.getparent().remove(q._p)
    bp=tf._txBody.find('a:bodyPr',NS);bp.set('vert','eaVert');tf.word_wrap=True
    for k in ('lIns','tIns','rIns','bIns'): bp.set(k,'0')
# p3
s3=S[2]
t7=sh(s3,7);place(t7,1.78,13.35,11.2);_t=s3.shapes._spTree;_t.remove(t7._element);_t.append(t7._element);add_inline(t7,'　内側から灯る光');add_para(t7,'半透明の樹脂に、透光NCVM＋マット塗装。消灯時は静かな石のように、点灯すると光が表面から浮かび上がる。',10.5)
t10=sh(s3,10);add_inline(t10,'　スライド式の蓋');add_para(t10,'親指でスライドして開く。スティックを挿すと、自動で加熱が始まる。',10.5)
for sid,j in ((12,'半透明シェル'),(14,'LEDドットマトリクス'),(16,'本体・加熱部')): add_para(sh(s3,sid),j,9)
# p4
s4=S[3]
vert(s4,27,'あなたに、応える',1.0,10.3,7.6)
add_para(sh(s4,23),'傾けると、光が水のように流れる。',10.5)
g=sh(s4,24);mv(g,-1.5,-1.9);mv(sh(s4,16),-1.5,-1.9)
add_para([x for x in g.shapes if x.shape_id==26][0],'吸うたびに、光が上へ引き寄せられる。',10.5)
# p5
s5=S[4]
vert(s5,27,'出会いが、灯る',0.75,0.8,6.2)
add_para(sh(s5,24),'乾杯のように触れ合わせて接続。出会いを、すべて記憶する。',10.5)
for sid in (17,26,25): mv(sh(s5,sid),0,-0.9)
add_para(sh(s5,25),'質問して、振れば答えが出る。',10.5)
# p6
s6=S[5]
for sid in (7,8): mv(sh(s6,sid),0,-0.9)
add_inline(sh(s6,7),'　つながる波');add_para(sh(s6,8),'倒しても、揺れて戻る。みんなの波が、ひとつになる。',10.5)
# p7
add_inline(sh(s7,4),'　声と音に応える');add_para(sh(s7,4),'ひとりでも、そばにいてくれる。',10.5)
place(sh(s7,5),3.3,4.45,9.0,3.6);place(sh(s7,6),3.95,4.85)
add_inline(sh(s7,6),'　音に合わせて');add_para(sh(s7,6),'音楽に合わせて、光が脈打つ。',10.5)
place(sh(s7,7),3.3,8.35,9.0,4.0);place(sh(s7,8),3.95,8.75)
add_inline(sh(s7,8),'　声を、光で返す');add_para(sh(s7,8),'話しかけると、数秒後に光で返してくれる。',10.5)
sh(s7,9).text_frame.paragraphs[0].runs[0].text='Your buddy, right in your hand.'
add_inline(sh(s7,9),'　手のひらの上の、相棒。',0.9)
# p8
for sid in (27,28,29): mv(sh(s8,sid),0,-1.05)
add_para(sh(s8,29),'ケースの色だけでなく、光の色や、相手に送る図柄も選べる。',9.5)
add_para(sh(s8,56),'パートナーにはハート、親友には星。',9)
prs.save('/tmp/claude-0/s/046300334841/scratchpad/deck/RIPPLE.pptm')
print('saved')

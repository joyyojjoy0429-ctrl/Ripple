const { chromium } = require('playwright'); const fs=require('fs');
const OUT='frames_oc'; fs.rmSync(OUT,{recursive:true,force:true}); fs.mkdirSync(OUT);
(async()=>{
 const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const ctx=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,hasTouch:false});const p=await ctx.newPage();
 const errs=[];p.on('pageerror',e=>errs.push(e.message));
 await p.clock.install();
 await p.addInitScript(()=>{
   addEventListener('DOMContentLoaded',()=>{const d=document.createElement('div');d.id='__touch';
     d.style.cssText='position:fixed;left:0;top:0;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;background:rgba(20,20,20,.18);border:2px solid rgba(255,255,255,.85);box-shadow:0 2px 10px rgba(0,0,0,.15);pointer-events:none;z-index:99999;opacity:0;transition:none';
     document.body.appendChild(d);});
   window.__vstep=(dt,t)=>{for(const a of document.getAnimations()){try{
       if(!a.__v){a.__v=1;a.pause();a.currentTime=0;}
       const end=a.effect.getComputedTiming().endTime;const nt=(a.currentTime||0)+dt;
       if(nt>=end||!isFinite(end)&&false)a.finish();else a.currentTime=nt;}catch(e){}}
     const d=document.getElementById('__touch');if(d&&t){d.style.left=t.x+'px';d.style.top=t.y+'px';d.style.opacity=t.o;d.style.transform=`scale(${t.s})`;}};
 });
 await p.goto('http://localhost:8765/index.html');
 await p.waitForTimeout(3000);
 for(let i=0;i<40;i++) await p.clock.runFor(33);
 let F=0; const marks=[]; const touch={x:0,y:0,o:0,s:1,down:false};
 const DT=1000/30;
 async function step(n=1){for(let i=0;i<n;i++){
   await p.clock.runFor(DT);
   if(!touch.down){touch.o=Math.max(0,touch.o-0.12);touch.s=1+(1-touch.o)*0.4;}
   await p.evaluate(([dt,t])=>window.__vstep(dt,t),[DT,touch]);
   await p.screenshot({path:`${OUT}/${String(F).padStart(5,'0')}.jpg`,type:'jpeg',quality:93});F++;}}
 const PACE=1;const hold=s=>step(Math.round(s*30*PACE));
 const mark=(k)=>{marks.push([k,F]);console.log('mark',k,F,new Date().toISOString());};
 async function center(sel){const bb=await p.locator(sel).first().boundingBox();return [bb.x+bb.width/2,bb.y+bb.height/2];}
 async function moveTo(x,y,frames=8){const x0=touch.x||x,y0=touch.y||y;touch.o=Math.max(touch.o,0);
   // show finger approaching
   for(let i=1;i<=frames;i++){const e=i/frames,k=e*e*(3-2*e);touch.x=x0+(x-x0)*k;touch.y=y0+(y-y0)*k;await p.mouse.move(touch.x,touch.y);await step();}}
 async function tap(sel,{x,y,after=0.5,pre=0.25}={}){
   if(sel)[x,y]=await center(sel);
   touch.x=x;touch.y=y;await p.mouse.move(x,y);await hold(pre);
   touch.down=true;touch.o=1;touch.s=0.85;await p.mouse.down();await step(4);
   await p.mouse.up();touch.down=false;await hold(after);}
 async function drag(pts,secs,{press=true}={}){ // pts in page coords; catmull-ish linear segments
   const n=Math.round(secs*30);touch.x=pts[0][0];touch.y=pts[0][1];await p.mouse.move(...pts[0]);
   touch.down=true;touch.o=1;touch.s=0.9;await p.mouse.down();await step(3);
   for(let i=1;i<=n;i++){const u=i/n*(pts.length-1),k=Math.min(pts.length-2,Math.floor(u)),f=u-k;
     const x=pts[k][0]+(pts[k+1][0]-pts[k][0])*f,y=pts[k][1]+(pts[k+1][1]-pts[k][1])*f;
     touch.x=x;touch.y=y;await p.mouse.move(x,y);await step();}
   await p.mouse.up();touch.down=false;}
 async function closeIf(sel){if(await p.locator(sel).evaluate(e=>!e.hidden)){await p.keyboard.press('Escape');await step(2);}}
 const st=await p.locator('#stage').boundingBox();const cx=st.x+st.width/2,cy=st.y+st.height/2;
 const S=(fx,fy)=>[st.x+st.width*fx,st.y+st.height*fy];

 // ---- ocean 3D, deliberate tilts
 mark('ocean'); await hold(1.0);
 const C=S(.5,.5);
 const mv=async(a,b2,secs,rest,name)=>{mark(name);await drag([a,b2],secs);await hold(rest);};
 await mv(S(.5,.5),S(.22,.5),1.5,2.0,'left');     // tilt left: the light pours left
 await mv(S(.18,.5),S(.82,.5),2.0,2.0,'right');   // over to the right
 await mv(S(.82,.5),S(.5,.5),1.3,1.4,'level');    // back level
 await mv(S(.5,.4),S(.5,.62),1.3,1.8,'tip');      // tip the top toward you
 await mv(S(.5,.62),S(.5,.4),1.2,1.2,'back');
 mark('end');
 fs.writeFileSync('marks_oc.json',JSON.stringify(marks));
 console.log('frames',F,errs);await b.close();})();

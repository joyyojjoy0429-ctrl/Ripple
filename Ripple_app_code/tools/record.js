const { chromium } = require('playwright'); const fs=require('fs');
const OUT='frames'; fs.rmSync(OUT,{recursive:true,force:true}); fs.mkdirSync(OUT);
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
 const PACE=1.35;const hold=s=>step(Math.round(s*30*PACE));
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

 // ---- intro + ocean 3D
 mark('intro'); await hold(2.5);
 mark('ocean');
 await drag([S(.5,.5),S(.68,.42),S(.72,.6),S(.45,.7),S(.3,.5),S(.45,.38),S(.55,.5)],4.2);
 await hold(1.2);
 await drag([S(.5,.55),S(.25,.6),S(.35,.4)],1.6); await hold(1.2);
 // 2D: touch pulls the light
 mark('ocean#1');await tap('[data-view="2d"]',{after:0.6});
 await drag([S(.5,.75),S(.35,.45),S(.6,.3),S(.65,.6),S(.45,.7)],3.0); await hold(1.0);
 await tap('[data-view="3d"]',{after:0.6});
 // ---- session
 mark('session');
 await tap('[data-tab="smoke"]',{after:1.4});
 await tap('#stick',{after:0});await step(27);mark('session#1');await step(114);mark('session#2');await hold(1.8);mark('session#3');
 [touch.x,touch.y]=S(.5,.55); await p.mouse.move(touch.x,touch.y); touch.down=true;touch.o=1;touch.s=.9;await p.mouse.down(); await hold(2.6); await p.mouse.up();touch.down=false; await hold(1.6);
 // ---- encounter (flat)
 mark('encounter');
 await tap('[data-tab="tap"]',{after:1.0});
 await tap('#sendBtn',{after:0.9});
 await tap('#sendGrid [data-opt="heart"]',{after:1.0});
 await closeIf('#sendSheet');
 await hold(0.4);
 mark('encounter#1');await tap('#bump',{after:0.2}); await hold(7.0);
 // ---- O or X
 mark('ox');
 await tap('[data-tab="shake"]',{after:0.9});
 await tap(null,{x:cx,y:cy,after:2.2});
 await tap(null,{x:cx,y:cy,after:2.2});
 // ---- customize
 mark('custom');
 await tap('[data-tab="custom"]',{after:0.9});
 await tap('#modelBtn',{after:0.8});
 await tap('#models [data-f="lavender"]',{after:0.6});
 await closeIf('#modelSheet');
 await hold(0.8);
 mark('custom#1');await tap('#lightRow [data-light="rose"]',{after:0.9});
 await tap('#lightRow [data-light="custom"]',{after:0.8});
 {const w=await p.locator('#wheel').boundingBox();
  await drag([[w.x+w.width*.5,w.y+w.height*.2],[w.x+w.width*.8,w.y+w.height*.4],[w.x+w.width*.75,w.y+w.height*.72]],1.4);}
 await hold(0.5); await tap('#colorDone',{after:0.6});
 await drag([S(.5,.5),S(.7,.4),S(.6,.65),S(.4,.55)],2.2); await hold(0.6);
 mark('custom#2');await tap('[data-cust="pattern"]',{after:0.8});
 await tap('#patRow [data-pat="star"]',{after:1.0});
 mark('custom#3');await tap('#newDraw',{after:0.6});
 // draw a little smiley/heart outline on the device grid
 await drag([S(.42,.36),S(.42,.44)],0.5); await step(2);
 await drag([S(.58,.36),S(.58,.44)],0.5); await step(2);
 await drag([S(.33,.55),S(.4,.64),S(.5,.67),S(.6,.64),S(.67,.55)],1.2); await hold(1.2);
 // ---- friends
 mark('friends');
 await tap('[data-tab="tap"]',{after:0.6});
 await tap('#withTile',{after:1.6});
 mark('friends#1');await tap('#friendList [data-gsend="Close friends"]',{after:0.9});
 await tap('#sendGrid [data-opt="moon"]',{after:1.2});
 await closeIf('#sendSheet');
 await hold(1.0);
 await tap('#friendDone',{after:0.8});
 mark('outro'); await hold(2.5);
 mark('end');
 fs.writeFileSync('marks.json',JSON.stringify(marks));
 console.log('frames',F,errs);await b.close();})();

'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright');
const [dir,out,px]=process.argv.slice(2); if(!dir||!out||!px)throw Error('Usage: node v2-loader-proof.cjs WEBSITE_ROOT OUTPUT_DIR VIEWPORT_WIDTH');
const width=+px,height=width===390?844:1000;
const scenes={
 home:{route:'/v2/',skip:'/v2/#overview',root:'[data-assembly]',poster:'[data-assembly-posters] img',asset:/\/assets\/models\/hero\/(?:tramtrace|dash|pi|environment)(?:[.\-/]|$)/i},
 projects:{route:'/v2/projects/',skip:'/v2/projects/#collection',root:'[data-aircraft-hero]',poster:'[data-aircraft-poster]',asset:/\/assets\/models\/aircraft\/skylabs-trainer\/(?:airframe|manifest)|\/assets\/models\/hero\/(?:telemetry|environment)(?:[.\-/]|$)|\/assets\/models\/.*tucson/i},
 fleet:{route:'/v2/projects/skylabs/#aircraft',skip:'/v2/projects/skylabs/#boards',root:'[data-skylabs-fleet]',poster:'.fleet-poster',asset:/\/assets\/models\/aircraft\/skylabs-(?:trainer|competition|mechanism)\/(?:airframe|assembly|sensor-body|solarfilm|manifest)|\/assets\/models\/hero\/(?:telemetry|environment)(?:[.\-/]|$)/i},
};
const type={'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.avif':'image/avif','.woff2':'font/woff2','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const hold=3600;
async function serve(){
 const root=path.resolve(dir);
 const server=http.createServer((req,res)=>{
  try{
   let p=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname));
   if(!p.startsWith(root+path.sep))return res.writeHead(403).end();
   if(fs.statSync(p).isDirectory())p=path.join(p,'index.html');
   const stat=fs.statSync(p);
   res.writeHead(200,{'Content-Type':type[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store','Content-Length':stat.size});
   fs.createReadStream(p).pipe(res);
  }catch(e){res.writeHead(404).end();}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));return {server,base:'http://127.0.0.1:'+server.address().port};
}
// One context-specific, zero-wait WebGL fence. Enable only after the route is
// armed for its visible scene; never replace queues, renderers or app state.
function instrument({mode,root}){
 if(mode==='save')Object.defineProperty(navigator,'connection',{value:Object.assign(new EventTarget(),{saveData:true})});
 const proof=window.__loaderProof={root,marks:[],draws:0,gpuMs:null,gpuStatus:null,armed:false,paints:[],lcp:[]};
 for(const [type,key] of [['paint','paints'],['largest-contentful-paint','lcp']])
 new PerformanceObserver(l=>l.getEntries().forEach(e=>proof[key].push({name:e.name,ms:e.startTime,url:e.url||null}))).observe({type,buffered:true});
 const handle=HTMLCanvasElement.prototype.getContext, observed=new WeakSet();
 HTMLCanvasElement.prototype.getContext=function(kind,...args){
  if(mode==='no-gl'&&/webgl/i.test(kind))return null;
  const gl=handle.call(this,kind,...args);
  if(!gl||!(/webgl/i.test(kind))||!this.closest(root)||observed.has(gl))return gl;
  observed.add(gl);
  const canvas=this;
  for(const method of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']){
   const call=gl[method];if(typeof call!=='function')continue;
   gl[method]=function(...params){
    const result=call.apply(this,params);
    proof.draws++;
    if(!proof.armed||proof.fenceQueued||proof.gpuMs!=null)return result;
    proof.fenceQueued=true;
    // Microtask runs after the synchronous renderer issues its whole batch.
    queueMicrotask(()=>{
     const s=getComputedStyle(canvas),r=canvas.getBoundingClientRect(),hud=canvas.closest(root).querySelector('[data-v2-scene-prep]');
     if(Number(s.opacity)<.02||s.display==='none'||s.visibility==='hidden'||r.bottom<0||r.top>=innerHeight||
        (hud&&!hud.hidden&&getComputedStyle(hud).display!=='none')){proof.fenceQueued=false;return;}
     if(typeof gl.fenceSync!=='function'){proof.gpuStatus='WebGL2 fence unavailable';return;}
     const f=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);if(!f){proof.gpuStatus='Fence unavailable';return;}
     gl.flush();proof.submittedMs=performance.now();
     function poll(){
      const result=gl.clientWaitSync(f,0,0);
      if(result===gl.WAIT_FAILED){gl.deleteSync(f);proof.gpuStatus='Fence wait failed';}
      else if(result===gl.ALREADY_SIGNALED||result===gl.CONDITION_SATISFIED){gl.deleteSync(f);proof.gpuStatus='signaled';proof.gpuMs=performance.now();}
      else requestAnimationFrame(poll);
     }
     requestAnimationFrame(poll);
    });
    return result;
   };
  }
  return gl;
 };
 function observe(){
  const element=document.querySelector(root);if(!element)return;
  const report=()=>{const hud=element.querySelector('[data-v2-scene-prep]');const state=element.getAttribute('data-v2-prep-state');const visible=!!(hud&&!hud.hidden&&hud.getClientRects().length&&getComputedStyle(hud).display!=='none'&&getComputedStyle(hud).visibility==='visible');
   const previous=proof.marks.at(-1);
   if(!previous||previous.state!==state||previous.visible!==visible)proof.marks.push({state,visible,ms:performance.now(),text:hud?.textContent.trim()||null});
  };
  new MutationObserver(report).observe(element,{subtree:true,attributes:true,attributeFilter:['hidden','style','class','data-v2-prep-state','aria-hidden'],childList:true});
  report();
 }
 if(document.readyState==='loading')addEventListener('DOMContentLoaded',observe,{once:true});else observe();
}
function snap(root,posters){
 const e=document.querySelector(root),h=e?.querySelector('[data-v2-scene-prep]'),nav=document.querySelector('.v2-waybar'),c=e?.querySelector('canvas');if(!e)return null;
 const rect=n=>n?{top:n.getBoundingClientRect().top,bottom:n.getBoundingClientRect().bottom,left:n.getBoundingClientRect().left,right:n.getBoundingClientRect().right,width:n.getBoundingClientRect().width,height:n.getBoundingClientRect().height}:null;
 const visible=n=>!!n&&!n.hidden&&n.getClientRects().length>0&&getComputedStyle(n).display!=='none'&&getComputedStyle(n).visibility==='visible'&&Number(getComputedStyle(n).opacity)>.01;
 return {state:e.getAttribute('data-v2-prep-state'),scene:e.getAttribute('data-assembly-state')||e.getAttribute('data-aircraft-state')||e.getAttribute('data-fleet-state'),shown:visible(h),copy:h?.textContent.trim()||'',role:h?.getAttribute('role'),pointer:h?getComputedStyle(h).pointerEvents:null,percent:h?.querySelector('[role=progressbar],progress')!==null&&!!h,posters:Array.from(e.querySelectorAll(posters),n=>({source:n.currentSrc,width:n.naturalWidth,shown:visible(n),bounds:rect(n)})),hud:rect(h),rail:visible(nav)?rect(nav):null,canvas:{opacity:c?Number(getComputedStyle(c).opacity):null,bounds:rect(c)},y:scrollY,width:innerWidth,height:innerHeight,t:performance.now(),gpu:window.__loaderProof};
}
async function verify(browser,base,key,mode){
 const scene=scenes[key],tag=key+'-'+mode, context=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,reducedMotion:mode==='reduced'?'reduce':'no-preference',serviceWorkers:'block'});
 const page=await context.newPage(),rows=[],pending=new Set(),report={tag,width,height,errors:[],samples:[],requests:rows};
 const read=()=>page.evaluate('('+SNAP+')('+JSON.stringify(scene.root)+','+JSON.stringify(scene.poster)+')');
 try{
  await page.addInitScript(instrument,{mode,root:scene.root});
  page.on('pageerror',e=>report.errors.push(e.message));
  page.on('request',r=>{const u=new URL(r.url());if(u.origin===base)rows.push({path:u.pathname,method:r.method(),cad:scene.asset.test(u.pathname),at:Date.now()});});
  if(['delayed','failed','skip-active'].includes(mode))await page.route(url=>url.origin===base&&scene.asset.test(url.pathname),async route=>{
   if(mode==='failed')return route.abort('failed');
   const r=route.request();pending.add(r.url());
   try{await wait(hold);await route.continue();}catch{}finally{pending.delete(r.url());}
  });
  const uri=base+(mode==='skip'?scene.skip:scene.route);
  await page.goto(uri,{waitUntil:'domcontentloaded',timeout:45000});
  // Appear immediately on initial visits; fleet's real deep link performs
  // fragment positioning. No capture mode, test-only app methods or seeks.
  const HUD=page.locator(scene.root+' [data-v2-scene-prep]');
  if(mode==='delayed'){
   const start=Date.now();
   await HUD.waitFor({state:'visible',timeout:22000});
   await page.waitForFunction(root=>{const h=document.querySelector(root+' [data-v2-scene-prep]');if(!h||h.hidden)return false;const s=getComputedStyle(h);return s.display!=='none'&&s.visibility==='visible'&&Number(s.opacity)>.01;},scene.root,{timeout:3500});
   const a=await read();report.samples.push(a);report.pendingAtHud=[...pending];
   assert.equal(a.state,'loading');assert.ok(a.shown);assert.ok(a.hud.bottom>0&&a.hud.top<a.height,'HUD within the visible viewport');
   assert.ok(report.pendingAtHud.length||a.gpu.draws>0,'HUD is backed by pending CAD or actual GPU preparation');
   assert.equal(a.pointer,'none','HUD must not consume pointer input');
   assert.ok(!a.percent&&!/\b\d+(?:[.,]\d+)?\s*%/.test(a.copy),'No synthetic percent');
   assert.ok(a.posters.some(o=>o.width&&o.shown),'Existing poster not displaced while waiting');
   if(width===390){assert.ok(a.rail,'Phone navigation rail remains available');assert.ok(a.hud.bottom<=a.rail.top+1,'HUD clears the phone navigation rail');}
   const clip=path.join(out,tag+'-frames');fs.mkdirSync(clip,{recursive:true});report.clipSamples=[];let clipFrame=0;
   for(let i=0;i<8;i++){
    const before=await read();
    if(i===0||before.shown)await page.screenshot({path:path.join(clip,String(clipFrame++).padStart(3,'0')+'.jpg'),type:'jpeg',quality:85,animations:'allow'});
    report.clipSamples.push({ms:before.t,state:before.state,shown:before.shown,pending:pending.size});
    if(!before.shown)break;
    await wait(210);
   }
   assert.ok(Date.now()-start<25000);
   await page.evaluate(()=>{__loaderProof.armed=true;});
   // Projects can stay on a poster until an ordinary scroll engages the scene.
   if(key==='projects')await page.mouse.wheel(0,125);
   if(key==='fleet')await page.mouse.wheel(0,180);
   const max=Date.now()+90000;let ready,last;let nudge=1;
   while(Date.now()<max){
    last=await read();
    if(!last.shown&&last.state==='ready'&&last.gpu.draws>0&&last.canvas.opacity>.2){
     if(last.gpu.gpuMs!=null){ready=last;break;}
     // Power users can leave the section idle. Request a fresh native-scroll
     // frame after the ready condition rather than calling application APIs.
     await page.mouse.wheel(0,2*nudge);nudge*=-1;
    }
    await wait(250);
   }
   report.samples.push(last);assert.ok(ready,'Actual visible draw and its own WebGL2 fence required: '+JSON.stringify(last));
   await page.screenshot({path:path.join(out,tag+'-rendered.png'),animations:'allow'});
   await page.screenshot({path:path.join(clip,String(clipFrame++).padStart(3,'0')+'.jpg'),type:'jpeg',quality:85,animations:'allow'});
  }else{
   if(mode==='skip-active'){
    await HUD.waitFor({state:'visible',timeout:22000});
    const before=await read();report.samples.push(before);assert.ok(before.shown||before.state==='loading');
    const skip=key==='home'?page.getByRole('link',{name:/^Quick overview/}).first():page.locator('.v2-collection-jump').first();
    await skip.click({timeout:7000});
   }
   if(mode==='skip'||mode==='skip-active'){
    await page.waitForFunction(()=>{const n=document.getElementById(location.hash.slice(1));return !!n&&n.getBoundingClientRect().top<180;},null,{timeout:15000});
   }
   if(mode==='failed'||mode==='no-gl')await page.waitForFunction(root=>['fallback','static','paused'].includes(document.querySelector(root)?.getAttribute('data-v2-prep-state')),scene.root,{timeout:45000});
   // Give preference/hash guards more than the application's 360ms HUD gate.
   if(mode==='failed')await HUD.waitFor({state:'hidden',timeout:5500});
   await page.waitForTimeout(1400);const result=await read();report.samples.push(result);
   assert.ok(!result.shown,mode+' must not leave HUD pinned');
   if(['reduced','save','no-gl','skip'].includes(mode))assert.ok(!result.gpu.marks.some(x=>x.visible),mode+' flashed loading HUD');
   if(['reduced','save','skip'].includes(mode))assert.ok(!rows.some(row=>row.cad),mode+' requested scene CAD despite gating: '+JSON.stringify(rows.filter(row=>row.cad)));
   if(mode!=='skip'&&mode!=='skip-active')assert.ok(result.posters.some(o=>o.shown&&o.width),mode+' must retain baseline imagery');
   if(mode==='failed')assert.ok(rows.some(row=>row.cad),'Fetch fault must exercise actual requested CAD');
   await page.screenshot({path:path.join(out,tag+'.png'),animations:'allow'});
  }
  assert.deepEqual(report.errors,[]);
  console.log('PASS',tag,JSON.stringify(report.samples.map(x=>({state:x.state,scene:x.scene,shown:x.shown,gpuMs:x.gpu.gpuMs}))));
 }catch(error){report.failure=String(error);report.final=await read().catch(()=>null);await page.screenshot({path:path.join(out,tag+'-error.png')}).catch(()=>{});console.error('FAIL',tag,error.message);throw error;}
 finally{fs.writeFileSync(path.join(out,tag+'.json'),JSON.stringify(report,null,2));await context.close();}
}
const SNAP= snap.toString();
// Inline the declared sampling helper for the browser's independent JS realm.
async function run(){
 fs.mkdirSync(out,{recursive:true});const {server,base}=await serve();let browser;
 const failures=[];
 try{
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-timer-throttling']});
  for(const [key,scene] of Object.entries(scenes)){
   for(const mode of ['delayed','reduced','save','failed','no-gl','skip',...(key==='fleet'?[]:['skip-active'])])try{
    await verify(browser,base,key,mode);
   }catch(e){failures.push({key,mode,error:String(e)});}
  }
  fs.writeFileSync(path.join(out,'summary.json'),JSON.stringify({width,height,browser:browser.version(),scenes:Object.keys(scenes),failures},null,2));
  assert.deepEqual(failures,[]);
 }finally{await browser?.close();server.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});

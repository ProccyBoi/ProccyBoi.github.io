'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright');
const [dir,out,px]=process.argv.slice(2); if(!dir||!out||!px)throw Error('Usage: node promotion-proof.cjs WEBSITE_ROOT OUTPUT_DIR VIEWPORT_WIDTH');
const width=+px,height=width===390?844:1000;
const scenes={
 home:{route:'/v2/',skip:'/v2/#overview',root:'[data-assembly]',poster:'[data-assembly-posters] img',asset:/\/assets\/models\/(?:hero\/(?:tramtrace|dash|pi|environment)(?:[.\-/]|$)|(?:tramtrace|framework-pi|framework-mechanics|framework-esp32|hardware\/dash)\/)/i},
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
   if(p!==root&&!p.startsWith(root+path.sep))return res.writeHead(403).end();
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
   if(['reduced','save','skip'].includes(mode)){
    // The next v2 section may legitimately prefetch the same Pi/environment
    // bytes on a direct Home overview jump; assert no foreground hero packs.
    const relevant = row=>row.cad && !(mode==='skip'&&key==='home'&&!/\/(?:tramtrace|dash)(?:[.\-/]|$)/i.test(row.path));
    assert.ok(!rows.some(relevant),mode+' requested scene CAD despite gating: '+JSON.stringify(rows.filter(relevant)));
   }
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
async function verifyPromotion(browser,base){
 const result={viewport:{width,height},checks:[],errors:[]};
 async function step(name,fn){try{result.checks.push({name,ok:true,...await fn()});}catch(error){result.checks.push({name,ok:false,error:String(error)});result.errors.push(name+': '+String(error));}}
 const context=await browser.newContext({viewport:{width,height},serviceWorkers:'block',reducedMotion:'reduce'});
 const page=await context.newPage();
 const exact=async (from,to)=>{
  await page.goto(base+from,{waitUntil:'domcontentloaded'});
  await page.waitForURL(base+to,{timeout:12000});
  return {from,to:new URL(page.url()).pathname+new URL(page.url()).search+new URL(page.url()).hash};
 };
 try{
  for(const [from,to] of [['/','/v2/'],['/index.html','/v2/'],['/?src=qa#overview','/v2/?src=qa#overview'],['/index.html?src=qa#main','/v2/?src=qa#main'],['/#selected-title','/v1/#selected-title'],['/index.html?src=qa#selected-title','/v1/?src=qa#selected-title']])
   await step('redirect '+from,()=>exact(from,to));
  await step('immutable HTML meta fallback',async()=>{
   for(const route of ['/','/index.html']){
    const res=await context.request.get(base+route,{maxRedirects:0});assert.equal(res.status(),200);
    const b=await res.text(), meta=(b.match(/<meta\b[^>]*>/gi)||[]).find(x=>/http-equiv\s*=\s*["']?refresh\b/i.test(x));
    assert.ok(meta&&/url\s*=\s*\/?v2\//i.test(meta),route+' has /v2/ no-JavaScript fallback in served HTML');
   }
   return {status:200};
  });
  await step('root and index with JavaScript off',async()=>{
   const blocked=await browser.newContext({javaScriptEnabled:false,viewport:{width,height},serviceWorkers:'block'});
   try{
    const plain=await blocked.newPage();
    for(const route of ['/','/index.html']){
     await plain.goto(base+route,{waitUntil:'domcontentloaded'});
     await plain.waitForURL(base+'/v2/',{timeout:12000});
     await plain.getByRole('heading',{name:'Andrew Chung',level:1}).waitFor({state:'visible',timeout:6000});
    }
    await plain.screenshot({path:path.join(out,'promotion-no-js.png')});
   }finally{await blocked.close();}
   return {destination:'/v2/'};
  });
  await step('archived first-generation homepage', async()=>{
   await page.goto(base+'/v1/'); await page.getByRole('heading',{name:/Andrew Chung/i,level:1}).waitFor({state:'visible',timeout:7000});
   const proof=await page.evaluate(()=>({landmark:document.getElementById('selected-title')?.textContent,links:Array.from(document.querySelectorAll('a[href]'),a=>[a.textContent.trim(),new URL(a.href).pathname])}));
   assert.ok(proof.landmark,'Legacy selected work anchor is kept');
   assert.ok(proof.links.some(([,u])=>u==='/projects/'||u==='/projects/index.html'),'Archive points to original project catalogue');
   assert.ok(proof.links.some(([,u])=>u==='/book/'||u==='/book/index.html'),'Archive points to original booking');
   await page.screenshot({path:path.join(out,'promotion-v1-home.png')});
   return {destination:new URL(page.url()).pathname,landmark:proof.landmark};
  });
  await step('legacy project search and link',async()=>{
   await page.goto(base+'/projects/?q=Framework#find-projects',{waitUntil:'domcontentloaded'});
   const field=page.getByRole('searchbox',{name:'Search projects and tools'});
   await field.waitFor({state:'visible',timeout:9000});assert.equal(await field.inputValue(),'Framework');
   for(const heading of ['Dual USB-C Framework Card','Framework ESP32 Card'])
    await page.getByRole('heading',{name:heading,exact:true}).waitFor({state:'visible',timeout:6000});
   assert.equal(await page.locator('main h3:visible').count(),2);
   await page.screenshot({path:path.join(out,'promotion-v1-search.png')});
   await page.getByRole('link',{name:/Dual USB-C Framework Card/i}).first().click();
   await page.waitForURL(base+'/projects/framework-dual-usb/',{timeout:12000});
   await page.getByRole('heading',{name:'Dual USB-C',level:1,exact:true}).waitFor({state:'visible',timeout:7000});
   return {destination:new URL(page.url()).pathname,count:2};
  });
  await step('legacy booking remains available at its URL',async()=>{
   const res=await page.goto(base+'/book/',{waitUntil:'domcontentloaded'});
   assert.equal(res.status(),200);assert.equal(new URL(page.url()).pathname,'/book/');
   const heading=await page.getByRole('heading',{level:1}).first().innerText({timeout:7000});
   assert.match(heading,/book|meet|chat|time/i);
   await page.screenshot({path:path.join(out,'promotion-v1-booking.png')});
   return {destination:'/book/',heading};
  });
  if(width===390)await step('phone nav identifies Home after root promotion',async()=>{
   await exact('/','/v2/');
   const rail=page.locator('.v2-waybar'), link=rail.getByRole('link',{name:'Home',exact:true});
   await link.waitFor({state:'visible',timeout:10000});
   assert.equal(await link.getAttribute('aria-current'),'page');
   await page.screenshot({path:path.join(out,'promotion-phone-home.png')});
   return {active:'Home',href:await link.getAttribute('href')};
  });
 }finally{await context.close();fs.writeFileSync(path.join(out,'promotion-results.json'),JSON.stringify(result,null,2));}
 for(const c of result.checks)console.log(c.ok?'PASS':'FAIL',JSON.stringify(c));
 return result;
}

async function verifyDash(browser,base){
 const root='[data-hardware][data-hardware-title="Dash device assembly"]';
 const c=await browser.newContext({viewport:{width,height},serviceWorkers:'block'});
 const page=await c.newPage(), report={viewport:{width,height},phases:[],requested:0,console:[],errors:[]};
 page.on('console',m=>{if(['warning','error'].includes(m.type()))report.console.push(m.text());});
 page.on('pageerror',e=>report.errors.push(e.message));
 let release; const pending=new Promise(resolve=>{release=resolve;});
 try{
  await page.addInitScript(instrument,{mode:'normal',root});
  await page.route('**/assets/models/hardware/dash/assembly.json*',async route=>{
   report.requested++;try{await pending;await route.continue();}catch{}
  });
  await page.goto(base+'/v2/projects/dash/#explore',{waitUntil:'domcontentloaded'});
  const board=page.locator(root), poster=board.locator('[data-hardware-poster]');
  // Existing board controllers load by proximity, including keyboard/focus
  // or fragment jumps, with a retry button only if initialization fails.
  await page.evaluate(selector=>{__loaderProof.armed=true;document.querySelector(selector+' [data-hardware-stage]').scrollIntoView({block:'center',behavior:'instant'});},root);
  const hud=board.locator('[data-v2-scene-prep="hardware"]');
  await hud.waitFor({state:'visible',timeout:18000});
  await page.waitForFunction(selector=>Number(getComputedStyle(document.querySelector(selector+' [data-v2-scene-prep]')).opacity)>.98,root);
  assert.match(await hud.textContent(),/Loading CAD assets/);
  assert.ok(await poster.isVisible(),'Dash keeps its poster during load');
  assert.equal(await page.locator(root+'[data-hardware-state="loading"]').count(),1);
  report.phases.push('loading');
  await page.screenshot({path:path.join(out,'promotion-dash-loading.png')});
  release();
  await page.locator(root+'[data-hardware-state="ready"]').waitFor({state:'visible',timeout:60000});
  await board.locator('canvas').scrollIntoViewIfNeeded();
  await page.waitForFunction(selector=>{const el=document.querySelector(selector);return Number(el.dataset.hardwareFrames)>0&&Number(el.dataset.hardwareDraws)>0&&window.__loaderProof.gpuMs!==null;},root,{timeout:25000});
  report.phases.push('drawn');
  assert.equal(await hud.isVisible(),false,'Board HUD retires once the poster is replaced');
  assert.deepEqual(report.errors,[]);
  report.proof=await page.evaluate(()=>window.__loaderProof);
  assert.equal(report.requested,1);
  await page.screenshot({path:path.join(out,'promotion-dash-drawn.png')});
 }catch(e){report.error=String(e);await page.screenshot({path:path.join(out,'promotion-dash-error.png')}).catch(()=>{});throw e;}
 finally{release();fs.writeFileSync(path.join(out,'promotion-dash.json'),JSON.stringify(report,null,2));await c.close();}
}

async function run(){
 fs.mkdirSync(out,{recursive:true});const {server,base}=await serve();let browser;
 const failures=[];
 try{
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-timer-throttling']});
  if(!process.env.BOARD_ONLY){
   const promoted=await verifyPromotion(browser,base);
   for(const error of promoted.errors)failures.push({key:'promotion',mode:'route',error});
  }
  for(const [key,scene] of Object.entries(scenes)){
   for(const mode of (process.env.PROMOTION_ONLY||process.env.BOARD_ONLY ? [] : ['delayed','reduced','save','failed','no-gl','skip',...(key==='fleet'?[]:['skip-active'])]))try{
    await verify(browser,base,key,mode);
   }catch(e){failures.push({key,mode,error:String(e)});}
  }
  if(width===1440)try{await verifyDash(browser,base);console.log('PASS Dash proximity loading and GPU proof');}catch(e){failures.push({key:'dash',mode:'proximity',error:String(e)});}
  fs.writeFileSync(path.join(out,'summary.json'),JSON.stringify({width,height,browser:browser.version(),scenes:Object.keys(scenes),failures},null,2));
  assert.deepEqual(failures,[]);
 }finally{await browser?.close();server.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});

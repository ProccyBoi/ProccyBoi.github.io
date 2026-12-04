/* Verify the assembled project on the published page, with real local CAD. */
'use strict';
const assert=require('node:assert/strict');
const {chromium,devices}=require('playwright');
const base=process.env.V2_BASE_URL||'http://127.0.0.1:8841';
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try {
  for(const phone of [false,true]){
   const p=await b.newPage({...(phone?devices['iPhone 13']:{}),deviceScaleFactor:1,viewport:phone?{width:390,height:844}:{width:1360,height:900}});
   const requests=[],errs=[];
   p.on('request',r=>requests.push(r.url()));p.on('pageerror',e=>errs.push(e.message));
   await p.goto(base+'/v2/projects/lora-talkie/');
   const viewer=p.locator('[data-talkie]'), poster=viewer.locator('[data-talkie-poster]');
   await poster.scrollIntoViewIfNeeded();await poster.evaluate(e=>e.decode());
   assert.equal(await poster.isVisible(),true);
   assert.equal(requests.some(u=>u.includes('/assembly.glb.gz')),false);
   assert.ok(await viewer.getByRole('link',{name:'Muzi Works',exact:true}).isVisible());
   await viewer.getByRole('button',{name:'Open 3D view'}).click();
   await viewer.locator('canvas').waitFor({state:'visible'});
   const panel=viewer.getByRole('group',{name:'Camera controls'});
   await panel.getByRole('button',{name:'Zoom in',exact:true}).click();
   const toggle=viewer.locator('[data-talkie-toggle]');
   await toggle.click();assert.equal(await toggle.getAttribute('aria-pressed'),'true');
   await viewer.getByRole('button',{name:'Reset view'}).click();
   assert.equal(await toggle.getAttribute('aria-pressed'),'false');
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
   assert.deepEqual(errs,[]);
   if(process.env.TALKIE_SCREENSHOTS){await toggle.click();await p.screenshot({path:process.env.TALKIE_SCREENSHOTS+'/talkie-'+(phone?'390':'1360')+'.png'});}
   await p.close();
  }
  const p=await b.newPage();
  await p.route('**/assembly.glb.gz?*',r=>r.abort());
  await p.goto(base+'/v2/projects/lora-talkie/');await p.getByRole('button',{name:'Open 3D view'}).click();
  await p.getByText(/view could not load/).waitFor();assert.equal(await p.locator('[data-talkie-poster]').isVisible(),true);
  console.log('PASS LoRa Talkie compressed CAD loads on demand at desktop and phone; controls, credit and fallback verified');
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exit(1)});

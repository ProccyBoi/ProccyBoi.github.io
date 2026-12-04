'use strict';
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const base = process.env.V2_BASE_URL || 'http://127.0.0.1:8836';
(async () => {
 const b = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE || '/tmp/chromium',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
  for(const width of [320,390,1440]){
   const p=await b.newPage({viewport:{width,height:850}}), errs=[],req=[];
   p.on('pageerror',e=>errs.push(e.message));p.on('request',x=>req.push(x.url()));
   await p.goto(base+'/v2/projects/runswift/');const fig=p.locator('.runswift-hero');
   await fig.locator('img').evaluate(e=>e.decode());
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   assert.equal(req.some(x=>/nao-v6-study|vendor\/(three|GLTFLoader)/.test(x)),false,'Still-only first load');
   assert.equal((await fig.locator('img').evaluate(e=>e.currentSrc)).endsWith(width<650?'banner-mobile.webp':'banner.webp'),true);
   assert.equal(await fig.locator('canvas').isVisible(),false);
   if(width!==320){
    const button=fig.getByRole('button',{name:'Explore 3D'});
    await button.click();
    await fig.getByRole('button',{name:'Show still'}).waitFor();
    const canvas=fig.locator('canvas');
    assert.equal(await canvas.isVisible(),true);
    assert.equal(await canvas.evaluate(e=>e===document.activeElement),true);
    const before=await canvas.screenshot();
    await p.keyboard.press('ArrowLeft');
    const after=await canvas.screenshot();assert.notDeepEqual(before,after,'rotation renders');
    await p.keyboard.press('Escape');
    assert.equal(await canvas.isVisible(),false);assert.equal(await button.evaluate(e=>e===document.activeElement),true);
    if(process.env.RUNSWIFT_SCREENSHOTS){await p.screenshot({path:process.env.RUNSWIFT_SCREENSHOTS+'/runswift-still-'+width+'.png'});await button.click();await p.screenshot({path:process.env.RUNSWIFT_SCREENSHOTS+'/runswift-interactive-'+width+'.png'});}
   }
   await p.close(); assert.deepEqual(errs,[]);
  }
  const p=await b.newPage();await p.route('**/nao-v6-study.glb.gz*',r=>r.abort());
  await p.goto(base+'/v2/projects/runswift/');await p.getByRole('button',{name:'Explore 3D'}).click();
  await p.getByText(/still is available; 3D could not open/).waitFor();
  assert.equal(await p.locator('.runswift-hero img').isVisible(),true);
  const nojs=await b.newPage({javaScriptEnabled:false});await nojs.goto(base+'/v2/projects/runswift/');
  assert.equal(await nojs.locator('.runswift-hero img').isVisible(),true);
  assert.equal(await nojs.locator('.runswift-hero button').isVisible(),false);
  console.log('PASS: responsive poster at 320, 390 and 1440px; opt-in GLB/rotation and Escape; no JS and failed model fallbacks.');
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exit(1);});

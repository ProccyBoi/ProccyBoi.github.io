/* Phone browsing should not download hero CAD until requested. An actual
 * static server and Chromium with WebGL are required. Optional: V2_BASE_URL,
 * CHROMIUM_EXECUTABLE and V2_PHONE_SCREENSHOTS (an existing directory). */
'use strict';
const {chromium, devices}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE || undefined,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const o=(process.env.V2_BASE_URL || 'http://127.0.0.1:8080').replace(/\/$/,''), base=o+'/v2/';
const out=process.env.V2_PHONE_SCREENSHOTS;
const check = async (width,height,mode='no-preference')=>{
  const c=await browser.newContext({...devices['iPhone 13'],viewport:{width,height},deviceScaleFactor:1,reducedMotion:mode});
  const p=await c.newPage(),assets=[],errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('request',q=>{if(/assets\/(models\/(?:hero|aircraft)\/|vendor\/three\.min\.js)/.test(q.url()))assets.push(q.url());});
  await p.goto(base);
  await p.locator('[data-assembly][data-assembly-state="static"]').waitFor();
  const first=await p.locator('[data-assembly]').boundingBox();
  assert.ok(first.height<height, 'less than one phone viewport for the introduction');
  assert.equal(await p.locator('.v2-assembly-sticky').evaluate(n=>getComputedStyle(n).position),'relative');
  assert.equal(await p.locator('[data-selected-work].is-scene').count(),0);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.deepEqual(assets,[]);
  if(out && width===390 && mode==='no-preference') await p.screenshot({path:path.join(out,'home.png')});
  const browse=p.getByRole('link',{name:'Browse projects',exact:true});
  await browse.tap(); await p.waitForURL('**/v2/projects/#collection');
  await p.getByRole('searchbox').fill('Kiku');
  await p.locator('[data-v2-search-status]').filter({hasText:/matching/}).waitFor();
  await p.goto(base+'projects/');
  await p.locator('[data-aircraft-state="static"]').waitFor();
  assert.equal(await p.locator('.v3-aircraft-track').count(),0);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  const collection=await p.locator('#collection').boundingBox();
  assert.ok(collection.y<height, 'catalogue begins inside the first phone viewport');
  assert.deepEqual(assets,[]);
  if(out && width===390 && mode==='no-preference') await p.screenshot({path:path.join(out,'projects.png')});
  if(width===390 && mode==='no-preference'){
    await p.getByRole('link',{name:'Watch 3D flight'}).tap();
    await p.waitForURL('**/v2/projects/?view=3d');
    await p.locator('[data-aircraft-hero].is-story').waitFor();
    await p.waitForFunction(()=>document.querySelector('[data-aircraft-hero]').dataset.aircraftState==='ready',null,{timeout:30000});
    assert.ok(assets.some(url=>url.includes('/aircraft/')));
    await p.goBack(); await p.locator('[data-aircraft-state="static"]').waitFor();
    await p.goto(base); await p.getByRole('link',{name:'View 3D showcase'}).tap();
    await p.waitForURL('**/v2/?view=3d');
    await p.waitForFunction(()=>Number(document.querySelector('[data-assembly]').dataset.assemblyModelsReady)>0,null,{timeout:30000});
    await p.goBack(); await p.locator('[data-assembly-state="static"]').waitFor();
  }
  if(mode==='reduce'){
    assert.equal(await p.getByRole('link',{name:'Watch 3D flight'}).count(),0);
    await p.goto(base+'projects/?view=3d');
    await p.locator('[data-aircraft-state="static"]').waitFor();
  }
  assert.deepEqual(errors,[]);
  console.log('PASS',width,height,mode,JSON.stringify({homeHero:Math.round(first.height),catalogueStarts:Math.round(collection.y)}));
  await c.close();
};
try{
  await check(320,660);
  await check(390,844);
  await check(430,932);
  await check(390,844,'reduce');
  const p=await browser.newPage({viewport:{width:1440,height:900}});
  await p.goto(base);
  await p.locator('[data-assembly].is-enhanced').waitFor();
  assert.equal(await p.locator('a.v2-phone-flow-only:visible').count(),0);
  await p.goto(base+'projects/');
  await p.locator('[data-aircraft-hero].is-story').waitFor();
  assert.equal(await p.locator('a.v2-phone-flow-only:visible').count(),0);
  console.log('PASS desktop keeps original active 3D heroes');
} finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

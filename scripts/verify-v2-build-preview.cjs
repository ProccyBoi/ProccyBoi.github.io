/* Actual Reflow preview playback, lazy fetch, motion preference and route. */
const {chromium}=require('playwright'), assert=require('node:assert/strict');
const base=(process.env.V2_BASE_URL||'http://127.0.0.1:8080').replace(/\/$/,'');
(async()=>{const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE || undefined,args:['--disable-gpu']});
try{const p=await browser.newPage({viewport:{width:1440,height:900}});
await p.goto(base+'/v2/#demos'); const card=p.locator('.v2-build-reflow'), video=card.locator('video');
assert.equal(await video.getAttribute('src'),null);
await card.hover();
await p.waitForFunction(()=>document.querySelector('.v2-build-reflow video').currentTime>0,null,{timeout:12000});
assert.equal(await card.evaluate(e=>e.classList.contains('is-previewing')),true);
await p.mouse.move(15,15);
await p.waitForFunction(()=>document.querySelector('.v2-build-reflow video').paused);
await p.emulateMedia({reducedMotion:'reduce'});
const requests=[];p.on('request',r=>{if(r.url().includes('reflow-preview.mp4'))requests.push(r.url())});
await p.reload();await card.hover();await p.waitForTimeout(700);
assert.equal(requests.length,0);assert.equal(await video.getAttribute('src'),null);
await card.click();await p.waitForURL('**/v2/projects/skylabs/reflow/');
console.log('PASS live local Reflow hover video, pause, reduced motion no download, click-to-simulation');
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exit(1)});

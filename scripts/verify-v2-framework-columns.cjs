/* Real CAD projection versus the same card labels/hit areas users see. */
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const base=process.env.V2_BASE_URL||'http://127.0.0.1:8080';
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
 for(const [width,height] of [[1600,900],[768,1024]]){
  const page=await browser.newPage({viewport:{width,height}});
  try{
   await page.goto(base+'/v2/?selectedCapture&view=3d#work-framework',{waitUntil:'domcontentloaded'});
   await page.waitForFunction(()=>window.__v2Selected&&document.querySelector('[data-selected-work]').dataset.selectedBackgroundReady==='true',null,{timeout:90000});
   const reports=await page.evaluate(()=>{
    const t=window.__v2Selected, stage=document.querySelector('.v2-selected-stage'), canvas=stage.querySelector('canvas');
    const cards=[...stage.querySelectorAll('.v2-framework-card')], box=canvas.getBoundingClientRect();
    function measure(){
     return t.composition.names.map((name,index)=>{
      const bounds=t.composition.bounds.get(name), c=cards[index], r=c.getBoundingClientRect(), label=c.querySelector('.v2-framework-copy'), inner=label.querySelector('h4');
      const range=document.createRange();range.selectNodeContents(inner);const txt=range.getBoundingClientRect();
      const offsets=Array.from({length:8},(_,i)=>new THREE.Vector3(i&1?bounds.max.x:bounds.min.x,i&2?bounds.max.y:bounds.min.y,i&4?bounds.max.z:bounds.min.z).project(t.camera));
      const x=(Math.max(...offsets.map(p=>p.x))+Math.min(...offsets.map(p=>p.x)))*.25+.5;
      return {name,min:Math.min(...offsets.map(p=>p.x)),max:Math.max(...offsets.map(p=>p.x)),dx:Math.round((box.left+x*box.width-r.left-r.width/2)*100)/100,text:Math.abs(txt.left+txt.width/2-r.left-r.width/2)};
     });
    }
    t.composition.frame(t.camera,.8,stage.clientWidth,stage.clientHeight);
    const before=measure();
    return {before, after:[0,.24,.48,.8,1].map(progress=>{t.seekProgress(progress);return measure()})};
   });
   assert.ok(reports.after.flat().every(row=>Math.abs(row.dx)<1&&row.text<2&&row.min>=-1&&row.max<=1),JSON.stringify(reports));
   console.log(width+'px',JSON.stringify({before:reports.before.map(p=>p.dx),after:reports.after.at(-1).map(p=>p.dx),maxError:Math.max(...reports.after.flat().map(p=>Math.abs(p.dx)))}));
  } finally { await page.close(); }
 }
 const phone=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
 try{
  await phone.goto(base+'/v2/#work-framework',{waitUntil:'domcontentloaded'});
  const widths=await phone.locator('.v2-framework-card').evaluateAll(cards=>cards.map(card=>{
   const box=card.getBoundingClientRect(), line=document.createRange();
   line.selectNodeContents(card.querySelector('h4'));const text=line.getBoundingClientRect();
   return Math.abs(box.left+box.width/2-text.left-text.width/2);
  }));
  assert.equal(widths.length,4);assert.ok(widths.every(x=>x<2),JSON.stringify(widths));
  assert.equal(await phone.locator('[data-selected-canvas]').count(),0);
  console.log('390px: all four poster labels centred without loading the CAD stage');
 } finally {await phone.close()}
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

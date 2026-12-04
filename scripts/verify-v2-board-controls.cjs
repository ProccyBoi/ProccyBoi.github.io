/* Exercise the common controls from the published routes, with real CAD. */
const {chromium,devices}=require('playwright');
const assert=require('node:assert/strict');
const base=process.env.V2_BASE_URL||'http://127.0.0.1:8808';
const models=[
  ['/v2/projects/skylabs/boards/telemetry/','[data-hardware-state=ready]','[data-hardware-explode]','[data-hardware-stage]'],
  ['/v2/projects/skylabs/boards/ground-station/','[data-hardware-state=ready]','[data-hardware-explode]','[data-hardware-stage]'],
  ['/v2/projects/framework-logic-analyser/','[data-hardware-state=ready]','[data-hardware-explode]','[data-hardware-stage]'],
  ['/v2/projects/framework-raspberry-pi/','[data-pi-state=ready]','[data-pi-explode]','[data-pi-stage]'],
  ['/v2/projects/framework-expansion-card/','[data-explorer-mounted=true]','[data-framework-explode]','[data-framework-stage]'],
  ['/v2/projects/framework-dual-usb/','[data-explorer-mounted=true]','[data-dual-usb-explode]','[data-dual-usb-stage]'],
  ['/v2/projects/tramtrace/','[data-explorer-mounted=true]','[data-pcb-explode]','.pcb-object-stage'],
  ['/v2/projects/coaster/','[data-explorer-mounted=true]','[data-coaster-explode]','[data-coaster-stage]']
];
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try {
    for (const [index,[url,ready,primary,stage]] of models.entries()) {
      const phone=index%2===1;
      const page=await browser.newPage({...phone&&devices['iPhone 13'],viewport:phone?{width:390,height:844}:{width:1280,height:900},reducedMotion:'reduce'});
      try {
        await page.goto(base+url);
        await page.locator(stage).scrollIntoViewIfNeeded();
        await page.locator(ready).first().waitFor({timeout:45000});
        const toolbar=page.getByRole('group',{name:'Camera controls',exact:true});
        await toolbar.waitFor();
        const keys=[];
        await page.exposeFunction('seeCameraKeys',key=>keys.push(key));
        await page.evaluate(()=>document.addEventListener('keydown',event=>{if((!event.isTrusted)&&event.target.closest('.v2-board-stage'))window.seeCameraKeys(event.key);}));
        const zoom=toolbar.getByRole('button',{name:'Zoom in',exact:true});
        const zoomSize=await zoom.boundingBox();
        assert.ok(zoomSize.width>=44 && zoomSize.height>=44,'44px camera touch target');
        assert.ok(zoomSize.width<=64,'Camera zoom stays compact instead of inheriting the 136px legacy action width');
        await zoom.click();
        await toolbar.getByRole('button',{name:'Zoom out',exact:true}).click();
        await page.locator(primary).click();
        assert.equal(await page.locator(primary).getAttribute('aria-pressed'),'true');
        await toolbar.getByRole('button',{name:'Reset view',exact:true}).click();
        assert.equal(await page.locator(primary).getAttribute('aria-pressed'),'false');
        assert.deepEqual(keys,['+','-','Home']);
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
        console.log('PASS',url,phone?'390 px touch layout':'1280 px desktop layout');
      } finally {await page.close();}
    }
    const page=await browser.newPage({viewport:{width:390,height:844}});
    try {
      await page.addInitScript(()=>{const old=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(name,...args){return name.includes('webgl')?null:old.call(this,name,...args);};});
      await page.goto(base+'/v2/projects/framework-expansion-card/');
      await page.locator('[data-framework-stage]').scrollIntoViewIfNeeded();
      await page.locator('.v2-board-offline').waitFor();
      assert.ok(await page.locator('.v2-board-offline img').evaluate(e=>e.decode().then(()=>e.naturalWidth>0)));
      assert.equal(await page.getByRole('group',{name:'Camera controls'}).count(),0);
      console.log('PASS no-WebGL provides a real project poster and retires camera actions');
    } finally {await page.close();}
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

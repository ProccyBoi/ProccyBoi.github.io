// Verify the gallery opening with a real browser. Set V2_BASE_URL and optional CHROMIUM_EXECUTABLE.
const assert = require('node:assert/strict');
const {chromium, devices} = require('playwright');
const base = (process.env.V2_BASE_URL || 'http://127.0.0.1:8080').replace(/\/$/, '');
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE || undefined,
    args:['--use-angle=swiftshader', '--enable-unsafe-swiftshader']});
  try {
    for (const phone of [false,true]) {
      const context = await browser.newContext(phone ? {...devices['iPhone 13'], viewport:{width:390,height:844}} : {viewport:{width:1440,height:900}});
      try {
        const page = await context.newPage();
        if (!phone) await page.route('**/assets/v2-hero-assets.js?*',async route => {await wait(1550);await route.continue()});
        await page.goto(base + '/v2/');
        const nav = page.locator(phone ? '.v2-waybar' : '.v2-header');
        await nav.waitFor({state:'attached'});
        assert.equal(await nav.isVisible(),false);
        assert.equal(await page.locator('[data-assembly-intro] a[href$=".pdf"]').count(),0,'The intro does not duplicate the CV');
        assert.ok(await page.locator('.v2-assembly-posters img').first().isVisible());
        if(phone) {
          await page.getByRole('link',{name:'View 3D showcase'}).waitFor();
          assert.equal(await page.locator('[data-v2-scene-prep="home"]').count(),0,'Plain phone does not signal a load it is not performing');
        } else {
          const prep = page.locator('[data-v2-scene-prep="home"]');
          await prep.waitFor({state:'visible'});
          assert.equal(await prep.innerText(),'Loading 3D showcase');
          assert.equal(await prep.evaluate(el=>getComputedStyle(el).pointerEvents),'none');
          assert.equal(await page.getByRole('link',{name:'Selected work',exact:true}).isVisible(),true);
          await page.waitForFunction(()=>document.querySelector('[data-assembly]').dataset.v2PrepState==='ready',{timeout:35000});
          await prep.waitFor({state:'hidden'});
        }
        await page.evaluate(()=>window.scrollTo(0,150));
        await nav.waitFor({state:'visible'});
        await page.evaluate(()=>window.scrollTo(0,0));
        assert.equal(await nav.isVisible(),true,'The revealed header survives being scrolled back to the top');
        await page.goto(base + '/v2/?keyboard=1');
        await nav.waitFor({state:'hidden'});
        await page.keyboard.press('Tab');
        await nav.waitFor({state:'visible'});
      } finally {await context.close()}
    }
    console.log('PASS gallery opening, visible non-blocking loader, restored scroll/keyboard navigation, one CV action, plain phone 3D opt-in.');
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1});

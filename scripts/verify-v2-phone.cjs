/* Real v2 mobile navigation and catalogue interactions. Run with Playwright and
 * a static server; set V2_BASE_URL and optionally CHROMIUM_EXECUTABLE. */
'use strict';
const assert = require('node:assert/strict');
const {chromium, devices} = require('playwright');
const base = process.env.V2_BASE_URL || 'http://127.0.0.1:8080';

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
  });
  try {
    for (const width of [320, 375, 390, 430, 640]) {
      const context = await browser.newContext({
        ...devices['iPhone 13'], viewport: {width, height: 844}, deviceScaleFactor: 1,
        reducedMotion: 'reduce'
      });
      try {
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.goto(base + '/v2/');
        const bar = page.getByRole('navigation', {name: 'Primary navigation', exact: true});
        const menu = bar.getByRole('button', {name: 'Menu', exact: true});
        const assertFits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
        assert.equal(await assertFits(), true, `Home fits at ${width}px`);
        await page.locator('.v2-waybar').waitFor({state:'attached'});
        assert.equal(await page.locator('.v2-waybar').isVisible(), false, 'Opening stays quiet before scrolling');
        await page.evaluate(() => window.scrollTo(0, 95));
        await bar.waitFor();
        assert.equal(await bar.getByRole('link', {name: 'Home'}).getAttribute('aria-current'), 'page');
        for (const label of ['Home', 'Projects', 'Menu']) {
          const rect = await bar.getByRole(label === 'Menu' ? 'button' : 'link', {name: label, exact: true}).boundingBox();
          assert.ok(rect.width >= 44 && rect.height >= 44, label + ' is thumb-friendly');
        }
        assert.equal(await bar.evaluate(el => getComputedStyle(el).position), 'sticky');
        assert.equal((await bar.boundingBox()).y, 0, 'The masthead belongs at the top');
        await menu.tap();
        const dialog = page.getByRole('dialog', {name: 'Menu'});
        await dialog.waitFor();
        assert.equal(await dialog.locator('img').count(), 0, 'Menu contains destinations, not thumbnails');
        for (const label of ['About', 'View CV', 'Contact', 'Book time']) await dialog.getByRole('link', {name: label}).waitFor();
        await page.goBack();
        await dialog.waitFor({state: 'hidden'});
        assert.equal(await menu.getAttribute('aria-expanded'), 'false');
        await menu.tap();
        await dialog.getByRole('link', {name: 'About'}).tap();
        await page.waitForURL('**/v2/about/');
        assert.equal(await assertFits(), true, `About fits at ${width}px`);
        await bar.getByRole('link', {name: 'Projects'}).tap();
        await page.waitForURL('**/v2/projects/#collection');
        assert.equal(await assertFits(), true, `Projects fits at ${width}px`);
        assert.equal(await page.locator('#collection').evaluate(el => getComputedStyle(el).position), 'relative');
        const tabs = page.getByRole('navigation', {name: 'Project categories'});
        assert.equal(await tabs.getByRole('link').count(), 4);
        for (const link of await tabs.getByRole('link').all()) {
          const rect = await link.boundingBox();
          assert.ok(rect.height >= 44 && rect.x >= 0 && rect.x + rect.width <= width, 'Every filter fits without a horizontal scroll');
        }
        assert.equal(await tabs.getByRole('link').first().evaluate(el => getComputedStyle(el).borderTopWidth), '0px');
        const search = page.getByRole('searchbox');
        assert.equal(await search.evaluate(el => getComputedStyle(el).fontSize), '16px');
        await tabs.getByRole('link', {name: /Hardware/}).tap();
        await search.fill('Kiku');
        await page.waitForURL('**/v2/projects/?category=hardware&q=Kiku#collection');
        assert.equal(await page.locator('[data-v2-project-group="hardware"] [data-v2-project]:visible').count(), 1);
        await page.getByRole('button', {name: 'Clear filters'}).tap();
        await page.waitForURL('**/v2/projects/#collection');
        await page.goto(base + '/v2/projects/skylabs/');
        await menu.tap();
        const sections = dialog.getByRole('navigation', {name: 'On this page'});
        await sections.getByRole('link', {name: 'Boards'}).tap();
        await page.waitForURL('**/v2/projects/skylabs/#boards');
        await dialog.waitFor({state: 'hidden'});
        await page.waitForFunction(() => document.activeElement.id === 'boards');
        await menu.tap();
        await page.keyboard.press('Escape');
        await dialog.waitFor({state: 'hidden'});
        assert.equal(await assertFits(), true, `Case study fits at ${width}px`);
        assert.deepEqual(errors, []);
        console.log(`PASS phone ${width}px: bar, menu, Back, section navigation, search, filters, widths`);
      } finally { await context.close(); }
    }
    const desktop = await browser.newPage({viewport:{width:1440,height:900}, reducedMotion:'reduce'});
    await desktop.goto(base + '/v2/');
    assert.equal(await desktop.locator('.v2-header .v2-nav').isVisible(), false);
    await desktop.keyboard.press('Tab');
    await desktop.locator('.v2-header .v2-nav').waitFor();
    assert.equal(await desktop.locator('.v2-waybar:visible').count(), 0);
    await desktop.close();
    const noScript = await browser.newPage({viewport:{width:390,height:844}, javaScriptEnabled:false});
    await noScript.goto(base + '/v2/');
    await noScript.locator('.v2-header .v2-nav a[href="/v2/projects/"]').waitFor();
    await noScript.close();
    console.log('PASS desktop navigation and JavaScript-off links');
  } finally { await browser.close(); }
})().catch(error => {console.error(error); process.exitCode = 1;});

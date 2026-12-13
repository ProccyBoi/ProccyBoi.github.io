/* Run with Playwright and a local server, e.g.
 * V2_BASE_URL=http://127.0.0.1:8151 node scripts/verify-v2-portfolio.cjs
 * Optionally set CHROMIUM_EXECUTABLE. No live APIs or form submissions.
 */
'use strict';
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const origin = new URL(process.env.V2_BASE_URL || 'http://127.0.0.1:8151').origin;
const home = origin + '/v2/';
const projects = home + 'projects/';
const sizes = [[390, 844], [768, 1024], [1024, 768], [1440, 900], [1920, 1080]];
const work = '[data-v2-project-group]:not([data-v2-project-group="demos"]) [data-v2-project]';
const demos = '[data-v2-project-group="demos"] [data-v2-project]';

async function scenario(browser, label, [width, height], options, check) {
  const context = await browser.newContext({
    viewport: { width, height }, isMobile: width === 390, hasTouch: width === 390,
    serviceWorkers: 'block', ...options
  });
  const errors = [], requests = [];
  try {
    await context.route('**/*', route => {
      const request = route.request(), url = new URL(request.url());
      if (url.origin !== origin || !['GET', 'HEAD'].includes(request.method())) return route.abort();
      requests.push(url.pathname);
      return route.continue();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    page.on('pageerror', error => errors.push(error.message));
    page.on('response', response => {
      if (response.status() >= 400) errors.push(response.status() + ' ' + response.url());
    });
    await check(page, requests);
    assert.deepEqual(errors, [], 'Unexpected browser or HTTP errors');
    console.log('PASS', width + 'px', label);
  } catch (error) {
    console.error('FAIL', width + 'px', label, errors);
    throw error;
  } finally {
    await context.close();
  }
}

async function visit(page, url) {
  const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
  assert.equal(response?.status(), 200, url);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  assert.equal(await page.locator('h1').count(), 1, url);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Horizontal overflow at ' + url);
}

async function visibleOnEntry(page, url) {
  await visit(page, url);
  // Checking the hit target before any clicks or Tab avoids accidentally
  // revealing a hidden header by scrolling or focusing it in the test.
  const nav = page.getByRole('navigation', { name: 'Primary navigation', exact: true });
  const link = nav.getByRole('link', { name: 'Projects', exact: true });
  await link.waitFor();
  assert.equal(new URL(await link.getAttribute('href'), url).pathname, '/v2/projects/');
  assert.ok(await link.evaluate(a => {
    const box = a.getBoundingClientRect();
    const target = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
    return scrollY === 0 && box.top >= 0 && box.bottom <= innerHeight &&
      a.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) && a.contains(target);
  }), 'Projects must be visible and clickable without first scrolling or pressing Tab at ' + url);
}

async function phoneMenu(page) {
  const toggle = page.locator('[data-way-menu]');
  await toggle.focus();
  await page.keyboard.press('Enter');
  const menu = page.getByRole('dialog', { name: 'Menu' });
  await menu.waitFor();
  assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
  await page.keyboard.press('Tab');
  assert.ok(await menu.evaluate(node => node.contains(document.activeElement)), 'Keyboard focus stays inside the menu');
  for (const path of ['/v2/about/', '/v2/book/', '/v2/about/#contact', '/assets/documents/Andrew_Chung_Public_CV.pdf']) {
    assert.ok(await menu.locator('a[href="' + path + '"]').isVisible(), 'Menu link ' + path);
  }
  await page.keyboard.press('Escape');
  await menu.waitFor({ state: 'hidden' });
  await page.waitForFunction(() => document.activeElement?.matches('[data-way-menu]') && !history.state?.v2WayfinderOpen);
  assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
}

async function catalogue(page) {
  await visit(page, projects + '#collection');
  const search = page.locator('[data-v2-search]');
  const hardware = page.locator('[data-v2-category="hardware"]');
  const visible = selector => page.locator(selector + ':visible').count();
  assert.equal(await visible(work), 16);
  assert.equal(await visible(demos), 5);
  await hardware.click();
  await search.fill('Kiku');
  await page.waitForURL(url => url.searchParams.get('q') === 'Kiku');
  const saved = page.url(), url = new URL(saved);
  assert.equal(url.searchParams.get('q'), 'Kiku');
  assert.equal(url.searchParams.get('category'), 'hardware');
  assert.equal(url.hash, '#collection');
  assert.equal(await visible(work), 1);
  assert.equal(await visible(demos), 0);
  await page.locator(work + '[href="/v2/projects/kiku/"]').click();
  await page.waitForURL(projects + 'kiku/', { waitUntil: 'domcontentloaded' });
  await page.goBack({ waitUntil: 'domcontentloaded' });
  await page.waitForURL(saved, { waitUntil: 'domcontentloaded' });
  assert.equal(await search.inputValue(), 'Kiku');
  assert.equal(await hardware.getAttribute('aria-current'), 'true');
  assert.equal(await visible(work), 1);
  // A fresh document must also reconstruct the filter from a shared URL.
  await page.reload({ waitUntil: 'domcontentloaded' });
  assert.equal(await search.inputValue(), 'Kiku');
  assert.equal(await visible(work), 1);
  await search.fill('unmatched-938462');
  assert.equal(await visible(work), 0);
  assert.match(await page.locator('[data-v2-search-status]').innerText(), /no results/i);
  await page.locator('[data-v2-clear-filters]').click();
  await page.waitForURL(projects + '#collection');
  assert.equal(page.url(), projects + '#collection');
  assert.equal(await visible(work), 16);
  assert.equal(await visible(demos), 5);
}

async function hardware(page, slug, animated) {
  await visit(page, projects + slug + '/#explore');
  const viewer = page.locator('#explore [data-hardware]');
  await viewer.locator('[data-hardware-stage]').scrollIntoViewIfNeeded();
  await page.waitForFunction(() => {
    const data = document.querySelector('#explore [data-hardware]').dataset;
    return data.hardwareState === 'unavailable' || (data.hardwareState === 'ready' && Number(data.hardwareDraws) > 0);
  }, null, { timeout: 90000 });
  assert.equal(await viewer.getAttribute('data-hardware-state'), 'ready', 'Expected a working WebGL assembly');
  const canvas = viewer.locator('[data-hardware-canvas]');
  assert.ok(await canvas.isVisible());
  await canvas.press(']');
  assert.ok(await viewer.getAttribute('data-hardware-selection'), 'Keyboard part identification');
  await canvas.press('Escape');
  assert.equal(await viewer.getAttribute('data-hardware-selection'), '');
  const toggle = viewer.locator('[data-hardware-explode]');
  for (const target of [1, 0]) {
    const start = Number(await viewer.getAttribute('data-hardware-frames'));
    await toggle.click();
    assert.equal(await toggle.getAttribute('aria-pressed'), String(Boolean(target)));
    // The viewer publishes progress only after drawing the actual frame.
    await page.waitForFunction(expected => {
      const data = document.querySelector('#explore [data-hardware]').dataset;
      return Number(data.hardwareProgress) === expected && data.hardwareMotion === 'idle';
    }, target, { timeout: 60000 });
    const frames = Number(await viewer.getAttribute('data-hardware-frames')) - start;
    assert.ok(frames >= (animated ? 2 : 1), 'Assembly must render both changes of pose');
  }
}

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
  });
  try {
    for (const size of sizes) {
      const reduced = [768, 1024, 1920].includes(size[0]);
      await scenario(browser, 'entry navigation and responsive layout', size,
        { reducedMotion: reduced ? 'reduce' : 'no-preference' }, async (page, requests) => {
          await visibleOnEntry(page, home);
          if (size[0] === 390) await phoneMenu(page);
          if (reduced) await page.locator('[data-assembly-state="static"]').waitFor({ state: 'attached' });
          await visibleOnEntry(page, projects);
          if (reduced) {
            await page.locator('[data-aircraft-state="static"]').waitFor({ state: 'attached' });
            assert.ok(!requests.some(path => /^\/assets\/models\/(hero|aircraft)\//.test(path)), 'Reduced motion should skip 3D packs');
            await page.locator('[data-v2-project-group="hardware"] [href="/v2/projects/metroboard/"]').click();
            await page.waitForURL(projects + 'metroboard/', { waitUntil: 'domcontentloaded' });
          }
        });
    }
    for (const size of [sizes[0], sizes[3]]) {
      await scenario(browser, 'catalogue search, shared URL, Back and reset', size, { reducedMotion: 'reduce' }, catalogue);
    }
    await scenario(browser, 'native navigation and catalogue without JavaScript', sizes[0], { javaScriptEnabled: false }, async page => {
      await visibleOnEntry(page, home);
      await page.locator('.v2-nav a[href="/v2/projects/"]').click();
      await page.waitForURL(projects);
      assert.equal(await page.locator(work + ':visible').count(), 16);
      assert.equal(await page.locator(demos + ':visible').count(), 5);
      await page.locator(work + '[href="/v2/projects/kiku/"]').click();
      await page.waitForURL(projects + 'kiku/', { waitUntil: 'domcontentloaded' });
      assert.ok(await page.locator('h1').isVisible());
    });
    await scenario(browser, 'Dash animated teardown and reassembly', sizes[3], {}, page => hardware(page, 'dash', true));
    await scenario(browser, 'Metroboard reduced-motion assembly', sizes[0], { reducedMotion: 'reduce' }, page => hardware(page, 'metroboard', false));
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });

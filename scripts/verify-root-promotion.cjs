/* Root cutover contract: canonical routes, compatibility, archive, retirements. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const repo = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(repo, file), 'utf8');
const origin = 'https://andrewchung.engineer';
const root = read('index.html'), legacy = read('v0/index.html');
const sitemap = read('sitemap.xml');
for (const route of ['', 'about/', 'book/', 'projects/', 'projects/skylabs/', 'projects/kiku/']) {
  for (const version of ['', 'v2/']) {
    const document = read(version+route+'index.html');
    assert.ok(document.includes('<link rel="canonical" href="'+origin+'/'+route+'">'), version+route);
    assert.match(document, /class="v2-brand"/);
  }
  assert.ok(sitemap.includes('<loc>'+origin+'/'+route+'</loc>'));
}
assert.ok(!root.includes('http-equiv="refresh"'), 'The default homepage must render at root');
assert.match(legacy, /<link rel="canonical" href="https:\/\/andrewchung\.engineer\/v0\/"/);
assert.match(legacy, /href="\/v0\/projects\//);
assert.doesNotMatch(root, /href="\/v0\/"|Original portfolio/, "Archive stays live without a homepage link");
const preservation = root.match(/<script>\s*(\(\(\) => \{\s*const archived[\s\S]*?)<\/script>/)[1];
function redirects(raw, expected) {
  const url = new URL(raw, origin), destinations = [];
  vm.runInNewContext(preservation, {location:{search:url.search,hash:url.hash,replace:to=>destinations.push(to)}});
  assert.deepEqual(destinations, expected, raw);
}
for (const anchor of ['home-title','selected-title','signal-path-title','home-experience-title','start-title']) {
  assert.ok(legacy.includes('id="'+anchor+'"'));
  redirects('/?ref=original#'+anchor, ['/v0/?ref=original#'+anchor]);
}
for (const raw of ['/', '/index.html', '/#main', '/#work-framework', '/#bad%C3']) redirects(raw, []);
for (const retired of ['v3','v5','projects/bondwire-buck-converter','v2/projects/bondwire-buck-converter','assets/images/v2/thesis']) {
  assert.equal(fs.existsSync(path.join(repo, retired)), false, retired);
  assert.ok(!sitemap.includes(origin+'/'+retired+'/'));
}
const sitemapEntries = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
assert.equal(new Set(sitemapEntries).size, sitemapEntries.length, "Duplicate sitemap URL");
for (const url of sitemapEntries) {
  const target = new URL(url);
  assert.equal(target.origin, origin, url);
  assert.equal(target.href, origin + target.pathname, url);
  assert.doesNotMatch(target.pathname, /^\/(?:v[0-9]+|lab|reports|docs)\/|^\/projects\/(?:scopelab|mosfet-operating-regions|lithography-animation|isolated-glitch-tester)\//);
  const page = read(target.pathname.slice(1)+'index.html');
  assert.ok(page.includes('rel="canonical" href="'+url+'"'), 'Not self-canonical: '+url);
  assert.doesNotMatch(page, /<meta[^>]*(?:content="noindex|http-equiv="refresh")/i);
}
assert.ok(read('robots.txt').includes('Sitemap: '+origin+'/sitemap.xml'));
assert.ok(sitemap.includes(origin+'/shared/flight-review/'));
assert.ok(read('v4/index.html'));
console.log('PASS: canonical root experience, v2 compatibility, v0 archive and retired routes.');

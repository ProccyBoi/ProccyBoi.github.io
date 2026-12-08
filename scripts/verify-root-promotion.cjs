/* Root cutover contract: canonical routes, compatibility, archive, retirements. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const repo = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(repo, file), 'utf8');
const origin = 'https://proccyboi.github.io';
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
assert.match(legacy, /<link rel="canonical" href="https:\/\/proccyboi\.github\.io\/v0\/"/);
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
assert.ok(!sitemap.includes(origin+'/v2/'));
assert.ok(sitemap.includes(origin+'/shared/flight-review/'));
assert.ok(read('v4/index.html'));
console.log('PASS: canonical root experience, v2 compatibility, v0 archive and retired routes.');

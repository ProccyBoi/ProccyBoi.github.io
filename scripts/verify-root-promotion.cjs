/* Contract checks for the root entry, original homepage archive and canonical sitemap. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const repo = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(repo, file), 'utf8');
const entry = read('index.html'), legacy = read('v1/index.html'), current = read('v2/index.html');
const canonical = '<link rel="canonical" href="https://proccyboi.github.io/v2/">';
for (const document of [entry, current]) assert.ok(document.includes(canonical));
assert.match(entry, /<meta http-equiv="refresh" content="0; url=\/v2\/">/);
assert.ok(entry.includes('<a href="/v2/">'));
assert.ok(entry.includes('<a href="/v1/">'));
assert.ok(current.includes('<a href="/v1/">'));
assert.match(legacy, /<base href="\/">/);
assert.match(legacy, /<link rel="canonical" href="https:\/\/proccyboi\.github\.io\/v1\/">/);
assert.match(legacy, /href="\/v1\/#main"/);
assert.match(legacy, /<main id="main"/);
assert.match(legacy, /<a href="projects\/">/);
assert.match(legacy, /<a href="book\/">/);
for (const route of ['v1/', 'projects/', 'about/']) {
  const document = read(route+'index.html');
  const brand = document.match(/<a class="brand brand-plain" href="([^"]+)">/)?.[1];
  assert.ok(brand, route+' must provide a home link');
  assert.equal(new URL(brand, 'https://proccyboi.github.io/').pathname, '/v1/', route+' must return to the original home');
}
const promotion = entry.match(/<script>([\s\S]*?)<\/script>/)?.[1];
assert.ok(promotion, 'inline redirect must run before fallback');
assert.ok(entry.indexOf(promotion) < entry.indexOf('http-equiv="refresh"'));
function redirects(raw, expected) {
  const url = new URL(raw, 'https://proccyboi.github.io/'), destinations = [];
  vm.runInNewContext(promotion, {location:{search:url.search,hash:url.hash,replace:to=>destinations.push(to)}});
  assert.deepEqual(destinations, [expected], raw);
}
redirects('/', '/v2/');
redirects('/index.html', '/v2/');
redirects('/?ref=portfolio%3Fnewsletter#overview', '/v2/?ref=portfolio%3Fnewsletter#overview');
redirects('/#main', '/v2/#main');
redirects('/#bad%C3', '/v2/#bad%C3');
redirects('/?continue=https://example.invalid#//example.invalid', '/v2/?continue=https://example.invalid#//example.invalid');
const anchors = ['home-title', 'selected-title', 'signal-path-title', 'home-experience-title', 'start-title'];
for (const anchor of anchors) {
  assert.ok(legacy.includes('id="'+anchor+'"'));
  redirects('/?ref=original#'+anchor, '/v1/?ref=original#'+anchor);
}
redirects('/#%73elected-title', '/v1/#%73elected-title');
const urls = [...read('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map(match=>match[1]);
assert.ok(!urls.includes('https://proccyboi.github.io/'), 'redirect must not be a canonical sitemap entry');
for (const route of ['/v1/','/v2/','/projects/','/v2/projects/','/shared/flight-review/'])
  assert.ok(urls.includes('https://proccyboi.github.io'+route), route);
console.log('PASS: root redirect, static fallback, exact query/fragment routing, original homepage and canonical sitemap');

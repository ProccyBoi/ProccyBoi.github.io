/* Rebuild the lossless GLB downloads for the shared case-study viewer.
 * Run with --check to validate the committed copies against the original CAD.
 * Comparing decoded bytes also accepts copies produced by other zlib versions.
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {gzipSync, gunzipSync} = require('node:zlib');
const root = path.resolve(__dirname, '../assets/models/hardware');
const check = process.argv.includes('--check');
let count = 0, plainTotal = 0, gzipTotal = 0;
for (const slug of fs.readdirSync(root).sort()) {
  const manifestPath = path.join(root, slug, 'assembly.json');
  if (!fs.existsSync(manifestPath)) continue;
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const model = path.join(root, slug, 'board.glb');
  assert.equal(manifest.modelUrl, '/assets/models/hardware/' + slug + '/board.glb');
  const source = fs.readFileSync(model);
  assert.equal(source.toString('ascii', 0, 4), 'glTF');
  assert.equal(source.readUInt32LE(8), source.length);
  const target = model + '.gz';
  if (!check) fs.writeFileSync(target, gzipSync(source, {level:9}));
  const encoded = fs.readFileSync(target);
  assert.ok(gunzipSync(encoded).equals(source), 'Stale transport for ' + slug);
  assert.ok(encoded.length < source.length, 'No saving for ' + slug);
  console.log(slug, source.length, '->', encoded.length);
  count++;
  plainTotal += source.length;
  gzipTotal += encoded.length;
}
assert.ok(count, 'No board manifests found');
console.log('PASS', count, 'GLBs are byte-identical after decompression.', plainTotal, '->', gzipTotal, 'bytes');

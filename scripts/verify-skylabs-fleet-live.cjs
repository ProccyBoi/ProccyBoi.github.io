/* Verify the published fleet route and delivery bytes against this checkout. */
'use strict';
const fs=require('node:fs'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const base=process.env.V2_BASE_URL||'https://andrewchung.engineer';
const revision=process.env.GITHUB_SHA||'local-review';
const files=[
 ...['assets/v3-aircraft-scene.js','assets/v3-aircraft-hero.js','assets/v2-skylabs-systems.js','assets/v3-aircraft-electronics.js','assets/v2-hero-assets.js','assets/models/hero/telemetry.bin.gz','assets/v2-skylabs-film.js','assets/models/aircraft/skylabs-mechanism/sensor-body.glb.gz','assets/models/aircraft/skylabs-mechanism/sensor-identification.json'].map(file=>[file,'/'+file]),
 ['v2/projects/skylabs/index.html','/v2/projects/skylabs/'],
 ['v2/projects/index.html','/v2/projects/'],
 ['assets/v2-skylabs-fleet.js','/assets/v2-skylabs-fleet.js'],
 ['assets/v2-skylabs-fleet.css','/assets/v2-skylabs-fleet.css'],
 ...['skylabs-competition','skylabs-mechanism'].flatMap(slug=>['assembly.glb.gz','manifest.json'].map(name=>{const file=`assets/models/aircraft/${slug}/${name}`;return [file,'/'+file];})),
 ...['assembly.meshopt.glb.gz','sensor-body.meshopt.glb.gz'].map(name=>{const file='assets/models/aircraft/skylabs-mechanism/'+name;return [file,'/'+file];}),
 ['assets/models/aircraft/skylabs-competition/assembly.meshopt.glb.gz','/assets/models/aircraft/skylabs-competition/assembly.meshopt.glb.gz'],
 ...['poster.webp','integration.json','solarfilm.json.gz'].map(name=>{const file='assets/models/aircraft/skylabs-competition/'+name;return [file,'/'+file];}),
 ...['left-white','left-blue','right-white','right-blue'].flatMap(name=>['.png','.webp'].map(ext=>{const file='assets/models/aircraft/skylabs-competition/livery/'+name+ext;return [file,'/'+file];})),
 ...['left-inner','left-outer','right-inner','right-outer','side-negative','side-positive'].flatMap(name=>['.png','.webp'].map(ext=>{const file='assets/models/aircraft/skylabs-trainer/livery/'+name+ext;return [file,'/'+file];}))
];
const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
(async()=>{
 for(const [local,route] of files){
  const expected=hash(fs.readFileSync(local));let last;
  for(let attempt=0;attempt<8;attempt++){
   try{const response=await fetch(new URL(route+'?release='+encodeURIComponent(revision)+'&verify='+attempt,base),{signal:AbortSignal.timeout(30000)});assert.equal(response.status,200,route+' HTTP status');const bytes=Buffer.from(await response.arrayBuffer());assert.equal(hash(bytes),expected,route+' published bytes');console.log('PASS',route,bytes.length,expected);last=null;break;}
   catch(error){last=error;if(attempt<7)await new Promise(resolve=>setTimeout(resolve,5000));}
  }
  if(last)throw last;
 }
 console.log('PASS exact live fleet route/assets for',revision);
})().catch(error=>{console.error(error);process.exitCode=1;});

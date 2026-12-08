#!/usr/bin/env node
/* Re-render the homepage's four real Framework CAD packs on the same scale.
   Serve this repo locally; install Playwright and set CHROMIUM_EXECUTABLE if needed.
   FRAMEWORK_LINEUP_OUT defaults to the production assets directory. */
'use strict';
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const base=process.env.V2_BASE_URL||'http://127.0.0.1:8080';
const out=process.env.FRAMEWORK_LINEUP_OUT||path.resolve(__dirname,'../assets/images/v2');
const names=['esp32','dual','pi','logic'];
const files=['/assets/vendor/three.min.js','/assets/v2-hero-assets.js','/assets/v2-hero-environment.js','/assets/v2-selected-assets.js','/assets/v2-dual-passive-data.js','/assets/v2-dual-surface.js','/assets/v2-framework-scene.js'];
async function main(){
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:960,height:720},deviceScaleFactor:1});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.route('**/__framework_lineup__',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><html lang="en"><head><title>Framework CAD lineup</title><link rel="icon" href="data:,"></head><body>'+files.map(src=>'<script src="'+src+'"></script>').join('')+'</body></html>'}));
    await page.goto(new URL('/__framework_lineup__',base).href,{waitUntil:'load'});
    const captures=await page.evaluate(async names=>{
      const T=window.THREE,{V2SelectedAssets,V2ProductStudio,V2HeroEnvironment,V2FrameworkScene}=window;
      const assemblies={};
      for(const name of names){
        let surface;
        assemblies[name]=await V2SelectedAssets.loadStatic(name,model=>{surface=V2FrameworkScene.applyMaterials(model,name);});
        await surface;
      }
      const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
      const width=960,height=720,aspect=width/height;
      renderer.setPixelRatio(1);renderer.setSize(width,height,false);renderer.setClearColor(0x000000,0);
      V2ProductStudio.configureRenderer(renderer,T);
      renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
      const scene=new T.Scene();
      scene.environment=await V2HeroEnvironment.load(T);
      const {key}=V2ProductStudio.createLights(T,scene);
      // The same studio and source CAD as in the interactive Framework stage.
      key.shadow.camera.left=-.85;key.shadow.camera.right=.85;
      key.shadow.camera.bottom=-.85;key.shadow.camera.top=.85;
      key.shadow.camera.near=.1;key.shadow.camera.far=6;key.shadow.camera.updateProjectionMatrix();
      key.shadow.normalBias=.0012;
      const d=key.userData.direction;
      const camera=new T.OrthographicCamera(-1,1,1,-1,.1,10);
      const yaw=T.MathUtils.degToRad(-22),pitch=T.MathUtils.degToRad(58);
      const ray=new T.Vector3(Math.cos(pitch)*Math.sin(yaw),Math.sin(pitch),Math.cos(pitch)*Math.cos(yaw));
      camera.position.copy(ray).multiplyScalar(4);camera.lookAt(0,0,0);
      camera.rotateZ(T.MathUtils.degToRad(-8));camera.updateMatrixWorld(true);
      const results=[];
      let halfHeight=0;
      for(const [name,assembly] of Object.entries(assemblies)){
        const group=assembly.group;
        group.updateMatrixWorld(true);
        const world=new T.Box3(),projected=new T.Box3();
        let meshes=0,triangles=0;
        group.traverseVisible(object=>{
          if(!object.isMesh||object.material?.visible===false)return;
          const g=object.geometry,position=g.attributes.position;
          meshes++;triangles+=(g.index?.count||position.count)/3;
          const vertex=new T.Vector3();
          // Fit the actual positions, not the much larger corners of a USB
          // shell's bounding box. Invisible shapes cannot force empty margins.
          for(let i=0;i<position.count;i++){
            vertex.fromBufferAttribute(position,i).applyMatrix4(object.matrixWorld);
            world.expandByPoint(vertex);projected.expandByPoint(vertex.applyMatrix4(camera.matrixWorldInverse));
          }
        });
        const w=projected.getSize(new T.Vector3());
        halfHeight=Math.max(halfHeight,w.x/2/aspect,w.y/2);
        results.push({name,model:group,projected,world,meshes,triangles});
      }
      // A shared frustum preserves real differences between the four models.
      halfHeight*=1.10;
      return results.map(({name,model,projected,world,meshes,triangles})=>{
        const centre=projected.getCenter(new T.Vector3()),target=world.getCenter(new T.Vector3());
        camera.left=centre.x-halfHeight*aspect;camera.right=centre.x+halfHeight*aspect;
        camera.top=centre.y+halfHeight;camera.bottom=centre.y-halfHeight;camera.updateProjectionMatrix();
        key.target.position.copy(target);key.position.copy(target).addScaledVector(d,3);
        scene.add(model);renderer.render(scene,camera);
        const url=renderer.domElement.toDataURL('image/webp',.94);scene.remove(model);
        return {name,url,width,height,meshes,triangles,worldSize:world.getSize(new T.Vector3()).toArray(),projectedSize:projected.getSize(new T.Vector3()).toArray()};
      });
    },names);
    assert.deepEqual(errors,[]);
    assert.deepEqual(captures.map(a=>a.name),names);
    fs.mkdirSync(out,{recursive:true});
    const dualOnly=process.argv.includes('--dual');
    for(const {url,name,...report} of captures){
      if(dualOnly&&name!=='dual')continue;
      assert.ok(url.startsWith('data:image/webp;base64,'));
      assert.ok(report.meshes>=15&&report.triangles>10000);
      const data=Buffer.from(url.split(',')[1],'base64');
      fs.writeFileSync(path.join(out,'framework-lineup-'+name+(name==='dual'?'-studio':'')+'.webp'),data);
      console.log(name,JSON.stringify({...report,bytes:data.length}));
    }
  }finally{await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});

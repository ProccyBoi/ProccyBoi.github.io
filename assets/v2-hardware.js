/* One assembly action, physical part picking, reversible CAD motion. */
(() => {
  'use strict';
  const scripts=new Map();
  const script=url=>{
    if(!scripts.has(url))scripts.set(url,new Promise((resolve,reject)=>{
      const path=new URL(url,location.href).pathname;
      const existing=window.V2CaseCad&&[...document.scripts].find(node=>node.src&&new URL(node.src).pathname===path);
      const node=existing||document.createElement('script');
      node.addEventListener('load',resolve,{once:true});
      node.addEventListener('error',()=>{scripts.delete(url);node.remove();reject(new Error('Library unavailable'));},{once:true});
      if(!existing){node.src=url;document.head.append(node);}
    }));return scripts.get(url);
  };
  const clamp=(value,min=0,max=1)=>Math.max(min,Math.min(max,value));
  document.querySelectorAll('[data-hardware]').forEach(root=>{
    const canvas=root.querySelector('[data-hardware-canvas]'),stage=root.querySelector('[data-hardware-stage]');
    const poster=root.querySelector('[data-hardware-poster]'),readout=root.querySelector('[data-hardware-part]');
    const start=root.querySelector('[data-hardware-start]'),status=root.querySelector('[data-hardware-status]');
    const explode=root.querySelector('[data-hardware-explode]'),boardLinks=[...root.querySelectorAll('[data-hardware-board]')];
    const reduced=matchMedia('(prefers-reduced-motion: reduce)'),capture=root.hasAttribute('data-hardware-capture');
    const auto=window.V2CaseCad, sharedBoards=Boolean(auto&&boardLinks.length>1), boards=new Map(), bufferedBoards=new Set(), autoOptions={respectMotion:false};
    const labels=JSON.parse(root.querySelector('[data-hardware-labels]')?.textContent||'{}');
    let renderer,scene,camera,model,environment,raycaster,pointer,frame=0,frames=0,ready=false,loading=false,visible=true,generation=0;
    let initialRotation;
    let current=0,target=0,rotation,zoom=1,drag,pendingPick,hoverPick,selected='',lastTime=0,pickOnly=false;
    let dashDevice=null,dashBlink=null,activePage=true;
    const blinkAllowed=()=>ready&&visible&&activePage&&!document.hidden&&!reduced.matches&&!capture&&!navigator.connection?.saveData&&current===target&&!drag;
    let pickables=[],partByMesh=new Map(),keyboardParts=[],keyboardIndex=-1;
    const abort=new AbortController(),listen=(node,event,callback,options={})=>node?.addEventListener(event,callback,{...options,signal:abort.signal});
    const showStatus=text=>{status.textContent=text;};
    const startWrap=start.closest('.hardware-start')||start,showRetry=show=>{start.hidden=!show;startWrap.hidden=!show;};
    root.dataset.hardwareState='poster';root.dataset.hardwareMounted='true';showRetry(false);
    const identify=ref=>root.dispatchEvent(new CustomEvent('v2:component-identify',{bubbles:true,detail:{model:root.dataset.hardware,ref,panel:readout}}));
    const clearPart=()=>{
      pendingPick=null;
      if(!selected&&readout.hidden)return;
      selected='';readout.hidden=true;readout.textContent='';root.dataset.hardwareSelection='';identify('');
    };
    root.dataset.hardwareSelection='';
    const showPart=(ref,value)=>{
      if(selected===ref)return;selected=ref;root.dataset.hardwareSelection=ref;
      const name=labels[root.dataset.hardwareBoardKey]?.[ref]||value;
      readout.textContent=name&&name!==ref?`${ref} · ${name}`:ref;readout.hidden=false;
      identify(ref);
    };
    const pickPart=pick=>{
      if(!ready)return;const bounds=canvas.getBoundingClientRect();
      pointer.set((pick.x-bounds.left)/bounds.width*2-1,-((pick.y-bounds.top)/bounds.height)*2+1);
      camera.updateMatrixWorld();raycaster.setFromCamera(pointer,camera);
      const hit=raycaster.intersectObjects(pickables,false).find(hit=>{for(let node=hit.object;node;node=node.parent)if(!node.visible)return false;return true;}),part=hit&&partByMesh.get(hit.object);
      if(!part){clearPart();return;}
      let ref=part.ref,value=part.value;
      const centers=part.object.userData.componentCenters;
      if(centers?.length){
        const local=part.object.worldToLocal(hit.point.clone());
        const nearest=centers.reduce((best,item)=>{const distance=local.distanceToSquared(new window.THREE.Vector3(...item.position));return !best||distance<best.distance?{item,distance}:best;},null).item;
        ref=nearest.ref;value=nearest.value;
      }
      if(pick.toggle&&selected===ref)clearPart();else showPart(ref,value);
    };
    function render(time){
      frame=0;if(!ready||!visible||!activePage||document.hidden)return;
      // An idle pointer moves only the HTML readout. Coalesce it to the next
      // paint, using the matrices already drawn. Any actual camera, assembly
      // or display update promotes that same queued frame to a full render.
      if(pickOnly){
        pickOnly=false;
        const pick=pendingPick;pendingPick=null;
        if(pick&&!drag)pickPart(pick);
        return;
      }
      const dt=lastTime?Math.min(64,time-lastTime):16;lastTime=time;
      current=reduced.matches?target:current+(target-current)*(1-Math.exp(-dt/(model.metadata?.slug==='dash'?210:115)));if(Math.abs(target-current)<.0005)current=target;
      model.group.rotation.set(rotation.x,rotation.y,rotation.z);window.V2CadGeometry.applyMotion(model.parts,current);model.group.updateMatrixWorld(true);
      if(model.metadata?.slug==='dash')frameCamera(true);
      if(!drag){const pick=pendingPick||hoverPick;pendingPick=null;if(pick)pickPart(pick);}
      if(!blinkAllowed())dashBlink?.setActive(false);
      const drawnBlinkVersion=dashBlink?.version;
      renderer.render(scene,camera);poster.hidden=true;root.dataset.hardwareFrames=String(++frames);
      dashBlink?.setActive(blinkAllowed());dashBlink?.didRender(drawnBlinkVersion);
      root.dataset.hardwareProgress=current.toFixed(4);root.dataset.hardwareDraws=String(renderer.info.render.calls);root.dataset.hardwareMotion=current===target?'idle':'transition';
      if(current!==target)request();
    }
    function request(){
      pickOnly=false;
      if(!blinkAllowed())dashBlink?.setActive(false);
      if(ready&&visible&&activePage&&!document.hidden){
        root.dataset.hardwareMotion=current===target?'rendering':'transition';
        if(!frame)frame=requestAnimationFrame(render);
      }
    }
    function requestPick(){
      if(frame||!ready||!visible||!activePage||document.hidden)return;
      pickOnly=true;frame=requestAnimationFrame(render);
    }
    const setPhase=value=>{target=clamp(value);clearPart();if(ready&&current!==target)root.dataset.hardwareMotion='transition';explode.textContent=target>.5?'Assemble':'Disassemble';explode.setAttribute('aria-pressed',String(target>.5));request();};
    const frameCamera=(currentPose=false)=>{
      const T=window.THREE,aspect=stage.clientWidth/Math.max(1,stage.clientHeight),bounds=new T.Box3();
      // Dash opens into a complete device teardown. Follow its current bounds
      // so the closed device stays large and the expanded parts remain in view.
      // PCB-only viewers retain their existing steady motion-envelope framing.
      if(currentPose)bounds.setFromObject(model.group);
      else{
        model.group.rotation.set(rotation.x,rotation.y,rotation.z);
        const phases=model.metadata?.slug==='dash'?[current]:[0,.25,.5,.75,1];
        for(const phase of phases){window.V2CadGeometry.applyMotion(model.parts,phase);model.group.updateMatrixWorld(true);bounds.union(new T.Box3().setFromObject(model.group));}
        window.V2CadGeometry.applyMotion(model.parts,current);model.group.updateMatrixWorld(true);
      }
      const half=window.V2CadStudio.frame(camera,{aspect,bounds,span:model.span,zoom});
      root.dataset.hardwareCameraHalf=String(half);
    };
    const layout=()=>{if(!renderer||!ready)return;renderer.setSize(stage.clientWidth,stage.clientHeight,false);frameCamera();request();};
    const releaseGroup=group=>group?.traverse(object=>{object.geometry?.dispose();const materials=Array.isArray(object.material)?object.material:[object.material];materials.forEach(material=>{material?.map?.dispose();material?.dispose();});});
    const loadBoard=url=>{
      const load=()=>window.V2HardwareModels.load(url,{compressed:!capture});
      if(!sharedBoards)return load();
      if(!boards.has(url)){
        const task=load().then(item=>{
          if(boards.get(url)===task){bufferedBoards.add(url);root.dataset.hardwareBoardsBuffered=String(bufferedBoards.size);}
          return item;
        }).catch(error=>{if(boards.get(url)===task)boards.delete(url);throw error;});
        boards.set(url,task);
      }
      return boards.get(url);
    };
    const warmBoards=()=>{
      if(!sharedBoards||!renderer||!auto.allowed(autoOptions)||document.hidden)return;
      const alternatives=boardLinks.map(link=>link.dataset.hardwareModel).filter(url=>url!==root.dataset.hardware);
      for(const url of alternatives)loadBoard(url).catch(()=>{}); // A failed warm-up must not degrade the current board.
    };
    const releaseModel=()=>{
      dashDevice?.dispose();dashDevice=null;
      dashBlink?.dispose();dashBlink=null;
      generation++;ready=false;loading=false;cancelAnimationFrame(frame);frame=0;
      if(model){scene.remove(model.group);if(!sharedBoards)releaseGroup(model.group);model=null;}pickables=[];partByMesh.clear();keyboardParts=[];hoverPick=null;clearPart();
    };
    const dispose=()=>{releaseModel();for(const task of boards.values())task.then(item=>releaseGroup(item.group),()=>{});boards.clear();bufferedBoards.clear();delete root.dataset.hardwareBoardsBuffered;releaseGroup(scene);environment?.dispose();renderer?.dispose();scene=null;renderer=null;environment=null;};
    const unavailable=()=>{
      dispose();root.dataset.hardwareState='unavailable';canvas.hidden=true;poster.hidden=false;
      start.disabled=false;start.textContent='Retry 3D';showRetry(true);showStatus('The 3D view could not load. The board preview and project details remain available.');
    };
    const initialize=async()=>{
      if(loading||ready)return;loading=true;start.disabled=true;showRetry(false);showStatus('Loading assembly…');root.dataset.hardwareState='loading';const token=++generation;
      try{
        // Only GLTFLoader needs Three at evaluation time. Fetch the three
        // independent factories alongside the renderer, including on retry.
        await Promise.all([
          (async()=>{
            if(!window.THREE)await script('/assets/vendor/three.min.js');
            if(!window.THREE.GLTFLoader)await script('/assets/vendor/GLTFLoader.js');
          })(),
          window.V2CadStudio||script('/assets/v2-cad-studio.js?v=board-view-1'),
          window.V2CadGeometry||script('/assets/v2-assembly-models.js?v=mechanics-20261003'),
          window.V2HardwareModels||script('/assets/v2-hardware-models.js?v=lossless-20261213')
        ]);
        if(token!==generation)return;const T=window.THREE;
        if(!renderer){
          ({renderer,scene,camera,environment}=window.V2CadStudio.create(T,{canvas,capture}));
          raycaster=new T.Raycaster();pointer=new T.Vector2();
        }
        const requested=loadBoard(root.dataset.hardware);if(sharedBoards)auto.idle(warmBoards);
        const loaded=await requested;if(token!==generation){if(!sharedBoards)releaseGroup(loaded.group);return;}
        // Keep the black receiver finish separate from the source GLB and other boards.
        if(loaded.metadata?.slug==='lora-receiver')loaded.group.traverse(object=>{
          for(const material of [].concat(object.material||[]))
            if(material.name===loaded.metadata.materials?.mask)material.color.setHex(0x121416).convertSRGBToLinear();
        });
        model=loaded;initialRotation=model.defaultRotation||window.V2CadStudio.boardRotation;rotation={...initialRotation};window.V2CadGeometry.prepareMotion(model.parts);scene.add(model.group);renderer.shadowMap.enabled=model.parts.length<80;renderer.shadowMap.type=T.PCFSoftShadowMap;
        partByMesh=new Map();model.parts.forEach(part=>part.object.traverse(object=>{if(object.isMesh)partByMesh.set(object,part);}));
        keyboardParts=model.parts.flatMap(part=>part.object.userData.componentCenters||[{ref:part.ref,value:part.value}]);
        // Board surfaces occlude parts on the far side instead of picking
        // through the physical PCB.
        pickables=[];model.group.traverse(object=>{if(object.isMesh)pickables.push(object);});
        canvas.hidden=false;canvas.tabIndex=0;canvas.setAttribute('role','img');
        canvas.setAttribute('aria-label',root.dataset.hardwareTitle+'. Drag or use arrow keys to rotate. Hover or tap a part to identify it; use bracket keys to browse parts, Escape to clear, plus or minus to zoom, or Home to reset.');
        ready=true;
        if(model.metadata?.slug==='dash'&&document.querySelector('[data-dash-demo]')?.dashController){
          try{await Promise.all(['dash-display','dash-device'].map(name=>script('/assets/'+name+'.js?v=20261028')));if(token!==generation)return;dashDevice=window.DashDevice.mount(root,model,{invalidate:request,view:name=>{rotation=name==='front'?{x:0,y:-Math.PI/2,z:0}:name==='rear'?{x:0,y:Math.PI/2,z:0}:{...initialRotation};zoom=1;hoverPick=null;clearPart();layout();}});}catch(error){console.warn('Live Dash display unavailable.',error);}
        }
        root.dataset.hardwareState='ready';root.dataset.hardwareComponents=String(model.parts.length);showStatus('');explode.disabled=!model.parts.length;layout();request();
        if(model.metadata?.slug==='dash'&&!dashDevice&&!document.querySelector('[data-dash-demo]')?.dashController){
          // The simplified device keeps the real idle face without loading
          // the separate character/timer controller. Do not gate first CAD.
          (async()=>{
            if(!window.DashIdleBlink)await script('/assets/dash-idle-blink.js?v=idle-20261028');
            if(token!==generation)return;
            const blink=await window.DashIdleBlink.mount(loaded,{allowed:blinkAllowed,diagnostics:root,invalidate:request});
            if(token!==generation){blink?.dispose();return;}
            dashBlink=blink;request();
          })().catch(error=>console.warn('Dash idle display unavailable.',error));
        }
      }catch(error){if(token===generation){console.warn('Assembly view unavailable.',error);unavailable();}}finally{if(token===generation)loading=false;}
    };
    const reset=()=>{dashDevice?.setView('angled');rotation={...initialRotation};zoom=1;keyboardIndex=-1;setPhase(0);layout();};
    const showBoard=link=>{
      const load=ready||loading;if(load)releaseModel();current=0;target=0;drag=null;zoom=1;rotation={...window.V2CadStudio?.boardRotation};keyboardIndex=-1;setPhase(0);lastTime=0;
      root.dataset.hardware=link.dataset.hardwareModel;root.dataset.hardwareTitle=link.dataset.hardwareTitle;root.dataset.hardwareBoardKey=link.dataset.hardwareBoard;root.dataset.hardwareState='poster';
      canvas.hidden=true;start.disabled=false;showRetry(false);poster.src=link.dataset.hardwarePosterSrc;poster.alt=link.dataset.hardwareTitle;poster.hidden=false;showStatus('');
      boardLinks.forEach(item=>item===link?item.setAttribute('aria-current','true'):item.removeAttribute('aria-current'));if(load)initialize();else if(auto&&!auto.allowed(autoOptions))showRetry(true);
    };
    boardLinks.forEach(link=>listen(link,'click',event=>{
      if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||root.dataset.hardwareState==='unavailable')return;
      event.preventDefault();if(link.dataset.hardwareBoard!==root.dataset.hardwareBoardKey)showBoard(link);
      const url=new URL(location.href);link.dataset.hardwareBoard==='telemetry'?url.searchParams.delete('board'):url.searchParams.set('board',link.dataset.hardwareBoard);
      url.searchParams.delete('view');url.searchParams.delete('explode');history.replaceState(null,'',url);
    }));
    if(boardLinks.length){const requested=new URLSearchParams(location.search).get('board')||root.dataset.hardwareBoardKey;showBoard(boardLinks.find(link=>link.dataset.hardwareBoard===requested)||boardLinks[0]);}
    listen(start,'click',initialize);listen(explode,'click',()=>setPhase(target>.5?0:1));
    listen(canvas,'pointerdown',event=>{
      if(event.button!==0||!ready||drag)return;
      drag={id:event.pointerId,x:event.clientX,y:event.clientY,rx:rotation.x,ry:rotation.y,moved:false};
      dashBlink?.setActive(false);canvas.setPointerCapture(event.pointerId);
    });
    listen(canvas,'pointermove',event=>{
      if(!ready||(drag&&event.pointerId!==drag.id))return;
      if(drag){if(Math.hypot(event.clientX-drag.x,event.clientY-drag.y)>6)drag.moved=true;if(drag.moved){dashDevice?.setView('custom');hoverPick=null;clearPart();rotation.x=drag.rx+(event.clientY-drag.y)*.006;rotation.y=drag.ry+(event.clientX-drag.x)*.006;request();}}
      else if(event.pointerType==='mouse'){hoverPick={x:event.clientX,y:event.clientY};pendingPick=hoverPick;requestPick();}
    });
    listen(canvas,'pointerup',event=>{
      if(drag?.id!==event.pointerId)return;
      const tap=!drag.moved;drag=null;
      if(canvas.hasPointerCapture(event.pointerId))canvas.releasePointerCapture(event.pointerId);
      if(tap){
        hoverPick=event.pointerType==='mouse'?{x:event.clientX,y:event.clientY}:null;
        pendingPick={x:event.clientX,y:event.clientY,toggle:event.pointerType!=='mouse'};
        requestPick();
      }
      dashBlink?.setActive(blinkAllowed());
    });
    const cancelDrag=event=>{
      if(drag?.id!==event.pointerId)return;
      drag=null;hoverPick=null;clearPart();dashBlink?.setActive(blinkAllowed());
    };
    listen(canvas,'pointercancel',cancelDrag);listen(canvas,'lostpointercapture',cancelDrag);
    listen(canvas,'pointerleave',event=>{if(event.pointerType==='mouse'&&!drag){hoverPick=null;clearPart();}});
    listen(canvas,'keydown',event=>{
      if(!ready)return;const keys=['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','+','=','-','[',']','Escape'];if(!keys.includes(event.key))return;event.preventDefault();hoverPick=null;pendingPick=null;
      if(event.key==='Home'){reset();return;}if(event.key==='Escape'){clearPart();return;}
      if(event.key==='['||event.key===']'){if(!keyboardParts.length)return;keyboardIndex=(keyboardIndex+(event.key===']'?1:-1)+keyboardParts.length)%keyboardParts.length;const part=keyboardParts[keyboardIndex];showPart(part.ref,part.value);return;}
      clearPart();if(event.key.startsWith('Arrow'))dashDevice?.setView('custom');if(event.key==='ArrowLeft')rotation.y-=.15;if(event.key==='ArrowRight')rotation.y+=.15;if(event.key==='ArrowUp')rotation.x-=.15;if(event.key==='ArrowDown')rotation.x+=.15;
      if(event.key==='+'||event.key==='=')zoom=clamp(zoom+.1,.6,1.5);if(event.key==='-')zoom=clamp(zoom-.1,.6,1.5);layout();
    });
    listen(canvas,'webglcontextlost',event=>{event.preventDefault();unavailable();});
    if('IntersectionObserver' in window){
      const observer=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;if(visible){lastTime=0;request();}else{dashBlink?.setActive(false);cancelAnimationFrame(frame);frame=0;hoverPick=null;clearPart();root.dataset.hardwareMotion='paused';}});observer.observe(stage);
      if(!auto){const preload=new IntersectionObserver(([entry])=>{if(entry.isIntersecting){preload.disconnect();initialize();}},{rootMargin:'400px 0px'});preload.observe(stage);}
    }else if(!auto)initialize();
    if(auto){if(!auto.allowed(autoOptions))showRetry(true);auto.schedule(()=>{if(root.dataset.hardwareState==='poster')initialize();},autoOptions);}
    new ResizeObserver(layout).observe(stage);
    listen(document,'visibilitychange',()=>{dashDevice?.setActive(!document.hidden);if(document.hidden){dashBlink?.setActive(false);cancelAnimationFrame(frame);frame=0;hoverPick=null;clearPart();}else{lastTime=0;request();if(sharedBoards&&ready)auto.idle(warmBoards);}});
    listen(reduced,'change',request);listen(navigator.connection,'change',request);
    listen(window,'pagehide',()=>{activePage=false;dashDevice?.setActive(false);dashBlink?.setActive(false);cancelAnimationFrame(frame);frame=0;hoverPick=null;clearPart();});
    listen(window,'pageshow',()=>{activePage=true;dashDevice?.setActive(!document.hidden);lastTime=0;request();});if(capture)initialize();
  });
})();

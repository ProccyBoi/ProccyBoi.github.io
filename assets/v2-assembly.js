/* One scroll position drives every transform; reversing the page reconstructs
   the assemblies exactly. The model factory retains physical component groups. */
(() => {
  'use strict';
  const root = document.querySelector('[data-assembly]');
  if (!root) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const compact = matchMedia('(max-height: 620px), (max-width: 900px) and (max-height: 700px)');
  const canvas = root.querySelector('[data-assembly-canvas]');
  const stage = root.querySelector('.v2-assembly-sticky');
  const header = document.querySelector('.v2-header');
  const intro = root.querySelector('[data-assembly-intro]');
  const caption = root.querySelector('[data-assembly-caption]');
  const openLabel = root.querySelector('[data-assembly-open-label]');
  const exploreLink = root.querySelector('[data-assembly-explore]');
  const choices = root.querySelector('[data-assembly-choices]');
  const selectors = [...root.querySelectorAll('[data-assembly-select]')];
  const progressBar = root.querySelector('[data-assembly-progress]');
  const posters = [...root.querySelectorAll('[data-assembly-posters] img')];
  let posterBoxes = [];
  const projectRoot = document.documentElement.dataset.portfolioEdition === 'current' ? '/projects/' : '/v2/projects/';
  const projects = [
    {name:'tramtrace', title:'TramTrace', kind:'Live light-rail display', description:'116 LEDs track trams across Sydney and Parramatta.', href:projectRoot+'tramtrace/'},
    {name:'dash', title:'Dash', kind:'Focus companion', description:'An ESP32 desk timer with an OLED display, touch input and a battery.', href:projectRoot+'dash/#explore'},
    {name:'pi', title:'RP2354B', kind:'Framework expansion card', description:'A microcontroller development board designed for a Framework expansion bay.', href:projectRoot+'framework-raspberry-pi/'}
  ];
  const clamp = (value, low = 0, high = 1) => Math.min(high, Math.max(low, value));
  const smooth = value => { const p = clamp(value); return p*p*(3-2*p); };
  const ramp = (value, start, end) => smooth((value-start)/(end-start));
  let renderer, scene, camera, environment, keyLight, shadowBounds, shadowCorner, shadowCentre, loadingExperience, dashBlink;
  const models = Array(projects.length).fill(null);
  const shadows = Array(projects.length).fill(null);
  const modelStates = Array(projects.length).fill('pending');
  let frame = 0, frames = 0, visible = true, ready = false, loading = false, failed = false;
  let target = 0, current = 0, active = -1, width = 0, height = 0, entry = 0;
  let poses = [], loadRequestedModel;
  let previewSelection = -1, previewViewportWidth = innerWidth;
  const paintedModels = Array(projects.length).fill(null);
  const submittedModels = Array(projects.length).fill(null);
  // Equivalent to the original .19 step at 60 Hz, including slow GPU frames.
  const FOLLOW_MS = -(1000 / 60) / Math.log(.81);
  let renderTime = 0, revision = 0, paintedRevision = -1, activePage = true;
  let gpuBusy = false, gpuAbort = null, gpuNeedsDrain = false, submittedFrames = 0, completedFrames = 0;
  let bufferWidth = 0, bufferHeight = 0, bufferRatio = 0, desiredRatio = 0;
  const drawable = () => ready && visible && activePage && !document.hidden && motionAllowed();
  const blinkAllowed = () => drawable() && models[1]?.group.visible && current===target && (!entry || performance.now()-entry>=1250);
  const interrupt = () => {
    dashBlink?.setActive(false);
    if(frame) cancelAnimationFrame(frame); frame=0;
    renderTime=0; revision++;
    gpuAbort?.abort();
  };
  const refreshVisibility = () => {
    // IntersectionObserver considers an edge-adjacent root intersecting even
    // when its sticky canvas has no visible pixels. Only readable stage area
    // can justify more graphics work, including the fixed-header boundary.
    const bounds=stage.getBoundingClientRect();
    const top=Math.max(0,header?.getBoundingClientRect().bottom||0);
    const next=bounds.width>0 && bounds.height>0 && bounds.right>0 && bounds.left<innerWidth && bounds.bottom>top && bounds.top<innerHeight;
    if(next===visible) return;
    visible=next;
    syncLoadingVisibility();
    if(visible) {current=target;renderTime=0;revision++;}
    else {interrupt();current=target;}
  };
  const gpuWait = async (abort, phase) => {
    root.dataset.assemblyGPUPending='true'; root.dataset.assemblyGPUPhase=phase;
    const result=await window.V2GPUPreparation.wait(renderer,{signal:abort.signal,valid:drawable,pollMs:4});
    root.dataset.assemblyGPUPending='false'; root.dataset.assemblyGPUCompletion=result.state;
    root.dataset.assemblyGPUWaitMs=result.waitMs.toFixed(1);
    if(result.state==='complete') {root.dataset.assemblyGPUCompletionEvidence='own-context-fence';return true;}
    if(result.state==='unsupported') {
      root.dataset.assemblyGPUCompletionEvidence='unsupported';
      return !abort.signal.aborted && drawable();
    }
    if(result.state==='timeout'||result.state==='lost') throw new Error(`Hero GPU ${result.state}`);
    return false;
  };
  const promoteModel = index => {
    if (!motionAllowed()) return;
    // A visitor can choose a supporting chapter while Three is still loading.
    // Promote its transport immediately; installation follows renderer setup.
    const prefetch = async () => {
      if (!window.V2HeroAssets) await loadScript('/assets/v2-hero-assets.js?v=speed-20261029');
      window.V2HeroAssets.prefetch(projects[index].name).catch(() => {});
    };
    prefetch().catch(() => {});
    loadRequestedModel?.(index);
  };
  const phone = matchMedia('(max-width: 640px)');
  const plainPhone = () => phone.matches && !document.documentElement.classList.contains('v2-3d-requested');
  const motionAllowed = () => !plainPhone() && !reduced.matches && !compact.matches && !navigator.connection?.saveData;
  const setSceneControls = enabled => {
    if (choices) choices.hidden = !enabled;
    selectors.forEach(button => { button.disabled = !enabled; });
  };
  const setExploreProject = index => {
    if (!exploreLink) return;
    const project = projects[index];
    exploreLink.href = project.href;
    exploreLink.setAttribute('aria-label', `Open ${project.title} project`);
    if (openLabel) openLabel.textContent = `Open ${project.title}`;
  };
  const pendingScripts = window.V2HeroScripts ||= new Map();
  const loadScript = source => {
    if (!pendingScripts.has(source)) {
      const request = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = source; script.async = true;
        script.onload = resolve; script.onerror = reject;
        document.head.append(script);
      }).catch(error => { pendingScripts.delete(source); throw error; });
      pendingScripts.set(source, request);
    }
    return pendingScripts.get(source);
  };
  let sourceFactories;
  const loadSourceModel = async name => {
    if (name !== 'telemetry') await window.V2TransportPriority?.wait('hero');
    sourceFactories ||= Promise.all([
      window.V2AssemblyModels ? Promise.resolve() : loadScript('/assets/v2-assembly-models.js?v=dash-20261028'),
      window.V2HardwareModels ? Promise.resolve() : loadScript('/assets/v2-hardware-models.js?v=mechanics-20261003'),
      window.THREE.GLTFLoader ? Promise.resolve() : loadScript('/assets/vendor/GLTFLoader.js')
    ]);
    await sourceFactories;
    return window.V2AssemblyModels.load(name);
  };
  const fitShadows = () => {
    if (!keyLight) return;
    // The same shadow map follows the actual visible CAD from the opening
    // composition through each exploded view; component contact stays present.
    shadowBounds.makeEmpty();
    models.forEach(model => {
      if (model?.group.visible) shadowBounds.expandByObject(model.group);
    });
    if (shadowBounds.isEmpty()) return;
    shadowBounds.getCenter(shadowCentre);
    keyLight.target.position.copy(shadowCentre);
    keyLight.position.copy(shadowCentre).addScaledVector(keyLight.userData.direction, 25);
    keyLight.target.updateMatrixWorld();
    keyLight.updateMatrixWorld();
    const view = keyLight.shadow.camera;
    view.position.copy(keyLight.position);
    view.lookAt(shadowCentre);
    view.updateMatrixWorld();
    let left=Infinity, right=-Infinity, bottom=Infinity, top=-Infinity, near=Infinity, far=-Infinity;
    for (let corner=0; corner<8; corner++) {
      shadowCorner.set(
        corner&1 ? shadowBounds.max.x : shadowBounds.min.x,
        corner&2 ? shadowBounds.max.y : shadowBounds.min.y,
        corner&4 ? shadowBounds.max.z : shadowBounds.min.z
      ).applyMatrix4(view.matrixWorldInverse);
      left=Math.min(left,shadowCorner.x);right=Math.max(right,shadowCorner.x);
      bottom=Math.min(bottom,shadowCorner.y);top=Math.max(top,shadowCorner.y);
      near=Math.min(near,-shadowCorner.z);far=Math.max(far,-shadowCorner.z);
    }
    const margin=.18;
    view.left=left-margin;view.right=right+margin;
    view.bottom=bottom-margin;view.top=top+margin;
    view.near=Math.max(.1,near-margin);view.far=far+margin;
    view.updateProjectionMatrix();
    renderer.shadowMap.needsUpdate=true;
  };
  const captionAt = value => {
    // Adjacent captions overlap with the incoming board. Select the strongest
    // one so a scene handoff never leaves an empty caption interval.
    const windows = [[.09,.405],[.34,.725],[.66,1.2]];
    let next = -1, opacity = 0;
    windows.forEach(([start,end], index) => {
      if (value >= start && value <= end) {
        const candidate = ramp(value,start,start+.055) * (1-ramp(value,end-.04,end));
        if (candidate > opacity) { next = index; opacity = candidate; }
      }
    });
    if (next >= 0 && next !== active) {
      const project = projects[next];
      root.querySelector('[data-assembly-title]').textContent = project.title;
      root.querySelector('[data-assembly-description]').textContent = project.description;
      setExploreProject(next);
    }
    if (value < windows[0][0]) setExploreProject(0);
    active = next;
    caption.style.opacity = opacity.toFixed(4);
    caption.style.transform = `translateY(${((1-opacity)*22).toFixed(2)}px)`;
    caption.classList.toggle('is-active',opacity>.5);
    caption.setAttribute('aria-hidden',String(opacity<.5));
    selectors.forEach((button,index) => {
      button.setAttribute('aria-pressed',String(index===next));
      const [start,end]=windows[index];
      button.style.setProperty('--chapter-progress',clamp((value-start)/(Math.min(end,1)-start)).toFixed(4));
    });
    const sceneName = next<0 ? 'overview' : projects[next].name;
    if(root.dataset.assemblyActive!==sceneName) root.dataset.assemblyActive=sceneName;
  };
  const updateProgress = () => {
    if (!motionAllowed() || !root.classList.contains('is-enhanced')) {target = 0; return;}
    const bounds = root.getBoundingClientRect();
    const next = clamp(-bounds.top / Math.max(1,root.offsetHeight-stage.clientHeight));
    if(next!==target) revision++;
    target = next;
    if (target > .32) promoteModel?.(target >= .65 ? 2 : 1);
  };
  const pose = (t,x,y,s,rx,ry,rz,e=0) => ({t,x,y,s,rx,ry,rz,e});
  const layout = () => {
    const nextWidth=stage.clientWidth, nextHeight=stage.clientHeight;
    const nextRatio=Math.min(devicePixelRatio||1,innerWidth<700?1.5:1.75);
    if(nextWidth!==width||nextHeight!==height||nextRatio!==desiredRatio) revision++;
    desiredRatio=nextRatio;
    width=nextWidth; height=nextHeight;
    if(!height || !width) return;
    // Cache the untransformed fallback boxes on resize. Each 4:3 CAD poster
    // uses object-fit:contain, so its rendered width depends on both axes.
    posterBoxes=posters.map(p=>({
      x:p.offsetLeft+p.offsetWidth/2, y:p.offsetTop+p.offsetHeight/2,
      width:Math.max(1,Math.min(p.offsetWidth,p.offsetHeight*4/3))
    }));
    const half = 5*width/height;
    if(renderer) {
      camera.top=5; camera.bottom=-5;
      camera.right=half; camera.left=-half;
      camera.updateProjectionMatrix();
    }
    const small = width<=900;
    const off = half+9;
    const focusX = small ? 0 : half*.33;
    const focusY = small ? .75 : -.72;
    const scale = small ? Math.min(4.7,half*1.7) : Math.min(5.65,half*.82)*Math.min(1,(height-100)/800);
    const tramScale = small ? Math.min(5.1,half*1.83) : Math.min(9.4,half*1.21);
    const startScale = small ? Math.min(3.6,half*1.45)*(width<360?.9:1) : Math.min(4.15,half*.6);
    const left = small ? -half*.47 : -half*.72;
    const right = small ? half*.53 : half*.69;
    // Keep the three opening silhouettes clear of the masthead and controls.
    // The same optical scale feeds each poster and its replacement CAD.
    const leadStart=startScale*(small?.96:1.38);
    const sideStart=startScale*(small?.50:.76);
    // In the settled hero camera the tallest uppermost vertices rise .39
    // (Dash) / .75 (Pi) scale units above the projected origin. Measure the
    // real copy on layout, never per draw; rounded bounds leave a 14px gap.
    const copyTop=small ? 5-(intro.offsetTop+intro.offsetHeight+14)*10/height : 0;
    const dashY=small ? Math.min(.47,copyTop-.39*sideStart) : -.8;
    const piY=small ? Math.min(.42,copyTop-.75*sideStart) : -.8;
    poses = [
      [pose(0,0,small?-1.20:-1.02,leadStart,1.04,-.12,-.2),pose(.135,focusX,focusY,tramScale,1.12,.05,-.1),pose(.265,focusX,focusY-.22,tramScale,.84,-.13,-.14,1),pose(.34,focusX,focusY,tramScale,1.3,0,0),pose(.445,-off,1,tramScale,.92,.65,-.35),pose(1,-off,1,tramScale,.92,.65,-.35)],
      [pose(0,left,dashY,sideStart,.02,.08,-.04),pose(.10,-off,-1,sideStart,.02,.08,-.04),pose(.31,off,-.6,scale,.02,-.05,.02),pose(.385,focusX,focusY,scale,0,0,0),pose(.565,focusX,focusY-.15,scale*(small?.94:1),.02,.04,0,1),pose(.65,focusX,focusY,scale,0,0,0),pose(.765,-off,1,scale,.03,-.12,-.04),pose(1,-off,1,scale,.03,-.12,-.04)],
      [pose(0,right,piY,sideStart,1.05,.22,.24),pose(.11,off,-1,sideStart,1.05,.22,.24),pose(.625,off,-.2,scale,1.1,.1,-.05),pose(.695,focusX,focusY,scale,1.12,.05,-.1),pose(.88,focusX,focusY-(small?.05:.12),scale*.76,.83,.18,-.23,1),pose(1,focusX,focusY,scale,1.12,.35,-.1)]
    ];
    updateProgress();
    refreshVisibility();
    request();
  };
  const interpolate = (keys,value) => {
    let index=0;
    while(index<keys.length-2 && value>keys[index+1].t) index++;
    const a=keys[index],b=keys[index+1],p=smooth((value-a.t)/(b.t-a.t));
    const result={};
    for(const key of ['x','y','s','rx','ry','rz','e']) result[key]=a[key]+(b[key]-a[key])*p;
    return result;
  };
  const render = async timestamp => {
    frame=0;
    refreshVisibility();
    if(!drawable() || gpuBusy) return;
    const moving=motionAllowed();
    const abort=new AbortController(); gpuAbort=abort; gpuBusy=true;
    let entryUnsettled=false;
    try {
    if(renderer && gpuNeedsDrain) {
      if(!await gpuWait(abort,'drain')) return;
      gpuNeedsDrain=false;
      timestamp=performance.now();
    }
    refreshVisibility();
    if(!drawable() || abort.signal.aborted) return;
    const elapsed=renderTime ? Math.max(0,timestamp-renderTime) : 1000/60;
    renderTime=timestamp;
    if(moving) current += (target-current)*(1-Math.exp(-elapsed/FOLLOW_MS));
    else current=0;
    const drawnRevision=revision;
    const drawnModels=models.slice();
    const drawnWidth=width, drawnHeight=height, drawnRatio=desiredRatio;
    if(Math.abs(target-current)<.00008) current=target;
    const settle=entry ? ramp(timestamp-entry,0,1250) : 1;
    entryUnsettled=settle<1;
    projects.forEach((project,index) => {
      const transform=interpolate(poses[index],current);
      const inScene=index===0 ? current<.445 : index===1 ? current<.105 || (current>=.31 && current<.765) : current<.115 || current>=.625;
      const inView=inScene && Math.abs(transform.x)<5*width/height+transform.s;
      const poster=posters[index];
      if(poster) {
        // Posters follow the same scroll poses before their CAD is available,
        // so a slow model never leaves an empty or frozen chapter.
        const pixels=height/10;
        const box=posterBoxes[index];
        const dx=width/2+transform.x*pixels-box.x;
        const dy=height/2-(transform.y-(1-settle)*.6)*pixels-box.y;
        const scale=transform.s*pixels*1.4/box.width;
        poster.style.setProperty('--assembly-poster-transform',`translate(${dx}px,${dy}px) rotate(${-transform.rz*.4}rad) scale(${scale})`);
        poster.style.setProperty('--assembly-poster-opacity',inView&&(!models[index]||paintedModels[index]!==models[index])?'1':'0');
        poster.style.setProperty('--assembly-poster-visibility',inView?'visible':'hidden');
        loadingExperience?.setPose(index,{
          x:width/2+transform.x*pixels,y:height/2-(transform.y-(1-settle)*.6)*pixels,
          width:transform.s*pixels*1.4,height:transform.s*pixels*1.05,
          rotation:-transform.rz*.4,visible:inView
        });
      }
      const model=models[index];
      if(!model) return;
      const group=model.group;
      group.visible=inView;
      const shadow=shadows[index];
      shadow.visible=group.visible;
      group.position.set(transform.x,transform.y-(1-settle)*.6,0);
      group.scale.setScalar(transform.s*(.94+settle*.06));
      group.rotation.set(transform.rx,transform.ry,transform.rz+(1-settle)*.11);
      if (model.heroFraming) {
        // Fit the device's real, much wider exploded envelope without changing
        // its source part trajectories. Framing was baked with the full model.
        const key=clamp(transform.e)*(model.heroFraming.length-1), index=Math.min(Math.floor(key),model.heroFraming.length-2);
        const a=model.heroFraming[index],b=model.heroFraming[index+1],p=key-index;
        const size=Math.max(a.span,b.span);
        group.scale.divideScalar(size);
        model.heroCentre.set(...a.centre).lerp(model.heroNextCentre.set(...b.centre),p).applyEuler(group.rotation).multiplyScalar(group.scale.x);
        group.position.sub(model.heroCentre);
      }
      window.V2HeroMotion.apply(model.parts,transform.e);
      shadow.position.set(transform.x,transform.y-transform.s*.43,-3);
      shadow.scale.set(transform.s*.9,transform.s*.18,1);
      shadow.material.opacity=.14*(1-transform.e*.6);
    });
    if(renderer && models.some(Boolean)) {
      if(!blinkAllowed()) dashBlink?.setActive(false);
      const drawnBlinkVersion=dashBlink?.version;
      const ratio=desiredRatio;
      if(ratio!==bufferRatio) {renderer.setPixelRatio(ratio);bufferRatio=ratio;}
      if(width!==bufferWidth||height!==bufferHeight) {renderer.setSize(width,height,false);bufferWidth=width;bufferHeight=height;}
      fitShadows();
      const started=performance.now();
      renderer.render(scene,camera);
      root.dataset.assemblyDraws=String(renderer.info.render.calls||0);
      gpuNeedsDrain=true;
      root.dataset.assemblySubmittedFrames=String(++submittedFrames);
      drawnModels.forEach((model,index)=>{
        if(!model || !model.group.visible) {drawnModels[index]=null;return;}
        submittedModels[index]=model;
        posters[index].dataset.assemblyModelSubmitted='true';
      });
      root.dataset.assemblyModelsSubmitted=String(submittedModels.filter(Boolean).length);
      if(!root.dataset.assemblyFirstSubmissionModel) {
        const index=drawnModels.findIndex(Boolean);
        if(index>=0) root.dataset.assemblyFirstSubmissionModel=projects[index].name;
      }
      root.dataset.assemblyLastSubmission=JSON.stringify({sequence:submittedFrames,at:started,value:current,raw:target,revision:drawnRevision,cpuMs:performance.now()-started});
      if(!await gpuWait(abort,'frame')) return;
      gpuNeedsDrain=false;
      dashBlink?.setActive(blinkAllowed());
      dashBlink?.didRender(drawnBlinkVersion);
      if(root.dataset.assemblyGPUCompletion==='complete') root.dataset.assemblyCompletedFrames=String(++completedFrames);
      root.dataset.assemblyLastCompletedMs=performance.now().toFixed(1);
      // Only hand off a poster after this exact installed model was drawn.
      drawnModels.forEach((model,index)=>{
        if(!model || model!==models[index] || paintedModels[index]===model || drawnWidth!==width || drawnHeight!==height || drawnRatio!==desiredRatio) return;
        paintedModels[index]=model;
        posters[index].dataset.assemblyModelState='ready';
        posters[index].style.setProperty('--assembly-poster-opacity','0');
        loadingExperience?.modelReady(index);
        if(!root.dataset.assemblyFirstModel) {
          root.dataset.assemblyFirstModel=projects[index].name;
          root.dataset.assemblyFirstModelMs=performance.now().toFixed(1);
        }
      });
      if(paintedModels.some(Boolean)) root.classList.add('is-loaded');
      root.dataset.assemblyModelsReady=String(paintedModels.filter(Boolean).length);
      root.dataset.assemblyState='ready';
    }
    const introFade=1-ramp(current,.015,.10);
    intro.style.opacity=introFade.toFixed(4);
    intro.style.transform=`translateY(${(-90*(1-introFade)).toFixed(2)}px)`;
    intro.inert=introFade<.5;
    intro.setAttribute('aria-hidden',String(introFade<.5));
    captionAt(current);
    progressBar.style.transform=`scaleX(${current.toFixed(5)})`;
    paintedRevision=drawnRevision;
    root.dataset.assemblyFrames=String(++frames);
    root.dataset.assemblyProgress=current.toFixed(5);
    root.dataset.assemblyDraws=String(renderer?.info.render.calls||0);
    } catch(error) {
      failRenderer(error);
    } finally {
      if(gpuAbort===abort) gpuAbort=null;
      gpuBusy=false;
      if(drawable() && (paintedRevision!==revision || Math.abs(target-current)>.00008 || entryUnsettled)) request();
      else renderTime=0;
    }
  };
  function request(){if(!blinkAllowed())dashBlink?.setActive(false);if(!frame && !gpuBusy && drawable()) frame=requestAnimationFrame(render);}
  function failRenderer(error) {
    failed=true; interrupt();
    dashBlink?.dispose();dashBlink=null;
    setSceneControls(false);
    renderer?.dispose(); renderer=null; models.fill(null); paintedModels.fill(null); submittedModels.fill(null); shadows.fill(null);
    modelStates.fill('unavailable');
    root.classList.remove('is-loaded'); root.dataset.assemblyState='unavailable'; root.dataset.assemblyModelsReady='0';
    root.dataset.assemblyModelsSettled=String(projects.length);
    posters.forEach(poster=>{poster.dataset.assemblyModelState='unavailable';});
    projects.forEach((_,index)=>loadingExperience?.modelFailed(index));
    console.warn('Hardware renderer unavailable; project images remain available.',error);
  }
  root.querySelector('.v2-assembly-jump')?.addEventListener('click', () => {
    if (active !== 0 && active !== 1) return;
    window.dispatchEvent(new CustomEvent('v2:gallery-project', {
      detail: {project: active === 0 ? 'tramtrace' : 'dash'}
    }));
  });
  const staticMode = () => {
    loadingExperience?.suspend(true);
    root.classList.remove('is-enhanced'); root.classList.add('is-static');
    interrupt(); target=0; current=0;
    intro.style.removeProperty('opacity'); intro.style.removeProperty('transform'); intro.style.removeProperty('--assembly-separation');
    intro.inert=false; intro.removeAttribute('aria-hidden');
    posters.forEach(poster=>poster.removeAttribute('style'));
    selectors.forEach(button=>{button.setAttribute('aria-pressed','false');button.style.removeProperty('--chapter-progress');});
    setSceneControls(false); setExploreProject(0); active=-1;
    caption.classList.remove('is-active');caption.style.opacity='0'; caption.setAttribute('aria-hidden','true');
    if(ready) {entry=0; layout(); request();}
    else root.dataset.assemblyState='static';
  };
  async function initialize(){
    if(loading || ready || failed || !motionAllowed()) return;
    await window.V2HeroStartup?.whenEligible?.();
    if(loading || ready || failed || !motionAllowed()) return;
    loading=true; root.dataset.assemblyState='loading';
    root.classList.add('is-enhanced'); root.classList.remove('is-static');
    setSceneControls(true);
    try {loadingExperience=window.V2HeroLoading?.create(root,stage,posters);} catch(error) { /* The original posters remain the fallback. */ }
    // Start the complete scroll scene using the lightweight posters. Neither
    // script download nor CAD parsing gates captions, navigation or movement.
    ready=true;entry=performance.now();layout();current=target;request();
    try {
      // Download prepared geometry alongside Three.js. Source CAD remains a
      // recovery path, without putting its parsing cost on the normal visit.
      const assets=(async()=>{
        if(!window.V2HeroAssets) await loadScript('/assets/v2-hero-assets.js?v=speed-20261029');
        if (motionAllowed()) projects.forEach(project=>window.V2HeroAssets.prefetch(project.name).catch(()=>{}));
      })().catch(()=>{});
      const lighting=(async()=>{
        if(!window.V2HeroEnvironment) await loadScript('/assets/v2-hero-environment.js?v=speed-20261029');
        window.V2HeroEnvironment.prefetch().catch(()=>{});
      })().catch(()=>{});
      await Promise.all([
        assets,lighting,
        window.V2GPUPreparation?Promise.resolve():loadScript('/assets/v2-gpu-preparation.js?v=paced-20261011'),
        window.V2HeroMotion?Promise.resolve():loadScript('/assets/v2-hero-motion.js?v=dash-20261028'),
        window.THREE?Promise.resolve():loadScript('/assets/vendor/three.min.js')
      ]);
      const T=window.THREE;
      renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'high-performance'});
      bufferRatio=Math.min(devicePixelRatio||1,innerWidth<700?1.5:1.75);
      renderer.setPixelRatio(bufferRatio);
      if(window.V2ProductStudio) window.V2ProductStudio.configureRenderer(renderer,T);
      else {renderer.outputEncoding=T.sRGBEncoding;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=.94;}
      renderer.shadowMap.enabled=true;
      renderer.shadowMap.type=T.PCFSoftShadowMap;
      renderer.shadowMap.autoUpdate=false;
      scene=new T.Scene();camera=new T.OrthographicCamera(-8,8,5,-5,.1,100);
      camera.position.set(0,0,20);camera.lookAt(0,0,0);
      if(window.V2ProductStudio) keyLight=window.V2ProductStudio.createLights(T,scene).key;
      else {
        scene.add(new T.HemisphereLight(0xe8edf2,0x363c3d,.16));
        keyLight=new T.DirectionalLight(0xfff5e8,1.05);keyLight.position.set(-3,6,12);keyLight.castShadow=true;
        keyLight.shadow.mapSize.set(2048,2048);keyLight.shadow.bias=-.00015;keyLight.shadow.normalBias=.0042;
        keyLight.userData.direction=keyLight.position.clone().normalize();scene.add(keyLight,keyLight.target);
        [[0xc8dbf5,.24,8,1,4],[0xffffff,.48,-5,-3,-2]].forEach(([colour,power,x,y,z])=>{const fill=new T.DirectionalLight(colour,power);fill.position.set(x,y,z);scene.add(fill);});
      }
      shadowBounds=new T.Box3();shadowCorner=new T.Vector3();shadowCentre=new T.Vector3();
      try {
        if(!window.V2HeroEnvironment) throw new Error('Prepared lighting unavailable');
        const texture=await window.V2HeroEnvironment.load(T);
        environment={texture,dispose:()=>texture.dispose()};
        root.dataset.assemblyEnvironment='prepared';
      } catch(error) {
        if(window.V2ProductStudio) environment=window.V2ProductStudio.createEnvironment(T,renderer);
        else {
        const room=new T.Scene();room.background=new T.Color(.025,.029,.034);
        [[0xfff6e8,3.8,[-5,7,5],[6,9]],[0xd5e4ff,2.1,[7,3,1],[3,10]],[0xffffff,2.8,[1,-3,-6],[3,7]]].forEach(([color,power,position,size])=>{
          const material=new T.MeshBasicMaterial({color,side:T.DoubleSide});material.color.multiplyScalar(power);
          const panel=new T.Mesh(new T.PlaneGeometry(...size),material);panel.position.set(...position);panel.lookAt(0,0,0);room.add(panel);
        });
        const pmrem=new T.PMREMGenerator(renderer);environment=pmrem.fromScene(room,.06);
        pmrem.dispose();room.traverse(object=>{object.geometry?.dispose();object.material?.dispose();});
        }
        root.dataset.assemblyEnvironment='generated';
      }
      scene.environment=environment.texture;
      const shadowCanvas=document.createElement('canvas');shadowCanvas.width=128;shadowCanvas.height=128;
      const ctx=shadowCanvas.getContext('2d'),gradient=ctx.createRadialGradient(64,64,4,64,64,64);
      gradient.addColorStop(0,'#060807');gradient.addColorStop(.5,'#06080780');gradient.addColorStop(1,'#06080700');ctx.fillStyle=gradient;ctx.fillRect(0,0,128,128);
      const shadowTexture=new T.CanvasTexture(shadowCanvas);
      layout();
      const loadPromises = [];
      const loadModel = index => loadPromises[index] ||= loadOneModel(index);
      const loadOneModel=async index=>{
        modelStates[index]='loading';posters[index].dataset.assemblyModelState='loading';
        try {
          const name=projects[index].name;
          let model;
          try {
            if(!window.V2HeroAssets) throw new Error('Prepared geometry unavailable');
            model=await window.V2HeroAssets.load(name);
          } catch(error) {
            model=await loadSourceModel(name);
          }
          if(failed) return;
          if(window.V2ProductStudio) window.V2ProductStudio.applyMaterials(model,name,T);
          else {
            const maskName={tramtrace:'mat_30',telemetry:'mat_48',pi:'mat_20'}[name];
            model.group.traverse(object=>{if(object.isMesh&&(Array.isArray(object.material)?object.material:[object.material]).every(material=>material.name===maskName))object.castShadow=false;});
          }
          window.V2HeroMotion.prepare(model.parts,{name});
          if(model.heroFraming){model.heroCentre=new T.Vector3();model.heroNextCentre=new T.Vector3();}
          const shadow=new T.Mesh(new T.PlaneGeometry(1.5,1.5),new T.MeshBasicMaterial({map:shadowTexture,transparent:true,depthWrite:false,opacity:.08}));
          models[index]=model;shadows[index]=shadow;scene.add(model.group);scene.add(shadow);
          modelStates[index]='ready';
          // Installation cannot bypass the single in-flight draw gate. The
          // matching poster stays until a completed draw includes this model.
          revision++; request();
          if(name==='dash' && model.group.getObjectByName?.('Inactive OLED viewing area')) {
            // Optional and independent of the first CAD frame. The helper
            // reuses its tiny baked OLED image and sleeps between blinks.
            (async()=>{
              if(!window.DashIdleBlink) await loadScript('/assets/dash-idle-blink.js?v=idle-20261028');
              if(failed || models[index]!==model) return;
              const blink=await window.DashIdleBlink.mount(model,{allowed:blinkAllowed,diagnostics:root,invalidate:()=>{revision++;request();}});
              if(failed || models[index]!==model) {blink?.dispose();return;}
              dashBlink=blink;revision++;request();
            })().catch(error=>console.warn('Dash idle blink unavailable; the static display remains.',error));
          }
        } catch(error) {
          // Installation failures remain independent; the renderer's async
          // failure path restores every poster if the context cannot continue.
          paintedModels[index]=null;
          if(models[index]) {
            scene.remove(models[index].group);
            models[index].group.traverse(object=>{
              object.geometry?.dispose();
              const materials=Array.isArray(object.material)?object.material:[object.material];
              materials.forEach(material=>material?.dispose());
            });
            models[index]=null;
          }
          if(shadows[index]) {
            scene.remove(shadows[index]);shadows[index].geometry.dispose();shadows[index].material.dispose();shadows[index]=null;
          }
          modelStates[index]='unavailable';posters[index].dataset.assemblyModelState='unavailable';
          loadingExperience?.modelFailed(index);
          root.dataset.assemblyModelsReady=String(paintedModels.filter(Boolean).length);
          if(!models.some(Boolean)) root.classList.remove('is-loaded');
          console.warn(`${projects[index].title} CAD unavailable; its scroll poster remains available.`,error);
          request();
        }
      };
      // Give the lead board the first download/parse opportunity. Queue the
      // supporting models after the browser can paint its initial scene.
      loadRequestedModel = loadModel;
      const lead=loadModel(0);
      if (target > .32) promoteModel(target >= .65 ? 2 : 1);
      // Overlap all three model preparations after one paint opportunity.
      await new Promise(resolve=>requestAnimationFrame(()=>setTimeout(resolve,0)));
      const supporting=projects.slice(1).map((_,index)=>loadModel(index+1));
      await Promise.allSettled([lead,...supporting]);
      if(!models.some(Boolean)) root.dataset.assemblyState='unavailable';
      root.dataset.assemblyModelsInstalled=String(models.filter(Boolean).length);
      root.dataset.assemblyModelsSettled=String(modelStates.filter(state=>state!=='pending'&&state!=='loading').length);
      if(!motionAllowed()) staticMode();
    } catch(error) {
      failed=true;root.dataset.assemblyState='unavailable';
      dashBlink?.dispose();dashBlink=null;
      setSceneControls(false);
      modelStates.fill('unavailable');
      posters.forEach(poster=>{poster.dataset.assemblyModelState='unavailable';});
      projects.forEach((_,index)=>loadingExperience?.modelFailed(index));
      root.dataset.assemblyModelsReady='0';root.dataset.assemblyModelsSettled=String(projects.length);
      root.classList.remove('is-loaded');
      renderer?.dispose();
      renderer=null;
      console.warn('Hardware gallery unavailable; project images remain available.',error);
    } finally {loading=false;}
  }
  selectors.forEach((button,index)=>button.addEventListener('click',()=>{
    window.V2TransportPriority?.promote('hero');
    if(!ready || failed || !motionAllowed()) return;
    previewSelection = index;
    setExploreProject(index);
    promoteModel?.(index);
    const positions=[.265,.565,.88];
    const top=scrollY+root.getBoundingClientRect().top;
    scrollTo({top:top+positions[index]*(root.offsetHeight-stage.clientHeight),behavior:'smooth'});
  }));
  addEventListener('scroll',()=>{updateProgress();refreshVisibility();request();},{passive:true});
  // An explicit preview survives a width/orientation change, including on
  // browsers where tapping a button does not move focus. Native
  // scrolling clears that intent; browser-chrome height changes never seek.
  const clearPreviewSelection = () => { previewSelection = -1; };
  addEventListener('wheel',clearPreviewSelection,{passive:true});
  addEventListener('touchmove',clearPreviewSelection,{passive:true});
  addEventListener('hashchange',clearPreviewSelection);
  addEventListener('pagehide',clearPreviewSelection);
  addEventListener('pointerdown',event=>{if(!event.target.closest?.('[data-assembly-select]'))clearPreviewSelection();},{passive:true});
  document.addEventListener('focusin',event=>{if(event.target!==document.body&&event.target!==document.documentElement&&!event.target.closest?.('[data-assembly-select]'))clearPreviewSelection();});
  addEventListener('keydown',event=>{if(['Tab','ArrowUp','ArrowDown','PageUp','PageDown','Home','End'].includes(event.key)||(event.key===' '&&!event.target.closest?.('[data-assembly-select]')))clearPreviewSelection();});
  addEventListener('resize',()=>{
    const changed=innerWidth!==previewViewportWidth;previewViewportWidth=innerWidth;
    const index=previewSelection,bounds=stage.getBoundingClientRect();
    const preserve=changed&&index>=0&&activePage&&!document.hidden&&!failed&&motionAllowed()&&bounds.bottom>Math.max(0,header?.getBoundingClientRect().bottom||0)&&bounds.top<innerHeight;
    layout();
    if(preserve){
      const top=scrollY+root.getBoundingClientRect().top;
      scrollTo({top:top+[.265,.565,.88][index]*(root.offsetHeight-stage.clientHeight),behavior:'instant'});
      updateProgress();request();
    }
  },{passive:true});
  new ResizeObserver(layout).observe(stage);
  const syncLoadingVisibility=()=>loadingExperience?.suspend(!visible||document.hidden||!motionAllowed());
  new IntersectionObserver(()=>{updateProgress();refreshVisibility();request();},{threshold:0}).observe(root);
  document.addEventListener('visibilitychange',()=>{syncLoadingVisibility();if(document.hidden){interrupt();}else{updateProgress();refreshVisibility();current=target;revision++;request();}});
  const syncMotionMode=()=>{
    if(!motionAllowed()) staticMode();
    else if(ready){root.classList.add('is-enhanced');root.classList.remove('is-static');setSceneControls(!failed);entry=0;syncLoadingVisibility();layout();}
    else initialize();
  };
  reduced.addEventListener('change',syncMotionMode);
  phone.addEventListener?.('change', syncMotionMode);
  compact.addEventListener('change',syncMotionMode);
  navigator.connection?.addEventListener?.('change',syncMotionMode);
  canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault();failRenderer(new Error('Hero WebGL context lost'));request();
  });
  addEventListener('pagehide',()=>{activePage=false;loadingExperience?.suspend(true);interrupt();});
  addEventListener('pageshow',()=>{activePage=true;syncLoadingVisibility();updateProgress();refreshVisibility();current=target;revision++;request();});
  if(motionAllowed()) initialize(); else staticMode();
})();

/* Small, non-blocking instrumentation for the live v2 scenes. No extra media,
 * made-up percentages, frame loops, animations on hidden views or render gates. */
(() => {
  'use strict';
  if (!('IntersectionObserver' in window)) return;
  const delay = 360;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const net = navigator.connection;
  const compact = matchMedia('(max-height:620px), (max-width:900px) and (max-height:700px)');
  const hardware = '[data-hardware][data-hardware-mounted]';
  const supported = (kind) => !reduced.matches && !net?.saveData &&
    (kind !== 'home' || !compact.matches) &&
    (kind !== 'projects' || innerHeight > 600) && (kind !== 'fleet' || innerHeight >= 560);
  let css;
  function addStyle() {
    if (css) return;
    css = document.createElement('style');
    css.textContent = `
[data-v2-scene-prep]{--prep-inset:clamp(22px,4vw,56px);position:absolute;z-index:2;right:var(--prep-inset);bottom:5.5rem;width:28px;height:28px;pointer-events:none}
[data-v2-scene-prep][hidden]{display:none!important}
[data-v2-scene-prep]::before{content:"";position:absolute;inset:0;box-sizing:border-box;border:2px solid #e6efff55;border-top-color:#edf4ff;border-radius:50%;filter:drop-shadow(0 1px 1px #000a);animation:v2-prep-spin .85s linear infinite}
[data-v2-scene-prep="home"]{z-index:6;left:50%;right:auto;bottom:5.35rem;transform:translateX(-50%);width:auto;height:auto;min-height:38px;box-sizing:border-box;display:flex;align-items:center;gap:10px;padding:8px 14px;background:#20211ef5;border:1px solid #d7d0bf4d;border-radius:999px;color:#f4f8ff;font-size:.875rem;line-height:1.35;white-space:nowrap}
[data-v2-scene-prep="home"]::before{position:static;inset:auto;width:18px;height:18px;flex:none;border-color:#d7d0bf5e;border-top-color:#f1ecdf}
[data-v2-scene-prep="projects"]{bottom:6rem}
[data-v2-scene-prep="fleet"],[data-v2-scene-prep="hardware"]{top:1.25rem;bottom:auto;right:1.25rem}
@keyframes v2-prep-spin{to{transform:rotate(360deg)}}
@media(max-width:900px){[data-v2-scene-prep="home"]{bottom:7.8rem}}
@media(max-width:760px){
 [data-v2-scene-prep]{width:26px;height:26px}
 [data-v2-scene-prep="home"]{top:calc(env(safe-area-inset-top) + .75rem);bottom:auto;width:auto}
 :root:not(.v2-home-quiet) [data-v2-scene-prep="home"]{top:calc(env(safe-area-inset-top) + 4.15rem)}
 [data-v2-scene-prep="projects"]{bottom:7.1rem}
}
@media(prefers-reduced-motion:reduce),print{[data-v2-scene-prep]{display:none!important}}
@media(forced-colors:active){[data-v2-scene-prep]::before{forced-color-adjust:none;border-color:GrayText;border-top-color:CanvasText;filter:none}}
`;
    document.head.append(css);
  }
  const choose = (root, kind) => {
    const d = root.dataset;
    if (kind === 'home') {
      const active = ['tramtrace','dash','pi'].indexOf(d.assemblyActive);
      const poster = active >= 0 ? root.querySelectorAll('[data-assembly-posters] img')[active] : null;
      if (d.assemblyState === 'unavailable' || (d.assemblyFirstModel && poster?.dataset?.assemblyModelState === 'unavailable')) return ['fallback','still'];
      if (d.assemblyState === 'static' || root.classList.contains('is-static')) return ['static'];
      if (d.assemblyFirstModel && (active < 0 || poster?.dataset?.assemblyModelState === 'ready')) return ['ready'];
      if (d.assemblyState === 'loading' || d.assemblyFirstModel) {
        const installed = Number(d.assemblyModelsInstalled || 0);
        return ['loading', installed || (!d.assemblyFirstModel && d.assemblyFirstSubmissionModel) ? 'render' : d.assemblyEnvironment ? 'assets' : 'connect'];
      }
    }
    if (kind === 'projects') {
      if (d.aircraftState === 'unavailable') return ['fallback','still'];
      if (d.aircraftState === 'static') return ['static'];
      if (d.aircraftState === 'ready' || d.aircraftState === 'landing') return ['ready'];
      if (d.aircraftState === 'loading' || d.aircraftState === 'prepared') return ['loading',d.aircraftGPUPhase || d.aircraftState === 'prepared' ? 'render' : d.aircraftTransportState ? 'assets' : 'connect'];
    }
    if (kind === 'fleet') {
      if (d.fleetState === 'failed') return ['fallback','still'];
      if (d.fleetState === 'ready') return d.fleetPainted === 'true' ? ['ready'] : ['loading','render'];
      if (d.fleetState === 'loading') return ['loading',d.fleetLoadPhase || 'connect'];
      if (d.fleetState === 'static') return ['static'];
    }
    if (kind === 'hardware') {
      if (d.hardwareState === 'ready') return root.querySelector('[data-hardware-poster]')?.hidden ? ['ready'] : ['loading','render'];
      if (d.hardwareState === 'unavailable') return ['fallback','still'];
      if (d.hardwareState === 'loading') return ['loading','assets'];
    }
    return ['idle'];
  };
  function watch(root, stage, kind) {
    if (!stage) return;
    const status = document.createElement('span');
    status.className = 'v2-prep-announcement';
    status.style.cssText = 'position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap;pointer-events:none';
    status.setAttribute('role','status');
    status.setAttribute('aria-atomic','true');
    // Establish the live region before the deferred spinner can announce.
    stage.append(status);
    let pane, timer, endTimer, isNear = false, activePage = true, sawLoading = false, expired = false;
    function make() {
      addStyle();
      pane = document.createElement('div');
      pane.dataset.v2ScenePrep = kind;
      pane.hidden = true;
      pane.setAttribute('aria-hidden','true');
      if (kind === 'home') pane.textContent = 'Loading 3D showcase';
      stage.append(pane);
    }
    function show(phase) {
      if (!pane) make();
      const still = phase === 'still';
      if (pane.hidden !== still) pane.hidden = still;
      if (pane.dataset.phase !== phase) pane.dataset.phase = phase;
      const copy = still ? 'The 3D scene is unavailable. A still image is shown.' : 'Loading the 3D scene.';
      if (status.textContent !== copy) status.textContent = copy;
    }
    const stop = () => {
      clearTimeout(timer);timer=undefined;
      if(pane&&!pane.hidden) pane.hidden=true;
      if(status?.textContent) status.textContent='';
    };
    function refresh() {
      const [current, phase] = choose(root,kind);
      const isEligible = activePage && isNear && !document.hidden && supported(kind);
      const state = current === 'loading' && !isEligible ? 'paused' : current;
      if (root.dataset.v2PrepState !== state) root.dataset.v2PrepState = state;
      if (state !== 'loading' && (state !== 'fallback' || !sawLoading || !isEligible || expired)) stop();
      if (state === 'fallback' && sawLoading && isEligible && !expired) {
        clearTimeout(timer);timer=undefined;
        show('still');
        endTimer ||= setTimeout(() => { endTimer=undefined;expired=true;stop(); },2400);
      } else {
        if(endTimer) {clearTimeout(endTimer);endTimer=undefined;}
        if (state !== 'fallback' && state !== 'paused' && state !== 'loading') {sawLoading=false;expired=false;}
      }
      if (state !== 'loading') return;
      if (pane && !pane.hidden) { show(phase);return; }
      timer ||= setTimeout(() => {
        timer=undefined;
        const [next, step] = choose(root,kind);
        if(next==='loading' && isNear && activePage && !document.hidden && supported(kind)) {sawLoading=true;show(step);}
      },delay);
    }
    // Rails and captions remain interactive; observe the actual drawing surface
    // and stop the decoration when it is no longer meaningfully onscreen.
    const io = new IntersectionObserver(([entry]) => {isNear=entry.isIntersecting&&entry.intersectionRatio>=.16;refresh();},{threshold:[0,.16]});
    io.observe(stage);
    const attrs = {
      home:['data-assembly-state','data-assembly-environment','data-assembly-models-installed','data-assembly-first-model','data-assembly-first-submission-model','data-assembly-active','data-assembly-model-state'],
      projects:['data-aircraft-state','data-aircraft-transport-state','data-aircraft-gpu-phase'],
      fleet:['data-fleet-state','data-fleet-load-phase','data-fleet-painted'],
      hardware:['data-hardware-state']
    };
    const changes = new MutationObserver(refresh);
    changes.observe(root,{attributes:true,attributeFilter:attrs[kind],subtree:kind==='home'});
    // Interactive boards retire their poster during their first real draw.
    // Observe only that node: the status panel must never observe itself.
    const boardPoster=kind==='hardware'&&root.querySelector('[data-hardware-poster]');
    if(boardPoster) changes.observe(boardPoster,{attributes:true,attributeFilter:['hidden']});
    document.addEventListener('visibilitychange',refresh);
    reduced.addEventListener?.('change',refresh);
    net?.addEventListener?.('change',refresh);
    addEventListener('resize',refresh,{passive:true});
    addEventListener('pagehide',()=>{activePage=false;refresh();});
    addEventListener('pageshow',()=>{activePage=true;refresh();});
    refresh();
  }
  const home = document.querySelector('[data-assembly]');
  if (home) watch(home,home.querySelector('.v2-assembly-sticky'),'home');
  const projects = document.querySelector('[data-aircraft-collection] [data-aircraft-visual]');
  if (projects) watch(projects.closest('[data-aircraft-collection]'),projects,'projects');
  const fleet = document.querySelector('[data-skylabs-fleet]');
  if (fleet) watch(fleet,fleet.querySelector('.fleet-stage'),'fleet');
  document.querySelectorAll(hardware).forEach(node => watch(node,node.querySelector('[data-hardware-stage]'),'hardware'));
})();

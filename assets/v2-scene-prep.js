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
  const paths = {
    board:'M10 18h45l5 5v34l-5 5H10l-5-5V23zm10 13h15v15H20zm15 4h10l5-5h7m-22 9h15l5 4h6m-33-15v-7m-4 7v-7m8 8v-8m-13 19H9m10 4H9m14 4v9h31M17 13h39m-34 52h34m9-37v28M47 52h15m-15 4h11M11 22h2m-2 35h2m41-35h2',
    aircraft:'M37 9l4 11 3 15 25 11v5l-25-4-1 10 9 8-1 3-14-4-14 4-1-3 9-8-1-10-25 4v-5l25-11 3-15zM37 22v36M12 48l20-8m30 8-20-8m-30-21h9m-4-4v8m40 40h9m-4-4v8',
    fleet:'M31 13l3 8 2 10 21 8v4l-21-3-1 9 8 6-1 3-11-3-11 3-1-3 8-6-1-9-21 3v-4l21-8 2-10zm21 18 4 12 15 5v4l-15-2-1 8 5 5-8-2-8 2 5-5v-8m-38 6h9m-4-4v8m40-36h8m-4-4v8'
  };
  let css;
  function addStyle() {
    if (css) return;
    css = document.createElement('style');
    css.textContent = `
[data-v2-scene-prep]{--prep-blue:#9cc8ff;--prep-gap:clamp(15px,4vw,56px);position:absolute;z-index:2;inset:auto var(--prep-gap) 5.3rem auto;display:grid;grid-template-columns:52px minmax(0,1fr);align-items:center;gap:13px;width:min(288px,calc(100% - 2 * var(--prep-gap)));box-sizing:border-box;padding:12px 14px 13px;overflow:hidden;pointer-events:none;isolation:isolate;background:linear-gradient(112deg,#16202f,#0d121a 62%);border:1px solid #374d6b;color:#edf3ff;box-shadow:0 6px 22px #0005;animation:v2-prep-entrance .18s ease-out both}
[data-v2-scene-prep][hidden]{display:none!important}
[data-v2-scene-prep]::after{content:"";position:absolute;inset:0;border-top:1px solid var(--prep-blue);border-bottom:1px solid var(--prep-blue);mask:linear-gradient(90deg,#000 0 7px,transparent 7px calc(100% - 7px),#000 calc(100% - 7px));opacity:.85}
[data-v2-scene-prep] .prep-scope{position:relative;display:grid;place-items:center;width:52px;height:52px;border:1px solid #486b916e;color:var(--prep-blue);background:repeating-linear-gradient(90deg,#83b6ef15 0 1px,transparent 1px 9px),repeating-linear-gradient(0deg,#83b6ef15 0 1px,transparent 1px 9px);overflow:hidden}
[data-v2-scene-prep] .prep-scope svg{width:44px;height:44px}
[data-v2-scene-prep][data-phase] .prep-scan{position:absolute;inset:0 -1px auto;height:18px;opacity:.82;background:linear-gradient(transparent,#80b7ff5e);border-bottom:1px solid #a1d0ff;animation:v2-prep-scan 1.75s linear infinite}
[data-v2-scene-prep] .prep-overline{display:flex;align-items:center;gap:7px;margin:0 0 3px;font:500 9px/1.2 var(--v2-mono,monospace);text-transform:uppercase;letter-spacing:.15em;color:var(--prep-blue)}
[data-v2-scene-prep] .prep-overline::before{content:"";width:4px;height:4px;background:currentColor;transform:rotate(45deg)}
[data-v2-scene-prep] strong{display:block;font:600 15px/1.18 var(--v2-font,system-ui,sans-serif);letter-spacing:-.015em;color:inherit;overflow-wrap:anywhere}
[data-v2-scene-prep] .prep-status{display:block;margin-top:5px;color:#bbc9da;font:400 11px/1.22 var(--v2-mono,monospace)}
[data-v2-scene-prep="projects"]{bottom:5.7rem}
[data-v2-scene-prep="fleet"],[data-v2-scene-prep="hardware"]{top:1.1rem;bottom:auto;--prep-gap:1.1rem}
[data-v2-scene-prep][data-phase="still"] .prep-scan{display:none}
[data-v2-scene-prep][data-phase="still"] .prep-scope{opacity:.65}
@keyframes v2-prep-entrance{from{opacity:0;transform:translateY(5px)}to{opacity:1;transform:translateY(0)}}
@keyframes v2-prep-scan{from{transform:translateY(-18px)}to{transform:translateY(54px)}}
@media(max-width:760px){
 [data-v2-scene-prep]{grid-template-columns:36px minmax(0,1fr);width:min(250px,calc(100% - 2 * var(--prep-gap)));gap:10px;padding:9px 11px}
 [data-v2-scene-prep] .prep-scope{width:36px;height:36px}
 [data-v2-scene-prep] .prep-scope svg{width:31px;height:31px}
 [data-v2-scene-prep] .prep-overline{font-size:8px}
 [data-v2-scene-prep] strong{font-size:13px}
 [data-v2-scene-prep] .prep-status{font-size:10px}
 [data-v2-scene-prep="home"]{bottom:8.5rem}
 [data-v2-scene-prep="projects"]{bottom:7.1rem}
}
@media(max-width:350px){[data-v2-scene-prep="home"]{bottom:9.4rem}}
@media(prefers-reduced-motion:reduce),print{[data-v2-scene-prep]{display:none!important}}
@media(forced-colors:active){[data-v2-scene-prep]{border-color:CanvasText;background:Canvas;color:CanvasText}[data-v2-scene-prep] :is(.prep-status,.prep-overline,.prep-scope){color:CanvasText}}
`;
    document.head.append(css);
  }
  const messages = {connect:'Starting the 3D view', assets:'Loading CAD assets', render:'Drawing the 3D view', still:'Still image shown'};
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
  function watch(root, stage, kind, name, artwork) {
    if (!stage) return;
    let pane, status, timer, endTimer, isNear = false, activePage = true, sawLoading = false, expired = false;
    function make() {
      addStyle();
      pane = document.createElement('div');
      pane.dataset.v2ScenePrep = kind;
      pane.hidden = true;
      pane.innerHTML = `<span class="prep-scope" aria-hidden="true"><svg viewBox="0 0 76 76" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" focusable="false"><path d="${paths[artwork]}"/></svg><i class="prep-scan"></i></span><div><span class="prep-overline" aria-hidden="true">Scene preparation</span><strong></strong><span class="prep-status" role="status" aria-atomic="true"></span></div>`;
      pane.querySelector('strong').textContent = name;
      status = pane.querySelector('[role="status"]');
      stage.append(pane);
    }
    function show(phase) {
      if (!pane) make();
      if (pane.hidden) pane.hidden = false;
      if (pane.dataset.phase !== phase) pane.dataset.phase = phase;
      if (status.textContent !== messages[phase]) status.textContent = messages[phase];
    }
    const stop = () => { clearTimeout(timer);timer=undefined;if(pane&&!pane.hidden) pane.hidden=true; };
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
  if (home) watch(home,home.querySelector('.v2-assembly-sticky'),'home','Electronics assembly','board');
  const projects = document.querySelector('[data-aircraft-collection] [data-aircraft-visual]');
  if (projects) watch(projects.closest('[data-aircraft-collection]'),projects,'projects','Skylabs trainer','aircraft');
  const fleet = document.querySelector('[data-skylabs-fleet]');
  if (fleet) watch(fleet,fleet.querySelector('.fleet-stage'),'fleet','Skylabs fleet','fleet');
  document.querySelectorAll(hardware).forEach(node => watch(node,node.querySelector('[data-hardware-stage]'),'hardware','Board assembly','board'));
})();

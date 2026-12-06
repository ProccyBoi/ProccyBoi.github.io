(() => {
  const stage = document.querySelector('[data-talkie]');
  if (!stage) return;
  const canvas = stage.querySelector('canvas'), panel = stage.querySelector('[data-talkie-controls]');
  const poster = stage.querySelector('[data-talkie-poster]'), start = stage.querySelector('[data-talkie-start]');
  const status = stage.querySelector('[data-talkie-status]'), toggle = panel.querySelector('[data-talkie-toggle]');
  const stock = start.textContent;
  const loader = src => new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.onload = resolve;
    script.onerror = reject;
    document.head.append(script);
  });
  let camera, renderer, scene, assembly, parts, backdrop, ro;
  let angle = [-.09,-.24], size = 1, separated = false, loading = false, drag;
  let observer, near = false, autoAttempted = false;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const zoom = factor => {size = Math.min(2.05,Math.max(.75,size*factor)); draw();};
  const reset = () => {
    angle = [-.09,-.24];size = 1;separated=false;
    toggle.setAttribute('aria-pressed','false');toggle.textContent='Disassemble';
    status.textContent='Assembled view';draw();
  };
  const draw = () => {
    if (!renderer) return;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    if (canvas.width !== Math.floor(w * renderer.getPixelRatio()) || canvas.height !== Math.floor(h * renderer.getPixelRatio())) renderer.setSize(w,h,false);
    const width = w/h, halfY = (separated?Math.max(45,75/width):Math.max(33,45/width))/size;
    const centreX = separated ? 10 : 7; // leave room for the external antenna
    camera.left = centreX-halfY*width;camera.right = centreX+halfY*width;
    camera.top = halfY;camera.bottom = -halfY;
    camera.updateProjectionMatrix();
    assembly.rotation.set(angle[0]-(separated?.26:0),angle[1]+(separated?.69:0),.012);
    parts.front.position.set(0,0,separated?25:0);
    parts.rear.position.set(0,0,separated?-34:0);
    parts.buttons.position.set(separated?-23:0,0,separated?10:0);
    parts.board.position.set(0,0,separated?-7:0);
    // Keep the loose antenna clear of the shell in the exploded camera view.
    parts.antenna.position.set(separated?26:0,separated?9:0,separated?22:0);
    renderer.render(scene,camera);
  };
  const toggleParts = () => {
    separated = !separated;
    toggle.setAttribute('aria-pressed',String(separated));
    toggle.textContent = separated ? 'Assemble' : 'Disassemble';
    status.textContent = separated ? 'Disassembled view' : 'Assembled view';
    draw();
  };
  const fail = () => {
    ro?.disconnect(); backdrop?.dispose(); renderer?.dispose();renderer = null;
    canvas.hidden = true;panel.hidden = true;poster.hidden = false;start.hidden = false;start.removeAttribute('aria-disabled');
    loading = false;start.textContent = stock;status.textContent = 'The 3D view could not load. The project image is still available.';
    if (stage.contains(document.activeElement) && document.activeElement !== start) start.focus({preventScroll:true});
  };
  async function open3D(manual = false) {
    if (loading || renderer) return;
    if (!manual && (autoAttempted || document.hidden || reducedMotion.matches || navigator.connection?.saveData)) return;
    autoAttempted = true;
    observer?.disconnect();
    loading = true;start.textContent = 'Loading 3D…';start.setAttribute('aria-disabled','true');status.textContent = 'Loading the assembly';
    try {
      const modelRequest=fetch('/assets/models/lora-talkie/assembly.glb.gz?v=antenna-mount-2').then(async response=>{
        if(!response.ok || !response.body || typeof DecompressionStream !== 'function') throw Error('Assembly data unavailable');
        return new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
      });
      const dependencies=(async()=>{
        if (!window.THREE) await loader('/assets/vendor/three.min.js');
        if (!window.THREE.GLTFLoader) await loader('/assets/vendor/GLTFLoader.js');
      })();
      const [bytes]=await Promise.all([modelRequest,dependencies]);
      const T = window.THREE;
      renderer = new T.WebGLRenderer({canvas,antialias:true,alpha:false});
      renderer.outputEncoding = T.sRGBEncoding;
      renderer.toneMapping = T.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.18;
      renderer.setPixelRatio(Math.min(devicePixelRatio || 1,1.65));
      scene = new T.Scene();scene.background = new T.Color(0x202120);
      camera = new T.OrthographicCamera();camera.near = .1;camera.far = 600;
      camera.position.set(0,0,200);camera.lookAt(0,0,0);
      const studio = new T.Scene();
      const room = new T.Mesh(new T.BoxGeometry(140,100,100), new T.MeshBasicMaterial({color:0x676f70,side:T.BackSide}));
      studio.add(room);
      [[-32,36,38,46,33,3.0],[40,-14,40,35,45,1.7],[18,38,-40,38,21,2.0]].forEach(([x,y,z,w,h,c])=>{
        const light = new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({color:new T.Color(c,c*.97,c*.90),side:T.DoubleSide}));
        light.position.set(x,y,z);light.lookAt(0,0,0);studio.add(light);
      });
      const pmrem = new T.PMREMGenerator(renderer);
      backdrop = pmrem.fromScene(studio,.09);
      scene.environment = backdrop.texture;
      pmrem.dispose();studio.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});
      const key = new T.DirectionalLight(0xffe9d2,1.95);key.position.set(-30,68,85);scene.add(key);
      const fill = new T.DirectionalLight(0xcfdce4,.75);fill.position.set(55,-30,30);scene.add(fill);
      const gltf = await new Promise((resolve,reject)=>new T.GLTFLoader().parse(bytes,'',resolve,reject));
      assembly = gltf.scene;
      parts = Object.fromEntries([['front','Front_shell'],['rear','Rear_shell'],['buttons','Buttons'],['board','Heltec_V3_reference_board'],['antenna','Stub_antenna']].map(([k,n])=>[k,assembly.getObjectByName(n)]));
      if (Object.values(parts).some(x=>!x)) throw Error('Missing assembly layer');
      scene.add(assembly);
      const restoreFocus = manual && document.activeElement === start;
      start.hidden = true;poster.hidden = true;canvas.hidden = false;panel.hidden = false;
      reset();
      ro = new ResizeObserver(draw);ro.observe(canvas);
      status.textContent = 'Assembled view';
      if (restoreFocus) toggle.focus({preventScroll:true});
      loading = false;
    } catch (_) { fail(); }
  }
  start.addEventListener('click', () => open3D(true));
  const auto=window.V2CaseCad;
  if(auto)auto.schedule(open3D);
  const maybeOpen = () => { if (near&&!auto) open3D(); };
  if (window.IntersectionObserver && typeof DecompressionStream === 'function') {
    observer = new IntersectionObserver(entries => {
      near = entries.some(entry => entry.isIntersecting);
      maybeOpen();
    }, {rootMargin:'160px 0px'});
    observer.observe(canvas.parentElement);
    document.addEventListener('visibilitychange', maybeOpen);
    reducedMotion.addEventListener?.('change', maybeOpen);
    navigator.connection?.addEventListener?.('change', maybeOpen);
  }
  toggle.addEventListener('click',toggleParts);
  panel.addEventListener('click', e => {
    const action = e.target.closest('[data-board-command]')?.dataset.boardCommand;
    if(action==='reset')reset();if(action==='zoom-in')zoom(1.19);if(action==='zoom-out')zoom(1/1.19);
  });
  canvas.addEventListener('pointerdown',e=>{if(e.button!==0 || !e.isPrimary)return;drag = {pointer:e.pointerId,x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId);});
  canvas.addEventListener('pointermove',e=>{
    if(drag?.pointer!==e.pointerId)return;
    angle[1] += (e.clientX-drag.x)*.013;
    angle[0] = Math.max(-1.75,Math.min(1.75,angle[0]+(e.clientY-drag.y)*.013));
    drag.x=e.clientX;drag.y=e.clientY;draw();
  });
  for (const ev of ['pointerup','pointercancel','lostpointercapture']) canvas.addEventListener(ev,()=>{drag=null;});
  canvas.addEventListener('keydown',e=>{
    const xy={ArrowLeft:[1,-.12],ArrowRight:[1,.12],ArrowUp:[0,-.12],ArrowDown:[0,.12]}[e.key];
    if(xy){angle[xy[0]]+=xy[1];e.preventDefault();draw();}
    if(e.key==='+' || e.key==='=')zoom(1.19);
    if(e.key==='-')zoom(1/1.19);
    if(e.key==='0'||e.key==='Home'){e.preventDefault();reset();}
  });
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();fail();});
})();

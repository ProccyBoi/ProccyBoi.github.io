/* An original illustrative model. Nothing 3D is fetched until the visitor asks. */
(() => {
  const stage = document.querySelector('[data-runswift-stage]');
  const button = document.querySelector('[data-runswift-toggle]');
  const canvas = document.querySelector('[data-runswift-canvas]');
  const status = document.querySelector('[data-runswift-status]');
  if (!stage || !button || !canvas || !status || !('DecompressionStream' in window)) return;
  let renderer, scene, camera, resize, observer, visible = false, loading = false;
  let azimuth = .505, elevation = .19, start;
  const script = src => new Promise((resolve,reject) => {
    const el = document.createElement('script');
    el.src = src; el.onload = resolve; el.onerror = reject;
    document.head.append(el);
  });
  const draw = () => {
    if (!visible || !renderer) return;
    const width = stage.clientWidth, height = stage.clientHeight;
    if (!width || !height) return;
    const target = .282, radius = 1.5, half = .36;
    camera.left = -half * width / height; camera.right = -camera.left;
    camera.top = half; camera.bottom = -half; camera.updateProjectionMatrix();
    camera.position.set(Math.sin(azimuth) * Math.cos(elevation) * radius,
      target + Math.sin(elevation) * radius, Math.cos(azimuth) * Math.cos(elevation) * radius);
    camera.lookAt(0, target, 0);
    renderer.setSize(width,height,false);
    renderer.render(scene,camera);
  };
  const setVisible = next => {
    visible = next; canvas.hidden = !next;
    button.setAttribute('aria-expanded', String(next));
    button.textContent = next ? 'Show still' : 'Explore 3D';
    if (next) draw();
  };
  const fail = () => {
    setVisible(false);
    status.textContent = 'The still is available; 3D could not open on this device.';
  };
  button.hidden = false;
  button.addEventListener('click', async () => {
    if (loading) return;
    if (visible) { setVisible(false); status.textContent = ''; return; }
    if (renderer) { status.textContent='Drag sideways or use the arrow keys to rotate.'; setVisible(true); canvas.focus(); return; }
    loading = true; button.disabled = true; button.textContent = 'Loading 3D';
    status.textContent = 'Loading the model.';
    try {
      const glb = fetch('/assets/models/runswift/nao-v6-study.glb.gz?v=1').then(async response => {
        if (!response.ok || !response.body) throw Error('Model resource unavailable');
        return new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
      });
      const deps = (async () => {
        if (!window.THREE) await script('/assets/vendor/three.min.js');
        if (!window.THREE.GLTFLoader) await script('/assets/vendor/GLTFLoader.js');
      })();
      const [bytes] = await Promise.all([glb,deps]);
      const T = window.THREE;
      const model = await new Promise((resolve,reject) => new T.GLTFLoader().parse(bytes,'',resolve,reject));
      renderer = new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'low-power'});
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1,1.6));
      renderer.outputEncoding=T.sRGBEncoding;
      scene=new T.Scene(); scene.background=new T.Color('#252a26');
      scene.add(model.scene);
      scene.add(new T.HemisphereLight('#e1e9ff','#36352d',1.16));
      const add=(colour,intensity,x,y,z)=>{
        const light=new T.DirectionalLight(colour,intensity);
        light.position.set(x,y,z); scene.add(light);
      };
      add('#fff2de',1.26,-.5,1,.8); add('#dde8ff',.8,.7,.95,-.5);
      camera=new T.OrthographicCamera(-1,1,1,-1,.01,25);
      if ('ResizeObserver' in window) { observer=new ResizeObserver(draw); observer.observe(stage); }
      else { resize=draw; window.addEventListener('resize',resize); }
      status.textContent='Drag sideways or use the arrow keys to rotate.';
      setVisible(true); canvas.focus();
    } catch {
      renderer?.dispose(); renderer=null; observer?.disconnect();
      if (resize) window.removeEventListener('resize',resize);
      fail();
    } finally {
      loading=false; button.disabled=false;
    }
  });
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault(); renderer?.dispose(); renderer=null; observer?.disconnect();
    if (resize) window.removeEventListener('resize',resize);
    fail(); button.focus();
  });
  canvas.addEventListener('pointerdown',event => {
    if (event.button !== 0) return;
    start={id:event.pointerId,x:event.clientX,y:event.clientY,a:azimuth,e:elevation,mouse:event.pointerType==='mouse'};
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove',event => {
    if (!start || start.id!==event.pointerId) return;
    azimuth=start.a-(event.clientX-start.x)*.01;
    if (start.mouse) elevation=Math.max(-.09,Math.min(.58,start.e+(event.clientY-start.y)*.007));
    draw();
  });
  const end=()=>{start=null;};
  canvas.addEventListener('pointerup',end); canvas.addEventListener('pointercancel',end);
  canvas.addEventListener('lostpointercapture',end);
  canvas.addEventListener('keydown',event=>{
    switch(event.key){
      case 'ArrowLeft':azimuth-=.18;break;
      case 'ArrowRight':azimuth+=.18;break;
      case 'ArrowUp':elevation=Math.min(.58,elevation+.11);break;
      case 'ArrowDown':elevation=Math.max(-.09,elevation-.11);break;
      case 'Escape':setVisible(false);status.textContent='';button.focus();return;
      default:return;
    }
    event.preventDefault(); draw();
  });
})();

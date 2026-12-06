(() => {
  'use strict';
  const data = window.BOARD_DATA;
  const banks = {
    small: { name:'RGB array', color:'#6bd8ff', brightness:70, on:true, pattern:'solid', meshes:[] },
    large: { name:'RGB cluster', color:'#6bd8ff', brightness:70, on:true, pattern:'solid', meshes:[] },
    red: { name:'Red emitters', color:'#ff3830', brightness:70, on:true, meshes:[] }
  };
  let selected = 'small';
  const $ = id => document.getElementById(id);
  // Keep the downloadable simulator's menu independent of sitewide assets.
  const menu = $('v2-menu');
  const nav = $('v2-navigation');
  const header = menu.closest('header');
  const setMenu = open => {
    menu.setAttribute('aria-expanded', String(open));
    menu.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
    nav.classList.toggle('open', open);
  };
  menu.addEventListener('click', () => setMenu(menu.getAttribute('aria-expanded') !== 'true'));
  nav.addEventListener('click', event => { if (event.target.closest('a')) setMenu(false); });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
      setMenu(false);
      menu.focus({preventScroll:true});
    }
  });
  for (const type of ['click', 'focusin']) {
    document.addEventListener(type, event => { if (!header.contains(event.target)) setMenu(false); });
  }
  addEventListener('pageshow', () => setMenu(false));
  const wide = matchMedia('(min-width:541px)');
  wide.addEventListener('change', event => {
    if (!event.matches && nav.contains(document.activeElement)) setMenu(true);
    else setMenu(false);
  });
  header.classList.add('nav-ready');
  const swatchNames = {'#6bd8ff':'ICE BLUE','#ff4b58':'RED','#ffae45':'AMBER','#82ec87':'GREEN','#8a94ff':'VIOLET','#fff2d6':'WARM WHITE'};
  const edge=data.outline.find(item=>item.type==='gr_rect');
  const minX=Math.min(edge.start[0],edge.end[0]), maxX=Math.max(edge.start[0],edge.end[0]);
  const minY=Math.min(edge.start[1],edge.end[1]), maxY=Math.max(edge.start[1],edge.end[1]);
  const W=maxX-minX, H=maxY-minY;
  const x = v => v-(minX+maxX)/2, y = v => (minY+maxY)/2-v;
  const clamp = (v,lo,hi) => Math.min(hi,Math.max(lo,v));
  function drawBoardTexture(){
    const canvas=document.createElement('canvas'), scale=24; canvas.width=Math.round(W*scale);canvas.height=Math.round(H*scale);
    const ctx=canvas.getContext('2d');ctx.scale(scale,scale);ctx.fillStyle='#194f3e';ctx.fillRect(0,0,W,H);
    // Front copper routing from the source board, subdued beneath solder mask.
    for(const s of data.segments){if(s.layer!=='F.Cu')continue;ctx.strokeStyle='#427560';ctx.lineWidth=Math.max(.10,s.width);ctx.lineCap='round';ctx.beginPath();ctx.moveTo(s.start[0]-minX,s.start[1]-minY);ctx.lineTo(s.end[0]-minX,s.end[1]-minY);ctx.stroke();}
    function padPath(shape,w,h){
      ctx.beginPath();
      if(shape==='circle') ctx.ellipse(0,0,w/2,h/2,0,0,Math.PI*2);
      else if(shape==='oval'||shape==='roundrect') {
        // The export carries pad shape but not KiCad's custom corner radius.
        const r=Math.min(w,h)*(shape==='oval'?.5:.25);
        ctx.moveTo(-w/2+r,-h/2);ctx.arcTo(w/2,-h/2,w/2,h/2,r);
        ctx.arcTo(w/2,h/2,-w/2,h/2,r);ctx.arcTo(-w/2,h/2,-w/2,-h/2,r);
        ctx.arcTo(-w/2,-h/2,w/2,-h/2,r);ctx.closePath();
      } else ctx.rect(-w/2,-h/2,w,h);
    }
    for(const component of data.components){
      if(component.layer!=='F.Cu')continue;
      const angle=(component.at[2]||0)*Math.PI/180;
      ctx.save();ctx.translate(component.at[0]-minX,component.at[1]-minY);ctx.rotate(-angle);
      for(const pad of component.pads||[]){
        const [w,h]=pad.size;
        ctx.save();ctx.translate(pad.at[0],pad.at[1]);
        // Pad centres are footprint-local; pad angles in the export are absolute.
        ctx.rotate(angle-(pad.at[2]||0)*Math.PI/180);
        padPath(pad.shape,w,h);
        ctx.fillStyle=pad.type==='np_thru_hole'?'#16251e':pad.type==='thru_hole'?'#ab9d65':'#c5b77c';ctx.fill();
        // Drill diameters are not in this export. The inset is decorative, not a drill model.
        if(pad.type==='thru_hole'){
          padPath(pad.shape,w*.47,h*.47);ctx.fillStyle='#20372f';ctx.fill();
        }
        ctx.restore();
      }
      ctx.restore();
    }
    // Use exported text and placement, not the previous invented silk annotations.
    for(const entry of data.texts){
      if(entry.layer!=='F.SilkS')continue;
      ctx.save();ctx.translate(entry.at[0]-minX,entry.at[1]-minY);ctx.rotate(-(entry.at[2]||0)*Math.PI/180);
      ctx.fillStyle='rgba(229,235,218,.86)';ctx.font='1.05px monospace';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(entry.text,0,0);ctx.restore();
    }
    const texture=new THREE.CanvasTexture(canvas);texture.encoding=THREE.sRGBEncoding;texture.anisotropy=8;return texture;
  }
  let renderer, scene, camera, controls, invalidateView=()=>{};
  function setup3D(){
    const view=$('viewer');
    try { renderer=new THREE.WebGLRenderer({antialias:true,alpha:true}); } catch(e){$('viewer-error').hidden=false;return;}
    renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));renderer.outputEncoding=THREE.sRGBEncoding;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=.96;view.appendChild(renderer.domElement);
    scene=new THREE.Scene();camera=new THREE.OrthographicCamera(-80,80,48,-48,.1,1000);camera.up.set(0,0,1);camera.position.set(29,-70,155);
    controls=new THREE.OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.dampingFactor=.08;controls.enablePan=false;controls.minZoom=.65;controls.maxZoom=2.7;controls.maxPolarAngle=Math.PI*.48;controls.target.set(0,0,0);controls.update();renderer.domElement.style.touchAction='pan-y';renderer.domElement.tabIndex=0;renderer.domElement.setAttribute('role','img');renderer.domElement.setAttribute('aria-label','Sensor test PCB. Use arrow keys to rotate, plus and minus to zoom, or Home to reset.');
    // Match the neutral CAD studio without retinting the simulator's LED output.
    scene.add(new THREE.HemisphereLight(0xffffff,0xbdbdb5,.49));
    for(const [colour,power,pos] of [[0xfff9ef,.93,[-35,-45,95]],[0xe4ebea,.42,[42,25,55]],[0xfff5e9,.35,[-48,24,28]]]){
      const light=new THREE.DirectionalLight(colour,power);light.position.set(...pos);scene.add(light);
    }
    const studio=new THREE.Scene();studio.background=new THREE.Color(0x222220);
    for(const [colour,gain,pos,size] of [[0xfff7e8,2.9,[-5,-6,7],[7,9]],[0xe4ebea,1.35,[6,3,5],[4,8]]]){
      const material=new THREE.MeshBasicMaterial({color:colour,side:THREE.DoubleSide});
      material.color.multiplyScalar(gain);
      const panel=new THREE.Mesh(new THREE.PlaneGeometry(...size),material);
      panel.position.set(...pos);panel.lookAt(0,0,0);studio.add(panel);
    }
    const pmrem=new THREE.PMREMGenerator(renderer);
    scene.environment=pmrem.fromScene(studio,.06).texture;
    pmrem.dispose();
    for(const panel of studio.children){panel.geometry.dispose();panel.material.dispose();}
    const board=new THREE.Mesh(new THREE.BoxGeometry(W,H,1.6),new THREE.MeshStandardMaterial({color:0x183b2d,roughness:.75,envMapIntensity:.18}));scene.add(board);
    const top=new THREE.Mesh(new THREE.PlaneGeometry(W,H),new THREE.MeshStandardMaterial({map:drawBoardTexture(),roughness:.72,metalness:.05,envMapIntensity:.24}));top.position.z=.81;scene.add(top);
    const mat=(color,roughness=.55,metalness=0)=>new THREE.MeshStandardMaterial({color,roughness,metalness,envMapIntensity:metalness>.3?.52:.16});
    const ceramic=mat(0xd8d5c7,.8), dark=mat(0x202420,.8), beige=mat(0xc1b39b,.7), metal=mat(0xb7c3bd,.28,.7), chip=mat(0x252927,.7), gold=mat(0xc4aa67,.38,.5), black=mat(0x111715,.8);
    function radialTexture(stops){const canvas=document.createElement('canvas');canvas.width=128;canvas.height=128;const ctx=canvas.getContext('2d');const grad=ctx.createRadialGradient(64,64,0,64,64,64);for(const [p,a] of stops)grad.addColorStop(p,'rgba(255,255,255,'+a+')');ctx.fillStyle=grad;ctx.fillRect(0,0,128,128);return new THREE.CanvasTexture(canvas)}
    const glowMap=radialTexture([[0,1],[.08,.82],[.22,.43],[.5,.13],[1,0]]);
    const spillMap=radialTexture([[0,.62],[.22,.34],[.55,.11],[1,0]]);
    function box(group,w,h,d,material,z){const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);mesh.position.z=z;group.add(mesh);return mesh;}
    function cylinder(group,r,h,material,z){const mesh=new THREE.Mesh(new THREE.CylinderGeometry(r,r,h,20),material);mesh.rotation.x=Math.PI/2;mesh.position.z=z;group.add(mesh);return mesh;}
    function groupFor(c){const group=new THREE.Group();group.position.set(x(c.at[0]),y(c.at[1]),.8);group.rotation.z=(c.at[2]||0)*Math.PI/180;scene.add(group);return group;}
    function led(c,bank){
      const g=groupFor(c), small=bank==='small', red=bank==='red';
      const w=small?2.2:red?3:5, h=small?2:red?3:5, thickness=small?.68:red?.82:1.55;
      box(g,w,h,thickness,ceramic,thickness/2+.06);
      if(red){
        // The OSLON footprint has two outer contacts and a centred thermal pad.
        for(const p of c.pads)box(g,p.size[0]*.83,p.size[1]*.84,.075,metal,.045).position.set(p.at[0],-p.at[1],.045);
      }else{
        for(const p of c.pads)box(g,small?.37:.8,small?.38:.6,.13,metal,.08).position.set(Math.sign(p.at[0])*(w/2-.14),-p.at[1],.08);
        const pin1=c.pads.find(p=>p.number==='1');
        const marker=cylinder(g,small?.075:.14,.035,dark,thickness+.08);
        marker.position.set(Math.sign(pin1.at[0])*(w/2-.23),Math.sign(-pin1.at[1])*(h/2-.23),thickness+.08);
      }
      const ringR=small?.70:red?1.15:1.82, lensR=small?.55:red?1.02:1.5, z=thickness+.07;
      cylinder(g,ringR,.10,small?gold:mat(0xb5ad9b,.62),z);
      const lensMat=new THREE.MeshBasicMaterial({color:0xb5b7a9,toneMapped:false});
      const lens=red?new THREE.Mesh(new THREE.SphereGeometry(lensR,20,8,0,2*Math.PI,0,Math.PI/2),lensMat):cylinder(g,lensR,.12,lensMat,z+.09);
      if(red){lens.rotation.x=Math.PI/2;lens.scale.y=.38;lens.position.z=z+.06;g.add(lens);}
      // Separate diffused plane illuminates the solder mask; a billboard makes the
      // emitter bloom without a post-processing dependency or 54 real lights.
      const spill=new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({map:spillMap,color:0xffffff,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,opacity:0,toneMapped:false}));
      spill.position.z=.025;const spillSize=small?5.5:red?8:12;spill.scale.set(spillSize,spillSize,1);g.add(spill);
      const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:glowMap,color:0xffffff,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,opacity:0,toneMapped:false}));
      sprite.position.z=z+.25;const haloSize=small?6:red?9:12; sprite.scale.set(haloSize,haloSize,1);g.add(sprite);
      banks[bank].meshes.push({lens,sprite,spill,x:c.at[0],y:c.at[1]});
    }
    function gullWings(g,c,w,h,across=false,leadWidth=.28){
      for(const p of c.pads){
        if(p.type!=='smd')continue;
        const [px,py]=[p.at[0],-p.at[1]], side=Math.sign(across?py:px);
        const edge=across?h/2:w/2, reach=Math.max(edge+.27,Math.abs(across?py:px)+.22);
        const along=reach-edge;
        const lead=box(g,across?leadWidth:along,across?along:leadWidth,.135,metal,.115);
        lead.position.set(across?px:side*(edge+along/2),across?side*(edge+along/2):py,.115);
        const rise=box(g,across?leadWidth:.20,across?.20:leadWidth,.27,metal,.22);
        rise.position.set(across?px:side*(edge+.09),across?side*(edge+.09):py,.22);
      }
    }
    const copper=mat(0xa8915d,.34,.5), moduleMask=mat(0x244736,.7);
    for(const c of data.components){
      const ref=c.reference||'', fp=c.footprint||'';if(ref==='G***')continue;
      if(/^LED\d+$/.test(ref)){const n=Number(ref.slice(3));led(c,n<=40?'small':'red');continue;}
      if(/^D\d+$/.test(ref)){led(c,'large');continue;}
      const g=groupFor(c);
      if(ref[0]==='C'||(ref[0]==='R'&&fp.includes('0805'))){
        const thickness=ref[0]==='C'?.72:.48, bodyWidth=1.25, z=thickness/2+.06;
        box(g,1.40,bodyWidth,thickness,ref[0]==='C'?beige:dark,z);
        for(const p of c.pads){const end=box(g,.32,bodyWidth,thickness,metal,z);end.position.x=Math.sign(p.at[0])*.84;}
      }else if(ref[0]==='R'&&fp.includes('Axial')){
        const [first,last]=c.pads, middle=(first.at[0]+last.at[0])/2;
        const resistor=new THREE.Group();resistor.position.x=middle;g.add(resistor);
        const body=new THREE.Mesh(new THREE.CylinderGeometry(2.25,2.25,11.9,20),beige);body.rotation.z=Math.PI/2;body.position.z=2.6;resistor.add(body);
        for(const p of c.pads){
          const offset=p.at[0]-middle, reach=Math.abs(offset)-5.85;
          const wire=new THREE.Mesh(new THREE.CylinderGeometry(.33,.33,reach,10),metal);wire.rotation.z=Math.PI/2;wire.position.set(Math.sign(offset)*(5.85+reach/2),-p.at[1],2.6);resistor.add(wire);
          cylinder(g,.33,2.6,metal,1.28).position.set(p.at[0],-p.at[1],1.28);
        }
      }else if(ref==='U2'){
        // Espressif's module outline is 18 × 25.5 × 3.1 mm; the 38 edge
        // castellations follow the actual footprint terminals, not its ground-via grid.
        box(g,18,25.5,.82,moduleMask,.45);
        const shield=box(g,17.1,18.4,2.18,metal,1.93);shield.position.y=-3.26;
        const lid=box(g,16.7,18,.065,mat(0xa7b1ad,.5,.65),3.055);lid.position.y=-3.26;
        for(const p of c.pads.filter(p=>p.type==='smd'&&Number(p.number)<39)){
          const [px,py]=[p.at[0],-p.at[1]];
          const end=Number(p.number)>=15&&Number(p.number)<=24;
          const contact=box(g,end?.71:1.15,end?1.1:.72,.14,copper,.13);
          contact.position.set(px,py,.13);
          const tower=box(g,end?.65:.24,end?.24:.65,.71,copper,.42);
          tower.position.set(end?px:Math.sign(px)*8.96,end?-12.67:py,.42);
        }
      }else if(ref==='J1'){
        // Rear terminal row and four shield anchors are placed by the HRO footprint.
        const shellEnd=-3.65, shellLength=7.25;
        for(const side of [-1,1]){
          const plate=box(g,.49,shellLength,2.63,metal,1.51);plate.position.set(side*4.14,shellEnd+shellLength/2,1.51);
          const lip=box(g,.66,.22,2.26,metal,1.51);lip.position.set(side*4.06,shellEnd,1.51);
        }
        for(const z of [.28,2.84]){
          const plate=box(g,8.42,shellLength,.26,metal,z);plate.position.y=shellEnd+shellLength/2;
          const lip=box(g,7.94,.23,.36,metal,z);lip.position.y=shellEnd;
        }
        const back=box(g,7.7,1.1,2.28,black,1.55);back.position.y=3.06;
        const tongue=box(g,5.63,4.96,.56,dark,1.47);tongue.position.y=-.8;
        const seen=new Set();
        for(const p of c.pads){
          const [px,py]=[p.at[0],-p.at[1]];
          if(p.number==='S1'){
            box(g,.60,p.size[1]*.66,.21,metal,.115).position.set(px,py,.115);continue;
          }
          if(p.type!=='smd'||seen.has(px.toFixed(2)))continue;
          seen.add(px.toFixed(2));box(g,p.size[0]*.6,.72,.11,metal,.10).position.set(px,py-.22,.10);
        }
      }else if(ref==='U1'){
        box(g,3.5,6.5,1.65,chip,.88);
        for(const p of c.pads){
          const [px,py]=[p.at[0],-p.at[1]], wide=px>0, edge=1.54;
          const reach=Math.abs(px)+.18, width=reach-edge;
          box(g,width,wide?2.8:.68,.145,metal,.105).position.set(Math.sign(px)*(edge+width/2),py,.105);
        }
      }else if(ref==='U3'||ref==='U4'){
        const across=ref==='U4', w=across?5:3.9,h=across?4.4:9.9, depth=across?1.05:1.42;
        box(g,w,h,depth,chip,depth/2+.12);gullWings(g,c,w,h,across,across?.27:.39);
        const p=c.pads.find(p=>p.number==='1'), z=depth+.134, dot=cylinder(g,.23,.035,beige,z);
        dot.position.set(Math.sign(p.at[0])*(w/2-.53),Math.sign(-p.at[1])*(h/2-.53),z);
      }else if(ref[0]==='Q'){
        // In this board Q3 has its 2-pad side mirrored relative to Q1 and Q2.
        // Use the pads to place legs rather than drawing all transistors alike.
        box(g,1.34,2.9,1.0,chip,.6);gullWings(g,c,1.34,2.9,false,.38);
      }
    }
    for(const bank of Object.values(banks)) bank.meshes.sort((a,b)=>a.x-b.x||a.y-b.y);
    const shadow=new THREE.Mesh(new THREE.PlaneGeometry(W*1.43,H*1.85),new THREE.MeshBasicMaterial({map:spillMap,color:0x050705,transparent:true,opacity:.52,depthWrite:false}));shadow.position.set(1,-2,-1.4);scene.add(shadow);
    function setZoom(zoom){
      camera.zoom=clamp(zoom,controls.minZoom,controls.maxZoom);
      camera.updateProjectionMatrix();
      invalidateView();
    }
    function defaultView(){
      camera.position.set(29,-70,155);
      controls.target.set(0,0,0);controls.update();setZoom(1);
    }
    function resize(){
      const w=view.clientWidth,h=view.clientHeight;if(!w||!h)return;
      const aspect=w/h, halfHeight=Math.max(45,(W*.59)/aspect);
      camera.left=-halfHeight*aspect;camera.right=-camera.left;
      camera.top=halfHeight;camera.bottom=-halfHeight;
      camera.updateProjectionMatrix();renderer.setSize(w,h,false);invalidateView();
    }
    if('ResizeObserver' in window)new ResizeObserver(resize).observe(view);
    else window.addEventListener('resize',resize);
    resize();defaultView();
    $('viewer-tools').hidden=false;
    $('zoom-out').addEventListener('click',()=>setZoom(camera.zoom/1.13));
    $('zoom-in').addEventListener('click',()=>setZoom(camera.zoom*1.13));
    $('reset-view').addEventListener('click',defaultView);
    renderer.domElement.addEventListener('keydown',event=>{
      const keys=['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','=','-','Home'];
      if(!keys.includes(event.key))return;
      event.preventDefault();
      if(event.key==='Home'){defaultView();return;}
      const offset=camera.position.clone().sub(controls.target), angle=.14;
      if(event.key==='ArrowLeft'||event.key==='ArrowRight')offset.applyAxisAngle(camera.up,event.key==='ArrowLeft'?-angle:angle);
      else if(event.key==='ArrowUp'||event.key==='ArrowDown'){
        const side=new THREE.Vector3().crossVectors(camera.up,offset).normalize();
        const next=offset.clone().applyAxisAngle(side,event.key==='ArrowUp'?-angle:angle);
        if(next.z>12)offset.copy(next);
      }else {setZoom(camera.zoom*(event.key==='-'?1/1.13:1.13));return;}
      camera.position.copy(controls.target).add(offset);controls.update();
    });
    let frame=0, visible=true;
    invalidateView=()=>{
      if(frame||!visible||document.hidden)return;
      frame=requestAnimationFrame(()=>{frame=0;controls.update();renderer.render(scene,camera);});
    };
    controls.addEventListener('change',invalidateView);
    if('IntersectionObserver' in window)new IntersectionObserver(entries=>{
      visible=entries[entries.length-1].isIntersecting;
      if(visible)invalidateView();
    }).observe(view);
    document.addEventListener('visibilitychange',invalidateView);
    invalidateView();
  }
  function updateScene(){
    for(const [key,bank] of Object.entries(banks)){
      const level=bank.on?bank.brightness/100:0;
      const c=new THREE.Color(bank.color);
      const sweepStep=Math.floor(Date.now()/230)%Math.max(bank.meshes.length,1);
      for(const [i,item] of bank.meshes.entries()){const patternOn=bank.pattern!=='alternate'||i%2===0;const sweepOn=bank.pattern!=='sweep'||i===sweepStep;const light=level*(patternOn&&sweepOn?1:0);item.lens.material.color.copy(light>0?c:new THREE.Color(0xa9afa2));if(light>0)item.lens.material.color.multiplyScalar(.34+.66*Math.sqrt(light));item.sprite.material.color.copy(c);item.sprite.material.opacity=Math.pow(light,.8)*.8;item.sprite.visible=light>0;item.spill.material.color.copy(c);item.spill.material.opacity=Math.pow(light,.85)*.65;item.spill.visible=light>0;}
      const ind=document.querySelector(`[data-indicator="${key}"]`);ind.style.background=level?bank.color:'#596b68';ind.style.boxShadow=level?`0 0 8px ${bank.color}`:'none';
    }
    invalidateView();
  }
  function refresh(){
    const b=banks[selected];$('selected-name').textContent=b.name;$('brightness').value=b.brightness;$('brightness-value').value=b.brightness+'%';$('power').classList.toggle('on',b.on);$('power').setAttribute('aria-pressed',String(b.on));$('power').innerHTML='<span></span> '+(b.on?'ON':'OFF');$('color-controls').hidden=selected==='red';$('red-note').hidden=selected!=='red';
    document.querySelectorAll('.bank').forEach(el=>{const active=el.dataset.bank===selected;el.classList.toggle('active',active);el.setAttribute('aria-pressed',String(active))});
    document.querySelectorAll('.swatch').forEach(el=>{const active=el.dataset.color===b.color;el.classList.toggle('selected',active);el.setAttribute('aria-pressed',String(active));});document.querySelectorAll('[data-pattern]').forEach(el=>{const active=el.dataset.pattern===b.pattern;el.classList.toggle('active',active);el.setAttribute('aria-pressed',String(active))});$('custom-color').value=b.color;$('color-name').textContent=swatchNames[b.color]||'CUSTOM COLOUR';$('color-hex').textContent=b.color.toUpperCase();updateScene();
  }
  document.querySelectorAll('.bank').forEach(el=>el.addEventListener('click',()=>{selected=el.dataset.bank;refresh()}));
  $('power').addEventListener('click',()=>{banks[selected].on=!banks[selected].on;refresh()});
  $('brightness').addEventListener('input',e=>{banks[selected].brightness=Number(e.target.value);refresh()});
  document.querySelectorAll('[data-brightness]').forEach(el=>el.addEventListener('click',()=>{banks[selected].brightness=Number(el.dataset.brightness);banks[selected].on=true;refresh()}));
  document.querySelectorAll('.swatch').forEach(el=>el.addEventListener('click',()=>{banks[selected].color=el.dataset.color;banks[selected].on=true;refresh()}));
  document.querySelectorAll('[data-pattern]').forEach(el=>el.addEventListener('click',()=>{banks[selected].pattern=el.dataset.pattern;banks[selected].on=true;refresh()}));
  $('custom-color').addEventListener('input',e=>{banks[selected].color=e.target.value;banks[selected].on=true;refresh()});
  $('all-on').addEventListener('click',()=>{Object.values(banks).forEach(b=>b.on=true);refresh()});$('all-off').addEventListener('click',()=>{Object.values(banks).forEach(b=>b.on=false);refresh()});
  setup3D();refresh();setInterval(()=>{if(!document.hidden&&Object.values(banks).some(b=>b.pattern==='sweep'&&b.on))updateScene()},230);
})();

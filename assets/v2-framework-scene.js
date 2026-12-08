/* Framework background: the original four CAD assemblies, seated by native
 * scroll. Native card links also give the corresponding assembly a small lift. */
(() => {
  'use strict';
  const names = ['esp32', 'dual', 'pi', 'logic'];
  const clamp = n => Math.max(0, Math.min(1, n));
  const ease = n => { n = clamp(n); return n*n*(3-2*n); };
  const range = (n, a, b) => ease((n-a)/(b-a));
  // Derived from dual.provenance.json's source ancestry and mergedSourceRanges.
  // Provenance SHA-256: e4199eb8a58e27fdec5d1738d8870a129ecdb98de2cd33ccfddda01781bde635.
  // Range-map SHA-256: fa41e9f8f18dd27e5ad84d353a170c692304d3f542e232ecb0e35522a71fdd2e.
  // Counts are consecutive index ranges, not inferred spatial partitions. The
  // existing build baked components across materials; these views recover only
  // its real connectors/screws, leaving the populated PCB efficiently batched.
  const dualRanges = {
    3: [['pcb',2664],['J1',144],['J2',144]],
    4: [['pcb',864],['J1',1008],['J2',1008]],
    6: [['pcb',1224],['J1',1632],['J2',1632],['M2-1',672],['M2-2',672]],
    11: [['J1',504],['J2',504]],
    12: [['J1',36],['J2',36]],
    13: [['M2-1',72],['M2-2',72]],
    14: [['P1',19662]]
  };
  const timing = Object.freeze({electronics:[.015,.155], connector:[.05,.20], pcb:[.09,.235], screw:[.17,.275], enclosure:[.09,.235]});
  function prepareFramework(T, name, assembly, index) {
    const motion = [], partition = [], stagger = index * .012;
    const boardOffset = new T.Vector3(0,.52,0);
    // Capture authored transforms once. Every sample is a direct function of
    // native scroll, so reversing, jumping and resizing cannot accumulate drift.
    function register(object, role, ref=object.userData.partRef || object.name, units=1, offset) {
      const interval=timing[role], base=object.position.clone(), quaternion=object.quaternion.clone();
      if(!offset) {
        if(role==='electronics') {
          const source=assembly.parts.find(part=>part.object===object), authored=source?.motion?.offset || source?.offset;
          offset=authored ? authored.clone().multiplyScalar(1.02) : new T.Vector3(0,.21,0);
        } else if(role==='connector') {
          const source=assembly.parts.find(part=>part.object===object), underside=source?.offset?.y<0;
          offset=new T.Vector3(0,underside?-.14:.17,ref==='P1'?-.28:.18);
        } else if(role==='screw') offset=new T.Vector3(0,.40,0);
        else offset=new T.Vector3();
      }
      motion.push({object,role,ref,base,quaternion,offset:offset.multiplyScalar(units),
        boardOffset:boardOffset.clone().multiplyScalar(role==='enclosure'?0:units),
        boardStart:timing.pcb[0]+stagger,boardEnd:timing.pcb[1]+stagger,
        start:interval[0]+stagger,end:interval[1]+stagger});
    }
    if(name!=='dual') {
      // All three source factories retain physical PCB/silk and authored part
      // roots. Pads and markings travel with their PCB, never as floating skins.
      assembly.group.children.forEach(object=>{
        const ref=object.userData.partRef || object.name, mechanical=object.userData.mechanicalRole;
        const role=mechanical==='enclosure'?'enclosure':mechanical==='screw'?'screw':/^(P|J)\d/.test(ref)?'connector':
          assembly.parts.some(part=>part.object===object)?'electronics':'pcb';
        register(object,role,ref);
      });
    } else {
      const batches=[];
      assembly.group.traverse(object=>{if(object.isMesh&&/^dual-opaque-batch-\d+$/.test(object.name))batches.push(object);});
      const sourceRoot=batches[0]?.parent.parent;
      if(!sourceRoot || batches.length!==15)throw new Error('Framework Dual source parts are unavailable');
      const point=new T.Vector3();
      for(const source of batches) {
        const number=Number(source.name.slice('dual-opaque-batch-'.length)), count=source.geometry.index.count;
        const ranges=dualRanges[number] || [['pcb',count]];
        if(ranges.reduce((total,[,size])=>total+size,0)!==count)throw new Error('Framework Dual source range changed');
        let start=0;
        for(const [ref,size] of ranges) {
          const role=ref==='pcb'?'pcb':ref.startsWith('M2-')?'screw':'connector';
          let object=source, host=source.parent;
          if(ranges.length>1) {
            // Attribute and index objects stay byte-identical and shared. Only
            // the indexed draw window changes; no CAD is regenerated or lost.
            const geometry=new T.BufferGeometry();
            for(const [attribute,value] of Object.entries(source.geometry.attributes))geometry.setAttribute(attribute,value);
            geometry.setIndex(source.geometry.index);geometry.setDrawRange(start,size);
            geometry.boundingBox=new T.Box3();
            for(let i=start;i<start+size;i++)geometry.boundingBox.expandByPoint(point.fromBufferAttribute(geometry.attributes.position,geometry.index.getX(i)));
            geometry.boundingSphere=geometry.boundingBox.getBoundingSphere(new T.Sphere());
            object=new T.Mesh().copy(source,false);object.geometry=geometry;object.name=source.name+'-'+ref;
            host=new T.Group();host.name=object.name+'-part';host.renderOrder=source.parent.renderOrder;
            source.parent.add(host);host.add(object);
          }
          partition.push({source,object,start,count:size,role,ref});
          register(host,role,ref,30);
          start+=size;
        }
        if(ranges.length>1)source.parent.remove(source);
      }
      // The original transparent board/core, silkscreen and edge primitive are
      // siblings of the baked geometry. Move their entire existing CAD frame
      // once; its mirrored/rotated source transforms remain unchanged.
      for(const object of sourceRoot.children) {
        if(object.userData.partRef==='Enclosure')register(object,'enclosure','Enclosure',30);
        else if(/^(J1|J2)$/.test(object.userData.partRef || ''))register(object,'connector',object.userData.partRef,30);
        else if(!object.name.startsWith('dual-opaque-batch-'))register(object,'pcb','BOARD',30);
      }
    }
    return {motion,partition};
  }
  function applyFramework(entry,progress) {
    for(const part of entry.motion) {
      const separation=1-range(progress,part.start,part.end), board=1-range(progress,part.boardStart,part.boardEnd);
      part.object.position.copy(part.base);
      if(board&&part.boardOffset.lengthSq())part.object.position.addScaledVector(part.boardOffset,board);
      if(separation&&part.offset.lengthSq())part.object.position.addScaledVector(part.offset,separation);
      part.object.quaternion.copy(part.quaternion);
    }
  }
  // The packed Dual assembly stays byte-identical. Replay the case study's
  // material finish on its landing-page instance, under the shared Pi studio.
  // Photo-derived board surface and stamping are separate presentation layers.
  function applyDualStudio(assembly, T = window.THREE) {
    const profile=window.V2DualSurface?.finish;
    const palette = {
      0x0b6035:[profile?.mask ?? 0x0a5945,.54,.03,.18], // solder mask
      0x7d868a:[profile?.metal ?? 0x909b98,.35,.87,.67], // connector shells
      0x444b4f:[0x5a605c,.43,.70,.46],
      0x8b641f:[0xa68b50,.41,.71,.50],
      0x07090a:[0x2b2d2b,.69,.03,.10],
      0x111416:[0x31352f,.68,.03,.10],
      0x6f624b:[0xb2946d,.65,.02,.08],
      0x141311:[0x272722,.66,.02,.08],
      0x080a0b:[0x272a27,.70,.01,.07],
      0x0c0e0f:[0x292b29,.67,.03,.08]
    };
    const copies = new Map();
    const finish = (source, role) => {
      const color = source.color?.getHex();
      const spec = role === 'side' ? [profile?.edge ?? 0x284a3d,.73,0,.10] : role === 'top' ? palette[0x0b6035] : palette[color];
      if (role === 'enclosure') {
        if (!copies.has(source)) copies.set(source, new T.MeshStandardMaterial({
          color:0x919ca4, metalness:.05, roughness:.42, transparent:true, opacity:.30,
          side:T.DoubleSide, depthWrite:false, envMapIntensity:.6
        }));
        return copies.get(source);
      }
      if (!spec || !(source.isMeshStandardMaterial || role)) return source;
      if (!copies.has(source)) {
        const material = source.isMeshStandardMaterial ? source.clone() :
          new T.MeshPhysicalMaterial({side:source.side});
        const [hex,roughness,metalness,envMapIntensity] = spec;
        material.color.setHex(hex).convertSRGBToLinear();
        Object.assign(material,{roughness,metalness,envMapIntensity});
        if (material.isMeshPhysicalMaterial) material.clearcoat=.04;
        copies.set(source,material);
      }
      return copies.get(source);
    };
    assembly.group.traverse(object => {
      if (object.isLineSegments) {object.material.opacity=.30;return;}
      if (!object.isMesh) return;
      let parent=object;
      while (parent && parent!==assembly.group && parent.userData.partRef!=='Enclosure') parent=parent.parent;
      const isEnclosure=parent?.userData.partRef==='Enclosure', raw=object.material;
      const isTop=!Array.isArray(raw)&&raw.isMeshBasicMaterial&&!raw.map&&raw.color.getHex()===0x000702;
      if (Array.isArray(raw)) object.material=raw.map((m,i)=>finish(m,object.userData.mechanicalRole==='pcb'&&i===1?'side':null));
      else object.material=finish(raw,isEnclosure?'enclosure':isTop?'top':null);
      // Contact shadows from solid bodies only, not the small pins, pads or silk.
      if (isTop || Array.isArray(raw)) object.receiveShadow=true;
      else if (!isEnclosure && raw.isMeshStandardMaterial && raw.color.getHex()!==0x8b641f && /^dual-opaque-batch-/.test(object.name)) {
        object.castShadow=true;object.receiveShadow=true;
      }
    });
    assembly.group.userData.dualStudio = true;
    const board=assembly.group.children[0]?.children[0]?.children[0]?.children[0];
    if(!board || !window.V2DualSurface)return;
    const stock=assembly.group.children[0].children[0];
    assembly.group.updateMatrixWorld(true);
    for(const ref of ['J1','J2']){
      const mount=board.getObjectByName(ref);
      if(mount && !mount.children.length){
        window.V2DualSurface.socketStamp(T,mount);
        stock.attach(mount);
      }
    }
    return window.V2DualSurface.add(T,board);
  }
  // One retouch-free studio finish for the four source CAD packs. Colour and
  // silk stay on their original models; only reflectance and housing optics
  // are matched. Do not edit material instances shared with other viewers.
  function applyMaterials(assembly,name,T=window.THREE) {
    if(assembly.group.userData.frameworkStudio)return;
    const surface=name==='dual' ? applyDualStudio(assembly,T) : undefined;
    const copies=new Map();
    const maskNames={esp32:'mat_17',pi:'mat_20',logic:'mat_23'};
    const finish=(source,housing)=>{
      if(!source.isMeshStandardMaterial || source.map)return source;
      if(copies.has(source))return copies.get(source);
      const next=source.clone();
      if(housing){
        next.color.setRGB(.51,.55,.59);
        Object.assign(next,{roughness:.4,metalness:.05,envMapIntensity:.65,opacity:.27});
        if(next.isMeshPhysicalMaterial) next.clearcoat=.1;
      } else if(source.name===maskNames[name]){
        Object.assign(next,{roughness:.52,metalness:.03,envMapIntensity:.24});
      } else if(source.metalness>.5){
        Object.assign(next,{roughness:Math.min(.46,Math.max(.3,source.roughness)),envMapIntensity:.75});
      } else if(!source.transparent){
        Object.assign(next,{roughness:Math.min(.83,Math.max(.59,source.roughness)),envMapIntensity:.16});
      }
      copies.set(source,next);
      return next;
    };
    assembly.group.traverse(object=>{
      if(!object.isMesh)return;
      let node=object;
      while(node&&node!==assembly.group&&node.userData.partRef!=='Enclosure'&&node.name!=='Enclosure')node=node.parent;
      const housing=node!==null&&node!==assembly.group;
      const material=object.material;
      if(!Array.isArray(material)&&material.name&&material.name===maskNames[name])object.castShadow=false;
      object.material=Array.isArray(material)?material.map(source=>finish(source,housing)):finish(material,housing);
    });
    if(name==='dual'){
      const board=assembly.group.children[0]?.children[0]?.children[0]?.children[0];
      if(board)window.V2DualSurface?.replacePacked(T,assembly.group,board);
    }
    assembly.group.userData.frameworkStudio=true;
    return surface;
  }
  function create(T, assemblies) {
    const group = new T.Group(); group.name = 'Framework expansion cards';
    const objects = new Map(), bounds = new Map();
    names.forEach((name,index) => {
      const assembly = assemblies[name], wrapper = new T.Group(); wrapper.name = 'selected-' + name;
      // One world unit is 30 mm. Preserve the original physical card sizes.
      const millimetres = 30;
      const parts=index<4?prepareFramework(T,name,assembly,index):{motion:[],partition:[]};
      wrapper.scale.setScalar(millimetres / 30); wrapper.add(assembly.group); group.add(wrapper);
      assembly.group.updateMatrixWorld(true);
      const local = new T.Box3().setFromObject(assembly.group);
      objects.set(name, {wrapper, assembly, ...parts, lift: -local.min.y * millimetres / 30 + .035});
      bounds.set(name, new T.Box3());
    });
    const target = new T.Vector3(), direction = new T.Vector3(), corner = new T.Vector3();
    const cameraRight = new T.Vector3(), shift = new T.Vector3();
    let mobile = false, lastWidth = 0, lastHeight = 0, endpoints;
    function place(progress, compact, interaction) {
      const settle = range(progress, 0, .311);
      names.slice(0, 4).forEach((name, index) => {
        const entry=objects.get(name), {wrapper, lift}=entry;
        applyFramework(entry,progress);
        const x = compact ? (index % 2 ? .70 : -.70) : (index - 1.5) * 1.23;
        const z = compact ? (index < 2 ? -.83 : .85) : Math.abs(index - 1.5) * .11;
        const selected=interaction?.[index] || 0;
        // Move the whole real assembly, not its individual parts, so its exact
        // exploded/assembled structure stays fixed at a given scroll position.
        wrapper.position.set(x * (1.035-settle*.035), lift + selected*.19, z);
        wrapper.scale.setScalar(1 + selected*.035);
        wrapper.rotation.set(0, compact ? (index % 2 ? -.09 : .09) * (1-settle*.35) : (index-1.5) * -.09 * (1-settle*.35), 0);
      });
      group.updateMatrixWorld(true);
      names.forEach(name => bounds.get(name).setFromObject(objects.get(name).wrapper));
    }
    function stageBounds() {
      const box = new T.Box3();
      names.forEach(name => box.union(bounds.get(name)));
      return box;
    }
    function endpoint(camera, width, height, box=stageBounds(), fitBoxes) {
      const aim = box.getCenter(new T.Vector3());
      // The original oblique view keeps the PCB and separated parts legible.
      const ray = new T.Vector3(...(mobile ? [.04,1.35,1] : [.12,1.30,1.5])).normalize();
      camera.clearViewOffset(); camera.aspect = width/height; camera.updateProjectionMatrix();
      const availableWidth = mobile ? .93 : .96;
      const availableHeight = mobile ? .44 : .57;
      let distance = Math.max(...box.getSize(new T.Vector3()).toArray()) * 2;
      let midY=0;
      for (let iteration=0; iteration<12; iteration++) {
        camera.position.copy(aim).addScaledVector(ray, distance); camera.lookAt(aim); camera.updateMatrixWorld(true);
        let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
        for(const fitBox of fitBoxes || [box])for(let i=0;i<8;i++) {
          corner.set(i&1?fitBox.max.x:fitBox.min.x,i&2?fitBox.max.y:fitBox.min.y,i&4?fitBox.max.z:fitBox.min.z).project(camera);
          minX=Math.min(minX,corner.x);maxX=Math.max(maxX,corner.x);minY=Math.min(minY,corner.y);maxY=Math.max(maxY,corner.y);
        }
        midY=(minY+maxY)*.5;
        const ratio = Math.max((maxX-minX)/(availableWidth*2), (maxY-minY)/(availableHeight*2));
        if (Math.abs(ratio-1)<.001) break;
        distance *= Math.max(.5, Math.min(2, ratio));
      }
      return {target:aim, direction:ray, distance:distance*1.035, visualCentre:(mobile ? .535 : .555)+midY*.5/1.035};
    }
    function alignColumns(camera, columns) {
      if (!columns || columns.length !== names.length) return;
      // Translate along the camera's horizontal axis (parallel to the floor).
      // It does not change camera depth, so every projected corner moves
      // linearly with the translation, even with perspective and hover lift.
      cameraRight.setFromMatrixColumn(camera.matrixWorld, 0);
      names.forEach((name, index) => {
        if (!Number.isFinite(columns[index])) return;
        const box = bounds.get(name), wrapper = objects.get(name).wrapper;
        const centre = offset => {
          let min = Infinity, max = -Infinity;
          for (let i = 0; i < 8; i++) {
            corner.set(i&1?box.max.x:box.min.x,i&2?box.max.y:box.min.y,i&4?box.max.z:box.min.z);
            const x = corner.addScaledVector(cameraRight, offset).project(camera).x;
            min = Math.min(min, x); max = Math.max(max, x);
          }
          return (min + max) * .5;
        };
        const initial = centre(0), slope = centre(1) - initial;
        if (!Number.isFinite(slope) || slope <= 0) return;
        let offset = (columns[index] - initial) / slope;
        // The extremal corner can change as the axis-aligned box slides.
        // Refine at the provisional position rather than moving the camera.
        for (let i = 0; i < 2; i++) {
          const at = centre(offset), localSlope = centre(offset + .01) - at;
          offset += (columns[index] - at) * .01 / (localSlope || slope * .01);
        }
        shift.copy(cameraRight).multiplyScalar(offset);
        wrapper.position.add(shift); box.translate(shift);
      });
      group.updateMatrixWorld(true);
    }
    function frame(camera, progress, width, height, interaction, columns) {
      const compact = width <= 760;
      if (!endpoints || compact!==mobile || width!==lastWidth || height!==lastHeight) {
        mobile=compact;lastWidth=width;lastHeight=height;
        // Fit the entire most-separated quartet, including genuine housing,
        // connectors and fasteners. The fixed envelope also contains the exact
        // assembled dwell, so scroll never makes the camera chase a small part.
        place(0,compact);const firstBox=stageBounds(),fitBoxes=names.slice(0,4).map(name=>bounds.get(name).clone());
        place(.311,compact);firstBox.union(stageBounds());
        names.slice(0,4).forEach(name=>fitBoxes.push(bounds.get(name).clone()));
        const first=endpoint(camera,width,height,firstBox,fitBoxes);
        endpoints=[first,first];
      }
      // Stretch the original assembly motion across the entire native journey.
      const assemblyProgress=clamp(progress/.78)*.311;
      place(assemblyProgress, compact, interaction);
      // A fixed camera keeps the assembly motion quiet behind the copy.
      const journey = 0, zoom = 0, a=endpoints[0], b=endpoints[1];
      target.copy(a.target).lerp(b.target,journey);
      direction.copy(a.direction).lerp(b.direction,journey).normalize();
      // Leave a fixed margin for the outer cards at the widest exploded pose
      // and on hover. The world scale and part transforms do not change.
      const distance = (a.distance + (b.distance-a.distance)*zoom) * (columns ? 1.18 : 1);
      // Preserve depth precision for thin native board and mask surfaces.
      camera.near=Math.max(.1,distance*.12);camera.far=Math.max(80,distance*3);
      camera.clearViewOffset();camera.aspect=width/height;camera.position.copy(target).addScaledVector(direction,distance);camera.lookAt(target);camera.updateProjectionMatrix();
      const visualCentre = a.visualCentre+(b.visualCentre-a.visualCentre)*journey;
      camera.setViewOffset(width,height,0,(.5-visualCentre)*height,width,height);camera.updateMatrixWorld(true);
      alignColumns(camera, columns);
      return {target:target.clone(), distance, journey, chapter:0};
    }
    function stats() {
      return names.map(name=>{
        const entry=objects.get(name);let meshes=0,triangles=0,lines=0;
        entry.assembly.group.traverseVisible(node=>{
          if(node.isMesh){
            meshes++;
            const geometry=node.geometry,count=geometry.index?.count||geometry.attributes.position.count;
            const start=geometry.drawRange.start,end=Math.min(count,start+geometry.drawRange.count);
            const indices=Array.isArray(node.material)?geometry.groups.reduce((sum,part)=>sum+(node.material[part.materialIndex]?.visible?
              Math.max(0,Math.min(end,part.start+part.count)-Math.max(start,part.start)):0),0):node.material.visible?Math.max(0,end-start):0;
            triangles+=indices/3;
          }
          if(node.isLineSegments)lines++;
        });
        return {name, meshes, triangles, lines, physicalScale:entry.wrapper.scale.x, movingParts:entry.motion.filter(part=>part.role!=='enclosure').length};
      });
    }
    return {group,objects,bounds,frame,stats,names};
  }
  window.V2FrameworkScene = Object.freeze({create,applyMaterials});
})();

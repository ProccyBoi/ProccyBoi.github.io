/* Shared photographed-mask detail, precise source PCB coordinates in mm.
   Used only by the current Dual case and home lineup. */
(() => {
  'use strict';
  let pending;
  function add(THREE, boardGroup, placed = () => {}) {
    const geometry = new THREE.PlaneGeometry(26, 30);
    const material = new THREE.MeshBasicMaterial({transparent:true,opacity:.25,alphaTest:.01,depthWrite:false,side:THREE.DoubleSide});
    material.toneMapped=false;
    const mesh = new THREE.Mesh(geometry,material);
    // Same x/y registration and UV orientation as the existing F.SilkS plane.
    mesh.rotation.x = -Math.PI/2;
    mesh.scale.y = -1;
    mesh.position.set(0,3.948,-15);
    mesh.renderOrder=35;
    mesh.visible=false;
    mesh.raycast=()=>{};
    mesh.name='Photographed soldermask surface';
    boardGroup.add(mesh);
    pending ||= new Promise((resolve,reject) => new THREE.TextureLoader().load('/assets/models/framework-dual-usb/photo-mask-detail.webp',resolve,undefined,reject));
    return pending.then(texture=>{
      texture.encoding=THREE.sRGBEncoding;
      texture.anisotropy=4;
      material.map=texture;
      material.needsUpdate=true;
      mesh.visible=true;
      placed();
    }).catch(()=>{mesh.removeFromParent();geometry.dispose();material.dispose();});
  }
  // The installed card and downstream close-up show the paired stamped
  // impressions on each stainless shield. These surface details do not alter
  // the source 8.94 × 3.31 × 7.35 mm shell, opening, or footprint.
  function socketStamp(T,group){
    const ring=new T.MeshStandardMaterial({color:0x757c7f,metalness:.78,roughness:.34,envMapIntensity:.64});
    const metal=new T.MeshStandardMaterial({color:0x484e50,metalness:.66,roughness:.59,envMapIntensity:.47});
    const diskGeo=new T.CircleGeometry(.36,24);
    const rimGeo=new T.RingGeometry(.33,.40,24);
    for(const x of [-1.58,1.58]){
      const rim=new T.Mesh(rimGeo,ring);rim.rotation.x=-Math.PI/2;
      rim.scale.y=.76;rim.position.set(x,3.316,1.53);rim.raycast=()=>{};
      rim.name='Stamped receptacle impression rim';group.add(rim);
      const disk=new T.Mesh(diskGeo,metal);disk.rotation.x=-Math.PI/2;
      disk.scale.y=.73;disk.position.set(x,3.313,1.53);disk.raycast=()=>{};
      disk.name='Stamped receptacle impression';group.add(disk);
    }
  }
  const finish=Object.freeze({
    mask:0x172e25,edge:0x292e27,metal:0x9aa4a5,
    maskRoughness:.60,maskEnvironment:.16
  });
  let packageCache, solderCache;
  function solder(T){
    return solderCache ||= new T.MeshStandardMaterial({
      color:new T.Color(0xa4a69e).convertSRGBToLinear(),
      metalness:.62,roughness:.44,envMapIntensity:.53
    });
  }
  function typed(encoded,Type){
    const b=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
    return new Type(b.buffer);
  }
  function packages(T){
    const data=window.V2DualPassiveData;
    if(!data)return null;
    if(packageCache)return packageCache;
    const material=(color,metalness,roughness,envMapIntensity)=>new T.MeshStandardMaterial({
      color:new T.Color(color).convertSRGBToLinear(),metalness,roughness,envMapIntensity
    });
    const pin=material(0xa8aaa4,.72,.39,.57);
    const finish={
      C:[pin,material(0x976c48,.015,.68,.15)],
      R:[pin,material(0xd6cdb3,.025,.68,.17),material(0x1d211e,.01,.71,.11)]
    };
    packageCache=Object.fromEntries(Object.entries(data.meshes).map(([kind,meshes])=>[kind,meshes.map(([m,p,n,i])=>{
      const geometry=new T.BufferGeometry();
      geometry.setAttribute('position',new T.BufferAttribute(typed(p,Float32Array),3));
      geometry.setAttribute('normal',new T.BufferAttribute(typed(n,Float32Array),3));
      geometry.setIndex(new T.BufferAttribute(typed(i,Uint16Array),1));
      geometry.computeBoundingBox();geometry.computeBoundingSphere();
      return [geometry,finish[kind][m]];
    })]));
    return packageCache;
  }
  function passive(T,group,kind){
    const library=packages(T);
    if(!library)return false;
    for(const [geometry,material] of library[kind]){
      const mesh=new T.Mesh(geometry,material);mesh.name='KiCad 0805 '+kind;
      mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);
    }
    return true;
  }
  function replacePacked(T,root,board){
    const data=window.V2DualPassiveData,library=packages(T);
    if(!data||!library)return false;
    const parts=data.refs.map(ref=>board.getObjectByName(ref));
    if(parts.some(part=>!part||part.children.length))return false;
    const padMesh=root.getObjectByName('dual-opaque-batch-0'), pads=padMesh?.geometry;
    if(!pads?.index||data.solder.some(([start,count])=>start<0||count%3||start+count>pads.index.count))return false;
    const buffers=Object.entries(data.ranges).map(([name,ranges])=>[root.getObjectByName(name)?.geometry,ranges]);
    if(buffers.some(([g,ranges])=>!g?.index||ranges.some(([start,count])=>start<0||count%3||start+count>g.index.count)))return false;
    // Preserve the original draw windows for connectors/PCB. Degenerate only
    // the old passive triangles; the new meshes use the same CAD centres.
    for(const [geometry,ranges] of buffers){
      const indices=geometry.index.array.slice();
      for(const [start,count] of ranges)indices.fill(indices[start],start,start+count);
      geometry.setIndex(new T.BufferAttribute(indices,1));
    }
    const padIndices=pads.index.array.slice(), solderIndices=[];
    for(const [start,count] of data.solder){
      for(let i=start;i<start+count;i++)solderIndices.push(padIndices[i]);
      padIndices.fill(padIndices[start],start,start+count);
    }
    const finish=new T.BufferGeometry();
    for(const [name,attribute] of Object.entries(pads.attributes))finish.setAttribute(name,attribute);
    finish.setIndex(solderIndices);
    finish.boundingBox=pads.boundingBox?.clone()||null;
    finish.boundingSphere=pads.boundingSphere?.clone()||null;
    const soldered=new T.Mesh(finish,solder(T));soldered.name='Soldered 0805 pad surfaces';
    soldered.renderOrder=padMesh.renderOrder;
    pads.setIndex(new T.BufferAttribute(padIndices,1));
    padMesh.parent.add(soldered);
    const mount=new T.Group();mount.name='KiCad 0805 surface-mounted packages';
    for(const [kind,meshes] of Object.entries(library)){
      const refs=parts.filter(part=>part.name.startsWith(kind));
      for(const [geometry,material] of meshes){
        const instanced=new T.InstancedMesh(geometry,material,refs.length);
        instanced.name='KiCad 0805 '+kind;instanced.frustumCulled=false;
        instanced.castShadow=true;instanced.receiveShadow=true;
        refs.forEach((part,i)=>{part.updateMatrix();instanced.setMatrixAt(i,part.matrix);});
        mount.add(instanced);
      }
    }
    board.add(mount);
    return true;
  }
  window.V2DualSurface=Object.freeze({add,socketStamp,finish,passive,replacePacked,solder});
})();

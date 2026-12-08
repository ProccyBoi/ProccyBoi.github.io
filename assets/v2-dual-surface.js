/* Shared photographed-mask detail, precise source PCB coordinates in mm.
   Used only by the current Dual case and home lineup. */
(() => {
  'use strict';
  let pending;
  function add(THREE, boardGroup, placed = () => {}) {
    const geometry = new THREE.PlaneGeometry(26, 30);
    const material = new THREE.MeshBasicMaterial({transparent:true,opacity:.64,alphaTest:.01,depthWrite:false,side:THREE.DoubleSide});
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
    mask:0x174439,edge:0x263c34,metal:0x9aa4a5,
    maskRoughness:.54,maskEnvironment:.18
  });
  window.V2DualSurface=Object.freeze({add,socketStamp,finish});
})();

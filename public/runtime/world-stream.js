(()=>{'use strict';
const state={manifest:null,scene:null,loader:null,loaded:new Map(),pending:new Map(),loadRadius:52,retainRadius:112,disposed:false};
const origin=()=>location.origin;
async function getManifest(){
 if(state.manifest)return state.manifest;
 const response=await fetch('/world/manifest.json',{credentials:'same-origin',cache:'no-store'});
 if(!response.ok)throw new Error('Không tải được bản đồ streaming: HTTP '+response.status);
 const manifest=await response.json();
 if(manifest.version!==1||!Array.isArray(manifest.regions))throw new Error('World manifest không hợp lệ.');
 state.manifest=manifest;return manifest;
}
function distanceToRegion(x,z,region){
 const cx=region.origin[0]+region.size[0]/2,cz=region.origin[1]+region.size[1]/2;
 const dx=cx-x,dz=cz-z;return Math.hypot(dx,dz);
}
function releaseObject(root){
 if(!root)return;
 root.traverse?.(node=>{
  if(node.geometry)node.geometry.dispose?.();
  const materials=Array.isArray(node.material)?node.material:[node.material];
  for(const material of materials){if(!material)continue;for(const value of Object.values(material)){if(value?.isTexture)value.dispose?.()}material.dispose?.()}
 });
}
async function loadRegion(region){
 if(state.loaded.has(region.id))return state.loaded.get(region.id);
 if(state.pending.has(region.id))return state.pending.get(region.id);
 const task=(async()=>{
  const gltf=await state.loader.loadAsync(new URL(region.asset,state.scene.userData?.baseUrl||origin()+'/').href);
  if(state.disposed){releaseObject(gltf.scene);return null}
  gltf.scene.userData={...(gltf.scene.userData||{}),tmRegionId:region.id};
  // The manifest uses server-space region origins. Renderer V7 is centered on
  // the server spawn (16,16), therefore translate the GLB chunk into client space.
  gltf.scene.position.x += region.origin[0];
  gltf.scene.position.z += region.origin[1];
  state.scene.add(gltf.scene);state.loaded.set(region.id,gltf.scene);
  window.dispatchEvent(new CustomEvent('tm:world-region',{detail:{type:'loaded',regionId:region.id}}));
  return gltf.scene;
 })().finally(()=>state.pending.delete(region.id));
 state.pending.set(region.id,task);return task;
}
function unloadRegion(id){
 const root=state.loaded.get(id);if(!root)return;
 state.scene.remove(root);releaseObject(root);state.loaded.delete(id);
 window.dispatchEvent(new CustomEvent('tm:world-region',{detail:{type:'unloaded',regionId:id}}));
}
async function configure({scene,loader,loadRadius=52,retainRadius=112}={}){
 if(!scene||typeof scene.add!=='function'||!loader||typeof loader.loadAsync!=='function')throw new TypeError('Pass a Three.js scene and a GLTFLoader-compatible loader.');
 state.scene=scene;state.loader=loader;state.loadRadius=Math.max(16,Math.min(256,loadRadius));state.retainRadius=Math.max(state.loadRadius,Math.min(512,retainRadius));state.disposed=false;
 return getManifest();
}
async function updatePosition(x,z){
 if(!Number.isFinite(x)||!Number.isFinite(z))throw new TypeError('World position must be finite.');
 if(!state.scene||!state.loader)throw new Error('Configure world streaming with a scene and loader first.');
 const manifest=await getManifest(),regions=manifest.regions;
 const desired=regions.filter(region=>distanceToRegion(x,z,region)<=state.loadRadius);
 await Promise.allSettled(desired.map(region=>loadRegion(region)));
 for(const region of regions)if(distanceToRegion(x,z,region)>state.retainRadius)unloadRegion(region.id);
 return {loaded:[...state.loaded.keys()],pending:[...state.pending.keys()]};
}
function dispose(){state.disposed=true;for(const id of [...state.loaded.keys()])unloadRegion(id);state.pending.clear();state.scene=null;state.loader=null}
const api=Object.freeze({configure,updatePosition,loadRegion(id){return getManifest().then(m=>{const r=m.regions.find(x=>x.id===id);if(!r)throw new Error('Unknown region');return loadRegion(r)})},unloadRegion,dispose,getStats:()=>({loaded:[...state.loaded.keys()],pending:[...state.pending.keys()]})});
Object.defineProperty(window,'THIEN_MENH_WORLD_STREAM',{value:api,writable:false,configurable:false});
})();
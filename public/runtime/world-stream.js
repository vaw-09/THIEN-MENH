(()=>{'use strict';
const state={manifest:null,scene:null,loader:null,renderer:null,loaded:new Map(),pending:new Map(),queue:[],activeLoads:0,maxConcurrentLoads:2,loadRadius:52,retainRadius:112,disposed:false};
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
function applyTextureBudget(root){
 const max=state.renderer?.capabilities?.getMaxAnisotropy?.()||1,anisotropy=Math.max(1,Math.min(4,max));
 root.traverse?.(node=>{
  const materials=Array.isArray(node.material)?node.material:[node.material];
  for(const material of materials)if(material)for(const value of Object.values(material))if(value?.isTexture&&value.anisotropy<anisotropy){value.anisotropy=anisotropy;value.needsUpdate=true}
 });
}
function pumpLoadQueue(){
 while(!state.disposed&&state.activeLoads<state.maxConcurrentLoads&&state.queue.length){
  const job=state.queue.shift();state.activeLoads++;
  const base=state.scene.userData?.baseUrl||origin()+'/';
  Promise.resolve().then(()=>state.loader.loadAsync(new URL(job.region.asset,base).href)).then(gltf=>{
   if(state.disposed||!state.scene){releaseObject(gltf.scene);job.resolve(null);return}
   const root=gltf.scene;
   root.userData={...(root.userData||{}),tmRegionId:job.region.id};
   // Region origins are authored in server space; translate into renderer-local space.
   root.position.x+=job.region.origin[0];root.position.z+=job.region.origin[1];
   applyTextureBudget(root);state.scene.add(root);state.loaded.set(job.region.id,root);
   window.dispatchEvent(new CustomEvent('tm:world-region',{detail:{type:'loaded',regionId:job.region.id}}));
   job.resolve(root);
  }).catch(job.reject).finally(()=>{
   state.pending.delete(job.region.id);state.activeLoads=Math.max(0,state.activeLoads-1);pumpLoadQueue();
  });
 }
}
function loadRegion(region){
 if(state.loaded.has(region.id))return Promise.resolve(state.loaded.get(region.id));
 if(state.pending.has(region.id))return state.pending.get(region.id);
 const task=new Promise((resolve,reject)=>state.queue.push({region,resolve,reject}));
 state.pending.set(region.id,task);pumpLoadQueue();return task;
}
function unloadRegion(id){
 const root=state.loaded.get(id);if(!root)return;
 state.scene.remove(root);releaseObject(root);state.loaded.delete(id);
 window.dispatchEvent(new CustomEvent('tm:world-region',{detail:{type:'unloaded',regionId:id}}));
}
async function configure({scene,loader,renderer,loadRadius=52,retainRadius=112,maxConcurrentLoads=2}={}){
 if(!scene||typeof scene.add!=='function'||!loader||typeof loader.loadAsync!=='function')throw new TypeError('Pass a Three.js scene and a GLTFLoader-compatible loader.');
 state.scene=scene;state.loader=loader;state.renderer=renderer||null;state.maxConcurrentLoads=Math.max(1,Math.min(4,Math.floor(maxConcurrentLoads)||2));state.loadRadius=Math.max(16,Math.min(256,loadRadius));state.retainRadius=Math.max(state.loadRadius,Math.min(512,retainRadius));state.disposed=false;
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
function dispose(){state.disposed=true;for(const job of state.queue.splice(0)){state.pending.delete(job.region.id);job.resolve(null)}for(const id of [...state.loaded.keys()])unloadRegion(id);state.pending.clear();state.scene=null;state.loader=null;state.renderer=null}
const api=Object.freeze({configure,updatePosition,loadRegion(id){return getManifest().then(m=>{const r=m.regions.find(x=>x.id===id);if(!r)throw new Error('Unknown region');return loadRegion(r)})},unloadRegion,dispose,getStats:()=>({loaded:[...state.loaded.keys()],pending:[...state.pending.keys()],queued:state.queue.length,activeLoads:state.activeLoads,maxConcurrentLoads:state.maxConcurrentLoads})});
Object.defineProperty(window,'THIEN_MENH_WORLD_STREAM',{value:api,writable:false,configurable:false});
})();
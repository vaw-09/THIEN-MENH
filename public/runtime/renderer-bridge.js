(()=>{'use strict';
const state={renderer:null,streamReady:false,lastMoveAt:0,lastWorldAt:0,lastSnapshotAt:0,lastFrame:0,heroMixer:null,heroActions:new Map(),heroAction:null,creatureMixers:new Set(),remotes:new Map(),unsubscribe:null,streamPromise:null,disposed:false,lastSentInput:{x:0,z:0,sprint:false}};
const GAME_OFFSET=16;
const animationPatterns={
 idle:/idle|stand|breath|rest/i,
 walk:/walk|locomotion|move/i,
 run:/run|sprint/i,
 attack:/attack|combo|slash|sword/i,
 skill:/skill|cast|spell|magic/i,
 dodge:/dodge|roll|evade|dash/i,
 hit:/hit|damage|hurt/i,
 death:/death|die|dead/i,
 parry:/parry|block|guard/i,
};
function chooseClip(clips,stateName){
 const pattern=animationPatterns[stateName]||animationPatterns.idle;
 return clips.find(clip=>pattern.test(clip.name))||clips.find(clip=>animationPatterns.idle.test(clip.name))||clips[0]||null;
}
function makeMixer(root,clips){
 if(!root||!Array.isArray(clips)||!clips.length)return null;
 const mixer=new state.renderer.THREE.AnimationMixer(root),actions=new Map();
 for(const clip of clips)actions.set(clip.name,mixer.clipAction(clip));
 return {mixer,actions,clips,current:null,stateName:null,play(name,fade=.18,oneShot=false){
   const clip=chooseClip(this.clips,name);if(!clip)return;
   const next=this.actions.get(clip.name);if(!next)return;
   if(this.current===next)return;
   next.reset();if(oneShot){next.setLoop(state.renderer.THREE.LoopOnce,1);next.clampWhenFinished=true}else{next.setLoop(state.renderer.THREE.LoopRepeat,Infinity);next.clampWhenFinished=false}next.fadeIn(fade).play();
   if(this.current)this.current.fadeOut(fade);
   this.current=next;this.stateName=name;return clip.duration;
 }};
}
function setHeroAnimation(name){
 const c=state.heroMixer;if(!c)return;c.play(name,name==='attack'||name==='skill'||name==='dodge'?.08:.2);
}
function bindRemoteAnimation(remote){
 if(!state.heroMixer?.clips?.length||remote.controller)return;
 remote.controller=makeMixer(remote.root,state.heroMixer.clips);
 if(remote.controller)remote.controller.play(remote.animationState||'idle',0);
}
function ensureRemote(player){
 const api=state.renderer;
 if(!api||!player?.characterId||player.self)return null;
 let remote=state.remotes.get(player.characterId);
 if(!remote){
  const root=api.createRemoteAvatar?.()||api.player.clone(true);root.name='REMOTE_'+String(player.characterId).slice(0,8);
  root.traverse(node=>{if(node.isMesh){node.castShadow=false;node.receiveShadow=true;if(node.material?.clone){node.material=node.material.clone();if(node.material.color)node.material.color.lerp(new api.THREE.Color(0x9ec9c4),.12)}}});
  api.scene.add(root);
  remote={root,lastSeen:performance.now(),target:new api.THREE.Vector3()};state.remotes.set(player.characterId,remote);
 }
 remote.lastSeen=performance.now();remote.target.set(player.x-GAME_OFFSET,0,player.z-GAME_OFFSET);
 return remote;
}
function applySnapshot(packet){
 const api=state.renderer;if(!api||!Array.isArray(packet.players))return;
 const seen=new Set();
 for(const p of packet.players){
  if(p.self){
   const x=p.x-GAME_OFFSET,z=p.z-GAME_OFFSET;
   api.reconcilePosition(x,z);
   continue;
  }
  seen.add(p.characterId);ensureRemote(p);
 }
 for(const [id,remote] of state.remotes){
  if(!seen.has(id)){api.scene.remove(remote.root);remote.root.traverse(node=>{if(node.geometry)node.geometry.dispose?.();const materials=Array.isArray(node.material)?node.material:[node.material];for(const material of materials){if(!material)continue;for(const value of Object.values(material)){if(value?.isTexture)value.dispose?.()}material.dispose?.()}});state.remotes.delete(id)}
 }
 state.lastSnapshotAt=performance.now();
}
function attach(api){
 if(!api||state.renderer===api)return;
 state.renderer=api;
 const quality=window.THIEN_MENH_QUALITY?.getProfile?.();
 if(quality)api.applyQuality?.(quality);
 const stream=window.THIEN_MENH_WORLD_STREAM;
 if(stream){
  state.streamPromise=stream.configure({scene:api.scene,loader:api.gltfLoader,renderer:api.renderer,loadRadius:37,retainRadius:58,maxConcurrentLoads:2})
   .then(()=>{state.streamReady=true;return stream.updatePosition(api.getPosition().x+GAME_OFFSET,api.getPosition().z+GAME_OFFSET)})
   .catch(error=>{console.warn('World streaming not ready:',error);state.streamReady=false});
 }
 const mmo=window.THIEN_MENH_MMO;
 if(mmo){
  state.unsubscribe=mmo.subscribe(event=>{
   if(event.type==='snapshot')applySnapshot(event.payload);
    if(event.type==='combat_emote'){const packet=event.payload||{},remote=state.remotes.get(packet.characterId);if(remote?.controller){const duration=remote.controller.play(packet.action,.06,true)||.5;remote.actionUntil=performance.now()+Math.min(3,Math.max(.2,duration))*1000}}
   if(event.type==='open')window.dispatchEvent(new CustomEvent('tm:multiplayer-ready'));
  });
  if(!mmo.getStatus||mmo.getStatus()==='idle')mmo.connect();
 }
}
function animationFrame(now){
 if(state.disposed)return;
 requestAnimationFrame(animationFrame);
 const api=state.renderer;if(!api)return;
 const dt=state.lastFrame?Math.min(.05,(now-state.lastFrame)/1000):0;state.lastFrame=now;
 if(state.heroMixer)state.heroMixer.mixer.update(dt);
 for(const controller of state.creatureMixers)controller.mixer.update(dt);
 for(const remote of state.remotes.values()){
  remote.root.position.lerp(remote.target,1-Math.pow(.001,dt||.016));
  remote.root.rotation.y=api.player.rotation.y;
 }
 const mmo=window.THIEN_MENH_MMO;
 if(mmo&&now-state.lastMoveAt>=50){
  const input=api.getMovement();
  const changed=Math.abs(input.x-state.lastSentInput.x)>.015||Math.abs(input.z-state.lastSentInput.z)>.015||Boolean(input.sprint)!==state.lastSentInput.sprint;
  const moving=Math.hypot(input.x,input.z)>.01;
  // Send movement at the 20 Hz server tick only while moving or when input changes.
  // This improves control responsiveness while avoiding needless idle packets.
  if(moving||changed){
   mmo.move(input.x,input.z,input.sprint);
   state.lastSentInput={x:input.x,z:input.z,sprint:Boolean(input.sprint)};
   state.lastMoveAt=now;
  }
 }
 if(state.streamReady&&now-state.lastWorldAt>=350){
  const p=api.getPosition();
  window.THIEN_MENH_WORLD_STREAM.updatePosition(p.x+GAME_OFFSET,p.z+GAME_OFFSET).catch(error=>console.warn('Region stream update failed:',error));
  state.lastWorldAt=now;
 }
 if(state.heroMixer){
  const input=api.getMovement();
  const desired=api.getCombatState()|| (Math.hypot(input.x,input.z)>.06?(input.sprint?'run':'walk'):'idle');
  setHeroAnimation(desired);
 }
}
window.addEventListener('tm:renderer-ready',event=>attach(event.detail),{once:true});
window.addEventListener('tm:hero-asset-ready',event=>{
 const detail=event.detail||{};
 if(!state.renderer||!detail.rigged)return;
 state.heroMixer=makeMixer(detail.root,detail.animations||[]);
 if(state.heroMixer){state.heroMixer.play('idle',0);setHeroAnimation('idle')}
});
window.addEventListener('tm:creature-asset-ready',event=>{
 const detail=event.detail||{};
 if(!state.renderer||!detail.animations?.length)return;
 const controller=makeMixer(detail.root,detail.animations);
 if(controller){controller.play('idle',0);state.creatureMixers.add(controller)}
});
window.addEventListener('tm:boss-asset-ready',event=>{
 const detail=event.detail||{};
 if(!state.renderer||!detail.animations?.length)return;
 const controller=makeMixer(detail.root,detail.animations);
 if(controller){controller.play('idle',0);state.creatureMixers.add(controller)}
});
window.addEventListener('tm:combat-animation',event=>setHeroAnimation(event.detail?.state||'attack'));
window.addEventListener('tm:combat-confirmed',event=>{const detail=event.detail||{};if(detail.state)setHeroAnimation(detail.state);const damage=Number(detail.combatEvent?.damage||detail.enemyAction?.damage||0);if(!damage&&!detail.combatEvent)return;let label=document.getElementById('tm-combat-feedback');if(!label){label=document.createElement('div');label.id='tm-combat-feedback';label.setAttribute('aria-live','polite');label.style.cssText='position:fixed;left:50%;top:22%;transform:translateX(-50%);z-index:2147483001;padding:8px 14px;border:1px solid #c9a45f;border-radius:999px;background:#071622e8;color:#f6dc9f;font:700 13px system-ui,sans-serif;pointer-events:none;text-shadow:0 1px 8px #000';document.body.append(label)}label.textContent=damage>0?'−'+damage+' HP · MÁY CHỦ XÁC NHẬN':detail.combatEvent?.type==='boss_phase'?'BOSS CHUYỂN GIAI ĐOẠN':'ĐÃ ĐỠ ĐÒN';});
window.addEventListener('tm:qualitychange',event=>state.renderer?.applyQuality?.(event.detail));
window.addEventListener('pagehide',()=>{
 state.disposed=true;if(state.unsubscribe)state.unsubscribe();
 window.THIEN_MENH_WORLD_STREAM?.dispose?.();
},{once:true});
requestAnimationFrame(animationFrame);
})();
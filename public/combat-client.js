/* THIÊN MỆNH combat transport bridge.
 * The browser sends player intent only. The server owns all combat outcomes.
 * Session cookies are HttpOnly; CSRF is fetched on demand and kept in memory.
 */
(()=>{
  'use strict';
  const listeners=new Set(),sequences=new Map();
  let csrfToken=null,csrfPromise=null;
  const emit=(type,payload)=>{for(const fn of listeners){try{fn({type,payload})}catch(error){console.error(error)}}};
  async function csrf(){
    if(csrfToken)return csrfToken;
    if(!csrfPromise)csrfPromise=fetch('/api/auth/csrf',{credentials:'same-origin',cache:'no-store'}).then(async r=>{
      const data=await r.json().catch(()=>({}));
      if(!r.ok)throw new Error(data.error||'Bạn cần đăng nhập để chiến đấu.');
      csrfToken=data.csrfToken;return csrfToken;
    }).finally(()=>{csrfPromise=null});
    return csrfPromise;
  }
  async function request(path,{method='GET',body,mutate=false}={}){
    const headers={'Accept':'application/json'};
    if(body!==undefined)headers['Content-Type']='application/json';
    if(mutate)headers['X-CSRF-Token']=await csrf();
    const response=await fetch(path,{method,headers,body:body===undefined?undefined:JSON.stringify(body),credentials:'same-origin',cache:'no-store'});
    const data=await response.json().catch(()=>({error:'Máy chủ trả về dữ liệu không hợp lệ.'}));
    if(!response.ok){
      if(response.status===401)csrfToken=null;
      if(data.encounter?.id)sequences.set(data.encounter.id,data.encounter.sequence||0);
      const error=new Error(data.error||('HTTP '+response.status));error.status=response.status;error.data=data;throw error;
    }
    return data;
  }
  async function start(characterId,enemyId){
    const data=await request('/api/game/encounters',{method:'POST',mutate:true,body:{characterId,enemyId}});
    sequences.set(data.encounter.id,data.encounter.sequence||0);emit('encounter:start',data.encounter);return data;
  }
  async function get(encounterId){
    const data=await request('/api/game/encounters/'+encodeURIComponent(encounterId));
    sequences.set(encounterId,data.encounter.sequence||0);emit('encounter:state',data.encounter);return data;
  }
  async function act(encounterId,action){
    if(!action||typeof action!=='object'||Array.isArray(action))throw new TypeError('Combat action must be an object.');
    const sequence=(sequences.get(encounterId)||0)+1;
    const data=await request('/api/game/encounters/'+encodeURIComponent(encounterId)+'/action',{method:'POST',mutate:true,body:{...action,sequence}});
    sequences.set(encounterId,data.encounter.sequence);
    emit('encounter:action',data);if(data.drop)emit('loot:drop',data.drop);
    if(data.encounter.status!=='active')emit('encounter:end',data.encounter);
    return data;
  }
  async function claimLoot(dropId,characterId){
    const data=await request('/api/game/loot/'+encodeURIComponent(dropId)+'/claim',{method:'POST',mutate:true,body:{characterId}});
    emit('loot:claimed',data);return data;
  }
  const api=Object.freeze({
    startEncounter:start,getEncounter:get,act,
    move:(id,x,z,durationMs=150)=>act(id,{type:'move',x,z,durationMs}),
    attack:id=>act(id,{type:'attack'}),
    skill:(id,skillId)=>act(id,{type:'skill',skillId}),
    dodge:id=>act(id,{type:'dodge'}),
    parry:id=>act(id,{type:'parry'}),
    claimLoot,
    getState:characterId=>request('/api/game/state?characterId='+encodeURIComponent(characterId)),
    getMe:()=>request('/api/auth/me'),
    subscribe(fn){if(typeof fn!=='function')throw new TypeError('Listener must be a function.');listeners.add(fn);return()=>listeners.delete(fn)},
    clearSessionCache(){csrfToken=null;sequences.clear()}
  });
  Object.defineProperty(window,'THIEN_MENH_COMBAT',{value:api,writable:false,configurable:false});
  if('serviceWorker'in navigator&&location.protocol==='https:'){
    window.addEventListener('load',()=>navigator.serviceWorker.register('/sw.js',{scope:'/'}).catch(e=>console.warn('PWA cache unavailable',e)),{once:true});
  }
})();

/* THIÊN MỆNH combat transport bridge.
 * The browser sends player intent only. The server owns all combat outcomes.
 * Session cookies are HttpOnly; CSRF is fetched on demand and kept in memory.
 */
(()=>{
  'use strict';
  const listeners=new Set(),sequences=new Map();
  const API_BASE=String(window.THIEN_MENH_CONFIG?.apiBaseUrl||'').replace(/\/+$/,'');
  const apiUrl=path=>API_BASE?new URL(path,API_BASE+'/').href:path;
  const apiCredentials=API_BASE&&new URL(API_BASE).origin!==location.origin?'omit':'same-origin';
  const accessToken=()=>window.THIEN_MENH_AUTH?.getAccessToken?.()||'';
  let csrfToken=null,csrfPromise=null;
  const emit=(type,payload)=>{const detail={type,payload};for(const fn of listeners){try{fn(detail)}catch(error){console.error(error)}}window.dispatchEvent(new CustomEvent('tm:combat',{detail}))};
  async function csrf(){
    if(accessToken())return null;
    if(csrfToken)return csrfToken;
    if(!csrfPromise)csrfPromise=fetch(apiUrl('/api/auth/csrf'),{credentials:apiCredentials,cache:'no-store'}).then(async r=>{
      const data=await r.json().catch(()=>({}));
      if(!r.ok)throw new Error(data.error||'Bạn cần đăng nhập để chiến đấu.');
      csrfToken=data.csrfToken;return csrfToken;
    }).finally(()=>{csrfPromise=null});
    return csrfPromise;
  }
  async function request(path,{method='GET',body,mutate=false}={}){
    const headers={'Accept':'application/json'};
    if(body!==undefined)headers['Content-Type']='application/json';
    const bearer=accessToken();
    if(bearer)headers.Authorization='Bearer '+bearer;
    else if(mutate)headers['X-CSRF-Token']=await csrf();
    const response=await fetch(apiUrl(path),{method,headers,body:body===undefined?undefined:JSON.stringify(body),credentials:apiCredentials,cache:'no-store'});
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
    getCharacters:()=>request('/api/characters'),
    getMe:()=>request('/api/auth/me'),
    subscribe(fn){if(typeof fn!=='function')throw new TypeError('Listener must be a function.');listeners.add(fn);return()=>listeners.delete(fn)},
    clearSessionCache(){csrfToken=null;sequences.clear()}
  });

function mountPanel(){
 if(document.getElementById('tm-combat-host'))return;
 const host=document.createElement('div');host.id='tm-combat-host';
 const shadow=host.attachShadow({mode:'closed'});shadow.innerHTML="<style>\n:host{all:initial;font-family:system-ui,sans-serif;color:#ead9b1}*{box-sizing:border-box}\n.launcher{position:fixed;right:18px;bottom:18px;z-index:2147483000;width:54px;height:54px;border:1px solid #c8a45c;border-radius:50%;background:#0a1c29;color:#ecd49c;font-size:24px;box-shadow:0 8px 28px #0009;cursor:pointer}\n.panel{position:fixed;right:16px;bottom:82px;z-index:2147483000;width:min(360px,calc(100vw - 32px));max-height:min(72vh,620px);overflow:auto;padding:16px;border:1px solid #54716d;border-radius:18px;background:linear-gradient(150deg,#102d38,#071522 72%);box-shadow:0 18px 60px #000c}\n[hidden]{display:none!important}h3{margin:0 0 10px;color:#ecd49c;font-size:16px;letter-spacing:.08em}\np{margin:8px 0;color:#c7d7d7;font-size:12px;line-height:1.5}label{display:block;margin:10px 0 4px;color:#a8c0c0;font-size:11px}\nselect,button{font:inherit}select{width:100%;padding:10px;border:1px solid #39575d;border-radius:9px;background:#0b202b;color:#f2e6c9}\n.actions{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:12px}\n.actions button,.row button{padding:10px;border:1px solid #55746e;border-radius:9px;background:#143c40;color:#f3e6c8;cursor:pointer}\nbutton:disabled{opacity:.45;cursor:not-allowed}.primary{width:100%;margin-top:12px;background:#80683b!important;border-color:#c8a45c!important}\n.row{display:flex;gap:8px;margin-top:10px}.row button{flex:1}.stats{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px}\n.stat{padding:9px;border:1px solid #29464e;border-radius:9px;background:#0a1c29;font-size:12px}.stat b{display:block;color:#ecd49c;font-size:14px;margin-top:3px}\n#status{min-height:34px;padding:9px;border-radius:8px;background:#081822;color:#bed1cf;font-size:12px;white-space:pre-wrap}\n.close{float:right;background:transparent!important;border:0!important;color:#b9d8e8!important;padding:0 4px!important}.note{font-size:10px;color:#78949f}\n</style>\n<button class=\"launcher\" id=\"open\" aria-label=\"Mở bảng chiến đấu\" title=\"Chiến đấu\">⚔</button>\n<section class=\"panel\" id=\"panel\" hidden>\n<button class=\"close\" id=\"close\" aria-label=\"Đóng\">✕</button><h3>THIÊN MỆNH · CHIẾN ĐẤU</h3>\n<div id=\"status\" role=\"status\" aria-live=\"polite\">Đăng nhập để kết nối chiến đấu.</div>\n<label for=\"character\">Nhân vật</label><select id=\"character\"><option value=\"\">Đang tải nhân vật…</option></select>\n<label for=\"enemy\">Yêu thú</label><select id=\"enemy\">\n<option value=\"wolf\">Huyền Lang</option><option value=\"wolf_king\">Lang Vương</option><option value=\"moclin\">Mộc Linh</option><option value=\"turtle\">Thiết Giáp Quy</option><option value=\"fox\">U Minh Hồ</option><option value=\"snake\">Phi Thiên Xà</option><option value=\"dragon\">Cửu U Ma Long</option></select>\n<button class=\"primary\" id=\"start\">Bắt đầu giao chiến</button>\n<div class=\"stats\"><div class=\"stat\">Sinh lực<b id=\"php\">—</b></div><div class=\"stat\">Linh lực<b id=\"pqi\">—</b></div><div class=\"stat\">Yêu thú<b id=\"ename\">—</b></div><div class=\"stat\">HP yêu thú<b id=\"ehp\">—</b></div></div>\n<div class=\"actions\"><button id=\"attack\" disabled>⚔ Đánh thường</button><button id=\"skill\" disabled>✦ Kiếm kỹ</button><button id=\"dodge\" disabled>↗ Né tránh</button><button id=\"parry\" disabled>◈ Đỡ đòn</button></div>\n<div class=\"row\"><button id=\"claim\" disabled>Nhặt vật phẩm</button><button id=\"refresh\">Làm mới</button></div>\n<p class=\"note\">Sát thương, hồi chiêu, XP và loot do máy chủ quyết định. Kết quả được đồng bộ với animation và phản hồi chiến đấu trong thế giới 3D.</p>\n</section>";
 document.body.append(host);
 const $=id=>shadow.getElementById(id),state={encounter:null,drop:null,character:null};
 const status=msg=>{$('status').textContent=msg};
 function render(data){
  const e=data.encounter||data;state.encounter=e;window.dispatchEvent(new CustomEvent('tm:combat-state',{detail:e}));
  $('php').textContent=e.player?e.player.hp+'/'+e.player.maxHp:'—';
  $('pqi').textContent=e.player?e.player.qi+'/'+e.player.maxQi:'—';
  $('ename').textContent=e.enemy?.name||'—';$('ehp').textContent=e.enemy?e.enemy.hp+'/'+e.enemy.maxHp:'—';
  for(const id of ['attack','skill','dodge','parry'])$(id).disabled=e.status!=='active';
  if(e.status!=='active')status(e.status==='victory'?'Chiến thắng! Máy chủ đã xác nhận.':e.status==='defeat'?'Bạn đã bại trận.':'Giao chiến đã kết thúc.');
 }
 async function loadCharacters(){
  try{
   const data=await api.getCharacters(),items=data.characters||[];$('character').replaceChildren();
   for(const c of items){const o=document.createElement('option');o.value=c.id;o.textContent=c.name||'Tu sĩ';$('character').append(o)}
   if(!items.length){const o=document.createElement('option');o.value='';o.textContent='Chưa có nhân vật';$('character').append(o);status('Hãy tạo nhân vật trong game trước khi chiến đấu.')}
   else{$('character').value=items[0].id;status('Đã kết nối tài khoản. Chọn yêu thú để bắt đầu.')}
  }catch(error){$('character').replaceChildren();const o=document.createElement('option');o.value='';o.textContent='Cần đăng nhập';$('character').append(o);status(error.message)}
 }
 const setBusy=value=>{for(const id of ['start','attack','skill','dodge','parry','claim','refresh'])$(id).disabled=value||(['attack','skill','dodge','parry'].includes(id)&&state.encounter?.status!=='active')||(id==='claim'&&!state.drop)};
 $('open').addEventListener('click',()=>{$('panel').hidden=!$('panel').hidden;if(!$('panel').hidden)loadCharacters()});
 $('close').addEventListener('click',()=>{$('panel').hidden=true});
 $('refresh').addEventListener('click',loadCharacters);
 $('start').addEventListener('click',async()=>{
  const cid=$('character').value;if(!cid){status('Chọn nhân vật hợp lệ.');return}setBusy(true);
  try{const data=await api.startEncounter(cid,$('enemy').value);state.character=cid;state.drop=null;render(data);status('Giao chiến bắt đầu. Hãy chọn hành động.')}
  catch(error){status(error.message)}finally{setBusy(false)}
 });
 async function action(fn,animationState){
  if(!state.encounter||state.encounter.status!=='active')return;setBusy(true);
  try{const data=await fn(state.encounter.id);render(data);if(animationState){window.dispatchEvent(new CustomEvent('tm:combat-animation',{detail:{state:animationState}}));window.dispatchEvent(new CustomEvent('tm:combat-confirmed',{detail:{state:animationState,combatEvent:data.combatEvent,enemyAction:data.enemyAction,encounter:data.encounter}}));window.THIEN_MENH_MMO?.combatEmote?.(animationState)}
   if(data.combatEvent)status('Máy chủ: '+data.combatEvent.type+(data.combatEvent.damage?' · '+data.combatEvent.damage+' sát thương':''));
   if(data.enemyAction)status('Đối thủ: '+data.enemyAction.type+(data.enemyAction.damage?' · '+data.enemyAction.damage+' sát thương':''));
   if(data.drop){state.drop=data.drop;$('claim').disabled=false;status('Nhận được vật phẩm! Hãy nhấn Nhặt vật phẩm.')}
  }catch(error){if(error.data?.encounter)render(error.data);status(error.message)}finally{setBusy(false)}
 }
 $('attack').addEventListener('click',()=>action(id=>api.attack(id),'attack'));
 $('skill').addEventListener('click',()=>action(id=>api.skill(id,'sword_formation'),'skill'));
 $('dodge').addEventListener('click',()=>action(id=>api.dodge(id),'dodge'));
 $('parry').addEventListener('click',()=>action(id=>api.parry(id),'parry'));
 $('claim').addEventListener('click',async()=>{
  if(!state.drop||!state.character)return;setBusy(true);
  try{const result=await api.claimLoot(state.drop.id,state.character);state.drop=null;status('Đã nhặt: '+(result.item?.name||result.item?.id||'vật phẩm')+'.')}
  catch(error){status(error.message)}finally{setBusy(false)}
 });
 api.subscribe(event=>{if(event.type==='encounter:end')render(event.payload)});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mountPanel,{once:true});else mountPanel();
  Object.defineProperty(window,'THIEN_MENH_COMBAT',{value:api,writable:false,configurable:false});
  if('serviceWorker'in navigator&&location.protocol==='https:'){
    window.addEventListener('load',()=>navigator.serviceWorker.register('/sw.js',{scope:'/'}).catch(e=>console.warn('PWA cache unavailable',e)),{once:true});
  }
})();

(()=>{'use strict';
const selected=window.THIEN_MENH_SELECTED_CHARACTER_ID||'';
const state={status:'idle',socket:null,retry:0,sequence:0,stopped:false,lastSnapshot:null,nearbyCount:0,latencyMs:null,pingTimer:null,pingToken:0,pendingPing:null,reconnectTimer:null};
const listeners=new Set();
function emit(type,payload){const detail={type,payload};for(const fn of listeners){try{fn(detail)}catch(error){console.error(error)}}window.dispatchEvent(new CustomEvent('tm:mmo',{detail}))}
function endpoint(){
 const configured=window.THIEN_MENH_CONFIG?.simulationUrl;
 if(configured)return configured;
 const scheme=location.protocol==='https:'?'wss:':'ws:';
 if(location.protocol==='https:')return scheme+'//'+location.host+'/ws';
 return scheme+'//'+location.hostname+':8790/ws';
}
function setStatus(value){state.status=value;const el=document.getElementById('tm-mmo-status');if(el)el.textContent=value;emit('status',value)}
function connectedStatus(){
 const nearby=state.nearbyCount+' đạo hữu lân cận';
 const latency=state.latencyMs===null?'đang đo ping…':'ping '+Math.round(state.latencyMs)+' ms';
 setStatus('Đã kết nối · '+nearby+' · '+latency);
}
function stopPing(){
 if(state.pingTimer!==null)clearInterval(state.pingTimer);
 state.pingTimer=null;
 state.pendingPing=null;
}
function sendPing(ws){
 if(ws!==state.socket||ws.readyState!==WebSocket.OPEN)return;
 const now=performance.now();
 if(state.pendingPing&&now-state.pendingPing.sentAt<5000)return;
 const token=++state.pingToken;
 state.pendingPing={token,sentAt:now};
 ws.send(JSON.stringify({type:'ping',clientTime:token}));
}
function startPing(ws){
 stopPing();
 state.latencyMs=null;
 sendPing(ws);
 state.pingTimer=setInterval(()=>sendPing(ws),2500);
}
function connect(){
 if(state.stopped||!selected||state.socket)return;
 let url;try{url=new URL(endpoint());url.searchParams.set('characterId',selected)}catch{setStatus('Địa chỉ mô phỏng không hợp lệ');return}
 setStatus('Đang kết nối tiên giới…');
 let ws;
 try{
   const token=window.THIEN_MENH_AUTH?.getAccessToken?.()||'';
   // Keep bearer credentials out of the URL and access logs.
   const protocols=token?['tm-auth.v1','tm-token.'+token]:undefined;
   ws=protocols?new WebSocket(url,protocols):new WebSocket(url);
  }catch(error){setStatus('Không tạo được kết nối mô phỏng');return}
 state.socket=ws;
 ws.addEventListener('open',()=>{
  state.sequence=0;
  state.retry=0;
  state.nearbyCount=0;
  startPing(ws);
  connectedStatus();
  emit('open',{url:url.origin});
 });
 ws.addEventListener('message',event=>{
  if(typeof event.data!=='string'||event.data.length>262144)return;
  let packet;try{packet=JSON.parse(event.data)}catch{return}
  if(packet.type==='welcome')emit('welcome',packet);
  else if(packet.type==='pong'&&state.pendingPing&&packet.clientTime===state.pendingPing.token){
   const rtt=Math.max(0,performance.now()-state.pendingPing.sentAt);
   state.pendingPing=null;
   state.latencyMs=state.latencyMs===null?rtt:(state.latencyMs*.75+rtt*.25);
   connectedStatus();
   emit('latency',{rttMs:Math.round(rtt),smoothedMs:Math.round(state.latencyMs)});
  }
  else if(packet.type==='combat_emote'&&/^[0-9a-f-]{36}$/i.test(packet.characterId||'')&&['attack','skill','dodge','parry'].includes(packet.action))emit('combat_emote',packet);
  else if(packet.type==='snapshot'){
   state.lastSnapshot=packet;
   state.nearbyCount=Array.isArray(packet.players)?packet.players.filter(p=>!p.self).length:0;
   connectedStatus();
   emit('snapshot',packet);
  }
  else if(packet.type==='error')emit('error',packet);
 });
 ws.addEventListener('close',()=>{
  if(state.socket===ws)state.socket=null;
  stopPing();
  state.latencyMs=null;
  if(state.stopped)return;
  setStatus('Mất kết nối · đang thử lại');
  const delay=Math.min(15000,1000*Math.pow(2,Math.min(4,state.retry++)))+Math.floor(Math.random()*500);
  state.reconnectTimer=setTimeout(connect,delay);
 });
 ws.addEventListener('error',()=>setStatus('Kết nối mô phỏng lỗi'));
}
function move(x,z,sprint=false){
 if(!Number.isFinite(x)||!Number.isFinite(z)||Math.abs(x)>1||Math.abs(z)>1)throw new TypeError('Movement input must be in [-1,1].');
 if(state.socket?.readyState!==WebSocket.OPEN)return false;
 state.socket.send(JSON.stringify({type:'move',sequence:++state.sequence,x,z,sprint:Boolean(sprint)}));return true
}
function combatEmote(action){if(!['attack','skill','dodge','parry'].includes(action))throw new TypeError('Unknown combat emote.');if(state.socket?.readyState!==WebSocket.OPEN)return false;state.socket.send(JSON.stringify({type:'combat_emote',action}));return true}
function teleport(regionId){if(!/^(world_thanh_van|world_van_hai|world_thuong_co|world_u_minh|world_long_uyen|world_huyen_thiet|world_linh_tuyen)$/.test(regionId))throw new TypeError('Unknown world region.');if(state.socket?.readyState!==WebSocket.OPEN)return false;state.socket.send(JSON.stringify({type:'teleport',regionId}));return true}
function close(){
 state.stopped=true;
 if(state.reconnectTimer)clearTimeout(state.reconnectTimer);
 stopPing();
 if(state.socket)state.socket.close(1000,'Client closed');
 state.socket=null;
 setStatus('Đã ngắt mô phỏng');
}
const api=Object.freeze({
 connect,move,teleport,combatEmote,close,
 getStatus:()=>state.status,
 getLatencyMs:()=>state.latencyMs===null?null:Math.round(state.latencyMs),
 getSnapshot:()=>state.lastSnapshot,
 subscribe(fn){if(typeof fn!=='function')throw new TypeError('Listener must be a function');listeners.add(fn);return()=>listeners.delete(fn)}
});
Object.defineProperty(window,'THIEN_MENH_MMO',{value:api,writable:false,configurable:false});
function mountStatus(){
 if(document.getElementById('tm-mmo-status'))return;
 const el=document.createElement('div');el.id='tm-mmo-status';el.setAttribute('role','status');el.setAttribute('aria-live','polite');
 el.style.cssText='position:fixed;left:12px;top:max(12px,env(safe-area-inset-top));z-index:2147483000;padding:7px 10px;border:1px solid #57716b;border-radius:999px;background:#071522df;color:#c7d7d7;font:11px system-ui,sans-serif;pointer-events:none;backdrop-filter:blur(8px)';
 document.body.append(el);el.textContent='Đang chuẩn bị kết nối…';
 if(selected)connect();else setStatus('Chưa chọn nhân vật');
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mountStatus,{once:true});else mountStatus();
window.addEventListener('pagehide',()=>{
 state.stopped=true;
 if(state.reconnectTimer)clearTimeout(state.reconnectTimer);
 stopPing();
 if(state.socket)state.socket.close(1000,'Page hidden');
},{once:true});
})();
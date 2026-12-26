(()=>{'use strict';
const $=id=>document.getElementById(id),state={mode:'login',user:null,csrf:null,accessToken:null,characters:[],selected:null,beta:null,busy:false};
const CONFIG=window.THIEN_MENH_CONFIG||{};
const API_BASE=String(CONFIG.apiBaseUrl||'').replace(/\/+$/,'');
const WEBSITE_ORIGIN=String(CONFIG.websiteOrigin||'');
const REMOTE_SITE=Boolean(WEBSITE_ORIGIN&&location.origin===WEBSITE_ORIGIN);
const CROSS_ORIGIN_API=Boolean(API_BASE&&new URL(API_BASE).origin!==location.origin);
const apiUrl=path=>API_BASE?new URL(path,API_BASE+'/').href:path;
const apiCredentials=CROSS_ORIGIN_API?'omit':'same-origin';
window.THIEN_MENH_AUTH=Object.freeze({getAccessToken:()=>state.accessToken});
const note=(id,msg,kind='')=>{const e=$(id);if(e){e.textContent=msg;e.className='form-note'+(kind?' '+kind:'')}};
function base64url(bytes){let value='';for(const byte of bytes)value+=String.fromCharCode(byte);return btoa(value).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')}
async function beginRemoteAuth(mode='login'){
 if(!API_BASE){note('auth-note','Máy chủ game chưa được cấu hình. Cần HTTPS API endpoint để tiếp tục.','error');return}
 const verifierBytes=crypto.getRandomValues(new Uint8Array(32));
 const stateBytes=crypto.getRandomValues(new Uint8Array(32));
 const verifier=base64url(verifierBytes),bridgeState=base64url(stateBytes);
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier));
 const challenge=base64url(new Uint8Array(digest));
 sessionStorage.setItem('tm.bridge.verifier',verifier);
 sessionStorage.setItem('tm.bridge.state',bridgeState);
 const query=new URLSearchParams({redirect_uri:location.origin,state:bridgeState,code_challenge:challenge,mode:mode==='register'?'register':'login'});
 location.replace(API_BASE+'/auth/bridge?'+query.toString());
}
async function bootstrapRemoteAuth(){
 if(!REMOTE_SITE)return true;
 if(!API_BASE){$('beta-count').textContent='MÁY CHỦ CHƯA CẤU HÌNH';$('server-dot').style.background='#d68d74';$('server-label').textContent='CHƯA KẾT NỐI';showAuth('Website đã sẵn sàng, nhưng máy chủ game HTTPS chưa được cấu hình.');$('auth-submit').disabled=true;return false}
 const params=new URLSearchParams(location.hash.startsWith('#')?location.hash.slice(1):'');
 const code=params.get('tm_auth_code'),returnedState=params.get('tm_state');
 if(!code){await beginRemoteAuth('login');return false}
 history.replaceState(null,document.title,location.pathname+location.search);
 const expectedState=sessionStorage.getItem('tm.bridge.state'),verifier=sessionStorage.getItem('tm.bridge.verifier');
 sessionStorage.removeItem('tm.bridge.state');sessionStorage.removeItem('tm.bridge.verifier');
 if(!expectedState||!verifier||returnedState!==expectedState)throw new Error('Xác thực website không khớp. Hãy đăng nhập lại.');
 const response=await fetch(apiUrl('/api/auth/bridge/exchange'),{
  method:'POST',headers:{Accept:'application/json','Content-Type':'application/json'},
  credentials:'omit',cache:'no-store',body:JSON.stringify({code,verifier})
 });
 const data=await response.json().catch(()=>({}));
 if(!response.ok)throw new Error(data.error||'Không đổi được mã xác thực. Hãy đăng nhập lại.');
 state.accessToken=data.accessToken;state.user=data.user;return true;
}
async function request(path,o={}){
 const h={Accept:'application/json'};
 if(o.body!==undefined)h['Content-Type']='application/json';
 if(CROSS_ORIGIN_API&&state.accessToken)h.Authorization='Bearer '+state.accessToken;
 if(o.mutate&&!state.accessToken){if(!state.csrf)await getCsrf();h['X-CSRF-Token']=state.csrf}
 const r=await fetch(apiUrl(path),{method:o.method||'GET',headers:h,body:o.body===undefined?undefined:JSON.stringify(o.body),credentials:apiCredentials,cache:'no-store'});
 const d=await r.json().catch(()=>({error:'Dữ liệu máy chủ không hợp lệ.'}));
 if(!r.ok){if(r.status===401){state.csrf=null;if(CROSS_ORIGIN_API)state.accessToken=null}const e=new Error(d.error||('HTTP '+r.status));e.status=r.status;e.data=d;throw e}return d
}
async function getCsrf(){if(state.accessToken)return null;if(state.csrf)return state.csrf;state.csrf=(await request('/api/auth/csrf')).csrfToken;return state.csrf}
function busy(v){state.busy=v;['auth-submit','enter-game','create-character','logout','refresh-lobby'].forEach(id=>{const e=$(id);if(e)e.disabled=v});$('auth-submit').textContent=v?'ĐANG KẾT NỐI…':(state.mode==='login'?'TIẾN NHẬP TIÊN MÔN':'KHAI MỞ TÀI KHOẢN')}
function setMode(name){state.mode=name;document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.mode===name)));$('auth-title').textContent=name==='login'?'Trở về tiên môn':'Khai mở đạo lữ';$('auth-sub').textContent=name==='login'?'Đăng nhập để tiếp tục hành trình tu luyện.':'Tạo tài khoản beta, rồi chọn chân thân.';$('confirm-wrap').classList.toggle('hidden',name!=='register');$('password').autocomplete=name==='login'?'current-password':'new-password';$('auth-submit').textContent=name==='login'?'TIẾN NHẬP TIÊN MÔN':'KHAI MỞ TÀI KHOẢN';note('auth-note',state.beta?.full&&name==='register'?'Beta đã đủ 100 tài khoản. Bạn vẫn có thể đăng nhập.':'Phiên đăng nhập được bảo vệ bằng cookie HttpOnly.',state.beta?.full&&name==='register'?'error':'')}
async function betaStatus(){try{state.beta=await request('/api/beta/status');$('beta-count').textContent=state.beta.full?'BETA ĐÃ ĐỦ SUẤT':'CÒN '+state.beta.remaining+'/'+state.beta.capacity+' SUẤT';$('server-dot').style.background='#79c6a3';$('server-label').textContent='THIÊN GIỚI TRỰC TUYẾN';const b=document.querySelector('[data-mode="register"]');b.disabled=state.beta.full;b.style.opacity=state.beta.full?'.4':'1';if(state.beta.full&&state.mode==='register')setMode('login')}catch(_){$('beta-count').textContent='MÁY CHỦ CHƯA SẴN SÀNG';$('server-dot').style.background='#d68d74';$('server-label').textContent='MẤT KẾT NỐI'}}
function showAuth(msg){$('auth-view').classList.remove('hidden');$('lobby-view').classList.add('hidden');state.user=null;state.characters=[];state.selected=null;state.csrf=null;if(msg)note('auth-note',msg,'error')}
function showLobby(){$('auth-view').classList.add('hidden');$('lobby-view').classList.remove('hidden');$('user-name').textContent=state.user?.username||'ĐẠO HỮU'}
async function loadCharacters(){const d=await request('/api/characters');state.characters=d.characters||[];const s=$('character-select');s.replaceChildren();state.characters.forEach(c=>{const o=document.createElement('option');o.value=c.id;o.textContent=c.name+' · '+(c.gender==='female'?'Kiếm tiên':'Kiếm tu');s.append(o);if(c.id===state.selected)s.value=c.id});
if(!state.characters.length){const o=document.createElement('option');o.value='';o.textContent='Chưa khai mở chân thân';s.append(o);state.selected=null;$('character-name').textContent='Chưa có nhân vật';$('character-class').textContent='HÃY KHAI MỞ CHÂN THÂN';['stat-realm','stat-xp','stat-kills'].forEach(id=>$(id).textContent='—');$('enter-game').disabled=true;$('create-panel').classList.remove('hidden');note('lobby-note','Tài khoản mới cần tạo nhân vật trước khi vào thế giới.');return}
if(!s.value)s.value=state.characters[0].id;state.selected=s.value;$('enter-game').disabled=false;$('create-panel').classList.add('hidden');await selectCharacter(state.selected)}
async function selectCharacter(id){const c=state.characters.find(x=>x.id===id);if(!c)return;state.selected=id;$('character-name').textContent=c.name;$('character-class').textContent=c.gender==='female'?'NỮ KIẾM TIÊN · NGUYỆT LY':'NAM KIẾM TU · THIÊN MỆNH';note('lobby-note','Đang đồng bộ cảnh giới và chiến tích…');
try{const d=await request('/api/game/state?characterId='+encodeURIComponent(id)),s=d.state||{};$('stat-realm').textContent='CẢNH '+(s.realm??1);$('stat-xp').textContent=Number(s.xp||0).toLocaleString('vi-VN');$('stat-kills').textContent=Number(s.kills||0).toLocaleString('vi-VN');note('lobby-note','Chân thân đã đồng bộ với máy chủ.','success')}catch(e){note('lobby-note',e.message,'error')}}
async function enterGame(){if(!state.selected)return;busy(true);note('lobby-note','Đang mở cổng thế giới và xác minh dữ liệu…');try{
const root='/game-v7/',mr=await fetch(root+'manifest.json',{cache:'no-store',credentials:'same-origin'});if(!mr.ok)throw Error('Không tải được manifest thế giới ('+mr.status+').');const m=await mr.json();
if(m.release!=='V7'||m.format!=='gzip+base64'||!Number.isInteger(m.parts)||m.parts<1||m.parts>16||!Number.isInteger(m.source_bytes)||m.source_bytes<1||m.source_bytes>8000000)throw Error('Manifest thế giới không hợp lệ.');
const pieces=await Promise.all(Array.from({length:m.parts},async(_,i)=>{const name='part-'+String(i).padStart(2,'0')+'.gz.b64',r=await fetch(root+name,{cache:'force-cache',credentials:'same-origin'});if(!r.ok)throw Error('Thiếu dữ liệu '+name);return(await r.text()).trim()}));
const encoded=pieces.join('');if(encoded.length!==m.base64_chars)throw Error('Độ dài dữ liệu thế giới không khớp.');if(typeof DecompressionStream==='undefined')throw Error('Hãy cập nhật Chrome hoặc WebView có hỗ trợ GZIP an toàn.');
const raw=atob(encoded),compressed=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)compressed[i]=raw.charCodeAt(i);if(compressed.length!==m.compressed_bytes)throw Error('Gói nén bị lỗi.');
const stream=new Blob([compressed]).stream().pipeThrough(new DecompressionStream('gzip')),bytes=new Uint8Array(await new Response(stream).arrayBuffer());if(bytes.length!==m.source_bytes)throw Error('Kích thước thế giới không chính xác.');
const digest=await crypto.subtle.digest('SHA-256',bytes),sha=Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('');if(sha!==m.sha256)throw Error('Xác minh SHA-256 thất bại.');
const rawHtml=new TextDecoder('utf-8',{fatal:true}).decode(bytes);if(!/<html[\s>]/i.test(rawHtml)||!/<body[\s>]/i.test(rawHtml))throw Error('Cấu trúc game không hợp lệ.');if(typeof window.THIEN_MENH_PATCH_V7_SOURCE!=='function')throw Error('Thiếu bộ nối renderer V7. Hãy tải lại cổng tiên môn.');let html=window.THIEN_MENH_PATCH_V7_SOURCE(rawHtml);
const nonce=document.querySelector('script[nonce]')?.nonce||'';if(!nonce)throw Error('Thiếu nonce bảo mật để nạp thế giới.');
html=html.replace(/<script\b(?![^>]*\bnonce=)/gi,'<script nonce="'+nonce+'"');
const bootstrap='<script nonce="'+nonce+'">window.THIEN_MENH_SELECTED_CHARACTER_ID='+JSON.stringify(state.selected)+'</script>';
const runtime=bootstrap+
'<script nonce="'+nonce+'" src="/runtime/quality.js"></script>'+
'<script nonce="'+nonce+'" src="/runtime/world-stream.js"></script>'+
'<script nonce="'+nonce+'" src="/runtime/renderer-bridge.js"></script>' +
'<script nonce="'+nonce+'" src="/runtime/mmo-client.js"></script>'+
'<script nonce="'+nonce+'" src="/runtime/content-hud.js"></script>';
const bridge=runtime+'<script nonce="'+nonce+'" src="/combat-client.js"></script>';
if(/<\/body\s*>/i.test(html))html=html.replace(/<\/body\s*>/i,bridge+'</body>');else html+=bridge;
document.open();document.write(html);document.close();
}catch(e){note('lobby-note',e.message,'error');busy(false)}}
function canvasScene(){const c=$('sky'),x=c?.getContext('2d',{alpha:false});if(!x)return;const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;let w=0,h=0,dpr=1,last=0,raf=0,seed=9072026;
const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296};let stars=[],embers=[];
function resize(){dpr=Math.min(devicePixelRatio||1,1.5);w=Math.max(1,innerWidth);h=Math.max(1,innerHeight);c.width=Math.floor(w*dpr);c.height=Math.floor(h*dpr);x.setTransform(dpr,0,0,dpr,0,0);stars=Array.from({length:Math.min(170,Math.floor(w*h/6500))},()=>({x:rand()*w,y:rand()*h*.7,r:.35+rand()*1.1,a:.25+rand()*.65,p:rand()*6.28}));embers=Array.from({length:Math.min(40,Math.floor(w/22))},()=>({x:rand()*w,y:h*(.5+rand()*.48),v:.12+rand()*.38,r:.6+rand()*1.7,a:.2+rand()*.45,p:rand()*6.28}))}
function mountain(y,amp,step,phase,color){x.beginPath();x.moveTo(0,h);x.lineTo(0,y);for(let xx=0;xx<=w+step;xx+=step){const yy=y+Math.sin(xx*.004+phase)*amp+Math.sin(xx*.011+phase*1.7)*amp*.42+Math.sin(xx*.021+phase*.3)*amp*.18;x.lineTo(xx,yy)}x.lineTo(w,h);x.closePath();x.fillStyle=color;x.fill()}
function draw(time){if(!w||!h)return;const t=reduced?0:time*.00012,g=x.createLinearGradient(0,0,0,h);g.addColorStop(0,'#071522');g.addColorStop(.42,'#102e39');g.addColorStop(.72,'#1a3338');g.addColorStop(1,'#07141c');x.fillStyle=g;x.fillRect(0,0,w,h);
const mx=w*(w<700?.72:.69),my=h*.27,mr=Math.min(w,h)*.105,glow=x.createRadialGradient(mx,my,2,mx,my,mr*3.7);glow.addColorStop(0,'rgba(239,215,163,.19)');glow.addColorStop(.3,'rgba(175,188,158,.09)');glow.addColorStop(1,'rgba(88,130,132,0)');x.fillStyle=glow;x.fillRect(0,0,w,h);
x.beginPath();x.arc(mx,my,mr,0,Math.PI*2);x.fillStyle='#d9d3bc';x.fill();x.beginPath();x.arc(mx+mr*.31,my-mr*.13,mr*.89,0,Math.PI*2);x.fillStyle='#bac4bb';x.globalAlpha=.34;x.fill();x.globalAlpha=1;
stars.forEach(s=>{x.globalAlpha=s.a*(.65+.35*Math.sin(t*8+s.p));x.fillStyle='#e6e2cf';x.beginPath();x.arc(s.x,s.y,s.r,0,Math.PI*2);x.fill()});x.globalAlpha=1;
mountain(h*.49,h*.105,Math.max(24,w/24),.4,'#18343b');mountain(h*.58,h*.12,Math.max(20,w/30),2.7,'#102a32');mountain(h*.69,h*.09,Math.max(17,w/38),4.1,'#0b222b');
const gx=w*(w<700?.26:.25),gy=h*.72,sc=Math.min(w,h)*.001;x.globalAlpha=.72;x.fillStyle='#071820';x.fillRect(gx-34*sc,gy-10*sc,68*sc,72*sc);x.beginPath();x.moveTo(gx-51*sc,gy-10*sc);x.lineTo(gx,gy-42*sc);x.lineTo(gx+51*sc,gy-10*sc);x.closePath();x.fill();x.fillRect(gx-39*sc,gy-17*sc,6*sc,57*sc);x.fillRect(gx+33*sc,gy-17*sc,6*sc,57*sc);x.beginPath();x.moveTo(gx-54*sc,gy-17*sc);x.lineTo(gx,gy-32*sc);x.lineTo(gx+54*sc,gy-17*sc);x.closePath();x.fill();x.globalAlpha=1;
x.save();x.translate(w*.66,h*.53);x.rotate(-.18);x.beginPath();x.moveTo(-w*.34,0);x.quadraticCurveTo(0,-h*.22,w*.27,-h*.08);x.strokeStyle='rgba(216,197,143,.27)';x.lineWidth=1.2;x.shadowColor='#e5cc8c';x.shadowBlur=16;x.stroke();x.restore();
const ground=x.createLinearGradient(0,h*.73,0,h);ground.addColorStop(0,'rgba(6,20,25,0)');ground.addColorStop(1,'rgba(3,12,18,.88)');x.fillStyle=ground;x.fillRect(0,h*.7,w,h*.3);
embers.forEach(p=>{if(!reduced){p.y-=p.v;if(p.y<h*.45){p.y=h*(.75+rand()*.3);p.x=rand()*w}}x.globalAlpha=p.a*(.65+.35*Math.sin(t*5+p.p));x.fillStyle='#d6bc7d';x.beginPath();x.arc(p.x+Math.sin(t*4+p.p)*5,p.y,p.r,0,Math.PI*2);x.fill()});x.globalAlpha=1}
function loop(time){if(document.hidden)return;if(time-last>42){draw(time);last=time}raf=requestAnimationFrame(loop)}resize();draw(0);if(!reduced)raf=requestAnimationFrame(loop);addEventListener('resize',resize,{passive:true});document.addEventListener('visibilitychange',()=>{if(document.hidden)cancelAnimationFrame(raf);else if(!reduced){last=0;raf=requestAnimationFrame(loop)}})}
async function initialize(){setMode('login');await betaStatus();try{const d=await request('/api/auth/me');state.user=d.user;await getCsrf();showLobby();await loadCharacters()}catch(error){showAuth(CROSS_ORIGIN_API&&!state.accessToken?'Phiên truy cập đã hết hạn. Hãy đăng nhập lại để tiếp tục.':'Đăng nhập để đồng bộ nhân vật và tiến trình.')}}
$('auth-form').addEventListener('submit',async ev=>{ev.preventDefault();if(state.busy)return;if(REMOTE_SITE){note('auth-note','Đang mở trang xác thực HTTPS riêng của máy chủ game…');await beginRemoteAuth(state.mode);return}
const username=$('username').value.trim(),password=$('password').value,confirm=$('confirm').value;
if(username.length<3||username.length>32||!/^[A-Za-z0-9_.-]+$/.test(username)){note('auth-note','Tên tài khoản cần 3–32 ký tự hợp lệ.','error');return}
if(password.length<12||new TextEncoder().encode(password).length>72){note('auth-note','Mật khẩu cần tối thiểu 12 ký tự và tối đa 72 byte UTF-8.','error');return}
if(state.mode==='register'&&password!==confirm){note('auth-note','Mật khẩu xác nhận không khớp.','error');return}if(state.mode==='register'&&state.beta?.full){note('auth-note','Beta đã đủ chỗ. Bạn vẫn có thể đăng nhập.','error');return}
busy(true);note('auth-note','Đang xác thực tài khoản…');try{const d=await request(state.mode==='login'?'/api/auth/login':'/api/auth/register',{method:'POST',body:{username,password}});state.user=d.user;state.csrf=d.csrfToken||null;showLobby();await loadCharacters();note('lobby-note','Đăng nhập thành công. Chào mừng đạo hữu trở về.','success')}catch(e){note('auth-note',e.message,'error');if(e.data?.code==='BETA_FULL')await betaStatus()}finally{busy(false)}});
document.querySelectorAll('[data-mode]').forEach(b=>b.addEventListener('click',()=>{if(!b.disabled)setMode(b.dataset.mode)}));
$('toggle-pass').addEventListener('click',()=>{const p=$('password'),show=p.type==='password';p.type=show?'text':'password';$('toggle-pass').textContent=show?'ẨN':'HIỆN';$('toggle-pass').setAttribute('aria-label',show?'Ẩn mật khẩu':'Hiện mật khẩu')});
$('character-select').addEventListener('change',()=>selectCharacter($('character-select').value));$('toggle-create').addEventListener('click',()=>{$('create-panel').classList.toggle('hidden');$('new-name').focus()});
$('create-character').addEventListener('click',async()=>{if(state.busy)return;const name=$('new-name').value.trim(),gender=$('new-gender').value;if(name.length<2||name.length>18){note('lobby-note','Đạo hiệu cần 2–18 ký tự.','error');return}busy(true);try{const body={name,gender,hair:gender==='female'?'ponytail':'long',hairColor:'#18232e',robeColor:gender==='female'?'#303b55':'#173f43',trimColor:'#c8a45c',skinTone:'#d7ae8b',bodyBuild:'athletic',faceShape:gender==='female'?'soft':'sharp',outfit:'immortal',motionStyle:gender==='female'?'grace':'sword'};const d=await request('/api/characters',{method:'POST',mutate:true,body});state.selected=d.character.id;await loadCharacters();note('lobby-note','Chân thân đã được khai mở và lưu phía máy chủ.','success')}catch(e){note('lobby-note',e.message,'error')}finally{busy(false)}});
$('enter-game').addEventListener('click',enterGame);$('refresh-lobby').addEventListener('click',async()=>{busy(true);try{await loadCharacters()}catch(e){note('lobby-note',e.message,'error')}finally{busy(false)}});
$('logout').addEventListener('click',async()=>{if(state.busy)return;busy(true);try{await request('/api/auth/logout',{method:'POST',mutate:true});state.csrf=null;state.accessToken=null;showAuth('Đã đăng xuất và thu hồi phiên hiện tại.');setMode('login')}catch(e){note('lobby-note',e.message,'error')}finally{busy(false)}});
canvasScene();bootstrapRemoteAuth().then(ok=>{if(ok)initialize()}).catch(error=>{showAuth(error.message||'Xác thực thất bại.');note('auth-note',error.message||'Xác thực thất bại.','error')});if('serviceWorker'in navigator&&(location.protocol==='https:'||location.hostname==='localhost'))addEventListener('load',()=>navigator.serviceWorker.register('/sw.js',{scope:'/'}).catch(()=>{}),{once:true});
})();
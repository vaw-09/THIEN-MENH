(()=>{'use strict';
const $=id=>document.getElementById(id);
const query=new URLSearchParams(location.search);
const safeMode=query.get('mode')==='register'?'register':'login';
let mode=safeMode,busy=false;
function note(message,kind=''){const el=$('note');el.textContent=message;el.className='note'+(kind?' '+kind:'')}
function setMode(value){
 mode=value;
 $('login-tab').setAttribute('aria-selected',String(mode==='login'));
 $('register-tab').setAttribute('aria-selected',String(mode==='register'));
 $('title').textContent=mode==='login'?'Trở về tiên môn':'Khai mở đạo lữ';
 $('subtitle').textContent=mode==='login'?'Xác thực để tiếp tục hành trình tu luyện.':'Tạo tài khoản beta để bắt đầu tu luyện.';
 $('confirm-wrap').classList.toggle('hidden',mode!=='register');
 $('password').autocomplete=mode==='login'?'current-password':'new-password';
 $('submit').textContent=mode==='login'?'TIẾN NHẬP TIÊN MÔN':'KHAI MỞ TÀI KHOẢN';
 $('register-tab').disabled=false;
 query.set('mode',mode);
 history.replaceState(null,'',location.pathname+'?'+query.toString());
}
async function betaStatus(){
 try{
  const r=await fetch('/api/beta/status',{cache:'no-store'});
  if(!r.ok)return;
  const data=await r.json();
  if(data.full){
   $('register-tab').disabled=true;
   if(mode==='register'){setMode('login');note('Beta đã đủ suất đăng ký. Bạn vẫn có thể đăng nhập.','error')}
  }
 }catch{}
}
async function submit(event){
 event.preventDefault();
 if(busy)return;
 const username=$('username').value.trim(),password=$('password').value,confirm=$('confirm').value;
 if(username.length<3||username.length>32||!/^[A-Za-z0-9_.-]+$/.test(username)){note('Tên tài khoản cần 3–32 ký tự hợp lệ.','error');return}
 if(password.length<12||new TextEncoder().encode(password).length>72){note('Mật khẩu cần ít nhất 12 ký tự và tối đa 72 byte UTF-8.','error');return}
 if(mode==='register'&&password!==confirm){note('Mật khẩu xác nhận không khớp.','error');return}
 if(mode==='register'){
  const status=await fetch('/api/beta/status',{cache:'no-store'}).then(r=>r.ok?r.json():null).catch(()=>null);
  if(status?.full){note('Beta đã đủ suất đăng ký.','error');setMode('login');return}
 }
 busy=true;$('submit').disabled=true;note('Đang xác thực an toàn…');
 try{
  const response=await fetch(mode==='login'?'/api/auth/login':'/api/auth/register',{
   method:'POST',headers:{'Accept':'application/json','Content-Type':'application/json'},
   credentials:'same-origin',cache:'no-store',
   body:JSON.stringify({username,password})
  });
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(data.error||'Không thể xác thực tài khoản.');
  if(!query.has('redirect_uri')||!query.has('state')||!query.has('code_challenge'))throw new Error('Thiếu thông tin quay về website.');
  note('Đăng nhập thành công. Đang quay lại website…','success');
  location.replace('/auth/bridge?'+query.toString());
 }catch(error){note(error.message||'Lỗi kết nối máy chủ.','error')}
 finally{busy=false;$('submit').disabled=false}
}
$('login-tab').addEventListener('click',()=>setMode('login'));
$('register-tab').addEventListener('click',()=>{if(!$('register-tab').disabled)setMode('register')});
$('auth-form').addEventListener('submit',submit);
setMode(safeMode);betaStatus();
})();
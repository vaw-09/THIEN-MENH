(()=>{'use strict';
let current=null,checking=false,shown=false;
async function poll(){
 if(checking||document.hidden)return;checking=true;
 try{
  const response=await fetch('/api/version',{cache:'no-store',credentials:'same-origin',headers:{Accept:'application/json'}});
  if(!response.ok)throw new Error('version unavailable');
  const data=await response.json();
  if(typeof data.version!=='string'||!data.version)return;
  if(current===null){current=data.version;return}
  if(data.version===current||shown)return;
  shown=true;
  const bar=document.createElement('div');bar.setAttribute('role','status');bar.setAttribute('aria-live','polite');
  bar.style.cssText='position:fixed;z-index:2147483647;left:12px;right:12px;bottom:max(12px,env(safe-area-inset-bottom));display:flex;align-items:center;justify-content:space-between;gap:12px;padding:13px 16px;border:1px solid #c6a45c;border-radius:14px;background:#081923f5;color:#f3e5c3;box-shadow:0 12px 40px #0009;font:13px system-ui,sans-serif';
  const message=document.createElement('span');message.textContent='THIÊN MỆNH đã được cập nhật. Tải lại để đồng bộ phiên bản mới.';
  const button=document.createElement('button');button.type='button';button.textContent='TẢI LẠI';button.style.cssText='flex:none;border:1px solid #c6a45c;border-radius:9px;padding:9px 13px;background:#c6a45c;color:#111;font-weight:700';
  button.addEventListener('click',()=>location.reload(),{once:true});bar.append(message,button);document.body.append(bar);
 }catch(_){/* Offline or server restarting: retry later. */}finally{checking=false}
}
poll();setInterval(poll,60000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)poll()});
})();
'use strict';
const $=q=>document.querySelector(q);
const esc=s=>String(s??'').replace(/[<>"'&]/g,c=>({'<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','&':'&amp;'}[c]));
async function api(action,data=null){
  if(data)data.set('csrf',$('[name=csrf]').content);
  const r=await fetch('?do='+action,data?{method:'POST',body:data}:{});
  const result=await r.json();
  if(!r.ok)throw Error(result.error||'Geen verbinding.');
  return result;
}
if($('#login'))$('#login').onsubmit=async e=>{
  e.preventDefault();const f=new FormData(e.target);f.set('id',f.get('id').trim().toLowerCase());
  try{await api('login',f);location.reload()}catch(err){$('[role=alert]').textContent=err.message}
};

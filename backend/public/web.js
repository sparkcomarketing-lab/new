'use strict';
(() => {
 const callbacks=new Set();
 const get=id=>document.getElementById(id);
 async function raw(action,data){
   const response=await fetch('/api/workspace',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action,data}),credentials:'same-origin',referrerPolicy:'no-referrer'});
   return response.json();
 }
 const frame=get('live-browser');
 function setBrowser(url){
   const parsed=new URL(url);
   if(parsed.protocol!=='https:'||!/(^|\.)browserbase\.com$/i.test(parsed.hostname))throw Error('Invalid cloud browser link.');
   frame.src=parsed.href;frame.hidden=false;get('browser-placeholder').hidden=true;
 }
 function emit(x){
   if(x.selected&&Array.isArray(x.saved))for(const f of callbacks)f(x);
 }
 async function request(action,data={}){
   if(action==='select'){
      if(!confirm('Open a Browserbase-hosted browser for this account? Sign in only on facebook.com inside that browser. Cloud browsing runs on Browserbase; BrainyBitz does not ask for your Facebook password.'))return {ok:false,error:'Cloud browser was not opened.'};
      data={...data,consent:true};
   }
   const out=await raw(action,data);
   if(out.ok){
     if(out.view)setBrowser(out.view);
     if(action==='disconnect'||action==='signout'){frame.removeAttribute('src');frame.hidden=true;get('browser-placeholder').hidden=false}
     emit(out);
   }
   return out;
 }
 function enter(x){
   if(!x.ok)return false;
   get('auth').hidden=true;get('app').hidden=false;
   if(!x.providerReady)get('browser-placeholder').textContent='Cloud browser hosting is not connected yet. Ask the workspace operator to finish setup.';
   return true;
 }
 const invite=new URLSearchParams(location.hash.slice(1)).get('invite');
 if(invite){get('invite').value=invite;history.replaceState(null,'',location.pathname+location.search);}
 const ready=raw('status',{}).then(x=>enter(x)?x:null).catch(()=>null);
 get('invite-form').onsubmit=async(e)=>{
  e.preventDefault();
  get('invite-status').textContent='Opening workspace…';
  try{const x=await raw('signin',{code:get('invite').value.trim()});if(enter(x)){get('invite').value='';emit(x)}else get('invite-status').textContent=x.error;}
  catch{get('invite-status').textContent='The hosted app is not connected.'}
 };
 window.bb={request,onState:f=>{callbacks.add(f);return()=>callbacks.delete(f)},ready};
})();

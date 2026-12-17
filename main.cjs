'use strict';
const {app,BrowserWindow,WebContentsView,ipcMain,session,Menu}=require('electron');
const fs=require('node:fs');const path=require('node:path');
const {pathToFileURL}=require('node:url');
const R=require('./rules.cjs');const {dom}=require('./facebook.cjs');
const FILE=path.join(__dirname,'index.html'),SHELL=pathToFileURL(FILE).href;
const HOME='https://www.facebook.com/';
let win,selected=1,task=null;
let settings={bindings:{},attempts:{}};
const views=new Map();
const base=()=>path.join(app.getPath('userData'),'accounts-and-attempts.json');
function persist(){const f=base(),tmp=f+'.tmp';fs.writeFileSync(tmp,JSON.stringify(settings),{mode:0o600});fs.renameSync(tmp,f)}
function read(){try{const raw=JSON.parse(fs.readFileSync(base(),'utf8'));if(raw.bindings&&raw.attempts)settings=raw}catch(e){if(e.code!=='ENOENT')throw Error('Local account settings could not be read.')}}
function current(){return views.get(selected)?.webContents}
function status(extra={}){
 const wc=current();return {selected,busy:!!task,url:wc?.getURL()||'',saved:Object.keys(settings.bindings).map(Number),...extra};
}
function signal(extra={}){if(win&&!win.isDestroyed())win.webContents.send('bb:state',status(extra))}
function log(text){signal({step:text})}
function paneBounds(){if(!win||win.isDestroyed())return;const[w,h]=win.getContentSize();for(const v of views.values())v.setBounds(R.bounds(w,h))}
function allowed(u){try{R.fb(u);return true}catch{return false}}
function guarded(wc){
 const u=R.fb(wc.getURL());
 if(/\/(?:login|checkpoint|recover|captcha|two_factor|security)(?:\/|$)/i.test(u.pathname))throw Error('Finish sign-in or verification in the Facebook pane.');
 return u;
}
function visible(slot){
 R.profile(slot);
 for(const v of views.values())v.setVisible(false);
 let v=views.get(slot);
 if(!v){
   const ses=session.fromPartition('persist:brainybitz-facebook-'+slot);
   ses.setPermissionRequestHandler((_wc,_permission,cb)=>cb(false));
   ses.setPermissionCheckHandler(()=>false);
   v=new WebContentsView({webPreferences:{session:ses,contextIsolation:true,sandbox:true,nodeIntegration:false,webSecurity:true,spellcheck:false}});
   v.setBackgroundColor('#181b20');
   const wc=v.webContents;
   wc.setWindowOpenHandler(({url})=>{if(allowed(url)&&!task)wc.loadURL(url).catch(()=>{});return {action:'deny'}});
   for(const event of ['will-navigate','will-redirect','will-frame-navigate']){
      wc.on(event,(e,details)=>{const u=typeof details==='string'?details:details?.url||e.url;const main=event!=='will-frame-navigate'||(typeof details==='object'?details.isMainFrame:e.isMainFrame)!==false;if(main&&u&&!allowed(u))e.preventDefault()});
   }
   for(const event of ['did-navigate','did-navigate-in-page','did-stop-loading'])wc.on(event,()=>{if(selected===slot)signal()});
   wc.on('render-process-gone',()=>{if(task?.slot===slot)task.stop=true;log('Facebook browser closed. Restart the app to reconnect.')});
   views.set(slot,v);win.contentView.addChildView(v);
   v.webContents.loadURL(HOME).catch(()=>log('Facebook did not load. Use Reload in the browser bar.'));
 }
 selected=slot;paneBounds();v.setVisible(true);signal();return v.webContents;
}
async function identity(wc){
 const candidates=(await wc.session.cookies.get({url:HOME,name:'c_user'})).map(x=>x.value).filter(x=>/^\d+$/.test(x));
 const ids=new Set(candidates);return ids.size===1?R.hash(candidates[0]):null;
}
async function ensure(t,wc){
 if(t.stop||selected!==t.slot||current()!==wc)throw Error('Automation stopped. You have control of the browser.');
 guarded(wc);
 const wanted=settings.bindings[t.slot];
 if(!wanted||wanted!==await identity(wc))throw Error('Sign in on Facebook, then use Save login for this account.');
}
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
async function inspect(wc,action,data={}){guarded(wc);return wc.executeJavaScriptInIsolatedWorld(800,[{code:'('+dom.toString()+')('+JSON.stringify(action)+','+JSON.stringify(data)+')'}],true)}
async function until(fn,ms=7500){const then=Date.now();do{const v=await fn();if(v)return v;await sleep(330)}while(Date.now()-then<ms);return null}
async function search(t,wc,q){
 await ensure(t,wc);log('Opened Facebook using Facebook '+t.slot+'.');
 await wc.loadURL(HOME);await ensure(t,wc);
 const ready=await until(()=>inspect(wc,'prepareSearch'),4500);
 if(ready){
   wc.focus();await wc.insertText(q);log('Typed “'+q+'” in Facebook search.');await sleep(650);
   await ensure(t,wc);wc.sendInputEvent({type:'keyDown',keyCode:'Enter'});wc.sendInputEvent({type:'keyUp',keyCode:'Enter'});
   await until(()=>wc.getURL().includes('/search/'),5500);
 }
 await ensure(t,wc);
 if(!wc.getURL().includes('/search/groups')){
   const clicked=wc.getURL().includes('/search/')&&await until(()=>inspect(wc,'groupsFilter'),2200);
   if(clicked)await until(()=>wc.getURL().includes('/search/groups'),2500);
   if(!wc.getURL().includes('/search/groups'))await wc.loadURL(HOME+'search/groups/?q='+encodeURIComponent(q));
 }
 log('Viewing Facebook’s Groups results.');await ensure(t,wc);
 const unique=new Map();
 const links=await until(async()=>{await ensure(t,wc);const x=await inspect(wc,'results');return x?.length?x:null},8500)||[];
 for(const a of links){
   let url;try{url=R.target(a.url)}catch{continue}
   const name=a.name.trim();
   if(name.length<2||/^(groups|join|visit|see all|discover|your groups|more|see more)$/i.test(name))continue;
   if(!unique.has(url))unique.set(url,{name,url});
   if(unique.size===12)break;
 }
 return {groups:[...unique.values()]};
}
async function groupsAction(t,wc,action,rows){
 const out=[];
 for(const row of rows){
   await ensure(t,wc);log('Opening '+row.url);
   await wc.loadURL(row.url);await ensure(t,wc);
   const exact=()=>R.target(wc.getURL())===row.url;
   if(!exact())throw Error('Facebook opened a different group URL. Stopped.');
   if(action==='join'){
     const old=await inspect(wc,'membership');
     if(old==='Already a member'||old==='Join request pending'){out.push({url:row.url,result:old});continue}
     if(old)throw Error('Complete the Facebook group prompt yourself.');
   }else{
     if(!await until(()=>inspect(wc,'openComposer'),7000))throw Error('Could not safely identify the group post composer.');
     if(!await until(()=>inspect(wc,'focusPost'),5500))throw Error('Could not safely identify an empty post field.');
     wc.focus();await wc.insertText(row.text);
   }
   await ensure(t,wc);if(!exact())throw Error('Group changed before submitting.');
   const key=R.ledgerKey(action,settings.bindings[t.slot],row);
   if(settings.attempts[key])throw Error('This action was already attempted. Check Facebook rather than sending again.');
   settings.attempts[key]='Submission uncertain';persist();
   const sent=await inspect(wc,action==='join'?'submitJoin':'submitPost',row);
   if(!sent){delete settings.attempts[key];persist();throw Error('Facebook’s button or text did not match. Nothing further was submitted.')}
   const state=await until(async()=>{
      await ensure(t,wc);if(!exact())throw Error('Facebook changed pages after submitting. Check the group yourself.');
      return inspect(wc,action==='join'?'membership':'postStatus');
   },7000);
   if(!state||state==='Group prompt needs your input')throw Error('Check Facebook for confirmation or membership questions. No further actions were attempted.');
   settings.attempts[key]=state;persist();out.push({url:row.url,result:state});log(state);
 }
 return {outcomes:out};
}
ipcMain.handle('bb:request',async (e,verb,d={})=>{
 if(!win||e.sender!==win.webContents||e.senderFrame?.url!==SHELL)throw Error('Untrusted app request.');
 if(!d||typeof d!=='object')throw Error('Invalid input.');
 try{
   let wc=current();
   if(verb==='status')return {ok:true,...status()};
   if(verb==='takeover'){if(task)task.stop=true;wc?.focus();return {ok:true,message:'You have browser control. Any unsubmitted work stops.'}}
   if(verb==='overlay'){for(const [n,v] of views)v.setVisible(n===selected&&!d.open);return {ok:true}}
   if(task)throw Error('Stop the current browser action before starting another.');
   if(verb==='select'){visible(R.profile(d.slot));return {ok:true,...status()}}
   if(verb==='home'){wc.loadURL(HOME).catch(()=>{});return {ok:true}}
   if(verb==='back'){if(wc.navigationHistory.canGoBack())wc.navigationHistory.goBack();return {ok:true}}
   if(verb==='forward'){if(wc.navigationHistory.canGoForward())wc.navigationHistory.goForward();return {ok:true}}
   if(verb==='reload'){wc.reload();return {ok:true}}
   if(verb==='navigate'){const u=R.fb(d.url);await wc.loadURL(u.href);return {ok:true}}
   if(verb==='bind'){
      guarded(wc);const id=await identity(wc);
      if(!id)throw Error('Sign in on Facebook in the right-hand browser first.');
      if(Object.entries(settings.bindings).some(([n,x])=>Number(n)!==selected&&x===id))throw Error('This Facebook account is already saved in another slot.');
      settings.bindings[selected]=id;persist();signal();
      return {ok:true,message:'Facebook '+selected+' login saved in this browser partition.'};
   }
   const slot=R.profile(d.slot);if(slot!==selected)throw Error('The selected account changed. Review the action again.');
   const isSearch=verb==='search';
   if(!isSearch&&!['join','publish'].includes(verb))throw Error('Unknown action.');
   if(!isSearch&&d.approved!==true)throw Error('Review and approve the exact action first.');
   const input=isSearch?R.query(d.query):R.review(verb,d.rows);
   const t={slot,stop:false};task=t;signal();
   try{return {ok:true,...(isSearch?await search(t,wc,input):await groupsAction(t,wc,verb,input))}}
   finally{task=null;signal()}
 }catch(e2){return {ok:false,error:String(e2.message||e2).split('\n')[0].slice(0,240)}}
});
app.setName('BrainyBitz');
if(!app.requestSingleInstanceLock())app.quit();
app.whenReady().then(()=>{
 read();Menu.setApplicationMenu(null);
 win=new BrowserWindow({width:1510,height:930,minWidth:960,minHeight:670,title:'BrainyBitz',backgroundColor:'#181b21',webPreferences:{preload:path.join(__dirname,'preload.cjs'),contextIsolation:true,sandbox:true,nodeIntegration:false,webSecurity:true}});
 win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
 win.webContents.on('will-navigate',(e,u)=>{if(u!==SHELL)e.preventDefault()});
 win.webContents.on('did-finish-load',()=>visible(1));
 win.on('resize',paneBounds);
 win.on('close',()=>{if(task)task.stop=true;for(const v of views.values())if(!v.webContents.isDestroyed())v.webContents.close();views.clear()});
 win.loadFile(FILE);
}).catch(e=>{console.error(e.message);app.exit(1)});
app.on('second-instance',()=>{if(win&&!win.isDestroyed()){if(win.isMinimized())win.restore();win.focus()}});
app.on('window-all-closed',()=>app.quit());

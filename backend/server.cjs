'use strict';
const express=require('express'),path=require('node:path'),{timingSafeEqual}=require('node:crypto');
const R=require('./rules.cjs');
const {createStore,cookie,cookieId}=require('./store.cjs');
const {makeProvider,identity,search,doOne,hostURL}=require('./provider.cjs');
const dataPath=process.env.BB_DB||path.join(__dirname,'data','brainybitz.sqlite');
function createApp({store,provider,origin,proxySecret='',aiKey='',aiModel='gemini-3.5-flash-lite'}){
 const app=express(), live=new Map(), busy=new Set(), rate=new Map();
 let opening=0;
 app.disable('x-powered-by');
 app.use((_req,res,next)=>{
  res.set({'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY',
    'Content-Security-Policy':"default-src 'self'; frame-src https://*.browserbase.com https://browserbase.com; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'self'; connect-src 'self'"});
  next();
 });
 app.use(express.json({limit:'28kb'}));
 const throttle=(k,limit,ms)=>{
   const now=Date.now();
   if(rate.size>2048)for(const [key,r] of rate){if(now>r.until)rate.delete(key)}
   if(rate.size>4096&&!rate.has(k))throw Error('Please wait before retrying.');
   let x=rate.get(k);if(!x||now>x.until)x={n:0,until:now+ms};
   rate.set(k,x);
   if(++x.n>limit)throw Error('Too many requests; wait and try again.');
 };
 async function close(workspace){
   const s=live.get(workspace);if(!s)return;
   s.stop=true;live.delete(workspace);clearTimeout(s.timer);await provider.close(s);
 }
 function summary(w){
   const s=live.get(w.id);
   return {workspace:w.name,selected:s?.slot||1,saved:store.profiles(w.id).filter(x=>x.identity).map(x=>x.slot),busy:busy.has(w.id),url:(()=>{try{return R.fb(s?.page.url()).href}catch{return ''}})(),
       browserConnected:!!s,providerReady:!!provider,aiReady:!!aiKey};
 }
 app.post('/api/workspace',async(req,res)=>{
  if(proxySecret){
    const candidate=Buffer.from(req.get('x-brainybitz-proxy')||'');
    const expected=Buffer.from(proxySecret);
    if(candidate.length!==expected.length||!timingSafeEqual(candidate,expected))
      return res.status(403).json({ok:false,error:'Use the official BrainyBitz website.'});
  }
  // The iframe is the provider's browser; it gets no access to app auth or API.
  if(req.get('origin')!==origin||!req.is('application/json')||!req.body||typeof req.body!=='object'||Array.isArray(req.body))
    return res.status(403).json({ok:false,error:'Request must come from this website.'});
  const {action,data={}}=req.body;
  if(!data||typeof data!=='object'||Array.isArray(data))return res.status(400).json({ok:false,error:'Invalid request.'});
  try{
   if(action==='signin'){
     throttle('auth:'+req.ip,10,60000);
     const id=store.redeem(data.code);
     if(!id)return res.status(401).json({ok:false,error:'This invite is invalid, already used, or expired.'});
     res.set('Set-Cookie',cookie(id));return res.json({ok:true,...summary(store.who(id))});
   }
   const sid=cookieId(req),w=store.who(sid);
   if(!w)return res.status(401).json({ok:false,error:'Open your private workspace invite first.'});
   if(action==='status')return res.json({ok:true,...summary(w)});
   throttle('workspace:'+w.id,35,60000);
   if(action==='takeover'){const s=live.get(w.id);if(s)s.stop=true;return res.json({ok:true,message:'Further agent steps are paused. The Facebook pane remains interactive.'})}
   if(action==='ai'){
      if(!aiKey)throw Error('Gemini is not configured on this server.');
      if(typeof data.prompt!=='string'||data.prompt.trim().length<2||data.prompt.length>6000)throw Error('Enter a brief under 6,000 characters.');
      throttle('ai:'+w.id,12,60000);
      const r=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(aiModel)+':generateContent',{
        method:'POST',headers:{'content-type':'application/json','x-goog-api-key':aiKey},body:JSON.stringify({contents:[{parts:[{text:data.prompt}]}],generationConfig:{maxOutputTokens:1200}}),signal:AbortSignal.timeout(22000)});
      if(!r.ok)throw Error('Gemini could not respond. Check the deployment key, model and quota.');
      const x=await r.json(),text=x?.candidates?.[0]?.content?.parts?.map(p=>p.text||'').join('').trim();
      if(!text)throw Error('Gemini returned no draft.');
      return res.json({ok:true,text:text.slice(0,5500)});
   }
   if(busy.has(w.id))return res.status(409).json({ok:false,error:'Finish or take over the current browser task.'});
   busy.add(w.id);
   try{
    if(action==='signout'){await close(w.id);store.removeAuth(sid);res.set('Set-Cookie',cookie(''));return res.json({ok:true})}
    if(action==='disconnect'){
      if(!provider)throw Error('Cloud browser hosting is not configured.');
      const slot=R.profile(data.slot);const s=live.get(w.id);if(s?.slot===slot)await close(w.id);
      const p=store.get(w.id,slot);if(p){await provider.deleteContext(p.context);store.remove(w.id,slot)}
      return res.json({ok:true,...summary(w),message:'This Facebook profile and its cloud context were removed.'});
    }
    if(!provider)throw Error('Cloud browser hosting is not configured. Ask the workspace operator to finish setup.');
    if(action==='select'){
      const slot=R.profile(data.slot),active=live.get(w.id);
      if(data.consent!==true)throw Error('Approve use of the private cloud browser to continue.');
      if(active?.slot===slot&&active.expires>Date.now()+5000)return res.json({ok:true,...summary(w),view:active.view});
      throttle('browser:'+w.id,8,3600000);
      await close(w.id);
      if(live.size+opening>=3)throw Error('The pilot has no browser slots available right now.');
      opening++;
      let s;
      try{
        let p=store.get(w.id,slot);
        if(!p){const context=await provider.createContext();store.add(w.id,slot,context);p=store.get(w.id,slot)}
        s=await provider.open(p.context);
      }finally{opening--;}
      hostURL(s.view);
      s.slot=slot;s.stop=false;live.set(w.id,s);
      s.timer=setTimeout(()=>{if(live.get(w.id)===s)close(w.id).catch(()=>{})},Math.max(50,Math.min(s.expires-Date.now(),600000)));
      s.timer.unref();
      return res.json({ok:true,...summary(w),view:s.view,selected:slot});
    }
    const s=live.get(w.id);if(!s||s.expires<=Date.now())throw Error('Open a Facebook slot in the cloud browser first.');
    if(['home','back','forward','reload','navigate'].includes(action)){
      if(action==='home')await s.page.goto('https://www.facebook.com/',{waitUntil:'domcontentloaded'});
      if(action==='back')await s.page.goBack({waitUntil:'domcontentloaded'});
      if(action==='forward')await s.page.goForward({waitUntil:'domcontentloaded'});
      if(action==='reload')await s.page.reload({waitUntil:'domcontentloaded'});
      if(action==='navigate')await s.page.goto(R.fb(data.url).href,{waitUntil:'domcontentloaded'});
      const u=R.fb(s.page.url());return res.json({ok:true,...summary(w),url:u.href});
    }
    if(action==='bind'){
      R.fb(s.page.url());const id=await identity(s);if(!id)throw Error('Sign in on Facebook inside the right-hand browser first.');
      store.bind(w.id,s.slot,id);return res.json({ok:true,...summary(w),message:'Facebook '+s.slot+' saved for this workspace.'});
    }
    if(R.profile(data.slot)!==s.slot)throw Error('The selected account changed.');
    const saved=store.get(w.id,s.slot).identity;s.stop=false;
    if(action==='search')return res.json({ok:true,groups:await search(s,saved,R.query(data.query))});
    if(!['join','publish'].includes(action)||data.approved!==true)throw Error('Review and approve the exact action first.');
    const rows=R.review(action,data.rows);
    if(rows.length!==1)throw Error('The private pilot runs one group action at a time.');
    const row=rows[0],k=R.ledgerKey(action,saved||'',row);
    const book={begin:()=>store.begin(w.id,k),clear:()=>store.clear(w.id,k),commit:x=>store.commit(w.id,k,x)};
    return res.json({ok:true,outcomes:[{url:row.url,result:await doOne(s,saved,action,row,book)}]});
   }finally{busy.delete(w.id)}
  }catch(e){
    const msg=String(e.message||e);
    // Provider and socket error details may include signed credentials. Never return or log those.
    return res.status(400).json({ok:false,error:/timeout|closed|https?:|wss:|api-key|at \w+\.|status code|connectOverCDP/i.test(msg)?'The browser action could not be verified. Check Facebook before retrying.':msg.split('\n')[0].slice(0,210)});
  }
 });
 app.use(express.static(path.join(__dirname,'public'),{index:'index.html',dotfiles:'deny'}));
 app.use((e,_req,res,_next)=>{res.status(400).json({ok:false,error:'Invalid request.'})});
 app.closeSessions=async()=>Promise.allSettled([...live.keys()].map(close));
 return app;
}
if(require.main===module){
 const origin=process.env.BB_ORIGIN;
 if(!origin||!/^https:\/\/[^/]+$/.test(origin))throw Error('Set BB_ORIGIN to your exact deployed HTTPS origin.');
 const store=createStore(dataPath),provider=process.env.BROWSERBASE_API_KEY?makeProvider(process.env.BROWSERBASE_API_KEY,process.env.BROWSERBASE_PROJECT_ID):null;
 const app=createApp({store,provider,origin,proxySecret:process.env.BB_PROXY_SECRET,aiKey:process.env.GEMINI_API_KEY,aiModel:process.env.GEMINI_MODEL});
 const server=app.listen(Number(process.env.PORT||8080),'0.0.0.0',()=>console.log('BrainyBitz Web listening.'));
 for(const sig of ['SIGTERM','SIGINT'])process.on(sig,()=>{server.close();app.closeSessions().finally(()=>{store.close();process.exit(0)})});
}
module.exports={createApp};

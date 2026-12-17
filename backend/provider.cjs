'use strict';
const Browserbase=require('@browserbasehq/sdk').default;
const {chromium}=require('playwright-core');
const R=require('./rules.cjs'),{dom}=require('./facebook.cjs');
const HOME='https://www.facebook.com/';
function hostURL(raw,wss=false){const u=new URL(raw);if(u.protocol!==(wss?'wss:':'https:')||!/(^|\.)browserbase\.com$/i.test(u.hostname)||u.username||u.password)throw Error('Browser provider returned an unexpected URL.');return u.href}
function guard(page){const u=R.fb(page.url());if(/\/(login|checkpoint|captcha|recover|two_factor|security)(?:\/|$)/i.test(u.pathname))throw Error('Finish Facebook sign-in or verification yourself.');return u}
function makeProvider(key,project){
 const api=new Browserbase({apiKey:key,maxRetries:0,timeout:13000});
 const id=project?{projectId:project}:{};
 return {
  createContext:async()=>(await api.contexts.create(id)).id,
  deleteContext:x=>api.contexts.delete(x),
  async open(context){
   const s=await api.sessions.create({...id,timeout:600,browserSettings:{context:{id:context,persist:true},recordSession:false,logSession:false,solveCaptchas:false,ignoreCertificateErrors:false,viewport:{width:1100,height:820}}});
   let browser;
   try{
    browser=await chromium.connectOverCDP(hostURL(s.connectUrl,true),{timeout:12000});
    const ctx=browser.contexts()[0];if(!ctx)throw Error('Cloud browser context unavailable.');
    const page=ctx.pages()[0]||await ctx.newPage();page.setDefaultTimeout(5000);page.setDefaultNavigationTimeout(12000);
    await page.goto(HOME,{waitUntil:'domcontentloaded'});
    const debug=await api.sessions.debug(s.id);
    return {page,ctx,browser,id:s.id,view:hostURL(debug.debuggerFullscreenUrl),expires:Date.parse(s.expiresAt)||Date.now()+570000};
   }catch(e){await api.sessions.update(s.id,{...id,status:'REQUEST_RELEASE'}).catch(()=>{});await browser?.close().catch(()=>{});throw Error('The cloud browser could not start. Check provider configuration and quota.');}
  },
  async close(s){await api.sessions.update(s.id,{...id,status:'REQUEST_RELEASE'}).catch(()=>{});await s.browser.close().catch(()=>{})}
 };
}
async function identity(s){
 const a=(await s.ctx.cookies(HOME)).filter(x=>x.name==='c_user'&&/^\d+$/.test(x.value));
 const unique=new Set(a.map(x=>x.value));return unique.size===1?R.hash(a[0].value):null;
}
async function ensure(s,expected){
 if(s.stop)throw Error('Stopped; you have manual control.');
 guard(s.page);
 if(!expected||expected!==await identity(s))throw Error('Sign in inside Facebook, then click Save login for this slot.');
 if(s.stop)throw Error('Stopped; you have manual control.');
}
async function browse(s,action,details={}){
 guard(s.page);
 return s.page.evaluate(dom, {action,data:details});
}
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function wait(fn,ms=6500){const end=Date.now()+ms;do{const x=await fn();if(x)return x;await delay(275)}while(Date.now()<end);return null}
async function search(s,id,q){
 await ensure(s,id);
 await s.page.goto(HOME,{waitUntil:'domcontentloaded'});await ensure(s,id);
 const input=s.page.getByRole('combobox',{name:/search facebook/i}).filter({visible:true});
 if(await input.count()===1){await input.fill(q);await input.press('Enter');await wait(()=>s.page.url().includes('/search/'),3500);}
 if(!s.page.url().includes('/search/groups')){
   if(s.page.url().includes('/search/')){
      const link=s.page.getByRole('link',{name:'Groups',exact:true}).filter({visible:true});
      if(await link.count()===1){await link.click();await wait(()=>s.page.url().includes('/search/groups'),2200);}
   }
   await ensure(s,id);
   if(!s.page.url().includes('/search/groups'))await s.page.goto(HOME+'search/groups/?'+new URLSearchParams({q}),{waitUntil:'domcontentloaded'});
 }
 await ensure(s,id);
 const links=await wait(async()=>{await ensure(s,id);const x=await s.page.locator('a[href*="/groups/"]:visible').evaluateAll(els=>els.slice(0,150).map(a=>({url:a.href,name:(a.getAttribute('aria-label')||a.innerText||'').trim().slice(0,130)})));return x.length?x:null},6500)||[];
 const map=new Map();
 for(const row of links){let url;try{url=R.target(row.url)}catch{continue}
 if(row.name.length>1&&!/^(groups|join|visit|see all|discover|your groups|more|see more)$/i.test(row.name)&&!map.has(url))map.set(url,{url,name:row.name});if(map.size>=12)break;}
 return [...map.values()];
}
async function doOne(s,id,verb,row,book){
 await ensure(s,id);await s.page.goto(row.url,{waitUntil:'domcontentloaded'});await ensure(s,id);
 const exact=()=>R.target(s.page.url())===row.url;
 if(!exact())throw Error('The Facebook group redirected. Nothing was posted.');
 if(verb==='join'){
   const current=await browse(s,'membership');if(current==='Already a member'||current==='Join request pending')return current;
   if(current)throw Error('A Facebook group prompt needs your attention.');
 }else{
   if(!await wait(()=>browse(s,'openComposer')))throw Error('The group composer could not be safely identified.');
   if(!await wait(()=>browse(s,'focusPost'),4500))throw Error('The editable post field could not be safely identified.');
   await s.page.keyboard.insertText(row.text);
 }
 await ensure(s,id);if(!exact())throw Error('The Facebook group changed. Nothing was posted.');
 if(!book.begin())throw Error('Already attempted. Check Facebook before trying again.');
 const sent=await browse(s,verb==='join'?'submitJoin':'submitPost',row);
 if(!sent){book.clear();throw Error('Facebook changed the form or button; no click was sent.');}
 const result=await wait(async()=>{await ensure(s,id);if(!exact())throw Error('Facebook changed pages after submission. Verify manually.');return browse(s,verb==='join'?'membership':'postStatus')});
 if(!result||result==='Group prompt needs your input')throw Error('Check Facebook for confirmation or membership questions. No automatic retry.');
 book.commit(result);return result;
}
module.exports={makeProvider,identity,search,doOne,hostURL};

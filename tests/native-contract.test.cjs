'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {EventEmitter}=require('node:events');
const Module=require('node:module');
const path=require('node:path');
const os=require('node:os');
const f=require('node:fs');
const {pathToFileURL}=require('node:url');
test('native shell contract: separated browser profiles and reviewed group actions',async()=>{
 const tmp=f.mkdtempSync(path.join(os.tmpdir(),'brainybitz-test-'));
 let handler,window,edges=[],parts=[],lastText,joined=false,submitted=false;
 class Contents extends EventEmitter {
   constructor(s){super();this.session=s;this.url='';this.navigationHistory={canGoBack:()=>false,canGoForward:()=>false}}
   getURL(){return this.url}
   loadURL(u){this.url=u;this.emit('did-navigate');return Promise.resolve()}
   setWindowOpenHandler(fn){this.windowOpen=fn}
   focus(){}
   send(){}
   insertText(s){lastText=s;return Promise.resolve()}
   sendInputEvent(ev){if(ev.keyCode==='Enter')this.url='https://www.facebook.com/search/groups/?q=books'}
   isDestroyed(){return false}
   close(){}
   async executeJavaScriptInIsolatedWorld(_world,scripts){
     const code=scripts[0].code;
     if(code.includes(')("prepareSearch",'))return true;
     if(code.includes(')("results",'))return [{url:'https://www.facebook.com/groups/books/',name:'Testing Readers'}];
     if(code.includes(')("openComposer",')||code.includes(')("focusPost",'))return true;
     if(code.includes(')("membership",'))return joined?'Join request pending':'';
     if(code.includes(')("submitJoin",')){joined=true;return true}
     if(code.includes(')("submitPost",')&&code.includes(lastText)){submitted=true;return true}
     if(code.includes(')("postStatus",'))return submitted?'Post published.':'';
     assert.fail('Unexpected isolated operation');
   }
 }
 class Win extends EventEmitter{
   constructor(){super();window=this;this.webContents=new Contents();this.contentView={addChildView:v=>edges.push(v)}}
   getContentSize(){return[1500,900]}
   isDestroyed(){return false}
   loadFile(){this.webContents.emit('did-finish-load');return Promise.resolve()}
 }
 class View{
   constructor(opts){this.opts=opts;this.webContents=new Contents(opts.webPreferences.session)}
   setBounds(b){this.bounds=b}
   setBackgroundColor(){}
   setVisible(v){this.visible=v}
 }
 const app=new EventEmitter();
 Object.assign(app,{setName(){},requestSingleInstanceLock(){return true},whenReady:()=>Promise.resolve(),getPath:()=>tmp,exit(code){assert.fail('Unexpected app exit '+code)},quit(){}});
 const fake={
  app,BrowserWindow:Win,WebContentsView:View,Menu:{setApplicationMenu(){}},ipcMain:{handle:(_name,fn)=>{handler=fn}},
  session:{fromPartition:name=>{parts.push(name);return{setPermissionRequestHandler(){},setPermissionCheckHandler(){},cookies:{get:async()=>[{value:String(1000+Number(name.slice(-1)))}]}}}}
 };
 const orig=Module._load;
 Module._load=function(n,...rest){return n==='electron'?fake:orig.call(this,n,...rest)};
 try{require('../main.cjs');await new Promise(r=>setImmediate(r))}
 finally{Module._load=orig}
 try{
   const ev={sender:window.webContents,senderFrame:{url:pathToFileURL(path.resolve(__dirname,'../index.html')).href}};
   const send=(v,d)=>handler(ev,v,d);
   assert.equal(edges.length,1);assert.equal(edges[0].bounds.x,600);
   assert.equal(edges[0].opts.webPreferences.nodeIntegration,false);
   assert.equal(edges[0].opts.webPreferences.webSecurity,true);
   assert.equal(typeof edges[0].opts.webPreferences.preload,'undefined');
   await assert.rejects(()=>handler({...ev,senderFrame:{url:'https://www.facebook.com/'}},'status',{}));
   assert.equal((await send('bind',{})).ok,true);
   assert.equal((await send('select',{slot:2})).selected,2);
   assert.deepEqual(parts,['persist:brainybitz-facebook-1','persist:brainybitz-facebook-2']);
   assert.equal(edges[0].visible,false);assert.equal(edges[1].visible,true);
   assert.equal((await send('search',{slot:2,query:'books'})).ok,false);
   assert.equal((await send('bind',{})).ok,true);
   const search=await send('search',{slot:2,query:'books'});
   assert.deepEqual(search.groups,[{url:'https://www.facebook.com/groups/books/',name:'Testing Readers'}]);
   const rows=[{url:search.groups[0].url,text:'Book discussion starts tonight.'}];
   assert.equal((await send('join',{slot:2,rows,approved:false})).ok,false);
   assert.equal(joined,false);
   assert.equal((await send('join',{slot:2,rows,approved:true})).outcomes[0].result,'Join request pending');
   assert.equal((await send('publish',{slot:1,rows,approved:true})).ok,false);
   assert.equal((await send('publish',{slot:2,rows,approved:true})).outcomes[0].result,'Post published.');
   assert.equal((await send('publish',{slot:2,rows,approved:true})).ok,false);
   const stored=f.readFileSync(path.join(tmp,'accounts-and-attempts.json'),'utf8');
   assert(!stored.includes('1001')&&!stored.includes('1002'));
 }finally{f.rmSync(tmp,{recursive:true,force:true})}
});

'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createStore}=require('../store.cjs');
const {createApp}=require('../server.cjs');
const {hostURL}=require('../provider.cjs');
test('one-time invite belongs to exactly one workspace',()=>{
 const db=createStore(':memory:');
 try{
 const a=db.invite('Alice'),b=db.invite('Bob');
 const aa=db.redeem(a.code),bb=db.redeem(b.code);
 assert.equal(db.redeem(a.code),null);assert.equal(db.who(aa).id,a.workspace);assert.equal(db.who(bb).id,b.workspace);
 db.add(a.workspace,1,'context_a');db.add(b.workspace,1,'context_b');
 assert.equal(db.get(a.workspace,1).context,'context_a');assert.equal(db.get(b.workspace,1).context,'context_b');
 db.bind(a.workspace,1,'identity');db.add(a.workspace,2,'other');
 assert.throws(()=>db.bind(a.workspace,2,'identity'));
 db.remove(a.workspace,1);assert.equal(db.get(a.workspace,1),undefined);assert.equal(db.get(b.workspace,1).context,'context_b');
 }finally{db.close()}
});
test('provider URLs only accept owned Browserbase origins',()=>{
 assert.equal(hostURL('https://live.browserbase.com/token'),'https://live.browserbase.com/token');
 for(const x of ['https://browserbase.com.evil.test/','https://evil.test/','http://live.browserbase.com','https://user@live.browserbase.com/'])assert.throws(()=>hostURL(x));
});
test('website API prevents cross-origin access and isolates signed-in browser profiles',async()=>{
 const db=createStore(':memory:');let n=0;const closed=[];
 const p={createContext:async()=>String(++n),deleteContext:async()=>{},
 open:async ctx=>({id:ctx,expires:Date.now()+60000,view:'https://live.browserbase.com/'+ctx,page:{url:()=> 'https://www.facebook.com/'},ctx:{cookies:async()=>[{name:'c_user',value:String(1000+Number(ctx))}]}}),
 close:async s=>closed.push(s.id)};
 const origin='https://brainybitz.example';const app=createApp({store:db,provider:p,origin});
 const s=app.listen(0,'127.0.0.1');await new Promise(resolve=>s.once('listening',resolve));
 async function send(action,data={},cookie='',o=origin){
 const r=await fetch('http://127.0.0.1:'+s.address().port+'/api/workspace',{method:'POST',headers:{origin:o,cookie,'content-type':'application/json'},body:JSON.stringify({action,data})});
 return {status:r.status,h:r.headers,v:await r.json()};
 }
 try{
  const a=db.invite('A'),b=db.invite('B');
  assert.equal((await send('status')).status,401);
  assert.equal((await send('signin',{code:a.code},'','https://elsewhere.example')).status,403);
  const ai=await send('signin',{code:a.code}),bi=await send('signin',{code:b.code});
  assert.match(ai.h.get('set-cookie'),/Secure; HttpOnly; SameSite=Strict/);
  const ac=ai.h.get('set-cookie').split(';')[0],bc=bi.h.get('set-cookie').split(';')[0];
  assert.equal((await send('signin',{code:a.code})).status,401);
  assert.equal((await send('select',{slot:1},ac)).status,400);assert.equal(n,0);
  assert.equal((await send('select',{slot:1,consent:true},ac)).v.view,'https://live.browserbase.com/1');
  assert.equal((await send('select',{slot:1,consent:true},bc)).v.view,'https://live.browserbase.com/2');
  assert.equal((await send('bind',{},ac)).v.ok,true);
  assert.deepEqual((await send('status',{},ac)).v.saved,[1]);assert.deepEqual((await send('status',{},bc)).v.saved,[]);
  assert.equal((await send('publish',{slot:1,approved:false,rows:[{url:'https://www.facebook.com/groups/books/',text:'A valid test caption.'}]},ac)).status,400);
  assert.equal((await send('join',{slot:2,approved:true,rows:[{url:'https://www.facebook.com/groups/books/'}]},ac)).status,400);
  assert.equal((await send('disconnect',{slot:1},ac)).v.ok,true);
  assert.deepEqual(closed,['1']);assert.equal((await send('status',{},bc)).v.browserConnected,true);
  assert.equal((await send('signout',{},bc)).v.ok,true);assert.equal((await send('status',{},bc)).status,401);
 }finally{await app.closeSessions();await new Promise(resolve=>s.close(resolve));db.close();}
});

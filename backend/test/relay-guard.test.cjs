'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createStore}=require('../store.cjs');
const {createApp}=require('../server.cjs');
test('backend requires the relay credential when proxy mode is enabled',async()=>{
 const db=createStore(':memory:'), origin='https://pilot.example', proxySecret='a'.repeat(64);
 const app=createApp({store:db,origin,proxySecret});
 const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
 const url='http://127.0.0.1:'+server.address().port+'/api/workspace';
 async function send(secret){
  return fetch(url,{method:'POST',headers:{origin,'content-type':'application/json',...(secret?{'x-brainybitz-proxy':secret}:{})},body:JSON.stringify({action:'status'})});
 }
 try{
  assert.equal((await send()).status,403);
  assert.equal((await send(proxySecret+'b')).status,403);
  assert.equal((await send(proxySecret)).status,401);
 }finally{await new Promise(r=>server.close(r));db.close()}
});

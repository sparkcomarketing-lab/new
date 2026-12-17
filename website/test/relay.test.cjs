'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createRelay}=require('../api/workspace.js');
const origin='https://pilot.example',host='https://backend.example',secret='s'.repeat(40);
const env={BB_FRONTEND_ORIGIN:origin,BB_BACKEND_ORIGIN:host,BB_PROXY_SECRET:secret};
function res(){return {headers:{},setHeader(k,v){this.headers[k]=v},status(k){this.code=k;return this},json(v){this.payload=v;return this}}}
const req=(o=origin,action='status')=>({method:'POST',headers:{origin:o,'content-type':'application/json',cookie:'__Host-bbz=test'},body:{action,data:{}}});
test('missing environment is reported without forwarding',async()=>{
 const out=res();await createRelay({},()=>assert.fail('sent anyway'))(req(),out);assert.equal(out.code,503);
});
test('cross-origin or unknown actions never reach the worker',async()=>{
 const handler=createRelay(env,()=>assert.fail('sent anyway'));
 for(const [r,c] of [[req('https://else.example'),403],[req(origin,'anything-else'),400]]){
   const out=res();await handler(r,out);assert.equal(out.code,c);
 }
});
test('only the configured backend receives the path, credential header and session cookie',async()=>{
 const handler=createRelay(env,async (url,opts)=>{
   assert.equal(url,host+'/api/workspace');assert.equal(opts.redirect,'error');assert.equal(opts.headers.Origin,origin);
   assert.equal(opts.headers['X-BrainyBitz-Proxy'],secret);assert.equal(opts.headers.Cookie,'__Host-bbz=test');
   return new Response(JSON.stringify({ok:true}),{headers:{'set-cookie':'__Host-bbz=new; Path=/; Secure; HttpOnly; SameSite=Strict'}});
 });
 const out=res();await handler(req(),out);assert.equal(out.code,200);assert.equal(out.payload.ok,true);
 assert.match(out.headers['Set-Cookie'],/HttpOnly/);
 assert(!JSON.stringify(out.payload).includes(secret));
});
test('worker cookies carrying Domain are never forwarded to the website',async()=>{
 const handler=createRelay(env,async()=>new Response('{}',{headers:{'set-cookie':'__Host-bbz=new; Path=/; Secure; HttpOnly; Domain=backend.example'}}));
 const out=res();await handler(req(),out);assert.equal(out.headers['Set-Cookie'],undefined);
});

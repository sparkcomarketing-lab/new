'use strict';
const ACTIONS=new Set(['signin','status','signout','select','disconnect','bind','search','join','publish','ai','takeover','navigate','home','back','forward','reload']);
function httpsOrigin(raw){const u=new URL(raw);if(u.protocol!=='https:'||u.username||u.password||u.pathname!=='/'||u.search||u.hash)throw Error('Invalid configured origin.');return u.origin}
function createRelay(env=process.env,go=global.fetch){
 return async (req,res)=>{
  res.setHeader('Cache-Control','no-store');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Content-Type-Options','nosniff');
  if(req.method!=='POST'){res.setHeader('Allow','POST');return res.status(405).json({ok:false,error:'Use POST.'})}
  let frontend,backend,secret;
  try{
    frontend=httpsOrigin(env.BB_FRONTEND_ORIGIN);backend=httpsOrigin(env.BB_BACKEND_ORIGIN);secret=env.BB_PROXY_SECRET||'';
    if(secret.length<32||backend===frontend)throw Error();
  }catch{return res.status(503).json({ok:false,error:'The online browser backend is not configured. Set server environment variables in Vercel.'})}
  if(req.headers.origin!==frontend||!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))
     return res.status(403).json({ok:false,error:'Use the configured BrainyBitz website.'});
  let body=req.body;
  try{
    if(typeof body==='string')body=JSON.parse(body);
    if(!body||typeof body!=='object'||!ACTIONS.has(body.action)||Buffer.byteLength(JSON.stringify(body))>28000)throw Error();
  }catch{return res.status(400).json({ok:false,error:'Invalid request.'})}
  try{
    const response=await go(backend+'/api/workspace',{
      method:'POST',redirect:'error',headers:{Origin:frontend,'Content-Type':'application/json','X-BrainyBitz-Proxy':secret,...(req.headers.cookie?{Cookie:req.headers.cookie}:{})},
      body:JSON.stringify(body),signal:AbortSignal.timeout(53000)
    });
    const cookie=response.headers.get('set-cookie');
    if(cookie&&cookie.startsWith('__Host-bbz=')&&/;\s*Secure\s*;/i.test(cookie)&&/;\s*HttpOnly(?:;|$)/i.test(cookie)&&!(/;\s*Domain=/i.test(cookie)))res.setHeader('Set-Cookie',cookie);
    const data=await response.json();
    return res.status(response.status).json(data);
  }catch{return res.status(502).json({ok:false,error:'The live browser backend did not respond. If an action was running, check Facebook before retrying.'})}
 };
}
module.exports=createRelay();
module.exports.createRelay=createRelay;

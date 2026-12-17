'use strict';
const crypto=require('node:crypto');
const allowed=new Set(['facebook.com','www.facebook.com','m.facebook.com']);
function fb(raw){let u;try{u=new URL(raw)}catch{throw Error('Use an HTTPS Facebook URL.')}if(u.protocol!=='https:'||!allowed.has(u.hostname)||u.port||u.username||u.password)throw Error('Use an HTTPS Facebook URL.');return u}
function target(raw){const u=fb(raw);const m=u.pathname.match(/^\/groups\/([a-z0-9._-]+)\/?$/i);if(!m||/^(feed|discover|create|joins|your_groups)$/i.test(m[1]))throw Error('Use a Facebook group home URL.');return 'https://www.facebook.com/groups/'+m[1].toLowerCase()+'/'}
function profile(n){if(!Number.isInteger(n)||n<1||n>5)throw Error('Choose Facebook 1–5.');return n}
function normalize(s){return s.replace(/\s+/g,' ').trim()}
function query(raw){if(typeof raw!=='string'||normalize(raw).length<2||normalize(raw).length>145)throw Error('Enter 2–145 characters of search terms.');return normalize(raw)}
function review(action,rows){if(!['join','publish'].includes(action)||!Array.isArray(rows)||rows.length<1||rows.length>5)throw Error('Review 1–5 groups at a time.');const seen=new Set();return rows.map(x=>{const url=target(x.url);if(seen.has(url))throw Error('Each group can only appear once.');seen.add(url);const text=typeof x.text==='string'?x.text.trim():'';if(action==='publish'&&(text.length<10||text.length>3000))throw Error('Each post needs 10–3,000 characters.');return {url,text:action==='publish'?text:''}})}
function hash(s){return crypto.createHash('sha256').update(s).digest('hex')}
function ledgerKey(action,identity,row){return hash(action+'\n'+(action==='join'?identity:normalize(row.text).toLowerCase())+'\n'+row.url)}
function bounds(w,h){const x=Math.round(w*.40);return {x,y:106,width:w-x,height:Math.max(0,h-106)}}
module.exports={fb,target,profile,normalize,query,review,hash,ledgerKey,bounds};

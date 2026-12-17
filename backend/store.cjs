'use strict';
const crypto=require('node:crypto'),fs=require('node:fs'),path=require('node:path');
const {DatabaseSync}=require('node:sqlite');
const {hash}=require('./rules.cjs');
const token=()=>crypto.randomBytes(32).toString('base64url');
const COOKIE='__Host-bbz';
function createStore(file){
 if(file!==':memory:'){fs.mkdirSync(path.dirname(path.resolve(file)),{recursive:true,mode:0o700});if(!fs.existsSync(file))fs.closeSync(fs.openSync(file,'a',0o600))}
 const db=new DatabaseSync(file);
 db.exec(`PRAGMA foreign_keys=ON; PRAGMA busy_timeout=4000;
 CREATE TABLE IF NOT EXISTS workspaces(id TEXT PRIMARY KEY,name TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS invites(digest TEXT PRIMARY KEY, workspace TEXT NOT NULL REFERENCES workspaces(id), expires INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS auth(digest TEXT PRIMARY KEY, workspace TEXT NOT NULL REFERENCES workspaces(id), expires INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS profiles(workspace TEXT NOT NULL REFERENCES workspaces(id), slot INTEGER NOT NULL, context TEXT NOT NULL, identity TEXT, PRIMARY KEY(workspace,slot));
 CREATE TABLE IF NOT EXISTS attempts(workspace TEXT NOT NULL REFERENCES workspaces(id), fingerprint TEXT NOT NULL, outcome TEXT NOT NULL, PRIMARY KEY(workspace,fingerprint));`);
 function invite(name,existing){
   const workspace=existing||crypto.randomUUID(), code=token();
   if(!existing)db.prepare('INSERT INTO workspaces VALUES (?,?)').run(workspace,name);
   db.prepare('INSERT INTO invites VALUES (?,?,?)').run(hash(code),workspace,Date.now()+86400000);
   return {workspace,code};
 }
 function redeem(code){
   if(typeof code!=='string'||!/^[-_a-zA-Z0-9]{43}$/.test(code))return null;
   db.exec('BEGIN IMMEDIATE');try{
     const row=db.prepare('DELETE FROM invites WHERE digest=? AND expires>? RETURNING workspace').get(hash(code),Date.now());
     if(!row){db.exec('COMMIT');return null}
     const id=token();
     db.prepare('INSERT INTO auth VALUES (?,?,?)').run(hash(id),row.workspace,Date.now()+7*86400000);
     db.exec('COMMIT');return id;
   }catch(e){db.exec('ROLLBACK');throw e}
 }
 function who(id){
   if(typeof id!=='string'||!/^[-_a-zA-Z0-9]{43}$/.test(id))return null;
   return db.prepare('SELECT w.id,w.name FROM auth a JOIN workspaces w ON a.workspace=w.id WHERE a.digest=? AND a.expires>?').get(hash(id),Date.now())||null;
 }
 return {invite,redeem,who,removeAuth:id=>db.prepare('DELETE FROM auth WHERE digest=?').run(hash(id)),
   profiles:w=>db.prepare('SELECT slot,identity FROM profiles WHERE workspace=? ORDER BY slot').all(w),
   get:(w,s)=>db.prepare('SELECT context,identity FROM profiles WHERE workspace=? AND slot=?').get(w,s),
   add:(w,s,c)=>db.prepare('INSERT INTO profiles VALUES (?,?,?,NULL)').run(w,s,c),
   bind(w,s,id){
      const duplicate=db.prepare('SELECT slot FROM profiles WHERE workspace=? AND identity=? AND slot<>?').get(w,id,s);
      if(duplicate)throw Error('This Facebook ID is already saved in a different slot.');
      db.prepare('UPDATE profiles SET identity=? WHERE workspace=? AND slot=?').run(id,w,s);
   },
   remove:(w,s)=>db.prepare('DELETE FROM profiles WHERE workspace=? AND slot=?').run(w,s),
   begin:(w,k)=>db.prepare("INSERT OR IGNORE INTO attempts VALUES (?,?,'Attempted; outcome unknown')").run(w,k).changes===1,
   commit:(w,k,x)=>db.prepare('UPDATE attempts SET outcome=? WHERE workspace=? AND fingerprint=?').run(x,w,k),
   clear:(w,k)=>db.prepare('DELETE FROM attempts WHERE workspace=? AND fingerprint=?').run(w,k),
   close:()=>db.close()};
}
const cookie=id=>COOKIE+'='+id+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age='+(id?604800:0);
function cookieId(req){return (req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(COOKIE+'='))?.slice(COOKIE.length+1)||''}
module.exports={createStore,cookie,cookieId};

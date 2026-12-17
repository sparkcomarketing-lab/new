'use strict';
const path=require('node:path'),{createStore}=require('./store.cjs');
const origin=process.env.BB_ORIGIN;
if(!origin||!/^https:\/\/[^/]+$/.test(origin))throw Error('Set BB_ORIGIN to the deployed HTTPS address.');
const store=createStore(process.env.BB_DB||path.join(__dirname,'data','brainybitz.sqlite'));
const {workspace,code}=store.invite(String(process.argv[2]||'Facebook pilot').slice(0,80),process.argv[3]);
console.log('Workspace ID: '+workspace);
console.log('Private one-time invite (expires in 24 hours): '+origin+'/#invite='+code);
store.close();

'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const R=require('../rules.cjs');
const t='https://www.facebook.com/groups/books/';
test('right native view matches 40/60 split and yields interactive area below both toolbars',()=>{
 assert.deepEqual(R.bounds(1600,900),{x:640,y:106,width:960,height:794});
 assert.deepEqual(R.bounds(961,670),{x:384,y:106,width:577,height:564});
});
test('accepts only valid Facebook origins and HTTPS',()=>{
 for(const x of ['file:///C:/secret','http://facebook.com/','https://facebook.com.evil.example/','https://www.facebook.com:5443/','https://www.facebook.com@evil.test/','https://username@www.facebook.com/','javascript:alert(1)'])assert.throws(()=>R.fb(x));
 assert.equal(R.fb('https://m.facebook.com/').hostname,'m.facebook.com');
});
test('strips group tracking and rejects post links or search navigation',()=>{
 assert.equal(R.target('https://m.facebook.com/groups/BOOKS?tracking=1'),t);
 for(const x of ['https://www.facebook.com/groups/feed','https://www.facebook.com/groups/BOOKS/posts/22','https://www.facebook.com/search/groups/'])assert.throws(()=>R.target(x));
});
test('only five distinct persistent slots exist',()=>{
 for(const x of [1,2,3,4,5])assert.equal(R.profile(x),x);
 for(const x of [0,6,'1',null,3.5])assert.throws(()=>R.profile(x));
});
test('rejects repeated destinations, empty posts, and overlong requests',()=>{
 assert.throws(()=>R.review('join',[{url:t},{url:t}]));
 assert.throws(()=>R.review('publish',[{url:t,text:'too short'}]));
 assert.throws(()=>R.review('publish',[{url:t,text:'a'.repeat(3001)}]));
 assert.throws(()=>R.query('a'.repeat(146)));
 assert.deepEqual(R.review('join',[{url:t,text:'unneeded'}]),[{url:t,text:''}]);
});
test('publish duplicate fingerprints do not depend on account slot or whitespace',()=>{
 assert.equal(R.ledgerKey('publish','A',{url:t,text:'A book  club post'}),R.ledgerKey('publish','B',{url:t,text:'a book club post'}));
 assert.notEqual(R.ledgerKey('join','A',{url:t,text:''}),R.ledgerKey('join','B',{url:t,text:''}));
});

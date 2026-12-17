'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {fetchServerAvatarURL}=require('../avatars.js');
test('simultaneous avatar lookups share a guild member fetch and use server avatar',async()=>{
 let calls=0;let release;
 const guild={members:{cache:new Map(),fetch:()=>{calls++;return new Promise(r=>release=r);}}};
 const user={id:'123',displayAvatarURL:()=> 'personal'};
 const a=fetchServerAvatarURL(user,{},guild),b=fetchServerAvatarURL(user,{},guild);
 await Promise.resolve();assert.equal(calls,1);
 release({id:'123',displayAvatarURL:()=> 'server'});
 assert.deepEqual(await Promise.all([a,b]),['server','server']);
});
test('failed avatar fetch falls back and permits retry',async()=>{
 let calls=0;const guild={members:{cache:new Map(),fetch:async()=>{if(++calls===1)throw Error('offline');return {displayAvatarURL:()=> 'server'};}}};
 const user={id:'123',displayAvatarURL:()=> 'personal'};
 assert.equal(await fetchServerAvatarURL(user,{},guild),'personal');
 assert.equal(await fetchServerAvatarURL(user,{},guild),'server');
});

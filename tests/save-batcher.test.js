'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createSaveBatcher}=require('../save-batcher');
const tick=()=>new Promise(r=>setImmediate(r));
test('same turn requests coalesce; requests during a write wait for newer snapshot',async()=>{
 const writes=[];let state=1;const batch=createSaveBatcher(()=>new Promise(resolve=>writes.push({state,resolve})));
 const a=batch.request(),b=batch.request();await tick();assert.equal(writes.length,1);state=2;
 let done=false;const c=batch.request().then(()=>{done=true;});const d=batch.request();assert.equal(batch.stats().waiting,2);
 writes[0].resolve();await Promise.all([a,b]);await tick();assert.equal(done,false);assert.equal(writes.length,2);assert.equal(writes[1].state,2);writes[1].resolve();await Promise.all([c,d]);assert.equal(done,true);
});
test('failed batch rejects all its callers and subsequent save still runs',async()=>{
 let count=0;const b=createSaveBatcher(async()=>{if(++count===1)throw Error('offline');});
 const a=b.request(),c=b.request();await Promise.all([assert.rejects(a,/offline/),assert.rejects(c,/offline/)]);await b.request();assert.equal(count,2);
});

test('requests queued during a failed write are saved by a fresh write',async()=>{
 const writes=[];const b=createSaveBatcher(()=>new Promise((resolve,reject)=>writes.push({resolve,reject})));
 const first=b.request();const failure=assert.rejects(first,/disk/);await tick();
 const second=b.request();let saved=false;second.then(()=>{saved=true;});
 writes[0].reject(Error('disk'));await failure;await tick();
 assert.equal(writes.length,2);assert.equal(saved,false);writes[1].resolve();await second;
 assert.deepEqual(b.stats(),{running:false,waiting:0});
});

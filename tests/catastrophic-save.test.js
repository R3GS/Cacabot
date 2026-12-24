'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createSaveBatcher}=require('../save-batcher');
const {writeDurableSync}=require('../durable-json');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const tick=()=>new Promise(r=>setImmediate(r));
test('10 000 requests during stalled write share a single pending promise',async()=>{
 const writes=[];const b=createSaveBatcher(()=>new Promise((resolve,reject)=>writes.push({resolve,reject})));
 const first=b.request();await tick();
 const next=b.request();for(let i=1;i<10000;i++)assert.equal(b.request(),next);
 assert.equal(b.stats().waiting,10000);
 writes[0].resolve();await first;await tick();assert.equal(writes.length,2);
 writes[1].resolve();await next;assert.equal(b.stats().waiting,0);
});
test('ENOSPC before rename preserves old checkpoint and removes temporary file',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'cacabot-fault-')),file=path.join(dir,'state.json');
 const original=fs.writeFileSync;
 try{
  writeDurableSync(file,'old');
  fs.writeFileSync=()=>{throw Object.assign(Error('disk full'),{code:'ENOSPC'});};
  assert.throws(()=>writeDurableSync(file,'new'),{code:'ENOSPC'});
  assert.equal(fs.readFileSync(file,'utf8'),'old');
  assert.deepEqual(fs.readdirSync(dir),['state.json']);
 }finally{fs.writeFileSync=original;fs.rmSync(dir,{recursive:true,force:true});}
});

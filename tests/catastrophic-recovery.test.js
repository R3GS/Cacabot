'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawnSync}=require('node:child_process');
const {writeDurableSync}=require('../durable-json');
const {createLocalSnapshot,chooseSnapshot}=require('../local-snapshot');
const {computeBackupChecksum}=require('../backup-validator');
const {createSaveBatcher}=require('../save-batcher');
function record(n){const r={snapshotSequence315:n,messages:{},tcgData:{users:{}}};r.integrity={algorithm:'sha256',value:computeBackupChecksum(r)};return r;}
test('SIGKILL before rename preserves committed checkpoint',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'cacabot-kill-')),file=path.join(dir,'state.json');
 try{
  writeDurableSync(file,'old');
  const child=spawnSync(process.execPath,['-e',`const fs=require('node:fs');const {writeDurableSync}=require(process.argv[1]);fs.renameSync=()=>process.kill(process.pid,'SIGKILL');writeDurableSync(process.argv[2],'new');`,require.resolve('../durable-json'),file],{timeout:5000});
  assert.equal(child.signal,'SIGKILL');assert.equal(fs.readFileSync(file,'utf8'),'old');
  writeDurableSync(file,'recovered');assert.equal(fs.readFileSync(file,'utf8'),'recovered');
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('corrupted snapshot fails closed and clears stale verified metadata',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'cacabot-corrupt-'));
 try{
  const s=createLocalSnapshot(dir),r=record(2);await s.write(JSON.stringify(r));await s.read();assert.ok(s.metadata());
  fs.writeFileSync(path.join(dir,'cacabot-snapshot.json'),'{broken');
  await assert.rejects(s.read());assert.equal(s.metadata(),null);
  assert.equal(fs.readFileSync(path.join(dir,'cacabot-snapshot.json'),'utf8'),'{broken');
  assert.equal(chooseSnapshot(record(1),r),r);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('network rejection never acknowledges queued newer state prematurely',async()=>{
 const writes=[];const b=createSaveBatcher(()=>new Promise((resolve,reject)=>writes.push({resolve,reject})));
 const first=b.request(),failed=assert.rejects(first,/offline/);
 await new Promise(setImmediate);const next=b.request();let done=false;next.then(()=>{done=true;});
 writes[0].reject(Error('offline'));await failed;await new Promise(setImmediate);
 assert.equal(done,false);assert.equal(writes.length,2);writes[1].resolve();await next;assert.equal(done,true);
});

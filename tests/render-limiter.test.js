'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createRenderLimiter}=require('../render-limiter');
test('limite les rendus concurrents, accepte les appels imbriqués et repart après erreur',async()=>{
 const render=createRenderLimiter(2);let active=0,peak=0;
 const jobs=Array.from({length:8},(_,i)=>render(async()=>{
  active++;peak=Math.max(peak,active);
  try{await render(async()=>new Promise(r=>setImmediate(r)));if(i===3)throw Error('test');return i;}
  finally{active--;}
 }));
 const results=await Promise.allSettled(jobs);
 assert.equal(peak,2);assert.equal(results.filter(x=>x.status==='rejected').length,1);
 assert.equal(await render(()=>42),42);
});
test('borne la file en gardant les rendus imbriqués',async()=>{
 const render=createRenderLimiter(1,1);
 let release;const first=render(()=>new Promise(r=>{release=r;}));
 const queued=render(()=>render(()=>42));
 await assert.rejects(render(()=>3),/saturée/);
 release();await first;assert.equal(await queued,42);
});

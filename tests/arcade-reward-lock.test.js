'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const source=require('node:fs').readFileSync(require.resolve('../play.js'),'utf8');
const extract=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)));
function harness(grant){
 const key='play-test-1-2-vitrine',groups=[{rank:1,points:20,gems:5,ids:['a'],label:'first'},{rank:2,points:15,gems:3,ids:['b'],label:'second'}];
 const ledger={},scheduleState={pendingRewards315:{[key]:{groups}}};
 const ctx=vm.createContext({scheduleState,liveRewardKeys315:new Set(),rewardRetryBusy315:false,validArcadeRewardRecord315:()=>true,saveScheduleState:()=>{},grantMinigameTcgPoints:grant(ledger),scheduleDataBridge:{getData:()=>({minigameRewardLedger:ledger})},playerRef:(_,id)=>id,console:{warn(){},error(){}},sendArcadeVisual:async()=>{},silent:x=>x});
 vm.runInContext(extract('async function retryArcadeRewards315(client)','// Prolonge le canvas')+'\n'+extract('function ranked(entries)','async function finishRound'),ctx);
 return {ctx,key,ledger,scheduleState,session:{lobbyId:'2',channel:{client:{}}}};
}
test('recovery owns lock until asynchronous credit finishes; live distribution cannot overlap',async()=>{
 let release;const gate=new Promise(r=>release=r);
 const h=harness(ledger=>async(_,ids,points,key,gems)=>{await gate;for(const id of ids)ledger[key+':'+id]={points,gems};return ids;});
 const job=h.ctx.retryArcadeRewards315({});
 assert.equal(h.ctx.liveRewardKeys315.has(h.key),true);
 await assert.rejects(h.ctx.rewardArcadeOnce315(h.session,[],null,h.key),/déjà en cours/);
 release();await job;
 assert.equal(h.ctx.liveRewardKeys315.has(h.key),false);
 assert.equal(h.scheduleState.pendingRewards315[h.key],undefined);
});
test('partial credit failure retains plan and releases lock; retry uses same credit keys',async()=>{
 let fail=true;const counts={};
 const h=harness(ledger=>async(_,ids,points,key,gems)=>{for(const id of ids){if(id==='b'&&fail)throw Error('interrupted');const k=key+':'+id;if(!ledger[k]){ledger[k]={points,gems};counts[id]=(counts[id]||0)+1;}}return [];});
 await h.ctx.retryArcadeRewards315({});
 assert.ok(h.scheduleState.pendingRewards315[h.key]);
 assert.equal(h.ctx.liveRewardKeys315.has(h.key),false);
 fail=false;await h.ctx.retryArcadeRewards315({});
 assert.deepEqual(counts,{a:1,b:1});
 assert.equal(h.scheduleState.pendingRewards315[h.key],undefined);
});
test('podium ties preserve competition ranking',()=>{
 const h=harness(()=>async()=>[]);
 const ranks=h.ctx.ranked([{score:5},{score:10},{score:10},{score:1}]);
 assert.equal(Array.from(ranks,x=>x.rank).join(','),'1,1,3,4');
});

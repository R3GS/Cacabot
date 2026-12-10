'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {chooseScheduleSnapshot,confirmScheduleBackup}=require('../arcade-admin.js');
const snapshot=(stamp,overrides)=>({weekKey:'2026-12-07',order:['cavale'],started:{},daily:{},updatedAt315:stamp,overrides315:overrides});
const planned={'2026-12-10':{game:'vote',endMinute:1290},'2026-12-21':{game:'fmk',endMinute:1290}};
test('a confirmed remote schedule survives loss of the local file during deployment',()=>{
    const remote=JSON.parse(JSON.stringify(snapshot(2,planned)));
    assert.deepEqual(chooseScheduleSnapshot(null,remote).overrides315,planned);
});
test('newest complete snapshot wins; cancellation is not resurrected',()=>{
    const old=snapshot(1,planned),cancelled=snapshot(2,{});
    assert.deepEqual(chooseScheduleSnapshot(old,cancelled).overrides315,{});
    assert.deepEqual(chooseScheduleSnapshot(cancelled,old).overrides315,{});
    assert.deepEqual(chooseScheduleSnapshot({updatedAt315:999,overrides315:{}},old).overrides315,planned);
    assert.deepEqual(chooseScheduleSnapshot(old,{...cancelled,overrides315:[]}).overrides315,planned);
});
test('confirmation waits for the real remote backup',async()=>{
    let release,done=false;
    const pending=confirmScheduleBackup({flush:()=>new Promise(resolve=>{release=resolve;})},true).then(result=>{done=result;});
    await Promise.resolve();
    assert.equal(done,false);release();await pending;assert.equal(done,true);
});
test('failed remote write is not falsely confirmed',async()=>{
    assert.equal(await confirmScheduleBackup({flush:async()=>{throw Error('offline');}},true),false);
    assert.equal(await confirmScheduleBackup({flush:async()=>{throw Error('must not run');}},false),false);
});

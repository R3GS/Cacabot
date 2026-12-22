'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {needsTransitionRecovery,forceDecision}=require('../arcade-recovery');
for(const game of ['vitrine','cavale','devine','undercover','fmk','classement']){
 test(game+' restores interrupted transitions without interrupting active phases',()=>{
  const session={game,phase:'game',transitionAt315:1000,state:{}};
  assert.equal(needsTransitionRecovery(session),true);
  for(const guard of ['restoring315','restarting315','stopVoteActive','resumeTimer315','advancePhase']){
   assert.equal(needsTransitionRecovery({...session,[guard]:true}),false,guard);
  }
  assert.equal(needsTransitionRecovery({...session,phase:'closed'}),false);
  assert.equal(forceDecision({ready:true,active:session,now:62000}),'stalled');
  assert.equal(forceDecision({ready:true,active:{...session,working315:true},now:62000}),'active');
  assert.equal(forceDecision({ready:true,active:{...session,resumeTimer315:true},now:62000}),'active');
  assert.equal(forceDecision({ready:true,active:{...session,restoring315:true},now:62000}),'retry');
 });
}

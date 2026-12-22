'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {publishWithTextFallback}=require('../arcade-visuals');
const {isRestartNotice,shouldAnnounceRestart}=require('../arcade-restart-notices');
test('confirmed visual failure publishes playable text fallback once',async()=>{
 let calls=0;
 const result=await publishWithTextFallback(async()=>{throw Object.assign(Error('missing'),{code:'ARCADE_VISUAL_INVALID'});},async()=>{calls++;return 'panel';});
 assert.equal(result,'panel');assert.equal(calls,1);
});
test('ambiguous transport failure never duplicates a live panel',async()=>{
 await assert.rejects(publishWithTextFallback(async()=>{throw Error('timeout');},async()=>assert.fail('duplicate')),/timeout/);
});
test('legacy restart spam is recognized only for bot messages',()=>{
 const content='🔄 **Redémarrage imminent de Cacabot !** Veuillez patienter quelques secondes avant de reprendre la partie.';
 assert.equal(isRestartNotice({author:{id:'bot'},content},'bot'),true);
 assert.equal(isRestartNotice({author:{id:'user'},content},'bot'),false);
 for(const phase of ['lobby','starting','closed','continue'])assert.equal(shouldAnnounceRestart({phase}),false);
});

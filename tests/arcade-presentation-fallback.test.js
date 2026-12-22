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

test('restart capture reuses exact cached bytes with numeric string size',async()=>{
 const {downloadFiles}=require('../arcade-visuals');
 const file={name:'lobby.png',attachment:Buffer.from('canvas')};
 const message={attachments:new Map([['1',{name:file.name,size:String(file.attachment.length),url:'invalid-url'}]])};
 assert.deepEqual(await downloadFiles(message,[file]),[file]);
});

test('shared Canvas retry recovers from an empty first render',async()=>{
 const {retryRender}=require('../arcade-visuals');let attempts=0;
 const result=await retryRender(async()=>++attempts===1?Buffer.alloc(0):Buffer.from('canvas'));
 assert.equal(attempts,2);assert.equal(result.toString(),'canvas');
});
test('shared Canvas retry stops after two failures',async()=>{
 const {retryRender}=require('../arcade-visuals');let attempts=0;
 await assert.rejects(retryRender(async()=>{attempts++;throw Error('render failed');}),/render failed/);
 assert.equal(attempts,2);
});

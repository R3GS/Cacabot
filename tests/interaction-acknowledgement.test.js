'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {createInteractionGuard,createConsumedControls}=require('../interaction-guard.js');
const {observeInteraction,interactionKey}=require('../performance315.js');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const range=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,a);return s.slice(i,j);};
const click=(id,user='u',customId='button',message='m')=>({id,user:{id:user},customId,message:{id:message}});

test('rejects duplicate gateway delivery and concurrent same control, but not different players/menus',()=>{
 const guard=createInteractionGuard();
 const a=guard.begin(click('1'));assert.equal(a.state,'accepted');
 assert.equal(guard.begin(click('1')).state,'replay');
 assert.equal(guard.begin(click('2')).state,'busy');
 assert.equal(guard.begin(click('2')).state,'replay');
 const b=guard.begin(click('3','other'));assert.equal(b.state,'accepted');b.finish();
 const c=guard.begin(click('4','u','other'));assert.equal(c.state,'accepted');c.finish();
 const d=guard.begin(click('5','u','button','different'));assert.equal(d.state,'accepted');d.finish();
 a.finish();a.finish();assert.equal(guard.begin(click('1')).state,'replay');
 assert.equal(guard.begin(click('6')).state,'accepted');
});
test('single-use receipt is per message/action and only a known non-executed attempt can release it',()=>{
 let time=0;const claim=createConsumedControls({now:()=>time,ttl:100,max:3});
 assert.equal(claim('m','spin'),true);assert.equal(claim('m','spin'),false);
 assert.equal(claim('m','quickskip'),true);assert.equal(claim('m','quickskip'),false);
 claim.release('m','spin');assert.equal(claim('m','spin'),true);
 time=101;assert.equal(claim('m','spin'),true);assert.equal(claim(null,'spin'),false);
});
test('fallback only when unacknowledged, never races an active modal response or deferred response',async()=>{
 let release;
 const i={customId:'roulette_tenter_123456789012345678',createdTimestamp:Date.now(),showModal:()=>new Promise(r=>release=r)};
 const finish=observeInteraction(i);
 assert.equal(interactionKey(i),'interaction:roulette_tenter');
 assert.equal(finish.canFallback(),true);
 const pending=i.showModal();assert.equal(finish.canFallback(),false);release();await pending;
 assert.equal(finish.kind(),'showModal');assert.equal(finish.canFallback(),false);finish();
});
const roulette=read('roulette.js');
const spin=range(roulette,"    if (customId.startsWith('roulette_tenter_')) {","    if (customId.startsWith('roulette_fallback_'))");
function spinHandler(draw,claim){
 return vm.runInNewContext('(async (interaction)=>{const customId=interaction.customId;'+spin+'})',{
  tirerEtConstruireResultatRoulette:draw,claimRouletteControl315:claim,client:{},envoyerPingRedirection:async()=>{},
  memoriserResultatRoulette:()=>{},buildCooldownQuickUsePayload:()=>({content:'cooldown'})
 });
}
test('Tenter sa chance acknowledges before draw, uses follow-up for cooldown and cannot rerun a consumed message',async()=>{
 const log=[];const claim=createConsumedControls();let attempt=0;
 const handle=spinHandler(async()=>{log.push('draw');return ++attempt===1?{cooldown:true,finCooldown:123}:{embeds:[{}],components:[]};},claim);
 const make=()=>({customId:'roulette_tenter_u',user:{id:'u'},message:{id:'m'},deferUpdate:async()=>log.push('ack'),editReply:async()=>log.push('edit'),followUp:async()=>log.push('follow')});
 await handle(make());assert.deepEqual(log,['ack','draw','follow']);
 log.length=0;await handle(make());assert.deepEqual(log,['ack','draw','edit']);
 log.length=0;await handle(make());assert.deepEqual(log,['ack','follow']);
 log.length=0;const i=make();i.message={id:'another'};i.deferUpdate=async()=>{throw Error('expired');};
 await assert.rejects(handle(i),/expired/);assert.deepEqual(log,[]);
});
test('other risky handlers acknowledge before network and preserve response mode',()=>{
 for(const [a,b] of [["    if (customId.startsWith('rlt_quickskip:')) {","    if (customId === 'roulette_tour')"],["    if (customId === 'roulette_tour') {","    if (interaction.customId && interaction.customId.startsWith('rltpts:'))"]]){
  const block=range(roulette,a,b);
  assert.ok(block.search(/await interaction.defer(?:Reply|Update)/)<block.indexOf('await tirerEtConstruireResultatRoulette'));
 }
 const tcg=read('tcg.js');
 for(const [a,b] of [["    if (action === 'negpick'","    if (action === 'holopage'"],["    if (action === 'holopick'","    // ----- CLASSEUR"]]){
  const block=range(tcg,a,b);
  assert.ok(block.indexOf('await interaction.deferUpdate()')<block.indexOf('receipt315('));
  assert.ok(block.indexOf('await interaction.deferUpdate()')<block.indexOf('auditEconomy315('));
 }
 const play=read('play.js');
 const queued=range(play,"} else if(['lock','redrawdeck','redrawconfirm','redrawcancel'].includes(action)","            } else if(action==='rate')");
 assert.match(queued,/session.game==='vitrine'/);
 assert.ok(queued.indexOf('await interaction.deferUpdate()')<queued.indexOf('await enqueue('));
 const router=read('index.js');
 assert.match(router,/reservation315\.finish\?\.\(\);finishPerf315\(\)/);
 assert.match(router,/finishPerf315\.canFallback\(\)/);
});
test('embed handler never swallows a modal belonging to another module',async()=>{
 const source=read('embeds.js');
 const prefix=range(source,'async function handleEmbedInteraction(interaction, client) {','    // 1. Bouton initial');
 const fn=vm.runInNewContext('('+prefix+'return true;})',{EPSYS_ID:'owner'});
 assert.equal(await fn({customId:'sugg_edit:abc',user:{id:'member'}}),false);
 const messages=[];
 assert.equal(await fn({customId:'embed_edit_main',user:{id:'member'},reply:async p=>messages.push(p)}),true);
 assert.equal(messages[0].flags,64);
});

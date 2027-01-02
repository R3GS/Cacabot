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

test('callback diagnostics split gateway, route and REST delay without recording tokens or retrying expired callbacks',async()=>{
 let now=1000;const logs=[];
 const i={customId:'roulette_tenter_123456789012345678',createdTimestamp:100,token:'SECRET',deferUpdate:async()=>{now+=1800;throw Object.assign(Error('SECRET'),{code:10062});}};
 const finish=observeInteraction(i,{now:()=>now,diagnostic:event=>logs.push(event)});
 now+=200;await assert.rejects(i.deferUpdate());assert.equal(finish.canFallback(),false);finish();
 assert.deepEqual(logs[0],{route:'interaction:roulette_tenter',phase:'ack-failed',method:'deferUpdate',code:10062,gatewayMs:900,routingMs:200,restMs:1800,ageMs:2900});
 assert.equal(JSON.stringify(logs).includes('SECRET'),false);
 const {createInteractionDiagnostic}=require('../performance315');const lines=[];
 const log=createInteractionDiagnostic(line=>lines.push(line),{now:()=>now});log(logs[0]);log(logs[0]);assert.equal(lines.length,1);now+=30001;log(logs[0]);assert.equal(lines.length,2);
});
test('a reminder recovers a failed webhook edit without drawing twice or posting a new message',async()=>{
 const log=[];const handle=spinHandler(async()=>{log.push('draw');return {embeds:[{}],components:[]};},createConsumedControls());
 const i={customId:'roulette_tenter_u',user:{id:'u'},message:{id:'m',editable:true,edit:async()=>log.push('message-edit')},deferUpdate:async()=>log.push('ack'),editReply:async()=>{log.push('webhook-edit');throw Error('network');},followUp:async()=>log.push('follow')};
 await handle(i);assert.deepEqual(log,['ack','draw','webhook-edit','message-edit']);
 log.length=0;await handle(i);assert.deepEqual(log,['ack','follow']);
});
test('private reminder panels never fall back to a public channel message',async()=>{
 let draws=0,edits=0;const handle=spinHandler(async()=>{draws++;return {embeds:[{}],components:[]};},createConsumedControls());
 const i={customId:'roulette_tenter_u',user:{id:'u'},message:{id:'private',editable:true,flags:{has:()=>true},edit:async()=>edits++},deferUpdate:async()=>{},editReply:async()=>{throw Error('network');}};
 await assert.rejects(handle(i),/network/);assert.equal(draws,1);assert.equal(edits,0);
});
test('profile, inventory targeting and suggestion state acknowledge before remote calls or mutations',()=>{
 const activity=read('activity.js'),profile=range(activity,"if (interaction.isButton() && interaction.customId.startsWith('prof_tab_'))",'// Boutons Actif');
 assert.ok(profile.indexOf('await interaction.deferUpdate()')<profile.indexOf('await interaction.client.users.fetch'));
 const target=range(roulette,"    if(customId.startsWith('rlt_target:')",'    // Gestion du menu de sélection contextuel');
 assert.ok(target.indexOf('if(!opensModal)await interaction.deferUpdate()')<target.indexOf('await interaction.guild?.members.fetch'));
 assert.match(target,/return interaction.showModal\(modal\)/);
 const suggestion=range(read('suggestion.js'),'    // 2. Votes des membres','// Use exactly the same embed');
 assert.ok(suggestion.indexOf('await interaction.deferUpdate()')<suggestion.indexOf('data.pour ='));
});

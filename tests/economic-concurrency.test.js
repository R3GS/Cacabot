'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const source=fs.readFileSync(require.resolve('../tcg.js'),'utf8');
const indexSource=fs.readFileSync(require.resolve('../index.js'),'utf8');
function slice(start,end){
 const a=source.indexOf(start),b=source.indexOf(end,a+start.length);
 assert.ok(a>=0&&b>a,start);return source.slice(a,b);
}
function barrier(){let release;const promise=new Promise(r=>{release=r});return {promise,release};}
const quiet={error(){},warn(){}};
function evaluate(body,context){return vm.runInNewContext(body,context);}
const wrapper=slice('async function handleTcgInteraction(interaction)', 'async function handleTcgInteractionInner(interaction)');
const busy=slice('function isTcgEconomicBusy315(uid)', 'const economyActions315');
const actions=slice('const economyActions315 =','async function persistEconomicMutation315');
const receipts=slice('function receipt315(u,key)', 'function fresh315(id)');
const market=slice("        if (action === 'marketbuy' && interaction.isButton()) {","        if (action === 'recyclehub'");
const recycle=slice("        if(['recycledetails','recyclesummary','recycleapply']", '        return false;\n    }\n\n    // Les actions personnelles');
class Builder{addComponents(){return this}setCustomId(){return this}setLabel(){return this}setEmoji(){return this}setStyle(){return this}setDisabled(){return this}setColor(){return this}setTitle(){return this}setDescription(){return this}}
function economyContext(users,extra={}){
 const ctx={economyBusy315:new Set(),economyTasks315:new Set(),boostersEnCours:new Set(),boosterShutdown:false,EPSYS_ID:'admin',TCGX_SANDBOX_ID:'sandbox',isSandboxId:id=>id==='sandbox',getOrCreateTcgUser:id=>users[id],replySilent:async(i,p)=>i.reply(p),auditBalance315:()=>true,auditEconomy315(){},fresh315:()=>true,console:quiet,
 P315:{ensure:u=>u.progress??={},stat(){},acquire:()=>({notes:[],newCount:0})},progress315:()=>({notes:[]}),getOrEnsureCommunityQuest:()=>({}),progressCommunityQuest:async()=>{},tcgBridge:{demanderSauvegarde(){}},client:{},getCardByIdAny:id=>({id}),wrappedRecordPurchase315(){},checkAndGrantCompletionMilestones(){},ButtonBuilder:Builder,EmbedBuilder:Builder,ActionRowBuilder:Builder,ButtonStyle:{},buildCloseButton(){},marketRestockAt:()=>42,MARKET_STOCK_LIMIT:10,refreshMarketOrigin:async()=>{},...extra};
 return vm.createContext(ctx);
}
function interaction(uid,action,args,msg='m',ack=Promise.resolve()){
 const messages=[];
 return {customId:['tcg',action,uid,...args].join(':'),user:{id:uid},message:{id:msg},isButton:()=>true,deferUpdate:()=>ack,reply:async p=>messages.push(p.content),followUp:async p=>messages.push(p.content),editReply:async()=>{},messages};
}
function install(ctx,branch){
 vm.runInContext(actions+receipts+wrapper+'\nasync function handleTcgInteractionInner(interaction){const parts=interaction.customId.split(\':\'),action=parts[1],marketUserId=parts[2];'+branch+'\nreturn false;}',ctx);
}
test('real market branch: last stock and duplicate clicks cannot oversell or double debit',async()=>{
 const users={a:{gems:20,cards:{}},b:{gems:20,cards:{}}},card={id:'c',name:'Carte'},entry={stock:1};
 const ack=barrier(),save=barrier();
 const ctx=economyContext(users,{cardById:new Map([['c',card]]),isMarketListed:()=>true,quoteMarketCard:()=>({price:10,entry}),finishEconomicUpdate315:()=>save.promise});
 install(ctx,market);
 const a=interaction('a','marketbuy',['c','0','10'],'a',ack.promise);
 const b=interaction('b','marketbuy',['c','0','10'],'b',ack.promise);
 const p=ctx.handleTcgInteraction(a),q=ctx.handleTcgInteraction(b);
 const dup=interaction('a','marketbuy',['c','0','10'],'a');
 await ctx.handleTcgInteraction(dup);assert.match(dup.messages[0],/déjà en cours/);
 ack.release();await q; // b sees the stock depleted by a, which waits for save
 assert.equal(entry.stock,0);assert.equal(users.a.gems,10);assert.equal(users.b.gems,20);assert.equal(users.a.cards.c,1);
 save.release();await p;assert.equal(ctx.economyBusy315.size,0);
 // A late replay cannot charge when the same receipt is available again.
 entry.stock=1;await ctx.handleTcgInteraction(a);
 assert.equal(users.a.gems,10);assert.equal(entry.stock,1);assert.match(a.messages.at(-1),/déjà été validé/);
});
test('real recycle branch serializes against an overlapping economic click and prevents replay',async()=>{
 const users={a:{gems:2,cards:{c:3}}},ack=barrier(),save=barrier();
 const ctx=economyContext(users,{recyclePlan315:(_id,u)=>({hash:String(u.cards.c),copies:u.cards.c-1,payout:(u.cards.c-1)*2,rows:[{id:'c',count:u.cards.c-1}]}),withMarketPanelQueue:(_key,fn)=>fn(),buildRecycleHub:()=>({embeds:[new Builder()]}),finishEconomicUpdate315:()=>save.promise});
 install(ctx,recycle);
 const i=interaction('a','recycleapply',['nonce','3'],'a',ack.promise);
 const p=ctx.handleTcgInteraction(i);
 const duplicate=interaction('a','recycleapply',['nonce','3']);
 await ctx.handleTcgInteraction(duplicate);assert.match(duplicate.messages[0],/déjà en cours/);
 ack.release();await new Promise(setImmediate);assert.equal(users.a.cards.c,1);assert.equal(users.a.gems,6);
 save.release();await p;await ctx.handleTcgInteraction(i);assert.equal(users.a.gems,6);
});
test('old booster Skip must not release a newer opening lock',async()=>{
 const branch=slice("    if (action === 'bstep' && interaction.isButton()) {","    // ----- SECONDE CHANCE");
 const session={userId:'a',cards:['c'],step:0},lock=new Set(['a']);
 const ctx={boostersEnCours:lock,boosterSessions:new Map([['old',session]]),canControlTcgOwner:()=>true,clearCard3AutoRecapTimer(){},buildTcgMemberProxy(){},buildBoosterStepPayload:async()=>({}),triggerSessionPantheonIfNeeded:async()=>{},client:{}};
 const run=evaluate('(async function(interaction){const action="bstep",parts=["tcg","bstep","skip","a"];'+branch+'})',ctx);
 await run({user:{id:'a'},message:{id:'old'},isButton:()=>true,deferUpdate:async()=>{},editReply:async()=>{}});
 assert.equal(session.step,1);assert.ok(lock.has('a'));
});
test('booster delta preserves simultaneous point, inventory and nested statistic credits',()=>{
 const apply=evaluate(slice('function applyBoosterChanges(', 'async function publishBoosterAbort')+'\napplyBoosterChanges', {});
 const before={booster:1,stats:{opened:4},points:10},after={booster:0,stats:{opened:5},points:18},live={booster:3,stats:{opened:4},points:30};
 apply(live,before,after);assert.deepEqual(live,{booster:2,stats:{opened:5},points:38});
});
test('administrative changes cannot remove a reserved booster or card during opening',async()=>{
 const users={a:{cards:{c:2},inventory:{booster:1}}},ctx=economyContext(users,{cardById:new Map([['c',{}]]),tcgBridge:{getTcgData:()=>({users})},tcgAdminSessions:new Map([['s',{target:'a',expires:Date.now()+10000}]]),GUILD_ID:'g',getStoreData:()=>({users})});
 vm.runInContext(busy+slice('function dashboardSetCard315(', 'module.exports =')+slice('async function tcgAdminInteraction(', 'async function handleAdminTcgCommand('),ctx);
 ctx.boostersEnCours.add('a');assert.equal(ctx.dashboardSetCard315('a','c',2,0),'conflict');assert.equal(users.a.cards.c,2);
 const messages=[];
 await ctx.tcgAdminInteraction({user:{id:'admin'},guildId:'g',isModalSubmit:()=>true,reply:async p=>messages.push(p.content)},['tcg','admin','s','applyfield~inventory~booster']);
 assert.match(messages[0],/en cours/);assert.equal(users.a.inventory.booster,1);
 // Exercise the real Dashboard balance/inventory mutation branch.
 const start=indexSource.indexOf('            const user=tcgData.users?.[a.target];'),end=indexSource.indexOf('        },\n        getCommunityData:',start);
 const apply=evaluate('(async function(a,inventoryKey){'+indexSource.slice(start,end)+'})',{tcgData:{users},require:()=>({isTcgEconomicBusy315:ctx.isTcgEconomicBusy315}),reject:r=>r,valid:Number.isSafeInteger,saveAll:async()=>{},demanderSauvegarde(){}});
 assert.equal(await apply({target:'a',expected:1,value:0},'booster'),'conflict');assert.equal(users.a.inventory.booster,1);
 ctx.boostersEnCours.delete('a');assert.equal(ctx.dashboardSetCard315('a','c',2,0),null);
 assert.equal((await apply({target:'a',expected:1,value:0},'booster')).state,'success');
 assert.equal(users.a.inventory.booster,0);
});
test('two simultaneous trade confirmations share one nonce, preserving an existing vote; retry after network failure',async()=>{
 const users={a:{cards:{c:1},points:0},b:{cards:{},points:0}},network=barrier();
 let announcements=0,fail=false;
 const ctx=economyContext(users,{require,isTradeFreeModeActive:()=>false,getTradePointOffer:()=>0,persoById:new Map(),cardById:new Map(),RARITY_ORDER:{},buildTradeUnfairConfirmPayload:t=>t.unfairConfirm.nonce,sendSilent:async()=>{announcements++;await network.promise;if(fail)throw Error('offline')},refreshTradePanel:async()=>{}});
 vm.runInContext(slice('async function executeTradeIfBothLocked(', 'const annoncesPointsEchangeEnCours'),ctx);
 const makeTrade=()=>({initiatorId:'a',targetId:'b',offers:{a:['c'],b:[]},lockedOffers:{a:true,b:true}});
 const t=makeTrade(),p=ctx.executeTradeIfBothLocked({},t,{});
 const nonce=t.unfairConfirm.nonce;t.unfairConfirm.votes.a=true;
 await ctx.executeTradeIfBothLocked({},t,{});assert.equal(t.unfairConfirm.nonce,nonce);assert.equal(t.unfairConfirm.votes.a,true);assert.equal(announcements,1);
 network.release();await p;assert.equal(users.a.cards.c,1);
 fail=true;const t2=makeTrade();await ctx.executeTradeIfBothLocked({},t2,{});assert.equal(t2.unfairConfirm,null);assert.equal(t2.lockedOffers.a,false);assert.equal(t2.lockedOffers.b,false);
});
test('two actual trade transfers competing for the last card cannot spend it twice',async()=>{
 const users={a:{cards:{c:1},points:0,stats:{}},b:{cards:{d:1},points:0,stats:{}},c:{cards:{e:1},points:0,stats:{}}},save=barrier();
 const ctx=economyContext(users,{require,POINTS_PER_TRADE:5,isTradeFreeModeActive:()=>true,getTradePointOffer:()=>0,persoById:new Map(),cardById:new Map(),RARITY_ORDER:{},P315:{acquire:()=>({notes:[],newCount:0}),stat(){},tradeReward:()=>true},wrappedRecordTrade315(){},parisDateKey:()=>'',persistEconomicMutation315:()=>save.promise,getPublicSets:()=>{throw Error('network offline after transfer')},sendSilent:async()=>({id:'decision'}),refreshTradePanel:async()=>{},buildPostTradeDecisionPayload:()=>({})});
 vm.runInContext(slice('async function executeTradeIfBothLocked(', 'const annoncesPointsEchangeEnCours'),ctx);
 const t1={initiatorId:'a',targetId:'b',offers:{a:['c'],b:['d']},lockedOffers:{a:true,b:true}};
 const t2={initiatorId:'a',targetId:'c',offers:{a:['c'],c:['e']},lockedOffers:{a:true,c:true}};
 const p=ctx.executeTradeIfBothLocked({id:'one'},t1,{});
 assert.equal(await ctx.executeTradeIfBothLocked({id:'two'},t2,{}),false);
 assert.equal(users.a.cards.c,undefined);assert.equal(users.b.cards.c,1);assert.equal(users.c.cards.c,undefined);
 assert.equal(users.a.cards.d,1);assert.equal(users.c.cards.e,1);assert.equal(t1.tradeCount,1);
 save.release();assert.equal(await p,true);assert.equal(t1.finalizing,false);
});

'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {createItemFlows,eligibleTargets,isEligibleTarget}=require('../roulette-item-flow');
const source=fs.readFileSync(require.resolve('../roulette.js'),'utf8');
const scope={owner:'u',guild:'g',channel:'c'};
test('item confirmations are scoped, single use and fail closed on expiry/restart',()=>{
 let now=0,n=0;const store=createItemFlows({now:()=>now,ttl:100,token:()=>String(++n)});
 const a=store.create(scope,{item:'shield',stage:'confirm'});
 assert.equal(store.take(a.id,{...scope,owner:'other'}),null);assert.equal(store.take(a.id,{...scope,channel:'other'}),null);assert.equal(store.take(a.id,scope,'target'),null);
 assert.equal(store.take(a.id,scope,'confirm'),a);assert.equal(store.take(a.id,scope),null);
 const b=store.create(scope,{item:'poison',stage:'target'});now=101;assert.equal(store.take(b.id,scope),null);assert.equal(createItemFlows().get(b.id,scope),null);
});
function member(id,{role=true,bot=false}={}){return {id,displayName:id,user:{username:id,bot},roles:{cache:new Set(role?['r']:[])}};}
test('candidate list excludes author, bots and members without Roulette role; no artificial 25-member cap',()=>{
 const good=Array.from({length:31},(_,i)=>member('v'+i));const members=[member('u'),member('no',{role:false}),member('bot',{bot:true}),...good];
 const guild={members:{cache:new Map(members.map(m=>[m.id,m]))}};
 assert.equal(eligibleTargets(guild,'u','r').length,31);assert.equal(isEligibleTarget(members[1],'u','r'),false);
});
class Builder{constructor(){this.components=[];}setCustomId(v){this.id=v;return this;}setLabel(v){this.label=v;return this;}setStyle(){return this;}setDisabled(){return this;}setPlaceholder(){return this;}setTitle(){return this;}setMaxLength(){return this;}setRequired(){return this;}addOptions(v){this.options=v;return this;}addComponents(...v){this.components.push(...v);return this;}}
function setup(){
 let seq=0,stock=2,transfers=0,active=true,shield=0,fetchTarget=member('v');const events=[];
 const store=createItemFlows({token:()=>String(++seq)}),cache=new Map([['u',member('u')],['v',fetchTarget],['no',member('no',{role:false})]]);
 const guild={id:'g',members:{cache,fetch:async()=>fetchTarget}};
 const ctx={require:()=>({createItemFlows:()=>store,isEligibleTarget,eligibleTargets}),ButtonBuilder:Builder,ActionRowBuilder:Builder,StringSelectMenuBuilder:Builder,ModalBuilder:Builder,TextInputBuilder:Builder,ButtonStyle:{Secondary:2,Success:3,Danger:4},TextInputStyle:{Short:1},MessageFlags:{SuppressNotifications:4096},ROULETTE_ROLE_JOUEUR_ID:'r',ROULETTE_ITEMS_METADATA:{echangeurPoison:{label:'poison',desc:'transfer'},bouclier_1:{label:'shield',desc:'shield'},pseudoChoix:{label:'pseudo',desc:'pseudo'},epingleSalon:{label:'pin',desc:'pin'}},RLT_TARGET_ITEMS:new Set(['pseudoChoix']),rouletteInventaire:new Map(),rouletteItemStatus:()=>0,listerMalusActifs:()=>active?[{key:'uwu',label:'UwU',dureeRestante:120000}]:[],estProtegeAntiAcharnement:()=>false,bridge:{demanderSauvegarde(){},trackBattlePassProgress(){}},rouletteBouclierActif:{get:()=>shield,set:(_,v)=>{shield=v;}},roulettePseudoLock:new Map(),rouletteEpingleCollectors:new Map(),rouletteLettreInterdite:new Map(),rouletteLeetUntil:new Map(),rouletteUwuUntil:new Map(),rouletteEmojiUntil:new Map(),rouletteTransfos:new Map(),estSalonExcluMalusTexte:()=>true,estMessageExempte:()=>false,deverrouillerSucces(){},crediterInventaireRoulette:()=>{stock++;},consommerInventaireRoulette:()=>{if(!stock)return false;stock--;events.push('debit');return true;},transfererMalus:()=>{transfers++;active=false;events.push('transfer');return {nomMalus:'UwU'};},enregistrerRedirectRecu(){},notifierMpInteractionRoulette(){}};
 Object.defineProperty(ctx.rouletteInventaire,'get',{value:()=>({echangeurPoison:stock,bouclier_1:stock,pseudoChoix:stock,epingleSalon:stock})});
 const a=source.indexOf('const {createItemFlows,isEligibleTarget,eligibleTargets}='),b=source.indexOf('async function handleRouletteButton(',a);
 vm.createContext(ctx);vm.runInContext(source.slice(a,b),ctx);
 const interact=(id,values=[])=>({customId:id,user:{id:'u'},member:{displayName:'U'},guild,guildId:'g',channelId:'c',channel:{send:async()=>{}},values,reply:async p=>{events.push(p);return true;},deferUpdate:async()=>events.push('ack'),editReply:async p=>{events.push(p);return true;},followUp:async p=>{events.push(p);return true;},isModalSubmit:()=>false,showModal:async p=>{events.push(p);return true;},fields:{getTextInputValue:()=> 'new name'}});
 return {ctx,store,events,interact,stock:()=>stock,transfers:()=>transfers,setActive:v=>active=v,setShield:v=>shield=v,setTarget:v=>fetchTarget=v,shield:()=>shield};
}
async function selectPoison(s){
 await s.ctx.startRouletteItemFlow(s.interact(''),'echangeurPoison');assert.equal(s.stock(),2);
 await s.ctx.handleRouletteItemFlow(s.interact('rlt_item:1:malus',['uwu']),{});assert.equal(s.stock(),2);
 await s.ctx.handleRouletteItemFlow(s.interact('rlt_item:1:target',['no']),{});assert.equal(s.stock(),2);
 await s.ctx.handleRouletteItemFlow(s.interact('rlt_item:1:target',['v']),{});assert.equal(s.stock(),2);
}
test('poison selection, rejection and cancellation never consume an item',async()=>{const s=setup();await selectPoison(s);await s.ctx.handleRouletteItemFlow(s.interact('rlt_item:1:cancel'),{});assert.equal(s.stock(),2);assert.equal(s.transfers(),0);});
test('successful poison commit consumes exactly one item even after repeat confirmation',async()=>{const s=setup();await selectPoison(s);await s.ctx.handleRouletteItemFlow(s.interact('rlt_item:1:confirm'),{});await s.ctx.handleRouletteItemFlow(s.interact('rlt_item:1:confirm'),{});assert.equal(s.stock(),1);assert.equal(s.transfers(),1);assert.ok(s.events.indexOf('debit')<s.events.indexOf('transfer'));});
test('role loss, expired malus or shield after target selection do not debit stock',async()=>{for(const scenario of ['role','expiry','shield']){const s=setup();await selectPoison(s);if(scenario==='role')s.setTarget(member('v',{role:false}));if(scenario==='expiry')s.setActive(false);if(scenario==='shield')s.setShield(1);await s.ctx.handleRouletteItemFlow(s.interact('rlt_item:1:confirm'),{});assert.equal(s.stock(),2,scenario);assert.equal(s.transfers(),0);}});
test('instant items require a distinct confirmation; no selection consumes stock',async()=>{const s=setup();await s.ctx.startRouletteItemFlow(s.interact(''),'bouclier_1');assert.equal(s.stock(),2);assert.equal(await s.ctx.handleRouletteItemFlow(s.interact('rlt_item:1:confirm'),{}),false);assert.equal(s.stock(),2);assert.ok(s.store.take('1',scope,'confirm'));assert.equal(s.store.take('1',scope),null);});

test('pseudo modal is opened before debit; failed rename restores the stock',async()=>{
 const s=setup();await s.ctx.startRouletteItemFlow(s.interact(''),'pseudoChoix');await s.ctx.handleRouletteItemFlow(s.interact('rlt_item:1:target',['v']),{});await s.ctx.handleRouletteItemFlow(s.interact('rlt_item:1:confirm'),{});assert.equal(s.stock(),2);
 s.setTarget({...member('v'),setNickname:async()=>{throw Error('forbidden');}});const modal=s.interact('rlt_item:1:pseudo');modal.isModalSubmit=()=>true;await s.ctx.handleRouletteItemFlow(modal,{});assert.equal(s.stock(),2);assert.equal(s.ctx.roulettePseudoLock.size,0);
});
test('actual immediate activation branch debits once after successful confirmation, not on selection',async()=>{
 const s=setup(),a=source.indexOf("    if (customId.startsWith('rlt_claim_menu_') || customId.startsWith('rlt_item:')) {"),b=source.indexOf("    if (customId.startsWith('rlt_claim_freeroll_'))",a);
 const handler=vm.runInContext('(async(interaction)=>{const customId=interaction.customId;const client={};'+source.slice(a,b)+'})',s.ctx);
 await handler(s.interact('rlt_claim_menu_u',['bouclier_1']));assert.equal(s.stock(),2);assert.equal(s.shield(),0);
 await handler(s.interact('rlt_item:1:confirm'));assert.equal(s.stock(),1);assert.equal(s.shield(),1);
 await handler(s.interact('rlt_item:1:confirm'));assert.equal(s.stock(),1);assert.equal(s.shield(),1);
});

test('pin confirmation and collector timeout keep stock; selecting a message debits once and failed pin refunds',async()=>{
 for(const outcome of ['timeout','success','failure']){
  const s=setup(),a=source.indexOf("    if (customId.startsWith('rlt_claim_menu_') || customId.startsWith('rlt_item:')) {"),b=source.indexOf("    if (customId.startsWith('rlt_claim_freeroll_'))",a),callbacks={};
  const handler=vm.runInContext('(async(interaction)=>{const customId=interaction.customId;const client={};'+source.slice(a,b)+'})',s.ctx);
  await handler(s.interact('rlt_claim_menu_u',['epingleSalon']));const confirm=s.interact('rlt_item:1:confirm');confirm.channel.createMessageCollector=()=>({on:(name,fn)=>{callbacks[name]=fn;}});await handler(confirm);assert.equal(s.stock(),2);
  if(outcome==='timeout'){callbacks.end({size:0},'time');assert.equal(s.stock(),2);continue;}
  await callbacks.collect({channel:{},pin:async()=>{if(outcome==='failure')throw Error('forbidden');},reply:async()=>{}});callbacks.end({size:1},'limit');assert.equal(s.stock(),outcome==='success'?1:2);
 }
});

const test=require('node:test');
const assert=require('node:assert/strict');
const S=require('../secret-pantheon');
const uid='123456789012345678',partner='223456789012345678',msg='323456789012345678',at=1700000000000;
const lookup=id=>({'2-S1':{id,rarity:'Secrète'},'2-S2':{id,rarity:'Secrète'},'2-1':{id,rarity:'Commune'}}[id]);
test('historique 96h : preuve datée, déduplication et reprise JSON',()=>{
  const data={economyAudit315:[{action:'booster',uid,at,messageId:msg,cards:['2-1','2-S1'],godPack:true},{action:'booster',uid,at:at-S.WINDOW_MS-1,messageId:'423456789012345678',cards:['2-S2']}],recentOpenings:[{userId:uid,messageId:msg,setNumber:2,timestamp:at+10,cards:[{id:'2-S1'}]}],firstDiscoveryRegistry:{'2-S1':{userId:uid,messageId:msg,timestamp:at-10},'2-S2':{preExisting:true,timestamp:at}}};
  S.recoverHistory(data,lookup,at-S.WINDOW_MS,at+100);
  const events=Object.values(S.ledger(data).events);
  assert.equal(events.length,1);assert.equal(events[0].at,at);
  const restored=JSON.parse(JSON.stringify(data));S.recoverHistory(restored,lookup,at-S.WINDOW_MS,at+100);assert.equal(Object.keys(S.ledger(restored).events).length,1);
});
test('seconde chance, fidélité et échanges réels, sandbox ignoré',()=>{
  const data={};
  S.fromAudit(data,{action:'secondchance',uid,at,messageId:msg,to:'2-S1'},lookup);
  S.fromAudit(data,{action:'secret-fidelity',uid,at,messageId:msg,cardId:'2-S1'},lookup);
  S.fromAudit(data,{action:'trade',uid,partner,at,threadId:msg,given:{'2-S2':2},received:{'2-S1':1}},lookup);
  S.fromAudit(data,{action:'booster',uid:'sandbox-test',at,messageId:msg,cards:['2-S1']},lookup);
  const events=Object.values(S.ledger(data).events);assert.equal(events.length,4);assert.equal(events.find(e=>e.userId===partner).quantity,2);
});
test('récapitulatif Discord : identité vérifiée par bouton, pas par pseudo',()=>{
  const message={id:msg,createdTimestamp:at,author:{id:'bot'},embeds:[{title:'📊 Récapitulatif du Booster Set 2',description:'🔮 **2-S1** — **Une secrète** • 🆕'}],components:[{components:[{customId:'tcg:bstep:back3:'+uid}]}]};
  assert.deepEqual(S.recapEvidence(message,'bot',lookup),[{userId:uid,cardId:'2-S1',messageId:msg,at,source:'booster'}]);
  assert.deepEqual(S.recapEvidence({...message,components:[]},'bot',lookup),[]);
  assert.deepEqual(S.recapEvidence(message,'other',lookup),[]);
});
test('centrage exact sur les pixels alpha, proportions conservées',()=>{
  const pixels=new Uint8ClampedArray(10*8*4);pixels[(2*10+1)*4+3]=255;pixels[(5*10+3)*4+3]=1;
  const b=S.visibleBounds(pixels,10,8);assert.deepEqual(b,{x:1,y:2,w:3,h:4});
  const d=S.centeredRect(b,1080,720,820,574);assert.equal(d.x+d.w/2,540);assert.equal(d.y+d.h/2,360);assert.equal(d.w/d.h,3/4);
  assert.throws(()=>S.visibleBounds(new Uint8ClampedArray(4),1,1));
});
test('historique importé par pseudo : aucune attribution sans preuve indépendante',()=>{
 const data={recentOpenings:[{userId:uid,messageId:msg,timestamp:at,cards:[{id:'2-S1'}]}]};
 S.recoverHistory(data,lookup,at-100,at+100);
 assert.equal(Object.keys(S.ledger(data).events).length,0);
});
test('reprise : intention sauvegardée avant envoi et reçu empêchant un doublon',async()=>{
 const event={key:'secret:example'},receipts={},calls=[];
 let fail=true;
 const opts={now:()=>at,save:async()=>{calls.push('save');if(fail)throw Error('offline');},receipt:k=>receipts[k],publish:async e=>{calls.push('send');receipts[e.key]=msg;}};
 await assert.rejects(S.deliverEvent(event,opts),/offline/);
 assert.deepEqual(calls,['save']);assert.equal(event.sentAt,undefined);
 fail=false;await S.deliverEvent(event,opts);
 assert.deepEqual(calls,['save','save','send','save']);
 const restored={key:event.key,publishSince:event.publishSince};
 await S.deliverEvent(restored,opts);
 assert.equal(calls.filter(c=>c==='send').length,1);assert.equal(restored.sentAt,at);
});

test('rotation des messages : chaque variante avant le retour, même texte après redémarrage',()=>{
  const state={},events=Array.from({length:S.SECRET_MESSAGE_COUNT},()=>({}));
  const indexes=events.map(e=>S.reserveMessageVariant(state,e));
  assert.equal(new Set(indexes).size,S.SECRET_MESSAGE_COUNT);
  assert.equal(state.nextMessageVariant,0);
  const restored=JSON.parse(JSON.stringify({state,event:events[2]}));
  assert.equal(S.reserveMessageVariant(restored.state,restored.event),2);
  assert.equal(restored.state.nextMessageVariant,0);
  const messages=indexes.map(v=>S.announcementText(uid,{id:'2-S1',name:'Trésor'},1,v));
  assert.equal(new Set(messages.map(m=>m.title)).size,S.SECRET_MESSAGE_COUNT);
  assert.equal(new Set(messages.map(m=>m.description)).size,S.SECRET_MESSAGE_COUNT);
  for(const m of messages){assert.match(m.description,/2-S1 — Trésor/);assert.ok(!m.description.includes('{carte}'));}
});
test('mention réelle ciblée dans le contenu, aucun ping en test',()=>{
  const card={id:'2-S2',name:'Secret'};
  const live=S.announcementText(uid,card,2,0,true),preview=S.announcementText(uid,card,2,0,false);
  assert.equal(live.content,'✦ Félicitations à <@'+uid+'> !');
  assert.deepEqual(live.allowedMentions,{parse:[],users:[uid],roles:[],repliedUser:false});
  assert.deepEqual(preview.allowedMentions.users,[]);
  assert.equal(preview.content,live.content);assert.equal(preview.description,live.description);
  assert.match(live.description,/2 exemplaires/);
});

test('dimensions adaptatives : portrait, paysage, carré et arrondi pixel',()=>{
 for(const [w,h,width,height] of [[750,1050,870,1218],[1050,750,1218,870],[500,500,580,580],[34,30,40,35]]){
  const b={w,h};assert.deepEqual(S.adaptiveSize(b),{width,height});
  const d=S.centeredRect(b,width,height,w,h);assert.equal(d.w,w);assert.equal(d.h,h);assert.equal(d.x+d.w/2,width/2);assert.equal(d.y+d.h/2,height/2);
 }
});

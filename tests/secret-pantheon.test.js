const test=require('node:test');
const assert=require('node:assert/strict');
const S=require('../secret-pantheon');
const uid='123456789012345678',partner='223456789012345678',msg='323456789012345678',at=1700000000000;
const lookup=id=>({'2-S1':{id,rarity:'Secrète'},'2-S2':{id,rarity:'Secrète'},'2-1':{id,rarity:'Commune'}}[id]);
test('historique 96h : preuve datée, déduplication et reprise JSON',()=>{
  const data={economyAudit315:[{action:'booster',uid,at,messageId:msg,cards:['2-1','2-S1'],godPack:true},{action:'booster',uid,at:at-S.WINDOW_MS-1,messageId:'423456789012345678',cards:['2-S2']}],recentOpenings:[{userId:uid,messageId:msg,timestamp:at+10,cards:[{id:'2-S1'}]}],firstDiscoveryRegistry:{'2-S1':{userId:uid,messageId:msg,timestamp:at-10},'2-S2':{preExisting:true,timestamp:at}}};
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
test('Canvas PNG : 1080x720 et flex sans cadre rectangulaire',async()=>{
  const {createCanvas,loadImage}=require('canvas');
  const src=createCanvas(90,80),ctx=src.getContext('2d');ctx.fillStyle='#ff0000';ctx.fillRect(10,12,16,30);ctx.fillRect(26,35,18,7);
  const buf=src.toBuffer();
  const png=await S.renderCard(buf),img=await loadImage(png);assert.equal(img.width,1080);assert.equal(img.height,720);
  const flex=await loadImage(await S.renderCard(buf,'flex'));const out=createCanvas(314,414),outCtx=out.getContext('2d');outCtx.drawImage(flex,0,0);
  assert.equal(outCtx.getImageData(0,0,1,1).data[3],0);
  assert.equal(outCtx.getImageData(270,60,1,1).data[3],0);
});

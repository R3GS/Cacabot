const test=require('node:test'),assert=require('node:assert/strict');
const {outcomeValue,createNextOutcomeState}=require('../roulette-next');
const entries=[{id:'bonus-x',type:'bonus'},{id:'malus-x',type:'malus'},{id:'bonus-tcg',tcgOnly:true}];
test('schedule, replace, cancel and atomic claim survive a serialized snapshot',()=>{
 const map=new Map(),s=createNextOutcomeState(entries,map),a=outcomeValue('bonus-x'),b=outcomeValue('malus-x');
 assert.equal(s.set('u',0,a,false),null);assert.equal(s.set('u',0,b,false),'conflict');assert.equal(s.set('u',a,b,false),null);
 const restored=createNextOutcomeState(entries,new Map(JSON.parse(JSON.stringify([...map]))));
 assert.equal(restored.claim('u',false).id,'malus-x');assert.equal(restored.claim('u',false),null);
 assert.equal(s.set('u',b,0,false),null);assert.equal(s.claim('u',false),null);
});
test('neutral is distinct from cancellation and TCG eligibility remains enforced',()=>{
 const s=createNextOutcomeState(entries),n=outcomeValue('aucun-resultat'),t=outcomeValue('bonus-tcg');
 assert.equal(s.set('u',0,123,false),'invalid');assert.equal(s.set('u',0,t,false),'invalid');
 assert.equal(s.set('u',0,t,true),null);assert.equal(s.claim('u',false),null);assert.equal(s.current('u'),t);
 assert.equal(s.set('u',t,n,false),null);assert.equal(s.claim('u',false).id,'aucun-resultat');
});
test('failed persistence or audit restores the programmed result before any effect',async()=>{
 const s=createNextOutcomeState(entries),v=outcomeValue('malus-x');
 assert.equal(s.set('u',0,v,false),null);
 await assert.rejects(s.claimDurably('u',false,async()=>{throw Error('save failed');}),/save failed/);
 assert.equal(s.current('u'),v);
 let persisted=0;
 const claim=s.claimDurably('u',false,async()=>{persisted++;assert.equal(s.current('u'),0);});
 assert.equal(await s.claimDurably('u',false,async()=>{persisted++;}),null);
 assert.equal((await claim).id,'malus-x');assert.equal(persisted,1);
});

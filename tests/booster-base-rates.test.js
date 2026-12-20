'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../tcg.js'),'utf8');
const range=(a,b)=>{const i=source.indexOf(a),j=source.indexOf(b,i+a.length);assert.ok(i>=0&&j>i);return source.slice(i,j);};
const context=vm.createContext({getRarityPunishmentFactor:()=>1,getCardPullMultiplier:()=>1,Math:Object.create(Math)});
const engine=vm.runInContext(range('const RARITY_WEIGHTS = {','const FOCUS_CATEGORY_WEIGHTS = {')+range('function getEffectiveCardWeight(','function getRarityPullSummary(')+range('function pickWeightedCard(','function pickFocusCard(')+';({RARITY_WEIGHTS,FOCUS_RARITY_WEIGHTS,getEffectiveCardWeight,pickWeightedCard})',context);
const weights={'Commune':57.5,'Rare':25,'Épique':11.75,'Légendaire':5,'Full Art':0.6,'Négative':0.15,'Secrète':0.03};
test('normal booster weights preserve requested six-rarity total and separate Set 2 secret',()=>{
 assert.deepEqual({...engine.RARITY_WEIGHTS},weights);
 assert.equal(Object.values(weights).slice(0,6).reduce((a,b)=>a+b,0),100);
 for(const set of [1,2]){
  const cards=Object.keys(weights).filter(r=>set===2||r!=='Secrète').flatMap(r=>[{rarity:r,isHolo:false},{rarity:r,isHolo:true}]);
  const sums=Object.fromEntries(cards.map(c=>[c.rarity,3]));
  const total=cards.reduce((a,c)=>a+engine.getEffectiveCardWeight(c,sums),0);
  assert.ok(Math.abs(total-(set===2?100.03:100))<1e-9);
  for(const r of Object.keys(sums)){
   const actual=cards.filter(c=>c.rarity===r).reduce((a,c)=>a+engine.getEffectiveCardWeight(c,sums),0);
   assert.ok(Math.abs(actual-weights[r])<1e-9);
  }
  context.Math.random=()=>0.99999;
  assert.equal(engine.pickWeightedCard(cards,sums).rarity,set===2?'Secrète':'Négative');
 }
});
test('Focus and God Pack values stay unchanged and pull chance panel uses the same base constants',()=>{
 assert.deepEqual({...engine.FOCUS_RARITY_WEIGHTS},{'Commune':52.36,'Rare':30.24,'Épique':10,'Légendaire':5.5,'Full Art':1.5,'Négative':0.4,'Secrète':0.08});
 assert.match(source,/const GOD_PACK_BASE_CHANCE = 0\.001;/);
 assert.match(source,/const GOD_PACK_BOOST_MULT = 10;/);
 assert.match(source,/setNumber === 2 && Math\.random\(\) < 0\.1/);
 const panel=range('function buildPullChancePayload(','    const row1 =');
 assert.match(panel,/RARITY_WEIGHTS\[r\]/);
 assert.match(panel,/RARITY_WEIGHTS\['Secrète'\]/);
});

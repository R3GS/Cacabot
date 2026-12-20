const test=require('node:test');
const assert=require('node:assert/strict');
const {nextSlot,motusWords,penduWords,prepareWords,remainingWords}=require('../daily-game-plans.js');
test('Paris launch window and consumed slots',()=>{
 const t=Date.parse('2026-12-20T09:02:00Z');
 assert.deepEqual(nextSlot(t,[10,19],0),{day:20261220,hour:10});
 assert.deepEqual(nextSlot(t,[10,19],'20261220_10h',(d,h)=>d+'_'+h+'h'),{day:20261220,hour:19});
 assert.deepEqual(nextSlot(Date.parse('2026-12-31T20:06:00Z'),[21],0),{day:20270101,hour:21});
});
test('all rounds are stable, distinct and survive JSON round-trip',()=>{
 const day=20261220,s={};const create=()=>motusWords(day,19,null);
 const w=prepareWords(s,'plan','key',null,create,3);
 assert.equal(new Set([...w,...penduWords(day)]).size,5);
 assert.deepEqual(prepareWords(JSON.parse(JSON.stringify(s)),'plan','key',null,()=>{throw Error('reselected')},3),w);
 const forced=prepareWords(s,'plan','key','BANANE',()=>motusWords(day,19,'BANANE'),3);
 assert.equal(forced[0],'BANANE');assert.equal(new Set(forced).size,3);
 assert.deepEqual(remainingWords({mot:w[0],expireAt:200,manche:1,termine:true,nextRoundAt:150,vainqueurId:'x',totalManches:3},w,100),w.slice(1));
});

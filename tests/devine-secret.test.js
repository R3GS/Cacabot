'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const src=fs.readFileSync(require('node:path').join(__dirname,'../play.js'),'utf8');
test('Devine-carte: choix avant confirmation uniquement',()=>{
 const fn=new Function(src.slice(src.indexOf('function devineCanChoose315('),src.indexOf('function devineReroll315('))+';return devineCanChoose315;')();
 assert.equal(fn({step:'mjReady'}),true);assert.equal(fn({step:'stopVote'}),true);
 assert.equal(fn({step:'turn',startedAt:1}),false);assert.equal(fn({step:'stopVote',pendingQuestion:{}}),false);assert.equal(fn({step:'mjReady',startedAt:1}),false);
});
test('Devine-carte: reroll sans limite, sans répétition immédiate et invalidation des anciens contrôles',()=>{
 const cards=[{id:'a',name:'A'},{id:'b',name:'B'},{id:'c',name:'C'}];
 const fn=new Function('getPlayCatalog','answerKey','sampleCards','checkpointArcade315',src.slice(src.indexOf('function devineReroll315('),src.indexOf('async function sendDevinePrivate('))+';return devineReroll315;')(()=>cards,x=>x,(_n,_e,_d,_c,pool)=>pool,()=>{});
 const session={state:{card:cards[0],secretSeen315:['a'],secretChoice315:0,secretCanvasPromise:{}}};
 for(let i=0;i<20;i++){const old=session.state.card.id;assert.equal(fn(session),true);assert.notEqual(session.state.card.id,old);assert.equal(session.state.secretChoice315,i+1);assert.equal(session.state.secretCanvasPromise,null);}
});

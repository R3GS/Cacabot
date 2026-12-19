const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../index.js'),'utf8');
function extract(start,end){
 const a=source.indexOf(start),b=source.indexOf(end,a+start.length);
 assert.ok(a>=0&&b>a,'Administrative handler must remain testable');
 return source.slice(a,b);
}
const batch=extract('            if(rouletteBatch){','            if(rouletteInventoryEdit){');
const execute=new Function('a','valid','reject','persistDashboardEdit315','require', 'return (async()=>{const rouletteBatch=true;'+batch+'})()');
for(const [name,field,state,stock] of [
 ['multiple edits','0,2,4;1,0,3','success',{bouclier_1:4,bouclier_5:3}],
 ['conflict is atomic','0,2,4;1,1,3','conflict',{bouclier_1:2}],
 ['duplicate item','0,2,4;0,2,3','invalid',{bouclier_1:2}],
 ['zero deletes item','0,2,0','success',undefined],
 ['unknown item','20,0,1','invalid',{bouclier_1:2}],
 ['quantity overflow','0,2,1000000001','invalid',{bouclier_1:2}]
]){
 test(name,async()=>{
  const inventory=new Map([['u',{bouclier_1:2}]]);let saves=0;
  const result=await execute({field:'config:rouletteBatch:'+field,target:'u',expected:0,value:1},(v,max)=>Number.isSafeInteger(v)&&v>=0&&v<=max,x=>({state:x}),async()=>{saves++;return {state:'success'}},()=>({rouletteInventaire:inventory}));
  assert.equal(result.state,state);assert.deepEqual(inventory.get('u'),stock);assert.equal(saves,state==='success'?1:0);
 });
}
const persist=extract('async function persistDashboardEdit315(){','function perfOptions315');
for(const failures of [0,1,2,3]){
 test('save retries: '+failures,async()=>{
  let attempts=0,deferred=0;
  const run=new Function('saveAll','demanderSauvegarde','arretEnCours','setTimeout','console',persist+';return persistDashboardEdit315()');
  const result=await run(async()=>{if(++attempts<=failures)throw Error('simulated failure')},()=>deferred++,false,fn=>fn(),{error(){}});
  assert.equal(attempts,Math.min(failures+1,3));assert.equal(result.state,failures===3?'uncertain':'success');assert.equal(deferred,failures===3?1:0);
 });
}

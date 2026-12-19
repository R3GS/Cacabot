const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'../dashboard-sync.js'),'utf8');
const start=src.indexOf('function readBattlePass('),end=src.indexOf('function buildMembersSnapshot(',start);
assert.ok(start>=0&&end>start);
const read=new Function(src.slice(start,end)+';return readBattlePass')();
test('Battle Pass separates claimed and skipped rewards',()=>{
 assert.deepEqual(read({niveau:5,xp:123,paliersReclames:[3,1,3],paliersIgnoresAdmin:[4,3,2,4,26]}),{level:5,xp:123,claimed:[1,3],skipped:[2,4]});
});
test('legacy Battle Pass profile',()=>{
 assert.deepEqual(read({niveau:1,xp:0,paliersReclames:[]}),{level:1,xp:0,claimed:[],skipped:[]});
});
for(const [level,xp,valid] of [[1,0,true],[24,499,true],[24,500,false],[25,500,true],[25,501,false],[0,0,false],[26,0,false],[1,-1,false],[1,1.5,false]]){
 test('Battle Pass bounds '+level+'/'+xp,()=>assert.equal(read({niveau:level,xp,paliersReclames:[]})!==null,valid));
}
test('invalid reward index rejected',()=>assert.equal(read({niveau:2,xp:0,paliersReclames:[26]}),null));

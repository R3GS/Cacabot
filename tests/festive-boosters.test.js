'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {dueFestiveDates,announcement,createFestiveScheduler}=require('../festive-boosters');
const role='1572007430152261672',guildId='720057528351850547',channelId='1572007962199851059';
const now=new Date('2026-12-24T15:00:00Z');
function fixture(){
 let data={users:{a:{inventory:{festiveBooster:5,booster:11}},b:{inventory:{festiveBooster:6}},c:{inventory:{booster:4}}}},durable=structuredClone(data);
 let failSave=false,failSend=false,failFetch=false,failAfterSend=false;
 const sent=[],members=new Map(['a','b','c','d','bot','other'].map(id=>[id,{id,user:{bot:id==='bot'},roles:{cache:{has:r=>r===role&&id!=='other'}}}]));
 const channel={isTextBased:()=>true,messages:{fetch:async()=>new Map(sent.map((m,i)=>[String(i),m]))},send:async payload=>{
  if(failSend)throw Error('send');
  assert.deepEqual(payload.allowedMentions,{parse:[],roles:[role]});
  sent.push({author:{id:'cacabot'},content:payload.content,createdTimestamp:Date.now(),id:String(sent.length+1)});
  if(failAfterSend)throw Error('lost acknowledgement');
 }};
 const guild={roles:{fetch:async()=>({id:role})},members:{fetch:async()=>{if(failFetch)throw Error('fetch');return members;}},channels:{cache:new Map([[channelId,channel]])}};
 const client={user:{id:'cacabot'},guilds:{cache:new Map([[guildId,guild]])}};
 const make=()=>createFestiveScheduler({getData:()=>data,getUser:id=>data.users[id]??={inventory:{}},save:async()=>{if(failSave)throw Error('save');durable=structuredClone(data);}});
 return {client,sent,make,get data(){return data;},get durable(){return durable;},restart(){data=structuredClone(durable);return make();},set failSave(v){failSave=v;},set failSend(v){failSend=v;},set failFetch(v){failFetch=v;},set failAfterSend(v){failAfterSend=v;}};
}
test('Paris 09:00 including DST and no prelaunch rewards',()=>{
 assert.deepEqual(dueFestiveDates(new Date('2026-12-24T07:59:59Z')),[]);
 assert.deepEqual(dueFestiveDates(new Date('2026-12-24T08:00:00Z')),['2026-12-24']);
 for(const [day,hour] of [['2026-12-25',8],['2027-04-01',7],['2027-05-13',7],['2027-07-14',7],['2027-10-31',8],['2027-11-11',8],['2027-12-24',8]]){
  const at=new Date(day+'T'+String(hour).padStart(2,'0')+':00:00Z');
  assert.ok(dueFestiveDates(at).includes(day));assert.ok(!dueFestiveDates(new Date(+at-1)).includes(day));
  assert.match(announcement(day),/Boosters offerts selon votre stock disponible/);
 }
 assert.match(announcement('2027-04-01'),/— Epsys/);
});
test('caps, independent stock, role, new accounts, concurrent ticks and restart',async()=>{
 const f=fixture(),tick=f.make();await Promise.all([tick(f.client,now),tick(f.client,now)]);
 assert.equal(f.data.users.a.inventory.festiveBooster,6);
 assert.equal(f.data.users.a.inventory.booster,11);
 assert.equal(f.data.users.b.inventory.festiveBooster,6);
 assert.equal(f.data.users.c.inventory.festiveBooster,2);
 assert.equal(f.data.users.d.inventory.festiveBooster,2);
 assert.equal(f.data.users.bot,undefined);assert.equal(f.data.users.other,undefined);
 assert.deepEqual(f.durable.festiveBoosterLedger['2026-12-24'].credited,{a:1,b:0,c:2,d:2});
 assert.equal(f.sent.length,1);
 const resumed=f.restart();f.data.users.c.inventory.festiveBooster=0;await resumed(f.client,now);
 assert.equal(f.data.users.c.inventory.festiveBooster,0);assert.equal(f.sent.length,1);
 await resumed(f.client,new Date('2026-12-25T09:00:00Z'));assert.equal(f.data.users.c.inventory.festiveBooster,2);assert.equal(f.sent.length,2);
});
test('save failure cannot announce or double grant; restart restores coherent snapshot',async()=>{
 const f=fixture(),tick=f.make();f.failSave=true;await assert.rejects(tick(f.client,now));
 assert.equal(f.sent.length,0);assert.equal(f.durable.festiveBoosterLedger,undefined);
 f.failSave=false;await tick(f.client,now);assert.equal(f.data.users.c.inventory.festiveBooster,2);
 assert.equal(f.sent.length,1);
 const g=fixture();g.failSave=true;await assert.rejects(g.make()(g.client,now));g.failSave=false;await g.restart()(g.client,now);
 assert.equal(g.data.users.c.inventory.festiveBooster,2);assert.equal(g.sent.length,1);
});
test('crash after durable grant and lost send acknowledgement',async()=>{
 const f=fixture();f.failAfterSend=true;await assert.rejects(f.make()(f.client,now));
 assert.equal(f.durable.festiveBoosterLedger['2026-12-24'].announced,false);
 assert.equal(f.sent.length,1);
 f.failAfterSend=false;await f.restart()(f.client,now);
 assert.equal(f.sent.length,1);assert.equal(f.data.users.c.inventory.festiveBooster,2);
 assert.equal(f.durable.festiveBoosterLedger['2026-12-24'].announced,true);
});
test('membership fetch failure does not mark distribution complete',async()=>{
 const f=fixture();f.failFetch=true;await assert.rejects(f.make()(f.client,now));
 assert.equal(f.sent.length,0);assert.equal(f.data.festiveBoosterLedger['2026-12-24'],undefined);
 f.failFetch=false;await f.make()(f.client,now);assert.equal(f.sent.length,1);
});
test('festive stock wired into opening, startup and snapshot',()=>{
 const tcg=fs.readFileSync(require.resolve('../tcg.js'),'utf8'),index=fs.readFileSync(require.resolve('../index.js'),'utf8'),sync=fs.readFileSync(require.resolve('../dashboard-sync.js'),'utf8');
 assert.match(tcg,/\+ festiveStock\(u.inventory\?\.festiveBooster\)/);
 assert.match(tcg,/u.inventory.festiveBooster -= 1/);
 assert.match(index,/void verifierBoostersFestifsTcg\(client\)/);
 assert.match(index,/tcgData: tcgData/);
 assert.match(sync,/"focus","festiveBooster"/);
});

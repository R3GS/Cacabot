'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {dueFestiveDates,announcement,listFestiveMembers,createFestiveScheduler}=require('../festive-boosters');
const role='1572007430152261672',guildId='720057528351850547',channelId='1572007962199851059';
const now=new Date('2026-12-24T15:00:00Z');
function fixture(){
 let data={users:{a:{inventory:{festiveBooster:5,booster:11}},b:{inventory:{festiveBooster:6}},c:{inventory:{booster:4}}}},durable=structuredClone(data);
 let failSave=false,failSend=false,failFetch=false,failAfterSend=false,failPin=false,failUnpin=false;
 let at=now;
 const operations=[];
 const sent=[],members=new Map(['a','b','c','d','bot','other'].map(id=>[id,{id,user:{bot:id==='bot'},roles:{cache:{has:r=>r===role&&id!=='other'}}}]));
 const channel={isTextBased:()=>true,messages:{fetch:async arg=>{
  if(typeof arg==='string'){
   const m=sent.find(x=>x.id===arg);
   if(!m){const e=Error('Unknown Message');e.code=10008;throw e;}return m;
  }
  return new Map(sent.map(m=>[m.id,m]));
 }},send:async payload=>{
  if(failSend)throw Error('send');
  const forwarded=Boolean(payload.forward);
  if(forwarded){
   assert.deepEqual(payload.allowedMentions,{parse:[],users:[],roles:[],repliedUser:false});
   assert.equal(payload.flags,4096);assert.equal(payload.forward.channel,channelId);
  }else assert.deepEqual(payload.allowedMentions,{parse:[],roles:[role]});
  const m={author:{id:'cacabot'},content:payload.content||'',createdTimestamp:at.getTime(),id:String(sent.length+1),pinned:false,
   ...(forwarded?{reference:{type:1,messageId:payload.forward.message.id}}:{}),
   async pin(){if(failPin)throw Error('pin');this.pinned=true;operations.push(['pin',this.id]);},
   async unpin(){if(failUnpin)throw Error('unpin');this.pinned=false;operations.push(['unpin',this.id]);}
  };
  sent.push(m);
  if(failAfterSend)throw Error('lost acknowledgement');
  return m;
 }};
 const guild={roles:{fetch:async()=>({id:role})},members:{fetch:async()=>{if(failFetch)throw Error('fetch');return members;}},channels:{cache:new Map([[channelId,channel]])}};
 const client={user:{id:'cacabot'},guilds:{cache:new Map([[guildId,guild]])}};
 const make=()=>{const tick=createFestiveScheduler({getData:()=>data,getUser:id=>data.users[id]??={inventory:{}},save:async()=>{if(failSave)throw Error('save');durable=structuredClone(data);},clock:()=>at});return (client,date=now)=>{at=date;return tick(client,date);};};
 return {client,guild,members,sent,operations,make,get data(){return data;},get durable(){return durable;},restart(){data=structuredClone(durable);return make();},set failSave(v){failSave=v;},set failSend(v){failSend=v;},set failFetch(v){failFetch=v;},set failAfterSend(v){failAfterSend=v;},set failPin(v){failPin=v;},set failUnpin(v){failUnpin=v;}};
}
test('Paris 09:00 including DST and no prelaunch rewards',()=>{
 assert.deepEqual(dueFestiveDates(new Date('2026-12-24T07:59:59Z')),[]);
 assert.deepEqual(dueFestiveDates(new Date('2026-12-24T08:00:00Z')),['2026-12-24']);
 for(const [day,hour] of [['2026-12-25',8],['2027-01-01',8],['2027-04-01',7],['2027-05-13',7],['2027-07-14',7],['2027-10-31',8],['2027-11-11',8],['2027-12-24',8]]){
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

test('REST pages cover all members without any gateway chunk requests',async()=>{
 const ids=Array.from({length:1002},(_,i)=>String(123456789012345678n+BigInt(i)));
 const members=ids.map(id=>({id}));
 const requests=[];
 const guild={members:{fetch:async()=>{throw Error('gateway unavailable');},list:async opts=>{
  requests.push(opts);
  const start=opts.after?ids.indexOf(opts.after)+1:0;
  return new Map(members.slice(start,start+1000).reverse().map(m=>[m.id,m]));
 }}};
 const result=await listFestiveMembers(guild);
 assert.equal(result.size,1002);
 assert.deepEqual(requests,[{limit:1000,cache:false},{limit:1000,cache:false,after:ids[999]}]);
});
test('failed second page reports precise cause and never marks distribution',async()=>{
 const f=fixture(),tick=f.make();
 const members=Array.from({length:1000},(_,i)=>({id:String(123456789012345678n+BigInt(i)),user:{bot:false},roles:{cache:{has:()=>true}}}));
 let recovered=false;
 f.guild.members.list=async opts=>{
  if(opts.after&&!recovered){const error=Error('Too many requests');error.code=429;throw error;}
  return opts.after?new Map():new Map(members.map(m=>[m.id,m]));
 };
 await assert.rejects(tick(f.client,now),/2026-12-24.*récupération complète des membres.*Too many requests.*429/);
 assert.equal(f.data.festiveBoosterLedger['2026-12-24'],undefined);
 assert.equal(Object.keys(f.data.users).length,3);
 recovered=true;await tick(f.client,now);
 assert.equal(Object.keys(f.data.festiveBoosterLedger['2026-12-24'].credited).length,1000);
 assert.equal(f.data.users[members[999].id].inventory.festiveBooster,2);
});
test('empty eligible list is not a successful distribution and empty unannounced historical entry recovers',async()=>{
 const f=fixture(),tick=f.make();
 const previous=[...f.members];
 f.members.clear();
 await assert.rejects(tick(f.client,now),/Aucun membre éligible/);
 assert.equal(f.data.festiveBoosterLedger['2026-12-24'],undefined);
 f.data.festiveBoosterLedger['2026-12-24']={createdAt:Date.now(),credited:{},announced:false};
 for(const [id,m] of previous)f.members.set(id,m);
 await tick(f.client,now);
 assert.equal(f.data.users.c.inventory.festiveBooster,2);
 assert.equal(f.sent.length,1);
});
test('existing durable credit survives publication failures and new diagnostics',async()=>{
 const f=fixture();f.failSend=true;
 await assert.rejects(f.make()(f.client,now),/publication Discord.*send/);
 assert.equal(f.durable.users.c.inventory.festiveBooster,2);
 f.failSend=false;await f.restart()(f.client,now);
 assert.equal(f.data.users.c.inventory.festiveBooster,2);
 assert.equal(f.sent.length,1);
});

test('native forwards are silent every three hours, only original pinned, midnight closes',async()=>{
 const f=fixture(),tick=f.make();
 // Use the launch date to avoid historical catch-up in this test.
 const day=h=>new Date('2026-12-24T'+h+'Z');
 await tick(f.client,day('08:00:00'));
 const original=f.sent[0];
 assert.equal(original.pinned,true);
 assert.deepEqual(f.operations,[['pin','1']]);
 await tick(f.client,day('10:59:59'));assert.equal(f.sent.length,1);
 for(const hour of ['11:00:00','14:00:00','17:00:00','20:00:00']){
  await tick(f.client,day(hour));
  assert.equal(f.sent.at(-1).reference.messageId,'1');
  assert.equal(f.sent.at(-1).pinned,false);
 }
 assert.equal(f.sent.length,5);
 const resumed=f.restart();await resumed(f.client,day('20:05:00'));assert.equal(f.sent.length,5);
 await resumed(f.client,day('23:00:00'));
 assert.equal(original.pinned,false);assert.equal(f.sent.length,5);
 assert.equal(f.data.festiveBoosterLedger['2026-12-24'].closed,true);
 assert.deepEqual(f.operations,[['pin','1'],['unpin','1']]);
 assert.equal(f.data.users.c.inventory.festiveBooster,2);
});
test('existing announcement from prior version is adopted and pinned without new credits',async()=>{
 const f=fixture(),tick=f.make();await tick(f.client,now);
 const entry=f.data.festiveBoosterLedger['2026-12-24'];
 delete entry.messageId;delete entry.publishedAt;delete entry.pinDone;
 f.sent[0].pinned=false;
 await tick(f.client,new Date('2026-12-24T16:00:00Z'));
 assert.equal(f.sent.length,1);assert.equal(f.sent[0].pinned,true);
 assert.equal(entry.messageId,'1');assert.equal(f.data.users.c.inventory.festiveBooster,2);
 await tick(f.client,new Date('2026-12-24T18:00:00Z'));
 assert.equal(f.sent.length,2);
});
test('lost forward acknowledgement and restart never duplicate the slot',async()=>{
 const f=fixture(),tick=f.make();await tick(f.client,now);
 const due=new Date('2026-12-24T18:00:00Z');
 f.failAfterSend=true;await assert.rejects(tick(f.client,due),/lost acknowledgement/);
 assert.equal(f.sent.length,2);
 f.failAfterSend=false;await f.restart()(f.client,new Date('2026-12-24T18:05:00Z'));
 assert.equal(f.sent.length,2);
 assert.equal(f.data.festiveBoosterLedger['2026-12-24'].reminders[1],'2');
});
test('late reboot skips missed slots; pin and unpin failures retry without credits',async()=>{
 const f=fixture(),tick=f.make(),day=h=>new Date('2026-12-24T'+h+'Z');
 f.failPin=true;await assert.rejects(tick(f.client,day('08:00:00')),/pin/);
 assert.equal(f.sent.length,1);assert.equal(f.durable.users.c.inventory.festiveBooster,2);
 f.failPin=false;const resumed=f.restart();await resumed(f.client,day('20:05:00'));
 assert.equal(f.sent.length,2);assert.equal(f.data.festiveBoosterLedger['2026-12-24'].reminders[4],'2');
 f.failUnpin=true;await assert.rejects(resumed(f.client,day('23:00:00')),/unpin/);
 f.failUnpin=false;await f.restart()(f.client,new Date('2026-12-25T00:00:00Z'));
 assert.equal(f.sent[0].pinned,false);assert.equal(f.sent.length,2);
 assert.equal(f.data.users.c.inventory.festiveBooster,2);
});

test('30 days of festive ticks, daily process restarts and midnight cleanup',async()=>{
 const f=fixture();let tick=f.make();
 const start=Date.parse('2026-12-24T00:00:00Z');
 for(let h=0;h<720;h++){
  if(h&&h%24===0)tick=f.restart();
  const at=new Date(start+h*3600000);
  await tick(f.client,at);
  await tick(f.client,at);
 }
 assert.equal(f.data.users.c.inventory.festiveBooster,6);
 assert.equal(f.data.users.a.inventory.booster,11);
 assert.deepEqual(Object.keys(f.data.festiveBoosterLedger),['2026-12-24','2026-12-25','2027-01-01']);
 assert.ok(Object.values(f.data.festiveBoosterLedger).every(e=>e.announced&&e.closed));
 assert.equal(f.sent.filter(m=>!m.reference).length,3);
 assert.equal(f.sent.filter(m=>m.reference).length,12);
 assert.equal(f.sent.filter(m=>m.pinned).length,0);
});

test('New Year catches up after 09:00 and does not credit twice',async()=>{
 const f=fixture(),tick=f.make();
 await tick(f.client,new Date('2026-12-24T08:00:00Z'));
 await tick(f.client,new Date('2026-12-25T08:00:00Z'));
 f.data.users.c.inventory.festiveBooster=0;
 const late=new Date('2027-01-01T11:00:00Z');
 await tick(f.client,late);
 assert.equal(f.data.users.c.inventory.festiveBooster,2);
 assert.match(f.sent.at(-1).content,/Bonne année, Regaïa/);
 assert.equal(f.sent.at(-1).pinned,true);
 await f.restart()(f.client,late);
 assert.equal(f.data.users.c.inventory.festiveBooster,2);
 assert.equal(f.sent.filter(m=>m.content.includes('Bonne année, Regaïa')).length,1);
});

'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const fsp=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {EventEmitter}=require('node:events');
const planners=require('../daily-game-plans');
const {monitorDiscordConnection}=require('../discord-connection-alerts');
const {createLocalSnapshot,chooseSnapshot}=require('../local-snapshot');
const {computeBackupChecksum}=require('../backup-validator');
const source=file=>fs.readFileSync(require.resolve('../'+file),'utf8');
const extract=(file,start,end)=>{const s=source(file),a=s.indexOf(start),b=s.indexOf(end,a);assert.ok(a>=0&&b>a);return s.slice(a,b);};
const DAY=86400000;
test('30 civil days per scenario: real daily scheduler, lost connection, restarts, DST and new year',async()=>{
 const code=extract('index.js','const verifierMotusAutomatique = async','    scheduleNonOverlappingCheck(\'mini-jeux\'');
 for(const start of ['2026-12-24T00:00:00Z','2027-03-14T00:00:00Z','2027-10-17T00:00:00Z']){
  let now=Date.parse(start),connected=true,context,saved={},launches=new Set();
  const record=hour=>{const {day}=planners.dailyParisParts(now),key=day+'_'+hour;assert.ok(!launches.has(key),'duplicate '+key);launches.add(key);return day;};
  const restart=()=>{
   context=vm.createContext({Date:{now:()=>now},require:()=>planners,donneesChargees:true,arretEnCours:false,
    client:{guilds:{cache:{get:()=>connected?{}:null}}},motusData:{dateKey:saved.motus},penduData:{dateKey:saved.pendu},rebusLastDateKey:saved.rebus,
    envoyerMotusQuotidien:async(_,h)=>{context.motusData.dateKey=record(h)+'_'+h+'h';},
    lancerSessionRebus:async()=>{record(15);return true;},lancerPenduQuotidien:async()=>{context.penduData.dateKey=record(21);return true;},
    verifierManchesPendu:async()=>{},verifierSuiteMotus315:async()=>{},console:{warn(){},error(){}},
    saveAll:async()=>{saved=JSON.parse(JSON.stringify({motus:context.motusData.dateKey,pendu:context.penduData.dateKey,rebus:context.rebusLastDateKey}));}
   });
   vm.runInContext(code+'\nthis.tick=verifierMotusAutomatique;',context);
  };
  restart();
  const end=now+30*DAY;
  for(let minute=0;now<end;now+=60000,minute++){
   const {hour,minute:m}=planners.dailyParisParts(now);
   connected=!(hour===10&&m<10);
   if(minute%1440===0||hour===19&&m===1)restart();
   await context.tick();
   if([10,15,19,21].includes(hour)&&m<15)await context.tick();
  }
  assert.equal(launches.size,120,start);
 }
});
test('30 days of idle and active admin panels and birthday memory: old entries actually released',()=>{
 const names=['tcgAdminSessions','binderReturnStates','pullChanceSessions','punitionSessions','marketPreviewOrigins','marketPrivateWriters','memberAdminSessions'];
 const ctx=vm.createContext(Object.fromEntries(names.map(name=>[name,new Map()])));
 ctx.dejaSouhaites=new Set();
 vm.runInContext(extract('tcg.js','function pruneMarketPanelLinks','function rememberMarketPrivateWriter')+
 extract('tcg.js','function pruneTcgRuntimeSessions315','const tcgAdminResetFields')+
 extract('index.js','function pruneMemberAdminSessions315','\n}')+'\n}\n'+
 extract('anniversaire.js','function pruneBirthdayMemory315','let verificationAnniversairesEnCours'),ctx);
 const start=Date.parse('2026-12-24T00:00:00Z');
 for(let d=0;d<30;d++){
  const now=start+d*DAY,day=new Date(now).toISOString().slice(0,10);
  for(let i=0;i<100;i++){
   for(const name of names)ctx[name].set(d+':'+i,{createdAt:now,expires:now+3600000,expiresAt:now+3600000});
   ctx.dejaSouhaites.add(day+'_'+i);
  }
  ctx.pruneTcgRuntimeSessions315(now);ctx.pruneMemberAdminSessions315(now);ctx.pruneBirthdayMemory315(day);
  for(const name of names)assert.equal(ctx[name].size,100,name);
  assert.equal(ctx.dejaSouhaites.size,100);
 }
 ctx.pruneTcgRuntimeSessions315(start+30*DAY);ctx.pruneMemberAdminSessions315(start+30*DAY);ctx.pruneBirthdayMemory315('2027-01-23');
 for(const name of names)assert.equal(ctx[name].size,0,name);
 assert.equal(ctx.dejaSouhaites.size,0);
 assert.match(source('tcg.js'),/async function verifierRegaDex315\(client\)\{\s*pruneTcgRuntimeSessions315\(\)/);
 assert.match(source('index.js'),/async function verifierQueteCommunautaireSansChevauchement\(\) \{\s*pruneMemberAdminSessions315\(\)/);
});
test('30 days of gateway reconnects: bounded pending timers and stable listeners',()=>{
 const client=new EventEmitter(),timers=new Map();let now=0,id=0,reports=0,recovered=0;
 monitorDiscordConnection(client,{log(){},report(){reports++;},recovered(){recovered++;},now:()=>now,schedule:(fn,delay)=>{timers.set(++id,{fn,at:now+delay});return id;},cancel:i=>timers.delete(i)});
 const listeners=client.eventNames().map(e=>[e,client.listenerCount(e)]);
 const advance=ms=>{now+=ms;for(const [id,t] of timers)if(t.at<=now){timers.delete(id);t.fn();}};
 for(let day=0;day<30;day++){
  for(let hour=0;hour<24;hour++){
   client.emit('shardError',Error('offline'),0);
   client.emit('shardDisconnect',{code:1006},0);
   assert.equal(timers.size,1);
   advance(hour===0?60000:1000);
   client.emit('shardResume',0);client.emit('shardReady',0);
   assert.equal(timers.size,0);
   advance(3600000-(hour===0?60000:1000));
  }
 }
 assert.equal(now,30*DAY);assert.equal(reports,30);assert.equal(recovered,30);
 assert.deepEqual(client.eventNames().map(e=>[e,client.listenerCount(e)]),listeners);
});
test('30 days of hourly durable snapshots with failed writes and process recreation',async()=>{
 const dir=await fsp.mkdtemp(path.join(os.tmpdir(),'cacabot-endurance-'));
 try{
  let remote=null;
  for(let n=1;n<=720;n++){
   const storage=createLocalSnapshot(dir);
   const record={snapshotSequence315:n,messages:{},tcgData:{users:{a:{points:n}}}};
   record.integrity={algorithm:'sha256',value:computeBackupChecksum(record)};
   await storage.write(JSON.stringify(record));
   if(n%24===0){
    await assert.rejects(storage.write('{"corrupt":true}'));
    assert.deepEqual(await createLocalSnapshot(dir).read(),record);
   }
   const recovered=chooseSnapshot(remote,await createLocalSnapshot(dir).read());
   assert.equal(recovered.tcgData.users.a.points,n);
   if(n%24===0)remote=recovered;
  }
  assert.deepEqual(await fsp.readdir(dir),['cacabot-snapshot.json']);
 }finally{await fsp.rm(dir,{recursive:true,force:true});}
});
test('Arcade: thirty daily launches across weeks, concurrent ticks and persisted preferences',async()=>{
 const code=extract('play.js','function mondayOf','function saveScheduleState')+
 extract('play.js','function ensureScheduleWeek','function nextPlayInfo')+
 extract('play.js','function specialFor315','function sessionEndLabel315')+
 extract('play.js','async function tickPlaySchedule(client)','async function startPlayScheduler');
 let now=Date.parse('2026-12-24T00:00:00Z'),context,stored={weekKey:'',order:[],started:{},daily:{},notificationPrefs:{a:'dm'},pendingRewards315:{pending:{points:10}}};
 const launched=new Set(),guides={a:[],b:[],c:[],d:[],e:[],f:[]};
 const restart=()=>{
  context=vm.createContext({Date,GUIDES:guides,ArcadeAdmin315:require('../arcade-admin'),scheduleState:structuredClone(stored),
   playReady:true,schedulerBusy315:false,arcadeShuttingDown315:false,PUBLIC_START_HOUR:20,PUBLIC_END_HOUR:21,PLAY_CHANNEL_ID:'p',
   sessions:new Map(),retryRestoreChannels315:new Set(),shuffled:a=>[...a],
   localParisParts:()=>{const p=planners.dailyParisParts(now),s=String(p.day);return {year:s.slice(0,4),month:s.slice(4,6),day:s.slice(6),hour:p.hour,minute:p.minute};},
   localDateKey:p=>p.year+'-'+p.month+'-'+p.day,
   saveScheduleState:()=>{stored=structuredClone(context.scheduleState);},
   launchScheduledSession:async(_,plan)=>{assert.ok(!launched.has(plan.dateKey));launched.add(plan.dateKey);return true;}
  });vm.runInContext(code,context);
 };
 restart();
 for(let h=0;h<720;h++,now+=3600000){
  if(h%24===0)restart();
  await Promise.all([context.tickPlaySchedule({}),context.tickPlaySchedule({})]);
  assert.ok(Object.keys(context.scheduleState.started).length<=7);
  assert.deepEqual(stored.notificationPrefs,{a:'dm'});
  assert.deepEqual(stored.pendingRewards315,{pending:{points:10}});
 }
 assert.equal(launched.size,30);
});

'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const vm=require('node:vm');
const {EventEmitter}=require('node:events');
const {createInteractionGuard}=require('../interaction-guard');
const {createRenderLimiter}=require('../render-limiter');
const {BoundedCache}=require('../bounded-cache');
const {createSaveBatcher}=require('../save-batcher');
const {createMetrics}=require('../performance315');
const {fetchServerAvatarURL}=require('../avatars');
const {startDashboardSync}=require('../dashboard-sync');
const flush=()=>new Promise(r=>setImmediate(r));
function barrier(){let release;const promise=new Promise(r=>{release=r});return {promise,release};}
const play=fs.readFileSync(require.resolve('../play.js'),'utf8');
function segment(source,start,end){
 const a=source.indexOf(start),b=source.indexOf(end,a+start.length);
 assert.ok(a>=0&&b>a,start);return source.slice(a,b);
}
function report(t,label,start,cpu,heap){
 const delta=process.cpuUsage(cpu);
 t.diagnostic(label+': '+Math.round(performance.now()-start)+' ms wall, '+Math.round((delta.user+delta.system)/1000)+' ms CPU, heap delta '+Math.round((process.memoryUsage().heapUsed-heap)/1024)+' KiB (before GC)');
}
test('100,000 distinct gateway events, active ID protection even after TTL/eviction and recovery',t=>{
 const start=performance.now(),cpu=process.cpuUsage(),heap=process.memoryUsage().heapUsed;
 let now=0;
 const guard=createInteractionGuard({now:()=>now,ttl:100,max:20000,maxActive:256});
 const active=[];let rejected=0;
 for(let i=0;i<100000;i++){
  const reservation=guard.begin({id:String(i),commandName:'test'});
  if(reservation.state==='accepted')active.push(reservation);
  else {assert.equal(reservation.state,'saturated');rejected++;}
 }
 assert.equal(active.length,256);assert.equal(rejected,99744);assert.deepEqual(guard.stats(),{running:256,seen:20000});
 now=200;assert.equal(guard.begin({id:'0',commandName:'test'}).state,'replay');
 for(const reservation of active){reservation.finish();reservation.finish();}
 assert.equal(guard.stats().running,0);const next=guard.begin({id:'new',commandName:'test'});assert.equal(next.state,'accepted');next.finish();
 report(t,'gateway 100k',start,cpu,heap);
});
test('10,000 render jobs respect admission cap, nested renders and recovery after errors',async t=>{
 const start=performance.now(),cpu=process.cpuUsage(),heap=process.memoryUsage().heapUsed;
 const run=createRenderLimiter(2,128),gate=barrier();let active=0,peak=0;
 const jobs=Array.from({length:10000},(_,i)=>run(async()=>{
  active++;peak=Math.max(peak,active);
  try{await gate.promise;await run(()=>i);if(i===7)throw Error('render failure');return i;}
  finally{active--;}
 }));
 const all=Promise.allSettled(jobs);await flush();
 assert.deepEqual(run.stats(),{running:2,queued:128});
 gate.release();
 const results=await all;await flush();
 assert.equal(peak,2);assert.equal(results.filter(x=>x.status==='fulfilled').length,129);
 assert.equal(results.filter(x=>x.reason?.message==='File de rendu saturée').length,9870);
 assert.equal(results.filter(x=>x.reason?.message==='render failure').length,1);
 assert.deepEqual(run.stats(),{running:0,queued:0});assert.equal(await run(()=>42),42);
 report(t,'render 10k',start,cpu,heap);
});
test('50,000 save requests under disk stall coalesce, and bounded cache/metrics survive churn',async t=>{
 const start=performance.now(),cpu=process.cpuUsage(),heap=process.memoryUsage().heapUsed;
 const gate=barrier();let writes=0,peak=0,active=0;
 const save=createSaveBatcher(async()=>{writes++;active++;peak=Math.max(active,peak);try{await gate.promise;}finally{active--;}});
 const first=save.request();await flush();
 const pending=Array.from({length:50000},()=>save.request());
 assert.equal(new Set(pending).size,1);assert.equal(save.stats().waiting,50000);
 gate.release();await Promise.all([first,...pending]);assert.equal(writes,2);assert.equal(peak,1);assert.equal(save.stats().waiting,0);
 const cache=new BoundedCache(64,4096,b=>b.length),metrics=createMetrics({capacity:32,maxKeys:128});
 for(let i=0;i<50000;i++){cache.set(i,Buffer.alloc(64));metrics.record('interaction:'+i,i);}
 assert.equal(cache.size,64);assert.equal(cache.totalWeight,4096);assert.equal(metrics.snapshot().groups.length,128);
 report(t,'save/cache/metrics 50k',start,cpu,heap);
});
test('5,000 simultaneous avatar member lookups share requests and stay within Discord admission budget',async()=>{
 const gate=barrier();let calls=0;
 const guild={members:{cache:new Map(),fetch:async id=>{calls++;await gate.promise;return {id,displayAvatarURL:()=> 'server:'+id};}}};
 const user=id=>({id,displayAvatarURL:()=> 'fallback:'+id});
 const jobs=Array.from({length:5000},(_,i)=>fetchServerAvatarURL(user(String(i)),{},guild));
 const duplicate=fetchServerAvatarURL(user('0'),{},guild);
 await flush();const peak=calls;
 gate.release();const results=await Promise.all(jobs);
 assert.equal(peak,16);assert.equal(results.filter(x=>x.startsWith('server:')).length,16);
 assert.equal(await duplicate,'server:0');assert.equal(await fetchServerAvatarURL(user('4999'),{},guild),'server:4999');
});
test('5,000 Arcade avatar loads do not start more than 16 HTTP requests; no poisoned cache on overload',async()=>{
 const gate=barrier();let calls=0;
 const ctx={fetch:async()=>{calls++;await gate.promise;return new Response(new Uint8Array([1,2,3]));},Response,Buffer,AbortSignal,loadImage:async()=>({width:64,height:64})};
 const load=vm.runInNewContext(segment(play,'const playAvatarCache=new Map();','function drawAvatar(')+'\nloadAvatar',ctx);
 const jobs=Array.from({length:5000},(_,i)=>load({avatar:'https://test.invalid/'+i}));
 const duplicate=load({avatar:'https://test.invalid/0'});
 await flush();const peak=calls;
 gate.release();const results=await Promise.all(jobs);
 assert.equal(peak,16);assert.equal(results.filter(Boolean).length,16);assert.ok(await duplicate);
 assert.ok(await load({avatar:'https://test.invalid/4999'}));assert.equal(calls,17);
});
test('5,000 simultaneous Arcade player actions are bounded per session; internal queue still advances',async()=>{
 const gate=barrier(),session={channel:{id:'s'},queue:Promise.resolve(),phase:'game'},sessions=new Map([['s',session]]);
 let calls=0,rejected=0,internal=0;
 const ctx={sessions,arcadeShuttingDown315:false,retryRestoreChannels315:new Set(),arcadeInFlight315:new Set(),handlePlayInteraction315:async()=>{calls++;await gate.promise;return true;},privateResponse:async()=>{rejected++;},require:()=>({metrics:{record(){},begin:()=>()=>{}}}),checkpointArcade315(){}};
 vm.createContext(ctx);
 vm.runInContext(segment(play,'const arcadePlayerWork315=new WeakMap();','let scheduleState =')+segment(play,'function enqueue(session, action)','function arcadeWaiting315')+segment(play,'async function handlePlayInteraction(interaction)','async function handlePlayInteraction315'),ctx);
 const jobs=Array.from({length:5000},()=>ctx.handlePlayInteraction({customId:'play:join:s',channelId:'s'}));
 await flush();
 const peak=calls;await ctx.enqueue(session,async()=>{internal++;});
 gate.release();await Promise.all(jobs);
 assert.equal(peak,128);assert.equal(rejected,4872);assert.equal(internal,1);assert.equal(ctx.arcadeInFlight315.size,0);
 await ctx.handlePlayInteraction({customId:'play:join:s',channelId:'s'});assert.equal(calls,129);
});
test('offline movement burst respects retry interval and preserves the queue and IDs',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'cacabot-stress-')),file=path.join(dir,'queue.json');
 const client=new EventEmitter();Object.assign(client,{isReady:()=>true,guilds:{cache:new Map()},ws:{ping:0}});
 let at=100000,tick,fail=true;const sent=[];
 const stop=startDashboardSync({client,env:{CACABOT_SYNC_URL:'https://test.invalid/v1/snapshot',CACABOT_SYNC_SECRET:'x'.repeat(48),CACABOT_MOVEMENTS_FILE:file},logger:{},now:()=>at,setIntervalImpl:fn=>{tick=fn;return{}},clearIntervalImpl(){},fetchImpl:async(url,opts)=>{if(url.endsWith('/member-movements')){sent.push(JSON.parse(opts.body));return {status:fail?503:204};}return {status:204};}});
 try{
  for(let i=0;i<100;i++){client.emit('guildMemberAdd',{id:String(100000000000000000n+BigInt(i)),guild:{id:'720057528351850547'},user:{bot:false,username:'Test'}});await flush();}
  for(let i=0;i<5000;i++)tick();
  await flush();const attempts=sent.length;assert.equal(JSON.parse(fs.readFileSync(file)).length,100);
  at+=29999;await tick();await flush();assert.equal(sent.length,attempts);
  fail=false;at++;await tick();await flush();assert.equal(attempts,1);
  assert.deepEqual(sent[0],sent[1]);assert.equal(JSON.parse(fs.readFileSync(file)).length,99);
  for(let i=0;i<99;i++){await tick();await flush();}
  assert.deepEqual(JSON.parse(fs.readFileSync(file)),[]);assert.equal(new Set(sent.slice(1).map(x=>x.id)).size,100);
 }finally{stop();fs.rmSync(dir,{recursive:true,force:true});}
});
test('stopping sync aborts media and audit HTTP requests and ignores responses arriving after stop',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'cacabot-sync-stop-')),gate=barrier(),signals=new Map();let applied=0,accepted=0;
 const mockRequire=name=>name==='./social-media.js'?{revision:()=>1,usageSnapshot:()=>[],apply:()=>{applied++;return true;}}:name==='./admin-audit.js'?{privateChannel:async()=>null,packet:()=>({events:[{}],ack:[]}),accepted:()=>{accepted++;}}:name==='./durable-json'?require('../durable-json'):require(name);
 const ctx={require:mockRequire,module:{exports:{}},__dirname:dir,process,console,URL,AbortController,TextDecoder,Buffer,setTimeout,clearTimeout,setInterval,clearInterval};
 vm.runInNewContext(fs.readFileSync(require.resolve('../dashboard-sync.js'),'utf8'),ctx);
 const stop=ctx.module.exports.startDashboardSync({client:{isReady:()=>true,guilds:{cache:new Map()},ws:{ping:0}},executeAction:async()=>{},env:{CACABOT_SYNC_URL:'https://test.invalid/v1/snapshot',CACABOT_SYNC_SECRET:'x'.repeat(48),CACABOT_MOVEMENTS_FILE:path.join(dir,'q.json')},logger:{},setIntervalImpl:()=>({}),clearIntervalImpl(){},fetchImpl:async(url,opts)=>{
  const endpoint=new URL(url).pathname;
  if(['/v1/social-media','/v1/audit'].includes(endpoint)){signals.set(endpoint,opts.signal);await gate.promise;return {status:200,json:async()=>({accepted:[],alerts:[]})};}
  return {status:204};
 }});
 try{await flush();assert.equal(signals.size,2);stop();assert.ok([...signals.values()].every(s=>s.aborted));}
 finally{stop();gate.release();await flush();fs.rmSync(dir,{recursive:true,force:true});}
 assert.equal(applied,0);assert.equal(accepted,0);
});
test('10,000 rejected interaction responses cannot create a second unbounded REST queue',async()=>{
 let at=1000;
 const guard=createInteractionGuard({now:()=>at,maxActive:1,maxFeedback:32}),hold=guard.begin({id:'hold'});
 const gate=barrier();let sent=0,peak=0,running=0;
 const prefix=segment(fs.readFileSync(require.resolve('../index.js'),'utf8'),'const reservation315=interactionGuard315.begin(interaction);','const finishPerf315=perf315.observeInteraction(interaction);');
 const route=vm.runInNewContext('(async function(interaction){'+prefix+'\ntry{await interaction.reply();}finally{rejectionFeedback315?.();reservation315.finish?.();}})',{interactionGuard315:guard,perf315:{metrics:{record(){}}}});
 const make=i=>({id:String(i),reply:async()=>{sent++;running++;peak=Math.max(peak,running);await gate.promise;running--;}});
 const work=Array.from({length:10000},(_,i)=>route(make(i)));
 await flush();const admitted=sent;
 at+=1000;await route(make('new-window'));
 gate.release();await Promise.all(work);assert.equal(admitted,32);assert.equal(peak,32);
 // The new window can reply once in-flight reservations are released.
 await route(make('recovered'));assert.equal(sent,33);
 await Promise.all(Array.from({length:100},(_,i)=>route(make('burst'+i))));
 assert.equal(sent,64);hold.finish();
});
test('Arcade text overload produces at most one feedback message while Discord is stalled',async()=>{
 const gate=barrier(),session={},ctx={silent:x=>x};
 vm.createContext(ctx);
 vm.runInContext(segment(play,'const arcadeBusyReplies315=new WeakMap();','let scheduleState ='),ctx);
 let sent=0;
 const message={reply:async()=>{sent++;await gate.promise;}};
 const jobs=Array.from({length:5000},()=>ctx.arcadeBusyReply315(session,message));
 await flush();const peak=sent;gate.release();await Promise.all(jobs);
 assert.equal(peak,1);await ctx.arcadeBusyReply315(session,message);assert.equal(sent,1);
});

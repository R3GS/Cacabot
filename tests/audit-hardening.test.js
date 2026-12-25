'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
function segment(file,start,end,ctx){
 const src=fs.readFileSync(require('node:path').join(__dirname,'..',file),'utf8');
 const a=src.indexOf(start),b=src.indexOf(end,a+start.length);
 assert.ok(a>=0&&b>a);
 return vm.runInNewContext(src.slice(a,b)+'\n;('+ctx.exportName+')',ctx);
}
const embed=class{setColor(){return this}setTitle(){return this}setDescription(){return this}setTimestamp(){return this}setAuthor(){return this}setThumbnail(){return this}};
const quiet={warn(){},error(){}};
test('destitution : refus de rôle, reprise et verrou sans annonce mensongère',async()=>{
 const vote={targetId:'u',guildId:'g',channelId:'c',pour:['a','b'],contre:[],endsAt:0};
 const votes={m:vote};let attempts=0,announcements=0,logs=0,hasRole=true;
 const member={user:{},roles:{cache:{has:()=>hasRole},remove:async()=>{attempts++;if(attempts===1)throw Error('Discord hors ligne');hasRole=false}}};
 const guild={id:'g',members:{fetch:async()=>member}};
 const channel={guild,isTextBased:()=>true,messages:{fetch:async()=>null},send:async()=>{announcements++}};
 const state={client:{channels:{cache:new Map([['c',channel]])},guilds:{cache:new Map()},users:{fetch:async()=>({})}},saveAll:async()=>{},demanderSauvegarde(){},EPSYS_ID:'e'};
 const run=segment('security.js','const destitutionClosures =','async function verifierDestitutionsExpirees',{exportName:'cloturerVoteDestitution',getDestitutionVotesMap:()=>votes,securityState:state,DESTITUTION_MIN_VOTES:2,MODO_ROLE_ID:'r',MOD_CHANNEL_ID:'c',EmbedBuilder:embed,envoyerMpSanction:async()=>true,logModerationStaff:async()=>{logs++},console:quiet});
 await run('m');assert.equal(vote.closurePending,true);assert.equal(announcements,0);assert.equal(logs,0);
 await Promise.all([run('m'),run('m')]);assert.equal(attempts,2);assert.equal(announcements,1);assert.equal(logs,1);assert.equal(votes.m,undefined);
});
test('Roulette : résultat non publié, reprise sans recréditer les trois redirections',async()=>{
 const vote={targetId:'u',guildId:'g',channelId:'c',pour:['a'],contre:[],expireAt:0};
 const votes=new Map([['m',vote]]),charges=new Map();let sends=0;
 const guild={id:'g',members:{fetch:async()=>({displayName:'Test'})},channels:{cache:new Map()}};
 const channel={guild,isTextBased:()=>true,messages:{fetch:async()=>null},send:async()=>{if(++sends===1)throw Error('réseau')}};
 guild.channels.cache.set('c',channel);
 const client={channels:{cache:new Map([['c',channel]])},guilds:{cache:new Map([['g',guild]])}};
 const run=segment('roulette.js','const rouletteVoteClosures =','function armerTimersVoteRoulette',{exportName:'cloturerVoteRoulette',rouletteVoteTimers:new Map(),rouletteVoteCanvasPending:new Map(),rouletteVotesPublics:votes,bridge:{saveAll:async()=>{},demanderSauvegarde(){}},ROULETTE_SALON_ID:'c',rouletteVoteRedirectCharges:charges,rouletteVoteVotants:new Map(),deverrouillerSucces(){},getRouletteGifAsset:()=>null,EmbedBuilder:embed,MessageFlags:{SuppressNotifications:1},console:quiet,setTimeout:()=>({unref(){}})});
 await run({currentMsgId:'m'},client);assert.equal(vote.closurePending,true);assert.equal(charges.get('u'),3);
 await Promise.all([run({currentMsgId:'m'},client),run({currentMsgId:'m'},client)]);assert.equal(vote.closurePending,false);assert.equal(charges.get('u'),3);assert.equal(sends,2);
});
test('transcript : récupère plus de 100 messages et refuse un historique partiel',async()=>{
 const pages=[Array.from({length:100},(_,i)=>({id:String(200-i),createdTimestamp:200-i,author:{tag:'test'},content:'a'})),[{id:'100',createdTimestamp:100,content:'b'}]];
 let writes=[],index=[],calls=0,fail=false;
 const channel={name:'test',id:'c',isTextBased:()=>true,messages:{fetch:async opts=>{const i=calls++;if(i===1){assert.equal(opts.before,'101');if(fail)throw Error('network')}return new Map(pages[i].map(m=>[m.id,m]));}}};
 const run=segment('security.js','async function genererEtSauvegarderTranscript','// Construction de la vue',{exportName:'genererEtSauvegarderTranscript',tribunalActiveCases:new Map(),chargerArchives:()=>[],sauvegarderArchives:v=>{index=v},writeDurableSync:(p,c)=>writes.push(c),ARCHIVES_DIR:'/tmp',path:require('node:path'),console:quiet,MOD_CHANNEL_ID:'staff'});
 const params={channel,targetId:'u',targetTag:'test',decision:'test',guild:{channels:{cache:new Map(),fetch:async()=>null}}};
 const result=await run(params);assert.equal(result.messageCount,101);assert.equal(index.length,1);assert.equal(writes.length,1);
 calls=0;fail=true;writes=[];index=[];assert.equal(await run(params),null);assert.equal(writes.length,0);assert.equal(index.length,0);
});
test('crédits Roulette : refuse montants invalides et identité différente',()=>{
 const user={points:1,inventory:{booster:1}};let saves=0;
 const run=segment('tcg.js','function sampleGuaranteedCards315','function reduceTcgBoosterCooldown',{exportName:'({sampleGuaranteedCards315,addTcgPointsFromRoulette,addTcgBoostersFromRoulette})',hasTcgRole:()=>true,getOrCreateTcgUser:()=>user,P315:{credit:(u,n)=>u.points+=n},tcgBridge:{demanderSauvegarde:()=>saves++}});
 for(const n of [0,-1,NaN,Infinity,1.5]){assert.equal(run.addTcgPointsFromRoulette('u',n,{id:'u'}).applied,false);assert.equal(run.addTcgBoostersFromRoulette('u',n,{id:'u'}),false)}
 assert.equal(run.addTcgBoostersFromRoulette('u',4,{id:'other'}),false);assert.equal(saves,0);
 assert.equal(run.addTcgBoostersFromRoulette('u',2,{id:'u'}),true);assert.equal(user.inventory.booster,3);
 assert.equal(run.addTcgPointsFromRoulette('u',2,{id:'u'}).balance,3);
 const pool=[1,2,3,4];assert.deepEqual(Array.from(run.sampleGuaranteedCards315(pool,2,()=>0.99)),[4,1]);assert.deepEqual(pool,[1,2,3,4]);
});
test('réponse Sync : limitation du flux et annulation avant lecture de la suite',async()=>{
 const {readBoundedResponse}=require('../dashboard-sync');
 let cancelled=false;
 const response=new Response(new ReadableStream({pull(controller){controller.enqueue(new Uint8Array(8));},cancel(){cancelled=true;}}));
 await assert.rejects(readBoundedResponse(response,10),/too large/);
 assert.equal(cancelled,true);
 const normal=new Response('éclair');assert.equal(await readBoundedResponse(normal,20),'éclair');
});
test('heartbeat Sync indépendant d’une action administrative lente',async()=>{
 const {startDashboardSync}=require('../dashboard-sync');
 const id='10000000-0000-4000-8000-000000000001';let at=100000,run,release,claims=0,heartbeats=0;
 const stop=startDashboardSync({client:{isReady:()=>true,ws:{ping:1},guilds:{cache:new Map()}},env:{CACABOT_SYNC_URL:'https://example.test/v1/snapshot',CACABOT_SYNC_SECRET:'a'.repeat(48)},now:()=>at,setIntervalImpl:f=>{run=f;return 1},clearIntervalImpl(){},logger:quiet,executeAction:()=>new Promise(r=>{release=r}),fetchImpl:async url=>{
   if(url.endsWith('/snapshot'))heartbeats++;
   if(url.endsWith('/actions/claim')&&++claims===1)return Response.json({id,expiresAt:at+60000});
   return new Response(null,{status:204});
 }});
 await new Promise(r=>setImmediate(r));assert.equal(typeof release,'function');assert.equal(heartbeats,1);
 at+=30001;await run();assert.equal(heartbeats,2);assert.equal(claims,1);
 release({state:'success',result:'saved'});await new Promise(r=>setImmediate(r));stop();
});
test('Arcade : rapproche l’historique seulement des crédits confirmés et conserve les plans invalides',async()=>{
 const key='play-test-1-2-vitrine',history={u:[{key,rank:1,score:81,points:null,gems:null}],v:[{key,rank:2,points:null,gems:null}]};
 const scheduleState={pendingRewards315:{[key]:{groups:[{ids:['u','v'],points:20,gems:5}]},invalid:{}},history315:history};
 const ledger={[key+':u']:{points:20,gems:5}};let warnings=0;
 const run=segment('play.js','async function retryArcadeRewards315(client)','async function rewardArcadeOnce315',{exportName:'retryArcadeRewards315',rewardRetryBusy315:false,liveRewardKeys315:new Set(),scheduleState,validArcadeRewardRecord315:k=>k===key,grantMinigameTcgPoints:async()=>[],scheduleDataBridge:{getData:()=>({minigameRewardLedger:ledger})},saveScheduleState(){},console:{warn(){warnings++}}});
 await run({});await run({});
 assert.equal(history.u[0].points,20);assert.equal(history.u[0].gems,5);assert.equal(history.u[0].score,81);
 assert.equal(history.v[0].points,null);assert.ok(scheduleState.pendingRewards315.invalid);assert.equal(warnings,1);
});
test('journal administratif : le résultat survit à la panne réseau et ne rejoue pas l’action',async()=>{
 const os=require('node:os'),path=require('node:path'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'caca-report-')),file=path.join(dir,'report.json');
 const {startDashboardSync}=require('../dashboard-sync');
 let executed=0,claims=0,results=[],fail=true,stop;const id='10000000-0000-4000-8000-000000000001';
 const start=()=>startDashboardSync({client:{isReady:()=>true,ws:{ping:1},guilds:{cache:new Map()}},env:{CACABOT_SYNC_URL:'https://example.test/v1/snapshot',CACABOT_SYNC_SECRET:'a'.repeat(48),CACABOT_ACTION_REPORT_FILE:file},setIntervalImpl:()=>1,clearIntervalImpl(){},logger:quiet,executeAction:async()=>{executed++;return {state:'success',result:'saved'}},fetchImpl:async(url,opts)=>{
 if(url.endsWith('/actions/claim')&&++claims===1)return Response.json({id,expiresAt:Date.now()+60000});
 if(url.endsWith('/actions/result')){results.push(JSON.parse(opts.body));return new Response(null,{status:fail?503:204});}
 return new Response(null,{status:204});
 }});
 const flush=()=>new Promise(r=>setImmediate(r));
 try{stop=start();await flush();assert.equal(executed,1);assert.equal(JSON.parse(fs.readFileSync(file)).body.state,'success');stop();fail=false;stop=start();await flush();assert.equal(executed,1);assert.equal(claims,1);assert.deepEqual(results[0],results[1]);assert.equal(JSON.parse(fs.readFileSync(file)),null);}finally{stop?.();fs.rmSync(dir,{recursive:true,force:true});}
});
test('mouvements : entrée invalide conservée à part sans bloquer la suivante',async()=>{
 const os=require('node:os'),path=require('node:path'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'caca-moves-')),file=path.join(dir,'moves.json');
 const {startDashboardSync}=require('../dashboard-sync');const invalid={id:'bad'},valid={id:'10000000-0000-4000-8000-000000000001',memberId:'123456789012345678',name:'test',kind:'join',at:Date.now(),joinedAt:null};
 fs.writeFileSync(file,JSON.stringify([invalid,valid]));const sent=[];
 const stop=startDashboardSync({client:{isReady:()=>true,ws:{ping:1},guilds:{cache:new Map()}},env:{CACABOT_SYNC_URL:'https://example.test/v1/snapshot',CACABOT_SYNC_SECRET:'a'.repeat(48),CACABOT_MOVEMENTS_FILE:file},setIntervalImpl:()=>1,clearIntervalImpl(){},logger:quiet,fetchImpl:async(url,opts)=>{if(url.endsWith('/member-movements'))sent.push(JSON.parse(opts.body));return new Response(null,{status:204})}});
 try{await new Promise(r=>setImmediate(r));assert.deepEqual(sent,[valid]);assert.deepEqual(JSON.parse(fs.readFileSync(file+'.invalid.json')),[invalid]);assert.deepEqual(JSON.parse(fs.readFileSync(file)),[]);}finally{stop();fs.rmSync(dir,{recursive:true,force:true});}
});
test('précontrôle économie : un solde incohérent est refusé sans être réécrit',()=>{
 const reports=[];
 const run=segment('tcg.js','function auditBalance315(uid,u)','const economyBusy315',{exportName:'auditBalance315',isSandboxId:()=>false,auditEconomy315:(action,id,record)=>reports.push({action,id,record}),console:quiet});
 const u={points:10,gems:2,freeBoosters:1,cards:{a:2},inventory:{booster:0}};
 assert.equal(run('u',u),true);u.gems=-1;assert.equal(run('u',u),false);assert.equal(u.gems,-1);assert.equal(reports.length,1);
});
test('Arcade : snapshot irrécupérable isolé seulement après écriture durable',()=>{
 const record={version:1,data:{game:'unknown'}},active={public:record},quarantine={},retry=new Set(['public']);let fail=true;
 const run=segment('play.js','function quarantineArcadeSnapshot315','function checkpointArcade315',{exportName:'({quarantineArcadeSnapshot315,arcadeSnapshotInvalid315})',activeSnapshots315:active,quarantinedSnapshots315:quarantine,retryRestoreChannels315:retry,createHash:require('node:crypto').createHash,writeArcadeSnapshots315:()=>{if(fail)throw Error('disk')},GUIDES:{fmk:[]},PLAY_CHANNEL_ID:'public',PLAY_TEST_CHANNEL_ID:'test',PLAY_TEST_OWNER_ID:'owner',console:quiet});
 assert.ok(run.arcadeSnapshotInvalid315(record,'public'));
 const map={__arcade315:'map',data:[]};
 const data={game:'fmk',runId:'1',players:map,people:map,pending:map};
 assert.equal(run.arcadeSnapshotInvalid315({version:1,data},'public'),null);
 assert.equal(run.arcadeSnapshotInvalid315({version:1,data:{...data,test:true,host:'owner'}},'private'),null);
 assert.ok(run.arcadeSnapshotInvalid315({version:1,data:{...data,test:true,host:'other'}},'private'));
 assert.ok(run.arcadeSnapshotInvalid315({version:1,data},'private'));
 assert.ok(run.arcadeSnapshotInvalid315({version:1,data:{...data,test:true,host:'owner',scheduled:true}},'private'));
 assert.throws(()=>run.quarantineArcadeSnapshot315('public',record,'schema'),/disk/);
 assert.equal(active.public,record);assert.equal(Object.keys(quarantine).length,0);assert.ok(retry.has('public'));
 fail=false;run.quarantineArcadeSnapshot315('public',record,'schema');
 assert.equal(active.public,undefined);assert.equal(Object.values(quarantine)[0].record,record);assert.equal(retry.has('public'),false);
});
test('quotidiens : rattrapage court et aucune relance du même créneau',async()=>{
 let time=new Date('2026-12-24T09:08:00Z').getTime(),launches=0;
 const RealDate=Date;class Clock extends RealDate{constructor(...a){super(...(a.length?a:[time]));}static now(){return time;}}
 const motusData={};const run=segment('index.js','const verifierMotusAutomatique =','scheduleNonOverlappingCheck(\'mini-jeux\'',{exportName:'verifierMotusAutomatique',require:p=>{assert.equal(p,'./daily-game-plans.js');return require('../daily-game-plans.js');},Date:Clock,donneesChargees:true,arretEnCours:false,client:{guilds:{cache:new Map([['720057528351850547',{}]])}},motusData,envoyerMotusQuotidien:async(_,h)=>{launches++;motusData.dateKey='20261224_'+h+'h'},saveAll:async()=>{},rebusLastDateKey:null,penduData:{},verifierManchesPendu:async()=>{},verifierSuiteMotus315:async()=>{},console:quiet});
 await run();await run();assert.equal(launches,1);
 time=new Date('2026-12-24T18:16:00Z').getTime();await run();assert.equal(launches,1);
});
test('avatar Arcade : réponse trop lourde annulée, image normale conservée',async()=>{
 let cancelled=false,calls=0;
 const fetch=async()=>++calls===1?new Response(new ReadableStream({pull(c){c.enqueue(new Uint8Array(1024*1024));},cancel(){cancelled=true;}})):new Response(new Uint8Array([1,2,3]));
 const run=segment('play.js','const playAvatarCache=new Map();','function drawAvatar',{exportName:'loadAvatar',fetch,Buffer,AbortSignal,loadImage:async b=>b});
 assert.equal(await run({avatar:'big'}),null);assert.equal(cancelled,true);
 assert.deepEqual(await run({avatar:'small'}),Buffer.from([1,2,3]));
});
test('durées de modération : refuse les valeurs hors entiers sûrs',()=>{
 const run=segment('security.js','function parseDurationMs(str)','function formatDurationFr',{exportName:'parseDurationMs'});
 assert.equal(run('15min'),900000);assert.equal(run('1j'),86400000);
 assert.equal(run('999999999999999999999j'),null);assert.equal(run('0s'),null);assert.equal(run({}),null);
});

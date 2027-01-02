'use strict';
const {performance,monitorEventLoopDelay}=require('node:perf_hooks');
function createMetrics({clock=()=>performance.now(),capacity=256,maxKeys=128}={}){
 const groups=new Map();let active=0;const activeByKey=new Map();
 function record(key,ms){if(!Number.isFinite(ms)||ms<0)return;if(!groups.has(key)){if(groups.size>=Math.max(0,maxKeys-1)&&key!=='other')key='other';if(!groups.has(key))groups.set(key,{count:0,max:0,samples:[]});}const g=groups.get(key);g.count++;g.max=Math.max(g.max,ms);g.samples.push(ms);if(g.samples.length>capacity)g.samples.shift();}
 function begin(key){active++;activeByKey.set(key,(activeByKey.get(key)||0)+1);const start=clock();let done=false;return ()=>{if(done)return;done=true;active--;const n=activeByKey.get(key)-1;if(n)activeByKey.set(key,n);else activeByKey.delete(key);api.record(key,Math.max(0,clock()-start));};}
 function snapshot(){return {active,interactions:[...activeByKey].filter(([key])=>key.startsWith('interaction:')||key.startsWith('slash:')).reduce((n,[,v])=>n+v,0),groups:[...groups].map(([key,g])=>{const a=g.samples.slice().sort((x,y)=>x-y);return {key,count:g.count,p95:a[Math.max(0,Math.ceil(a.length*.95)-1)]||0,max:g.max};})};}
 const api={begin,record,snapshot};return api;
}
const metrics=createMetrics();
const {createTechnical}=require('./dashboard-technical');
const technical=createTechnical({file:process.env.CACABOT_STATE_DIR?require('node:path').join(process.env.CACABOT_STATE_DIR,'dashboard-technical.json'):null});
const recent=require('./perf-health.js').createRecentMetrics();
const originalRecord=metrics.record;
metrics.record=(key,ms)=>{originalRecord(key,ms);recent.record(key,ms);if(typeof key==='string'&&key.startsWith('error:'))technical.error(({'error:interaction':'interaction','error:expired-interaction':'expired','error:backup':'backup','error:backup-remote':'backup_remote','error:duplicate':'duplicate','error:duplicate-alert':'duplicate_alert','error:duplicate-replay':'duplicate_interaction_replay','error:duplicate-busy':'duplicate_interaction_busy'})[key]||'other');};
const loop=monitorEventLoopDelay({resolution:20});loop.enable();
const loopTimer=setInterval(()=>{if(loop.count>0)recent.record('loop',loop.percentile(95)/1e6);loop.reset();},30000);loopTimer.unref();
function currentHealth(render,backup,lastSaved){const memory=process.memoryUsage(),s=metrics.snapshot();return require('./perf-health.js').assessHealth({recent:recent.snapshot(),render,backup,lastSaved,interactions:s.interactions,rss:Math.round(memory.rss/1048576),uptime:process.uptime(),loopNow:loop.count>0?loop.percentile(95)/1e6:null});}
function interactionKey(i){if(i.commandName)return 'slash:'+i.commandName;const parts=String(i.customId||'unknown').split(':');if(parts.length===1)parts[0]=parts[0].replace(/_\d.*$/,'');return 'interaction:'+parts.slice(0,2).map(p=>/^[a-z][a-z_-]{0,40}$/i.test(p)?p:'*').join(':');}
// Discord callback timing: separate gateway/event-loop delay, local routing and REST.
// Log only sanitized route keys and numeric error codes; no interaction tokens or payloads.
function createInteractionDiagnostic(log,{now=Date.now,interval=30000,max=128}={}){
 const recent=new Map();
 return event=>{
  const key=event.route+':'+event.phase+':'+event.method+':'+event.code;
  const at=now(),previous=recent.get(key);
  if(previous!==undefined&&at-previous<interval)return;
  if(recent.size>=max)recent.delete(recent.keys().next().value);
  recent.set(key,at);log('[INTERACTION] '+JSON.stringify(event));
 };
}
function isTerminalInteractionError(error){return [10062,40060].includes(Number(error?.code));}
function observeInteraction(i,{diagnostic=()=>{},now=Date.now,slow=2500}={}){
 const key=interactionKey(i),finish=metrics.begin(key),received=now();
 const created=Number.isFinite(i.createdTimestamp)?i.createdTimestamp:received;
 let acknowledged=false,pending=0,finished=false,counted=false,kind=null,terminal=false;
 const age=at=>Math.max(0,at-created);
 function report(phase,method,start,error){
  try{diagnostic({route:key,phase,method,code:Number.isFinite(Number(error?.code))?Number(error.code):null,gatewayMs:age(received),routingMs:Math.max(0,start-received),restMs:Math.max(0,now()-start),ageMs:age(now())});}catch{}
 }
 function check(){if(finished&&!pending&&!acknowledged&&!counted&&!i.deferred&&!i.replied){counted=true;metrics.record('unacknowledged',0);report('unacknowledged',null,now());}}
 for(const method of ['reply','update','deferReply','deferUpdate','showModal','respond','editReply','followUp']){
  if(typeof i[method]!=='function')continue;
  const original=i[method],initial=!['editReply','followUp'].includes(method);
  i[method]=async function(...args){
   const start=now();if(initial)pending++;
   try{
    const result=await original.apply(this,args);
    if(initial&&!acknowledged){acknowledged=true;kind=method;metrics.record('ack:'+key,age(now()));if(age(now())>=slow)report('slow-ack',method,start);}
    return result;
   }catch(error){
    if(initial&&isTerminalInteractionError(error))terminal=true;
    report(initial?'ack-failed':'response-failed',method,start,error);throw error;
   }finally{if(initial)pending--;check();}
  };
 }
 const done=()=>{finish();finished=true;check();};
 done.canFallback=()=>!terminal&&!pending&&!acknowledged&&!i.deferred&&!i.replied;
 done.kind=()=>kind;
 return done;
}
function summary(render,backup={running:false,waiting:0}){const m=process.memoryUsage(),s=metrics.snapshot();const rows=s.groups.filter(g=>g.key!=='unacknowledged').sort((a,b)=>b.p95-a.p95).slice(0,10).map(g=>g.key+' : '+Math.round(g.p95)+' ms (p95, '+g.count+' mesures)');
 return ['RAM RSS : '+Math.round(m.rss/1048576)+' Mo • Heap : '+Math.round(m.heapUsed/1048576)+' Mo','Interactions en cours : '+s.interactions,'Retard boucle Node (p95) : '+Math.round(loop.percentile(95)/1e6)+' ms','Rendus actifs : '+render.running+' • En attente : '+render.queued,'Sauvegarde : '+(backup.running?'en cours':'inactive')+' • Demandes en attente : '+backup.waiting,'Interactions sans acquittement observé : '+(s.groups.find(g=>g.key==='unacknowledged')?.count||0),'Interactions expirées (routeur) : '+(s.groups.find(g=>g.key==='error:expired-interaction')?.count||0),'Alertes répétitives regroupées : '+(s.groups.filter(g=>g.key==='error:duplicate'||g.key==='error:duplicate-alert').reduce((n,g)=>n+g.count,0)),'','**Temps les plus élevés (depuis le démarrage, p95 sur les 256 dernières mesures)**',...rows].join('\n').slice(0,3900);}
module.exports={createMetrics,metrics,observeInteraction,summary,interactionKey,currentHealth,technical,createInteractionDiagnostic,isTerminalInteractionError};


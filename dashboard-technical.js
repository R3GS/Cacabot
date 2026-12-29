'use strict';
const fs=require('node:fs'),path=require('node:path'),{randomUUID}=require('node:crypto');
const {writeDurableSync}=require('./durable-json');
const categories=['interaction','expired','backup','backup_remote','duplicate','runtime','discord','node','other','gif_channel_unavailable','gif_channel_out_of_scope','gif_history_permission_missing','gif_attachments_unresolved','gif_attachment_missing','gif_signature_invalid','gif_discord_request_failed','gif_discord_temporarily_unavailable','gif_index_write_failed','duplicate_alert','duplicate_interaction_replay','duplicate_interaction_busy'];
const targets=['local','discord','validation'];
const integrity=['verified','legacy','invalid','unknown'];
const clamp=(v,max)=>Number.isSafeInteger(v)&&v>=0&&v<=max?v:null;
function createTechnical({clock=Date.now,monotonic=()=>process.hrtime.bigint(),cpu=()=>process.cpuUsage(),file=null,limit=512}={}){
 let events=[],dropped=0,durable=!!file,lastPersist=0;
 const valid=e=>e&&typeof e.id==='string'&&/^[a-f0-9-]{36}$/.test(e.id)&&Number.isSafeInteger(e.at)&&e.at>0&&(e.kind==='error'?categories.includes(e.category)&&Number.isSafeInteger(e.count)&&e.count>0:e.kind==='backup'&&targets.includes(e.target)&&['success','failed'].includes(e.state)&&integrity.includes(e.integrity)&&(e.bytes===null||clamp(e.bytes,1000000000000)!==null)&&(e.sequence===null||clamp(e.sequence,1000000000000)!==null));
 if(file)try{const p=JSON.parse(fs.readFileSync(file,'utf8'));events=(Array.isArray(p.events)?p.events:[]).filter(valid).slice(-limit);dropped=clamp(p.dropped,1000000000)||0;}catch(e){if(e.code!=='ENOENT')durable=false;}
 function persist(){if(!file)return;try{writeDurableSync(file,JSON.stringify({events,dropped}));durable=true;lastPersist=clock();}catch{durable=false;}}
 function append(e){if(events.length>=limit){const old=events.shift();dropped=Math.min(1000000000,dropped+(old.kind==='error'?old.count:1));}events.push(e);persist();}
 function error(category){
  if(!categories.includes(category))category='other';
  const at=Math.floor(clock()/60000)*60000;
  const e=events.find(x=>x.kind==='error'&&x.category===category&&x.at===at);
  if(e){e.count=Math.min(1000000000,e.count+1);if(clock()-lastPersist>=1000)persist();}
  else append({id:randomUUID(),kind:'error',category,at,count:1});
 }
 function backup(target,state,bytes,sequence,verified,at=clock()){
  if(!targets.includes(target)||!['success','failed'].includes(state)||!integrity.includes(verified))return;
  append({id:randomUUID(),kind:'backup',target,state,bytes:clamp(bytes,1000000000000),sequence:clamp(sequence,1000000000000),integrity:verified,at:clamp(at,Number.MAX_SAFE_INTEGER)||clock()});
 }
 let previousCpu=cpu(),previousTime=monotonic();
 function snapshot(){
  if(events.length)persist();
  const time=monotonic(),usage=cpu(),elapsed=Number(time-previousTime)/1000,total=usage.user+usage.system-previousCpu.user-previousCpu.system;
  const cpuTenths=elapsed>=1000000&&total>=0?Math.min(1000000,Math.round(total/elapsed*1000)):null;
  if(elapsed>=1000000){previousCpu=usage;previousTime=time;}
  return {cpuTenths,uptimeSeconds:Math.floor(process.uptime()),durable,dropped,events:events.slice(0,40).map(e=>({...e}))};
 }
 function acknowledge(sent){
  if(!sent)return;
  const ids=new Map(sent.events.map(e=>[e.id,e]));
  events=events.filter(e=>{const s=ids.get(e.id);return !s||e.kind==='error'&&e.count>s.count;});
  if(ids.size)persist();
 }
 return {error,backup,snapshot,acknowledge};
}
module.exports={createTechnical};

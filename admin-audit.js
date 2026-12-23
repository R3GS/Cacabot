'use strict';
const fs=require('node:fs'),path=require('node:path'),{randomUUID}=require('node:crypto');
const file=process.env.CACABOT_AUDIT_FILE||path.join(__dirname,'dashboard-admin-audit.json');
let queue=[],ack=[];
try{const data=JSON.parse(fs.readFileSync(file,'utf8'));if(Array.isArray(data.queue)&&Array.isArray(data.ack)){queue=data.queue;ack=data.ack;}}catch{}
const clean=(v,n)=>String(v??'').replace(/[\x00-\x1f\x7f]/g,' ').slice(0,n);
function persist(next,delivered){fs.writeFileSync(file+'.tmp',JSON.stringify({queue:next,ack:delivered}),{mode:0o600});fs.renameSync(file+'.tmp',file);queue=next;ack=delivered;}
function record({id=randomUUID(),actor,target,field,expected='',value='',reason='',state='observed',created_at=Date.now()}){
 if(queue.some(x=>x.id===id))return;
 const event={id,actor:clean(actor,20),target:clean(target,100),field:clean(field,100),expected:clean(expected,500),value:clean(value,500),reason:clean(reason,250),state,created_at};
 persist([...queue,event],ack);
}
function native(entry,guild){
 if(guild?.id!=='720057528351850547'||!entry?.executorId||!/^\d{17,20}$/.test(entry.executorId)||![10,11,12,20,21,22,23,24,25,26,27,28,30,31,32,40,41,42,50,51,52,60,61,62,140,141,142].includes(entry.action))return;
 record({id:entry.id,actor:entry.executorId,target:entry.targetId||'',field:'Audit Discord · '+entry.action,reason:entry.reason||'',created_at:entry.createdTimestamp||Date.now()});
}
function packet(alerts){return {events:queue.slice(0,20),ack:ack.slice(0,20),alerts};}
function accepted(sent,response){const sentIds=new Set(sent.events.map(x=>x.id)),ids=new Set((response.accepted||[]).filter(x=>sentIds.has(x))),sentAck=new Set(sent.ack);if(ids.size||sentAck.size)persist(queue.filter(x=>!ids.has(x.id)),ack.filter(x=>!sentAck.has(x)));}
function delivered(id){if(!ack.includes(id))persist(queue,[...ack,id]);}
async function privateChannel(client,env){
 const id=env.CACABOT_AUDIT_CHANNEL_ID;if(!/^\d{17,20}$/.test(id||''))return null;
 const guild=client.guilds.cache.get('720057528351850547');if(!guild)return null;
 const channel=guild.channels.cache.get(id)||await guild.channels.fetch(id).catch(()=>null);
 if(!channel||channel.type!==0||channel.permissionsFor(guild.roles.everyone)?.has('ViewChannel')!==false||!channel.permissionsFor(guild.members.me)?.has(['ViewChannel','SendMessages']))return null;
 return channel;
}
module.exports={record,native,packet,accepted,delivered,privateChannel};

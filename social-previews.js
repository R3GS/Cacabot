'use strict';
// Only existing attachments requested by the authenticated Dashboard are looked up.
// Attachment snowflakes are used as anchors for the documented channel history API,
// never as message IDs. Nothing from unrelated messages is retained or transmitted.
const MAX=80,MAX_GROUPS=4,MAX_INDEX=512;
const fs=require('node:fs'),path=require('node:path');
const {writeDurableSync}=require('./durable-json');
const defaultIndex=process.env.CACABOT_STATE_DIR?path.join(process.env.CACABOT_STATE_DIR,'social-preview-index.json'):null;
const snowflake=v=>typeof v==='string'&&/^\d{17,20}$/.test(v);
function loadIndex(file){try{return new Map(Object.entries(JSON.parse(fs.readFileSync(file,'utf8'))).filter(([k,v])=>parseKey(k)&&snowflake(v)).slice(-MAX_INDEX));}catch{return new Map();}}
// Existing library storage channel, explicitly scoped even if hosted in another guild.
const STORAGE_CHANNEL='1128032964924670053';
function parseKey(key){
 if(typeof key!=='string'||key.length>1000)return null;
 const match=/^\/attachments\/(\d{17,20})\/(\d{17,20})\/[^/?#]+$/.exec(key);
 return match?{key,channel:match[1],id:match[2],group:match[1]+':'+(BigInt(match[2])>>22n)/30000n}:null;
}
function signedKey(value,now){
 try{
  const u=new URL(value);if(u.protocol!=='https:'||u.username||u.password||u.port||u.hash||!['cdn.discordapp.com','media.discordapp.net'].includes(u.hostname)||value.length>1024||!parseKey(u.pathname))return null;
  const ex=u.searchParams.get('ex')||'',issued=u.searchParams.get('is')||'',hm=u.searchParams.get('hm')||'';
  if(!/^[a-f0-9]{1,12}$/i.test(ex)||!/^[a-f0-9]{1,12}$/i.test(issued)||!/^[a-f0-9]{64}$/i.test(hm)||parseInt(ex,16)*1000<=now+60000)return null;
  return u.pathname;
 }catch{return null;}
}
async function resolvePreviews(client,guildId,targets,{now=Date.now(),indexFile=defaultIndex,stopped=()=>false,diagnostic=(data)=>console.warn('[GIF previews]',JSON.stringify(data))}={}){
 if(!Array.isArray(targets)||targets.length>MAX)return [];
 const parsed=targets.map(parseKey);if(parsed.some(x=>!x))return [];
 const index=loadIndex(indexFile);let changed=false;
 const groups=new Map(),wanted=new Set(targets),found=new Map();
 for(const x of parsed){if(!groups.has(x.group)){if(groups.size>=MAX_GROUPS)continue;groups.set(x.group,[]);}groups.get(x.group).push(x);}
 const guild=client.guilds?.cache?.get(guildId);
 const report=(reason,channel,extra={})=>{try{diagnostic({reason,channel,...extra});}catch{}};
 for(const group of groups.values()){
  if(stopped())break;
  // The midpoint covers nearby uploads while capping reads to one history page per group.
  group.sort((a,b)=>a.id.length-b.id.length||a.id.localeCompare(b.id));
  const anchor=group[Math.floor(group.length/2)];
  try{
   const channel=anchor.channel===STORAGE_CHANNEL?(client.channels?.cache?.get(anchor.channel)||guild?.channels?.cache?.get(anchor.channel)||await client.channels?.fetch(anchor.channel)||await guild?.channels?.fetch(anchor.channel)):(guild?.channels?.cache?.get(anchor.channel)||await guild?.channels?.fetch(anchor.channel));
   const owner=channel?.guild||(channel?.guildId===guildId?guild:null);
   if(stopped())break;
   if(!channel){report('channel_unavailable',anchor.channel);continue;}
   if(String(channel.id||anchor.channel)!==anchor.channel||((channel.guildId||owner?.id)!==guildId&&anchor.channel!==STORAGE_CHANNEL)){report('channel_out_of_scope',anchor.channel);continue;}
   if(!channel.messages?.fetch||!owner?.members?.me||!channel.permissionsFor?.(owner.members.me)?.has(['ViewChannel','ReadMessageHistory'])){report('history_permission_missing',anchor.channel);continue;}
   let invalid=0;
   let scanned=0;
   const inspect=message=>{for(const attachment of message?.attachments?.values()||[]){
    const key=signedKey(attachment.url,now);
    if(!key&&group.some(x=>x.id===String(attachment.id)))invalid++;
    if(key&&wanted.has(key)&&parseKey(key).channel===anchor.channel&&String(attachment.id)===parseKey(key).id){
     found.set(key,attachment.url);
     if(snowflake(message.id)&&index.get(key)!==message.id){index.delete(key);index.set(key,message.id);changed=true;}
    }
   }};
   const known=[...new Set(group.map(x=>index.get(x.key)).filter(Boolean))].slice(0,8);
   for(const id of known){if(stopped())break;try{inspect(await channel.messages.fetch({message:id,cache:false,force:true}));}catch(e){if(e?.code===10008){for(const x of group)if(index.get(x.key)===id){index.delete(x.key);changed=true;}}else report('discord_request_failed',anchor.channel,{code:typeof e?.code==='number'?e.code:undefined,status:typeof e?.status==='number'?e.status:undefined});}}
   if(group.some(x=>!found.has(x.key))&&!stopped()){
    let options={around:anchor.id,limit:100,cache:false};
    for(let page=0;page<3&&!stopped();page++){
     const messages=await channel.messages.fetch(options);scanned+=messages.size;
     for(const message of messages.values())inspect(message);
     if(group.every(x=>found.has(x.key))||messages.size<100)break;
     const ids=[...messages.values()].map(m=>m.id).filter(snowflake).sort((a,b)=>BigInt(a)<BigInt(b)?-1:1);
     if(!ids.length||ids[0]===options.before)break;
     options={before:ids[0],limit:100,cache:false};
    }
   }
   const missing=group.filter(x=>!found.has(x.key)).length;
   if(missing)report('attachments_unresolved',anchor.channel,{missing,invalid,scanned});
  }catch(e){report('discord_request_failed',anchor.channel,{code:typeof e?.code==='number'?e.code:undefined,status:typeof e?.status==='number'?e.status:undefined});}
  if(found.size===wanted.size)break;
 }
 if(changed&&indexFile)try{writeDurableSync(indexFile,JSON.stringify(Object.fromEntries([...index].slice(-MAX_INDEX))));}catch{report('discord_request_failed',STORAGE_CHANNEL);}
 return [...found].map(([key,url])=>({key,url}));
}
module.exports={resolvePreviews,parseKey,signedKey};

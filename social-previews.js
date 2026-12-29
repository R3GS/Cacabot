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
  if(!/^[a-f0-9]{1,12}$/i.test(ex)||!/^[a-f0-9]{1,12}$/i.test(issued)||!/^[a-f0-9]{64}$/i.test(hm)||parseInt(ex,16)*1000<=now+60000||parseInt(ex,16)*1000>now+7*86400000||parseInt(issued,16)*1000>now+300000||parseInt(issued,16)>=parseInt(ex,16))return null;
  return u.pathname;
 }catch{return null;}
}
async function resolvePreviews(client,guildId,targets,{now=Date.now(),indexFile=defaultIndex,hints={},stopped=()=>false,diagnostic=(data)=>console.warn('[GIF previews]',JSON.stringify(data))}={}){
 if(!Array.isArray(targets)||targets.length>MAX)return [];
 const parsed=targets.map(parseKey);if(parsed.some(x=>!x))return [];
 const index=loadIndex(indexFile);let changed=false;
 for(const x of parsed)if(!index.has(x.key)&&snowflake(hints?.[x.key]))index.set(x.key,hints[x.key]);
 const groups=new Map(),wanted=new Set(targets),found=new Map();
 for(const x of parsed){if(!groups.has(x.group)){if(groups.size>=MAX_GROUPS)continue;groups.set(x.group,[]);}groups.get(x.group).push(x);}
 const guild=client.guilds?.cache?.get(guildId);
 const report=(reason,channel,extra={})=>{try{diagnostic({reason,...extra});}catch{}};
 const reportRequest=(e,channel)=>{const code=Number(e?.code),status=Number(e?.status);const reason=code===50001||code===50013||status===403?'history_permission_missing':code===10003||status===404?'channel_unavailable':status===429||status>=500?'discord_temporarily_unavailable':'discord_request_failed';report(reason,channel);};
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
   const invalid=new Set();
   let scanned=0,requestFailed=false;
   const inspect=message=>{for(const attachment of message?.attachments?.values()||[]){
    const key=signedKey(attachment.url,now);
    if(!key)for(const x of group)if(x.id===String(attachment.id))invalid.add(x.key);
    if(key&&wanted.has(key)&&parseKey(key).channel===anchor.channel&&String(attachment.id)===parseKey(key).id){
     found.set(key,attachment.url);
     if(snowflake(message.id)&&index.get(key)!==message.id){index.delete(key);index.set(key,message.id);changed=true;}
    }
   }};
   const known=[...new Set(group.map(x=>index.get(x.key)).filter(Boolean))].slice(0,8);
   for(const id of known){
    if(stopped())break;
    if(group.every(x=>found.has(x.key)))break;
    try{inspect(await channel.messages.fetch({message:id,cache:false,force:true}));}
    catch(e){if(Number(e?.code)===10008){for(const x of group)if(index.get(x.key)===id){index.delete(x.key);changed=true;}}else{requestFailed=true;reportRequest(e,anchor.channel);}}
   }
   if(group.some(x=>!found.has(x.key))&&!stopped()){
    const messages=await channel.messages.fetch({around:anchor.id,limit:100,cache:false});scanned+=messages.size;
    for(const message of messages.values())inspect(message);
    // Attachments can be uploaded before their containing message is sent. Search both sides of a full page.
    const ids=[...messages.values()].map(m=>m.id).filter(snowflake).sort((a,b)=>BigInt(a)<BigInt(b)?-1:1);
    if(messages.size===100&&ids.length)for(const boundary of [{after:ids.at(-1)},{before:ids[0]}]){
     if(stopped()||group.every(x=>found.has(x.key)))break;
     const page=await channel.messages.fetch({...boundary,limit:100,cache:false});scanned+=page.size;
     for(const message of page.values())inspect(message);
    }
   }
   if(stopped())break;
   const missing=group.filter(x=>!found.has(x.key)).length;
   const bad=group.filter(x=>!found.has(x.key)&&invalid.has(x.key)).length;
   if(bad)report('signature_invalid',anchor.channel,{missing:bad,scanned});
   if(missing>bad&&!requestFailed)report('attachment_missing',anchor.channel,{missing:missing-bad,scanned});
  }catch(e){if(!stopped())reportRequest(e,anchor.channel);}
  if(found.size===wanted.size)break;
 }
 if(changed&&indexFile)try{writeDurableSync(indexFile,JSON.stringify(Object.fromEntries([...index].slice(-MAX_INDEX))));}catch{report('index_write_failed',STORAGE_CHANNEL);}
 return [...found].map(([key,url])=>({key,url}));
}
async function resolveMessageImport(client,guildId,job,{now=Date.now(),stopped=()=>false}={}){
 if(!job||typeof job.token!=='string'||!Array.isArray(job.links)||job.links.length>8)return null;
 const messages=[];
 for(const link of job.links){
  if(stopped())return null;
  const {guild:source,channel:id,message}=link;
  if(![source,id,message].every(snowflake)||(source!==guildId&&id!==STORAGE_CHANNEL))return null;
  const result={channel:id,message,status:'ok',items:[]};messages.push(result);
  try{
   const guild=client.guilds?.cache?.get(guildId);
   const channel=id===STORAGE_CHANNEL?(client.channels?.cache?.get(id)||guild?.channels?.cache?.get(id)||await client.channels?.fetch(id)||await guild?.channels?.fetch(id)):(guild?.channels?.cache?.get(id)||await guild?.channels?.fetch(id));
   if(!channel){result.status='channel_unavailable';continue;}
   const owner=channel.guild||(channel.guildId===guildId?guild:null);
   if(String(channel.id)!==id||(channel.guildId||owner?.id)!==source){result.status='channel_out_of_scope';continue;}
   if(!channel.messages?.fetch||!owner?.members?.me||!channel.permissionsFor?.(owner.members.me)?.has(['ViewChannel','ReadMessageHistory'])){result.status='history_permission_missing';continue;}
   const original=await channel.messages.fetch({message,cache:false,force:true});
   if(stopped())return null;
   if(!original||String(original.id)!==message){result.status='attachment_missing';continue;}
   let invalid=false;
   for(const a of original.attachments?.values()||[]){
    if(result.items.length>=10)break;
    let key;try{key=parseKey(new URL(a.url).pathname);}catch{continue;}
    if(!key||key.channel!==id||key.id!==String(a.id)||!/\.gif$/i.test(key.key))continue;
    if(!signedKey(a.url,now)){invalid=true;continue;}
    result.items.push(a.url);
   }
   if(invalid)result.status='signature_invalid';else if(!result.items.length)result.status='attachment_missing';
  }catch(e){result.status=e?.code===10008?'attachment_missing':'discord_request_failed';}
 }
 return {token:job.token,messages};
}
module.exports={resolvePreviews,resolveMessageImport,parseKey,signedKey};

'use strict';
// Private diagnostic sessions only. All sampling is read-only and bounded;
// never log message content, card names, signed URLs, tokens or user IDs.
const traces=new Map(), listeners=new WeakSet();
const delays=[1000,3000,5000,10000,30000,60000];
const activeLimit=4,channelLimit=8,recordLimit=160;
function enabled(s){return Boolean(s?.channel?.id&&(s.test||s.privateForceOwner315)&&!s.canvasPreview);}
function state(s){
 if(!enabled(s))return null;
 const id=s.channel.id;let t=traces.get(id);
 if(!t){t={events:[],messages:new Map()};traces.set(id,t);}
 while(traces.size>channelLimit){const first=traces.keys().next().value;traces.delete(first);}
 return t;
}
function summary(m){
 const raw=m?.attachments;
 const list=Array.isArray(raw)?raw:raw?.values?[...raw.values()]:undefined;
 const embeds=m?.embeds?.map(x=>typeof x.toJSON==='function'?x.toJSON():x);
 return {
  attachments:list?.map(a=>({id:String(a.id),size:Number(a.size)})),
  media:embeds?.map(e=>['image','thumbnail'].map(key=>{
   const url=e[key]?.url||e[key]?.proxy_url||e[key]?.proxyURL;
   if(!url)return null;
   // Only the ID/association kind, not the filename or URL.
   return url.startsWith('attachment://')?'local':url.match(/\/attachments\/\d+\/(\d+)\//)?.[1]||'external';
  })),
  flags:typeof (m?.flags?.bitfield??m?.flags)==='bigint'?String(m.flags.bitfield??m.flags):m?.flags?.bitfield??m?.flags
 };
}
function add(t,id,event,data){
 const start=t.messages.get(id)?.start;
 if(!start)return;
 t.events.push({message:id,ms:Date.now()-start,event,...data});
 if(t.events.length>recordLimit)t.events.shift();
}
function attach(client){
 if(!client?.on||listeners.has(client))return;
 listeners.add(client);
 client.on('raw',packet=>{
  if(!['MESSAGE_UPDATE','MESSAGE_DELETE'].includes(packet?.t))return;
  const d=packet.d,t=traces.get(d?.channel_id);
  if(!t?.messages.has(d?.id))return;
  add(t,d.id,packet.t,summary(d));
 });
}
function publish(s,m,p){
 if(!enabled(s)||!m?.id||!p.embeds?.some(e=>e.image||e.thumbnail))return;
 const t=state(s);if(t.messages.has(m.id))return;
 const now=Date.now();
 for(const [id,v] of t.messages)if(now-v.start>60000)t.messages.delete(id);
 if(t.messages.size>=activeLimit)return;
 const item={start:now};t.messages.set(m.id,item);attach(s.channel.client);
 add(t,m.id,'POST',summary(m));
 for(const delay of delays){
  const timer=setTimeout(async()=>{
   if(traces.get(s.channel.id)!==t||t.messages.get(m.id)!==item)return;
   try{const fresh=await s.channel.messages.fetch({message:m.id,force:true,cache:false});add(t,m.id,'GET '+delay,summary(fresh));}
   catch(e){add(t,m.id,'GET '+delay,{code:typeof e?.code==='number'?e.code:'unavailable'});}
  },delay);timer.unref?.();
 }
}
function write(s,id,p,reason){
 if(!enabled(s))return;const t=traces.get(s.channel.id);if(!t?.messages.has(id))return;
 add(t,id,'PATCH '+reason,{embeds:p.embeds!==undefined,retained:p.attachments?.map(a=>String(a.id)),uploads:p.files?.map(f=>f.attachment?.length),components:p.components!==undefined});
}
function report(id){return (traces.get(id)?.events||[]).map(e=>JSON.stringify(e)).join('\n');}
module.exports={publish,write,report,summary};

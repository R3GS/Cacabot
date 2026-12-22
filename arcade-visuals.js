'use strict';
// Keep the exact uploaded bytes until an active panel is replaced. Never
// silently publish an embed whose local attachment cannot be resolved.
const {createHash,randomUUID}=require('node:crypto');
const json=x=>typeof x?.toJSON==='function'?x.toJSON():x;
const atts=m=>[...(m?.attachments?.values?.()||[])];
const visualError=message=>Object.assign(Error(message),{code:'ARCADE_VISUAL_INVALID'});
const strip=url=>String(url||'').split('?')[0];
function localName(url,attachments=[]){
 if(typeof url!=='string')return null;
 if(url.startsWith('attachment://'))return url.slice(13);
 const matched=attachments.find(a=>[a.url,a.proxyURL,a.proxy_url].some(v=>v&&strip(v)===strip(url)));
 if(matched)return matched.name;
 // Old snapshots may contain an expired Discord CDN URL without metadata.
 try{const u=new URL(url);if(['cdn.discordapp.com','media.discordapp.net'].includes(u.hostname)&&/^\/(?:attachments|ephemeral-attachments)\/\d+\/\d+\//.test(u.pathname))return decodeURIComponent(u.pathname.split('/').pop());}catch{}
 return null;
}
function canonicalEmbeds(embeds=[],attachments=[]){
 return embeds.map(b=>{const e={...json(b)};for(const k of ['image','thumbnail']){const media=e[k];if(!media?.url)continue;const name=localName(media.url,attachments);e[k]={url:name?'attachment://'+name:media.url};}delete e.provider;delete e.video;delete e.type;return e;});
}
function requiredMedia(embeds=[]){
 return embeds.flatMap((e,index)=>['image','thumbnail'].flatMap(key=>{const name=localName(json(e)?.[key]?.url);return name?[{index,key,name}]:[];}));
}
function bytes(files=[]){
 return files.map(f=>({name:f.name,attachment:f.attachment??f.data,description:f.description})).filter(f=>typeof f.name==='string'&&Buffer.isBuffer(f.attachment)&&f.attachment.length>0);
}
function mergeFiles(...groups){return [...new Map(groups.flatMap(g=>bytes(g).map(f=>[f.name,f]))).values()];}
function assertComplete(payload,existing=[]){
 const names=new Set([...existing.map(f=>f.name),...bytes(payload.files).map(f=>f.name)]);
 for(const e of requiredMedia(payload.embeds))if(!names.has(e.name))throw visualError('Arcade : visuel introuvable ('+e.name+')');
}
function verified(message,payload){
 const actual=atts(message);
 for(const f of bytes(payload.files))if(!actual.some(a=>a.name===f.name&&a.size===f.attachment.length))return false;
 for(const {index,key,name} of requiredMedia(payload.embeds)){
  const media=json(message?.embeds?.[index])?.[key];
  if(!actual.some(a=>a.name===name&&a.size>0)||localName(media?.url,actual)!==name)return false;
 }
 return true;
}
async function retryRender(render,valid=v=>Buffer.isBuffer(v)&&v.length>0){
 let error;
 for(let i=0;i<2;i++)try{const result=await render();if(valid(result))return result;throw Error('Canvas vide');}catch(e){error=e;}
 throw error;
}
const caches=new WeakMap();
function cache(session){let m=caches.get(session);if(!m){m=new Map();caches.set(session,m);}return m;}
function remember(session,message,payload,old=[]){
 if(!message?.id)return;
 const fresh=mergeFiles(old,payload.files||[]),actual=atts(message);
 const files=fresh.filter(f=>actual.some(a=>a.name===f.name&&a.size===f.attachment.length));
 const m=cache(session);if(files.length){m.delete(message.id);m.set(message.id,files);}else m.delete(message.id);
 while(m.size>24)m.delete(m.keys().next().value);
}
function cachedFiles(session,id){return cache(session).get(id)||[];}
function snapshotFiles(session,ids){
 return Object.fromEntries([...new Set(ids)].flatMap(id=>{const files=cachedFiles(session,id);return files.length?[[id,files.map(f=>({...f,attachment:f.attachment.toString('base64')}))]]:[];}));
}
function restoreFiles(session,record={}){
 for(const [id,files] of Object.entries(record||{}))cache(session).set(id,files.map(f=>({...f,attachment:Buffer.from(f.attachment,'base64')})));
}
async function confirm(channel,message,payload){
 if(verified(message,payload))return message;
 const fresh=await channel.messages.fetch({message:message.id,force:true});
 return verified(fresh,payload)?fresh:null;
}
async function sendVisual(session,payload){
 if(session.canvasPreview)return session.channel.send(payload);
 const out={...payload,embeds:payload.embeds?canonicalEmbeds(payload.embeds):undefined};
 if(!payload.embeds)delete out.embeds;
 delete out.attachments;
 assertComplete(out);
 if(!requiredMedia(out.embeds).length&&!bytes(out.files).length)return session.channel.send(out);
 // A nonce prevents duplicate messages if Discord accepted a POST but its response was lost.
 out.nonce=out.nonce||createHash('sha256').update(randomUUID()).digest('hex').slice(0,24);
 out.enforceNonce=true;
 let message;
 for(let i=0;i<2;i++){
  try{message=await session.channel.send(out);}catch(error){if(i===0&&(!error?.status||error.status>=500))continue;throw error;}
  const ok=await confirm(session.channel,message,out);
  if(ok){remember(session,ok,out);return ok;}
  // Retry on the same message rather than publishing a second live panel.
  message=await session.channel.messages.edit(message.id,{embeds:out.embeds,components:out.components,attachments:[],files:out.files});
  const fixed=await confirm(session.channel,message,out);
  if(fixed){remember(session,fixed,out);return fixed;}
  try{await message.delete();}catch(error){if(error?.code!==10008)throw error;}
  break;
 }
 throw visualError('Arcade : Discord n’a pas confirmé le visuel publié');
}
async function downloadFiles(message,known=[]){
 const existing=atts(message);
 return Promise.all(existing.map(async a=>{
  const saved=known.find(f=>f.name===a.name&&f.attachment.length===a.size);
  if(saved)return saved;
  const response=await fetch(a.url,{signal:AbortSignal.timeout(6000)});
  if(!response.ok)throw Error('Pièce jointe Discord '+response.status);
  const attachment=Buffer.from(await response.arrayBuffer());
  if(!attachment.length||attachment.length!==a.size)throw Error('Pièce jointe incomplète');
  return {name:a.name,description:a.description||undefined,attachment};
 }));
}
async function editVisual(session,message,payload,normalize){
 if(session.canvasPreview)return session.channel.messages.edit(message.id,payload);
 const known=cachedFiles(session,message.id);
 const oldEmbeds=canonicalEmbeds(message.embeds||[],atts(message));
 const embeds=payload.embeds?canonicalEmbeds(payload.embeds,atts(message)):oldEmbeds;
 const required=requiredMedia(embeds);
 const fresh=bytes(payload.files);
 // A footer/deadline refresh must not discard the accompanying full FMK reasons.
 if(payload.embeds&&!fresh.length&&!Array.isArray(payload.attachments)&&required.length&&required.every(r=>requiredMedia(oldEmbeds).some(o=>o.name===r.name))){
  payload={...payload,attachments:atts(message).filter(a=>required.some(r=>r.name===a.name)||/\.txt$/i.test(a.name)).map(a=>({id:a.id}))};
 }
 const repairFiles=async()=>{
  let all=mergeFiles(known,fresh);
  const retain=new Set((payload.attachments||[]).map(a=>String(a.id)));
  const needed=atts(message).filter(a=>required.some(r=>r.name===a.name)||(!payload.embeds||retain.has(String(a.id))));
  if(needed.some(a=>!all.some(f=>f.name===a.name)))all=mergeFiles(await downloadFiles({attachments:new Map(needed.map(a=>[a.id,a]))},all),all);
  // Old image files must not accumulate on a new round; keep standalone files only
  // on a component-only edit or when explicitly retained.
  const keep=new Set((payload.attachments||[]).map(a=>String(a.id)));
  return all.filter(f=>required.some(r=>r.name===f.name)||fresh.some(n=>n.name===f.name)||(!payload.embeds||atts(message).some(a=>a.name===f.name&&keep.has(String(a.id)))));
 };
 const full={...payload,embeds};
 const repair=async()=>{const files=await repairFiles();const out={...full,attachments:[],files};assertComplete(out);return out;};
 const expected={embeds,files:fresh};
 let edited,uploaded=fresh;
 try{
  // Resolve declared media before normalizing so an absent upload is repaired,
  // not stripped by the normalization function.
  let p=payload.embeds?{...payload,embeds}:payload;
  const existing=atts(message).filter(a=>!Array.isArray(payload.attachments)||payload.attachments.some(k=>String(k.id)===String(a.id)));
  try{assertComplete(expected,existing);}catch{p=await repair();uploaded=p.files;}
  edited=await session.channel.messages.edit(message.id,normalize(p,message));
  let ok=await confirm(session.channel,edited,expected);
  if(!ok){const out=await repair();uploaded=out.files;edited=await session.channel.messages.edit(message.id,out);ok=await confirm(session.channel,edited,out);}
  if(!ok)throw visualError('Arcade : visuel absent après modification');
  remember(session,ok,{...expected,files:uploaded},known);return ok;
 }catch(error){
  if(error?.code!==10008)throw error;
  if(!payload.embeds&&!payload.content&&!payload.components?.length)return null;
  const out=await repair();delete out.attachments;delete out.flags;
  return sendVisual(session,{content:payload.content??message.content??undefined,components:payload.components??(message.components||[]).map(json),...out});
 }
}
module.exports={canonicalEmbeds,requiredMedia,assertComplete,verified,sendVisual,editVisual,cachedFiles,snapshotFiles,restoreFiles,downloadFiles,retryRender};

'use strict';
// Keep the exact uploaded bytes until an active panel is replaced. Never
// silently publish an embed whose local attachment cannot be resolved.
const {createHash,randomUUID}=require('node:crypto');
const json=x=>typeof x?.toJSON==='function'?x.toJSON():x;
const attachmentUrl=name=>'attachment://'+name;
function outboundEmbeds(embeds=[],attachments=[],files=[]){
 const names=new Set([...attachments.map(a=>a.name),...bytes(files).map(f=>f.name)]);
 return embeds.map(b=>{const e={...json(b)};for(const k of ['image','thumbnail']){const media=e[k];if(!media?.url)continue;const name=localName(media.url,attachments);e[k]={url:name&&(media.url.startsWith('attachment://')||names.has(name))?attachmentUrl(name):media.url};}delete e.provider;delete e.video;delete e.type;return e;});
}
const atts=m=>[...(m?.attachments?.values?.()||[])].map(a=>a.name? a : {...a,name:a.filename});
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
 return embeds.flatMap((e,index)=>['image','thumbnail'].flatMap(key=>{const url=json(e)?.[key]?.url;const name=typeof url==='string'&&url.startsWith('attachment://')?url.slice(13):null;return name?[{index,key,name}]:[];}));
}
function bytes(files=[]){
 return files.map(f=>({name:f.name,attachment:f.attachment??f.data,description:f.description})).filter(f=>typeof f.name==='string'&&Buffer.isBuffer(f.attachment)&&f.attachment.length>0);
}
function mergeFiles(...groups){return [...new Map(groups.flatMap(g=>bytes(g).map(f=>[f.name,f]))).values()];}
function assertComplete(payload,existing=[]){
 const names=new Set([...existing.map(f=>f.name),...bytes(payload.files).map(f=>f.name)]);
 for(const e of requiredMedia(payload.embeds))if(!names.has(e.name))throw visualError('Arcade : visuel introuvable ('+e.name+')');
}
// Discord's native attachment viewer reads the message's attachments directly.
// Local Canvas files must never be embedded as CDN URLs (including signed URLs)
// or attachment:// media. Doing so makes their visibility depend on the embed
// media proxy, which can disappear independently of the actual upload.
function nativeEmbeds(embeds=[],existing=[],files=[]){
 const names=new Set([...existing.map(a=>a.name),...bytes(files).map(f=>f.name)]);
 return outboundEmbeds(embeds,existing,files).flatMap(e=>{
  let removed=false;
  for(const key of ['image','thumbnail'])if(names.has(localName(e[key]?.url,existing))){delete e[key];removed=true;}
  // Discord rejects a color-only embed when its sole image has been removed.
  return !removed||e.title||e.description||e.fields?.length||e.author||e.footer||e.image||e.thumbnail?[e]:[];
 });
}
function nativePayload(payload,existing=[]){
 if(!payload||typeof payload!=='object'||!Array.isArray(payload.embeds))return payload;
 const canonical=outboundEmbeds(payload.embeds,existing,payload.files);
 assertComplete({...payload,embeds:canonical},existing);
 return {...payload,embeds:nativeEmbeds(canonical,existing,payload.files)};
}
function localReferences(message,expected=[]){
 const actual=atts(message),names=new Set(actual.map(a=>a.name)),required=requiredMedia(expected);
 return (message?.embeds||[]).flatMap((e,index)=>['image','thumbnail'].flatMap(key=>{
  const media=json(e)?.[key],url=media?.url||media?.proxy_url||media?.proxyURL,name=localName(url,actual);
  return name&&(url.startsWith('attachment://')||names.has(name)||required.some(r=>r.index===index&&r.key===key))?[name]:[];
 }));
}
function filesConfirmed(message,payload){
 const actual=atts(message);
 return bytes(payload.files).every(f=>actual.some(a=>a.name===f.name&&Number(a.size)===f.attachment.length))&&requiredMedia(payload.embeds).every(r=>actual.some(a=>a.name===r.name&&Number(a.size)>0));
}
// A matching filename is not enough: Discord can return the previous CDN
// URL after a replacement with the same filename. Match the actual upload.
function mediaMatches(url,file,actual){
 if(typeof url!=='string')return false;
 if(url===attachmentUrl(file.name))return true;
 if([file.url,file.proxyURL,file.proxy_url].some(v=>v&&strip(v)===strip(url)))return true;
 try{
  const path=new URL(url).pathname;
  const match=path.match(/^\/(?:attachments|ephemeral-attachments)\/\d+\/(\d+)\//);
  if(match&&file.id)return match[1]===String(file.id)&&localName(url,actual)===file.name;
 }catch{}
 return !file.id&&!file.url&&localName(url,actual)===file.name;
}
function verified(message,payload){
 const actual=atts(message);
 if(!filesConfirmed(message,payload))return false;
 // A native upload deliberately has no local image reference in any embed.
 // Legacy messages are verified against their actual attachment ID instead.
 if(!localReferences(message,payload.embeds).length)return true;
 for(const {index,key,name} of requiredMedia(payload.embeds)){
  const media=json(message?.embeds?.[index])?.[key];
  if(!actual.some(a=>a.name===name&&a.size>0&&[media?.url,media?.proxy_url,media?.proxyURL].some(url=>mediaMatches(url,a,actual))))return false;
 }
 return true;
}
async function retryRender(render,valid=v=>Buffer.isBuffer(v)&&v.length>0){
 let error;
 for(let i=0;i<2;i++)try{const result=await render();if(valid(result))return result;throw Error('Canvas vide');}catch(e){error=e;}
 throw error;
}
const caches=new WeakMap(),mediaCaches=new WeakMap(),messageMedia=new WeakMap();
function rememberEmbeds(message,embeds){if(message&&typeof message==='object')messageMedia.set(message,embeds);}
function messageEmbeds(message){return messageMedia.get(message)||outboundEmbeds(message?.embeds||[],atts(message));}
function cache(session){let m=caches.get(session);if(!m){m=new Map();caches.set(session,m);}return m;}
function remember(session,message,payload,old=[],uncertain=false){
 if(!message?.id)return;
 const fresh=mergeFiles(old,payload.files||[]),actual=atts(message);
 const files=fresh.filter(f=>actual.some(a=>a.name===f.name&&Number(a.size)===f.attachment.length)||uncertain&&bytes(payload.files).some(p=>p.name===f.name)).map(f=>({...f,discordId:uncertain?null:String(actual.find(a=>a.name===f.name&&Number(a.size)===f.attachment.length)?.id||'')}));
 const m=cache(session);if(files.length){m.delete(message.id);m.set(message.id,files);}else m.delete(message.id);
 let media=mediaCaches.get(session);if(!media){media=new Map();mediaCaches.set(session,media);}
 const logical=outboundEmbeds(payload.embeds||[],actual,payload.files);
 media.delete(message.id);media.set(message.id,logical);rememberEmbeds(message,logical);
 while(m.size>24)m.delete(m.keys().next().value);
 while(media.size>24)media.delete(media.keys().next().value);
}
function cachedEmbeds(session,message){
 const embeds=outboundEmbeds(message.embeds||[],atts(message));
 const expected=mediaCaches.get(session)?.get(message.id)||messageMedia.get(message);
 if(!expected)return embeds;
 // Discord may omit an entire image-only embed, shifting subsequent indexes.
 if(embeds.length!==expected.length)return expected;
 for(const {index,key,name} of requiredMedia(expected)){
  if(embeds[index]&&localName(embeds[index][key]?.url,atts(message))!==name)embeds[index][key]={url:'attachment://'+name};
 }
 return embeds;
}
function cachedFiles(session,id){return cache(session).get(id)||[];}
function snapshotFiles(session,ids){
 return Object.fromEntries([...new Set(ids)].flatMap(id=>{const files=cachedFiles(session,id);return files.length?[[id,files.map(f=>({...f,attachment:f.attachment.toString('base64')}))]]:[];}));
}
function restoreFiles(session,record={}){
 for(const [id,files] of Object.entries(record||{}))cache(session).set(id,files.map(f=>({...f,attachment:Buffer.from(f.attachment,'base64')})));
}
async function confirm(channel,message,payload){
 if(verified(message,payload)&&!localReferences(message,payload.embeds).length)return {message,complete:true};
 try{
  const fresh=await channel.messages.fetch({message:message.id,force:true});
  // Embed image metadata can lag behind the actual upload. Keep the freshest
  // message, but do not discard evidence from the successful POST/PATCH.
  if(verified(fresh,payload)&&!localReferences(fresh,payload.embeds).length)return {message:fresh,complete:true};
  return {message:filesConfirmed(fresh,payload)||!filesConfirmed(message,payload)?fresh:message,complete:false};
 }catch(error){
  if(error?.code===10008)throw error;
  console.warn('[PLAY] Lecture de confirmation du visuel différée :',error?.code||error?.message);
  return {message,complete:false,uncertain:true};
 }
}
function acceptUploaded(session,result,payload,old=[]){
 if(!result.complete&&(!filesConfirmed(result.message,payload)||localReferences(result.message,payload.embeds).length)&&!result.uncertain)return null;
 if(!result.complete)console.warn('[PLAY] Visuel Discord : état non confirmé',JSON.stringify({game:session.game||null,phase:session.phase||null,message:result.message.id,stage:result.uncertain?'verification-indisponible':'upload',expectedMedia:requiredMedia(payload.embeds).length,actualAttachments:atts(result.message).length}));
 remember(session,result.message,payload,old,result.uncertain);
 return result.message;
}
async function sendVisual(session,payload){
 if(session.canvasPreview)return session.channel.send(payload);
 const out={...payload,embeds:payload.embeds?outboundEmbeds(payload.embeds,[],payload.files):undefined};
 if(!payload.embeds)delete out.embeds;
 delete out.attachments;
 assertComplete(out);
 if(!requiredMedia(out.embeds).length&&!bytes(out.files).length)return session.channel.send(out);
 // A nonce prevents duplicate messages if Discord accepted a POST but its response was lost.
 out.nonce=out.nonce||createHash('sha256').update(randomUUID()).digest('hex').slice(0,24);
 out.enforceNonce=true;
 let message;
 for(let i=0;i<2;i++){
  try{message=await session.channel.send(nativePayload(out));}catch(error){if(i===0&&(!error?.status||error.status>=500))continue;throw error;}
  const first=await confirm(session.channel,message,out);
  if(first.complete)return acceptUploaded(session,first,out);
  // Metadata lag is not a failed upload. Never invalidate the existing CDN
  // attachment by replacing it just because the embed has not resolved yet.
  if(first.uncertain)return acceptUploaded(session,first,out);
  // Repair in place once. Discord can omit image proxy metadata even when
  // the uploaded files are present; never delete an otherwise playable panel.
  let fixed;
  try{
   message=await session.channel.messages.edit(message.id,nativePayload({embeds:out.embeds,components:out.components,attachments:[],files:out.files}));
   fixed=await confirm(session.channel,message,out);
  }catch(error){
   if(error?.code===10008)throw error;
   if(first.uncertain)return acceptUploaded(session,first,out);
   throw error;
  }
  const accepted=acceptUploaded(session,fixed,out);
  if(accepted)return accepted;
  try{await message.delete();}catch(error){if(error?.code!==10008)throw error;}
  break;
 }
 throw visualError('Arcade : Discord n’a pas confirmé le visuel publié');
}
async function downloadFiles(message,known=[]){
 const existing=atts(message);
 return Promise.all(existing.map(async a=>{
  const saved=known.find(f=>f.name===a.name&&f.attachment.length===Number(a.size));
  if(saved)return saved;
  const response=await fetch(a.url,{signal:AbortSignal.timeout(6000)});
  if(!response.ok)throw Error('Pièce jointe Discord '+response.status);
  const attachment=Buffer.from(await response.arrayBuffer());
  if(!attachment.length||attachment.length!==Number(a.size))throw Error('Pièce jointe incomplète');
  return {name:a.name,description:a.description||undefined,attachment};
 }));
}
// Keep the identity of byte-identical Canvas uploads across refreshes,
// even when older callers provide attachments:[] and all rendered files.
// Normalization first decides which files are retained/replaced. The native
// transport then removes all local embed media references.
function stableEditPayload(payload,message,known,normalize){
 const actual=atts(message);
 let out={...payload};
 const retain=new Set((out.attachments||[]).map(a=>String(a.id)));
 const supplied=bytes(out.files);
 const unchanged=new Set();
 for(const f of supplied){
  const current=actual.find(a=>a.name===f.name&&Number(a.size)===f.attachment.length&&a.id&&a.url);
  const old=current&&known.find(k=>k.name===f.name&&k.discordId===String(current.id)&&k.attachment.equals(f.attachment)&&(k.description||'')===(f.description||''));
  if(current&&old){retain.add(String(current.id));unchanged.add(f.name);}
 }
 if(unchanged.size){
  if(!Array.isArray(out.attachments)&&!Array.isArray(out.embeds))for(const f of actual)if(!supplied.some(n=>n.name===f.name))retain.add(String(f.id));
  // Preserve referenced retained images when the caller did not restrict IDs.
  if(!Array.isArray(out.attachments))for(const f of actual)if(requiredMedia(out.embeds).some(r=>r.name===f.name)&&!supplied.some(n=>n.name===f.name))retain.add(String(f.id));
  out.attachments=[...retain].map(id=>({id}));
  out.files=(out.files||[]).filter(f=>!unchanged.has(f.name));
  if(!out.files.length)delete out.files;
 }
 out=normalize(out,message);
 return nativePayload(out,actual.filter(a=>!Array.isArray(out.attachments)||out.attachments.some(k=>String(k.id)===String(a.id))));
}
async function editVisual(session,message,payload,normalize){
 if(session.canvasPreview)return session.channel.messages.edit(message.id,payload);
 const known=cachedFiles(session,message.id);
 const oldEmbeds=cachedEmbeds(session,message);
 const embeds=payload.embeds?outboundEmbeds(payload.embeds,atts(message),payload.files):oldEmbeds;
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
 // A component-only edit must not recreate a missing historical panel.
 const controlsOnly=!payload.embeds&&!payload.content&&!payload.components?.length&&!fresh.length;
 let edited,uploaded=fresh;
 try{
  // Resolve declared media before normalizing so an absent upload is repaired,
  // not stripped by the normalization function.
  let p=payload.embeds?{...payload,embeds}:payload;
  // Migrate old active panels on their first edit, including control-only edits.
  // A native panel never needs its embeds resent just to update controls.
  if(!payload.embeds&&localReferences(message,embeds).length)p={...payload,embeds,attachments:atts(message).map(a=>({id:a.id}))};
  const existing=atts(message).filter(a=>!Array.isArray(payload.attachments)||payload.attachments.some(k=>String(k.id)===String(a.id)));
  try{assertComplete(expected,existing);}catch{p=await repair();uploaded=p.files;}
  edited=await session.channel.messages.edit(message.id,stableEditPayload(p,message,known,normalize));
  const first=await confirm(session.channel,edited,expected);
  if(first.complete)return acceptUploaded(session,first,{...expected,files:uploaded},known);
  // A text/button edit must not cause another upload when the exact files
  // are still present. Repeated multipart replacement caused visible flicker.
  if(first.uncertain)return acceptUploaded(session,first,{...expected,files:uploaded},known);
  let fixed,out;
  try{out=await repair();uploaded=out.files;edited=await session.channel.messages.edit(message.id,nativePayload(out));fixed=await confirm(session.channel,edited,out);}
  catch(error){if(error?.code===10008)throw error;if(first.uncertain)return acceptUploaded(session,first,expected,known);throw error;}
  const accepted=acceptUploaded(session,fixed,out,known);
  if(!accepted)throw visualError('Arcade : visuel absent après modification');
  return accepted;
 }catch(error){
  if(error?.code!==10008)throw error;
  if(controlsOnly)return null;
  const out=await repair();delete out.attachments;delete out.flags;
  return sendVisual(session,{content:payload.content??message.content??undefined,components:payload.components??(message.components||[]).map(json),...out});
 }
}
async function publishWithTextFallback(publish,fallback){
 try{return await publish();}catch(error){if(error?.code!=='ARCADE_VISUAL_INVALID')throw error;return fallback();}
}
module.exports={nativePayload,needsNativeMigration:(msg,embeds)=>localReferences(msg,embeds).length>0,messageEmbeds,rememberEmbeds,publishWithTextFallback,outboundEmbeds,cachedEmbeds,canonicalEmbeds,requiredMedia,assertComplete,verified,sendVisual,editVisual,cachedFiles,snapshotFiles,restoreFiles,downloadFiles,retryRender};

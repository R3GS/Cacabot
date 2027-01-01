'use strict';
// Keep the exact uploaded bytes until an active panel is replaced. Never
// silently publish an embed whose local attachment cannot be resolved.
const {createHash,randomUUID}=require('node:crypto');
const trace=require('./arcade-visual-trace');
const json=x=>typeof x?.toJSON==='function'?x.toJSON():x;
const attachmentUrl=name=>'attachment://'+name;
function outboundEmbeds(embeds=[],attachments=[],files=[]){
 const uploaded=new Set(bytes(files).map(f=>f.name));
 return embeds.map(b=>{const e={...json(b)};for(const k of ['image','thumbnail']){const media=e[k];if(!media?.url)continue;const name=localName(media.url,attachments);e[k]={url:name&&(media.url.startsWith('attachment://')||uploaded.has(name)||attachments.some(a=>a.name===name&&[a.url,a.proxyURL,a.proxy_url].some(v=>v&&strip(v)===strip(media.url))))?attachmentUrl(name):media.url};}delete e.provider;delete e.video;delete e.type;return e;});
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
// Embed images must stay inside their original rich embeds. Discord places
// unreferenced uploads above embeds and crops multiple images into a mosaic.
// Resolve newly uploaded / listed files via attachment://. Consumed embed
// assets are handled separately using their actual server-returned reference.
function embeddedPayload(payload,existing=[]){
 if(!payload||typeof payload!=='object'||!Array.isArray(payload.embeds))return payload;
 const retained=Array.isArray(payload.attachments)?existing.filter(a=>payload.attachments.some(k=>String(k.id)===String(a.id))):existing;
 const embeds=outboundEmbeds(payload.embeds,existing,payload.files);
 assertComplete({...payload,embeds},retained);
 return {...payload,embeds};
}
// Discord may consume an upload referenced by a rich embed: the response
// contains its CDN asset in the requested image slot but attachments is [].
// Do not confuse this representation with a failed upload.
function embeddedAsset(message,{index,key,name}){
 const media=json(message?.embeds?.[index])?.[key];
 for(const url of [media?.url,media?.proxy_url,media?.proxyURL]){
  if(typeof url!=='string')continue;
  try{
   const u=new URL(url),m=u.pathname.match(/^\/(?:attachments|ephemeral-attachments)\/(\d+)\/(\d+)\/([^/]+)$/);
   if(u.protocol!=='https:'||!['cdn.discordapp.com','media.discordapp.net'].includes(u.hostname)||!m||decodeURIComponent(m[3])!==name)continue;
   if(message.channelId&&String(message.channelId)!==m[1])continue;
   return {name,id:m[2],url,embedded:true};
  }catch{}
 }
 return null;
}
function embeddedAssets(message,embeds){
 const listed=atts(message);
 return [...new Map(requiredMedia(embeds).map(r=>embeddedAsset(message,r)).filter(a=>a&&!listed.some(f=>String(f.id)===String(a.id))&&(message?.channelId||!listed.some(f=>f.name===a.name))).map(a=>[a.id,a])).values()];
}
// A replacement must not be confirmed by the previous upload, even when
// Discord consumed that upload into a rich embed and exposes only its CDN URL.
function replacementEvidence(message,embeds,files){
 const assets=[...atts(message),...embeddedAssets(message,embeds)];
 return new Map(bytes(files).map(f=>[f.name,new Set(assets.filter(a=>a.name===f.name&&a.id).map(a=>String(a.id)))]));
}
const eligibleAsset=(asset,payload)=>!payload.excludedIds?.get(asset.name)?.has(String(asset.id));
function eligibleEmbedded(message,slot,payload){
 const asset=embeddedAsset(message,slot);
 return asset&&eligibleAsset(asset,payload)?asset:null;
}
function partialEvidence(message,payload){
 const names=new Set([...requiredMedia(payload.embeds).map(r=>r.name),...bytes(payload.files).map(f=>f.name)]);
 return [...atts(message),...embeddedAssets(message,payload.embeds)].some(a=>names.has(a.name)&&eligibleAsset(a,payload)&&(a.embedded||Number(a.size)>0));
}
function filesConfirmed(message,payload){
 const actual=atts(message).filter(a=>eligibleAsset(a,payload)),required=requiredMedia(payload.embeds),consumed=embeddedAssets(message,payload.embeds).filter(a=>eligibleAsset(a,payload));
 return bytes(payload.files).every(f=>actual.some(a=>a.name===f.name&&Number(a.size)===f.attachment.length)||consumed.some(a=>a.name===f.name))&&required.every(r=>actual.some(a=>a.name===r.name&&Number(a.size)>0)||eligibleEmbedded(message,r,payload));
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
// A listed file with the same name but a different ID is an orphan, not
// the rich-embed image. Names alone cannot prove a single visual.
function orphanMedia(message,embeds=[]){
 const actual=atts(message),orphans=new Set();
 for(const r of requiredMedia(embeds)){
  const listed=actual.filter(a=>a.name===r.name),asset=embeddedAsset(message,r);
  if(asset){for(const a of listed)if(a.id&&String(a.id)!==String(asset.id))orphans.add(String(a.id));}
  else if(listed.length>1){for(const a of listed.slice(0,-1))orphans.add(String(a.id));}
 }
 return orphans;
}
function verified(message,payload){
 const actual=atts(message).filter(a=>eligibleAsset(a,payload));
 if(!filesConfirmed(message,payload)||orphanMedia(message,payload.embeds).size)return false;
 for(const {index,key,name} of requiredMedia(payload.embeds)){
  const media=json(message?.embeds?.[index])?.[key];
  if(!actual.some(a=>a.name===name&&a.size>0&&[media?.url,media?.proxy_url,media?.proxyURL].some(url=>mediaMatches(url,a,actual)))&&!eligibleEmbedded(message,{index,key,name},payload))return false;
 }
 return true;
}
async function retryRender(render,valid=v=>Buffer.isBuffer(v)&&v.length>0){
 let error;
 for(let i=0;i<2;i++)try{const result=await render();if(valid(result))return result;throw Error('Canvas vide');}catch(e){error=e;}
 throw error;
}
const caches=new WeakMap(),mediaCaches=new WeakMap(),messageMedia=new WeakMap(),writers=new WeakMap(),associationRepairs=new WeakMap();
function rememberEmbeds(message,embeds){if(message&&typeof message==='object')messageMedia.set(message,embeds);}
function messageEmbeds(message){return messageMedia.get(message)||outboundEmbeds(message?.embeds||[],atts(message));}
function cache(session){let m=caches.get(session);if(!m){m=new Map();caches.set(session,m);}return m;}
function remember(session,message,payload,old=[],uncertain=false){
 if(!message?.id)return;
 const fresh=mergeFiles(old,payload.files||[]),actual=atts(message).filter(a=>eligibleAsset(a,payload)),consumed=embeddedAssets(message,payload.embeds).filter(a=>eligibleAsset(a,payload));
 const files=fresh.flatMap(f=>{
  const confirmed=consumed.find(a=>a.name===f.name)||actual.find(a=>a.name===f.name&&Number(a.size)===f.attachment.length);
  return confirmed||uncertain&&bytes(payload.files).some(p=>p.name===f.name)?[{...f,discordId:confirmed?String(confirmed.id):null}]:[];
 });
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
 // Only a successful application write changes the intended rich embeds.
 // A delayed Discord event must never become the source of a later write.
 return expected;
}
function cachedFiles(session,id){return cache(session).get(id)||[];}
function snapshotFiles(session,ids){
 return Object.fromEntries([...new Set(ids)].flatMap(id=>{const files=cachedFiles(session,id);return files.length?[[id,files.map(f=>({...f,attachment:f.attachment.toString('base64')}))]]:[];}));
}
function restoreFiles(session,record={}){
 for(const [id,files] of Object.entries(record||{}))cache(session).set(id,files.map(f=>({...f,attachment:Buffer.from(f.attachment,'base64')})));
}
async function confirm(channel,message,payload){
 if(verified(message,payload))return {message,complete:true};
 try{
  // Let Discord populate rich media asynchronously before treating a missing
  // image association as a failure. This is a read, not a refresh PATCH.
  if((filesConfirmed(message,payload)||payload.excludedIds?.size)&&requiredMedia(payload.embeds).length)await new Promise(r=>setTimeout(r,250));
  const fresh=await channel.messages.fetch({message:message.id,force:true,cache:false});
  // Embed image metadata can lag behind the actual upload. Keep the freshest
  // message, but do not discard evidence from the successful POST/PATCH.
  if(verified(fresh,payload))return {message:fresh,complete:true};
  return {message:filesConfirmed(fresh,payload)||!filesConfirmed(message,payload)?fresh:message,complete:false};
 }catch(error){
  if(error?.code===10008)throw error;
  console.warn('[PLAY] Lecture de confirmation du visuel différée :',error?.code||error?.message);
  return {message,complete:false,uncertain:true};
 }
}
function acceptUploaded(session,result,payload,old=[]){
 if(!result.complete&&!filesConfirmed(result.message,payload)&&!result.uncertain)return null;
 if(!result.complete)console.warn('[PLAY] Visuel Discord : état non confirmé',JSON.stringify({game:session.game||null,phase:session.phase||null,message:result.message.id,stage:result.uncertain?'verification-indisponible':'association-embed',expectedMedia:requiredMedia(payload.embeds).length,actualAttachments:atts(result.message).length}));
 remember(session,result.message,payload,old,result.uncertain);
 if(!result.complete)scheduleAssociationRepair(session,result.message,payload);
 return result.message;
}
// Discord may resolve the original upload asynchronously. Never invalidate it
// during that window. Once it has elapsed, verify again and relink existing
// uploads in place (one attempt per image generation; upload only a proven
// missing file, never create another message).
function associationSignature(session,id,embeds){
 return JSON.stringify(requiredMedia(embeds).map(r=>[r.index,r.key,r.name,cachedFiles(session,id).find(f=>f.name===r.name)?.discordId||null]));
}
function scheduleAssociationRepair(session,message,payload){
 if(!requiredMedia(payload.embeds).length||!message?.id)return;
 let state=associationRepairs.get(session);if(!state){state=new Map();associationRepairs.set(session,state);}
 const id=message.id;
 const signature=associationSignature(session,id,payload.embeds);
 const existing=state.get(id);
 if(existing?.signature===signature)return;
 if(existing?.timer)clearTimeout(existing.timer);
 const record={signature,timer:null,excludedIds:payload.excludedIds};
 state.set(id,record);
 while(state.size>32){const first=state.keys().next().value;clearTimeout(state.get(first)?.timer);state.delete(first);}
 record.timer=setTimeout(()=>{
  record.timer=null;
  void reconcileAssociation(session,message,record).catch(error=>console.warn('[PLAY] Reliaison du visuel :',error?.code||error?.message));
 },6000);
 record.timer.unref?.();
}
async function reconcileAssociation(session,message,record){
 if(session.phase==='closed'||session.restarting315||session.restoring315)return null;
 return editVisual(session,message,{},require('./arcade-attachments').normalizeArcadeEdit,{association:record});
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
  try{message=await session.channel.send(embeddedPayload(out));}catch(error){if(i===0&&(!error?.status||error.status>=500))continue;throw error;}
  trace.publish(session,message,out);
  const first=await confirm(session.channel,message,out);
  if(first.complete)return acceptUploaded(session,first,out);
  // A successful upload is authoritative for file identity. Discord may
  // populate embed metadata seconds later; never replace an existing upload
  // merely because that asynchronous association has not appeared.
  if(first.uncertain||filesConfirmed(first.message,out))return acceptUploaded(session,first,out);
  if(partialEvidence(first.message,out))return acceptUploaded(session,{...first,uncertain:true},out);
  // Repair in place once. Discord can omit image proxy metadata even when
  // the uploaded files are present; never delete an otherwise playable panel.
  let fixed;
  try{
   const wire=embeddedPayload({embeds:out.embeds,components:out.components,attachments:[],files:out.files});
   trace.write(session,message.id,wire,'missing-upload');
   message=await session.channel.messages.edit(message.id,wire);
   fixed=await confirm(session.channel,message,out);
  }catch(error){
   if(error?.code===10008)throw error;
   if(filesConfirmed(first.message,out)||first.uncertain)return acceptUploaded(session,first,out);
   throw error;
  }
  const accepted=acceptUploaded(session,fixed,out);
  if(accepted)return accepted;
  try{await message.delete();}catch(error){if(error?.code!==10008)throw error;}
  break;
 }
 throw visualError('Arcade : Discord n’a pas confirmé le visuel publié');
}
async function downloadFiles(message,known=[],embeds=messageMedia.get(message)||[]){
 const orphans=orphanMedia(message,embeds);
 const existing=[...atts(message).filter(a=>!orphans.has(String(a.id))),...embeddedAssets(message,embeds)];
 return Promise.all(existing.map(async a=>{
  const saved=known.find(f=>f.name===a.name&&(a.embedded||f.attachment.length===Number(a.size))&&(a.embedded?f.discordId===String(a.id):!f.discordId||f.discordId===String(a.id)));
  if(saved)return saved;
  const response=await fetch(a.url,{signal:AbortSignal.timeout(6000)});
  if(!response.ok)throw Error('Pièce jointe Discord '+response.status);
  const attachment=Buffer.from(await response.arrayBuffer());
  if(!attachment.length||!a.embedded&&attachment.length!==Number(a.size))throw Error('Pièce jointe incomplète');
  return {name:a.name,description:a.description||undefined,attachment};
 }));
}
// Keep the identity of byte-identical Canvas uploads across refreshes,
// even when older callers provide attachments:[] and all rendered files.
// Normalization first decides which files are retained/replaced. Preserve
// attachment:// links in the original embed order, even for retained files.
function stableEditPayload(payload,message,known,normalize){
 const actual=atts(message),consumed=embeddedAssets(message,payload.embeds);
 let out={...payload};
 const retain=new Set((out.attachments||[]).map(a=>String(a.id)));
 const supplied=bytes(out.files);
 const unchanged=new Set();
 for(const f of supplied){
  const current=consumed.find(a=>a.name===f.name)||actual.find(a=>a.name===f.name&&Number(a.size)===f.attachment.length&&a.id&&a.url);
  const old=current&&known.find(k=>k.name===f.name&&k.discordId===String(current.id)&&k.attachment.equals(f.attachment)&&(k.description||'')===(f.description||''));
  if(current&&old){if(!current.embedded)retain.add(String(current.id));unchanged.add(f.name);}
 }
 if(unchanged.size){
  if(!Array.isArray(out.attachments)&&!Array.isArray(out.embeds))for(const f of actual)if(!supplied.some(n=>n.name===f.name))retain.add(String(f.id));
  // Preserve referenced retained images when the caller did not restrict IDs.
  if(!Array.isArray(out.attachments))for(const f of actual)if(requiredMedia(out.embeds).some(r=>r.name===f.name)&&!supplied.some(n=>n.name===f.name))retain.add(String(f.id));
  out.attachments=[...retain].map(id=>({id}));
  out.files=(out.files||[]).filter(f=>!unchanged.has(f.name));
  if(!out.files.length)delete out.files;
 }
 // On PATCH a consumed asset no longer has a retained attachment ID in
 // Discord's attachments array. Keep the existing server-resolved media URL
 // in its original embed slot; attachment:// is only for uploads/retained files.
 if(out.embeds){
  const uploads=new Set(bytes(out.files).map(f=>f.name));
  out.embeds=out.embeds.map((builder,index)=>{
   const e={...json(builder)};
   for(const r of requiredMedia([e])){
    const asset=embeddedAsset(message,{...r,index});
    if(asset&&consumed.some(a=>a.id===asset.id)&&!uploads.has(r.name))e[r.key]={url:asset.url};
   }
   return e;
  });
 }
 // Consumed assets are not retained attachments. Explicitly exclude every
 // listed namesake when keeping a consumed CDN asset in its original slot.
 if(out.embeds){
  const consumedNames=new Set(consumed.filter(a=>!bytes(out.files).some(f=>f.name===a.name)).map(a=>a.name));
  if(consumedNames.size&&Array.isArray(out.attachments)){const ids=new Set(actual.filter(a=>consumedNames.has(a.name)).map(a=>String(a.id)));out.attachments=out.attachments.filter(a=>!ids.has(String(a.id)));}
 }
 out=normalize(out,message);
 return embeddedPayload(out,actual);
}
async function editVisualUnlocked(session,message,payload,normalize,options={}){
 if(session.canvasPreview)return session.channel.messages.edit(message.id,payload);
 if(options.association){
  if(session.phase==='closed'||session.restarting315||session.restoring315)return null;
  try{message=await session.channel.messages.fetch({message:message.id,force:true,cache:false});}catch(error){if(error?.code===10008)return null;throw error;}
  const logical=mediaCaches.get(session)?.get(message.id);
  if(!logical?.length||options.association.signature&&options.association.signature!==associationSignature(session,message.id,logical))return null;
  const known=cachedFiles(session,message.id);
  const expected={embeds:logical,files:known,excludedIds:options.association.excludedIds};
  if(verified(message,expected)){remember(session,message,expected,known);return message;}
  const actual=atts(message);
  const missing=known.filter(f=>!actual.some(a=>a.name===f.name&&Number(a.size)===f.attachment.length&&eligibleAsset(a,expected))&&!requiredMedia(logical).some(r=>r.name===f.name&&eligibleEmbedded(message,r,expected)));
  // Never resend an entire panel just because one association is missing.
  // Existing attachment IDs and standalone exports are retained. The only
  // permitted upload is a missing file whose exact bytes were cached.
  const retain=actual.filter(a=>!missing.some(f=>f.name===a.name)).map(a=>({id:a.id}));
  const wire=stableEditPayload({embeds:logical,attachments:retain,...(missing.length?{files:missing}:{})},message,known,normalize);
  const excluded=new Map(expected.excludedIds||[]);
  for(const [name,ids] of replacementEvidence(message,logical,wire.files))excluded.set(name,new Set([...(excluded.get(name)||[]),...ids]));
  const verification={...expected,excludedIds:excluded};
  trace.write(session,message.id,wire,'association-repair');
  const edited=await session.channel.messages.edit(message.id,wire);
  const result=await confirm(session.channel,edited,verification);
  if(result.complete)remember(session,result.message,verification,known);
  else console.warn('[PLAY] Association du visuel encore indisponible après reliaison',message.id);
  return result.message;
 }
 const known=cachedFiles(session,message.id);
 const oldEmbeds=cachedEmbeds(session,message);
 const embeds=payload.embeds?outboundEmbeds(payload.embeds,[...atts(message),...embeddedAssets(message,oldEmbeds)],payload.files):oldEmbeds;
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
  if(!payload.embeds&&orphanMedia(message,embeds).size)p={...payload,embeds,attachments:atts(message).filter(a=>!orphanMedia(message,embeds).has(String(a.id))).map(a=>({id:a.id}))};
  const existing=[...atts(message).filter(a=>!Array.isArray(payload.attachments)||payload.attachments.some(k=>String(k.id)===String(a.id))),...embeddedAssets(message,embeds)];
  if(payload.embeds||fresh.length||Array.isArray(payload.attachments)){
   try{assertComplete(expected,existing);}catch{p=await repair();uploaded=p.files;}
  }
  let wire=stableEditPayload(p,message,known,normalize);
  // If the logical embeds and file identity did not change, leave the original
  // rich embeds entirely untouched. This is important for countdown/vote refreshes.
  const allRetained=!bytes(wire.files).length&&(!Array.isArray(wire.attachments)||wire.attachments.length===atts(message).length&&wire.attachments.every(a=>atts(message).some(k=>String(k.id)===String(a.id))));
  // Never omit the explicit retention list on an embed PATCH. Discord can
  // otherwise restore previously consumed uploads as standalone attachments.
  if(allRetained&&!wire.embeds&&Array.isArray(wire.attachments)){wire={...wire};delete wire.attachments;}
  if(wire.embeds&&allRetained&&!orphanMedia(message,embeds).size&&filesConfirmed(message,{embeds})&&JSON.stringify(embeds)===JSON.stringify(mediaCaches.get(session)?.get(message.id)||messageMedia.get(message)||oldEmbeds)){
   wire={...wire};delete wire.embeds;delete wire.attachments;
  }
  expected.excludedIds=replacementEvidence(message,oldEmbeds,wire.files);
  trace.write(session,message.id,wire,'edit');
  edited=await session.channel.messages.edit(message.id,wire);
  const first=await confirm(session.channel,edited,expected);
  if(first.complete)return acceptUploaded(session,first,{...expected,files:uploaded},known);
  // A text/button edit must not cause another upload when the exact files
  // are still present. Repeated multipart replacement caused visible flicker.
  if(first.uncertain)return acceptUploaded(session,first,{...expected,files:uploaded},known);
  // A control-only update is not a request to replace the image. When the
  // files are intact, preserve its upload and do not start a repair storm.
  if(filesConfirmed(first.message,expected))return acceptUploaded(session,first,{...expected,files:uploaded},known);
  if(partialEvidence(first.message,expected))return acceptUploaded(session,{...first,uncertain:true},{...expected,files:uploaded},known);
  if(!payload.embeds&&!fresh.length&&!Array.isArray(payload.attachments)){
   trace.write(session,message.id,{},'missing-after-controls');
   return edited;
  }
  let fixed,out;
  try{out=await repair();uploaded=out.files;trace.write(session,message.id,out,'missing-upload');edited=await session.channel.messages.edit(message.id,embeddedPayload(out));fixed=await confirm(session.channel,edited,{...out,excludedIds:expected.excludedIds});}
  catch(error){if(error?.code===10008)throw error;if(filesConfirmed(first.message,expected)||first.uncertain)return acceptUploaded(session,first,expected,known);throw error;}
  const accepted=acceptUploaded(session,fixed,{...out,excludedIds:expected.excludedIds},known);
  if(!accepted)throw visualError('Arcade : visuel absent après modification');
  return accepted;
 }catch(error){
  if(error?.code!==10008)throw error;
  if(controlsOnly)return null;
  const out=await repair();delete out.attachments;delete out.flags;
  return sendVisual(session,{content:payload.content??message.content??undefined,components:payload.components??(message.components||[]).map(json),...out});
 }
}
// Discord may return a clone of a message while another refresh is queued.
// Serialize by message ID and use the last acknowledged version for the next
// operation, particularly its attachment IDs. Never retain older IDs by race.
async function editVisual(session,message,payload,normalize,options={}){
 if(session.canvasPreview)return session.channel.messages.edit(message.id,payload);
 let state=writers.get(session);if(!state){state=new Map();writers.set(session,state);}
 let entry=state.get(message.id);
 if(!entry){entry={tail:Promise.resolve(),latest:message,pending:0};state.set(message.id,entry);}
 entry.pending++;
 const work=entry.tail.then(async()=>{
  // A queued footer update can carry IDs from the preceding generation.
  // Rebase explicit retained IDs by name, never for a requested new upload.
  let currentPayload=payload;
  if(entry.latest!==message&&Array.isArray(payload.attachments)){
   const current=atts(entry.latest),prior=atts(message);
   currentPayload={...payload,attachments:payload.attachments.map(a=>{
    if(current.some(f=>String(f.id)===String(a.id)))return a;
    const former=prior.find(f=>String(f.id)===String(a.id));
    const replacement=former&&current.find(f=>f.name===former.name);
    return replacement?{id:replacement.id}:a;
   })};
  }
  const updated=await editVisualUnlocked(session,entry.latest,currentPayload,normalize,options);
  if(updated&&updated.id===message.id)entry.latest=updated;
  return updated;
 });
 entry.tail=work.catch(()=>{});
 try{return await work;}finally{
  entry.pending--;
  // Keep the latest version for stale references, with a bounded idle cache.
  state.delete(message.id);state.set(message.id,entry);
  for(const [id,value] of state){if(state.size<=32)break;if(!value.pending)state.delete(id);}
 }
}
async function publishWithTextFallback(publish,fallback){
 try{return await publish();}catch(error){if(error?.code!=='ARCADE_VISUAL_INVALID')throw error;return fallback();}
}
module.exports={reconcileAssociation,embeddedAsset,filesConfirmed,embeddedPayload,messageEmbeds,rememberEmbeds,publishWithTextFallback,outboundEmbeds,cachedEmbeds,canonicalEmbeds,requiredMedia,assertComplete,verified,sendVisual,editVisual,cachedFiles,snapshotFiles,restoreFiles,downloadFiles,retryRender};


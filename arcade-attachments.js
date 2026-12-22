'use strict';
// A Discord edit retains old uploads by default. Keep only the files still
// referenced by the replacement embeds, unless a caller explicitly requests
// standalone attachments. Never retain an old file alongside a new namesake.
function mediaName(url,existing){
 if(typeof url!=='string')return null;
 if(url.startsWith('attachment://'))return url.slice(13);
 const strip=x=>String(x||'').split('?')[0];
 return existing.find(a=>[a.url,a.proxyURL].some(v=>v&&strip(v)===strip(url)))?.name||null;
}
function normalizeArcadeEdit(payload,message){
 if(!payload||typeof payload!=='object')return payload;
 const out={...payload},existing=[...(message?.attachments?.values?.()||[])];
 const fresh=Array.isArray(out.files)?out.files:[],newNames=new Set(fresh.map(f=>f?.name).filter(Boolean));
 if(!Array.isArray(out.embeds)){
  if(fresh.length&&!Object.hasOwn(out,'attachments'))out.attachments=existing.filter(a=>!newNames.has(a.name)).map(a=>({id:a.id}));
  return out;
 }
 const used=new Set();
 const explicit=Array.isArray(out.attachments)?new Set(out.attachments.map(a=>String(a.id))):null;
 const keep=new Map();
 out.embeds=out.embeds.map(builder=>{
  const e={...(typeof builder.toJSON==='function'?builder.toJSON():builder)};
  for(const key of ['image','thumbnail']){
   const media=e[key];if(!media?.url)continue;
   const name=mediaName(media.url,existing);if(!name)continue;
   used.add(name);
   if(newNames.has(name)){e[key]={url:'attachment://'+name};continue;}
   const candidates=existing.filter(a=>a.name===name&&(!explicit||explicit.has(String(a.id))));
   const chosen=candidates.find(a=>String(a.url||'').split('?')[0]===String(media.url).split('?')[0])||candidates.at(-1);
   if(chosen){keep.set(name,{id:chosen.id});e[key]={url:'attachment://'+name};}
   // An unresolved required upload must be repaired by the caller, never silently removed.
   else if(media.url.startsWith('attachment://'))throw Error('Arcade : pièce jointe manquante ('+name+')');
  }
  return e;
 });
 // Explicitly retained non-image files are legitimate (e.g. exports).
 const other=explicit?existing.filter(a=>explicit.has(String(a.id))&&!used.has(a.name)&&!newNames.has(a.name)).map(a=>({id:a.id})):[];
 out.attachments=[...keep.values(),...other];
 return out;
}
module.exports={normalizeArcadeEdit};


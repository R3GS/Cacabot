'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const V=require('../arcade-visuals');
const pic={name:'fmk.jpg',attachment:Buffer.from('image bytes')};
const page={image:{url:'attachment://fmk.jpg'},footer:{text:'Discussion'}};
function harness(){
 let id=0,sendCount=0,editCount=0,dropSend=false,dropEdit=false,deleted=0,brokenAttachmentLinks=false,dropAllMedia=false;
 const messages=new Map();
 function make(payload,previous,drop){
  const files=(payload.files||[]).map((f,i)=>({id:String(i),name:f.name,size:f.attachment.length,url:'https://cdn.discordapp.com/attachments/1/'+(i+1)+'/'+f.name+'?ex=1'}));
  const kept=(payload.attachments||[]).map(a=>previous?.attachments.get(a.id)).filter(Boolean);
  const a=payload.files||payload.attachments?[...kept,...files]:[...(previous?.attachments.values()||[])];
  const embeds=(payload.embeds||previous?.embeds||[]).map(b=>{const e={...b};for(const k of ['image','thumbnail'])if(e[k]){const n=V.requiredMedia([{[k]:e[k]}])[0]?.name;const f=a.find(x=>n?x.name===n:x.url===e[k].url);if(drop||dropAllMedia||!f||(brokenAttachmentLinks&&n))delete e[k];else e[k]={url:f.url};}return e;});
  const m={id:previous?.id||String(++id),content:payload.content||previous?.content,components:payload.components||previous?.components||[],embeds,attachments:new Map(a.map(x=>[x.id,x])),delete:async()=>{deleted++;messages.delete(m.id);}};
  messages.set(m.id,m);return m;
 }
 const session={channel:{send:async p=>{sendCount++;return make(p,null,dropSend);},messages:{fetch:async({message})=>{if(!messages.has(message))throw Object.assign(Error('unknown'),{code:10008});return messages.get(message);},edit:async(i,p)=>{editCount++;if(!messages.has(i))throw Object.assign(Error('unknown'),{code:10008});const m=make(p,messages.get(i),dropEdit);dropEdit=false;return m;}}}};
 return {session,messages,breakAttachmentLinks:()=>brokenAttachmentLinks=true,dropAllMedia:()=>dropAllMedia=true,dropSend:()=>dropSend=true,dropEdit:()=>dropEdit=true,counts:()=>({sendCount,editCount,deleted})};
}
const {normalizeArcadeEdit:normalize}=require('../arcade-attachments');
test('FMK upload with image omitted by Discord is repaired on the same message',async()=>{const h=harness();h.dropSend();const m=await V.sendVisual(h.session,{embeds:[page],files:[pic]});assert(V.verified(m,{embeds:[page],files:[pic]}));assert.deepEqual(h.counts(),{sendCount:1,editCount:1,deleted:0});});
test('all six Arcade games use the same validated send and image-preserving edit',async()=>{for(const game of ['fmk','classement','vitrine','cavale','devine','undercover']){const h=harness();h.session.game=game;const m=await V.sendVisual(h.session,{embeds:[page],files:[pic]});h.dropEdit();const fixed=await V.editVisual(h.session,m,{components:[{id:'vote'}]},normalize);assert(V.verified(fixed,{embeds:[page]}));assert.equal(h.counts().editCount,2);}});
test('deleted public message is rebuilt using its cached bytes and controls',async()=>{const h=harness();const m=await V.sendVisual(h.session,{embeds:[page],files:[pic],components:[{id:'vote'}]});await m.delete();const restored=await V.editVisual(h.session,m,{embeds:[page]},normalize);assert.notEqual(restored.id,m.id);assert(V.verified(restored,{embeds:[page]}));assert.deepEqual(restored.components,[{id:'vote'}]);});
test('restart snapshot restores bytes, including names with expired CDN references',async()=>{const h=harness();const m=await V.sendVisual(h.session,{embeds:[page],files:[pic]});const snapshot=JSON.parse(JSON.stringify(V.snapshotFiles(h.session,[m.id])));const other=harness();V.restoreFiles(other.session,snapshot);const old={id:m.id,embeds:V.canonicalEmbeds(m.embeds),components:[],missing315:true};const restored=await V.editVisual(other.session,old,{embeds:old.embeds},normalize);assert(V.verified(restored,{embeds:[page]}));assert.deepEqual(V.cachedFiles(other.session,restored.id)[0].attachment,pic.attachment);});
test('an absent required attachment cannot be sent as a text-only embed',async()=>{const h=harness();await assert.rejects(V.sendVisual(h.session,{embeds:[page]}),/visuel introuvable/);assert.equal(h.counts().sendCount,0);});
test('flood capture uses original bytes, not signed CDN URLs',async()=>{const h=harness();const m=await V.sendVisual(h.session,{embeds:[page],files:[pic]});const files=await V.downloadFiles(m,V.cachedFiles(h.session,m.id));const moved=await V.sendVisual(h.session,{embeds:V.canonicalEmbeds(m.embeds,[...m.attachments.values()]),files});assert(V.verified(moved,{embeds:[page]}));assert.notEqual(moved.id,m.id);});
test('renderer retries an empty or failed canvas once, then fails explicitly',async()=>{let calls=0;assert.equal(await V.retryRender(async()=>++calls===1?null:pic.attachment),pic.attachment);assert.equal(calls,2);await assert.rejects(V.retryRender(async()=>null),/Canvas vide/);});
test('two image panels and a standalone text attachment are verified independently',async()=>{const h=harness();const files=[pic,{name:'members.png',attachment:Buffer.from('members')},{name:'justifications.txt',attachment:Buffer.from('notes')}];const embeds=[page,{thumbnail:{url:'attachment://members.png'}}];const m=await V.sendVisual(h.session,{embeds,files});assert(V.verified(m,{embeds,files}));assert.equal(V.cachedFiles(h.session,m.id).length,3);});
test('persistent missing image metadata does not delete a successfully uploaded panel',async()=>{
 const h=harness();h.dropAllMedia();
 const m=await V.sendVisual(h.session,{embeds:[page],files:[pic],components:[{id:'join'}]});
 assert.equal(h.messages.has(m.id),true);assert.deepEqual(h.counts(),{sendCount:1,editCount:2,deleted:0});
 assert.deepEqual(m.components,[{id:'join'}]);assert.equal(V.cachedFiles(h.session,m.id)[0].name,pic.name);
 assert.equal(V.cachedEmbeds(h.session,m)[0].image.url,'attachment://fmk.jpg');
});
test('Discord proxy metadata is accepted without requiring the original image URL',()=>{
 const message={embeds:[{image:{proxy_url:'https://media.discordapp.net/attachments/1/2/fmk.jpg?width=600'}}],attachments:[{filename:'fmk.jpg',size:pic.attachment.length}]};
 assert(V.verified(message,{embeds:[page],files:[pic]}));
});
test('a verification GET timeout cannot abort an already accepted message',async()=>{
 const h=harness();h.dropSend();h.dropEdit();h.session.channel.messages.fetch=async()=>{throw Error('timeout');};
 const m=await V.sendVisual(h.session,{embeds:[page],files:[pic]});
 assert.equal(h.messages.has(m.id),true);assert.equal(h.counts().deleted,0);
});
test('a genuinely missing upload after repair is still rejected and removed',async()=>{
 const h=harness();const send=h.session.channel.send,edit=h.session.channel.messages.edit;
 h.session.channel.send=async p=>{const m=await send(p);m.attachments.clear();return m;};
 h.session.channel.messages.edit=async(i,p)=>{const m=await edit(i,p);m.attachments.clear();return m;};
 await assert.rejects(V.sendVisual(h.session,{embeds:[page],files:[pic]}),/n’a pas confirmé/);
 assert.equal(h.counts().deleted,1);
});
test('flood capture reconstructs an entire image-only embed omitted from the response',async()=>{
 const h=harness();h.dropSend();h.dropEdit();
 const m=await V.sendVisual(h.session,{embeds:[page],files:[pic]});
 m.embeds=[];
 assert.equal(V.cachedEmbeds(h.session,m)[0].image.url,'attachment://fmk.jpg');
 const moved=await V.sendVisual(h.session,{embeds:V.cachedEmbeds(h.session,m),files:V.cachedFiles(h.session,m.id)});
 assert(V.verified(moved,{embeds:[page],files:[pic]}));
});

test('all six games relink uploaded lobby, presentation and result media when Discord fails attachment:// resolution',async()=>{
 for(const game of ['vitrine','cavale','devine','undercover','fmk','classement']){
  const h=harness();h.session.game=game;h.breakAttachmentLinks();
  for(const phase of ['lobby','presentation','round','result']){
   const files=[{name:game+'-'+phase+'.png',attachment:Buffer.from('canvas')},{name:'details.txt',attachment:Buffer.from('details')}];
   const embeds=[{title:phase,image:{url:'attachment://'+files[0].name}}];
   const m=await V.sendVisual(h.session,{embeds,files,components:[{id:'join'}]});
   assert(V.verified(m,{embeds,files}),game+'/'+phase);
   assert.equal(m.attachments.size,2);
   const edited=await V.editVisual(h.session,m,{embeds:[{...embeds[0],footer:{text:'updated'}}],components:[{id:'vote'}]},normalize);
   assert.equal(edited.id,m.id);assert(V.verified(edited,{embeds,files}));
   assert.deepEqual(edited.components,[{id:'vote'}]);assert.equal(edited.embeds[0].footer.text,'updated');
  }
 }
});
test('CDN relink retains both lobby canvases and standalone attachments on the original message',async()=>{
 const h=harness();h.breakAttachmentLinks();
 const files=[pic,{name:'members.png',attachment:Buffer.from('members')},{name:'notes.txt',attachment:Buffer.from('notes')}];
 const embeds=[page,{image:{url:'attachment://members.png'}}];
 const m=await V.sendVisual(h.session,{embeds,files,components:[{id:'join'}]});
 assert(V.verified(m,{embeds,files}));assert.deepEqual(h.counts(),{sendCount:1,editCount:2,deleted:0});
 assert.equal(V.cachedEmbeds(h.session,m)[1].image.url,'attachment://members.png');
 assert.deepEqual(m.components,[{id:'join'}]);
});

test('cached intended image repairs a stale CDN reference during component refresh',async()=>{
 const h=harness();const m=await V.sendVisual(h.session,{embeds:[page],files:[pic]});
 m.embeds[0].image={url:'https://cdn.discordapp.com/attachments/1/99/obsolete.png'};
 assert.equal(V.cachedEmbeds(h.session,m)[0].image.url,'attachment://fmk.jpg');
 const edited=await V.editVisual(h.session,m,{components:[{id:'vote'}]},normalize);
 assert(V.verified(edited,{embeds:[page],files:[pic]}));
});

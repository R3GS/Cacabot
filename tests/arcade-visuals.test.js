'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const V=require('../arcade-visuals');
const pic={name:'fmk.jpg',attachment:Buffer.from('image bytes')};
const page={image:{url:'attachment://fmk.jpg'},footer:{text:'Discussion'}};
function harness(){
 let id=0,attachmentId=100,sendCount=0,editCount=0,dropSend=false,dropEdit=false,deleted=0,brokenAttachmentLinks=false,dropAllMedia=false;
 const messages=new Map(),edits=[],sends=[];
 function make(payload,previous,drop){
  const files=(payload.files||[]).map(f=>{const id=String(++attachmentId);return {id,name:f.name,size:f.attachment.length,url:'https://cdn.discordapp.com/attachments/1/'+id+'/'+f.name+'?ex=1'};});
  const kept=(payload.attachments||[]).map(a=>previous?.attachments.get(a.id)).filter(Boolean);
  const a=payload.files||payload.attachments?[...kept,...files]:[...(previous?.attachments.values()||[])];
  const embeds=(payload.embeds||previous?.embeds||[]).map(b=>{const e={...b};for(const k of ['image','thumbnail'])if(e[k]){const n=V.requiredMedia([{[k]:e[k]}])[0]?.name;const f=a.find(x=>n?x.name===n:x.url.split('?')[0]===String(e[k].url).split('?')[0]);if(drop||dropAllMedia||!f||(brokenAttachmentLinks&&n))delete e[k];else e[k]={url:f.url};}return e;});
  const m={id:previous?.id||String(++id),content:payload.content||previous?.content,components:payload.components||previous?.components||[],embeds,attachments:new Map(a.map(x=>[x.id,x])),delete:async()=>{deleted++;messages.delete(m.id);}};
  messages.set(m.id,m);return m;
 }
 const session={channel:{send:async p=>{sendCount++;sends.push(p);return make(p,null,dropSend);},messages:{fetch:async({message})=>{if(!messages.has(message))throw Object.assign(Error('unknown'),{code:10008});return messages.get(message);},edit:async(i,p)=>{editCount++;edits.push(p);if(!messages.has(i))throw Object.assign(Error('unknown'),{code:10008});const m=make(p,messages.get(i),dropEdit);dropEdit=false;return m;}}}};
 return {session,messages,edits,sends,breakAttachmentLinks:()=>brokenAttachmentLinks=true,dropAllMedia:()=>dropAllMedia=true,dropSend:()=>dropSend=true,restoreMetadata:()=>{dropSend=false;dropAllMedia=false;for(const m of messages.values())for(const e of m.embeds){if(m.attachments.size===1)e.image={url:[...m.attachments.values()][0].url};}},dropEdit:()=>dropEdit=true,counts:()=>({sendCount,editCount,deleted})};
}
const {normalizeArcadeEdit:normalize}=require('../arcade-attachments');
test('FMK leaves uploaded bytes alone while Discord resolves rich media',async()=>{const h=harness();h.dropSend();const m=await V.sendVisual(h.session,{embeds:[page],files:[pic]});assert(!V.verified(m,{embeds:[page],files:[pic]}));assert.deepEqual(h.counts(),{sendCount:1,editCount:0,deleted:0});h.restoreMetadata();assert(V.verified(m,{embeds:[page],files:[pic]}));});
test('all six Arcade games use the same validated send and image-preserving edit',async()=>{for(const game of ['fmk','classement','vitrine','cavale','devine','undercover']){const h=harness();h.session.game=game;const m=await V.sendVisual(h.session,{embeds:[page],files:[pic]});const fixed=await V.editVisual(h.session,m,{components:[{id:'vote'}]},normalize);assert(V.verified(fixed,{embeds:[page]}));assert.equal(h.counts().editCount,1);}});
test('deleted public message is rebuilt using its cached bytes and controls',async()=>{const h=harness();const m=await V.sendVisual(h.session,{embeds:[page],files:[pic],components:[{id:'vote'}]});await m.delete();const restored=await V.editVisual(h.session,m,{embeds:[page]},normalize);assert.notEqual(restored.id,m.id);assert(V.verified(restored,{embeds:[page]}));assert.deepEqual(restored.components,[{id:'vote'}]);});
test('restart snapshot restores bytes, including names with expired CDN references',async()=>{const h=harness();const m=await V.sendVisual(h.session,{embeds:[page],files:[pic]});const snapshot=JSON.parse(JSON.stringify(V.snapshotFiles(h.session,[m.id])));const other=harness();V.restoreFiles(other.session,snapshot);const old={id:m.id,embeds:V.messageEmbeds(m),components:[],missing315:true};const restored=await V.editVisual(other.session,old,{embeds:old.embeds},normalize);assert(V.verified(restored,{embeds:[page]}));assert.deepEqual(V.cachedFiles(other.session,restored.id)[0].attachment,pic.attachment);});
test('an absent required attachment cannot be sent as a text-only embed',async()=>{const h=harness();await assert.rejects(V.sendVisual(h.session,{embeds:[page]}),/visuel introuvable/);assert.equal(h.counts().sendCount,0);});
test('flood capture uses original bytes, not signed CDN URLs',async()=>{const h=harness();const m=await V.sendVisual(h.session,{embeds:[page],files:[pic]});const files=await V.downloadFiles(m,V.cachedFiles(h.session,m.id));const moved=await V.sendVisual(h.session,{embeds:V.messageEmbeds(m),files});assert(V.verified(moved,{embeds:[page]}));assert.notEqual(moved.id,m.id);});
test('renderer retries an empty or failed canvas once, then fails explicitly',async()=>{let calls=0;assert.equal(await V.retryRender(async()=>++calls===1?null:pic.attachment),pic.attachment);assert.equal(calls,2);await assert.rejects(V.retryRender(async()=>null),/Canvas vide/);});
test('two image panels and a standalone text attachment are verified independently',async()=>{const h=harness();const files=[pic,{name:'members.png',attachment:Buffer.from('members')},{name:'justifications.txt',attachment:Buffer.from('notes')}];const embeds=[page,{thumbnail:{url:'attachment://members.png'}}];const m=await V.sendVisual(h.session,{embeds,files});assert(V.verified(m,{embeds,files}));assert.equal(V.cachedFiles(h.session,m.id).length,3);});
test('persistent missing image metadata does not delete a successfully uploaded panel',async()=>{
 const h=harness();h.dropAllMedia();
 const m=await V.sendVisual(h.session,{embeds:[page],files:[pic],components:[{id:'join'}]});
 assert.equal(h.messages.has(m.id),true);assert.deepEqual(h.counts(),{sendCount:1,editCount:0,deleted:0});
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
 h.session.channel.send=async p=>{const m=await send(p);m.attachments.clear();m.embeds=m.embeds.map(({image,thumbnail,...e})=>e);return m;};
 h.session.channel.messages.edit=async(i,p)=>{const m=await edit(i,p);m.attachments.clear();m.embeds=m.embeds.map(({image,thumbnail,...e})=>e);return m;};
 await assert.rejects(V.sendVisual(h.session,{embeds:[page],files:[pic]}),/n’a pas confirmé/);
 assert.equal(h.counts().deleted,1);
});
test('flood capture reconstructs an entire image-only embed omitted from the response',async()=>{
 const h=harness();h.dropSend();h.dropEdit();
 const m=await V.sendVisual(h.session,{embeds:[page],files:[pic]});
 m.embeds=[];
 assert.equal(V.cachedEmbeds(h.session,m)[0].image.url,'attachment://fmk.jpg');
 h.restoreMetadata();
 const moved=await V.sendVisual(h.session,{embeds:V.cachedEmbeds(h.session,m),files:V.cachedFiles(h.session,m.id)});
 assert(V.verified(moved,{embeds:[page],files:[pic]}));
});

test('all six games retain embedded files for lobby, presentation, rounds and results',async()=>{
 for(const game of ['vitrine','cavale','devine','undercover','fmk','classement']){
  const h=harness();h.session.game=game;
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
test('both lobby canvases stay in their individual embeds with standalone exports',async()=>{
 const h=harness();
 const files=[pic,{name:'members.png',attachment:Buffer.from('members')},{name:'notes.txt',attachment:Buffer.from('notes')}];
 const embeds=[page,{image:{url:'attachment://members.png'}}];
 const m=await V.sendVisual(h.session,{embeds,files,components:[{id:'join'}]});
 assert(V.verified(m,{embeds,files}));assert.deepEqual(h.counts(),{sendCount:1,editCount:0,deleted:0});
 assert.equal(V.cachedEmbeds(h.session,m)[1].image.url,'attachment://members.png');
 assert.deepEqual(m.components,[{id:'join'}]);
});

test('cached intended image remains intact despite a stale CDN reference during component refresh',async()=>{
 const h=harness();const m=await V.sendVisual(h.session,{embeds:[page],files:[pic]});
 m.embeds[0].image={url:'https://cdn.discordapp.com/attachments/1/99/obsolete.png'};
 assert.equal(V.cachedEmbeds(h.session,m)[0].image.url,'attachment://fmk.jpg');
 const edited=await V.editVisual(h.session,m,{components:[{id:'vote'}]},normalize);
 assert.equal(h.edits[0].embeds,undefined);assert.equal(h.edits[0].files,undefined);assert.equal(V.cachedEmbeds(h.session,edited)[0].image.url,'attachment://fmk.jpg');
});

test('all six games retain the attachment ID for identical canvas bytes on repeated refreshes',async()=>{
 for(const game of ['vitrine','cavale','devine','undercover','fmk','classement']){
  const h=harness();h.session.game=game;
  const files=[pic,{name:'members.png',attachment:Buffer.from('members')},{name:'notes.txt',attachment:Buffer.from('notes')}];
  const embeds=[page,{image:{url:'attachment://members.png'}}];
  let m=await V.sendVisual(h.session,{embeds,files});const ids=[...m.attachments.keys()];
  for(let i=0;i<5;i++){
   m=await V.editVisual(h.session,m,{embeds:[{...page,footer:{text:'Vote '+i}},embeds[1]],files,attachments:[]},normalize);
   assert.deepEqual([...m.attachments.keys()],ids);assert(V.verified(m,{embeds,files}));
   assert.equal(h.edits.at(-1).files?.length||0,0);
   assert.equal(h.edits.at(-1).embeds[0].image.url,'attachment://fmk.jpg');assert.equal(h.edits.at(-1).embeds[1].image.url,'attachment://members.png');assert.equal(h.edits.at(-1).embeds.length,2);
  }
  assert.equal(h.counts().editCount,5);
 }
});
test('changing only lobby roster replaces only its file; banner keeps its attachment ID',async()=>{
 const h=harness();const members={name:'members.png',attachment:Buffer.from('old-roster')};const embeds=[page,{image:{url:'attachment://members.png'}}];
 let m=await V.sendVisual(h.session,{embeds,files:[pic,members]});const old=[...m.attachments.values()];
 const fresh={...members,attachment:Buffer.from('new-roster')};m=await V.editVisual(h.session,m,{embeds,files:[pic,fresh],attachments:[]},normalize);
 assert.equal([...m.attachments.values()].find(a=>a.name===pic.name).id,old[0].id);
 assert.notEqual([...m.attachments.values()].find(a=>a.name===members.name).id,old[1].id);
 assert.deepEqual(h.edits.at(-1).files.map(f=>f.name),['members.png']);assert(V.verified(m,{embeds,files:[pic,fresh]}));
});
test('same filename with obsolete CDN attachment ID is not a verified image',async()=>{
 const h=harness();const m=await V.sendVisual(h.session,{embeds:[page],files:[pic]});
 m.embeds[0].image={url:'https://cdn.discordapp.com/attachments/1/99/fmk.jpg'};
 assert.equal(V.verified(m,{embeds:[page],files:[pic]}),false);
});
test('delayed embed metadata is confirmed by a GET without another PATCH or upload',async()=>{
 const h=harness();h.dropSend();const get=h.session.channel.messages.fetch;
 h.session.channel.messages.fetch=async p=>{const m=await get(p);m.embeds[0].image={url:[...m.attachments.values()][0].url};return m;};
 let m=await V.sendVisual(h.session,{embeds:[page],files:[pic]});
 assert.equal(h.edits.length,0);assert(V.verified(m,{embeds:[page],files:[pic]}));
 const ids=[...m.attachments.keys()];h.dropEdit();
 m=await V.editVisual(h.session,m,{components:[]},normalize);
 assert.deepEqual([...m.attachments.keys()],ids);assert.equal(h.edits[0].files,undefined);assert.equal(h.edits[0].embeds,undefined);
});

test('identical cached bytes are not reused against an unrecognized attachment ID',async()=>{
 const h=harness();const m=await V.sendVisual(h.session,{embeds:[page],files:[pic]});
 const a=[...m.attachments.values()][0];m.attachments=new Map([['999',{...a,id:'999',url:'https://cdn.discordapp.com/attachments/1/999/fmk.jpg'}]]);
 const edited=await V.editVisual(h.session,m,{embeds:[page],files:[pic],attachments:[]},normalize);
 assert.equal(h.edits[0].files.length,1);assert(V.verified(edited,{embeds:[page],files:[pic]}));
});

 test('lobby images remain under text in two distinct rich embeds, never direct mosaic attachments',async()=>{
 const h=harness();const files=[pic,{name:'members.png',attachment:Buffer.from('members')},{name:'notes.txt',attachment:Buffer.from('notes')}];
 const embeds=[{...page,title:'Inscriptions',description:'Texte avant le Canvas'},{color:0xffd700,image:{url:'attachment://members.png'}}];
 let m=await V.sendVisual(h.session,{embeds,files,components:[{id:'join'}]});
 const wire=h.sends[0];assert.deepEqual(wire.embeds,embeds);assert.equal(wire.files.length,3);assert.equal(h.edits.length,0);
 const ids=[...m.attachments.keys()];for(const a of m.attachments.values())a.url=a.url.replace('ex=1','ex=2');
 assert(V.verified(m,{embeds,files}));
 m=await V.editVisual(h.session,m,{components:[{id:'play'}]},normalize);
 assert.equal(h.edits[0].embeds,undefined);assert.equal(h.edits[0].files,undefined);assert.deepEqual([...m.attachments.keys()],ids);
 assert.deepEqual(V.messageEmbeds(m),embeds);
 m=await V.editVisual(h.session,m,{embeds,files,attachments:[],components:[{id:'same'}]},normalize);
 assert.equal(h.edits[1].embeds,undefined);assert.equal(h.edits[1].files,undefined);assert.deepEqual([...m.attachments.keys()],ids);
 });
 test('an intentional transition to a text-only panel removes outdated embedded Canvas files',async()=>{
 const h=harness();let m=await V.sendVisual(h.session,{embeds:[page],files:[pic]});
 m=await V.editVisual(h.session,m,{embeds:[{title:'Terminé'}],components:[]},normalize);
 assert.equal(m.attachments.size,0);assert.equal(m.embeds[0].title,'Terminé');assert.equal(V.cachedFiles(h.session,m.id).length,0);
 });
 test('embedded payload leaves unrelated external media, the text and all buttons untouched',()=>{
 const external='https://cdn.discordapp.com/attachments/1/999/external.png?ex=3';const p={embeds:[{title:'Test',image:{url:external},thumbnail:{url:'attachment://fmk.jpg'}}],files:[pic],components:[{id:'vote'}],flags:64};
 const wire=V.embeddedPayload(p);assert.equal(wire.embeds[0].image.url,external);assert.equal(wire.embeds[0].thumbnail.url,'attachment://fmk.jpg');assert.deepEqual(wire.files,p.files);assert.deepEqual(wire.components,p.components);assert.equal(wire.flags,64);
 });

 test('a control-only update does not republish a panel merely because Discord omitted image metadata',async()=>{
 const h=harness();const m=await V.sendVisual(h.session,{embeds:[page],files:[pic]});const a=[...m.attachments.values()][0];delete m.embeds[0].image;
 assert.equal(V.verified(m,{embeds:[page]}),false);const updated=await V.editVisual(h.session,m,{components:[]},normalize);
 assert.equal(updated.attachments.get(a.id).name,pic.name);assert.equal(h.edits[0].files,undefined);assert.equal(h.edits[0].embeds,undefined);assert.equal(V.cachedEmbeds(h.session,updated)[0].image.url,'attachment://fmk.jpg');
 });
 test('persistent missing media never reuploads the same file on subsequent button or text refreshes',async()=>{
 const h=harness();h.dropAllMedia();let m=await V.sendVisual(h.session,{embeds:[page],files:[pic]});
 assert.equal(h.edits.length,0);const ids=[...m.attachments.keys()];
 for(let i=0;i<3;i++){m=await V.editVisual(h.session,m,{embeds:[{...page,footer:{text:'Vote '+i}}],files:[pic],attachments:[]},normalize);assert.deepEqual([...m.attachments.keys()],ids);}
 assert.equal(h.edits.filter(p=>p.files?.length).length,0);
 for(const p of [...h.sends,...h.edits])for(const e of p.embeds||[])if(e.image)assert.equal(e.image.url,'attachment://fmk.jpg');
 });
 test('private payload conversion fails before send on a missing Canvas upload',()=>{
 assert.throws(()=>V.embeddedPayload({embeds:[page],files:[],flags:64}),{code:'ARCADE_VISUAL_INVALID'});
 });


for(const game of ['vitrine','cavale','devine','undercover','classement','fmk']){
 test(game+' : événement Discord à t+5s ne pointe pas vers un upload supprimé',async()=>{
  const h=harness();h.session.game=game;
  const roster={name:'roster.png',attachment:Buffer.from('roster bytes')};
  const embeds=[page,{image:{url:'attachment://roster.png'}}];
  const send=h.session.channel.send;let initial,stored;
  // Discord POST returns incomplete media metadata, then asynchronously
  // resolves each original upload. A speculative reupload invalidates the
  // IDs captured by that job. Simulate the event deterministically at t+5s.
  h.session.channel.send=async p=>{
   stored=await send(p);initial=[...stored.attachments.values()];
   stored.embeds=stored.embeds.map(({image,...e})=>e);return stored;
  };
  let msg=await V.sendVisual(h.session,{embeds,files:[pic,roster]});
  assert.equal(h.edits.length,0);
  msg=await V.editVisual(h.session,msg,{components:[{id:'vote'}]},normalize);
  assert.equal(h.edits[0].embeds,undefined);
  assert.equal(h.edits[0].attachments,undefined);
  const event=h.messages.get(msg.id);
  event.embeds=embeds.map((e,i)=>({...e,image:event.attachments.has(initial[i].id)?{url:initial[i].url}:undefined}));
  assert(V.verified(event,{embeds,files:[pic,roster]}));
  assert.deepEqual([...event.attachments.keys()],initial.map(a=>a.id));
  const result=await V.editVisual(h.session,event,{embeds,files:[pic,roster],attachments:[],components:[{id:'join'}]},normalize);
  assert.equal(h.edits.at(-1).files,undefined);
  assert.equal(h.edits.at(-1).embeds,undefined);
  assert(V.verified(result,{embeds,files:[pic,roster]}));
 });
}
test('concurrent edits of an old message reference keep the most recent image ID',async()=>{
 const h=harness(),m=await V.sendVisual(h.session,{embeds:[page],files:[pic]});
 const edit=h.session.channel.messages.edit;
 let unblock,entered,active=0,maxActive=0;
 const enteredPromise=new Promise(r=>entered=r),block=new Promise(r=>unblock=r);
 h.session.channel.messages.edit=async(i,p)=>{
  active++;maxActive=Math.max(maxActive,active);
  try{if(p.files?.length){entered();await block;}return await edit(i,p);}finally{active--;}
 };
 const changed={...pic,attachment:Buffer.from('new image!!')};
 const first=V.editVisual(h.session,m,{embeds:[page],files:[changed],attachments:[]},normalize);
 await enteredPromise;
 const second=V.editVisual(h.session,m,{embeds:[{...page,footer:{text:'Vote'}}],attachments:[{id:[...m.attachments.keys()][0]}]},normalize);
 unblock();
 const [a,b]=await Promise.all([first,second]);
 assert.equal(maxActive,1);
 assert.deepEqual([...b.attachments.keys()],[...a.attachments.keys()]);
 assert(V.verified(b,{embeds:[page],files:[changed]}));
 assert.equal(b.embeds[0].footer.text,'Vote');
 assert.equal(h.edits.filter(p=>p.files?.length).length,1);
});

// Production trace IMG_0269: attachments:[], two resolved CDN image IDs,
// then the old engine mistakenly PATCHed missing-upload and deleted the panel.
function consumedHarness(){
 let next=1586173188386070608n,stored,posts=0,deletes=0;
 const edits=[];
 function apply(p){
  const uploads=new Map((p.files||[]).map(f=>[f.name,{id:String(next++),name:f.name,size:f.attachment.length}]));
  const listed=new Map(p.attachments===undefined?stored?.attachments||[]:[...stored?.attachments||[]].filter(([id])=>p.attachments.some(a=>String(a.id)===id)));
  const embeds=p.embeds===undefined?stored?.embeds||[]:p.embeds.map(e=>{
   const out={...e};
   for(const k of ['image','thumbnail']){
    const url=e[k]?.url;if(!url?.startsWith('attachment://'))continue;
    const name=url.slice(13),f=uploads.get(name)||[...listed.values()].find(a=>a.name===name);
    assert.ok(f,'attachment:// must resolve a real upload or a listed attachment');
    out[k]={url:'https://cdn.discordapp.com/attachments/1480756332373213275/'+f.id+'/'+encodeURIComponent(f.name)+'?ex=123'};
    uploads.delete(name);listed.delete(f.id);
   }
   return out;
  });
  for(const a of uploads.values())listed.set(a.id,a);
  stored={id:'1586173188893708381',channelId:'1480756332373213275',flags:4096,embeds,attachments:listed,components:p.components??stored?.components??[],delete:async()=>{deletes++;stored=null;}};
  return stored;
 }
 return {session:{channel:{send:async p=>{posts++;return apply(p)},messages:{edit:async(id,p)=>{edits.push(p);return apply(p)},fetch:async()=>stored}}},edits,counts:()=>({posts,deletes})};
}
for(const game of ['vitrine','cavale','devine','undercover','classement','fmk']){
 test(game+' : production Discord consumes embed uploads, not missing canvases',async()=>{
  const h=consumedHarness();h.session.game=game;
  const roster={name:'roster.png',attachment:Buffer.from('roster bytes')};
  const notes={name:'notes.txt',attachment:Buffer.from('notes')};
  const embeds=[{...page,title:'Lobby '+game},{image:{url:'attachment://roster.png'}}];
  let m=await V.sendVisual(h.session,{embeds,files:[pic,roster]});
  assert.equal(m.attachments.size,0);
  assert(V.verified(m,{embeds,files:[pic,roster]}));
  assert.deepEqual(h.counts(),{posts:1,deletes:0});assert.equal(h.edits.length,0);
  const urls=m.embeds.map(e=>e.image.url),files=V.cachedFiles(h.session,m.id);
  assert.equal(files.length,2);
  assert.deepEqual((await V.downloadFiles(m,files,embeds)).map(f=>f.attachment),[pic.attachment,roster.attachment]);
  m=await V.editVisual(h.session,m,{components:[]},normalize);
  assert.equal(h.edits.at(-1).embeds,undefined);
  m=await V.editVisual(h.session,m,{embeds,files:[pic,roster],attachments:[]},normalize);
  assert.equal(h.edits.at(-1).embeds,undefined);assert.equal(h.edits.at(-1).files,undefined);
  m=await V.editVisual(h.session,m,{embeds:[{...embeds[0],footer:{text:'Vote'}},embeds[1]]},normalize);
  assert.deepEqual(h.edits.at(-1).embeds.map(e=>e.image.url),urls);
  assert.equal(h.edits.at(-1).files,undefined);
  const newRoster={...roster,attachment:Buffer.from('new roster bytes')};
  m=await V.editVisual(h.session,m,{embeds,files:[pic,newRoster,notes],attachments:[]},normalize);
  assert.deepEqual(h.edits.at(-1).files.map(f=>f.name),['roster.png','notes.txt']);
  assert.equal(m.embeds[0].image.url,urls[0]);assert.notEqual(m.embeds[1].image.url,urls[1]);
  assert(V.verified(m,{embeds,files:[pic,newRoster,notes]}));
  assert.equal(m.attachments.size,1);
  assert.equal(h.counts().deletes,0);
 });
}
test('consumed evidence requires requested slot filename and the same Discord channel',()=>{
 const message={channelId:'123',attachments:new Map(),embeds:[{image:{url:'https://cdn.discordapp.com/attachments/456/789/fmk.jpg'}}]};
 assert.equal(V.verified(message,{embeds:[page],files:[pic]}),false);
 message.embeds[0].image.url='https://evil.example/attachments/123/789/fmk.jpg';
 assert.equal(V.verified(message,{embeds:[page],files:[pic]}),false);
 message.embeds[0].image.url='https://cdn.discordapp.com/attachments/123/789/other.jpg';
 assert.equal(V.verified(message,{embeds:[page],files:[pic]}),false);
 message.embeds[0].image.url='https://cdn.discordapp.com/attachments/123/789/fmk.jpg';
 assert.equal(V.verified(message,{embeds:[page],files:[pic]}),true);
 assert.equal(V.filesConfirmed(message,{embeds:[page],files:[pic,{name:'notes.txt',attachment:Buffer.from('notes')}]}),false);
});

test('partial lobby association is relinked in place without uploading either canvas again',async()=>{
 const h=harness(),files=[pic,{name:'roster.png',attachment:Buffer.from('roster')},{name:'notes.txt',attachment:Buffer.from('notes')}];
 const embeds=[{...page,title:'Inscriptions'},{image:{url:'attachment://roster.png'}}];
 const send=h.session.channel.send;
 h.session.channel.send=async p=>{const m=await send(p);delete m.embeds[0].image;return m;};
 const m=await V.sendVisual(h.session,{embeds,files,components:[{id:'join'}]});
 assert.equal(V.verified(m,{embeds,files}),false);
 const ids=[...m.attachments.keys()];
 const fixed=await V.reconcileAssociation(h.session,m,{});
 assert(V.verified(fixed,{embeds,files}));assert.deepEqual([...fixed.attachments.keys()],ids);
 assert.deepEqual(fixed.components,[{id:'join'}]);assert.equal(h.edits.length,1);assert.equal(h.edits[0].files,undefined);
 assert.equal(h.counts().sendCount,1);assert.equal(h.counts().deleted,0);
});
test('deferred repair does nothing if the original media has already resolved or the session ended',async()=>{
 const h=harness(),m=await V.sendVisual(h.session,{embeds:[page],files:[pic]});
 assert.equal((await V.reconcileAssociation(h.session,m,{})).id,m.id);
 assert.equal(h.edits.length,0);
 h.session.phase='closed';delete m.embeds[0].image;
 assert.equal(await V.reconcileAssociation(h.session,m,{}),null);assert.equal(h.edits.length,0);
});
test('a late stale consumed CDN ID cannot confirm or cache new image bytes',async()=>{
 const h=consumedHarness();const initial=await V.sendVisual(h.session,{embeds:[page],files:[pic]});
 const oldId=initial.embeds[0].image.url;
 const edit=h.session.channel.messages.edit;
 let calls=0;
 h.session.channel.messages.edit=async(id,p)=>{const updated=await edit(id,p);if(++calls===1)return {...updated,embeds:[{...updated.embeds[0],image:{url:oldId}}]};return updated;};
 const replacement={...pic,attachment:Buffer.from('different canvas bytes')};
 const updated=await V.editVisual(h.session,initial,{embeds:[page],files:[replacement],attachments:[]},normalize);
 assert.notEqual(updated.embeds[0].image.url,oldId);assert.equal(calls,1);
 const cached=V.cachedFiles(h.session,updated.id)[0];assert(cached.attachment.equals(replacement.attachment));assert.notEqual(cached.discordId,V.embeddedAsset(initial,{index:0,key:'image',name:pic.name}).id);
});
test('persistently obsolete consumed upload is not accepted as a successful replacement',async()=>{
 const h=consumedHarness();const m=await V.sendVisual(h.session,{embeds:[page],files:[pic]});
 h.session.channel.messages.edit=async()=>m;
 h.session.channel.messages.fetch=async()=>m;
 await assert.rejects(V.editVisual(h.session,m,{embeds:[page],files:[{...pic,attachment:Buffer.from('new')}],attachments:[]},normalize),{code:'ARCADE_VISUAL_INVALID'});
 assert(V.cachedFiles(h.session,m.id)[0].attachment.equals(pic.attachment));
});

test('partial consumed lobby upload is given time and only its missing canvas is repaired',async()=>{
 const h=consumedHarness(),roster={name:'roster.png',attachment:Buffer.from('roster')};
 const embeds=[page,{image:{url:'attachment://roster.png'}}],files=[pic,roster];
 const send=h.session.channel.send;
 h.session.channel.send=async p=>{const m=await send(p);delete m.embeds[0].image;return m;};
 const m=await V.sendVisual(h.session,{embeds,files,components:[{id:'join'}]});
 assert.equal(h.edits.length,0);assert.equal(V.verified(m,{embeds,files}),false);
 const existing=m.embeds[1].image.url;
 const fixed=await V.reconcileAssociation(h.session,m,{});
 assert(V.verified(fixed,{embeds,files}));assert.equal(fixed.embeds[1].image.url,existing);
 assert.deepEqual(h.edits[0].files.map(f=>f.name),[pic.name]);
 assert.deepEqual(fixed.components,[{id:'join'}]);assert.deepEqual(h.counts(),{posts:1,deletes:0});
});


test('embed refresh explicitly retains only intended standalone files, even when Discord hides consumed uploads',async()=>{
 const h=consumedHarness(),notes={name:'notes.txt',attachment:Buffer.from('notes')};
 let m=await V.sendVisual(h.session,{embeds:[page],files:[pic,notes]});
 const original=m.embeds[0].image.url,notesId=[...m.attachments.keys()][0];
 const edit=h.session.channel.messages.edit;
 h.session.channel.messages.edit=async(id,p)=>{
  const updated=await edit(id,p);
  // A PATCH without an explicit retention list can expose previously consumed files.
  if(p.embeds&&!Array.isArray(p.attachments)){const asset=V.embeddedAsset(updated,{index:0,key:'image',name:pic.name});updated.attachments.set(asset.id,{...asset,size:pic.attachment.length});}
  return updated;
 };
 for(let i=0;i<5;i++){
  m=await V.editVisual(h.session,m,{embeds:[{...page,footer:{text:'Vote '+i}}]},normalize);
  assert.deepEqual(h.edits.at(-1).attachments,[{id:notesId}]);
  assert.equal(m.embeds[0].image.url,original);
  assert.deepEqual([...m.attachments.keys()],[notesId]);
  assert.equal(h.edits.at(-1).files,undefined);
 }
});
test('a same-name orphan with a different upload ID is removed without replacing the consumed canvas',async()=>{
 const h=consumedHarness(),notes={name:'notes.txt',attachment:Buffer.from('notes')};
 let m=await V.sendVisual(h.session,{embeds:[page],files:[pic,notes]});
 const original=m.embeds[0].image.url,notesId=[...m.attachments.keys()][0];
 const old={id:'999',name:pic.name,size:pic.attachment.length,url:'https://cdn.discordapp.com/attachments/1480756332373213275/999/fmk.jpg'};
 m.attachments.set(old.id,old);
 assert.equal(V.verified(m,{embeds:[page],files:[pic,notes]}),false);
 m=await V.editVisual(h.session,m,{components:[]},normalize);
 assert.deepEqual([...m.attachments.keys()],[notesId]);
 assert.equal(m.embeds[0].image.url,original);
 assert.equal(h.edits.at(-1).files,undefined);
 assert(V.verified(m,{embeds:[page],files:[pic,notes]}));
 for(let i=0;i<3;i++){
  m=await V.editVisual(h.session,m,{embeds:[{...page,footer:{text:'Vote '+i}}],files:[pic,notes],attachments:[]},normalize);
  assert.equal(m.embeds[0].image.url,original);
  assert.equal(m.attachments.size,1);
 }
});

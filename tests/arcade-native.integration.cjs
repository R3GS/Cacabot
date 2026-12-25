'use strict';
// Deliberately separate from npm test: this suite requires the same native
// canvas and discord.js versions as production. No Discord token/network,
// no economic service, and no real player/card data are used.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createCanvas,loadImage}=require('canvas');
const {Client,MessagePayload,AttachmentBuilder}=require('discord.js');
const V=require('../arcade-visuals');
const {normalizeArcadeEdit}=require('../arcade-attachments');
const fixture=createCanvas(450,650),ctx=fixture.getContext('2d');
ctx.fillStyle='#ff2266';ctx.fillRect(0,0,450,650);
ctx.fillStyle='#1177ff';ctx.fillRect(120,120,200,290);
const cards=Array.from({length:20},(_,i)=>({id:'c'+(i+1),name:'Carte '+(i+1),baseName:'Carte '+(i+1),numCode:String(i+1),rarity:'Commune',category:i<10?'Personnages':'Items',setNumber:1}));
const t= require.resolve('../tcg.js');
require.cache[t]={id:t,filename:t,loaded:true,exports:{getPlayCards:()=>cards,getPlayCatalog:()=>cards,loadArcadeCardProxy:async()=>fixture,loadArcadeAssetProxy:async()=>null,readArcadeCardBuffer:async()=>fixture.toBuffer(),ensureArcadeProxies:async()=>{},renderPlayBinder:async()=>{throw Error('Unexpected binder access');},grantMinigameTcgPoints:async()=>{throw Error('Reward in render test');}}};
const {renderPlayCanvas315}=require('../play');
const client=new Client({intents:[]});
const channel={client:{user:{id:'123456789012345678',displayAvatarURL:()=>undefined}}};
async function serialize(payload){
 const wire=await MessagePayload.create({client},payload).resolveBody().resolveFiles();
 return wire;
}
function assertEmbeddedLayout(body,payload){
 const expected=V.requiredMedia(payload.embeds);
 assert.equal(body.embeds.length,payload.embeds.length,'Do not remove or merge the image-only embeds');
 assert.deepEqual(V.requiredMedia(body.embeds),expected,'Canvas must stay at the original embed index and media field');
 for(const file of payload.files.filter(f=>/\.(?:png|jpe?g)$/i.test(f.name)))assert.ok(expected.some(r=>r.name===file.name),'No unreferenced Canvas attachment (Discord would display it above the embeds)');
}
const views={
 vitrine:['lobby','pick','draft','rating','round','podium'],
 cavale:['lobby','zoom0','zoom2','zoom4','reveal','miss','podium'],
 devine:['lobby','secret','win','lose'],
 undercover:['lobby','intro','private','elimination','civil','undercover'],
 classement:['lobby','choice','present','victory','recap','individual'],
 fmk:['lobby','choice','private','present','round','final','podium']
};
for(const [game,list] of Object.entries(views))test(game+' – actual Canvas + actual discord.js multipart for all visual phases',async()=>{
 for(const view of list){
  const payload=await renderPlayCanvas315(channel,game,view);
  assert.ok(payload.files?.length,game+'/'+view+' returned no Canvas');
  if(view==='lobby')assert.equal(payload.files.length,2,'lobby banner + members');
  const images=payload.files.filter(f=>/\.(?:png|jpe?g)$/i.test(f.name));
  assert.ok(images.length,game+'/'+view);
  for(const file of images){
   assert.ok(Buffer.isBuffer(file.attachment)&&file.attachment.length>100,game+'/'+view+' invalid bytes');
   const img=await loadImage(file.attachment);
   assert.ok(img.width>=200&&img.height>=100,game+'/'+view+' invalid image geometry');
   const jpeg=/\.jpe?g$/i.test(file.name);
   assert.ok(jpeg?file.attachment[0]===0xff&&file.attachment[1]===0xd8:file.attachment.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])),game+'/'+view+' mismatched file extension');
  }
  const wire=await serialize(V.embeddedPayload(payload));
  assertEmbeddedLayout(wire.body,payload);
  if(view==='lobby'){
   assert.equal(wire.body.embeds.length,2,'two independent rich embeds, not a cropped attachment mosaic');
   assert.ok(wire.body.embeds[0].title&&wire.body.embeds[0].description,'text precedes the banner inside its rich embed');
   assert.equal(wire.body.embeds[0].image.url,'attachment://'+payload.files[0].name);
   assert.equal(wire.body.embeds[1].image.url,'attachment://'+payload.files[1].name);
  }
  assert.equal(wire.files.length,payload.files.length,game+'/'+view);
  for(let i=0;i<wire.files.length;i++){
   assert.equal(wire.files[i].name,payload.files[i].name);
   assert.deepEqual(wire.files[i].data,payload.files[i].attachment);
   assert.equal(String(wire.body.attachments[i].id),String(i));
  }
 }
});
test('real Discord serializer keeps embedded images on control refresh and retains only unchanged lobby image IDs',async()=>{
 const payload=await renderPlayCanvas315(channel,'cavale','lobby');
 let nextId=100,stored,wire;
 async function apply(data,previous){
  wire=await serialize(data);
  const old=previous?.attachments||new Map();
  const attachments=wire.body.attachments===undefined?new Map(old):new Map(wire.body.attachments.flatMap(a=>old.has(String(a.id))?[[String(a.id),old.get(String(a.id))]]:[]));
  for(const f of wire.files){const id=String(++nextId);attachments.set(id,{id,name:f.name,size:f.data.length,url:'https://cdn.discordapp.com/attachments/1/'+id+'/'+f.name+'?ex=123'});}
  const embeds=wire.body.embeds===undefined?previous?.embeds??[]:wire.body.embeds.map(e=>{const out={...e};for(const key of ['image','thumbnail'])if(out[key]?.url?.startsWith('attachment://')){const name=out[key].url.slice(13),f=[...attachments.values()].find(a=>a.name===name);assert.ok(f,'embed points to a missing upload: '+name);out[key]={url:f.url};}return out;});
  return {id:'123',embeds,components:wire.body.components??previous?.components??[],attachments};
 }
 const session={game:'cavale',channel:{send:async p=>stored=await apply(p),messages:{edit:async(id,p)=>stored=await apply(p,stored),fetch:async()=>stored}}};
 let m=await V.sendVisual(session,payload),ids=[...m.attachments.keys()];assertEmbeddedLayout(wire.body,payload);
 m=await V.editVisual(session,m,{components:[]},normalizeArcadeEdit);
 assert.deepEqual([...m.attachments.keys()],ids);assert.equal(wire.files.length,0);assert.equal(wire.body.embeds,undefined);
 m=await V.editVisual(session,m,{...payload,attachments:[]},normalizeArcadeEdit);
 assert.deepEqual([...m.attachments.keys()],ids);assert.equal(wire.files.length,0);assert.equal(wire.body.embeds,undefined);
 const revised=payload.embeds.map(e=>e.toJSON());revised[0].description+='\nVote actualisé';
 m=await V.editVisual(session,m,{embeds:revised},normalizeArcadeEdit);
 assert.deepEqual([...m.attachments.keys()],ids);assert.equal(wire.files.length,0);assertEmbeddedLayout(wire.body,{embeds:revised,files:payload.files});
 const fresh=createCanvas(1200,272);fresh.getContext('2d').fillRect(0,0,20,20);
 const changed=new AttachmentBuilder(fresh.toBuffer('image/png'),{name:payload.files[1].name});
 m=await V.editVisual(session,m,{...payload,attachments:[],files:[payload.files[0],changed]},normalizeArcadeEdit);
 assert.equal([...m.attachments.keys()][0],ids[0]);assert.notEqual([...m.attachments.keys()][1],ids[1]);assert.equal(wire.files.length,1);assertEmbeddedLayout(wire.body,payload);
});

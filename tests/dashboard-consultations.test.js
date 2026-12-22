'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const crypto=require('node:crypto'),model=require('../dashboard-consultations');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const channelId='123456789012345678',author='234567890123456789',messageId='345678901234567890';
function builder(){const o={};let p;p=new Proxy(o,{get(t,k){if(k in t)return t[k];return (...args)=>{t[String(k).replace(/^set/,'').toLowerCase()]=args[0];return p;};}});return p;}
const D={EmbedBuilder:builder,ActionRowBuilder:builder,ButtonBuilder:builder,ModalBuilder:builder,TextInputBuilder:builder,ButtonStyle:{Success:3,Primary:1,Secondary:2,Danger:4},TextInputStyle:{Paragraph:2},ChannelType:{GuildText:0,GuildAnnouncement:5,GuildForum:15,GuildMedia:16},PermissionFlagsBits:{ViewChannel:1,ReadMessageHistory:2,EmbedLinks:4,SendMessages:8}};
function fixtures(){
 const guild={id:model.guild,available:true,members:{me:{},cache:new Map()},roles:{everyone:{}}};
 const channels=new Map();let seq=0,publicSends=0,edits=0;
 function make(id){
  const messages=new Map();const c={id,guildId:model.guild,guild,type:0,isTextBased:()=>true,isThread:()=>false,permissionsFor:w=>({has:()=>w!==guild.roles.everyone}),messages:{fetch:async value=>typeof value==='object'?[...messages.values()]:messages.get(value)||Promise.reject(Object.assign(Error('missing'),{code:10008})),delete:async id=>messages.delete(id)},send:async payload=>{
   if(id!==model.inbox)publicSends++;
   const m={id:String(900000000000000000n+BigInt(++seq)),author:{id:'bot'},channelId:id,...payload,edit:async p=>{edits++;Object.assign(m,p);return m;}};messages.set(m.id,m);return m;
  }};channels.set(id,c);return c;
 }
 const publicChannel=make(channelId),inbox=make(model.inbox);
 const client={user:{id:'bot'},guilds:{cache:new Map([[model.guild,guild]])},channels:{fetch:async id=>channels.get(id)}};
 return {guild,client,publicChannel,inbox,make,counts:()=>({publicSends,edits})};
}
test('anonymous wire projection omits every tracking field and excludes other guilds',()=>{
 const a={id:'abcdef123456',guild:model.guild,title:'Titre',text:'Question',anon:true,open:true,single:false,channel:channelId,message:messageId,answers:[{id:messageId,key:'secret fingerprint',user:author,at:123456,text:'Réponse'}]};
 const s=model.amaSnapshot({a,b:{...a,guild:'other'}});
 assert.equal(s.length,1);assert.deepEqual(s[0].answers,[{text:'Réponse'}]);assert.doesNotMatch(JSON.stringify(s[0].answers),/secret|123456|author|user|key|at/);
 assert.deepEqual(model.amaSnapshot({a:{...a,anon:false}})[0].answers,[{text:'Réponse',author}]);
 const rev=model.amaRevision(a);a.answers.push({text:'new'});assert.equal(model.amaRevision(a),rev);a.open=false;assert.notEqual(model.amaRevision(a),rev);
});
test('AMA website creates anonymous draft then opens and closes one existing Discord publication',async()=>{
 const source=read('index.js'),start=source.indexOf('const ama315 = (() => {'),end=source.indexOf('\n})();',start)+6;
 const f=fixtures();let saves=0;
 const api=new Function('require','client','saveAll','dashboardConsultations','setInterval','demanderSauvegarde',source.slice(start,end)+';return ama315;')(name=>name==='discord.js'?D:require(name),f.client,async()=>{saves++;},model,()=>({unref(){}}),()=>{});
 const listId=crypto.randomUUID(),create={id:crypto.randomUUID(),listId,op:'ama:create',expected:null,data:{title:'Titre',text:'Texte',channel:channelId,single:true}};
 assert.equal(await api.dashboardAction(create),'success');assert.equal(await api.dashboardAction(create),'success');assert.equal(f.counts().publicSends,0);assert.equal(api.dashboardSnapshot()[0].anon,true);assert.equal(api.dashboardSnapshot()[0].state,'draft');
 const open={id:crypto.randomUUID(),listId,op:'ama:open',expected:api.dashboardSnapshot()[0].revision,data:{}};
 assert.equal(await api.dashboardAction(open),'success');assert.equal(await api.dashboardAction(open),'success');assert.equal(f.counts().publicSends,1);assert.equal(api.dashboardSnapshot()[0].state,'open');
 const stale={id:crypto.randomUUID(),listId,op:'ama:close',expected:open.expected,data:{}};assert.equal(await api.dashboardAction(stale),'conflict');
 assert.equal(await api.dashboardAction({...stale,expected:api.dashboardSnapshot()[0].revision}),'success');assert.equal(api.dashboardSnapshot()[0].state,'closed');assert.equal(f.counts().publicSends,1);assert.ok(saves>0);
});
test('suggestion dashboard action preserves votes, publishes multiline justification, and removes voting controls',async()=>{
 const f=fixtures(),channel=f.make('720079866199801937'),msg=await channel.send({});
 const module={exports:{}},source=read('suggestion.js');
 new Function('require','module',source)(name=>name==='discord.js'?D:name==='./avatars.js'?{serverAvatarURL:()=>null}:name==='./dashboard-consultations.js'?model:require(name),module);
 const api=module.exports,record={authorId:author,texte:'Une suggestion',statut:'en_attente',pour:[author],contre:[],channelId:channel.id};
 api.initSuggestionState({getSuggestionsData:()=>new Map([[msg.id,record]])});
 const j={id:crypto.randomUUID(),listId:msg.id,op:'suggestion:status',expected:model.suggestionRevision(record),data:{status:'refusee',reason:'Première ligne\nDeuxième ligne'}};
 let saved=0;assert.equal(await api.dashboardSuggestionAction(f.client,j,async()=>{saved++;}),'success');
 assert.equal(record.statut,'refusee');assert.deepEqual(record.pour,[author]);assert.equal(msg.components.length,1);assert.match(msg.embeds[0].description,/> Première ligne\n> Deuxième ligne/);
 assert.equal(await api.dashboardSuggestionAction(f.client,j,async()=>{saved++;}),'success');assert.equal(record.revision,1);assert.ok(saved>=2);
 assert.equal(await api.dashboardSuggestionAction(f.client,{...j,id:crypto.randomUUID()},async()=>{}),'conflict');
 assert.equal(model.validJob({...j,data:{status:'refusee',reason:''}}),false);
});

'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const recovery=require('../arcade-recovery'),visuals=require('../arcade-visuals');
const source=fs.readFileSync(require.resolve('../play.js'),'utf8');
test('force command responds during startup and active restart; never resets a healthy session',()=>{
 const active={phase:'game',resumeTimer315:'fmkPresent'};
 assert.equal(recovery.forceDecision({ready:false,active}),'starting');
 assert.equal(recovery.forceDecision({ready:true,restoreBusy:true,retrying:true,active,reset:true}),'restoring');
 assert.equal(recovery.forceDecision({ready:true,active,reset:true}),'active');
 assert.equal(recovery.forceDecision({ready:true,retrying:true,active}),'retry');
 assert.equal(recovery.forceDecision({ready:true,retrying:true,active,reset:true}),'reset');
 assert.equal(recovery.forceDecision({ready:true}),'launch');
});
test('stalled transition is distinguishable from a renderer still performing work',()=>{
 const active={phase:'game',transitionAt315:1,working315:true};
 assert.equal(recovery.forceDecision({ready:true,active,now:65000,reset:true}),'active');
 active.working315=false;
 assert.equal(recovery.forceDecision({ready:true,active,now:65000}),'stalled');
 assert.equal(recovery.forceDecision({ready:true,active,now:65000,reset:true}),'reset');
 assert(recovery.needsTransitionRecovery(active));
 active.resumeTimer315='fmkPresent';assert(!recovery.needsTransitionRecovery(active));
});
test('force command is dispatched before restart guard and restricted to Epsys',async()=>{
 const start=source.indexOf('async function handlePlayMessage('),end=source.indexOf('    if(/^!up$/i.test(trimmed)',start);
 const f=source.slice(start,end)+'return false;}';
 let called=0;
 const ctx={sessions:new Map(),retryRestoreChannels315:new Set(['channel']),arcadeShuttingDown315:false,handleArcadeForce315:async(m)=>{called++;return m.author.id==='owner';}};
 vm.createContext(ctx);vm.runInContext(f,ctx);
 assert.equal(await ctx.handlePlayMessage({content:'!tcgforce fmk',author:{id:'owner'},channelId:'channel'}),true);
 assert.equal(called,1);
 assert.equal(await ctx.handlePlayMessage({content:'!tcgforce fmk',author:{id:'other'},channelId:'channel'}),false);
 const command=source.slice(source.indexOf('async function handleArcadeForce315'),start);
 assert.match(command,/message\.author\.id!==PLAY_TEST_OWNER_ID/);
});
test('planned FMK recovery recognizes old and journaled message IDs, also missing view',()=>{
 const session={phase:'game',board:{id:'old'},state:{kind:'fmk',step:'presenting'}};
 assert(recovery.isCurrentFmkPanel(session,{id:'old'}));
 session.state.fmkPresentationView={message:{id:'new'}};
 assert(recovery.isCurrentFmkPanel(session,{id:'old',restoredId:'new'}));
 assert(!recovery.isCurrentFmkPanel(session,{id:'unrelated'}));
});
class Embed {
 constructor(){this.data={};}
 setColor(v){this.data.color=v;return this;}setTitle(v){this.data.title=v;return this;}setDescription(v){this.data.description=v;return this;}setFooter(v){this.data.footer=v;return this;}setImage(v){this.data.image={url:v};return this;}toJSON(){return this.data;}
}
function fmkHarness({renderFails=false,uploadFails=false}={}){
 let renders=0,sends=0,armed=[];
 const ctx={Buffer,EmbedBuilder:Embed,ArcadeVisuals:visuals,FMK_LABELS:['Fuck','Marry','Kill'],FMK_PRESENT_MS:300000,
 fmkQuote:v=>v,socialTag:(_,i)=>['Fuck','Marry','Kill'][i],escapeText:v=>v,playerRef:()=> 'Epsys',socialLines:()=> 'Fuck A\nMarry B\nKill C',cut:(v,n)=>v.slice(0,n),fmkFullReasonsAttachment:()=>({attachment:Buffer.from('reasons'),name:'justifications.txt'}),
 fmkPresenterCanvas:async()=>{renders++;if(renderFails)throw Error('renderer unavailable');return {image:Buffer.from('rendered'),archivedImage:Buffer.from('archived')};},
 fmkContinueComponents:()=>[{vote:true}],silent:p=>p,sendArcadeVisual:async(_,p)=>{sends++;if(uploadFails&&p.files.some(f=>f.name.endsWith('.jpg')))throw Object.assign(Error('missing confirmed'),{code:'ARCADE_VISUAL_INVALID'});return {id:'new',embeds:p.embeds.map(e=>e.toJSON()),attachments:new Map(p.files.map(f=>[f.name,{name:f.name,size:f.attachment.length}]))};},
 editPlayMessage:async(s,m,p)=>ctx.sendArcadeVisual(s,p),console:{warn(){}},archiveFmkPresentation:async()=>{},gameStep:()=>{},phaseTimer:(_,ms,fn,key)=>armed.push({ms,key}),
 session:null};
 const start=source.indexOf('function fmkTextView315('),end=source.indexOf('async function refreshFmkContinue(',start);
 const present=source.slice(source.indexOf('async function presentNext('),source.indexOf('function rankVoteButtons(',source.indexOf('async function presentNext(')));
 vm.createContext(ctx);vm.runInContext(source.slice(start,end)+present,ctx);
 const slot={reasons:['reason1','reason2','reason3']},session={phase:'game',state:{kind:'fmk',step:'presenting',presenter:'a',presenters:['a','b'],presentIndex:1,slots:new Map([['a',slot],['b',slot]])}};
 return {ctx,session,counts:()=>({renders,sends,armed})};
}
test('legacy FMK panel with no files is regenerated using the same presenter and index',async()=>{
 const h=fmkHarness();h.session.state.fmkPresentationView={message:{id:'old',missing315:true},page:new Embed(),files:[]};
 await h.ctx.restoreFmkPresentation315(h.session,'nonce');
 assert.equal(h.session.state.presentIndex,1);assert.equal(h.session.state.presenter,'a');assert.equal(h.session.board.id,'new');
 assert.equal(h.session.state.fmkPresentationView.files[0].name,'fmk-presentation-1.jpg');
 assert.equal(h.counts().renders,1);
});
test('renderer failure still publishes complete textual choices and arms the discussion timer',async()=>{
 const h=fmkHarness({renderFails:true});await h.ctx.presentNext(h.session);
 assert.equal(h.counts().renders,2);assert.equal(h.session.state.presenter,'b');
 assert.match(h.session.board.embeds[0].description,/Fuck A.*\nMarry B\nKill C/);
 assert.equal(h.counts().armed[0].key,'fmkPresent');assert.equal(h.counts().armed[0].ms,300000);
});
test('confirmed upload failure switches to playable text rather than cancelling timer',async()=>{
 const h=fmkHarness({uploadFails:true});await h.ctx.presentNext(h.session);
 assert.equal(h.counts().sends,2);assert(h.session.state.fmkPresentationView.fallback315);assert.equal(h.counts().armed[0].key,'fmkPresent');
});
test('an ambiguous network failure is not treated as an invalid image',async()=>{
 const h=fmkHarness();let calls=0;h.ctx.sendArcadeVisual=async()=>{calls++;throw Error('timeout');};
 await assert.rejects(h.ctx.presentNext(h.session),/timeout/);assert.equal(calls,1);assert.equal(h.counts().armed.length,0);
});
test('lobby retries with playable text after a genuine image failure, for launch and edit',async()=>{
 const calls=[];const ctx={lobbyPayload:(_,joined,textOnly)=>({embeds:[{textOnly,joined}],components:[{join:true}],...(!textOnly?{files:[{name:'lobby.png'}]}:{})}),lobbyVisual315:async(_,p)=>p,
 sendArcadeVisual:async(_,p)=>{calls.push(p);if(p.files)throw Object.assign(Error('no image'),{code:'ARCADE_VISUAL_INVALID'});return {id:'lobby',...p};},
 editPlayMessage:async(s,m,p)=>{const result=await ctx.sendArcadeVisual(s,p);return {...result,id:m.id};},console:{warn(){}}};
 vm.createContext(ctx);vm.runInContext(source.slice(source.indexOf('async function publishLobby315('),source.indexOf('async function openLobby(')),ctx);
 for(const message of [null,{id:'existing'}]){
  const m=await ctx.publishLobby315({},['player'],message);
  assert(m.embeds[0].textOnly);assert(m.components[0].join);assert.equal(m.id,message?.id||'lobby');
 }
 assert.equal(calls.length,4);
});
test('lobby Canvas export failure does not introduce a dangling image reference',async()=>{
 const ctx={Buffer,createCanvas:()=>({getContext:()=>({})}),cavaleArcadeBackground(){},drawGlassCard(){},cavaleText(){},loadAvatar(){},exportPng(){throw Error('canvas failure');},console:{warn(){}}};
 vm.createContext(ctx);vm.runInContext(source.slice(source.indexOf('async function lobbyVisual315('),source.indexOf('function lobbyPayload(')),ctx);
 const p={embeds:[{title:'rules'}],files:[]};
 await ctx.lobbyVisual315({players:new Map()},p);
 assert.equal(p.embeds.length,1);assert.equal(p.files.length,0);
});

test('FMK footer refresh changes only embed and controls; archive uploads the changed artwork',async()=>{
 const calls=[];class Attachment{constructor(attachment,{name,description}){Object.assign(this,{attachment,name,description});}}
 const ctx={EmbedBuilder:Embed,AttachmentBuilder:Attachment,gameColor:()=>1,fmkContinueComponents:()=>[{vote:true}],IGNORABLE_DISCORD_CODES:new Set(),console:{warn(){}},editPlayMessage:async(s,m,p)=>{calls.push(p);return m;}};
 vm.createContext(ctx);vm.runInContext(source.slice(source.indexOf('async function updateFmkPresentationFooter('),source.indexOf('async function archiveFmkPresentation(')),ctx);
 const art=Buffer.from('active'),archived=Buffer.from('archived'),view={page:new Embed(),message:{id:'fm'},files:[{name:'fmk.jpg',attachment:art},{name:'reasons.txt',attachment:Buffer.from('why')}],archivedImage:archived};const s={state:{fmkPresentationView:view}};
 await ctx.updateFmkPresentationFooter(s,'new countdown');assert.equal(calls[0].files,undefined);assert.equal(calls[0].attachments,undefined);assert.equal(view.files[0].attachment,art);
 await ctx.updateFmkPresentationFooter(s,'finished',true);assert.equal(calls[1].files[0].attachment,archived);assert.equal(view.files[0].attachment,archived);assert.equal(calls[1].components.length,0);
});

test('private Arcade test channels require same guild, hidden visibility and bot image permissions',()=>{
 const everyone={},me={},config={guildId:'guild',publicId:'public',testId:'testing'};
 const channel=(id,publicView=false,botAllowed=true,guildId='guild')=>({id,guildId,type:0,isTextBased:()=>true,guild:{roles:{everyone},members:{me}},permissionsFor:r=>({has:()=>r===everyone?publicView:botAllowed})});
 assert(recovery.testChannelAllowed(channel('testing',true),config));assert(recovery.testChannelAllowed(channel('private'),config));
 assert(!recovery.testChannelAllowed(channel('public'),config));assert(!recovery.testChannelAllowed(channel('other',true),config));assert(!recovery.testChannelAllowed(channel('private',false,false),config));assert(!recovery.testChannelAllowed(channel('private',false,true,'different'),config));
});
test('tcgforce launches zoom and FMK in private human mode without a reason, but no public mutation or duplicate session',async()=>{
 const calls=[],replies=[],audits=[],locks=new Set();let waiting;
 const ctx={REGAIA_GUILD_ID:'guild',PLAY_TEST_OWNER_ID:'owner',PLAY_CHANNEL_ID:'public',arcadeTestChannel315:c=>c.id==='private',playReady:true,arcadeShuttingDown315:false,restoreBusy315:false,retryRestoreChannels315:new Set(),launchingChannels315:locks,ArcadeRecovery:recovery,silent:p=>p,GUIDES:{cavale:['Zoom'],fmk:['FMK']},require:()=>({record:v=>audits.push(v)}),console,
 makeSessionUnlocked315:async(channel,options)=>{calls.push(options);return options;},openLobby:async()=>{},recoverSession:async()=>{}};
 vm.createContext(ctx);vm.runInContext(source.slice(source.indexOf('async function handleArcadeForce315('),source.indexOf('async function handlePlayMessage(')),ctx);
 const message=(id,owner='owner')=>({guild:{id:'guild'},author:{id:owner},channelId:id,channel:{id},reply:async p=>{replies.push(p.content);}});
 for(const game of ['zoom','fmk'])assert(await ctx.handleArcadeForce315(message('private'),[null,game],null));
 assert(calls.every(x=>!x.test&&x.forced&&x.botCount===0));assert(audits.every(x=>x.reason===''));
 assert(await ctx.handleArcadeForce315(message('public'),[null,'zoom'],null));assert.equal(calls.at(-1).test,false);assert.equal(calls.at(-1).forced,true);
 assert.equal(await ctx.handleArcadeForce315(message('private','other'),[null,'zoom'],null),false);
 assert(await ctx.handleArcadeForce315(message('other'),[null,'zoom'],null));assert.equal(calls.length,3);
 ctx.openLobby=()=>new Promise(resolve=>{waiting=resolve;});const pending=ctx.handleArcadeForce315(message('private'),[null,'fmk'],null);await Promise.resolve();await Promise.resolve();
 assert(locks.has('private'));await ctx.handleArcadeForce315(message('private'),[null,'zoom'],null);assert.equal(calls.length,4);waiting();await pending;assert(!locks.size);
});

for(const game of ['vitrine','cavale','devine','undercover','classement','fmk']){
 test(game+' : isolation des sessions, verrous et restauration',async()=>{
  const ctx={sessions:new Map(),launchingChannels315:new Set(),retryRestoreChannels315:new Set(),
   REGAIA_GUILD_ID:'guild',PLAY_CHANNEL_ID:'public',PLAY_TEST_OWNER_ID:'owner',GUIDES:{[game]:[]},
   arcadeTestChannel315:c=>c.id==='private',gameRoundCount:()=>8,TEST_NAMES:['A','B','C'],
   serverAvatarURL:()=>'',canvasDisplayName:()=> 'Owner',randomInt:()=>1};
  vm.createContext(ctx);
  for(const name of ['makeSession','makeSessionUnlocked315','arcadeSnapshotInvalid315','arcadeRewardsEnabled315']){
   const start=source.indexOf((name.startsWith('make')?'async ':'')+'function '+name+'(');
   vm.runInContext(source.slice(start,source.indexOf('\n}',start)+2),ctx);
  }
  const channel={id:'private',guildId:'guild',client:{user:{id:'bot'}},guild:{members:{cache:new Map([['owner',{user:{username:'Owner'}}]])}}};
  const real={host:'owner',game,forced:true},simulation={host:'owner',game,test:true,botCount:3};
  ctx.retryRestoreChannels315.add(channel.id);
  assert.equal(await ctx.makeSession(channel,simulation),null);
  ctx.retryRestoreChannels315.clear();
  await assert.rejects(ctx.makeSession(channel,{...real,botCount:3}));
  await assert.rejects(ctx.makeSession({...channel,id:'public'},simulation));
  const privateGame=await ctx.makeSession(channel,real);
  assert.equal(privateGame.players.size,1);
  assert.equal(privateGame.bots.size,0);
  assert.equal(privateGame.test,false);
  assert.equal(ctx.arcadeRewardsEnabled315(privateGame),false);
  assert.equal(await ctx.makeSession(channel,simulation),null);
  const publicGame=await ctx.makeSession({...channel,id:'public'},real);
  assert.equal(ctx.arcadeRewardsEnabled315(publicGame),true);
  assert.equal(publicGame.bots.size,0);
  privateGame.phase='closed';
  const sandbox=await ctx.makeSession(channel,simulation);
  assert.equal(sandbox.bots.size,3);
  assert.equal(ctx.arcadeRewardsEnabled315(sandbox),false);
  for(const session of [privateGame,publicGame,sandbox]){
   const data={...session};
   for(const k of ['players','people','pending','bots'])data[k]={__arcade315:'map',data:[...session[k]]};
   const validate=()=>ctx.arcadeSnapshotInvalid315({version:1,data},session.channel.id);
   assert.equal(validate(),null);
   if(session===privateGame){
    data.host='other';
    assert.equal(validate(),null);
    delete data.privateForceOwner315;
    assert.ok(validate());
    data.privateForceOwner315='owner';
    data.pending.data.push(['bot-0',{}]);
    assert.ok(validate());
   }
  }
 });
}

test('lobby threshold transitions refresh once and report that the panel is already updated',async()=>{
 const calls=[];const ctx={MIN_PLAYERS:{vitrine:2},Date,clearTimeout,phaseTimer:(s,ms)=>{s.deadline=Date.now()+ms;},updateLobby:async()=>calls.push('update'),lobbyCountdownDuration:()=>300000,armLobbyReminder(){},sendArcadeVisual:async()=>{},silent:x=>x,expiry:()=>''};
 vm.createContext(ctx);vm.runInContext(source.slice(source.indexOf('async function maybeStartLobbyCountdown('),source.indexOf('async function checkLobbyDeadline(')),ctx);
 const s={phase:'lobby',game:'vitrine',players:new Map([['a',{}]]),signupDeadline:Date.now()+600000,lobbyHardDeadline:Date.now()+1200000};
 assert.equal(await ctx.maybeStartLobbyCountdown(s),false);s.players.set('b',{});
 assert.equal(await ctx.maybeStartLobbyCountdown(s),true);assert.equal(calls.length,1);
 assert.equal(await ctx.maybeStartLobbyCountdown(s),false);s.players.delete('b');
 assert.equal(await ctx.maybeStartLobbyCountdown(s),true);assert.equal(calls.length,2);
});
test('public idle clears all live panel controls, not merely lobby and continue controls',async()=>{
 const edited=[];const ctx={isScheduledPublic:()=>true,publicWindowOpen:()=>true,clearTimeout,editPlayMessage:async(s,m,p)=>{edited.push([m.id,p.components.length]);},restoreSlowmode:async()=>{},publicCutoff:()=>Date.now()+60000,checkpointArcade315(){},sendArcadeVisual:async()=>({id:'idle'}),idlePayload315:()=>({}),phaseTimer(){},Date};
 vm.createContext(ctx);vm.runInContext(source.slice(source.indexOf('async function enterArcadeIdle315('),source.indexOf('async function closeSession(')),ctx);
 const m=id=>({id});const s={phase:'game',lobby:m('lobby'),board:m('board'),continueMessage:m('continue'),state:{statusMessage:m('status'),turnPromptMsg:m('turn'),fmkPresentationView:{message:m('board')},presentationMsgs:[{message:m('present')}]},players:new Map(),pending:new Map(),optedOut:new Set()};
 await ctx.enterArcadeIdle315(s);assert.deepEqual(edited.map(x=>x[0]).sort(),['board','continue','lobby','present','status','turn']);assert(edited.every(x=>x[1]===0));assert.equal(s.phase,'idle');
});

test('lobby reuses roster art across unchanged controls and renders only when a player changes',async()=>{
 let renders=0;
 class Attachment{constructor(attachment,options){Object.assign(this,{attachment},options);}}
 class E{constructor(){this.fields=[{name:'Participants',value:'Names'}];}setColor(){return this;}setImage(){return this;}spliceFields(...args){this.fields.splice(...args);return this;}}
 const ctx={Buffer,Date,createCanvas:()=>({getContext:()=>({}),width:1,height:1}),cavaleArcadeBackground(){},drawGlassCard(){},cavaleText(){},drawAvatar(){},loadAvatar:async()=>null,exportPng:()=>Buffer.from('render '+(++renders)),AttachmentBuilder:Attachment,EmbedBuilder:E,cut:(s,n)=>s.slice(0,n)};
 vm.createContext(ctx);vm.runInContext(source.slice(source.indexOf('async function renderLobbyVisual315('),source.indexOf('function lobbyPayload(')),ctx);
 const s={players:new Map([['a',{id:'a',name:'A'}]])};
 const build=()=>ctx.renderLobbyVisual315(s,{embeds:[new E()],files:[]});
 const a=await build(),b=await build();assert.equal(renders,1);assert(a.files[0].attachment.equals(b.files[0].attachment));assert.equal(a.embeds[0].fields[0].value,'Liste dans le visuel ci-dessous.');
 s.players.set('b',{id:'b',name:'B'});const c=await build();assert.equal(renders,2);assert(!c.files[0].attachment.equals(a.files[0].attachment));assert.equal(c.files[0].description,'Participants : A, B');
});

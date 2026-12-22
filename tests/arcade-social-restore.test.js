'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const recovery=require('../arcade-recovery'),visuals=require('../arcade-visuals');
const source=fs.readFileSync(require.resolve('../play.js'),'utf8');
class Embed{
 constructor(){this.data={};}
 setAuthor(v){this.data.author=v;return this;}setDescription(v){this.data.description=v;return this;}setFooter(v){this.data.footer=v;return this;}setImage(v){this.data.image={url:v};return this;}addFields(v){this.data.fields=[v];return this;}toJSON(){return this.data;}
}
class Attachment{constructor(b,{name}){this.attachment=b;this.name=name;}}
function harness({kind='fmk',failRender=false,failUpload=false}={}){
 const name=kind==='fmk'?'tirage.png':'tirage-commun.png';
 const cards=[{id:'one',name:'Carte une'},{id:'two',name:'Carte deux'},{id:'three',name:'Carte trois'}];
 const slot={cards,order:['two','one','three'],locked:true,reasons:['a','b','c']};
 const old={id:'old',embeds:[{image:{url:'attachment://'+name}}],components:[{id:'choose'}],attachments:new Map(),missing315:true};
 const session={phase:'game',game:kind,board:old,state:{kind,common:true,step:'socialChoices',members:['a'],slots:new Map([['a',slot]]),fmkRound:2,choiceDeadline:12345,statusMessage:kind==='classement'?old:null}};
 let renders=0,sends=0,edits=0,payload;
 const publish=async p=>{
  payload=p;
  if(failUpload&&p.files?.length)throw Object.assign(Error('Arcade : visuel introuvable ('+name+')'),{code:'ARCADE_VISUAL_INVALID'});
  visuals.assertComplete(p);
  return {id:'replacement',embeds:p.embeds.map(e=>e.toJSON()),attachments:new Map((p.files||[]).map(f=>[f.name,{id:f.name,name:f.name,size:f.attachment.length}])),components:p.components};
 };
 const ctx={restoredSocialChoiceSessions315:new WeakSet(),ArcadeRecovery:recovery,ArcadeVisuals:visuals,Buffer,AttachmentBuilder:Attachment,FMK_ROUNDS:3,SEP:'---',
  drawVoteCards:async c=>{renders++;assert.deepEqual(c.map(x=>x.id),cards.map(x=>x.id));if(failRender)throw Error('canvas');return Buffer.from('same draft');},
  embed:()=>new Embed(),gameColor:()=>0,escapeText:v=>v,expiry:v=>String(v),fmkChoiceProgress:()=>({name:'Choix',value:'1/1'}),isSlotReady:()=>true,playerRef:()=> 'a',progressBar:()=> '█',
  withLateJoin:(_,x)=>x,row:v=>v,gameButton:()=>({id:'choose'}),ButtonStyle:{Primary:1},silent:p=>p,
  sendArcadeVisual:async(_,p)=>{sends++;return publish(p);},editPlayMessage:async(_,m,p)=>{edits++;return publish(p);},replaceRestartRef315:()=>{},console:{warn(){}}
 };
 vm.createContext(ctx);
 const start=source.indexOf('async function socialChoiceArt315('),end=source.indexOf('async function startSocialChoices',start);
 vm.runInContext(source.slice(start,end),ctx);
 return {ctx,session,old,slot,name,counts:()=>({renders,sends,edits}),payload:()=>payload};
}
test('legacy restart panel containing tirage.png but missing files is rebuilt from the same three cards',async()=>{
 const h=harness();const panel={id:'old',embeds:h.old.embeds,components:h.old.components,files:[]};
 assert(recovery.isCurrentSocialChoicePanel(h.session,panel));
 const m=await h.ctx.restoreSocialChoices315(h.session,h.old,panel,'restart-nonce');
 assert.equal(m.id,'replacement');assert.equal(h.counts().renders,1);assert.equal(h.payload().nonce,'restart-nonce');
 assert.equal(h.payload().files[0].name,'tirage.png');assert.equal(h.session.state.fmkRound,2);assert.equal(h.session.state.choiceDeadline,12345);
 assert.deepEqual(h.slot.order,['two','one','three']);assert.equal(h.slot.locked,true);
});
test('existing Discord embed claiming tirage.png without the attachment is repaired, not considered valid',async()=>{
 const h=harness();delete h.old.missing315;
 await h.ctx.restoreSocialChoices315(h.session,h.old);
 assert.equal(h.counts().edits,1);assert.equal(h.payload().files[0].name,'tirage.png');
});
test('saved bytes are preferred to rerendering and missing/empty buffers are rejected',async()=>{
 const h=harness();h.session.state.fmkChoiceArt={name:h.name,attachment:Buffer.alloc(0)};
 const art=Buffer.from('prior canvas');
 await h.ctx.restoreSocialChoices315(h.session,h.old,{id:'old',files:[{name:h.name,data:art}]});
 assert.equal(h.counts().renders,0);assert.deepEqual(h.payload().files[0].attachment,art);
});
test('if Canvas fails the exact common cards remain visible and no orphan attachment is submitted',async()=>{
 const h=harness({failRender:true});await h.ctx.restoreSocialChoices315(h.session,h.old);
 assert.equal(h.counts().renders,2);assert.equal(h.payload().embeds[0].toJSON().image,undefined);
 assert.match(h.payload().embeds[0].toJSON().description,/Carte une • Carte deux • Carte trois/);
 assert.equal(h.session.state.socialChoiceFallback315,true);assert.equal(h.session.state.choiceDeadline,12345);
});
test('confirmed image transfer failure falls back to complete text instead of deadlocking restart',async()=>{
 const h=harness({failUpload:true});await h.ctx.restoreSocialChoices315(h.session,h.old);
 assert.equal(h.counts().sends,2);assert.equal(h.session.state.socialChoiceFallback315,true);
 assert.match(h.payload().embeds[0].toJSON().description,/Carte une/);
});
test('Classement has the same recovery with its own filename and aliases',async()=>{
 const h=harness({kind:'classement'});
 await h.ctx.restoreSocialChoices315(h.session,h.old,{id:'old',files:[]});
 assert.equal(h.payload().files[0].name,'tirage-commun.png');assert.equal(h.session.state.statusMessage,h.session.board);
});
test('planned restart handles the saved missing tirage before generic attachment validation',()=>{
 const start=source.indexOf('async function restoreRestartPanels315('),end=source.indexOf('async function fetchRestartMessage315',start);
 const f=source.slice(start,end);
 assert(f.indexOf('isCurrentSocialChoicePanel')<f.indexOf('const embeds=panel.embeds.map'));
 assert.match(f,/msg=await restoreSocialChoices315/);
 assert.match(f,/panel\.restoredId=msg\.id/);
 const restore=source.slice(source.indexOf('async function restoreArcade315('),source.indexOf('let restartCleanupBusy315'));
 assert.match(restore,/state\?\.step==='socialChoices'\)await restoreSocialChoices315/);
 assert.match(restore,/phaseTimer\(session,resumeMs,action,session\.resumeTimer315\)/);
});
test('actual planned-restart loop repairs missing tirage.png, journals the replacement and never replays broken payload',async()=>{
 const h=harness();
 const panel={id:'old',embeds:h.old.embeds,components:h.old.components,files:[]};
 h.session.runId='test';h.session.channel={id:'channel'};h.session.restart315={pausedAt:1,panels:[panel]};
 let writes=0;
 Object.assign(h.ctx,{createHash:require('node:crypto').createHash,fetchRestartMessage315:async()=>null,activeSnapshots315:{},encodeArcade315:s=>({board:s.board.id}),restartRefs315:s=>[[s,'board']],writeArcadeSnapshots315:()=>writes++});
 const start=source.indexOf('async function restoreRestartPanels315('),end=source.indexOf('async function fetchRestartMessage315',start);
 vm.runInContext(source.slice(start,end),h.ctx);
 await h.ctx.restoreRestartPanels315(h.session,0);
 assert.equal(panel.restoredId,'replacement');assert.equal(h.ctx.activeSnapshots315.channel.data.board,'replacement');assert.equal(writes,1);
 assert.equal(h.counts().sends,1);assert.equal(h.payload().files[0].name,'tirage.png');
});

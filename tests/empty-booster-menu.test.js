'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../tcg.js'),'utf8');
function extract(name){const start=source.search(new RegExp('^(?:async )?function '+name+'\\(', 'm'));assert.ok(start>=0,name);return source.slice(start,source.indexOf('\n}',start)+2);}
class Button {setCustomId(v){this.customId=v;return this;}setLabel(v){this.label=v;return this;}setEmoji(v){this.emoji=v;return this;}setStyle(v){this.style=v;return this;}setDisabled(v){this.disabled=v;return this;}}
class Row {constructor(){this.components=[];}addComponents(...v){this.components.push(...v);return this;}}
class Embed {setColor(){return this;}setAuthor(){return this;}setTitle(v){this.title=v;return this;}setDescription(){return this;}addFields(){return this;}setImage(){return this;}}
function setup(u,{notified=false,sandbox=false}={}){
 let renders=0;const next=1800000000000,member={id:'u',displayName:'Member',displayAvatarURL:()=>''};
 const ctx={ButtonBuilder:Button,ActionRowBuilder:Row,EmbedBuilder:Embed,ButtonStyle:{Primary:1,Secondary:2,Danger:4,Success:3},getOrCreateTcgUser:()=>u,getStoreData:()=>({notifs:notified?{u:{}}:{}}),getNextBoosterTimestamp:()=>next,getMaxFreeBoosters:()=>5,syncFreeBoosters:()=>{},festiveStock:n=>n||0,isSandboxId:()=>sandbox,getPlayableSets:()=>[{number:1},{number:2}],boosterSetChoiceCanvas315:async()=>{renders++;return 'canvas';},buildAccueilButton:()=>new Button(),buildCloseButton:()=>new Button()};
 vm.createContext(ctx);vm.runInContext(['getTotalAvailableBoosters','buildEmptyBoosterPayload','buildSetSelectionPayload','buildOpenPromptPayload'].map(extract).join('\n'),ctx);
 return {ctx,member,next,renders:()=>renders};
}
test('empty opening menus return only text, the live recharge timestamp and the existing notification control, without rendering',async()=>{
 for(const notified of [false,true]){
  const u={freeBoosters:0,inventory:{}},s=setup(u,{notified});
  for(const payload of [await s.ctx.buildSetSelectionPayload(s.member),await s.ctx.buildSetSelectionPayload(s.member,'five'),s.ctx.buildOpenPromptPayload(s.member,u)]){
   assert.match(payload.content,/Tu n'as actuellement aucun booster à ouvrir/);
   assert.ok(payload.content.includes(`<t:${s.next/1000}:R>`));
   assert.equal(payload.files.length,0);assert.equal(payload.embeds.length,0);assert.equal(payload.attachments.length,0);
   assert.equal(payload.components.length,1);assert.equal(payload.components[0].components.length,1);
   const b=payload.components[0].components[0];assert.equal(b.customId,'tcg:notif:menu:u:ephem');assert.equal(b.label,notified?'Notifications ✓':'Notifications');
  }
  assert.equal(s.renders(),0);
 }
});
test('every supported booster stock, including five-card and festive, preserves the existing set canvas',async()=>{
 for(const u of [{freeBoosters:1,inventory:{}},...['weeklyBooster','communityBooster','festiveBooster','masterBooster','booster','fiveCardBooster'].map(key=>({freeBoosters:0,inventory:{[key]:1}}))]){
  const s=setup(u),payload=await s.ctx.buildSetSelectionPayload(s.member,u.inventory.fiveCardBooster?'five':'normal');
  assert.equal(s.renders(),1);assert.equal(payload.files[0],'canvas');assert.equal(payload.embeds.length,1);assert.equal(payload.components.length,2);
  assert.ok(payload.components[0].components.every(b=>b.disabled===false));
 }
});
test('sandbox and admin canvas preview preserve their original rendering',async()=>{
 const u={freeBoosters:0,inventory:{}};
 const sandbox=setup(u,{sandbox:true});await sandbox.ctx.buildSetSelectionPayload(sandbox.member);assert.equal(sandbox.renders(),1);
 const real=setup(u);await real.ctx.buildSetSelectionPayload(real.member,'normal',u);assert.equal(real.renders(),1);
});

'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {PAUSE,RESUMED,shouldAnnounceRestart,isRestartNotice,cleanRestartNotices}=require('../arcade-restart-notices');
test('restart notices only during a real game',()=>{
 for(const phase of ['opening','lobby','idle','closed','continue'])assert.equal(shouldAnnounceRestart({phase}),false,phase);
 for(const phase of ['game','pick','rating','intermission'])assert.equal(shouldAnnounceRestart({phase}),true,phase);
 assert.equal(shouldAnnounceRestart({phase:'ballot',ballot:{resumeKind315:'public'}}),false);
 assert.equal(shouldAnnounceRestart({phase:'ballot',ballot:{resumeKind315:'stop'}}),true);
 assert.equal(shouldAnnounceRestart({phase:'game',test:true}),false);
});
test('only old bot restart notices are deleted, current and unrelated messages survive',async()=>{
 const deleted=[];const m=(id,content,author='bot')=>({id,content,author:{id:author},delete:async()=>deleted.push(id)});
 const messages=new Map([m('1',PAUSE),m('2',RESUMED),m('3',PAUSE,'member'),m('4','normal'),m('5','✅ **Mise à jour terminée !** La partie reprend <t:123:R> (5 secondes).')].map(x=>[x.id,x]));
 await cleanRestartNotices({messages:{fetch:async()=>messages}},'bot','2');
 assert.deepEqual(deleted,['1','5']);assert.equal(isRestartNotice(messages.get('3'),'bot'),false);
});

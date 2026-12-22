'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {snapshot,apply}=require('../dashboard-tools');
test('checklist mutations retain Discord metadata and reject concurrent changes',()=>{
 const lists=[{id:'cl1',title:'Liste',tasks:[{id:'t1',text:'Original',done:false,url:'https://discord.com/channels/123456789012345678/123456789012345678/123456789012345678',author:'Epsys'}]}];
 const action=(op,data,expected=snapshot(lists,[]).lists[0].revision)=>({id:'job1',listId:'cl1',op,expected,data});
 const old=action('toggle',{taskId:'t1',done:true});
 lists[0].tasks[0].text='Modifié dans Discord';
 assert.equal(apply(lists,old),'conflict');assert.equal(lists[0].tasks[0].done,false);
 assert.equal(apply(lists,action('edit',{taskId:'t1',text:'Modifié dans le site',priority:'haute',due:'2026-12-22',done:true})),'success');
 assert.equal(lists[0].tasks[0].author,'Epsys');assert.ok(lists[0].tasks[0].url);
 assert.equal(apply(lists,action('add',{taskId:'t2',text:'Nouvelle',priority:'normale',due:null,done:false})),'success');
 assert.equal(apply(lists,action('reorder',{order:['t2','t1']})),'success');
 assert.equal(apply(lists,action('reorder',{order:['t1','t1']})),'invalid');
 assert.deepEqual(lists[0].tasks.map(t=>t.id),['t2','t1']);
 assert.equal(apply(lists,action('archive',{archived:true})),'success');assert.equal(snapshot(lists,[]).lists[0].archived,true);
 assert.equal(apply(lists,action('remove',{taskId:'t2'})),'success');
});
test('create and delete, reject duplicates and malformed dates',()=>{
 const lists=[];const job={id:'j1',listId:'cl1',expected:null,op:'create',data:{title:'Nouvelle'}};
 assert.equal(apply(lists,job),'success');assert.equal(apply(lists,job),'conflict');
 const next={...job,expected:snapshot(lists,[]).lists[0].revision};
 assert.equal(apply(lists,{...next,op:'add',data:{taskId:'t1',text:'T',done:false,priority:'haute',due:'2026-02-31'}}),'invalid');
 assert.equal(apply(lists,{...next,op:'delete',data:{}}),'success');assert.equal(lists.length,0);
});
test('report projection preserves known history and emits only intended fields',()=>{
 const s=snapshot([],[{id:'123',content:'bug',author:'Epsys',authorId:'private',discordResolved:true,timestamp:123}]);
 assert.equal(s.bugs[0].discordResolved,true);assert.equal(s.bugs[0].timestamp,123);assert.equal('authorId' in s.bugs[0],false);
});
test('tools transport retries the receipt without executing the job twice',async()=>{
 const {startDashboardSync}=require('../dashboard-sync');
 let at=100000,tick,executed=0,attempt=0,receipts=[];
 const job={id:'j1'},client={isReady:()=>true,guilds:{cache:new Map()},ws:{ping:1}};
 const stop=startDashboardSync({client,env:{CACABOT_SYNC_URL:'https://test.example/v1/snapshot',CACABOT_SYNC_SECRET:'x'.repeat(48)},now:()=>at,logger:{},setIntervalImpl:fn=>{tick=fn;return{};},clearIntervalImpl:()=>{},getToolsData:()=>({lists:[],bugs:[]}),executeToolsAction:async()=>{executed++;return{id:'j1',state:'success'};},fetchImpl:async(url,opts)=>{
  if(!url.endsWith('/v1/tools'))return {status:204};
  attempt++;receipts.push(JSON.parse(opts.body).receipt);
  if(attempt===1)return {ok:true,json:async()=>({job})};
  if(attempt===2)throw Error('offline');
  return {ok:true,json:async()=>({job:null})};
 }});
 const flush=()=>new Promise(r=>setImmediate(r));
 await flush();at+=30000;tick();await flush();at+=30000;tick();await flush();stop();
 assert.equal(executed,1);assert.deepEqual(receipts,[null,{id:'j1',state:'success'},{id:'j1',state:'success'}]);
});
test('invalid optional community projection falls back to personal tools and retries a deferred action',async()=>{
 const {startDashboardSync}=require('../dashboard-sync');
 let at=100000,tick,attempt=0,executed=0,posted=[];
 const client={isReady:()=>true,guilds:{cache:new Map()},ws:{ping:1}};
 const stop=startDashboardSync({client,env:{CACABOT_SYNC_URL:'https://test.example/v1/snapshot',CACABOT_SYNC_SECRET:'x'.repeat(48)},now:()=>at,logger:{},setIntervalImpl:fn=>{tick=fn;return{};},clearIntervalImpl:()=>{},getToolsData:()=>({lists:[],bugs:[],consultations:{amas:[]}}),executeToolsAction:async()=>{executed++;throw Error('Discord unavailable');},fetchImpl:async(url,opts)=>{
  if(!url.endsWith('/v1/tools'))return {status:204};
  attempt++;posted.push(JSON.parse(opts.body));if(attempt===1)return {ok:false,status:400};
  return {ok:true,json:async()=>({job:{id:'j1'}})};
 }});
 const flush=()=>new Promise(r=>setImmediate(r));await flush();at+=30000;tick();await flush();stop();
 assert.equal(executed,1);assert.equal('consultations' in posted[0],true);assert.equal('consultations' in posted[1],false);assert.equal(posted.length,3);
});
test('community success waits for a valid projection and does not execute twice',async()=>{
 const {startDashboardSync}=require('../dashboard-sync');
 let at=100000,tick,executed=0,attempt=0,posts=[];
 const job={id:'j2',op:'ama:close'},client={isReady:()=>true,guilds:{cache:new Map()},ws:{ping:1}};
 const stop=startDashboardSync({client,env:{CACABOT_SYNC_URL:'https://test.example/v1/snapshot',CACABOT_SYNC_SECRET:'x'.repeat(48)},now:()=>at,logger:{},setIntervalImpl:fn=>{tick=fn;return{};},clearIntervalImpl:()=>{},getToolsData:()=>({lists:[],bugs:[],consultations:{amas:[]}}),executeToolsAction:async()=>{executed++;return{id:'j2',state:'success'};},fetchImpl:async(url,opts)=>{
  if(!url.endsWith('/v1/tools'))return {status:204};
  posts.push(JSON.parse(opts.body));attempt++;if(attempt===2)return {ok:false,status:400};
  return {ok:true,json:async()=>({job:attempt<4?job:null})};
 }});
 const flush=()=>new Promise(r=>setImmediate(r));await flush();at+=30000;tick();await flush();at+=30000;tick();await flush();stop();
 assert.equal(executed,1);assert.equal(posts[2].receipt,null);assert.equal(posts[2].consultations,undefined);assert.equal(posts[3].receipt.state,'success');
});
test('large bug archive rotates without starving recent reports',()=>{
 const {bugWindow}=require('../dashboard-sync');
 const bugs=Array.from({length:350},(_,i)=>({id:String(i),timestamp:i,content:'é'.repeat(2000)}));
 let cursor=0;const seen=new Set();
 for(let n=0;n<12;n++){const window=bugWindow(bugs,cursor);cursor=window.next;assert.ok(Buffer.byteLength(JSON.stringify(window.bugs))<=240000);assert.ok(window.bugs.some(b=>b.id==='349'));window.bugs.forEach(b=>seen.add(b.id));}
 assert.equal(seen.size,bugs.length);
});
test('large consultation packet is sent intact to upgraded Sync',async()=>{
 const {startDashboardSync}=require('../dashboard-sync');
 const consultations={amas:[{answers:Array.from({length:1000},()=>({text:'é'.repeat(1600)}))}],suggestions:[],channels:[]};
 const client={isReady:()=>true,guilds:{cache:new Map()},ws:{ping:1}};let posted;
 const stop=startDashboardSync({client,env:{CACABOT_SYNC_URL:'https://test.example/v1/snapshot',CACABOT_SYNC_SECRET:'x'.repeat(48)},logger:{},setIntervalImpl:()=>({}),clearIntervalImpl:()=>{},getToolsData:()=>({lists:[],bugs:[],consultations}),executeToolsAction:async()=>null,fetchImpl:async(url,opts)=>{
  if(!url.endsWith('/v1/tools'))return {status:204};
  posted=opts.body;return {ok:true,json:async()=>({job:null})};
 }});
 await new Promise(r=>setImmediate(r));stop();
 assert.ok(Buffer.byteLength(posted)>2000000);assert.deepEqual(JSON.parse(posted).consultations,consultations);
});
test('unchanged large archive is throttled but new questions send immediately',async()=>{
 const {startDashboardSync}=require('../dashboard-sync');
 let at=100000,tick;const posts=[],consultations={amas:[{answers:Array.from({length:600},()=>({text:'é'.repeat(1600)}))}],suggestions:[],channels:[]};
 const client={isReady:()=>true,guilds:{cache:new Map()},ws:{ping:1}};
 const stop=startDashboardSync({client,env:{CACABOT_SYNC_URL:'https://test.example/v1/snapshot',CACABOT_SYNC_SECRET:'x'.repeat(48)},now:()=>at,logger:{},setIntervalImpl:fn=>{tick=fn;return{};},clearIntervalImpl:()=>{},getToolsData:()=>({lists:[],bugs:[],consultations}),executeToolsAction:async()=>null,fetchImpl:async(url,opts)=>{
  if(!url.endsWith('/v1/tools'))return {status:204};
  posts.push(JSON.parse(opts.body));return {ok:true,json:async()=>({job:null})};
 }});
 const flush=()=>new Promise(r=>setImmediate(r));await flush();at+=30000;tick();await flush();consultations.amas[0].answers.push({text:'new'});at+=30000;tick();await flush();stop();
 assert.ok(posts[0].consultations);assert.equal(posts[1].consultations,undefined);assert.equal(posts[2].consultations.amas[0].answers.at(-1).text,'new');
});

const test=require('node:test');
const assert=require('node:assert/strict');
const {GUILD_ID,restoreCommunity,recordCommunityMessage,buildCommunitySnapshot}=require('../dashboard-community.js');
const {startDashboardSync}=require('../dashboard-sync.js');
const a='123456789012345678',b='223456789012345678',u='323456789012345678',s='423456789012345678';
const now=Date.parse('2026-12-19T13:00:00Z');
const guild=()=>({id:GUILD_ID,available:true,channels:{cache:new Map([[a,{id:a,type:0,name:'discussion'}],[b,{id:b,type:2,name:'vocal'}]])},members:{cache:new Map([[u,{displayName:'Test'}]])},voiceStates:{cache:new Map([[u,{channelId:b,member:{user:{bot:false}}}],['bot',{channelId:b,member:{user:{bot:true}}}]])}});
test('isolated message counting, thread grouping and voice estimates',()=>{
 const state=restoreCommunity(null,now);
 for(const msg of [
  {guildId:GUILD_ID,channelId:a,author:{bot:false},content:'private message'},
  {guildId:GUILD_ID,channelId:a,author:{bot:true}},
  {guildId:GUILD_ID,channelId:b,author:{bot:false},channel:{isThread:()=>true,parentId:a}},
  {guildId:'other',channelId:a,author:{bot:false}},
  {guildId:GUILD_ID,channelId:a,author:{bot:true},webhookId:u}
 ])recordCommunityMessage(state,msg,now);
 const suggestions=new Map([[s,{authorId:u,texte:'Test suggestion',statut:'etude',pour:[u],contre:[],channelId:a,justification:'Raison',private:'never'}]]);
 const first=buildCommunitySnapshot(state,guild(),suggestions,null,now);
 const second=buildCommunitySnapshot(state,guild(),suggestions,first.sample,now+60000);
 assert.deepEqual(second.data.channels[0].days,[[2,1,0]]);
 assert.deepEqual(second.data.channels[1].days,[[0,0,60]]);
 assert.equal(second.data.channels[1].online,1);
 assert.equal(second.data.suggestions[0].yes,1);
 assert.equal(second.data.suggestions[0].author,'Test');
 assert.ok(!JSON.stringify(second.data).includes('private'));
 assert.ok(!JSON.stringify(second.data).includes('never'));
 const third=buildCommunitySnapshot(state,guild(),suggestions,second.sample,now+300000);
 assert.equal(third.data.channels[1].days[0][2],60);
 assert.deepEqual(restoreCommunity(JSON.parse(JSON.stringify(state)),now+300000),state);
 assert.equal(buildCommunitySnapshot(state,{...guild(),id:'other'},suggestions,null,now),null);
});
test('retention trims old data; malformed counters are normalized',()=>{
 const state=restoreCommunity({since:now-86400000,days:{'2026-12-01':{[a]:[1,2,3]},'2026-12-18':{[a]:[1,-1,Infinity],bad:[1,2,3]}}},now);
 assert.deepEqual(state.days,{'2026-12-18':{[a]:[1,0,0]}});
});
test('community transport is independent, authenticated and limited to one-minute cadence',async()=>{
 let tick,at=now,calls=[];
 const key='local-secret-'.repeat(4);
 const stop=startDashboardSync({client:{isReady:()=>true,guilds:{cache:new Map()},ws:{ping:1}},isOperational:()=>true,getCommunityData:()=>({since:now,dates:[],channels:[],suggestions:[],channelTotal:0,suggestionTotal:0}),now:()=>at,
  env:{CACABOT_SYNC_URL:'https://example.test/v1/snapshot',CACABOT_SYNC_SECRET:key},logger:{},setIntervalImpl:fn=>{tick=fn;return{}},clearIntervalImpl:()=>{},
  fetchImpl:async(url,opts)=>{if(url.endsWith('/community')){calls.push(JSON.parse(opts.body));assert.equal(opts.headers.authorization,'Bearer '+key);assert.equal(opts.redirect,'error');}return{status:204};}});
 const flush=()=>new Promise(r=>setImmediate(r));await flush();
 assert.equal(calls.length,1);at+=59999;tick();await flush();assert.equal(calls.length,1);
 at++;tick();await flush();assert.equal(calls.length,2);stop();assert.equal(calls[1].observedAt,at);
});


test('community publication survives unavailable or unconfirmed game plans without exposing answers',async()=>{
 const {attachCommunityGames}=require('../dashboard-community.js');
 const data={channels:[],suggestions:[],dates:[]};
 assert.deepEqual(await attachCommunityGames(data,async()=>{throw Error('save failed');}),data);
 assert.deepEqual(await attachCommunityGames(data,async()=>null),data);
 const games={motus:{state:'next',answers:['BANANE']},pendu:{state:'unknown',answers:[]},rebus:{state:'unknown',answers:[]}};
 assert.deepEqual(await attachCommunityGames(data,async()=>games),{...data,games});
});

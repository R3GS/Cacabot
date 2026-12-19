const {test}=require('node:test');
const assert=require('node:assert/strict');
const {startDashboardSync}=require('../dashboard-sync.js');
test('refresh after reporting a write, including a throttled first upload',async()=>{
 let time=1800000000000,run,points=1,writes=0;
 const id='123456789012345678',log=[];
 const guild={memberCount:1,members:{cache:new Map([[id,{id,user:{username:'test'}}]])}};
 const stop=startDashboardSync({
  client:{isReady:()=>true,ws:{ping:1},guilds:{cache:new Map([['720057528351850547',guild]])}},
  env:{CACABOT_SYNC_URL:'https://example.test/v1/snapshot',CACABOT_SYNC_SECRET:'a'.repeat(48)},
  setIntervalImpl:f=>{run=f;return 1},clearIntervalImpl:()=>{},now:()=>time,
  getMembersData:()=>({tcg:{[id]:{points}}}),
  executeAction:async()=>{writes++;points=9;return {state:'success',result:'saved'}},
  fetchImpl:async(url,{body})=>{
   if(url.endsWith('/claim')&&!writes)return Response.json({id:'10000000-0000-4000-8000-000000000001',expiresAt:time+60000});
   if(url.endsWith('/result'))log.push('result');
   if(url.endsWith('/members')){
    log.push(JSON.parse(body).members[0].points);
    if(log.length===2)return new Response(null,{status:409});
   }
   return new Response(null,{status:204});
  }
 });
 await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(log,['result',9]);
 time+=60001;await run();stop();
 assert.deepEqual(log,['result',9,9]);assert.equal(writes,1);
});

'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildSnapshot, readConfig, startDashboardSync } = require('../dashboard-sync');
const key = 'x'.repeat(48);
const env = { CACABOT_SYNC_URL: 'https://test.example/v1/snapshot', CACABOT_SYNC_SECRET:key };
const mockClient = {
    isReady: () => true,
    guilds: { cache: new Map([['720057528351850547',{memberCount:123,available:true}],['123',{memberCount:999}]]) },
    ws: { ping: 47.8 }
};
const flush=()=>new Promise(resolve=>setImmediate(resolve));
test('snapshot restricts data to Regaia and handles not-ready',()=>{
    assert.deepEqual(buildSnapshot(mockClient,true,1000,51.9),{version:1,observedAt:1000,ready:true,members:123,pingMs:48,uptimeSeconds:51});
    assert.deepEqual(buildSnapshot(mockClient,false,1000,51.9),{version:1,observedAt:1000,ready:false,members:null,pingMs:null,uptimeSeconds:51});
});
test('configuration is opt-in and rejects insecure endpoints',()=>{
    assert.equal(readConfig({}),null);
    assert.throws(()=>readConfig({...env,CACABOT_SYNC_URL:'http://test.example/v1/snapshot'}));
    assert.throws(()=>readConfig({...env,CACABOT_SYNC_URL:'https://test.example/v1/snapshot?key=x'}));
    assert.throws(()=>readConfig({...env,CACABOT_SYNC_SECRET:'short'}));
    assert.equal(readConfig(env).secret,key);
});
test('no overlap, no redirects, cancellation on shutdown',async()=>{
    let tick,signal,calls=0,cleared=false,resolveFetch,at=1000;
    const stop=startDashboardSync({client:mockClient,env,logger:{},now:()=>at,uptime:()=>10,
        setIntervalImpl:(fn,delay)=>{tick=fn;assert.equal(delay,30000);return {};},
        clearIntervalImpl:()=>{cleared=true;},
        fetchImpl:(url,opts)=>{
            calls++;signal=opts.signal;
            assert.equal(url,env.CACABOT_SYNC_URL);assert.equal(opts.redirect,'error');
            assert.equal(opts.headers.authorization,'Bearer '+key);
            assert.equal(JSON.parse(opts.body).members,123);
            return new Promise(resolve=>{resolveFetch=resolve;});
        }});
    await flush();at+=30000;tick();tick();assert.equal(calls,1);
    await flush();
    resolveFetch({status:204});await flush();
    at+=29999;tick();await flush();assert.equal(calls,1);
    at++;tick();assert.equal(calls,2);
    stop();assert.equal(signal.aborted,true);assert.equal(cleared,true);
    resolveFetch({status:204});await flush();tick();assert.equal(calls,2);
});
test('errors are isolated and logs do not disclose the secret',async()=>{
    let tick;let count=0,at=1000;const logs=[];
    const stop=startDashboardSync({client:mockClient,env,logger:{warn:s=>logs.push(s)},now:()=>at,
        setIntervalImpl:(fn)=>{tick=fn;return {};},clearIntervalImpl:()=>{},
        fetchImpl:async()=>{count++;throw Error(key);}});
    await flush();at+=29999;tick();await flush();assert.equal(count,1);
    at++;tick();await flush();
    assert.equal(count,2);assert.equal(logs.length,1);assert.ok(!logs[0].includes(key));stop();
});
test('missing variables never start a timer or fetch',()=>{
    const stop=startDashboardSync({client:mockClient,env:{},setIntervalImpl:()=>{throw Error('timer')},fetchImpl:()=>{throw Error('fetch')}});
    assert.doesNotThrow(stop);
});

test('configuration diagnostics identify the variable without leaking its contents',()=>{
    for(const [vars,expected] of [
        [{CACABOT_SYNC_SECRET:key},/CACABOT_SYNC_URL absente/],
        [{CACABOT_SYNC_URL:env.CACABOT_SYNC_URL},/CACABOT_SYNC_SECRET absente/],
        [{...env,CACABOT_SYNC_SECRET:'short'},/trop courte/],
        [{...env,CACABOT_SYNC_SECRET:key+' '},/espace/],
        [{...env,CACABOT_SYNC_URL:'https://test.example'},/se terminer par/],
        [{...env,CACABOT_SYNC_URL:'not-a-url'},/mal formée/]
    ]){
        const logs=[];
        startDashboardSync({client:mockClient,env:vars,logger:{warn:s=>logs.push(s)},setIntervalImpl:()=>{throw Error('timer')},fetchImpl:()=>{throw Error('fetch')}});
        assert.equal(logs.length,1);assert.match(logs[0],expected);
        assert.ok(!logs[0].includes(key));
        assert.ok(!logs[0].includes('not-a-url'));
    }
});

test('member snapshot is whitelisted, scoped to Regaia and marks incomplete cache',()=>{
    const {buildMembersSnapshot}=require('../dashboard-sync');
    const id='123456789012345678',now=Date.now();
    const member={id,user:{username:'test',bot:false,private:'never'},displayName:'Test',joinedTimestamp:now-1000,displayAvatarURL:()=> 'https://cdn.discordapp.com/avatars/'+id+'/abc.webp?size=64'};
    const client={...mockClient,guilds:{cache:new Map([['720057528351850547',{memberCount:2,available:true,members:{cache:new Map([[id,member]])}}],['999',{memberCount:1}]])}};
    const data={messages:{[id]:12},today:{[id]:2},tcg:{[id]:{points:3,gems:5,cards:{a:2,zero:0},private:'never'}},battle:{[id]:{niveau:4}},motus:{[id]:{victoires:1}}};
    const payload=buildMembersSnapshot(client,data,now);
    assert.equal(payload.complete,false);assert.equal(payload.total,2);assert.equal(payload.members.length,1);
    assert.deepEqual(payload.members[0],{id,displayName:'Test',username:'test',bot:false,joinedAt:now-1000,avatar:'https://cdn.discordapp.com/avatars/'+id+'/abc.webp?size=64',messages:12,today:2,points:3,gems:5,cards:1,motus:1,rebus:null,pendu:null,bpLevel:4,inventory:null,timeoutUntil:0,canTimeout:false});
    assert.ok(!JSON.stringify(payload).includes('never'));
    const invalidCards=buildMembersSnapshot(client,{tcg:{[id]:{cards:{a:2,b:-1}}}},now).members[0];
    assert.equal(invalidCards.cards,null);
    assert.equal(buildMembersSnapshot(client,{tcg:{[id]:{cards:{a:0}}}},now).members[0].cards,0);
    const sparse=buildMembersSnapshot(client,{messages:{},today:{},motus:{},rebus:{[id]:{victoires:0}},pendu:{[id]:{}}},now).members[0];
    assert.deepEqual([sparse.messages,sparse.today,sparse.motus,sparse.rebus,sparse.pendu],[0,0,0,0,null]);
    const missing=buildMembersSnapshot(client,{messages:{[id]:null},motus:null},now).members[0];
    assert.deepEqual([missing.messages,missing.today,missing.motus],[null,null,null]);
    assert.equal(buildMembersSnapshot(client,null,now),null);
    member.displayAvatarURL=()=> 'https://evil.example/x';
    assert.equal(buildMembersSnapshot(client,data,now).members[0].avatar,null);
});
test('member transmission runs only when ready, no more than every five minutes',async()=>{
    let tick,at=100000, data=null;const urls=[];
    const id='123456789012345678';
    const member={id,user:{username:'test',bot:false},displayName:'Test'};
    const client={...mockClient,guilds:{cache:new Map([['720057528351850547',{memberCount:1,available:true,members:{cache:new Map([[id,member]])}}]])}};
    const stop=startDashboardSync({client,env,logger:{},now:()=>at,getMembersData:()=>data,
        setIntervalImpl:fn=>{tick=fn;return {};},clearIntervalImpl:()=>{},
        fetchImpl:async(url,opts)=>{urls.push(url);assert.equal(opts.redirect,'error');if(url.endsWith('/members'))assert.equal(JSON.parse(opts.body).members.length,1);return {status:204};}});
    await flush();assert.equal(urls.filter(u=>u.endsWith('/members')).length,0);
    data={};tick();await flush();assert.equal(urls.filter(u=>u.endsWith('/members')).length,1);
    at+=299999;tick();await flush();assert.equal(urls.filter(u=>u.endsWith('/members')).length,1);
    at++;tick();await flush();assert.equal(urls.filter(u=>u.endsWith('/members')).length,2);stop();
});


test('announcements recheck readiness and do not resend when reporting fails',async()=>{
    for(const mode of ['report-failure','lost-readiness','expired','no-permission']){
        let tick,at=100000,operational=true,claims=0;
        const sends=[],reports=[];
        const channelId='123456789012345678',id='12345678-1234-4234-8234-123456789abc';
        const channel={type:0,permissionsFor:()=>({has:()=>mode!=='no-permission'}),send:async payload=>sends.push(payload)};
        const client={...mockClient,guilds:{cache:new Map([['720057528351850547',{available:true,memberCount:1,members:{me:{}},channels:{cache:new Map([[channelId,channel]])}}]])}};
        const stop=startDashboardSync({client,env,logger:{},now:()=>at,isOperational:()=>operational,getCommunityData:()=>null,setIntervalImpl:fn=>{tick=fn;return{}},clearIntervalImpl:()=>{},
            fetchImpl:async(url,opts)=>{
                if(url.endsWith('/announcements/claim')){
                    if(claims++)return{status:204};
                    if(mode==='lost-readiness')operational=false;
                    return{status:200,text:async()=>JSON.stringify({id,channel:channelId,title:'Test',body:'@everyone Test',footer:'',color:'#ffd943',confirm:true,expiresAt:mode==='expired'?at-1:at+60000})};
                }
                if(url.endsWith('/announcements/result')){
                    reports.push(JSON.parse(opts.body));
                    if(mode==='report-failure'&&reports.length===1)return{status:503};
                }
                return{status:204};
            }});
        await flush();operational=true;at+=5000;tick();await flush();
        stop();
        assert.equal(sends.length,mode==='report-failure'?1:0,mode);
        assert.equal(reports.length,mode==='report-failure'?2:1,mode);
        assert.ok(reports.every(r=>r.id===id&&r.state===(mode==='report-failure'?'success':'rejected')),mode);
        if(sends.length){assert.deepEqual(sends[0].allowedMentions,{parse:[]});assert.equal(sends[0].enforceNonce,true);}
    }
});

test('roulette uses native zero defaults but never replaces malformed stored totals with zero',()=>{
 const {readRouletteCounters,sumRouletteCounter}=require('../dashboard-sync');
 const stats=new Map([['a',{tirages:3,bonus:1,malus:2,rien:0}],['b',{tirages:2,bonus:1,malus:1}]]);
 assert.deepEqual(readRouletteCounters(stats,'new'),[0,0,0,0]);
 assert.deepEqual(readRouletteCounters(stats,'b'),[2,1,1,null]);
 assert.equal(readRouletteCounters(null,'new'),null);
 assert.equal(sumRouletteCounter(stats,'tirages'),5);
 assert.equal(sumRouletteCounter(stats,'rien'),null);
 assert.equal(sumRouletteCounter(new Map(),'rien'),0);
});

test('preview signatures use the existing media tick, retry without new polling, and never replace the library',async()=>{
 let tick,at=Date.now(),reads=0;const packets=[],channelId='1128032964924670053',attachmentId='1505016959584964811',key='/attachments/'+channelId+'/'+attachmentId+'/a.gif';
 const signed='https://cdn.discordapp.com'+key+'?ex='+Math.floor((at+3600000)/1000).toString(16)+'&is='+Math.floor(at/1000).toString(16)+'&hm='+'a'.repeat(64);
 const guildId='720057528351850547',channel={guildId,permissionsFor:()=>({has:()=>true}),messages:{fetch:async()=>{reads++;return new Map([['msg',{attachments:new Map([[attachmentId,{id:attachmentId,url:signed}]])}]]);}}};
 const client={...mockClient,guilds:{cache:new Map([[guildId,{available:true,memberCount:1,members:{me:{}},channels:{cache:new Map([[channelId,channel]])}}]])}};
 const stop=startDashboardSync({client,env,logger:{},now:()=>at,executeAction:async()=>({}),setIntervalImpl:fn=>{tick=fn;return{}},clearIntervalImpl:()=>{},
 fetchImpl:async(url,opts)=>{if(!url.endsWith('/v1/social-media'))return{status:204};packets.push(JSON.parse(opts.body));return packets.length===1?{status:200,text:async()=>JSON.stringify({previewTargets:[key]})}:{status:204};}});
 try{
  await flush();await flush();assert.equal(reads,1);assert.equal(packets.length,1);assert.equal(packets[0].preview.request,true);
  at+=30000;tick();await flush();assert.equal(packets.length,1);
  at+=30000;tick();await flush();assert.equal(packets.length,2);assert.deepEqual(packets[1].preview.results,[{key,url:signed}]);assert.equal(packets[1].revision,packets[0].revision);
  at+=60000;tick();await flush();assert.equal(packets.length,3);assert.equal(packets[2].preview,undefined);assert.equal(reads,1);
 }finally{stop();}
});

test('small unchanged consultations are omitted temporarily without stopping tools polling',async()=>{
 let tick,at=100000,consultations={amas:[],suggestions:[],channels:[]};const packets=[];
 const stop=startDashboardSync({client:mockClient,env,logger:{},now:()=>at,isOperational:()=>true,getToolsData:()=>({bugs:[],lists:[],consultations}),executeToolsAction:async()=>({}),setIntervalImpl:fn=>{tick=fn;return{}},clearIntervalImpl:()=>{},fetchImpl:async(url,opts)=>{if(!url.endsWith('/v1/tools'))return {status:204};packets.push(JSON.parse(opts.body));return new Response(JSON.stringify({job:null}));}});
 try{await flush();await flush();assert.equal(packets.length,1);assert.deepEqual(packets[0].consultations,consultations);
 at+=30000;tick();await flush();await flush();assert.equal(packets.length,2);assert.equal(packets[1].consultations,undefined);
 at+=60000;tick();await flush();await flush();assert.deepEqual(packets[2].consultations,consultations);
 consultations={...consultations,amas:[{id:'changed'}]};at+=30000;tick();await flush();await flush();assert.deepEqual(packets[3].consultations,consultations);
 }finally{stop();}
});

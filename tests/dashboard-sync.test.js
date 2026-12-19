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
    let tick,signal,calls=0,cleared=false,resolveFetch;
    const stop=startDashboardSync({client:mockClient,env,logger:{},now:()=>1000,uptime:()=>10,
        setIntervalImpl:(fn,delay)=>{tick=fn;assert.equal(delay,30000);return {};},
        clearIntervalImpl:()=>{cleared=true;},
        fetchImpl:(url,opts)=>{
            calls++;signal=opts.signal;
            assert.equal(url,env.CACABOT_SYNC_URL);assert.equal(opts.redirect,'error');
            assert.equal(opts.headers.authorization,'Bearer '+key);
            assert.equal(JSON.parse(opts.body).members,123);
            return new Promise(resolve=>{resolveFetch=resolve;});
        }});
    tick();tick();assert.equal(calls,1);
    resolveFetch({status:204});await flush();
    tick();assert.equal(calls,2);
    stop();assert.equal(signal.aborted,true);assert.equal(cleared,true);
    resolveFetch({status:204});await flush();tick();assert.equal(calls,2);
});
test('errors are isolated and logs do not disclose the secret',async()=>{
    let tick;let count=0;const logs=[];
    const stop=startDashboardSync({client:mockClient,env,logger:{warn:s=>logs.push(s)},now:()=>1000,
        setIntervalImpl:(fn)=>{tick=fn;return {};},clearIntervalImpl:()=>{},
        fetchImpl:async()=>{count++;throw Error(key);}});
    await flush();tick();await flush();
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

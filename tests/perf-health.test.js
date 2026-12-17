'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createRecentMetrics,assessHealth,phrase}=require('../perf-health');
test('recent errors expire, acknowledgements are aggregated',()=>{let now=0;const m=createRecentMetrics({clock:()=>now,window:100});m.record('ack:x',150);m.record('ack:y',250);m.record('error:interaction',0);assert.equal(m.snapshot().ack.p95,250);now=101;assert.deepEqual(m.snapshot(),{});});
test('health uses worst observed signal and ignores old recovered backup failure',()=>{const base={uptime:60,loopNow:20,lastSaved:new Date(1000),now:1000};assert.equal(assessHealth(base).state.name,'PARFAIT');assert.equal(assessHealth({...base,recent:{ack:{p95:2900}}}).state.name,'CRITIQUE');assert.equal(assessHealth({...base,recent:{'error:backup':{count:1,last:1},'backup:success':{last:2}}}).state.name,'BON');});
test('startup is explicitly unmeasured; memory alone does not penalize health',()=>{assert.equal(assessHealth({uptime:0}).score,null);assert.equal(assessHealth({uptime:100,loopNow:20,rss:900}).score,100);for(let n=0;n<5;n++)assert.equal(typeof phrase(n,()=>0.5),'string');});

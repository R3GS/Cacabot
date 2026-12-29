'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createMetrics,interactionKey}=require('../performance315.js');
test('timed work reaches the public metrics recorder',()=>{let time=0;const m=createMetrics({clock:()=>time});const original=m.record;const seen=[];m.record=(k,v)=>{seen.push([k,v]);original(k,v);};const finish=m.begin('backup:total');time=25;finish();finish();assert.deepEqual(seen,[['backup:total',25]]);});
test('metrics bounded samples and idempotent finish',()=>{let time=0;const m=createMetrics({clock:()=>time,capacity:2});const end=m.begin('test');time=10;end();end();m.record('test',20);m.record('test',30);assert.equal(m.snapshot().active,0);assert.deepEqual(m.snapshot().groups[0],{key:'test',count:3,p95:30,max:30});});
test('interaction keys exclude numeric member identifiers',()=>assert.equal(interactionKey({customId:'tcg:123456789:secret'}),'interaction:tcg:*'));
test('render limiter exposes queue depth',async()=>{const {createRenderLimiter}=require('../render-limiter.js');const limit=createRenderLimiter(1);let release;const a=limit(()=>new Promise(r=>release=r));const b=limit(()=>42);assert.deepEqual(limit.stats(),{running:1,queued:1});await Promise.resolve();release();await a;assert.equal(await b,42);await new Promise(r=>setImmediate(r));assert.deepEqual(limit.stats(),{running:0,queued:0});});

test('metrics category count remains bounded',()=>{const m=createMetrics({maxKeys:3});for(let i=0;i<20;i++)m.record('key'+i,i);assert.equal(m.snapshot().groups.length,3);});

test('specific duplicate sources are mapped to the technical journal',()=>{
 const {metrics,technical}=require('../performance315.js');
 for(const k of ['alert','replay','busy'])metrics.record('error:duplicate-'+k,0);
 const categories=technical.snapshot().events.map(e=>e.category);
 for(const category of ['duplicate_alert','duplicate_interaction_replay','duplicate_interaction_busy'])assert.ok(categories.includes(category));
});

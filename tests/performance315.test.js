'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createMetrics,interactionKey}=require('../performance315.js');
test('metrics bounded samples and idempotent finish',()=>{let time=0;const m=createMetrics({clock:()=>time,capacity:2});const end=m.begin('test');time=10;end();end();m.record('test',20);m.record('test',30);assert.equal(m.snapshot().active,0);assert.deepEqual(m.snapshot().groups[0],{key:'test',count:3,p95:30,max:30});});
test('interaction keys exclude numeric member identifiers',()=>assert.equal(interactionKey({customId:'tcg:123456789:secret'}),'interaction:tcg:*'));
test('render limiter exposes queue depth',async()=>{const {createRenderLimiter}=require('../render-limiter.js');const limit=createRenderLimiter(1);let release;const a=limit(()=>new Promise(r=>release=r));const b=limit(()=>42);assert.deepEqual(limit.stats(),{running:1,queued:1});await Promise.resolve();release();await a;assert.equal(await b,42);await new Promise(r=>setImmediate(r));assert.deepEqual(limit.stats(),{running:0,queued:0});});

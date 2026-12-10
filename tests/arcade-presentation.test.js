'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createPresentationCache}=require('../arcade-admin.js');
test('the nine presentation images are encoded once and shared across drafts and readers',()=>{
    let calls=0;
    const cache=createPresentationCache(page=>({name:'page-'+page+'.png',attachment:Buffer.from(String(++calls))}),9);
    const entries=Array.from({length:9},(_,i)=>cache.get(i,'static'));
    for(let i=0;i<9;i++)assert.equal(cache.get(i,'static'),entries[i]);
    assert.equal(calls,9);
    assert.notEqual(cache.get(7,'new-rewards'),entries[7]);
    assert.equal(calls,10);
    assert.equal(cache.get(7,'new-rewards').bytes.toString(),'10');
    assert.equal(cache.get(0,'static'),entries[0]);
    assert.throws(()=>cache.get(9,'static'));
});
test('failed generation can be retried',()=>{
    let calls=0;
    const cache=createPresentationCache(()=>{if(++calls===1)throw Error('render');return {name:'p.png',attachment:Buffer.from('ok')};},9);
    assert.throws(()=>cache.get(0,'static'));
    assert.equal(cache.get(0,'static').bytes.toString(),'ok');
    assert.equal(calls,2);
});

'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const Q=require('../community-qol.js');
test('draws avoid immediate repetition and handle a one-element pool',()=>{
    const seen=new Set();for(let i=0;i<5;i++)seen.add(Q.fresh(['a','b','c','d','e'],'t',String,()=>0));assert.equal(seen.size,5);
    assert.equal(Q.fresh(['x'],'one'), 'x');assert.equal(Q.fresh(['x'],'one'),'x');
});
test('birthdays sort from today across the year boundary',()=>{
    const a=Q.nextBirthdayOrder([['jan','01/01'],['past','01/12'],['today','10/12'],['future','20/12']],new Date('2026-12-10T12:00:00Z'));
    assert.deepEqual(a.map(x=>x[0]),['today','future','jan','past']);
});
test('horoscope is stable within a day and differs across adjacent days',()=>{
    const day=Array.from({length:13},(_,i)=>Q.dailyIndex(20261210,i,200));
    const next=Array.from({length:13},(_,i)=>Q.dailyIndex(20261211,i,200));
    assert.equal(new Set(day).size,13);assert.ok(next.every(i=>!day.includes(i)));assert.equal(Q.dailyIndex(20261210,5,200),day[5]);
});

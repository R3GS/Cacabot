'use strict';
const assert=require('node:assert/strict');
const {REBUS_THEMES,getRebusThemeDuJour}=require('../rebus-rotation.js');
const {matchRebus}=require('../rebus-answers.js');
assert.equal(REBUS_THEMES.length,7);
for(const theme of REBUS_THEMES){assert.ok(theme.pool.length>=7,theme.id);for(const item of theme.pool)for(const alias of item.slice(1))assert.ok(matchRebus(item,alias),alias);}
for(let week=0;week<104;week++){
    const monday=new Date(Date.UTC(2026,0,5+7*week));
    const days=Array.from({length:7},(_,i)=>new Date(monday.getTime()+i*86400000).toISOString().slice(0,10).replace(/-/g,''));
    assert.equal(new Set(days.map(d=>getRebusThemeDuJour(d).id)).size,7);
    for(const d of days)assert.equal(getRebusThemeDuJour(d).id,getRebusThemeDuJour(d).id);
}
console.log('Rebus rotation tests passed');

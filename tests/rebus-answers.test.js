'use strict';
const assert=require('node:assert/strict');
const {matchRebus}=require('../rebus-answers.js');
const pools=require('../rebus-catalogue.js');
for(const pool of Object.values(pools)){const seen=new Set();for(const item of pool){assert.ok(item[0]&&item[1]);assert.ok(!seen.has(item[1]));seen.add(item[1]);for(const alias of item.slice(1))assert.ok(matchRebus(item,alias),alias);}}
const item=pools.REBUS_FILMS.find(x=>x[1]==='asterix et obelix mission cleopatre');
for(const guess of ['Astérix et Obélix','Astérix mission Cléopâtre','mission cleopatre','asterix obelix mission cleopatre','mission cleopatre','mission cleopatre!'])assert.ok(matchRebus(item,guess),guess);
for(const guess of ['mission','et','bonjour','!mission cleopatre','mission cleopatre 2'])assert.ok(!matchRebus(item,guess),guess);
assert.ok(matchRebus(['','harry potter'],'harry poter'));
assert.ok(matchRebus(['','le seigneur des anneaux'],'seigneur anneaux'));
assert.ok(!matchRebus(['','cars'],'car'));
assert.ok(!matchRebus(['','2012'],'2013'));
assert.ok(!matchRebus(['','h'],'a'));
console.log('Rebus catalogue and answer tests passed');

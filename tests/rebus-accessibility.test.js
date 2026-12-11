'use strict';
const assert=require('node:assert/strict');
const {REBUS_THEMES}=require('../rebus-rotation');
const {hintPool,rebusAnswerType}=require('../rebus-hints');
for(const theme of REBUS_THEMES){const used=new Set();for(const item of theme.pool){assert.ok(!used.has(item[0]),theme.id+': '+item[1]);used.add(item[0]);assert.ok(hintPool(item,theme.id).context.length>0,theme.id+': '+item[1]);if(['musique','geographie'].includes(theme.id))assert.ok(rebusAnswerType(item,theme.id));}}
assert.equal(rebusAnswerType(['','daft punk'],'musique'),'Artiste ou groupe');assert.equal(rebusAnswerType(['','the dark side of the moon'],'musique'),'Album');assert.equal(rebusAnswerType(['','paris'],'geographie'),'Ville');

const segmenter=new Intl.Segmenter('fr',{granularity:'grapheme'});
assert.equal(REBUS_THEMES.reduce((n,t)=>n+t.pool.length,0),1100);
for(const t of REBUS_THEMES)for(const item of t.pool)assert.ok([...segmenter.segment(item[0])].length<=3,item[1]);

'use strict';
const assert=require('node:assert/strict');
const {buildRebusHint,hintPool}=require('../rebus-hints.js');
const catalogue=require('../rebus-catalogue.js');
const {matchRebus}=require('../rebus-answers.js');
const keys={films:'REBUS_FILMS',jeux:'REBUS_JEUX',series:'REBUS_SERIES',animes:'REBUS_ANIMES',musique:'REBUS_MUSIQUE',geographie:'REBUS_GEOGRAPHIE',personnages:'REBUS_PERSONNAGES'};
const segmenter=new Intl.Segmenter('fr',{granularity:'grapheme'});
for(const [theme,key] of Object.entries(keys)){
    const used=new Set();
    for(const item of catalogue[key]){
        for(const answer of item.slice(1))assert.ok(matchRebus(item,answer),answer);
        const pool=hintPool(item,theme);
        assert.equal(pool.form.length,6);
        for(const random of [()=>0,()=>0.3,()=>0.6,()=>0.99]){
            const hint=buildRebusHint(item,theme,null,random);
            assert.ok(hint.startsWith('💡 **Indices :**'));
            assert.ok(!hint.includes('undefined')&&hint.length<2000);
        }
        if(theme==='geographie'){
            assert.equal([...segmenter.segment(item[0])].length,3,item[1]);
            assert.ok(!used.has(item[0]),item[1]);used.add(item[0]);
            assert.equal(pool.context.length,2,item[1]);
        }
    }
}
assert.match(buildRebusHint(['🗼🥐🇫🇷','paris'],'geographie',null,()=>0),/France/);
assert.match(buildRebusHint(['🗼🥐🇫🇷','paris'],'geographie',null,()=>0),/Seine/);
assert.notEqual(buildRebusHint(['🧱⛏️🧟','minecraft'],'jeux',null,()=>0),buildRebusHint(['🧱⛏️🧟','minecraft'],'jeux',null,()=>0.99));
console.log('Rebus hints: OK');

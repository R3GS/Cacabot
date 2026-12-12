'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {bounds,crop,chooseAnchor,activeIds,allDone}=require('../arcade-qol');
const {refusal,allowed,key}=require('../undercover-bots');
test('all zoom levels remain inside illustration',()=>{for(const [w,h] of [[550,765],[700,980],[280,392]])for(let i=0;i<100;i++)for(let level=0;level<5;level++){const a={x:i/99,y:1-i/99},b=bounds(w,h),c=crop(w,h,a,level);assert.ok(c.sx>=b.x&&c.sy>=b.y&&c.sx+c.side<=b.right+1e-8&&c.sy+c.side<=b.bottom+1e-8);}});
test('anchor chosen from image',()=>{const p=new Uint8ClampedArray(550*765*4);for(let i=0;i<p.length;i+=4){p[i]=i%255;p[i+3]=255;}const a=chooseAnchor(550,765,p);assert.ok(a.x>=.105&&a.x<=.895&&a.y>=.18&&a.y<=.64);});
test('AFK not awaited but existing votes preserved',()=>{const ids=['a','b','c'],afk=new Set(['b','c']),votes=new Map([['a',1],['b',1]]);assert.deepEqual(activeIds(ids,afk,votes),['a','b']);assert.ok(allDone(ids,afk,votes));});
test('multiword clues, duplicate and name restrictions',()=>{const card={name:'Philippe Poutou'};assert.ok(allowed('homme du peuple',card));assert.equal(refusal('vive Philippe Poutou',card),'card');assert.equal(refusal('homme du peuple',card,[{key:key('homme du peuple')}]),'duplicate');});

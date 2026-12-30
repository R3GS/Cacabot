'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {parisEnd,marker,hasMarker}=require('../daily-game-safety');
test('Paris: clôture fixe été et hiver',()=>{assert.equal(parisEnd(20261211,21),Date.parse('2026-12-11T20:00:00Z'));assert.equal(parisEnd(20260711,21),Date.parse('2026-07-11T19:00:00Z'));});
test('marqueur stable hors texte',()=>{const name=marker('pendu-podium','abc')+'.png';assert.equal(hasMarker({attachments:[{name}]},'pendu-podium','abc'),true);assert.equal(hasMarker({attachments:[{name}]},'pendu-podium','other'),false);});

test('Pendu closes at 21h and preserves a published legacy session',()=>{
 const src=require('node:fs').readFileSync(require('node:path').join(__dirname,'..','pendu.js'),'utf8');
 const cutoff=new Function('parisEnd',src.slice(src.indexOf('function penduSessionCutoff315('),src.indexOf('let lancementPenduEnCours'))+'return penduSessionCutoff315;')(parisEnd);
 const dateKey=20261211;
 assert.equal(cutoff({dateKey,expireAt:parisEnd(dateKey,21)}),parisEnd(dateKey,21));
 assert.equal(cutoff({dateKey,expireAt:parisEnd(dateKey,22)}),parisEnd(dateKey,22));
 assert.equal(cutoff({dateKey}),parisEnd(dateKey,21));
});

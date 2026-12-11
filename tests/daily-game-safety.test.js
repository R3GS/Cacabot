'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {parisEnd,marker,hasMarker}=require('../daily-game-safety');
test('Paris: clôture fixe été et hiver',()=>{assert.equal(parisEnd(20261211,22),Date.parse('2026-12-11T21:00:00Z'));assert.equal(parisEnd(20260711,22),Date.parse('2026-07-11T20:00:00Z'));});
test('marqueur stable hors texte',()=>{const name=marker('pendu-podium','abc')+'.png';assert.equal(hasMarker({attachments:[{name}]},'pendu-podium','abc'),true);assert.equal(hasMarker({attachments:[{name}]},'pendu-podium','other'),false);});

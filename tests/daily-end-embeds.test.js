'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {resultFields,rewardText,nextLabel}=require('../daily-end-embeds');
test('final summary uses fields, no zero-gem noise',()=>{const fields=resultFields({rounds:[{manche:1,mot:'CASINO'}],participants:1,points:3,gems:0,next:nextLabel('motus',10)});assert.equal(fields.length,4);assert.match(fields[0].value,/CASINO/);assert.equal(fields[1].value,'1 participant.e');assert.equal(fields[2].value,'3 points RegaDex');assert.match(fields[3].value,/19h00/);});
test('round summary does not repeat solutions',()=>{const fields=resultFields({roundOnly:true,solution:'CASINO',participants:2,points:13,gems:3,next:'Prochaine manche'});assert.equal(fields.length,3);assert.equal(fields[1].value,'13 points RegaDex · 3 gemmes');assert.equal(fields[2].name,'⏳ Suite');});
test('empty reward display and unknown attendance',()=>{assert.equal(rewardText(0,0),'Aucune récompense distribuée');assert.equal(resultFields({points:0,gems:0}).length,1);});

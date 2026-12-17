'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {validRules}=require('../roulette-rule-validation');
test('reject invalid and expired stored rules, deduplicate scope',()=>{assert.deepEqual(validRules([{scope:'bonus',kind:'NaN'},{scope:'malus',kind:'2',until:1},{scope:'bonus',kind:'2'},{scope:'bonus',kind:'5',once:true},{scope:'unknown',kind:'block'}],['bonus','malus'],10),[{scope:'bonus',kind:'5',once:true,until:null}]);});
test('retain allowed finite or permanent rules',()=>{assert.equal(validRules([{scope:'bonus',kind:'0.2',until:100}],['bonus'],10).length,1);});

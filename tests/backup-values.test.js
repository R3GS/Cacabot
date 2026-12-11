'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { validateBackup } = require('../backup-validator');
const base = () => ({messages:{},tcgData:{users:{'123':{points:10,gems:2,cards:{a:1},inventory:{booster:0}}}}});
test('refuse soldes et quantités invalides sans modifier les données',()=>{
 for (const [field,value] of [['points',-1],['gems','10'],['freeBoosters',null],['cards',{a:-1}],['cards',{a:1.5}],['inventory',[]],['inventory',{booster:null}]]) {
  const b=base();b.tcgData.users['123'][field]=value;
  const before=JSON.stringify(b);assert.equal(validateBackup(b).valid,false,field);assert.equal(JSON.stringify(b),before);
 }
 assert.equal(validateBackup(base()).valid,true);
});

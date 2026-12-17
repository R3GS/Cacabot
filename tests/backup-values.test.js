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

test('refuse les sections récentes corrompues sans imposer leur présence aux anciennes sauvegardes',()=>{
 const b=base();b.security315={tribunalRoles:{'123456789012345678':['bad']}};
 assert.equal(validateBackup(b).valid,false);
 delete b.security315;b.ama315={broken:{id:'broken',answers:null}};
 assert.equal(validateBackup(b).valid,false);
 delete b.ama315;assert.equal(validateBackup(b).valid,true);
});

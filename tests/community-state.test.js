'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
test('moderation snapshots preserve everyone and staff overwrites and reject invalid IDs',()=>{
    const s=read('security.js'),a=s.indexOf('function serializeSecurity315'),b=s.indexOf('function sendPermission315',a);
    const api=new Function('const tribunalSavedRoles=new Map(),tribunalActiveCases=new Map(),channelLocks=new Map();'+s.slice(a,b)+';return {serializeSecurity315,loadSecurity315};')();
    const uid='111111111111111111',role='222222222222222222',cid='333333333333333333';
    const input={tribunalRoles:{[uid]:[role],bad:[role]},tribunals:{[uid]:{channelId:cid,raison:'test'}},locks:{[cid]:{everyone:null,staff:false},bad:true}};
    api.loadSecurity315(input);
    assert.deepEqual(api.serializeSecurity315(),{tribunalRoles:{[uid]:[role]},tribunals:input.tribunals,locks:{[cid]:{everyone:null,staff:false}}});
});
test('reminders survive serialization without timer handles and invalid repetition is rejected',()=>{
    const s=read('tools.js'),a=s.indexOf('function serializeTools315'),b=s.indexOf('module.exports',a);
    const api=new Function('const pendingRappels=new Map(),pomoStats315=new Map();const clearTimeout=()=>{};'+s.slice(a,b)+';return {serializeTools315,loadTools315};')();
    const r={id:'id',channelId:'111111111111111111',targetId:'222222222222222222',texte:'test',triggerAt:123456,imageUrl:null,repeatMs:86400000};
    api.loadTools315({reminders:[r,{...r,id:'bad',repeatMs:1}],pomoStats:{}});
    assert.deepEqual(api.serializeTools315(),{reminders:[r],pomoStats:{}});
});
test('checklist validates a calendar date and priority',()=>{
    const s=read('tools.js'),a=s.indexOf('function parseChecklistTask315'),b=s.indexOf('function generateChecklistId',a);
    const parse=new Function(s.slice(a,b)+';return parseChecklistTask315;')();
    assert.deepEqual(parse('[haute] [2026-12-31] Acheter'),{text:'Acheter',priority:'haute',due:'2026-12-31'});
    assert.equal(parse('[2026-02-31] Acheter').due,null);
});

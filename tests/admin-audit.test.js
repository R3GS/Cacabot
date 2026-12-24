const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
test('durable outbox acknowledges only accepted events and real delivery',()=>{const dir=fs.mkdtempSync(path.join(os.tmpdir(),'audit-'));process.env.CACABOT_AUDIT_FILE=path.join(dir,'audit.json');try{let a=require('../admin-audit.js');a.record({id:'first',actor:'123456789012345678',target:'member',field:'test'});a.record({id:'second',actor:'123456789012345678',target:'member',field:'test'});a.accepted(a.packet(false),{accepted:['first']});a.delivered(10);delete require.cache[require.resolve('../admin-audit.js')];a=require('../admin-audit.js');assert.deepEqual(a.packet(true).events.map(x=>x.id),['second']);assert.deepEqual(a.packet(true).ack,[10]);a.accepted(a.packet(true),{accepted:['second']});assert.deepEqual(a.packet(false),{events:[],ack:[],alerts:false});}finally{fs.rmSync(dir,{recursive:true,force:true});delete process.env.CACABOT_AUDIT_FILE;}});
test('alert channel rejects publicly visible channels',async()=>{const a=require('../admin-audit.js'),guild={roles:{everyone:{}},members:{me:{}},channels:{cache:new Map([['123456789012345678',{type:0,permissionsFor:()=>({has:()=>true})}]])}};assert.equal(await a.privateChannel({guilds:{cache:new Map([['720057528351850547',guild]])}},{CACABOT_AUDIT_CHANNEL_ID:'123456789012345678'}),null);});
test('native Discord audit preserves real before/after changes and never copies unknown fields',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'audit-native-'));process.env.CACABOT_AUDIT_FILE=path.join(dir,'audit.json');
 delete require.cache[require.resolve('../admin-audit.js')];
 try{
  const a=require('../admin-audit.js'),guild={id:'720057528351850547'};
  const base={id:'123456789012345677',executorId:'123456789012345678',targetId:'123456789012345679',action:24,reason:'Correction',createdTimestamp:Date.now()};
  a.native({...base,changes:[{key:'nick',old:'Avant',new:'Après'},{key:'mute',old:false,new:true},{key:'token',old:'PRIVATE',new:'SECRET'}]},guild);
  a.native({...base,id:'123456789012345680',action:25,changes:[{key:'$add',new:[{id:'100',name:'Collectionneureuse'}]},{key:'$remove',new:[{id:'101',name:'Ancien rôle'}]}]},guild);
  a.native({...base,id:'123456789012345681',changes:[{key:'nick',old:null,new:'Moi'}]},guild);
  a.native({...base,id:'ignored'}, {id:'other'});
  const events=a.packet(false).events;assert.equal(events.length,3);
  assert.equal(events[0].field,'Audit Discord · 24');assert.equal(events[0].expected,'Pseudo : Avant · Micro coupé : Non');assert.equal(events[0].value,'Pseudo : Après · Micro coupé : Oui');assert.equal(events[0].reason,'Correction');
  assert.match(events[1].expected,/Ancien rôle/);assert.match(events[1].value,/Collectionneureuse/);assert.match(events[2].expected,/Aucun/);
  assert.doesNotMatch(JSON.stringify(events),/PRIVATE|SECRET/);
  delete require.cache[require.resolve('../admin-audit.js')];assert.deepEqual(require('../admin-audit.js').packet(false).events,events);
 }finally{delete require.cache[require.resolve('../admin-audit.js')];delete process.env.CACABOT_AUDIT_FILE;fs.rmSync(dir,{recursive:true,force:true});}
});

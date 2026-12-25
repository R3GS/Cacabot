const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
test('blank reason permits direct modal, and applied mutations are logged even if reply fails',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'audit-confirm-'));process.env.CACABOT_AUDIT_FILE=path.join(dir,'audit.json');
 try{const a=require('../admin-audit.js');let value=2,reply='',reason=' ',ran=0;
 const i={id:'123456789012345679',user:{id:'123456789012345678'},customId:'rltpts:submodal:x',isModalSubmit:()=>true,fields:{getTextInputValue:()=>reason},reply:async x=>{reply=x.content;}};
 const state=()=>({target:'member',field:'Roulette · tirages',value});
 await a.confirm(i,state,async()=>ran++);assert.equal(ran,1);assert.equal(reply,'');
 reason='Correction';await assert.rejects(a.confirm(i,state,async()=>{value=5;throw Error('reply failed');}));
 assert.equal(a.packet(false).events[0].reason,'Correction');assert.equal(a.packet(false).events[0].expected,'2');assert.equal(a.packet(false).events[0].value,'5');
 assert.deepEqual(a.commandReason('!rltgiveitem x | correction'),{command:'!rltgiveitem x',reason:'correction'});
 await a.observed({...i,id:'different'},reason,state,async()=>{});assert.equal(a.packet(false).events.length,1);
 }finally{delete process.env.CACABOT_AUDIT_FILE;fs.rmSync(dir,{recursive:true,force:true});}
});

test('audit snapshots detect mutations of objects in place',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'audit-mutable-'));process.env.CACABOT_AUDIT_FILE=path.join(dir,'audit.json');
 delete require.cache[require.resolve('../admin-audit.js')];
 try{const a=require('../admin-audit.js'),value={points:2};
 await a.observed({id:'abc',user:{id:'123456789012345678'}},'Correction',()=>({target:'member',field:'test',value}),async()=>{value.points=5;});
 assert.equal(a.packet(false).events[0].expected,'{"points":2}');
 assert.equal(a.packet(false).events[0].value,'{"points":5}');
 let publicView=false;
 const everyone={},me={},guild={roles:{everyone},members:{me}},channel={type:0,permissionsFor:r=>({has:()=>r===everyone?publicView:true})};
 assert.equal(a.channelPrivate(channel,guild),true);publicView=true;assert.equal(a.channelPrivate(channel,guild),false);
 }finally{delete require.cache[require.resolve('../admin-audit.js')];delete process.env.CACABOT_AUDIT_FILE;fs.rmSync(dir,{recursive:true,force:true});}
});

test('legacy booster grants accept absent reason and emit audit events',async()=>{
 const source=fs.readFileSync(path.join(__dirname,'../tcg.js'),'utf8');
 const block=source.slice(source.indexOf('    // 1. !boostergive'),source.indexOf('    // 1. !boostergive')+6500);
 const individual=block.slice(0,block.indexOf('    // 1bis.'));
 const group=block.slice(block.indexOf('    // 1bis.'));
 for(const command of [individual,group]){
  assert.equal(command.indexOf('if (!reason)'),-1);
  assert.match(command,/audit\.commandEvent\(message, reason,/);
 }
 assert.match(individual,/target\.id, 'RegaDex · distribution boosters', before, u\.inventory\.booster/);
 assert.match(group,/role\.id, 'RegaDex · distribution boosters rôle'/);
});

test('modification without reason remains audited',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'audit-empty-'));process.env.CACABOT_AUDIT_FILE=path.join(dir,'audit.json');delete require.cache[require.resolve('../admin-audit.js')];
 try{const a=require('../admin-audit.js');let value=2;const i={id:'empty',user:{id:'123456789012345678'},customId:'rltpts:submodal:x',isModalSubmit:()=>true,fields:{getTextInputValue:()=>''}};
 await a.confirm(i,()=>({target:'member',field:'test',value}),async()=>{value=5;});assert.equal(a.packet(false).events[0].reason,'');assert.equal(a.packet(false).events[0].value,'5');
 }finally{delete require.cache[require.resolve('../admin-audit.js')];delete process.env.CACABOT_AUDIT_FILE;fs.rmSync(dir,{recursive:true,force:true});}
});

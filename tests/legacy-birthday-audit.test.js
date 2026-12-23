const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
test('legacy birthday commands require motives for third parties, but not self-service',async()=>{
 const events=[],data={birthdays:{guild:{}},channels:{}};
 const audit={commandReason:require('../admin-audit.js').commandReason,commandEvent:(message,reason,target,field,before,after)=>events.push({reason,target,field,before,after})};
 const module={exports:{}};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../anniversaire.js'),'utf8'),{module,require:p=>p==='discord.js'?{}:p==='./birthday-rewards.js'?{}:p==='./admin-audit.js'?audit:require(p),console},{filename:'anniversaire.js'});
 const birthday=module.exports,author={id:'owner'},other={id:'member',username:'membre'},member={id:'owner'};
 const guild={id:'guild',members:{cache:new Map(),fetch:async()=>member},channels:{cache:new Map()}};
 birthday.initBirthdayState({getBirthdayData:()=>data,saveBirthdays:async()=>{},EPSYS_ID:'owner',findMemberByName:()=>({found:{user:other}})});
 const msg=content=>({id:'msg',content,author,member,guild,reply:async()=>{}});
 await birthday.handleAnniversaireMessage(msg('!anniversaire set membre 25/12'));assert.equal(data.birthdays.guild.member,undefined);
 await birthday.handleAnniversaireMessage(msg('!anniversaire set membre 25/12 | correction'));assert.equal(data.birthdays.guild.member,'25/12');assert.equal(events[0].reason,'correction');
 await birthday.handleAnniversaireMessage(msg('!anniversaire set 01/01'));assert.equal(data.birthdays.guild.owner,'01/01');assert.equal(events.length,1);
 await birthday.handleAnniversaireMessage(msg('!anniversaire remove membre'));assert.equal(data.birthdays.guild.member,'25/12');
 await birthday.handleAnniversaireMessage(msg('!anniversaire remove membre | demande'));assert.equal(data.birthdays.guild.member,undefined);assert.equal(events[1].reason,'demande');
 const slash=(sub,reason)=>({id:'slash',commandName:'anniversaire',guild,user:author,member,options:{getSubcommand:()=>sub,getUser:()=>other,getString:key=>key==='date'?'03/03':reason},reply:async()=>{}});
 await birthday.handleAnniversaireSlash(slash('set',null));assert.equal(data.birthdays.guild.member,undefined);
 await birthday.handleAnniversaireSlash(slash('set','mise à jour'));assert.equal(data.birthdays.guild.member,'03/03');assert.equal(events[2].reason,'mise à jour');
});

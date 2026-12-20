const {test}=require('node:test');const assert=require('node:assert/strict');const {rewardBirthdays}=require('../birthday-rewards');
test('birthday reward is granted once per year, only to collectors, and retries notification',async()=>{
 const id='123456789012345678',other='223456789012345678',data={birthdays:{'720057528351850547':{[id]:'20/12',[other]:'20/12'}}};let count=0,sends=0,fail=true;
 const channel={isTextBased:()=>true,messages:{fetch:async()=>new Map()},send:async p=>{assert.deepEqual(p.allowedMentions.users,[id]);if(fail)throw Error('offline');sends++;}};
 const guild={members:{fetch:async({user})=>({user:{bot:false},roles:{cache:{has:()=>user===id}}})},channels:{cache:new Map([['1572007962199851059',channel]])}};
 const client={user:{id:'bot'},guilds:{cache:new Map([['720057528351850547',guild]])}};
 const grant=(uid,n)=>{assert.equal(uid,id);count+=n;return true;},save=async()=>{};
 await rewardBirthdays(client,data,'2026-12-20',grant,save);fail=false;
 await rewardBirthdays(client,data,'2026-12-20',grant,save);await rewardBirthdays(client,data,'2026-12-20',grant,save);
 assert.equal(count,2);assert.equal(sends,1);await rewardBirthdays(client,data,'2027-12-20',grant,save);assert.equal(count,4);
});

test('retroactivity starts on 20 December 2026 inclusive',()=>{const {dueBirthdays}=require('../birthday-rewards');assert.deepEqual(dueBirthdays('19/12','2026-12-31'),[]);assert.deepEqual(dueBirthdays('20/12','2026-12-23'),['2026-12-20']);assert.deepEqual(dueBirthdays('31/12','2027-01-03'),['2026-12-31']);assert.deepEqual(dueBirthdays('20/12','2027-12-21'),['2026-12-20','2027-12-20']);assert.deepEqual(dueBirthdays('29/02','2028-03-01'),['2028-02-29']);});

import {readFileSync as read} from 'node:fs'; import assert from 'node:assert/strict'; const target='123456789012345678',member={id:target},a={target,reason:'Flood',expiresAt:Date.now()+60000};
const src=read('security.js','utf8');
const logs=[],warns=[],events=[];
class EmbedBuilder{setTitle(t){this.title=t;return this} setColor(){return this} setDescription(){return this} setTimestamp(){return this} addFields(){return this} setFooter(){return this}}
const actor={id:'436218312574107658',user:{id:'436218312574107658',tag:'Tester'}};
const m={...member,user:{bot:false},moderatable:true,kickable:true,bannable:true,timeout:async v=>events.push(v),kick:async()=>events.push('kick')};
const guild={available:true,members:{fetch:async({user})=>user===target?m:actor,ban:async()=>events.push('ban')}};
const fn=new Function('securityState','EmbedBuilder','logModerationStaff','envoyerMpSanction','verifierHierarchieSanction','getUserWarns','WARN_STEPS_DESC',src.slice(src.indexOf('async function applyWarning'),src.indexOf('async function dashboardRemoveWarn315'))+';return dashboardSanction')({EPSYS_ID:actor.id,demanderSauvegarde(){},saveAll:async()=>{}},EmbedBuilder,async(g,e)=>logs.push(e),async()=>true,()=>null,()=>warns,[]);
const run=(kind,value=0,expected=0)=>fn(guild,{...a,field:'config:mod:'+kind,value,expected},()=>true);
for(const k of ['mute','kick','ban','warn'])assert.equal((await run(k,k==='mute'?15:0)).state,'success');
assert.equal((await run('warn')).state,'rejected');
assert.equal((await run('warn',0,1)).state,'success');
m.communicationDisabledUntilTimestamp=Date.now()+60000;
assert.equal((await run('unmute',0,m.communicationDisabledUntilTimestamp)).state,'success');
m.timeout=async()=>{throw Error()};m.communicationDisabledUntilTimestamp=0;
assert.equal((await run('mute',1)).state,'uncertain');
assert.equal(logs.length,6);assert.deepEqual(events,[900000,'kick','ban',1800000,null]);console.log('PASS');

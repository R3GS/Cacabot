'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{EventEmitter}=require('node:events');
const {startDashboardSync}=require('../dashboard-sync');
test('member movements survive restart, retry same ID and ignore other guilds and bots',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'movements-')),file=path.join(dir,'queue.json'),client=new EventEmitter(),sent=[];
 Object.assign(client,{isReady:()=>true,guilds:{cache:new Map()},ws:{ping:0}});
 const env={CACABOT_SYNC_URL:'https://test.example/v1/snapshot',CACABOT_SYNC_SECRET:'x'.repeat(48),CACABOT_MOVEMENTS_FILE:file};
 const flush=()=>new Promise(r=>setImmediate(r));let fail=true,stop;
 const start=()=>startDashboardSync({client,env,logger:{},setIntervalImpl:()=>({}),clearIntervalImpl:()=>{},fetchImpl:async(url,opts)=>{if(url.endsWith('/member-movements')){sent.push(JSON.parse(opts.body));return {status:fail?503:204};}return {status:204};}});
 try{stop=start();const member={id:'123456789012345678',guild:{id:'720057528351850547'},user:{bot:false,username:'Test'},joinedTimestamp:Date.now()-1000};
 client.emit('guildMemberAdd',{...member,guild:{id:'other'}});client.emit('guildMemberAdd',{...member,user:{bot:true}});client.emit('guildMemberAdd',member);await flush();
 assert.equal(sent.length,1);assert.equal(JSON.parse(fs.readFileSync(file)).length,1);stop();fail=false;stop=start();await flush();assert.equal(sent.length,2);assert.deepEqual(sent[0],sent[1]);assert.deepEqual(JSON.parse(fs.readFileSync(file)),[]);client.emit('guildMemberRemove',member);await flush();assert.equal(sent[2].kind,'leave');stop();assert.equal(client.listenerCount('guildMemberAdd'),0);
 }finally{stop?.();fs.rmSync(dir,{recursive:true,force:true});}
});

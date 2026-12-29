const test=require('node:test'),assert=require('node:assert/strict');
const {resolvePreviews,parseKey,signedKey}=require('../social-previews.js');
const guildId='720057528351850547',channelId='1128032964924670053',id='1505016959584964811',id2='1505016959584964812',key='/attachments/'+channelId+'/'+id+'/a.gif',key2='/attachments/'+channelId+'/'+id2+'/other.gif',now=Date.now();
const sign=k=>'https://cdn.discordapp.com'+k+'?ex='+Math.floor((now+3600000)/1000).toString(16)+'&is='+Math.floor(now/1000).toString(16)+'&hm='+'a'.repeat(64);
test('only requested attachments from the authorized guild are returned; one grouped history request',async()=>{
 const calls=[],attachments=new Map([[id,{id,url:sign(key)}],[id2,{id:id2,url:sign(key2)}],['unrelated',{id:'unrelated',url:sign(key)}]]);
 const channel={guildId,permissionsFor:()=>({has:()=>true}),messages:{fetch:async options=>{calls.push(options);return new Map([['msg',{attachments}]]);}}};
 const guild={members:{me:{}},channels:{cache:new Map([[channelId,channel]])}},client={guilds:{cache:new Map([[guildId,guild]])}};
 assert.deepEqual(await resolvePreviews(client,guildId,[key,key2],{now}),[{key,url:sign(key)},{key:key2,url:sign(key2)}]);assert.equal(calls.length,1);assert.equal(calls[0].limit,100);assert.equal(calls[0].cache,false);
 assert.equal(parseKey('/attachments/bad/1/a'),null);assert.equal(signedKey('https://evil.test'+key,now),null);
 assert.deepEqual(await resolvePreviews(client,guildId,[key],{now}),[{key,url:sign(key)}]);
 channel.guildId='other';assert.deepEqual(await resolvePreviews(client,guildId,[key],{now}),[]);assert.equal(calls.length,2);
});
test('unavailable or malformed targets do not trigger Discord reads',async()=>{const client={guilds:{cache:new Map()}};assert.deepEqual(await resolvePreviews(client,guildId,[key],{now}),[]);assert.deepEqual(await resolvePreviews(client,guildId,['https://localhost'],{now}),[]);});

test('known GIF storage channel can be in a separate guild without permitting unrelated channels',async()=>{
 const owner={id:'other',members:{me:{}}};let reads=0;
 const channel={id:channelId,guildId:owner.id,guild:owner,permissionsFor:()=>({has:()=>true}),messages:{fetch:async()=>{reads++;return new Map([['msg',{attachments:new Map([[id,{id,url:sign(key)}]])}]]);}}};
 const client={guilds:{cache:new Map()},channels:{cache:new Map([[channelId,channel]])}};
 assert.deepEqual(await resolvePreviews(client,guildId,[key],{now}),[{key,url:sign(key)}]);assert.equal(reads,1);
 channel.permissionsFor=()=>({has:()=>false});assert.deepEqual(await resolvePreviews(client,guildId,[key],{now}),[]);assert.equal(reads,1);
});

test('preview diagnostics distinguish permissions, missing attachments and Discord failures without leaking URLs',async()=>{
 const events=[],owner={id:guildId,members:{me:{}}};const channel={id:channelId,guild:owner,guildId,permissionsFor:()=>({has:()=>false}),messages:{fetch:async()=>new Map()}};const client={channels:{cache:new Map([[channelId,channel]])},guilds:{cache:new Map()}};const opts={now,diagnostic:x=>events.push(x)};
 await resolvePreviews(client,guildId,[key],opts);assert.equal(events.pop().reason,'history_permission_missing');
 channel.permissionsFor=()=>({has:()=>true});await resolvePreviews(client,guildId,[key],opts);assert.deepEqual(events.pop(),{reason:'attachment_missing',missing:1,scanned:0});
 channel.messages.fetch=async()=>{throw Object.assign(new Error(sign(key)),{code:50001,status:403});};await resolvePreviews(client,guildId,[key],opts);assert.deepEqual(events.pop(),{reason:'history_permission_missing'});
});

test('original message ID is persisted and reused directly after restart',async()=>{const fs=require('node:fs'),os=require('node:os'),path=require('node:path');const dir=fs.mkdtempSync(path.join(os.tmpdir(),'gif-index-'));try{const indexFile=path.join(dir,'index.json'),messageId='1505016959584964800',message={id:messageId,attachments:new Map([[id,{id,url:sign(key)}]])},calls=[];const owner={id:guildId,members:{me:{}}},channel={id:channelId,guild:owner,guildId,permissionsFor:()=>({has:()=>true}),messages:{fetch:async opts=>{calls.push(opts);return opts.message?message:new Map([[messageId,message]]);}}};const client={channels:{cache:new Map([[channelId,channel]])},guilds:{cache:new Map()}};assert.equal((await resolvePreviews(client,guildId,[key],{now,indexFile})).length,1);assert.equal(JSON.parse(fs.readFileSync(indexFile))[key],messageId);assert.equal((await resolvePreviews(client,guildId,[key],{now,indexFile})).length,1);assert.equal(calls.length,2);assert.equal(calls[1].message,messageId);assert.equal(calls[1].force,true);}finally{fs.rmSync(dir,{recursive:true,force:true});}});
test('explicit message links use direct authenticated fetch, distinguish missing/signature and deny wrong guild',async()=>{
 const {resolveMessageImport}=require('../social-previews.js'),message='1505016959584964800',owner={id:guildId,members:{me:{}}},calls=[];
 const channel={id:channelId,guild:owner,guildId,permissionsFor:()=>({has:()=>true}),messages:{fetch:async opts=>{calls.push(opts);return {id:message,attachments:new Map([[id,{id,url:sign(key)}],[id2,{id:id2,url:'https://cdn.discordapp.com'+key2}]])};}}};
 const client={channels:{cache:new Map([[channelId,channel]])},guilds:{cache:new Map()}},job={token:'job',links:[{guild:guildId,channel:channelId,message}]};
 const result=await resolveMessageImport(client,guildId,job,{now});assert.deepEqual(result.messages,[{channel:channelId,message,status:'signature_invalid',items:[sign(key)]}]);assert.deepEqual(calls,[{message,cache:false,force:true}]);
 channel.messages.fetch=async()=>{throw Object.assign(Error('unknown'),{code:10008});};assert.equal((await resolveMessageImport(client,guildId,job,{now})).messages[0].status,'attachment_missing');
 job.links[0].guild='999999999999999999';assert.equal((await resolveMessageImport(client,guildId,job,{now})).messages[0].status,'channel_out_of_scope');
});
test('durable Dashboard hint resolves directly even without a local index',async()=>{
 const message='1505016959584964800',owner={id:guildId,members:{me:{}}},calls=[],channel={id:channelId,guild:owner,guildId,permissionsFor:()=>({has:()=>true}),messages:{fetch:async opts=>{calls.push(opts);return {id:message,attachments:new Map([[id,{id,url:sign(key)}]])};}}};
 const client={channels:{cache:new Map([[channelId,channel]])},guilds:{cache:new Map()}};
 assert.deepEqual(await resolvePreviews(client,guildId,[key],{now,indexFile:null,hints:{[key]:message}}),[{key,url:sign(key)}]);assert.equal(calls.length,1);assert.equal(calls[0].message,message);
});

test('full history page checks newer messages as well as older ones',async()=>{
 const messageId='1505016959584964999',calls=[],owner={id:guildId,members:{me:{}}};
 const page=new Map(Array.from({length:100},(_,i)=>{const mid=String(BigInt(id)-100n+BigInt(i));return [mid,{id:mid,attachments:new Map()}];}));
 const channel={id:channelId,guild:owner,guildId,permissionsFor:()=>({has:()=>true}),messages:{fetch:async opts=>{calls.push(opts);return opts.after?new Map([[messageId,{id:messageId,attachments:new Map([[id,{id,url:sign(key)}]])}]]):page;}}};
 const client={channels:{cache:new Map([[channelId,channel]])},guilds:{cache:new Map()}};
 assert.deepEqual(await resolvePreviews(client,guildId,[key],{now,indexFile:null}),[{key,url:sign(key)}]);assert.equal(calls.length,2);assert.ok(calls[1].after);
});
test('failed direct lookup is not falsely reported as a missing attachment',async()=>{
 const events=[],messageId='1505016959584964800',owner={id:guildId,members:{me:{}}};
 const channel={id:channelId,guild:owner,guildId,permissionsFor:()=>({has:()=>true}),messages:{fetch:async opts=>{if(opts.message)throw Object.assign(Error('private'),{status:503});return new Map();}}};
 const client={channels:{cache:new Map([[channelId,channel]])},guilds:{cache:new Map()}};
 await resolvePreviews(client,guildId,[key],{now,indexFile:null,hints:{[key]:messageId},diagnostic:x=>events.push(x)});
 assert.deepEqual(events,[{reason:'discord_temporarily_unavailable'}]);
});

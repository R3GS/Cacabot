const test = require('node:test');
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const {restoreWebhookAuthors,repairQuotes,resolveMessageAuthor,MAX_WEBHOOK_AUTHORS} = require('../quote-authors.js');
const guildId = '100000000000000001', channelId = '100000000000000002';
const messageId = '100000000000000003', userId = '100000000000000004';
const webhookId = '100000000000000005', other = '100000000000000006';
const hash = value => createHash('sha256').update(value).digest('hex');
const original = {id:42,texte:'Une phrase',authorId:webhookId,authorName:'old nick',isWebhook:true,imageUrl:'img',addedById:other,timestamp:123,channelId,messageUrl:'https://discord.com/channels/'+guildId+'/'+channelId+'/'+messageId};
const members = new Map([[userId,{id:userId,displayName:'Current Nick',user:{username:'person'}}]]);
const options = {guildId,webhookIds:new Set([webhookId]),members,aliases:new Map([[hash('old nick'),hash('current nick')]])};
test('identity mapping survives restart and keeps unrelated webhooks intact',()=>{
    const provenance = restoreWebhookAuthors({[messageId]:userId,bad:'bad'});
    assert.deepEqual(resolveMessageAuthor({id:messageId,webhookId,author:{id:webhookId}},provenance),{authorId:userId,isWebhook:false});
    assert.deepEqual(resolveMessageAuthor({id:other,webhookId,author:{id:webhookId}},provenance),{authorId:webhookId,isWebhook:true});
    assert.deepEqual(resolveMessageAuthor({id:messageId,author:{id:other}},provenance),{authorId:other,isWebhook:false});
    assert.equal(provenance.size,1);
});
test('existing quote migrated in place through exact message provenance, idempotent and lossless',()=>{
    const q={...original,authorName:'unknown old name'};
    const untouched={...q,id:43,isWebhook:false,authorId:other};
    const before={...q};
    const provenance=new Map([[messageId,userId]]);
    assert.equal(repairQuotes([q,untouched],{guildId,provenance}).repaired,1);
    assert.deepEqual(q,{...before,authorId:userId,isWebhook:false,sourceWebhookId:webhookId});
    assert.equal(untouched.authorId,other);
    assert.equal(repairQuotes([q,untouched],{guildId,provenance}).repaired,0);
});
test('confirmed alias recovery only on tracked Roulette webhook and unique exact member',()=>{
    const q={...original}; const unknown={...original,id:43,authorName:'unknown'};
    const foreign={...original,id:44,authorId:other};
    const future={...original,id:45,timestamp:Date.UTC(2027,0,3)};
    const legacy={...original,id:46,messageUrl:undefined};
    assert.deepEqual(repairQuotes([q,unknown,foreign,future,legacy],options),{repaired:2,unresolved:2});
    assert.equal(q.authorId,userId);assert.equal(legacy.authorId,userId);
    for(const entry of [unknown,foreign,future])assert.equal(entry.isWebhook,true);
    const ambiguous={...original};
    const duplicate=new Map([...members,[other,{id:other,displayName:'Current Nick',user:{username:'different'}}]]);
    assert.equal(repairQuotes([ambiguous],{...options,members:duplicate}).repaired,0);
    assert.deepEqual(ambiguous,original);
});
test('alias can resolve original nickname under current Roulette lock',()=>{
    const q={...original};
    const locked=new Map([[userId,{id:userId,displayName:'temporary',user:{username:'person'}}]]);
    assert.equal(repairQuotes([q],{...options,members:locked,locks:new Map([[userId,{originalNickname:'Current Nick'}]])}).repaired,1);
});
test('restore trims invalid entries and bounds storage',()=>{
    const data={};for(let i=0;i<MAX_WEBHOOK_AUTHORS+2;i++)data[String(100000000000000000n+BigInt(i))]=userId;
    const map=restoreWebhookAuthors(data);
    assert.equal(map.size,MAX_WEBHOOK_AUTHORS);
    assert.equal(map.has('100000000000000000'),false);
});

const test = require('node:test');
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const {restoreWebhookAuthors,repairQuotes,resolveMessageAuthor,confirmQuoteAuthor,MAX_WEBHOOK_AUTHORS} = require('../quote-authors.js');
const guildId = '100000000000000001', channelId = '100000000000000002';
const messageId = '100000000000000003', userId = '100000000000000004';
const webhookId = '100000000000000005', other = '100000000000000006';
const hash = value => createHash('sha256').update(value).digest('hex');
const original = {id:42,texte:'Une phrase',authorId:webhookId,authorName:'old nick',isWebhook:true,imageUrl:'img',addedById:other,timestamp:123,channelId,messageUrl:'https://discord.com/channels/'+guildId+'/'+channelId+'/'+messageId};
const rule = {guildId,quoteId:42,webhookId,anchors:[1,3,11,15,20,21,24,26]};
const options = {guildId,rule,previousAliases:new Set([hash('old nick')])};
const anchors = () => [1,3,11].map(id=>({id,authorId:userId,isWebhook:false}));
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
    assert.deepEqual(q,{...before,authorId:userId,isWebhook:false,sourceWebhookId:webhookId,authorEvidence:'message'});
    assert.equal(untouched.authorId,other);
    assert.equal(repairQuotes([q,untouched],{guildId,provenance}).repaired,0);
});
test('confirmed quote is repaired only by consensus of direct quote author IDs',()=>{
    const q={...original}; const sameAlias={...original,id:43};
    const sameWebhook={...original,id:44,authorName:'another nickname'};
    const data=[q,sameAlias,sameWebhook,...anchors()];
    assert.deepEqual(repairQuotes(data,options),{repaired:1,reverted:0,unresolved:2});
    assert.equal(q.authorId,userId);assert.equal(q.authorEvidence,'confirmed-quote');
    assert.equal(sameAlias.isWebhook,true);assert.equal(sameWebhook.isWebhook,true);
    assert.deepEqual(repairQuotes(data,options),{repaired:0,reverted:0,unresolved:2});
});
test('conflicting or insufficient anchor IDs and wrong webhook prevent historical assignment',()=>{
    for(const a of [[...anchors(),{id:15,authorId:other,isWebhook:false}],anchors().slice(0,2)]) {
        const q={...original};assert.equal(repairQuotes([q,...a],options).repaired,0);assert.deepEqual(q,original);
    }
    const wrong={...original,authorId:other};
    assert.equal(repairQuotes([wrong,...anchors()],options).repaired,0);
});
test('undo unsafe previous alias assignment, never infer from a shared alias',()=>{
    const old={...original,id:44,sourceWebhookId:webhookId,authorId:other,isWebhook:false};
    const verified={...old,id:45,authorEvidence:'message'};
    const ordinary={...old,id:46,sourceWebhookId:undefined};
    const newer={...old,id:47,timestamp:Date.UTC(2027,0,3)};
    assert.deepEqual(repairQuotes([old,verified,ordinary,newer],options),{repaired:0,reverted:1,unresolved:1});
    assert.equal(old.authorId,webhookId);assert.equal(old.isWebhook,true);
    assert.equal(verified.authorId,other);assert.equal(ordinary.authorId,other);assert.equal(newer.authorId,other);
    assert.equal(repairQuotes([old],options).reverted,0);
});
test('exact source evidence beats the old alias and explicit moderator assignment survives restarts',()=>{
    const q={...original,id:44,sourceWebhookId:webhookId,authorId:other,isWebhook:false};
    const provenance=new Map([[messageId,userId]]);
    assert.equal(repairQuotes([q],{...options,provenance}).repaired,1);
    assert.equal(q.authorId,userId);
    assert(confirmQuoteAuthor(q,other,'moderator'));
    assert.equal(repairQuotes([q],{...options,provenance}).repaired,0);
    assert.equal(q.authorId,other);assert.equal(q.authorEvidence,'moderator');
    assert.equal(confirmQuoteAuthor({authorId:userId,isWebhook:false},other,'moderator'),false);
});
test('restore trims invalid entries and bounds storage',()=>{
    const data={};for(let i=0;i<MAX_WEBHOOK_AUTHORS+2;i++)data[String(100000000000000000n+BigInt(i))]=userId;
    const map=restoreWebhookAuthors(data);
    assert.equal(map.size,MAX_WEBHOOK_AUTHORS);
    assert.equal(map.has('100000000000000000'),false);
});

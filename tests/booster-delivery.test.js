'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {isExpiredInteraction,editPublicBoosterPanel,notifyBoosterError}=require('../booster-delivery');
test('public booster edits original message without interaction webhook',async()=>{const payload={embeds:[],attachments:[]};const message={id:'123',edit:async p=>{assert.equal(p,payload);return {id:'123'};}};assert.equal((await editPublicBoosterPanel(message,payload)).id,'123');});
test('expired webhook uses one channel notification',async()=>{let calls=0;const target={isRepliable:()=>true,deferred:true,channel:{},followUp:async()=>{throw Object.assign(new Error('Unknown Webhook'),{code:10015});}};await notifyBoosterError(target,'Aucun débit','123',async(ch,p)=>{calls++;assert.equal(ch,target.channel);assert.deepEqual(p.allowedMentions.users,['123']);});assert.equal(calls,1);});
test('successful private reply does not send duplicate',async()=>{await notifyBoosterError({isRepliable:()=>true,reply:async()=>{},channel:{}},'error','123',async()=>assert.fail('duplicate'));assert.ok(isExpiredInteraction({code:50027}));});

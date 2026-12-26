'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {EventEmitter}=require('node:events');
const trace=require('../arcade-visual-trace');
test('private trace records gateway and writes without URLs, content, or other player data',()=>{
 const client=new EventEmitter();
 const session={privateForceOwner315:'owner',channel:{id:'private',client,messages:{fetch:async()=>{throw Error('not available');}}}};
 const message={id:'123',content:'SECRET CONTENT',attachments:new Map([['9',{id:'9',size:10,url:'https://cdn.discordapp.com/attachments/1/9/card.png?SECRET_TOKEN'}]]),embeds:[{title:'SECRET CARD',image:{url:'https://cdn.discordapp.com/attachments/1/9/card.png?SECRET_TOKEN'}}]};
 trace.publish(session,message,{embeds:[{image:{url:'attachment://card.png'}}]});
 trace.write(session,message.id,{components:[]},'edit');
 client.emit('raw',{t:'MESSAGE_UPDATE',d:{channel_id:'private',id:'123',embeds:[],content:'SECRET CONTENT'}});
 const entries=trace.report('private').split('\n').map(JSON.parse);
 assert.deepEqual(entries.map(e=>e.event),['POST','PATCH edit','MESSAGE_UPDATE']);
 assert.equal(entries[0].media[0][0],'9');
 assert.deepEqual(entries[0].attachments,[{id:'9',size:10}]);
 assert(!trace.report('private').includes('SECRET'));
 trace.publish({channel:{id:'public',client}},message,{embeds:[{image:{url:'attachment://card.png'}}]});
 assert.equal(trace.report('public'),'');
});

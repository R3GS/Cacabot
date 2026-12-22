'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {outboundEmbeds,requiredMedia,assertComplete,sendVisual}=require('../arcade-visuals');
const url='https://cdn.discordapp.com/attachments/123/456/card.png?ex=123';
test('external Discord CDN image is not a required local upload',async()=>{
 const embeds=[{image:{url}}];
 assert.deepEqual(outboundEmbeds(embeds),embeds);
 assert.deepEqual(requiredMedia(embeds),[]);
 assert.doesNotThrow(()=>assertComplete({embeds}));
 let sent;
 const message={id:'1'};
 assert.equal(await sendVisual({channel:{send:async p=>{sent=p;return message;}}},{embeds}),message);
 assert.equal(sent.embeds[0].image.url,url);
});
test('existing Discord upload remains a local attachment',()=>{
 const embeds=outboundEmbeds([{image:{url}}],[{name:'card.png',url}]);
 assert.equal(embeds[0].image.url,'attachment://card.png');
 assert.throws(()=>assertComplete({embeds}),{code:'ARCADE_VISUAL_INVALID'});
 assert.doesNotThrow(()=>assertComplete({embeds},[{name:'card.png'}]));
});
test('explicit local Canvas reference still requires nonempty bytes',()=>{
 const embeds=outboundEmbeds([{image:{url:'attachment://lobby.png'}}]);
 assert.throws(()=>assertComplete({embeds,files:[{name:'lobby.png',attachment:Buffer.alloc(0)}]}),{code:'ARCADE_VISUAL_INVALID'});
 assert.doesNotThrow(()=>assertComplete({embeds,files:[{name:'lobby.png',attachment:Buffer.from('canvas')}]}));
});

test('component-only edit preserves a remote image without requiring an upload',async()=>{
 const {editVisual,cachedEmbeds}=require('../arcade-visuals');
 const {normalizeArcadeEdit}=require('../arcade-attachments');
 const message={id:'2',embeds:[{image:{url}}],attachments:new Map()};
 let edits=0;
 const session={channel:{messages:{edit:async(id,p)=>{edits++;assert.equal(id,'2');assert.equal(p.embeds,undefined);return message;}}}};
 assert.equal(await editVisual(session,message,{components:[]},normalizeArcadeEdit),message);
 assert.equal(edits,1);
 assert.equal(cachedEmbeds(session,message)[0].image.url,url);
});

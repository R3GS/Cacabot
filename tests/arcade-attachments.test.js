'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {normalizeArcadeEdit}=require('../arcade-attachments');
const msg=(...a)=>({attachments:new Map(a.map(x=>[x.id,x]))});
const file=(id,name)=>({id,name,url:'https://cdn.discordapp.com/attachments/1/'+id+'/'+name+'?ex=1'});
const image=name=>({image:{url:'attachment://'+name}});
test('new round upload replaces previous canvas rather than accumulating files',()=>{const old=msg(file('1','phrase.png'),file('2','obsolete.jpg'));const out=normalizeArcadeEdit({embeds:[image('phrase.png')],files:[{name:'phrase.png'}]},old);assert.deepEqual(out.attachments,[]);assert.equal(out.embeds[0].image.url,'attachment://phrase.png');});
test('text updates retain exactly the referenced canvas and discard duplicate old uploads',()=>{const old=msg(file('1','phrase.png'),file('2','phrase.png'),file('3','other.jpg'));const out=normalizeArcadeEdit({embeds:[image('phrase.png')]},old);assert.deepEqual(out.attachments,[{id:'2'}]);});
test('multiple intentional embedded canvases stay linked',()=>{const old=msg(file('1','lobby.png'),file('2','members.png'));assert.deepEqual(normalizeArcadeEdit({embeds:[image('lobby.png'),image('members.png')]},old).attachments,[{id:'1'},{id:'2'}]);});
test('CDN URL gets relinked to the actual retained attachment',()=>{const a=file('1','presentation.png');const out=normalizeArcadeEdit({embeds:[{image:{url:a.url}}]},msg(a));assert.deepEqual(out.attachments,[{id:'1'}]);assert.equal(out.embeds[0].image.url,'attachment://presentation.png');});
test('component-only updates leave attachments alone; text replacement clears old images',()=>{const old=msg(file('1','old.png'));assert.deepEqual(normalizeArcadeEdit({components:[]},old),{components:[]});assert.deepEqual(normalizeArcadeEdit({embeds:[{title:'Done'}]},old).attachments,[]);});
test('missing embed image is rejected instead of silently publishing text',()=>{assert.throws(()=>normalizeArcadeEdit({embeds:[{title:'Vote',...image('missing.png')}]},msg()),/pièce jointe manquante/);});


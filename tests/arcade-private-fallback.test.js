'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const source=fs.readFileSync(require.resolve('../play.js'),'utf8');
test('Undercover fallback stays in ephemeral interaction and reveals only assigned card',()=>{
 const block=source.split("if(op==='undercoverCard'){")[1].split("if(op==='undercoverHistory'")[0];
 assert.match(block,/deferReply\(\{flags:MessageFlags.Ephemeral\}\)/);
 assert.match(block,/retryRender/);
 assert.match(block,/state.cards.get\(user\).name/);
 assert.match(block,/files:jpg\?/);
 assert.doesNotMatch(block,/state.roles|channel.send/);
});
test('Devine fallback retains controls and does not clear a newer render promise',()=>{
 const block=source.split('async function devinePrivatePayload(')[1].split('function devineSecretControls315')[0];
 assert.match(block,/state.secretCanvasPromise===pending/);
 assert.match(block,/retryRender/);
 assert.match(block,/escapeText\(state.card.name\)/);
 assert.match(block,/attachments:\[\],files:\[\],components/);
});

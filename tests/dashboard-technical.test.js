'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createTechnical}=require('../dashboard-technical');
test('CPU, bounded event categories, immutable snapshots, acknowledgement and persistent retries',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'tech-')),file=path.join(dir,'queue.json');let now=Date.now(),ticks=0n,used=0;
 try{
  const args={clock:()=>now,monotonic:()=>ticks,cpu:()=>({user:used,system:0}),file};
  const t=createTechnical(args);
  t.error('SECRET');t.error('SECRET');t.backup('local','success',123,5,'verified');ticks=2000000000n;used=1000000;
  const sent=t.snapshot();assert.equal(sent.cpuTenths,500);assert.equal(sent.events[0].count,2);assert.equal(sent.events[0].category,'other');assert.equal(JSON.stringify(sent).includes('SECRET'),false);
  t.error('SECRET');t.acknowledge(sent);const restarted=createTechnical(args);assert.equal(restarted.snapshot().events[0].count,3);assert.equal(restarted.snapshot().events.length,1);
  restarted.acknowledge(restarted.snapshot());assert.equal(createTechnical(args).snapshot().events.length,0);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('bounded outage queue reports losses without fabricating events',()=>{
 const t=createTechnical({limit:2});t.error('runtime');t.error('discord');t.error('node');assert.equal(t.snapshot().dropped,1);assert.equal(t.snapshot().events.length,2);
});

 test('GIF diagnostic categories survive technical snapshot and acknowledgement',()=>{const {createTechnical}=require('../dashboard-technical.js');const tech=createTechnical();for(const reason of ['channel_unavailable','channel_out_of_scope','history_permission_missing','attachments_unresolved','discord_request_failed'])tech.error('gif_'+reason);tech.error('gif_attachments_unresolved');const snap=tech.snapshot();assert.equal(snap.events.length,5);assert.equal(snap.events.find(e=>e.category==='gif_attachments_unresolved').count,2);tech.acknowledge(snap);assert.equal(tech.snapshot().events.length,0);});

test('specific duplicate and GIF diagnostics stay allowlisted',()=>{
 const t=createTechnical();for(const category of ['duplicate_alert','duplicate_interaction_replay','duplicate_interaction_busy','gif_discord_temporarily_unavailable','gif_index_write_failed'])t.error(category);
 assert.equal(t.snapshot().events.length,5);assert.ok(t.snapshot().events.every(e=>e.category!=='other'));
});

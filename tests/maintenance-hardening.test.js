'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const read=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8');
test('maintenance: message et arrêt des nouvelles interactions',()=>{
 const s=read('index.js');
 assert.match(s,/Cacabot est en train de se mettre à jour, réessaie dans 30 secondes !/);
 assert.match(s,/interactionCreate[\s\S]*?if \(arretEnCours\)/);
});
test('tribunal: autorisation actuelle et confirmation consommée avant réseau',()=>{
 const s=read('security.js');
 assert.match(s,/startsWith\('bt_'\) && !peutModerer\(interaction.member\)/);
 const confirm=s.slice(s.indexOf("startsWith('bt_confirm_')"));
 assert.ok(confirm.indexOf('bantempSessions.delete(sessionId)')<confirm.indexOf('await interaction.update'));
});

test('direct moderation: confirmation consumed before network',()=>{const s=read('security.js');for(const [kind,action] of [['ban','confirm'],['kick','confirm'],['mute','duration']]){const block=s.slice(s.indexOf("startsWith('"+kind+"_"+action+"_')"));const consume=block.indexOf(kind+'Sessions.delete(sessionId)'),ack=block.indexOf('await interaction.deferUpdate()'),fetch=block.indexOf('await interaction.guild.members.fetch');assert.ok(consume>=0&&consume<ack&&ack<fetch,kind);}});

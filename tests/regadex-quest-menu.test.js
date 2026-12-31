'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {personalQuestFields,questProgressBar,questSectionDivider}=require('../regadex-quest-menu');
const P315=require('../regadex315');
const fs=require('node:fs'),path=require('node:path');
test('daily and weekly quests render as two rows of three fields',()=>{
    const quests=P315.ensureQuests({},'123','2026-12-31','2026-12-28');
    const before=JSON.stringify(quests);
    const fields=personalQuestFields(quests,1799000000);
    assert.deepEqual(fields.map(f=>f.inline),[false,true,true,true,false,false,true,true,true]);
    assert.match(fields[0].name,/quotidiennes · 0\/3/);
    assert.deepEqual(fields[4],questSectionDivider());
    assert.match(fields[5].name,/hebdomadaires · 0\/3/);
    assert.match(fields[5].value,/<t:1799000000:R>/);
    for(const [kind,index] of [['daily',1],['weekly',6]]){
        quests[kind].items.forEach((q,i)=>{
            assert.ok(fields[index+i].name.length<=25);
            assert.ok(fields[index+i].value.includes('0/'+q.target));
            assert.ok(fields[index+i].value.includes('+'+q.reward+' pts'));
        });
    }
    assert.equal(JSON.stringify(quests),before);
});
test('completed quest shows earned reward, count and full bar',()=>{
    const quests=P315.ensureQuests({},'123','2026-12-31','2026-12-28');
    const q=quests.daily.items[0];
    q.claimed=true;q.progress=q.target;
    const fields=personalQuestFields(quests,1799000000);
    assert.match(fields[0].name,/1\/3/);
    assert.match(fields[1].name,/^✅ /);
    assert.match(fields[1].value,/█████/);
    assert.ok(fields[1].value.includes('+'+q.reward+' pts obtenus'));
    assert.doesNotMatch(fields[1].value,/✅/);
});
test('progress bars never display full before completion',()=>{
    assert.equal(questProgressBar(299,300),'████░');
    assert.equal(questProgressBar(0,3),'░░░░░');
    assert.equal(questProgressBar(3,3),'█████');
    assert.equal(questProgressBar(4,3),'█████');
    assert.equal(questProgressBar(0,0),'░░░░░');
});
test('the unified menu keeps community and fidelity, with only three navigation buttons',()=>{
    const src=fs.readFileSync(path.join(__dirname,'../tcg.js'),'utf8');
    const start=src.indexOf("case 'quest':case 'daily':case 'weekly':case 'community':{");
    const end=src.indexOf("case 'fidelity':{",start);
    assert.ok(start>=0&&end>start);
    const block=src.slice(start,end);
    assert.match(block,/row315\(buildAccueilButton\(uid\),btn315\(uid,'fidelity','Fidélité','🔥',ButtonStyle.Success\),buildCloseButton\(uid\)\)/);
    assert.match(block,/personalQuestFields\(quests,week.nextResetTs\)/);
    assert.match(block,/Quête communautaire/);
    assert.match(block,/Fidélité quotidienne/);
    assert.doesNotMatch(block,/menuRows315|questButton|Les récompenses des quêtes personnelles/);
    assert.equal((block.match(/questSectionDivider\(\)/g)||[]).length,2);
});

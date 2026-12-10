'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const Q=require('../launch-qol.js');
const src=fs.readFileSync(path.join(__dirname,'..','play.js'),'utf8');
const start=src.indexOf('const ARCADE_PODIUM_GAMES'),end=src.indexOf('async function rewardMinigameWinners',start);
const a=src.indexOf('function validArcadeRewardRecord315'),b=src.indexOf('async function retryArcadeRewards315',a);
const api=new Function('PLAY_CHANNEL_ID','REGAIA_GUILD_ID',src.slice(start,end)+src.slice(a,b)+'\nreturn {arcadeRewardGroups,arcadeRewardsEnabled315,validArcadeRewardRecord315};')('public','guild');
const ids=Array.from({length:6},(_,i)=>String(i+1).repeat(18));
for(const game of ['vitrine','cavale','devine','undercover','classement','fmk']){
    test(game+' : barème, test isolé, activité et reprise',()=>{
        const s={game,channel:{id:'public',guildId:'guild'},bots:new Map([[ids[5],{}]]),players:new Map(ids.map(id=>[id,{}])),rewardActivity315:new Set([ids[0],ids[1],ids[2],ids[4],ids[5]]),optedOut:new Set([ids[4]])};
        const podium=['vitrine','cavale','classement','fmk'].includes(game);
        const groups=api.arcadeRewardGroups(s,[ids[0]],[{user:ids[0],rank:1},{user:ids[1],rank:1},{user:ids[2],rank:3},{user:ids[3],rank:2}]);
        assert.equal(groups[0].points,15);assert.equal(groups[0].gems,3);
        assert.deepEqual(groups[0].ids,podium?ids.slice(0,2):[ids[0]]);
        if(podium){assert.deepEqual(groups[1].ids,[]);assert.deepEqual(groups[2].ids,[ids[2]]);}
        assert.ok(!groups.flatMap(g=>g.ids).some(id=>ids.slice(3).includes(id)));
        assert.ok(api.arcadeRewardsEnabled315(s));
        for(const flag of ['test','forced','canvasPreview'])assert.equal(api.arcadeRewardsEnabled315({...s,[flag]:true}),false);
        const record={public315:true,channelId:'public',guildId:'guild',rewardVersion315:2,groups};
        assert.ok(api.validArcadeRewardRecord315('play-abc-def-123-'+game,record));
        assert.equal(api.validArcadeRewardRecord315('play-abc-def-123-'+game,{...record,groups:[{...groups[0],points:999}]}),false);
    });
}
test('anti répétition : priorité aux nouveautés, puis aux plus anciennes, sans blocage',()=>{
    const h={};Q.remember(h,'cards',['a','b'],3);assert.deepEqual(Q.preferFresh(['b','c','a'],h.cards),['c','a','b']);
    Q.remember(h,'cards',['a','d'],3);assert.deepEqual(h.cards,['b','a','d']);
});
test('calendrier : dimanche et changement de semaine sans mutation',()=>{
    const order=['a','b','c','d','e','f'];const rows=Q.weekRows('2026-12-13',order);
    assert.equal(rows[0].date,'2026-12-07');assert.equal(rows[6].sunday,true);
    assert.equal(Q.weekRows('2026-12-14',[])[0].game,null);assert.deepEqual(order,['a','b','c','d','e','f']);
});
test('historique : privé, échange dans les deux sens et récompenses',()=>{
    const d={economyAudit315:[{action:'trade',uid:'a',partner:'b',at:10,pointsIn:2,pointsOut:4},{action:'market',uid:'c',at:20}],minigameRewardLedger:{'play-x':{userId:'b',timestamp:30,points:15,gems:3}}};
    const h=Q.personalHistory(d,'b');assert.equal(h.length,2);assert.equal(h[0].points,15);assert.equal(h[1].pointsIn,4);assert.equal(h[1].pointsOut,2);
});
test('canvas : chargements simultanés mutualisés et erreur récupérable',async()=>{
    const map=new Map();let calls=0;
    const load=()=>{calls++;return 42;};
    assert.deepEqual(await Promise.all([Q.coalesce(map,'x',load),Q.coalesce(map,'x',load)]),[42,42]);assert.equal(calls,1);
    await assert.rejects(Q.coalesce(map,'x',()=>{throw Error('missing');}));assert.equal(map.size,0);
});

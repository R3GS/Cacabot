'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const play=fs.readFileSync(path.join(__dirname,'..','play.js'),'utf8');
const roulette=fs.readFileSync(path.join(__dirname,'..','roulette.js'),'utf8');
const index=fs.readFileSync(path.join(__dirname,'..','index.js'),'utf8');
const channel={id:'1575601558458994758',guildId:'720057528351850547'};
const build=new Function("const PLAY_CHANNEL_ID='1575601558458994758',REGAIA_GUILD_ID='720057528351850547';const sessions=new Map();let playReady=true,activeSnapshots315={};"+play.slice(play.indexOf('function arcadeTextMalusSuspended315('),play.indexOf('function specialFor315('))+"return {check:arcadeTextMalusSuspended315,set:s=>{if(s)sessions.set(PLAY_CHANNEL_ID,s);else sessions.delete(PLAY_CHANNEL_ID);},startup:(record)=>{playReady=false;activeSnapshots315={[PLAY_CHANNEL_ID]:record};},ready:()=>{playReady=true;}};");
test('Arcade exempts only the public salon for the whole active session',()=>{
    const s=build();assert.equal(s.check(channel),false);
    for(const phase of ['opening','lobby','ballot','starting','pick','rating','game','intermission','continue']){
        s.set({phase});assert.equal(s.check(channel),true,phase);
        assert.equal(s.check({...channel,id:'other'}),false);
        assert.equal(s.check({...channel,guildId:'other'}),false);
    }
    s.set({phase:'closed'});assert.equal(s.check(channel),false);
    s.set({phase:'game',canvasPreview:true});assert.equal(s.check(channel),false);
    s.set({phase:'game',test:true});assert.equal(s.check(channel),false);
});
test('restoring an Arcade snapshot protects messages before the session is decoded',()=>{
    const s=build();s.startup({version:1,data:{phase:'game'}});
    assert.equal(s.check(channel),true);s.ready();assert.equal(s.check(channel),false);
    s.set({phase:'game',restoring315:true});assert.equal(s.check(channel),true);
    s.set({phase:'closed'});assert.equal(s.check(channel),false);
});
test('roulette uses the active Arcade state while keeping normal channel exclusions',()=>{
    const s=build(),bridge={arcadeTextMalusSuspended315:s.check};
    const check=new Function('bridge',roulette.slice(roulette.indexOf('const ROULETTE_WEBHOOK_EXCLUS'),roulette.indexOf('const ROULETTE_EMOJIS_ALEATOIRES'))+'return estSalonExcluMalusTexte;')(bridge);
    assert.equal(check(channel),false);s.set({phase:'lobby'});assert.equal(check(channel),true);
    assert.equal(check({id:'other',parentId:'1572459715831664700'}),true);
    s.set({phase:'closed'});assert.equal(check(channel),false);
    assert.match(index,/initRouletteBridge\(\{\s*arcadeTextMalusSuspended315,/);
});

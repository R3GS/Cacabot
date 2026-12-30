'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const A=require('../arcade-admin.js');
const src=fs.readFileSync(path.join(__dirname,'..','play.js'),'utf8');
const {GUIDES,MIN_PLAYERS}=new Function(src.slice(src.indexOf('const GUIDES ='),src.indexOf('const PROMPT_BLANK'))+'\nreturn {GUIDES,MIN_PLAYERS};')();
test('nine pages, six games, actual minimum players',()=>{
    const pages=A.pageSpecs(GUIDES,MIN_PLAYERS);
    assert.equal(pages.length,9);assert.equal(pages.filter(p=>p.type==='game').length,6);
    assert.equal(pages.find(p=>p.title==='Undercover').min,3);
});
test('Paris cutoff, summer and winter, dates and year rollover',()=>{
    assert.equal(A.parisCutoff('2026-12-10',1290),Date.parse('2026-12-10T20:30:00Z'));
    assert.equal(A.parisCutoff('2027-07-10',1290),Date.parse('2027-07-10T19:30:00Z'));
    assert.equal(A.parisCutoff('2027-03-28',1260),Date.parse('2027-03-28T19:00:00Z'));
    assert.equal(A.parisCutoff('2026-12-10',1365),Date.parse('2026-12-10T21:45:00Z'));
    assert.equal(A.parisCutoff('2027-07-10',1365),Date.parse('2027-07-10T20:45:00Z'));
    assert.equal(A.validDate('2026-02-31'),false);assert.equal(A.addDays('2026-12-31',1),'2027-01-01');
});
test('override validation and preservation across weeks',()=>{
    const input={'2026-12-10':{game:'vote',endMinute:1290},'2026-12-14':{game:'cavale',endMinute:1290},'2026-12-15':{game:'unknown',endMinute:1290},'2026-12-16':{game:'fmk',endMinute:1300}};
    assert.deepEqual(A.cleanOverrides(input,GUIDES,'2026-12-14'),{'2026-12-14':{game:'cavale',endMinute:1395}});
});
const build=new Function('ArcadeAdmin315','GUIDES',"let playReady=true;let now={year:'2026',month:'12',day:'10',hour:'20',minute:'0'};let scheduleState={started:{},daily:{},overrides315:{}};const retryRestoreChannels315=new Set();const sessions=new Map(),PLAY_CHANNEL_ID='public',unused=0;const localParisParts=()=>now,localDateKey=p=>p.year+'-'+p.month+'-'+p.day;const ensureScheduleWeek=()=>{},saveScheduleState=()=>{},weekdayGame=()=> 'fmk';let launches=[];const launchScheduledSession=async(_,p)=>{launches.push(p);return true};"+src.slice(src.indexOf('function specialFor315('),src.indexOf('function canChangeSpecial315('))+src.slice(src.indexOf('function plannedGame315('),src.indexOf('function arcadeHubData315'))+src.slice(src.indexOf('async function tickPlaySchedule315('),src.indexOf('async function startPlayScheduler'))+"return {run:async(h,m,override,started=false,day='10')=>{now.day=day;now.hour=String(h);now.minute=String(m);const date='2026-12-'+day;scheduleState.started=started?{[date]:true}:{};scheduleState.overrides315=override?{[date]:override}:{};launches=[];await tickPlaySchedule315({});return launches;}};");
test('special replaces ordinary game, including Sunday, and no duplicate launch',async()=>{
    const S=build(A,GUIDES);
    assert.deepEqual(await S.run(21,30,{game:'cavale',endMinute:1290}),[{game:'cavale',sunday:false,dateKey:'2026-12-10',special:true}]);
    assert.deepEqual(await S.run(23,14,{game:'vote',endMinute:1290}),[{game:null,sunday:true,dateKey:'2026-12-10',special:true}]);
    assert.deepEqual(await S.run(21,30,{game:'undercover',endMinute:1290},false,'13'),[{game:'undercover',sunday:false,dateKey:'2026-12-13',special:true}]);
    assert.deepEqual(await S.run(23,15,{game:'vote',endMinute:1290}),[]);
    assert.deepEqual(await S.run(21,29,null),[]);
    assert.equal((await S.run(21,30,null)).length,1);
    assert.equal((await S.run(22,44,null)).length,1);
    assert.deepEqual(await S.run(22,45,null),[]);
    assert.deepEqual(await S.run(21,30,null,true),[]);
});

test('actual public window closes at the correct minute and preserves restored cutoff',()=>{
    const src2=src.slice(src.indexOf('function publicCutoff('),src.indexOf('function publicDayLimitReached('));
    const {publicCutoff,publicWindowOpen}=new Function('ArcadeAdmin315','isScheduledPublic',src2+'return {publicCutoff,publicWindowOpen};')(A,s=>s.scheduled&&!s.test);
    const s={scheduled:true,scheduleDate:'2026-12-10'};
    assert.equal(publicCutoff(s),Date.parse('2026-12-10T21:45:00Z'));
    assert.equal(publicWindowOpen(s,Date.parse('2026-12-10T21:44:59Z')),true);
    assert.equal(publicWindowOpen(s,Date.parse('2026-12-10T21:45:00Z')),false);
    assert.equal(publicCutoff({...s,publicCutoffAt:123}),123);
    assert.equal(publicCutoff({scheduled:true,special315:true,scheduleDate:'2026-12-10'}),Date.parse('2026-12-10T22:15:00Z'));
});

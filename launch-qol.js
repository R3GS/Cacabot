'use strict';
// Pure helpers: no Discord access and no mutation during previews.
function preferFresh(items,recent=[],key=x=>x){
    const rank=new Map(recent.map((k,i)=>[k,i]));
    return [...items].sort((a,b)=>(rank.get(key(a))??-1)-(rank.get(key(b))??-1));
}
function remember(history,scope,values,limit=120){
    const old=Array.isArray(history[scope])?history[scope]:[];
    const keys=[...new Set(values.filter(x=>typeof x==='string'&&x.length>0&&x.length<=1000))];
    history[scope]=[...old.filter(x=>!keys.includes(x)),...keys].slice(-limit);
    return history[scope];
}
function mondayKey(key){
    const date=new Date(key+'T12:00:00Z');
    date.setUTCDate(date.getUTCDate()-((date.getUTCDay()+6)%7));
    return date.toISOString().slice(0,10);
}
function weekRows(key,order){
    const monday=mondayKey(key);
    return Array.from({length:7},(_,i)=>{
        const date=new Date(monday+'T12:00:00Z');date.setUTCDate(date.getUTCDate()+i);
        return {date:date.toISOString().slice(0,10),game:i===6?null:order[i]||null,sunday:i===6};
    });
}
function personalHistory(data,uid){
    const rows=[];
    for(const entry of Array.isArray(data.economyAudit315)?data.economyAudit315:[]){
        if(!entry||entry.action==='anomaly'||!Number.isFinite(entry.at))continue;
        if(entry.uid===uid)rows.push({...entry});
        else if(entry.action==='trade'&&entry.partner===uid)rows.push({...entry,uid,partner:entry.uid,given:entry.received,received:entry.given,pointsOut:entry.pointsIn,pointsIn:entry.pointsOut});
    }
    for(const [key,entry] of Object.entries(data.minigameRewardLedger||{})){
        if(entry?.userId!==uid||!Number.isFinite(entry.timestamp))continue;
        rows.push({at:entry.timestamp,action:'minigame',points:entry.points,gems:entry.gems,source:key.startsWith('play-')?'Arcade':'Mini-jeu quotidien'});
    }
    return rows.sort((a,b)=>b.at-a.at);
}
function coalesce(inflight,key,load){
    if(inflight.has(key))return inflight.get(key);
    const task=Promise.resolve().then(load).finally(()=>{if(inflight.get(key)===task)inflight.delete(key);});
    inflight.set(key,task);return task;
}
module.exports={preferFresh,remember,mondayKey,weekRows,personalHistory,coalesce};

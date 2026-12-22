'use strict';
// Bounded, aggregate-only telemetry for the owner dashboard. Never records chat content.
const GUILD_ID='720057528351850547';
const CHANNEL_LIMIT=250, SUGGESTION_LIMIT=100, DAYS=14, MAX=1000000000;
const idOk=id=>typeof id==='string'&&/^\d{17,20}$/.test(id);
const formatter=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit'});
const dayKey=ms=>formatter.format(ms);
const count=v=>Number.isSafeInteger(v)&&v>=0?Math.min(MAX,v):0;
const object=v=>v&&typeof v==='object'&&!Array.isArray(v)?v:{};
const statuses=new Set(['en_attente','acceptee','etude','developpement','refusee']);
const suggestionStatus=v=>statuses.has(v)?v:'unknown';
function restoreCommunity(raw,now=Date.now()){
    const today=dayKey(now), dates=Object.keys(object(raw?.days)).filter(d=>/^\d{4}-\d{2}-\d{2}$/.test(d)&&d<=today).sort().slice(-DAYS);
    const cutoff=new Date(Date.parse(today+'T00:00:00Z')-(DAYS-1)*86400000).toISOString().slice(0,10);
    const days={};
    for(const d of dates.filter(d=>d>=cutoff)){
        days[d]=Object.fromEntries(Object.entries(object(raw.days[d])).filter(([id,v])=>idOk(id)&&Array.isArray(v)&&v.length===3).slice(0,CHANNEL_LIMIT).map(([id,v])=>[id,v.map(count)]));
    }
    // Only positive historical durations prove that an older snapshot was sampled.
    const voiceDates=Object.keys(days).filter(d=>(Array.isArray(raw?.voiceDates)&&raw.voiceDates.includes(d))||Object.values(days[d]).some(v=>v[2]>0));
    return {since:Number.isSafeInteger(raw?.since)&&raw.since>0&&raw.since<=now?raw.since:now,days,voiceDates};
}
function dayBucket(state,now){
    const date=dayKey(now);
    if(!Object.hasOwn(state.days,date)){
        state.days[date]={};
        const cutoff=new Date(Date.parse(date+'T00:00:00Z')-(DAYS-1)*86400000).toISOString().slice(0,10);
        for(const day of Object.keys(state.days))if(day<cutoff||day>date)delete state.days[day];
        state.voiceDates=(state.voiceDates||[]).filter(d=>Object.hasOwn(state.days,d));
    }
    return state.days[date];
}
function increment(state,id,index,amount,now){
    if(!idOk(id)||!Number.isSafeInteger(amount)||amount<=0)return;
    const day=dayBucket(state,now);
    if(!Object.hasOwn(day,id)){
        if(Object.keys(day).length>=CHANNEL_LIMIT)return;
        day[id]=[0,0,0];
    }
    day[id][index]=Math.min(MAX,day[id][index]+amount);
}
function recordCommunityMessage(state,message,now=Date.now()){
    if(message.guildId!==GUILD_ID||!message.author||message.webhookId)return;
    const id=message.channel?.isThread?.()?message.channel.parentId:message.channelId;
    increment(state,id,message.author.bot?1:0,1,now);
}
function buildCommunitySnapshot(state,guild,suggestions,previous,now=Date.now()){
    if(!guild||guild.id!==GUILD_ID||guild.available===false)return null;
    dayBucket(state,now);
    const channels=Array.from(guild.channels.cache.values()).filter(c=>[0,2,5,13,15,16].includes(c.type)&&idOk(c.id))
        .sort((a,b)=>(a.rawPosition??0)-(b.rawPosition??0)||a.id.localeCompare(b.id));
    const selected=channels.slice(0,CHANNEL_LIMIT);
    const ids=new Set(selected.map(c=>c.id));
    const occupants=new Map();
    for(const v of guild.voiceStates.cache.values()){
        if(!ids.has(v.channelId)||!v.member||v.member.user?.bot!==false||![2,13].includes(guild.channels.cache.get(v.channelId)?.type))continue;
        occupants.set(v.channelId,(occupants.get(v.channelId)||0)+1);
    }
    // Estimate actual participant-seconds only over consecutive samples; never bridge an outage or midnight.
    if(previous&&dayKey(previous.at)===dayKey(now)&&now>previous.at&&now-previous.at<=120000){
        const seconds=Math.floor((now-previous.at)/1000);
        if(seconds>0){state.voiceDates||=[];const d=dayKey(now);if(!state.voiceDates.includes(d))state.voiceDates.push(d);}
        for(const [id,n] of previous.occupants)if(ids.has(id))increment(state,id,2,n*seconds,now);
    }
    const dates=Object.keys(state.days).sort();
    const entries=Array.from(suggestions.entries()).filter(([id,v])=>idOk(id)&&v&&idOk(v.authorId)&&typeof v.texte==='string').sort((a,b)=>b[0].length-a[0].length||b[0].localeCompare(a[0]));
    const items=entries.slice(0,SUGGESTION_LIMIT).map(([id,v])=>({
        id,authorId:v.authorId,author:String(guild.members.cache.get(v.authorId)?.displayName||'Membre inconnu').slice(0,100),
        channelId:idOk(v.channelId)?v.channelId:null,text:v.texte.slice(0,2500),
        status:suggestionStatus(v.statut),reason:typeof v.justification==='string'?v.justification.slice(0,600):'',
        yes:count(Array.isArray(v.pour)?v.pour.length:0),no:count(Array.isArray(v.contre)?v.contre.length:0)
    }));
    const suggestionCounts=Object.fromEntries([...statuses,"unknown"].map(k=>[k,0]));
    for(const [,v] of entries)suggestionCounts[suggestionStatus(v.statut)]++;
    return {sample:{at:now,occupants},data:{since:state.since,dates,voiceDates:dates.filter(d=>state.voiceDates?.includes(d)),channelTotal:channels.length,
        channels:selected.map(c=>({id:c.id,name:String(c.name||'Salon').slice(0,100),kind:[2,13].includes(c.type)?'voice':'text',sendable:Boolean([0,5].includes(c.type)&&guild.members.me&&c.permissionsFor?.(guild.members.me)?.has(['ViewChannel','SendMessages','EmbedLinks'])),online:occupants.get(c.id)||0,days:dates.map(d=>state.days[d][c.id]||[0,0,0])})),
        suggestionTotal:entries.length,suggestionCounts,suggestions:items}};
}
// The activity snapshot must not depend on daily game plan persistence.
async function attachCommunityGames(data,getGames){
    try{
        const games=await getGames();
        if(games)return {...data,games};
    }catch{}
    // Omit answers entirely if they have not been durably confirmed.
    return data;
}
module.exports={GUILD_ID,restoreCommunity,recordCommunityMessage,buildCommunitySnapshot,attachCommunityGames};


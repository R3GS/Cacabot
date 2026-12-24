const {WORDS_6,WORDS_7,pickSeven}=require('./daily-words.js');
const DAILY_LAUNCH_GRACE_MINUTES=15;
const parisFormatter=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
function dailyParisParts(now){
    const parts=parisFormatter.formatToParts(new Date(now));
    const n=k=>Number(parts.find(p=>p.type===k).value);
    return {day:n('year')*10000+n('month')*100+n('day'),hour:n('hour'),minute:n('minute')};
}
function nextSlot(now,hours,used,format=(day,h)=>day){
    const current=dailyParisParts(now);
    const date=new Date(Date.UTC(Math.floor(current.day/10000),Math.floor(current.day/100)%100-1,current.day%100));
    for(let offset=0;offset<2;offset++){
        const day=date.getUTCFullYear()*10000+(date.getUTCMonth()+1)*100+date.getUTCDate();
        for(const hour of hours){
            if(offset===0&&(current.hour>hour||current.hour===hour&&current.minute>=DAILY_LAUNCH_GRACE_MINUTES))continue;
            if(String(used)===String(format(day,hour)))continue;
            return {day,hour};
        }
        date.setUTCDate(date.getUTCDate()+1);
    }
}
function motusWords(day,hour,forced,existing=[]){
    const first=forced||existing[0]||(hour===19?pickSeven(day,'motus',1):six(day,6));
    // A custom first word may have a nonstandard length. The remaining
    // rounds use the official session length in that case.
    const len=[6,7].includes(first.length)?first.length:hour===19?7:6;
    const words=existing.length?[...existing]:[first],dict=len===7?WORDS_7:WORDS_6;
    for(let i=words.length;i<3;i++){
        let word=len===7?pickSeven(day,'motus',i+1,words):six(day+5555*i,len);
        if(!word||words.includes(word))word=dict.find(w=>!words.includes(w));
        words.push(word);
    }
    return words;
}
function six(day,len){const dict=len===7?WORDS_7:WORDS_6;const x=Math.sin(day+(len===7?777:42))*10000;return dict[Math.floor((x-Math.floor(x))*dict.length)];}
function penduWords(day,existing=[]){const first=existing[0]||pickSeven(day,'pendu',1);return [first,pickSeven(day,'pendu',2,[first])];}
function prepareWords(store,field,key,signature,create,count){
    const plan=store[field];
    if(plan?.key===key&&plan.signature===signature&&validWordPlan(plan.words,count))return [...plan.words];
    const words=create();store[field]={key,signature,words:[...words]};return words;
}
function validWordPlan(words,count,prefix=[]){
    return Array.isArray(words)&&words.length===count&&words.every(w=>typeof w==='string'&&/^[A-Z]{3,64}$/.test(w))&&new Set(words).size===count&&prefix.every((w,i)=>w===words[i]);
}
function sessionMotusWords(s){
    const used=Array.isArray(s.motsDeSession)&&s.motsDeSession.length?s.motsDeSession:[s.mot];
    // Preserve the actual played words, not just a previously generated preview.
    const prefix=used.slice(0,s.manche||1);
    prefix[(s.manche||1)-1]=s.mot;
    if(validWordPlan(s.plannedWords315,3,prefix))return [...s.plannedWords315];
    return motusWords(Number(String(s.dateKey).split('_')[0]),s.heureSession,null,prefix);
}
function remainingWords(s,words,now){
    if(!s?.mot||!(s.expireAt>now))return null;
    const round=s.manche||1;
    if(s.termine&&!((s.nextRoundAt||s.enAttenteManche2||s.rewardPending315)&&round<(s.totalManches||words.length)&&s.vainqueurId))return null;
    return words.slice(s.termine?round:round-1);
}
module.exports={dailyParisParts,DAILY_LAUNCH_GRACE_MINUTES,nextSlot,motusWords,penduWords,prepareWords,remainingWords,sessionMotusWords,validWordPlan};

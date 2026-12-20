const {WORDS_6,WORDS_7,pickSeven}=require('./daily-words.js');
function nextSlot(now,hours,used,format=(day,h)=>day){
    const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(now));
    const n=k=>Number(parts.find(p=>p.type===k).value);
    const date=new Date(Date.UTC(n('year'),n('month')-1,n('day')));
    for(let offset=0;offset<2;offset++){
        const day=date.getUTCFullYear()*10000+(date.getUTCMonth()+1)*100+date.getUTCDate();
        for(const hour of hours){
            if(offset===0&&(n('hour')>hour||n('hour')===hour&&n('minute')>=5))continue;
            if(String(used)===String(format(day,hour)))continue;
            return {day,hour};
        }
        date.setUTCDate(date.getUTCDate()+1);
    }
}
function motusWords(day,hour,forced,existing=[]){
    const first=forced||existing[0]||(hour===19?pickSeven(day,'motus',1):six(day,6));
    const len=first.length,words=existing.length?[...existing]:[first],dict=len===7?WORDS_7:WORDS_6;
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
    if(plan?.key===key&&plan.signature===signature&&Array.isArray(plan.words)&&plan.words.length===count&&plan.words.every(w=>typeof w==='string'&&w.length>0)&&new Set(plan.words).size===count)return [...plan.words];
    const words=create();store[field]={key,signature,words:[...words]};return words;
}
function remainingWords(s,words,now){
    if(!s?.mot||!(s.expireAt>now))return null;
    const round=s.manche||1;
    if(s.termine&&!((s.nextRoundAt||s.enAttenteManche2||s.rewardPending315)&&round<(s.totalManches||words.length)&&s.vainqueurId))return null;
    return words.slice(s.termine?round:round-1);
}
module.exports={nextSlot,motusWords,penduWords,prepareWords,remainingWords};

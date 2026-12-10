'use strict';

// Etat additionnel uniquement : les anciens soldes et inventaires ne sont jamais réinitialisés.
const DAY_MS = 86400000;
const DISCOVERY = Object.freeze({Commune:1,Rare:2,'Épique':3,'Légendaire':5,'Full Art':50,'Négative':100,'Secrète':300});
const COLLECTIONS = Object.freeze([
    {id:'freddy',name:'Freddy Fazbear Gang',emoji:'🐻',reward:50,cards:['2-3','2-1','2-4','2-5']},
    {id:'assemblee',name:'Assemblée Nationale',emoji:'🏛️',reward:150,cards:['1-48','2-148','1-47','2-11','2-78','2-124','2-50','1-4','1-15','1-8']},
    {id:'regaia',name:'Membres de Regaïa',emoji:'💜',reward:125,cards:['1-81','1-75','1-3','1-2','2-72','1-22','1-76','1-46','1-35']},
    {id:'youtube',name:'YouTube Game',emoji:'📺',reward:100,cards:['2-138','2-143','1-81','1-24','2-80','2-53','2-16','1-10']},
    {id:'litterature',name:'Club de littérature',emoji:'📚',reward:50,cards:['2-22','2-21','2-25','2-23']},
    {id:'gosio',name:"Tout dans l'gosio !",emoji:'🍔',reward:175,cards:['1-17','1-30','1-40','1-53','1-13','2-49','2-100','2-115','2-142','1-1']},
    {id:'scp',name:'Secure, Contain, Protect',emoji:'🔒',reward:50,cards:['2-89','2-125','2-120','2-166']},
    {id:'choupi',name:'Trop choupi !',emoji:'🐈',reward:100,cards:['1-34','2-40','2-146','2-51','2-163','2-75','2-107','2-171']},
    {id:'cirque',name:'Cirque numérique',emoji:'🎪',reward:75,cards:['2-39','2-36','2-37','2-58','2-38']}
].sort((a,b)=>a.cards.length-b.cards.length||a.name.localeCompare(b.name,'fr')));
const QUESTS = Object.freeze([
    ['open_boosters','Ouvrir des boosters',2,10,15,40],
    ['pull_rare','Obtenir des Rares',3,10,20,30],
    ['pull_epic','Obtenir des Épiques',1,10,10,40],
    ['recycle','Recycler des doublons',5,5,30,25],
    ['pull_holo','Obtenir des Holos',2,15,10,50],
    ['market_buy','Acheter au marché',1,5,5,20],
    ['roulette','Lancer la Roulette',3,10,20,30],
    ['minigame','Participer à des mini-jeux',1,5,5,30],
    ['messages','Envoyer des messages',50,10,300,40],
    ['new_cards','Obtenir de nouvelles cartes',1,10,5,25]
]);
const BP = Object.freeze({5:[25],10:[50,'booster'],15:[75],20:[100,'fiveCardBooster'],25:[150,'luckyBooster']});
const RANK = c => c?.isNegative || c?.rarity==='Négative' ? 3 : c?.rarity==='Full Art' ? 2 : c?.isHolo ? 1 : 0;
const dayKey = (date=new Date()) => new Intl.DateTimeFormat('fr-CA',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit'}).format(date);
const diffDays = (a,b) => Math.round((Date.parse(a+'T00:00:00Z')-Date.parse(b+'T00:00:00Z'))/DAY_MS);
const previousMonth = (today=dayKey()) => {const [y,m]=today.split('-').map(Number);return new Date(Date.UTC(y,m-2,1)).toISOString().slice(0,7);};
function ensure(u) {
    if (!u.progress315 || typeof u.progress315 !== 'object' || Array.isArray(u.progress315)) {
        u.progress315={known:Object.fromEntries(Object.entries(u.cards||{}).filter(([,n])=>n>0).map(([id])=>[id,true]))};
    }
    const p=u.progress315;
    p.known ||= {};
    p.collections ||= {};
    p.fidelity ||= {day:0,last:null,pauseUntil:0};
    p.quests ||= {};
    p.months ||= {};
    p.bp ||= {};
    p.wish ||= {};
    p.trade ||= {date:null,count:0};
    return p;
}
function month(u,today=dayKey()) {
    const p=ensure(u), key=today.slice(0,7);
    if (!p.months[key]) p.months[key]={};
    // Conserver au minimum le mois précédent, y compris après un long arrêt.
    for(const k of Object.keys(p.months).sort().slice(0,-3)) delete p.months[k];
    return p.months[key];
}
function stat(u,key,amount=1,today=dayKey()) {
    if(!Number.isFinite(amount)||amount<=0)return;
    const m=month(u,today); m[key]=(m[key]||0)+amount;
}
function credit(u,amount,today=dayKey()) {
    if(!Number.isSafeInteger(amount)||amount<=0)return 0;
    u.points=(Number(u.points)||0)+amount; stat(u,'pointsGained',amount,today);return amount;
}
function spend(u,amount,today=dayKey()) {stat(u,'pointsSpent',amount,today);}
function seed(str) {let h=2166136261; for(const c of str)h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0;}
function ensureQuests(u,uid,today,week) {
    const p=ensure(u);
    for(const [kind,key] of [['daily',today],['weekly',week]]) {
        if(p.quests[kind]?.key===key&&Array.isArray(p.quests[kind].items))continue;
        const pool=QUESTS.slice().sort((a,b)=>seed(uid+'|'+kind+'|'+key+'|'+a[0])-seed(uid+'|'+kind+'|'+key+'|'+b[0]));
        const offset=kind==='daily'?2:4;
        p.quests[kind]={key,items:pool.slice(0,3).map(q=>({type:q[0],label:q[1],target:q[offset],reward:q[offset+1],progress:0,claimed:false}))};
    }
    return p.quests;
}
function progress(u,uid,events,today,week) {
    const q=ensureQuests(u,uid,today,week), notes=[];let points=0;
    for(const kind of ['daily','weekly'])for(const item of q[kind].items) {
        if(item.claimed)continue;
        const amount=events.filter(e=>e.type===item.type&&Number.isFinite(e.amount)&&e.amount>0).reduce((n,e)=>n+Math.floor(e.amount),0);
        if(!amount)continue;
        item.progress=Math.min(item.target,(item.progress||0)+amount);
        if(item.progress>=item.target) {
            item.claimed=true;points+=credit(u,item.reward,today);
            notes.push('📜 **Quête '+(kind==='daily'?'quotidienne':'hebdomadaire')+' terminée :** '+item.label+' — **+'+item.reward+' pts**');
        }
    }
    return {points,notes};
}
function dayReward(day){
    const cycle=day%15;
    if(cycle===0)return 150;
    if(cycle<=2)return cycle*5;
    if(cycle<=8)return 15;
    return 20;
}
function fidelityBoosterReward(day){return day>0&&day%30===0?3:day>0&&day%5===0?1:0;}
function expirePause(f,now=Date.now()) {
    if(f.pauseUntil&&now>=f.pauseUntil){f.day=0;f.last=null;f.pauseUntil=0;return true;}return false;
}
function fidelity(u,today,now,secretCards) {
    const f=ensure(u).fidelity;
    expirePause(f,now);
    if(f.pauseUntil||f.last===today)return {points:0,notes:[],secret:null};
    if(f.last&&diffDays(today,f.last)>1){
        f.pauseUntil=now+7*DAY_MS;
        return {points:0,notes:['⚠️ **Fidélité interrompue :** restaure ta série dans le hub contre 20 💎.'],secret:null};
    }
    if(f.last&&diffDays(today,f.last)<0)return {points:0,notes:[],secret:null};
    f.day=(Number(f.day)||0)+1;f.last=today;
    const points=credit(u,dayReward(f.day),today), notes=['🔥 **Fidélité — Jour '+f.day+' :** **+'+points+' pts**'];
    const boosters=fidelityBoosterReward(f.day);
    if(boosters){u.inventory.booster=(u.inventory.booster||0)+boosters;notes.push('🎁 **Palier de fidélité :** +'+boosters+' booster'+(boosters>1?'s':''));}
    let secret=null;
    if(f.day%365===0&&secretCards.length){
        const missing=secretCards.filter(c=>!(u.cards[c.id]>0));const pool=missing.length?missing:secretCards;
        secret=pool[Math.floor(Math.random()*pool.length)];u.cards[secret.id]=(u.cards[secret.id]||0)+1;
        ensure(u).known[secret.id]=true;
        notes.push('✨ **Palier de fidélité :** '+secret.name+' — carte secrète !');
    }
    const m=month(u,today);m.fidelity=Math.max(m.fidelity||0,f.day);
    return {points,notes,secret};
}
function resolvePause(u,today,now,restore) {
    const f=ensure(u).fidelity;
    if(expirePause(f,now)||!f.pauseUntil)return 'Aucune série à restaurer.';
    if(restore){
        if((u.gems||0)<20)return 'Il te faut 20 gemmes.';
        u.gems-=20;stat(u,'gemsSpent',20,today);f.last=today;
    }else{f.day=0;f.last=null;}
    f.pauseUntil=0;return null;
}
function collectionName315(card){
    return String(card?.normalizedBaseName||card?.baseName||card?.name||'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().replace(/\b(full\s*art|negatives?|holographique|holo)\b/g,'').replace(/\s+/g,' ').trim();
}
function sameCollectionCard315(a,b){
    if(!a||!b)return false;
    if(a.id===b.id)return true;
    if(Number(a.setNumber)!==Number(b.setNumber))return false;
    if(a.baseCounterpartId===b.id||b.baseCounterpartId===a.id||a.holoCounterpartId===b.id||b.holoCounterpartId===a.id||a.negativeCounterpartId===b.id||b.negativeCounterpartId===a.id)return true;
    const name=collectionName315(a);
    return Boolean(name&&name===collectionName315(b)&&a.category===b.category);
}
function reconcileCirque(u,today=dayKey()) {
    const state=u?.progress315?.collections?.cirque;
    if(!state?.cards)return {changed:false,awarded:0};
    const def=COLLECTIONS.find(d=>d.id==='cirque');
    let changed=false,awarded=0;
    for(const id of Object.keys(state.cards))if(!def.cards.includes(id)){delete state.cards[id];changed=true;}
    if(!state.claimed&&def.cards.every(id=>state.cards[id])){
        state.claimed=true;awarded=credit(u,def.reward,today);changed=true;
    }
    return {changed,awarded};
}
function acquire(u,cards,lookup,source,today=dayKey()) {
    const p=ensure(u);let points=0, newCount=0;const notes=[],completed=[],discoveries=[];
    for(const card of cards) {
        if(!card||card.isPerso)continue;
        const known=Boolean(p.known[card.id]);
        p.known[card.id]=true;
        if(!known){newCount++;if(source==='booster'){const value=DISCOVERY[card.rarity]||0;points+=credit(u,value,today);if(value){discoveries.push({id:card.id,name:card.name,points:value});notes.push('🃏 **Découverte personnelle :** '+card.name+' — **+'+value+' pts**');}}}
        if(!['booster','trade','market'].includes(source))continue;
        for(const def of COLLECTIONS) {
            const base=def.cards.find(id=>sameCollectionCard315(lookup(id),card));
            if(!base)continue;
            const state=p.collections[def.id]||={cards:{},claimed:false};
            const prior=state.cards[base];
            if(!prior||RANK(card)>RANK(lookup(prior)))state.cards[base]=card.id;
            if(!prior)notes.push(def.emoji+' **'+def.name+'** — '+Object.keys(state.cards).length+'/'+def.cards.length+' ('+card.name+')');
            if(!state.claimed&&def.cards.every(id=>state.cards[id])){
                state.claimed=true;points+=credit(u,def.reward,today);completed.push(def.id);
                notes.push('🏆 **Collection terminée :** '+def.name+' — **+'+def.reward+' pts**');
            }
        }
        const m=month(u,today);if(!m.bestCard||rarityRank(card)>rarityRank(lookup(m.bestCard)))m.bestCard=card.id;
    }
    if(newCount)stat(u,'newCards',newCount,today);
    return {points,notes,completed,newCount,discoveries};
}
function rarityRank(c){return c?Object.keys(DISCOVERY).indexOf(c.rarity)*2+Number(Boolean(c.isHolo)):-1;}
function tradeReward(u,today,amount) {
    const p=ensure(u);if(p.trade.date!==today)p.trade={date:today,count:0};
    if(p.trade.count>=3)return false;
    p.trade.count++;credit(u,amount,today);return true;
}
function battlePassReward(u,key,level,today=dayKey()) {
    const reward=BP[level];if(!reward)return 0;
    const p=ensure(u), k=key+':'+level;
    if(p.bp[k])return 0;
    p.bp[k]=true;credit(u,reward[0],today);
    if(reward[1])u.inventory[reward[1]]=(u.inventory[reward[1]]||0)+1;
    return reward[0];
}
function syncWishlist(u) {
    const p=ensure(u), ids=new Set(u.wishlist||[]);
    for(const id of Object.keys(p.wish))if(!ids.has(id))delete p.wish[id];
    for(const id of ids)if(!p.wish[id])p.wish[id]={};
    return p.wish;
}
module.exports={DISCOVERY,COLLECTIONS,QUESTS,BP,dayKey,previousMonth,ensure,month,stat,credit,spend,ensureQuests,progress,dayReward,fidelityBoosterReward,expirePause,fidelity,resolvePause,sameCollectionCard315,reconcileCirque,acquire,tradeReward,battlePassReward,syncWishlist};

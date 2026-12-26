const WINDOW_MS=96*60*60*1000;
const SNOW=/^\d{17,20}$/;
function validId(id){return typeof id==='string'&&SNOW.test(id);}
function ledger(data){
    if(!data.secretPantheon||typeof data.secretPantheon!=='object'||Array.isArray(data.secretPantheon))data.secretPantheon={events:{},backfill:null};
    const state=data.secretPantheon;
    if(!state.events||typeof state.events!=='object'||Array.isArray(state.events))state.events={};
    return state;
}
function enqueue(data,{userId,cardId,messageId,at,source='booster',quantity=1},lookup){
    if(!validId(userId)||!validId(messageId)||!Number.isSafeInteger(at)||at<=0||!Number.isSafeInteger(quantity)||quantity<1)return false;
    const card=lookup(cardId);
    if(!card||card.rarity!=='Secrète'||card.isPerso)return false;
    // Un booster ne contient jamais deux fois la même carte. Une relance ne remplace qu'une Commune.
    const key='secret:'+source+':'+messageId+':'+userId+':'+cardId+(source==='trade'?':'+at:'');
    const events=ledger(data).events;
    if(events[key])return false;
    events[key]={key,userId,cardId,messageId,at,source,quantity};
    return true;
}
function fromAudit(data,entry,lookup){
    if(!entry)return false;
    const {action,uid,at,messageId}=entry;
    let changed=false;
    const add=(userId,cardId,id,source,quantity=1)=>{
        if(enqueue(data,{userId,cardId,messageId:id,at,source,quantity},lookup))changed=true;
    };
    if(action==='booster'&&Array.isArray(entry.cards)){
        for(const id of entry.cards)add(uid,id,messageId,'booster');
    }else if(action==='secondchance'){
        add(uid,entry.to,messageId,'booster');
    }else if(action==='secret-fidelity'){
        add(uid,entry.cardId,messageId,'fidelity');
    }else if(action==='trade'){
        for(const [id,q] of Object.entries(entry.received||{}))add(uid,id,entry.threadId,'trade',q);
        for(const [id,q] of Object.entries(entry.given||{}))add(entry.partner,id,entry.threadId,'trade',q);
    }
    return changed;
}
function recoverHistory(data,lookup,from,to){
    const within=at=>Number.isSafeInteger(at)&&at>=from&&at<=to;
    for(const entry of data.economyAudit315||[])if(within(entry?.at))fromAudit(data,entry,lookup);
    for(const [cardId,e] of Object.entries(data.firstDiscoveryRegistry||{})){
        if(e&&!e.preExisting&&within(e.timestamp))enqueue(data,{cardId,userId:e.userId,messageId:e.messageId,at:e.timestamp},lookup);
    }
    for(const e of data.recentOpenings||[]){
        // Les récaps importés par ancien pseudo n'ont pas de setNumber : ne pas leur faire confiance.
        if(!e||!Number.isInteger(e.setNumber)||!within(e.timestamp)||!Array.isArray(e.cards))continue;
        for(const card of e.cards)enqueue(data,{cardId:card.id,userId:e.userId,messageId:e.messageId,at:e.timestamp},lookup);
    }
}
function recapEvidence(message,botId,lookup){
    if(!message||message.author?.id!==botId)return [];
    const embed=message.embeds?.[0];
    if(!embed||!(/^(📊 Récapitulatif du Booster|🌟 RÉCAPITULATIF — GOD PACK)/u.test(embed.title||'')))return [];
    // Le propriétaire est fourni par le bouton réel, jamais déduit d'un pseudo.
    const ids=new Set((message.components||[]).flatMap(r=>r.components||[]).map(b=>/^(?:tcg:bstep:back3:|tcg:brecap:theme:)(\d{17,20})$/.exec(b.customId||b.custom_id||'')?.[1]).filter(Boolean));
    if(ids.size!==1)return [];
    const userId=[...ids][0],result=[];
    for(const line of String(embed.description||'').split('\n')){
        const match=/^\S+\s+\*\*([^*]+)\*\*\s+—\s+\*\*.+?\*\*(?:\s+\(\*[^*]+\*\))?\s+•\s+/u.exec(line.trim());
        if(match&&lookup(match[1])?.rarity==='Secrète')result.push({userId,cardId:match[1],messageId:message.id,at:message.createdTimestamp,source:'booster'});
    }
    return result;
}

const SECRET_MESSAGES=Object.freeze([
    ['Une découverte d’exception','Au-delà des légendes subsistent des trésors dont seuls quelques rares collectionneureuses peuvent revendiquer la possession.','Cette collection accueille désormais {carte}.','Son nom s’inscrit désormais dans l’histoire de RegaDex.'],
    ['Un trésor au-delà des légendes','Certains joyaux de RegaDex échappent même aux regards des collectionneureuses les plus aguerries.','Le Panthéon célèbre aujourd’hui l’obtention de {carte}.','Les plus grandes collections se bâtissent aussi sur de tels instants.'],
    ['Les secrets de RegaDex','Un voile vient de se lever sur l’un des trésors les plus mystérieux de notre univers.','Une nouvelle page s’écrit avec {carte}.','Qu’une telle découverte demeure dans les mémoires.'],
    ['Une place parmi les légendes','Il est des cartes dont la seule présence suffit à rendre une collection remarquable.','Voici le trésor qui fait aujourd’hui son entrée au Panthéon : {carte}.','Une acquisition digne des plus belles collections de Regaïa.'],
    ['Un joyau de rareté absolue','Au cœur des collections RegaDex se cachent des pièces que bien peu ont l’occasion d’admirer.','L’exception est à l’honneur avec {carte}.','Cet instant mérite toute la lumière du Panthéon.'],
    ['Un éclat dans le Panthéon','Le Panthéon accueille un nouveau chapitre, écrit sous le signe de la rareté.','À l’honneur de cette célébration : {carte}.','Que cette pièce précieuse brille longtemps dans sa collection.'],
    ['Le privilège de l’inouï','Les cartes les plus mystérieuses de RegaDex ne se dévoilent pas à tout le monde.','Aujourd’hui, une collection s’enrichit de {carte}.','Le Panthéon salue cette acquisition hors du commun.'],
    ['L’exception devient réalité','Les trésors les plus convoités ne sont pas de simples cartes : ils marquent les collections.','La preuve en est aujourd’hui avec {carte}.','Une découverte qui mérite d’être célébrée.']
]);
function reserveMessageVariant(state,event){
    const valid=n=>Number.isInteger(n)&&n>=0&&n<SECRET_MESSAGES.length;
    if(valid(event.messageVariant))return event.messageVariant;
    const index=valid(state.nextMessageVariant)?state.nextMessageVariant:0;
    event.messageVariant=index;
    state.nextMessageVariant=(index+1)%SECRET_MESSAGES.length;
    return index;
}
function announcementText(userId,card,quantity=1,variant=0,notify=true){
    if(!validId(userId))throw Error('Destinataire Panthéon invalide');
    const [title,intro,body,closing]=SECRET_MESSAGES[variant]||SECRET_MESSAGES[0];
    const label=(quantity>1?'**'+quantity+' exemplaires** de la':'la')+' **carte secrète '+card.id+' — '+card.name+'**';
    return {
        title:'✦ '+title,
        description:intro+'\n\n'+body.replace('{carte}',()=>label)+'\n\n*'+closing+'*',
        content:'✦ Félicitations à <@'+userId+'> !',
        allowedMentions:{parse:[],users:notify?[userId]:[],roles:[],repliedUser:false}
    };
}

function visibleBounds(rgba,width,height){
    let left=width,top=height,right=-1,bottom=-1;
    for(let y=0;y<height;y++)for(let x=0;x<width;x++)if(rgba[(y*width+x)*4+3]>0){
        left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
    }
    if(right<left)throw Error('PNG entièrement transparent');
    return {x:left,y:top,w:right-left+1,h:bottom-top+1};
}
function centeredRect(bounds,width,height,maxW,maxH){
    const scale=Math.min(maxW/bounds.w,maxH/bounds.h);
    return {x:(width-bounds.w*scale)/2,y:(height-bounds.h*scale)/2,w:bounds.w*scale,h:bounds.h*scale};
}
function adaptiveSize(bounds){
    return {width:Math.ceil(bounds.w*1.16-1e-9),height:Math.ceil(bounds.h*1.16-1e-9)};
}
function renderCard(sourcePath,mode='pantheon',canvasLib=require('canvas')){
    return (async()=>{
        const {createCanvas,loadImage}=canvasLib;
        const img=await loadImage(sourcePath),source=createCanvas(img.width,img.height);
        let output;
        try{
            const sc=source.getContext('2d');sc.drawImage(img,0,0);
            const bounds=visibleBounds(sc.getImageData(0,0,img.width,img.height).data,img.width,img.height);
            const flex=mode==='flex',size=adaptiveSize(bounds),W=flex?314:size.width,H=flex?414:size.height;
            const unit=Math.min(W,H)/720;
            output=createCanvas(W,H);const ctx=output.getContext('2d');
            ctx.imageSmoothingEnabled=true;ctx.patternQuality='best';
            if(!flex){
                const bg=ctx.createRadialGradient(W/2,H/2,10*unit,W/2,H/2,640*unit);
                bg.addColorStop(0,'#30374a');bg.addColorStop(1,'#080c18');ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);
                const halo=ctx.createRadialGradient(W/2,H/2,0,W/2,H/2,445*unit);
                halo.addColorStop(0,'rgba(233,196,119,.50)');halo.addColorStop(1,'rgba(214,166,76,0)');ctx.fillStyle=halo;ctx.fillRect(0,0,W,H);
                ctx.strokeStyle='rgba(215,181,114,.20)';ctx.lineWidth=1.5*unit;
                for(const radius of [245,294,333]){ctx.beginPath();ctx.arc(W/2,H/2,radius*unit,0,Math.PI*2);ctx.stroke();}
                ctx.strokeStyle='rgba(191,161,107,.30)';ctx.lineWidth=1.5*unit;
                const p=17*unit,r=25*unit;ctx.beginPath();ctx.moveTo(p+r,p);ctx.arcTo(W-p,p,W-p,H-p,r);ctx.arcTo(W-p,H-p,p,H-p,r);ctx.arcTo(p,H-p,p,p,r);ctx.arcTo(p,p,W-p,p,r);ctx.closePath();ctx.stroke();
                for(let i=0;i<100;i++){
                    const x=(30+(i*233.7)%(W/unit-60))*unit,y=(30+(i*134.3)%(H/unit-60))*unit,r=(.8+(i%5)*.64)*unit;
                    ctx.fillStyle='rgba(243,215,148,'+(.25+(i%5)*.10)+')';ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
                }
            }
            const dest=centeredRect(bounds,W,H,flex?250:bounds.w,flex?350:bounds.h);
            if(flex){ctx.shadowColor='rgba(176,0,255,.70)';ctx.shadowBlur=22;}
            ctx.drawImage(source,bounds.x,bounds.y,bounds.w,bounds.h,dest.x,dest.y,dest.w,dest.h);
            return output.toBuffer('image/png');
        }finally{source.width=source.height=0;if(output)output.width=output.height=0;}
    })();
}
async function deliverEvent(event,{save,receipt,publish,now=Date.now}){
    if(event.sentAt)return;
    if(!event.publishSince)event.publishSince=now()-60000;
    await save();
    if(!receipt(event.key))await publish(event);
    if(!receipt(event.key))throw Error('Publication secrète non confirmée');
    event.sentAt=now();
    await save();
}
module.exports={WINDOW_MS,ledger,enqueue,fromAudit,recoverHistory,recapEvidence,visibleBounds,centeredRect,adaptiveSize,renderCard,deliverEvent,reserveMessageVariant,announcementText,SECRET_MESSAGE_COUNT:SECRET_MESSAGES.length};

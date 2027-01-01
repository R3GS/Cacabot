'use strict';
const MAX_FESTIVE_BOOSTERS = 6;
const START = '2026-12-24';
const GUILD_ID = '720057528351850547';
const ROLE_ID = '1572007430152261672';
const CHANNEL_ID = '1572007962199851059';
const MESSAGES = Object.freeze({
 '01-01': "🎆 **Bonne année, Regaïa !**\n\nPour bien commencer cette nouvelle année, Cacabot vous offre quelques boosters RegaDex supplémentaires !\n\nQue cette année soit remplie de cartes légendaires, de Full Arts, de God Packs et de beaucoup moins de doublons.\n\nMerci de faire vivre la communauté. Bonne année à toutes et à tous ! 💛",
 '12-24': "**🎄 C'est le réveillon de Noël !**\n\nEn attendant que le Père Noël passe, Cacabot vous offre **2 boosters festifs** ! Parce qu'apparemment, offrir du caca emballé n'était pas une option acceptable.\n\nPassez un merveilleux réveillon ! 💗",
 '12-25': "**🎅 Joyeux Noël !**\n\nLe Père Cacabot est passé cette nuit et vous a déposé **2 boosters festifs** supplémentaires sous le sapin !\n\nEn espérant que vos tirages soient meilleurs que les cadeaux de votre tante. 🎁",
 '10-31': "**🎃 Un booster ou un sort ?**\n\nCacabot vous offre **2 boosters festifs** pour Halloween !\n\nLe véritable film d'horreur, ce sera d'obtenir six cartes communes. 👻",
 '11-11': "**🕊️ En ce 11 novembre…**\n\nEn cette journée de mémoire, Cacabot vous offre **2 boosters festifs**.\n\nUne petite attention pour vous souhaiter une belle journée et un moment de tranquillité. 🤍",
 '05-13': "**🎂 Joyeux anniversaire à la chaîne YouTube !**\n\nUne année supplémentaire d'aventures, de vidéos et de conneries à vos côtés !\n\nPour fêter ça, Cacabot vous offre **2 boosters festifs**. Pensez à mettre un pouce bleu, il paraît que ça nourrit l'algorithme. 🥳",
 '07-14': "**🇫🇷 Liberté, égalité, rareté !**\n\nPour célébrer le 14 juillet, Cacabot vous offre **2 boosters festifs** !\n\nÀ défaut de redistribuer les richesses du pays, on redistribue au moins quelques boosters. 🎆",
 '04-01': "# **Annonce importante concernant le RegaDex**\n\nAprès mûre réflexion, j'ai pris la décision d'arrêter le développement du RegaDex.\n\nLa TCG me demande énormément de temps et d'investissement, que ce soit pour la création de contenu, la maintenance ou les corrections de bugs. Malheureusement, je n'ai plus l'énergie nécessaire pour continuer à faire vivre ce projet comme je le souhaiterais.\n\nLes ouvertures de boosters, le marché et les échanges seront donc prochainement désactivés.\n\nMerci sincèrement à toutes les personnes qui se sont investies dans ce projet. Ça me fait énormément de peine d'en arriver là et j'espère que vous comprendrez ma décision.\n\n*— Epsys*\n\n||Vous avez vraiment cru que j'allais abandonner le RegaDex après avoir sacrifié la moitié de mes nuits pour ce putain de bot mdrrr ?||\n\n||Joyeux poisson d'avril, vous gagnez **2 boosters festifs** pour le préjudice émotionnel subi.||"
});
const paris = new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'});
function parisParts(now){return Object.fromEntries(paris.formatToParts(now).map(p=>[p.type,p.value]));}
function parisDay(now){const p=parisParts(now);return p.year+'-'+p.month+'-'+p.day;}
function dueFestiveDates(now = new Date()) {
 const parts=parisParts(now);
 const today=parts.year+'-'+parts.month+'-'+parts.day;
 const dates=[];
 for(let year=2026;year<=Number(parts.year);year++){
  for(const md of Object.keys(MESSAGES)){
   const key=year+'-'+md;
   if(key>=START&&(key<today||(key===today&&Number(parts.hour)>=9)))dates.push(key);
  }
 }
 return dates.sort();
}
function festiveStock(value){
 return Number.isSafeInteger(value)?Math.max(0,Math.min(MAX_FESTIVE_BOOSTERS,value)):0;
}
function announcement(key){
 return '<@&'+ROLE_ID+'>\n\n'+MESSAGES[key.slice(5)]+'\n\n-# ||Boosters offerts selon votre stock disponible||';
}
// Search Discord history rather than resending after an ambiguous acknowledgement.
async function findHistory(channel,minTime,match){
 let before;
 for(;;){
  const messages=await channel.messages.fetch({limit:100,...(before?{before}:{})});
  const rows=[...messages.values()].sort((a,b)=>b.createdTimestamp-a.createdTimestamp);
  for(const m of rows){
   if(m.createdTimestamp<minTime)return null;
   if(match(m))return m;
  }
  if(rows.length<100)return null;
  const next=rows.at(-1).id;
  if(next===before)throw Error('Historique des fêtes non paginable');
  before=next;
 }
}
function findOriginal(channel,client,key,entry){
 return findHistory(channel,entry.createdAt-60000,m=>m.author.id===client.user.id&&m.content===announcement(key));
}
const REMINDER_INTERVAL=3*60*60*1000;
async function getOriginal(channel,entry){
 try{return await channel.messages.fetch(entry.messageId,{force:true,cache:false});}
 catch(error){if(Number(error?.code)===10008)return null;throw error;}
}
async function remember(entry,key,value,save){
 const existed=Object.hasOwn(entry,key),before=entry[key];
 entry[key]=value;
 try{await save();}catch(error){if(existed)entry[key]=before;else delete entry[key];throw error;}
}
async function maintainAnnouncement({channel,client,key,entry,save,clock}){
 const today=parisDay(clock());
 if(entry.closed)return;
 // An old version did not store the original message ID. Recover today's
 // already-published announcement without ever granting boosters again.
 if(!entry.messageId){
  if(key!==today)return;
  const original=await findOriginal(channel,client,key,entry);
  if(!original)throw Error('Annonce originale introuvable ; aucun renvoi effectué');
  entry.messageId=original.id;
  entry.publishedAt=original.createdTimestamp;
  try{await save();}catch(error){delete entry.messageId;delete entry.publishedAt;throw error;}
 }
 // Closed holidays are cleaned up, never replayed. A deleted original is
 // not recreated, and a missed reminder is never sent after midnight.
 // No Discord request on idle minute ticks once the original is pinned.
 const dueSlot=Number.isFinite(entry.publishedAt)?Math.floor((clock().getTime()-entry.publishedAt)/REMINDER_INTERVAL):null;
 if(key===parisDay(clock())&&entry.pinDone&&dueSlot!==null&&(dueSlot<1||entry.reminders?.[dueSlot]))return;
 const original=await getOriginal(channel,entry);
 if(!original){await remember(entry,'closed',true,save);return;}
 const current=clock();
 if(key!==parisDay(current)){
  if(original.pinned)await original.unpin('Fin de la fête RegaDex');
  await remember(entry,'closed',true,save);
  return;
 }
 if(!entry.pinDone){
  if(!original.pinned)await original.pin('Annonce festive RegaDex');
  await remember(entry,'pinDone',true,save);
 }
 const at=clock();
 if(key!==parisDay(at))return;
 const publishedAt=Number.isFinite(entry.publishedAt)?entry.publishedAt:original.createdTimestamp;
 if(!Number.isFinite(publishedAt))throw Error('Heure de publication de l’annonce inconnue');
 const slot=Math.floor((at.getTime()-publishedAt)/REMINDER_INTERVAL);
 if(slot<1||entry.reminders?.[slot])return;
 // Only the latest due slot is eligible. A lengthy outage must not cause
 // an avalanche of missed reminders. Match native forward reference (type 1).
 const due=publishedAt+slot*REMINDER_INTERVAL;
 const found=await findHistory(channel,due,m=>m.author.id===client.user.id&&m.reference?.type===1&&m.reference.messageId===entry.messageId);
 if(key!==parisDay(clock()))return;
 let forwarded=found;
 if(!forwarded){
  forwarded=await channel.send({
   forward:{message:original,channel:CHANNEL_ID,guild:GUILD_ID},
   allowedMentions:{parse:[],users:[],roles:[],repliedUser:false},
   flags:4096, // SuppressNotifications
   nonce:'festive-f-'+key+'-'+slot,enforceNonce:true
  });
 }
 // Save the forward ID; the history/nonce pair also protects a crash
 // immediately after Discord has accepted the forward.
 await remember(entry,'reminders',{...entry.reminders,[slot]:forwarded.id},save);
}
// Listing via REST avoids competing with the gateway member-chunk requests
// during startup. Every page must succeed before creating a reward record.
async function listFestiveMembers(guild){
 if(typeof guild.members.list==='function'){
  const members=new Map();
  let after;
  for(;;){
   const page=await guild.members.list({limit:1000,cache:false,...(after?{after}:{})});
   if(!page||typeof page.values!=='function'||!Number.isInteger(page.size)||page.size>1000)throw Error('Page de membres Discord invalide');
   let last=after;
   for(const member of page.values()){
    const id=member?.id;
    if(typeof id!=='string'||!/^\d{17,20}$/.test(id)||(after&&BigInt(id)<=BigInt(after))||members.has(id))throw Error('Pagination des membres Discord incohérente');
    members.set(id,member);
    if(!last||BigInt(id)>BigInt(last))last=id;
   }
   if(page.size<1000)return members;
   if(!last||last===after)throw Error('Pagination des membres Discord bloquée');
   after=last;
  }
 }
 // Compatibility fallback for managers without REST listing.
 const members=await guild.members.fetch();
 if(!members||typeof members.values!=='function'||(Number.isInteger(guild.memberCount)&&members.size<guild.memberCount))throw Error('Liste des membres Discord incomplète');
 return members;
}
function festiveFailure(key,stage,error){
 const detail=error?.message||String(error);
 const code=error?.code!=null?' (code '+String(error.code)+')':'';
 return new Error(key+' • '+stage+' : '+detail+code,{cause:error});
}
function createFestiveScheduler({getData,getUser,save,clock=()=>new Date()}){
 let running=false;
 return async function tick(client,now=clock()){
  if(running)return;
  running=true;
  try{
   const data=getData();
   const dates=dueFestiveDates(now);
   if(!dates.length)return;
   const guild=client.guilds.cache.get(GUILD_ID);
   if(!guild||guild.available===false)return;
   const ledger=data.festiveBoosterLedger??={};
   const today=parisDay(now);
   const pending=dates.filter(key=>!ledger[key]?.announced||(!ledger[key].closed&&(key===today||Boolean(ledger[key].messageId))));
   if(!pending.length)return;
   const errors=[];
   for(const key of pending){
    let stage='initialisation';
    try{
    if(!ledger[key]?.announced){
    // An earlier attempt with zero recipients never credited anyone. Retry it
    // only if it was not announced; non-empty historical records are immutable.
    if(!ledger[key]||(!ledger[key].announced&&ledger[key].credited&&typeof ledger[key].credited==='object'&&!Array.isArray(ledger[key].credited)&&Object.keys(ledger[key].credited).length===0)){
     // A complete membership fetch is required: do not mark a partial cache as distributed.
     stage='récupération du rôle Collectionneureuse';
     const role=guild.roles.cache?.get(ROLE_ID)||await guild.roles.fetch(ROLE_ID);
     if(!role)throw Error('Rôle Collectionneureuse introuvable');
     stage='récupération complète des membres';
     const members=await listFestiveMembers(guild);
     stage='préparation des inventaires';
     const recipients=[];
     for(const member of members.values()){
      if(member.user.bot||!member.roles.cache.has(ROLE_ID))continue;
      const existing=data.users?.[member.id];
      const user=existing?.inventory&&typeof existing.inventory==='object'&&!Array.isArray(existing.inventory)?existing:getUser(member.id);
      if(!user?.inventory)throw Error('Inventaire RegaDex indisponible');
      recipients.push([member.id,user]);
     }
     if(!recipients.length)throw Error('Aucun membre éligible trouvé ; distribution non enregistrée');
     const credited={};
     // No await between changes of inventory and ledger: saveAll serializes both
     // from the same tcgData snapshot. No rollback on ambiguous save failures.
     for(const [id,user] of recipients){
      const current=festiveStock(user.inventory.festiveBooster);
      const next=Math.min(MAX_FESTIVE_BOOSTERS,current+2);
      user.inventory.festiveBooster=next;
      credited[id]=next-current;
     }
     ledger[key]={createdAt:clock().getTime(),credited,announced:false};
    }
    const entry=ledger[key];
    if(!entry.credited||typeof entry.credited!=='object'||Array.isArray(entry.credited)||!Number.isFinite(entry.createdAt))throw Error('Registre festif invalide ; aucun nouveau crédit effectué');
    // Also retries an earlier failed/uncertain save without crediting again.
    stage='sauvegarde des crédits et du registre';
    await save();
    stage='récupération du salon TCG';
    const channel=guild.channels.cache.get(CHANNEL_ID)||await guild.channels.fetch(CHANNEL_ID);
    if(!channel?.isTextBased())throw Error('Salon TCG indisponible');
    stage='vérification de l’historique Discord';
    let original=await findOriginal(channel,client,key,entry);
    if(!original){
     stage='publication Discord';
     original=await channel.send({content:announcement(key),allowedMentions:{parse:[],roles:[ROLE_ID]},nonce:'festive-'+key,enforceNonce:true});
    }
    entry.messageId=original.id;
    entry.publishedAt=original.createdTimestamp;
    entry.announced=true;
    stage='sauvegarde de la confirmation Discord';
    try{await save();}catch(error){entry.announced=false;throw error;}
    console.log('[FÊTES] '+key+' : '+Object.keys(entry.credited).length+' membres traités, '+Object.values(entry.credited).reduce((a,b)=>a+b,0)+' boosters crédités ; annonce confirmée.');
    }
    stage='épinglage, rappels ou clôture de l’annonce';
    const channel=guild.channels.cache.get(CHANNEL_ID)||await guild.channels.fetch(CHANNEL_ID);
    if(!channel?.isTextBased())throw Error('Salon TCG indisponible');
    await maintainAnnouncement({channel,client,key,entry:ledger[key],save,clock});
    }catch(error){errors.push(festiveFailure(key,stage,error));}
   }
   if(errors.length)throw new AggregateError(errors,errors.map(e=>e.message).join(' ; '));
  }finally{running=false;}
 };
}
module.exports={MAX_FESTIVE_BOOSTERS,festiveStock,dueFestiveDates,announcement,listFestiveMembers,createFestiveScheduler};

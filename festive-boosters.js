'use strict';
const MAX_FESTIVE_BOOSTERS = 6;
const START = '2026-12-24';
const GUILD_ID = '720057528351850547';
const ROLE_ID = '1572007430152261672';
const CHANNEL_ID = '1572007962199851059';
const MESSAGES = Object.freeze({
 '12-24': "**🎄 C'est le réveillon de Noël !**\n\nEn attendant que le Père Noël passe, Cacabot vous offre **2 boosters festifs** ! Parce qu'apparemment, offrir du caca emballé n'était pas une option acceptable.\n\nPassez un merveilleux réveillon ! 💗",
 '12-25': "**🎅 Joyeux Noël !**\n\nLe Père Cacabot est passé cette nuit et vous a déposé **2 boosters festifs** supplémentaires sous le sapin !\n\nEn espérant que vos tirages soient meilleurs que les cadeaux de votre tante. 🎁",
 '10-31': "**🎃 Un booster ou un sort ?**\n\nCacabot vous offre **2 boosters festifs** pour Halloween !\n\nLe véritable film d'horreur, ce sera d'obtenir six cartes communes. 👻",
 '11-11': "**🕊️ En ce 11 novembre…**\n\nEn cette journée de mémoire, Cacabot vous offre **2 boosters festifs**.\n\nUne petite attention pour vous souhaiter une belle journée et un moment de tranquillité. 🤍",
 '05-13': "**🎂 Joyeux anniversaire à la chaîne YouTube !**\n\nUne année supplémentaire d'aventures, de vidéos et de conneries à vos côtés !\n\nPour fêter ça, Cacabot vous offre **2 boosters festifs**. Pensez à mettre un pouce bleu, il paraît que ça nourrit l'algorithme. 🥳",
 '07-14': "**🇫🇷 Liberté, égalité, rareté !**\n\nPour célébrer le 14 juillet, Cacabot vous offre **2 boosters festifs** !\n\nÀ défaut de redistribuer les richesses du pays, on redistribue au moins quelques boosters. 🎆",
 '04-01': "# **Annonce importante concernant le RegaDex**\n\nAprès mûre réflexion, j'ai pris la décision d'arrêter le développement du RegaDex.\n\nLa TCG me demande énormément de temps et d'investissement, que ce soit pour la création de contenu, la maintenance ou les corrections de bugs. Malheureusement, je n'ai plus l'énergie nécessaire pour continuer à faire vivre ce projet comme je le souhaiterais.\n\nLes ouvertures de boosters, le marché et les échanges seront donc prochainement désactivés.\n\nMerci sincèrement à toutes les personnes qui se sont investies dans ce projet. Ça me fait énormément de peine d'en arriver là et j'espère que vous comprendrez ma décision.\n\n*— Epsys*\n\n||Vous avez vraiment cru que j'allais abandonner le RegaDex après avoir sacrifié la moitié de mes nuits pour ce putain de bot mdrrr ?||\n\n||Joyeux poisson d'avril, vous gagnez **2 boosters festifs** pour le préjudice émotionnel subi.||"
});
const paris = new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'});
function dueFestiveDates(now = new Date()) {
 const parts=Object.fromEntries(paris.formatToParts(now).map(p=>[p.type,p.value]));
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
// Search from the original durable grant time, including after process restart.
// Never send if history cannot be checked; the credits remain safely persisted.
async function alreadyAnnounced(channel,client,key,entry){
 let before;
 const content=announcement(key);
 for(;;){
  const messages=await channel.messages.fetch({limit:100,...(before?{before}:{})});
  const rows=[...messages.values()].sort((a,b)=>b.createdTimestamp-a.createdTimestamp);
  for(const m of rows){
   if(m.createdTimestamp<entry.createdAt-60000)return false;
   if(m.author.id===client.user.id&&m.content===content)return true;
  }
  if(rows.length<100)return false;
  const next=rows.at(-1).id;
  if(next===before)throw Error('Historique des fêtes non paginable');
  before=next;
 }
}
function createFestiveScheduler({getData,getUser,save}){
 let running=false;
 return async function tick(client,now=new Date()){
  if(running)return;
  running=true;
  try{
   const data=getData();
   const dates=dueFestiveDates(now);
   if(!dates.length)return;
   const guild=client.guilds.cache.get(GUILD_ID);
   if(!guild||guild.available===false)return;
   const ledger=data.festiveBoosterLedger??={};
   if(dates.every(key=>ledger[key]?.announced))return;
   const errors=[];
   for(const key of dates){
    if(ledger[key]?.announced)continue;
    try{
    if(!ledger[key]){
     // A complete membership fetch is required: do not mark a partial cache as distributed.
     const role=await guild.roles.fetch(ROLE_ID);
     if(!role)throw Error('Rôle Collectionneureuse introuvable');
     const members=await guild.members.fetch();
     const recipients=[];
     for(const member of members.values()){
      if(member.user.bot||!member.roles.cache.has(ROLE_ID))continue;
      const user=getUser(member.id);
      if(!user?.inventory)throw Error('Inventaire RegaDex indisponible');
      recipients.push([member.id,user]);
     }
     const credited={};
     // No await between changes of inventory and ledger: saveAll serializes both
     // from the same tcgData snapshot. No rollback on ambiguous save failures.
     for(const [id,user] of recipients){
      const current=festiveStock(user.inventory.festiveBooster);
      const next=Math.min(MAX_FESTIVE_BOOSTERS,current+2);
      user.inventory.festiveBooster=next;
      credited[id]=next-current;
     }
     ledger[key]={createdAt:Date.now(),credited,announced:false};
    }
    const entry=ledger[key];
    // Also retries an earlier failed/uncertain save without crediting again.
    await save();
    const channel=guild.channels.cache.get(CHANNEL_ID)||await guild.channels.fetch(CHANNEL_ID);
    if(!channel?.isTextBased())throw Error('Salon TCG indisponible');
    if(!await alreadyAnnounced(channel,client,key,entry)){
     await channel.send({content:announcement(key),allowedMentions:{parse:[],roles:[ROLE_ID]},nonce:'festive-'+key,enforceNonce:true});
    }
    entry.announced=true;
    try{await save();}catch(error){entry.announced=false;throw error;}
    }catch(error){errors.push(error);}
   }
   if(errors.length)throw new AggregateError(errors,'Distribution festive à reprendre');
  }finally{running=false;}
 };
}
module.exports={MAX_FESTIVE_BOOSTERS,festiveStock,dueFestiveDates,announcement,createFestiveScheduler};

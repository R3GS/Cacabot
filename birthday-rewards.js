'use strict';
const GUILD='720057528351850547',ROLE='1572007430152261672',CHANNEL='1572007962199851059';
const START='2026-12-20';
function dueBirthdays(date,dateKey){
 if(!/^\d{2}\/\d{2}$/.test(date))return [];
 const [day,month]=date.split('/').map(Number),result=[];
 for(let year=2026;year<=Number(dateKey.slice(0,4));year++){
  const d=new Date(Date.UTC(year,month-1,day));
  if(d.getUTCMonth()!==month-1||d.getUTCDate()!==day)continue;
  const key=d.toISOString().slice(0,10);
  if(key>=START&&key<=dateKey)result.push(key);
 }
 return result;
}
async function rewardBirthdays(client,data,dateKey,grant,save){
 const guild=client.guilds.cache.get(GUILD);if(!guild)return;
 const ledger=data.boosterRewards??={};
 const pending=new Map();
 for(const [id,date] of Object.entries(data.birthdays[GUILD]||{}))for(const due of dueBirthdays(date,dateKey))pending.set(due.slice(0,4)+'_'+id,{id,due});
 for(const [key,entry] of Object.entries(ledger))if(!entry.announced&&entry.date>=START&&entry.date<=dateKey)pending.set(key,{id:key.slice(5),due:entry.date});
 for(const [key,{id,due}] of pending){
  const year=due.slice(0,4);
  try{
   if(ledger[key]?.announced)continue;
   if(!ledger[key]){
    const member=await guild.members.fetch({user:id,force:true}).catch(()=>null);
    if(!member||member.user.bot||!member.roles.cache.has(ROLE))continue;
    if(!grant(id,2,member))continue;
    ledger[key]={date:due,announced:false};
   }
   await save();
   const channel=guild.channels.cache.get(CHANNEL)||await guild.channels.fetch(CHANNEL);
   if(!channel?.isTextBased())continue;
   const original='<@'+id+'> 🎂 Joyeux anniversaire ! Cacabot t’offre **2 boosters RegaDex gratuits** pour l’occasion ! 🎁 Bonne chance pour tes pulls !';
   const late='<@'+id+'> 🎂 Joyeux anniversaire en retard ! Cacabot t’offre **2 boosters RegaDex gratuits** pour ton anniversaire du '+due.split('-').reverse().join('/')+' ! 🎁 Bonne chance pour tes pulls !';
   const content=due===dateKey?original:late;
   // Check today's history before retrying a notification after a restart.
   let before,found=false,verified=false;
   for(let page=0;page<100;page++){
    const messages=await channel.messages.fetch({limit:100,...(before?{before}:{})});
    const rows=[...messages.values()].sort((a,b)=>b.createdTimestamp-a.createdTimestamp);
    for(const m of rows){
     
     const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit'}).format(m.createdAt);
     if(day<due){verified=true;break;}
     if(m.author.id===client.user.id&&(m.content===late||(day===due&&m.content===original))){found=true;break;}
    }
    if(found||verified||rows.length<100){verified=true;break;}
    before=rows.at(-1).id;
   }
   if(!verified)continue;
   if(!found)await channel.send({content,allowedMentions:{parse:[],users:[id]},nonce:('b'+year+id).slice(0,25),enforceNonce:true});
   ledger[key].announced=true;await save();
  }catch(error){console.error('Cadeau anniversaire RegaDex',id,error);}
 }
}
module.exports={rewardBirthdays,dueBirthdays};

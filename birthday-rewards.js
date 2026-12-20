'use strict';
const GUILD='720057528351850547',ROLE='1572007430152261672',CHANNEL='1572007962199851059';
async function rewardBirthdays(client,data,dateKey,grant,save){
 const guild=client.guilds.cache.get(GUILD);if(!guild)return;
 const ledger=data.boosterRewards??={};
 const year=dateKey.slice(0,4),today=dateKey.slice(8,10)+'/'+dateKey.slice(5,7);
 for(const [id,date] of Object.entries(data.birthdays[GUILD]||{})){
  if(date!==today)continue;
  const key=year+'_'+id;
  try{
   if(ledger[key]?.announced)continue;
   if(!ledger[key]){
    const member=await guild.members.fetch({user:id,force:true}).catch(()=>null);
    if(!member||member.user.bot||!member.roles.cache.has(ROLE))continue;
    if(!grant(id,2,member))continue;
    ledger[key]={date:dateKey,announced:false};
   }
   await save();
   const channel=guild.channels.cache.get(CHANNEL)||await guild.channels.fetch(CHANNEL);
   if(!channel?.isTextBased())continue;
   const content='<@'+id+'> 🎂 Joyeux anniversaire ! Cacabot t’offre **2 boosters RegaDex gratuits** pour l’occasion ! 🎁 Bonne chance pour tes pulls !';
   // Check today's history before retrying a notification after a restart.
   let before,found=false,verified=false;
   for(let page=0;page<100;page++){
    const messages=await channel.messages.fetch({limit:100,...(before?{before}:{})});
    const rows=[...messages.values()].sort((a,b)=>b.createdTimestamp-a.createdTimestamp);
    for(const m of rows){
     if(m.author.id===client.user.id&&m.content===content){found=true;break;}
     const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit'}).format(m.createdAt);
     if(day<dateKey){verified=true;break;}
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
module.exports={rewardBirthdays};

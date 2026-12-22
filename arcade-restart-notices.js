'use strict';
const PAUSE='🔧 **Cacabot va redémarrer pour une mise à jour.** La partie est mise en pause et reprendra automatiquement. Désolé pour le désagrément !';
const RESUMED='✅ **La partie a repris !** Merci pour votre patience.';
function shouldAnnounceRestart(session){
 if(!session||session.test||session.canvasPreview)return false;
 if(['game','pick','rating','intermission'].includes(session.phase))return true;
 return session.phase==='ballot'&&['stop','ranking'].includes(session.ballot?.resumeKind315);
}
function isRestartNotice(message,botId){
 if(!botId||message?.author?.id!==botId)return false;
 const c=message.content;
 return c===PAUSE||c===RESUMED||c==='🔄 **Redémarrage imminent de Cacabot !** Veuillez patienter quelques secondes avant de reprendre la partie.'||/^✅ \*\*Mise à jour terminée !\*\* La partie reprend <t:\d+:R> \(5 secondes\)\.$/.test(c);
}
async function cleanRestartNotices(channel,botId,keepId=null){
 let before;
 for(let page=0;page<3;page++){
  const messages=await channel.messages.fetch({limit:100,...(before?{before}:{})});
  for(const m of messages.values()){
   if(m.id!==keepId&&isRestartNotice(m,botId)){
    try{await m.delete();}catch(e){if(e?.code!==10008)throw e;}
   }
  }
  if(messages.size<100)break;
  before=messages.last()?.id;if(!before)break;
 }
}
module.exports={PAUSE,RESUMED,shouldAnnounceRestart,isRestartNotice,cleanRestartNotices};

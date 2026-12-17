'use strict';
function isExpiredInteraction(error){return [10015,10062,50027].includes(Number(error?.code));}
async function editPublicBoosterPanel(message,payload){
    if(!message?.id||typeof message.edit!=='function')throw new Error('Message public du booster indisponible.');
    return message.edit(payload);
}
async function notifyBoosterError(target,content,userId,sendPublic){
    if(target.isRepliable?.()){
        try{
            if(target.deferred||target.replied)await target.followUp({content,flags:64});
            else await target.reply({content,flags:64});
            return;
        }catch(error){if(!isExpiredInteraction(error))throw error;}
    }
    if(!target.channel) return;
    return sendPublic(target.channel,{content:'<@'+userId+'> '+content,allowedMentions:{parse:[],users:[userId]}});
}
function shouldAbortPending(data,id){return Boolean(data.pendingBoosterAnimations?.[id]&&!data.savedBoosterSessions?.[id]);}
module.exports={shouldAbortPending,isExpiredInteraction,editPublicBoosterPanel,notifyBoosterError};

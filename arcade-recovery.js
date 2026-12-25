'use strict';
// The emergency command is intentionally evaluated before the restart guard.
// Reset is explicit and is never offered for a healthy running session.
function testChannelAllowed(channel,{guildId,publicId,testId}){
 if(!channel||channel.guildId!==guildId||channel.id===publicId||!channel.isTextBased?.())return false;
 if(channel.id===testId)return true;
 const guild=channel.guild;
 return channel.type===0&&!!guild&&channel.permissionsFor?.(guild.roles.everyone)?.has('ViewChannel')===false&&!!channel.permissionsFor?.(guild.members.me)?.has(['ViewChannel','SendMessages','AttachFiles','EmbedLinks']);
}
function forceDecision({ready,shuttingDown,restoreBusy,retrying,active,reset=false,now=Date.now()}){
 if(shuttingDown||!ready)return 'starting';
 if(restoreBusy&&(retrying||active?.restoring315))return 'restoring';
 if(retrying||active?.restoring315)return reset?'reset':'retry';
 if(active?.restarting315)return 'restoring';
 if(active&&active.phase!=='closed'){
  // A transition with no timer is normal while rendering/performing a queued
  // action. Only consider it stalled after the grace period and queue drain.
  const stalled=active.transitionError315===true||(!active.resumeTimer315&&!active.advancePhase&&!active.stopVoteActive&&active.transitionAt315>0&&now-active.transitionAt315>60000&&!active.working315);
  if(stalled&&!active.working315)return reset?'reset':'stalled';
  return 'active';
 }
 return 'launch';
}
function needsTransitionRecovery(session){
 return Boolean(session&&!session.restoring315&&!session.restarting315&&!session.stopVoteActive&&session.phase!=='closed'&&session.phase!=='idle'&&!session.resumeTimer315&&!session.advancePhase);
}
function isCurrentFmkPanel(session,panel){
 const st=session.state,view=st?.fmkPresentationView;
 return Boolean(session.phase==='game'&&st?.kind==='fmk'&&st.step==='presenting'&&[panel.id,panel.restoredId].filter(Boolean).includes(view?.message?.id||session.board?.id));
}
function socialChoiceName(state){
 if(!state||!['fmk','classement'].includes(state.kind)||state.common===false)return null;
 return state.kind==='fmk'?'tirage.png':'tirage-commun.png';
}
function isCurrentSocialChoicePanel(session,panel){
 const st=session.state;
 if(session.phase!=='game'||st?.step!=='socialChoices'||!socialChoiceName(st))return false;
 const ids=[panel.id,panel.restoredId].filter(Boolean);
 if([session.board?.id,st.statusMessage?.id].some(id=>id&&ids.includes(id)))return true;
 return !session.board?.id&&(panel.embeds||[]).some(e=>e.image?.url?.split('?')[0].endsWith('/'+socialChoiceName(st))||e.image?.url==='attachment://'+socialChoiceName(st));
}
function savedSocialChoiceArt(name,...candidates){
 for(const candidate of candidates.flat()){
  if(candidate?.name!==name)continue;
  const attachment=candidate.attachment??candidate.data;
  if(Buffer.isBuffer(attachment)&&attachment.length)return {name,attachment};
 }
 return null;
}
module.exports={testChannelAllowed,forceDecision,needsTransitionRecovery,isCurrentFmkPanel,socialChoiceName,isCurrentSocialChoicePanel,savedSocialChoiceArt};

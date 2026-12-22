'use strict';
// The emergency command is intentionally evaluated before the restart guard.
// Reset is explicit and is never offered for a healthy running session.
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
module.exports={forceDecision,needsTransitionRecovery,isCurrentFmkPanel};

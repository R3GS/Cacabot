'use strict';
// Exact gateway replays must not re-run a handler. Concurrent clicks on
// the same component by the same member are rejected, not queued.
function createInteractionGuard({now=Date.now,ttl=15*60*1000,max=20000,maxActive=256,maxFeedback=32}={}){
 if(!Number.isSafeInteger(maxActive)||maxActive<1||!Number.isSafeInteger(max)||max<1||!Number.isSafeInteger(maxFeedback)||maxFeedback<1)throw Error('Interaction limits invalid');
 const seen=new Map(),active=new Set(),activeIds=new Set();
 // File circulaire : l'éviction ne reparcourt pas les entrées supprimées
 // de la Map à chaque clic lors d'une rafale.
 const order=new Array(max);
 let head=0,count=0,running=0;
 function evict(){
  seen.delete(order[head]);order[head]=undefined;head=(head+1)%max;count--;
 }
 function begin(i){
  const at=now();
  while(count&&seen.get(order[head])<=at)evict();
  const id=typeof i.id==='string'&&i.id;
  if(id&&(seen.has(id)||activeIds.has(id)))return {state:'replay'};
  if(id){
   if(count===max)evict();
   order[(head+count)%max]=id;count++;seen.set(id,at+ttl);
  }
  const key=i.message?.id&&i.user?.id&&i.customId?JSON.stringify([i.message.id,i.user.id,i.customId]):null;
  if(key&&active.has(key))return {state:'busy'};
  if(running>=maxActive)return {state:'saturated'};
  running++;if(key)active.add(key);if(id)activeIds.add(id);
  let done=false;
  return {state:'accepted',finish(){if(done)return;done=true;running--;if(key)active.delete(key);if(id)activeIds.delete(id);}};
 }
 // Les réponses de refus sont elles-mêmes des appels REST : ne pas
 // remplacer une file d'actions saturée par une file de messages d'erreur.
 let feedbackRunning=0,feedbackCount=0,feedbackWindowAt=-Infinity;
 function reserveFeedback(){
  const at=now();
  if(at<feedbackWindowAt||at-feedbackWindowAt>=1000){feedbackWindowAt=at;feedbackCount=0;}
  if(feedbackRunning>=maxFeedback||feedbackCount>=maxFeedback)return null;
  feedbackRunning++;feedbackCount++;
  let done=false;return ()=>{if(done)return;done=true;feedbackRunning--;};
 }
 return {begin,reserveFeedback,stats:()=>({running,seen:seen.size})};
}
// Short-lived single-use controls have durable game/economy safeguards of
// their own where available. This also rejects a stale second click on a
// previously consumed roulette message within this process.
function createConsumedControls({now=Date.now,ttl=24*60*60*1000,max=10000}={}){
 const used=new Map();
 function claim(messageId,action){
  if(!messageId)return false;
  const at=now();
  for(const [id,expires] of used){if(expires>at)break;used.delete(id);}
  const key=JSON.stringify([messageId,action]);
  if(used.has(key))return false;
  used.set(key,at+ttl);while(used.size>max)used.delete(used.keys().next().value);
  return true;
 }
 claim.release=(messageId,action)=>used.delete(JSON.stringify([messageId,action]));
 return claim;
}
module.exports={createInteractionGuard,createConsumedControls};

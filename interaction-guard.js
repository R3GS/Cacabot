'use strict';
// Exact gateway replays must not re-run a handler. Concurrent clicks on
// the same component by the same member are rejected, not queued.
function createInteractionGuard({now=Date.now,ttl=15*60*1000,max=20000}={}){
 const seen=new Map(),active=new Set();
 function begin(i){
  const at=now();
  for(const [id,expires] of seen){if(expires>at)break;seen.delete(id);}
  const id=typeof i.id==='string'&&i.id;
  if(id&&seen.has(id))return {state:'replay'};
  if(id){seen.set(id,at+ttl);while(seen.size>max)seen.delete(seen.keys().next().value);}
  const key=i.message?.id&&i.user?.id&&i.customId?JSON.stringify([i.message.id,i.user.id,i.customId]):null;
  if(key&&active.has(key))return {state:'busy'};
  if(key)active.add(key);
  let done=false;
  return {state:'accepted',finish(){if(done)return;done=true;if(key)active.delete(key);}};
 }
 return {begin};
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

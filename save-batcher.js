'use strict';
// A request is only resolved by a write that starts AFTER it was queued.
// Requests arriving during an in-flight write share the next write, never the current one.
function createSaveBatcher(write){
 let pending=[],running=false,scheduled=false;
 function schedule(){
  if(running||scheduled||!pending.length)return;
  scheduled=true;
  queueMicrotask(()=>{scheduled=false;void drain();});
 }
 async function drain(){
  if(running||!pending.length)return;
  running=true;
  const batch=pending;pending=[];
  try{await write();for(const item of batch)item.resolve();}
  catch(error){for(const item of batch)item.reject(error);}
  finally{running=false;schedule();}
 }
 return {request(){return new Promise((resolve,reject)=>{pending.push({resolve,reject});schedule();});},stats(){return {running,waiting:pending.length};}};
}
module.exports={createSaveBatcher};

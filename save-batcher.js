'use strict';
// Requests during a write share the next write, never the current one.
function createSaveBatcher(write){
 let pending=null,running=false,scheduled=false;
 function schedule(){
  if(running||scheduled||!pending)return;
  scheduled=true;
  // Give gateway/REST I/O a turn before synchronous snapshot serialization.
  setImmediate(()=>{scheduled=false;void drain();});
 }
 async function drain(){
  if(running||!pending)return;
  running=true;
  const batch=pending;pending=null;
  try{await write();batch.resolve();}
  catch(error){batch.reject(error);}
  finally{running=false;schedule();}
 }
 return {request(){
  if(!pending){
   let resolve,reject;
   const promise=new Promise((a,b)=>{resolve=a;reject=b;});
   pending={promise,resolve,reject,count:0};
  }
  pending.count++;
  const promise=pending.promise;
  schedule();return promise;
 },stats(){return {running,waiting:pending?.count??0};}};
}
module.exports={createSaveBatcher};

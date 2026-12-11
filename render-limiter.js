'use strict';
const {AsyncLocalStorage}=require('node:async_hooks');
function createRenderLimiter(limit=2){
 if(!Number.isSafeInteger(limit)||limit<1)throw new Error('Limite de rendu invalide');
 const context=new AsyncLocalStorage(),queue=[];
 let running=0;
 function drain(){
  while(running<limit&&queue.length){
   const {fn,resolve,reject}=queue.shift();running++;
   const scope={active:true};
   Promise.resolve().then(()=>context.run(scope,fn)).then(resolve,reject).finally(()=>{scope.active=false;running--;drain();});
  }
 }
 return function limitRender(fn){
  if(context.getStore()?.active)return Promise.resolve().then(fn);
  return new Promise((resolve,reject)=>{queue.push({fn,resolve,reject});drain();});
 };
}
const limitRender=createRenderLimiter(2);
module.exports={createRenderLimiter,limitRender};

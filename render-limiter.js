'use strict';
const {AsyncLocalStorage}=require('node:async_hooks');
const {metrics}=require('./performance315.js');
function createRenderLimiter(limit=2){
 if(!Number.isSafeInteger(limit)||limit<1)throw new Error('Limite de rendu invalide');
 const context=new AsyncLocalStorage(),queue=[];
 let running=0;
 function drain(){
  while(running<limit&&queue.length){
   const {fn,resolve,reject,queuedAt}=queue.shift();running++;
   metrics.record('render:queue',Date.now()-queuedAt);const finish=metrics.begin('render:work');
   const scope={active:true};
   Promise.resolve().then(()=>context.run(scope,fn)).then(resolve,reject).finally(()=>{finish();scope.active=false;running--;drain();});
  }
 }
 function limitRender(fn){
  if(context.getStore()?.active)return Promise.resolve().then(fn);
  return new Promise((resolve,reject)=>{queue.push({fn,resolve,reject,queuedAt:Date.now()});drain();});
 };
 limitRender.stats=()=>({running,queued:queue.length});
 return limitRender;
}
const limitRender=createRenderLimiter(2);
module.exports={createRenderLimiter,limitRender};

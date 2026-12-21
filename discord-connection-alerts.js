'use strict';
function monitorDiscordConnection(client,{log,report,recovered,delay=30000,now=Date.now,schedule=setTimeout,cancel=clearTimeout}){
 const outages=new Map();
 function failure(id,error){
  log('[DISCORD] Connexion shard '+id, error);
  let o=outages.get(id);
  if(o){o.count++;return;}
  o={start:now(),count:1,reported:false,timer:null};outages.set(id,o);
  o.timer=schedule(()=>{if(outages.get(id)!==o)return;o.reported=true;report(id,o.count,error);},delay);o.timer?.unref?.();
 }
 function recovery(id){
  const o=outages.get(id);if(!o)return;outages.delete(id);cancel(o.timer);
  if(o.reported)recovered(id,o.count,Math.max(0,now()-o.start));
 }
 client.on('shardError',(error,id)=>failure(id,error));
 client.on('shardDisconnect',(event,id)=>failure(id,new Error('WebSocket fermé : '+event?.code)));
 client.on('shardReady',recovery);
 client.on('shardResume',recovery);
 return {failure,recovery};
}
module.exports={monitorDiscordConnection};

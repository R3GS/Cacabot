'use strict';
const {randomBytes}=require('node:crypto');
// No reserved stock: expired/restarted/cancelled menus cannot lose or duplicate an item.
function createItemFlows({now=Date.now,ttl=15*60000,max=2048,token=()=>randomBytes(12).toString('hex')}={}){
 const entries=new Map();
 function create(scope,data){
  for(const [id,e] of entries)if(e.expires<=now())entries.delete(id);
  while(entries.size>=max)entries.delete(entries.keys().next().value);
  const id=token(),entry={...data,...scope,id,expires:now()+ttl};entries.set(id,entry);return entry;
 }
 function get(id,scope){const e=entries.get(id);if(!e||e.expires<=now()||e.owner!==scope.owner||e.guild!==scope.guild||e.channel!==scope.channel)return null;return e;}
 function take(id,scope,stage){const e=get(id,scope);if(!e||(stage&&e.stage!==stage))return null;entries.delete(id);return e;}
 return {create,get,take};
}
function isEligibleTarget(m,owner,role){return Boolean(m?.id&&m.id!==owner&&m.user&&!m.user.bot&&m.roles?.cache?.has(role));}
function eligibleTargets(guild,owner,role,filter=()=>true){return Array.from(guild?.members?.cache?.values()||[]).filter(m=>isEligibleTarget(m,owner,role)&&filter(m)).sort((a,b)=>String(a.displayName||a.user.username||a.id).localeCompare(String(b.displayName||b.user.username||b.id),'fr')||a.id.localeCompare(b.id));}
module.exports={createItemFlows,isEligibleTarget,eligibleTargets};

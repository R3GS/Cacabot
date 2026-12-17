'use strict';
function validRules(input,scopes,now=Date.now()){
 if(!Array.isArray(input))return [];
 const result=new Map();
 for(const rule of input){
  if(!rule||!scopes.includes(rule.scope)||!['block','0.5','0.2','2','5'].includes(String(rule.kind)))continue;
  if(rule.until!=null&&(!Number.isFinite(rule.until)||rule.until<=now))continue;
  result.set(rule.scope,{scope:rule.scope,kind:String(rule.kind),once:rule.once===true,until:rule.until??null});
 }
 return [...result.values()];
}
module.exports={validRules};

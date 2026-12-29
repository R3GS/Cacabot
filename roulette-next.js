'use strict';
const {createHash}=require('node:crypto');
const outcomeValue=id=>1+createHash('sha256').update(id).digest().readUInt32BE(0)%999999999;
function createNextOutcomeState(entries,map=new Map()){
 const neutral={id:'aucun-resultat',type:'neutral',nom:'Rien'};
 const byValue=new Map([neutral,...entries].map(e=>[outcomeValue(e.id),e]));
 if(byValue.size!==entries.length+1)throw Error('Collision des identifiants Roulette');
 const current=uid=>byValue.has(map.get(uid))?map.get(uid):0;
 function set(uid,expected,value,collector){
  if(current(uid)!==expected)return 'conflict';
  if(value!==0&&(!byValue.has(value)||(byValue.get(value).tcgOnly&&!collector)))return 'invalid';
  if(value===expected)return 'conflict';
  if(value===0)map.delete(uid);else map.set(uid,value);
  return null;
 }
 function claim(uid,collector){
  const value=current(uid),entry=byValue.get(value);
  if(!entry||(entry.tcgOnly&&!collector))return null;
  map.delete(uid);
  return entry;
 }
 // The caller serializes each member's spin and administrative writes.
 async function claimDurably(uid,collector,persist){
  const entry=claim(uid,collector);
  if(!entry)return null;
  try{await persist(entry);return entry;}
  catch(error){if(!map.has(uid))map.set(uid,outcomeValue(entry.id));throw error;}
 }
 return {current,set,claim,claimDurably,byValue};
}
module.exports={outcomeValue,createNextOutcomeState};

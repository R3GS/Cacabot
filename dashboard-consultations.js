'use strict';
const {createHash}=require('node:crypto');
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const guild='720057528351850547',inbox='1573191389062365224';
const states=['acceptee','etude','developpement','refusee'];
const snow=v=>typeof v==='string'&&/^\d{17,20}$/.test(v);
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v);
const text=(v,max)=>typeof v==='string'&&v.trim().length>0&&v.length<=max;
const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
function amaRevision(a){return hash([a.title,a.text,a.label,a.color,a.image,a.channel,a.post,a.message,!!a.open,!!a.anon,!!a.single,...(a.lifecycleVersion?[!!a.archived,a.lifecycleVersion]:[])]);}
function suggestionRevision(s){return hash([s.texte,s.statut,s.justification,!!s.verrouille,Number(s.revision)||0]);}
function amaSnapshot(records){
 return Object.values(records).filter(a=>a.guild===guild&&!a.deleted).map(a=>({
  id:a.id,title:a.title,text:a.text,anon:!!a.anon,single:!!a.single,channel:a.channel||null,message:a.message||null,post:a.post||null,
  state:a.archived?'archived':a.pending?'pending':a.message?(a.open?'open':'closed'):'draft',revision:amaRevision(a),
  // Deliberately omit interaction snowflakes, exact timestamps and participant hashes for anonymous answers.
  answers:(Array.isArray(a.answers)?a.answers:[]).map(r=>a.anon?{text:r.text}:{text:r.text,author:snow(r.user)?r.user:null})
 }));
}
function suggestionsSnapshot(map,members){
 return [...map.entries()].filter(([id,s])=>snow(id)&&snow(s.authorId)&&typeof s.texte==='string').map(([id,s])=>({
  id,authorId:s.authorId,author:String(members?.get(s.authorId)?.displayName||'Membre inconnu').slice(0,100),text:s.texte.slice(0,2500),
  status:['en_attente',...states].includes(s.statut)?s.statut:'unknown',reason:typeof s.justification==='string'?s.justification.slice(0,600):'',
  channel:snow(s.channelId)?s.channelId:null,yes:Array.isArray(s.pour)?s.pour.length:0,no:Array.isArray(s.contre)?s.contre.length:0,revision:suggestionRevision(s)
 }));
}
function validJob(j){
 if(!exact(j,['id','listId','op','expected','data'])||!uuid(j.id)||!j.data)return false;
 const d=j.data,rev=typeof j.expected==='string'&&/^[a-f0-9]{64}$/.test(j.expected);
 if(j.op==='ama:create')return uuid(j.listId)&&j.expected===null&&exact(d,['title','text','channel','single'])&&text(d.title,200)&&text(d.text,3500)&&snow(d.channel)&&d.channel!==inbox&&typeof d.single==='boolean';
 if(['ama:open','ama:close','ama:archive','ama:restore','ama:delete'].includes(j.op))return typeof j.listId==='string'&&/^[a-f0-9-]{12,36}$/.test(j.listId)&&rev&&exact(d,[]);
 if(j.op==='suggestion:status')return snow(j.listId)&&rev&&exact(d,['status','reason'])&&states.includes(d.status)&&typeof d.reason==='string'&&d.reason.length<=600&&(d.status!=='refusee'||d.reason.trim().length>0);
 return false;
}
module.exports={guild,inbox,amaRevision,suggestionRevision,amaSnapshot,suggestionsSnapshot,validJob};

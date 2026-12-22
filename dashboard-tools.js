'use strict';
const {createHash}=require('node:crypto');
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const id=v=>typeof v==='string'&&/^[a-zA-Z0-9-]{1,80}$/.test(v);
const text=(v,max)=>typeof v==='string'&&v.trim().length>0&&v.length<=max;
const date=v=>v===null||typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const priorities=['basse','normale','haute'];
function snapshot(lists,bugs){
 return {lists:lists.map(l=>({id:l.id,title:l.title,archived:!!l.archived,revision:hash(l),tasks:l.tasks.map(t=>({id:t.id,text:t.text||'',done:!!t.done,priority:priorities.includes(t.priority)?t.priority:'normale',due:date(t.due)?t.due:null,url:t.url||null}))})),bugs:bugs.map(b=>({id:b.id,author:b.author||'Auteur inconnu',content:b.content||'',url:b.url||null,hasImage:!!b.hasImage,timestamp:b.timestamp||null,discordResolved:!!b.discordResolved}))};
}
function apply(lists,job){
 if(!job||!id(job.id)||!id(job.listId)||typeof job.op!=='string')return 'invalid';
 const l=lists.find(x=>x.id===job.listId),data=job.data;
 if(!data||typeof data!=='object'||Array.isArray(data))return 'invalid';
 if(job.op==='create'){
  if(l||job.expected!==null)return 'conflict';
  if(!text(data.title,80)||lists.length>=100)return 'invalid';
  lists.push({id:job.listId,title:data.title.trim(),createdAt:Date.now(),tasks:[]});return 'success';
 }
 if(!l||hash(l)!==job.expected)return 'conflict';
 const t=l.tasks.find(t=>t.id===data.taskId);
 switch(job.op){
  case 'rename':if(!text(data.title,80))return 'invalid';l.title=data.title.trim();break;
  case 'archive':if(typeof data.archived!=='boolean')return 'invalid';l.archived=data.archived;break;
  case 'delete':lists.splice(lists.indexOf(l),1);break;
  case 'add':case 'edit':
   if(!id(data.taskId)||!text(data.text,300)||!priorities.includes(data.priority)||!date(data.due)||typeof data.done!=='boolean')return 'invalid';
   if(job.op==='add'){if(t||l.tasks.length>=100)return 'conflict';l.tasks.push({id:data.taskId,text:data.text.trim(),priority:data.priority,due:data.due,done:data.done,createdAt:Date.now(),author:null,url:null,hasImage:false});}
   else{if(!t)return 'conflict';Object.assign(t,{text:data.text.trim(),priority:data.priority,due:data.due,done:data.done});}break;
  case 'toggle':if(!t||typeof data.done!=='boolean')return 'invalid';t.done=data.done;break;
  case 'remove':if(!t)return 'conflict';l.tasks.splice(l.tasks.indexOf(t),1);break;
  case 'reorder':if(!Array.isArray(data.order)||data.order.length!==l.tasks.length||new Set(data.order).size!==l.tasks.length||data.order.some(i=>!l.tasks.some(t=>t.id===i)))return 'invalid';l.tasks=data.order.map(i=>l.tasks.find(t=>t.id===i));break;
  default:return 'invalid';
 }
 return 'success';
}
module.exports={snapshot,apply};

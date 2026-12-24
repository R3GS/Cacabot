'use strict';
const fs=require('node:fs'),path=require('node:path'),{randomUUID}=require('node:crypto');
const file=process.env.CACABOT_AUDIT_FILE||path.join(__dirname,'dashboard-admin-audit.json');
let queue=[],ack=[];
try{const data=JSON.parse(fs.readFileSync(file,'utf8'));if(Array.isArray(data.queue)&&Array.isArray(data.ack)){queue=data.queue;ack=data.ack;}}catch{}
const clean=(v,n)=>String(v??'').replace(/[\x00-\x1f\x7f]/g,' ').slice(0,n);
function persist(next,delivered){fs.writeFileSync(file+'.tmp',JSON.stringify({queue:next,ack:delivered}),{mode:0o600});fs.renameSync(file+'.tmp',file);queue=next;ack=delivered;}
function record({id=randomUUID(),actor,target,field,expected='',value='',reason='',state='observed',created_at=Date.now()}){
 if(queue.some(x=>x.id===id))return;
 const event={id,actor:clean(actor,20),target:clean(target,100),field:clean(field,100),expected:clean(expected,500),value:clean(value,500),reason:clean(reason,250),state,created_at};
 persist([...queue,event],ack);
}
// Keep only known administrative change fields, never raw audit objects or tokens.
const nativeFields=Object.freeze({nick:'Pseudo',name:'Nom',topic:'Sujet',color:'Couleur',hoist:'Affichage séparé',mentionable:'Mentionnable',permissions:'Permissions',permission_overwrites:'Permissions du salon',communication_disabled_until:'Exclusion temporaire jusqu’au',mute:'Micro coupé',deaf:'Son coupé',owner_id:'Propriétaire',rate_limit_per_user:'Mode lent (secondes)',nsfw:'Salon réservé aux adultes',position:'Position',type:'Type',max_age:'Durée de validité',max_uses:'Nombre maximal d’utilisations',uses:'Utilisations',temporary:'Adhésion temporaire',enabled:'Activé',event_type:'Type d’événement',trigger_type:'Type de déclencheur',exempt_roles:'Rôles exemptés',exempt_channels:'Salons exemptés'});
function nativeValue(v){
 if(v===null)return 'Aucun';
 if(typeof v==='boolean')return v?'Oui':'Non';
 if(typeof v==='string'||typeof v==='number')return String(v);
 if(Array.isArray(v))return v.slice(0,20).map(x=>typeof x==='object'&&x!==null?String(x.name||x.id||'Élément'):String(x)).join(', ');
 return 'Valeur structurée modifiée';
}
function nativeChanges(entry){
 const before=[],after=[];
 for(const c of Array.isArray(entry.changes)?entry.changes.slice(0,30):[]){
  if(!c||typeof c.key!=='string')continue;
  if(c.key==='$add'||c.key==='$remove'){
   const v=nativeValue(c.new??c.old);
   (c.key==='$add'?after:before).push((c.key==='$add'?'Rôles ajoutés : ':'Rôles retirés : ')+v);continue;
  }
  if(!Object.hasOwn(nativeFields,c.key))continue;
  const label=nativeFields[c.key];
  if(Object.hasOwn(c,'old')&&c.old!==undefined)before.push(label+' : '+nativeValue(c.old));
  if(Object.hasOwn(c,'new')&&c.new!==undefined)after.push(label+' : '+nativeValue(c.new));
 }
 return {expected:before.join(' · '),value:after.join(' · ')};
}
function native(entry,guild){
 if(guild?.id!=='720057528351850547'||!entry?.executorId||!/^\d{17,20}$/.test(entry.executorId)||![10,11,12,20,21,22,23,24,25,26,27,28,30,31,32,40,41,42,50,51,52,60,61,62,140,141,142].includes(entry.action))return;
 record({id:entry.id,actor:entry.executorId,target:entry.targetId||'',field:'Audit Discord · '+entry.action,...nativeChanges(entry),reason:entry.reason||'',created_at:entry.createdTimestamp||Date.now()});
}
function packet(alerts){return {events:queue.slice(0,20),ack:ack.slice(0,20),alerts};}
function accepted(sent,response){const sentIds=new Set(sent.events.map(x=>x.id)),ids=new Set((response.accepted||[]).filter(x=>sentIds.has(x))),sentAck=new Set(sent.ack);if(ids.size||sentAck.size)persist(queue.filter(x=>!ids.has(x.id)),ack.filter(x=>!sentAck.has(x)));}
function delivered(id){if(!ack.includes(id))persist(queue,[...ack,id]);}
function channelPrivate(channel,guild){return !!channel&&!!guild&&channel.type===0&&channel.permissionsFor(guild.roles.everyone)?.has('ViewChannel')===false&&!!channel.permissionsFor(guild.members.me)?.has(['ViewChannel','SendMessages']);}
async function privateChannel(client,env){
 const id=env.CACABOT_AUDIT_CHANNEL_ID;if(!/^\d{17,20}$/.test(id||''))return null;
 const guild=client.guilds.cache.get('720057528351850547');if(!guild)return null;
 const channel=guild.channels.cache.get(id)||await guild.channels.fetch(id).catch(()=>null);
 if(!channelPrivate(channel,guild))return null;
 return channel;
}
// Confirm destructive component actions before running their original handlers.
const pending=new Map(),REASON='audit_reason';
function addReason(modal){
 const {ActionRowBuilder,TextInputBuilder,TextInputStyle}=require('discord.js');
 return modal.addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId(REASON).setLabel('Motif administratif').setStyle(TextInputStyle.Paragraph).setMaxLength(250).setRequired(true)));
}
function readReason(i){try{return i.fields.getTextInputValue(REASON).trim().slice(0,250);}catch{return '';}}
function serial(v){return typeof v==='string'?v:JSON.stringify(v??null);}
function commandReason(raw){const at=raw.lastIndexOf('|');return at<0?{command:raw,reason:''}:{command:raw.slice(0,at).trim(),reason:raw.slice(at+1).trim().slice(0,250)};}
function commandEvent(message,reason,target,field,expected,value){try{record({id:message.id,actor:message.author.id,target,field,expected:serial(expected),value:serial(value),reason});}catch(e){console.error('[AUDIT]',e);}}
async function observed(i,reason,snapshot,run){
 const before=snapshot(),beforeValue=before?serial(before.value):null;
 try{return await run();}finally{
  const after=snapshot();
  if(before&&after&&before.target===after.target&&beforeValue!==serial(after.value)){
   try{record({id:i.id,actor:i.user.id,target:before.target,field:before.field,expected:beforeValue,value:serial(after.value),reason});}catch(e){console.error('[AUDIT] Action non enregistrée :',e);}
  }
 }
}
async function confirm(i,snapshot,run){
 const prefix=String(i.customId).split(':')[0], now=Date.now();
 for(const [k,v] of pending)if(v.expires<now)pending.delete(k);
 if(i.isModalSubmit()&&i.customId.startsWith(prefix+':audit:')){
  const entry=pending.get(i.customId),reason=readReason(i);
  if(!entry||entry.owner!==i.user.id||entry.message!==i.message?.id||!reason)return i.reply({content:'Confirmation expirée ou motif manquant. Rouvrez le panneau.',flags:64});
  pending.delete(i.customId);
  const proxy=new Proxy(i,{get(t,k){if(k==='customId')return entry.original;if(k==='values')return entry.values;if(k==='isStringSelectMenu')return ()=>entry.select;if(k==='isUserSelectMenu')return ()=>entry.userSelect;if(k==='isButton')return ()=>entry.button;if(k==='isModalSubmit')return ()=>false;const v=Reflect.get(t,k,t);return typeof v==='function'?v.bind(t):v;}});
  const current=snapshot(proxy);
  if(serial(current)!==entry.snapshot)return i.reply({content:'La sélection a changé. Recommencez.',flags:64});
  return observed(i,reason,()=>snapshot(proxy),()=>run(proxy));
 }
 const initial=snapshot(i);
 if(!initial)return run(i);
 if(i.isModalSubmit()){const reason=readReason(i);if(!reason)return i.reply({content:'Un motif administratif est obligatoire.',flags:64});return observed(i,reason,()=>snapshot(i),()=>run(i));}
 const {ModalBuilder}=require('discord.js'),id=prefix+':audit:'+randomUUID();
 pending.set(id,{owner:i.user.id,message:i.message?.id,original:i.customId,values:i.values,select:i.isStringSelectMenu(),userSelect:i.isUserSelectMenu?.()||false,button:i.isButton(),snapshot:serial(initial),expires:now+300000});
 if(pending.size>100)pending.delete(pending.keys().next().value);
 await i.showModal(addReason(new ModalBuilder().setCustomId(id).setTitle('Confirmer la modification')));return true;
}
module.exports={record,native,nativeChanges,packet,accepted,delivered,privateChannel,channelPrivate,addReason,readReason,confirm,observed,commandReason,commandEvent};

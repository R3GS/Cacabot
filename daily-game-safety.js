'use strict';
function parisEnd(dateKey,hour){
 const m=/^(\d{4})(\d{2})(\d{2})$/.exec(String(dateKey));if(!m)return 0;
 const utc=Date.UTC(+m[1],+m[2]-1,+m[3],hour);
 const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).formatToParts(new Date(utc));
 const n=k=>Number(parts.find(p=>p.type===k).value);
 return utc-(Date.UTC(n('year'),n('month')-1,n('day'),n('hour'),n('minute'),n('second'))-utc);
}
function marker(kind,id){return kind+'-'+require('node:crypto').createHash('sha256').update(String(id)).digest('hex').slice(0,24);}
function markPayload(payload,kind,id){
 const file=payload.files?.[0];
 if(!file?.name||typeof file.setName!=='function')return payload;
 const old=file.name,name=marker(kind,id)+(old.match(/\.[a-z0-9]+$/i)?.[0]||'.png');
 file.setName(name);
 for(const embed of payload.embeds||[])if(embed.data?.image?.url==='attachment://'+old)embed.setImage('attachment://'+name);
 return payload;
}
function hasMarker(message,kind,id){return Boolean(message.attachments?.some(a=>a.name?.startsWith(marker(kind,id)+'.')));}
module.exports={parisEnd,marker,markPayload,hasMarker};

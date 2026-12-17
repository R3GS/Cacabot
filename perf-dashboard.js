'use strict';
const {EmbedBuilder,AttachmentBuilder,ActionRowBuilder,ButtonBuilder,ButtonStyle}=require('discord.js');
const {phrase,STATES}=require('./perf-health');
const {limitRender}=require('./render-limiter');
const busy=new Set();
const labels=['Excellent','Bon','Moyen','Mauvais','Critique'];
const rows=owner=>[new ActionRowBuilder().addComponents(
 ...[['refresh','Actualiser',ButtonStyle.Primary],['details','Détails',ButtonStyle.Secondary],['errors','Erreurs',ButtonStyle.Secondary],['close','Fermer',ButtonStyle.Danger]].map(([action,label,style])=>new ButtonBuilder().setCustomId('perf315:'+action+':'+owner).setLabel(label).setStyle(style))
)];
function canvas(h,joke){
 const {dailyGameCanvasStyle315}=require('./minijeux');
 const W=1200,H=1040;
 const {canvas:c,round,txt,gold,white,muted}=dailyGameCanvasStyle315(W,H,'CACABOT - DIAGNOSTIC','MONITEUR DE PERFORMANCES');
 const ctx=c.getContext('2d'),color=h.warming?'#A9C3E5':h.state.color;
 function arc(a,b,stroke,width,glow=false){ctx.save();ctx.beginPath();ctx.arc(600,294,118,a,b);ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.lineCap='round';if(glow){ctx.shadowColor=stroke;ctx.shadowBlur=12;}ctx.stroke();ctx.restore();}
 try{
  round(46,156,1108,298,22,'rgba(9,15,37,.67)','#465A92',2);
  arc(Math.PI,2*Math.PI,'#303B59',15);
  if(h.score!==null)arc(Math.PI,Math.PI+Math.PI*h.score/100,color,15,true);
  txt(h.score===null?'--':h.score+'/100',600,250,43,white,280);
  txt(h.warming?'MESURES EN COURS':h.state.name,600,303,29,color,900);
  txt('INDICE INDICATIF DE SANTÉ',600,338,15,muted);
  ctx.save();ctx.font='italic 25px Sans';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=white;
  const words=joke.split(' '),lines=[];let line='';for(const word of words){const next=line?line+' '+word:word;if(line&&ctx.measureText(next).width>1000){lines.push(line);line=word;}else line=next;}if(line)lines.push(line);
  lines.slice(0,2).forEach((l,n)=>ctx.fillText(l,600,386+n*30,1000));ctx.restore();
  h.rows.forEach((r,n)=>{const y=475+n*72,rc=r.level==null?'#A9C3E5':STATES[r.level].color;round(46,y,1108,62,15,'rgba(8,15,37,.70)','#384B78',1.5);txt(r.label,70,y+22,21,white,510,'left');txt(r.value,1118,y+22,20,rc,390,'right');round(70,y+43,720,5,2,'#283652');if(r.level!==null)round(70,y+43,720*STATES[r.level].score/100,5,2,rc);txt(r.level==null?'Non mesuré':labels[r.level],1118,y+44,13,muted,300,'right');});
  const data=[['RAM UTILISÉE',h.rss+' Mo'],['ACTIONS EN COURS',String(h.interactions)],['RENDUS ACTIFS',String(h.render.running)],['ERREURS SUR 5 MIN',String(h.errors)]];
  data.forEach(([label,v],n)=>{const x=46+n*280;round(x,855,268,104,17,'rgba(9,15,37,.8)','#465A92',1.5);txt(label,x+134,882,13,muted,245);txt(v,x+134,925,30,gold,245);});
  txt('ACTUALISÉ À '+new Date().toLocaleTimeString('fr-FR',{timeZone:'Europe/Paris',hour:'2-digit',minute:'2-digit',second:'2-digit'}),600,992,15,muted,1000);
  return new AttachmentBuilder(c.toBuffer('image/png',{compressionLevel:1}),{name:'cacabot-perf.png'});
 }finally{c.width=c.height=0;}
}
async function payload(options){
 const h=options.health(),joke=h.warming?'Je viens de me réveiller, laisse-moi mesurer tout ça.':phrase(h.level);
 const description=(h.warming?'Les mesures sont encore insuffisantes.': '**'+h.state.name+'** - '+joke)+'\n\n'+(h.advice.length?h.advice.map(x=>'• '+x).join('\n'):'Aucun problème important détecté par les mesures disponibles.')+'\n-# Indice indicatif, erreurs des 5 dernières minutes. La RAM est informative, sans seuil arbitraire.';
 const e=new EmbedBuilder().setColor(h.warming?0x5865f2:parseInt(h.state.color.slice(1),16)).setTitle('Diagnostic de Cacabot').setDescription(description);
 const result={embeds:[e],components:rows(options.owner),allowedMentions:{parse:[],repliedUser:false},files:[]};
 try{result.files=[await limitRender(()=>canvas(h,joke))];e.setImage('attachment://cacabot-perf.png');}
 catch(error){console.warn('[PERF] Canvas indisponible :',error?.message||error);e.addFields(h.rows.map(r=>({name:r.label,value:r.value,inline:true})));}
 return result;
}
async function open(message,options){if(message.author.id!==options.owner)return;await message.reply(await payload(options));}
async function handle(i,options){
 if(!i.isButton()||!i.customId.startsWith('perf315:'))return false;
 const [,action,owner]=i.customId.split(':');
 if(i.user.id!==options.owner||owner!==options.owner){await i.reply({content:'Diagnostic réservé à Epsys.',flags:64});return true;}
 if(action==='details'||action==='errors'){
  await i.deferReply({flags:64});const h=options.health();
  const e=new EmbedBuilder().setColor(0x5865f2).setTitle(action==='details'?'Détails des performances':'Erreurs récentes');
  if(action==='details')e.setDescription('Les temps indiquent le délai sous lequel environ 95 % des opérations se terminent. Les compteurs techniques ci-dessous couvrent le démarrage actuel.\n\n'+options.details());
  else e.setDescription('Sur les 5 dernières minutes :\n• Interactions expirées : '+h.expired+'\n• Autres erreurs d’interaction : '+Math.max(0,h.errors-h.expired-h.backupErrors)+'\n• Échecs de sauvegarde : '+h.backupErrors+'\n• Alertes regroupées : '+h.duplicates+'\n• Réponses non observées : '+h.unacknowledged+'\n\nUne réponse non observée ne prouve pas une erreur.');
  if(e.data.description.length>4096)e.setDescription(e.data.description.slice(0,4096));
  await i.editReply({embeds:[e],allowedMentions:{parse:[]}});return true;
 }
 if(!['refresh','close'].includes(action))return true;
 const key=i.message.id;if(busy.has(key)){await i.reply({content:'Actualisation déjà en cours.',flags:64});return true;}
 busy.add(key);try{
 if(action==='close')return await require('./qol').closePersonalMenu(i,{ownerId:owner});
 await i.deferUpdate();const next=await payload(options);await i.editReply({...next,attachments:[]});return true;
 }finally{busy.delete(key);}
}
module.exports={open,handle};
